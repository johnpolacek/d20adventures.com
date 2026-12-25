// The textures of Opus 5.6's Blackthorn mansion (public/stage/textures/bk-*): veined marble, damask, velvet, walnut, running
// mouldings, gilded carving, painted canvases and the ball's banners.
//
//   node scripts/stage-textures-blackthorn.mjs <folder> [only these: marble stucco night cloth wood mould gilt carving canvas ceiling banner smoke patina parquet runner carpet mahogany pane ball moon torn stars yew castle]
//
// The folder holds 1K Poly Haven maps (CC0) as <name>-diff.jpg and <name>-nor.jpg, ambientCG's 2K Marble007 and Marble020
// (CC0) as marble007.jpg and marble020.jpg, Marble009 (CC0) as marble009.jpg, and photographs from the Metropolitan
// Museum's Open Access collection (CC0) under the names used below. public/stage/textures/README.md credits each.
// Limewash, mouldings and banners are worked out here.
import path from "node:path"
import sharp from "sharp"

const OUT = "public/stage/textures"
const src = process.argv[2]
if (!src) throw new Error("Name the folder of source pictures")
const only = process.argv.slice(3)
const want = (name) => !only.length || only.includes(name)
const file = (name) => path.join(src, `${name}.jpg`)
const clamp = (v) => Math.min(255, Math.max(0, Math.round(v)))
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const mix = (a, b, t) => a + (b - a) * t
const save = async (name, px, W, H, quality = 86) => { const info = await sharp(px, { raw: { width: W, height: H, channels: 3 } }).webp({ quality }).toFile(`${OUT}/${name}.webp`); console.log(name, W, H, Math.round(info.size / 1000) + " kB") }
const rgb = (name, W, H, crop) => { const s = sharp(file(name), { limitInputPixels: false }); return (crop ? s.extract({ left: crop[0], top: crop[1], width: crop[2], height: crop[3] }) : s).resize(W, H, { fit: "fill" }).removeAlpha().toColourspace("srgb").raw().toBuffer() }

// ── Noise that closes on itself ──────────────────────────────────────────────
const hash = (x, y, s) => { const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h) }
const lump = (x, y, P, s) => {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  let [u, v] = [x - i, y - j]
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
  const at = (a, b) => hash(((a % P) + P) % P, ((b % P) + P) % P, s)
  return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v)
}
const cloud = (u, v, P, s, n = 5) => { let [t, k, q] = [0, 0.5, 0]; for (let i = 0; i < n; i++) { t += lump(u * P, v * P, P, s + i) * k; q += k; k *= 0.5; P *= 2 } return t / q }

function slope(high, W, H, k, wrapY = true) {
  const nm = Buffer.alloc(W * H * 3)
  const at = (x, y) => high[(wrapY ? (y + H) % H : Math.min(H - 1, Math.max(0, y))) * W + ((x + W) % W)]
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3
    const [dx, dy] = [(at(x + 1, y) - at(x - 1, y)) * k, (at(x, y + 1) - at(x, y - 1)) * k]
    const l = Math.hypot(dx, dy, 1)
    nm[i] = clamp((-dx / l) * 127 + 128); nm[i + 1] = clamp((dy / l) * 127 + 128); nm[i + 2] = clamp((1 / l) * 127 + 128)
  }
  return nm
}
async function soft(high, W, H, sigma) {
  const px = Buffer.alloc(W * H)
  for (let i = 0; i < px.length; i++) px[i] = clamp(high[i] * 255)
  const { data, info } = await sharp(px, { raw: { width: W, height: H, channels: 1 } }).blur(sigma).raw().toBuffer({ resolveWithObject: true })
  return Float32Array.from({ length: W * H }, (_, i) => data[i * info.channels] / 255)
}

// ── Marble ───────────────────────────────────────────────────────────────────
// Undyed: a cut piece carries its own colour, so most of the photograph's is taken out and its veins are drawn out.
// `bk-marble` is finely veined, for floors. `bk-breccia` is mottled and stained, for shafts and dark slabs.
if (want("marble")) {
  const N = 1536
  for (const [name, from, light, keep, contrast, broad] of [["bk-marble", "marble020", 196, 0.35, 2.1, 0.16], ["bk-breccia", "marble007", 160, 0.35, 0.8, 0.4]]) {
    const data = await rgb(from, N, N)
    const px = Buffer.alloc(N * N * 3)
    const mean = [0, 1, 2].map((k) => { let t = 0; for (let i = k; i < data.length; i += 3) t += data[i]; return t / (N * N) })
    const grey = (mean[0] + mean[1] + mean[2]) / 3
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 3
      const l = (data[i] + data[i + 1] + data[i + 2]) / 3 - grey
      // Broad clouds under the veins, so no two shafts are alike.
      const cloudy = 1 + (cloud(x / N, y / N, 3, 21, 4) - 0.5) * broad
      for (let k = 0; k < 3; k++) px[i + k] = clamp((light * mix(1, mean[k] / grey, keep) + l * contrast + (data[i + k] - mean[k] - l) * keep * contrast) * cloudy)
    }
    await save(name, px, N, N, 84)
  }
}
// Old limewash for vaults and spandrels: nearly even, so gilt and candlelight do the talking.
if (want("stucco")) {
  const N = 512
  const px = Buffer.alloc(N * N * 3)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const [u, v] = [x / N, y / N]
    const [wu, wv] = [u + (cloud(u, v, 4, 501) - 0.5) * 0.2, v + (cloud(u, v, 4, 511) - 0.5) * 0.2]
    const crack = Math.max(0, 1 - Math.abs(cloud(wu, wv, 4, 521) - 0.5) / 0.005) * step(0.56, 0.7, cloud(u, v, 3, 531))
    const g = (0.86 + (cloud(wu, wv, 3, 541) - 0.5) * 0.3 + (cloud(u * 1, v * 1, 40, 551, 3) - 0.5) * 0.09) * (1 - crack * 0.4) * 226
    const i = (y * N + x) * 3
    px[i] = clamp(g); px[i + 1] = clamp(g * 0.97); px[i + 2] = clamp(g * 0.92)
  }
  await save("bk-stucco", px, N, N, 86)
}
// The night in a tall window: a moon behind torn cloud over black cypresses.
if (want("night")) {
  const [W, H] = [512, 1024]
  const px = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = [x / W, y / H]
    const moon = Math.hypot((u - 0.62) * 0.5, v - 0.27)
    const drift = cloud(u * 0.7 + v * 0.12, v * 1.6 + cloud(u, v, 4, 601) * 0.12, 4, 611, 6)
    const torn = step(0.42, 0.7, drift)
    const sky = 0.1 + 0.16 * (1 - v) + 0.5 * Math.exp(-moon * 6.5) + torn * (0.14 + 0.5 * Math.exp(-moon * 5))
    const disc = step(0.052, 0.046, moon) * (1 - torn * 0.35)
    let [r, g, b] = [sky * 0.62 + disc, sky * 0.78 + disc * 0.98, sky * 1.06 + disc * 0.9]
    // Trees: tall spires and a dark hedge.
    let near = v - (0.86 + 0.03 * Math.sin(u * 9) + 0.03 * (cloud(u, v, 24, 621, 3) - 0.5))
    for (const [at, wide, top] of [[0.13, 0.07, 0.5], [0.33, 0.05, 0.66], [0.86, 0.085, 0.43], [0.6, 0.04, 0.72]]) { const f = Math.max(0, (v - top) / (0.95 - top)); near = Math.max(near, (wide * f ** 0.55 * (0.82 + 0.4 * cloud(u, v, 40, 631, 3)) - Math.abs(u - at)) * (v > top ? 1 : 0)) }
    const tree = step(0, 0.012, near)
    ;[r, g, b] = [mix(r, 0.018 + sky * 0.05, tree), mix(g, 0.026 + sky * 0.06, tree), mix(b, 0.04 + sky * 0.08, tree)]
    // Old glass: each pane a little different, and streaked.
    const pane = 0.9 + 0.2 * hash(Math.floor(u * 4), Math.floor(v * 12), 7) + 0.06 * (cloud(u, v * 0.3, 30, 641, 2) - 0.5)
    const i = (y * W + x) * 3
    px[i] = clamp(255 * Math.min(1, r * pane) ** 0.8); px[i + 1] = clamp(255 * Math.min(1, g * pane) ** 0.8); px[i + 2] = clamp(255 * Math.min(1, b * pane) ** 0.8)
  }
  await save("bk-night", px, W, H, 86)
}

