// The pictures in Opus 5.6's hideout for Silverhand (public/stage/textures/den-*): oilskin creased by years of being thrown
// over things, old sail with a lamp behind it, and the cold off the harbour that shows through every seam. Each is drawn
// here from nothing. The oilskin repeats without a seam.
//
//   node scripts/stage-textures-hideout.mjs [folder to write to]
import path from "node:path"
import sharp from "sharp"

const out = process.argv[2] ?? "public/stage/textures"
const lerp = (a, b, t) => a + (b - a) * t
const mix = (a, b, t) => a.map((x, i) => lerp(x, b[i], t))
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
// Cloth that has been crushed and shaken out: flats at all angles, meeting along soft folds. Gives height and how near a fold is.
const crush = (u, v, n, seed) => {
  const [i, j] = [Math.floor(u * n), Math.floor(v * n)]
  const near = []
  for (let q = -2; q <= 2; q++) for (let k = -2; k <= 2; k++) {
    const [x, y] = [(((i + k) % n) + n) % n, (((j + q) % n) + n) % n]
    const [dx, dy] = [u * n - (i + k + hash(x + seed, y)), v * n - (j + q + hash(x, y + seed))]
    near.push([dx * dx + dy * dy, (hash(x + seed * 3, y + 7) - 0.5) * dx + (hash(x + 5, y + seed * 3) - 0.5) * dy])
  }
  near.sort((a, b) => a[0] - b[0])
  const w = near.slice(0, 6).map(([d]) => Math.exp(-9 * (d - near[0][0])))
  const t = w.reduce((a, b) => a + b, 0)
  return [near.slice(0, 6).reduce((a, [, h], k) => a + h * w[k], 0) / t, step(0.22, 0, Math.sqrt(near[1][0]) - Math.sqrt(near[0][0]))]
}

async function make(name, W, H, spot, { bump = 0, quality = 86 } = {}) {
  const px = Buffer.alloc(W * H * 3)
  const high = new Float32Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [r, g, b, h = 0] = spot(x / W, y / H)
    high[y * W + x] = h
    for (const [k, c] of [r, g, b].entries()) px[(y * W + x) * 3 + k] = Math.min(255, Math.max(0, Math.round(c)))
  }
  const save = async (file, data, q) => { const info = await sharp(data, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: q }).toFile(path.join(out, `${file}.webp`)); console.log(file, `${info.width}x${info.height}`, info.size) }
  await save(name, px, quality)
  if (!bump) return
  const nm = Buffer.alloc(W * H * 3)
  const at = (x, y) => high[((y + H) % H) * W + ((x + W) % W)]
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [dx, dy] = [(at(x + 1, y) - at(x - 1, y)) * bump, (at(x, y + 1) - at(x, y - 1)) * bump]
    const l = Math.hypot(dx, dy, 1)
    const i = (y * W + x) * 3
    nm[i] = Math.round(127.5 - (dx * 127.5) / l); nm[i + 1] = Math.round(127.5 + (dy * 127.5) / l); nm[i + 2] = Math.round(127.5 + 127.5 / l)
  }
  await save(`${name}-normal`, nm, 88)
}

// Oilskin: linen soaked black in linseed and lampblack, rubbed pale along its folds, salt dried in the hollows.
await make("den-oilskin", 1024, 1024, (u, v) => {
  const [x, y] = [u + 0.02 * (fbm(u, v, 6, 3, 21) - 0.5), v + 0.02 * (fbm(u, v, 6, 3, 25) - 0.5)]
  const [[h1, f1], [h2, f2], [h3, f3]] = [crush(x, y, 5, 11), crush(x, y, 13, 23), crush(x, y, 31, 37)]
  const lay = fbm(u, v, 5, 5, 2)
  const salt = step(0.56, 0.74, fbm(u, v, 7, 5, 31))
  const wear = step(0.35, 0.7, fbm(u, v, 9, 4, 44))
  const weave = 0.5 + 0.25 * Math.sin(u * Math.PI * 2 * 256) + 0.25 * Math.sin(v * Math.PI * 2 * 256)
  let c = mix([58, 64, 58], [112, 112, 94], lay)
  c = mix(c, [172, 160, 128], (f1 * 0.34 + f2 * 0.26 + f3 * 0.1) * wear)
  c = mix(c, [138, 148, 144], salt * 0.34)
  return [...c.map((q) => q * (0.86 + 0.14 * weave)), h1 * 9 + h2 * 3.4 + h3 * 1.1 + weave * 0.03]
}, { bump: 5 })

