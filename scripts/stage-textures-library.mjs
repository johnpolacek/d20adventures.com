// The Opus 5.6 Old Grand Library's textures (public/stage/textures/lib-*): a hundred and twenty eight tooled book spines,
// what lies open on the tables, a vault painted with constellations, a leaded dome, clear windows with a roundel each,
// a worn carpet and an undyed hide. All are drawn here but the hide and the grain in the leather, which are Poly Haven's
// CC0 fabric_leather_02.
//
//   node scripts/stage-textures-library.mjs <folder of Poly Haven maps> [spines pages vault dome glass carpet hide gilt figure head]
//
// The folder holds fabric_leather_02 as _Diffuse.jpg, _nor_gl.jpg and _arm.jpg at 1K.
// It holds gothic_statue at 2K and marble_bust_01 at 1K too, as _diff.jpg, _nor_gl.jpg and _arm.jpg, for the gilt figures.
import path from "node:path"
import sharp from "sharp"

const [, , src, ...names] = process.argv
if (!src) throw new Error("Name the folder of Poly Haven maps")
const want = (name) => !names.length || names.includes(name)
const OUT = "public/stage/textures"
const N = 2048
const save = (px, w, h, name, quality = 88) => sharp(px, { raw: { width: w, height: h, channels: 3 } }).webp({ quality }).toFile(path.join(OUT, `lib-${name}.webp`))
let seed = 1907
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + ((b - a) * seed) / 2147483647 }
const pick = (list) => list[Math.floor(rnd(0, list.length)) % list.length]
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const TAU = Math.PI * 2
// Lumps that repeat every `px` by `py` cells, so a picture made of them tiles.
function lumps(px, py) {
  const g = Array.from({ length: px * py }, () => rnd())
  return (u, v) => {
    const [x, y] = [u * px, v * py]
    const [i, j] = [Math.floor(x), Math.floor(y)]
    const [a, b] = [x - i, y - j].map((t) => t * t * (3 - 2 * t))
    const at = (m, n) => g[((((j + n) % py) + py) % py) * px + ((((i + m) % px) + px) % px)]
    return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b
  }
}
const paint = async (svg, w, h) => (await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${svg}</svg>`)).ensureAlpha().raw().toBuffer())
const f1 = (x) => x.toFixed(1)

// ── The hide ─────────────────────────────────────────────────────────────────
const H = 1024
const hide = await sharp(path.join(src, "fabric_leather_02_Diffuse.jpg")).resize(H, H).removeAlpha().raw().toBuffer()
const hideSlope = await sharp(path.join(src, "fabric_leather_02_nor_gl.jpg")).resize(H, H).removeAlpha().raw().toBuffer()
let mean = 0
for (let i = 0; i < hide.length; i += 3) mean += (hide[i] * 0.3 + hide[i + 1] * 0.59 + hide[i + 2] * 0.11) / (H * H)
// How light the hide is at a spot, about 1.
const grain = (x, y) => { const i = ((((y | 0) % H) + H) % H * H + ((((x | 0) % H) + H) % H)) * 3; return (hide[i] * 0.3 + hide[i + 1] * 0.59 + hide[i + 2] * 0.11) / mean }
if (want("hide")) {
  const out = Buffer.alloc(H * H * 3)
  for (let i = 0; i < H * H; i++) { const g = clamp((grain(i % H, i / H) - 1) * 1.35 + 1, 0.35, 1.5); for (let q = 0; q < 3; q++) out[i * 3 + q] = clamp([176, 172, 166][q] * g, 0, 255) }
  await save(out, H, H, "hide")
  await sharp(hideSlope, { raw: { width: H, height: H, channels: 3 } }).webp({ quality: 88 }).toFile(path.join(OUT, "lib-hide-normal.webp"))
}

// ── Spines ───────────────────────────────────────────────────────────────────
// Four rows of thirty two, each 64 wide by 512 tall, head up.
if (want("spines")) {
  const [W, T] = [64, 512]
  const [col, slope, arm] = Array.from({ length: 3 }, () => Buffer.alloc(N * N * 3))
  const LEATHER = { calf: [122, 78, 44], tan: [164, 118, 70], umber: [78, 48, 30], ox: [98, 30, 22], red: [136, 36, 26], green: [42, 64, 42], navy: [34, 50, 84], black: [38, 33, 31], teal: [32, 72, 78], plum: [84, 38, 54], vellum: [206, 182, 136], paper: [184, 164, 124] }
  const SHARE = [["calf", 24], ["tan", 15], ["umber", 20], ["ox", 15], ["red", 14], ["green", 9], ["navy", 10], ["black", 7], ["teal", 5], ["plum", 3], ["vellum", 11], ["paper", 5]].flatMap(([k, n]) => Array(n).fill(k))
  const GOLD = [216, 166, 86]
  const orn = [
    (x, y) => { const r = Math.hypot(x, y); return r < 0.3 + 0.55 * Math.abs(Math.cos(2 * Math.atan2(y, x))) ** 0.8 && r > 0.12 ? 1 : 0 },
    (x, y) => { const r = Math.hypot(x, y); return r < 0.18 + 0.75 * Math.abs(Math.cos(4 * Math.atan2(y, x))) ** 6 ? 1 : 0 },
    (x, y) => (Math.hypot(x, y) < 0.8 && Math.hypot(x - 0.32, y - 0.1) > 0.66 ? 1 : 0),
    (x, y) => (Math.abs(x) < 0.08 && y < 0.1 && y > -0.95) || (y > -0.1 && Math.hypot(x, y - 0.35) < 0.62 && Math.sin(x * 17) * Math.sin(y * 17) > -0.25) || (Math.abs(x) < 0.4 && y < -0.86 && y > -0.95) ? 1 : 0,
    (x, y) => { const d = Math.abs(x) + Math.abs(y); return (d < 0.95 && d > 0.76) || d < 0.3 ? 1 : 0 },
    (x, y) => (Math.hypot(x, y * 0.62 - 0.12) < 0.3 || Math.hypot(Math.abs(x) - 0.5, y + 0.1) < 0.24 || (Math.abs(x) < 0.09 && Math.abs(y) < 0.95) || (Math.abs(y + 0.42) < 0.07 && Math.abs(x) < 0.5) ? 1 : 0),
    (x, y) => { const r = Math.hypot(x, y); return r < 0.4 || (r < 0.95 && Math.cos(12 * Math.atan2(y, x)) > 0.55) ? 1 : 0 },
    (x, y) => { const r = Math.hypot(x, y); return (r < 0.92 && r > 0.76) || (r < 0.6 && Math.abs(Math.cos(3 * Math.atan2(y, x))) > 0.6) ? 1 : 0 },
  ]
  const rub = lumps(160, 24)
  const fine = lumps(700, 420)
  const stain = lumps(64, 20)
  for (let c = 0; c < 128; c++) {
    const [cx, cy] = [(c % 32) * W, Math.floor(c / 32) * T]
    const kind = SHARE[(c * 53) % SHARE.length] ?? "calf"
    const pale = kind === "vellum" || kind === "paper"
    const [shade, warm] = [rnd(0.74, 1.04), rnd(-0.05, 0.06)]
    const dull = LEATHER[kind].reduce((a, b) => a + b, 0) / 3
    const base = LEATHER[kind].map((v, p) => (v * 0.86 + dull * 0.14) * shade * (1 + warm * (1 - p)))
    const bands = pale ? (rnd() < 0.5 ? 0 : 3) : pick([4, 5, 5, 5, 6, 3, 0])
    const rich = pale ? 0 : pick([0, 0.3, 0.6, 1, 1])
    const at = Array.from({ length: bands }, (_, i) => 0.06 + ((i + 1) / (bands + 1)) * 0.88 + rnd(-0.006, 0.006))
    const edges = [0.022, ...at, 0.978]
    const labels = bands ? [bands - 1, ...(rnd() < 0.5 ? [Math.max(0, bands - 3)] : [])] : [0]
    const labelled = pale ? (kind === "paper" ? [236, 224, 190] : null) : rnd() < 0.72 ? LEATHER[pick(["red", "black", "green", "ox", "navy"])].map((v, _, all) => (v * 0.72 + ((all[0] + all[1] + all[2]) / 3) * 0.28) * 0.74) : null
    const motif = pick(orn)
    const other = pick(orn)
    const wear = rnd(0.15, 1)
    const [gx, gy] = [rnd(0, H), rnd(0, H)]
    const glyph = Array.from({ length: 60 }, () => Math.floor(rnd(0, 32768)))
    // Two of its volumes in five have lost something from the head.
    const torn = rnd() < 0.4 ? rnd(0.004, 0.02) : 0
    for (let j = 0; j < T; j++)
      for (let i = 0; i < W; i++) {
        const [s, v] = [((i + 0.5) / W) * 2 - 1, 1 - (j + 0.5) / T]
        const k = ((cy + j) * N + cx + i) * 3
        // The last cell of all is the edges of the leaves, for the tops of books.
        if (c === 127) {
          const e = fine((cx + i) / N, 0.3) * 0.6 + rub((cx + i) / N, (cy + j) / N) * 0.4
          for (let p = 0; p < 3; p++) col[k + p] = clamp([198, 172, 126][p] * (0.62 + 0.55 * e), 0, 250)
          slope[k] = 128 + (e - 0.5) * 60; slope[k + 1] = 128; slope[k + 2] = 245
          arm[k] = 255; arm[k + 1] = 235; arm[k + 2] = 0
          continue
        }
        const [U, V] = [(cx + i) / N, (cy + j) / N]
        const g = grain(gx + i * 1.4, gy + j * 1.4)
        const n = rub(U * 1, V)
        const q = fine(U, V)
        let ny = 0
        let band = 0
        for (const b of at) { const d = (v - b) * T; if (Math.abs(d) < 9) { const e = Math.exp(-(d * d) / 14); band = Math.max(band, e); ny += (d / 5) * e * 0.9 } }
        // Which compartment, and how far across and up it.
        let m = 0
        while (m < edges.length - 2 && v > edges[m + 1]) m++
        const [lo, hi] = [edges[m], edges[m + 1]]
        const inner = ((v - lo) / (hi - lo)) * 2 - 1
        const [px, py] = [s * 32, ((v - (lo + hi) / 2) * T)]
        const half = ((hi - lo) * T) / 2
        let gold = 0
        const tail = Math.min(v, 1 - v) * T
        if (rich > 0) {
          for (const b of at) { const d = Math.abs((v - b) * T); if (d > 6.2 && d < 7.8) gold = 1 }
          if ((tail > 7 && tail < 8.6) || (rich > 0.5 && tail > 11 && tail < 12)) gold = 1
          if (rich >= 0.6 && bands) {
            const f = Math.max(Math.abs(px) - 24, Math.abs(py) - (half - 11))
            if (f > -1.1 && f < 0.4) gold = 1
            const R = Math.min(17, half * 0.55)
            if ((m % 2 ? other : motif)(px / R, py / R)) gold = 1
            // Corner pieces.
            if (rich === 1) { const [ax, ay] = [24 - Math.abs(px), half - 11 - Math.abs(py)]; if (ax > 1.5 && ay > 1.5 && ax + ay < 10 && (ax * ay) % 7 < 4.4) gold = 1 }
          }
        }
        let leather = base
        let ink = 0
        const label = (labels.includes(m) && (bands || Math.abs(inner - 0.45) < 0.24))
        if (label) {
          const [lx, ly] = [px, bands ? py : (inner - 0.45) * half]
          const tallest = bands ? half - 9 : 0.22 * half
          if (labelled && Math.abs(lx) < 29 && Math.abs(ly) < tallest) {
            leather = labelled
            gold = 0
            if (!pale && (Math.abs(ly) > tallest - 3 && Math.abs(ly) < tallest - 1.6)) gold = 1
          } else if (Math.abs(ly) < tallest) gold = 0
          // Lines of lettering nobody can read, three by five to a sign.
          const row = Math.floor((ly + tallest * 0.72) / 10)
          const up = (ly + tallest * 0.72) - row * 10
          if (row >= 0 && row < Math.floor((tallest * 1.44) / 10) && up > 1 && up < 8.5 && Math.abs(lx) < 23 - (row % 2) * 5) {
            const sign = Math.floor((lx + 30) / 6)
            const [a, b] = [Math.floor((lx + 30 - sign * 6) / 1.6), Math.floor(up / 1.55)]
            if (a < 3 && b < 5 && (glyph[(row * 11 + sign + m * 5) % 60] >> (a + b * 3)) & 1) { if (pale) ink = 1; else gold = 1 }
          }
        }
        gold *= step(0.12, 0.42 + wear * 0.12, q * 0.55 + n * 0.6 + (1 - Math.abs(s)) * 0.12)
        // Rubbed at the bands and the joints, black at the head and tail where a century of thumbs has been.
        const worn = clamp(band * 0.75 + step(0.72, 0.98, Math.abs(s)) * 0.7 + step(0.03, 0, v) * 0.7) * step(0.3, 0.8, n) * wear + step(0.74, 0.95, q * 0.5 + n * 0.5) * 0.35 * wear
        const grime = 0.74 + 0.36 * step(0.0, 0.1, Math.min(v, 1 - v)) - 0.32 * step(0.45, 0.9, stain(U, V))
        const joint = 1 - 0.65 * step(0.93, 1, Math.abs(s))
        const lift = 1 + (g - 1) * (pale ? 0.8 : 1.7) + (q - 0.5) * 0.16
        const gone = torn && 1 - v < torn * (0.5 + n)
        const bare = pale ? [150, 126, 86] : [178, 132, 84]
        for (let p = 0; p < 3; p++) {
          let x = leather[p] * lift * grime * joint
          x = x * (1 - worn * 0.6) + (bare[p] * (0.75 + 0.35 * q)) * worn * 0.6
          x = x * (1 - gold) + GOLD[p] * (0.82 + 0.3 * q) * gold
          if (ink) x = x * 0.35
          if (gone) x = [186, 160, 116][p] * (0.6 + 0.5 * q)
          col[k + p] = clamp(x, 4, 250)
        }
        const i3 = ((((gy + j * 1.4) | 0) % H) * H + (((gx + i * 1.4) | 0) % H)) * 3
        const nx = s * 0.74 + ((hideSlope[i3] - 128) / 128) * 0.55
        ny += ((hideSlope[i3 + 1] - 128) / 128) * 0.55 + (tail < 5 ? (v < 0.5 ? -1 : 1) * 0.5 : 0)
        const l = Math.hypot(nx, ny, 1)
        slope[k] = clamp(128 + (nx / l) * 127, 0, 255)
        slope[k + 1] = clamp(128 + (ny / l) * 127, 0, 255)
        slope[k + 2] = clamp(128 + (1 / l) * 127, 0, 255)
        arm[k] = clamp(255 * (joint * 0.9 + 0.1) * (0.8 + 0.2 * step(0, 0.05, 1 - v)), 0, 255)
        arm[k + 1] = clamp((pale ? 200 : 152) + (1 - g) * 90 + worn * 60 - gold * 70 + (q - 0.5) * 30, 60, 250)
        arm[k + 2] = clamp(gold * 235, 0, 255)
      }
  }
  await save(col, N, N, "spines", 90)
  await save(slope, N, N, "spines-normal", 88)
  await save(arm, N, N, "spines-arm", 84)
}

// ── What a pen or a painter draws ────────────────────────────────────────────
const line = (d, w, c, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${o}"/>`
const blob = (x, y, r, c, o = 1) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${c}" opacity="${o}"/>`
function tree(x, y, tall, c, { wide = 1, leaf = null, deep = 6, w = tall * 0.045, roots = false } = {}) {
  let out = ""
  const grow = (px, py, a, l, k, th) => {
    const bend = rnd(-0.16, 0.16)
    const [mx, my] = [px + Math.cos(a) * l * 0.5 * wide, py - Math.sin(a) * l * 0.5]
    const [qx, qy] = [px + Math.cos(a + bend) * l * wide, py - Math.sin(a + bend) * l]
    out += line(`M${f1(px)} ${f1(py)}Q${f1(mx)} ${f1(my)} ${f1(qx)} ${f1(qy)}`, f1(Math.max(0.5, th)), c)
    if (k <= 0) { if (leaf) out += `<ellipse cx="${f1(qx)}" cy="${f1(qy)}" rx="${f1(tall * 0.028)}" ry="${f1(tall * 0.014)}" fill="${leaf}" transform="rotate(${f1((-a * 180) / Math.PI)} ${f1(qx)} ${f1(qy)})"/>`; return }
    const n = k > deep - 2 ? 3 : 2
    for (let i = 0; i < n; i++) grow(qx, qy, a + bend + ((i / (n - 1)) * 2 - 1) * rnd(0.34, 0.6), l * rnd(0.66, 0.82), k - 1, th * 0.66)
  }
  grow(x, y, Math.PI / 2, tall * 0.29, deep, w)
  if (roots) for (const s of [-1, -0.4, 0.4, 1]) out += line(`M${f1(x)} ${f1(y)}q${f1(s * tall * 0.08)} ${f1(tall * 0.03)} ${f1(s * tall * 0.22)} ${f1(tall * 0.09)}`, f1(w * 0.5), c)
  return out
}
const star = (x, y, R, c, n = 8, k = 0.34, o = 1) => `<path d="${Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * TAU - Math.PI / 2; const r = i % 2 ? R * k : R * (n === 8 && i % 4 ? 0.62 : 1); return `${i ? "L" : "M"}${f1(x + Math.cos(a) * r)} ${f1(y + Math.sin(a) * r)}` }).join("")}Z" fill="${c}" opacity="${o}"/>`
const moon = (x, y, R, c, turn = 0) => `<path d="M${f1(x)} ${f1(y - R)}A${f1(R)} ${f1(R)} 0 0 0 ${f1(x)} ${f1(y + R)}A${f1(R * 1.5)} ${f1(R * 1.5)} 0 0 1 ${f1(x)} ${f1(y - R)}Z" fill="${c}" transform="rotate(${turn} ${f1(x)} ${f1(y)})"/>`
const key = (x, y, L, c, w = L * 0.05, turn = 0) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${turn})" fill="none" stroke="${c}" stroke-width="${f1(w)}"><circle cx="0" cy="${f1(-L * 0.36)}" r="${f1(L * 0.13)}"/><circle cx="${f1(-L * 0.12)}" cy="${f1(-L * 0.24)}" r="${f1(L * 0.055)}"/><circle cx="${f1(L * 0.12)}" cy="${f1(-L * 0.24)}" r="${f1(L * 0.055)}"/><path d="M0 ${f1(-L * 0.23)}V${f1(L * 0.48)}M0 ${f1(L * 0.28)}h${f1(L * 0.17)}v${f1(L * 0.07)}M0 ${f1(L * 0.42)}h${f1(L * 0.2)}v${f1(-L * 0.06)}"/></g>`
const ship = (x, y, s, c, sail) => `<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(s / 100)})"><path d="M-60 20Q-50 48 -20 50H28Q56 46 66 8L48 20Z" fill="${c}"/><path d="M-22 18V-58M18 18V-70" stroke="${c}" stroke-width="4"/><path d="M-46 8Q-30 -22 -40 -50H-4Q2 -20 -8 8ZM-2 6Q16 -26 4 -62H42Q52 -26 40 6Z" fill="${sail}" stroke="${c}" stroke-width="2.4"/><path d="M-70 58q10 -8 20 0t20 0t20 0t20 0t20 0t20 0t20 0" fill="none" stroke="${c}" stroke-width="3.4"/></g>`
const rose = (x, y, R, c, red) => `<g stroke="${c}" fill="none" stroke-width="${f1(R * 0.02)}"><circle cx="${x}" cy="${y}" r="${f1(R)}"/><circle cx="${x}" cy="${y}" r="${f1(R * 0.92)}"/><circle cx="${x}" cy="${y}" r="${f1(R * 0.5)}"/></g>${star(x, y, R * 0.9, c, 8, 0.2)}${star(x, y, R * 0.44, red, 4, 0.22)}`
// Lines of writing. Each word is one stroke of the pen.
function writing(x, y, w, h, { gap = 9, ink = "#33241a", ragged = 0.12, size = 1, skip } = {}) {
  let out = ""
  for (let q = y + gap; q < y + h; q += gap) {
    let p = x + rnd(0, 2)
    const end = x + w * (1 - rnd(0, ragged))
    if (rnd() < 0.05) { q += gap * 0.6; continue }
    while (p < end - 6) {
      const long = Math.min(end - p, rnd(6, 26) * size)
      if (skip && p + long > skip[0] && p < skip[2] && q > skip[1] && q < skip[3]) { p = skip[2] + 2; continue }
      let d = `M${f1(p)} ${f1(q)}`
      for (let t = 0; t < long; t += rnd(1.5, 2.6) * size) d += `l${f1(rnd(0.7, 1.2) * size)} ${f1(-rnd(1.4, rnd() < 0.18 ? 5.4 : 3) * size)}l${f1(rnd(0.7, 1.2) * size)} ${f1(rnd(1.4, 3) * size)}`
      out += line(d, f1(0.85 * size), ink, f1(rnd(0.62, 0.95)))
      p += long + rnd(3.4, 6) * size
    }
  }
  return out
}
// A painted letter in its box, with a vine running down the margin from it.
function capital(x, y, s, h, r = pick(["#8e2418", "#27457e", "#2f5a34"])) {
  const g = "#c9962e"
  let out = `<rect x="${x}" y="${y}" width="${s}" height="${s}" fill="${r}" stroke="${g}" stroke-width="2"/>${rnd() < 0.5 ? star(x + s / 2, y + s / 2, s * 0.42, g, 8, 0.3) : moon(x + s * 0.56, y + s / 2, s * 0.32, g)}`
  let [px, py] = [x - 4, y]
  for (let i = 0; py < y + h; i++) { const w = i % 2 ? 6 : -6; out += line(`M${f1(px)} ${f1(py)}q${w} 9 0 18`, 1.5, g) + blob(px + w * 1.1, py + 9, 2.6, pick(["#8e2418", "#27457e", "#2f5a34"])); py += 18 }
  return out
}
const foxed = (x, y, w, h, n = 26) => Array.from({ length: n }, () => blob(x + rnd(0, w), y + rnd(0, h), rnd(1, 9), "#8a5a26", f1(rnd(0.03, 0.12)))).join("")

