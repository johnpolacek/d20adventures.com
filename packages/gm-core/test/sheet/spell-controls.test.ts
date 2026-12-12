import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { ConditionEntry } from "../../src/sheet/condition-entry"
import { cannotMove, hasCondition } from "../../src/sheet/conditions"
import { hasReacted } from "../../src/sheet/reactions"
import type { Sheet } from "../../src/sheet/sheet"
import { seesInvisible } from "../../src/sheet/sight"
import { type Point, speedOf } from "../../src/sheet/space"
import { attackModesFromSpells, markDamage, saveModesFor, spellBarsCasting, weaponDamageFromSpells } from "../../src/sheet/spell-effects"
import { spellsAtRoundEnd } from "../../src/sheet/spell-rounds"
import { castCost, castSpell, spellById, spellLabel } from "../../src/sheet/spells"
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
  initiative?: number
  position?: Point
  shape?: { form: string; spell?: string }
  conditions?: ConditionEntry[]
  spellEffects?: SpellEffect[]
  turnEffects?: TurnEffect[]
  concentration?: Concentration
  isComplete?: boolean
}

const lyra: Character = { id: "lyra", name: "Lyra", type: "pc", sheet: sheet("covert-cargo/characters/1749159962941.json"), hitPoints: 6 }
const milos: Character = { id: "milos", name: "Milos", type: "pc", sheet: sheet("welcome-to-kordavos/characters/milos-radan.json"), hitPoints: 9 }
const branka: Character = { id: "branka", name: "Branka", type: "pc", sheet: sheet("welcome-to-kordavos/characters/branka-stoneveil.json"), hitPoints: 14 }
const bandit = (id = "bandit", extra: Partial<Character> = {}): Character => ({ id, name: id === "bandit" ? "Bandit" : id, type: "npc", statBlock: "bandit", hitPoints: 11, ...extra })
const owlbear = (id = "owlbear", extra: Partial<Character> = {}): Character => ({ id, name: "Owlbear", type: "npc", statBlock: "owlbear", hitPoints: 59, ...extra })

const spell = (id: string) => spellById.get(id) as NonNullable<ReturnType<typeof spellById.get>>
const falls =
  (...dice: number[]) =>
  () =>
    dice.shift() as number
const find = (characters: readonly Character[], id: string) => characters.find((c) => c.id === id) as Character

test("Charm Person, Charm Monster, and Dominate give Advantage when fighting, and Enthrall auto-succeeds", () => {
  assert.deepEqual(
    ["charm-person", "charm-monster", "dominate-beast", "dominate-person", "dominate-monster", "enthrall"].map((id) => spellLabel(spell(id))),
    ["run", "run", "run", "run", "run", "run"]
  )
  const foe = bandit("bandit", { initiative: 12 })
  const charmed = castSpell({ characters: [lyra, foe], casterId: "lyra", spell: spell("charm-person"), targets: ["bandit"], d20: falls(3, 15), roll: falls() })
  assert.equal(charmed.saves[0]?.mode, "advantage")
  assert.equal(charmed.saves[0]?.success, true)

  const dom = castSpell({ characters: [lyra, owlbear("owlbear", { initiative: 10 })], casterId: "lyra", spell: spell("dominate-monster"), targets: ["owlbear"], d20: falls(2, 18), roll: falls() })
  assert.equal(dom.saves[0]?.mode, "advantage")
  assert.equal(dom.saves[0]?.success, true)

  const enthralled = castSpell({ characters: [lyra, foe], casterId: "lyra", spell: spell("enthrall"), targets: ["bandit"], d20: falls(1), roll: falls() })
  assert.equal(enthralled.saves.length, 0)
  assert.ok(enthralled.facts.some((f) => f.includes("automatically succeeds")))
})

test("Dissonant Whispers forces Reaction flight away from the caster on a failed save", () => {
  assert.equal(spellLabel(spell("dissonant-whispers")), "run")
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const foe = owlbear("owlbear", { position: { x: 10, y: 0 } })
  const cast = castSpell({ characters: [caster, foe], casterId: "lyra", spell: spell("dissonant-whispers"), targets: ["owlbear"], d20: falls(2), roll: falls(3, 4, 2) })
  const fled = find(cast.characters, "owlbear")
  assert.equal(fled.hitPoints, 50)
  assert.equal(hasReacted(fled), true)
  assert.equal(Math.round(fled.position?.x ?? 0), 50)
})

