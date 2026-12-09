import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { GmPorts } from "../../src/ports"
import { createRollRequirementService } from "../../src/services/roll-requirement-service"
import { attackRequirement, type InScene } from "../../src/sheet/attack-roll"
import { attacksOf } from "../../src/sheet/attack"
import type { ConditionEntry } from "../../src/sheet/condition-entry"
import { attackModesFrom, checkModesFrom } from "../../src/sheet/conditions"
import { canCounter } from "../../src/sheet/counterspell"
import { hidingAfterRoll, passivePerception, searchRoll } from "../../src/sheet/hiding"
import { mayHide, takeTeleport } from "../../src/sheet/moves"
import type { EncounterFloor } from "../../src/sheet/placement"
import { opportunityAttacks } from "../../src/sheet/reactions"
import type { Sheet } from "../../src/sheet/sheet"
import {
  canSee,
  inDimOrDark,
  inSunlight,
  lightAt,
  lightingWords,
  obscurementAround,
  obscurementBetween,
  obscuredModes,
  seesInvisible,
  seesThrough,
  sensesOf,
  sightCheckModes,
  sightFailedBy,
} from "../../src/sheet/sight"
import { castCost, castSpell, spellById, spellLabel } from "../../src/sheet/spells"
import type { Concentration, SpellEffect, TurnEffect } from "../../src/sheet/turn-effect"
import { castBeats } from "../../src/story/turn"

// Every expected value below is derived directly from SRD 5.2.1 rules text.

const sheetAt = (path: string) =>
  (JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }).sheet

type TestChar = Omit<InScene, "turnEffects"> & {
  id: string
  name: string
  type: "pc" | "npc"
  hitPoints: number
  conditions?: ConditionEntry[]
  spellEffects?: SpellEffect[]
  turnEffects?: TurnEffect[]
  concentration?: Concentration
}

// Lyra: Human Wizard level 1 (no Darkvision). Wrenna: Elf Ranger level 1 (Darkvision 60 ft).
const lyra: TestChar = { id: "lyra", name: "Lyra", type: "pc", sheet: sheetAt("covert-cargo/characters/1749159962941.json"), hitPoints: 6 }
const wrenna: TestChar = { id: "wrenna", name: "Wrenna", type: "pc", sheet: sheetAt("welcome-to-kordavos/characters/wrenna-faelendar.json"), hitPoints: 11 }
const thalbern: TestChar = { id: "thalbern", name: "Thalbern", type: "pc", sheet: sheetAt("the-midnight-summons/characters/thalbern.json"), hitPoints: 11 }

// Human Warlock helper with configurable level, invocations, and prepared spells.
function warlock(level: number, options: string[], preparedSpells: string[] = []): TestChar {
  return {
    id: "vex",
    name: "Vex",
    type: "pc",
    hitPoints: 38,
    sheet: {
      level,
      species: "human",
      class: "warlock",
      subclass: level >= 3 ? "fiend-patron" : undefined,
      background: "sage",
      size: "Medium",
      abilityScores: { str: 8, dex: 14, con: 14, int: 10, wis: 12, cha: 16 },
      classSkills: ["arcana", "deception"],
      otherSkills: ["perception"],
      weapons: ["dagger"],
      cantrips: ["eldritch-blast"],
      spells: preparedSpells,
      featurePicks: {
        "warlock-eldritch-invocations": options.map((option) => ({ option })),
      },
    },
  }
}

const npc = (id: string, statBlock: string, hitPoints: number, x?: number, y = 0): TestChar => ({
  id,
  name: id[0].toUpperCase() + id.slice(1),
  type: "npc",
  statBlock,
  hitPoints,
  ...(x === undefined ? {} : { position: { x, y } }),
})

const at = (c: TestChar, x: number, y = 0): TestChar => ({ ...c, position: { x, y } })
const spell = (id: string) => {
  const found = spellById.get(id)
  if (!found) throw new Error(`Missing spell ${id}`)
  return found
}
const openFloor: EncounterFloor = { solids: [], doors: [], places: [], cast: [], party: [], spare: [] }
const d20Ten = () => 10
const rollFour = () => 4