// ── Pages ────────────────────────────────────────────────────────────────────
// Twelve open books of 512 by 384, six loose leaves of 341 by 448, three charts of 682 by 448, and a strip of edges.
if (want("pages")) {
  let g = `<rect width="${N}" height="${N}" fill="#cdb488"/>`
  const sheet = (x, y, w, h) => { const c = pick(["#e0cda4", "#d9c498", "#e4d4b0", "#d3bb8c"]); return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>${foxed(x, y, w, h)}<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" fill="none" stroke="#7a5426" stroke-width="7" opacity="0.16"/>` }
  const plates = [
    (x, y, w, h) => tree(x + w / 2, y + h * 0.88, h * 0.8, "#4a3420", { leaf: "#5c7434", roots: true }),
    (x, y, w, h) => key(x + w * 0.34, y + h * 0.48, h * 0.7, "#4a3420", 3.4) + key(x + w * 0.7, y + h * 0.52, h * 0.46, "#7a2a1c", 2.4, 24) + line(`M${x + w * 0.12} ${y + h * 0.12}V${y + h * 0.9}`, 1, "#7a2a1c"),
    (x, y, w, h) => rose(x + w / 2, y + h * 0.46, w * 0.38, "#3a2a1c", "#8e2418"),
    (x, y, w, h) => ship(x + w / 2, y + h * 0.45, w * 0.62, "#4a3420", "#d8c090"),
    // A door in its arch, with its lock drawn large beside it.
    (x, y, w, h) => `<path d="M${x + w * 0.2} ${y + h * 0.86}V${y + h * 0.4}A${w * 0.3} ${w * 0.3} 0 0 1 ${x + w * 0.8} ${y + h * 0.4}V${y + h * 0.86}Z" fill="#8e2418" opacity="0.7" stroke="#3a2a1c" stroke-width="3"/>${line(`M${x + w * 0.5} ${y + h * 0.18}V${y + h * 0.86}`, 2, "#3a2a1c")}${tree(x + w * 0.35, y + h * 0.7, h * 0.26, "#d8a848", { deep: 4 })}${tree(x + w * 0.65, y + h * 0.7, h * 0.26, "#d8a848", { deep: 4 })}`,
    (x, y, w, h) => { const p = Array.from({ length: 11 }, () => [x + rnd(0.1, 0.9) * w, y + rnd(0.1, 0.85) * h]); return `<rect x="${x + 6}" y="${y + 6}" width="${w - 12}" height="${h - 16}" fill="#20304e" opacity="0.85"/>${line("M" + p.map((q) => q.map(f1).join(" ")).join("L"), 1, "#d8b05a", 0.8)}${p.map((q) => star(q[0], q[1], rnd(4, 9), "#ecc868")).join("")}` },
  ]
  for (let c = 0; c < 12; c++) {
    const [x, y] = [(c % 4) * 512, Math.floor(c / 4) * 384]
    g += sheet(x, y, 512, 384)
    for (const s of [0, 1]) {
      const [px, py, w, h] = [x + 26 + s * 248, y + 26, 212, 332]
      if (c % 3 === 1 && s === 1) { g += plates[(c >> 1) % 6](px, py, w, h * 0.78) + writing(px + 20, py + h * 0.8, w - 40, h * 0.18, { gap: 8 }); continue }
      const s0 = 44
      if (s === 0 || rnd() < 0.4) g += capital(px, py + 4, s0, rnd(120, 300)) + writing(px + 4, py, w - 6, h, { gap: pick([8, 9, 10]), skip: [px - 2, py, px + s0 + 4, py + s0 + 10] })
      else if (rnd() < 0.5) g += writing(px, py, 98, h, { gap: 8, size: 0.85 }) + writing(px + 112, py, 98, h, { gap: 8, size: 0.85 })
      else g += writing(px, py, w, h, { gap: 9.5 })
      if (rnd() < 0.5) g += line(`M${px} ${py + h * 0.3}h${w * 0.4}`, 1.2, "#8e2418")
    }
    // The fall of the leaves into the gutter.
    for (let k = 0; k < 9; k++) g += `<rect x="${x + 256 - 3 - k * 3.4}" y="${y}" width="${6 + k * 6.8}" height="384" fill="#4a2f14" opacity="0.075"/>`
  }
  for (let c = 0; c < 6; c++) {
    const [x, y, w, h] = [c * 341, 1152, 341, 448]
    g += sheet(x, y, w, h)
    if (c === 0) g += writing(x + 34, y + 60, w - 70, h - 150, { gap: 13, size: 1.5, ragged: 0.3 }) + blob(x + w * 0.5, y + h - 48, 25, "#8a1a14") + star(x + w * 0.5, y + h - 48, 15, "#5e0c0a", 8, 0.4)
    else if (c === 1) g += plates[1](x + 20, y + 20, w - 40, h - 60) + writing(x + w * 0.55, y + 40, w * 0.38, 110, { gap: 9 })
    else if (c === 2) g += Array.from({ length: 22 }, (_, i) => line(`M${x + 24} ${y + 50 + i * 17}H${x + w - 24}`, 0.8, "#8e2418", 0.5)).join("") + writing(x + 30, y + 40, w * 0.5, h - 70, { gap: 17, ragged: 0.5, size: 1.1 }) + writing(x + w * 0.72, y + 40, w * 0.18, h - 70, { gap: 17, ragged: 0.4, size: 1.1 }) + line(`M${x + w * 0.68} ${y + 40}V${y + h - 24}`, 1, "#8e2418")
    else if (c === 3) g += plates[4](x + 30, y + 24, w - 60, h * 0.66) + writing(x + 30, y + h * 0.7, w - 60, h * 0.22, { gap: 11, size: 1.2 })
    else if (c === 4) g += writing(x + 30, y + 30, w - 60, h - 70, { gap: 12, size: 1.3 }) + capital(x + 30, y + 34, 50, 220)
    else g += Array.from({ length: 5 }, (_, i) => line(`M${x + 30} ${y + 50 + i * 80}h${w - 60}m${-(w - 60)} 9h${w - 60}m${-(w - 60)} 9h${w - 60}m${-(w - 60)} 9h${w - 60}`, 0.9, "#6e2a1c", 0.8) + Array.from({ length: 13 }, () => { const [a, b] = [x + rnd(40, w - 40), y + 50 + i * 80 + rnd(0, 27)]; return `<rect x="${f1(a)}" y="${f1(b - 3)}" width="6.4" height="6.4" transform="rotate(45 ${f1(a)} ${f1(b)})" fill="#2a1c12"/>${line(`M${f1(a + 3)} ${f1(b)}v-18`, 1, "#2a1c12")}` }).join("") + writing(x + 30, y + 80 + i * 80, w - 60, 24, { gap: 16 })).join("")
  }
  // Charts: a coast with soundings, the sky, and the river with its town.
  const coast = (x, y, w, h, up) => { let d = `M${x} ${y + h * up}`; let [px, py] = [x, y + h * up]; while (px < x + w) { px += rnd(8, 26); py = clamp(py + rnd(-26, 26), y + h * 0.2, y + h * 0.8); d += `Q${f1(px - rnd(4, 14))} ${f1(py + rnd(-14, 14))} ${f1(Math.min(px, x + w))} ${f1(py)}` } return d }
  for (let c = 0; c < 3; c++) {
    const [x, y, w, h] = [c * 682, 1600, 682, 384]
    g += sheet(x, y, w, h)
    if (c === 1) {
      const [ox, oy] = [x + w / 2, y + h / 2]
      g += `<rect x="${x + 14}" y="${y + 14}" width="${w - 28}" height="${h - 28}" fill="#1f3350" opacity="0.92"/>`
      for (const r of [60, 110, 160]) g += `<circle cx="${ox}" cy="${oy}" r="${r}" fill="none" stroke="#d8b05a" stroke-width="1.6"/>`
      for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; g += line(`M${f1(ox + Math.cos(a) * 160)} ${f1(oy + Math.sin(a) * 160)}L${f1(ox + Math.cos(a) * (i % 2 ? 148 : 110))} ${f1(oy + Math.sin(a) * (i % 2 ? 148 : 110))}`, 1.2, "#d8b05a") }
      g += star(ox, oy, 48, "#ecc868", 8, 0.3)
      for (let q = 0; q < 9; q++) { let [a, b] = [x + rnd(40, w - 40), y + rnd(40, h - 40)]; let d = `M${f1(a)} ${f1(b)}`; for (let i = 0; i < 5; i++) { g += star(a, b, rnd(3, 7), "#ecd488"); a = clamp(a + rnd(-46, 46), x + 24, x + w - 24); b = clamp(b + rnd(-36, 36), y + 24, y + h - 24); d += `L${f1(a)} ${f1(b)}` } g += line(d, 1, "#d8b05a", 0.7) }
    } else {
      const d = coast(x + 12, y + 8, w - 24, h - 16, c ? 0.6 : 0.4)
      g += `<path d="${d}V${y + h - 12}H${x + 12}Z" fill="${c ? "#7f9a86" : "#8aa3a0"}" opacity="0.5"/>${line(d, 2.6, "#4a2f18")}`
      for (let i = 0; i < 26; i++) { const [a, b] = [x + rnd(30, w - 30), y + rnd(24, h * 0.42)]; g += rnd() < 0.5 ? line(`M${f1(a - 8)} ${f1(b)}l8 -13l8 13`, 1.4, "#4a2f18") : tree(a, b, 17, "#4a2f18", { deep: 2, w: 1.3 }) }
      for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; g += line(`M${x + w * 0.76} ${y + h * 0.7}l${f1(Math.cos(a) * 900)} ${f1(Math.sin(a) * 900)}`, 0.7, "#8e2418", 0.28) }
      g += rose(x + w * 0.76, y + h * 0.7, 46, "#4a2f18", "#8e2418") + ship(x + w * 0.3, y + h * 0.76, 44, "#4a2f18", "#e2cf9e") + `<rect x="${x + 10}" y="${y + 10}" width="${w - 20}" height="${h - 20}" fill="none" stroke="#4a2f18" stroke-width="3"/><rect x="${x + 16}" y="${y + 16}" width="${w - 32}" height="${h - 32}" fill="none" stroke="#8e2418" stroke-width="1.4"/>`
    }
  }
  // The edges of the leaves, seen shut.
  for (let q = 1984; q < N; q += 1) g += `<rect x="0" y="${q}" width="${N}" height="1" fill="${pick(["#d8c49a", "#c4ac7c", "#b0966a", "#cdb68a", "#947a52"])}"/>`
  // A chart drawn past its own edge is cut off by the sheet beside it, so each is painted in its own frame.
  const px = await paint(g, N, N)
  const spot = lumps(37, 37)
  const thin = lumps(420, 420)
  const out = Buffer.alloc(N * N * 3)
  for (let i = 0; i < N * N; i++) { const [u, v] = [(i % N) / N, Math.floor(i / N) / N]; const k = 0.86 + 0.2 * spot(u, v) + 0.1 * (thin(u, v) - 0.5); for (let q = 0; q < 3; q++) out[i * 3 + q] = clamp(px[i * 4 + q] * k, 0, 255) }
  await save(out, N, N, "pages", 90)
}

