import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { TurnRecord } from "@d20/gm-core"
import { moveBeats, type StoryBeat } from "@d20/gm-core/story/beats"
import { placedScript } from "../scripts/placement-check"
import type { Round } from "../scripts/scene-judge"
import { encounterFloor } from "./floor"
import { newlyMisplaced, spotLog, stoodAt, watchSpots } from "./spot-watch"

const floor = (await encounterFloor("the-disturbance"))!
const crate = floor.places.find((place) => place.id === "crate")!.at
const lyraAt = floor.cast.find((member) => member.id === "lyra")!.at
const lyra = (position: { x: number; y: number }) => ({ id: "lyra", name: "Lyra", type: "pc", hitPoints: 10, healthPercent: 100, position })
const turn = (characters: object[], story: StoryBeat[] = [], more: object = {}) => ({ _id: "t1", order: 2, encounterId: "the-disturbance", characters, story, ...more }) as unknown as TurnRecord

test("an action that leaves Lyra in the crate is told once, as it happens", async () => {
  const before = stoodAt(turn([lyra(lyraAt)]))
  const after = turn([lyra(crate)])
  assert.deepEqual((await newlyMisplaced(before, stoodAt(after)!)).map((spot) => spot.kind), ["solid"])
  assert.deepEqual(await newlyMisplaced(stoodAt(after), stoodAt(after)!), [])
  assert.deepEqual(await newlyMisplaced(undefined, stoodAt(turn([lyra(lyraAt)]))!), [])
})

test("play keeps each one in a log beside the save", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-spots-"))
  try {
    const file = join(dir, "misplaced.log")
    await watchSpots(spotLog(file), undefined, turn([lyra(crate)]))
    await watchSpots(spotLog(file), undefined, turn([lyra(lyraAt)]))
    assert.match(readFileSync(file, "utf8"), /^\S+ the-disturbance round 2: Lyra stands in .+\n$/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("the placement judge reads where each one stood before, during and after the round", () => {
  const by = { step: "reply" as const, character: "lyra" }
  const story: StoryBeat[] = [...moveBeats(by, "lyra", [lyraAt, { x: crate.x - 5, y: crate.y }]), { kind: "action", by, actor: "lyra", text: "Lyra kneels by the crate." }]
  const { characters } = turn([lyra({ x: crate.x - 5, y: crate.y })])
  const script = placedScript({ order: 2, encounterId: "the-disturbance", story, characters } as Round, floor)
  assert.match(script, /as the round opened[^#]+- Lyra/)
  assert.match(script, /\[The game moves Lyra, now at .+\]\nLyra kneels by the crate\./)
  assert.match(script, /as the round closed[^#]+- Lyra, at /)
})
