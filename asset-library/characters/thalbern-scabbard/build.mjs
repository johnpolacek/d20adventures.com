// Local Asset Library comparison. The face selection and both edges of the
// seam are authored on the packed SkinTokens meshes, before any reordering.
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { Matrix4, Quaternion, Vector3 } from "three"
import fs from "node:fs"
import { gltfIO } from "../../pipeline/gltf.ts"

const base = "thalbern-skintokens"
const id = "thalbern-scabbard"
const src = "../" + base + "/"
const cuts = [
  {
    sha: "f91aa4432921e0ac4ded190c5b0d36c6bb13d7fc3cfed82ea7a38152423300cc",
    faces: [
      [103262], [103264], [103266, 103283], [103287, 103314], [103317, 103320],
      [103322], [103324], [103350, 103419], [103428, 103586], [103613, 103620],
      [103670, 103674], [103712, 103784], [103820, 103823], [103827, 104099],
      [104107, 104861], [104903], [110294, 110296], [110315, 110328],
      [111583, 111606], [130949, 130965], [130967, 130971], [130977],
    ],
    front: [54417, 54453, 54419, 54420, 54422, 54423, 54435, 54437, 55274, 58047, 58043, 58041, 58039, 54757, 54755, 54753],
    back: [54529, 54616, 54617, 54634, 54635, 54638, 54667, 54668, 54669, 54691, 54692, 54733],
  },
  {
    sha: "553734129d51f6606c11f6b4e93012a2599630426e62438abfb7c286d4357330",
    faces: [[8059, 8105], [8258, 8265], [8267, 8299]],
    front: [5185, 5207, 5058],
    back: [5087, 5044, 5059],
  },
  {
    sha: "59032e651930ad01d02d57d4a9e59bfac0c574c1b0ba13b8df66b24b36a1600c",
    faces: [[2853, 2884]],
    front: [1930, 1921, 1920],
    back: [1798, 1919],
  },
]

// A hinge just under the guard. The two ground moves need clearance as
// the hips roll over. The other clips inherit the rest transform.
function hinge(doc) {
  const root = doc.getRoot()
  const skin = root.listSkins()[0]
  const bind = skin.getInverseBindMatrices()
  const hips = new Matrix4().fromArray(bind.getElement(0, []))
  const pivot = new Vector3(0.17, 0.108, 0.117).applyMatrix4(hips)
  const axis = new Vector3(-0.92, 0, 0.392).transformDirection(hips)
  const node = doc.createNode("Scabbard.L").setTranslation(pivot.toArray())
  const index = skin.listJoints().length
  skin.listJoints()[0].addChild(node)
  skin.addJoint(node)
  const inverse = new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z).multiply(hips)
  bind.setArray(new Float32Array([...bind.getArray(), ...inverse.toArray()]))
  const keys = {
    Dodge: [[0.54, 0], [0.61, 4], [0.69, 20], [0.76, 43], [0.8, 47], [0.85, 44], [0.94, 25], [1.05, 5], [1.13, 0]],
    Fall: [[0.70, 0], [0.82, 5], [0.92, 13], [1.02, 8], [1.2, 0]],
  }
  for (const [name, frames] of Object.entries(keys)) {
    const clip = root.listAnimations().find(c => c.getName() === name)
    const values = frames.flatMap(([, angle]) => new Quaternion().setFromAxisAngle(axis, angle * Math.PI / 180).toArray())
    const stream = (type, data) => doc.createAccessor().setType(type).setArray(new Float32Array(data)).setBuffer(bind.getBuffer())
    const sampler = doc.createAnimationSampler()
      .setInput(stream("SCALAR", frames.map(([t]) => t)))
      .setOutput(stream("VEC4", values))
    clip.addSampler(sampler)
    clip.addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath("rotation").setSampler(sampler))
  }
  return index
}

