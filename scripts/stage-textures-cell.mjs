// The pictures in Opus 5.6's watchhouse cell of Kordavos (public/stage/textures/cell-*): forged iron with the rust coming
// through it, the brass of its lock, the hide and the paper of the arrest book, the city's banner, and the night over the
// lower city. Each is drawn here from nothing. The iron and the hide repeat without a seam.
//
//   node scripts/stage-textures-cell.mjs [folder to write to]
import path from "node:path"
import sharp from "sharp"

const out = process.argv[2] ?? "public/stage/textures"
const lerp = (a, b, t) => a + (b - a) * t
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295 }
// Smooth noise, 0 to 1, that comes round again after `n` cells.
const noise = (x, y, n, seed = 0) => {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  let [u, v] = [x - i, y - j]
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
  const at = (a, b) => hash((((i + a) % n) + n) % n + seed * 131, (((j + b) % n) + n) % n + seed * 57)
  return lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), v)
}
const fbm = (u, v, n, octaves, seed = 0) => { let [a, k, t] = [0, 0.5, 0]; for (let o = 0; o < octaves; o++) { a += noise(u * n, v * n, n, seed + o) * k; t += k; k *= 0.5; n *= 2 } return a / t }
// How far to the nearest of a scatter of points, and how much further to the next: the flats a hammer leaves, or a hide's pebble.
const cells = (u, v, n, seed) => {
  const [i, j] = [Math.floor(u * n), Math.floor(v * n)]
  let [a, b] = [9, 9]
  for (let q = -1; q <= 1; q++) for (let k = -1; k <= 1; k++) {
    const [x, y] = [(((i + k) % n) + n) % n, (((j + q) % n) + n) % n]
    const d = Math.hypot(i + k + 0.15 + 0.7 * hash(x + seed, y) - u * n, j + q + 0.15 + 0.7 * hash(x, y + seed) - v * n)
    if (d < a) { b = a; a = d } else if (d < b) b = d
  }
  return [a, b]
}

async function make(name, N, spot, { bump = 0, quality = 86 } = {}) {
  const px = Buffer.alloc(N * N * 3)
  const high = new Float32Array(N * N)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const [r, g, b, h = 0] = spot(x / N, y / N)
    high[y * N + x] = h
    for (const [k, c] of [r, g, b].entries()) px[(y * N + x) * 3 + k] = Math.min(255, Math.max(0, Math.round(c)))
  }
  const save = async (file, data, q) => { const info = await sharp(data, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: q }).toFile(path.join(out, `${file}.webp`)); console.log(file, `${Math.round(info.size / 1024)} KB`) }
  await save(name, px, quality)
  if (!bump) return
  const nm = Buffer.alloc(N * N * 3)
  const at = (x, y) => high[((y + N) % N) * N + ((x + N) % N)]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const [dx, dy] = [(at(x + 1, y) - at(x - 1, y)) * bump, (at(x, y + 1) - at(x, y - 1)) * bump]
    const l = Math.hypot(dx, dy, 1)
    const i = (y * N + x) * 3
    nm[i] = Math.round(127.5 - (dx * 127.5) / l); nm[i + 1] = Math.round(127.5 + (dy * 127.5) / l); nm[i + 2] = Math.round(127.5 + 127.5 / l)
  }
  await save(`${name}-normal`, nm, 90)
}

// Iron: flats from the hammer, black scale, pits, and rust bloomed out of the pits.
await make("cell-iron", 1024, (u, v) => {
  const flats = Math.min(1, cells(u + 0.012 * fbm(u, v, 9, 2, 40), v, 9, 11)[0])
  const grain = fbm(u, v, 64, 3, 3)
  const scale = fbm(u, v, 6, 5, 8)
  const pit = step(0.6, 0.78, fbm(u, v, 128, 3, 21)) * step(0.5, 0.7, fbm(u, v, 7, 4, 30))
  const rust = step(0.5, 0.66, fbm(u, v, 5, 6, 14) + pit * 0.12)
  const tone = 0.62 + 0.5 * scale + 0.22 * (grain - 0.5) - pit * 0.3
  const iron = [150, 146, 142].map((c) => c * tone)
  const red = [168, 104, 62].map((c) => c * (0.55 + 0.75 * fbm(u, v, 40, 3, 17)))
  const k = rust * 0.6
  return [...iron.map((c, i) => lerp(c, red[i], k)), flats * flats * 0.9 + scale * 0.7 + grain * 0.1 + rust * fbm(u, v, 90, 2, 5) * 0.2 - pit * 0.22]
}, { bump: 5.5 })

