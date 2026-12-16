// Match every oriented rest triangle by geometry, including duplicates.
// Separate UV islands change the stride of the sampled mesh check.
import { strict as assert } from "node:assert"
import { gltfIO } from "../../../pipeline/gltf.ts"
import { extractDocumentMeshes, checkSelfIntersection } from "../../../pipeline/meshcheck.ts"

const io = await gltfIO()
for (const i of [0, 1, 2]) {
  const original = await io.read("../thalbern-scabbard/lod" + i + ".glb")
  const trial = await io.read("lod" + i + ".glb")
  const ids = new Map()
  function geometry(doc) {
    const [mesh] = extractDocumentMeshes(doc)
    const keys = mesh.vertices.map(p => {
      const k = p.join(",")
      if (!ids.has(k)) ids.set(k, ids.size)
      return ids.get(k)
    })
    return mesh.triangles.map(t => {
      const a = t.map(j => keys[j])
      const first = a.indexOf(Math.min(...a))
      return [...a.slice(first), ...a.slice(0, first)].join(",")
    }).sort()
  }
  assert.deepEqual(geometry(trial), geometry(original))
  function tracks(doc) {
    return doc.getRoot().listAnimations().map(a => [a.getName(), a.listChannels().map(c => {
      const s = c.getSampler()
      return [c.getTargetNode().getName(), c.getTargetPath(), s.getInterpolation(), s.getInput().getArray(), s.getOutput().getArray()]
    })])
  }
  assert.deepEqual(tracks(trial), tracks(original))
  function skeleton(doc) {
    const skin = doc.getRoot().listSkins()[0]
    return [skin.getInverseBindMatrices().getArray(),
            skin.listJoints().map(j => [j.getName(), j.getParentNode()?.getName(), j.getMatrix()])]
  }
  assert.deepEqual(skeleton(trial), skeleton(original))
  const base = original.getRoot().listMeshes()[0].listPrimitives()[0]
  const body = trial.getRoot().listMeshes()[0].listPrimitives()[0]
  for (const key of base.listSemantics()) {
    assert.deepEqual(body.getAttribute(key).getArray(), base.getAttribute(key).getArray(), key)
  }
  for (const i of [2, 3]) {
    for (const key of base.listTargets()[i].listSemantics()) {
      assert.deepEqual(body.listTargets()[i].getAttribute(key).getArray(), base.listTargets()[i].getAttribute(key).getArray())
    }
  }
  const [mesh] = extractDocumentMeshes(original)
  const report = checkSelfIntersection(mesh, { maxSamples: mesh.vertices.length })
  console.log("LOD", i, mesh.triangles.length, "identical triangles, identical tracks. Baseline folded vertices", report.foldedVertices)
}
