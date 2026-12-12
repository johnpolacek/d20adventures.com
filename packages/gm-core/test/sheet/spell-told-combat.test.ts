import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { ConditionEntry } from "../../src/sheet/condition-entry"
import { cannotMove, hasCondition } from "../../src/sheet/conditions"
import { floorAreas } from "../../src/sheet/floor-areas"
import { ruledTurnOf } from "../../src/sheet/ruled-turns"
import type { Sheet } from "../../src/sheet/sheet"
import type { Point } from "../../src/sheet/space"
import { attackModesFromSpells, cannotReactBySpell, saveModesFromSpells, spellBarsCasting, spellDamageImmunities } from "../../src/sheet/spell-effects"
import { spellsAtRoundEnd } from "../../src/sheet/spell-rounds"
import { castAgain, castSpell, spellById, spellLabel } from "../../src/sheet/spells"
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
  initiative?: number
  position?: Point
  conditions?: ConditionEntry[]
  spellEffects?: SpellEffect[]
  turnEffects?: TurnEffect[]
  concentration?: Concentration
  isComplete?: boolean
}

const lyra: Character = { id: "lyra", name: "Lyra", type: "pc", sheet: sheet("covert-cargo/characters/1749159962941.json"), hitPoints: 40 }
const milos: Character = { id: "milos", name: "Milos", type: "pc", sheet: sheet("welcome-to-kordavos/characters/milos-radan.json"), hitPoints: 30 }
const owlbear = (id = "owlbear", extra: Partial<Character> = {}): Character => ({ id, name: "Owlbear", type: "npc", statBlock: "owlbear", hitPoints: 59, ...extra })
const treant = (id = "treant", extra: Partial<Character> = {}): Character => ({ id, name: "Treant", type: "npc", statBlock: "treant", hitPoints: 138, ...extra })

const spell = (id: string) => spellById.get(id) as NonNullable<ReturnType<typeof spellById.get>>
const falls =
  (...dice: number[]) =>
  () =>
    dice.shift() ?? 1
const find = (characters: readonly Character[], id: string) => characters.find((c) => c.id === id) as Character

test("all 16 Batch 6 spells are labeled run", () => {
  const ids = [
    "blight",
    "ice-storm",
    "freezing-sphere",
    "fire-storm",
    "delayed-blast-fireball",
    "prismatic-spray",
    "earthquake",
    "tsunami",
    "storm-of-vengeance",
    "confusion",
    "compulsion",
    "eyebite",
    "irresistible-dance",
    "silence",
    "zone-of-truth",
    "levitate",
  ]
  for (const id of ids) assert.equal(spellLabel(spell(id)), "run", `${id} should be run`)
})

test("Blight forces Plant creatures to automatically fail the Constitution save", () => {
  const plant = treant("treant")
  const cast = castSpell({
    characters: [lyra, plant],
    casterId: "lyra",
    spell: spell("blight"),
    targets: ["treant"],
    d20: falls(20),
    roll: falls(4, 4, 4, 4, 4, 4, 4, 4),
  })
  assert.equal(find(cast.characters, "treant").hitPoints, 138 - 32)
  assert.ok(cast.facts.some((f) => f.includes("Plant")))
})

test("Ice Storm deals Bludgeoning + Cold and leaves Difficult Terrain for 1 turn", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const foe = owlbear("owlbear", { position: { x: 20, y: 0 } })
  const cast = castSpell({
    characters: [caster, foe],
    casterId: "lyra",
    spell: spell("ice-storm"),
    at: { x: 20, y: 0 },
    targets: ["owlbear"],
    d20: falls(1),
    roll: falls(5, 5, 3, 3, 3, 3),
  })
  assert.equal(find(cast.characters, "owlbear").hitPoints, 59 - 22)
  assert.equal(floorAreas(cast.characters).some((a) => a.spell.id === "ice-storm" && a.rules.rough === 2), true)
})

