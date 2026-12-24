// Snapshots each adventure's wide painting, its markdown `image`, for the desktop Play page: small for the
// adventures' own places, and large for the featured one's, which fills most of the window.
// Re-run after changing an adventure's image, then pnpm stage:sync.
//   pnpm tsx scripts/desktop-wide-covers.ts
import { mkdir, readdir, readFile } from "node:fs/promises"
import { join } from "node:path"
import sharp from "sharp"
import { kordavosJourney } from "../packages/ui/src/adventure/kordavos-journey"

const adventures = "content/settings/realm-of-myr/adventures"
const sizes = [
  { out: "public/stage/covers/wide", width: 960, height: 540 },
  { out: "public/stage/covers/large", width: 1920, height: 1080, only: kordavosJourney.featuredId },
]

async function main() {
  for (const { out } of sizes) await mkdir(out, { recursive: true })
  for (const id of await readdir(adventures)) {
    const md = await readFile(join(adventures, id, "adventure.md"), "utf8").catch(() => null)
    const url = md?.match(/^image:\s*"([^"]+)"/m)?.[1]
    if (!url) continue
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${id}: ${response.status}`)
    const painting = Buffer.from(await response.arrayBuffer())
    for (const { out, width, height, only } of sizes) {
      if (only && only !== id) continue
      await sharp(painting).resize({ width, height, fit: "cover" }).jpeg({ quality: 80, mozjpeg: true }).toFile(join(out, `${id}.jpg`))
      console.log(`Wrote ${out}/${id}.jpg`)
    }
  }
}

void main()
