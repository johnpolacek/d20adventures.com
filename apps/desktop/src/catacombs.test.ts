import assert from "node:assert/strict"
import { test } from "node:test"
import { roomChanges } from "@d20/gm-core/story/room-changes"
import { awake, undergroundChanges } from "./catacombs"

const scene = (order: number, encounterId: string, ...facts: string[]) => ({
  encounterId,
  order,
  sceneFacts: facts.map((id) => ({ id, text: id })),
})

test("The two underground approaches meet at one arch and never reveal a future route", () => {
  const door = scene(1, "the-sealed-door")
  const hall = scene(2, "big-empty")
  const temple = scene(3, "forgotten-temple")
  const final = scene(4, "final-confrontation")
  const placed = scene(5, "final-confrontation", "key-on-altar")
  const bypass = [door, temple, final, placed]
  const main = [door, hall, temple, final, placed]
  assert.equal(undergroundChanges(door, bypass), "")
  assert.equal(undergroundChanges(door, bypass, temple.encounterId), "priest-stair")
  assert.equal(undergroundChanges(door, main, hall.encounterId), "")
  for (const turn of [temple, final]) {
    assert.equal(undergroundChanges(turn, bypass), "priest-stair")
    assert.equal(undergroundChanges(turn, main), "")
  }
  assert.equal(undergroundChanges(placed, main), "key-on-altar")
  assert.equal(undergroundChanges(placed, bypass), "priest-stair,key-on-altar")
})

test("A warning about the dead leaves them hidden until a settled rise or their first action", () => {
  assert.equal(awake(scene(1, "big-empty", "bats-warned")), false)
  assert.equal(awake(scene(2, "big-empty", "wardens-awake")), true)
  assert.equal(awake({ ...scene(3, "big-empty"), story: [{ kind: "action", actor: "ancient-undead-2", text: "", by: { step: "npc" } }] }), true)
  assert.equal(awake(scene(4, "forgotten-temple", "wardens-awake")), false)
})

test("Public puzzle snapshots and the powder clock are scoped to the turn on screen", () => {
  const maze = "through-the-labyrinth",
    seal = "the-sealed-door"
  const state = {
    puzzles: {
      [maze + ":shifting-tunnel-fork"]: { status: "solved" as const, successes: 2, attempts: 0 },
      [seal + ":ley-line-seal"]: { status: "failed" as const, attempts: 2 },
    },
  }
  assert.deepEqual(roomChanges(maze, state), { roomChanges: ["shifting-tunnel-fork:solved"] })
  assert.deepEqual(roomChanges(seal, state), { roomChanges: ["ley-line-seal:failed"] })
  assert.deepEqual(roomChanges("big-empty", state), {})
  const turns = ["", "fuse-burning", "fuse-out"].map((fact, i) => scene(i, "into-the-catacombs", fact))
  assert.deepEqual(
    turns.map((t) => undergroundChanges(t, turns)),
    ["unlit", "fuse-burning", "fuse-out"]
  )
})

test("Taking the Key off the altar does not put it back in Joran’s hand on replay", () => {
  const start = scene(1, "final-confrontation")
  const placed = scene(2, "final-confrontation", "key-on-altar")
  const taken = scene(3, "final-confrontation")
  const history = [start, placed, taken]
  assert.equal(undergroundChanges(start, history), "")
  assert.equal(undergroundChanges(placed, history), "key-on-altar")
  assert.equal(undergroundChanges(taken, history), "key-transferred")
})
