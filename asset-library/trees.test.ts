import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { readFile } from "node:fs/promises"
import { test } from "node:test"
import { auditMeshes } from "@d20/stage/materials/pbr-reference"
import * as THREE from "three"
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { onStageDiagnostic, type StageDiagnosticEvent } from "@d20/stage/diagnostics"
import { extractTreeParts, standTrees } from "./trees"

test("extractTreeParts preserves world bounds and normals on normalized Int16/Int8 quantized geometry", () => {
  const group = new THREE.Group()
  const geo = new THREE.BufferGeometry()
  // Normalized Int16 positions in [-1, 1] that scale up to [-30..30, 0..130, -35..35] via matrixWorld.
  geo.setAttribute("position", new THREE.BufferAttribute(new Int16Array([-32767, 0, -32767, 32767, 32767, 32767, 0, 16384, 0]), 3, true))
  geo.setAttribute("normal", new THREE.BufferAttribute(new Int8Array([0, 127, 0, 127, 0, 0, 0, 0, 127]), 3, true))
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: "trunk" }))
  mesh.scale.set(30, 130, 35)
  mesh.position.set(2, 0, -4)
  group.add(mesh)

  const parts = extractTreeParts(group)
  assert.equal(parts.length, 1)
  assert.equal(parts[0].leafy, false)

  const box = new THREE.Box3()
  const p = parts[0].position
  for (let i = 0; i < p.length; i += 3) box.expandByPoint(new THREE.Vector3(p[i], p[i + 1], p[i + 2]))
  assert.ok(Math.abs(box.min.x - -28) < 0.05, `min.x=${box.min.x}`)
  assert.ok(Math.abs(box.max.x - 32) < 0.05, `max.x=${box.max.x}`)
  assert.ok(Math.abs(box.max.y - 130) < 0.05, `max.y=${box.max.y}`)
  assert.ok(Math.abs(box.min.z - -39) < 0.05, `min.z=${box.min.z}`)
  assert.ok(Math.abs(box.max.z - 31) < 0.05, `max.z=${box.max.z}`)

  const n = parts[0].normal
  assert.ok(n)
  for (let i = 0; i < n.length; i += 3) {
    const len = Math.hypot(n[i], n[i + 1], n[i + 2])
    assert.ok(Math.abs(len - 1) < 0.02, `normal length=${len}`)
  }
})

test("extractTreeParts decodes public/stage/trees/ash1-lod0.glb with full un-clamped world height", async () => {
  await MeshoptDecoder.ready
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const buf = await readFile("public/stage/trees/ash1-lod0.glb")
  const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "")
  assert.deepEqual(auditMeshes(gltf.scene), [])
  const parts = extractTreeParts(gltf.scene)

  assert.ok(parts.length >= 2, `expected trunk + leaves parts, got ${parts.length}`)
  assert.ok(parts.some((part) => !part.leafy), "expected trunk part")
  assert.ok(parts.some((part) => part.leafy), "expected leafy part")

  const box = new THREE.Box3()
  for (const part of parts) {
    for (let i = 0; i < part.position.length; i += 3) {
      assert.ok(Number.isFinite(part.position[i]) && Number.isFinite(part.position[i + 1]) && Number.isFinite(part.position[i + 2]))
      box.expandByPoint(new THREE.Vector3(part.position[i], part.position[i + 1], part.position[i + 2]))
    }
  }
  const size = box.getSize(new THREE.Vector3())
  assert.ok(size.y > 125 && size.y < 135, `expected ash1 height ~130.68, got ${size.y.toFixed(2)}`)
  assert.ok(size.x > 55 && size.x < 65, `expected ash1 width ~59.74, got ${size.x.toFixed(2)}`)
})

const lab = "public/stage-lab/trees-ptt"
test("ProcThreeTree bake decodes at the advertised scale and keeps complete cards", { skip: !existsSync(lab) }, async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { variants } = JSON.parse(await readFile(`${lab}/trees.json`, "utf8"))
  assert.equal(variants.length, 7)
  for (const shape of variants) {
    assert.ok(shape.lowestBranchShare >= 0.35 && shape.lowestBranchShare <= 0.5)
    assert.equal(shape.files.length, 3)
    for (const [level, file] of shape.files.entries()) {
      const buf = await readFile(`${lab}/${file}`)
      const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "")
      const parts = extractTreeParts(gltf.scene)
      assert.deepEqual(parts.map((p) => p.leafy), shape.leaves ? [false, true] : [false], file)
      const box = new THREE.Box3()
      const expected = shape.triangles[level]
      assert.ok(expected.total <= [16000, 6000, 2000][level])
      for (const { position, normal, uv, index, leafy } of parts) {
        assert.ok(normal && uv && index)
        assert.ok(normal.every(Number.isFinite) && uv.every(Number.isFinite))
        assert.ok(index.every((i) => i < position.length / 3))
        assert.equal(index.length / 3, leafy ? expected.leaves : expected.bark, file)
        if (leafy) {
          assert.equal(index.length, position.length / 2)
          for (let i = 0; i < index.length; i += 6) assert.equal(new Set(index.subarray(i, i + 6)).size, 4, file)
        }
        box.union(new THREE.Box3().setFromArray(position))
      }
      assert.ok(Math.abs(box.min.y) < 0.002, file)
      assert.ok(Math.abs(box.max.y / shape.height - 1) < (level ? 0.08 : 0.001), file)
    }
  }
})

test("standTrees keeps built procedural trees visible when tree manifest or GLB decoding fails", async () => {
  const world = new THREE.Group()
  const scene = new THREE.Scene()
  const builtTrunk = new THREE.Mesh(new THREE.BoxGeometry(1, 5, 1), new THREE.MeshBasicMaterial())
  builtTrunk.name = "static:swapped-bark"
  world.add(builtTrunk)

  const fakeStage = {
    world,
    scene,
    shared: {},
  } as unknown as Parameters<typeof standTrees>[0]

  const origFetch = globalThis.fetch
  const origWarn = console.warn
  const warnings: unknown[] = []
  const diagnostics: StageDiagnosticEvent[] = []
  const unsub = onStageDiagnostic((ev) => diagnostics.push(ev))
  globalThis.fetch = (async () => new Response("Not Found", { status: 404 })) as typeof fetch
  console.warn = (...args: unknown[]) => warnings.push(args)
  try {
    const res = await standTrees(
      fakeStage,
      [{ kind: "circle", x: 0, z: 0, r: 0.6, height: 10 }],
      { objects: [] },
      { files: "/stage/trees", kinds: { oak: 1 }, near: [0, 0], rings: [10, 20] }
    )
    assert.equal(res.count, 0)
    assert.equal(res.shapes, 0)
    assert.equal(builtTrunk.visible, true, "built procedural trees must remain visible on fallback")
    assert.equal(scene.children.length, 0)
    assert.ok(warnings.length > 0, "failure should log a warning")
    assert.ok(
      diagnostics.some((d) => d.source === "stage.trees" && d.code === "TREE_LOAD_FAILED" && d.recoverable === true),
      "tree fallback should emit a structured stage diagnostic"
    )
    res.stop()
  } finally {
    unsub()
    globalThis.fetch = origFetch
    console.warn = origWarn
    builtTrunk.geometry.dispose()
    ;(builtTrunk.material as THREE.Material).dispose()
  }
})
