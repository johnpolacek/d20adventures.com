import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { InScene } from "../../src/sheet/attack-roll"
import { examineOf } from "../../src/sheet/examine"
import { hitOdds, percentOf, saveOdds } from "../../src/sheet/hit-odds"
import type { Sheet } from "../../src/sheet/sheet"

// Every expected number below was worked out by hand from the SRD 5.2.1 rules, not copied from the function's output.

const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`)

test("an attack hits on the faces that reach the Armor Class", () => {
  // +5 against 15 needs a 10: the 11 faces from 10 to 20.
  const plain = hitOdds({ bonus: 5, armorClass: 15 })
  near(plain.hit, 0.55)
  near(plain.critical, 0.05)
  assert.equal(plain.needs, 10)
  // The better of two dice misses only when both do: 1 − 0.45². The worse hits only when both do: 0.55².
  near(hitOdds({ bonus: 5, armorClass: 15, mode: "advantage" }).hit, 0.7975)
  near(hitOdds({ bonus: 5, armorClass: 15, mode: "disadvantage" }).hit, 0.3025)
  // Both dice must show a 20 for a Critical Hit with Disadvantage: 0.05². Either may with Advantage: 1 − 0.95².
  near(hitOdds({ bonus: 5, armorClass: 15, mode: "disadvantage" }).critical, 0.0025)
  near(hitOdds({ bonus: 5, armorClass: 15, mode: "advantage" }).critical, 0.0975)
})

test("a 20 always hits and a 1 always misses", () => {
  // Armor Class 30 is out of +5's reach, and the 20 hits it anyway.
  assert.deepEqual(hitOdds({ bonus: 5, armorClass: 30 }), { hit: 0.05, critical: 0.05, needs: 20 })
  // +10 reaches Armor Class 5 on any face, and the 1 misses anyway.
  assert.deepEqual(hitOdds({ bonus: 10, armorClass: 5 }), { hit: 0.95, critical: 0.05, needs: 2 })
})

test("a Champion's 19 is a Critical Hit, and hits whatever the Armor Class", () => {
  assert.deepEqual(hitOdds({ bonus: 0, armorClass: 25, criticalFrom: 19 }), { hit: 0.1, critical: 0.1, needs: 19 })
})

test("a save fails on the faces short of the DC, with no special 1 or 20", () => {
  // +2 against DC 13 saves on an 11: 10 faces save and 10 fail.
  const plain = saveOdds({ dc: 13, bonus: 2 })
  near(plain.fail, 0.5)
  assert.equal(plain.needs, 11)
  // Advantage is the target's: it fails only when both dice do.
  near(saveOdds({ dc: 13, bonus: 2, mode: "advantage" }).fail, 0.25)
  near(saveOdds({ dc: 13, bonus: 2, mode: "disadvantage" }).fail, 0.75)
  // +10 cannot fail DC 8, even on a 1. −1 cannot make DC 25, even on a 20.
  assert.deepEqual(saveOdds({ dc: 8, bonus: 10 }), { fail: 0, needs: 1 })
  assert.deepEqual(saveOdds({ dc: 25, bonus: -1 }), { fail: 1, needs: 21 })
})

test("odds that are not certain never read as 0 or 100", () => {
  assert.deepEqual([0, 0.0025, 0.55, 0.775, 0.9975, 1].map(percentOf), [0, 1, 55, 78, 99, 100])
})

const sheetOf = (path: string) => (JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }).sheet
const hero = (id: string, name: string, path: string): InScene => ({ id, name, type: "pc", sheet: sheetOf(path) })
// Thalbern, a level 1 Ranger: Dex 17 (+3), Proficiency Bonus +2. Longbow, Shortsword and Dagger are all +5.
const thalbern = hero("thalbern", "Thalbern", "the-midnight-summons/characters/thalbern.json")
// Lyra, a level 1 Wizard: Int 16 (+3), Str 8 (−1). Spell attack +5, spell save DC 13, Quarterstaff +1.
const lyra = hero("lyra", "Lyra Silvanus", "covert-cargo/characters/1749159962941.json")
// Milos, a level 1 Cleric: Wis 16 (+3), Str 10. Spell save DC 13, Quarterstaff +2.
const milos = hero("milos", "Milos Radan", "welcome-to-kordavos/characters/milos-radan.json")
// An Owlbear: Large Monstrosity, Armor Class 13, Dexterity save +1.
const owlbear: InScene = { id: "owlbear", name: "Owlbear", type: "npc", statBlock: "owlbear" }

test("an Owlbear examined: its Armor Class, its kind, and Thalbern's odds with the Longbow", () => {
  const seen = examineOf({ target: owlbear, viewer: thalbern, present: [thalbern, owlbear] })
  assert.equal(seen.armorClass, 13)
  assert.equal(seen.creature, "Large Monstrosity")
  assert.deepEqual([seen.immunities, seen.resistances, seen.vulnerabilities, seen.marks], [[], [], [], []])
  // +5 against 13 needs an 8: 13 faces of 20. One weapon is shown, the first of those that do as well.
  assert.equal(seen.odds.length, 1)
  const { name, kind, percent, critical, bonus, against, needs, mode } = seen.odds[0]
  assert.deepEqual({ name, kind, percent, critical, bonus, against, needs, mode }, { name: "Longbow", kind: "attack", percent: 65, critical: 5, bonus: 5, against: 13, needs: 8, mode: "normal" })
})

test("a Skeleton shrugs off Poison and breaks under Bludgeoning", () => {
  const seen = examineOf({ target: { id: "skeleton", name: "Skeleton", type: "npc", statBlock: "skeleton" }, present: [] })
  assert.deepEqual([seen.creature, seen.armorClass, seen.immunities, seen.resistances, seen.vulnerabilities], ["Medium Undead", 14, ["Poison"], [], ["Bludgeoning"]])
  // No one is looking, so there are no odds.
  assert.deepEqual(seen.odds, [])
})

test("a Prone target is easier with a blade and harder with a bow, and the blade comes first", () => {
  const prone: InScene = { ...owlbear, conditions: [{ id: "prone" }] }
  const seen = examineOf({ target: prone, viewer: thalbern, present: [thalbern, prone] })
  assert.deepEqual(
    seen.marks.map((mark) => [mark.name, mark.kind, mark.rule?.length]),
    [["Prone", "condition", 2]]
  )
  // With no floor a melee attack is made from beside the target: Advantage, 1 − 0.35² = 87.75%. The Longbow's
  // Disadvantage would be 0.65² = 42.25%. The reason is the engine's own, which says whose condition it is.
  const [first] = seen.odds
  assert.deepEqual([first.name, first.percent, first.mode, first.reasons], ["Shortsword", 88, "advantage", ["Owlbear Prone"]])
})

test("Bless adds its d4 to the odds, each face in turn", () => {
  const blessed: InScene = { ...thalbern, spellEffects: [{ spell: "bless", by: "milos" }] }
  // +6 to +9 against 13 needs a 7, 6, 5 or 4: 14, 15, 16 and 17 faces of 20, 15.5 on average, so 77.5%.
  const odds = examineOf({ target: owlbear, viewer: blessed, present: [blessed, owlbear] }).odds[0]
  // A 7 hits however the d4 falls, and a 4 when it falls on its 4.
  assert.deepEqual([odds.percent, odds.needs, odds.mayFrom, odds.adds], [78, 7, 4, ["Bless"]])
})

test("a caster is shown the likelier of their cantrip and their weapon first", () => {
  // Ray of Frost, +5 against 13: 65%. The Quarterstaff, +1, needs a 12: 9 faces, 45%.
  const wizard = examineOf({ target: owlbear, viewer: lyra, present: [lyra, owlbear] }).odds
  assert.deepEqual(
    wizard.map((odds) => [odds.name, odds.kind, odds.percent]),
    [
      ["Ray of Frost", "attack", 65],
      ["Quarterstaff", "attack", 45],
    ]
  )
  // Sacred Flame, a Dexterity save against DC 13 at +1: it saves on a 12, 9 faces, and fails on 11, 55%. The
  // Quarterstaff, +2, needs an 11: 10 faces, 50%.
  const cleric = examineOf({ target: owlbear, viewer: milos, present: [milos, owlbear] }).odds
  assert.deepEqual(
    cleric.map((odds) => [odds.name, odds.kind, odds.percent, odds.ability ?? null, odds.against, odds.needs]),
    [
      ["Sacred Flame", "save", 55, "Dexterity", 13, 12],
      ["Quarterstaff", "attack", 50, null, 13, 11],
    ]
  )
})

test("a Paralyzed target fails a Dexterity save outright", () => {
  const held: InScene = { ...owlbear, conditions: [{ id: "paralyzed" }] }
  const [first] = examineOf({ target: held, viewer: milos, present: [milos, held] }).odds
  assert.deepEqual([first.name, first.percent, first.reasons], ["Sacred Flame", 100, ["Paralyzed"]])
})

test("no odds against an ally, oneself, or one already down", () => {
  assert.deepEqual(examineOf({ target: lyra, viewer: thalbern, present: [thalbern, lyra] }).odds, [])
  assert.deepEqual(examineOf({ target: thalbern, viewer: thalbern, present: [thalbern] }).odds, [])
  const dead: InScene = { ...owlbear, dead: true }
  assert.deepEqual(examineOf({ target: dead, viewer: thalbern, present: [thalbern, dead] }).odds, [])
  // A hero's own Armor Class is still shown: Studded Leather 12 + Dex 3.
  assert.equal(examineOf({ target: thalbern, present: [thalbern] }).armorClass, 15)
})

test("one too far for a blade is shown the odds from close enough, and the bow that reaches comes first", () => {
  // 30 feet apart: beyond the Shortsword's reach, and past the Dagger's normal range of 20. The Longbow reaches.
  const from: InScene = { ...thalbern, position: { x: 0, y: 0 } }
  const far: InScene = { ...owlbear, position: { x: 30, y: 0 } }
  const seen = examineOf({ target: far, viewer: from, present: [from, far] })
  assert.equal(seen.feet !== undefined && seen.feet <= 30 && seen.feet >= 20, true)
  assert.deepEqual([seen.odds[0].name, seen.odds[0].percent, seen.odds[0].barred], ["Longbow", 65, undefined])
  // A Fighter with only a Warhammer, Str 16 (+3) and Proficiency +2: +5 against 13, 65% once in reach.
  const branka: InScene = { ...hero("branka", "Branka Stoneveil", "welcome-to-kordavos/characters/branka-stoneveil.json"), position: { x: 0, y: 0 } }
  const [only] = examineOf({ target: far, viewer: branka, present: [branka, far] }).odds
  assert.deepEqual([only.name, only.percent, only.barred], ["Warhammer", 65, "Out Of Reach"])
})
