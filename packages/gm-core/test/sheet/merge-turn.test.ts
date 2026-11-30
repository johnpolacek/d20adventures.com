import assert from "node:assert/strict"
import { test } from "node:test"
import { startFocus } from "../../src/sheet/focus"
import { diffCharacters, mergeTurnFields } from "../../src/story/merge-turn"

type C = { id: string; hp: number }
const turn = { story: ["a"], characters: [{ id: "branka", hp: 10 }, { id: "milos", hp: 8 }, { id: "dmitri", hp: 12 }] as C[] }

test("two heroes' merges keep each other's beats and characters", () => {
  const afterBranka = { ...turn, ...mergeTurnFields(turn, { appendStory: ["b1"], patchCharacters: [{ id: "branka", character: { id: "branka", hp: 9 } }] }) }
  const afterMilos = { ...afterBranka, ...mergeTurnFields(afterBranka, { appendStory: ["m1"], patchCharacters: [{ id: "milos", character: { id: "milos", hp: 7 } }] }) }
  assert.deepEqual(afterMilos.story, ["a", "b1", "m1"])
  assert.deepEqual(afterMilos.characters.map((c) => c.hp), [9, 7, 12])
  assert.deepEqual(mergeTurnFields(turn, {}), {})
  // A character the beat brought in joins the cast.
  assert.deepEqual(mergeTurnFields(turn, { patchCharacters: [{ id: "wolf", character: { id: "wolf", hp: 5 } }] }).characters?.map((c) => c.id), ["branka", "milos", "dmitri", "wolf"])
})

test("a merge starts combat but never ends it", () => {
  const started = mergeTurnFields({ ...turn, mode: "exploration" as const }, { mode: "combat", patchCharacters: [{ id: "dmitri", character: { id: "dmitri", hp: 12, initiative: 18 } as C }] })
  assert.equal(started.mode, "combat")
  assert.equal(started.characters?.[0].id, "dmitri")
  assert.equal("mode" in mergeTurnFields({ ...turn, mode: "combat" as const }, { mode: "exploration" }), false)
})

test("a merge sets a focus moment keeping who it pulled in, pulls a hero in, and clears it", () => {
  const going = { ...turn, focus: { ...startFocus({ id: "barok", kind: "npc", label: "Barok" }), pulled: ["branka"] } }
  assert.deepEqual(mergeTurnFields(going, { focus: { set: startFocus({ id: "barok", kind: "npc", label: "Barok" }, "milos") } }).focus?.pulled, ["branka", "milos"])
  assert.deepEqual(mergeTurnFields(going, { focus: { pullIn: "milos" } }).focus?.pulled, ["branka", "milos"])
  assert.equal("focus" in mergeTurnFields(going, { focus: { pullIn: "branka" } }), false)
  assert.equal("focus" in mergeTurnFields(turn, { focus: { pullIn: "milos" } }), false)
  const cleared = mergeTurnFields(going, { focus: { set: null } })
  assert.equal("focus" in cleared && cleared.focus, undefined)
})

test("diffCharacters names only the characters that changed", () => {
  assert.deepEqual(diffCharacters(turn.characters, [{ id: "branka", hp: 10 }, { id: "milos", hp: 5 }, { id: "dmitri", hp: 12 }]), [{ id: "milos", character: { id: "milos", hp: 5 } }])
})
