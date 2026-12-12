import assert from "node:assert/strict"
import { test } from "node:test"
import type { ClassId } from "@d20/srd"
import { spellById } from "@d20/srd/spells"
import { landBlow, rollAttack } from "../../src/sheet/attack"
import {
  afterClassCast,
  afterDowned,
  atInitiative,
  attackRescued,
  classAttackModes,
  classBonusCast,
  classCheckModes,
  classConcentrationModes,
  classD20Floor,
  classIgnoredResistances,
  classMoreTargets,
  classResistances,
  classSpeed,
  classSpellAttackModes,
  classSpellDamageRolled,
  classSpellHealing,
  classSpellsGiven,
  reactionRule,
  rescuedCheck,
  resolveChosenCast,
  roundStartRules,
} from "../../src/sheet/class-rules"
import { autoCreate, createSheet } from "../../src/sheet/create"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import { usesLeft } from "../../src/sheet/feature-rules"
import { useBonusAction } from "../../src/sheet/features"
import { applyLevelUp } from "../../src/sheet/level-up"
import { autoChoices } from "../../src/sheet/milestone"
import { auraConditionImmunities, rescuedSave } from "../../src/sheet/save-rules"
import type { Sheet } from "../../src/sheet/sheet"
import { withSpellEffect } from "../../src/sheet/spell-effects"
import { castSpell } from "../../src/sheet/spells"

const falls =
  (...dice: number[]) =>
  () =>
    dice.shift() ?? 1

const spell = (id: string) => spellById.get(id)!

function buildHero(classId: ClassId, level: number, subclassId: string, weapons?: string[]): Sheet {
  const pick = { class: classId, species: "human", background: "acolyte" }
  const created = createSheet(pick, autoCreate(pick))
  if ("problems" in created) assert.fail(created.problems.join("; "))
  let sheet = created.sheet
  for (let lvl = 2; lvl <= level; lvl++) {
    const res = applyLevelUp(sheet, autoChoices(sheet, undefined, subclassId))
    if ("problems" in res) assert.fail(`${classId} (${subclassId}) L${lvl}: ${res.problems.join("; ")}`)
    sheet = res.sheet
  }
  if (weapons) sheet = { ...sheet, weapons }
  assert.deepEqual(sheetProblems(sheet), [])
  return sheet
}

const makeActor = (id: string, name: string, sheet: Sheet, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  type: "pc" as const,
  sheet,
  hitPoints: deriveSheet(sheet).hitPointMaximum,
  position: { x: 0, y: 0 },
  ...extra,
})

const makeFoe = (id = "ogre", name = "Ogre", statBlock = "ogre", extra: Record<string, unknown> = {}) => ({
  id,
  name,
  type: "npc" as const,
  statBlock,
  hitPoints: 68,
  position: { x: 5, y: 0 },
  ...extra,
})

// ── PALADIN: Oath of Vigilance & Oath of the Wilds ───────────────────────────

test("Oath of Vigilance (Paladin L3–L20): Oath spells, Vow of Pursuit, Relentless Pursuer, Soul of Reckoning, Avenging Radiance", () => {
  const sheet20 = buildHero("paladin", 20, "oath-of-vigilance", ["longsword"])
  const derived20 = deriveSheet(sheet20)
  // Always-prepared Oath spells & L7 Relentless Pursuer +10 ft Speed
  for (const id of ["bane", "hunters-mark", "misty-step", "haste", "banishment", "hold-monster"]) {
    assert.ok(derived20.alwaysPrepared.includes(id), `alwaysPrepared includes ${id}`)
  }
  assert.equal(derived20.speed, 40)

  const paladin = makeActor("p20", "Roland", sheet20)
  const foe = makeFoe()

  // L3 Vow of Pursuit spends Channel Divinity and grants Advantage on attack rolls against marked foe
  const vowed = useBonusAction({ characters: [paladin, foe], actorId: "p20", feature: "oath-of-vigilance-vow-of-pursuit", target: "ogre", roll: falls() })
  assert.ok(vowed.use)
  const markedFoe = vowed.characters[1]
  assert.ok(classAttackModes({ attacker: paladin, target: markedFoe }).some((m) => m.mode === "advantage"))

  // L7 Relentless Pursuer slows target + L15 Soul of Reckoning deals +1d8 Radiant and strikes back
  const roll = rollAttack({ attacker: paladin, target: markedFoe, weapon: "longsword", dice: [15, 11], mode: "advantage", roll: falls() })
  const blow = landBlow({ attacker: paladin, target: markedFoe, roll: falls(6, 5, 7), turnOf: "p20" }, roll)
  assert.ok(blow.features.includes("Soul of Reckoning"))
  assert.ok(blow.target.turnEffects?.some((e) => e.id === "pursued-slow"))
  assert.equal(reactionRule("oath-of-vigilance-soul-of-reckoning")?.strikesBack?.({ target: paladin, attacker: markedFoe, taken: 12 }), "longsword")

  // L20 Avenging Radiance grants 60-ft Fly Speed
  const radiant = useBonusAction({ characters: [paladin], actorId: "p20", feature: "oath-of-vigilance-avenging-radiance", roll: falls() })
  assert.ok(radiant.use)
  assert.equal(classSpeed(radiant.characters[0]), 60)
})

