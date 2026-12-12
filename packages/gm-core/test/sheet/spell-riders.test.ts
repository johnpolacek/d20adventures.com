import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { ConditionEntry } from "../../src/sheet/condition-entry"
import { atRoundStart, withHealing } from "../../src/sheet/death"
import { attackModesFrom } from "../../src/sheet/conditions"
import { opportunityAttacks } from "../../src/sheet/reactions"
import type { Sheet } from "../../src/sheet/sheet"
import { canSee, lightAt, seesInvisible } from "../../src/sheet/sight"
import { type Point, speedOf } from "../../src/sheet/space"
import { attackModesFromSpells, spellEffectsAtRoundStart } from "../../src/sheet/spell-effects"
import { castSpell, spellById, spellLabel } from "../../src/sheet/spells"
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
  position?: Point
  conditions?: ConditionEntry[]
  spellEffects?: SpellEffect[]
  turnEffects?: TurnEffect[]
  concentration?: Concentration
  isComplete?: boolean
}

// Lyra, Wizard L1 (INT 16): DC 13, spell attack +5.
const lyra: Character = { id: "lyra", name: "Lyra", type: "pc", sheet: sheet("covert-cargo/characters/1749159962941.json"), hitPoints: 6 }
// Milos, Cleric L1 (WIS 16): DC 13, spell attack +5.
const milos: Character = { id: "milos", name: "Milos", type: "pc", sheet: sheet("welcome-to-kordavos/characters/milos-radan.json"), hitPoints: 9 }
// Branka, Fighter L1.
const branka: Character = { id: "branka", name: "Branka", type: "pc", sheet: sheet("welcome-to-kordavos/characters/branka-stoneveil.json"), hitPoints: 14 }
// Bandit (AC 12, HP 11, DEX +1, Speed 30) and Owlbear (AC 13, HP 59, Speed 40).
const bandit = (id = "bandit", extra: Partial<Character> = {}): Character => ({ id, name: id === "bandit" ? "Bandit" : id, type: "npc", statBlock: "bandit", hitPoints: 11, ...extra })
const owlbear = (id = "owlbear", extra: Partial<Character> = {}): Character => ({ id, name: "Owlbear", type: "npc", statBlock: "owlbear", hitPoints: 59, ...extra })

const spell = (id: string) => spellById.get(id) as NonNullable<ReturnType<typeof spellById.get>>
const falls =
  (...dice: number[]) =>
  () =>
    dice.shift() as number
const find = (characters: readonly Character[], id: string) => characters.find((c) => c.id === id) as Character

test("Chill Touch blocks all Hit Point healing until its turn expires", () => {
  assert.equal(spellLabel(spell("chill-touch")), "run")
  const hit = castSpell({ characters: [lyra, owlbear()], casterId: "lyra", spell: spell("chill-touch"), targets: ["owlbear"], attackDice: [15], d20: falls(), roll: falls(7) })
  const struck = find(hit.characters, "owlbear")
  assert.equal(struck.hitPoints, 52)
  assert.deepEqual(struck.spellEffects, [{ spell: "chill-touch", by: "lyra", turns: 1 }])
  // Direct withHealing is blocked.
  assert.equal(withHealing(struck, 10).hitPoints, 52)
  // Cure Wounds is also blocked and reports it.
  const healed = castSpell({ characters: [milos, struck], casterId: "milos", spell: spell("cure-wounds"), targets: ["owlbear"], d20: falls(), roll: falls(6) })
  assert.equal(find(healed.characters, "owlbear").hitPoints, 52)
  assert.ok(healed.facts.some((f) => f.includes("cannot regain hit points")))
  // After one round starts, Chill Touch expires and healing works again.
  const after = atRoundStart(struck)
  assert.equal(after.spellEffects, undefined)
  assert.equal(withHealing(after, 5).hitPoints, 57)
})

