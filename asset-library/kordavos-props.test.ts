import assert from "node:assert/strict"
import { test } from "node:test"
import { parseSet, type StagingSpecInput } from "@d20/stage"
import { SETS, STAGINGS } from "@d20/stage/sets"
import { builtPlay, playedLook } from "./play"
import { emptyJoran, storyProps } from "./kordavos-props"

async function visit(encounter: string, ...changes: string[]) {
  const staging = (await STAGINGS["welcome-to-kordavos/" + encounter]()) as StagingSpecInput
  const result = await builtPlay(await SETS[staging.set](), staging, playedLook(staging.set)!, { changes })
  const room = parseSet(result.set)
  const art = (result.staging as StagingSpecInput).cast.find((c) => c.id === "joran-antonov")?.art
  const swaps = Object.keys(room.materials).filter((name) => name.startsWith("story-"))
  return { room, swaps, art, shot: result.staging.shot }
}

test("Warehouse 14 keeps the seat hidden until the padlock opens and respects lost cargo", async () => {
  const closed = await visit("mystery-cargo")
  assert.ok(closed.room.objects.some((o) => o.id === "chained-crate"))
  assert.deepEqual(closed.swaps, [])
  for (const lock of ["unlocked", "broken"]) {
    const opened = await visit("mystery-cargo", "chained-crate-padlock:" + lock)
    assert.equal(opened.shot, "oathStone")
    assert.ok(opened.room.shots.oathStone)
    assert.deepEqual(opened.swaps, ["story-oath-stone-stone"])
  }
  const lost = await visit("mystery-cargo", "crate-lost", "chained-crate-padlock:broken")
  assert.ok(!lost.room.objects.some((o) => o.id === "chained-crate"))
  assert.deepEqual(lost.swaps, [])
})

test("Joran, the altar and the hero never inherit the next turn’s Key", async () => {
  const placed = await visit("final-confrontation", "key-on-altar")
  assert.equal(placed.shot, "offering")
  assert.equal(placed.art?.front, emptyJoran.front)
  assert.ok(placed.swaps.length)
  const taken = await visit("final-confrontation", "key-transferred")
  assert.equal(taken.art?.back, emptyJoran.back)
  assert.deepEqual(taken.swaps, [])
  const first = await visit("final-confrontation")
  assert.notEqual(first.art?.front, emptyJoran.front)
  assert.deepEqual(first.swaps, [])
})

test("The map and case leave the lectern together, and only discovered books appear", async () => {
  const lot = await visit("a-relic-of-old-valkara")
  assert.ok(lot.swaps.includes("story-valkaran-map-map"))
  assert.ok(lot.swaps.includes("story-valkaran-case-tube"))
  assert.deepEqual((await visit("the-winning-bid")).swaps, [])
  assert.equal(storyProps["the-winning-bid"].scrollcase, storyProps["face-to-face-with-silverhand"].scrollcase)
  assert.deepEqual((await visit("the-rangers-quarters", "ranger-door-open")).swaps, [])
  const niche = await visit("the-rangers-quarters", "ranger-door-open", "ranger-niche-open")
  assert.equal(niche.shot, "journal")
  const [x, y, z] = niche.room.shots.journal.position
  assert.ok(z >= niche.room.camera.min[2])
  assert.ok(niche.room.rooms.some(({ box }) => x > box[0] && x < box[3] && y > box[1] && y < box[4] && z > box[2] && z < box[5]))
  assert.ok(niche.swaps.includes("story-antonov-journal-jet"))
  const study = "thaddeus-blackthorns-private-chambers"
  assert.deepEqual((await visit(study)).swaps, [])
  assert.ok((await visit(study, "mahogany-desk-drawer:open")).swaps.includes("story-blackthorn-ledger-jet"))
})