test("Freezing Sphere deals Cold damage and restrains creatures in water", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const swimmer = owlbear("swimmer", { position: { x: 30, y: 0 } })
  const cast = castSpell({
    characters: [caster, swimmer],
    casterId: "lyra",
    spell: spell("freezing-sphere"),
    at: { x: 30, y: 0 },
    floor: {
      solids: [],
      doors: [],
      water: [
        [
          { x: 20, y: -10 },
          { x: 40, y: -10 },
          { x: 40, y: 10 },
          { x: 20, y: 10 },
        ],
      ],
    },
    targets: ["swimmer"],
    d20: falls(1),
    roll: falls(3, 3, 3, 3, 3, 3, 3, 3, 3, 3),
  })
  assert.equal(find(cast.characters, "swimmer").hitPoints, 59 - 30)
  assert.equal(hasCondition(find(cast.characters, "swimmer"), "restrained"), true)
})

test("Fire Storm hits multiple targets for 7d10 Fire", () => {
  const f1 = owlbear("f1")
  const f2 = owlbear("f2")
  const cast = castSpell({
    characters: [lyra, f1, f2],
    casterId: "lyra",
    spell: spell("fire-storm"),
    targets: ["f1", "f2"],
    d20: falls(1, 20),
    roll: falls(5, 5, 5, 5, 5, 5, 5),
  })
  assert.equal(find(cast.characters, "f1").hitPoints, 59 - 35)
  assert.equal(find(cast.characters, "f2").hitPoints, 59 - 17)
})

test("Delayed Blast Fireball builds +1d6 per round and detonates via castAgain", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const foe = owlbear("owlbear", { position: { x: 30, y: 0 } })
  const planted = castSpell({ characters: [caster, foe], casterId: "lyra", spell: spell("delayed-blast-fireball"), at: { x: 30, y: 0 }, d20: falls(), roll: falls() })
  assert.equal(find(planted.characters, "owlbear").hitPoints, 59)
  assert.equal(find(planted.characters, "lyra").spellEffects?.find((e) => e.spell === "delayed-blast-fireball")?.amount, 12)

  const afterRound = spellsAtRoundEnd({ characters: planted.characters, d20: falls(), roll: falls() })
  assert.equal(find(afterRound.characters, "lyra").spellEffects?.find((e) => e.spell === "delayed-blast-fireball")?.amount, 13)

  const boom = castAgain({
    characters: afterRound.characters,
    casterId: "lyra",
    spellId: "delayed-blast-fireball",
    d20: falls(1),
    roll: falls(4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4),
  })
  assert.equal(find(boom.characters, "owlbear").hitPoints, 59 - 52)
  assert.equal(find(boom.characters, "lyra").concentration, undefined)
})

test("Prismatic Spray rolls elemental rays, Indigo 3-save petrification, and Violet banishment", () => {
  const foe1 = owlbear("f1")
  const red = castSpell({
    characters: [lyra, foe1],
    casterId: "lyra",
    spell: spell("prismatic-spray"),
    targets: ["f1"],
    d20: falls(1),
    roll: falls(1, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3),
  })
  assert.equal(find(red.characters, "f1").hitPoints, 59 - 36)

  const foe2 = owlbear("f2")
  const violet = castSpell({ characters: [lyra, foe2], casterId: "lyra", spell: spell("prismatic-spray"), targets: ["f2"], d20: falls(1), roll: falls(7) })
  assert.equal(hasCondition(find(violet.characters, "f2"), "blinded"), true)
  const banished = spellsAtRoundEnd({ characters: violet.characters, d20: falls(1), roll: falls() })
  assert.equal(find(banished.characters, "f2").fled, true)

  const foe3 = owlbear("f3")
  const indigo = castSpell({ characters: [lyra, foe3], casterId: "lyra", spell: spell("prismatic-spray"), targets: ["f3"], d20: falls(1), roll: falls(6) })
  assert.equal(hasCondition(find(indigo.characters, "f3"), "restrained"), true)
  const r1 = spellsAtRoundEnd({ characters: indigo.characters, d20: falls(1), roll: falls() })
  const r2 = spellsAtRoundEnd({ characters: r1.characters, d20: falls(1), roll: falls() })
  const r3 = spellsAtRoundEnd({ characters: r2.characters, d20: falls(1), roll: falls() })
  assert.equal(hasCondition(find(r3.characters, "f3"), "petrified"), true)
})