// Sail with a lantern hung behind it: the weave and the seams stand dark in the light, and the lamp's cage shows as a shadow.
await make("den-sail", 1024, 1024, (u, v) => {
  const [x, y] = [u - 0.3, v - 0.33]
  const d = Math.hypot(x, y * 1.12)
  const heat = 1.1 * Math.exp(-((d / 0.085) ** 1.6)) + 0.62 * Math.exp(-((d / 0.24) ** 1.5)) + 0.2 * Math.exp(-((d / 0.52) ** 2))
  // Thread by thread, some spun thick and some thin.
  const thread = 0.9 + 0.2 * (fbm(u * 0.05, v, 230, 1, 4) - 0.5) + 0.2 * (fbm(u, v * 0.05, 230, 1, 9) - 0.5) + 0.08 * (fbm(u, v, 60, 2, 4) - 0.5)
  let through = thread * (0.7 + 0.55 * fbm(u, v, 6, 5, 8))
  // Two cloths lapped at each seam let half as much through, with a row of stitches either side.
  for (const s of [0.115, 0.545, 0.93]) {
    const off = Math.abs(u - s + 0.004 * Math.sin(v * 9))
    through *= 1 - 0.5 * step(0.017, 0.013, off)
    if (Math.abs(off - 0.0145) < 0.0022 && (v * 60) % 1 < 0.6) through *= 0.45
  }
  // Mends, and the tide marks of a wet stowage.
  for (const [px, py, w, h, t] of [[0.72, 0.56, 0.075, 0.06, 0.2], [0.42, 0.78, 0.06, 0.085, -0.12]]) {
    const [a, b] = [(u - px) * Math.cos(t) + (v - py) * Math.sin(t), (v - py) * Math.cos(t) - (u - px) * Math.sin(t)]
    if (Math.abs(a) < w && Math.abs(b) < h) through *= Math.abs(a) > w - 0.006 || Math.abs(b) > h - 0.006 ? 0.45 : 0.62
  }
  const tide = Math.exp(-(((fbm(u, v, 3, 4, 14) - 0.52) / 0.012) ** 2))
  through *= 1 - 0.13 * tide
  // The lantern itself, a hand behind the cloth: its cap, base and bars are soft shadows.
  const cage = Math.max(step(0.066, 0.034, Math.abs(x) + 0.35 * Math.max(0, -(y + 0.07))) * step(0.036, 0.004, Math.abs(y + 0.088)), step(0.058, 0.03, Math.abs(x)) * step(0.03, 0.002, Math.abs(y - 0.088)), 0.55 * step(0.1, 0.07, Math.abs(y)) * Math.max(...[-0.034, 0.034].map((q) => step(0.015, 0.001, Math.abs(x - q)))))
  const k = heat * through * (1 - 0.62 * cage)
  const amber = mix([150, 52, 10], [255, 176, 74], Math.min(1, k * 1.15))
  const hot = mix(amber, [255, 228, 160], step(0.85, 1.5, k))
  return hot.map((c, i) => c * Math.min(1, k) + [8, 7, 6][i] * through)
}, { quality: 90 })

// The harbour's own light, off the water: brightest low, gone by the eaves.
await make("den-night", 64, 256, (u, v) => {
  const low = v ** 1.4
  const edge = 1
  const lap = 0.75 + 0.5 * fbm(u * 0.2, v, 12, 3, 6)
  return mix([10, 28, 38], [92, 190, 200], low * 0.85 * lap).map((c) => c * edge)
}, { quality: 90 })

// A dip with its own flame over it: clean wax lit through at the top, and below it the cold brown runs of older candles,
// their upper edge in tongues.
await make("den-candle", 256, 512, (u, v) => {
  const tongue = 0.52 + 0.2 * (fbm(u, 0.3, 7, 2, 21) - 0.5) + 0.05 * (fbm(u, 0.7, 18, 2, 22) - 0.5)
  const old = step(tongue - 0.012, tongue + 0.012, v)
  const lip = Math.exp(-(((v - tongue) / 0.016) ** 2))
  const lit = mix(mix([255, 232, 176], [255, 188, 104], step(0, 0.2, v)), [206, 112, 46], step(0.2, 0.56, v))
  const cold = mix(mix([98, 66, 34], [50, 42, 28], step(tongue, 0.75, v)), [176, 124, 70], 0.75 * step(0.54, 0.66, fbm(u, v * 0.12, 16, 3, 24)))
  return mix(mix(lit, cold, old), [246, 176, 96], lip * 0.5).map((q) => q * (0.86 + 0.24 * fbm(u, v, 9, 4, 23)))
}, { quality: 90 })