test("ambient lighting, Light cantrip (follows caster), Daylight (sunlight + dim), and magical Darkness precedence", () => {
  const caster = at(lyra, 0, 0)
  assert.equal(lightAt({ x: 0, y: 0 }, [caster], undefined), "bright")
  assert.equal(lightAt({ x: 0, y: 0 }, [caster], "dark"), "dark")
  assert.equal(lightAt({ x: 0, y: 0 }, [caster], "sunlight"), "sunlight")

  // Light cantrip: 20-ft Bright Light, +20-ft Dim Light (40-ft total), follows caster as they move.
  const litCast = castSpell({ characters: [caster], casterId: "lyra", spell: spell("light"), targets: [], d20: d20Ten, roll: rollFour, at: { x: 0, y: 0 } })
  const litLyra = litCast.characters[0]
  assert.equal(litLyra.spellEffects?.[0]?.at, undefined, "Light follows caster instead of fixing at")
  assert.equal(lightAt({ x: 15, y: 0 }, [litLyra], "dark"), "bright")
  assert.equal(lightAt({ x: 30, y: 0 }, [litLyra], "dark"), "dim")
  assert.equal(lightAt({ x: 45, y: 0 }, [litLyra], "dark"), "dark")
  const movedLyra = at(litLyra, 50, 0)
  assert.equal(lightAt({ x: 60, y: 0 }, [movedLyra], "dark"), "bright")
  assert.equal(lightAt({ x: 0, y: 0 }, [movedLyra], "dark"), "dark")

  // Daylight: 60-ft sunlight sphere + 60-ft Dim Light (120-ft total).
  const dayHolder: TestChar = { ...caster, spellEffects: [{ spell: "daylight", by: "lyra", amount: 3, at: { x: 0, y: 0 } }] }
  assert.equal(lightAt({ x: 55, y: 0 }, [dayHolder], "dark"), "sunlight")
  assert.equal(lightAt({ x: 90, y: 0 }, [dayHolder], "dark"), "dim")
  assert.equal(lightAt({ x: 125, y: 0 }, [dayHolder], "dark"), "dark")

  // Magical Darkness overcomes ambient sunlight within its 15-ft sphere.
  const darkHolder: TestChar = { ...caster, spellEffects: [{ spell: "darkness", by: "lyra", amount: 2, at: { x: 0, y: 0 } }], concentration: { spell: "darkness" } }
  assert.equal(lightAt({ x: 10, y: 0 }, [darkHolder], "sunlight"), "magical-dark")
  assert.equal(lightAt({ x: 20, y: 0 }, [darkHolder], "sunlight"), "sunlight")
})

test("Darkvision range boundary, Darkvision spell (150 ft), and Unseen attacker/target modes in nonmagical Darkness", () => {
  const elf = at(wrenna, 0, 0) // Elf: Darkvision 60 ft
  const human = at(lyra, 30, 0) // Human: No Darkvision
  const farBandit = npc("bandit", "bandit", 11, 65, 0) // 65 ft > 60 ft Darkvision

  assert.equal(sensesOf(elf).darkvision, 60)
  assert.equal(sensesOf(human).darkvision, 0)

  // In nonmagical Darkness: Elf sees within 60 ft as Dim Light ("lightly"), cannot see beyond 60 ft ("heavily").
  assert.equal(obscurementBetween(elf, human, [elf, human], "dark"), "lightly")
  assert.equal(seesThrough(elf, human, [elf, human], "dark"), true)
  assert.equal(obscurementBetween(elf, farBandit, [elf, farBandit], "dark"), "heavily")
  assert.equal(seesThrough(elf, farBandit, [elf, farBandit], "dark"), false)

  // Human cannot see Elf 30 ft away in Darkness -> Elf attacks Human with Advantage; Human attacks Elf with Disadvantage.
  assert.equal(seesThrough(human, elf, [elf, human], "dark"), false)
  assert.deepEqual(obscuredModes(elf, human, [elf, human], "dark"), [{ mode: "advantage", from: "Wrenna Unseen" }])
  assert.deepEqual(obscuredModes(human, elf, [elf, human], "dark"), [{ mode: "disadvantage", from: "Wrenna Unseen" }])

  // Two creatures who cannot see each other cancel out (Unseen target Disadvantage + Unseen attacker Advantage = normal).
  const closeBandit = npc("bandit", "bandit", 11, 35, 0)
  const humanAttack = attackRequirement({
    character: human,
    target: closeBandit,
    attack: attacksOf(human)[0],
    present: [human, closeBandit],
    floor: openFloor,
    lighting: "dark",
  })
  assert.ok("roll" in humanAttack && humanAttack.roll.mode === "normal")
  assert.ok("roll" in humanAttack && humanAttack.roll.reasons?.includes("Bandit Unseen") && humanAttack.roll.reasons?.includes("Lyra Unseen"))

  // Darkvision spell (level 2) grants 150 ft Darkvision to a touched creature -> Human now sees Bandit at 140 ft in Darkness, not at 160 ft.
  const dvCast = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("darkvision"), targets: ["lyra"], d20: d20Ten, roll: rollFour })
  const dvHuman = at(dvCast.characters[0], 0, 0)
  assert.equal(sensesOf(dvHuman).darkvision, 150)
  assert.equal(seesThrough(dvHuman, npc("b", "bandit", 11, 140, 0), [dvHuman], "dark"), true)
  assert.equal(seesThrough(dvHuman, npc("b", "bandit", 11, 160, 0), [dvHuman], "dark"), false)
})