// ── The vault ────────────────────────────────────────────────────────────────
if (want("vault")) {
  const GOLD = "#dcae58"
  let g = ""
  // The wheels of the heavens, and what the Valkarans saw in the stars between them.
  const wrap = (fn) => { for (const a of [-N, 0, N]) for (const b of [-N, 0, N]) g += `<g transform="translate(${a} ${b})">${fn}</g>` }
  const ring = (x, y, R, w, o = 0.7) => `<circle cx="${x}" cy="${y}" r="${R}" fill="none" stroke="${GOLD}" stroke-width="${w}" opacity="${o}"/>`
  let s = ""
  for (const [x, y, R] of [[512, 560, 400], [1540, 1540, 440]]) {
    s += ring(x, y, R, 7) + ring(x, y, R - 22, 2.4) + ring(x, y, R * 0.56, 4) + ring(x, y, R * 0.52, 1.8)
    for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; const [q, w] = i % 4 ? [R - 22, 2] : [R * 0.56, 2.6]; s += line(`M${f1(x + Math.cos(a) * R)} ${f1(y + Math.sin(a) * R)}L${f1(x + Math.cos(a) * q)} ${f1(y + Math.sin(a) * q)}`, w, GOLD, 0.66) }
    for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; const [p, q] = [x + Math.cos(a) * R * 0.76, y + Math.sin(a) * R * 0.76]; s += i % 3 === 0 ? moon(p, q, 34, GOLD, i * 30) : i % 3 === 1 ? star(p, q, 44, GOLD) : tree(p, q + 40, 88, GOLD, { deep: 4, w: 4 }) }
    s += star(x, y, R * 0.47, GOLD, 8, 0.24) + star(x, y, R * 0.24, "#f0cf86", 8, 0.4)
  }
  wrap(s)
  s = ""
  // Beasts and tools of the old sky, each a chain of stars.
  const signs = [
    [[0, 0], [40, -70], [110, -90], [180, -60], [240, -100], [262, -160], [240, -100], [300, -80]], [[0, 0], [60, 40], [130, 20], [200, 70], [280, 60], [200, 70], [190, 150]], [[0, 0], [0, -90], [-50, -150], [0, -90], [60, -140], [0, -90], [0, 80], [-40, 130], [0, 80], [44, 126]], [[0, 0], [90, -20], [150, 40], [120, 110], [30, 100], [0, 0], [-60, -60]], [[0, 0], [50, -50], [120, -40], [170, 20], [250, 10], [300, -50], [360, -40]],
  ]
  for (const [i, [x, y]] of [[1180, 210], [1620, 420], [1250, 700], [160, 1250], [560, 1300], [300, 1760], [760, 1880], [1820, 860], [900, 1120], [1040, 1700], [1900, 160]].entries()) {
    const pts = signs[i % signs.length].map(([a, b]) => [x + a * 1.15, y + b * 1.15])
    s += line("M" + pts.map((p) => p.map(f1).join(" ")).join("L"), 3, GOLD, 0.62) + pts.map((p) => star(p[0], p[1], rnd(11, 24), "#efca7c")).join("")
  }
  for (let i = 0; i < 420; i++) s += rnd() < 0.3 ? star(rnd(0, N), rnd(0, N), rnd(6, 14), GOLD, 4, 0.3, f1(rnd(0.5, 1))) : blob(rnd(0, N), rnd(0, N), rnd(1.6, 4.4), GOLD, f1(rnd(0.4, 1)))
  wrap(s)
  const px = await paint(g, N, N)
  const [big, mid, small, crack, run] = [lumps(5, 5), lumps(17, 17), lumps(130, 130), lumps(23, 23), lumps(90, 7)]
  const out = Buffer.alloc(N * N * 3)
  const arm = Buffer.alloc(N * N * 3)
  for (let i = 0; i < N * N; i++) {
    const [u, v] = [(i % N) / N, Math.floor(i / N) / N]
    const cloud = big(u, v) * 0.6 + mid(u, v) * 0.4
    const q = small(u, v)
    // Lime plaster under azurite: green where it has turned, bare where it has let go, streaked where the roof has wept.
    const line1 = Math.abs(crack(u, v) - 0.5)
    const split = step(0.012, 0.002, line1) * step(0.5, 0.75, big(v, u))
    const bare = step(0.8, 0.9, mid(v, u) * 0.6 + q * 0.4)
    const wept = step(0.55, 0.9, run(u, v)) * 0.3
    const k = (0.62 + 0.7 * cloud) * (0.88 + 0.24 * q) * (1 - wept) * (1 - 0.6 * split)
    const base = [26 + 10 * cloud, 48 + 24 * cloud, 72 + 8 * cloud]
    const a = (px[i * 4 + 3] / 255) * step(0.16, 0.42, q * 0.55 + mid(u, v) * 0.55)
    for (let p = 0; p < 3; p++) { let x = base[p] * k; x = x * (1 - bare * 0.5) + [96, 92, 80][p] * k * bare * 0.5; const al = px[i * 4 + 3] ? (px[i * 4 + p]) : 0; out[i * 3 + p] = clamp(x * (1 - a) + al * (0.75 + 0.35 * q) * a, 0, 255) }
    arm[i * 3] = 255
    arm[i * 3 + 1] = clamp(215 - a * 110, 0, 255)
    arm[i * 3 + 2] = clamp(a * 200, 0, 255)
  }
  await save(out, N, N, "vault", 86)
  await sharp(arm, { raw: { width: N, height: N, channels: 3 } }).resize(1024, 1024).webp({ quality: 80 }).toFile(path.join(OUT, "lib-vault-arm.webp"))
}

