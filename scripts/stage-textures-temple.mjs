// The pictures in Opus 5.6's Forgotten Temple (public/stage/textures/tpl-*): veined white marble dressed with a
// chisel, the same marble carved as oak bark and as an oak leaf, gold leaf, painted plaster for the vault, leaded
// alabaster, a band of knotwork, and the silver signs round the altar. All of it is drawn here from nothing.
//
//   node scripts/stage-textures-temple.mjs [folder to write to] [marble|bark|leaf|gilt|sky|alabaster|knot|runes]
// DRAFT=4 draws them at a quarter of their size, to look at.
import path from "node:path"
import sharp from "sharp"

const dir = "public/stage/textures"
const out = process.argv[2] ?? dir
const draft = Number(process.env.DRAFT ?? 1)
const lerp = (a, b, t) => a + (b - a) * t
const mix = (a, b, t) => a.map((x, i) => lerp(x, b[i], t))
const clamp = (x) => Math.min(1, Math.max(0, x))
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295 }
const wrap = (a, n) => ((a % n) + n) % n
// Smooth noise, 0 to 1, that comes round again after `n` cells across and `m` down.
const noise = (x, y, n, m, seed = 0) => {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  let [u, v] = [x - i, y - j]
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
  const at = (a, b) => hash(wrap(i + a, n) + seed * 131, wrap(j + b, m) + seed * 57)
  return lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), v)
}
const fbm = (u, v, n, m, octaves, seed = 0) => { let [a, k, t] = [0, 0.5, 0]; for (let o = 0; o < octaves; o++) { a += noise(u * n, v * m, n, m, seed + o) * k; t += k; k *= 0.5; n *= 2; m *= 2 } return a / t }
const near = (a, b, w) => Math.exp(-(((a - b) / w) ** 2))
// How far a point is from the nearest crack in a tiling of `n` by `m` crazed cells.
const crack = (u, v, n, m, seed) => {
  const [x, y] = [u * n, v * m]
  const [i, j] = [Math.floor(x), Math.floor(y)]
  let [a, b] = [9, 9]
  for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const [c, d] = [wrap(i + p, n), wrap(j + q, m)]; const l = Math.hypot(i + p + hash(c + seed, d) - x, j + q + hash(c, d + seed) - y); if (l < a) { b = a; a = l } else if (l < b) b = l }
  return b - a
}

async function make(name, W, H, spot, quality = 88) {
  W /= draft; H /= draft
  const px = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = spot(x / W, y / H, x, y); const o = (y * W + x) * 3; for (let k = 0; k < 3; k++) px[o + k] = Math.min(255, Math.max(0, Math.round(c[k]))) }
  const info = await sharp(px, { raw: { width: W, height: H, channels: 3 } }).webp({ quality }).toFile(path.join(out, `${name}.webp`))
  console.log(name, `${info.width}x${info.height}`, info.size)
}
// The slope of a height given at each point, as a normal map with green up. `k` is how steep a rise of 1 is, in pixels.
async function relief(name, W, H, tall, k, quality = 90) {
  const [w, h] = [W / draft, H / draft]
  const at = (x, y) => tall[wrap(y, h) * w + wrap(x, w)]
  await make(name, W, H, (_u, _v, x, y) => { const [dx, dy] = [(at(x + 1, y) - at(x - 1, y)) * k / 2 / draft, (at(x, y + 1) - at(x, y - 1)) * k / 2 / draft]; const l = Math.hypot(dx, dy, 1); return [(-dx / l) * 127.5 + 127.5, (dy / l) * 127.5 + 127.5, (1 / l) * 127.5 + 127.5] }, quality)
}
const heights = (W, H, high) => { const [w, h] = [W / draft, H / draft]; const t = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) t[y * w + x] = high(x / w, y / h); return t }
const only = new Set(process.argv.slice(3))
const want = (n) => !only.size || only.has(n)