// ── Cloth and wood ───────────────────────────────────────────────────────────
// Dyed by their vertices, so the photographs lose their own colour.
async function undyed(name, as, { gain, base, N = 1024, warm = [1, 1, 1], quality = 84 }) {
  const c = await rgb(`${name}-diff`, N, N)
  const luma = Float32Array.from({ length: N * N }, (_, i) => c[i * 3] * 0.3 + c[i * 3 + 1] * 0.59 + c[i * 3 + 2] * 0.11)
  const mean = luma.reduce((a, b) => a + b, 0) / luma.length
  const px = Buffer.alloc(N * N * 3)
  for (let i = 0; i < N * N; i++) for (let k = 0; k < 3; k++) px[i * 3 + k] = clamp(base * Math.max(0.05, 1 + (luma[i] / mean - 1) * gain) * warm[k])
  await save(`bk-${as}`, px, N, N, quality)
  await save(`bk-${as}-normal`, await rgb(`${name}-nor`, N, N), N, N, 84)
}
if (want("cloth")) {
  await undyed("floral_jacquard", "damask", { gain: 1.9, base: 178 })
  await undyed("velour_velvet", "velvet", { gain: 1.5, base: 205, N: 512 })
}
if (want("wood")) await undyed("dark_wood", "walnut", { gain: 0.8, base: 176, warm: [1.12, 0.97, 0.8] })

// ── Running mouldings ────────────────────────────────────────────────────────
// Eight rows, each a carved moulding 16 times as long as it is high, closing on itself: plain, bead and reel, egg and dart,
// waterleaf, guilloche, laurel, gadroon, and a rinceau cast in bronze. Undyed, so one picture is gilt, stone or plaster.
export const ROWS = ["plain", "bead", "egg", "leaf", "guilloche", "laurel", "gadroon", "vine"]
const gilded = async (name, tone, high, W, H, k, gilt, wrapY) => {
  // Worn: bright where it is handled, brown in the angles, and the red ground showing on a few edges.
  const wide = await soft(high, W, H, 5)
  const px = Buffer.alloc(W * H * 3)
  const arm = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x
    const hollow = step(0.02, 0.2, wide[i] - high[i])
    const proud = step(0, 0.16, high[i] - wide[i])
    const grime = cloud(x / W, y / H, 8, 301, 5)
    const rub = step(0.6, 0.78, cloud(x / W, y / H, 22, 321, 4)) * proud
    const [c, gold] = tone(i, x, y)
    const g = gilt ? gold : 1
    const lit = (0.74 + 0.3 * proud + 0.24 * (grime - 0.5)) * (1 - 0.7 * hollow)
    for (let q = 0; q < 3; q++) px[i * 3 + q] = clamp(c[q] * lit * mix(1, [0.92, 0.62, 0.5][q], rub * 0.5 * g))
    arm[i * 3] = clamp(255 * (1 - 0.75 * hollow))
    arm[i * 3 + 1] = clamp(255 * mix(0.6, 0.34 + 0.3 * (1 - proud) * 0.5 + 0.34 * hollow + 0.2 * (grime - 0.4), g))
    arm[i * 3 + 2] = clamp(255 * g * (1 - 0.7 * hollow) * (1 - rub * 0.6))
  }
  await save(name, px, W, H, 86)
  await save(`${name}-normal`, slope(await soft(high, W, H, 0.7), W, H, k, wrapY), W, H, 88)
  await save(`${name}-arm`, arm, W, H, 82)
}
if (want("mould")) {
  const [W, R] = [2048, 128]
  const H = R * 8
  const high = new Float32Array(W * H)
  const dome = (x, y, rx, ry) => Math.sqrt(Math.max(0, 1 - (x / rx) ** 2 - (y / ry) ** 2))
  const vine = await rgb("190376", W / 2, R, [735, 1775, 2470, 165])
  const row = {
    plain: () => 0.55,
    // Three reels between two olives.
    bead: (u, v) => { const x = (u * 16) % 1; const y = v - 0.5; return Math.max(0.08, 0.92 * dome(x - 0.34, y, 0.33, 0.42), 0.6 * dome(x - 0.76, y, 0.055, 0.4), 0.75 * dome(x - 0.86, y, 0.05, 0.46), 0.6 * dome(x - 0.96, y, 0.055, 0.4)) },
    egg: (u, v) => {
      const x = ((u * 16) % 1) - 0.5
      const y = v - 0.46
      const egg = 0.98 * dome(x, y, 0.23 * (1 + (y - 0.1) * -0.7), 0.4)
      const q = Math.hypot(x / 0.35, (v - 0.4) / 0.56)
      const shell = v < 0.95 ? 0.72 * Math.max(0, 1 - Math.abs(q - 0.94) / 0.14) ** 0.6 : 0
      const dart = Math.abs(x) > 0.38 ? 0.8 * Math.max(0, 1 - (0.5 - Math.abs(x)) / (0.02 + 0.09 * (1 - v))) ** 0.7 : 0
      return Math.max(0.06, egg, shell, dart, v < 0.07 || v > 0.94 ? 0.62 : 0)
    },
    // Broad leaves with a raised rib, a narrow one behind each pair.
    leaf: (u, v) => {
      const one = (x, w, top) => { const y = v / top; if (y > 1) return 0; const half = w * Math.sin(Math.PI * Math.min(1, 0.16 + y * 0.84)) ** 0.75; const q = Math.abs(x) / Math.max(0.001, half); if (q > 1) return 0; return 0.35 + 0.55 * Math.sqrt(1 - q * q) * (0.75 + 0.25 * Math.cos(q * 15 + y * 5)) + (q < 0.09 ? 0.12 : 0) }
      const x = ((u * 16) % 1) - 0.5
      const back = Math.abs(x) > 0.25 ? 0.62 * one(x - Math.sign(x) * 0.5, 0.2, 0.8) : 0
      return Math.max(0.08, back, one(x, 0.42, 0.98))
    },
    guilloche: (u, v) => {
      const a = u * 8 * Math.PI * 2
      const strand = (s) => { const y = v - 0.5 - s * Math.sin(a) * 0.3; const q = Math.abs(y) / (0.12 * Math.hypot(1, Math.cos(a) * 0.62)); return q < 1 ? 0.5 + 0.35 * Math.sqrt(1 - q * q) * (Math.abs(q - 0.5) < 0.1 ? 0.7 : 1) + s * Math.cos(a) * 0.1 : 0 }
      const x = ((u * 16 + 0.5) % 1) - 0.5
      return Math.max(0.1, strand(1), strand(-1), 0.85 * dome(x, v - 0.5, 0.13, 0.11), v < 0.06 || v > 0.94 ? 0.6 : 0)
    },
    // Bay leaves bound in a roll, three across.
    laurel: (u, v) => {
      const y = (v - 0.5) * 2
      const roll = Math.sqrt(Math.max(0, 1 - y * y))
      let best = 0.1
      for (const [s, shift] of [[0, 0], [-0.62, 0.5], [0.62, 0.5]]) for (const d of [0, 1]) {
        const x = ((u * 20 + shift) % 1) + d - 0.5
        const w = 0.42 * Math.sin(Math.PI * Math.min(1, Math.max(0, (x + 0.5) / 1.35))) ** 0.8
        const q = Math.abs(y - s) / Math.max(0.01, w)
        if (q < 1 && x > -0.5 && x < 0.85) best = Math.max(best, (0.3 + 0.62 * Math.sqrt(1 - q * q) - (q < 0.1 ? 0.14 : 0)) * (0.45 + 0.55 * roll) - x * 0.12)
      }
      const tie = Math.abs((((u * 4) % 1) - 0.5) * 32)
      return tie < 0.9 ? 0.95 * roll : best
    },
    gadroon: (u, v) => { const x = (((u * 16 + v * 0.35) % 1) - 0.5) * 2; return 0.12 + 0.8 * Math.sqrt(Math.max(0, 1 - (x / 0.9) ** 2)) * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.95)) ** 0.5 },
    vine: (u, v, x, y) => { const m = x < W / 2 ? x : W - 1 - x; const i = (y * (W / 2) + m) * 3; return Math.min(1, Math.max(0, (vine[i] - 60) / 170)) },
  }
  ROWS.forEach((name, r) => { for (let y = 0; y < R; y++) for (let x = 0; x < W; x++) high[(r * R + y) * W + x] = row[name](x / W, y / (R - 1), x, y) })
  await gilded("bk-mould", () => [[236, 228, 212], 1], high, W, H, 7, true, false)
}
// The same mouldings under gold leaf: umber in the angles, old gold on the faces, pale where it is handled.
if (want("gilt")) {
  const { data, info } = await sharp(`${OUT}/bk-mould.webp`).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const LEAF = [[0, [34, 20, 8]], [0.35, [104, 64, 22]], [0.62, [188, 128, 48]], [0.84, [230, 174, 82]], [1, [252, 216, 140]]]
  const px = Buffer.alloc(data.length)
  for (let i = 0; i < data.length; i += 3) {
    const t = Math.min(1, (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / 232)
    let k = 0
    while (k < LEAF.length - 2 && t > LEAF[k + 1][0]) k++
    const f = (t - LEAF[k][0]) / (LEAF[k + 1][0] - LEAF[k][0])
    // Where the leaf has rubbed through, the red ground under it.
    const red = Math.min(1, Math.max(0, data[i] / Math.max(1, data[i + 2]) - 1.16) * 4)
    for (let q = 0; q < 3; q++) px[i + q] = clamp(mix(LEAF[k][1][q], LEAF[k + 1][1][q], f) * mix(1, [0.86, 0.6, 0.5][q], red))
  }
  await save("bk-gilt", px, info.width, info.height, 88)
}

// ── Carving ──────────────────────────────────────────────────────────────────
// Panels from real rooms. What is carved is told from its ground by how busy the photograph is there, and gilded. The
// ground is stained walnut or black lacquer.
export const CARVED = {
  trophy: [0, 0, 460, 1536], music: [460, 0, 460, 1536], strip: [920, 0, 243, 1536], rinceau: [1163, 0, 885, 335], urn: [1163, 335, 420, 862], sun: [1583, 335, 465, 465], rose: [1583, 800, 465, 465], capital: [1163, 1197, 420, 339],
  frieze: [0, 1536, 2048, 512],
}
if (want("carving")) {
  const [W, H] = [2048, 2048]
  const high = new Float32Array(W * H)
  const colour = new Float32Array(W * H * 3)
  const gold = new Float32Array(W * H)
  const lay = async (key, name, crop, { ground, busy = [0.035, 0.09], mirror = false, light = 1 }) => {
    const [ox, oy, w, h] = CARVED[key]
    const cw = mirror ? w / 2 : w
    const px = await rgb(name, cw, h, crop)
    const luma = Float32Array.from({ length: cw * h }, (_, i) => (px[i * 3] * 0.35 + px[i * 3 + 1] * 0.5 + px[i * 3 + 2] * 0.15) / 255)
    const wide = await soft(luma, cw, h, 42)
    const near = await soft(luma, cw, h, 5)
    // The light across the photograph taken out.
    const flat = luma.map((v, i) => Math.min(1, Math.max(0, 0.5 + (v / Math.max(0.05, wide[i]) - 1) * 0.55)))
    const stir = await soft(luma.map((v, i) => Math.min(1, Math.abs(v - near[i]) / Math.max(0.08, wide[i]))), cw, h, 6)
    const lumped = await soft(stir.map((v) => step(busy[0], busy[1], v)), cw, h, 3)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const m = mirror && x >= cw ? w - 1 - x : x
      const i = y * cw + m
      const o = (oy + y) * W + ox + x
      const carved = step(0.35, 0.7, lumped[i])
      high[o] = flat[i] * 0.62 + lumped[i] * 0.3
      // Gold leaf caught only on what stands up, so the carver's shadows stay brown.
      const g = carved * step(0.3, 0.46, flat[i])
      gold[o] = g
      const k = (0.45 + flat[i] * 1.1) * light
      const leaf = [238, 178, 84]
      for (let q = 0; q < 3; q++) colour[o * 3 + q] = mix(ground[q], leaf[q], g) * k
    }
  }
  const [WALNUT, LACQUER] = [[74, 42, 25], [26, 21, 19]]
  await lay("trophy", "189431", [78, 80, 2380, 7850], { ground: WALNUT, busy: [0.06, 0.13] })
  await lay("music", "238927", [1462, 150, 1105, 3700], { ground: WALNUT, busy: [0.045, 0.1] })
  await lay("strip", "189314", [386, 135, 268, 1700], { ground: WALNUT, busy: [0.045, 0.1] })
  await lay("rinceau", "189505", [635, 640, 2770, 1045], { ground: LACQUER })
  await lay("urn", "189448", [262, 170, 770, 1580], { ground: WALNUT, busy: [0.04, 0.09] })
  await lay("sun", "190376", [1690, 1126, 296, 252], { ground: LACQUER })
  await lay("rose", "190376", [168, 1780, 362, 356], { ground: LACQUER, busy: [0.03, 0.07] })
  await lay("capital", "189378", [120, 130, 660, 530], { ground: LACQUER })
  await lay("frieze", "188956", [75, 60, 1700, 700], { ground: LACQUER, mirror: true, light: 1.1 })
  await gilded("bk-carving", (i) => [[colour[i * 3], colour[i * 3 + 1], colour[i * 3 + 2]], gold[i]], high, W, H, 5, true, false)
}

