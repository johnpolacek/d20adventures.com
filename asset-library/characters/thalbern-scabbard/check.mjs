// Check the exported files, including any quantization or reordering on write.
import assert from "node:assert/strict"
import fs from "node:fs"
import { Vector3 } from "three"
import { gltfIO } from "../../pipeline/gltf.ts"
import { mul, posed, positionsAt, skinPoint } from "../../pipeline/pose.ts"

const io = await gltfIO()
const figure = JSON.parse(fs.readFileSync("figure.json"))
for (const lod of figure.lods) {
  const doc = await io.read(lod.file)
  const root = doc.getRoot()
  const skin = root.listSkins()[0]
  const joints = skin.listJoints()
  const binds = joints.map((_, i) => skin.getInverseBindMatrices().getElement(i, []))
  const pivot = joints.findIndex(j => j.getName() === "Scabbard.L")
  assert.equal(joints[pivot].getParentNode().getName(), "Hips")
  assert.equal(joints.length, figure.rig.bones)
  const mesh = root.listMeshes()[0]
  assert.equal(mesh.listPrimitives().reduce((n, p) => n + p.getIndices().getCount() / 3, 0), lod.triangles)
  const body = mesh.listPrimitives()[0]
  const position = body.getAttribute("POSITION")
  const indices = body.getAttribute("JOINTS_0")
  const weights = body.getAttribute("WEIGHTS_0")
  const rest = positionsAt(doc, body, null)(0)
  // UV splits and the two new faces have distinct vertices. Across every
  // edge of the repair, both sides must agree on position and skinning.
  const keys = []
  for (let i = 0; i < position.getCount(); i++) {
    const [x, y, z] = rest(i)
    if (x < 0.15 || x > 0.36 || y < -0.49 || y > 0.025 || z < -0.08) continue
    keys[i] = [x, y, z, ...indices.getElement(i, []), ...weights.getElement(i, [])].join(",")
  }
  const faces = body.getIndices().getArray()
  const open = new Set()
  for (let i = 0; i < faces.length; i++) {
    const a = keys[faces[i]], b = keys[faces[i % 3 === 2 ? i - 2 : i + 1]]
    if (a && b && a !== b && !open.delete(b + " " + a)) open.add(a + " " + b)
  }
  assert.equal(open.size, 0, "Open seam at the left thigh")
  // Pick by position so we also catch a vertex mistakenly assigned to the thigh.
  const marks = [[0.122, 0.306, 0.164], [0.139, 0.206, 0.152], [0.175, 0.103, 0.132],
    [0.234, -0.105, 0.065], [0.263, -0.244, 0.026], [0.33, -0.445, -0.028]]
  const samples = marks.map(mark => {
    const target = new Vector3(...mark)
    let distance = Infinity, index = -1
    for (let i = 0; i < position.getCount(); i++) {
      const d = target.distanceTo(new Vector3(...rest(i)))
      if (d < distance) {
        distance = d
        index = i
      }
    }
    assert.ok(distance < 0.04)
    const j = indices.getElement(index, []), w = weights.getElement(index, [])
    assert.equal(j[0], pivot)
    assert.equal(w[0], 1)
    return { index, j, w }
  })
  const points = (at, world) => {
    const matrices = joints.map((joint, i) => mul(world(joint), binds[i]))
    return samples.map(({ index, j, w }) => new Vector3(...skinPoint(at(index), j, w, matrices)))
  }
  const original = points(rest, posed(null)(0))
  const clips = root.listAnimations()
  assert.deepEqual(clips.map(c => c.getName()).sort(), figure.clips.slice().sort())
  let drift = 0, frames = 0, low = Infinity
  for (const clip of clips) {
    const sample = posed(clip)
    const shape = positionsAt(doc, body, clip)
    const duration = Math.max(...clip.listSamplers().map(s => s.getInput().getMax([])[0]))
    for (let f = 0; f <= Math.ceil(duration * 60); f++) {
      const time = Math.min(duration, f / 60)
      const p = points(shape(time), sample(time))
      low = Math.min(low, p.at(-1).y)
      for (let i = 0; i < p.length; i++) {
        for (let k = 0; k < i; k++) {
          drift = Math.max(drift, Math.abs(p[i].distanceTo(p[k]) - original[i].distanceTo(original[k])))
        }
      }
      frames++
    }
  }
  console.log(lod.file, frames, "samples, max change", (1000 * drift).toFixed(5), "mm, lowest tip", low.toFixed(4))
  assert.ok(drift < 0.0001, "Scabbard flexes by more than 0.1 mm")
  assert.ok(low > -0.91, "Scabbard tip passes through the floor")
}
