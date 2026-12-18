import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { Batch, M4 } from "./kit/geometry"
import { bindDistanceSkin, useDistantSkin } from "./figures/distance"
import { roomPortals, RoomVisibility } from "./room-visibility"
import { type MaterialSpec, setSpecSchema } from "./spec/set"
import { buildSight } from "./spec/sight"
import { Floor } from "./surface"

test("each spatial batch encloses its own vertices and the camera culls the joined set", () => {
  const mat = new THREE.MeshBasicMaterial()
  mat.name = "timber"
  const box = new THREE.BoxGeometry(4, 1, 4)
  const batch = new Batch(false, { cellSize: 32 })
  for (const z of [-10, -8, 102]) batch.add(box, mat, M4(0, 0, z))
  const meshes = batch.flush(new THREE.Group())
  assert.equal(meshes.length, 2)
  for (const mesh of meshes) {
    assert.equal(mesh.name, "static:timber")
    const g = mesh.geometry
    assert.ok(g.boundingSphere!.radius < 5)
    const pos = g.getAttribute("position")
    for (let i = 0; i < pos.count; i++) {
      const point = new THREE.Vector3().fromBufferAttribute(pos, i)
      assert.ok(g.boundingBox!.containsPoint(point))
      assert.ok(g.boundingSphere!.containsPoint(point))
    }
  }
  const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 200)
  const frustum = new THREE.Frustum().setFromProjectionMatrix(cam.projectionMatrix)
  assert.deepEqual(meshes.map(m => frustum.intersectsObject(m)), [true, false])
  cam.rotateY(Math.PI)
  cam.updateMatrixWorld()
  frustum.setFromProjectionMatrix(cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse))
  assert.deepEqual(meshes.map(m => frustum.intersectsObject(m)), [false, true])
})

test("a skipped cage, a wall and wooden floors keep exactly the same sight grid and footsteps", () => {
  const mat = new THREE.MeshBasicMaterial()
  mat.name = "wood"
  const spec = { wood: { type: "wood" } as MaterialSpec }
  const box = new THREE.BoxGeometry(2, 2, 2)
  const build = (batch: Batch) => {
    for (const x of [-33, 0, 33]) {
      batch.add(box, mat, M4(x, -1, 0))
      batch.add(box, mat, M4(x, 1, 0), { skipSight: true })
      batch.add(box, mat, M4(x, 1, 4))
    }
    const sight = buildSight(batch.entries(), spec, [-40, -6, 40, 6])
    const floor = new Floor(batch.flush(new THREE.Group()), spec)
    return { sight, ground: [-33, 0, 33, 36].map(x => floor.at(x, 0)) }
  }
  const a = build(new Batch())
  assert.deepEqual(a.ground, ["wood", "wood", "wood", "earth"])
  assert.ok(a.sight.bits.some(Boolean))
  assert.deepEqual(build(new Batch(false, { cellSize: 32 })), a)
  assert.deepEqual(build(new Batch(false, { cellSize: 32, minVertices: 1000 })), a)
})

test("an image floor can keep stone footsteps without changing other images", () => {
  const mat = new THREE.MeshBasicMaterial({ name: "ground" })
  const batch = new Batch()
  batch.add(new THREE.BoxGeometry(2, 2, 2), mat, M4(0, -1, 0))
  const meshes = batch.flush(new THREE.Group())
  const image = { type: "image", map: "/stage/textures/market-setts.jpg" } as const
  assert.equal(new Floor(meshes, { ground: image }).at(0, 0), "earth")
  assert.equal(new Floor(meshes, { ground: { ...image, footstep: "stone" } }).at(0, 0), "stone")
})

