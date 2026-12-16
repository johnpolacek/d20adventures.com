import assert from "node:assert/strict"
import test from "node:test"
import { figureConditions, syncFigureConditions } from "./stage-conditions"

const hero = { id: "pc", name: "Lyra Silvanus" }

test("marks belong to spell recipients, including only the burning side of Heat Metal", () => {
  const caster = { ...hero, concentration: { spell: "bless" }, spellEffects: [{ spell: "heat-metal" }, { spell: "freezing-sphere" }] }
  assert.deepEqual(figureConditions(caster), [])
  assert.deepEqual(figureConditions({ ...hero, spellEffects: [{ spell: "heat-metal", choice: "burning" }] }), ["burning"])
  assert.deepEqual(figureConditions({ ...hero, spellEffects: [{ spell: "ray-of-frost" }] }), ["frozen"])
  assert.deepEqual(figureConditions({ ...hero, conditions: [{ id: "restrained", spell: "freezing-sphere" }] }), ["frozen"])
  assert.deepEqual(figureConditions({ ...hero, conditions: [{ id: "restrained", spell: "web" }] }), [])
})

test("revelation suppresses the veil and leaves other conditions in place", () => {
  const c = { ...hero, conditions: [{ id: "invisible" }, { id: "poisoned" }, { id: "poisoned" }] }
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
