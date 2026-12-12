import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { attacksOf } from "../../src/sheet/attack"
import { classD20Floor } from "../../src/sheet/class-rules"
import type { ConditionEntry } from "../../src/sheet/condition-entry"
import { hasCondition, immuneTo } from "../../src/sheet/conditions"
import type { Sheet } from "../../src/sheet/sheet"
import { sensesOf } from "../../src/sheet/sight"
import { canHover, flySpeedOf, type Point, swimsFree } from "../../src/sheet/space"
import {
  attackModesFromSpells,
  breathesWaterBySpell,
  cannotAttackBySpell,
  corpsePreservedBySpell,
  divinationBlockedBySpell,
  hitPointMaximumSpellParts,
  saveModesFromSpells,
  settleConcentration,
  spellBarsCasting,
  spellResistances,
} from "../../src/sheet/spell-effects"
import { spellsAtRoundEnd } from "../../src/sheet/spell-rounds"
import { castAgain, castSpell, spellById, spellLabel } from "../../src/sheet/spells"
import type { Concentration, SpellEffect, TurnEffect } from "../../src/sheet/turn-effect"
import { isAway } from "../../src/utils/turn-actors"

const sheet = (path: string) => (JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }).sheet

type Character = {
  id: string
  name: string
  type: string
  sheet?: Sheet
  statBlock?: string
  hitPoints?: number
  dead?: true
  position?: Point
  conditions?: ConditionEntry[]
  spellEffects?: SpellEffect[]
  turnEffects?: TurnEffect[]
  concentration?: Concentration
  isComplete?: boolean
}

const lyra: Character = { id: "lyra", name: "Lyra", type: "pc", sheet: sheet("covert-cargo/characters/1749159962941.json"), hitPoints: 40 }
const milos: Character = { id: "milos", name: "Milos", type: "pc", sheet: sheet("welcome-to-kordavos/characters/milos-radan.json"), hitPoints: 30 }
const branka: Character = { id: "branka", name: "Branka", type: "pc", sheet: sheet("welcome-to-kordavos/characters/branka-stoneveil.json"), hitPoints: 35 }
const imp = (id = "imp", extra: Partial<Character> = {}): Character => ({ id, name: "Imp", type: "npc", statBlock: "imp", hitPoints: 21, ...extra })
const ghoul = (id = "ghoul", extra: Partial<Character> = {}): Character => ({ id, name: "Ghoul", type: "npc", statBlock: "ghoul", hitPoints: 22, ...extra })
const owlbear = (id = "owlbear", extra: Partial<Character> = {}): Character => ({ id, name: "Owlbear", type: "npc", statBlock: "owlbear", hitPoints: 59, ...extra })

const spell = (id: string) => spellById.get(id) as NonNullable<ReturnType<typeof spellById.get>>
const falls =
  (...dice: number[]) =>
  () =>
    dice.shift() ?? 1
const find = (characters: readonly Character[], id: string) => characters.find((c) => c.id === id) as Character

test("all 18 Batch 7 spells are labeled run", () => {
  const ids = [
    "aura-of-life",
    "holy-aura",
    "globe-of-invulnerability",
    "antilife-shell",
    "antimagic-field",
    "true-seeing",
    "glibness",
    "nondetection",
    "water-breathing",
    "water-walk",
    "gaseous-form",
    "wind-walk",
    "alter-self",
    "mislead",
    "etherealness",
    "time-stop",
    "gentle-repose",
    "forbiddance",
  ]
  for (const id of ids) assert.equal(spellLabel(spell(id)), "run", `${id} should be run`)
})

test("Aura of Life grants Necrotic Resistance, blocks HP max reduction, and revives 0-HP allies to 1 HP", () => {
  const caster = { ...milos, position: { x: 0, y: 0 } }
  const downed = { ...branka, hitPoints: 0, position: { x: 15, y: 0 }, spellEffects: [{ spell: "harm", by: "imp", amount: 10 }] }
  const cast = castSpell({ characters: [caster, downed], casterId: "milos", spell: spell("aura-of-life"), targets: [], d20: falls(), roll: falls() })
  const ally = find(cast.characters, "branka")
  assert.equal(spellResistances(ally).includes("necrotic"), true)
  assert.deepEqual(hitPointMaximumSpellParts(ally), [])

  const after = spellsAtRoundEnd({ characters: cast.characters, d20: falls(), roll: falls() })
  assert.equal(find(after.characters, "branka").hitPoints, 1)
})

