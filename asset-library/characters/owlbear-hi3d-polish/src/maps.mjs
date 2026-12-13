import sharp from "sharp"
import { raster } from "./mesh.mjs"
export const clamp = (x) => Math.min(1, Math.max(0, x))
const byte = (x) => Math.round(clamp(x / 255) * 255)
const size = 4096
const raw = { width: size, height: size, channels: 3 }
export async function bake(m) {
  const plate = await sharp("art/portrait.png").removeAlpha().raw().toBuffer()
  const under = await sharp(plate, { raw: { width: 1254, height: 1254, channels: 3 } })
    .blur(6)
    .raw()
    .toBuffer()
  const coat = await sharp(m.mat.getBaseColorTexture().getImage()).removeAlpha().raw().toBuffer()
  const soft = await sharp(coat, { raw }).blur(4).raw().toBuffer()
  const height = Buffer.alloc(size * size),
    rough = Buffer.alloc(size * size),
    normal = Buffer.alloc(coat.length)
  // In front projection, the ear tips reach row zero and the eyes sit at row 414.
  const { pos, uv } = m
  const projected = pos.map(([x, y, z]) => [x * 1250, (1 - y) * 1250, z * 1250])
  raster(
    m,
    uv.map(([u, v]) => [u * size - 0.5, v * size - 0.5]),
    size,
    (k, a, b, c, A, B, C) => {
      const p = projected[a],
        q = projected[b],
        r = projected[c]
      const x = A * p[0] + B * q[0] + C * r[0],
        y = A * p[1] + B * q[1] + C * r[1],
        z = A * p[2] + B * q[2] + C * r[2],
        ax = Math.abs(x)
      const j = k * 3,
        red = coat[j],
        green = coat[j + 1],
        blue = coat[j + 2]
      const disc = clamp((240 - ax) / 48) * clamp((y - 208) / 110) * clamp((686 - y) / 85) * clamp((z - 139) / 53)
      const beak = clamp((43 - ax) / 12) * clamp((y - 437) / 25) * clamp((607 - y) / 26) * clamp((z - 258) / 24)
      const claw = (y > 2290 || (ax > 540 && y > 1390)) && red >= blue - 3 && green < 118
      const horn = Math.max(beak, claw ? 1 : 0)
      // Comb the coat away from the sternum and down the forelimbs.
      const flow = ax > 325 ? 0.48 : 0.115
      const strand = ax - flow * y + 6 * Math.sin(y * 0.035 + z * 0.03) + z * 0.81
      const fibre = (Math.sin(strand * 3.1) + Math.cos(strand * 1.7 + y * 0.033) + Math.sin(strand * 4.7 + z * 0.23)) * 5
      // Transfer high frequency feather structure from the neck, mirrored at tile boundaries.
      const fold = (t, n) => Math.abs((Math.round(Math.abs(t)) % (2 * n)) - n)
      const h = 3 * ((1010 + fold(y * 1.6 + z * 0.65, 238)) * 1254 + 24 + fold(strand * 1.45, 355)) + 1
      const detail = (green - soft[j + 1]) * 0.58 + (fibre * 0.66 + (plate[h] - under[h]) * 0.65) * (1 - horn * 0.92)
      let sample = 0,
        socket = 0
      if (disc) {
        const u = 627 + (x - 1) * 2.64
        const v = 423 + (y - 414) * (y < 414 ? 2.04 : 2.82)
        sample = 3 * (Math.round(v) * 1254 + Math.round(u))
        socket = clamp((48 - Math.hypot(ax - 96, y - 414)) / 9) * clamp((277 - z) / 20)
      }
      for (let t = 0; t < 3; t++) {
        const base = coat[j + t] * (t === 0 ? 0.93 : t === 1 ? 0.98 : 1.04) + detail
        const face = disc ? plate[sample + t] * (1 - 0.92 * socket) : 0
        coat[j + t] = byte(base * (1 - disc) + face * disc)
      }
      height[k] = byte(80 + coat[j + 1] * 0.44 + detail * 0.36)
      rough[k] = byte(209 - 95 * horn + (green - soft[j + 1]) * 0.5)
    },
  )
  // Extend island edges before taking derivatives and building mip levels.
  for (let pass = 0; pass < 5; pass++) {
    for (let k = size; k < height.length - size; k++) {
      if (rough[k]) continue
      for (const n of [k - size, k + size, k - 1, k + 1]) {
        if (!rough[n] || !height[n] || height[n] === 255) continue
        rough[k] = rough[n]
        height[k] = 255
        coat.copy(coat, k * 3, n * 3, n * 3 + 3)
        break
      }
    }
    for (let k = 0; k < height.length; k++) if (height[k] === 255) height[k] = byte(80 + coat[k * 3 + 1] * 0.44)
  }
  const orm = Buffer.alloc(coat.length)
  for (let k = 0; k < height.length; k++) {
    const i = 3 * k
    const dx = height[k - 1] - height[k + 1] || 0,
      dy = height[k + size] - height[k - size] || 0
    const f = 127 / Math.hypot(dx, dy, 86)
    normal[i] = 128 + dx * f
    normal[i + 1] = 128 + dy * f
    normal[i + 2] = 128 + 86 * f
    orm[i] = 255
    orm[i + 1] = rough[k] || 210
  }
  return { coat, normal, orm }
}
export async function materials(m, maps, l) {
  const { doc, mat, root } = m
  mat.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]).setExtension("KHR_materials_emissive_strength", null)
  root
    .listTextures()
    .find((t) => t.getName() === "glow")
    ?.dispose()
  const map = async (data, n, quality) => sharp(data, { raw }).resize(n).webp({ quality, effort: 4 }).toBuffer()
  const n = [4096, 1536, 768][l]
  mat.getBaseColorTexture().setImage(await map(maps.coat, n, 89))
  mat.getMetallicRoughnessTexture().setImage(await map(maps.orm, n / 2, 78))
  mat
    .setNormalTexture(
      doc
        .createTexture("Barbs")
        .setMimeType("image/webp")
        .setImage(await map(maps.normal, n, 80)),
    )
    .setNormalScale([0.8, 0.65, 0.5][l])
}