test("Oath of the Wilds (Paladin L3–L20): Oath spells, Nature's Snare, Aura of Warding, Undying Sentinel, Elder Champion", () => {
  const sheet20 = buildHero("paladin", 20, "oath-of-the-wilds")
  const derived20 = deriveSheet(sheet20)
  for (const id of ["ensnaring-strike", "moonbeam", "plant-growth", "ice-storm", "tree-stride"]) {
    assert.ok(derived20.alwaysPrepared.includes(id), `alwaysPrepared includes ${id}`)
  }
  assert.ok(derived20.resistances.includes("necrotic") && derived20.resistances.includes("psychic") && derived20.resistances.includes("radiant"))

  const paladin = makeActor("pw20", "Sylva", sheet20)
  const ally = makeActor("a1", "Mira", buildHero("fighter", 5, "tactician"), { position: { x: 10, y: 0 } })
  const foe = makeFoe()

  // L3 Nature's Snare Restrains foe on failed STR save
  const snared = useBonusAction({ characters: [paladin, foe], actorId: "pw20", feature: "oath-of-the-wilds-natures-snare", target: "ogre", roll: falls(1) })
  assert.ok(snared.use)
  assert.ok(snared.characters[1].conditions?.some((c) => c.id === "restrained"))

  // L7 Aura of Warding grants Poisoned immunity to nearby allies
  assert.ok(auraConditionImmunities(ally, [paladin, ally]).includes("poisoned"))

  // L15 Undying Sentinel prevents drop to 0 HP and restores 3× Paladin level HP
  const downedRes = afterDowned({
    before: [paladin],
    after: [{ ...paladin, hitPoints: 0 }],
    d20: falls(10),
  })
  assert.equal(downedRes.told.length, 1)
  assert.equal(downedRes.characters[0].hitPoints, 60)
  assert.equal(usesLeft(downedRes.characters[0], "oath-of-the-wilds-undying-sentinel"), 0)

  // L20 Elder Champion heals 10 HP at round start and allows Bonus Action Paladin action spells
  const hurt = { ...paladin, hitPoints: 100 }
  const elder = useBonusAction({ characters: [hurt], actorId: "pw20", feature: "oath-of-the-wilds-elder-champion", roll: falls() })
  assert.ok(elder.use)
  const active = elder.characters[0]
  assert.ok(classBonusCast(active, spell("cure-wounds")))
  let afterStart = active
  for (const rule of roundStartRules()) afterStart = rule(afterStart).character
  assert.equal(afterStart.hitPoints, 110)
})

// ── RANGER: Duskwarden & Packwarden ──────────────────────────────────────────

