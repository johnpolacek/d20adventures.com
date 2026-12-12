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
  // Map the reference into one common iris atlas. Attenuate the
  // rectangular studio catchlights in pupil space. The wet surface gets
  // its own specular response when lit by the library.
  const bounds = { left: 227, top: 374, width: 681, height: 262 }
  const rgba = await sharp("work/face0.webp").extract(bounds).removeAlpha().raw().toBuffer()
  for (const cx of [164, 501]) {
    for (let y = 132; y < 154; y++)
      for (let x = cx - 17; x <= cx + 17; x++) {
        const k = 3 * (y * bounds.width + x)
        const glint = Math.exp(-((x - cx + 4) ** 2 + (y - 142) ** 2) / 8)
        const mask = clamp((rgba[k + 1] - 60) / 77, 1)
        for (let c = 0; c < 3; c++) {
          const tint = rgba[k + c]
          rgba[k + c] = Math.round(tint + (Math.min(198, 34 + tint * (0.115 + 0.55 * glint)) - tint) * mask)
        }
      }
  }
  // Paint the unused top band with unbroken skin. Match the portrait
  // exactly along the outermost loop, where it rejoins the brow.
  // Carry the brow shadow onto the unfolding lid without stretching
  // individual eyebrow hairs down the skin.
  const shadow = await sharp(head.data, { raw: head.info }).blur(5).raw().toBuffer({ resolveWithObject: true })
  const lids = array(l, "lid", Float32Array)
  for (const [start, count] of JSON.parse(fs.readFileSync("work/rings" + l + ".json"))) {
    const outer = start + 4 * (2 * count + 1)
    const u0 = lids[11 * outer + 6],
      u1 = lids[11 * (outer + count - 1) + 6]
    for (let x = 0; x < bounds.width; x++) {
      const s = 0.2 + (0.6 * (x + 0.5)) / bounds.width
      const q = (s - u0) / (u1 - u0)
      if (q < -0.1 || q > 1.1) continue
      const i = clamp(q * (count - 1), count - 1.001)
      const j = 11 * (outer + Math.floor(i))
      const h = lids[j + 1] + (lids[j + 12] - lids[j + 1]) * (i % 1) - 1681
      const edge = 0.37967 - h * 0.003935
      for (let y = 0; y < 50; y++) {
        const f = clamp((y + 0.5 - 6) / 9, 4)
        const a = Math.floor(f),
          b = Math.min(4, a + 1)
        const sample = (values) => values[a] + (values[b] - values[a]) * (f - a)
        const v = sample([0.449, 0.446, 0.437, 0.422, 0.41]) - 0.002 * (2 * q - 1)
        const mix = sample([0, 0, 0.04, 0.33, 0.78])
        const seam = clamp((f - 3.79) / 0.21, 1)
        for (let c = 0; c < 3; c++) {
          const skin = pixel(head, s, v, c)
          const shaded = skin + mix * (pixel(shadow, s, edge, c) - pixel(shadow, s, v, c))
          rgba[(y * bounds.width + x) * 3 + c] = Math.round(
            clamp((1 - seam) * shaded + seam * pixel(head, s, edge, c), 255),
          )
        }
      }
    }
  }
  await sharp(rgba, { raw: { width: bounds.width, height: bounds.height, channels: 3 } })
    .resize(l ? 384 : 681)
    .webp({ quality: 97, smartSubsample: true })
    .toFile("work/iris" + l + ".webp")
}
