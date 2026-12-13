import { fibres } from "../../thalbern-hi3d-polish/src/fibres.mjs"
// Condition the original atlas, retaining its painted seams. Use separate
// frequencies for relief and pigment so large painted shadows stay flat.
import sharp from "sharp"
sharp.concurrency(2)
sharp.cache(false)
const raw = (file) => sharp(file).removeAlpha().toColourspace("srgb")
const rgb = (v, w) => sharp(v, { raw: { width: w, height: v.length / (3 * w), channels: 3 } })
const sat = (v) => Math.max(0, Math.min(1, v)),
  byte = (v) => Math.round(255 * sat(v / 255))
async function emit(name, input, side, q) {
  const raw = await input.raw().toBuffer({ resolveWithObject: true })
  for (const [l, size] of side.entries()) {
    if (size === 0) continue
    await rgb(raw.data, raw.info.width)
      .resize(size)
      .webp({ quality: q - (l === 0 ? 0 : 6), smartSubsample: true })
      .toFile("work/" + name + l + ".webp")
  }
}
function normal(h, w) {
  const n = Buffer.alloc(h.length * 3)
  for (let i = w + 1; i < h.length - w - 1; i++) {
    const dx = h[i - 1] - h[i + 1],
      dy = h[i + w] - h[i - w],
      d = 127 / Math.sqrt(1 + dx * dx + dy * dy)
    n[3 * i] = byte(128 + dx * d)
    n[3 * i + 1] = byte(128 + dy * d)
    n[3 * i + 2] = byte(128 + d)
  }
  return rgb(n, w)
}
const mean = (b, i) => 0.26 * b[i] + 0.6 * b[i + 1] + 0.14 * b[i + 2]
const fineArt = "../thalbern-hi3d-polish/art/surfaces.png"
const size = (await sharp(fineArt).metadata()).width
const patch = (x, y, w = 512) =>
  raw(fineArt)
    .extract({
      left: Math.floor((size * x) / 2) + 22,
      top: Math.floor((size * y) / 2) + 22,
      width: Math.floor(size / 2) - 44,
      height: Math.floor(size / 2) - 44,
    })
    .resize(w)
async function face() {
  const file = "../thalbern-hi3d-polish/art/portrait.png"
  const {
    data: b,
    info: { width: w, height: h },
  } = await raw(file).raw().toBuffer({ resolveWithObject: true })
  const soft = await raw(file).blur(3).raw().toBuffer()

  const bump = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const k = i * 3,
      y = ((i / w) | 0) / h,
      x = (i % w) / w,
      r = Math.abs(x - 0.493)
    const relief = mean(b, k) - mean(soft, k)

    const eye = sat((0.033 - Math.abs(y - 0.377)) * 87) * sat((0.085 - Math.abs(r - 0.148)) * 60)
    const brow = sat((0.05 - Math.abs(y - 0.349)) * 80) * sat((0.115 - Math.abs(r - 0.148)) * 48)
    bump[i] = (0.0028 * mean(b, k) + relief * 0.005) * (1 - 0.94 * eye)
    for (let c = 0; c < 3; c++) {
      const a = b[k + c] * (0.964 + 0.23 * eye + 0.08 * brow) + relief * 0.1 + 3
      b[k + c] = byte(a)
    }
  }
  await emit("face", rgb(b, w), [w, 640, 0], 95)
  await emit("skin", normal(bump, w), [w, 460, 0], 87)
}
async function body() {
  const file = "work/colour.png",
    w = 4096
  const b = await raw(file).resize(w).raw().toBuffer(),
    rm = await raw("work/surface.png").resize(w).raw().toBuffer()
  const soft = await raw(file).resize(w).blur(3.1).raw().toBuffer()
  const relief = new Float32Array(w * w)
  const details = []
  for (const [x, y] of [
    [1, 0],
    [0, 1],
    [1, 1],
    [0, 0],
  ]) {
    const img = await patch(x, y).greyscale().raw().toBuffer()
    const dull = await patch(x, y).blur(7).greyscale().raw().toBuffer()
    details.push(Float32Array.from(img, (v, i) => v - dull[i]))
  }
  for (let y = 0, i = 0; y < w; y++) {
    for (let x = 0; x < w; x++, i++) {
      const k = 3 * i,
        R = b[k],
        G = b[k + 1],
        B = b[k + 2],
        a = mean(b, k)
      const met = sat((rm[k + 2] - 82) / 130) * sat((105 - (R - B) * 4) / 65)
      // Separate the blue-black cowl from brown leather and warmer wool.
      const skin = sat((R - 122) / 47) * sat((R - G - 16) / 18) * sat((G - 72) / 35)
      const scarf = sat((G - R + 1) / 3) * sat((B - R + 2) / 6) * sat((56 - R) / 16) * sat((R - 8) / 9)
      const wool = sat((G - B - 2) / 5) * sat((G - R + 10) / 7) * (1 - met)
      const fabric = Math.max(scarf, wool)
      const hair = sat((34 - R) / 16) * sat((B - R + 4) / 6) * (1 - fabric)
      const worn = sat((a - 46) / 32)
      // Mirror the grain at the tile edges. The large seams come from the
      // source and use the same UVs at all three distances.
      const t = (y & 512 ? 511 - (y & 511) : y & 511) * 512 + (x & 512 ? 511 - (x & 511) : x & 511)
      const dark = details[0][t] * (1 - worn) + details[1][t] * worn
      const grain =
        ((dark * (1 - fabric) + details[2][t] * fabric) * (1 - hair) + details[3][t] * hair) *
        (1 - skin * 0.89) *
        (1 - met * 0.65)
      const d = a - mean(soft, k)
      const high = d * 0.75 + grain * 0.67 * sat((a + 20) / 54)
      const leather = (1 - fabric) * (1 - skin) * (1 - met)
      const tone = (1 - 0.21 * skin) * (1 - 0.22 * sat((a - 83) / 72) * leather)
      const lift = 17 * scarf + 1 * wool
      b[k] = byte((R + high + lift) * tone * (1.045 + 0.06 * leather - 0.056 * fabric))
      b[k + 1] = byte((G + high + lift) * tone * (1.015 + 0.056 * fabric))
      b[k + 2] = byte((B + high + lift) * tone * (0.986 + 0.04 * skin - 0.085 * fabric))
      relief[i] = d * 0.014 + a * 0.003 + grain * 0.007
      rm[k] = 255
      rm[k + 1] = byte(166 + 0.28 * (rm[k + 1] - 162) + fabric * 44 - met * 49 + skin * 5 - 1.02 * grain - 0.54 * d)
      rm[k + 2] = byte(218 * met)
    }
  }
  fibres(w, b, relief, rm, details[3])
  await emit("coat", rgb(b, w), [4096, 1536, 0], 82)
  await emit("finish", rgb(rm, w), [1536, 768, 0], 77)
  const n = await normal(relief, w).resize(2560).raw().toBuffer()
  const original = await raw("work/normal.png").resize(2560).raw().toBuffer()
  for (let i = 0; i < n.length; i += 3) {
    const dx = n[i] - 128 + 0.76 * (original[i] - 128)
    const dy = n[i + 1] - 128 + 0.76 * (original[i + 1] - 128)
    const d = 127 / Math.hypot(dx, dy, 127)
    n[i] = byte(128 + d * dx)
    n[i + 1] = byte(128 + d * dy)
    n[i + 2] = byte(128 + d * 127)
  }
  await emit("grain", rgb(n, 2560), [2400, 1024, 0], 79)
}
await face()
if (!process.argv.includes("face")) await body()