test("magical Darkness vs Fog Cloud: Darkvision blocked by Darkness; Devil's Sight & Witch Sight pierce Darkness, only Blindsight pierces Fog", () => {
  const elf = at(wrenna, 0, 0) // Darkvision 60 ft
  const devil = at(warlock(5, ["devils-sight"]), 0, 0) // Devil's Sight 120 ft
  const witch = at(warlock(15, ["witch-sight"]), 0, 0) // Truesight 30 ft
  const blindMonster = npc("bat", "giant-bat", 22, 0, 0) // Blindsight 60 ft
  const targetNear = npc("bandit", "bandit", 11, 20, 0)
  const targetMid = npc("bandit", "bandit", 11, 45, 0) // > 30 ft Truesight, <= 120 ft Devil's Sight

  const darkSphere: TestChar = { ...at(lyra, 10, 0), spellEffects: [{ spell: "darkness", by: "lyra", amount: 2, at: { x: 10, y: 0 } }], concentration: { spell: "darkness" } }
  const fogSphere: TestChar = { ...at(lyra, 10, 0), spellEffects: [{ spell: "fog-cloud", by: "lyra", amount: 1, at: { x: 10, y: 0 } }], concentration: { spell: "fog-cloud" } }

  // Magical Darkness: blocks Elf's Darkvision; Devil's Sight sees clearly out to 120 ft; Witch Sight sees clearly to 30 ft, not 45 ft; Blindsight sees within reach.
  assert.equal(seesThrough(elf, targetNear, [elf, targetNear, darkSphere], "bright"), false)
  assert.equal(obscurementBetween(devil, targetNear, [devil, targetNear, darkSphere], "bright"), "clear")
  assert.equal(obscurementBetween(devil, targetMid, [devil, targetMid, darkSphere], "bright"), "clear")
  assert.equal(obscurementBetween(witch, targetNear, [witch, targetNear, darkSphere], "bright"), "clear")
  assert.equal(seesThrough(witch, targetMid, [witch, targetMid, darkSphere], "bright"), false)
  assert.equal(obscurementBetween(blindMonster, targetNear, [blindMonster, targetNear, darkSphere], "bright"), "clear")

  // Fog Cloud: blocks Elf, Devil's Sight, AND Witch Sight (Truesight); ONLY Blindsight pierces Fog Cloud!
  assert.equal(seesThrough(elf, targetNear, [elf, targetNear, fogSphere], "bright"), false)
  assert.equal(seesThrough(devil, targetNear, [devil, targetNear, fogSphere], "bright"), false)
  assert.equal(seesThrough(witch, targetNear, [witch, targetNear, fogSphere], "bright"), false)
  assert.equal(seesThrough(blindMonster, targetNear, [blindMonster, targetNear, fogSphere], "bright"), true)

  // Misty Step (`sees: true`) respects lighting and special senses: human can't teleport into unlit dark, Elf with Darkvision can.
  assert.equal(takeTeleport({ floor: openFloor, mover: at(lyra, 0, 0), others: [], ask: { away: undefined, to: undefined, feet: 25 }, feet: 30, sees: true, lighting: "dark" }), undefined)
  const dest = npc("bandit", "bandit", 11, 25, 0)
  assert.equal(takeTeleport({ floor: openFloor, mover: at(lyra, 0, 0), others: [dest], ask: { to: "bandit" }, feet: 30, sees: true, lighting: "dark" }), undefined)
  assert.ok(takeTeleport({ floor: openFloor, mover: at(wrenna, 0, 0), others: [dest], ask: { to: "bandit" }, feet: 30, sees: true, lighting: "dark" }))
})