// ── Glass ────────────────────────────────────────────────────────────────────
const PALE = ["#c6dbe4", "#d2e4ea", "#b8d2de", "#dbe8e8", "#c0d8e0", "#cfdcd4", "#e2e6d6"]
const RICH = { blue: ["#2c5c9a", "#1f4680", "#3f78b4"], red: ["#8c2018", "#a63222", "#701814"], gold: ["#d69a34", "#e6b858", "#c07e22"], green: ["#2f6c4a", "#3f8460", "#23563c"] }
const LEAD = "#15130f"
// Old glass is brown at its leads, and no two quarries passed the same light.
async function aged(svg, w, h, name, dark = 0.42) {
  const px = await paint(svg, w, h)
  const soft = await sharp(px, { raw: { width: w, height: h, channels: 4 } }).removeAlpha().greyscale().blur(5).raw().toBuffer()
  const [q, m] = [lumps(90, 90), lumps(13, 13)]
  const out = Buffer.alloc(w * h * 3)
  for (let i = 0; i < w * h; i++) { const [u, v] = [(i % w) / w, Math.floor(i / w) / h]; const k = (1 - dark + dark * 1.35 * step(90, 215, soft[i])) * (0.84 + 0.2 * q(u, v)) * (0.8 + 0.3 * m(u, v)); for (let p = 0; p < 3; p++) out[i * 3 + p] = clamp(px[i * 4 + p] * k * [1.04, 1, 0.95][p], 0, 255) }
  await save(out, w, h, name, 88)
}
if (want("dome")) {
  // Seen from under its eye: the Wayfinder's star, her moons, and sixteen trees with their crowns to the light.
  const o = N / 2
  const at = (r, a) => [f1(o + Math.cos(a) * r), f1(o + Math.sin(a) * r)].join(" ")
  let g = `<rect width="${N}" height="${N}" fill="${LEAD}"/>`
  const cell = (r0, r1, a0, a1, c, w = 4) => { const big = 0; return `<path d="M${at(r0, a0)}A${r0} ${r0} 0 ${big} 1 ${at(r0, a1)}L${at(r1, a1)}A${r1} ${r1} 0 ${big} 0 ${at(r1, a0)}Z" fill="${c}" stroke="${LEAD}" stroke-width="${w}"/>` }
  const band = (r0, r1, n, tone, w) => { for (let i = 0; i < n; i++) g += cell(r0, r1, (i / n) * TAU, ((i + 1) / n) * TAU, tone(i), w) }
  band(980, 1024, 96, (i) => (i % 3 ? pick(RICH.gold) : pick(RICH.red)))
  band(890, 980, 64, (i) => (i % 2 ? pick(RICH.blue) : pick(PALE)))
  for (const [r0, r1] of [[800, 890], [700, 800], [600, 700], [500, 600]]) band(r0, r1, r0 > 650 ? 96 : 64, () => pick(PALE), 3)
  band(420, 500, 48, (i) => (i % 2 ? pick(RICH.gold) : pick(RICH.green)))
  band(330, 420, 32, () => pick(RICH.blue))
  band(200, 330, 32, () => pick(PALE))
  band(150, 200, 24, () => pick(RICH.gold))
  g += `<circle cx="${o}" cy="${o}" r="150" fill="#f2f0dc"/>`
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 360
    g += `<g transform="rotate(${a} ${o} ${o})">${tree(o, o + 962, 440, "#5a4326", { deep: 6, wide: 0.82, w: 17, leaf: i % 2 ? "#5d8a4a" : "#c08a30" })}${moon(o, o + 375, 30, "#f0e6c0", i * 22)}</g>`
    g += line(`M${at(200, (i / 16) * TAU + 0.196)}L${at(1024, (i / 16) * TAU + 0.196)}`, 20, LEAD)
  }
  g += star(o, o, 320, "#c08a30", 8, 0.26) + star(o, o, 292, "#f4d682", 8, 0.24) + star(o, o, 120, "#8c2018", 8, 0.4)
  for (const r of [150, 200, 330, 420, 500, 890, 980]) g += `<circle cx="${o}" cy="${o}" r="${r}" fill="none" stroke="${LEAD}" stroke-width="11"/>`
  await aged(g, N, N, "dome")
}
if (want("glass")) {
  // Four windows side by side, each 512 by 1024 and square-headed. The wall cuts their arch.
  let g = `<rect width="${N}" height="1024" fill="${LEAD}"/>`
  for (let w = 0; w < 4; w++) {
    const x = w * 512
    g += `<svg x="${x}" y="0" width="512" height="1024" viewBox="0 0 512 1024">`
    for (let j = -1; j < 24; j++) for (let i = -1; i < 9; i++) { const [cx, cy] = [i * 64 + (j % 2 ? 32 : 0), j * 44]; g += `<path d="M${cx} ${cy - 44}L${cx + 32} ${cy}L${cx} ${cy + 44}L${cx - 32} ${cy}Z" fill="${rnd() < 0.035 ? pick(RICH.gold) : pick(PALE)}" stroke="${LEAD}" stroke-width="4.4"/>` }
    // Its border.
    for (const [a, b, u, v, n] of [[0, 0, 40, 1024, 16], [472, 0, 40, 1024, 16]]) for (let i = 0; i < n; i++) g += `<rect x="${a}" y="${(b + (i * v) / n).toFixed(1)}" width="${u}" height="${(v / n).toFixed(1)}" fill="${pick([RICH.blue, RICH.red, RICH.gold, RICH.green][(i + w) % 4])}" stroke="${LEAD}" stroke-width="4"/>`
    for (let i = 0; i < 8; i++) g += `<rect x="${i * 64}" y="984" width="64" height="40" fill="${pick([RICH.gold, RICH.blue][i % 2])}" stroke="${LEAD}" stroke-width="4"/>`
    // Its roundel, a hand's breadth over the middle, and a small one under.
    const [ox, oy, R] = [256, 470, 150]
    g += `<circle cx="${ox}" cy="${oy}" r="${R + 24}" fill="${pick(RICH.gold)}" stroke="${LEAD}" stroke-width="6"/>`
    for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; g += line(`M${f1(ox + Math.cos(a) * R)} ${f1(oy + Math.sin(a) * R)}L${f1(ox + Math.cos(a) * (R + 24))} ${f1(oy + Math.sin(a) * (R + 24))}`, 4, LEAD) }
    g += `<circle cx="${ox}" cy="${oy}" r="${R}" fill="${["#2f5f98", "#23406e", "#3b7aa6", "#7c2219"][w]}" stroke="${LEAD}" stroke-width="7"/>`
    g += [() => tree(ox, oy + 116, 236, "#e8dcae", { leaf: "#7ea860", deep: 6, w: 11 }), () => moon(ox + 14, oy, 92, "#f0e6bc") + star(ox + 58, oy - 24, 34, "#f0d488") + star(ox + 34, oy + 48, 18, "#f0d488"), () => ship(ox, oy + 6, 170, "#3a2616", "#eee4c4"), () => key(ox, oy, 226, "#f0d488", 15)][w]()
    g += `<circle cx="${ox}" cy="832" r="58" fill="${pick(RICH.gold)}" stroke="${LEAD}" stroke-width="6"/><circle cx="${ox}" cy="832" r="42" fill="${pick(RICH.blue)}" stroke="${LEAD}" stroke-width="5"/>${star(ox, 832, 34, "#f0e6bc")}`
    g += "</svg>"
  }
  await aged(g, N, 1024, "glass", 0.3)
}

