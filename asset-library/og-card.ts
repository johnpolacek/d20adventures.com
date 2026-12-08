// Renders a 1200x630 JPEG Open Graph card from an asset's source picture, framing landscapes edge-to-edge,
// studio 3D figures/props cleanly without cropping head or feet, and portrait artwork over a softened backdrop.

import sharp from "sharp"
import type { CardFrame } from "./share"

export const CARD_WIDTH = 1200
export const CARD_HEIGHT = 630

const DARK_BG = { r: 16, g: 13, b: 10 }
const JPEG_OPTIONS = { quality: 84 } as const

function sampleCornerFromRgba(raw: Buffer, width: number, height: number): { r: number; g: number; b: number } {
  const sw = Math.max(1, Math.min(4, width))
  const sh = Math.max(1, Math.min(4, height))
  let r = 0
  let g = 0
  let b = 0
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const idx = (y * width + x) * 4
      r += raw[idx]
      g += raw[idx + 1]
      b += raw[idx + 2]
    }
  }
  const pixels = sw * sh
  return { r: Math.round(r / pixels), g: Math.round(g / pixels), b: Math.round(b / pixels) }
}

// Softly feather the left and right edges of portrait studio renders so the floor horizon blends seamlessly,
// operating directly on the RGBA buffer to avoid SVG rasterization and intermediate PNG encoding.
function featherHorizontalEdges(raw: Buffer, width: number, height: number): void {
  const fadeCols = Math.max(1, Math.round(width * 0.12))
  for (let x = 0; x < fadeCols; x++) {
    const scale = x / fadeCols
    const mirrorX = width - 1 - x
    for (let y = 0; y < height; y++) {
      const leftAlpha = (y * width + x) * 4 + 3
      raw[leftAlpha] = Math.round(raw[leftAlpha] * scale)
      if (mirrorX !== x) {
        const rightAlpha = (y * width + mirrorX) * 4 + 3
        raw[rightAlpha] = Math.round(raw[rightAlpha] * scale)
      }
    }
  }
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
      .jpeg(JPEG_OPTIONS)
      .toBuffer()
  }

  if (mode === "studio") {
    const portraitStudio = !meta.hasAlpha && height > width
    const { data: foreground, info } = await sharp(bytes)
      .resize(portraitStudio ? CARD_WIDTH : CARD_WIDTH - 48, portraitStudio ? CARD_HEIGHT : CARD_HEIGHT - 36, { fit: "inside" })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const bg = meta.hasAlpha ? DARK_BG : sampleCornerFromRgba(foreground, info.width, info.height)
    if (portraitStudio) featherHorizontalEdges(foreground, info.width, info.height)
    return sharp({
      create: { width: CARD_WIDTH, height: CARD_HEIGHT, channels: 3, background: bg },
    })
      .composite([{ input: foreground, raw: { width: info.width, height: info.height, channels: info.channels }, gravity: "centre" }])
      .jpeg(JPEG_OPTIONS)
      .toBuffer()
  }

  // Portrait or square artwork: blur at quarter resolution (equivalent visual softness at ~1/16th the CPU)
  // and composite raw foreground pixels directly without intermediate PNG encode/decode passes.
  const [backdrop, foreground] = await Promise.all([
    sharp(bytes)
      .flatten({ background: DARK_BG })
      .resize(Math.round(CARD_WIDTH / 4), Math.round(CARD_HEIGHT / 4), { fit: "cover", position: "centre" })
      .blur(6)
      .modulate({ brightness: 0.35 })
      .resize(CARD_WIDTH, CARD_HEIGHT)
      .raw()
      .toBuffer({ resolveWithObject: true }),
    sharp(bytes)
      .resize(CARD_WIDTH - 80, CARD_HEIGHT - 48, { fit: "inside" })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true }),
  ])
  return sharp(backdrop.data, {
    raw: { width: backdrop.info.width, height: backdrop.info.height, channels: backdrop.info.channels },
  })
    .composite([{ input: foreground.data, raw: { width: foreground.info.width, height: foreground.info.height, channels: foreground.info.channels }, gravity: "centre" }])
    .jpeg(JPEG_OPTIONS)
    .toBuffer()
}
