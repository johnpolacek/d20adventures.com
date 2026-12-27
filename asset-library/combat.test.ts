import { spellDirection } from "@d20/gm-core/story/spell-visual"
import { backgrounds } from "@d20/srd/backgrounds"
import { classes } from "@d20/srd/classes"
import { equipmentById } from "@d20/srd/equipment"
import { attackWeapon, isWeapon, rangedWeapon, throwable, weaponIds } from "@d20/stage/figures/armory"
import assert from "node:assert/strict"
import test from "node:test"
import type { Stage } from "@d20/stage"
import { FIGURES, STAGINGS } from "@d20/stage/sets"
import { stagingSpecSchema } from "@d20/stage/spec/staging"
import { PerspectiveCamera, Vector3 } from "three"
import { castPreview, combatOutcome, combatScene, combatScenes, secondTarget } from "./combat"
import { effectCard, spellCoverage, weaponCards } from "./effects"
import { playedLook } from "./play"
import { fitPair } from "./ui/combat-scene"

test("each starter weapon has a grip and every supported attack has a matching combat preview", () => {
  const options = [...classes.flatMap(c => c.startingEquipment), ...backgrounds.flatMap(b => b.equipment)]
  const starters = new Set<string>()
  for (const { item } of options.flatMap(option => option.items ?? [])) {
    const entry = item && equipmentById.get(item)
    if (!entry) continue
    if (entry.kind === "weapon") starters.add(entry.id)
    if (entry.kind === "focus" && entry.alsoQuarterstaff) starters.add("quarterstaff")
  }
  assert.equal(starters.size, 15)
  for (const id of starters) assert.ok(isWeapon(id), id)
  for (const id of weaponIds) {
    const cards = weaponCards.filter(c => attackWeapon(c.name) === id)
    assert.equal(cards.length, throwable(id) && !rangedWeapon(id) ? 2 : 1, id)
    if (throwable(id)) assert.equal(cards.filter(c => c.kind === "arrow").length, 1, id)
  }
  assert.equal(attackWeapon("Spiritual Weapon"), undefined)
  assert.equal(attackWeapon("Longsword +1"), "longsword")
})

test("the phone camera keeps both figures and the space above them in frame", () => {
  const scene = combatScene("stones")
  const camera = new PerspectiveCamera(52, 390 / 660, 0.1, 100)
  camera.position.set(0, 1.75, 5.25)
  camera.lookAt(0, 1.35, 0)
  const castAt = (id: string) => ({ x: id === scene.caster ? -2.75 : 2.75, y: 0, z: 0, ry: 0, height: 1.82 })
  fitPair({ camera, castAt }, scene)
  for (const id of [scene.caster, scene.target]) {
    const { x, height } = castAt(id)
    for (const y of [0, height + 0.8]) {
      const point = new Vector3(x, y, 0).project(camera)
      assert.ok(Math.abs(point.x) < 0.9 && Math.abs(point.y) <= 1, id)
    }
  }
})

test("every combat preview pairs two shipped figures in a playable encounter", async () => {
  for (const scene of combatScenes) {
    const staging = stagingSpecSchema.parse(await STAGINGS[scene.staging]())
    const look = playedLook(staging.set)
    assert.ok(look, staging.set)
    const figures = await FIGURES[scene.staging.split("/")[0]]()
    assert.notEqual(scene.caster, scene.target)
    for (const id of [scene.caster, scene.target]) {
      assert.ok(
        staging.cast.some((m) => m.id === id),
        id
      )
      assert.ok(look.figures?.[id] ?? figures[id], id)
    }
  }
  assert.equal(combatScene("unknown"), combatScenes[0])
  assert.equal(combatOutcome("unknown"), "hit")
})

test("all combat previews send the game's spell signature to Stage, including individual darts", async () => {
  const casts: Parameters<Stage["effect"]>[] = []
  const stage = {
    effect: async (...args: Parameters<Stage["effect"]>) => {
      casts.push(args)
    },
  }
  for (const { id, card } of spellCoverage) {
    assert.ok(card?.signature, id)
    await castPreview(stage, card, "caster", "target", "hit")
    const [kind, actor, target, element, opts] = casts.at(-1)!
    assert.deepEqual([kind, actor, target, element], [card.kind, "caster", spellDirection(id)?.aim === "self" ? undefined : "target", card.element])
    assert.equal(opts?.signature, card.signature)
    assert.equal(opts?.using, card.name)
    assert.deepEqual(opts?.darts, id === "magic-missile" ? ["target", "target", "target"] : undefined)
  }
  assert.equal(casts.length, spellCoverage.length)
  const ray = effectCard(undefined, "ray-of-frost")!
  await castPreview(stage, ray, "target", "caster", "miss")
  assert.deepEqual(casts.at(-1)?.slice(1, 3), ["target", "caster"])
  assert.equal(casts.at(-1)?.[4]?.miss, true)
  await castPreview(stage, ray, "caster", "target", "crit")
  assert.equal(casts.at(-1)?.[4]?.outcome, "crit")
  assert.equal(casts.at(-1)?.[4]?.miss, false)
})

test("combat casts can use a point, split a volley or block a strike", async () => {
  const calls: Parameters<Stage["effect"]>[] = []
  const stage = { effect: async (...args: Parameters<Stage["effect"]>) => { calls.push(args) } }
  await castPreview(stage, effectCard(undefined, "fireball")!, "a", "b", "hit", { point: [1, 3] })
  await castPreview(stage, effectCard(undefined, "magic-missile")!, "a", "b", "hit", { split: true })
  await castPreview(stage, effectCard(undefined, undefined, "longsword")!, "a", "b", "block")
  await castPreview(stage, effectCard(undefined, "fire-bolt")!, "a", "b", combatOutcome("ward"))
  assert.deepEqual(calls[0][2], [1, 3])
  assert.deepEqual(calls[1][4]?.darts, ["b", secondTarget, "b"])
  assert.equal(calls[2][4]?.blocked, true)
  assert.equal(calls[2][4]?.miss, true)
  assert.equal(calls[3][4]?.blocked, "ward")
  assert.equal(calls[3][4]?.miss, true)
})

test("Fireball preview includes the caster at close range and misses distant figures", async () => {
  const calls: Parameters<Stage["effect"]>[] = []
  const stage = {
    effect: async (...args: Parameters<Stage["effect"]>) => { calls.push(args) },
    castAt: (id: string) => ({ x: id === "a" ? 0 : 10, y: 0, z: 0, height: 1.8, ry: 0 }),
  }
  for (const x of [5, 9, 17]) await castPreview(stage, effectCard(undefined, "fireball")!, "a", "b", "hit", { point: [x, 0] })
  assert.deepEqual(calls.map(c => c[4]?.victims), [["a", "b"], ["b"], []])
})