// How strongly a vein runs through a point of the block, 0 to 1: a few long ones that swell and pinch, with threads off them.
const veined = (u, v, k = 1, seed = 0) => {
  const [w1, w2] = [fbm(u, v, 3 * k, 3 * k, 5, 7 + seed), fbm(u, v, 3 * k, 3 * k, 5, 13 + seed)]
  // They all lie much one way, as the bed did.
  const run = (n, m, bend, s) => { const x = u * n + v * m + bend * (fbm(u, v, 3 * k, 3 * k, 5, s) - 0.5); return Math.abs(x - Math.round(x)) / Math.hypot(n, m) }
  const bold = Math.min(run(2 * k, 1 * k, 0.95, 21 + seed), run(-1 * k, 2 * k, 0.85, 25 + seed) + 0.004)
  const thin = Math.min(run(5 * k, 3 * k, 1.6, 33 + seed), run(4 * k, -3 * k, 1.5, 39 + seed) + 0.0006)
  const fat = 0.0014 + 0.02 * step(0.4, 0.74, fbm(u, v, 6 * k, 6 * k, 4, 55 + seed)) ** 1.6
  // Each lies in a cloud of its own colour, and some are no more than the cloud.
  return Math.max(step(fat, fat * 0.15, bold) * step(0.36, 0.56, w2), 0.42 * step(0.07, 0, bold) * step(0.34, 0.6, w1), 0.5 * step(0.0024, 0.0003, thin) * step(0.47, 0.62, w1), 0.16 * step(0.03, 0, thin) * step(0.4, 0.6, w2))
}

// White marble, clouded and veined in grey, with a breath of rust along the widest veins. It lies 2.4 metres across.
if (want("marble")) {
  const N = 2048
  const grain = (u, v) => fbm(u, v, 160, 160, 2, 3)
  await make("tpl-marble", N, N, (u, v) => {
    const cloud = fbm(u + 0.1 * fbm(u, v, 4, 4, 3, 71), v, 4, 5, 5, 5)
    let c = mix([198, 203, 204], [236, 235, 230], step(0.3, 0.62, cloud))
    const g = veined(u, v)
    c = mix(c, [112, 122, 128], g * 0.74)
    c = mix(c, [168, 140, 104], 0.4 * step(0.35, 0.8, g) * step(0.5, 0.64, fbm(u, v, 7, 7, 3, 91)))
    // Pits hold dirt.
    const pit = step(0.76, 0.86, fbm(u, v, 110, 110, 2, 41)) * step(0.5, 0.66, fbm(u, v, 9, 9, 3, 43))
    return c.map((q) => q * (0.95 + 0.1 * grain(u, v)) * (1 - 0.25 * pit))
  }, 86)
  // It was dressed with a chisel: short strokes laid beside one another, no two alike, rubbed nearly out in most places.
  await relief("tpl-marble-normal", 1024, 1024, heights(1024, 1024, (u, v) => {
    const strokes = fbm(u + 0.02 * fbm(u, v, 9, 9, 2, 17), v + 0.05 * fbm(u, v, 7, 7, 2, 23), 13, 96, 2, 53)
    const left = step(0.44, 0.66, fbm(u, v, 8, 9, 3, 29))
    const pit = step(0.76, 0.88, fbm(u, v, 110, 110, 2, 41)) * step(0.5, 0.66, fbm(u, v, 9, 9, 3, 43))
    return 0.34 * strokes * left - 0.6 * pit + 1.6 * fbm(u, v, 10, 10, 4, 37)
  }), 3.4, 88)
}

// A tiling of `n` by `m` long cells: how far a point is from the nearest seam between two of them, in
// widths of the picture, and which it is in.
const plate = (x, y, n, m, seed, loose = 0.86) => {
  const [u, v] = [x * n, y * m]
  const [i, j] = [Math.floor(u), Math.floor(v)]
  let [a, b, ax, ay, bx, by, id] = [99, 99, 0, 0, 0, 0, 0]
  for (let q = -1; q < 2; q++) for (let p = -2; p < 3; p++) {
    const [c, d] = [wrap(i + p, n), wrap(j + q, m)]
    const [dx, dy] = [i + p + 0.5 + loose * (hash(c + seed, d) - 0.5) - u, j + q + 0.5 + loose * (hash(c, d + seed) - 0.5) - v]
    const l = dx * dx + dy * dy
    if (l < a) { b = a; bx = ax; by = ay; a = l; ax = dx; ay = dy; id = hash(c * 7 + seed, d * 13 + 5) } else if (l < b) { b = l; bx = dx; by = dy }
  }
  return { edge: (b - a) / 2 / (Math.hypot((bx - ax) * n, (by - ay) * m) || 1), id, across: ax }
}

