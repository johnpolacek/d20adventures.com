// pnpm exec tsx verify.mjs
import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
import { Box3, Ray, Raycaster, Vector3, SkinnedMesh } from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { MeshoptDecoder } from "meshoptimizer"
import { EXPRESSIONS, Face } from "../../../packages/stage/src/figures/face.ts"
import { prepareFigurePicking } from "../../../packages/stage/src/figures/picking.ts"

const fit = JSON.parse(readFileSync("figure.json")).motion.face
async function load(file) {
  // Strip textures in memory for Node. The browser review exercises the original maps.
  const bytes = readFileSync(file)
  const end = 20 + bytes.readUInt32LE(12)
  const json = JSON.parse(bytes.toString("utf8", 20, end))
  json.materials = json.materials.map(({ name }) => ({ name }))
  delete json.images
  delete json.textures
  bytes.fill(32, 20, end)
  bytes.write(JSON.stringify(json), 20)
  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), "")
  scene.updateMatrixWorld(true)
  const parts = {}
  scene.traverse((o) => {
    if (o.isSkinnedMesh) parts[o.material.name] = o
  })
  return { scene, parts }
}

function triangles(mesh) {
  const index = mesh.geometry.index.array
  const points = Array.from({ length: mesh.geometry.attributes.position.count }, (_, i) =>
    mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld)
  )
  const result = []
  for (let i = 0; i < index.length; i += 3) {
    const v = [points[index[i]], points[index[i + 1]], points[index[i + 2]]]
    result.push({ v, box: new Box3().setFromPoints(v) })
  }
  return result
}

// Count proper edge crossings, excluding shared edges and endpoint contact.
const ray = new Ray(),
  hit = new Vector3()
function crosses(a, b) {
  for (let k = 0; k < 3; k++) {
    ray.origin.copy(a[k])
    ray.direction.subVectors(a[(k + 1) % 3], a[k])
    const length = ray.direction.length()
    ray.direction.normalize()
    if (!ray.intersectTriangle(...b, false, hit)) continue
    const d = ray.origin.distanceTo(hit)
    if (d > 1e-6 && d < length - 1e-6) return true
  }
  return false
}
function collisions(a, b) {
  const bounds = new Box3()
  for (const t of b) bounds.union(t.box)
  let count = 0
  for (const x of a)
    if (x.box.intersectsBox(bounds)) {
      for (const y of b) if (x.box.intersectsBox(y.box) && (crosses(x.v, y.v) || crosses(y.v, x.v))) count++
    }
  return count
}

for (const lod of [0, 1]) {
  const file = "lod" + lod + ".glb"
  const { scene, parts } = await load(file)
  const base = await load("../thalbern-hand-sculpt/" + file)
  const card = parts["face-card"]
  for (const [name, mesh] of Object.entries(parts)) {
    const other = base.parts[name].geometry
    assert.deepEqual(mesh.geometry.index.array, other.index.array)
    for (const [key, attribute] of Object.entries(mesh.geometry.attributes)) assert.deepEqual(attribute.array, other.attributes[key].array)
  }
  // Verify shared positions against the other actual primitives, independently
  // of the pipeline's topological boundary test.
  const key = (p, i) => [p.getX(i), p.getY(i), p.getZ(i)].join(",")
  // The original deforms in the vertex shader. Its brow must stay attached
  // to the separate lid, even at full lift and across duplicated UVs.
  const shader = new Face(base.scene, "thalbern", fit)
  shader.prepare(base.scene)
  assert(!shader.hasExpressions)
  const lidPos = base.parts.lid.geometry.attributes.position
  const rim = new Set(Array.from({ length: lidPos.count }, (_, i) => key(lidPos, i)))
  const { position, facePoint } = base.parts["face-card"].geometry.attributes
  let pinned = 0
  for (let i = 0; i < position.count; i++) {
    if (!rim.has(key(position, i))) continue
    assert.equal(facePoint.getW(i), 0, file + " brow separates from lid")
    pinned++
  }
  assert(pinned > 0)
  console.log(file, pinned, "shader brow vertices pinned to lids")
  const shared = new Set()
  const positions = card.geometry.attributes.position
  const keys = new Set(Array.from({ length: positions.count }, (_, i) => key(positions, i)))
  for (const mesh of Object.values(parts)) {
    if (mesh === card) continue
    const p = mesh.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      const k = key(p, i)
      if (keys.has(k)) shared.add(k)
    }
  }
  assert(shared.size > 0)
  for (let i = 0; i < positions.count; i++)
    if (shared.has(key(positions, i))) {
      for (const target of card.geometry.morphAttributes.position) assert.equal(key(target, i), "0,0,0")
    }
  console.log(file, shared.size, "shared points pinned")
  const face = new Face(scene, "thalbern", fit)
  face.prepare(scene)
  assert(face.hasExpressions)
  prepareFigurePicking(card, true)
  const center = scene.getObjectByName("Head").getWorldPosition(new Vector3())
  let picks = 0
  for (const pose of [null, ...Object.keys(EXPRESSIONS)]) {
    face.before()
    face.preview(pose)
    scene.updateMatrixWorld(true)
    const skin = triangles(card),
      lid = triangles(parts.lid),
      eye = triangles(parts.eye)
    const contacts = [collisions(skin, lid), collisions(skin, eye), collisions(lid, eye)]
    assert.deepEqual(contacts, [0, 0, 0], file + " " + pose + " crossings")
    for (const y of [0.025, 0.055, 0.115])
      for (const x of [-0.017, 0, 0.017]) {
        const caster = new Raycaster(center.clone().add(new Vector3(x, y, 0.5)), new Vector3(0, 0, -1))
        card.boundingSphere = null
        const actual = caster.intersectObject(card)
        const hits = []
        SkinnedMesh.prototype.raycast.call(card, caster, hits)
        assert(hits.length && actual.length)
        assert(Math.abs(actual[0].distance - Math.min(...hits.map((h) => h.distance))) < 1e-6)
        picks++
      }
  }
  const levels = new Set()
  for (let i = 0; i < 4300; i++) {
    face.before()
    face.update(0.001, null, { open: 0.7, round: 0.3 }, 1, true)
    const level = Math.round(face.pose.z * 20)
    if (levels.has(level)) continue
    levels.add(level)
    scene.updateMatrixWorld(true)
    const skin = triangles(card),
      lid = triangles(parts.lid),
      eye = triangles(parts.eye)
    assert.deepEqual([collisions(skin, lid), collisions(skin, eye), collisions(lid, eye)], [0, 0, 0])
  }
  assert.equal(levels.size, 21)
  console.log(file, picks, "picks, no eye or lid crossings at", levels.size, "blink samples during speech")
}
