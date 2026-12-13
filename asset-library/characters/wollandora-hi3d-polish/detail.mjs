import { execFileSync } from "node:child_process"
import fs from "node:fs"
import { MeshoptSimplifier } from "meshoptimizer"
import sharp from "sharp"
import { KHRMaterialsSpecular } from "@gltf-transform/extensions"

// Seat the loose autumn leaves in the braid. Keep each island rigid,
// including the duplicate vertices along its UV seams.
export function wreath(p) {
  const pos = p.getAttribute("POSITION")
  const parent = Array.from({ length: pos.getCount() }, (_, i) => i)
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const seen = new Map()
  for (let i = 0; i < parent.length; i++) {
    const key = pos.getElement(i, []).join()
    if (seen.has(key)) parent[i] = seen.get(key)
    seen.set(key, i)
  }
  const index = p.getIndices().getArray()
  for (let i = 0; i < index.length; i += 3) {
    for (const n of [1, 2]) parent[find(index[i + n])] = find(index[i])
  }
  const groups = [
    ...Map.groupBy(
      parent.map((_, i) => i),
      find,
    ).values(),
  ].sort((a, b) => b.length - a.length)
  const crown = groups
    .shift()
    .map((i) => pos.getElement(i, []))
    .filter(([, y]) => y > 0.7)
  for (const group of groups) {
    if (group.length > 1000) continue
    const points = group.map((i) => pos.getElement(i, []))
    const [x, y] = [0, 1].map((k) => points.reduce((s, v) => s + v[k], 0) / group.length)
    if (y < 0.75 || Math.abs(x) < 0.12) continue
    let closest = Infinity,
      delta
    for (const [a, b, c] of points) {
      for (const [u, v, w] of crown) {
        const d = (u - a) ** 2 + (v - b) ** 2 + (w - c) ** 2
        if (d < closest) {
          closest = d
          delta = [u - a, v - b, w - c]
        }
      }
    }
    const travel = 1 + 0.002 / Math.max(0.004, Math.sqrt(closest))
    // Several leaves were bound to Hips and floated away on head turns.
    for (const i of group) {
      p.getAttribute("JOINTS_0").setElement(i, [5, 0, 0, 0])
      p.getAttribute("WEIGHTS_0").setElement(i, [1, 0, 0, 0])
      pos.setElement(
        i,
        pos.getElement(i, []).map((v, k) => v + travel * delta[k]),
      )
    }
  }
}

// The eye makeup, freckles and reflections are already in the portrait.
// Soften the projecting lash ridges in depth, keeping the UVs and silhouette.
export async function portrait(doc, p) {
  // Weld duplicate positions for the relaxation only. Moving one side
  // of a UV seam by itself leaves fine slits beside the outer lashes.
  const keys = new Map()
  const points = []
  for (const part of doc.getRoot().listMeshes()[0].listPrimitives()) {
    const a = part.getAttribute("POSITION"),
      n = part.getAttribute("NORMAL")
    const refs = Array.from({ length: a.getCount() }, (_, i) => {
      const v = a.getElement(i, [])
      if (v[1] < 0.735 || v[1] > 0.86 || v[2] < 0.05 || Math.abs(v[0]) > 0.1) return
      const key = v.join()
      if (!keys.has(key)) {
        const point = { v, normal: n.getElement(i, []), links: new Set(), copies: [] }
        keys.set(key, point)
        points.push(point)
      }
      const q = keys.get(key)
      q.copies.push({ a, n, i })
      return q
    })
    const idx = part.getIndices().getArray()
    for (let i = 0; i < idx.length; i += 3) {
      const tri = [refs[idx[i]], refs[idx[i + 1]], refs[idx[i + 2]]]
      for (const u of tri) for (const v of tri) if (u && v) u.links.add(v)
    }
  }
  for (let pass = 0; pass < 12; pass++) {
    const next = points.map((q) => {
      const [x, y, z] = q.v
      const r = Math.hypot((x - (x < 0.017 ? -0.017 : 0.052)) / 0.034, (y - 0.799) / 0.021)
      if (r >= 1 || q.links.size < 3) return
      const mix = Math.min(0.73, 2.5 * (1 - r))
      const mean = (get) => get(q) * (1 - mix) + (mix * [...q.links].reduce((s, l) => s + get(l), 0)) / q.links.size
      const n = [0, 1, 2].map((k) => mean((l) => l.normal[k]))
      return { v: [x, y, mean((l) => l.v[2])], normal: n.map((c) => c / Math.hypot(...n)) }
    })
    next.forEach((v, i) => {
      if (v) Object.assign(points[i], v)
    })
  }
  for (const q of points)
    for (const { a, n, i } of q.copies) {
      a.setElement(i, q.v)
      n.setElement(i, q.normal)
    }
  const spec = doc.createExtension(KHRMaterialsSpecular)
  const face = p.getMaterial()
  face.setExtension("KHR_materials_specular", spec.createSpecular().setSpecularFactor(0.36))
  face.setMetallicFactor(0)
  // Paint roughness in portrait UV space. The cornea and lower lip catch
  // a smaller highlight than the broad matte brow and cheeks.
  const size = 256
  const pixels = Buffer.alloc(size * size * 3)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size
      const spot = (cx, cy, w, h) => Math.exp(-(((u - cx) / w) ** 2 + ((v - cy) / h) ** 2))
      const eyes = spot(0.337, 0.397, 0.047, 0.022) + spot(0.65, 0.39, 0.047, 0.022)
      const lips = spot(0.49, 0.69, 0.092, 0.032)
      pixels[(y * size + x) * 3 + 1] = Math.round(194 - 92 * eyes - 56 * lips)
    }
  const image = await sharp(pixels, { raw: { width: size, height: size, channels: 3 } })
    .png()
    .toBuffer()
  const finish = doc.createTexture("Portrait roughness").setImage(image).setMimeType("image/png")
  face.setMetallicRoughnessTexture(finish)
  face.getMetallicRoughnessTextureInfo().setTexCoord(1)
}

