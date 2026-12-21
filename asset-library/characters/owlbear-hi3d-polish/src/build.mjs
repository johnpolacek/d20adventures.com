import { measureGaits } from "../../../pipeline/gait.ts"
import { fit } from "./fit.mjs"
import { clearance } from "./clearance.mjs"
import { condition, floor, adjust, stride, limit, splay } from "./motion.mjs"
import fs from "node:fs"
import sharp from "sharp"
import { KHRMaterialsSpecular } from "@gltf-transform/extensions"
import { io, source } from "./mesh.mjs"
import { clamp, bake, materials } from "./maps.mjs"
const read = (file) => JSON.parse(fs.readFileSync(file))
const brief = read("character.json"),
  figure = read("../owlbear-hi3d/figure.json")
Object.assign(figure, {
  id: brief.id,
  name: brief.name,
  previous: brief.variantOf,
  compareLabel: "Polished",
  faceFrame: { lift: 0.17, forward: 0.22, distance: 2.35 },
})
figure.source.built = "2026-12-21"
function sculpt({ pos, p, values }, l) {
  const joints = values("JOINTS_0"),
    weights = values("WEIGHTS_0")
  for (let i = 0; i < pos.length; i++) {
    const [x, y, z] = pos[i],
      u = Math.abs(x) * 1250,
      v = (1 - y) * 1250,
      d = z * 1250
    const orbit = clamp((47 - Math.hypot(u - 96, v - 413)) / 13) * clamp((280 - d) / 25) * clamp((d - 145) / 40)
    const brow = clamp((d - 260) / 38) * clamp((190 - u) / 60) * Math.exp(-(((v - 393 + 0.3 * u) / 40) ** 2))
    const hook = clamp((d - 286) / 40) * clamp((v - 495) / 75) * clamp((45 - u) / 22)
    p.getAttribute("POSITION").setElement(i, [x, y - hook * 0.006, z + (7 * brow - (l ? 14 : 0) * orbit + 9 * hook) / 1250])
    // Preserve the four influences actually sampled by Three, with a rigid eye bed.
    const sum = weights[i].reduce((s, v) => s + v, 0)
    const head = joints[i].indexOf(5)
    const rigid = head >= 0 ? clamp((d - 140) / 50) * clamp((620 - v) / 100) : 0
    p.getAttribute("WEIGHTS_0").setElement(
      i,
      weights[i].map((w, k) => (w / sum) * (1 - rigid) + (k === head ? rigid : 0)),
    )
  }
  for (const key of ["JOINTS_1", "WEIGHTS_1"]) p.getAttribute(key)?.dispose()
}
async function eyes({ doc, mesh, root, p, index, values }, l) {
  const spec = doc.createExtension(KHRMaterialsSpecular)
  const n = [384, 192, 96][l],
    rgb = Buffer.alloc(n * n * 3)
  for (let i = 0; i < n * n; i++) {
    const x = (((i % n) + 0.5) * 2) / n - 1,
      y = ((Math.floor(i / n) + 0.5) * 2) / n - 1
    const r = Math.hypot(x, y),
      a = Math.atan2(y, x)
    const ray = Math.sin(a * 83 + 4 * r) + Math.sin(a * 131 - 3 * r) + Math.cos(a * 247 + Math.sin(r * 17))
    const iris = clamp((r - 0.393) * 54) * clamp((0.82 - r) * 13) * clamp(0.74 + y * 0.84 + 0.19 * x)
    const ring = Math.sin(56 * r + ray * 2 + Math.sin(23 * a)) * 0.08 + Math.cos(287 * a + Math.sin(r * 8)) * 0.09
    const light = clamp(0.68 + 0.21 * y + 0.14 * ray + ring + 0.09 * Math.sin(43 * r + ray) + 0.12 * Math.cos(a * 19))
    const glint = Math.exp(-((x + 0.18) ** 2 + (y + 0.14) ** 2) * 555)
    for (const [c, b] of [255, 161 + 25 * Math.sin(10 * r), 39].entries())
      rgb[i * 3 + c] = Math.min(255, 7 + c * 2 + b * iris * light + 207 * glint)
  }
  const t = doc
    .createTexture("Amber")
    .setImage(
      await sharp(rgb, { raw: { width: n, height: n, channels: 3 } })
        .webp({ quality: 96 })
        .toBuffer(),
    )
    .setMimeType("image/webp")
  const material = doc
    .createMaterial("Iris")
    .setBaseColorTexture(t)
    .setRoughnessFactor(0.32)
    .setMetallicFactor(0)
    .setEmissiveTexture(t)
    .setEmissiveFactor([0.32, 0.26, 0.14])
    .setExtension("KHR_materials_specular", spec.createSpecular().setSpecularFactor(0.33))
  const xyz = [],
    normal = [],
    uv = [],
    indices = [],
    rings = [10, 6, 4][l],
    segments = [48, 28, 16][l]
  // Reuse the scan's eye bed where there is enough geometry to carry a curved cornea.
  if (!l) {
    const coords = values("POSITION")
    const body = [],
      ids = new Map()
    const points = coords.map(([x, y, z]) => [(Math.abs(x * 1250 - 1) - 96) / 42, (1250 * (1 - y) - 413) / 41, z * 1250])
    for (let i = 0; i < index.length; i += 3) {
      const tri = index.slice(i, i + 3)
      if (
        !tri.every((k) => points[k][2] > 158 && points[k][2] < 276) ||
        tri.reduce((s, k) => s + Math.hypot(...points[k].slice(0, 2)), 0) > 3.1
      ) {
        body.push(...tri)
        continue
      }
      for (const k of tri) {
        if (!ids.has(k)) {
          ids.set(k, ids.size)
          const [x, y, d] = points[k],
            side = Math.sign(coords[k][0])
          const r = Math.hypot(x, y),
            f = clamp((1.1 - r) * 4)
          const z = d + (247 - 16 * x - 5 * y - 19 * r * r - d) * f
          coords[k][2] = z / 1250
          p.getAttribute("POSITION").setElement(k, coords[k])
          xyz.push(...coords[k])
          const nx = (side * (16 + 38 * x)) / 42,
            ny = -(5 + 38 * y) / 41
          const length = Math.hypot(nx, ny, 1)
          normal.push(nx / length, ny / length, 1 / length)
          uv.push(clamp(0.5 + x * side * 0.5), clamp(0.5 + y * 0.5))
        }
        indices.push(ids.get(k))
      }
    }
    p.getIndices().setArray(new Uint16Array(body))
  } else
    for (const side of [-1, 1]) {
      const start = xyz.length / 3
      for (let j = 0; j <= rings; j++)
        for (let i = 0; i < (j ? segments : 1); i++) {
          const r = j / rings,
            a = (i * 2 * Math.PI) / segments,
            x = r * Math.cos(a),
            y = r * Math.sin(a)
          const z = 248 - 16 * x * side - 5 * y - 19 * r * r - 17 * r ** 8
          xyz.push((1 + side * 96 + 42 * x) / 1250, 1 - (413 + 41 * y) / 1250, z / 1250)
          const dx = (16 * side + 38 * x + 136 * x * r ** 6) / 42,
            dy = -(5 + 38 * y + 136 * y * r ** 6) / 41
          const length = Math.hypot(dx, dy, 1)
          normal.push(dx / length, dy / length, 1 / length)
          uv.push(0.5 + x * 0.5, 0.5 + y * 0.5)
          if (!j) continue
          const b = start + 1 + (j - 1) * segments + i,
            c = start + 1 + (j - 1) * segments + ((i + 1) % segments)
          if (j === 1) indices.push(start, c, b)
          else indices.push(b - segments, c, b, b - segments, c - segments, c)
        }
    }
  const attr = (type, a, norm = false) =>
    doc.createAccessor().setType(type).setArray(a).setNormalized(norm).setBuffer(root.listBuffers()[0])
  const vec = (a) =>
    attr(
      "VEC3",
      Int16Array.from(a, (v) => Math.round(v * 32767)),
      true,
    )
  const count = xyz.length / 3
  const skin = (v) => Uint8Array.from({ length: count * 4 }, (_, i) => (i % 4 ? 0 : v))
  mesh.addPrimitive(
    doc
      .createPrimitive()
      .setMaterial(material)
      .setIndices(attr("SCALAR", new Uint16Array(indices)))
      .setAttribute("POSITION", vec(xyz))
      .setAttribute("NORMAL", vec(normal))
      .setAttribute(
        "TEXCOORD_0",
        attr(
          "VEC2",
          Uint16Array.from(uv, (x) => Math.round(65535 * x)),
          true,
        ),
      )
      .setAttribute("JOINTS_0", attr("VEC4", skin(5)))
      .setAttribute("WEIGHTS_0", attr("VEC4", skin(255), true)),
  )
}
const maps = await bake(await source(0))
const offsets = new Map()
for (const [l, meta] of [...figure.lods.entries()].reverse()) {
  const m = await source(l)
  sculpt(m, l)
  for (const clip of m.root.listAnimations()) {
    limit(clip)
    condition(clip)
    if (clip.getName() === "Walk Heavy") {
      stride(clip)
      splay(clip, 15, 24)
    } else if (clip.getName() === "Walk") {
      splay(clip, 22, 20)
    }
  }
  fit(m, l)
  if (!l) clearance(m.doc, m.p)
  for (const clip of m.root.listAnimations()) {
    // Keep the original folded pose in the skin fit. Open the arms only for playback.
    if (clip.getName() === "Idle Heavy") splay(clip, 26, 18)
    if (clip.getName() === "Idle") splay(clip, 18, 17)
    if (l === 2) offsets.set(clip.getName(), floor(m.root, clip))
    adjust(clip, offsets.get(clip.getName()))
  }
  if (l === 2) figure.motion.gaits = measureGaits(m.doc, figure.height, figure.motion.walk)
  // Rounding four channels independently can leave byte weights one unit short or over.
  const weights = m.p.getAttribute("WEIGHTS_0").getArray()
  if (weights instanceof Uint8Array) {
    for (let i = 0; i < weights.length; i += 4) {
      const row = weights.subarray(i, i + 4)
      row[row.indexOf(Math.max(...row))] += 255 - row.reduce((a, b) => a + b, 0)
    }
  }
  await materials(m, maps, l)
  await eyes(m, l)
  figure.rig.bones = m.root.listSkins()[0].listJoints().length
  await io.write(meta.file, m.doc)
  meta.triangles = m.mesh.listPrimitives().reduce((s, p) => s + p.getIndices().getCount() / 3, 0)
  meta.texture = [4096, 1536, 768][l]
  meta.megabytes = +(fs.statSync(meta.file).size / 1048576).toFixed(2)
  console.log(meta)
}
fs.writeFileSync("figure.json", JSON.stringify(figure, null, 2) + "\n")
