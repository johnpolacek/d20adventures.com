// The Opus 5.6 daylight wood's leaves (public/stage/textures/wood-*): boughs, bushes, ferns and turf laid leaf by leaf
// from scans of single leaves.
//
//   node scripts/stage-textures-wood.mjs <folder of 2K Poly Haven maps>
//
// The folder holds <id>_diff.jpg and <id>_alpha.png of shrub_01, periwinkle_plant, fern_02, grass_medium_01 and shrub_03,
// and _diff, _nor_gl and _ao of rock_face_03 and tree_bark_03 (CC0).
import path from "node:path"
import sharp from "sharp"
import { clear, leafCards, OUT } from "./leaf-cards.mjs"

const src = process.argv[2]
if (!src) throw new Error("Name the folder of Poly Haven maps")
const { rnd, cut, lay, save, stick } = leafCards(src, 90187)

// ── Boughs ───────────────────────────────────────────────────────────────────
// Two flat sprays, a wide fan that droops and a round clump, two by two, stems at the bottom.
const broad = await Promise.all([[103, 210, 241, 411], [225, 0, 350, 205], [347, 202, 473, 392], [380, 66, 450, 177]].map((b) => cut("shrub_01", b)))
const gold = await cut("shrub_01", [31, 40, 101, 152])
{
  const C = 1024
  const twig = await stick(400, 5, "#4c3a26")
  const bough = async (spread, reach, droop, many) => {
    const [wood, leaves] = [[], []]
    const main = (t) => [C / 2 + Math.sin(t * 2.4) * C * 0.03, C * (0.995 - 0.88 * t)]
    for (let i = 0; i < 6; i++) { const [a, b] = [main(i / 6), main((i + 1) / 6)]; wood.push([twig, a[0], a[1], Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.05, (Math.atan2(b[0] - a[0], a[1] - b[1]) * 180) / Math.PI, 1]) }
    const arm = (t, side) => {
      const [x, y] = main(t)
      const long = C * reach * (1 - 0.72 * t ** 1.5) * rnd(0.85, 1.1)
      const a = side * spread * rnd(0.85, 1.12)
      wood.push([twig, x, y, long * 0.92, a, 1])
      const n = Math.round((long / C) * many)
      for (let i = 0; i < n; i++) {
        const f = 0.12 + (0.88 * (i + rnd(0, 0.6))) / n
        const rad = ((a + side * droop * f * f - 90) * Math.PI) / 180
        const s = i % 2 ? 1 : -1
        const off = s * rnd(0, 0.052) * C * (1 - f * 0.5)
        leaves.push([null, x + Math.cos(rad) * long * f - Math.sin(rad) * off, y + Math.sin(rad) * long * f + Math.cos(rad) * off, rnd(0.05, 0.078) * C * (1.1 - 0.3 * f), a + side * droop * f * f + s * rnd(20, 74) * (1.05 - f * 0.6), 0])
      }
      leaves.push([null, x + Math.cos(((a - 90) * Math.PI) / 180) * long, y + Math.sin(((a - 90) * Math.PI) / 180) * long, 0.062 * C, a + side * droop, 0])
    }
    for (let i = 0; i < 11; i++) for (const side of [1, -1]) arm(0.08 + ((i + (side > 0 ? 0 : 0.5)) / 11.5) * 0.86, side)
    for (let i = 0; i < 46; i++) { const [x, y] = main(0.16 + 0.018 * i); leaves.push([null, x + rnd(-0.03, 0.03) * C, y, rnd(0.05, 0.075) * C, rnd(-70, 70), 0]) }
    for (let i = leaves.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [leaves[i], leaves[j]] = [leaves[j], leaves[i]] }
    const green = leaves.map((l, i) => { const k = i / leaves.length; return [rnd() < 0.008 ? gold : broad[Math.floor(rnd() * 4)], l[1], l[2], l[3], l[4], (0.42 + 0.72 * k) * rnd(0.84, 1.16), rnd(0.8, 1.05), rnd(-7, 9)] })
    return lay(C, [...wood, ...green], 6, 0.62)
  }
  const clump = async () => {
    const list = []
    for (let i = 0; i < 640; i++) {
      const k = i / 639
      const [a, d] = [rnd(0, 360), Math.sqrt(rnd()) * (1 - 0.24 * k) * (0.86 + 0.16 * Math.sin(i * 0.7))]
      const rad = ((a - 90) * Math.PI) / 180
      const [x, y] = [C / 2 + Math.cos(rad) * d * C * 0.45, C / 2 + Math.sin(rad) * d * C * 0.43]
      list.push([rnd() < 0.008 ? gold : broad[Math.floor(rnd() * 4)], x, y, rnd(0.05, 0.075) * C, a + rnd(-65, 65), (0.36 + 0.76 * k) * rnd(0.84, 1.16) * (1.18 - (0.36 * y) / C), rnd(0.8, 1.05), rnd(-7, 9)])
    }
    return lay(C, list, 7, 0.62)
  }
  await save([await bough(56, 0.44, 20, 74), await bough(48, 0.44, 34, 78), await bough(72, 0.47, 40, 74), await clump()], C, 2, "wood-boughs", 82)
}

