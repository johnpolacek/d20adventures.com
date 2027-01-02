// One picture from a prompt, for concepts, page headers and anything else with no script of its own. GPT Image paints it
// through Codex, on a ChatGPT subscription (ASSET_PAINTER=nano for the Gemini API, which is billed).
//
//   pnpm exec tsx scripts/paint.ts <out.png|webp|jpg> <aspect> "<prompt>" [reference picture...]
//
//   pnpm exec tsx scripts/paint.ts ~/Desktop/arena/a-ruin.png 3:2 "A ruined arena at dusk, ..." public/stage/art/x.webp

import { mkdir } from "node:fs/promises"
import { dirname } from "node:path"
import sharp from "sharp"
import { jpeg } from "../lab/stage-art/gen"
import { type ImageAspect, renderImage } from "./render-image"

async function main() {
  const [out, aspect, prompt, ...refs] = process.argv.slice(2)
  if (!out || !/\.(png|webp|jpe?g)$/i.test(out) || !/^\d+:\d+$/.test(aspect ?? "") || !prompt) throw new Error('usage: paint.ts <out.png|webp|jpg> <aspect, such as 3:2> "<prompt>" [reference picture...]')
  const images = await Promise.all(refs.map((ref) => jpeg(ref)))
  const png = await renderImage({ label: out, geminiModel: "gemini-nano-banana-3", prompt, images, aspectRatio: aspect as ImageAspect, imageSize: "2K" })
  await mkdir(dirname(out), { recursive: true })
  await sharp(png).toFile(out)
}
main().catch((err) => {
  console.error(String(err instanceof Error ? err.message : err))
  process.exit(1)
})