// ── Canvases ─────────────────────────────────────────────────────────────────
// Old varnish: warm, darker, and no true white.
const varnish = (px, k = 1) => { for (let i = 0; i < px.length; i += 3) { const l = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255; const f = k * (0.72 + 0.28 * l); px[i] = clamp(mix(l * 255, px[i], 0.94) * f * 1.04); px[i + 1] = clamp(mix(l * 255, px[i + 1], 0.92) * f * 0.92); px[i + 2] = clamp(mix(l * 255, px[i + 2], 0.88) * f * 0.7) } return px }
export const CANVAS = {
  cave: [0, 0, 409, 860], pool: [409, 0, 409, 860], marius: [818, 0, 409, 860], vercellae: [1227, 0, 409, 860], carthage: [1636, 0, 412, 860],
  trojan: [0, 860, 682, 460], deer: [682, 860, 682, 460], wolf: [1364, 860, 684, 460],
  sun: [0, 1320, 600, 728], court: [600, 1320, 600, 728], harbour: [1200, 1320, 848, 728],
}
if (want("canvas")) {
  const N = 2048
  const all = Buffer.alloc(N * N * 3)
  // left, top, width, height within each photograph, clear of its frame, its shaped top and any lettering.
  const crop = { cave: [40, 40, 817, 1718], pool: [130, 60, 870, 1829], marius: [330, 780, 1300, 2733], vercellae: [900, 330, 1480, 3112], carthage: [860, 190, 700, 1472], trojan: [120, 120, 3680, 2482], deer: [160, 160, 3680, 2440], wolf: [120, 120, 3700, 2430], sun: [40, 60, 2960, 3590], court: [40, 60, 2960, 3590], harbour: [1500, 220, 2250, 1932] }
  const from = { cave: "cave", pool: "pool", marius: "marius", vercellae: "vercellae", carthage: "carthage", trojan: "trojan", deer: "deer", wolf: "wolf", sun: "ovala", court: "ovalb", harbour: "trojan" }
  for (const [key, [ox, oy, w, h]] of Object.entries(CANVAS)) {
    const px = varnish(await rgb(from[key], w, h, crop[key]), key === "deer" ? 1.7 : 1)
    for (let y = 0; y < h; y++) px.copy(all, ((oy + y) * N + ox) * 3, y * w * 3, (y + 1) * w * 3)
  }
  await save("bk-canvas", all, N, N, 84)
}
if (want("ceiling")) await save("bk-ceiling", varnish(await rgb("ceiling", 1536, 2048, [30, 30, 2936, 3913])), 1536, 2048, 84)