test("Shocking Grasp bars Opportunity Attacks until the target's next turn starts", () => {
  assert.equal(spellLabel(spell("shocking-grasp")), "run")
  const hero = { ...lyra, position: { x: 0, y: 0 } }
  const foe = bandit("bandit", { position: { x: 5, y: 0 } })
  // Before Shocking Grasp, Bandit gets an Opportunity Attack when Lyra walks away.
  assert.equal(opportunityAttacks({ mover: hero, from: { x: 0, y: 0 }, to: { x: 20, y: 0 }, everyone: [hero, foe] }).length, 1)
  const hit = castSpell({ characters: [hero, foe], casterId: "lyra", spell: spell("shocking-grasp"), targets: ["bandit"], attackDice: [12], d20: falls(), roll: falls(5) })
  const shocked = find(hit.characters, "bandit")
  assert.equal(shocked.hitPoints, 6)
  assert.deepEqual(shocked.spellEffects, [{ spell: "shocking-grasp", by: "lyra", turns: 1 }])
  // Opportunity Attack is blocked.
  assert.equal(opportunityAttacks({ mover: hero, from: { x: 0, y: 0 }, to: { x: 20, y: 0 }, everyone: [hero, shocked] }).length, 0)
  // Next round it expires and Opportunity Attacks resume.
  const recovered = spellEffectsAtRoundStart(shocked)
  assert.equal(opportunityAttacks({ mover: hero, from: { x: 0, y: 0 }, to: { x: 20, y: 0 }, everyone: [hero, recovered] }).length, 1)
})

test("Ray of Frost reduces target Speed by 10 feet until the next round", () => {
  assert.equal(spellLabel(spell("ray-of-frost")), "run")
  const bear = owlbear()
  assert.equal(speedOf(bear), 40)
  const hit = castSpell({ characters: [lyra, bear], casterId: "lyra", spell: spell("ray-of-frost"), targets: ["owlbear"], attackDice: [12], d20: falls(), roll: falls(6) })
  const chilled = find(hit.characters, "owlbear")
  assert.equal(chilled.hitPoints, 53)
  assert.equal(speedOf(chilled), 30)
  assert.equal(speedOf(spellEffectsAtRoundStart(chilled)), 40)
})

test("Faerie Fire, Starry Wisp, and Shining Smite cancel Invisible benefits and shed light", () => {
  assert.deepEqual(
    ["faerie-fire", "starry-wisp", "shining-smite"].map((id) => spellLabel(spell(id))),
    ["run", "run", "run"]
  )
  const unseenFoe = bandit("bandit", { position: { x: 10, y: 0 }, conditions: [{ id: "invisible" }] })
  const spotter = { ...branka, position: { x: 0, y: 0 } }
  // Without outline, Branka cannot see the Invisible bandit and suffers Disadvantage.
  assert.equal(seesInvisible(spotter, unseenFoe, [spotter, unseenFoe]), false)
  assert.equal(canSee(spotter, unseenFoe, [spotter, unseenFoe]), false)
  assert.ok(attackModesFrom(spotter, unseenFoe, false, [spotter, unseenFoe]).some((m) => m.mode === "disadvantage"))

  // Starry Wisp outlines on hit: reveals Invisible, emits 10 ft Dim Light, expires in 1 turn.
  const wisp = castSpell({ characters: [lyra, unseenFoe], casterId: "lyra", spell: spell("starry-wisp"), targets: ["bandit"], attackDice: [15], d20: falls(), roll: falls(4) })
  const lit = find(wisp.characters, "bandit")
  assert.equal(seesInvisible(spotter, lit, [spotter, lit]), true)
  assert.equal(canSee(spotter, lit, [spotter, lit]), true)
  // Neither attack Advantage for the Invisible bandit nor Disadvantage against it applies.
  assert.deepEqual(attackModesFrom(spotter, lit, false, [spotter, lit]), [])
  assert.deepEqual(attackModesFrom(lit, spotter, false, [spotter, lit]), [])
  assert.equal(lightAt({ x: 15, y: 0 }, [spotter, lit], "dark"), "dim")

  // Faerie Fire: Advantage on attacks against outlined foe (unless attacker is Blinded), cancels Invisible.
  const ff = castSpell({ characters: [milos, unseenFoe], casterId: "milos", spell: spell("faerie-fire"), targets: ["bandit"], d20: falls(2), roll: falls() })
  const outlined = find(ff.characters, "bandit")
  assert.equal(seesInvisible(spotter, outlined, [spotter, outlined]), true)
  assert.deepEqual(attackModesFromSpells(spotter, outlined), [{ mode: "advantage", from: "Faerie Fire" }])
  const blindedSpotter = { ...spotter, conditions: [{ id: "blinded" as const }] }
  assert.deepEqual(attackModesFromSpells(blindedSpotter, outlined), [])

  // Shining Smite: cancels Invisible and sheds 5 ft Bright Light.
  const smitten = { ...unseenFoe, spellEffects: [{ spell: "shining-smite", by: "milos", turns: 10 }] }
  assert.equal(seesInvisible(spotter, smitten, [spotter, smitten]), true)
  assert.equal(lightAt({ x: 10, y: 0 }, [spotter, smitten], "dark"), "bright")
})

