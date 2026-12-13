import assert from "node:assert/strict"
import fs from "node:fs"
import { io, source } from "./mesh.mjs"
import { inspectDetail, checkDetail } from "../../../pipeline/detail.ts"

const figure = JSON.parse(fs.readFileSync("figure.json"))
const prior = JSON.parse(fs.readFileSync("../owlbear-hi3d/figure.json"))
assert.equal(figure.previous, prior.id)
assert.equal(figure.height, prior.height)
assert.deepEqual(figure.clips, prior.clips)
assert.deepEqual(figure.motion.lands, prior.motion.lands)
assert.equal(figure.motion.moves.melee, "Claw")
let full
for (const [level, lod] of figure.lods.entries()) {
  const doc = await io.read(lod.file)
  const root = doc.getRoot()
  const detail = inspectDetail(doc)
  full ??= detail
  checkDetail(detail, full, prior.clips)
  assert.ok(detail.eyes.Iris.textured)
  const names = (r) => r.listSkins()[0].listJoints().map((b) => b.getName())
  assert.deepEqual(names(root), names((await source(level)).root))
  assert.equal(names(root).length, figure.rig.bones)
  const parts = root.listMeshes()[0].listPrimitives()
  assert.equal(parts.length, 2)
  assert.equal(parts.reduce((n, p) => n + p.getIndices().getCount() / 3, 0), lod.triangles)
  const coat = parts[0].getMaterial()
  assert.deepEqual(coat.getBaseColorTexture().getSize(), [lod.texture, lod.texture])
  assert.ok(coat.getNormalTexture() && coat.getMetallicRoughnessTexture())
  assert.ok(!coat.getEmissiveTexture())
  for (const p of parts) {
    assert.ok(!p.getAttribute("JOINTS_1"))
    const w = p.getAttribute("WEIGHTS_0")
    for (let i = 0; i < w.getCount(); i++) {
      const weights = w.getElement(i, [])
      assert.ok(weights.every((x) => x >= 0 && x <= 1))
      assert.ok(Math.abs(weights.reduce((a, b) => a + b, 0) - 1) < 0.0001)
    }
  }
  console.log(lod.file, "skin, materials, skeleton, clips and triangle count OK")
}
