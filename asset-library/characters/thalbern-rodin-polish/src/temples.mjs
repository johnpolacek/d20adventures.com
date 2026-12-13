// Work on the cylindrical chart. The front portrait only contains a few
// pixels between the cheekbone and the ear. Fill that interval with skin
// grain and beard fibres sampled at their native scale from the same plate.
import sharp from "sharp"
import fs from "node:fs"
const clamp = (x) => Math.max(0, Math.min(1, x))
function smooth(a, b, x) {
  const k = clamp((x - a) / (b - a))
  return k * k * (3 - 2 * k)
}
const byte = (x) => Math.round(255 * clamp(x / 255))
const mirror = (x) => Math.abs(((x + 200) % 2) - 1)
const portrait = sharp("work/face0.webp").removeAlpha()
const {
  data: source,
  info: { width: W, height: H },
} = await portrait.clone().raw().toBuffer({ resolveWithObject: true })
const low = await portrait.clone().blur(6).raw().toBuffer()
for (const l of [0, 1]) {
  const { data: b, info: raw } = await sharp("work/head" + l + ".webp")
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const normal = await sharp("work/bump" + l + ".webp")
    .removeAlpha()
    .raw()
    .toBuffer()
  const { width: w, height: h } = raw
  const depth = new Float32Array(w * h)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = 3 * (j * w + i)
      const x = ((i + 0.5) / w - 0.5) * 253
      const a = Math.abs(x),
        y = 1772 - ((j + 0.5) / h) * 231
      const f = smooth(46, 83, a) * smooth(121, 104, a) * smooth(1758, 1727, y) * smooth(1555, 1588, y)
      if (!f || b[k] < 12) continue
      const noise = Math.sin(0.66 * x + Math.cos(0.41 * y)) * 0.9 + Math.sin(1.4 * y - x * 0.3) * 0.56
      const u = 0.353 + 0.28 * mirror(0.016 * x + 0.015 * y + 0.007 * noise)
      const v = 0.196 + 0.061 * mirror(0.052 * y - 0.015 * x + 0.025 * noise)
      const pore = 3 * (Math.floor(v * H) * W + Math.floor(u * W))
      const grit = source[pore + 1] - low[pore + 1]
      const beardTop = 1579 + 0.81 * a + 0.8 * noise + 3 * Math.cos(x * 0.11)
      const beard = smooth(beardTop + 7, beardTop - 7, y) * smooth(1561, 1587, y)
      const beardU = 0.493 + Math.sign(x) * (0.139 + 0.038 * mirror(0.11 * x + 0.044 * y + 0.021 * noise))
      const beardV = 0.69 + 0.052 * mirror(0.078 * y - 0.033 * x + 0.028 * noise)
      const hair = 3 * (Math.floor(beardV * H) * W + Math.floor(beardU * W))
      const strand = source[hair + 1] - low[hair + 1]
      const skin = smooth(60, 128, b[k]) * smooth(7, 28, b[k] - b[k + 2])
      const sideburn = smooth(121, 100, a) * smooth(94, 110, a + noise) * smooth(1631, 1678, y)
      const patch = smooth(57, 79, a) * smooth(110, 93, a) * smooth(1703, 1682, y) * smooth(1624, 1642, y)
      const tone = [176, 123, 97]
      const grain = f * (skin * (1 - beard) * grit * 0.47 + beard * strand * 0.88)
      for (let c = 0; c < 3; c++) {
        let value = b[k + c]
        value += (tone[c] - value) * skin * (0.27 * f + 0.45 * patch)
        value -= f * skin * sideburn * [72, 55, 38][c]
        value += beard * f * ([84, 63, 53][c] - value) * 0.67
        b[k + c] = byte(value + grain)
      }
      depth[j * w + i] = grain * (l ? 0.003 : 0.0055)
    }
  for (let i = w + 1; i < w * (h - 1) - 1; i++) {
    const dx = (normal[3 * i] - 128) / 127 + depth[i - 1] - depth[i + 1]
    const dy = (normal[3 * i + 1] - 128) / 127 + depth[i + w] - depth[i - w]
    const q = 127 / Math.hypot(dx, dy, 1)
    normal[3 * i] = byte(128 + dx * q)
    normal[3 * i + 1] = byte(128 + dy * q)
    normal[3 * i + 2] = byte(128 + q)
  }
  for (const [key, data] of [
    ["head", b],
    ["bump", normal],
  ]) {
    const buffer = await sharp(data, { raw })
      .webp({ quality: key === "head" ? 96 : 88, smartSubsample: true })
      .toBuffer()
    fs.writeFileSync("work/" + key + l + ".webp", buffer)
  }
}
