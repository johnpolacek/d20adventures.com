import assert from "node:assert/strict"
import { test } from "node:test"
import * as THREE from "three"
import { Batch, letGo } from "../kit/geometry"
import { DepthFirst } from "./depth-first"

const box = new THREE.BoxGeometry()
const patched = (vertex = "", fragment = "") => {
  const m = new THREE.MeshStandardMaterial()
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n${vertex}`)
    s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>\n${fragment}`)
  }
  return m
}
const renderer = { render: () => {} } as unknown as THREE.WebGLRenderer
const batchOf = (d: DepthFirst) => (d as unknown as { scene: THREE.Scene }).scene.children[0] as THREE.BatchedMesh

void test("only solid surfaces that stay where their triangles are lay their depth first", () => {
  const holds = (m: THREE.Material) => {
    const d = new DepthFirst(renderer)
    d.hold(new THREE.Mesh(box, m))
    return d.size === 1
  }
  assert.ok(holds(patched()))
  assert.ok(holds(patched("vAt = transformed;", "diffuseColor.rgb *= .5;")))
  assert.ok(!holds(patched("transformed.y += sin(uTime);")), "cloth in the wind")
  assert.ok(!holds(patched("", "if (keep < 1.0) discard;")), "cloth that thins by the lens")
  assert.ok(!holds(new THREE.MeshStandardMaterial({ transparent: true })))
  assert.ok(!holds(new THREE.MeshStandardMaterial({ alphaTest: .5 })))
  assert.ok(!holds(new THREE.ShaderMaterial()))
})

void test("a wall that is hidden, or fading, hides nothing behind it, and one that moves takes its depth along", () => {
  const room = new THREE.Group()
  const wall = new THREE.Mesh(box, new THREE.MeshStandardMaterial())
  room.add(wall)
  const d = new DepthFirst(renderer)
  d.hold(room)
  const camera = new THREE.PerspectiveCamera()
  const batch = batchOf(d)
  const shown = () => { d.render(camera); return batch.getVisibleAt(0) }
  assert.ok(shown())
  room.visible = false
  assert.ok(!shown())
  room.visible = true
  wall.material.transparent = true
  assert.ok(!shown())
  wall.material.transparent = false
  room.position.x = 3
  assert.ok(shown())
  assert.equal(batch.getMatrixAt(0, new THREE.Matrix4()).elements[12], 3)
  wall.removeFromParent()
  assert.ok(!shown())
})

void test("the broadest faces are kept, up to the limit, and the smallest things are drawn first", () => {
  const room = new THREE.Group()
  const fine = new THREE.Mesh(new THREE.SphereGeometry(.1, 32, 32), new THREE.MeshStandardMaterial())
  const wall = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 1), new THREE.MeshStandardMaterial())
  room.add(fine, wall)
  const d = new DepthFirst(renderer, 12)
  d.hold(room)
  assert.equal(d.size, 1)
  assert.ok(0 < fine.renderOrder && fine.renderOrder < wall.renderOrder, "the wall is drawn last")
  assert.equal(batchOf(d).getGeometryRangeAt(0)!.count, 36)
})

void test("a set drawn before it is dressed still lays its depth, and then its corners leave the CPU", () => {
  const room = new THREE.Group()
  const built = (keep: boolean) => {
    const batch = new Batch()
    batch.add(box, new THREE.MeshStandardMaterial())
    const [mesh] = batch.flush(room, { keep })
    const { position, normal } = mesh.geometry.attributes as Record<string, THREE.BufferAttribute>
    return { mesh, position, normal, draw: () => [position, normal].forEach((a) => a.onUploadCallback()) }
  }
  const early = built(true), late = built(true), plain = built(false)
  early.draw()
  plain.draw()
  const d = new DepthFirst(renderer)
  d.hold(room)
  assert.equal(d.size, 2)
  assert.ok(early.position.array && !early.normal.array && !plain.position.array)
  for (const { mesh } of [early, late]) letGo(mesh)
  assert.ok(!early.position.array && late.position.array)
  late.draw()
  assert.ok(!late.position.array)
})