// ── Banners ──────────────────────────────────────────────────────────────────
// Asteria's gold eagle before a sunburst on navy, and House Blackthorn's crowned briar on black. No lettering.
if (want("banner")) {
  const [W, H] = [1024, 1024]
  const o = []
  const GOLD = "#d9a441"
  const ray = (cx, cy, a, r0, r1, w, fill) => { const p = (r, b) => `${(cx + Math.cos(b) * r).toFixed(1)} ${(cy + Math.sin(b) * r).toFixed(1)}`; return `<path d="M${p(r0, a - w)}L${p(r1, a)}L${p(r0, a + w)}Z" fill="${fill}"/>` }
  const frame = (x, ground, edge) => `<rect x="${x}" width="512" height="1024" fill="${ground}"/><rect x="${x + 22}" y="22" width="468" height="980" fill="none" stroke="${edge}" stroke-width="9"/><rect x="${x + 40}" y="40" width="432" height="944" fill="none" stroke="${edge}" stroke-width="3"/>`
  const vine = (x, colour) => { let s = ""; for (let i = 0; i < 24; i++) for (const e of [x + 31, x + 481]) s += `<circle cx="${e}" cy="${44 + i * 40.6}" r="4.5" fill="${colour}"/>`; return s }
  o.push(frame(0, "#14204a", GOLD), vine(0, "#f0cf7c"))
  const [cx, cy] = [256, 430]
  for (let i = 0; i < 32; i++) o.push(ray(cx, cy, (i / 32) * Math.PI * 2, 96, i % 2 ? 176 : 206, 0.055, i % 2 ? "#b9822f" : GOLD))
  o.push(`<circle cx="${cx}" cy="${cy}" r="112" fill="#14204a"/><circle cx="${cx}" cy="${cy}" r="104" fill="none" stroke="${GOLD}" stroke-width="6"/>`)
  // The eagle, wings raised: ranks of feathers either side of a body, a hooked head turned, a fanned tail.
  const feather = (x, y, a, long, wide, fill) => { const [c, s] = [Math.cos(a), Math.sin(a)]; const p = (u, v) => `${(x + u * c - v * s).toFixed(1)} ${(y + u * s + v * c).toFixed(1)}`; return `<path d="M${p(0, -wide * 0.4)}C${p(long * 0.4, -wide)} ${p(long * 0.85, -wide * 0.7)} ${p(long, 0)}C${p(long * 0.85, wide * 0.7)} ${p(long * 0.4, wide)} ${p(0, wide * 0.4)}Z" fill="${fill}" stroke="#5e3c10" stroke-width="2"/>` }
  for (const s of [-1, 1]) for (const [rank, count, reach, tone] of [[0, 9, 190, "#c8902f"], [1, 8, 128, "#e0ae4c"], [2, 6, 78, "#f2cd7a"]]) for (let i = 0; i < count; i++) {
    const f = i / (count - 1)
    const a = -1.42 + f * 1.75
    const long = reach * (1 - 0.42 * f)
    const [bx, by] = [cx + s * (26 + 34 * Math.sin(f * 1.2)), cy + 10 + f * 50 - 20]
    o.push(feather(bx, by, s > 0 ? a : Math.PI - a, long, 15 - rank * 2, tone))
  }
  for (let i = -3; i <= 3; i++) o.push(feather(cx + i * 7, cy + 92, Math.PI / 2 + i * -0.17, 118 - Math.abs(i) * 9, 13, i % 2 ? "#c8902f" : "#e0ae4c"))
  o.push(`<path d="M${cx} ${cy - 66}C${cx + 40} ${cy - 40} ${cx + 44} ${cy + 60} ${cx} ${cy + 118}C${cx - 44} ${cy + 60} ${cx - 40} ${cy - 40} ${cx} ${cy - 66}Z" fill="${GOLD}" stroke="#5e3c10" stroke-width="3"/>`)
  for (let r = 0; r < 6; r++) for (let i = -2; i <= 2; i++) if (Math.abs(i) < 3 - Math.abs(r - 2.5) * 0.5) o.push(`<path d="M${cx + i * 13 - 7} ${cy - 24 + r * 19}q7 13 14 0" fill="none" stroke="#7a5218" stroke-width="2.4"/>`)
  o.push(`<path d="M${cx - 18} ${cy - 52}C${cx - 26} ${cy - 104} ${cx + 8} ${cy - 122} ${cx + 28} ${cy - 104}L${cx + 58} ${cy - 92}L${cx + 40} ${cy - 84}L${cx + 44} ${cy - 72}L${cx + 22} ${cy - 80}C${cx + 18} ${cy - 62} ${cx + 18} ${cy - 56} ${cx + 20} ${cy - 48}Z" fill="#f2cd7a" stroke="#5e3c10" stroke-width="3"/><circle cx="${cx + 12}" cy="${cy - 97}" r="4" fill="#14204a"/>`)
  // A wreath under it, tied with a ribbon.
  for (const s of [-1, 1]) for (let i = 0; i < 13; i++) { const a = Math.PI / 2 - s * (0.1 + i * 0.105); const [x, y] = [cx + Math.cos(a) * 208, cy + 28 + Math.sin(a) * 236]; o.push(feather(x, y, a - s * 1.25, 42, 9, i % 2 ? "#b9822f" : GOLD), feather(x, y, a - s * 1.95, 38, 8, "#8d6a2c")) }
  for (let i = 0; i < 5; i++) o.push(`<path d="M${61 + i * 78} ${840}l39 -46l39 46l-39 46z" fill="none" stroke="${GOLD}" stroke-width="5"/><circle cx="${100 + i * 78}" cy="840" r="9" fill="#f0cf7c"/>`)

  o.push(frame(512, "#0f0c0d", GOLD), vine(512, "#8e1f1f"))
  const bx = 768
  // The briar: two stems crossing into a wreath, thorned the whole way, with five dark roses.
  for (const s of [-1, 1]) {
    const at = (f) => { const a = Math.PI / 2 - s * (0.25 - f * 3.1); return [bx + Math.cos(a) * (150 + Math.sin(f * 26) * 9), 450 + Math.sin(a) * (178 + Math.sin(f * 26) * 9), a] }
    const d = Array.from({ length: 70 }, (_, i) => at(i / 69)).map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("")
    o.push(`<path d="${d}" fill="none" stroke="#5e3c10" stroke-width="17"/><path d="${d}" fill="none" stroke="${GOLD}" stroke-width="12"/>`)
    for (let i = 1; i < 26; i++) { const [x, y, a] = at(i / 26); const b = a + (i % 2 ? 0.55 : Math.PI + 0.55) * 1; o.push(`<path d="M${(x + Math.cos(b - 1.4) * 8).toFixed(1)} ${(y + Math.sin(b - 1.4) * 8).toFixed(1)}L${(x + Math.cos(b) * 27).toFixed(1)} ${(y + Math.sin(b) * 27).toFixed(1)}L${(x + Math.cos(b + 1.4) * 8).toFixed(1)} ${(y + Math.sin(b + 1.4) * 8).toFixed(1)}Z" fill="${GOLD}"/>`) }
    for (let i = 0; i < 7; i++) { const [x, y, a] = at(0.08 + i * 0.13); o.push(feather(x, y, a + (i % 2 ? 0.8 : 2.5), 46, 13, "#a87a2c")) }
  }
  for (const a of [0.12, 0.36, 0.64, 0.88, 1.5]) { const b = a === 1.5 ? Math.PI / 2 : Math.PI + a * Math.PI; const [x, y] = [bx + Math.cos(b) * 150, 450 + Math.sin(b) * 178]; for (let k = 0; k < 3; k++) for (let i = 0; i < 6; i++) { const q = (i / 6) * 6.283 + k * 0.5; o.push(`<circle cx="${(x + Math.cos(q) * (18 - k * 6)).toFixed(1)}" cy="${(y + Math.sin(q) * (18 - k * 6)).toFixed(1)}" r="${12 - k * 2.5}" fill="${["#6d1417", "#8e1f1f", "#b03a30"][k]}" stroke="#2a0809" stroke-width="1.5"/>`) } }
  // A sword, point down, behind the crown.
  o.push(`<path d="M${bx - 17} 350L${bx + 17} 350L${bx + 13} 560L${bx} 604L${bx - 13} 560Z" fill="#b9ae98" stroke="#4a3010" stroke-width="3"/><path d="M${bx} 356L${bx} 590" stroke="#6a5f50" stroke-width="6"/>`)
  o.push(`<rect x="${bx - 9}" y="286" width="18" height="60" rx="6" fill="#6e1a1a" stroke="#4a3010" stroke-width="2"/>${[0, 1, 2, 3].map((q) => `<path d="M${bx - 9} ${298 + q * 13}l18 -7" stroke="${GOLD}" stroke-width="3"/>`).join("")}<circle cx="${bx}" cy="276" r="16" fill="${GOLD}" stroke="#4a3010" stroke-width="3"/><circle cx="${bx}" cy="276" r="7" fill="#8e1f1f"/>`)
  o.push(`<path d="M${bx - 70} 336C${bx - 40} 356 ${bx + 40} 356 ${bx + 70} 336L${bx + 74} 350C${bx + 40} 374 ${bx - 40} 374 ${bx - 74} 350Z" fill="${GOLD}" stroke="#4a3010" stroke-width="3"/>`)
  // The crown over its blade.
  o.push(`<path d="M${bx - 74} 480L${bx - 92} 398L${bx - 46} 436L${bx - 30} 382L${bx} 426L${bx + 30} 382L${bx + 46} 436L${bx + 92} 398L${bx + 74} 480Z" fill="${GOLD}" stroke="#5e3c10" stroke-width="4"/><rect x="${bx - 76}" y="480" width="152" height="24" rx="6" fill="#f0cf7c" stroke="#5e3c10" stroke-width="4"/>`)
  for (const i of [-2, -1, 0, 1, 2]) o.push(`<circle cx="${bx + i * 30}" cy="492" r="6.5" fill="#8e1f1f"/>`)
  for (let i = 0; i < 5; i++) o.push(`<path d="M${573 + i * 78} ${840}l39 -46l39 46l-39 46z" fill="none" stroke="${GOLD}" stroke-width="5"/><circle cx="${612 + i * 78}" cy="840" r="9" fill="#8e1f1f"/>`)
  const base = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${o.join("")}</svg>`)).removeAlpha().raw().toBuffer()
  // Woven: threads across it, and the dye uneven.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = 0.86 + 0.1 * ((x + (y % 4 < 2 ? 0 : 2)) % 4 < 2 ? 1 : 0) + 0.22 * (cloud(x / W, y / H, 6, 401) - 0.5); for (let q = 0; q < 3; q++) base[(y * W + x) * 3 + q] = clamp(base[(y * W + x) * 3 + q] * k) }
  await save("bk-banner", base, W, H, 86)
}

// ── The house behind the ball ────────────────────────────────────────────────
// Dark green marble, half undyed: its pale cells drawn out of the black, with slow drifts of light through it.
if (want("smoke")) {
  const N = 1024
  const from = await rgb("marble009", N, N)
  const px = Buffer.alloc(N * N * 3)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 3
    const [u, v] = [x / N, y / N]
    const drift = step(0.36, 0.7, cloud(u + (cloud(u, v, 3, 701) - 0.5) * 0.4, v + (cloud(u, v, 3, 711) - 0.5) * 0.4, 3, 721, 5))
    const l = (from[i] + from[i + 1] + from[i + 2]) / 3
    const g = (26 + 238 * (l / 150) ** 0.72) * (0.55 + 0.75 * drift)
    for (let k = 0; k < 3; k++) px[i + k] = clamp(g * [0.9, 1, 1][k] * mix(1, from[i + k] / Math.max(6, l), 0.45))
  }
  await save("bk-smoke", px, N, N, 86)
}
// Painted panelling a hundred years old: grey green, run with damp, dark where hands and smoke have been, with a little of
// its leaf still on it. The streaks and the flaking are a photograph's.
if (want("patina")) {
  const N = 1024
  const from = await rgb("blue_plaster_weathered-diff", N, N)
  const [px, slick] = [Buffer.alloc(N * N * 3), Buffer.alloc(N * N * 3)]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 3
    const [u, v] = [x / N, y / N]
    const [wu, wv] = [u + (cloud(u, v, 5, 801) - 0.5) * 0.2, v + (cloud(u, v, 5, 811) - 0.5) * 0.2]
    const l = (from[i] + from[i + 1] + from[i + 2]) / 3
    const run = cloud(wu, wv * 0.25 + 0.1, 12, 831, 3)
    const stain = step(0.44, 0.7, cloud(wu, wv, 3, 841, 6)) * (0.6 + 0.8 * step(0.4, 0.6, run))
    const leaf = step(0.66, 0.72, cloud(wu, wv, 60, 861, 4)) * step(0.54, 0.64, cloud(u, v, 4, 871, 3)) * step(152, 132, l)
    // The photograph's own light and dark, drawn apart, with damp run down over it.
    const g = Math.max(0.2, 0.72 + ((l - 146) / 146) * 2.3) * (1 - 0.4 * Math.min(1, stain)) * (0.78 + 0.44 * run)
    const hue = [0, 1, 2].map((k) => mix(1, from[i + k] / l, 0.5))
    const c = [g * 176 * hue[0] * 1.06, g * 182 * hue[1] * 0.98, g * 176 * hue[2]]
    for (let k = 0; k < 3; k++) px[i + k] = clamp(mix(c[k], [206, 158, 82][k], leaf * 0.75))
    // Damp lies on the whole paint in runs and leaves the flaked paint dull.
    const wet = step(0.42, 0.66, cloud(wu, wv * 0.4 + 0.3, 5, 881, 5)) * step(118, 150, l)
    slick.fill(clamp(255 * mix(0.85, 0.4, wet)), i, i + 3)
  }
  await save("bk-patina", px, N, N, 86)
  await save("bk-patina-rough", slick, N, N, 82)
  await sharp(file("blue_plaster_weathered-nor")).resize(N, N).webp({ quality: 84 }).toFile(`${OUT}/bk-patina-normal.webp`)
}
// Old herringbone, undyed.
if (want("parquet")) await undyed("herringbone_parquet", "parquet", { gain: 1.25, base: 168, warm: [1.1, 0.98, 0.86] })
// A long carpet, one repeat of it: a flowered border, and stars in a lattice. Woven, and worn down the middle.
if (want("runner")) {
  const [W, H] = [768, 1024]
  const petal = (cx, cy, r, n, a, b, c) => `<g transform="translate(${cx} ${cy})">${Array.from({ length: n }, (_, i) => `<path d="M0 0C${r * 0.42} ${-r * 0.3} ${r * 0.34} ${-r * 0.86} 0 ${-r}C${-r * 0.34} ${-r * 0.86} ${-r * 0.42} ${-r * 0.3} 0 0Z" transform="rotate(${(i * 360) / n})" fill="${i % 2 ? a : b}" stroke="#d8b878" stroke-width="2"/>`).join("")}<circle r="${r * 0.24}" fill="${c}" stroke="#1a1420" stroke-width="2"/></g>`
  const star = (cx, cy, r, fill, edge) => `<path transform="translate(${cx} ${cy})" d="M${Array.from({ length: 16 }, (_, i) => { const q = i % 2 ? r * 0.66 : r; const t = (i / 16) * Math.PI * 2; return `${(Math.sin(t) * q).toFixed(1)} ${(-Math.cos(t) * q).toFixed(1)}` }).join("L")}Z" fill="${fill}" stroke="${edge}" stroke-width="5"/>`
  let g = `<rect width="${W}" height="${H}" fill="#131a30"/>`
  for (const [x, w, c] of [[0, 14, "#0c0e1a"], [14, 8, "#c9a45a"], [22, 92, "#5c1118"], [114, 7, "#c9a45a"], [121, 22, "#101a33"], [143, 5, "#c9a45a"]]) g += `<rect x="${x}" width="${w}" height="${H}" fill="${c}"/><rect x="${W - x - w}" width="${w}" height="${H}" fill="${c}"/>`
  for (const side of [0, 1]) {
    const X = (x) => (side ? W - x : x)
    for (let i = 0; i < 8; i++) {
      const y = 64 + i * 128
      g += petal(X(68), y, 36, 8, "#c8a25c", "#8c6a3a", "#1d2a4c")
      g += `<path d="M${X(68)} ${y + 36}C${X(100)} ${y + 50} ${X(36)} ${y + 78} ${X(68)} ${y + 92}" fill="none" stroke="#b08a4a" stroke-width="5"/><path d="M${X(84)} ${y + 58}l${side ? 14 : -14} -9l2 15zM${X(52)} ${y + 72}l${side ? -14 : 14} -9l-2 15z" fill="#8fa07a"/>`
    }
    for (let i = 0; i < 32; i++) g += `<rect x="${X(132) - 6}" y="${16 + i * 32 - 6}" width="12" height="12" transform="rotate(45 ${X(132)} ${16 + i * 32})" fill="${i % 2 ? "#c9a45a" : "#7c2022"}"/>`
  }
  const [x0, x1] = [150, W - 150]
  g += `<clipPath id="f"><rect x="${x0}" width="${x1 - x0}" height="${H}"/></clipPath><g clip-path="url(#f)">`
  for (let i = -3; i < 12; i++) g += `<path d="M${x0 - 20} ${i * 128}L${x1 + 20} ${i * 128 + (x1 - x0 + 40)}M${x1 + 20} ${i * 128}L${x0 - 20} ${i * 128 + (x1 - x0 + 40)}" stroke="#33466e" stroke-width="4"/>`
  for (const [cy, big] of [[0, 1], [512, 0], [1024, 1]]) {
    for (const [r, a, b] of big ? [[188, "#4a0d14", "#c9a45a"], [150, "#131a30", "#a07c40"], [112, "#7a2320", "#d8b878"], [70, "#24345c", "#c9a45a"]] : [[156, "#24345c", "#c9a45a"], [118, "#5c1118", "#a07c40"], [78, "#131a30", "#d8b878"]]) g += star(W / 2, cy, r, a, b)
    g += petal(W / 2, cy, big ? 58 : 64, 8, "#d3b06a", "#a5552f", "#e2cb94")
    for (const i of [-1, 1]) g += petal(W / 2 + i * 190, cy, 34, 6, "#b8904c", "#7c2a22", "#e2cb94")
  }
  for (const y of [256, 768]) for (const i of [-1, 0, 1]) g += petal(W / 2 + i * 128, y, i ? 40 : 50, 8, i ? "#8fa07a" : "#c8a25c", "#7c2a22", "#e2cb94")
  g += "</g>"
  const drawn = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${g}</svg>`)).removeAlpha().raw().toBuffer()
  const px = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3
    const [u, v] = [x / W, y / H]
    // The knots in rows, dyed in lots, and the pile trodden where people walk.
    const knot = (0.72 + 0.4 * hash(x >> 1, y >> 1, 5)) * (y % 4 ? 1 : 0.84)
    const lot = 0.9 + 0.2 * (cloud(u * 0.1, v, 24, 901, 2) - 0.5) * 2
    const worn = (0.3 + 0.7 * step(0.4, 0.08, Math.abs(u - 0.5 + (cloud(u, v, 4, 911) - 0.5) * 0.3))) * step(0.34, 0.62, cloud(u, v, 7, 921, 5)) * 0.62
    const l = (drawn[i] + drawn[i + 1] + drawn[i + 2]) / 3
    for (let k = 0; k < 3; k++) px[i + k] = clamp(mix(mix(drawn[i + k], l * [1.12, 1, 0.86][k], 0.26), [150, 132, 108][k] * 0.5 + l * 0.3, worn) * knot * lot)
  }
  await save("bk-runner", px, W, H, 86)
}

// ── The study's carpet ───────────────────────────────────────────────────────
// One quarter of a sixteenth century Persian carpet (Cleveland Museum of Art 1962.263, CC0, as carpet.jpg), its rose field
// dyed blue and its reds faded to old gold. The builder folds it about both middles, so the whole is twice as wide and as long.
if (want("carpet")) {
  const [L, T, LONG, ACROSS] = [64, 65, 1120, 980]
  const [W, H] = [1568, 1792]
  const px = await sharp(file("carpet")).extract({ left: L, top: T, width: LONG, height: ACROSS }).resize(H, W, { fit: "fill", kernel: "lanczos3" }).removeAlpha().toColourspace("srgb").raw().toBuffer()
  const out = Buffer.alloc(W * H * 3)
  const high = new Float32Array(W * H)
  const wrap = (h) => ((h % 360) + 360) % 360
  const near = (h, to, wide) => { const d = Math.abs(((wrap(h - to) + 180) % 360) - 180); return 1 - step(wide * 0.6, wide, d) }
  const back = (h, s, v) => { const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)) }; return [f(5), f(3), f(1)] }
  let seed = 7
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (x * H + y) * 3
    const [r, g, b] = [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255]
    const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)]
    const c = hi - lo
    let h = c < 1e-4 ? 0 : hi === r ? 60 * (((g - b) / c) % 6) : hi === g ? 60 * ((b - r) / c + 2) : 60 * ((r - g) / c + 4)
    h = wrap(h)
    let s = hi ? c / hi : 0
    let v = hi
    // Inside the inner border.
    const field = step(286, 300, (y / H) * LONG) * step(270, 284, (x / W) * ACROSS)
    const red = near(h, 352, 34) * step(0.16, 0.34, s)
    const dark = 1 - step(0.2, 0.34, v)
    const mixIn = (to, k) => { const a = back(h, s, v); const q = a.map((e, n) => mix(e, to[n], k)); return q }
    let q = back(h, s, v)
    if (red > 0) q = mixIn(field > 0.5 ? back(213, 0.62, v * 0.66) : back(27, Math.min(0.56, s * 0.84), Math.min(1, v * 0.98)), red)
    else if (dark > 0 && field < 0.5) q = mixIn(back(212, 0.46, 0.13 + v * 0.95), dark)
    else q = q.map((e) => Math.min(1, e * (field > 0.5 ? 0.9 : 1.1)))
    // Knots: rows of them, no two dyed quite alike.
    const knot = 0.93 + 0.14 * rand()
    const row = 0.96 + 0.04 * Math.sin(y * 2.1)
    const o = (y * W + x) * 3
    for (let n = 0; n < 3; n++) out[o + n] = clamp(q[n] * 255 * knot * row)
    high[y * W + x] = (out[o] * 0.3 + out[o + 1] * 0.55 + out[o + 2] * 0.15) / 255 + knot * 0.35
  }
  await save("bk-carpet", out, W, H, 84)
  const nor = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = (a, b) => high[Math.min(H - 1, Math.max(0, b)) * W + Math.min(W - 1, Math.max(0, a))]
    const n = [(p(x - 1, y) - p(x + 1, y)) * 1.1, (p(x, y + 1) - p(x, y - 1)) * 1.1, 1]
    const d = Math.hypot(...n)
    const o = (y * W + x) * 3
    for (let k = 0; k < 3; k++) nor[o + k] = clamp((n[k] / d) * 127.5 + 127.5)
  }
  await save("bk-carpet-normal", nor, W, H, 74)
}

// ── The study's mahogany ─────────────────────────────────────────────────────
// The mansion's walnut, rubbed down and oiled until its open grain is only a shade in it, with a slow figure across the board.
if (want("mahogany")) {
  const { data, info } = await sharp(`${OUT}/bk-walnut.webp`).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true })
  const [W, H] = [info.width, info.height]
  let mean = 0
  for (let i = 0; i < data.length; i += 3) mean += data[i] * 0.3 + data[i + 1] * 0.55 + data[i + 2] * 0.15
  mean /= W * H
  const px = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 3
    const l = data[o] * 0.3 + data[o + 1] * 0.55 + data[o + 2] * 0.15
    const figure = 0.84 + 0.32 * cloud((x / W) * 1, y / H, 5, 71, 4)
    const k = ((mean + Math.max(-0.42 * mean, (l - mean) * 0.46)) / mean) * figure
    for (let c = 0; c < 3; c++) px[o + c] = clamp([188, 172, 152][c] * k)
  }
  await save("bk-mahogany", px, W, H, 84)
}

// ── The study's windows ──────────────────────────────────────────────────────
// Old glass with the moon in the mist behind it: two windows side by side, a bare garden and a far tower drowned in each.
if (want("pane")) {
  const [W, H] = [1024, 1024]
  const tree = (x, y, h, w) => `<path d="M${x - w} ${y} Q${x - w * 0.7} ${y - h * 0.5} ${x} ${y - h} Q${x + w * 0.7} ${y - h * 0.5} ${x + w} ${y}Z"/>`
  const far = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><g fill="#fff" opacity="0.5">${tree(90, 1024, 420, 70)}${tree(420, 1024, 330, 60)}${tree(620, 1024, 380, 64)}${tree(960, 1024, 450, 76)}<path d="M226 1024V640l22-24V560l34-70 34 70v56l22 24v384zM742 1024V700h26V610l40-60 40 60v90h26v324z"/></g></svg>`
  const near = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><g fill="#fff">${tree(20, 1040, 250, 60)}${tree(190, 1040, 200, 90)}${tree(470, 1040, 260, 80)}${tree(560, 1040, 230, 76)}${tree(840, 1040, 190, 110)}${tree(1010, 1040, 270, 60)}<rect y="930" width="1024" height="100"/></g></svg>`
  const mask = async (svg, soft) => sharp(Buffer.from(svg)).flatten({ background: "#000" }).blur(soft).greyscale().raw().toBuffer()
  // Bare trees between the two, each limb forking into finer ones.
  const limbs = (soft, wide, seeds) => {
    const out = []
    const limb = (x, y, a, L, w, depth, s) => {
      // It wanders as it grows, thins, and forks along its way.
      let [px, py, way] = [x, y, a]
      for (let i = 0; i < 6; i++) {
        way += (hash(px, i, s) - 0.5) * 0.62
        const [qx, qy] = [px + (Math.cos(way) * L) / 6, py - (Math.sin(way) * L) / 6]
        out.push(`<path d="M${px.toFixed(1)} ${py.toFixed(1)}L${qx.toFixed(1)} ${qy.toFixed(1)}" stroke-width="${(w * (1 - 0.1 * i)).toFixed(2)}"/>`)
        ;[px, py] = [qx, qy]
        if (depth && i > 1) limb(px, py, way + (hash(px, i, s) > 0.5 ? 1 : -1) * (0.3 + 0.6 * hash(py, i, s)), L * (0.42 + 0.25 * hash(py, i, s + 2)), w * 0.52, depth - 1, s + i + 1)
      }
    }
    for (const [x, L, s] of seeds) limb(x, 1040, Math.PI / 2 + (hash(x, L, s) - 0.5) * 0.3, L, wide, 4, s)
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><g stroke="#fff" fill="none" stroke-linecap="round">${out.join("")}</g></svg>`
  }
  const [a, b, bare] = [await mask(far, 9), await mask(near, 14), await mask(limbs(2.2, 22, [[110, 620, 3], [400, 760, 8], [640, 700, 14], [930, 600, 21]]), 2.6)]
  const px = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = [x / W, y / H]
    const side = (u * 2) % 1
    // The moon stands behind the mist, high in each.
    const moon = Math.exp(-(((side - 0.55) / 0.5) ** 2) - ((v - 0.3) / 0.34) ** 2)
    let k = 0.42 + 0.5 * moon + 0.2 * (cloud(u, v, 4, 11) - 0.5) - 0.16 * step(0.5, 1, v)
    k = mix(k, k * 0.76, a[y * W + x] / 255)
    k = mix(k, 0.3, (b[y * W + x] / 255) * 0.75)
    k = mix(k, 0.24, (bare[y * W + x] / 255) * (0.9 - 0.3 * step(0.4, 0.05, v)))
    // Old glass runs: no pane is quite clear of ripples.
    k *= 0.93 + 0.14 * cloud(u, v * 0.4, 28, 5, 3)
    const o = (y * W + x) * 3
    px[o] = clamp(255 * k * 0.86); px[o + 1] = clamp(255 * k * 0.97); px[o + 2] = clamp(255 * Math.min(1, k * 1.05))
  }
  await save("bk-pane", px, W, H, 82)
}

