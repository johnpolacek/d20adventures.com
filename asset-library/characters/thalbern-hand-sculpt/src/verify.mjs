import { strict as assert } from "node:assert"
import { gltfIO } from "../../../pipeline/gltf.ts"

const io = await gltfIO()
for (const i of [0, 1, 2]) {
  const original = await io.read("../thalbern-hand-polish/lod" + i + ".glb")
  const trial = await io.read("lod" + i + ".glb")
  function tracks(doc) {
    return doc
      .getRoot()
      .listAnimations()
      .map((a) => [
        a.getName(),
        a.listChannels().map((c) => {
          const s = c.getSampler()
          return [
            c.getTargetNode().getName(),
            c.getTargetPath(),
            s.getInterpolation(),
            s.getInput().getArray(),
            s.getOutput().getArray(),
          ]
        }),
      ])
  }
  assert.deepEqual(tracks(trial), tracks(original))
  function skeleton(doc) {
    const skin = doc.getRoot().listSkins()[0]
    return [
      skin.getInverseBindMatrices().getArray(),
      skin.listJoints().map((j) => [j.getName(), j.getParentNode()?.getName(), j.getMatrix()]),
    ]
  }
  assert.deepEqual(skeleton(trial), skeleton(original))
  const parts = (doc) => doc.getRoot().listMeshes()[0].listPrimitives()
  const before = parts(original)
  const after = parts(trial)
  const layers = (prim) => [prim, ...prim.listTargets()]
  const body = before[0]
  const keys = new Set(Array.from(body.getIndices().getArray(), (j) => body.getAttribute("POSITION").getElement(j, []).join()))
  for (const [j, part] of before.entries()) {
    const hand = part.getMaterial().getName() === "hand-card"
    const dst = after[j]
    const src = part.getAttribute("POSITION")
    const rim = Array.from({ length: src.getCount() }, (_, k) => k).filter((k) => keys.has(src.getElement(k, []).join()))
    if (hand) assert(rim.length > 0)
    else assert.deepEqual(part.getIndices().getArray(), dst.getIndices().getArray())
    for (const [n, layer] of layers(part).entries()) {
      for (const name of layer.listSemantics()) {
        const ref = layer.getAttribute(name),
          result = layers(dst)[n].getAttribute(name)
        const a = ref.getArray(),
          b = result.getArray()
        if (!hand || !["POSITION", "NORMAL"].includes(name)) assert.deepEqual(a, b.subarray(0, a.length), name)
        else for (const k of rim) assert.deepEqual(ref.getElement(k, []), result.getElement(k, []), name + " rim at " + k)
        assert(b.every(Number.isFinite))
      }
    }
    if (hand) {
      const w = dst.getAttribute("WEIGHTS_0")
      for (let k = 0; k < w.getCount(); k++) assert(Math.abs(w.getElement(k, []).reduce((a, b) => a + b) - 1) < 1e-6)
      console.log("LOD", i, "rim", rim.length, "original vertices", src.getCount(), "sculpt vertices", w.getCount())
      // Re-evaluate on the same triangle IDs for comparable intersection counts.
      dst.getIndices().setArray(part.getIndices().getArray().slice())
      for (const layer of layers(dst))
        for (const a of layer.listAttributes()) a.setArray(a.getArray().slice(0, src.getCount() * a.getElementSize()))
    }
  }
  await io.write("work/lod" + i + ".glb", trial)
}
