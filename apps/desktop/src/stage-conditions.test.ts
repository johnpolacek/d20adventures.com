import assert from "node:assert/strict"
import test from "node:test"
import { activeMagic, figureConditions, syncFigureConditions } from "./stage-conditions"

const hero = { id: "pc", name: "Lyra Silvanus" }

test("marks belong to spell recipients, including only the burning side of Heat Metal", () => {
  const caster = { ...hero, concentration: { spell: "bless" }, spellEffects: [{ spell: "heat-metal" }, { spell: "freezing-sphere" }] }
  assert.deepEqual(figureConditions(caster), [])
  assert.deepEqual(figureConditions({ ...hero, spellEffects: [{ spell: "heat-metal", choice: "burning" }] }), ["burning"])
  assert.deepEqual(figureConditions({ ...hero, spellEffects: [{ spell: "ray-of-frost" }] }), ["frozen"])
  assert.deepEqual(figureConditions({ ...hero, conditions: [{ id: "restrained", spell: "freezing-sphere" }] }), ["frozen"])
  assert.deepEqual(figureConditions({ ...hero, conditions: [{ id: "restrained", spell: "web" }] }), [])
})

test("hiding wears no invisibility veil, while spells and features do and revelation clears it", () => {
  assert.deepEqual(figureConditions({ ...hero, conditions: [{ id: "invisible" }] }), [])
  assert.deepEqual(figureConditions({ ...hero, conditions: [{ id: "invisible", feature: "ranger-natures-veil" }] }), ["invisible"])
  const c = { ...hero, conditions: [{ id: "invisible", spell: "invisibility" }, { id: "poisoned" }, { id: "poisoned" }] }
  assert.deepEqual(figureConditions(c), ["invisible", "poisoned"])
  assert.deepEqual(figureConditions({ ...c, spellEffects: [{ spell: "faerie-fire" }] }), ["poisoned"])
  assert.deepEqual(figureConditions({ ...c, dead: true }), [])
  assert.deepEqual(figureConditions({ ...c, fled: true }), [])
})

test("a new snapshot replaces and clears all marks, also for a cast member matched by name", () => {
  const marks = new Map<string, readonly string[]>()
  const stage = {
    cast: [{ id: "lyra", name: hero.name, role: "", art: { front: "" }, x: 0, z: 0, ry: 0, height: 1.8, walk: 0, walking: false, stride: 0 }],
    setConditions: (id: string, keys: readonly string[]) => marks.set(id, keys),
  }
  syncFigureConditions(stage, [{ ...hero, turnEffects: [{ id: "burning" }], spellEffects: [{ spell: "bless" }] }])
  assert.deepEqual(marks.get("lyra"), ["burning", "blessed"])
  syncFigureConditions(stage, [{ ...hero, conditions: [{ id: "petrified" }, { id: "stunned" }] }])
  assert.deepEqual(marks.get("lyra"), ["petrified", "stunned"])
  syncFigureConditions(stage, [])
  assert.deepEqual(marks.get("lyra"), [])
})

test("a ward follows the recipient, a wall stays on the floor, a dismissed summon leaves", () => {
  const cast = [{ id: "lyra" }]
  const ward = { spell: "shield", by: hero.id, expiresAtSeconds: 6 }
  const wall = { spell: "wall-of-fire", by: hero.id, at: { x: 0, y: 0 }, to: { x: 30, y: 0 } }
  const dragon = { id: "spirit", name: "Dragon", position: { x: 15, y: 5 }, master: { id: hero.id, spell: "summon-dragon", summoned: true as const } }
  const active = activeMagic(cast, [{ ...hero, spellEffects: [ward, wall] }, dragon])
  assert.deepEqual(active.map(e => e.kind), ["summon", "ward", "wall"])
  assert.equal(active[1].bearer, "lyra")
  assert.deepEqual(active[2].at, [0, 0])
  assert.ok(active[2].to![0] > 9)
  assert.deepEqual(activeMagic(cast, [{ ...hero, spellEffects: [ward] }, { ...dragon, master: { ...dragon.master, dismissed: true } }], 6), [])
  assert.deepEqual(activeMagic(cast, [{ ...hero, conditions: [{ id: "invisible", spell: "invisibility" }], spellEffects: [ward] }]), [])
  assert.equal(activeMagic(cast, [{ ...hero, conditions: [{ id: "invisible" }], spellEffects: [ward] }]).length, 1)
})