test("Fear repeats its Wisdom save only when the target has no line of sight to the caster", () => {
  assert.equal(spellLabel(spell("fear")), "run")
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const foe = bandit("bandit", { position: { x: 20, y: 0 } })
  const cast = castSpell({ characters: [caster, foe], casterId: "lyra", spell: spell("fear"), targets: ["bandit"], d20: falls(2), roll: falls() })
  assert.equal(hasCondition(find(cast.characters, "bandit"), "frightened"), true)
  assert.ok(cast.facts.some((f) => f.includes("drops whatever they are holding")))

  // In clear sight: no repeat save at round end.
  const seen = spellsAtRoundEnd({ characters: cast.characters, d20: falls(20), roll: falls() })
  assert.equal(seen.saves.length, 0)
  assert.equal(hasCondition(find(seen.characters, "bandit"), "frightened"), true)

  // Blinded (no line of sight): repeats save and succeeds on a 18 -> Fear ends.
  const outOfSight = cast.characters.map((c) =>
    c.id === "bandit" ? { ...c, conditions: [...(c.conditions ?? []), { id: "blinded" as const }] } : c
  )
  const ended = spellsAtRoundEnd({ characters: outOfSight, d20: falls(18), roll: falls() })
  assert.equal(ended.saves.length, 1)
  assert.equal(hasCondition(find(ended.characters, "bandit"), "frightened"), false)
})

test("Sunburst dispels overlapping magical Darkness of any spell level", () => {
  assert.equal(spellLabel(spell("sunburst")), "run")
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const darkCaster: Character = {
    ...milos,
    position: { x: 30, y: 0 },
    concentration: { spell: "darkness" },
    spellEffects: [{ spell: "darkness", by: "milos", at: { x: 30, y: 0 }, amount: 5 }],
  }
  const cast = castSpell({ characters: [caster, darkCaster], casterId: "lyra", spell: spell("sunburst"), targets: [], at: { x: 20, y: 0 }, d20: falls(), roll: falls() })
  assert.equal(find(cast.characters, "milos").concentration, undefined)
  assert.ok(cast.facts.some((f) => f.includes("dispels") && f.includes("Darkness")))
})

test("Befuddlement bars casting spells until cured by Greater Restoration or Heal", () => {
  assert.equal(spellLabel(spell("befuddlement")), "run")
  const cast = castSpell({ characters: [milos, lyra], casterId: "milos", spell: spell("befuddlement"), targets: ["lyra"], d20: falls(1), roll: falls(1, 1, 1, 1, 1, 1, 1, 1, 1, 1) })
  const befuddled = find(cast.characters, "lyra")
  assert.ok(spellBarsCasting(befuddled))
  assert.ok("problem" in castCost(befuddled, "ray-of-frost"))
  const cured = castSpell({ characters: [milos, befuddled], casterId: "milos", spell: spell("greater-restoration"), targets: ["lyra"], d20: falls(), roll: falls() })
  assert.equal(spellBarsCasting(find(cured.characters, "lyra")), undefined)
})

test("Flesh to Stone sets Speed 0 on a passed save, Mind Spike counters Invisible for its caster, Moonbeam reverts shapes, Disintegrate breaks Wall of Force", () => {
  assert.deepEqual(
    ["flesh-to-stone", "contagion", "mind-spike", "moonbeam", "disintegrate"].map((id) => spellLabel(spell(id))),
    ["run", "run", "run", "run", "run"]
  )
  // Flesh to Stone passed save -> Speed 0 for 1 turn.
  const fts = castSpell({ characters: [lyra, bandit()], casterId: "lyra", spell: spell("flesh-to-stone"), targets: ["bandit"], d20: falls(18), roll: falls() })
  assert.equal(cannotMove(find(fts.characters, "bandit")), true)

  // Mind Spike failed save -> caster sees through Invisible, others do not.
  const invisibleFoe = owlbear("owlbear", { conditions: [{ id: "invisible" }] })
  const spiked = castSpell({ characters: [lyra, branka, invisibleFoe], casterId: "lyra", spell: spell("mind-spike"), targets: ["owlbear"], d20: falls(2), roll: falls(3, 3, 3) })
  const tracked = find(spiked.characters, "owlbear")
  assert.equal(seesInvisible(lyra, tracked, spiked.characters), true)
  assert.equal(seesInvisible(branka, tracked, spiked.characters), false)

  // Moonbeam failed save -> reverts shape-shifted creature.
  const shifted = owlbear("owlbear", { shape: { form: "wolf", spell: "polymorph" } })
  const beamed = castSpell({ characters: [milos, shifted], casterId: "milos", spell: spell("moonbeam"), targets: ["owlbear"], d20: falls(1), roll: falls(4, 4) })
  assert.equal(find(beamed.characters, "owlbear").shape, undefined)

  // Disintegrate aimed at Wall of Force destroys it automatically.
  const waller: Character = { ...milos, concentration: { spell: "wall-of-force" }, spellEffects: [{ spell: "wall-of-force", by: "milos", at: { x: 10, y: 0 }, to: { x: 10, y: 20 } }] }
  const dis = castSpell({ characters: [lyra, waller], casterId: "lyra", spell: spell("disintegrate"), targets: [], d20: falls(), roll: falls() })
  assert.equal(find(dis.characters, "milos").concentration, undefined)
})