// ── The ball from outside ────────────────────────────────────────────────────
// What the lit windows of the mansion show from its courtyard. Along the top, four windows of the ballroom, with a lustre
// and masked dancers in each. Under them the great hall through its open doors, and two quiet rooms upstairs.
if (want("ball")) {
  const [W, H] = [1024, 1024]
  const lustre = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 -190V-40" stroke="#6b3a12" stroke-width="5"/><path d="M-70 0Q-40 40 0 44Q40 40 70 0M-46 -30Q-24 6 0 10Q24 6 46 -30" stroke="#8a5018" stroke-width="7" fill="none"/>${[-70, -46, -20, 20, 46, 70].map((q) => `<ellipse cx="${q}" cy="${Math.abs(q) > 60 ? -14 : Math.abs(q) > 30 ? -40 : 2}" rx="8" ry="17" fill="#fffbe0"/>`).join("")}</g>`
  const lady = (x, y, k, a = 0) => `<g transform="translate(${x} ${y}) scale(${k}) rotate(${a})"><path d="M-46 0Q-44 -86 -14 -108Q-22 -140 -12 -158L12 -158Q22 -140 14 -108Q44 -86 46 0Z"/><ellipse cx="0" cy="-176" rx="13" ry="16"/><ellipse cx="2" cy="-196" rx="11" ry="9"/><path d="M12 -150Q38 -140 46 -168L52 -164Q44 -128 12 -136Z"/></g>`
  const lord = (x, y, k, a = 0) => `<g transform="translate(${x} ${y}) scale(${k}) rotate(${a})"><path d="M-22 0L-24 -88Q-34 -128 -22 -158L22 -158Q34 -128 26 -88L24 0H6L2 -70L-4 0Z"/><ellipse cx="0" cy="-178" rx="13" ry="17"/><path d="M-26 -186H26L14 -200Q0 -212 -14 -200Z"/><path d="M-22 -150Q-50 -130 -48 -94L-40 -96Q-40 -124 -20 -132Z"/></g>`
  const pillars = (x, w) => [0.06, 0.94].map((q) => `<rect x="${x + w * q - 13}" y="0" width="26" height="512" fill="#5a2c0c" opacity="0.8"/><rect x="${x + w * q - 5}" y="0" width="5" height="512" fill="#e8a04a" opacity="0.7"/>`).join("")
  const room = (id, x, y, w, h, hot, cool, cy) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${x + w / 2}" cy="${y + cy}" r="${h * 0.8}"><stop offset="0" stop-color="${hot}"/><stop offset="0.45" stop-color="${cool}"/><stop offset="1" stop-color="#5e2608"/></radialGradient>`
  const cells = [0, 1, 2, 3].map((i) => i * 256)
  const back = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>${cells.map((x, i) => room(`b${i}`, x, 0, 256, 512, "#fff0b8", "#f0a040", 150)).join("")}${room("hall", 0, 512, 512, 512, "#fff2c4", "#eb9a3c", 170)}${room("r0", 512, 512, 256, 512, "#ffcf7a", "#a85a1c", 330)}${room("r1", 768, 512, 256, 512, "#f8b860", "#7e3c12", 360)}</defs>${cells.map((x, i) => `<rect x="${x}" y="0" width="256" height="512" fill="url(#b${i})"/>${pillars(x, 256)}<rect x="${x}" y="300" width="256" height="10" fill="#7a3e12" opacity="0.5"/>`).join("")}<rect x="0" y="512" width="512" height="512" fill="url(#hall)"/><rect x="512" y="512" width="256" height="512" fill="url(#r0)"/><rect x="768" y="512" width="256" height="512" fill="url(#r1)"/><path d="M130 1024L196 800H316L382 1024Z" fill="#7c1c14"/>${Array.from({ length: 9 }, (_, i) => `<rect x="${196 - i * 7}" y="${800 + i * 24}" width="${120 + i * 14}" height="7" fill="#3a0c08" opacity="0.55"/>`).join("")}<path d="M150 512V800M362 512V800M40 512V1024M472 512V1024" stroke="#5a2c0c" stroke-width="26"/><path d="M196 800Q256 700 316 800" stroke="#6b3410" stroke-width="10" fill="none"/><rect x="214" y="596" width="84" height="120" fill="#4a2410"/><rect x="224" y="606" width="64" height="100" fill="#8a5222"/></svg>`
  const front = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${cells.map((x, i) => lustre(x + 128, 132 + (i % 2) * 14, 0.95)).join("")}${lustre(256, 640, 1.15)}<g fill="#2c1006">${lady(70, 520, 0.98, -4)}${lord(118, 520, 1.02, 3)}${lord(210, 520, 0.92)}${lord(322, 520, 1, -3)}${lady(384, 520, 0.95, 5)}${lady(476, 520, 0.88)}${lady(590, 520, 1.02, 4)}${lord(646, 520, 1.04, -4)}${lady(726, 520, 0.86)}${lord(820, 520, 0.94)}${lady(884, 520, 0.98, -5)}${lord(936, 520, 1, 4)}${lord(96, 1030, 0.86)}${lady(430, 1030, 0.86)}</g><g fill="#3a1608"><path d="M512 512H590Q572 760 540 1024H512ZM768 512H690Q708 760 740 1024H768ZM768 512H852Q828 780 800 1024H768ZM1024 512H940Q964 780 992 1024H1024Z"/></g><path d="M640 880V930M620 930H662M896 890V936M876 936H918" stroke="#4a2410" stroke-width="9"/><ellipse cx="640" cy="862" rx="8" ry="18" fill="#fff8d8"/><ellipse cx="896" cy="872" rx="8" ry="18" fill="#fff0c0"/></svg>`
  const layer = async (svg, blur) => sharp(Buffer.from(svg)).blur(blur).png().toBuffer()
  const base = await sharp(await layer(back, 3)).composite([{ input: await layer(front, 1.8) }]).removeAlpha().raw().toBuffer()
  const haze = await sharp(base, { raw: { width: W, height: H, channels: 3 } }).blur(16).raw().toBuffer()
  const px = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 3
    // Candle smoke and old glass between them and the street.
    const k = 0.93 + 0.14 * cloud(x / W, (y / H) * 0.4, 30, 17, 3)
    for (let c = 0; c < 3; c++) px[o + c] = clamp((base[o + c] * 0.8 + haze[o + c] * 0.34) * k)
  }
  await save("bk-ball", px, W, H, 84)
}