// As on Thalbern, simplify the middle model with locked borders.
// Weight hand normals so the reduction retains the curl around the staff.
export async function far(root) {
  const s = MeshoptSimplifier
  await s.ready
  for (const [part, p] of root.listMeshes()[0].listPrimitives().entries()) {
    const a = p.getAttribute("POSITION")
    const xyz = new Float32Array(a.getCount() * 3)
    const hints = new Float32Array(xyz.length)
    for (let i = 0; i < a.getCount(); i++) {
      xyz.set(a.getElement(i, []), i * 3)
      const j = p.getAttribute("JOINTS_0").getElement(i, [])[0]
      if ((j >= 9 && j <= 24) || j === 28) hints.set(p.getAttribute("NORMAL").getElement(i, []), i * 3)
    }
    const src = Uint32Array.from(p.getIndices().getArray())
    const flags = ["LockBorder", "RegularizeLight"]
    const [indices] = part
      ? s.simplify(src, xyz, 3, 900 * 3, 0.085, flags)
      : s.simplifyWithAttributes(src, xyz, 3, hints, 3, [0.55, 0.55, 0.55], null, 5100 * 3, 0.085, flags)
    const [map, n] = s.compactMesh(indices)
    p.getIndices().setArray(Uint16Array.from(indices))
    for (const attr of p.listAttributes()) {
      const old = attr.getArray(),
        size = attr.getElementSize()
      const reduced = new old.constructor(n * size)
      for (let i = 0; i < map.length; i++) if (map[i] < n) reduced.set(old.subarray(i * size, (i + 1) * size), map[i] * size)
      attr.setArray(reduced)
    }
  }
  for (const t of root.listTextures()) {
    if (t.getMimeType() !== "image/webp") continue
    t.setImage(
      await sharp(t.getImage())
        .resize(t.getName() === "face-card" ? 320 : 512)
        .webp({ quality: 85 })
        .toBuffer(),
    )
  }
}

export function folds(parts) {
  const positions = [],
    indices = []
  for (const p of parts) {
    const a = p.getAttribute("POSITION")
    const offset = positions.length / 3
    for (const i of p.getIndices().getArray()) indices.push(i + offset)
    for (let i = 0; i < a.getCount(); i++) positions.push(...a.getElement(i, []))
  }
  const input = Buffer.concat(
    [Uint32Array.of(positions.length / 3), Float32Array.from(positions), Uint32Array.from(indices)].map((a) =>
      Buffer.from(a.buffer),
    ),
  )
  const file = "fold-input.bin"
  fs.writeFileSync(file, input)
  let bytes
  try {
    bytes = execFileSync("uv", [
      "run",
      "--python",
      "3.12",
      "--with",
      "numpy==2.5.5",
      "--with",
      "scipy==1.18.1",
      "python",
      "folds.py",
      file,
    ])
  } finally {
    fs.unlinkSync(file)
  }
  const out = new Float32Array(bytes.buffer, bytes.byteOffset, positions.length)
  let start = 0
  for (const p of parts) {
    const a = p.getAttribute("POSITION")
    for (let i = 0; i < a.getCount(); i++, start += 3) a.setElement(i, out.subarray(start, start + 3))
  }
}
