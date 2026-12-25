// Cuts two CC0 Poly Haven scans down to what stands on a pier or a bookcase, and writes them as a module of numbers.
//   node scripts/stage-library-figures.mjs <folder with gothic_statue/ and marble_bust_01/>
import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { MeshoptSimplifier } from "meshoptimizer"
await MeshoptSimplifier.ready
const src = process.argv[2]
const read = (name) => {
  const dir = path.join(src, name)
  const g = JSON.parse(readFileSync(path.join(dir, `${name}.gltf`)))
  const bin = readFileSync(path.join(dir, g.buffers[0].uri))
  const acc = (i) => { const a = g.accessors[i], b = g.bufferViews[a.bufferView]; const n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type]; const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType]; const o = (b.byteOffset ?? 0) + (a.byteOffset ?? 0); return new T(bin.buffer.slice(bin.byteOffset + o, bin.byteOffset + o + a.count * n * T.BYTES_PER_ELEMENT)) }
  const p = g.meshes[0].primitives[0]
  return { pos: acc(p.attributes.POSITION), uv: acc(p.attributes.TEXCOORD_0), idx: new Uint32Array(acc(p.indices)) }
}
// Points at one place share a number, whichever side of a seam they are on.
function places(pos) {
  const seen = new Map()
  return Array.from({ length: pos.length / 3 }, (_, i) => { const k = [0, 1, 2].map((c) => Math.round(pos[i * 3 + c] * 4000)).join(); if (!seen.has(k)) seen.set(k, seen.size); return seen.get(k) })
}
function cut(name, { keep = () => true, tris, foot, scale }) {
  const m = read(name)
  const kept = []
  for (let i = 0; i < m.idx.length; i += 3) { const t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]].map((k) => [m.pos[k * 3], m.pos[k * 3 + 1], m.pos[k * 3 + 2]]); if (t.every(keep)) kept.push(m.idx[i], m.idx[i + 1], m.idx[i + 2]) }
  const [less, error] = MeshoptSimplifier.simplify(new Uint32Array(kept), m.pos, 3, tris * 3, 0.05, ["Prune"])
  const used = new Map(), pos = [], uv = [], idx = []
  for (const k of less) { if (!used.has(k)) { used.set(k, pos.length / 3); pos.push(m.pos[k * 3], m.pos[k * 3 + 1], m.pos[k * 3 + 2]); uv.push(m.uv[k * 2], 1 - m.uv[k * 2 + 1]) } idx.push(used.get(k)) }
  const lo = [0, 1, 2].map((c) => Math.min(...pos.filter((_, i) => i % 3 === c))), hi = [0, 1, 2].map((c) => Math.max(...pos.filter((_, i) => i % 3 === c)))
  const mid = foot ?? [(lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2]
  const tall = hi[1] - lo[1]
  const at = pos.map((x, i) => (x - [mid[0], lo[1], mid[1]][i % 3]) / tall)
  // How open to the air each point is: rays over the half round its normal looks at.
  const spot = places(pos)
  const n = new Float64Array(at.length)
  const tri = []
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at.slice(idx[i + k] * 3, idx[i + k] * 3 + 3))
    const [e, f] = [b.map((x, k) => x - a[k]), c.map((x, k) => x - a[k])]
    const q = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
    for (let k = 0; k < 3; k++) for (let c2 = 0; c2 < 3; c2++) n[spot[idx[i + k]] * 3 + c2] += q[c2]
    tri.push([a, e, f])
  }
  const rays = Array.from({ length: 40 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 40, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r] })
  const open = []
  for (let v = 0; v < at.length / 3; v++) {
    const w0 = spot[v] * 3
    const l = Math.hypot(n[w0], n[w0 + 1], n[w0 + 2]) || 1, N = [0, 1, 2].map((c) => n[w0 + c] / l)
    const o = [0, 1, 2].map((c) => at[v * 3 + c] + N[c] * 0.006)
    let free = 0, all = 0
    for (const d of rays) {
      const w = d[0] * N[0] + d[1] * N[1] + d[2] * N[2]
      if (w <= 0.05) continue
      all += w
      const hit = tri.some(([a, e, f]) => { const p = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]]; const det = e[0] * p[0] + e[1] * p[1] + e[2] * p[2]; if (Math.abs(det) < 1e-9) return false; const t = o.map((x, c) => x - a[c]); const u = (t[0] * p[0] + t[1] * p[1] + t[2] * p[2]) / det; if (u < 0 || u > 1) return false; const q = [t[1] * e[2] - t[2] * e[1], t[2] * e[0] - t[0] * e[2], t[0] * e[1] - t[1] * e[0]]; const z = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (z < 0 || u + z > 1) return false; const k = (f[0] * q[0] + f[1] * q[1] + f[2] * q[2]) / det; return k > 1e-4 && k < 0.4 })
      if (!hit) free += w
    }
    open.push(Math.round((free / (all || 1)) * 255))
  }
  console.log(name, pos.length / 3, "points", idx.length / 3, "triangles, error", error, "box", lo, hi)
  const b64 = (a) => Buffer.from(a.buffer).toString("base64")
  const turn = new Int8Array(at.map((_, i) => { const w0 = spot[Math.floor(i / 3)] * 3; return Math.round((n[w0 + (i % 3)] / (Math.hypot(n[w0], n[w0 + 1], n[w0 + 2]) || 1)) * 127) }))
  return `{ points: "${b64(new Int16Array(at.map((x) => Math.round(x * 16000))))}", faces: "${b64(new Uint16Array(idx))}", open: "${b64(new Uint8Array(open))}", normals: "${b64(turn)}", at: "${b64(new Uint16Array(uv.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 65535))))}" }`
}
// The statue loses the broken ground it stands on and the sword beside it.
const SAINT = { foot: [0.02, -0.35], keep: ([x, y, z]) => y > -0.99 && Math.abs(x - 0.03) < 0.36 && z > -0.74 && (y > -0.7 || (x > -0.27 && x < 0.28)) }
// Those near a camera take the most. The rest are over the piers.
const saint = cut("gothic_statue", { tris: 4200, ...SAINT })
const saintNear = cut("gothic_statue", { tris: 7600, ...SAINT })
const bust = cut("marble_bust_01", { tris: 1300 })
writeFileSync(process.argv[3] ?? "packages/stage/src/builders/library-figures.ts", `// Written by scripts/stage-library-figures.mjs from two CC0 Poly Haven scans, gothic_statue and marble_bust_01. Points are
// shares of the figure's own height, times 16000, and \`at\` is where each lies on the scan's own maps. \`open\` is how much air it sees.
export const FIGURES = {
  saint: ${saint},
  saintNear: ${saintNear},
  bust: ${bust},
}
`)
