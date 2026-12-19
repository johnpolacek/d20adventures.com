import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { createRand } from "../kit/rng"
import { QueueLoop } from "../loops/queue"
import { createShared } from "../materials/atmosphere"
import { CardLayer, type CrowdLibrary } from "./cards"
import { idleTiming } from "./idle"

const stubLibrary = (): CrowdLibrary => ({
  meta: {
    layer: [128, 256],
    cols: 1,
    rows: 1,
    variants: [
      {
        id: "v0",
        body: 1.72,
        frac: 1,
        layer: 0,
        uMax: 0.75,
        vMax: 1,
        aspect: 0.38,
        back: { layer: 1, uMax: 0.75, vMax: 1, aspect: 0.38, frac: 1 },
      },
    ],
    kinds: { traveler: { v0: 1 } },
  },
  front: { rgb: "/stage/crowd/realm-of-myr/front-rgb.webp", alpha: "/stage/crowd/realm-of-myr/front-a.webp" },
  back: { rgb: "/stage/crowd/realm-of-myr/back-rgb.webp", alpha: "/stage/crowd/realm-of-myr/back-a.webp" },
})

test("CardLayer disables tripod camera-facing by default (uFace.w = 0) and toggles with faceTripod", () => {
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
  camera.position.set(-3, 2, 14)
  const shared = createShared()
  const layer = new CardLayer(stubLibrary(), 4, camera, shared)
  assert.equal(layer.uniforms.uFace.value.w, 0, "uFace.w must start at 0 so 3D crowd cards use their facing ry")

  layer.faceTripod(new THREE.Vector3(1, 2, 3))
  assert.equal(layer.uniforms.uFace.value.w, 1)
  assert.deepEqual([layer.uniforms.uFace.value.x, layer.uniforms.uFace.value.y, layer.uniforms.uFace.value.z], [1, 2, 3])

  layer.faceTripod(null)
  assert.equal(layer.uniforms.uFace.value.w, 0)
  layer.dispose()
})

test("still figures hold a standing idle pose with zero playback speed", () => {
  const t = idleTiming("queue-townsman", { index: 1, count: 4, basePace: 0, duration: 2.5, sceneSeed: "gate" })
  assert.equal(t.pace, 0)
  assert.ok(t.time >= 0 && t.time < 2.5)
})

test("QueueLoop seats paired front-of-line cast side-by-side facing forward without shifting the party", () => {
  const cast = [
    { id: "garlan", name: "Garlan", role: "", height: 1.9, art: { front: "" }, x: 2.3, z: 11.1, ry: 0, walking: false, walk: 0, stride: 0 },
    { id: "p1", name: "Pilgrim", role: "", height: 1.7, art: { front: "" }, x: 0, z: 0, ry: 0, walking: false, walk: 0, stride: 0 },
    { id: "p2", name: "Townsman", role: "", height: 1.74, art: { front: "" }, x: 0, z: 0, ry: 0, walking: false, walk: 0, stride: 0 },
    { id: "p3", name: "Wagoner", role: "", height: 1.76, art: { front: "" }, x: 0, z: 0, ry: 0, walking: false, walk: 0, stride: 0 },
    { id: "hero", name: "Hero", role: "", height: 1.7, art: { front: "" }, x: 0, z: 0, ry: 0, walking: false, walk: 0, stride: 0 },
    { id: "oskar", name: "Oskar", role: "", height: 1.7, art: { front: "" }, x: -0.44, z: 19.51, ry: Math.PI, walking: false, walk: 0, stride: 0, still: true },
  ]
  const loop = new QueueLoop(
    {
      id: "gate-line",
      crowd: "gate-queue",
      path: [
        [0.8, 12.8],
        [0.8, 15.5],
        [-0.9, 21],
      ],
      station: [2.3, 11.1],
      counter: [0, 1, 10.75],
      pass: [[1.2, 9.6]],
      passEnd: [-4, -85, 6, -85],
      castEnd: [-2, -36],
      recycle: { spawn: [[0, 30, 0, 30]], via: [[0, 25]], park: [0, 30], parkJitter: [0, 0] },
      spacing: { within: 0.75, between: 2, pair: 0.9, abreast: 2 },
    },
    {
      official: "garlan",
      party: { members: ["hero"], position: 2, lateral: [0], pair: 2 },
      cast: [
        { members: ["p1", "p2"], position: 0, lateral: [-0.36, 0.36], pair: 2 },
        { members: ["p3"], position: 1 },
        { members: ["oskar"], position: 3 },
      ],
      lines: { next: [], question: [], replies: [], fees: [] },
    },
    [],
    cast,
    { crowdPose: () => {}, say: () => {}, cue: () => {}, coin: () => {} },
    createRand(1)
  )
  assert.equal(loop.groups.length, 4)
  assert.deepEqual([cast[5].x, cast[5].z], [-0.44, 19.51], "a shorter party leaves the stationary trader on his mark")
  // Paired cast at position 0 stand side by side at z = 12.8 facing forward (-z, ry = PI).
  assert.ok(Math.abs(cast[1].z - 12.8) < 1e-3)
  assert.ok(Math.abs(cast[2].z - 12.8) < 1e-3)
  assert.ok(Math.abs(cast[1].x - 1.16) < 1e-2)
  assert.ok(Math.abs(cast[2].x - 0.44) < 1e-2)
  assert.ok(Math.abs(Math.abs(cast[1].ry) - Math.PI) < 1e-3)
  assert.ok(Math.abs(Math.abs(cast[2].ry) - Math.PI) < 1e-3)
  // Next group stands 2m back at z = 14.8 facing forward.
  assert.ok(Math.abs(cast[3].z - 14.8) < 1e-3)
  assert.ok(Math.abs(Math.abs(cast[3].ry) - Math.PI) < 1e-3)
})
