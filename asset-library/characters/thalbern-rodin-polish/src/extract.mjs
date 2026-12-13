// Work in the portrait workshop's millimetre frame. Convert back on export.
import { gltfIO } from "../../../pipeline/gltf.ts"
import fs from "node:fs"
const io = await gltfIO()
const dir = "work/project/asset-library/characters/study/"
for (const l of [0, 1]) {
  const doc = await io.read(dir + "lod" + l + ".glb")
  const p = doc.getRoot().listMeshes()[0].listPrimitives()[0]
  const count = p.getAttribute("POSITION").getCount()
  const v = new Float32Array(count * 11),
    w = new Float32Array(count * 8)
  for (let i = 0; i < count; i++) {
    const get = (k) => p.getAttribute(k)?.getElement(i, []) || []
    const [x, y, z] = get("POSITION")
    const bones = get("JOINTS_0").concat(get("JOINTS_1"))
    const pairs = get("WEIGHTS_0")
      .concat(get("WEIGHTS_1"))
      .map((x, j) => [bones[j], x])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
    const sum = pairs.reduce((s, a) => s + a[1], 0)
    if (!sum) throw Error("no skin at " + i)
    w.set(pairs.map((a) => a[0]).concat(pairs.map((a) => a[1] / sum)), 8 * i)
    v.set(
      [
        910 * x + 0.5654,
        910 * (1 + y),
        910 * z + 0.4957,
        ...get("NORMAL"),
        ...get("TEXCOORD_0"),
        0,
        0,
        (pairs.find((a) => a[0] === 5)?.[1] || 0) / sum,
      ],
      11 * i,
    )
  }
  fs.writeFileSync("work/skin" + l + ".f32", w)
  fs.writeFileSync("work/base" + l + "0.f32", v)
  fs.writeFileSync("work/base" + l + "0.u32", Uint32Array.from(p.getIndices().getArray()))
}
// Sample difficult poses for the local fit. Keep the full source clips.
const { posed, mul } = await import("../../../pipeline/pose.ts")
const root = (await io.read(dir + "lod2.glb")).getRoot()
const { condition } = await import("../../thalbern-hi3d-polish/src/motion.mjs")
for (const clip of root.listAnimations()) condition(clip)
const skin = root.listSkins()[0],
  train = []
// The second file extends the first set of poses. Include the transitions
// in the final shoulder fit, keeping the earlier seam fit unchanged.
function sample(poses, file) {
  for (const [name, samples] of Object.entries(poses)) {
    const at = posed(root.listAnimations().find((c) => c.getName() === name))
    for (const t of samples) {
      const m = at(t)
      skin.listJoints().forEach((b, i) => train.push(...mul(m(b), skin.getInverseBindMatrices().getElement(i, []))))
    }
  }
  fs.writeFileSync(file, new Uint8Array(Float32Array.from(train).buffer))
}
sample(
  {
    Idle: [0.6],
    Walk: [0.33],
    Run: [0.27, 0.4],
    Shoot: [0.5, 1.1, 1.42, 1.57, 1.87, 2.1],
    Swing: [0.33, 0.43],
    Combo: [0.37, 0.66, 0.7, 0.74, 2.37],
    Dodge: [0.24, 0.3, 0.36, 0.47],
    Fall: [0.97, 1.07, 1.33],
    Stab: [0.67],
    Cast: [1.1],
  },
  "work/training.f32",
)
sample(
  {
    Shoot: [0.56667, 0.6, 0.63333, 1.33, 0.46, 0.53, 0.67, 0.93, 1.0, 1.17, 1.26667, 1.36667, 1.6],
    Fall: [0.9, 1.3667],
    Throw: [0.2, 0.23333, 0.26667, 0.3],
    Dodge: [0.1, 0.17, 0.43, 0.26667, 0.33333],
    Combo: [0.667, 0.63333, 0.73333],
  },
  "work/drape.f32",
)
// fibres accepts a body and a separate head. Rodin ships just one atlas.
for (const suffix of ["f32", "u32"]) fs.writeFileSync("work/base01." + suffix, "")
