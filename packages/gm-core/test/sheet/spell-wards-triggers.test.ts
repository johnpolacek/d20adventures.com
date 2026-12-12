import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { ConditionEntry } from "../../src/sheet/condition-entry"
import { hasCondition, withCondition } from "../../src/sheet/conditions"
import { takeMove } from "../../src/sheet/moves"
import type { Sheet } from "../../src/sheet/sheet"
import { lightAt } from "../../src/sheet/sight"
import { type Floor, type Point, speedOf, swimsFree } from "../../src/sheet/space"
import { divinationBlockedBySpell, saveModesFromSpells, settleConcentration } from "../../src/sheet/spell-effects"
import { resolveFreedomEscape } from "../../src/sheet/spell-mechanics/escape-actions"
import { spellsAtRoundEnd } from "../../src/sheet/spell-rounds"
import { castAgain, castSpell, rollSave, spellById, spellLabel } from "../../src/sheet/spells"
import type { Concentration, SpellEffect, TurnEffect } from "../../src/sheet/turn-effect"

const sheet = (path: string) => (JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }).sheet

type Character = {
  id: string
  name: string
  type: string
  sheet?: Sheet
  statBlock?: string
  hitPoints?: number
  dead?: true
  fled?: true
  position?: Point
  movementUsed?: number
  conditions?: ConditionEntry[]
  spellEffects?: SpellEffect[]
  turnEffects?: TurnEffect[]
  concentration?: Concentration
  isComplete?: boolean
}

const lyra: Character = { id: "lyra", name: "Lyra", type: "pc", sheet: sheet("covert-cargo/characters/1749159962941.json"), hitPoints: 6 }
const milos: Character = { id: "milos", name: "Milos", type: "pc", sheet: sheet("welcome-to-kordavos/characters/milos-radan.json"), hitPoints: 9 }
const branka: Character = { id: "branka", name: "Branka", type: "pc", sheet: sheet("welcome-to-kordavos/characters/branka-stoneveil.json"), hitPoints: 14 }
const imp = (id = "imp", extra: Partial<Character> = {}): Character => ({ id, name: "Imp", type: "npc", statBlock: "imp", hitPoints: 21, ...extra })
const bandit = (id = "bandit", extra: Partial<Character> = {}): Character => ({ id, name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 11, ...extra })
const owlbear = (id = "owlbear", extra: Partial<Character> = {}): Character => ({ id, name: "Owlbear", type: "npc", statBlock: "owlbear", hitPoints: 59, ...extra })

const spell = (id: string) => spellById.get(id) as NonNullable<ReturnType<typeof spellById.get>>
const falls =
  (...dice: number[]) =>
  () =>
    dice.shift() as number
const find = (characters: readonly Character[], id: string) => characters.find((c) => c.id === id) as Character

test("Fire Shield retaliates with 2d8 Fire/Cold on melee hits within 5 ft and sheds Bright/Dim Light", () => {
  assert.equal(spellLabel(spell("fire-shield")), "run")
  const caster = { ...lyra, hitPoints: 6, position: { x: 0, y: 0 } }
  const foe = owlbear("owlbear", { position: { x: 5, y: 0 }, hitPoints: 59 })
  const cast = castSpell({ characters: [caster, foe], casterId: "lyra", spell: spell("fire-shield"), targets: ["lyra"], choice: "warm", d20: falls(), roll: falls() })
  assert.equal(lightAt({ x: 8, y: 0 }, cast.characters, "dark"), "bright")
  assert.equal(lightAt({ x: 15, y: 0 }, cast.characters, "dark"), "dim")

  // Owlbear hits Lyra in melee within 5 ft -> Fire Shield erupts for 2d8 Fire (5+6=11).
  const afterHit = cast.characters.map((c) => (c.id === "lyra" ? { ...c, hitPoints: 3 } : c))
  const settled = settleConcentration({ before: cast.characters, after: afterHit, bonus: () => 0, d20: falls(), by: "owlbear", roll: falls(5, 6), melee: true })
  assert.equal(find(settled.characters, "owlbear").hitPoints, 48)
  assert.ok(settled.facts.some((f) => f.includes("Fire Shield erupts") && f.includes("11 fire")))

  // Ranged hit (melee: false) does not trigger Fire Shield retaliation.
  const settledRanged = settleConcentration({ before: cast.characters, after: afterHit, bonus: () => 0, d20: falls(), by: "owlbear", roll: falls(5, 6), melee: false })
  assert.equal(find(settledRanged.characters, "owlbear").hitPoints, 59)
})