// ── The moon over the garden ─────────────────────────────────────────────────
// A great full moon in its own glow, cold for the chase and the colour of cream for the hunt. The disc fills 0.32 of it.
if (want("moon")) {
  const N = 1024
  const R = 0.16
  const pits = Array.from({ length: 150 }, (_, i) => { const a = hash(i, 1, 3) * 6.283; const q = Math.sqrt(hash(i, 2, 3)) * 0.97; return [Math.cos(a) * q, Math.sin(a) * q, 0.012 + 0.075 * hash(i, 3, 3) ** 4, 0.4 + 0.6 * hash(i, 4, 3)] })
  const seas = [[-0.34, -0.36, 0.34], [0.2, -0.32, 0.24], [0.42, -0.1, 0.2], [-0.58, 0.06, 0.3], [0.62, 0.16, 0.16], [-0.2, 0.34, 0.2], [0.08, 0.04, 0.16]]
  for (const [name, disc, sea0, glow] of [["bk-moon", [246, 253, 255], [104, 158, 190], [96, 190, 236]], ["bk-moon-cream", [255, 236, 168], [190, 142, 74], [176, 190, 116]]]) {
    const px = Buffer.alloc(N * N * 4)
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const [u, v] = [(x + 0.5) / N - 0.5, (y + 0.5) / N - 0.5]
      const [a, b] = [u / R, v / R]
      const d = Math.hypot(a, b)
      let k = 0
      if (d < 1.02) {
        const n = cloud(u * 2 + 0.5, v * 2 + 0.5, 9, 41)
        let sea = 0
        for (const [cx, cy, w] of seas) sea = Math.max(sea, step(1.25, 0.55, Math.hypot(a - cx, b - cy) / w + (n - 0.5) * 3.2))
        k = 1.04 - 0.52 * sea * (0.7 + 0.6 * n) - 0.5 * (cloud(u * 2 + 0.5, v * 2 + 0.5, 22, 47) - 0.44)
        for (const [cx, cy, w, hard] of pits) { const q = Math.hypot(a - cx, b - cy) / w; if (q < 1.5) k += hard * 0.13 * (step(0.7, 0.95, q) * step(1.4, 1, q) - 0.8 * step(0.85, 0.5, q)) }
        // One great pit with its rays, low down.
        const q = Math.hypot(a - 0.1, b - 0.72)
        const ray = Math.max(0, cloud((Math.atan2(b - 0.72, a - 0.1) / 6.283 + 0.5) % 1, 0.3, 22, 61, 2) - 0.52) * 2.6
        k += 0.2 * ray * step(0.9, 0.08, q)
        k *= 0.93 + 0.07 * Math.sqrt(Math.max(0, 1 - Math.min(1, d * d)))
      }
      const on = step(1.012, 0.988, d)
      const halo = (0.62 * Math.exp(-Math.max(0, d - 1) * 3.4) + 0.24 * Math.exp(-Math.max(0, d - 1) * 1.05)) * step(3.08, 1.7, d)
      const o = (y * N + x) * 4
      const veil = on + (1 - on) * halo
      for (let c = 0; c < 3; c++) px[o + c] = clamp(mix(mix(glow[c], disc[c], 0.45 * step(0.5, 0.95, halo)), mix(sea0[c], disc[c], Math.min(1.04, Math.max(0, k))), on))
      px[o + 3] = clamp(255 * veil)
    }
    const info = await sharp(px, { raw: { width: N, height: N, channels: 4 } }).webp({ quality: 88, alphaQuality: 90 }).toFile(`${OUT}/${name}.webp`)
    console.log(name, N, N, info.size)
  }
}

