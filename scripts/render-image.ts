// One picture for an authoring script, by the painter the asset pipeline uses (painter() in lab/stage-art/gen.ts):
// Codex's image tool on a ChatGPT subscription unless ASSET_PAINTER says otherwise. ASSET_PAINTER=nano paints through the
// Gemini API at the script's own model and size, which is billed. Codex picks its own pixel size, so `imageSize` is only
// for Gemini, and a picture that comes back in another shape than asked is said so.

import sharp from "sharp"
import { painter, paintImage } from "../lab/stage-art/gen"
import { type GeminiImageAspect, type GeminiImageSize, renderGeminiImage } from "./gemini-image"

export type ImageAspect = GeminiImageAspect

// The shape in words, ending with its ratio, as paintImage takes it.
export function shapeOf(aspect: ImageAspect) {
  const [w, h] = aspect.split(":").map(Number)
  return `${w === h ? "square" : w > h ? "landscape" : "portrait"} ${aspect}`
}

// What a script's own log calls the painter: the Gemini model when that is what painted, or else the CLI.
export const paintedBy = (geminiModel: string) => (painter() === "nano" ? process.env.GEMINI_IMAGE_MODEL?.trim() || geminiModel : `${painter()} image tool`)

export async function renderImage(opts: {
  label: string
  geminiModel: string
  prompt: string
  images?: Buffer[]
  aspectRatio: ImageAspect
  imageSize?: GeminiImageSize
}): Promise<Buffer> {
  const { label, geminiModel, prompt, images = [], aspectRatio, imageSize } = opts
  if (painter() === "nano") return renderGeminiImage({ label, model: geminiModel, prompt, images, aspectRatio, imageSize })
  const png = await paintImage(label, prompt, images, shapeOf(aspectRatio))
  const { width = 0, height = 1 } = await sharp(png).metadata()
  const [w, h] = aspectRatio.split(":").map(Number)
  const off = Math.abs(width / height / (w / h) - 1) > 0.05
  console.log(`${label}: ${width}x${height}${off ? `, not the ${aspectRatio} asked for. Check it before publishing.` : ""}`)
  return png
}