// ── Bushes ───────────────────────────────────────────────────────────────────
// Small glossy leaves in whorls up short twigs, four sprigs.
{
  const C = 768
  const gloss = await Promise.all([[[163, 410, 311, 495], -62], [[310, 409, 447, 495], -62], [[282, 338, 380, 387], -75], [[300, 34, 383, 72], 98], [[105, 61, 187, 101], 78]].map(([b, turn]) => cut("periwinkle_plant", b, turn)))
  const twig = await stick(300, 4, "#3d3322")
  const sprig = async (arms, wide) => {
    const [wood, leaves] = [[], []]
    for (let k = 0; k < arms; k++) {
      const a = lerp(-wide, wide, arms > 1 ? k / (arms - 1) : 0.5) + rnd(-7, 7)
      const long = C * rnd(0.62, 0.86) * (1 - Math.abs(a) / 210)
      const rad = ((a - 90) * Math.PI) / 180
      wood.push([twig, C / 2, C * 0.99, long, a, 1])
      const n = Math.round(long / (C * 0.036))
      for (let i = 1; i <= n; i++) {
        const f = i / n
        const [x, y] = [C / 2 + Math.cos(rad) * long * f, C * 0.99 + Math.sin(rad) * long * f]
        for (const s of [-1, 1]) leaves.push([x, y, rnd(0.07, 0.112) * C * (1.1 - 0.35 * f), a + s * rnd(26, 96) * (1.1 - f * 0.55), f])
        if (rnd() < 0.7) leaves.push([x + rnd(-0.03, 0.03) * C, y, rnd(0.065, 0.095) * C, a + rnd(-60, 60), f])
      }
    }
    for (let i = leaves.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [leaves[i], leaves[j]] = [leaves[j], leaves[i]] }
    return lay(C, [...wood, ...leaves.map(([x, y, L, a, f], i) => [gloss[Math.floor(rnd() * gloss.length)], x, y, L, a, (0.5 + 0.62 * (i / leaves.length)) * lerp(0.62, 1.25, f) * rnd(0.84, 1.16), rnd(0.72, 1), rnd(-12, 6)])], 5, 0.6)
  }
  await save([await sprig(7, 48), await sprig(8, 60), await sprig(6, 38), await sprig(9, 68)], C, 2, "wood-bush", 82)
}

// ── Ferns ────────────────────────────────────────────────────────────────────
// Four fronds side by side, root to tip.
{
  const [w, h] = [256, 1024]
  const fronds = await Promise.all([[161, 13, 232, 390], [366, 56, 427, 456], [45, 57, 119, 485], [278, 14, 336, 255]].map((b) => cut("fern_02", b)))
  const cells = await Promise.all(fronds.map(async (f) => sharp({ create: { width: w, height: h, channels: 4, background: clear } }).composite([{ input: await sharp(f).resize(w - 12, h - 10, { fit: "fill" }).png().toBuffer(), left: 6, top: 8 }]).png().toBuffer()))
  const px = await sharp({ create: { width: w * 4, height: h, channels: 4, background: clear } }).composite(cells.map((input, i) => ({ input, left: i * w, top: 0 }))).raw().toBuffer()
  for (let i = 0; i < px.length; i += 4) { const k = px[i + 3] / 255; for (const [c, v] of [[0, 70], [1, 96], [2, 36]]) px[i + c] = v + (px[i + c] - v) * k }
  await sharp(px, { raw: { width: w * 4, height: h, channels: 4 } }).webp({ quality: 84, alphaQuality: 92 }).toFile(`${OUT}/wood-fern.webp`)
}