test("Daylight dispels overlapping Darkness (level <= 3), and Darkness dispels overlapping Light (level <= 2)", () => {
  const casterA = at(lyra, 0, 0)
  const casterB = at(warlock(5, [], ["darkness"]), 20, 0)

  // Warlock casts Darkness at (20, 0).
  const withDark = castSpell({ characters: [casterA, casterB], casterId: "vex", spell: spell("darkness"), targets: [], d20: d20Ten, roll: rollFour, at: { x: 20, y: 0 } })
  assert.equal(withDark.characters[1].concentration?.spell, "darkness")

  // Daylight cast at (0, 0) overlaps Darkness at (20, 0) (distance 20 <= 60 + 15) -> dispels Darkness & ends its Concentration!
  const withDay = castSpell({ characters: withDark.characters, casterId: "lyra", spell: spell("daylight"), targets: [], d20: d20Ten, roll: rollFour, at: { x: 0, y: 0 } })
  assert.equal(withDay.characters[1].concentration, undefined)
  assert.equal(withDay.characters[1].spellEffects?.some((e) => e.spell === "darkness") ?? false, false)
  assert.ok(withDay.facts.some((f) => f.includes("Daylight dispels Vex's Darkness")))

  // Light cantrip (level 0) at (0, 0) is dispelled by Darkness cast at (25, 0) (25 <= 15 + 40).
  const withLight = castSpell({ characters: [casterA, casterB], casterId: "lyra", spell: spell("light"), targets: [], d20: d20Ten, roll: rollFour, at: { x: 0, y: 0 } })
  assert.equal(withLight.characters[0].spellEffects?.some((e) => e.spell === "light"), true)
  const snuffed = castSpell({ characters: withLight.characters, casterId: "vex", spell: spell("darkness"), targets: [], d20: d20Ten, roll: rollFour, at: { x: 25, y: 0 } })
  assert.equal(snuffed.characters[0].spellEffects?.some((e) => e.spell === "light") ?? false, false)
  assert.ok(snuffed.facts.some((f) => f.includes("Darkness dispels Lyra's Light")))

  // Non-overlapping Light (100 ft away > 15 + 40 = 55 ft) is NOT dispelled by Darkness.
  const farLight = castSpell({ characters: [at(lyra, 100, 0), casterB], casterId: "lyra", spell: spell("light"), targets: [], d20: d20Ten, roll: rollFour, at: { x: 100, y: 0 } })
  const farDark = castSpell({ characters: farLight.characters, casterId: "vex", spell: spell("darkness"), targets: [], d20: d20Ten, roll: rollFour, at: { x: 20, y: 0 } })
  assert.equal(farDark.characters[0].spellEffects?.some((e) => e.spell === "light"), true)
})

