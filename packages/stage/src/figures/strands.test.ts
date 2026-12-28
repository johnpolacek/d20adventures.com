import assert from "node:assert/strict"
import { test } from "node:test"
import * as THREE from "three"
import { HAIR_PROXY_ATTR, HAIR_TANGENT_ATTR, patchHairShader, createHairUniforms } from "./hair"
import { growStrands, type Growth, patchStrands, strandGeometries, strandMaterial } from "./strands"

const growth: Growth = { color: "#443322", laid: 300, loose: 60, length: 0.1, width: 0.0007, lift: 0.01, hang: 0.01 }

// A head 24 cm across with hair on its upper half.
function head() {
  const g = new THREE.SphereGeometry(0.12, 48, 32)
  const n = g.attributes.position.count
  const flow = new Float32Array(n * 4), proxy = new Float32Array(n * 4)
  const at = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    at.fromBufferAttribute(g.attributes.position, i).normalize()
    const down = new THREE.Vector3(0, -1, 0).addScaledVector(at, at.y)
    if (down.lengthSq() < 1e-6) down.set(1, 0, 0)
    down.normalize().toArray(flow, i * 4)
    flow[i * 4 + 3] = at.y > 0 ? 1 : 0
    at.toArray(proxy, i * 4)
  }
  g.setAttribute(HAIR_TANGENT_ATTR, new THREE.BufferAttribute(flow, 4))
  g.setAttribute(HAIR_PROXY_ATTR, new THREE.BufferAttribute(proxy, 4))
  return g
}

test("strands lie on the head, are the same each time, and hold no broken number", () => {
  const [a] = strandGeometries([head()], growth, 1)
  const [b] = strandGeometries([head()], growth, 1)
  assert.ok(a && b)
  assert.ok((a.index?.count ?? 0) > 3000)
  for (const [name, attribute] of Object.entries(a.attributes)) assert.ok(Array.from(attribute.array).every(Number.isFinite), name)
  assert.deepEqual(a.attributes.position.array, b.attributes.position.array)
  const p = new THREE.Vector3()
  for (let i = 0; i < a.attributes.position.count; i++) {
    const off = p.fromBufferAttribute(a.attributes.position, i).length()
    assert.ok(off > 0.112 && off < 0.15, `${off}`)
  }
})

test("a figure modelled in other units grows the same hair", () => {
  const big = head().scale(100, 100, 100)
  const [small] = strandGeometries([head()], growth, 1)
  const [large] = strandGeometries([big], growth, 0.01)
  assert.ok(small && large)
  assert.ok(Math.abs((small.index?.count ?? 0) / (large.index?.count ?? 1) - 1) < 0.1)
  // The width is in metres either way.
  assert.ok(Math.abs(large.attributes.strand.getX(0)) < 0.001)
})

test("nothing grows where there is no hair, or off the head", () => {
  assert.deepEqual(strandGeometries([head()], growth, 1, () => false), [null])
  assert.deepEqual(growStrands([new THREE.Mesh(new THREE.SphereGeometry(1))], growth, 1, (m) => m.material as THREE.Material), [])
})

test("a skinned head's strands move with the bone they grow from, and cannot be picked", () => {
  const g = head()
  const n = g.attributes.position.count
  g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint8Array(n * 4).fill(1), 4))
  g.setAttribute("skinWeight", new THREE.BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : 1)), 4))
  const [neck, crown] = [new THREE.Bone(), new THREE.Bone()]
  neck.name = "Neck"
  crown.name = "mixamorigHead"
  const root = new THREE.Group()
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial())
  root.add(mesh, neck, crown)
  mesh.bind(new THREE.Skeleton([neck, crown]))
  const [made] = growStrands([mesh], growth, 1, (m) => strandMaterial(m.material as THREE.MeshStandardMaterial, growth))
  assert.ok(made instanceof THREE.SkinnedMesh)
  assert.equal(made.skeleton, mesh.skeleton)
  assert.equal(made.geometry.attributes.skinIndex.getX(0), 1)
  assert.equal(made.castShadow, false)
  const hits: THREE.Intersection[] = []
  made.raycast(new THREE.Raycaster(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)), hits)
  assert.equal(hits.length, 0)
})

test("the ribbon's shader finds its place after the hair's", () => {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard
  const s = { uniforms: {}, vertexShader, fragmentShader }
  patchHairShader(s, createHairUniforms())
  patchStrands(s)
  assert.ok(s.vertexShader.indexOf("vHairTangentView = ") < s.vertexShader.indexOf("sAcross"))
  assert.match(s.fragmentShader, /vStrandCover/)
})