// Brass: yellow where thumbs go, brown where they do not, and scored all over.
await make("cell-brass", 512, (u, v) => {
  const dull = step(0.36, 0.66, fbm(u, v, 5, 6, 71))
  const score = step(0.9, 0.985, 1 - Math.abs(2 * fbm(u * 1, v, 24, 2, 80) - 1)) * step(0.45, 0.6, fbm(u, v, 6, 2, 90))
  const grain = fbm(u, v, 80, 2, 75)
  const spot = step(0.73, 0.82, fbm(u, v, 34, 3, 77))
  const tone = 0.84 + 0.3 * (grain - 0.5) + 0.12 * score
  return [lerp(242, 158, dull), lerp(196, 112, dull), lerp(104, 48, dull)].map((c) => c * tone * (1 - 0.45 * spot)).concat(fbm(u, v, 9, 4, 72) * 0.8 - score * 0.12 - spot * 0.2)
}, { bump: 4 })

// Hide: a fine pebble, creased where it has been bent and rubbed pale on the high places.
await make("cell-hide", 512, (u, v) => {
  const [a, b] = cells(u, v, 72, 5)
  const pebble = step(0, 0.35, b - a)
  const crease = 1 - Math.abs(2 * fbm(u, v, 7, 5, 33) - 1)
  const line = step(0.955, 0.995, crease)
  const rub = fbm(u, v, 4, 5, 50)
  const tone = (0.42 + 0.62 * rub) * (0.74 + 0.26 * pebble) * (1 - 0.45 * line)
  return [212 * tone, 204 * tone, 196 * tone, pebble * 0.5 - line * 1.1 + rub * 0.5]
}, { bump: 4, quality: 84 })

// Night over the lower city, blue from edge to edge, with a few roofs under it. Seen through bars, a wall's depth away.
await make("cell-night", 512, (u, v) => {
  const cloud = step(0.4, 0.75, fbm(u, v * 2, 4, 5, 60))
  const sky = [0, 1, 2].map((k) => lerp([46, 74, 116][k], [128, 164, 200][k], v ** 1.3)).map((c) => c * (0.78 + 0.4 * cloud))
  const gable = (at, wide, top) => top + Math.abs(u - at) * wide
  const roof = Math.min(gable(0.16, 1.1, 0.8), gable(0.56, 1.3, 0.72), gable(0.92, 1, 0.83), 0.94)
  const dark = step(roof - 0.02, roof + 0.02, v)
  return sky.map((c, k) => lerp(c, [44, 62, 92][k], dark * 0.85))
})

// A leaf of the arrest book: skin scraped thin, browned at its edges, folded once, spotted and spilt on.
const spots = Array.from({ length: 150 }, (_, i) => [hash(i, 1), hash(i, 2), 0.0012 + 0.0065 * hash(i, 3) ** 3, 0.25 + 0.5 * hash(i, 4)])
const spills = [[0.2, 0.16, 0.085, 1], [0.78, 0.72, 0.12, 0], [0.62, 0.1, 0.05, 1], [0.12, 0.8, 0.07, 0], [0.9, 0.3, 0.06, 1]]
await make("cell-paper", 1024, (u, v) => {
  const rim = Math.min(u, 1 - u, v, 1 - v) + 0.035 * (fbm(u, v, 9, 4, 41) - 0.5)
  const brown = 1 - step(0.004, 0.075, rim)
  const cloud = fbm(u, v, 5, 5, 44)
  const hair = fbm(u, v * 0.2 + 0.1, 160, 2, 47)
  let foul = 0
  for (const [x, y, r, k] of spots) { const d = Math.hypot(u - x, v - y); if (d < r) foul = Math.max(foul, k) }
  let wash = 0
  for (const [x, y, r, dark] of spills) {
    const d = Math.hypot(u - x, (v - y) * 1.25) / (r * (0.72 + 0.6 * fbm(u, v, 13, 3, 51 + r * 100)))
    wash = Math.max(wash, d < 1 ? 0.09 + 0.07 * dark + 0.3 * step(0.84, 0.985, d) * (1 - step(0.985, 1, d)) : 0)
  }
  // Creases: one fold across, and a few where it was crushed in a hand.
  const line = (a, b, c, wide) => Math.max(0, 1 - Math.abs(a * u + b * v - c + 0.006 * (fbm(u, v, 11, 3, 60) - 0.5)) / wide)
  const near = (x, y, r) => 1 - step(r * 0.5, r, Math.hypot(u - x, v - y))
  const folds = [line(0.02, 1, 0.5, 0.0035), line(0.7, 0.7, 0.42, 0.003) * near(0.25, 0.35, 0.3), line(0.95, -0.3, 0.52, 0.003) * near(0.78, 0.74, 0.28), line(0.45, 0.9, 1.05, 0.003) * near(0.7, 0.8, 0.22)]
  const crease = Math.max(...folds)
  const tone = (0.86 + 0.13 * (cloud - 0.5) + 0.12 * (hair - 0.5)) * (1 - 0.2 * crease)
  const k = Math.min(1, brown * 0.8 + wash + foul * 0.75)
  return [lerp(236, 134, k), lerp(213, 88, k), lerp(170, 46, k)].map((c) => c * tone).concat(crease * 0.8 + cloud * 0.4 + hair * 0.14 + fbm(u, v, 30, 3, 48) * 0.25)
}, { bump: 3.2, quality: 88 })