test("See Invisibility cancels Invisible's attack Advantage/Disadvantage, enables OA/Counterspell, and still respects darkness/fog", () => {
  const caster = at(lyra, 0, 0)
  const seenCast = castSpell({ characters: [caster], casterId: "lyra", spell: spell("see-invisibility"), targets: ["lyra"], d20: d20Ten, roll: rollFour })
  const seer = seenCast.characters[0]
  const invisibleBandit: TestChar = { ...npc("bandit", "bandit", 11, 5, 0), conditions: [{ id: "invisible", spell: "invisibility" }] }

  // Bright light: See Invisibility sees the Invisible Bandit -> no Disadvantage attacking them, no Advantage when they attack seer!
  assert.equal(seesInvisible(seer, invisibleBandit, [seer, invisibleBandit], "bright"), true)
  assert.equal(canSee(seer, invisibleBandit, [seer, invisibleBandit], "bright"), true)
  assert.deepEqual(attackModesFrom(seer, invisibleBandit, true, [seer, invisibleBandit], "bright"), [])
  assert.deepEqual(attackModesFrom(invisibleBandit, seer, true, [seer, invisibleBandit], "bright"), [])

  // Without See Invisibility, Lyra suffers Disadvantage and Bandit gets Advantage.
  assert.deepEqual(attackModesFrom(caster, invisibleBandit, true, [caster, invisibleBandit], "bright"), [{ mode: "disadvantage", from: "Bandit Invisible" }])
  assert.deepEqual(attackModesFrom(invisibleBandit, caster, true, [caster, invisibleBandit], "bright"), [{ mode: "advantage", from: "Invisible" }])

  // Opportunity Attack against Invisible mover: allowed with See Invisibility, blocked without.
  assert.equal(opportunityAttacks({ mover: invisibleBandit, from: { x: 5, y: 0 }, to: { x: 20, y: 0 }, everyone: [caster, invisibleBandit], lighting: "bright" }).length, 0)
  assert.equal(opportunityAttacks({ mover: invisibleBandit, from: { x: 5, y: 0 }, to: { x: 20, y: 0 }, everyone: [seer, invisibleBandit], lighting: "bright" }).length, 1)

  // Counterspell against Invisible caster: allowed with See Invisibility in bright light, blocked in pitch darkness (human has no Darkvision).
  const counterMage: TestChar = { ...npc("mage", "mage", 81, 0, 0), spellEffects: [{ spell: "see-invisibility", by: "mage" }] }
  const invisLyra: TestChar = { ...at(lyra, 20, 0), conditions: [{ id: "invisible", spell: "invisibility" }] }
  assert.equal(canCounter(counterMage, invisLyra, spell("fireball"), [counterMage, invisLyra], "bright"), true)
  assert.equal(canCounter(counterMage, invisLyra, spell("fireball"), [counterMage, invisLyra], "dark"), false)

  // See Invisibility in pitch Darkness (no Darkvision) still cannot see Invisible Bandit.
  assert.equal(seesInvisible(seer, invisibleBandit, [seer, invisibleBandit], "dark"), false)
  // Add Darkvision spell + See Invisibility -> sees Invisible Bandit in nonmagical Darkness!
  const both: TestChar = { ...seer, spellEffects: [...(seer.spellEffects ?? []), { spell: "darkvision", by: "lyra" }] }
  assert.equal(seesInvisible(both, invisibleBandit, [both, invisibleBandit], "dark"), true)
})

test("One with Shadows works in Dim Light / Darkness (or magical Darkness) and is refused in Bright Light / Sunlight", () => {
  const shadow = at(warlock(5, ["one-with-shadows"]), 0, 0)
  assert.equal(inDimOrDark(shadow, [shadow], "bright"), false)
  assert.equal(inDimOrDark(shadow, [shadow], "sunlight"), false)
  assert.equal(inDimOrDark(shadow, [shadow], "dim"), true)
  assert.equal(inDimOrDark(shadow, [shadow], "dark"), true)

  const inBright = castCost(shadow, "invisibility", false, undefined, false, false, { lighting: "bright", present: [shadow] })
  assert.ok("problem" in inBright)
  const inSun = castCost(shadow, "invisibility", false, undefined, false, false, { lighting: "sunlight", present: [shadow] })
  assert.ok("problem" in inSun)
  const inDim = castCost(shadow, "invisibility", false, undefined, false, false, { lighting: "dim", present: [shadow] })
  assert.ok("cost" in inDim && inDim.cost.kind === "cantrip")
  const inDark = castCost(shadow, "invisibility", false, undefined, false, false, { lighting: "dark", present: [shadow] })
  assert.ok("cost" in inDark && inDark.cost.kind === "cantrip")

  // Standing inside a Darkness spell even in ambient sunlight counts as Darkness for One with Shadows.
  const darkCast: TestChar = { ...at(lyra, 0, 0), spellEffects: [{ spell: "darkness", by: "lyra", amount: 2, at: { x: 0, y: 0 } }] }
  const inMagicDark = castCost(shadow, "invisibility", false, undefined, false, false, { lighting: "sunlight", present: [shadow, darkCast] })
  assert.ok("cost" in inMagicDark && inMagicDark.cost.kind === "cantrip")

  // If the Warlock ALSO prepared Invisibility, bright light falls back to a Pact Magic slot while dim light is free.
  const preparedShadow = at(warlock(5, ["one-with-shadows"], ["invisibility"]), 0, 0)
  const brightPaid = castCost(preparedShadow, "invisibility", false, undefined, false, false, { lighting: "bright", present: [preparedShadow] })
  assert.ok("cost" in brightPaid && brightPaid.cost.kind === "slot")
  const dimFree = castCost(preparedShadow, "invisibility", false, undefined, false, false, { lighting: "dim", present: [preparedShadow] })
  assert.ok("cost" in dimFree && dimFree.cost.kind === "cantrip")
})

