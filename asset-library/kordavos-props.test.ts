import assert from "node:assert/strict"
import { test } from "node:test"
import { existsSync, readFileSync } from "node:fs"
import { AnimationMixer, Bone, Group } from "three"
import { authoredBodyClips } from "@d20/stage/figures/body-language"
import { authoredStory } from "@d20/gm-core/story/authored"
import { parseSet, type StagingSpecInput } from "@d20/stage"
import { SETS, STAGINGS } from "@d20/stage/sets"
import { KORDAVOS_EARLIER, type Look } from "./looks"
import { builtPlay, playedLook } from "./play"
import { emptyJoran, storyProps } from "./kordavos-props"

async function visit(encounter: string, ...changes: string[]) {
  return visitWith(encounter, undefined, ...changes)
}
async function visitWith(encounter: string, look: Look | undefined, ...changes: string[]) {
  const adventure = encounter === "well-met" ? "the-road-to-kordavos" : ["the-crate", "nightfall-at-the-pier"].includes(encounter) ? "covert-cargo" : "welcome-to-kordavos"
  const staging = (await STAGINGS[adventure + "/" + encounter]()) as StagingSpecInput
  const result = await builtPlay(await SETS[staging.set](), staging, look ?? playedLook(staging.set)!, { changes })
  const room = parseSet(result.set)
  const art = (result.staging as StagingSpecInput).cast.find((c) => c.id === "joran-antonov")?.art
  const swaps = Object.keys(room.materials).filter((name) => name.startsWith("story-"))
  return { room, swaps, art, shot: result.staging.shot }
}

test("The pier reveals the seat only on the opened turn and preserves the floor obstacle", async () => {
  for (const lock of ["unlocked", "broken"]) {
    const opened = await visit("the-crate", "crate-iron-lock:" + lock)
    assert.equal(opened.shot, "oathStone")
    assert.ok(opened.room.objects.some(o => o.id === "shipment"))
    assert.deepEqual(opened.swaps, ["story-oath-stone-stone"])
  }
  const closed = await visit("the-crate", "crate-shipping-tally:found")
  assert.equal(closed.room.shots.oathStone, undefined)
  assert.deepEqual(closed.swaps, [])
})

test("A crate moved off the tug by day is not in its cabin at nightfall", async () => {
  const aboard = (room: Awaited<ReturnType<typeof visit>>["room"]) => room.objects.some((o) => o.id === "shipment")
  assert.ok(aboard((await visit("nightfall-at-the-pier")).room))
  assert.ok(!aboard((await visit("nightfall-at-the-pier", "crate-lost")).room))
})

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
  // Opus 5.6's auction lectern models its own folded map and chained case; the earlier Codex 6 lectern swaps them via story props.
  const opusLot = await visit("a-relic-of-old-valkara")
  assert.ok(opusLot.room.objects.some((o) => o.type === "aucLectern" && o.lot === "map"))
  const lot = await visitWith("a-relic-of-old-valkara", KORDAVOS_EARLIER["realm-of-myr/black-market-auction-relic"])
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

test("the two gestures in the Shipment intro play on the actual cast", async t => {
  const staging = (await STAGINGS["covert-cargo/the-shipment"]()) as StagingSpecInput
  const built = await builtPlay(await SETS[staging.set](), staging, playedLook(staging.set)!, { tier: "balanced" })
  const cast = (built.staging as StagingSpecInput).cast
  const source = readFileSync("content/settings/realm-of-myr/adventures/covert-cargo/encounters/the-shipment.md", "utf8")
  const intro = authoredStory(source.split("## Intro")[1].split("## GM Notes")[0])
  const cues = intro.filter(b => b.gesture || b.posture)
  assert.equal(cues.length, 2)
  for (const cue of cues) {
    const actor = cast.find(c => c.name === cue.who || c.id === cue.who)
    const path = actor?.figure?.model
    assert.ok(path)
    // Local art is not committed. Read only the glTF joint tree, without decoding skin or textures.
    if (!existsSync("." + path)) return t.skip("Local cast models unavailable")
    const file = readFileSync("." + path)
    const gltf = JSON.parse(file.toString("utf8", 20, 20 + file.readUInt32LE(12)))
    const nodes: Bone[] = gltf.nodes.map((n: { name?: string }) => Object.assign(new Bone(), { name: n.name ?? "" }))
    nodes.forEach((b, i) => {
      const n = gltf.nodes[i]
      if (n.translation) b.position.fromArray(n.translation)
      if (n.rotation) b.quaternion.fromArray(n.rotation)
      if (n.scale) b.scale.fromArray(n.scale)
      for (const child of n.children ?? []) b.add(nodes[child])
    })
    const root = new Group()
    root.add(...nodes.filter(b => !b.parent))
    const clips = authoredBodyClips([], new AnimationMixer(root), path.split("/").at(-2))
    const action = clips[(cue.gesture ?? cue.posture)!]
    assert.ok(action?.getClip().tracks.length, cue.who)
  }
})

test("the shrine stone is lifted only in the discovered room, including after a replay", async () => {
  const stone = async (...changes: string[]) => (await visit("well-met", ...changes)).room.objects.find(p => p.id === "offering-stone")
  const closed = await stone()
  const found = await stone("shrine-offering-hollow:found")
  assert.ok(closed?.type === "box" && found?.type === "box")
  assert.notDeepEqual(found.at, closed.at)
  assert.deepEqual(await stone(), closed)
})