// The same stone carved as oak bark: long plates that lie up the trunk and overlap at their ends, each with its own height and
// a rounded back, deep furrows of uneven width between them, a few checks across, and the chisel's strokes down it all. It
// lies 1.1 metres across and as far up the tree.
if (want("bark")) {
  const N = 2048
  const plates = (u, v) => {
    const [w1, w2] = [fbm(u, v, 2, 2, 3, 7) - 0.5, fbm(u, v, 5, 6, 3, 19) - 0.5]
    const rag = fbm(u, v, 34, 17, 4, 23) - 0.5
    const [x, y] = [u + 0.16 * w1 + 0.05 * w2 + 0.034 * rag, v + 0.2 * w2 + 0.05 * rag]
    const big = plate(x, y, 10, 2, 31, 0.95)
    const wide = lerp(0.008, 0.032, step(0.36, 0.64, fbm(u, v, 8, 4, 3, 61)))
    const back = step(0.0006, wide, big.edge)
    // The plates are cracked lengthways again, not so deep, and here and there right across.
    const lesser = plate(x + 0.02 * w2 + 0.02 * rag, y, 27, 4, 83)
    const crackle = step(0.0045, 0.0008, lesser.edge) * step(0.42, 0.6, fbm(u, v, 9, 7, 3, 101))
    const check = step(0.004, 0.0008, plate(x, y + 0.05 * rag, 7, 12, 57).edge) * step(0.56, 0.66, fbm(u, v, 13, 11, 3, 113))
    const strokes = fbm(x, y, 150, 9, 2, 53)
    const crown = 1 - Math.min(1, Math.abs(big.across) * 1.5) ** 2
    const h = back ** 0.55 * (0.44 + 0.2 * big.id + 0.36 * crown) - back * (0.2 * crackle + 0.16 * check) + 0.07 * (strokes - 0.5) * back
    return { h, back, crackle, check, id: big.id, strokes }
  }
  await make("tpl-bark", N, N, (u, v) => {
    const { back, crackle, check, id, strokes } = plates(u, v)
    const cloud = fbm(u, v, 3, 4, 5, 5)
    let c = mix([206, 210, 209], [240, 239, 233], 0.45 * step(0.3, 0.6, cloud) + 0.55 * step(0.45, 1, back))
    c = mix(c, [142, 151, 156], veined(u, v, 1, 3) * 0.5)
    c = c.map((q) => q * lerp(0.93, 1.03, id) * (0.95 + 0.1 * strokes) * (1 - 0.2 * crackle - 0.22 * check))
    return mix([136, 144, 147], c, step(0.02, 0.62, back))
  }, 80)
  await relief("tpl-bark-normal", N, N, heights(N, N, (u, v) => plates(u, v).h), 30, 82)
}

// One oak leaf, laid flat with its stalk at the foot: a raised rib up the middle, a vein out to the crown of every lobe with
// lesser ones between, the flesh hollowed between them, and a rolled rim that gives it a thickness. The outline is the one
// the leaves are cut to (LOBES in temple-oaks.ts).
if (want("leaf")) {
  const LOBES = [[0, 0.016, 0], [0.1, 0.03, 0], [0.17, 0.12, 0.6], [0.23, 0.165, 1], [0.3, 0.14, 0.5], [0.35, 0.075, 0], [0.41, 0.19, 0.6], [0.48, 0.265, 1], [0.55, 0.235, 0.5], [0.605, 0.115, 0], [0.67, 0.25, 0.6], [0.74, 0.315, 1], [0.81, 0.265, 0.5], [0.86, 0.15, 0], [0.91, 0.19, 0.7], [0.965, 0.14, 0.6], [1, 0.03, 0]]
  const edge = LOBES.map(([f, w, l]) => [w, f + 0.09 * l])
  const spines = [[0.15, 0.3, 0.15], [0.4, 0.55, 0.25], [0.62, 0.81, 0.3], [0.85, 0.955, 0.17]]
  const far = (x, y, [ax, ay], [bx, by]) => { const [dx, dy] = [bx - ax, by - ay]; const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)); return [Math.hypot(x - ax - dx * t, y - ay - dy * t), t] }
  const flesh = (u, v) => {
    const [x, f] = [Math.abs(u - 0.5) / 1.4, 1 - v]
    let rim = 1
    for (let i = 1; i < edge.length; i++) rim = Math.min(rim, far(x, f, edge[i - 1], edge[i])[0])
    const rib = step(lerp(0.024, 0.007, f), 0.002, x)
    let vein = 0
    let fold = 1
    for (const [f0, f1, w] of spines) {
      const [d, t] = far(x, f, [0, f0], [w, f1])
      vein = Math.max(vein, step(lerp(0.015, 0.005, t), 0.001, d))
      fold = Math.min(fold, d)
      for (const g of [0.36, 0.6, 0.8]) for (const e of [-0.09, 0.05]) { const o = [w * g, lerp(f0, f1, g)]; const [q, k] = far(x, f, o, [o[0] + 0.05, o[1] + e + 0.02]); vein = Math.max(vein, 0.5 * step(lerp(0.006, 0.002, k), 0.0005, q)) }
    }
    const up = Math.max(rib, 0.8 * vein)
    return { h: 0.62 * up + 0.42 * step(0.022, 0.004, rim) + 0.5 * step(0.0, 0.09, Math.min(fold, x)) * step(0, 0.06, rim) + 0.08 * fbm(u, v, 30, 30, 3, 5), up, rim }
  }
  await make("tpl-leaf", 512, 512, (u, v) => {
    const { up, rim } = flesh(u, v)
    let c = mix([198, 203, 203], [226, 227, 223], fbm(u, v, 5, 5, 4, 5))
    c = mix(c, [150, 158, 162], 0.7 * step(0.0, 0.5, up) * step(1, 0.5, up))
    return mix(c, [244, 244, 240], Math.max(0.8 * step(0.5, 0.9, up), 0.9 * step(0.02, 0.006, rim)))
  }, 88)
  await relief("tpl-leaf-normal", 512, 512, heights(512, 512, (u, v) => flesh(u, v).h), 9, 90)
}

