// The Opus 5.6 Silver Serpent Tavern's textures (public/stage/textures/serpent-*): CC0 Poly Haven ship's planks cut to
// thirteen boards side by side, each with its grain up the picture, dry and wet, a hewn baulk's gouged face, the silver
// serpent's scales, and the slopes of the carved sea map.
//
//   node scripts/stage-textures-serpent.mjs <folder of Poly Haven maps> [planks oak scales clay hide map]
//
// The folder holds dark_wooden_planks, weathered_planks and rough_wood, each as _diff.jpg, _nor_gl.jpg and _arm.jpg at 2K.
import path from "node:path"
import sharp from "sharp"

const [, , src, ...names] = process.argv
const want = (name) => !names.length || names.includes(name)
if (!src) throw new Error("Name the folder of Poly Haven maps")
const OUT = "public/stage/textures"
const N = 2048
const BOARDS = 13
const save = (px, n, m, name, quality = 88) => sharp(px, { raw: { width: n, height: m, channels: 3 } }).webp({ quality }).toFile(path.join(OUT, `serpent-${name}.webp`))
let seed = 71
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + ((b - a) * seed) / 2147483647 }
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const raw = async (file) => (await sharp(path.join(src, file)).removeAlpha().resize(N, N).raw().toBuffer())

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

// Where each whole board lies in its photograph, as shares of the picture across the grain. `turn` for one whose grain
// runs along x, and a normal's own axes turn with it.
const CUTS = [
  ...[[0.061, 0.158], [0.164, 0.262], [0.272, 0.374], [0.384, 0.49], [0.5, 0.603], [0.613, 0.713], [0.722, 0.818]].map(([a, b]) => ({ of: "dark_wooden_planks", a, b, turn: true })),
  ...[[0.067, 0.162], [0.175, 0.274], [0.287, 0.388], [0.4, 0.498], [0.625, 0.716], [0.738, 0.834]].map(([a, b]) => ({ of: "weathered_planks", a, b, turn: false })),
].map((c, i, all) => all[(i * 5) % all.length])

const maps = {}
for (const of of ["dark_wooden_planks", "weathered_planks", "rough_wood"]) maps[of] = { diff: await raw(`${of}_diff.jpg`), nor: await raw(`${of}_nor_gl.jpg`), arm: await raw(`${of}_arm.jpg`) }

const read = (px, x, y) => { const i = ((((y | 0) % N) + N) % N) * N + ((((x | 0) % N) + N) % N); return [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]] }
const sample = (cut, f, v, kind) => {
  const c = (cut.a + (cut.b - cut.a) * f) * N
  const px = maps[cut.of][kind]
  if (!cut.turn) return read(px, c, v * N)
  const [r, g, b] = read(px, v * N, N - 1 - c)
  // A quarter turn anticlockwise: what was along x now runs up v.
  return kind === "nor" ? [255 - g, r, b] : [r, g, b]
}
const lum = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11

const means = CUTS.map((cut) => { let t = 0; for (let i = 0; i < 4000; i++) t += lum(sample(cut, rnd(0.08, 0.92), rnd(), "diff")); return t / 4000 })
// The cracks of a hewn baulk laid over the sawn boards, so each has opened along its grain.
let roughMean = 0
for (let i = 0; i < 20000; i++) roughMean += lum(read(maps.rough_wood.diff, rnd(0, N), rnd(0, N))) / 20000
const shifts = CUTS.map(() => [rnd(0, N), rnd(0, N)])
const hues = CUTS.map(() => rnd(-0.03, 0.07)).map((w) => [1 + w, 1, 1 - w])
const wet = lumps(BOARDS, 5)
const wetFine = lumps(BOARDS * 5, 11)
const streak = lumps(BOARDS * 24, 14)

