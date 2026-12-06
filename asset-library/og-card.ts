// Renders a 1200x630 JPEG Open Graph card from an asset's source picture, framing landscapes edge-to-edge,
// studio 3D figures/props cleanly without cropping head or feet, and portrait artwork over a softened backdrop.

import sharp from "sharp"
import type { CardFrame } from "./share"

export const CARD_WIDTH = 1200
export const CARD_HEIGHT = 630

const DARK_BG = { r: 16, g: 13, b: 10 }

async function sampleCornerColor(bytes: Buffer, width: number, height: number): Promise<{ r: number; g: number; b: number }> {
  const w = Math.max(1, Math.min(4, width))
  const h = Math.max(1, Math.min(4, height))
  const raw = await sharp(bytes).extract({ left: 0, top: 0, width: w, height: h }).removeAlpha().raw().toBuffer()
  let r = 0
  let g = 0
  let b = 0
  const pixels = w * h
  for (let i = 0; i < pixels; i++) {
    r += raw[i * 3]
    g += raw[i * 3 + 1]
    b += raw[i * 3 + 2]
  }
  return { r: Math.round(r / pixels), g: Math.round(g / pixels), b: Math.round(b / pixels) }
}

export async function renderAssetCard(bytes: Buffer, frame: CardFrame): Promise<Buffer> {
  const meta = await sharp(bytes).metadata()
  const width = meta.width ?? CARD_WIDTH
  const height = meta.height ?? CARD_HEIGHT
  const mode = frame === "auto" ? (width / Math.max(1, height) >= 1.25 ? "cover" : "backdrop") : frame

  if (mode === "cover") {
    return sharp(bytes)
      .flatten({ background: DARK_BG })
      .resize(CARD_WIDTH, CARD_HEIGHT, { fit: "cover", position: "centre" })
      .jpeg({ quality: 86, mozjpeg: true })
      .toBuffer()
  }

  if (mode === "studio") {
    const bg = meta.hasAlpha ? DARK_BG : await sampleCornerColor(bytes, width, height)
    const portraitStudio = !meta.hasAlpha && height > width
    const resized = await sharp(bytes)
      .resize(portraitStudio ? CARD_WIDTH : CARD_WIDTH - 48, portraitStudio ? CARD_HEIGHT : CARD_HEIGHT - 36, { fit: "inside" })
      .ensureAlpha()
      .toBuffer({ resolveWithObject: true })
    let foreground = resized.data
    if (portraitStudio) {
      // Softly feather the left and right edges of portrait studio renders so the floor horizon blends seamlessly.
      const fw = resized.info.width
      const fh = resized.info.height
      const mask = Buffer.from(
        `<svg width="${fw}" height="${fh}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="white" stop-opacity="0"/><stop offset="12%" stop-color="white" stop-opacity="1"/><stop offset="88%" stop-color="white" stop-opacity="1"/><stop offset="100%" stop-color="white" stop-opacity="0"/></linearGradient></defs><rect width="${fw}" height="${fh}" fill="url(#g)"/></svg>`
      )
      foreground = await sharp(foreground)
        .composite([{ input: mask, blend: "dest-in" }])
        .png()
        .toBuffer()
    }
    return sharp({
      create: { width: CARD_WIDTH, height: CARD_HEIGHT, channels: 3, background: bg },
    })
      .composite([{ input: foreground, gravity: "centre" }])
      .jpeg({ quality: 86, mozjpeg: true })
      .toBuffer()
  }

  // Portrait or square artwork: softened dark backdrop + full uncropped artwork centered on top.
  const backdrop = await sharp(bytes)
    .flatten({ background: DARK_BG })
    .resize(CARD_WIDTH, CARD_HEIGHT, { fit: "cover", position: "centre" })
    .blur(24)
    .modulate({ brightness: 0.35 })
    .toBuffer()
  const foreground = await sharp(bytes)
    .resize(CARD_WIDTH - 80, CARD_HEIGHT - 48, { fit: "inside" })
    .toBuffer()
  return sharp(backdrop)
    .composite([{ input: foreground, gravity: "centre" }])
    .jpeg({ quality: 86, mozjpeg: true })
    .toBuffer()
}
