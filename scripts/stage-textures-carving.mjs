// The carving on the great ship at Opus 5.6's Kordavos docks (public/stage/textures/dock-carving*): one long running scroll
// of leaves round flowers, drawn here as a height map, then gilded on its high places and left dark in the ground behind.
// It repeats along its length.
//
//   node scripts/stage-textures-carving.mjs [folder to write to]
import path from "node:path"
import sharp from "sharp"

const out = process.argv[2] ?? "public/stage/textures"
const [W, H] = [2048, 1024]
const TAU = Math.PI * 2
let seed = 7
const r = (a = 0, b = 1) => { seed = (seed * 1664525 + 1013904223) % 4294967296; return a + (b - a) * (seed / 4294967296) }
const g = (v) => { const k = Math.round(Math.min(1, Math.max(0, v)) * 255); return `rgb(${k},${k},${k})` }
const n = (v) => v.toFixed(1)
const defs = []
const draw = []
let count = 0
const ramp = (a, b, stops) => { const id = `g${count++}`; defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(b[0])}" y2="${n(b[1])}">${stops.map(([o, v]) => `<stop offset="${o}" stop-color="${g(v)}"/>`).join("")}</linearGradient>`); return `url(#${id})` }
const line = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${n(x)} ${n(y)}`).join("")

// One lobe of a leaf: full in the middle, pointed, its tip turned back, with a groove down it.
function lobe(o, a, long, wide, lift) {
  const at = (f, s) => { const b = a + 0.5 * f * f * Math.sign(s || 1) * 0; return [o[0] + Math.cos(b) * f * long - Math.sin(b) * s * wide, o[1] + Math.sin(b) * f * long + Math.cos(b) * s * wide] }
  const p = [at(0, 0), at(0.18, 0.62), at(0.62, 0.74), at(1, 0.05), at(0.66, -0.66), at(0.2, -0.6)]
  const d = `M${n(p[0][0])} ${n(p[0][1])}C${p[1].map(n).join(" ")} ${p[2].map(n).join(" ")} ${p[3].map(n).join(" ")}C${p[4].map(n).join(" ")} ${p[5].map(n).join(" ")} ${p[0].map(n).join(" ")}Z`
  draw.push(`<path d="${d}" fill="none" stroke="${g(0.05)}" stroke-width="${n(6 + wide * 0.16)}" stroke-linejoin="round" opacity=".75"/>`)
  draw.push(`<path d="${d}" fill="${ramp(at(0, 0), at(1, 0), [[0, 0.36 * lift], [0.4, 0.8 * lift], [0.72, 1 * lift], [1, 0.62 * lift]])}"/>`)
  // Its near side falls away into shade, so the lobe is round and not a cut-out.
  draw.push(`<path d="M${at(0.05, 0).map(n).join(" ")}Q${at(0.5, -0.12).map(n).join(" ")} ${at(0.86, 0.02).map(n).join(" ")}Q${at(0.62, -0.6).map(n).join(" ")} ${at(0.22, -0.5).map(n).join(" ")}Z" fill="${g(0.3 * lift)}" opacity=".5"/>`)
  draw.push(`<path d="${line([at(0.08, 0.05), at(0.4, 0.1), at(0.74, 0.04)])}" fill="none" stroke="${g(0.18)}" stroke-width="${n(2 + wide * 0.07)}" stroke-linecap="round" opacity=".8"/>`)
}
// A leaf: lobes in pairs along a bent rib, the last ones first so each lies under the one before it.
function leaf(o, a, long, bend, lift = 1, pairs = 5) {
  const spine = [[...o, a]]
  for (let i = 1; i <= 20; i++) { const [x, y, b] = spine[i - 1]; const c = b + (bend / 20) * (0.4 + 1.2 * (i / 20)); spine.push([x + (Math.cos(c) * long) / 20, y + (Math.sin(c) * long) / 20, c]) }
  const at = (f) => spine[Math.min(20, Math.round(f * 20))]
  const tip = at(0.8)
  lobe(tip, tip[2] + bend * 0.25, long * 0.36, long * 0.15, lift)
  for (let i = pairs - 1; i >= 0; i--) {
    const f = 0.06 + (0.74 * i) / (pairs - 1)
    const [x, y, b] = at(f)
    const k = Math.sin(Math.PI * (0.24 + 0.62 * f)) ** 1.1
    for (const s of [-1, 1]) lobe([x, y], b + s * (1.12 - 0.5 * f), long * 0.42 * k * (s === Math.sign(bend) ? 0.78 : 1.12), long * 0.165 * k, lift * (0.86 + 0.14 * f))
  }
  stem(spine.map(([x, y]) => [x, y]), (f) => long * 0.06 * (1 - 0.8 * f), lift)
}
// A round stem, dark at its edges and light along its back.
function stem(pts, wide, lift = 1) {
  const m = pts.length - 1
  for (const [k, v, dx] of [[1.55, 0.05, 0], [1, 0.42, 0], [0.7, 0.74, -0.08], [0.34, 1, -0.14]]) {
    for (let i = 0; i < m; i++) { const w = Math.max(1, wide((i + 0.5) / m) * k); draw.push(`<path d="${line([pts[i], pts[i + 1]].map(([x, y]) => [x + dx * w, y + dx * w * 1.4]))}" stroke="${g(v * (k > 1.2 ? 1 : lift))}" stroke-width="${n(w)}" stroke-linecap="round" fill="none"/>`) }
  }
}
function flower(o, R, petals, turn) {
  for (const [k, m, off] of [[1, petals, 0], [0.62, petals - 1, 0.4]]) for (let i = 0; i < m; i++) lobe([o[0], o[1]], turn + off + (i / m) * TAU, R * k, R * k * 0.34, k < 1 ? 1 : 0.86)
  for (const [q, v] of [[0.22, 0.08], [0.18, 0.7], [0.11, 1]]) draw.push(`<circle cx="${n(o[0] - q * 4)}" cy="${n(o[1] - q * 6)}" r="${n(R * q)}" fill="${g(v)}"/>`)
}
// A stem that winds in on itself.
const spiral = (c, R, from, turns, way, m = 60, shrink = 0.8) => Array.from({ length: m + 1 }, (_, i) => { const f = i / m; const a = from + way * f * turns * TAU; const q = R * (1 - shrink * f ** 0.9); return [c[0] + Math.cos(a) * q, c[1] + Math.sin(a) * q] })
const heading = (pts, i) => Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0])

// A scroll in one bend of the wave. It leaves the stem on the falling side and winds back under it. `up` is -1 in the top
// of the wave and 1 in the foot of it.
function motif(cx, up) {
  const [c, way] = [[cx, 512 + up * -30], -up]
  const wind = spiral(c, 322, up * 0.6, 1.36, way, 80, 0.7)
  const off = (i, L, turn, bend, lift = 0.95) => leaf(wind[i], heading(wind, i) - way * turn, L, way * bend, lift, L > 200 ? 6 : 5)
  // Great leaves thrown off the outside, then small ones turned in to the flower, then the scroll over the feet of them all.
  for (const [i, L, turn, bend] of [[52, 170, 0.8, 1.7], [43, 230, 0.8, 1.7], [34, 300, 0.85, 1.7], [25, 350, 0.9, 1.75], [16, 350, 0.9, 1.8], [7, 300, 0.75, 1.7]]) off(i, L, turn, bend)
  for (const [i, L] of [[12, 190], [22, 200], [32, 180], [42, 140]]) off(i, L, -0.75, 1.1, 0.8)
  stem(wind, (f) => 38 * (1 - 0.6 * f), 1)
  flower([c[0] + 4, c[1] + 2], 134, 7, up)
}
// The ground: tool marks, low and even.
const marks = Array.from({ length: 2600 }, () => { const [x, y, a] = [r(0, W), r(0, H), r(0, TAU)]; return `<path d="M${n(x)} ${n(y)}l${n(Math.cos(a) * 11)} ${n(Math.sin(a) * 11)}" stroke="${g(r(0.03, 0.17))}" stroke-width="${n(r(3, 8))}" stroke-linecap="round"/>` }).join("")
// The wave the scrolls spring from.
const wave = Array.from({ length: 81 }, (_, i) => [(i / 80) * W, 512 - 372 * Math.sin((i / 80) * TAU + 0.35)])
const shoot = (i, L, turn, bend) => leaf(wave[i], heading(wave, i) + turn, L, bend, 0.9, L > 200 ? 6 : 5)
for (const e of [0, 1]) for (const [i, L, turn, bend] of [[2, 260, -0.8, -1.5], [9, 230, -0.75, -1.4], [20, 200, -0.6, -1], [27, 270, -0.7, 1.2], [33, 300, -0.75, 1.5], [4, 210, 0.7, 1.4]]) shoot(i + e * 40, L, e ? -turn : turn, e ? -bend : bend)
motif(512, -1)
motif(1536, 1)
stem([...wave], () => 30, 0.94)
for (const [x, y, R, a] of [[1024, 168, 84, 1], [1024, 856, 70, 2], [2030, 856, 84, 0.2], [2030, 160, 66, 0.6]]) flower([x, y], R, 6, a)
// Beads between two fillets, along both edges.
const beads = [0, 1].map((e) => { const y = e ? H - 24 : 24; let s = `<rect x="0" y="${e ? H - 50 : 0}" width="${W}" height="50" fill="${g(0.1)}"/>`; for (const q of [-22, 22]) s += `<rect x="0" y="${y + q - 4}" width="${W}" height="8" fill="${g(0.8)}"/>`; for (let i = 0; i < 64; i++) for (const [k, v] of [[13, 0.3], [10.5, 0.7], [6, 1]]) s += `<circle cx="${i * 32 + 16 - (13 - k) * 0.3}" cy="${y - (13 - k) * 0.4}" r="${k}" fill="${g(v)}"/>`; return s }).join("")
const body = draw.join("")
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>${defs.join("")}</defs><rect width="${W}" height="${H}" fill="${g(0.1)}"/>${marks}${[-W, W, 0].map((x) => `<g transform="translate(${x} 0)">${body}</g>`).join("")}${beads}</svg>`
const grey = async (blur) => { const s = sharp(Buffer.from(svg), { unlimited: true }).removeAlpha().greyscale(); return (blur ? s.blur(blur) : s).raw().toBuffer() }
const [fine, soft, wide] = [await grey(1.1), await grey(5), await grey(26)]
const px = Buffer.alloc(W * H * 3)
const nm = Buffer.alloc(W * H * 3)
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const high = (x, y) => { const i = Math.min(H - 1, Math.max(0, y)) * W + ((x + W) % W); return fine[i] * 0.45 + soft[i] * 0.55 }
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x
  const [a, b, c] = [fine[i] / 255, soft[i] / 255, wide[i] / 255]
  // Leaf lies on what stands out. It has rubbed to a paler gold on the crowns and darkens where the wax has gathered.
  const gold = step(0.2, 0.42, a * 0.6 + b * 0.4), crown = step(0.62, 1, a), pit = step(0, 0.4, a + (b - c) * 0.6)
  const top = [[168, 104, 34], [246, 190, 92]].map((q) => q)
  for (let j = 0; j < 3; j++) { const lit = top[0][j] + (top[1][j] - top[0][j]) * (0.25 + 0.75 * crown); const dark = [74, 40, 20][j] * (0.62 + 1.7 * a); px[i * 3 + j] = Math.min(255, Math.max(0, (dark + (lit - dark) * gold) * (0.5 + 0.5 * pit))) }
  const [dx, dy] = [(high(x + 1, y) - high(x - 1, y)) / 255, (high(x, y + 1) - high(x, y - 1)) / 255]
  const k = 7.5, l = Math.hypot(dx * k, dy * k, 1)
  nm[i * 3] = Math.round(127.5 + (-dx * k * 127.5) / l); nm[i * 3 + 1] = Math.round(127.5 + (dy * k * 127.5) / l); nm[i * 3 + 2] = Math.round(127.5 + 127.5 / l)
}
for (const [name, data, quality] of [["dock-carving", px, 84], ["dock-carving-normal", nm, 88]]) { const info = await sharp(data, { raw: { width: W, height: H, channels: 3 } }).webp({ quality }).toFile(path.join(out, `${name}.webp`)); console.log(name, W, H, Math.round(info.size / 1000) + " kB") }