if (want("planks")) {
const [dry, slope, arm, damp, dampArm, oiled, oiledArm] = Array.from({ length: 7 }, () => Buffer.alloc(N * N * 3))
for (let y = 0; y < N; y++)
  for (let x = 0; x < N; x++) {
    const g = (x / N) * BOARDS
    const k = Math.min(BOARDS - 1, Math.floor(g))
    const f = g - k
    const [cut, v, i] = [CUTS[k], y / N, (y * N + x) * 3]
    const d = sample(cut, f, v, "diff")
    const [sx, sy] = [shifts[k][0] + f * N * 0.16, shifts[k][1] + y]
    const crack = lum(read(maps.rough_wood.diff, sx, sy)) / roughMean
    // A chip struck off to white wood would show again on every eighth board, so what is far paler than its board is held.
    const bare = lum(d) / means[k]
    const own = bare > 1.22 ? 1.22 + (bare - 1.22) * 0.18 : bare
    // Sawn grain drawn out, then the cracks over it, then the arrises rubbed pale.
    const edge = Math.min(f, 1 - f)
    const worn = step(0.085, 0.03, edge) * (0.35 + 0.65 * streak(x / N, v))
    const e = clamp(own ** 1.75 * (0.35 + 0.65 * crack ** 1.25) * (1 + 0.42 * worn), 0.1, 2.1)
    const gap = 0.35 + 0.65 * step(0, 0.02, edge)
    const tint = d.map((c) => c / Math.max(1, lum(d)))
    const base = [122, 101, 82].map((c, q) => c * (0.86 + 0.14 * tint[q]) * hues[k][q])
    for (let q = 0; q < 3; q++) dry[i + q] = Math.round(clamp(base[q] * e * gap, 0, 255))
    const n1 = sample(cut, f, v, "nor")
    const n2 = read(maps.rough_wood.nor, sx, sy)
    const nx = (n1[0] - 128) * 1.2 + (n2[0] - 128) * 0.75
    const ny = (n1[1] - 128) * 1.2 + (n2[1] - 128) * 0.75
    slope[i] = clamp(128 + nx, 0, 255)
    slope[i + 1] = clamp(128 + ny, 0, 255)
    slope[i + 2] = clamp(Math.sqrt(Math.max(0, 1 - (nx / 128) ** 2 - (ny / 128) ** 2)) * 127 + 128, 0, 255)
    const a = sample(cut, f, v, "arm")
    const pit = clamp(1.25 - 0.4 * crack, 0.55, 1)
    arm[i] = Math.round(a[0] * clamp(0.45 + 0.6 * crack, 0.3, 1))
    arm[i + 1] = Math.round(clamp(205 * pit + 40 * (1 - own), 120, 250))
    // Quay water lies along a board where it has dished, and stands in its cracks. Each board dishes in its own places.
    const dish = v + shifts[k][1] / N
    const w = step(0.3, 0.86, wet(x / N, dish) * 0.62 + wetFine(x / N, dish) * 0.24 + streak(x / N, v) * 0.12 + (1 - clamp(crack)) * 0.4 + step(0.12, 0.4, edge) * 0.1)
    for (let q = 0; q < 3; q++) damp[i + q] = Math.round(clamp(base[q] * e * gap * (1 - 0.24 * w), 0, 255))
    // The same boards as table and counter tops: oiled dark by hands and beer, the grain standing proud and rubbed bright.
    const proud = step(0.1, 0.46, (ny * 0.35 - nx * 0.8) / 128)
    const deep = clamp(own ** 1.25 * (0.12 + 0.88 * crack ** 1.5) * (1 + 0.2 * worn), 0.05, 1.5) * gap
    for (let q = 0; q < 3; q++) oiled[i + q] = Math.round(clamp([112, 84, 54][q] * (0.9 + 0.1 * tint[q]) * hues[k][q] * deep * (1 + proud * [0.7, 0.54, 0.34][q]), 0, 250))
    oiledArm[i] = arm[i]
    oiledArm[i + 1] = Math.round(clamp(96 + 90 * (1 - clamp(crack)) + 60 * (1 - clamp(own)) + 26 * wetFine(x / N, v), 80, 235))
    dampArm[i] = arm[i]
    dampArm[i + 1] = Math.round(clamp(arm[i + 1] * 0.86 * (1 - w) + (84 + 44 * wetFine(x / N, v)) * w, 60, 250))
  }
await save(dry, N, N, "planks")
await save(slope, N, N, "planks-normal", 90)
await save(arm, N, N, "planks-arm", 84)
await save(damp, N, N, "floor")
await save(dampArm, N, N, "floor-arm", 86)
await save(oiled, N, N, "top")
await save(oiledArm, N, N, "top-arm", 84)
}