// ── The night over the garden ────────────────────────────────────────────────
// Banks of cloud torn along their tops, lit from the middle of the picture, where the moon hangs, and clear between.
if (want("torn")) {
  const [W, H] = [2048, 1024]
  const px = Buffer.alloc(W * H * 4)
  // How thick the cloud is at a place: heaped low down, in scraps above, and always frayed.
  const thick = (u, v) => {
    const [a, b] = [cloud(u, v * 0.5, 5, 71, 4) - 0.5, cloud(u + 0.31, v * 0.5, 5, 79, 4) - 0.5]
    const [x, y] = [u + a * 0.2, v * 0.5 + b * 0.24]
    const body = cloud(x, y, 6, 83, 6)
    const fray = cloud(x + b * 0.1, y * 1.6, 34, 97, 4)
    const tall = mix(0.4, 0.68, step(0.95, 0.3, v)) + 0.1 * (cloud(u, 0.5, 4, 101, 2) - 0.5)
    return (body + 0.22 * (fray - 0.5) - tall) * 4.4
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = [(x + 0.5) / W, (y + 0.5) / H]
    const d = thick(u, v)
    const o = (y * W + x) * 4
    if (d <= 0) continue
    // Toward the moon a bank thins and takes the light, and its heart is dark.
    const [mx, my] = [0.5 - u, (0.42 - v) * 0.5]
    const far = Math.hypot(mx, my) + 0.001
    const rim = Math.max(0, d - thick(u + (mx / far) * 0.014, v + (my / far) * 0.05))
    const near = Math.exp(-((far / 0.19) ** 2))
    const lit = Math.min(1, 0.1 + 0.5 * near + rim * (0.45 + 1.15 * near) + 0.24 * step(0.9, 0.1, d) * (0.3 + near))
    const out = step(0, 0.03, Math.min(u, 1 - u)) * step(1, 0.95, v) * step(0, 0.12, v)
    for (let c = 0; c < 3; c++) px[o + c] = clamp(mix([24, 44, 66][c], [206, 234, 244][c], lit))
    px[o + 3] = clamp(255 * step(0, 0.62, d) * (0.62 + 0.34 * step(0.3, 1.4, d)) * out)
  }
  const info = await sharp(px, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 82, alphaQuality: 86 }).toFile(`${OUT}/bk-torn.webp`)
  console.log("bk-torn", W, H, info.size)
}
// Stars as round points, a few of them bright enough to have a glow.
if (want("stars")) {
  const [W, H] = [2048, 1024]
  const glow = new Float32Array(W * H * 2)
  for (let i = 0; i < 1500; i++) {
    const [x, y, m] = [hash(i, 1, 9) * W, hash(i, 2, 9) * H, hash(i, 3, 9)]
    const [k, r] = [0.16 + 0.8 * m ** 5, 0.62 + 0.5 * m ** 9]
    const reach = m > 0.965 ? 11 : 4
    for (let j = -reach; j <= reach; j++) for (let e = -reach; e <= reach; e++) {
      const [a, b] = [Math.floor(x) + e, Math.floor(y) + j]
      if (a < 0 || b < 0 || a >= W || b >= H) continue
      const q = Math.hypot(a + 0.5 - x, b + 0.5 - y)
      const o = (b * W + a) * 2
      glow[o] += k * Math.exp(-((q / r) ** 2)) + (m > 0.965 ? 0.13 * Math.exp(-q / 2.6) : 0)
      glow[o + 1] = Math.max(glow[o + 1], hash(i, 4, 9))
    }
  }
  const px = Buffer.alloc(W * H * 4)
  for (let i = 0; i < W * H; i++) { const t = glow[i * 2 + 1]; px[i * 4] = clamp(mix(206, 255, t)); px[i * 4 + 1] = clamp(mix(226, 244, t)); px[i * 4 + 2] = clamp(mix(255, 226, t)); px[i * 4 + 3] = clamp(255 * Math.min(1, glow[i * 2])) }
  const info = await sharp(px, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 84, alphaQuality: 92 }).toFile(`${OUT}/bk-stars.webp`)
  console.log("bk-stars", W, H, info.size)
}

