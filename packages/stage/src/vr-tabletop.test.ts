import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import type { Pose } from "./viewpoints"
import { stageEye, tableFrame, Tabletop } from "./vr-tabletop"

const pose: Pose = { position: [4, 2, 8], target: [4, 1, -2], fov: 60 }
const cast = [{ x: 0, z: -2, height: 1.8 }, { x: 8, z: -2, height: 3.3 }]
const head = new THREE.Vector3(1, 1.64, 2)
const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`)

test("frame the cast on the sampled floor, or the shot's target on an empty stage", () => {
  const frame = tableFrame(cast, pose, () => 0.4)
  assert.deepEqual(frame.center.toArray(), [4, 0.4, -2])
  assert.equal(frame.scale, 11)
  assert.ok(frame.top > 3.3)
  const empty = tableFrame([], pose, () => -1)
  assert.deepEqual(empty.center.toArray(), [4, -1, -2])
  const wide = tableFrame([...cast, { x: 60, z: 1, height: 1.5 }], pose, () => 0)
  assert.equal(wide.scale, 18)
})

test("the table stays at waist height in front of the starting head as the map turns, pans and zooms", () => {
  const table = new Tabletop(cast, pose, () => 0, head, Math.PI / 2)
  const rig = new THREE.Group()
  rig.add(table.base)
  table.apply(rig)
  const anchor = table.anchor.clone()
  close(anchor.x, head.x - 1)
  close(anchor.y, 0.85)
  close(anchor.z, head.z)
  const world = () => rig.localToWorld(anchor.clone())
  close(world().distanceTo(table.center), 0)
  table.move(0, 0, 1, -1, 1)
  table.apply(rig)
  assert.equal(table.scale, 6)
  close(world().distanceTo(table.center), 0)
  table.move(1, 0, 0, 0, 0.5)
  table.apply(rig)
  close(world().distanceTo(table.center), 0.45 * 0.5 * table.scale)
  table.move(1, 0, 0, 1, 10)
  table.apply(rig)
  assert.equal(table.scale, 24)
  close(world().distanceTo(table.center), 16)
  close(table.base.position.distanceTo(anchor), 0)
  table.dispose()
})

test("a tracked ray hits stage coordinates only inside the visible cut after pan, rotation and zoom", () => {
  const rig = new THREE.Group()
  const table = new Tabletop(cast, pose, () => 0, head, 0.7)
  table.move(0.5, 0.4, 1, -0.7, 0.3)
  table.apply(rig)
  const rayAt = (side: number) => {
    const point = new THREE.Vector3(side, 0.6, 0).applyQuaternion(table.base.quaternion).add(table.anchor)
    return new THREE.Raycaster(rig.localToWorld(point), new THREE.Vector3(0, -1, 0))
  }
  const inside = rayAt(0.799)
  assert.ok(table.limit(inside))
  assert.ok(inside.near > 0)
  assert.ok(inside.near < table.scale * 0.6)
  close(inside.far, (0.6 + 0.017) * table.scale)
  assert.equal(table.limit(rayAt(0.801)), false)
  const across = new THREE.Raycaster(table.center.clone(), new THREE.Vector3(1, 0, 0))
  assert.ok(table.limit(across))
  assert.ok(across.far < 2 * table.scale)
  table.dispose()
})

test("stereo keeps physical near clipping, eye separation and the headset's off-axis projection", () => {
  const scale = 15
  const eyes = [-0.032, 0.032].map(x => {
    const eye = new THREE.PerspectiveCamera(87, 1.15, 0.035, 100)
    eye.projectionMatrix.elements[8] = x * 2
    eye.matrixWorld.makeScale(scale, scale, scale).setPosition(x * scale, 0, 0)
    stageEye(eye, scale)
    close(eye.matrixWorld.determinant(), 1)
    const near = new THREE.Vector3(x * scale, 0, -eye.near * scale)
    const projected = near.clone().project(eye)
    close(projected.z, -1)
    close(projected.x, -2 * x)
    close(projected.unproject(eye).distanceTo(near), 0)
    return new THREE.Vector3().setFromMatrixPosition(eye.matrixWorld)
  })
  close(eyes[0].distanceTo(eyes[1]) / scale, 0.064)
})

test("tabletop drawing restores the renderer, fog and custom shaders even if a draw throws", () => {
  const table = new Tabletop(cast, pose, () => 0, head, 0)
  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(0xffffff, 0.1)
  const mat = new THREE.ShaderMaterial()
  const before = [mat.vertexShader, mat.fragmentShader]
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), mat)
  scene.add(mesh)
  table.prepare(scene)
  assert.ok(mat.clipping)
  assert.match(mat.fragmentShader, /#define D20_TABLETOP/)
  const original = [new THREE.Plane()]
  const cached = { value: new Float32Array(24) }
  const renderer = {
    xr: { cameraAutoUpdate: true, updateCamera() {}, getCamera: () => new THREE.ArrayCamera() },
    clippingPlanes: original,
    toneMappingExposure: 1.2,
    render() {
      close(renderer.toneMappingExposure, 1.2 * 1.35)
      assert.equal(renderer.clippingPlanes.length, 6)
      assert.equal(renderer.xr.cameraAutoUpdate, false)
      mat.uniforms.clippingPlanes = cached
      throw new Error("lost context")
    },
  }
  assert.throws(() => table.draw(renderer as unknown as THREE.WebGLRenderer, scene, new THREE.PerspectiveCamera()), /lost context/)
  table.dispose()
  assert.equal(scene.background, null)
  assert.equal(scene.fog.density, 0.1)
  assert.equal(renderer.clippingPlanes, original)
  close(renderer.toneMappingExposure, 1.2)
  assert.ok(renderer.xr.cameraAutoUpdate)
  assert.equal(mat.clipping, false)
  assert.deepEqual([mat.vertexShader, mat.fragmentShader], before)
  assert.equal(mat.uniforms.clippingPlanes, cached, "the next XR session can reuse the renderer’s cached program")
  mesh.geometry.dispose()
  mat.dispose()
})

test("a boat keeps the water below its deck and the headroom above the deck", () => {
  const table = new Tabletop(cast, pose, () => 0, head, 0, -1)
  assert.equal(table.scale, 16, "the initial view gives the hull room beyond the cast")
  const rig = new THREE.Group()
  table.apply(rig)
  const water = rig.localToWorld(table.anchor.clone())
  close(water.y, -1)
  const ray = new THREE.Raycaster(water, new THREE.Vector3(0, 1, 0))
  assert.ok(table.limit(ray))
  assert.ok(ray.far > 1 + cast[1].height)
  table.dispose()
})

test("a spell released mid-session regains its original shader and can be reused", () => {
  const table = new Tabletop(cast, pose, () => 0, head, 0)
  const mat = new THREE.ShaderMaterial()
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), mat)
  const original = mat.vertexShader
  table.prepare(mesh)
  table.prepare(mesh)
  mat.dispose()
  assert.equal(mat.vertexShader, original)
  assert.equal(mat.clipping, false)
  table.prepare(mesh)
  assert.ok(mat.clipping)
  table.dispose()
  assert.equal(mat.vertexShader, original)
  mesh.geometry.dispose()
  mat.dispose()
})

test("a duel reads across the board even when the opening camera looks along it", () => {
  const duel = [{ x: -0.6, z: 4.6, height: 1.82 }, { x: 6.2, z: -3.4, height: 3.3 }]
  const frame = tableFrame(duel, pose, () => 0)
  const [ranger, beast] = duel.map(c =>
    new THREE.Vector3(c.x, 0, c.z).sub(frame.center).applyAxisAngle(new THREE.Vector3(0, 1, 0), -frame.yaw)
  )
  close(ranger.z, beast.z)
  assert.ok(ranger.x > 0 && beast.x < 0)
  close(tableFrame(duel.reverse(), pose, () => 0).yaw, frame.yaw)
})

test("miniature bases follow live coordinates and leave with their owners", () => {
  const table = new Tabletop(cast, pose, () => 0, head, 0)
  const scene = new THREE.Scene()
  scene.add(table.pieces)
  table.placePieces(cast)
  assert.equal(table.pieces.count, 2)
  table.placePieces([{ ...cast[0], down: true }, { ...cast[1], x: 4, y: 2 }])
  assert.equal(table.pieces.count, 1)
  const matrix = new THREE.Matrix4()
  table.pieces.getMatrixAt(0, matrix)
  assert.deepEqual(new THREE.Vector3().setFromMatrixPosition(matrix).toArray(), [4, 2, -2])
  table.placePieces([])
  assert.equal(table.pieces.count, 0)
  table.dispose()
  assert.equal(scene.children.length, 0)
})

test("the map takes in a creature that comes on past its rim, until the player moves it", () => {
  const hero = { x: -4.6, z: 9.2, height: 1.82 }
  const beast = { x: 11, z: -8.5, height: 4.6 }
  const watch: Pose = { position: [-6, 1.7, 12], target: [-4.6, 1.3, 9.2], fov: 50 }
  const rig = new THREE.Group()
  const table = new Tabletop([hero], watch, () => 0, head, 0)
  table.apply(rig)
  const at = new THREE.Vector3(beast.x, 0, beast.z)
  assert.equal(table.overMap(at), false)
  for (let i = 0; i < 300; i++) table.follow([hero, beast], 1 / 60)
  table.apply(rig)
  assert.ok(table.overMap(at))
  assert.ok(table.overMap(at.set(hero.x, 0, hero.z)))
  const up = new THREE.Raycaster(table.center.clone(), new THREE.Vector3(0, 1, 0))
  assert.ok(table.limit(up))
  assert.ok(up.far > beast.height, "its head is not cut off")
  table.move(0.5, 0, 0, 0, 0.1)
  const scale = table.scale
  table.follow([hero], 1)
  assert.equal(table.scale, scale)
  table.dispose()
})