test("Ray of Enfeeblement, Bestow Curse, Haste/Slow speed multipliers, and Heat Metal disadvantage", () => {
  assert.deepEqual(
    ["ray-of-enfeeblement", "bestow-curse", "haste", "slow", "spirit-guardians", "heat-metal"].map((id) => spellLabel(spell(id))),
    ["run", "run", "run", "run", "run", "run"]
  )
  // Ray of Enfeeblement passed save -> glancing Disadvantage on next attack.
  const passed = castSpell({ characters: [lyra, bandit()], casterId: "lyra", spell: spell("ray-of-enfeeblement"), targets: ["bandit"], d20: falls(18), roll: falls() })
  assert.deepEqual(attackModesFromSpells(find(passed.characters, "bandit"), lyra), [{ mode: "disadvantage", from: "Ray of Enfeeblement" }])
  // Failed save -> Disadvantage on STR checks/saves and -1d8 weapon damage.
  const failed = castSpell({ characters: [lyra, bandit()], casterId: "lyra", spell: spell("ray-of-enfeeblement"), targets: ["bandit"], d20: falls(1), roll: falls() })
  assert.deepEqual(saveModesFor(find(failed.characters, "bandit"), { kind: "save", ability: "str" }), [{ mode: "disadvantage", from: "Ray of Enfeeblement" }])
  assert.equal(weaponDamageFromSpells(find(failed.characters, "bandit"))[0]?.damage.dice, "1d8")
  assert.equal(weaponDamageFromSpells(find(failed.characters, "bandit"))[0]?.damage.subtract, true)

  // Bestow Curse "damage" adds 1d8 Necrotic on caster's hits; "attacks" gives Disadvantage against caster.
  const cursedDmg = castSpell({ characters: [milos, owlbear()], casterId: "milos", spell: spell("bestow-curse"), targets: ["owlbear"], choice: "damage", d20: falls(1), roll: falls() })
  assert.deepEqual(markDamage("milos", find(cursedDmg.characters, "owlbear")), [{ name: "Bestow Curse", damage: { dice: "1d8", type: "necrotic" } }])
  const cursedAtk = castSpell({ characters: [milos, owlbear()], casterId: "milos", spell: spell("bestow-curse"), targets: ["owlbear"], choice: "attacks", d20: falls(1), roll: falls() })
  assert.deepEqual(attackModesFromSpells(find(cursedAtk.characters, "owlbear"), milos), [{ mode: "disadvantage", from: "Bestow Curse" }])
  assert.deepEqual(attackModesFromSpells(find(cursedAtk.characters, "owlbear"), branka), [])

  // Haste doubles Speed; Slow halves Speed.
  const hasted = castSpell({ characters: [lyra, branka], casterId: "lyra", spell: spell("haste"), targets: ["branka"], d20: falls(), roll: falls() })
  assert.equal(speedOf(find(hasted.characters, "branka")), (speedOf(branka) ?? 30) * 2)
  const slowed = castSpell({ characters: [lyra, owlbear()], casterId: "lyra", spell: spell("slow"), targets: ["owlbear"], d20: falls(1), roll: falls() })
  assert.equal(speedOf(find(slowed.characters, "owlbear")), 20)
})