// A post's face: rough-sawn grain that turns aside for its knots, then what an adze, a cask and a hundred winters have cut
// into it. All of it is worked out as one height, so the colour is dark exactly where the surface goes in.
if (want("oak")) {
  const [W, H] = [1024, 2048]
  const cut = new Float32Array(W * H)
  // One long scoop with the grain, `long` and `wide` from its middle, wandering as it goes.
  const scoop = (x0, y0, long, wide, deep, bend) => {
    const [p, q] = [rnd(0, 6), rnd(1, 2.6)]
    for (let j = -long; j <= long; j++) {
      const t = j / long
      const w = wide * Math.sqrt(1 - t * t) * (0.8 + 0.2 * Math.sin(t * 9 + p))
      const c = x0 + bend * Math.sin(t * q + p)
      for (let x = Math.floor(c - w); x <= c + w; x++) {
        const d = deep * (1 - ((x - c) / Math.max(w, 0.7)) ** 2) * (1 - t * t)
        const i = ((((y0 + j) | 0) % H + H) % H) * W + ((x % W) + W) % W
        if (d > cut[i]) cut[i] = d
      }
    }
  }
  for (let i = 0; i < 360; i++) scoop(rnd(0, W), rnd(0, H), rnd(30, 260), rnd(2, 8.5), rnd(0.25, 0.85), rnd(0, 5))
  for (let i = 0; i < 900; i++) scoop(rnd(0, W), rnd(0, H), rnd(12, 90), rnd(0.8, 2.2), rnd(0.2, 0.6), 1)
  // Short raw bites across the ones before, where an adze has skipped.
  for (let i = 0; i < 620; i++) scoop(rnd(0, W), rnd(0, H), rnd(12, 62), rnd(2.2, 5.6), rnd(0.5, 1.15), rnd(2, 9))
  // Where it has checked in drying.
  for (let i = 0; i < 24; i++) scoop(rnd(0, W), rnd(0, H), rnd(260, 820), rnd(1.4, 3.4), rnd(1, 1.5), rnd(3, 12))
  const knots = Array.from({ length: 6 }, () => [rnd(0, W), rnd(0, H), rnd(12, 26)])
  const [fibre, coarse, pale, damp] = [lumps(340, 26), lumps(114, 11), lumps(9, 7), lumps(5, 6)]
  const high = new Float32Array(W * H)
  const shade = new Float32Array(W * H)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let [sx, ring, heart] = [x, 0, 0]
      for (const [kx, ky, kr] of knots) {
        const dx = ((x - kx + W * 1.5) % W) - W / 2
        const dy = (((y - ky + H * 1.5) % H) - H / 2) / 2.6
        const d = Math.hypot(dx, dy) / kr
        if (d > 5) continue
        sx -= Math.sign(dx) * kr * 0.9 * Math.exp(-d * d * 0.35) * Math.min(1, Math.abs(dx) / 4)
        const e = Math.hypot(dx, dy * 2) / kr
        if (e < 1.5) { heart = Math.max(heart, step(1.5, 0.5, e)); ring = Math.sin(e * 13) * 0.5 * step(1.5, 0.9, e) }
      }
      const u = (((sx / W) % 1) + 1) % 1
      const v = y / H
      const g = clamp(lum(read(maps.rough_wood.diff, u * N * 0.5, v * N)) / roughMean, 0.35, 1.6)
      const f = fibre(u, v) * 0.55 + coarse(u, v) * 0.45
      const i = y * W + x
      high[i] = -cut[i] * 3.4 + f * 1.5 + g * 1.1 + ring - heart * 1.5
      shade[i] = (0.4 + 0.6 * g ** 1.3) * (0.62 + 0.72 * f) * (1 - 0.6 * clamp(cut[i])) * (1 - 0.5 * heart) * (1 + 0.16 * ring)
    }
  const [tone, slope] = [Buffer.alloc(W * H * 3), Buffer.alloc(W * H * 3)]
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const at = (a, b) => high[((b + H) % H) * W + ((a + W) % W)]
      const [dx, dy] = [(at(x - 1, y) - at(x + 1, y)) * 0.42, (at(x, y + 1) - at(x, y - 1)) * 0.42]
      const l = Math.hypot(dx, dy, 1)
      const i = y * W + x
      slope.set([(dx / l) * 127 + 128, (dy / l) * 127 + 128, (1 / l) * 127 + 128].map(Math.round), i * 3)
      // The ridges between the cuts have gone pale with handling, and salt has greyed it in places.
      const ridge = clamp((cut[y * W + ((x + 5) % W)] + cut[y * W + ((x + W - 5) % W)]) * 0.5 - cut[i], 0, 1)
      const grey = step(0.5, 0.85, pale(x / W, y / H)) * 0.5
      const k = shade[i] * (1 + 0.55 * ridge) * (0.82 + 0.34 * damp(x / W, y / H))
      const c = [116, 101, 86].map((a, q) => (a * (1 - grey) + [124, 119, 112][q] * grey) * k)
      // The edge a cut leaves is rubbed bright on the side that meets the hand, and black on the other.
      const lean = dy * 0.4 - dx * 0.8
      const [lip, under] = [step(0.35, 1.5, lean), step(0.35, 1.5, -lean)]
      tone.set(c.map((a, q) => Math.round(clamp(a * (1 + lip * [1.15, 0.84, 0.54][q]) * (1 - 0.5 * under), 5, 240))), i * 3)
    }
  await save(tone, W, H, "oak", 88)
  await save(slope, W, H, "oak-normal", 90)
}