test("Duskwarden (Ranger L3–L15): Dusk Ambusher, Umbral Sight, Iron Mind, Stalker's Flurry, Shadowy Dodge", () => {
  const sheet15 = buildHero("ranger", 15, "duskwarden", ["longbow"])
  const derived15 = deriveSheet(sheet15)
  assert.ok(derived15.alwaysPrepared.includes("disguise-self") && derived15.alwaysPrepared.includes("greater-invisibility"))
  assert.ok(derived15.senses.some((s) => s.type === "darkvision" && s.range >= 60))
  assert.equal(derived15.savingThrows.wis.proficient, true)
  assert.equal(derived15.initiative, derived15.abilityModifiers.dex + Math.max(1, derived15.abilityModifiers.wis))

  const ranger = atInitiative(makeActor("dw15", "Kestrel", sheet15), falls(12))
  assert.ok(classCheckModes(ranger, { kind: "skill", skill: "stealth" }).some((m) => m.mode === "advantage"))
  assert.ok(classCheckModes(ranger, { kind: "save", ability: "wis" }).some((m) => m.mode === "advantage"))

  // L3/L11 Dusk Ambusher deals +2d8 Psychic on round-1 hit
  const foe = makeFoe()
  const bowRoll = rollAttack({ attacker: ranger, target: foe, weapon: "longbow", dice: [15], mode: "normal", roll: falls() })
  const blow = landBlow({ attacker: ranger, target: foe, roll: falls(6, 5, 7), turnOf: "dw15" }, bowRoll)
  assert.ok(blow.features.includes("Dusk Ambusher"))

  // L11 Stalker's Flurry rerolls a missed weapon attack
  const rescued = attackRescued({
    attacker: ranger,
    target: foe,
    roll: { dice: [2], natural: 2, bonus: 10, total: 12, armorClass: 18, hit: false, critical: false, fumble: false, mode: "normal" },
    extra: 0,
    d20: falls(14),
  })
  assert.ok(rescued)
  assert.equal(rescued.feature, "duskwarden-stalkers-flurry")
  assert.equal(rescued.roll.hit, true)

  // L15 Shadowy Dodge halves incoming attack damage
  const dodge = reactionRule("duskwarden-shadowy-dodge")?.onDamage?.({
    target: ranger,
    attacker: foe,
    taken: 24,
    hit: "Ogre hits for 24",
    ask: () => true,
    types: ["bludgeoning"],
    roll: falls(),
  })
  assert.ok(dodge)
  assert.equal(dodge.taken, 12)
})

test("Packwarden (Ranger L3–L15): Primal Bond, Coordinated Training, Bestial Fury, Shared Vigor", () => {
  const sheet15 = buildHero("ranger", 15, "packwarden")
  const derived15 = deriveSheet(sheet15)
  assert.ok(derived15.alwaysPrepared.includes("animal-friendship") && derived15.alwaysPrepared.includes("conjure-animals"))

  const ranger = makeActor("pk15", "Bram", sheet15)
  assert.ok(classCheckModes(ranger, { kind: "skill", skill: "animal-handling" }).some((m) => m.mode === "advantage"))
  assert.ok(classCheckModes(ranger, { kind: "skill", skill: "survival" }).some((m) => m.mode === "advantage"))

  // L3/L7/L11 Primal Bond Bonus Action strikes twice (2d8 + 2*(2+WIS)) + 1d6 Hunter's Mark + knocks Prone
  const markedFoe = withSpellEffect(makeFoe(), { spell: "hunters-mark", by: "pk15", turns: 10 })
  const wis = Math.max(1, derived15.abilityModifiers.wis)
  const expectedDamage = 6 + 6 + 2 * (2 + wis) + 4
  const struck = useBonusAction({
    characters: [ranger, markedFoe],
    actorId: "pk15",
    feature: "packwarden-primal-bond",
    target: "ogre",
    roll: falls(6, 6, 4, 1), // 2d8=12, 1d6=4, ogre fails STR save with 1
  })
  assert.ok(struck.use)
  assert.equal(struck.characters[1].hitPoints, 68 - expectedDamage)
  assert.ok(struck.characters[1].conditions?.some((c) => c.id === "prone"))

  // L15 Shared Vigor grants Temp HP on self/healing Ranger cast and halves attack damage as Reaction
  const casted = afterClassCast({
    caster: ranger,
    spell: spell("cure-wounds"),
    slot: 1,
    item: false,
    harm: [],
    characters: [ranger],
    roll: falls(),
  })
  assert.equal(casted.characters[0].tempHitPoints, 15 + wis)
  const shared = reactionRule("packwarden-shared-vigor")?.onDamage?.({
    target: ranger,
    attacker: markedFoe,
    taken: 20,
    hit: "Ogre hits for 20",
    ask: () => true,
    types: ["bludgeoning"],
    roll: falls(),
  })
  assert.ok(shared)
  assert.equal(shared.taken, 10)
})

// ── CLERIC: Storm Domain & Shadow Domain ─────────────────────────────────────