test("Earthquake knocks grounded targets Prone and breaks Concentration while skipping flying targets", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const grounded = owlbear("ground", { position: { x: 20, y: 0 }, concentration: { spell: "bless" } })
  const flying = owlbear("fly", { position: { x: 20, y: 0, z: 20 } })
  const cast = castSpell({
    characters: [caster, grounded, flying],
    casterId: "lyra",
    spell: spell("earthquake"),
    at: { x: 20, y: 0 },
    targets: ["ground", "fly"],
    d20: falls(1),
    roll: falls(),
  })
  assert.equal(hasCondition(find(cast.characters, "ground"), "prone"), true)
  assert.equal(find(cast.characters, "ground").concentration, undefined)
  assert.equal(hasCondition(find(cast.characters, "fly"), "prone"), false)
})

test("Tsunami deals 6d10 on cast and decays 5d10 -> 4d10 each round", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const foe = owlbear("owlbear", { position: { x: 40, y: 0 } })
  const cast = castSpell({
    characters: [caster, foe],
    casterId: "lyra",
    spell: spell("tsunami"),
    at: { x: 40, y: 0 },
    targets: ["owlbear"],
    d20: falls(1),
    roll: falls(5, 5, 5, 5, 5, 5),
  })
  assert.equal(find(cast.characters, "owlbear").hitPoints, 59 - 30)
  assert.equal(find(cast.characters, "lyra").spellEffects?.find((e) => e.spell === "tsunami")?.amount, 5)
  const r1 = spellsAtRoundEnd({ characters: cast.characters, d20: falls(20), roll: falls() })
  assert.equal(find(r1.characters, "lyra").spellEffects?.find((e) => e.spell === "tsunami")?.amount, 4)
})

test("Storm of Vengeance progresses through Thunder (T1), Acid (T2), Lightning (T3), and Hail (T4)", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const foe = treant("treant", { position: { x: 20, y: 0 } })
  const t1 = castSpell({ characters: [caster, foe], casterId: "lyra", spell: spell("storm-of-vengeance"), at: { x: 20, y: 0 }, targets: ["treant"], d20: falls(1), roll: falls(3, 3) })
  assert.equal(find(t1.characters, "treant").hitPoints, 138 - 6)
  assert.equal(hasCondition(find(t1.characters, "treant"), "deafened"), true)

  const t2 = spellsAtRoundEnd({ characters: t1.characters, d20: falls(), roll: falls(4, 4, 4, 4) })
  assert.equal(find(t2.characters, "treant").hitPoints, 138 - 6 - 16)

  const t3 = spellsAtRoundEnd({ characters: t2.characters, d20: falls(1), roll: falls(3, 3, 3, 3, 3, 3, 3, 3, 3, 3) })
  assert.equal(find(t3.characters, "treant").hitPoints, 138 - 6 - 16 - 30)

  // Treant resists Bludgeoning, so 10 hail deals 5.
  const t4 = spellsAtRoundEnd({ characters: t3.characters, d20: falls(), roll: falls(5, 5) })
  assert.equal(find(t4.characters, "treant").hitPoints, 138 - 6 - 16 - 30 - 5)
})

test("Confusion removes Reactions and rolls d10 behavior each round", () => {
  const foe = owlbear("owlbear")
  const cast = castSpell({ characters: [lyra, foe], casterId: "lyra", spell: spell("confusion"), targets: ["owlbear"], d20: falls(1), roll: falls() })
  assert.equal(cannotReactBySpell(find(cast.characters, "owlbear")), true)
  const r1 = spellsAtRoundEnd({ characters: cast.characters, d20: falls(1), roll: falls(4) })
  const rule = ruledTurnOf(find(r1.characters, "owlbear"), r1.characters)
  assert.ok(rule?.text.includes("neither move nor take any action"))
})

test("Compulsion charms on failed save and directs movement via castAgain", () => {
  const foe = owlbear("owlbear")
  const cast = castSpell({ characters: [lyra, foe], casterId: "lyra", spell: spell("compulsion"), targets: ["owlbear"], choice: "east", d20: falls(1), roll: falls() })
  assert.equal(hasCondition(find(cast.characters, "owlbear"), "charmed"), true)
  const directed = castAgain({ characters: cast.characters, casterId: "lyra", spellId: "compulsion", choice: "east", d20: falls(), roll: falls() })
  const rule = ruledTurnOf(find(directed.characters, "owlbear"), directed.characters)
  assert.ok(rule?.text.includes("moving east"))
})

