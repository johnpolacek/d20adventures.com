// One-off: generate portraits for the Welcome to Kordavos premade companions and
// upload them to the public S3 bucket, mirroring the covert-cargo pcs layout.
// Codex paints, on a ChatGPT subscription. ASSET_PAINTER=nano uses GEMINI_MODEL below, which is billed.
// Run: node --env-file=.env --env-file=.env.local --import tsx scripts/generate-kordavos-companion-portraits.ts
// Then paste the printed URLs into the companion .json sheets and .md profiles.

import { readFileSync } from "node:fs"
import { PutObjectCommand } from "@aws-sdk/client-s3"
import { AWS_BUCKET_PUBLIC, s3Client } from "@/lib/aws"
import { renderImage } from "./render-image"

const GEMINI_MODEL = "gemini-3.1-flash-image"

const COMPANION_IDS = ["branka-stoneveil", "milos-radan", "yeva-softstep", "cassia-verane", "wrenna-faelendar", "ilya-veles"]

const STYLE =
  "Painted cinematic dark-fantasy character portrait, waist-up, dramatic lighting, detailed face looking toward the viewer, medieval frontier city festival backdrop softly out of focus. NOT cartoon, NOT chibi. No text, no watermark, no border, no logo. One character only. Landscape composition."

const generatePortrait = (id: string, prompt: string) =>
  renderImage({ label: id, geminiModel: GEMINI_MODEL, prompt, aspectRatio: "4:3" })

async function main() {
  if (!s3Client) throw new Error("S3 client not initialized — check AWS env vars")

  // Optional: pass companion ids as args to regenerate only those.
  const requested = process.argv.slice(2)
  const ids = requested.length > 0 ? COMPANION_IDS.filter((id) => requested.includes(id)) : COMPANION_IDS

  for (const id of ids) {
    const sheet = JSON.parse(readFileSync(`content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/${id}.json`, "utf8")) as {
      name: string
      gender?: string
      race: string
      archetype: string
      appearance: string
    }
    const prompt = `${STYLE}\n\nCharacter: ${sheet.gender ?? ""} ${sheet.race} ${sheet.archetype} named ${sheet.name}. ${sheet.appearance}`
    console.log(`Generating portrait for ${sheet.name}...`)

    const image = await generatePortrait(id, prompt)
    const key = `images/settings/realm-of-myr/welcome-to-kordavos/pcs/${id}.png`
    await s3Client.send(
      new PutObjectCommand({
        Bucket: AWS_BUCKET_PUBLIC,
        Key: key,
        Body: image,
        ContentType: "image/png",
      })
    )
    const url = `https://${AWS_BUCKET_PUBLIC}.s3.${process.env.AWS_REGION || "us-east-1"}.amazonaws.com/${key}?t=${Date.now()}`
    console.log(`  ${id}: ${url}`)
  }

  console.log("Done. Update the image fields in the companion .json and .md files with the URLs above.")
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
