import { strict as assert } from "node:assert"
import { Vector3, Matrix4 } from "three"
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
  const keys = new Map()
  for (const k of new Set(body.getIndices().getArray())) {
    const key = body.getAttribute("POSITION").getElement(k, []).join()
    if (!keys.has(key)) keys.set(key, [])
    keys.get(key).push(k)
  }
  const skin = original.getRoot().listSkins()[0]
  const joints = skin.listJoints()
  const at = (k) => new Vector3().fromArray(joints[k].getWorldMatrix(), 12)
  const world = new Matrix4().fromArray(joints[0].getWorldMatrix()).multiply(new Matrix4().fromArray(skin.getInverseBindMatrices().getElement(0, [])))
  const wrists = [9, 28].map((h) => ({ origin: at(h), axis: at(h + 7).sub(at(h)).normalize() }))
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
        const shading = n === 0 && (name === "NORMAL" || name === "COLOR_0")
        if (shading && part === body) {
          // The band of skin above the cuff belongs to the body atlas.
          // Only change its shading, and leave the cuff itself untouched.
          for (let k = 0; k < src.getCount(); k++) {
            const start = k * ref.getElementSize()
            if (name === "COLOR_0") assert.equal(a[start + 3], b[start + 3])
            if (a[start] === b[start] && a[start + 1] === b[start + 1] && a[start + 2] === b[start + 2]) continue
            const point = new Vector3().fromArray(src.getElement(k, [])).applyMatrix4(world)
            const { origin, axis } = wrists[point.x < 0 ? 1 : 0]
            const mm = point.sub(origin).multiplyScalar(1000)
            assert(mm.length() < 140 && mm.dot(axis) > 29 && mm.dot(axis) < 114, "Outside bare hand " + k)
          }
        } else if (hand && shading) {
          for (const k of rim) {
            const copies = keys.get(src.getElement(k, []).join())
            const originalValue = ref.getElement(k, []).join()
            const updated = result.getElement(k, []).join()
            const old = body.getAttribute(name)
            const current = after[0].getAttribute(name)
            // The two pre-existing LOD2 tint splits on the opposite wrist
            // must stay byte-identical on each side. All other pairs match.
            const matching = copies.filter((id) => old.getElement(id, []).join() === originalValue)
            if (!matching.length) {
              assert(i === 2 && name === "COLOR_0", "Unexpected original seam at " + k)
              assert.equal(updated, originalValue)
              for (const id of copies) assert.deepEqual(old.getElement(id, []), current.getElement(id, []))
            } else {
              assert(matching.every((id) => current.getElement(id, []).join() === updated), name + " seam at " + k)
            }
          }
        } else if (!hand || !["POSITION", "NORMAL"].includes(name)) assert.deepEqual(a, b.subarray(0, a.length), name)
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