// ── Turf ─────────────────────────────────────────────────────────────────────
// Four tufts side by side, drawn blade by blade: dark at the foot, bright at the tips, with a stem gone to seed here and there.
{
  const C = 512
  const tuft = (n, tall, wide, seeds) => {
    const out = []
    const hex = (c) => `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(",")})`
    for (let i = 0; i < n; i++) {
      const k = i / n
      const L = C * tall * rnd(0.34, 1) * (1 - 0.35 * k)
      const x = C / 2 + rnd(-wide, wide) * C
      const lean = rnd(-0.42, 0.42) * L + (x - C / 2) * 0.25
      const tip = [Math.max(6, Math.min(C - 6, x + lean)), C - L]
      const mid = [x + lean * 0.22, C - L * 0.6]
      const w = rnd(2.6, 5.4)
      const [g, y] = [rnd(0.78, 1.2) * lerp(0.7, 1.08, k), rnd(0, 1) ** 2]
      const cols = [[24, 34, 12], [66, 92, 30], [124, 146, 58]].map((c) => hex([c[0] * g + 44 * y * g, c[1] * g + 16 * y * g, c[2] * g]))
      out.push(`<linearGradient id="g${i}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${cols[0]}"/><stop offset="0.45" stop-color="${cols[1]}"/><stop offset="1" stop-color="${cols[2]}"/></linearGradient><path d="M${x - w},${C} Q${mid[0] - w * 0.9},${mid[1]} ${tip[0]},${tip[1]} Q${mid[0] + w * 0.9},${mid[1]} ${x + w},${C}Z" fill="url(#g${i})"/>`)
    }
    for (let i = 0; i < seeds; i++) {
      const [x, L] = [C / 2 + rnd(-0.2, 0.2) * C, C * rnd(0.72, 0.96)]
      const lean = rnd(-0.16, 0.16) * L
      out.push(`<path d="M${x},${C} Q${x + lean * 0.2},${C - L * 0.6} ${x + lean},${C - L}" fill="none" stroke="rgb(150,142,80)" stroke-width="2.6"/>`)
      for (let j = 0; j < 9; j++) out.push(`<ellipse cx="${x + lean * (0.72 + j * 0.031) + (j % 2 ? 5 : -5)}" cy="${C - L * (0.78 + j * 0.026)}" rx="3.4" ry="8" fill="rgb(176,160,96)"/>`)
    }
    return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${C}" height="${C}">${out.join("")}</svg>`)).png().toBuffer()
  }
  await save([await tuft(64, 0.72, 0.36, 0), await tuft(70, 0.6, 0.38, 0), await tuft(54, 0.9, 0.3, 2), await tuft(60, 0.8, 0.34, 1)], C, 4, "wood-turf", 88)
}