test("Storm Domain (Cleric L3–L17): Heavy armor, Storm spells, Destructive Wrath, Wrath of the Storm, Thunderbolt Strike, Stormborn", () => {
  const sheet17 = buildHero("cleric", 17, "storm-domain")
  const derived17 = deriveSheet(sheet17)
  assert.ok(derived17.armorTraining.includes("heavy") && derived17.armorTraining.includes("shields"))
  assert.ok(derived17.resistances.includes("lightning") && derived17.resistances.includes("thunder"))
  assert.ok(derived17.alwaysPrepared.includes("thunderwave") && derived17.alwaysPrepared.includes("call-lightning") && derived17.alwaysPrepared.includes("cone-of-cold"))
  assert.equal(derived17.speed, 40)

  const cleric = makeActor("st17", "Thane", sheet17)
  const foe = makeFoe()
  assert.equal(classSpeed(cleric), 40)
  assert.deepEqual(classIgnoredResistances(cleric).sort(), ["lightning", "thunder"])

  // L3 Destructive Wrath maximizes Thunderwave dice (2d8 = 16) + L6 Thunderbolt Strike adds +WIS
  const cast = resolveChosenCast({
    choices: { destructiveWrath: true },
    slot: 1,
    input: {
      characters: [cleric, foe],
      casterId: "st17",
      spell: spell("thunderwave"),
      targets: ["ogre"],
      d20: falls(1), // ogre fails CON save
      roll: falls(1, 1), // would roll 2, maximized to 16 + WIS!
      level: 1,
    },
    resolve: castSpell,
  })
  const wis = Math.max(1, derived17.abilityModifiers.wis)
  assert.equal(cast.characters[1].hitPoints, 68 - (16 + wis))

  // L3 Wrath of the Storm retaliates with 2d8 Lightning on hit within 5 ft
  const wrath = reactionRule("storm-domain-wrath-of-the-storm")?.onDamage?.({
    target: cleric,
    attacker: foe,
    taken: 14,
    hit: "Ogre hits for 14",
    ask: () => true,
    types: ["bludgeoning"],
    roll: falls(),
  })
  assert.ok(wrath?.answer)
  const rebuked = wrath.answer({ characters: [cleric, foe], melee: true, roll: falls(7, 7, 1) }) // 14 Lightning, ogre fails DEX save
  assert.equal(rebuked.characters[1].hitPoints, 68 - 14)
})

test("Shadow Domain (Cleric L3–L17): Shadow spells, Blessing of the Veil, Invoke Mirage, Cloak of Shadows, Master of Illusions", () => {
  const sheet17 = buildHero("cleric", 17, "shadow-domain")
  const derived17 = deriveSheet(sheet17)
  assert.ok(derived17.senses.some((s) => s.type === "darkvision" && s.range >= 60))
  assert.ok(derived17.alwaysPrepared.includes("invisibility") && derived17.alwaysPrepared.includes("pass-without-trace") && derived17.alwaysPrepared.includes("polymorph"))

  const cleric = makeActor("sh17", "Liora", sheet17)
  const foe = makeFoe()
  assert.ok(classCheckModes(cleric, { kind: "skill", skill: "stealth" }).some((m) => m.mode === "advantage"))

  // L3 Invoke Mirage spends Channel Divinity -> Advantage on attacks within 10 ft & spell attacks
  const miraged = useBonusAction({ characters: [cleric, foe], actorId: "sh17", feature: "shadow-domain-invoke-mirage", roll: falls() })
  assert.ok(miraged.use)
  const active = miraged.characters[0]
  assert.ok(classAttackModes({ attacker: active, target: foe }).some((m) => m.mode === "advantage"))
  assert.ok(classSpellAttackModes(active, spell("guiding-bolt")).some((m) => m.mode === "advantage"))

  // L6 Cloak of Shadows makes Cleric Invisible
  const cloaked = useBonusAction({ characters: [active], actorId: "sh17", feature: "shadow-domain-cloak-of-shadows", roll: falls() })
  assert.ok(cloaked.use)
  assert.ok(cloaked.characters[0].conditions?.some((c) => c.id === "invisible"))

  // L17 Master of Illusions halves attack damage while mirage active & adds +1 target to Enchantment/Illusion
  const illus = reactionRule("shadow-domain-master-of-illusions")?.onDamage?.({
    target: active,
    attacker: foe,
    taken: 26,
    hit: "Ogre hits for 26",
    ask: () => true,
    types: ["bludgeoning"],
    roll: falls(),
  })
  assert.ok(illus)
  assert.equal(illus.taken, 13)
  assert.deepEqual(classMoreTargets(active, spell("hold-person")), { count: 1, within: 10 })
})

// ── DRUID: Circle of Wildfang & Circle of Aether ─────────────────────────────

