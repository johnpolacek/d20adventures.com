// Run from the candidate directory after rebuilding.
import assert from "node:assert/strict"
import fs from "node:fs"
import { gltfIO } from "../../pipeline/gltf.ts"
import { checkDetail, inspectDetail } from "../../pipeline/detail.ts"

const figure = JSON.parse(fs.readFileSync("figure.json"))
const io = await gltfIO()
let full
for (const [level, meta] of figure.lods.entries()) {
  const doc = await io.read(meta.file)
  const root = doc.getRoot()
  const detail = inspectDetail(doc)
  full ??= detail
  checkDetail(detail, full, figure.clips)
  const joints = root.listSkins()[0].listJoints()
  assert.equal(joints.length, figure.rig.bones)
  const [wrist, knuckle] = ["RightHand", "RightHandMiddle1"].map((name) =>
    joints.find((b) => b.getName() === name).getWorldTranslation(),
  )
  assert(knuckle[2] - wrist[2] > 0.06, "Middle finger must point along the grip")
  const [body, face] = root.listMeshes()[0].listPrimitives()
  assert.equal(face.getMaterial().getName(), "face-card")
  assert.equal(face.getMaterial().getMetallicRoughnessTextureInfo().getTexCoord(), 1)
  assert.equal(body.getIndices().getCount() + face.getIndices().getCount(), 3 * meta.triangles)
  assert(meta.triangles <= [100000, 20000, 6000][level])
  for (const part of [body, face]) {
    const weights = part.getAttribute("WEIGHTS_0")
    assert(!part.getAttribute("WEIGHTS_1"))
    for (let i = 0; i < weights.getCount(); i++) {
      const sum = weights.getElement(i, []).reduce((a, b) => a + b)
      assert(Math.abs(sum - 1) < 1e-5, "Unnormalized weights at " + i)
    }
  }
  console.log(meta.file, meta.triangles, "triangles,", detail.clips.length, "clips")
}