function separate(mesh, { faces, front, back }, joint) {
  const pos = mesh.getAttribute("POSITION")
  const joints = mesh.getAttribute("JOINTS_0")
  const weights = mesh.getAttribute("WEIGHTS_0")
  const indices = mesh.getIndices()
  const triangles = Array.from(indices.getArray())
  const seam = [...front, ...back]
  const copies = []
  function copy(i) {
    return pos.getCount() + copies.push(i) - 1
  }
  // Keep the upper two corners sewn to the belt. Below that, give the
  // scabbard and trousers independent vertices, including all shape keys.
  const outside = new Map(seam.map(i => [i, i === front[0] || i === back[0] ? i : copy(i)]))
  const rigid = new Set()
  for (const [first, last = first] of faces) {
    for (let k = first * 3; k < (last + 1) * 3; k++) {
      const i = triangles[k]
      triangles[k] = outside.get(i) ?? i
      rigid.add(triangles[k])
    }
  }

  // Close both cut surfaces with opposite winding. Give the two interiors
  // their own UVs and normals so no triangle interpolates across the atlas.
  const cloth = new Map(seam.map(i => [i, copy(i)]))
  const lining = new Map(seam.map(i => [i, outside.get(i) === i ? cloth.get(i) : copy(i)]))
  const height = i => pos.getElement(i, [])[1]
  let a = 0, b = 0
  while (a + 1 < front.length || b + 1 < back.length) {
    const u = front[a], v = back[b]
    const w = b + 1 === back.length || (a + 1 < front.length && height(front[a + 1]) > height(back[b + 1]))
      ? front[++a] : back[++b]
    triangles.push(cloth.get(u), cloth.get(w), cloth.get(v), lining.get(u), lining.get(v), lining.get(w))
  }
  indices.setArray(new (indices.getArray().constructor)(triangles))
  for (const part of [mesh, ...mesh.listTargets()]) {
    for (const attr of part.listAttributes()) {
      const data = attr.getArray()
      const size = attr.getElementSize()
      const next = new data.constructor(data.length + copies.length * size)
      next.set(data)
      copies.forEach((i, k) => next.set(data.subarray(i * size, (i + 1) * size), data.length + k * size))
      attr.setArray(next)
    }
  }
  const uv = mesh.getAttribute("TEXCOORD_0")
  const normal = mesh.getAttribute("NORMAL")
  for (const i of seam) {
    // Project the newly exposed areas onto an intact strip of leather.
    const [, y, z] = pos.getElement(i, [])
    const patch = [(3630 + 1500 * y - 450 * z) / 4096, (522 - 730 * y - 1350 * z) / 4096]
    uv.setElement(cloth.get(i), patch)
    uv.setElement(lining.get(i), patch)
    // The original seam normals turn into the recess under the scabbard.
    // Smooth those edges into the thigh and shade the leather under the belt.
    const n = new Vector3(1, -0.07, (z - 0.026) * 10).normalize().toArray()
    normal.setElement(i, n)
    normal.setElement(cloth.get(i), n)
    const shade = 0.28 + Math.max(0, -y) * 1.6
    mesh.getAttribute("COLOR_0").setElement(cloth.get(i), [shade, shade, shade, 1])
    if (outside.get(i) !== i) normal.setElement(lining.get(i), [-0.9, -0.05, -0.433])
    rigid.add(lining.get(i))
  }

  // The original grip, guard and belt loop sit above the cut. Feather the
  // attachment into the surrounding leather, never into the free end.
  for (let i = 0; i < pos.getCount(); i++) {
    const [x, y, z] = pos.getElement(i, []).map(n => n * 1000)
    const edge = Math.min(x - 70, 255 - x, y + 36, 345 - y, z - 48, x + 0.8 * z - 235)
    const blend = rigid.has(i) ? 1 : Math.min(1, 1 + edge / 55)
    if (blend <= 0) continue
    // Keep UV splits sewn together at the belt. Below the seam the
    // free end angles slightly away from the thigh.
    if ((rigid.has(i) || (y >= -10 && blend === 1)) && y < 0) {
      pos.setElement(i, [(x - y * 0.07) / 1000, y / 1000, z / 1000])
    }
    const js = joints.getElement(i, [])
    const ws = weights.getElement(i, [])
    const rest = ws.map((w, k) => [js[k], Math.round(255 * w * (1 - blend))])
      .filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]).slice(0, 3)
    while (rest.length < 3) rest.push([0, 0])
    joints.setElement(i, [joint, ...rest.map(([j]) => j)])
    weights.setElement(i, [1 - rest.reduce((s, [, w]) => s + w, 0) / 255, ...rest.map(([, w]) => w / 255)])
  }
  return 2 * (seam.length - 2)
}

const read = file => JSON.parse(fs.readFileSync(src + file))
const save = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n")
const fields = { id, name: "Thalbern (rigid scabbard)", compareLabel: "Rigid scabbard", previous: base }
const figure = { ...read("figure.json"), ...fields }
const io = await gltfIO()
for (const [level, lod] of figure.lods.entries()) {
  const bytes = fs.readFileSync(src + lod.file)
  assert.equal(createHash("sha256").update(bytes).digest("hex"), cuts[level].sha, "Expected the packed SkinTokens mesh")
  const doc = await io.readBinary(bytes)
  const root = doc.getRoot()
  assert.equal(root.listSkins()[0].listJoints()[0].getName(), "Hips")
  lod.triangles += separate(root.listMeshes()[0].listPrimitives()[0], cuts[level], hinge(doc))
  await io.write(lod.file, doc)
  lod.megabytes = +(fs.statSync(lod.file).size / 1024 ** 2).toFixed(2)
  console.log(lod)
}
figure.rig.bones += 1
figure.source.built = "2026-12-16"
figure.rig.weights = "SkinTokens seed 17 with rigid left scabbard"
save("figure.json", figure)
save("character.json", { ...read("character.json"), ...fields, trialOf: base })
for (const file of [figure.front, figure.thumb]) fs.copyFileSync(src + file, file)
const manifest = read("manifest.json")
manifest.id = id
manifest.status = "review-only"
manifest.provenance.pipeline = "SkinTokens Thalbern with the left scabbard separated from the thigh on a belt pivot"
manifest.provenance.source = manifest.files.sourceModel = manifest.files.mainModel
delete manifest.files.editableModel
for (const key of ["mainModel", "runtimeModel", "catalogPng"]) manifest.files[key] = manifest.files[key].replace(base, id)
for (const action of manifest.actions) action.file = manifest.files.mainModel
manifest.catalog.cardImage = manifest.files.catalogPng
manifest.catalog.inspectorRoute = manifest.catalog.inspectorRoute.replace(base, id)
Object.assign(manifest.verification, { browserNarrow: false, dragRotation: false, allActions: false })
manifest.verificationNote = "All 20 clips sampled at all three levels. The mesh check flags the same two folds as SkinTokens. Local comparison only."
save("manifest.json", manifest)