// The serpent's scales, eight by eight and tiling: each laps the two behind it, tips toward the tail, which is down.
if (want("scales")) {
  const M = 1024
  const across = 8
  const own = Array.from({ length: across * across }, () => rnd(0.82, 1.12))
  const hit = (u, s) => {
    const row = Math.floor(s)
    for (let k = row + 2; k >= row - 1; k--) {
      const t = (k + 0.9 - s) / 1.75
      if (t < 0 || t > 1) continue
      const c = u + (((k % 2) + 2) % 2 ? 0.5 : 0)
      const w = (c - Math.floor(c) - 0.5) * 2
      const half = t < 0.4 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.4) / 0.6) ** 2))
      if (Math.abs(w) > half) continue
      return { k, t, w, half, n: (((k % across) + across) % across) * across + (((Math.floor(c) % across) + across) % across) }
    }
    return { k: -99, t: 0, w: 0, half: 1, n: 0 }
  }
  const [high, tone, slope] = [new Float32Array(M * M), Buffer.alloc(M * M * 3), Buffer.alloc(M * M * 3)]
  for (let y = 0; y < M; y++)
    for (let x = 0; x < M; x++) {
      const [u, s] = [(x / M) * across, (1 - y / M) * across]
      const q = hit(u, s)
      const edge = clamp(Math.min((q.half - Math.abs(q.w)) / 0.16, (1 - q.t) / 0.07))
      const keel = Math.max(0, 1 - Math.abs(q.w) / 0.09)
      high[y * M + x] = (0.25 + 0.75 * q.t - 0.3 * q.w * q.w + 0.09 * keel * step(0.3, 0.8, q.t)) * 26 - (1 - edge) * 5
      // What the scale in front throws over this one, and the soot that has settled there.
      let under = 1
      for (const [far, dark] of [[0.05, 0.42], [0.11, 0.28], [0.19, 0.16]]) if (hit(u, s + far).k > q.k) under -= dark
      const worn = 0.55 + 0.5 * step(0.35, 0.95, q.t) + 0.22 * (1 - edge) * step(0.5, 0.9, q.t) + 0.12 * keel
      const c = 176 * own[q.n] * worn * Math.max(0.12, under) * (0.95 + 0.08 * Math.sin(q.w * 26))
      tone.set([c, c * 1.005, c * 1.02].map((a) => Math.round(clamp(a, 0, 255))), (y * M + x) * 3)
    }
  for (let y = 0; y < M; y++)
    for (let x = 0; x < M; x++) {
      const at = (a, b) => high[((b + M) % M) * M + ((a + M) % M)]
      const [dx, dy] = [(at(x - 1, y) - at(x + 1, y)) * 0.32, (at(x, y + 1) - at(x, y - 1)) * 0.32].map((d) => clamp(d, -1.3, 1.3))
      const l = Math.hypot(dx, dy, 1)
      slope.set([(dx / l) * 127 + 128, (dy / l) * 127 + 128, (1 / l) * 127 + 128].map(Math.round), (y * M + x) * 3)
    }
  await save(tone, M, M, "scales", 88)
  await save(slope, M, M, "scales-normal", 90)
}

