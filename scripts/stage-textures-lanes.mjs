// The marked stone in Opus 5.6's Lower Districts of Kordavos (public/stage/textures/lane-mark*): a round of worn pale stone
// with a dagger's cross cut in it, its arms barbed like arrows. Drawn here as a height map, then coloured from its own height.
// The stone fills the picture, its point toward the foot.
//
//   node scripts/stage-textures-lanes.mjs [folder to write to]
import path from "node:path"
import sharp from "sharp"

const out = process.argv[2] ?? "public/stage/textures"
const N = 1024
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
// Smooth noise, 0 to 1.
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295 }
const noise = (x, y) => { const [i, j] = [Math.floor(x), Math.floor(y)]; let [u, v] = [x - i, y - j]; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v }
const fbm = (x, y, n) => { let [a, k, t] = [0, 0.5, 0]; for (let o = 0; o < n; o++) { a += noise(x + o * 17.1, y + o * 9.7) * k; t += k; k *= 0.5; x *= 2.03; y *= 2.03 } return a / t }

// The cut, in halves of the stone from its heart, one side drawn and turned over for the other.
const half = [
  "M0 -.80 L.075 -.66 L.235 -.545 C.17 -.555 .11 -.545 .072 -.52 L.06 -.27 L.30 -.235 L.40 -.225 L.375 -.34 L.62 -.245 L.90 -.185 L.62 -.135 L.385 -.045 L.405 -.15 L.30 -.15 L.066 -.115 L.07 .0 L0 .0 Z",
  "M0 -.10 L.066 -.10 C.085 .02 .19 .085 .315 .075 L.29 .015 L.49 .0 L.52 .035 L.40 .175 L.335 .125 C.21 .16 .11 .12 .075 .06 L.075 .24 L.155 .225 L.09 .285 L.08 .38 L.135 .385 L.075 .43 L.066 .56 L.15 .52 L.075 .64 L.05 .74 L0 .90 Z",
]
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}" viewBox="-1 -1 2 2"><rect x="-1" y="-1" width="2" height="2" fill="#000"/><g fill="#fff">${half.map((d) => `<path d="${d}"/><path d="${d}" transform="scale(-1 1)"/>`).join("")}</g></svg>`
const mask = await sharp(Buffer.from(svg)).removeAlpha().greyscale().raw().toBuffer()
// Its edges have crumbled, so the cut is read through a small wandering offset.
const cutAt = (x, y) => { const [i, j] = [Math.round(x + (fbm(x / 26, y / 26, 4) - 0.5) * 26), Math.round(y + (fbm(x / 26 + 40, y / 26, 4) - 0.5) * 26)]; return i < 0 || j < 0 || i >= N || j >= N ? 0 : mask[j * N + i] / 255 }
const raw = Buffer.alloc(N * N)
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) raw[y * N + x] = Math.round(cutAt(x, y) * 255)
const soft = async (blur) => sharp(raw, { raw: { width: N, height: N, channels: 1 } }).blur(blur).toColourspace("b-w").raw().toBuffer()
const [sharpCut, slope, wide] = [await soft(1.1), await soft(4), await soft(15)]
const high = new Float32Array(N * N)
const pits = new Float32Array(N * N)
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const i = y * N + x
  // Flaked in thin leaves, pitted by rain, and worn smooth where feet have gone over it.
  const leafed = fbm(x / 150, y / 95, 5), grain = fbm(x / 9, y / 7, 3), worn = fbm(x / 210 + 5, y / 210, 3)
  const pit = step(0.56, 0.68, fbm(x / 10 + 9, y / 7, 4)) * step(0.36, 0.66, worn + (grain - 0.5) * 0.3)
  pits[i] = pit
  high[i] = (Math.round(leafed * 9) / 9) * 0.3 + leafed * 0.9 + grain * 0.2 - pit * 0.42 - (slope[i] / 255) * 0.75 - (sharpCut[i] / 255) * 0.35
}
const [px, nm] = [Buffer.alloc(N * N * 3), Buffer.alloc(N * N * 3)]
const at = (x, y) => high[Math.min(N - 1, Math.max(0, y)) * N + Math.min(N - 1, Math.max(0, x))]
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const i = y * N + x
  const q = Math.hypot(x / N - 0.5, y / N - 0.5) * 2
  const [cut, near] = [step(0.25, 0.7, sharpCut[i] / 255), wide[i] / 255]
  const tone = 0.62 + 0.5 * fbm(x / 120 + 3, y / 120, 4) + 0.25 * (fbm(x / 6, y / 6, 2) - 0.5)
  const dirt = Math.min(1, pits[i] * 0.5 + step(0.88, 1.04, q + (fbm(x / 60, y / 60, 4) - 0.5) * 0.24) * 0.75 + near * (1 - cut) * 0.16)
  const [stone, soil, deep] = [[214, 210, 198], [62, 57, 48], [9, 8, 8]]
  const floor = 0.7 + 1.1 * fbm(x / 18, y / 40, 3)
  for (let j = 0; j < 3; j++) { const top = stone[j] * tone * (1 - dirt) + soil[j] * dirt; px[i * 3 + j] = Math.min(255, Math.max(0, top * (1 - cut) + deep[j] * floor * cut)) }
  const k = 3.4, [dx, dy] = [(at(x + 1, y) - at(x - 1, y)) * k, (at(x, y + 1) - at(x, y - 1)) * k]
  const l = Math.hypot(dx, dy, 1)
  nm[i * 3] = Math.round(127.5 - (dx * 127.5) / l); nm[i * 3 + 1] = Math.round(127.5 + (dy * 127.5) / l); nm[i * 3 + 2] = Math.round(127.5 + 127.5 / l)
}
for (const [name, data, quality] of [["lane-mark", px, 86], ["lane-mark-normal", nm, 90]]) { const info = await sharp(data, { raw: { width: N, height: N, channels: 3 } }).webp({ quality }).toFile(path.join(out, `${name}.webp`)); console.log(name, N, Math.round(info.size / 1000) + " kB") }
