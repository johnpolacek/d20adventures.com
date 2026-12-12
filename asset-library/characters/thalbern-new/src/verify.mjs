// Check *all* primitives, including shells and blended trim, after unpacking.
import { strict as assert } from "node:assert"
import fs from "node:fs"
import { gltfIO } from "../../../pipeline/gltf.ts"
import { inspectDocumentClips } from "../../../pipeline/clipcheck.ts"
import { mul, skinPoint } from "../../../pipeline/pose.ts"

const io = await gltfIO()
const f = JSON.parse(fs.readFileSync("figure.json"))
const manifest = JSON.parse(fs.readFileSync("manifest.json"))
const read = (a, i) => a.getElement(i, [])
let ref
const records = []
assert.equal(f.id, "thalbern-new")
assert.deepEqual(f.cast, [])
assert.equal(f.lods.length, 3)
for (const { file, triangles } of f.lods) {
  const d = await io.read(file)
  const root = d.getRoot()
  const clips = inspectDocumentClips(file, d)
  assert(clips.ok, JSON.stringify(clips.gates))
  assert.deepEqual(
    root.listAnimations().map((c) => c.getName()),
    f.clips,
  )
  assert.equal(root.listSkins().length, 1)
  const skin = root.listSkins()[0]
  const joints = skin.listJoints()
  assert.equal(joints.length, f.rig.bones)
  assert(joints.length <= manifest.budget.bones)
  assert(root.listTextures().length <= manifest.budget.textures)
  assert(root.listMaterials().length <= manifest.budget.materials)
  assert(root.listMeshes().length <= manifest.budget.skinnedMeshes)
  for (const socket of manifest.rig.sockets)
    assert(
      joints.some((j) => j.getName() === socket.name),
      socket.name,
    )
  const lid = joints.findIndex((j) => j.getName() === "LidTravel")
  const idle = root.listAnimations().find((a) => a.getName() === "Idle")
  const blink = idle
    .listChannels()
    .find((c) => c.getTargetNode() === joints[lid] && c.getTargetPath() === "translation")
    .getSampler()
    .getOutput()
  const gap = (i, j) => Math.hypot(...read(blink, i).map((v, k) => v - read(blink, j)[k]))
  assert(gap(0, blink.getCount() - 1) < 0.00001)
  assert(Math.max(...Array.from({ length: blink.getCount() }, (_, i) => gap(0, i))) > 0.017)
  let lidVertices = 0
  const bind = skin.getInverseBindMatrices()
  const bones = joints.map((j, i) => mul(j.getWorldMatrix(), read(bind, i)))
  const layout = joints.map((j) => [j.getName(), j.getTranslation(), j.getRotation()])
  if (ref) assert.deepEqual(ref, layout)
  ref = layout
  let count = 0,
    vertices = 0,
    lo = Infinity,
    hi = -Infinity,
    worst = 0,
    maxInfluences = 0
  for (const mesh of root.listMeshes())
    for (const p of mesh.listPrimitives()) {
      count += p.getIndices().getCount() / 3
      const [pos, j, w, tex, normal] = ["POSITION", "JOINTS_0", "WEIGHTS_0", "TEXCOORD_0", "NORMAL"].map((k) => p.getAttribute(k))
      assert(!p.getAttribute("WEIGHTS_1"))
      assert(p.getMaterial().getBaseColorTexture())
      for (let i = 0; i < pos.getCount(); i++) {
        const q = read(w, i),
          ids = read(j, i)
        const v = skinPoint(read(pos, i), ids, q, bones)
        assert([...v, ...read(tex, i), ...read(normal, i)].every(Number.isFinite))
        const e = Math.abs(1 - q.reduce((a, b) => a + b, 0))
        assert(e < 0.0001)
        assert(ids.every((id) => id >= 0 && id < joints.length))
        if (ids.some((n, k) => n === lid && q[k] > 0.1)) lidVertices++
        worst = Math.max(e, worst)
        maxInfluences = Math.max(maxInfluences, q.filter((k) => k > 0).length)
        lo = Math.min(lo, v[1])
        hi = Math.max(hi, v[1])
        vertices++
      }
    }
  assert(lidVertices > 5)
  assert(maxInfluences <= manifest.rig.maxSkinInfluences)
  assert.equal(count, triangles)
  assert(count <= manifest.budget.runtimeTriangles)
  assert(fs.statSync(file).size <= manifest.budget.runtimeBytes)
  assert(Math.abs(lo) < 0.001 && Math.abs(hi - 1.82) < 0.002, lo + " to " + hi)
  const record = {
    file,
    triangles,
    vertices,
    bones: bones.length,
    materials: root.listMaterials().length,
    textures: root.listTextures().length,
    lidVertices,
    range: [lo, hi],
    maxInfluences,
    worstWeightError: worst,
    clips: clips.clipCount,
    checks: Object.fromEntries(Object.values(clips.gates).map((g) => [g.gate, g.status])),
  }
  console.log(record)
  records.push(record)
}
fs.writeFileSync("proof/validation.json", JSON.stringify(records, null, 2) + "\n")