test("room visibility opens through the doorway, restores the bake and never unhides swapped originals", () => {
  const rooms = setSpecSchema.shape.rooms.parse([{ box: [-4, 0, -5, 4, 3, -0.1] }, { box: [-4, 0, 0.1, 4, 3, 5] }])
  const links = roomPortals(rooms, [{ type: "wall", at: [0, 0], length: 8, height: 3, openings: [{ at: 2, width: 1, height: 2 }] }],
    [[{ x: 2, z: 0.6 }, { x: 2, z: -0.6 }]])
  const vis = new RoomVisibility(rooms, links)
  const batch = new Batch(false, { rooms })
  const mat = new THREE.MeshBasicMaterial()
  const box = new THREE.BoxGeometry()
  for (const z of [-2, 2]) batch.add(box, mat, M4(-2, 1, z))
  const meshes = batch.flush(new THREE.Group())
  const hidden = meshes[0].clone()
  hidden.visible = false
  vis.members.push(...meshes, hidden)
  const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 60)
  cam.position.set(-2, 1, 3)
  cam.lookAt(-2, 1, -3)
  vis.begin(cam)
  assert.deepEqual(vis.members.map(m => m.visible), [false, true, false])
  vis.showForBake(true)
  assert.deepEqual(vis.members.map(m => m.visible), [true, true, false])
  vis.showForBake(false)
  assert.equal(meshes[0].visible, false)
  vis.end()
  for (const target of [[2, 1, 0], [-2, -10, 3]]) {
    cam.lookAt(new THREE.Vector3().fromArray(target))
    vis.begin(cam)
    assert.deepEqual(vis.members.map(m => m.visible), [true, true, false])
    vis.end()
  }
})

test("a narrow lens protects faces and both skins track the same posed bone", () => {
  assert.ok(useDistantSkin(60, 1.8, 2, false))
  assert.ok(!useDistantSkin(60, 1.8, 12, true))
  assert.ok(!useDistantSkin(5, 1.8, 1, true))
  const skin = () => {
    const root = new THREE.Group()
    const bone = new THREE.Bone()
    bone.name = "Head"
    const mesh = new THREE.SkinnedMesh()
    mesh.bind(new THREE.Skeleton([bone]))
    root.add(mesh, bone)
    return root
  }
  const pair = bindDistanceSkin(skin(), skin())!
  pair.near[0].skeleton.bones[0].rotation.x = 0.5
  assert.equal(pair.far[0].skeleton.bones[0].rotation.x, 0.5)
  assert.equal(pair.far[0].visible, false)
})

test("step height follows a flight both ways, never snapping onto the balcony above", () => {
  const mat = new THREE.MeshBasicMaterial()
  mat.name = "oak"
  const batch = new Batch(false)
  for (let i = 0; i < 12; i++) batch.add(new THREE.BoxGeometry(2, 0.1, 0.32), mat, M4(0, i * 0.18 - 0.05, i * 0.32))
  batch.add(new THREE.BoxGeometry(2, 0.1, 4), mat, M4(0, 3, 1.6))
  const floor = new Floor(batch.flush(new THREE.Group()), { oak: { type: "wood" } as MaterialSpec })
  const top = floor.follow(0, 0, 0, 0, 3.52)
  assert.ok(Math.abs(top - 1.98) < 1e-5)
  assert.ok(Math.abs(floor.follow(0, 3.52, top, 0, 0)) < 1e-5)
  assert.equal(floor.sample(0, 0, 1), null)
  assert.equal(floor.follow(10, 0, 1, 10, 3.52), 1)
})

test("a sloped floor reports its upward normal and height", () => {
  const mat = new THREE.MeshBasicMaterial()
  mat.name = "stone"
  const ramp = new THREE.Mesh(new THREE.PlaneGeometry(3, 4).rotateX(-Math.PI / 2 + 0.25), mat)
  const floor = new Floor([ramp], { stone: { type: "rock" } as MaterialSpec })
  const hit = floor.sample(0, 0.5, 0)!
  assert.ok(Math.abs(hit.y + 0.5 * Math.tan(0.25)) < 1e-5)
  assert.ok(hit.normal.distanceTo(new THREE.Vector3(0, Math.cos(0.25), Math.sin(0.25))) < 1e-5)
})