// Gold leaf on the vault: laid in little squares that lap one another, brushed down, split in fine cracks and rubbed through
// to the red clay under it and the blue beside. It lies 1.6 metres either way.
if (want("gilt")) await make("tpl-gilt", 1024, 1024, (u, v) => {
  const n = 18
  const [x, y] = [u * n + 0.3 * (fbm(u, v, 9, 9, 2, 3) - 0.5), v * n + 0.3 * (fbm(u, v, 9, 9, 2, 9) - 0.5)]
  const [i, j] = [wrap(Math.floor(x), n), wrap(Math.floor(y), n)]
  const [a, b] = [x - Math.floor(x), y - Math.floor(y)]
  const brush = fbm(u, v, 120, 26, 3, 41)
  let c = mix([176, 126, 54], [236, 192, 108], 0.36 * hash(i + 3, j) + 0.64 * brush)
  // Where two squares lap it is laid double, and shines.
  c = mix(c, [250, 220, 150], 0.4 * step(0.1, 0.02, Math.min(a, b)))
  c = mix(c, [112, 72, 34], 0.45 * step(0.03, 0.0, Math.min(1 - a, 1 - b)))
  c = c.map((q) => q * (1 - 0.4 * step(0.05, 0.01, crack(u, v, 38, 38, 5)) * step(0.45, 0.6, fbm(u, v, 6, 6, 3, 13))))
  const rub = 0.6 * fbm(u, v, 9, 9, 6, 61) + 0.4 * fbm(u, v, 70, 30, 3, 67)
  c = mix(c, [128, 66, 40], step(0.575, 0.592, rub))
  return mix(c, [44, 76, 100], step(0.606, 0.618, rub))
}, 84)

