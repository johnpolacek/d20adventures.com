// Resample the three camera projections into a continuous UV chart. Generate
// tangent-space detail normals from short-range contrast, never broad lighting.
import sharp from "sharp"
import { readFileSync } from "node:fs"
sharp.concurrency(2)
const src = (name) => sharp("art/" + name + ".png")
const pixels = async (name) => src(name).removeAlpha().raw().toBuffer({ resolveWithObject: true })
const face = await pixels("face"),
  side = await pixels("side"),
  rear = await pixels("rear")
function sample({ data, info: { width: w, height: h } }, x, y, c) {
  x = Math.max(0, Math.min(w - 1.001, x))
  y = Math.max(0, Math.min(h - 1.001, y))
  let a = x | 0,
    b = y | 0,
    i = (a + b * w) * 3 + c,
    j = i + 3 * w
  x -= a
  y -= b
  return ((1 - x) * data[i] + x * data[i + 3]) * (1 - y) + ((1 - x) * data[j] + x * data[j + 3]) * y
}
function wrap() {
  const buf = readFileSync("work/wrap.f32")
  const coords = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4)
  const out = Buffer.alloc(3584 * 1536 * 3)
  for (let j = 0, i = 0; j < coords.length; j += 8) {
    const x = coords[j],
      y = coords[j + 1],
      sx = coords[j + 2],
      sy = coords[j + 3],
      a = coords[j + 4],
      rx = coords[j + 5],
      ry = coords[j + 6],
      b = coords[j + 7]
    for (let c = 0; c < 3; c++)
      out[i++] = (1 - a) * sample(face, x, y, c) + a * ((1 - b) * sample(side, sx, sy, c) + b * sample(rear, rx, ry, c))
  }
  return sharp(out, { raw: { width: 3584, height: 1536, channels: 3 } })
}
async function maps(source, name, strength) {
  const {
    data,
    info: { width, height },
  } = await source.raw().toBuffer({ resolveWithObject: true })
  const raw = { width, height, channels: 3 }
  await sharp(data, { raw })
    .jpeg({ quality: 96, chromaSubsampling: "4:4:4" })
    .toFile("work/" + name + ".jpg")
  const grey = await sharp(data, { raw }).greyscale().raw().toBuffer()
  const soft = await sharp(data, { raw }).greyscale().blur(4).raw().toBuffer()
  const n = Buffer.alloc(data.length),
    surface = Buffer.alloc(data.length)
  function bump(i) {
    i = Math.max(0, Math.min(i, grey.length - 1))
    return (grey[i] - soft[i] * 0.76) * strength
  }
  for (let i = 0; i < grey.length; i++) {
    const x = bump(i - 1) - bump(i + 1),
      y = bump(i + width) - bump(i - width)
    const l = 127 / Math.hypot(x, y, 1)
    // More scatter on fibres, pores and recessed scars, less on worn edges.
    const row = Math.floor(i / width),
      col = i % width
    const f = name === "head",
      v = grey[i] - soft[i]
    const matte = f ? row < 390 || row > 1280 || Math.abs(col - 1792) > 785 : false
    const nose = f && Math.abs(col - 1792) < 145 && row > 735 && row < 1090
    const rough = f ? (matte ? 197 : nose ? 119 : 140) : 155 - 0.26 * (soft[i] - 75)
    const metal = f ? 0 : 218 + 0.46 * (soft[i] - 85)
    surface[3 * i] = 255
    surface[3 * i + 1] = Math.min(250, Math.max(70, rough - 0.66 * v))
    surface[3 * i + 2] = Math.min(255, Math.max(0, metal + 0.48 * v))
    n[i * 3] = 128 + x * l
    n[i * 3 + 1] = 128 + y * l
    n[i * 3 + 2] = 128 + l
  }
  await sharp(surface, { raw })
    .resize(Math.round(width * 0.5))
    .jpeg({ quality: 89 })
    .toFile("work/" + name + "-mr.jpg")
  await sharp(n, { raw })
    .jpeg({ quality: 89, chromaSubsampling: "4:4:4" })
    .toFile("work/" + name + "-n.jpg")
}
if (!process.argv.includes("--cloth")) await maps(wrap(), "head", 0.007)
const at = [
  ["card", 0, 0],
  ["back", 812, 0],
  ["coat", 1624, 0],
  ["side", 1624, 1312],
  ["face", 0, 1938],
  ["trim", 1090, 2570],
  ["rear", 2880, 1240],
]
at.push([null, 2880, 0])
const panels = await src("panels").resize(1208).png().toBuffer()
const atlas = sharp({ create: { width: 4096, height: 3458, channels: 3, background: "#332419" } }).composite(
  at.map(([key, left, top]) => ({ input: key ? "art/" + key + ".png" : panels, left, top })),
)
await maps(sharp(await atlas.png().toBuffer()).removeAlpha(), "kit", 0.014)
for (let key of ["card", "back"])
  await src(key)
    .webp({ quality: 93 })
    .toFile(key == "card" ? "front.webp" : "back.webp")