// ── Clipped yew ──────────────────────────────────────────────────────────────
// Half a metre of hedge: small leaves lying over one another, every one folded down its middle. It closes on itself.
if (want("yew")) {
  const N = 1024
  const leaves = Array.from({ length: 5200 }, (_, i) => ({ x: hash(i, 1, 5) * N, y: hash(i, 2, 5) * N, a: hash(i, 3, 5) * 360, l: 20 + 11 * hash(i, 4, 5), w: 7 + 3.6 * hash(i, 5, 5), f: i / 5200, t: hash(i, 6, 5) }))
  const draw = (tone) => {
    const out = []
    for (const e of leaves) for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
      const [x, y] = [e.x + dx, e.y + dy]
      if (x < -40 || y < -40 || x > N + 40 || y > N + 40) continue
      const [a, b] = tone(e)
      out.push(`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${e.a.toFixed(0)})"><path d="M${-e.l} 0Q${-e.l * 0.2} ${-e.w * 1.5} ${e.l} 0Z" fill="${a}"/><path d="M${-e.l} 0Q${-e.l * 0.2} ${e.w * 1.5} ${e.l} 0Z" fill="${b}"/></g>`)
    }
    return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}"><rect width="${N}" height="${N}" fill="#000"/>${out.join("")}</svg>`)
  }
  const hue = (k, t) => `rgb(${clamp(k * mix(150, 196, t))},${clamp(k * mix(196, 214, t))},${clamp(k * mix(126, 150, t))})`
  // The deep ones are nearly black. The last to lie down are the ones the sky sees.
  const face = await sharp(draw((e) => { const k = 0.14 + 0.98 * e.f ** 2.1; return [hue(k * 1.12, e.t), hue(k * 0.8, e.t)] })).removeAlpha().raw().toBuffer()
  await save("bk-yew", face, N, N, 84)
  const high = await sharp(draw((e) => { const k = 40 + 190 * e.f; return [`rgb(${clamp(k + 22)},0,0)`, `rgb(${clamp(k - 4)},0,0)`] })).removeAlpha().raw().toBuffer()
  const even = await soft(Float32Array.from({ length: N * N }, (_, i) => high[i * 3] / 255), N, N, 1.6)
  await save("bk-yew-normal", slope(even, N, N, 5), N, N, 84)
}

// The slopes of the South Gate's sandstone, which fair-castle-relief packs beside its height, as a plain normal map.
if (want("castle")) {
  const N = 1024
  const px = await sharp(`${OUT}/fair-castle-relief.webp`).removeAlpha().resize(N, N).raw().toBuffer()
  const mean = [0, 0]
  for (let i = 0; i < N * N; i++) for (const c of [0, 1]) mean[c] += px[i * 3 + c] / (N * N)
  for (let i = 0; i < N * N; i++) {
    const [x, y] = [0, 1].map((c) => (px[i * 3 + c] - mean[c]) / 127.5)
    const z = Math.sqrt(Math.max(0.05, 1 - x * x - y * y))
    px[i * 3] = clamp(127.5 + 127.5 * x); px[i * 3 + 1] = clamp(127.5 + 127.5 * y); px[i * 3 + 2] = clamp(127.5 + 127.5 * z)
  }
  await save("bk-castle-normal", px, N, N, 88)
}