// The ground of the painted vault: lapis laid on wet lime in washes, a day's work to a patch, crazed and flaking, with the
// smoke of ages on it. The gold is not here but laid over it. It lies 12 metres either way.
if (want("sky")) await make("tpl-sky", 2048, 2048, (u, v) => {
  const [w1, w2] = [fbm(u, v, 5, 5, 4, 11), fbm(u, v, 7, 7, 4, 23)]
  const wash = fbm(u + 0.12 * (w1 - 0.5), v + 0.12 * (w2 - 0.5), 6, 6, 4, 5)
  // Laid on in coats, each with an edge where the brush was lifted.
  const coats = [0.38, 0.47, 0.56, 0.65].reduce((t, e, k) => t + 0.25 * step(e - 0.008, e + 0.03, wash + 0.03 * (fbm(u, v, 34, 34, 3, 71 + k) - 0.5)), 0)
  const brush = fbm(u + 0.02 * w1, v + 0.02 * w2, 90, 26, 3, 41)
  let c = mix([20, 40, 66], [38, 84, 112], 0.75 * coats + 0.25 * wash)
  c = mix(c, [30, 78, 88], 0.55 * step(0.48, 0.66, w2))
  c = c.map((q) => q * (0.78 + 0.44 * brush))
  // One day's plaster meets the next in a soft seam.
  c = c.map((q) => q * (1 - 0.3 * step(0.05, 0.01, crack(u + 0.04 * w1, v + 0.04 * w2, 5, 4, 77))))
  // Lime shows through where it has been rubbed, and in a few places the paint is gone altogether.
  const ragged = 0.034 * (fbm(u, v, 120, 120, 4, 63) - 0.5)
  const gone = (a, b) => fbm(a, b, 14, 14, 6, 61)
  const lost = gone(u, v) + ragged
  c = mix(c, [126, 140, 140], 0.4 * step(0.52, 0.72, lost) * step(0.4, 0.62, fbm(u, v, 110, 110, 3, 7)))
  // Round each place it has gone there is a scatter of smaller flakes, and the coat has a thickness that throws a shadow.
  const flake = step(0.6, 0.69, lost) * step(0.655, 0.665, fbm(u, v, 58, 58, 4, 67))
  const bare = Math.max(step(0.705, 0.709, lost), flake)
  const lip = Math.max(-1, Math.min(1, (gone(u + 0.0011, v - 0.0016) + ragged - lost) * 55)) * near(lost, 0.71, 0.014)
  c = mix(c, mix([88, 92, 88], [150, 146, 130], fbm(u, v, 40, 40, 5, 7)), bare)
  c = c.map((q) => q * (1 - 0.45 * near(lost, 0.705, 0.004)) * (1 + 0.5 * lip))
  // Crazing, in some parts and not in others, and long settlement cracks.
  const fine = crack(u + 0.008 * w1, v + 0.008 * w2, 46, 46, 5)
  c = c.map((q) => q * (1 - 0.42 * step(0.05, 0.01, fine) * step(0.46, 0.6, w1)))
  const long = Math.abs(fbm(u + 0.1 * w2, v + 0.1 * w1, 4, 4, 6, 131) - 0.5)
  c = c.map((q) => q * (1 - 0.6 * step(0.0035, 0.0008, long)))
  return c.map((q) => q * lerp(0.6, 1.08, step(0.32, 0.58, fbm(u, v, 7, 7, 5, 97))))
}, 84)

// Alabaster with the light coming through it, in lozenges leaded edge to edge: each cut from its own part of the block,
// banded like agate, veined, and dimmer toward its lead. It lies four metres either way.
if (want("alabaster")) await make("tpl-alabaster", 2048, 2048, (u, v) => {
  const [across, down] = [8, 5]
  const [p, q] = [u * across + v * down, u * across - v * down]
  const [i, j] = [Math.floor(p), Math.floor(q)]
  // The same lozenge has the same name wherever the picture comes round again.
  const [m, n] = [wrap(i + j, across * 2), wrap(i - j, down * 2)]
  const [k1, k2, k3] = [hash(m + 5, n), hash(m, n + 9), hash(m + 21, n + 4)]
  const [a, b] = [u + k1 * 0.7, v + k2 * 0.7]
  const [w1, w2] = [fbm(a, b, 5, 5, 4, 3), fbm(a, b, 5, 5, 4, 19)]
  const t = k3 * Math.PI
  const lie = (a * Math.cos(t) + b * Math.sin(t)) * 13 + 5.4 * (w1 - 0.5) + 1.5 * (w2 - 0.5)
  // Broad bands with a hair of dark between them, as agate has.
  const band = 0.5 + 0.5 * Math.sin(lie * Math.PI * 2) * lerp(0.35, 1, w2)
  const hair = step(0.09, 0.02, Math.abs(Math.sin(lie * Math.PI * 4 + 1.7 * w2)))
  const milk = fbm(a + 0.12 * w1, b + 0.12 * w2, 14, 14, 6, 31)
  let c = mix([142, 168, 172], [238, 244, 239], step(0.2, 0.85, milk * 0.62 + band * 0.38))
  // A few of them are honey, and a few the green of deep water.
  c = mix(c, [236, 206, 150], 0.6 * step(0.7, 0.86, k1) * step(0.1, 0.8, band))
  c = mix(c, [112, 156, 158], 0.55 * step(0.68, 0.86, k3) * step(0.9, 0.2, band))
  c = mix(c, [104, 124, 126], 0.42 * hair * w2)
  const vein = Math.abs(fbm(a + 0.2 * w1, b + 0.2 * w2, 7, 7, 5, 47) - 0.5)
  c = mix(c, [84, 92, 88], 0.6 * step(0.011, 0.003, vein) * step(0.38, 0.55, w2))
  c = mix(c, [150, 134, 100], 0.4 * step(0.03, 0.004, vein))
  const [x, y] = [p - i, q - j]
  // Metres to the nearest edge of the lozenge.
  const edge = Math.min(x, 1 - x, y, 1 - y) / (Math.hypot(across, down) / 4) + 0.003 * (fbm(u, v, 60, 60, 2, 5) - 0.5)
  c = c.map((g) => g * (0.7 + 0.38 * k2) * lerp(0.66, 1, step(0, 0.07, edge)) * (0.93 + 0.14 * fbm(a, b, 90, 90, 2, 67)))
  return mix(c, mix([14, 17, 19], [64, 70, 73], step(0.011, 0.001, edge)), step(0.015, 0.012, edge))
}, 86)