test("Ice Knife explodes hit or miss, catching the target and all creatures within 5 feet, with upcasting", () => {
  assert.equal(spellLabel(spell("ice-knife")), "run")
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const b1 = bandit("b1", { position: { x: 20, y: 0 } })
  const b2 = bandit("b2", { position: { x: 25, y: 0 } }) // within 5 ft of b1
  const b3 = bandit("b3", { position: { x: 40, y: 0 } }) // 20 ft away, safe

  // Miss on the attack roll (d20 = 2 -> 7 vs AC 12), yet the shard still explodes at level 2 (3d6 Cold: 4+5+3 = 12).
  // b1 fails Dex save (2+1=3 vs DC 13), b2 succeeds (15+1=16 vs DC 13).
  const cast = castSpell({
    characters: [caster, b1, b2, b3],
    casterId: "lyra",
    spell: spell("ice-knife"),
    targets: ["b1"],
    level: 2,
    attackDice: [2],
    d20: falls(2, 15),
    roll: falls(4, 5, 3),
  })
  assert.equal(cast.attack?.roll.hit, false)
  assert.deepEqual(
    cast.saves.map((s) => [s.target, s.success]),
    [
      ["b1", false],
      ["b2", true],
    ]
  )
  assert.equal(find(cast.characters, "b1").dead, true)
  assert.equal(find(cast.characters, "b2").hitPoints, 11)
  assert.equal(find(cast.characters, "b3").hitPoints, 11)
})

test("Chromatic Orb leaps on matching d8s up to the slot level, never targeting the same creature twice", () => {
  assert.equal(spellLabel(spell("chromatic-orb")), "run")
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const g1 = owlbear("g1", { position: { x: 20, y: 0 } })
  const g2 = owlbear("g2", { position: { x: 35, y: 0 } }) // 15 ft from g1
  const g3 = owlbear("g3", { position: { x: 50, y: 0 } }) // 15 ft from g2

  // Level 1: 3d8 rolls [4, 4, 2] -> matches! Leaps once to g2, rolls [6, 6, 1] -> matches again, but level 1 caps at 1 leap.
  const lvl1 = castSpell({
    characters: [caster, g1, g2, g3],
    casterId: "lyra",
    spell: spell("chromatic-orb"),
    targets: ["g1"],
    choice: "fire",
    level: 1,
    attackDice: [15],
    d20: falls(15),
    roll: falls(4, 4, 2, 6, 6, 1),
  })
  assert.equal(lvl1.rays?.length, 2)
  assert.equal(find(lvl1.characters, "g1").hitPoints, 59 - 10)
  assert.equal(find(lvl1.characters, "g2").hitPoints, 59 - 13)
  assert.equal(find(lvl1.characters, "g3").hitPoints, 59)

  // Level 2: 4d8 rolls [3, 3, 2, 1] -> leaps to g2 ([5, 5, 1, 2]) -> leaps to g3 ([1, 2, 3, 4]).
  const lvl2 = castSpell({
    characters: [caster, g1, g2, g3],
    casterId: "lyra",
    spell: spell("chromatic-orb"),
    targets: ["g1"],
    choice: "lightning",
    level: 2,
    attackDice: [15],
    d20: falls(15, 15),
    roll: falls(3, 3, 2, 1, 5, 5, 1, 2, 1, 2, 3, 4),
  })
  assert.equal(lvl2.rays?.length, 3)
  assert.equal(find(lvl2.characters, "g1").hitPoints, 59 - 9)
  assert.equal(find(lvl2.characters, "g2").hitPoints, 59 - 13)
  assert.equal(find(lvl2.characters, "g3").hitPoints, 59 - 10)

  // Distinct d8s [1, 2, 3]: no leap.
  const noLeap = castSpell({
    characters: [caster, g1, g2],
    casterId: "lyra",
    spell: spell("chromatic-orb"),
    targets: ["g1"],
    choice: "cold",
    level: 1,
    attackDice: [15],
    d20: falls(),
    roll: falls(1, 2, 3),
  })
  assert.equal(noLeap.rays, undefined)
  assert.equal(find(noLeap.characters, "g1").hitPoints, 59 - 6)
  assert.equal(find(noLeap.characters, "g2").hitPoints, 59)
})
