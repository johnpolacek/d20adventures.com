import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { createStubLibrary } from "./materials/library"
import { looksInto, ROOF_GONE, RoofCutaway } from "./room-visibility"
import { buildSetGeometry, parseSet, SetBuildError } from "./spec/build"
import { setSpecSchema } from "./spec/set"
import { SETS } from "./sets"

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
// A common room with rafters at 3.2, a back room beyond its north wall with a lower roof, and a cellar with none to lift.
const rooms = setSpecSchema.shape.rooms.parse([
  { box: [-7, -0.5, -5, 7, 3.6, 5], cutaway: { above: 3.15 } },
  { box: [3, -0.5, -9, 7, 3, -5.3], cutaway: { above: 2.65 } },
  { box: [20, -0.5, -5, 30, 3.6, 5] },
])
const TABLE = V(0, 1, 0)
const HIGH = V(5, 7, 5)
const EYE = V(4, 1.7, 3)
const FRAME = 1 / 60

function hall() {
  const timber = new THREE.MeshStandardMaterial({ name: "timber" })
  const patch: THREE.Material["onBeforeCompile"] = (s) => { s.uniforms.uGrain = { value: 1 } }
  timber.onBeforeCompile = patch
  timber.customProgramCacheKey = () => "stage:timber"
  timber.userData = { wood: true, uniforms: { shared: {} } }
  const mesh = (at: THREE.Vector3) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(12, 0.3, 8), timber)
    m.position.copy(at)
    m.updateMatrixWorld()
    return m
  }
  const rafters = mesh(V(0, 3.3, 0))
  const back = mesh(V(5, 2.8, -7))
  // A post in the same timber, which is no part of any roof.
  const post = mesh(V(0, 0.2, 0))
  const roof = new RoofCutaway(rooms, [{ room: 0, meshes: [rafters] }, { room: 1, meshes: [back] }])
  const run = (camera: THREE.Vector3, subjects: THREE.Vector3[], seconds: number, motion = true) => {
    const seen = []
    for (let t = 0; t < seconds - 1e-6; t += FRAME) {
      roof.update(camera, subjects, FRAME, motion)
      seen.push(roof.left(0))
    }
    return seen
  }
  // Any first view lands at once, so begin indoors.
  run(EYE, [TABLE], FRAME)
  return { roof, rafters, back, post, timber, patch, run }
}

test("only a camera over the rafters, looking down at something in the room, looks into it", () => {
  const [hall, , cellar] = rooms
  assert.ok(looksInto(hall, HIGH, TABLE))
  assert.ok(looksInto(hall, V(0, 9, 14), TABLE), "a three-quarter view from beyond the walls")
  assert.ok(looksInto(hall, V(6, 3.3, 4), TABLE), "from among the rafters")
  assert.ok(!looksInto(hall, EYE, TABLE), "eye level")
  assert.ok(!looksInto(hall, V(0, 2.9, 1), TABLE), "steep, but under the rafters")
  assert.ok(!looksInto(hall, V(0, 1.7, 14), TABLE), "from the street through a window")
  assert.ok(!looksInto(hall, V(6, 3.3, 4), V(-6, 2.6, -0.5)), "nearly level, along the rafters")
  assert.ok(!looksInto(hall, V(0, 7, 20), V(0, 1, 12)), "on someone in the street")
  assert.ok(!looksInto(cellar, V(25, 9, 3), V(25, 1, 0)), "a room with no cutaway")
  // Once open it holds a little past each edge.
  assert.ok(looksInto(hall, V(3, 3, 3), TABLE, true) && !looksInto(hall, V(3, 3, 3), TABLE))
  assert.ok(looksInto(hall, HIGH, V(7.3, 1, 0), true) && !looksInto(hall, HIGH, V(7.3, 1, 0)))
})

test("the roof fades over a third of a second as the camera rises, and comes back when it drops or leaves", () => {
  const { roof, rafters, back, run } = hall()
  assert.equal(roof.left(0), 1)
  assert.equal(roof.room, null)
  const away = run(HIGH, [TABLE], 0.4)
  assert.ok(away[0] < 1 && away[0] > 0.7, `one frame takes only part of it, ${away[0]}`)
  assert.ok(away.every((v, i) => !i || v <= away[i - 1]))
  assert.ok(away[Math.floor(0.2 / FRAME)] > ROOF_GONE, "still going at a fifth of a second")
  assert.equal(away.at(-1), 0)
  assert.equal(roof.room, rooms[0], "the picture keeps the room's light")
  assert.equal(rafters.visible, false)
  assert.equal(back.visible, true, "the back room keeps its own roof")
  // The same time passes at any frame rate.
  const slow = hall()
  for (let i = 0; i < 6; i++) slow.roof.update(HIGH, [TABLE], 0.02, true)
  const quick = hall()
  for (let i = 0; i < 24; i++) quick.roof.update(HIGH, [TABLE], 0.005, true)
  assert.ok(Math.abs(slow.roof.left(0) - quick.roof.left(0)) < 1e-9)

  const returns = run(EYE, [TABLE], 0.4)
  assert.ok(returns[0] > 0 && returns[0] < 0.3)
  assert.equal(returns.at(-1), 1)
  assert.equal(rafters.visible, true)
  assert.equal(roof.room, null)
  run(HIGH, [TABLE], 0.4)
  run(V(0, 7, 20), [V(0, 1, 12)], 0.4)
  assert.equal(roof.left(0), 1, "whole again from the street")
})

