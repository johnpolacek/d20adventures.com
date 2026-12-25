// The pictures on the front of Opus 5.6's Black Market (public/stage/textures/mkt-*): old stone with ochre limewash coming
// off it, a carved band, stained gold cloth and the smoke inside the door. The stone starts from quay-slab and the carving
// from quay-carving, so both keep those files' own normal maps. The rest is drawn here from nothing.
//
//   node scripts/stage-textures-market.mjs [folder to write to]
import path from "node:path"
import sharp from "sharp"

const dir = "public/stage/textures"
const out = process.argv[2] ?? dir
const lerp = (a, b, t) => a + (b - a) * t
const mix = (a, b, t) => a.map((x, i) => lerp(x, b[i], t))
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295 }
// Smooth noise, 0 to 1, that comes round again after `n` cells across and `m` down.
const noise = (x, y, n, m, seed = 0) => {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  let [u, v] = [x - i, y - j]
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
  const at = (a, b) => hash((((i + a) % n) + n) % n + seed * 131, (((j + b) % m) + m) % m + seed * 57)
  return lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), v)
}
const fbm = (u, v, n, m, octaves, seed = 0) => { let [a, k, t] = [0, 0.5, 0]; for (let o = 0; o < octaves; o++) { a += noise(u * n, v * m, n, m, seed + o) * k; t += k; k *= 0.5; n *= 2; m *= 2 } return a / t }
const near = (a, b, w) => Math.exp(-(((a - b) / w) ** 2))

async function make(name, W, H, spot, quality = 88) {
  const px = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const [k, c] of spot(x / W, y / H, x, y).entries()) px[(y * W + x) * 3 + k] = Math.min(255, Math.max(0, Math.round(c)))
  const info = await sharp(px, { raw: { width: W, height: H, channels: 3 } }).webp({ quality }).toFile(path.join(out, `${name}.webp`))
  console.log(name, `${info.width}x${info.height}`, info.size)
}
const grey = async (file) => { const { data, info } = await sharp(path.join(dir, file)).greyscale().raw().toBuffer({ resolveWithObject: true }); return { at: (x, y) => data[y * info.width * info.channels + x * info.channels] / 255, W: info.width, H: info.height } }

// Ochre limewash over blue-grey stone. It has flaked to the bare face in patches, each with a dark lip, and rain and rust
// have run down what is left.
const slab = await grey("quay-slab.webp")
const STONE = [[47, 50, 50], [84, 88, 85], [122, 124, 115]]
const WASH = [[94, 70, 41], [148, 114, 68], [190, 156, 102]]
const three = ([a, b, c], t) => (t < 0.5 ? mix(a, b, t * 2) : mix(b, c, t * 2 - 1))
const washed = (u, v, L) => {
  const big = 0.62 * fbm(u + 0.04 * (fbm(u, v, 9, 9, 3, 61) - 0.5), v, 4, 4, 6, 3) + 0.38 * fbm(u, v, 11, 11, 4, 5)
  // It wears away in scratches and rubbed places more than in clean flakes.
  const worn = big + 0.2 * (fbm(u, v, 32, 32, 4, 17) - 0.5) + 0.16 * (fbm(u, v, 90, 22, 3, 19) - 0.5) + (L - 0.62) * 0.3
  const held = step(0.4, 0.62, worn)
  const lip = near(worn, 0.46, 0.012)
  const k = step(0.42, 0.82, L)
  let c = three(STONE, 0.15 + 0.7 * k * (0.6 + 0.6 * fbm(u, v, 6, 6, 4, 8)))
  // Where it was scrubbed thin the stone shows through the wash.
  const thin = step(0.5, 0.72, fbm(u, v, 14, 14, 4, 29))
  c = mix(c, three(WASH, 0.1 + 0.8 * k * (0.55 + 0.7 * fbm(u, v, 5, 5, 4, 12))), held * (0.94 - 0.6 * thin))
  c = mix(c, [46, 42, 36], lip * 0.22)
  const run = step(0.58, 0.8, fbm(u, v, 26, 3, 4, 41)) * step(0.4, 0.6, fbm(u, v, 5, 4, 3, 47))
  c = mix(c, [58, 50, 44], run * 0.5)
  c = mix(c, [102, 78, 52], step(0.62, 0.78, fbm(u, v, 9, 6, 4, 53)) * 0.36)
  return c.map((q) => q * lerp(0.5, 1.12, step(0.3, 0.8, L)))
}
await make("mkt-wall", slab.W, slab.H, (u, v, x, y) => washed(u, v, slab.at(x, y)))