test("Sunlight Sensitivity applies Disadvantage on attacks and checks in sunlight or Daylight, not in indoor bright/dim/dark", () => {
  const kobold = npc("kobold", "kobold-warrior", 7, 0, 0)
  const hero = at(lyra, 5, 0)

  assert.equal(inSunlight(kobold, [kobold, hero], "sunlight"), true)
  assert.equal(inSunlight(kobold, [kobold, hero], "bright"), false)
  assert.equal(inSunlight(kobold, [kobold, hero], "dim"), false)

  // In sunlight: Disadvantage on attacks, Perception/ability checks, and -5 Passive Perception (Kobold base PP 8 -> 3).
  assert.deepEqual(attackModesFrom(kobold, hero, true, [kobold, hero], "sunlight"), [{ mode: "disadvantage", from: "Sunlight Sensitivity" }])
  assert.deepEqual(checkModesFrom(kobold, { kind: "skill", skill: "perception" }, [kobold, hero], "sunlight"), [{ mode: "disadvantage", from: "Sunlight Sensitivity" }])
  assert.equal(passivePerception(kobold, [kobold, hero], "bright"), 8)
  assert.equal(passivePerception(kobold, [kobold, hero], "sunlight"), 3)

  // In indoor bright light or dim light: NO Sunlight Sensitivity penalty!
  assert.deepEqual(attackModesFrom(kobold, hero, true, [kobold, hero], "bright"), [])
  assert.deepEqual(attackModesFrom(kobold, hero, true, [kobold, hero], "dim"), [])

  // Daylight spell (60-ft sunlight sphere) in a dark cave triggers Sunlight Sensitivity on Kobold inside it!
  const withDaylight: TestChar = { ...hero, spellEffects: [{ spell: "daylight", by: "lyra", amount: 3, at: { x: 5, y: 0 } }] }
  assert.deepEqual(attackModesFrom(kobold, withDaylight, true, [kobold, withDaylight], "dark"), [{ mode: "disadvantage", from: "Sunlight Sensitivity" }])
  // Kobold outside Daylight (75 ft away, in dim edge) attacking hero inside Daylight's bright sunlight still suffers Sunlight Sensitivity.
  const farKobold = npc("kobold", "kobold-warrior", 7, 80, 0)
  assert.ok(attackModesFrom(farKobold, withDaylight, false, [farKobold, withDaylight], "dark").some((m) => m.from === "Sunlight Sensitivity"))

  // Magical Darkness shields Kobold from ambient sunlight.
  const inDark: TestChar = { ...hero, spellEffects: [{ spell: "darkness", by: "lyra", amount: 2, at: { x: 0, y: 0 } }] }
  assert.equal(inSunlight(kobold, [kobold, inDark], "sunlight"), false)
})