test("someone the shot frames opens the room as the camera's aim does, and a roof in the way of the view goes too", () => {
  const { roof, back, run } = hall()
  run(HIGH, [V(0, 1, 12), TABLE], 0.4)
  assert.equal(roof.left(0), 0)
  assert.equal(roof.left(1), 1)
  // From over the back room, its roof is between the camera and someone by the common room's north wall.
  run(V(5, 6, -9), [V(5, 1, -4)], 0.4)
  assert.deepEqual([roof.left(0), roof.left(1)], [0, 0])
  assert.equal(back.visible, false)
})

test("with motion off, or on a cut to another view, the roof is there or gone at once", () => {
  const still = hall()
  still.roof.update(HIGH, [TABLE], FRAME, false)
  assert.equal(still.roof.left(0), 0)
  still.roof.update(EYE, [TABLE], FRAME, false)
  assert.equal(still.roof.left(0), 1)
  const { roof } = hall()
  roof.cut()
  roof.update(HIGH, [TABLE], FRAME, true)
  assert.equal(roof.left(0), 0)
  roof.update(EYE, [TABLE], FRAME, true)
  assert.ok(roof.left(0) > 0 && roof.left(0) < 1, "the cut is spent, so the next change fades")
})

test("a roof out of sight is out of a pointer's way, and whole for every bake", () => {
  const { roof, rafters, timber, run } = hall()
  const ray = new THREE.Raycaster(V(0, 9, 0), V(0, -1, 0))
  assert.equal(ray.intersectObject(rafters).length > 0, true)
  run(HIGH, [TABLE], 0.4)
  assert.equal(rafters.visible, false)
  assert.equal(ray.intersectObject(rafters).length, 0)
  roof.showForBake(true)
  // A mirror's own draw can bake the shadows inside it.
  roof.showForBake(true)
  roof.showForBake(false)
  assert.equal(rafters.visible, true)
  assert.equal(rafters.layers.mask, 1)
  assert.equal(rafters.material, timber)
  roof.showForBake(false)
  assert.equal(rafters.visible, false)
  run(EYE, [TABLE], 0.4)
  assert.equal(ray.intersectObject(rafters).length > 0, true)
  // Half gone, it still bakes in its own finish.
  roof.update(HIGH, [TABLE], FRAME, true)
  assert.notEqual(rafters.material, timber)
  roof.showForBake(true)
  assert.equal(rafters.material, timber)
  roof.showForBake(false)
  assert.notEqual(rafters.material, timber)
})

test("a mesh a look has hidden stays hidden", () => {
  const { roof, rafters, run } = hall()
  rafters.visible = false
  run(HIGH, [TABLE], 0.4)
  roof.showForBake(true)
  assert.equal(rafters.visible, false)
  roof.showForBake(false)
  run(EYE, [TABLE], 0.4)
  assert.equal(rafters.visible, false)
})

test("fading touches only the roof's copy of a finish, which keeps its patches", () => {
  const { roof, rafters, back, post, timber, patch, run } = hall()
  const userData = timber.userData
  roof.update(HIGH, [TABLE], FRAME, true)
  const thin = rafters.material as THREE.MeshStandardMaterial
  assert.notEqual(thin, timber)
  assert.equal(post.material, timber)
  assert.equal(back.material, timber)
  assert.equal(timber.onBeforeCompile, patch)
  assert.equal(timber.customProgramCacheKey(), "stage:timber")
  assert.equal(timber.userData, userData)
  assert.deepEqual([timber.transparent, timber.opacity, timber.visible], [false, 1, true])
  // The copy runs the finish's own patch and then thins it, under a name of its own.
  assert.notEqual(thin.customProgramCacheKey(), timber.customProgramCacheKey())
  assert.equal(thin.userData.uniforms, userData.uniforms)
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: "", fragmentShader: THREE.ShaderLib.standard.fragmentShader }
  thin.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer)
  assert.ok(shader.uniforms.uGrain)
  assert.equal(shader.uniforms.uRoofLeft.value, roof.left(0))
  assert.match(shader.fragmentShader, /void main\(\) \{\s*if \(fract\(.*>= uRoofLeft\) discard;/)

  let dropped = 0
  let lost = 0
  thin.addEventListener("dispose", () => dropped++)
  timber.addEventListener("dispose", () => lost++)
  run(EYE, [TABLE], 0.4)
  assert.equal(rafters.material, timber)
  roof.update(HIGH, [TABLE], FRAME, true)
  assert.equal(rafters.material, thin, "one copy serves every fade")
  roof.dispose()
  assert.equal(rafters.material, timber)
  assert.equal(rafters.visible, true)
  assert.deepEqual([dropped, lost], [1, 0])
})