// The carved band, in the same stone, black in its hollows.
const cut = await grey("quay-carving.webp")
const soft = await (async () => { const { data, info } = await sharp(path.join(dir, "quay-carving.webp")).greyscale().blur(9).raw().toBuffer({ resolveWithObject: true }); return (x, y) => data[y * info.width * info.channels + x * info.channels] / 255 })()
await make("mkt-carve", cut.W, cut.H, (u, v, x, y) => {
  const L = cut.at(x, y)
  const c = washed(u, v * 0.5, 0.62 + 0.24 * L)
  // Rubbed or rendered over for a hand's breadth here and there, until the scroll is only a stain.
  const gone = Math.max(0.3, step(0.44, 0.6, fbm(u, v, 6, 2, 4, 111)) * 0.92)
  const foot = step(0.03, 0.3, soft(x, y) - L) * (1 - gone)
  const lip = step(0.05, 0.28, L - soft(x, y)) * (1 - gone)
  return mix(c, [52, 50, 45], foot * 0.72).map((q) => q * (0.94 + 0.3 * lip))
})

// Cloth that was gold once. Water has come down it from the rail and dried in tides, and the sun has had the rest.
await make("mkt-curtain", 1024, 2048, (u, v) => {
  const weave = 0.5 + 0.22 * Math.sin(u * Math.PI * 2 * 300 + 7 * noise(u * 24, v * 60, 24, 60, 5)) + 0.22 * Math.sin(v * Math.PI * 2 * 600 + 7 * noise(u * 40, v * 24, 40, 24, 6))
  const slub = fbm(u, v, 180, 24, 2, 2) * 0.6 + fbm(u, v, 14, 420, 2, 7) * 0.4
  let c = mix([140, 113, 73], [186, 157, 105], fbm(u, v, 5, 4, 5, 3))
  // Bleached down the folds that stood out to the light.
  c = mix(c, [208, 182, 134], step(0.48, 0.74, fbm(u, v, 13, 2, 4, 13)) * 0.6)
  // A few long brown runs from the rail.
  const wander = u + 0.02 * (fbm(u, v, 4, 6, 3, 19) - 0.5)
  c = mix(c, [142, 100, 50], step(0.5, 0.7, fbm(wander, v, 18, 2, 4, 23)) * 0.66)
  c = mix(c, [74, 62, 46], step(0.56, 0.74, fbm(wander + 0.31, v, 22, 2, 4, 24)) * 0.55)
  // Soot, worked down every fold in long narrow lines.
  c = mix(c, [66, 60, 48], step(0.54, 0.74, fbm(u + 0.006 * (fbm(u, v, 6, 5, 3, 67) - 0.5), v, 60, 3, 4, 71)) * 0.5)
  // Broad old water stains, brown and then grey, gone soft at their edges.
  c = mix(c, [122, 90, 52], step(0.46, 0.66, fbm(u, v, 3, 3, 5, 97)) * 0.58)
  c = mix(c, [112, 114, 96], step(0.5, 0.7, fbm(u, v, 3, 5, 5, 101)) * 0.55)
  // Tide marks: a dark rim round each place that was wet.
  const wet = fbm(u, v, 4, 6, 5, 31)
  c = mix(c, [118, 92, 56], step(0.52, 0.58, wet) * 0.25)
  c = mix(c, [82, 60, 36], near(wet, 0.525, 0.008) * 0.42 * step(0.4, 0.6, fbm(u, v, 7, 9, 3, 83)))
  // Rubbed through to a grey thread here and there.
  c = mix(c, [148, 132, 102], step(0.6, 0.76, fbm(u, v, 24, 7, 5, 89)) * 0.4)
  // Mildew, in a few small brown freckles.
  const crowd = step(0.62, 0.74, fbm(u, v, 5, 9, 4, 37))
  c = mix(c, [58, 52, 40], step(0.6, 0.7, fbm(u, v, 70, 140, 2, 43)) * crowd * 0.62)
  // The street, up from the hem.
  c = mix(c, [78, 68, 50], step(0.55, 1.05, v + 0.24 * (fbm(u, v, 9, 6, 4, 59) - 0.5)) * 0.62)
  return c.map((q) => q * (0.86 + 0.04 * weave + 0.2 * (slub - 0.35)))
}, 84)

// What hangs in the dark behind it: slow smoke, blue where the lane's light gets into it.
await make("mkt-murk", 512, 768, (u, v) => {
  const [p, q] = [u + 0.5 * (fbm(u, v, 2, 2, 5, 71) - 0.5), v + 0.7 * (fbm(u, v, 2, 2, 5, 73) - 0.5)]
  const [a, b] = [p + 0.3 * (fbm(p, q, 4, 3, 4, 79) - 0.5), q + 0.4 * (fbm(p, q, 4, 3, 4, 81) - 0.5)]
  const wisp = step(0.24, 0.8, 0.72 * fbm(a, b, 3, 4, 6, 77) + 0.28 * fbm(a + 0.3 * b, b, 7, 9, 4, 91))
  // It thins toward the top and each side, and never quite goes.
  const high = lerp(0.55, 1, step(0, 0.35, v)) * lerp(0.4, 1, step(0, 0.3, u) * step(1, 0.7, u))
  return mix([13, 17, 19], [84, 97, 100], (0.18 + 0.82 * wisp) * high * 0.92)
}, 88)
