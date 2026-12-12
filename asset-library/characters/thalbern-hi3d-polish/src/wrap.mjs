import sharp from "sharp"
import fs from "node:fs"
const unpack = async (file) =>
  sharp("work/" + file + ".webp")
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
const array = (l, name, type) =>
  new type(Uint8Array.from(fs.readFileSync("work/" + name + l + (type === Float32Array ? ".f32" : ".u32"))).buffer)
const clamp = (v, m) => Math.max(0, Math.min(m, v))
function pixel({ info: { width: w, height: h }, data }, s, t, c) {
  const x = clamp(s * w - 0.5, w - 1.01),
    y = clamp(t * h - 0.5, h - 1.01)
  const f = x % 1,
    g = y % 1,
    k = ((y | 0) * w + (x | 0)) * 3 + c
  return (1 - g) * ((1 - f) * data[k] + f * data[k + 3]) + g * ((1 - f) * data[k + w * 3] + f * data[k + w * 3 + 3])
}
const head = await unpack("face0"),
  old = await unpack("coat0"),
  skin = await unpack("skin0")
for (const l of [0, 1]) {
  const u = array(l, "wrap", Float32Array),
    T = array(l, "face", Uint32Array)
  const w = l ? 768 : 1440,
    h = l ? 704 : 1312,
    meta = { raw: { width: w, height: h, channels: 3 } }
  const b = Buffer.alloc(w * h * 3),
    n = Buffer.alloc(w * h * 3),
    used = new Uint8Array(w * h)
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i] * 7,
      j = T[i + 1] * 7,
      k = T[i + 2] * 7
    const x = u[a + 2] * w - 0.5,
      y = u[a + 3] * h - 0.5,
      x1 = u[j + 2] * w - 0.5,
      y1 = u[j + 3] * h - 0.5,
      x2 = u[k + 2] * w - 0.5,
      y2 = u[k + 3] * h - 0.5
    const det = (x1 - x) * (y2 - y) - (y1 - y) * (x2 - x)
    if (Math.abs(det) < 1e-6) continue
    const right = Math.max(x, x1, x2),
      bottom = Math.max(y, y1, y2)
    for (let Y = Math.ceil(Math.min(y, y1, y2)); Y <= bottom; Y++)
      for (let X = Math.ceil(Math.min(x, x1, x2)); X <= right; X++) {
        const f = ((X - x) * (y2 - y) - (Y - y) * (x2 - x)) / det,
          g = ((Y - y) * (x1 - x) - (X - x) * (y1 - y)) / det
        if (f < 0 || g < 0 || f + g > 1) continue
        const point = Y * w + X
        if (used[point] && det > 0) continue
        used[point] = 1
        const at = (c) => u[a + c] * (1 - f - g) + u[j + c] * f + u[k + c] * g
        const s = at(0),
          t = at(1),
          p = at(4),
          q = at(5),
          mix = at(6)
        for (let c = 0; c < 3; c++) {
          b[3 * point + c] = Math.round(pixel(old, s, t, c) * (1 - mix) + pixel(head, p, q, c) * mix)
          n[3 * point + c] = Math.round((c === 2 ? 255 : 128) * (1 - mix) + pixel(skin, p, q, c) * mix)
        }
      }
  }
  // Gutters for the mip chain at the hairline and below the chin.
  for (let d = 1; d <= 12; d++)
    for (let j = w; j < w * h - w; j++) {
      if (used[j]) continue
      for (const k of [j - 1, j + 1, j - w, j + w])
        if (used[k] && used[k] <= d) {
          used[j] = d + 1
          for (let c = 0; c < 3; c++) {
            b[j * 3 + c] = b[k * 3 + c]
            n[j * 3 + c] = n[k * 3 + c]
          }
          break
        }
    }
  await sharp(b, meta)
    .webp({ quality: l ? 88 : 94, smartSubsample: true })
    .toFile("work/head" + l + ".webp")
  await sharp(n, meta)
    .webp({ quality: 86 })
    .toFile("work/bump" + l + ".webp")
  await sharp("work/face" + l + ".webp")
    .extract(l ? { left: 128, top: 210, width: 384, height: 152 } : { left: 227, top: 374, width: 681, height: 262 })
    .webp({ quality: 97 })
    .toFile("work/iris" + l + ".webp")
}
