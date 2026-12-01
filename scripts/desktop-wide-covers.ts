// Snapshots each adventure's wide painting, its markdown `image`, for the desktop Adventures page's intro cards.
// Re-run after changing an adventure's image, then pnpm stage:sync.
//   pnpm tsx scripts/desktop-wide-covers.ts
import { mkdir, readdir, readFile } from "node:fs/promises"
import { join } from "node:path"
import sharp from "sharp"

const adventures = "content/settings/realm-of-myr/adventures"
const out = "public/stage/covers/wide"

async function main() {
  await mkdir(out, { recursive: true })
  for (const id of await readdir(adventures)) {
    const md = await readFile(join(adventures, id, "adventure.md"), "utf8").catch(() => null)
    const url = md?.match(/^image:\s*"([^"]+)"/m)?.[1]
    if (!url) continue
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${id}: ${response.status}`)
    await sharp(Buffer.from(await response.arrayBuffer()))
      .resize({ width: 960, height: 540, fit: "cover" })
      .jpeg({ quality: 80, mozjpeg: true })
      .toFile(join(out, `${id}.jpg`))
    console.log(`Wrote ${out}/${id}.jpg`)
  }
}

void main()