// ── The carpet ───────────────────────────────────────────────────────────────
if (want("carpet")) {
  // Three metres wide and six long before it comes round again, and walked down its middle for a hundred years. Its
  // field is close work from edge to edge: palmettes at half drop on a net of stems, and four medallions laid over them.
  const [W, L] = [1024, 2048]
  const [R, D, B, G, C, E, S] = ["#7f1916", "#561011", "#19243c", "#a87632", "#c9b083", "#4b5b3c", "#a8452e"]
  // A palmette `r` high, its petals outlined, looking the way `turn` says.
  const palm = (x, y, r, turn, a, b, c) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${turn}) scale(${(r / 50).toFixed(3)})">${[[-62, 34], [62, 34], [-34, 42], [34, 42], [0, 50]].map(([t, h]) => `<path d="M0 12Q-13 ${-h * 0.45} 0 ${-h}Q13 ${-h * 0.45} 0 12Z" fill="${Math.abs(t) > 50 ? b : a}" stroke="${D}" stroke-width="2.5" transform="rotate(${t} 0 10)"/>`).join("")}<circle cx="0" cy="6" r="9" fill="${c}" stroke="${D}" stroke-width="2.5"/><path d="M-20 22Q0 36 20 22" fill="none" stroke="${b}" stroke-width="5"/></g>`
  const sprig = (x, y, r, turn, c) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${turn}) scale(${(r / 20).toFixed(3)})" fill="${c}"><ellipse cx="0" cy="-12" rx="4.5" ry="11"/><ellipse cx="-9" cy="-3" rx="4" ry="10" transform="rotate(-52 -9 -3)"/><ellipse cx="9" cy="-3" rx="4" ry="10" transform="rotate(52 9 -3)"/></g>`
  let g = `<rect width="${W}" height="${L}" fill="${R}"/>`
  const cy = 128
  let stems = ""
  for (let j = -1; j < 17; j++) for (let i = 0; i < 7; i++) {
    const [x, y] = [224 + i * 96, j * cy + (i % 2 ? 64 : 0)]
    stems += `M${x} ${y}q-40 26 -48 64M${x} ${y}q40 26 48 64M${x} ${y}q-30 -30 -8 -52M${x} ${y}q30 -30 8 -52`
  }
  g += line(stems, 4, D) + line(stems, 1.8, G, 0.75)
  for (let j = -1; j < 17; j++) for (let i = 0; i < 7; i++) {
    const [x, y] = [224 + i * 96, j * cy + (i % 2 ? 64 : 0)]
    const k = (((i * 3 + j * 2) % 4) + 4) % 4
    g += palm(x, y, 34, k % 2 ? 180 : 0, [C, S, B, G][k], [B, E, S, D][k], [S, G, C, B][k])
    g += sprig(x - 26, y + 38, 13, -34, E) + sprig(x + 26, y + 38, 13, 34, k % 2 ? G : E) + star(x, y + 62, 8, C, 6, 0.5)
  }
  for (const s of [0, 1]) {
    const m = (a, w) => (s ? W - a - w : a)
    const bar = (a, w, c) => `<rect x="${m(a, w)}" y="0" width="${w}" height="${L}" fill="${c}"/>`
    g += bar(0, 14, D) + bar(14, 26, B) + bar(40, 5, G) + bar(45, 118, B) + bar(163, 5, G) + bar(168, 22, C) + bar(190, 5, D) + bar(195, 8, G)
    for (let i = 0; i < 64; i++) g += star(m(27, 0), i * 32 + 16, 9, i % 2 ? S : G, 4, 0.5) + `<path d="M${m(170, 18)} ${i * 32 + 4}h18l-9 11zM${m(170, 18)} ${i * 32 + 28}h18l-9 -11z" fill="${i % 2 ? R : B}"/>`
    // The main border: great palmettes in and out, a stem between them, leaves on it.
    const x = s ? W - 104 : 104
    let vine = `M${x} 0`
    for (let i = 0; i < 16; i++) { const k = i % 2 ? 1 : -1; vine += `q${k * 62} 32 0 64q${-k * 62} 32 0 64` }
    g += line(vine, 9, D) + line(vine, 5, E) + line(vine, 1.6, G)
    for (let i = 0; i < 16; i++) {
      const [y, k] = [i * 128, i % 2 ? 1 : -1]
      g += palm(x - k * 14, y + 32, 40, k * 90, [C, S][(i >> 1) % 2], [S, G][(i >> 1) % 2], B) + palm(x + k * 14, y + 96, 34, -k * 90, [S, G][(i >> 1) % 2], [G, C][(i >> 1) % 2], D)
      for (const [a, b, t] of [[k * 40, 6, 20], [-k * 42, 62, 160], [k * 6, 66, 40]]) g += sprig(x + a, y + b, 14, t * k, i % 2 ? E : G)
    }
  }
  for (let i = 0; i < 4; i++) {
    const y = 256 + i * 512
    const petals = (r, n, c, k, o = 0) => Array.from({ length: n }, (_, q) => `<ellipse cx="512" cy="${f1(y - r)}" rx="${f1(r * k)}" ry="${f1(r * 0.42)}" fill="${c}" stroke="${D}" stroke-width="3" transform="rotate(${(q + o) * (360 / n)} 512 ${y})"/>`).join("")
    g += star(512, y, 214, D, 8, 0.66) + star(512, y, 204, B, 8, 0.66) + star(512, y, 186, G, 8, 0.64) + star(512, y, 180, "#6a1213", 8, 0.64)
    g += petals(106, 16, S, 0.17) + petals(78, 16, C, 0.15, 0.5) + `<circle cx="512" cy="${y}" r="72" fill="${B}" stroke="${G}" stroke-width="5"/>` + petals(44, 8, G, 0.3) + petals(28, 8, S, 0.32, 0.5) + star(512, y, 22, C, 8, 0.4)
    for (const e of [-1, 1]) g += palm(512, y + e * 206, 46, e > 0 ? 180 : 0, C, S, B) + palm(512 + e * 176, y, 36, e * 90, G, S, B)
  }
  const px = await paint(g, W, L)
  const [big, mid, knot, warp] = [lumps(4, 8), lumps(19, 38), lumps(512, 1024), lumps(300, 9)]
  const out = Buffer.alloc(W * L * 3)
  for (let i = 0; i < W * L; i++) {
    const [u, v] = [(i % W) / W, Math.floor(i / W) / L]
    const trod = step(0.34, 0.08, Math.abs(u - 0.5 + (big(u, v) - 0.5) * 0.16))
    const bald = step(0.56, 0.9, trod * 0.42 + mid(u, v) * 0.4 + knot(u, v) * 0.16 + warp(u, v) * 0.16)
    const k = (0.7 + 0.42 * big(u, v)) * (0.66 + 0.58 * knot(u, v)) * (0.88 + 0.24 * mid(u, v))
    for (let p = 0; p < 3; p++) out[i * 3 + p] = clamp((px[i * 4 + p] * (1 - bald * 0.62) + [104, 66, 50][p] * bald * 0.62) * k, 0, 255)
  }
  await save(out, W, L, "carpet", 88)
}