// Three cords plaited without end between two rolls, with a pellet in every gap. White is high, and it wraps lengthways.
if (want("knot")) {
  const [W, H] = [2048 / draft, 512 / draft]
  const tall = new Float32Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = [x / W, y / H]
    let h = 0.12 + 0.05 * fbm(u, v, 40, 10, 3, 3)
    const V = (v - 0.5) * 2
    for (const e of [-0.86, 0.86]) h = Math.max(h, 0.62 * Math.sqrt(Math.max(0, 1 - ((V - e) / 0.1) ** 2)))
    const T = u * Math.PI * 2 * 4
    for (let k = 0; k < 3; k++) {
      const a = T + (k * Math.PI * 2) / 3
      const [mid, slope] = [0.44 * Math.sin(a), (0.44 * Math.cos(a) * Math.PI * 2 * 4 * H) / W / 2]
      const d = Math.abs(V - mid) / Math.hypot(1, slope)
      const t = d / 0.165
      if (t < 1) h = Math.max(h, (0.7 + 0.24 * Math.sin(2 * a + 0.5)) * (0.72 + 0.28 * Math.sqrt(1 - t * t)) - 0.16 * near(t, 0, 0.16) - 0.14 * near(t, 0.62, 0.1))
    }
    for (let i = 0; i < 24; i++) { const c = (i + 0.5) / 24; const m = Math.max(...[0, 1, 2].map((k) => 0.44 * Math.sin(c * Math.PI * 8 + (k * Math.PI * 2) / 3))); for (const e of [1, -1]) { const d = Math.hypot((u - c) * 8, V - e * Math.min(0.66, m + 0.3)); if (i % 2 === (e > 0 ? 0 : 1)) h = Math.max(h, 0.5 * Math.sqrt(Math.max(0, 1 - (d / 0.07) ** 2))) } }
    // Knocked and worn.
    h *= 1 - 0.5 * step(0.7, 0.8, fbm(u, v, 14, 4, 4, 29))
    tall[y * W + x] = h
  }
  const at = (x, y) => tall[Math.min(H - 1, Math.max(0, y)) * W + wrap(x, W)]
    await make("tpl-knot", 2048, 512, (u, v, x, y) => { let open = 0; for (const q of [8, 18, 32].map((n) => Math.max(1, Math.round(n / draft)))) for (const [a, b] of [[q, 0], [-q, 0], [0, q], [0, -q]]) open += Math.max(0, at(x + a, y + b) - at(x, y)); const k = Math.exp(-open * 0.42) * (0.55 + 0.6 * at(x, y)); const pale = 206 + 40 * fbm(u, v, 12, 3, 4, 5); return [0, 1, 2].map((i) => pale * lerp([0.2, 0.25, 0.29][i], 1, clamp(k))) })
  await make("tpl-knot-normal", 2048, 512, (u, v, x, y) => { const [dx, dy] = [((at(x + 1, y) - at(x - 1, y)) * 14) / draft, ((at(x, y + 1) - at(x, y - 1)) * 14) / draft]; const l = Math.hypot(dx, dy, 1); return [(-dx / l) * 127.5 + 127.5, (dy / l) * 127.5 + 127.5, (1 / l) * 127.5 + 127.5] }, 94)
}