test("Hide in darkness and Passive Perception / Search in dim light and darkness", () => {
  const hider = at(lyra, 0, 0)
  const humanFoe = npc("bandit", "bandit", 11, 20, 0) // No Darkvision
  const darkvisionFoe = npc("goblin", "goblin-warrior", 10, 20, 0) // Darkvision 60 ft
  const farDarkvisionFoe = npc("goblin", "goblin-warrior", 10, 70, 0) // > 60 ft
  const devilFoe = { ...at(warlock(5, ["devils-sight"]), 20, 0), type: "npc" as const } // Devil's Sight 120 ft

  // In bright light on open floor: cannot hide from anyone.
  assert.equal(mayHide({ floor: openFloor, mover: hider, others: [humanFoe], from: ["bandit"], lighting: "bright" }), false)

  // In nonmagical Darkness on open floor: CAN hide from human foe, CANNOT hide from Goblin with Darkvision 60 ft at 20 ft, CAN hide from Goblin at 70 ft!
  assert.equal(mayHide({ floor: openFloor, mover: hider, others: [humanFoe], from: ["bandit"], lighting: "dark" }), true)
  assert.equal(mayHide({ floor: openFloor, mover: hider, others: [darkvisionFoe], from: ["goblin"], lighting: "dark" }), false)
  assert.equal(mayHide({ floor: openFloor, mover: hider, others: [farDarkvisionFoe], from: ["goblin"], lighting: "dark" }), true)

  // Inside magical Darkness: CAN hide from Goblin (Darkvision cannot pierce), CANNOT hide from Devil's Sight!
  const magicDarkHider: TestChar = { ...hider, spellEffects: [{ spell: "darkness", by: "lyra", amount: 2, at: { x: 0, y: 0 } }] }
  assert.equal(mayHide({ floor: openFloor, mover: magicDarkHider, others: [darkvisionFoe], from: ["goblin"], lighting: "bright" }), true)
  assert.equal(mayHide({ floor: openFloor, mover: magicDarkHider, others: [devilFoe], from: ["vex"], lighting: "bright" }), false)

  // Passive Perception:
  // Normal vision (Lyra PP = 12): 12 in bright, 7 in dim (-5 for Dim Light).
  const lyraBase = passivePerception(lyra, [lyra], "bright")
  assert.equal(passivePerception(lyra, [lyra], "dim"), lyraBase - 5)
  // Darkvision (Wrenna): same in bright and dim (sees dim as bright!), -5 in nonmagical dark (sees dark as dim!).
  const wrennaBase = passivePerception(wrenna, [wrenna], "bright")
  assert.equal(passivePerception(wrenna, [wrenna], "dim"), wrennaBase)
  assert.equal(passivePerception(wrenna, [wrenna], "dark"), wrennaBase - 5)
  // Devil's Sight (Warlock): same in bright, dim, and dark (sees normally in all!).
  const devil = warlock(5, ["devils-sight"])
  const devilBase = passivePerception(devil, [devil], "bright")
  assert.equal(passivePerception(devil, [devil], "dim"), devilBase)
  assert.equal(passivePerception(devil, [devil], "dark"), devilBase)

  // Search roll in Dim Light gets Disadvantage ("Dim Light") for human, normal for Darkvision.
  const hiddenBandit: TestChar = { ...npc("bandit", "bandit", 11, 20, 0), conditions: [{ id: "invisible", dc: 14 }] }
  const humanSearch = searchRoll(lyra, [lyra, hiddenBandit], "dim")
  assert.equal(humanSearch?.mode, "disadvantage")
  assert.ok(humanSearch?.reasons?.includes("Dim Light"))
  const elfSearch = searchRoll(wrenna, [wrenna, hiddenBandit], "dim")
  assert.equal(elfSearch?.mode, "normal")

  // hidingAfterRoll respects lighting: Owlbear (base PP 15, Darkvision 120 ft) has PP 10 in midnight Darkness -> Stealth 15 stays hidden!
  const owlbear = npc("owlbear", "owlbear", 59, 30, 0)
  assert.equal(passivePerception(owlbear, [thalbern, owlbear], "bright"), 15)
  assert.equal(passivePerception(owlbear, [thalbern, owlbear], "dark"), 10)
  const hidInDark = hidingAfterRoll({
    characters: [{ ...thalbern, conditions: [{ id: "invisible" }] }, owlbear],
    rollerId: "thalbern",
    roll: { check: { kind: "skill", skill: "stealth" }, rollType: "Hide (Stealth)", difficulty: 15, modifier: 5, mode: "normal" },
    result: { total: 15, success: true },
    lighting: "dark",
  })
  assert.equal(hidInDark.noticed, undefined)
})

