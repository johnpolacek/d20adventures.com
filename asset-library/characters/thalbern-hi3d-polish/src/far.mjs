// Keep the expression and head/neck join even on the distant model.
// Preserve open boundaries between the coat, face, eyelids and corneas.
import { MeshoptSimplifier as S } from "meshoptimizer"
import { correct } from "./correct.mjs"
import fs from "node:fs"
import sharp from "sharp"
export async function far(io, meta) {
  const doc = await io.read("work/reduce.glb"),
    root = doc.getRoot()
  await S.ready
  let triangles = 0
  for (const [j, p] of root.listMeshes()[0].listPrimitives().entries()) {
    const a = p.getAttribute("POSITION"),
      points = new Float32Array(a.getCount() * 3)
    for (let i = 0; i < a.getCount(); i++) points.set(a.getElement(i, []), 3 * i)
    const source = Uint32Array.from(p.getIndices().getArray())
    const limit = [5350, 756, 90, 180][j] * 3
    const options = ["LockBorder", "RegularizeLight"]
    // Give the thin finger silhouettes some of the existing triangle
    // budget. Geometry alone can collapse whole knuckles to a single point.
    const [indices] =
      j === 0
        ? S.simplifyWithAttributes(source, points, 3, fingerNormals(p), 3, [0.8, 0.8, 0.8], null, limit, 0.085, options)
        : S.simplify(source, points, 3, limit, 0.085, options)
    const [compact, n] = S.compactMesh(indices)
    p.getIndices().setArray(Uint16Array.from(indices))
    for (const attr of p.listAttributes()) {
      const old = attr.getArray(),
        size = attr.getElementSize()
      const array = new old.constructor(n * size)
      for (let i = 0; i < compact.length; i++)
        if (compact[i] < n) array.set(old.subarray(i * size, (i + 1) * size), compact[i] * size)
      attr.setArray(array)
    }
    triangles += indices.length / 3
    p.getMaterial().setNormalTexture(null)
  }
  for (const t of root.listTextures()) {
    const size = { coat: 768, finish: 384, head: 304, iris: 192 }[t.getName()]
    if (!size) {
      t.dispose()
      continue
    }
    t.setImage(await sharp(t.getImage()).resize(size).webp({ quality: 82, smartSubsample: true }).toBuffer())
  }
  await correct(doc, 2)
  await io.write("work/out.glb", doc)
  fs.renameSync("work/out.glb", "lod2.glb")
  meta.lods[2] = {
    file: "lod2.glb",
    triangles,
    megabytes: +(fs.statSync("lod2.glb").size / 1048576).toFixed(2),
    texture: 768,
  }
  console.log(meta.lods[2])
}

function fingerNormals(part) {
  const weights = part.getAttribute("WEIGHTS_0")
  const joints = part.getAttribute("JOINTS_0")
  const normals = part.getAttribute("NORMAL")
  const values = new Float32Array(normals.getCount() * 3)
  for (let i = 0; i < normals.getCount(); i++) {
    const w = weights.getElement(i, [])
    const bone = joints.getElement(i, [])[w.indexOf(Math.max(...w))]
    if ((bone >= 10 && bone <= 24) || (bone >= 29 && bone <= 43)) values.set(normals.getElement(i, []), i * 3)
  }
  return values
}
