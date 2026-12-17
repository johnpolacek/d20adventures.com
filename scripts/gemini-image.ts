// Shared Gemini image generation helper for authoring scripts, backed by `gemini-api image` (v0.7.0+).
// Reads GEMINI_IMAGE_API_KEY, GEMINI_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY and never prints the key.
// Set GEMINI_IMAGE_MODEL to override a script's default image model (e.g. gemini-nano-banana-3).

import { existsSync } from "node:fs"
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import sharp from "sharp"
import { locateGeminiApi, parseNanoOutput } from "../lab/stage-art/gen"

export type GeminiImageAspect = "1:1" | "3:2" | "2:3" | "16:9" | "9:16" | "21:9" | "4:3" | "3:4" | "1:4" | "4:1" | "1:8" | "8:1"
export type GeminiImageSize = "512" | "1K" | "2K" | "4K"
export type GeminiImageInput = Buffer | { path: string }

const scrub = (text: string, key: string) => text.slice(0, 400).replaceAll(key, "***")

const imageExt = (b: Buffer) =>
  b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
    ? "png"
    : b.length >= 12 && b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP"
      ? "webp"
      : "jpg"

export function geminiImageArgs(opts: {
  model: string
  files: string[]
  aspectRatio: GeminiImageAspect
  imageSize?: GeminiImageSize
  outPath: string
}): string[] {
  return [
    "image",
    "--model",
    opts.model,
    ...opts.files.flatMap((f) => ["-i", f]),
    "--aspect-ratio",
    opts.aspectRatio,
    ...(opts.imageSize ? ["--image-size", opts.imageSize] : []),
    "--output-mime-type",
    "image/png",
    "--out",
    opts.outPath,
    "--stdin",
    "--output-format",
    "json",
    "--no-interactive",
  ]
}

export async function renderGeminiImage(opts: {
  label: string
  model: string
  prompt: string
  images?: GeminiImageInput[]
  aspectRatio: GeminiImageAspect
  imageSize?: GeminiImageSize
}): Promise<Buffer> {
  const key = process.env.GEMINI_IMAGE_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()
  if (!key) throw new Error("GEMINI_IMAGE_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not set")

  const { minimalEnv, runBounded } = (await import("../apps/desktop/runtime/cli.mjs")) as {
    minimalEnv: (inherited?: NodeJS.ProcessEnv) => Record<string, string>
    runBounded: (binary: string, args: string[], options: Record<string, unknown>) => Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean; oversized: boolean }>
  }

  const binary = locateGeminiApi()
  const model = process.env.GEMINI_IMAGE_MODEL?.trim() || opts.model
  const cwd = await mkdtemp(join(tmpdir(), "d20-gemini-image-"))

  try {
    const files: string[] = []
    const tempInputs = new Set<string>()
    for (const [i, item] of (opts.images ?? []).entries()) {
      if (Buffer.isBuffer(item)) {
        const name = `ref-${i + 1}.${imageExt(item)}`
        const file = join(cwd, name)
        await writeFile(file, item)
        files.push(file)
        tempInputs.add(name)
      } else {
        files.push(item.path)
      }
    }

    const outPath = join(cwd, "out.png")
    const args = geminiImageArgs({
      model,
      files,
      aspectRatio: opts.aspectRatio,
      imageSize: opts.imageSize,
      outPath,
    })
    const env = { ...minimalEnv(), GEMINI_API_KEY: key }

    let result = await runBounded(binary, args, { cwd, env, input: opts.prompt, timeout: 600_000, limit: 16_777_216 })
    // Exit codes: 0 ok, 1 runtime/API error (retryable if transient), 2 usage/validation, 3 auth.
    for (let tries = 0; result.code === 1 && !result.timedOut && /\b(429|500|503)\b|RESOURCE_EXHAUSTED|UNAVAILABLE/i.test(`${result.stderr}\n${result.stdout}`) && tries < 5; tries++) {
      console.log(`${opts.label}: gemini-api transient error, retrying`)
      await new Promise((r) => setTimeout(r, 10_000 * (tries + 1)))
      result = await runBounded(binary, args, { cwd, env, input: opts.prompt, timeout: 600_000, limit: 16_777_216 })
    }

    if (result.code !== 0 || result.timedOut || result.oversized) {
      const detail = scrub(`${result.stderr}\n${result.stdout}`.trim().slice(-600), key)
      if (result.code === 3) throw new Error(`${opts.label}: gemini-api authentication failed: ${detail}`)
      throw new Error(`${opts.label}: gemini-api exited ${result.code}${result.timedOut ? ", timed out" : ""}: ${detail}`)
    }

    const meta = parseNanoOutput(result.stdout)
    const saved =
      meta.path && existsSync(meta.path)
        ? meta.path
        : existsSync(outPath)
          ? outPath
          : (await readdir(cwd))
              .filter((name) => !tempInputs.has(name) && /\.(png|jpe?g|webp)$/i.test(name))
              .map((name) => join(cwd, name))[0]
    if (!saved) {
      const detail = scrub(`${result.stderr}\n${result.stdout}`.trim().slice(-400), key)
      throw new Error(`${opts.label}: gemini-api wrote no image file${detail ? `: ${detail}` : ""}`)
    }

    return await sharp(await readFile(saved)).png().toBuffer()
  } finally {
    await rm(cwd, { recursive: true, force: true }).catch(() => {})
  }
}