test("roll-requirement-service auto-fails sight checks in darkness, applies Dim Light Disadvantage, and enforces One with Shadows", async () => {
  const mockRead = (object: Record<string, unknown>) =>
    createRollRequirementService({
      llm: {
        generateObject: async () => ({ object }),
      },
    } as unknown as GmPorts).readAction

  // 1. Human in Darkness attempting a sight-only check -> auto-fails with ruling "Darkness".
  const darkSight = await mockRead({ check: "perception", difficulty: "medium", requires: "sight" })("I scan the unlit vault for runes.", lyra as never, {
    present: [lyra],
    lighting: "dark",
  })
  assert.equal(darkSight.roll, null)
  assert.equal(darkSight.ruling?.name, "Darkness")

  // 2. Human in Darkness listening (no `requires`) -> rolls normally.
  const darkListen = await mockRead({ check: "perception", difficulty: "medium" })("I listen for footsteps in the dark.", lyra as never, {
    present: [lyra],
    lighting: "dark",
  })
  assert.ok(darkListen.roll && "check" in darkListen.roll && darkListen.roll.mode === "normal")

  // 3. Human in Dim Light making a sight-based Perception check -> Disadvantage with reason "Dim Light".
  const dimSight = await mockRead({ check: "perception", difficulty: "medium", requires: "sight" })("I peer across the dim warehouse.", lyra as never, {
    present: [lyra],
    lighting: "dim",
  })
  assert.ok(dimSight.roll && "check" in dimSight.roll)
  assert.equal(dimSight.roll.mode, "disadvantage")
  assert.ok(dimSight.roll.reasons?.includes("Dim Light"))

  // 4. Warlock with One with Shadows: refused with "Too Bright" in bright light, allowed for free on self in dim light!
  const shadow = warlock(5, ["one-with-shadows"])
  const tooBright = await mockRead({ check: "cast", spell: "invisibility", targets: ["vex"] })("I slip into shadows with One with Shadows.", shadow as never, {
    present: [shadow],
    lighting: "bright",
  })
  assert.equal(tooBright.cast, undefined)
  assert.equal(tooBright.ruling?.name, "Too Bright")

  const inDim = await mockRead({ check: "cast", spell: "invisibility", targets: ["vex"] })("I slip into shadows with One with Shadows.", shadow as never, {
    present: [shadow],
    lighting: "dim",
  })
  assert.equal(inDim.ruling, undefined)
  assert.equal(inDim.cast?.cast.spell, "invisibility")
  assert.deepEqual(inDim.cast?.cast.targets, ["vex"])

  // 5. Helper sanity checks: spell labels & lightingWords.
  assert.deepEqual(
    ["darkvision", "daylight", "see-invisibility", "light", "darkness"].map((id) => spellLabel(spell(id))),
    ["run", "partly", "partly", "partly", "partly"]
  )
  assert.equal(obscurementAround(lyra, [lyra], "dark"), "heavily")
  assert.equal(sightFailedBy(lyra, { kind: "skill", skill: "perception" }, "sight", [lyra], "dark"), "Darkness")
  assert.deepEqual(sightCheckModes(lyra, { kind: "skill", skill: "perception" }, "sight", [lyra], "dim"), [{ mode: "disadvantage", from: "Dim Light" }])
  assert.match(lightingWords("dark", [lyra]) ?? "", /Scene lighting: Darkness/)
  assert.match(lightingWords("sunlight", [lyra]) ?? "", /Direct sunlight/)

  // 6. Caster-held environmental light/darkness spells omit nearby bystanders from the cast beat text.
  const bystander = { ...lyra, id: "poppen", name: "Poppen", position: { x: 5, y: 0 } }
  const lightCast = castSpell({
    characters: [at(lyra, 0, 0), bystander],
    casterId: "lyra",
    spell: spell("light"),
    targets: ["lyra", "poppen"],
    d20: d20Ten,
    roll: rollFour,
    at: { x: 0, y: 0 },
  })
  const beats = castBeats(
    { step: "reply", character: "lyra" },
    lyra,
    spell("light"),
    lightCast,
    new Map([
      ["lyra", "Lyra"],
      ["poppen", "Poppen"],
    ])
  )
  assert.equal(beats[0]?.kind, "feature")
  if (beats[0]?.kind === "feature") assert.equal(beats[0].text, "Lyra casts Light.")
})