test("Circle of Wildfang (Druid L3–L14): Wildfang spells, Combat Wild Shape, Primal Strikes, Moonlight Step, Lunar Form", () => {
  const sheet14 = buildHero("druid", 14, "circle-of-wildfang", ["quarterstaff"])
  const derived14 = deriveSheet(sheet14)
  assert.ok(derived14.alwaysPrepared.includes("moonbeam") && derived14.alwaysPrepared.includes("conjure-animals") && derived14.alwaysPrepared.includes("mass-cure-wounds"))
  assert.ok(derived14.resistances.includes("radiant"))

  const druid = makeActor("wf14", "Fenris", sheet14, { shape: { statBlock: "wolf", hitPoints: 11 } })
  assert.ok(classConcentrationModes(druid).some((m) => m.mode === "advantage"))
  assert.ok(classCheckModes(druid, { kind: "save", ability: "wis" }).some((m) => m.mode === "advantage"))

  // L3 Combat Wild Shape Bolster grants 3× Druid level Temp HP
  const bolstered = useBonusAction({ characters: [druid], actorId: "wf14", feature: "wildfang-bolster", roll: falls() })
  assert.ok(bolstered.use)
  assert.equal(bolstered.characters[0].tempHitPoints, 42)

  // L6/L14 Primal Strikes deals +2d10 Radiant once per turn
  const unshaped = makeActor("wf14", "Fenris", sheet14)
  const foe = makeFoe()
  const staffRoll = rollAttack({ attacker: unshaped, target: foe, weapon: "quarterstaff", dice: [15], mode: "normal", roll: falls() })
  const blow = landBlow({ attacker: unshaped, target: foe, roll: falls(4, 8, 9), turnOf: "wf14" }, staffRoll)
  assert.ok(blow.features.includes("Primal Strikes"))

  // L10 Moonlight Step Bonus Action grants moonlight-step Advantage & spends a use
  const stepped = useBonusAction({ characters: [unshaped], actorId: "wf14", feature: "circle-of-wildfang-moonlight-step", roll: falls() })
  assert.ok(stepped.use)
  assert.ok(stepped.characters[0].turnEffects?.some((e) => e.id === "moonlight-step"))
})

test("Circle of Aether (Druid L3–L14): Star Map, Starry Form, Luminous Arrow, Cosmic Omen, Twinkling Constellations, Full of Stars", () => {
  const sheet14 = buildHero("druid", 14, "circle-of-aether")
  const derived14 = deriveSheet(sheet14)
  assert.ok(derived14.alwaysPrepared.includes("guiding-bolt") && derived14.alwaysPrepared.includes("divination") && derived14.alwaysPrepared.includes("scrying"))

  const druid = makeActor("ae14", "Astra", sheet14)
  // L3 Star Map offers free Guiding Bolt casts
  assert.ok(classSpellsGiven(druid).some((g) => g.feature === "circle-of-aether-star-map" && g.spells.includes("guiding-bolt")))

  // L3/L10/L14 Starry Form spends 1 Wild Shape -> Fly Speed, BPS Resistance, d20 floor 10 on CON saves, bonus healing, 2d8 Luminous Arrow
  const starry = useBonusAction({ characters: [druid], actorId: "ae14", feature: "circle-of-aether-starry-form", roll: falls() })
  assert.ok(starry.use)
  const active = starry.characters[0]
  assert.ok(classResistances(active).includes("bludgeoning") && classResistances(active).includes("piercing") && classResistances(active).includes("slashing"))
  assert.equal(classSpeed(active), derived14.speed)
  assert.equal(classD20Floor(active, { kind: "save", ability: "con" }), 10)
  const wis = Math.max(1, derived14.abilityModifiers.wis)
  assert.equal(classSpellHealing({ caster: active, spell: spell("cure-wounds") }).bonus, 9 + wis)

  const foe = makeFoe()
  const arrow = useBonusAction({ characters: [active, foe], actorId: "ae14", feature: "aether-luminous-arrow", target: "ogre", roll: falls(6, 7) })
  assert.ok(arrow.use)
  assert.equal(arrow.characters[1].hitPoints, 68 - (13 + wis))

  // L6 Cosmic Omen rescues a failed check and a failed save with +1d6
  const checkFix = rescuedCheck({
    character: active,
    check: { kind: "skill", skill: "perception" },
    result: { dice: [8], natural: 8, bonus: 6, total: 14, dc: 18, success: false, mode: "normal" },
    roll: falls(5),
  })
  assert.ok(checkFix && checkFix.result.success)

  const saveFix = rescuedSave({
    character: active,
    ability: "dex",
    result: { dice: [7], natural: 7, bonus: 3, total: 10, dc: 14, success: false, mode: "normal" },
    stakes: { damage: 20 },
    d20: falls(),
    roll: falls(5),
  })
  assert.ok(saveFix && saveFix.result.success && saveFix.feature === "circle-of-aether-cosmic-omen")
})
