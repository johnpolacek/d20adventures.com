// Paints one reference picture with Codex.
// pnpm exec tsx asset-library/characters/thalbern-opus/build/make/ref.ts <out.png> <shape> <prompt.txt> [image ...]
import { readFile, writeFile } from "node:fs/promises"
import sharp from "sharp"
import { codexPaint } from "../../../../../lab/stage-art/gen"

async function main() {
  const [out, shape, prompt, ...images] = process.argv.slice(2)
  const refs = await Promise.all(images.map(async (file) => sharp(await readFile(file)).jpeg({ quality: 96 }).toBuffer()))
  const png = await codexPaint(out.split("/").pop()!, await readFile(prompt, "utf8"), refs, shape as Parameters<typeof codexPaint>[3])
  await writeFile(out, png)
  const { width, height } = await sharp(png).metadata()
  console.log(out, width, height)
}

void main()
