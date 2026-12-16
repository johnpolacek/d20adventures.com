// Exercise the real cached rig and two other figures without invoking the pilot CLI.
import assert from "node:assert/strict"
import { gltfIO } from "../../../pipeline/gltf.ts"
import { prepareSkin, sixth } from "../../../pipeline/pilot.ts"
const io = await gltfIO()
for (const id of ["thalbern", "branka", "lyra"]) {
  const doc = await io.read("../" + id + "-hi3d/pilot/rigged-all.glb")
  await prepareSkin(doc)
  const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0]
  const before = prim.getIndices().getArray().slice()
  const original = await io.read("../" + id + "-hi3d/pilot/rigged-all.glb")
  await prepareSkin(original)
  const legacy = sixth(original)
  const result = sixth(doc, true)
  console.log(id, result)
  // The decision of which digit to remove must match the original path.
  assert.deepEqual(result.filter(line => !line.includes("web:")), legacy)
  if (id === "branka") {
    assert.deepEqual(prim.getIndices().getArray(), before)
    continue
  }
  assert.equal(result.filter(line => line.includes("web:")).length, 2)
  const points = prim.getAttribute("POSITION")
  const index = prim.getIndices().getArray()
  const triangles = new Set()
  const keys = Array.from({length: points.getCount()}, (_, i) => points.getElement(i, []).join(","))
  for (let i = 0; i < index.length; i += 3) {
    const face = [keys[index[i]], keys[index[i+1]], keys[index[i+2]]].sort().join("|")
    assert(!triangles.has(face), "duplicate triangle")
    triangles.add(face)
  }
}