// The city's arms on a banner that has hung over a tallow lamp for years: navy gone near black, gold thread gone brown.
{
  const [W, H] = [512, 1024]
  const gold = "#c08a34"
  const shield = (k) => `M ${-60 * k} ${-70 * k} L ${60 * k} ${-70 * k} L ${58 * k} ${10 * k} Q ${50 * k} ${60 * k} 0 ${86 * k} Q ${-50 * k} ${60 * k} ${-58 * k} ${10 * k} Z`
  const teeth = [-2, 0, 2].map((i) => `<rect x="${i * 9 - 5}" y="-26" width="10" height="13"/>`).join("") + [-1, 1].map((i) => `<rect x="${i * 9 - 4}" y="-20" width="8" height="7"/>`).join("")
  const rays = Array.from({ length: 12 }, (_, i) => `<path d="M -1.6 -9 L 0 -16 L 1.6 -9 Z" transform="rotate(${i * 30})"/>`).join("")
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#141b30"/>
  <g fill="${gold}"><rect x="26" y="0" width="17" height="${H}"/><rect x="${W - 43}" y="0" width="17" height="${H}"/><rect x="26" y="${H - 20}" width="${W - 52}" height="9"/>
  ${[0, 1, 2, 3].map((i) => `<rect x="66" y="${H - 200 + i * 24}" width="${W - 132}" height="6"/>`).join("")}</g>
  <g transform="translate(${W / 2} ${H * 0.34}) scale(2.5 1.32)"><path d="${shield(1)}" fill="${gold}"/><path d="${shield(0.88)}" fill="#111729"/><g fill="${gold}"><rect x="-20" y="-14" width="40" height="70"/>${teeth}<rect x="-26" y="-16" width="52" height="6"/><g transform="translate(0 -46)"><circle r="7.5"/>${rays}</g></g><path d="M -8 56 L -8 34 A 8 8 0 0 1 8 34 L 8 56 Z" fill="#111729"/></g></svg>`
  const { data } = await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = [x / W, y / H]
    // The weave, soot from the top, water run up from the hem, and folds rubbed pale.
    const weave = 0.86 + 0.2 * (((x >> 1) + (y >> 1)) % 2) * (0.6 + 0.8 * hash(x >> 1, y >> 1))
    const soot = lerp(0.72, 1.1, fbm(u, v * 2, 5, 5, 90)) * lerp(0.78, 1, step(0, 0.3, v))
    const damp = 1 - 0.35 * step(0.5, 0.62, fbm(u * 0.9, v * 0.4 + 0.2, 7, 4, 93)) * step(0.45, 0.95, v)
    const rub = 1 + 0.3 * step(0.62, 0.8, fbm(u, v * 0.3, 9, 3, 97))
    const i = (y * W + x) * 3
    for (let k = 0; k < 3; k++) data[i + k] = Math.min(255, Math.round(data[i + k] * weave * soot * damp * rub))
  }
  const info = await sharp(data, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 88 }).toFile(path.join(out, "cell-banner.webp"))
  console.log("cell-banner", `${Math.round(info.size / 1024)} KB`)
}
