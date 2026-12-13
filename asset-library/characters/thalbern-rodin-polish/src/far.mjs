// Keep the expression and head/neck join even on the distant model.
// Preserve open boundaries between the coat, face, eyelids and corneas.
import { MeshoptSimplifier as S } from "meshoptimizer"
import { correct } from "../../thalbern-hi3d-polish/src/correct.mjs"
import { execFileSync } from "node:child_process"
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
    const limit = [5920, 756, 90, 180][j] * 3
    const options = ["LockBorder", "RegularizeLight"]
    // Give the thin finger silhouettes some of the existing triangle
    // budget. Geometry alone can collapse whole knuckles to a single point.
    const [indices] =
      j === 0
        ? S.simplifyWithAttributes(
            source,
            points,
            3,
            clothNormals(p),
            6,
            [0.8, 0.8, 0.8, 0.16, 0.17, 0.23],
            null,
            limit,
            0.085,
            options,
          )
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
  // Retune the shoulder spans on the actual reduced topology.
  const p = root.listMeshes()[0].listPrimitives()[0]
  const a = p.getAttribute("POSITION"),
    j = p.getAttribute("JOINTS_0"),
    w = p.getAttribute("WEIGHTS_0")
  const points = new Float32Array(11 * a.getCount())
  const skin = new Float32Array(8 * a.getCount())
  for (let i = 0; i < a.getCount(); i++) {
    points.set(
      a.getElement(i, []).map((x, k) => x * 910 + [0.5654, 910, 0.4957][k]),
      11 * i,
    )
    skin.set([...j.getElement(i, []), ...w.getElement(i, [])], 8 * i)
  }
  fs.writeFileSync("work/sculpt2.f32", points)
  fs.writeFileSync("work/weights2.f32", skin)
  fs.writeFileSync("work/body2.u32", Uint32Array.from(p.getIndices().getArray()))
  execFileSync("work/env/bin/python", ["src/drape.py", "far"], { stdio: "inherit" })
  const updated = new Float32Array(Uint8Array.from(fs.readFileSync("work/weights2.f32")).buffer)
  for (let i = 0; i < a.getCount(); i++) {
    const wt = Array.from(updated.slice(8 * i + 4, 8 * i + 8), (x) => Math.round(65535 * x))
    wt[wt.indexOf(Math.max(...wt))] += 65535 - wt.reduce((s, x) => s + x)
    w.getArray().set(wt, 4 * i)
    j.setElement(i, updated.subarray(8 * i, 8 * i + 4))
  }
  await correct(doc, 2)
  // Coarse triangles cross the full crook. Ease out their sleeve
  // correction a few frames earlier to avoid folding on recovery.
  const weights = root
    .listAnimations()
    .find((c) => c.getName() === "Shoot")
    .listChannels()
    .find((c) => c.getTargetPath() === "weights")
    .getSampler()
    .getOutput()
    .getArray()
  for (let i = 50; i < 60; i++) {
    const k = Math.max(0, Math.min(1, (59 - i) / 9))
    weights[i * 4 + 3] = k * k * (3 - 2 * k)
  }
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

function clothNormals(part) {
  const weights = part.getAttribute("WEIGHTS_0")
  const joints = part.getAttribute("JOINTS_0")
  const normals = part.getAttribute("NORMAL")
  const values = new Float32Array(normals.getCount() * 6)
  for (let i = 0; i < normals.getCount(); i++) {
    const w = weights.getElement(i, [])
    const bone = joints.getElement(i, [])[w.indexOf(Math.max(...w))]
    if ((bone >= 10 && bone <= 24) || (bone >= 29 && bone <= 43)) values.set(normals.getElement(i, []), i * 6)
    else if ([6, 7, 8, 25, 26, 27, 52, 53, 54, 55].includes(bone))
      values.set(
        normals.getElement(i, []).map((x) => x * 0.12),
        i * 6,
      )
    const ids = joints.getElement(i, [])
    for (let j = 0; j < 4; j++) {
      const b = ids[j]
      const k = b === 7 || b === 26 ? 3 : b === 8 || b === 27 ? 4 : [52, 53, 54, 55].includes(b) ? 5 : -1
      if (k !== -1) values[6 * i + k] += w[j]
    }
  }
  return values
}