test("Holy Aura gives save Advantage, attack Disadvantage, and blinds Fiends/Undead on melee hit", () => {
  const caster = { ...milos, position: { x: 0, y: 0 } }
  const ally = { ...branka, position: { x: 10, y: 0 } }
  const fiend = imp("imp", { position: { x: 15, y: 0 } })
  const cast = castSpell({ characters: [caster, ally, fiend], casterId: "milos", spell: spell("holy-aura"), targets: [], d20: falls(), roll: falls() })
  const blessed = find(cast.characters, "branka")
  assert.equal(saveModesFromSpells(blessed, "wis").some((m) => m.mode === "advantage"), true)
  assert.equal(attackModesFromSpells(fiend, blessed).some((m) => m.mode === "disadvantage"), true)

  const struck = cast.characters.map((c) => (c.id === "branka" ? { ...c, hitPoints: 30 } : c))
  const settled = settleConcentration({ before: cast.characters, after: struck, d20: falls(1), roll: falls(), by: "imp", melee: true })
  assert.equal(hasCondition(find(settled.characters, "imp"), "blinded"), true)
})

test("Globe of Invulnerability blocks spells of level <= 5 (+1/slot) cast from outside", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const ally = { ...branka, position: { x: 5, y: 0 } }
  const enemy = { ...milos, type: "npc", position: { x: 40, y: 0 } }
  const globe = castSpell({ characters: [caster, ally, enemy], casterId: "lyra", spell: spell("globe-of-invulnerability"), targets: [], d20: falls(), roll: falls() })

  // Branka's max HP is 14; level-3 Fireball is blocked while level-6 Chain Lightning deals 20 and drops her to 0.
  const blocked = castSpell({ characters: globe.characters, casterId: "milos", spell: spell("fireball"), targets: ["branka"], d20: falls(1), roll: falls(6, 6, 6, 6, 6, 6, 6, 6) })
  assert.equal(find(blocked.characters, "branka").hitPoints, 35)
  assert.ok(blocked.facts.some((f) => f.includes("Globe of Invulnerability")))

  const through = castSpell({ characters: globe.characters, casterId: "milos", spell: spell("chain-lightning"), targets: ["branka"], d20: falls(1), roll: falls(2, 2, 2, 2, 2, 2, 2, 2, 2, 2) })
  assert.equal(find(through.characters, "branka").hitPoints, 0)
})

test("Antimagic Field suppresses casting inside and blocks incoming spells", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const inside = { ...milos, position: { x: 5, y: 0 } }
  const outside = { ...branka, sheet: lyra.sheet, position: { x: 30, y: 0 } }
  const field = castSpell({ characters: [caster, inside, outside], casterId: "lyra", spell: spell("antimagic-field"), targets: [], d20: falls(), roll: falls() })

  const cantCast = castSpell({ characters: field.characters, casterId: "milos", spell: spell("magic-missile"), targets: ["branka"], d20: falls(), roll: falls(3, 3, 3) })
  assert.equal(find(cantCast.characters, "branka").hitPoints, 35)
  assert.ok(cantCast.facts.some((f) => f.includes("Antimagic Field")))

  const blocked = castSpell({ characters: field.characters, casterId: "branka", spell: spell("fireball"), targets: ["milos"], d20: falls(1), roll: falls(5, 5, 5, 5, 5, 5, 5, 5) })
  assert.equal(find(blocked.characters, "milos").hitPoints, 30)
  assert.ok(blocked.facts.some((f) => f.includes("Antimagic Field")))
})

test("Antilife Shell wards against non-Construct/non-Undead attackers", () => {
  const cast = castSpell({ characters: [milos, owlbear("owlbear"), ghoul("ghoul")], casterId: "milos", spell: spell("antilife-shell"), targets: [], d20: falls(), roll: falls() })
  const warded = find(cast.characters, "milos")
  assert.equal(attackModesFromSpells(owlbear("owlbear"), warded).some((m) => m.mode === "disadvantage"), true)
  assert.equal(attackModesFromSpells(ghoul("ghoul"), warded).length, 0)
})

test("True Seeing grants Truesight 120 ft and Nondetection blocks Divination", () => {
  const ts = castSpell({ characters: [lyra, branka], casterId: "lyra", spell: spell("true-seeing"), targets: ["branka"], d20: falls(), roll: falls() })
  assert.equal(sensesOf(find(ts.characters, "branka")).truesight, 120)

  const nd = castSpell({ characters: [lyra, branka], casterId: "lyra", spell: spell("nondetection"), targets: ["branka"], d20: falls(), roll: falls() })
  assert.equal(divinationBlockedBySpell(find(nd.characters, "branka")), true)
})

test("Glibness sets a d20 floor of 15 on Charisma checks", () => {
  const cast = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("glibness"), targets: [], d20: falls(), roll: falls() })
  const glib = find(cast.characters, "lyra")
  assert.equal(classD20Floor(glib, { kind: "skill", skill: "persuasion" }), 15)
  assert.equal(classD20Floor(glib, { kind: "ability", ability: "cha" }), 15)
  assert.equal(classD20Floor(glib, { kind: "skill", skill: "stealth" }), undefined)
})