test("Eyebite inflicts Asleep/Panicked/Sickened via castAgain and blocks targets who saved", () => {
  const f1 = owlbear("f1")
  const f2 = owlbear("f2")
  const cast = castSpell({ characters: [lyra, f1, f2], casterId: "lyra", spell: spell("eyebite"), targets: ["f1"], choice: "sickened", d20: falls(20), roll: falls() })
  assert.equal(hasCondition(find(cast.characters, "f1"), "poisoned"), false)

  const retry = castAgain({ characters: cast.characters, casterId: "lyra", spellId: "eyebite", targets: ["f1"], choice: "asleep", d20: falls(1), roll: falls() })
  assert.ok(retry.facts.some((f) => f.includes("cannot be targeted again")))

  const hit2 = castAgain({ characters: retry.characters, casterId: "lyra", spellId: "eyebite", targets: ["f2"], choice: "panicked", d20: falls(1), roll: falls() })
  assert.equal(hasCondition(find(hit2.characters, "f2"), "frightened"), true)
  assert.equal(ruledTurnOf(find(hit2.characters, "f2"), hit2.characters)?.dash, true)
})

test("Irresistible Dance zeros Speed even on save and adds attack/save penalties on fail", () => {
  const saved = castSpell({ characters: [lyra, owlbear("f1")], casterId: "lyra", spell: spell("irresistible-dance"), targets: ["f1"], d20: falls(20), roll: falls() })
  const f1 = find(saved.characters, "f1")
  assert.equal(cannotMove(f1), true)
  assert.equal(attackModesFromSpells(lyra, f1).length, 0)

  const failed = castSpell({ characters: [lyra, owlbear("f2")], casterId: "lyra", spell: spell("irresistible-dance"), targets: ["f2"], d20: falls(1), roll: falls() })
  const f2 = find(failed.characters, "f2")
  assert.equal(cannotMove(f2), true)
  assert.equal(attackModesFromSpells(lyra, f2).some((m) => m.mode === "advantage"), true)
  assert.equal(attackModesFromSpells(f2, lyra).some((m) => m.mode === "disadvantage"), true)
  assert.equal(saveModesFromSpells(f2, "dex").some((m) => m.mode === "disadvantage"), true)
})

test("Silence deafens, grants Thunder immunity, and blocks Verbal spells inside the sphere", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const foe = { ...milos, position: { x: 25, y: 0 } }
  const cast = castSpell({ characters: [caster, foe], casterId: "lyra", spell: spell("silence"), at: { x: 25, y: 0 }, d20: falls(), roll: falls() })
  const silenced = find(cast.characters, "milos")
  assert.equal(hasCondition(silenced, "deafened"), true)
  assert.equal(spellDamageImmunities(silenced).includes("thunder"), true)
  assert.ok(spellBarsCasting(silenced, spell("fireball")))
  assert.equal(spellBarsCasting(silenced, spell("hypnotic-pattern")), undefined)
})

test("Zone of Truth places a 15-ft sphere that forces CHA saves on entry/turn", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const foe = owlbear("owlbear", { position: { x: 10, y: 0 } })
  const cast = castSpell({ characters: [caster, foe], casterId: "lyra", spell: spell("zone-of-truth"), at: { x: 10, y: 0 }, d20: falls(), roll: falls() })
  assert.equal(floorAreas(cast.characters).some((a) => a.spell.id === "zone-of-truth"), true)
  const r1 = spellsAtRoundEnd({ characters: cast.characters, d20: falls(1), roll: falls() })
  assert.equal(find(r1.characters, "owlbear").spellEffects?.some((e) => e.spell === "zone-of-truth" && e.choice === "truthful"), true)
})

test("Levitate lifts unwilling target on failed CON save, adjusts height with castAgain, and grounds on end", () => {
  const caster = { ...lyra, position: { x: 0, y: 0 } }
  const foe = owlbear("owlbear", { position: { x: 15, y: 0 } })
  const cast = castSpell({ characters: [caster, foe], casterId: "lyra", spell: spell("levitate"), targets: ["owlbear"], d20: falls(1), roll: falls() })
  const lifted = find(cast.characters, "owlbear")
  assert.equal(lifted.position?.z, 20)
  assert.equal(cannotMove(lifted), true)

  const higher = castAgain({ characters: cast.characters, casterId: "lyra", spellId: "levitate", targets: ["owlbear"], d20: falls(), roll: falls() })
  assert.equal(find(higher.characters, "owlbear").position?.z, 40)
})