// Thrown clay under its glaze, tiling: the potter's rings, iron burnt through in specks, and pits where a grain blew. And
// candle wax, whose own colour is what it glows.
if (want("clay")) {
  const M = 512
  const [ring, wide, mottle, fine] = [lumps(3, 64), lumps(2, 14), lumps(9, 11), lumps(60, 60)]
  const high = new Float32Array(M * M)
  const tone = new Float32Array(M * M)
  for (let y = 0; y < M; y++)
    for (let x = 0; x < M; x++) {
      const [u, v] = [x / M, y / M]
      const r = ring(u, v) * 0.6 + wide(u, v) * 0.4
      high[y * M + x] = r * 5 + fine(u, v) * 0.8
      tone[y * M + x] = 0.66 + 0.26 * r + 0.3 * (mottle(u, v) - 0.4) + 0.1 * (fine(u, v) - 0.5)
    }
  for (let k = 0; k < 520; k++) {
    const [cx, cy, q, dark] = [rnd(0, M), rnd(0, M), rnd(0.7, 2.6), rnd() < 0.8]
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
      const w = step(q, q * 0.4, Math.hypot(i, j))
      const at = ((((cy + j) | 0) + M) % M) * M + ((((cx + i) | 0) + M) % M)
      tone[at] *= 1 - w * (dark ? 0.6 : -0.3)
      high[at] -= w * 1.5
    }
  }
  const [clay, slope, wax] = [Buffer.alloc(M * M * 3), Buffer.alloc(M * M * 3), Buffer.alloc(M * M * 3)]
  for (let y = 0; y < M; y++)
    for (let x = 0; x < M; x++) {
      const i = y * M + x
      const at = (a, b) => high[((b + M) % M) * M + ((a + M) % M)]
      const [dx, dy] = [(at(x - 1, y) - at(x + 1, y)) * 0.5, (at(x, y + 1) - at(x, y - 1)) * 0.5]
      const l = Math.hypot(dx, dy, 1)
      const c = 215 * tone[i]
      clay.set([c, c * 0.975, c * 0.94].map((a) => Math.round(clamp(a, 10, 250))), i * 3)
      slope.set([(dx / l) * 127 + 128, (dy / l) * 127 + 128, (1 / l) * 127 + 128].map(Math.round), i * 3)
      const w = 0.9 + 0.1 * mottle(x / M, y / M)
      wax.set([250 * w, 206 * w, 142 * w].map(Math.round), i * 3)
    }
  await save(clay, M, M, "clay", 86)
  await save(slope, M, M, "clay-normal", 88)
  await sharp(wax, { raw: { width: M, height: M, channels: 3 } }).resize(128, 128).webp({ quality: 88 }).toFile(path.join(OUT, "serpent-wax.webp"))
}
// The two painted signs, as inks on a hide that has hung in smoke. The pictures are of panels lit from behind, so their own
// glow is taken out: each spot is weighed against what lies about it, then laid from red-brown ink up to pale hide.
if (want("hide")) {
  const inks = [[0, [44, 20, 14]], [0.3, [92, 44, 28]], [0.55, [150, 98, 62]], [0.8, [196, 156, 112]], [1, [222, 192, 150]]]
  const ink = (t) => { const i = Math.max(1, inks.findIndex(([a]) => t <= a)); const [[a, p], [b, q]] = [inks[i - 1], inks[i]]; const f = (t - a) / (b - a); return p.map((c, k) => c + (q[k] - c) * f) }
  const smoke = lumps(5, 6)
  for (const [of, name, cut] of [["serpent", "hide", null], ["sailors", "hide-sailors", [0.085, 0.105, 0.83, 0.79]]]) {
    const file = path.join(OUT, `amber-panel-${of}.jpg`)
    const { width, height } = await sharp(file).metadata()
    const [w, h] = of === "serpent" ? [768, 1024] : [1024, 700]
    const part = () => (cut ? sharp(file).extract({ left: Math.round(cut[0] * width), top: Math.round(cut[1] * height), width: Math.round(cut[2] * width), height: Math.round(cut[3] * height) }) : sharp(file)).resize(w, h, { fit: "fill" }).removeAlpha()
    const plain = await part().greyscale().raw().toBuffer()
    const about = await part().greyscale().blur(46).raw().toBuffer()
    const px = Buffer.alloc(w * h * 3)
    for (let i = 0; i < w * h; i++) {
      const [x, y] = [(i % w) / w, Math.floor(i / w) / h]
      const flat = plain[i] / (about[i] * 0.62 + 44)
      const t = clamp(step(0.05, 1.6, flat) * (0.82 + 0.3 * smoke(x, y)))
      px.set(ink(t).map((c) => Math.round(clamp(c, 0, 255))), i * 3)
    }
    await save(px, w, h, name, 86)
  }
}
if (!want("map")) process.exit(0)