test("Water Breathing and Water Walk grant underwater breathing and liquid walking", () => {
  const wb = castSpell({ characters: [lyra, branka], casterId: "lyra", spell: spell("water-breathing"), targets: ["lyra", "branka"], d20: falls(), roll: falls() })
  assert.equal(breathesWaterBySpell(find(wb.characters, "branka")), true)

  const ww = castSpell({ characters: [lyra, branka], casterId: "lyra", spell: spell("water-walk"), targets: ["branka"], d20: falls(), roll: falls() })
  assert.equal(swimsFree(find(ww.characters, "branka")), true)
})

test("Gaseous Form and Wind Walk grant flight, hover, B/P/S Resistance, Prone immunity, and bar attacks/casting", () => {
  const gf = castSpell({ characters: [lyra, branka], casterId: "lyra", spell: spell("gaseous-form"), targets: ["branka"], d20: falls(), roll: falls() })
  const misty = find(gf.characters, "branka")
  assert.equal(flySpeedOf(misty), 10)
  assert.equal(canHover(misty), true)
  assert.deepEqual(spellResistances(misty).sort(), ["bludgeoning", "piercing", "slashing"])
  assert.equal(immuneTo(misty, "prone"), true)
  assert.equal(saveModesFromSpells(misty, "con").some((m) => m.mode === "advantage"), true)
  assert.equal(cannotAttackBySpell(misty), true)
  assert.ok(spellBarsCasting(misty, spell("fireball")))

  const ww = castSpell({ characters: [milos, branka], casterId: "milos", spell: spell("wind-walk"), targets: ["branka"], d20: falls(), roll: falls() })
  assert.equal(flySpeedOf(find(ww.characters, "branka")), 300)
})

test("Alter Self switches between Natural Weapons (1d6 + spell mod) and Aquatic Adaptation via castAgain", () => {
  const cast = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("alter-self"), targets: [], choice: "weapons", d20: falls(), roll: falls() })
  const claws = attacksOf(find(cast.characters, "lyra")).find((a) => a.id === "unarmed-strike")
  assert.equal(claws?.name, "Natural Weapons (Alter Self)")
  assert.equal(claws?.damage[0]?.dice, "1d6 + 3")

  const aquatic = castAgain({ characters: cast.characters, casterId: "lyra", spellId: "alter-self", targets: [], choice: "aquatic", d20: falls(), roll: falls() })
  assert.equal(breathesWaterBySpell(find(aquatic.characters, "lyra")), true)
  assert.equal(swimsFree(find(aquatic.characters, "lyra")), true)
})

test("Mislead grants Invisible that drops on spellcasting while Concentration holds, Etherealness puts away, Time Stop rolls 1d4+1 turns, Gentle Repose preserves corpse, and Forbiddance burns Fiends", () => {
  const mis = castSpell({ characters: [lyra, owlbear("owlbear")], casterId: "lyra", spell: spell("mislead"), targets: [], d20: falls(), roll: falls() })
  assert.equal(hasCondition(find(mis.characters, "lyra"), "invisible"), true)
  const afterCast = castSpell({ characters: mis.characters, casterId: "lyra", spell: spell("fire-bolt"), targets: ["owlbear"], d20: falls(15), roll: falls(5) })
  assert.equal(hasCondition(find(afterCast.characters, "lyra"), "invisible"), false)
  assert.equal(find(afterCast.characters, "lyra").concentration?.spell, "mislead")

  const eth = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("etherealness"), targets: ["lyra"], d20: falls(), roll: falls() })
  assert.equal(isAway(find(eth.characters, "lyra")), true)

  const ts = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("time-stop"), targets: [], d20: falls(), roll: falls(3) })
  assert.equal(find(ts.characters, "lyra").spellEffects?.find((e) => e.spell === "time-stop")?.amount, 4)

  const gr = castSpell({ characters: [milos, { ...branka, hitPoints: 0, dead: true }], casterId: "milos", spell: spell("gentle-repose"), targets: ["branka"], d20: falls(), roll: falls() })
  assert.equal(corpsePreservedBySpell(find(gr.characters, "branka")), true)

  const caster = { ...milos, position: { x: 0, y: 0 } }
  const fiend = imp("imp", { position: { x: 20, y: 0 }, hitPoints: 60 })
  const forb = castSpell({ characters: [caster, fiend], casterId: "milos", spell: spell("forbiddance"), at: { x: 20, y: 0 }, choice: "fiend", damageType: "radiant", targets: [], d20: falls(), roll: falls() })
  const burned = spellsAtRoundEnd({ characters: forb.characters, d20: falls(), roll: falls(4, 4, 4, 4, 4) })
  assert.equal(find(burned.characters, "imp").hitPoints, 1)
})
