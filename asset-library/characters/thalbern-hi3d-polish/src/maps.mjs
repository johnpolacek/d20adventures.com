import { fibres } from "./fibres.mjs"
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
const fineArt = "art/surfaces.png"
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
  const file = "art/portrait.png"
  const {
    data: b,
    info: { width: w, height: h },
  } = await raw(file).raw().toBuffer({ resolveWithObject: true })
  const soft = await raw(file).blur(3).raw().toBuffer()
  const old = await raw("work/patch.webp").resize(w, h, { fit: "fill" }).raw().toBuffer()
  const bump = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const k = i * 3,
      y = ((i / w) | 0) / h,
      x = (i % w) / w,
      r = Math.abs(x - 0.493)
    const relief = mean(b, k) - mean(soft, k)
    const edge = sat(Math.max((0.088 - y) * 18, (r - 0.31) * 10, (y - 0.807) * 13))
    const eye = sat((0.033 - Math.abs(y - 0.377)) * 87) * sat((0.085 - Math.abs(r - 0.148)) * 60)
    const brow = sat((0.05 - Math.abs(y - 0.349)) * 80) * sat((0.115 - Math.abs(r - 0.148)) * 48)
    bump[i] = (0.0028 * mean(b, k) + relief * 0.005) * (1 - 0.94 * eye)
    for (let c = 0; c < 3; c++) {
      const a = b[k + c] * (0.964 + 0.23 * eye + 0.08 * brow) + relief * 0.1 + 3
      b[k + c] = byte(a + edge * 0.87 * (old[k + c] * 0.92 - a))
    }
  }
  await emit("face", rgb(b, w), [w, 640, 0], 95)
  await emit("skin", normal(bump, w), [w, 460, 0], 87)
}
async function body() {
  const file = "work/colour.webp",
    w = 4096
  const b = await raw(file).raw().toBuffer(),
    rm = await raw("work/surface.webp").raw().toBuffer()
  const soft = await raw(file).blur(3.1).raw().toBuffer()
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
      const skin = sat((R - 110) / 42) * sat((R - G - 12) / 19)
      const fabric = sat((G - B - 1) / 6) * sat((G - R + 9) / 9) * (1 - met)
      const hair = sat((31 - R) / 16) * sat((B - R + 5) / 6)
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
      const high = d * 0.68 + grain * 0.56 * sat((a + 12) / 55)
      b[k] = byte((R + high) * (1.047 - 0.12 * skin - 0.08 * fabric) + 0.04 * worn * R)
      b[k + 1] = byte((G + high) * (1.012 - 0.1 * skin + fabric * 0.052))
      b[k + 2] = byte((B + high) * (0.979 - 0.08 * skin - 0.035 * fabric) + hair * 1.4)
      relief[i] = d * 0.014 + a * 0.003 + grain * 0.006
      rm[k] = 255
      rm[k + 1] = byte(151 + 0.33 * (rm[k + 1] - 162) + fabric * 44 - met * 49 + skin * 5 - 1.02 * grain - 0.54 * d)
      rm[k + 2] = byte(218 * met)
    }
  }
  fibres(w, b, relief, rm, details[3])
  await emit("coat", rgb(b, w), [4096, 1536, 0], 86)
  await emit("finish", rgb(rm, w), [1536, 768, 0], 77)
  await emit("grain", normal(relief, w), [2560, 1024, 0], 80)
}
await face()
if (!process.argv.includes("face")) await body()