// The sea map's own carving, read back out of the picture: what is pale stands up, and a gouge is dark.
const [W, H] = [2048, 1152]
const flat = await sharp(path.join(OUT, "sea-map-carved.jpg")).resize(W, H).removeAlpha().raw().toBuffer()
const grey = async (sigma) => sharp(path.join(OUT, "sea-map-carved.jpg")).resize(W, H).greyscale().blur(sigma).raw().toBuffer()
const [fine, mid, broad] = [await grey(0.8), await grey(3.2), await grey(16)]
const high = new Float32Array(W * H)
for (let i = 0; i < W * H; i++) high[i] = fine[i] * 0.45 + mid[i] * 0.9 + broad[i] * 0.55
const wear = lumps(7, 11)
const carved = Buffer.alloc(W * H * 3)
const tone = Buffer.alloc(W * H * 3)
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const at = (a, b) => high[Math.min(H - 1, Math.max(0, b)) * W + Math.min(W - 1, Math.max(0, a))]
    const dx = (at(x - 1, y) - at(x + 1, y)) * 0.075
    const dy = (at(x, y + 1) - at(x, y - 1)) * 0.075
    // The planks it is cut in, their grain along the map: a hewn baulk's, turned on its side.
    const [gx, gy] = [y * 1.35, x * 0.8]
    const grain = clamp(lum(read(maps.rough_wood.diff, gx, gy)) / roughMean, 0.3, 1.5)
    const turned = read(maps.rough_wood.nor, gx, gy)
    const [ex, ey] = [dx + (turned[1] - 128) / 210, dy + (turned[0] - 128) / 210]
    const l = Math.hypot(ex, ey, 1)
    const i = (y * W + x) * 3
    carved.set([(ex / l) * 127 + 128, (ey / l) * 127 + 128, (1 / l) * 127 + 128].map(Math.round), i)
    // Raised land takes the oil and goes gold, the sea stays dark.
    const lift = step(52, 118, broad[y * W + x] * 0.5 + mid[y * W + x] * 0.5)
    const k = (0.82 + 0.36 * lift) * (0.35 + 0.65 * grain ** 1.3)
    const own = lum([flat[i], flat[i + 1], flat[i + 2]])
    const dry = 0.18 * step(0.45, 0.75, wear(x / W, y / H))
    tone.set([flat[i] * 1.02, flat[i + 1] * 1.02, flat[i + 2]].map((c, q) => Math.round(clamp((c * 0.68 + own * [1.12, 1, 0.84][q] * 0.32) * k * (1 - dry) + dry * [128, 108, 86][q] * grain, 0, 255))), i)
  }
await save(carved, W, H, "map-normal", 90)
await save(tone, W, H, "map", 88)