// ── Sward ────────────────────────────────────────────────────────────────────
// The same grass seen from above, a yard and a half square and laid so its edges meet.
{
  const C = 1024
  const tufts = await Promise.all([[136, 456, 229, 511], [308, 450, 402, 511], [107, 385, 239, 455], [316, 392, 420, 440], [33, 448, 89, 511]].map((b) => cut("grass_medium_01", b, 0, true)))
  // The cut ends of the scan's stems fade out.
  for (const [i, t] of tufts.entries()) {
    const { data, info } = await sharp(t).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) data[(y * info.width + x) * 4 + 3] *= Math.max(0, Math.min(1, (0.8 - y / info.height) / 0.25))
    tufts[i] = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer()
  }
  const ground = await sharp({ create: { width: C, height: C, channels: 4, background: { r: 38, g: 46, b: 18, alpha: 1 } } }).png().toBuffer()
  const list = []
  for (let i = 0; i < 620; i++) {
    const [x, y, k] = [rnd(0, C), rnd(0, C), i / 619]
    const one = [tufts[Math.floor(rnd() * tufts.length)], 0, 0, C * rnd(0.09, 0.17), rnd(0, 360), (0.42 + 0.62 * k) * rnd(0.86, 1.14), rnd(0.85, 1.1), rnd(4, 20)]
    for (const dx of [-C, 0, C]) for (const dy of [-C, 0, C]) if (x + dx > -C * 0.2 && x + dx < C * 1.2 && y + dy > -C * 0.2 && y + dy < C * 1.2) list.push([one[0], x + dx, y + dy, ...one.slice(3)])
  }
  const top = await lay(C, list, 6, 0.45)
  const flat = await sharp(ground).composite([{ input: top }]).removeAlpha().png().toBuffer()
  const info = await sharp(flat).webp({ quality: 84 }).toFile(`${OUT}/wood-sward.webp`)
  // Its slopes, taken from its light, since a blade that lies over another is the brighter.
  const h = await sharp(flat).greyscale().blur(0.8).raw().toBuffer()
  const at = (x, y) => h[((y + C) % C) * C + ((x + C) % C)] / 255
  const n = Buffer.alloc(C * C * 3)
  for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const v = [(at(x - 1, y) - at(x + 1, y)) * 3.2, (at(x, y + 1) - at(x, y - 1)) * 3.2, 1]; const l = Math.hypot(...v); for (let c = 0; c < 3; c++) n[(y * C + x) * 3 + c] = Math.round((v[c] / l * 0.5 + 0.5) * 255) }
  await sharp(n, { raw: { width: C, height: C, channels: 3 } }).webp({ quality: 88 }).toFile(`${OUT}/wood-sward-normal.webp`)
  console.log("wood-sward", C, C, Math.round(info.size / 1000) + " kB")
}

// ── Fallen leaves ────────────────────────────────────────────────────────────
{
  const C = 256
  const old = [await cut("shrub_01", [9, 302, 127, 474]), gold, await cut("shrub_03", [28, 21, 134, 150]), await cut("shrub_03", [26, 346, 123, 460])]
  const tints = [[0.62, 0.7, -14], [0.7, 0.8, -20], [0.6, 0.75, -26], [0.52, 0.6, -18]]
  const cells = await Promise.all(old.map(async (l, i) => sharp({ create: { width: C, height: C, channels: 4, background: clear } }).composite([{ input: await sharp(l).resize(C - 24, C - 24, { fit: "inside" }).modulate({ brightness: tints[i][0], saturation: tints[i][1], hue: tints[i][2] }).png().toBuffer(), gravity: "center" }]).png().toBuffer()))
  await save(cells, C, 2, "wood-litter", 86)
}

// ── Rock, bark and shakes ────────────────────────────────────────────────────
// Broken rock for the walls, furrowed oak bark, and boards gone silver for a roof.
{
  const C = 1024
  const grade = async (id, file, [r, g, b], sat, gamma, deep) => {
    const px = await sharp(path.join(src, `${id}_diff.jpg`)).resize(C, C).removeAlpha().raw().toBuffer()
    const ao = await sharp(path.join(src, `${id}_ao.jpg`)).resize(C, C).greyscale().raw().toBuffer()
    for (let i = 0; i < C * C; i++) {
      const c = [0, 1, 2].map((k) => px[i * 3 + k] / 255)
      const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
      const v = l ** gamma / Math.max(l, 1e-3) * (1 - deep * (1 - ao[i] / 255))
      for (const [k, t] of [[0, r], [1, g], [2, b]]) px[i * 3 + k] = Math.max(0, Math.min(255, 255 * t * v * (l + (c[k] - l) * sat)))
    }
    await sharp(px, { raw: { width: C, height: C, channels: 3 } }).sharpen(0.7).webp({ quality: 86 }).toFile(`${OUT}/${file}.webp`)
    await sharp(path.join(src, `${id}_nor_gl.jpg`)).resize(C, C).webp({ quality: 90 }).toFile(`${OUT}/${file}-normal.webp`)
  }
  await grade("rock_face_03", "wood-rock", [1.75, 1.72, 1.66], 0.6, 1.15, 0.8)
  await grade("tree_bark_03", "wood-oak", [1.02, 0.93, 0.8], 0.7, 1.45, 0.8)
  await sharp(`${OUT}/wyrm-planks.webp`).modulate({ saturation: 0.42, brightness: 1.28 }).linear(1.35, -34).webp({ quality: 86 }).toFile(`${OUT}/wood-shakes.webp`)
}
function lerp(a, b, t) { return a + (b - a) * t }
