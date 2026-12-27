import assert from "node:assert/strict"
import { test } from "node:test"
import { SETS, STAGINGS } from "@d20/stage/sets"
import { parseSet, buildSetGeometry } from "@d20/stage/spec/build"
import { createStubLibrary } from "@d20/stage/materials/library"
import { alternativeFor, alternativesFor } from "./alternatives"
import { KORDAVOS_EARLIER } from "./looks"
import { builtPlay, playedLook } from "./play"

const changes = [
  "ranger-door-open", "ranger-niche-open", "private-study-door:open", "mahogany-desk-drawer:open",
  "drakovan-vault-door:open", "drakovan-archive-ledger:read", "blackthorn-ledger:read",
]
const layout = (set: ReturnType<typeof parseSet>) => buildSetGeometry(set, createStubLibrary(set.materials)).footprints

test("Masquerade preserves the house, every opening, and the secrets on a closed visit", async () => {
  let encounters = 0, views = 0
  for (const [id, load] of Object.entries(STAGINGS)) {
    if (!id.startsWith("welcome-to-kordavos/")) continue
    const scene = await load() as { set: string; shots?: object; shot?: string }
    const kept = KORDAVOS_EARLIER[scene.set]
    if (!kept?.mansion) continue
    encounters++
    assert.equal(playedLook(scene.set)?.buildId, "opus-5.6")
    assert.equal(alternativeFor(scene.set)?.id, "masquerade")
    const base = await SETS[scene.set]()
    const before = parseSet(base)
    const original = await alternativesFor(scene.set).find((c) => c.id === "original")!.load()
    assert.equal(original.look.buildId, "original")
    const visit = async (changes?: string[], opening = scene.shot) => {
      const build = await builtPlay(base, scene, kept, { tier: "balanced", changes })
      if (scene.set.endsWith("ballroom-drake")) {
        const cast = (build.staging as { cast: Array<{ id: string; height: number; facing: number }> }).cast
        const drake = cast.find(c => c.id === "forest-drake")!
        assert.equal(drake.height, 1.24)
        assert.equal(drake.facing, 51)
        assert.equal(cast.some(c => c.id === "seraphina-valtor"), id.endsWith("/the-speech"))
        assert.equal(cast.some(c => c.id === "covenant-assassin"), id.endsWith("/death-to-the-murderer"))
      }
      const set = parseSet(build.set)
      assert.deepEqual(set.marks, before.marks)
      assert.deepEqual(layout(set), layout(before))
      assert.equal((build.staging as { shot?: string }).shot, opening)
      const room = set.rooms![0]
      assert.ok(room.probe?.reflections && room.spots?.length)
      assert.ok(room.spots.length + room.lights.length + 1 <= 10)
      return set
    }
    const closed = await visit()
    views += Object.keys({ ...closed.shots, ...scene.shots }).length
    assert.deepEqual(closed.shots, before.shots)
    if (scene.set.endsWith("ballroom")) assert.ok(!closed.objects.some(o => o.type === "cage"))
    if (id.endsWith("the-rangers-quarters")) {
      const door = await visit(["ranger-door-open"], "quarters")
      const niche = await visit(changes, "journal")
      assert.ok(door.shots.quarters)
      assert.ok(niche.objects.length > door.objects.length)
    }
    if (id.endsWith("the-lavish-corridor")) assert.deepEqual((await visit(changes)).objects, closed.objects)
    if (id.endsWith("private-chambers")) {
      assert.ok(!(await visit(["tapestry-hidden-door:found"])).shots.cot)
      const disarmed = await visit(["desk-lightning-ward:disarmed", "desk-drawer-lock:unlocked"])
      const sprung = await visit(["desk-lightning-ward:sprung"])
      const drawer = await visit(["mahogany-desk-drawer:open"], "desk")
      assert.ok(disarmed.objects.length < sprung.objects.length && sprung.objects.length < drawer.objects.length)
      assert.ok((await visit(changes, "cot")).shots.cot)
    }
    if (id.endsWith("the-wine-cellar")) {
      assert.equal((await visit(["hidden-alcove-latch:found"])).objects.length, closed.objects.length + 1)
      const unlatched = await visit(["bottle-latch:pulled"], "farRack")
      const opened = await visit(changes, "farRack")
      assert.ok(opened.objects.length > unlatched.objects.length && unlatched.objects.length > closed.objects.length)
    }
    assert.deepEqual(parseSet(base), before)
  }
  assert.equal(encounters, 11)
  assert.equal(views, 75)
})
