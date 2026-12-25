// The textures of Opus 5.6's Blackthorn mansion (public/stage/textures/bk-*): veined marble, damask, velvet, walnut, running
// mouldings, gilded carving, painted canvases and the ball's banners.
//
//   node scripts/stage-textures-blackthorn.mjs <folder> [only these: marble stucco night cloth wood mould gilt carving canvas ceiling banner smoke patina parquet runner]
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