test("Warding Bond shares damage with its caster and ends when the caster drops to 0 HP or moves beyond 60 ft", () => {
  assert.equal(spellLabel(spell("warding-bond")), "run")
  const cleric = { ...milos, hitPoints: 9, position: { x: 0, y: 0 } }
  const fighter = { ...branka, hitPoints: 14, position: { x: 10, y: 0 } }
  const bonded = castSpell({ characters: [cleric, fighter], casterId: "milos", spell: spell("warding-bond"), targets: ["branka"], d20: falls(), roll: falls() })
  assert.equal(find(bonded.characters, "branka").spellEffects?.[0]?.spell, "warding-bond")

  // Branka takes 4 damage (after resistance) -> Milos also takes 4 damage (9 -> 5).
  const hurt1 = bonded.characters.map((c) => (c.id === "branka" ? { ...c, hitPoints: 10 } : c))
  const s1 = settleConcentration({ before: bonded.characters, after: hurt1, bonus: () => 0, d20: falls() })
  assert.equal(find(s1.characters, "milos").hitPoints, 5)
  assert.equal(find(s1.characters, "branka").spellEffects?.[0]?.spell, "warding-bond")

  // Branka takes 6 damage -> Milos drops to 0 HP -> Warding Bond ends on Branka.
  const hurt2 = s1.characters.map((c) => (c.id === "branka" ? { ...c, hitPoints: 4 } : c))
  const s2 = settleConcentration({ before: s1.characters, after: hurt2, bonus: () => 0, d20: falls() })
  assert.equal(find(s2.characters, "milos").hitPoints, 0)
  assert.equal(find(s2.characters, "branka").spellEffects, undefined)

  // Moving > 60 ft apart ends Warding Bond at round end.
  const far = bonded.characters.map((c) => (c.id === "branka" ? { ...c, position: { x: 70, y: 0 } } : c))
  const round = spellsAtRoundEnd({ characters: far, d20: falls(), roll: falls() })
  assert.equal(find(round.characters, "branka").spellEffects, undefined)
})

test("Protection from Evil and Good blocks Charmed/Frightened from otherworldly creatures and grants Advantage on repeat saves", () => {
  assert.equal(spellLabel(spell("protection-from-evil-and-good")), "run")
  const fiend = imp("imp")
  const human = bandit("bandit")
  const warded = castSpell({ characters: [milos, branka, fiend, human], casterId: "milos", spell: spell("protection-from-evil-and-good"), targets: ["branka"], d20: falls(), roll: falls() })
  const target = find(warded.characters, "branka")

  // Fiend cannot Charmed or Frighten the warded target.
  assert.equal(withCondition(target, { id: "frightened", source: "imp" }, { present: warded.characters }).given, false)
  assert.equal(withCondition(target, { id: "charmed", source: "imp" }, { present: warded.characters }).given, false)
  // Humanoid bandit CAN still Frighten the warded target.
  assert.equal(withCondition(target, { id: "frightened", source: "bandit" }, { present: warded.characters }).given, true)

  // Already Frightened by an Imp -> Advantage on new save against Frightened!
  const alreadyScared = { ...target, conditions: [{ id: "frightened" as const, source: "imp" }] }
  const modes = saveModesFromSpells(alreadyScared, "wis", ["frightened"], [alreadyScared, fiend])
  assert.deepEqual(modes, [{ mode: "advantage", from: "Protection from Evil and Good" }])
  const save = rollSave({ target: alreadyScared, ability: "wis", dc: 14, d20: falls(3, 18), roll: falls(), characters: [alreadyScared, fiend], against: ["frightened"] })
  assert.equal(save.mode, "advantage")
  assert.equal(save.natural, 18)
})

test("Dispel Evil and Good resolves Break Enchantment and Dismissal via castAgain, ending Concentration", () => {
  assert.equal(spellLabel(spell("dispel-evil-and-good")), "run")
  const fiend = imp("imp")
  const scared = { ...branka, conditions: [{ id: "frightened" as const, source: "imp" }] }
  const cast = castSpell({ characters: [milos, scared, fiend], casterId: "milos", spell: spell("dispel-evil-and-good"), targets: ["milos"], d20: falls(), roll: falls() })

  // Break Enchantment clears Imp's Frightened and ends Concentration.
  const broken = castAgain({ characters: cast.characters, casterId: "milos", spellId: "dispel-evil-and-good", targets: ["branka"], choice: "break-enchantment", d20: falls(), roll: falls() })
  assert.equal(hasCondition(find(broken.characters, "branka"), "frightened"), false)
  assert.equal(find(broken.characters, "milos").concentration, undefined)

  // Dismissal forces Charisma save; on failure the Imp is banished (`fled: true`) and Concentration ends.
  const dismissed = castAgain({ characters: cast.characters, casterId: "milos", spellId: "dispel-evil-and-good", targets: ["imp"], choice: "dismissal", d20: falls(1), roll: falls() })
  assert.equal(find(dismissed.characters, "imp").fled, true)
  assert.equal(find(dismissed.characters, "milos").concentration, undefined)
})

