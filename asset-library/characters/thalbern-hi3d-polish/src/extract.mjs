// The live figure stays read-only. Preserve its bind matrices and the ordering
// of the vertices. All authored measurements are millimetres above the soles.
import { gltfIO } from "../../../pipeline/gltf.ts"
import fs from "node:fs"
const io = await gltfIO()
for (let l = 0; l < 3; l++) {
  const doc = await io.read("../thalbern-hi3d/lod" + l + ".glb")
  const root = doc.getRoot()
  const prim = root.listMeshes()[0].listPrimitives()
  const parts = []
  for (const [k, p] of prim.entries()) {
    const pts = p.getAttribute("POSITION"),
      data = new Float32Array(pts.getCount() * 11)
    for (let j = 0; j < pts.getCount(); j++) {
      const [v, n, uv] = ["POSITION", "NORMAL", "TEXCOORD_0"].map((s) => p.getAttribute(s).getElement(j, []))
      const [x, y, z] = v
      const uv1 = k ? p.getAttribute("TEXCOORD_1").getElement(j, []) : [0, 0]
      const w = p.getAttribute("WEIGHTS_0").getElement(j, [])
      const id = p.getAttribute("JOINTS_0").getElement(j, [])
      data.set([x * 910 + 0.5654, y * 910 + 910, z * 910 + 0.4957, ...n, ...uv, ...uv1, w[id.indexOf(5)] ?? 0], j * 11)
    }
    if (l < 2) {
      const file = "work/skin" + l + ".f32"
      const w = new Float32Array(pts.getCount() * 8)
      for (let j = 0; j < pts.getCount(); j++) {
        w.set(p.getAttribute("JOINTS_0").getElement(j, []), 8 * j)
        w.set(p.getAttribute("WEIGHTS_0").getElement(j, []), 8 * j + 4)
      }
      fs.writeFileSync(file, new Uint8Array(w.buffer), { flag: k ? "a" : "w" })
    }
    const path = "work/base" + l + k
    fs.writeFileSync(path + ".f32", new Uint8Array(data.buffer))
    fs.writeFileSync(path + ".u32", new Uint8Array(Uint32Array.from(p.getIndices().getArray()).buffer))
    parts.push(path)
  }
  fs.writeFileSync("work/base" + l + ".json", JSON.stringify(parts))
  if (!l) {
    const material = prim[0].getMaterial()
    for (const [n, t] of [
      ["colour", material.getBaseColorTexture()],
      ["surface", material.getMetallicRoughnessTexture()],
      ["patch", prim[1].getMaterial().getBaseColorTexture()],
    ])
      fs.writeFileSync("work/" + n + ".webp", t.getImage())
  }
}
// Sample difficult poses for the local fit. Keep the full source clips.
const { posed, mul } = await import("../../../pipeline/pose.ts")
const root = (await io.read("../thalbern-hi3d/lod2.glb")).getRoot()
const skin = root.listSkins()[0],
  train = []
for (const [name, samples] of Object.entries({
  Idle: [0.6],
  Walk: [0.33],
  Run: [0.27, 0.4],
  Shoot: [1.57, 1.73, 2.1],
  Swing: [0.33, 0.43],
  Combo: [0.37, 0.7, 2.37],
  Dodge: [0.3, 0.47],
  Stab: [0.67],
  Cast: [1.1],
})) {
  const at = posed(root.listAnimations().find((c) => c.getName() === name))
  for (const t of samples) {
    const m = at(t)
    skin.listJoints().forEach((b, i) => train.push(...mul(m(b), skin.getInverseBindMatrices().getElement(i, []))))
  }
}
fs.writeFileSync("work/training.f32", new Uint8Array(Float32Array.from(train).buffer))