// ── Old gilding ──────────────────────────────────────────────────────────────
// Gold leaf two hundred years old: brown in the hollows, rubbed bright on the high places, and in patches worn through to
// the red clay under it. `k` is how high a spot stands, from 0 to 1.
const gild = (k, worn, grime) => {
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t)
  let c = mix([19, 18, 19], [158, 112, 52], step(0.16, 0.56, k))
  c = mix(c, [250, 204, 122], step(0.52, 0.96, k) * 0.9)
  c = mix(c, [58, 38, 26], worn * 0.5)
  return c.map((x) => x * grime)
}
const [blot, blot2, speck] = [lumps(22, 11), lumps(97, 53), lumps(620, 310)]
const age = (u, v) => ({ worn: step(0.58, 0.72, blot(u, v) * 0.26 + blot2(u, v) * 0.52 + speck(u, v) * 0.22), grime: 0.66 + 0.4 * blot(u + 0.31, v + 0.17) + 0.16 * (speck(u, v) - 0.5) })
const raw = async (file, w, h) => sharp(file).resize(w, h, { fit: "fill" }).removeAlpha().raw().toBuffer()
const blurred = async (file, w, h, by) => sharp(file).resize(w, h, { fit: "fill" }).removeAlpha().blur(by).raw().toBuffer()
const light = (px, i) => (px[i * 3] * 0.3 + px[i * 3 + 1] * 0.59 + px[i * 3 + 2] * 0.11) / 255
async function gilded(name, w, h, high, { rough = (i, k, worn) => 0.74 - 0.4 * k + worn * 0.25, metal = (k, worn) => step(0.1, 0.45, k) * (1 - worn * 0.75), aged = 1, open = () => 1 } = {}) {
  const [col, arm] = [Buffer.alloc(w * h * 3), Buffer.alloc(w * h * 3)]
  for (let i = 0; i < w * h; i++) {
    const [u, v] = [(i % w) / w, Math.floor(i / w) / h]
    const { worn, grime } = age(u * aged, v * aged)
    const k = clamp(high(i) + (speck(u * aged, v * aged) - 0.5) * 0.1)
    const c = gild(k, worn, grime)
    for (let q = 0; q < 3; q++) col[i * 3 + q] = clamp(c[q], 0, 255)
    arm[i * 3] = clamp(open(i)) * 255
    arm[i * 3 + 1] = clamp(rough(i, k, worn), 0.22, 1) * 255
    arm[i * 3 + 2] = clamp(metal(k, worn)) * 255
  }
  await save(col, w, h, name, 88)
  await save(arm, w, h, `${name}-arm`, 84)
}
if (want("gilt")) {
  // The Blackthorn ballroom's mouldings and carvings, aged.
  const [mould, mouldArm] = [await raw(path.join(OUT, "bk-mould.webp"), 2048, 1024), await raw(path.join(OUT, "bk-mould-arm.webp"), 2048, 1024)]
  const mouldLow = await blurred(path.join(OUT, "bk-mould.webp"), 2048, 1024, 13)
  await gilded("gilt", 2048, 1024, (i) => (light(mould, i) - 0.32) * 1.2 + (light(mould, i) - light(mouldLow, i)) * 1.3 + 0.13, { open: (i) => mouldArm[i * 3] / 255 })
  const [carved, carvedArm] = [await raw(path.join(OUT, "bk-carving.webp"), 2048, 2048), await raw(path.join(OUT, "bk-carving-arm.webp"), 2048, 2048)]
  // Gold stays on what stands proud: the ground and the undercuts have gone back to black wood.
  const carvedLow = await blurred(path.join(OUT, "bk-carving.webp"), 2048, 2048, 17)
  await gilded("carving", 2048, 2048, (i) => { const proud = (light(carved, i) - light(carvedLow, i)) * 2.1; return carvedArm[i * 3 + 2] > 110 ? 0.3 + light(carved, i) * 0.42 + proud : light(carved, i) * 0.16 }, { open: (i) => (carvedArm[i * 3] / 255) ** 1.4 })
}
if (want("figure")) {
  // Poly Haven's gothic_statue in its own wear, gilded.
  const S = 1024
  const [skin, arm] = [await raw(path.join(src, "gothic_statue_diff.jpg"), S, S), await raw(path.join(src, "gothic_statue_arm.jpg"), S, S)]
  await gilded("figure", S, S, (i) => (light(skin, i) * 1.25) ** 0.72 * 0.92 + 0.06, { aged: 0.6, open: (i) => arm[i * 3] / 255 })
  await sharp(path.join(src, "gothic_statue_nor_gl.jpg")).resize(S, S).webp({ quality: 90 }).toFile(path.join(OUT, "lib-figure-normal.webp"))
}
if (want("head")) {
  // marble_bust_01, once in its own marble and once gilded. Which way its normals fall apart says what stands proud.
  const S = 1024
  const [skin, arm, bent] = [await raw(path.join(src, "marble_bust_01_diff.jpg"), S, S), await raw(path.join(src, "marble_bust_01_arm.jpg"), S, S), await raw(path.join(src, "marble_bust_01_nor_gl.jpg"), S, S)]
  const at = (x, y, c) => bent[(Math.min(S - 1, Math.max(0, y)) * S + Math.min(S - 1, Math.max(0, x))) * 3 + c]
  const proud = Float32Array.from({ length: S * S }, (_, i) => { const [x, y] = [i % S, Math.floor(i / S)]; let d = 0; for (const r of [2, 5]) d += (at(x + r, y, 0) - at(x - r, y, 0) + at(x, y - r, 1) - at(x, y + r, 1)) / 255; return d })
  await gilded("head", S, S, (i) => 0.5 + proud[i] * 0.75 + (light(skin, i) - 0.62) * 0.8, { aged: 0.5, open: (i) => arm[i * 3] / 255 })
  await sharp(path.join(src, "marble_bust_01_diff.jpg")).resize(512, 512).webp({ quality: 86 }).toFile(path.join(OUT, "lib-marble.webp"))
  await sharp(path.join(src, "marble_bust_01_nor_gl.jpg")).resize(S, S).webp({ quality: 88 }).toFile(path.join(OUT, "lib-head-normal.webp"))
}