test("Freedom of Movement grants Swim Speed, ignores Difficult Terrain, blocks magical Speed loss, and escapes nonmagical grapples for 5 ft", () => {
  assert.equal(spellLabel(spell("freedom-of-movement")), "run")
  const free = castSpell({ characters: [milos, branka], casterId: "milos", spell: spell("freedom-of-movement"), targets: ["branka"], d20: falls(), roll: falls() })
  const hero = find(free.characters, "branka")
  assert.equal(swimsFree(hero), true)

  // Ray of Frost cannot reduce Speed while under Freedom of Movement.
  const frosted = { ...hero, spellEffects: [...(hero.spellEffects ?? []), { spell: "ray-of-frost", by: "lyra", turns: 1 }] }
  assert.equal(speedOf(frosted), speedOf(branka))

  // Ignores Difficult Terrain (rubble hazard on the floor).
  const floor = {
    solids: [],
    doors: [],
    places: [{ id: "far", label: "Far", at: { x: 30, y: 0 } }],
    cast: [],
    party: [],
    spare: [],
    hazards: [{ kind: "rubble" as const, shape: { kind: "rect" as const, x: 0, y: -10, width: 30, height: 20 } }],
  }
  const placedHero = { ...hero, position: { x: 0, y: 0 } }
  const moved = takeMove({ mover: placedHero, others: [], floor, ask: { to: "far" } })
  assert.ok(moved)
  assert.equal(Math.round(moved.feet), 30)

  // Spends 5 ft of movement to escape a nonmagical grapple.
  const grappled = { ...placedHero, conditions: [{ id: "grappled" as const, source: "bandit" }] }
  const escaped = resolveFreedomEscape({ characters: [grappled], actorId: "branka" })
  assert.equal(escaped.escaped, true)
  assert.equal(escaped.movementSpent, 5)
  assert.equal(hasCondition(find(escaped.characters, "branka"), "grappled"), false)
})

test("Mind Blank blocks Divination, Magic Weapon ends prior castings, and Remove Curse / Greater Restoration clear Hex and lycanthropy", () => {
  assert.deepEqual(
    [
      "mind-blank",
      "beacon-of-hope",
      "magic-weapon",
      "pass-without-trace",
      "blink",
      "calm-emotions",
      "remove-curse",
      "dispel-magic",
      "greater-restoration",
      "see-invisibility",
      "daylight",
      "light",
      "darkness",
    ].map((id) => spellLabel(spell(id))),
    Array(13).fill("run")
  )
  const blanked = castSpell({ characters: [lyra, branka], casterId: "lyra", spell: spell("mind-blank"), targets: ["branka"], d20: falls(), roll: falls() })
  assert.equal(divinationBlockedBySpell(find(blanked.characters, "branka")), true)

  // Magic Weapon ends on Branka when Lyra casts it on Milos.
  const mw1 = castSpell({ characters: [lyra, branka, milos], casterId: "lyra", spell: spell("magic-weapon"), targets: ["branka"], d20: falls(), roll: falls() })
  assert.equal(find(mw1.characters, "branka").spellEffects?.[0]?.spell, "magic-weapon")
  const mw2 = castSpell({ characters: mw1.characters, casterId: "lyra", spell: spell("magic-weapon"), targets: ["milos"], d20: falls(), roll: falls() })
  assert.equal(find(mw2.characters, "branka").spellEffects, undefined)
  assert.equal(find(mw2.characters, "milos").spellEffects?.[0]?.spell, "magic-weapon")

  // Remove Curse clears Hex and lycanthropy curse.
  const cursed: Character = {
    ...branka,
    spellEffects: [{ spell: "hex", by: "lyra", choice: "str" }],
    turnEffects: [{ id: "lycanthrope-curse:werewolf", by: "wolf", turns: 100 }],
  }
  const cured = castSpell({ characters: [milos, cursed], casterId: "milos", spell: spell("remove-curse"), targets: ["branka"], d20: falls(), roll: falls() })
  assert.equal(find(cured.characters, "branka").spellEffects, undefined)
  assert.equal(find(cured.characters, "branka").turnEffects, undefined)
})