// The temple's own signs: bows, eyes, branches and waves strung on staves. None of them belongs to any alphabet. Each is a list
// of strokes, a sign's own height tall. They are cut with a chisel and run with silver: a bright floor between two sloping walls.
const TAU = Math.PI * 2
const arc = (x, h, R, a, b, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = lerp(a, b, i / n) * TAU; return [x + Math.cos(t) * R, h + Math.sin(t) * R] })
const ringed = (x, h, R) => arc(x, h, R, 0, 1, 28)
const RUNES = [
  // A bough with its leaves, under a moon.
  [[[0, 0], [0, 0.62]], [[-0.27, 0.42], [-0.12, 0.2], [0, 0.12]], [[0.27, 0.42], [0.12, 0.2], [0, 0.12]], [[-0.22, 0.66], [-0.1, 0.48], [0, 0.4]], [[0.22, 0.66], [0.1, 0.48], [0, 0.4]], ringed(0, 0.86, 0.14)],
  // An eye on a barbed staff.
  [arc(0, 0.46, 0.36, 0.13, 0.37), arc(0, 0.96, 0.36, 0.63, 0.87), ringed(0, 0.71, 0.085), [[0, 0.56], [0, 0]], [[-0.16, 0.12], [0, 0.26], [0.16, 0.12]]],
  // Three waves between two stars.
  [[[-0.28, 0.34], [-0.14, 0.44], [0, 0.34], [0.14, 0.24], [0.28, 0.34]], [[-0.28, 0.54], [-0.14, 0.64], [0, 0.54], [0.14, 0.44], [0.28, 0.54]], [[-0.28, 0.74], [-0.14, 0.84], [0, 0.74], [0.14, 0.64], [0.28, 0.74]], ringed(0, 0.96, 0.05), ringed(0, 0.1, 0.05)],
  // A stone in a stone, rooted.
  [[[0, 1], [0.24, 0.68], [0, 0.36], [-0.24, 0.68], [0, 1]], [[0, 0.82], [0.11, 0.68], [0, 0.54], [-0.11, 0.68], [0, 0.82]], [[0, 0.36], [0, 0.12]], [[-0.24, 0], [0, 0.18], [0.24, 0]]],
  // A coil with four seeds about it.
  [Array.from({ length: 49 }, (_, i) => { const t = i / 48; const a = t * TAU * 2 + 0.6; const l = lerp(0.27, 0.05, t); return [Math.cos(a) * l, 0.5 + Math.sin(a) * l] }), ringed(-0.24, 0.9, 0.05), ringed(0.24, 0.9, 0.05), ringed(-0.24, 0.1, 0.05), ringed(0.24, 0.1, 0.05)],
  // Two bows back to back, a seed between.
  [arc(-0.4, 0.5, 0.42, -0.16, 0.16), arc(0.4, 0.5, 0.42, 0.34, 0.66), ringed(0, 0.86, 0.075), ringed(0, 0.14, 0.075), [[-0.12, 0.5], [0.12, 0.5]]],
  // The sun on its stalk.
  [ringed(0, 0.7, 0.13), ...[0, 1, 2, 3, 4, 5, 6].map((i) => { const a = (i / 7) * TAU + TAU / 4; return [[Math.cos(a) * 0.19, 0.7 + Math.sin(a) * 0.19], [Math.cos(a) * 0.3, 0.7 + Math.sin(a) * 0.3]] }), [[0, 0.34], [0, 0.04]], arc(0, 0.2, 0.2, 0.58, 0.92)],
  // A cup of three seeds.
  [arc(0, 0.76, 0.28, 0.52, 0.98), ringed(-0.13, 0.86, 0.05), ringed(0.13, 0.86, 0.05), ringed(0, 0.96, 0.05), [[0, 0.48], [0, 0]], arc(0, 0.06, 0.2, 0.1, 0.4)],
  // A gate with a flame in it.
  [arc(0, 0.62, 0.27, 0, 0.5), [[-0.27, 0.62], [-0.27, 0.1], [-0.16, 0]], [[0.27, 0.62], [0.27, 0.1], [0.16, 0]], [[0, 0.68], [0.1, 0.44], [0, 0.22], [-0.1, 0.44], [0, 0.68]]],
  // Antlers.
  [[[0, 0], [0, 0.4]], arc(-0.22, 0.42, 0.22, 0.5, 1), arc(0.22, 0.42, 0.22, 0.5, 1), [[-0.44, 0.42], [-0.34, 0.78]], [[0.44, 0.42], [0.34, 0.78]], [[-0.22, 0.2], [-0.16, 0.62]], [[0.22, 0.2], [0.16, 0.62]], ringed(0, 0.88, 0.09)].map((l) => l.map(([x, h]) => [x * 0.75, h])),
  // A knot of three rings.
  [ringed(-0.13, 0.42, 0.16), ringed(0.13, 0.42, 0.16), ringed(0, 0.66, 0.16), [[0, 0.26], [0, 0]], [[-0.14, 0.06], [0.14, 0.06]], [[0, 0.84], [0, 1]]],
  // Ladder of thorns.
  [[[-0.08, 0], [0.08, 0.34], [-0.08, 0.66], [0.08, 1]], [[-0.26, 0.24], [0.02, 0.22]], [[-0.02, 0.5], [0.26, 0.5]], [[-0.26, 0.78], [0, 0.8]], ringed(0.2, 0.2, 0.05), ringed(-0.2, 0.52, 0.05)],
]
// Red is how much of the spot is silver, green how much of it is cut, blue how bright the cut is there, weighed by the cut. The
// templeRune finish turns them into metal, light and shade. Four signs across and three down, over a plain line for the rings.
if (want("runes")) {
  const [W, H, HALF] = [1024, 1280, 0.045]
  const pack = (x) => 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)
  const px = Buffer.alloc(W * H * 3)
  const strokes = RUNES.map((sign) => sign.map((pts) => { const long = [0]; for (let i = 1; i < pts.length; i++) long.push(long[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, long, whole: long.at(-1), ring: Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 1e-4 } }))
  // What is cut at a point `d` from the middle of a stroke `w` to a side, whose near wall leans the way `lean` points. `soft` is a pixel.
  const cutAt = (d, w, lean, worn, soft) => {
    const metal = step(0.86 * w + soft, 0.86 * w - soft, d)
    const whole = step(1.7 * w + soft, 1.7 * w - soft, d)
    const wall = lerp(0.1, 0.62, clamp(0.5 - 0.5 * lean[1] - 0.12 * lean[0]))
    const bright = lerp(0.55, 1.05, clamp(0.6 - 0.5 * lean[1] * Math.min(1, d / w))) * worn
    return [metal * bright, whole, Math.max(metal, whole) * lerp(wall, bright, metal)]
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const worn = 0.74 + 0.42 * fbm(x / W, y / H, 24, 30, 3, 91)
    const row = Math.floor(y / 320)
    let c = [0, 0, 0]
    // The line is 80 mm of stone across, with 21 mm of silver along the middle of it.
    if (row === 3) { const q = ((y + 0.5 - 960) / 320 - 0.5) * 0.08; c = cutAt(Math.abs(q), 0.0125, [0, -Math.sign(q) * 0.4], worn, 0.0003) }
    else {
      const [X, Y] = [((x + 0.5) % 256) / 256 - 0.5, 1.125 - (((y + 0.5) % 320) / 320) * 1.25]
      let best = [Infinity, 1, [0, 0]]
      for (const { pts, long, whole, ring } of strokes[row * 4 + Math.floor(x / 256)]) for (let i = 1; i < pts.length; i++) {
        const [[ax, ay], [bx, by]] = [pts[i - 1], pts[i]]
        const [ux, uy] = [bx - ax, by - ay]
        const t = clamp(((X - ax) * ux + (Y - ay) * uy) / (ux * ux + uy * uy || 1))
        const [dx, dy] = [X - ax - ux * t, Y - ay - uy * t]
        const d = Math.hypot(dx, dy)
        // Drawn to a point where the chisel went in and where it came out.
        const along = lerp(long[i - 1], long[i], t)
        const w = HALF * (ring ? 0.92 : lerp(0.5, 1, step(0, 0.1, Math.min(along, whole - along))))
        if (d / w < best[0] / best[1]) best = [d, w, [dx / (d || 1), dy / (d || 1)]]
      }
      c = cutAt(...best, worn, 0.0036)
    }
    for (let k = 0; k < 3; k++) px[(y * W + x) * 3 + k] = Math.min(255, Math.round(pack(clamp(c[k]))))
  }
  // Kept whole, since squeezing it would run the three into one another.
  const info = await sharp(px, { raw: { width: W, height: H, channels: 3 } }).resize(W / draft, H / draft).webp({ lossless: true, effort: 6 }).toFile(path.join(out, "tpl-runes.webp"))
  console.log("tpl-runes", `${info.width}x${info.height}`, info.size)
}
