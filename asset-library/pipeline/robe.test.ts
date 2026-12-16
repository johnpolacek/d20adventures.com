import assert from "node:assert/strict"
import { test } from "node:test"
import { Document } from "@gltf-transform/core"
import { splitRobe } from "./pilot"

test("the front panels follow opposite thighs, keeping the hips, seam, hem and back intact", () => {
  const doc = new Document()
  const skin = doc.createSkin()
  for (const name of ["Hips", "LeftUpLeg", "RightUpLeg"]) skin.addJoint(doc.createNode("mixamorig:" + name))
  const points = [[0.1, 0.25, 0.1], [-0.1, 0.25, 0.1], [0, 0.25, 0.1], [0.1, 0.25, -0.1], [0.1, 0, 0.1], [0.1, 1, 0.1]]
  const original = [0.25, 0.375, 0.375, 0]
  const weights = doc.createAccessor().setType("VEC4").setArray(new Float32Array(points.flatMap(() => original)))
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(points.flat())))
    .setAttribute("JOINTS_0", doc.createAccessor().setType("VEC4").setArray(new Uint16Array(points.flatMap(() => [0, 1, 2, 0]))))
    .setAttribute("WEIGHTS_0", weights)
  doc.createMesh().addPrimitive(prim)
  splitRobe(doc)
  for (const i of points.keys()) {
    const w = weights.getElement(i, [0, 0, 0, 0])
    assert.ok(Math.abs(w.reduce((sum, v) => sum + v, 0) - 1) < 1e-6)
    assert.equal(w[0], original[0])
    if (i < 2) assert.ok(w[i + 1] > 0.7)
    else assert.deepEqual(w, original)
  }
})