test("the finishes compile before the first fade and are copied afresh when the set is dressed again", () => {
  const { roof, rafters, back, timber } = hall()
  const seen: THREE.Material[] = []
  roof.warm((m) => seen.push(m.material as THREE.Material))
  assert.equal(seen.length, 2)
  assert.ok(seen.every((m) => m !== timber))
  assert.deepEqual([rafters.material, back.material], [timber, timber])
  roof.update(HIGH, [TABLE], FRAME, true)
  assert.equal(rafters.material, seen[0])
  roof.showForBake(true)
  timber.customProgramCacheKey = () => "stage:timber|caps"
  roof.refresh()
  roof.showForBake(false)
  assert.notEqual(rafters.material, seen[0])
  assert.equal((rafters.material as THREE.Material).customProgramCacheKey(), "stage:timber|caps|roof")
})

const inn = async (id = "dragonbone-inn") => structuredClone(await SETS[`realm-of-myr/${id}`]()) as { rooms: Record<string, unknown>[]; objects: Record<string, unknown>[] }
const bounds = (batch: ReturnType<typeof buildSetGeometry>["batch"]) => new Map([...batch.entries()].map(([m, b]) => [m.name, [b.minY, b.maxY]] as const))

test("the Dragonbone Inn's boards, beams and loft lift off, and its walls, stairs, hearth and lamps stay", async () => {
  for (const id of ["dragonbone-inn", "dragonbone-inn-morning"]) {
    const set = parseSet(await inn(id))
    const library = createStubLibrary(set.materials)
    const whole = buildSetGeometry(set, library)
    const { batch, roofs, sight, footprints } = buildSetGeometry(set, library, { roofs: true })
    assert.deepEqual(roofs.map((r) => r.room).sort(), [0, 1])
    const [common, back] = [0, 1].map((i) => bounds(roofs.find((r) => r.room === i)!.batch))
    assert.deepEqual([...common.keys()].filter((k) => ["ceiling", "timber", "void"].includes(k)).sort(), ["ceiling", "timber", "void"])
    assert.deepEqual([...back.keys()].sort(), ["ceiling", "timber"])
    assert.ok([...common.values()].every(([low]) => low >= 3.15))
    assert.ok([...back.values()].every(([low]) => low >= 2.65))
    // No candle, flame or wheel goes with the boards.
    assert.ok(![...common.keys()].some((k) => /candle|flame|halo|lamp|wax/i.test(k)), [...common.keys()].join())
    assert.equal(bounds(batch).has("ceiling"), false)
    // What hides the cast and what they walk round are as they were.
    assert.equal(batch.vertices + roofs.reduce((n, r) => n + r.batch.vertices, 0), whole.batch.vertices)
    assert.deepEqual(whole.roofs, [])
    assert.deepEqual(sight, whole.sight)
    assert.deepEqual(footprints, whole.footprints)
  }
})

test("a part goes with the room it names, one held back stays, and a room with no cutaway cannot be named", async () => {
  const raw = await inn()
  raw.objects = [
    { type: "box", at: [0, 0, 0], size: [1, 1, 1], material: "oak" },
    { type: "box", at: [0, 2.4, 0], size: [1, 1, 1], material: "timber", cutawayRoom: 0 },
    { type: "box", at: [0, 3.5, 0], size: [1, 0.1, 1], material: "ceiling", cutawayRoom: false },
    { type: "group", at: [0, 0], cutawayRoom: 1, children: [{ type: "box", at: [0, 1, 0], size: [1, 1, 1], material: "brass" }] },
  ]
  const build = () => {
    const set = parseSet(raw)
    return buildSetGeometry(set, createStubLibrary(set.materials), { roofs: true })
  }
  const { batch, roofs } = build()
  const names = (b: typeof batch) => [...bounds(b).keys()].sort()
  assert.deepEqual(names(batch), ["ceiling", "oak"])
  assert.deepEqual(roofs.map((r) => [r.room, ...names(r.batch)]), [[0, "timber"], [1, "brass"]])
  delete raw.rooms[0].cutaway
  assert.throws(build, SetBuildError)
})
