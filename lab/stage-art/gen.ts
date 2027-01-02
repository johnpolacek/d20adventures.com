// Calls shared by the stage art spikes: Gemini and GPT image models, and fal-hosted video. Keys come from the env and are
// never printed. Raw outputs go to lab/stage-art/raw (ignored by git); what the lab viewer loads goes to public/stage-lab.

import { accessSync, constants, existsSync, realpathSync } from "node:fs"
import { appendFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { homedir, tmpdir } from "node:os"
import { delimiter, isAbsolute, join } from "node:path"
import sharp from "sharp"

export const RAW = "lab/stage-art/raw"
export const PUB = "public/stage-lab"
// Generated pictures are also copied here, for the owner to look at.
// STAGE_ART_DESKTOP names another folder, one per set.
export const DESKTOP = process.env.STAGE_ART_DESKTOP || `${homedir()}/Desktop/kordavos-gate-spike`
export const ART = {
  stones: "https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/meeting-at-the-stones.png",
}

export async function dirs() {
  await mkdir(RAW, { recursive: true })
  await mkdir(PUB, { recursive: true })
}

export async function log(line: string) {
  await mkdir(RAW, { recursive: true })
  await appendFile(`${RAW}/generations.log`, `${new Date().toISOString()} ${line}\n`)
}

const secret = (name: string) => {
  const v = process.env[name]
  if (!v) throw new Error(`${name} is not set`)
  return v
}
const scrub = (text: string, key: string) => text.slice(0, 400).replaceAll(key, "***")

// Separate API key for image generation, so paid image calls never silently charge the app's GOOGLE_GENERATIVE_AI_API_KEY.
export function imageApiKey(fallback = false) {
  const key = process.env.GEMINI_IMAGE_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim() || (fallback ? process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() : "")
  if (!key)
    throw new Error(
      fallback
        ? "GEMINI_IMAGE_API_KEY, GEMINI_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY is not set"
        : "GEMINI_IMAGE_API_KEY (or GEMINI_API_KEY) is not set. Add your image-generation Gemini API key to .env.local, or paint with Codex, the default."
    )
  return key
}

export async function fetchBuffer(src: string) {
  if (!/^https?:/.test(src)) return readFile(src)
  const res = await fetch(src)
  if (!res.ok) throw new Error(`${src}: HTTP ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

// JPEG for a model's reference input, at most `max` px on the long side.
export async function jpeg(src: string | Buffer, max = 2048) {
  const buf = typeof src === "string" ? await fetchBuffer(src) : src
  return sharp(buf).resize({ width: max, height: max, fit: "inside", withoutEnlargement: true }).flatten({ background: "#000" }).jpeg({ quality: 90 }).toBuffer()
}

type Aspect = "1:1" | "3:2" | "2:3" | "16:9" | "9:16" | "21:9" | "4:3" | "3:4"

export async function gemini(label: string, model: string, text: string, images: Buffer[], aspect: Aspect, size: "1K" | "2K" | "4K" = "2K") {
  const key = imageApiKey(true)
  const body = JSON.stringify({
    contents: [{ parts: [{ text }, ...images.map((b) => ({ inline_data: { mime_type: "image/jpeg", data: b.toString("base64") } }))] }],
    generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: aspect, imageSize: size } },
  })
  const call = () =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body })
  let res = await call()
  for (let tries = 0; (res.status === 429 || res.status === 503) && tries < 5; tries++) {
    console.log(`${label}: HTTP ${res.status}, retrying`)
    await new Promise((r) => setTimeout(r, 10_000 * (tries + 1)))
    res = await call()
  }
  if (!res.ok) throw new Error(`${label}: HTTP ${res.status} ${scrub(await res.text(), key)}`)
  const json = (await res.json()) as { candidates?: { content?: { parts?: { inlineData?: { data?: string }; inline_data?: { data?: string } }[] } }[] }
  const data = json.candidates?.[0]?.content?.parts?.map((p) => p.inlineData?.data ?? p.inline_data?.data).find(Boolean)
  if (!data) throw new Error(`${label}: no image in the response`)
  await log(`${label} ${model} ${aspect} ${size}`)
  return Buffer.from(data, "base64")
}

// GPT image edit: the first image is the one to repaint, the rest are references.
export async function gptEdit(label: string, model: string, text: string, images: Buffer[], size: string) {
  const key = secret("OPENAI_API_KEY")
  const form = new FormData()
  form.set("model", model)
  form.set("prompt", text)
  form.set("size", size)
  form.set("quality", "high")
  for (const [i, b] of images.entries()) form.append("image[]", new Blob([new Uint8Array(b)], { type: "image/jpeg" }), `image-${i}.jpg`)
  const res = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form })
  if (!res.ok) throw new Error(`${label}: HTTP ${res.status} ${scrub(await res.text(), key)}`)
  const json = (await res.json()) as { data?: { b64_json?: string }[] }
  const data = json.data?.[0]?.b64_json
  if (!data) throw new Error(`${label}: no image in the response`)
  await log(`${label} ${model} ${size}`)
  return Buffer.from(data, "base64")
}

// A fal queue job: submit, poll until done, return the result. Images go in as data URIs.
export async function fal<T>(label: string, endpoint: string, input: Record<string, unknown>) {
  const key = secret("FAL_KEY")
  const headers = { Authorization: `Key ${key}`, "Content-Type": "application/json" }
  const sub = await fetch(`https://queue.fal.run/${endpoint}`, { method: "POST", headers, body: JSON.stringify(input) })
  if (!sub.ok) throw new Error(`${label}: HTTP ${sub.status} ${scrub(await sub.text(), key)}`)
  const { status_url, response_url } = (await sub.json()) as { status_url: string; response_url: string }
  // Kept from the start: a job that is paid for and then lost to a dropped poll can still be fetched from here.
  await log(`${label} ${endpoint} submitted ${response_url}`)
  for (let i = 0; i < 240; i++) {
    await new Promise((r) => setTimeout(r, 5000))
    const s = (await (await fetch(status_url, { headers })).json()) as { status: string }
    if (i % 6 === 0) console.log(`${label}: ${s.status}`)
    if (s.status === "COMPLETED") break
    if (s.status !== "IN_QUEUE" && s.status !== "IN_PROGRESS") throw new Error(`${label}: ${s.status}`)
  }
  const res = await fetch(response_url, { headers })
  if (!res.ok) throw new Error(`${label}: HTTP ${res.status} ${scrub(await res.text(), key)}`)
  await log(`${label} ${endpoint}`)
  return (await res.json()) as T
}

// Veo through the Gemini API: a long-running job from a first frame and, optionally, a last frame. Returns the MP4.
export async function veo(label: string, model: string, prompt: string, first: Buffer, last: Buffer | null, parameters: Record<string, unknown>) {
  const key = secret("GOOGLE_GENERATIVE_AI_API_KEY")
  const headers = { "Content-Type": "application/json", "x-goog-api-key": key }
  const image = (b: Buffer) => ({ bytesBase64Encoded: b.toString("base64"), mimeType: "image/png" })
  const body = JSON.stringify({ instances: [{ prompt, image: image(first), ...(last ? { lastFrame: image(last) } : {}) }], parameters })
  const sub = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:predictLongRunning`, { method: "POST", headers, body })
  if (!sub.ok) throw new Error(`${label}: HTTP ${sub.status} ${scrub(await sub.text(), key)}`)
  const { name } = (await sub.json()) as { name: string }
  type Op = { done?: boolean; error?: unknown; response?: { generateVideoResponse?: { generatedSamples?: { video?: { uri?: string } }[]; raiMediaFilteredReasons?: string[] } } }
  let op: Op = {}
  for (let i = 0; i < 120 && !op.done; i++) {
    await new Promise((r) => setTimeout(r, 10_000))
    op = (await (await fetch(`https://generativelanguage.googleapis.com/v1beta/${name}`, { headers })).json()) as Op
    if (i % 3 === 0) console.log(`${label}: ${op.done ? "done" : "running"}`)
  }
  if (op.error) throw new Error(`${label}: ${scrub(JSON.stringify(op.error), key)}`)
  const uri = op.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri
  if (!uri) throw new Error(`${label}: no video ${scrub(JSON.stringify(op.response ?? op), key)}`)
  const res = await fetch(uri, { headers: { "x-goog-api-key": key } })
  if (!res.ok) throw new Error(`${label}: download HTTP ${res.status}`)
  await log(`${label} ${model}`)
  return Buffer.from(await res.arrayBuffer())
}

export const dataUri = (b: Buffer, mime = "image/png") => `data:${mime};base64,${b.toString("base64")}`

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Who paints the pipeline's pictures, named by ASSET_PAINTER or `--painter=`: GPT Image through Codex's image tool on a
// ChatGPT subscription (the default), Nano Banana 3 through the `gemini-api` CLI on GEMINI_IMAGE_API_KEY, which is billed
// (`--painter=nano`), or Grok's image tool on a SuperGrok subscription (`--painter=grok`, words only: a card, never a
// sheet or a face).
export const PAINTERS = ["codex", "nano", "grok"] as const
export type Painter = (typeof PAINTERS)[number]
export const NANO_MODEL = process.env.NANO_MODEL?.trim() || "gemini-nano-banana-3"
export function painter(): Painter {
  const name = process.env.ASSET_PAINTER?.trim() || "codex"
  if (!(PAINTERS as readonly string[]).includes(name)) throw new Error(`ASSET_PAINTER is ${name}: choose ${PAINTERS.join(", ")}`)
  return name as Painter
}

export function locateGeminiApi() {
  const configured = process.env.GEMINI_API_BIN?.trim()
  const windows = process.platform === "win32"
  const names = windows ? ["gemini-api.exe", "gemini-api.cmd"] : ["gemini-api"]
  const candidates = [
    ...(configured ? [configured] : []),
    ...[join(homedir(), ".local/bin"), ...(process.env.PATH ?? "").split(delimiter).filter(isAbsolute), ...(windows ? [] : ["/opt/homebrew/bin", "/usr/local/bin"])].flatMap((dir) =>
      names.map((file) => join(dir, file))
    ),
  ]
  for (const candidate of candidates) {
    try {
      accessSync(candidate, constants.X_OK)
      return realpathSync(candidate)
    } catch {}
  }
  throw new Error("gemini-api CLI not found. Install gemini-api (or set GEMINI_API_BIN), or paint with Codex, the default.")
}

const imageExt = (b: Buffer) =>
  b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
    ? "png"
    : b.length >= 12 && b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP"
      ? "webp"
      : "jpg"

export function nanoArgs(model: string, files: string[], aspect: Aspect, size: "1K" | "2K" | "4K", outPath: string) {
  return [
    "image",
    "--model",
    model,
    ...files.flatMap((f) => ["-i", f]),
    "--aspect-ratio",
    aspect,
    "--image-size",
    size,
    "--output-mime-type",
    "image/png",
    "--out",
    outPath,
    "--stdin",
    "--output-format",
    "json",
    "--no-interactive",
  ]
}

// Parses the JSON metadata printed by `gemini-api image --output-format json`.
export function parseNanoOutput(stdout: string): { path?: string; responseId?: string } {
  const trimmed = stdout.trim()
  if (!trimmed) return {}
  try {
    const parsed = JSON.parse(trimmed) as { path?: unknown; response_id?: unknown }
    return {
      path: typeof parsed.path === "string" ? parsed.path : undefined,
      responseId: typeof parsed.response_id === "string" ? parsed.response_id : undefined,
    }
  } catch {
    return {}
  }
}

// One picture through the `gemini-api` CLI v0.7+ (Interactions API) with Nano Banana 3 and GEMINI_IMAGE_API_KEY.
export async function nanoPaint(label: string, text: string, images: Buffer[], shape = "landscape 3:2", size: "1K" | "2K" | "4K" = "2K") {
  const { minimalEnv, runBounded } = (await import("../../apps/desktop/runtime/cli.mjs")) as {
    minimalEnv: (inherited?: NodeJS.ProcessEnv) => Record<string, string>
    runBounded: (binary: string, args: string[], options: Record<string, unknown>) => Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean; oversized: boolean }>
  }
  const binary = locateGeminiApi()
  const key = imageApiKey(false)
  const model = process.env.NANO_MODEL?.trim() || NANO_MODEL
  const aspect = shape.split(" ").pop() as Aspect
  const prompt = `${images.length ? `Working from the attached image${images.length > 1 ? "s" : ""}, generate one ${shape} image.` : `Generate one ${shape} image.`}\n\n${text}`
  const cwd = await mkdtemp(join(tmpdir(), "stage-art-"))
  try {
    const files = await Promise.all(
      images.map(async (b, i) => {
        const file = join(cwd, `image-${i + 1}.${imageExt(b)}`)
        await writeFile(file, b)
        return file
      })
    )
    const inputNames = new Set(files.map((f) => f.slice(cwd.length + 1)))
    const outPath = join(cwd, "out.png")
    const args = nanoArgs(model, files, aspect, size, outPath)
    const env = { ...minimalEnv(), GEMINI_API_KEY: key }
    const started = Date.now()
    let result = await runBounded(binary, args, { cwd, env, input: prompt, timeout: 600_000, limit: 16_777_216 })
    // Exit codes: 0 ok, 1 runtime/API error (retryable if transient), 2 usage/validation, 3 auth.
    for (let tries = 0; result.code === 1 && !result.timedOut && /\b(429|503)\b|RESOURCE_EXHAUSTED|UNAVAILABLE/i.test(`${result.stderr}\n${result.stdout}`) && tries < 4; tries++) {
      console.log(`${label}: gemini-api transient error, retrying`)
      await new Promise((r) => setTimeout(r, 10_000 * (tries + 1)))
      result = await runBounded(binary, args, { cwd, env, input: prompt, timeout: 600_000, limit: 16_777_216 })
    }
    if (result.code !== 0 || result.timedOut || result.oversized) {
      const detail = scrub(`${result.stderr}\n${result.stdout}`.trim().slice(-600), key)
      if (result.code === 3) throw new Error(`${label}: gemini-api authentication failed (check GEMINI_IMAGE_API_KEY): ${detail}`)
      throw new Error(`${label}: gemini-api exited ${result.code}${result.timedOut ? ", timed out" : ""}: ${detail}`)
    }
    const meta = parseNanoOutput(result.stdout)
    const saved =
      meta.path && existsSync(meta.path)
        ? meta.path
        : existsSync(outPath)
          ? outPath
          : (await readdir(cwd))
              .filter((name) => !inputNames.has(name) && /\.(png|jpe?g|webp)$/i.test(name))
              .map((name) => join(cwd, name))[0]
    if (!saved) {
      const detail = scrub(`${result.stderr}\n${result.stdout}`.trim().slice(-400), key)
      throw new Error(`${label}: gemini-api wrote no image file${detail ? `: ${detail}` : ""}`)
    }
    const png = await sharp(await readFile(saved)).png().toBuffer()
    await log(`${label} gemini-api ${model} ${aspect} ${size} ${((Date.now() - started) / 1000).toFixed(0)} s${meta.responseId ? ` ${meta.responseId}` : ""}`)
    return png
  } finally {
    await rm(cwd, { recursive: true, force: true }).catch(() => {})
  }
}

// One picture from words and the pictures attached, by whichever painter is chosen. `shape` ends with its ratio.
export async function paintImage(label: string, text: string, images: Buffer[], shape = "landscape 3:2", by: Painter = painter()) {
  if (by === "nano") return nanoPaint(label, text, images, shape)
  if (by === "codex") return codexPaint(label, text, images, shape)
  if (images.length) throw new Error(`${label}: Grok's image tool takes no pictures in. Paint this step with --painter=codex or --painter=nano.`)
  return cliPaint("grok", label, `Use only your image_gen tool exactly once to generate one ${shape} image. Do not use any other tools. Then stop.\n\n${text}`)
}

// A picture from an image CLI that takes words alone. Codex, which also takes pictures, has codexPaint below.
async function cliPaint(provider: "grok", label: string, prompt: string) {
  const { imageCommand, imageOutput } = (await import("../../apps/desktop/runtime/image-cli.mjs")) as {
    imageCommand: (provider: string, cwd: string, instructions: string) => { executable: string; args: string[]; env: Record<string, string>; input: string }
    imageOutput: (provider: string, events: unknown[]) => string
  }
  const { runBounded } = (await import("../../apps/desktop/runtime/cli.mjs")) as {
    runBounded: (binary: string, args: string[], options: Record<string, unknown>) => Promise<{ code: number | null; stdout: string; timedOut: boolean; oversized: boolean }>
  }
  const cwd = await mkdtemp(join(tmpdir(), "stage-art-"))
  const command = imageCommand(provider, cwd, prompt)
  const started = Date.now()
  const result = await runBounded(command.executable, command.args, { cwd, env: command.env, input: command.input, timeout: 600_000, limit: 16_777_216 })
  if (result.code !== 0 || result.timedOut || result.oversized) throw new Error(`${label}: ${provider} exited ${result.code}${result.timedOut ? ", timed out" : ""}: ${result.stdout.slice(-600)}`)
  const events = result.stdout.split("\n").flatMap((line) => {
    try {
      return [JSON.parse(line) as unknown]
    } catch {
      return []
    }
  })
  const png = await sharp(await readFile(imageOutput(provider, events))).png().toBuffer()
  await log(`${label} ${provider} image tool ${((Date.now() - started) / 1000).toFixed(0)} s`)
  return png
}

export async function codexPaint(label: string, text: string, images: Buffer[], shape = "landscape 3:2") {
  const { imageCommand, imageOutput } = (await import("../../apps/desktop/runtime/image-cli.mjs")) as {
    imageCommand: (provider: string, cwd: string, instructions: string) => { executable: string; args: string[]; env: Record<string, string>; input: string }
    imageOutput: (provider: string, events: unknown[]) => string
  }
  const { runBounded } = (await import("../../apps/desktop/runtime/cli.mjs")) as {
    runBounded: (binary: string, args: string[], options: Record<string, unknown>) => Promise<{ code: number | null; stdout: string; timedOut: boolean; oversized: boolean }>
  }
  const cwd = await mkdtemp(join(tmpdir(), "stage-art-"))
  const files = await Promise.all(
    images.map(async (b, i) => {
      const file = join(cwd, `image-${i + 1}.${imageExt(b)}`)
      await writeFile(file, b)
      return file
    })
  )
  const prompt = `Use only your built-in image generation tool exactly once to generate one ${shape} image at the largest size it offers${files.length ? `, working from the attached image${files.length > 1 ? "s" : ""}` : ""}. Do not use any other tools or write files yourself. Then stop.\n\n${text}`
  const command = imageCommand("codex", cwd, prompt)
  // Attachments go straight after `exec`, ahead of its other flags, so the list of files ends there.
  const at = command.args.indexOf("exec") + 1
  const args = [...command.args.slice(0, at), ...files.flatMap((f) => ["--image", f]), ...command.args.slice(at)]
  const started = Date.now()
  const result = await runBounded(command.executable, args, { cwd, env: command.env, input: command.input, timeout: 600_000, limit: 16_777_216 })
  if (result.code !== 0 || result.timedOut || result.oversized) {
    const limit = /usage limit/i.test(result.stdout) ? " Codex is out of usage: paint with --painter=nano, which the Gemini key pays for." : ""
    throw new Error(`${label}: codex exited ${result.code}${result.timedOut ? ", timed out" : ""}.${limit} ${result.stdout.slice(-600)}`)
  }
  const events = result.stdout.split("\n").flatMap((line) => {
    try {
      return [JSON.parse(line) as unknown]
    } catch {
      return []
    }
  })
  const png = await readFile(imageOutput("codex", events))
  await log(`${label} codex image tool ${((Date.now() - started) / 1000).toFixed(0)} s`)
  return png
}

// Sobel edges, the strongest tenth of a picture's gradients, as a mask.
async function edges(src: string, width: number, height: number) {
  const g = await sharp(src).resize(width, height, { fit: "fill" }).greyscale().blur(1).raw().toBuffer()
  const mag = new Float32Array(width * height)
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const at = (dx: number, dy: number) => g[(y + dy) * width + x + dx]
      const gx = at(1, -1) + 2 * at(1, 0) + at(1, 1) - at(-1, -1) - 2 * at(-1, 0) - at(-1, 1)
      const gy = at(-1, 1) + 2 * at(0, 1) + at(1, 1) - at(-1, -1) - 2 * at(0, -1) - at(1, -1)
      mag[y * width + x] = Math.hypot(gx, gy)
    }
  const cut = [...mag].sort((a, b) => a - b)[Math.floor(mag.length * 0.9)]
  return mag.map((m) => (m > cut ? 1 : 0))
}

// How far a painting drifted from the render it repainted: the share of the render's edges with a painted edge within
// 2 and 8 px, measured at 1350 px wide so scores compare across sizes. Chance is about 42% and 75%. With `overlay`, also
// writes the render's edges in red over the painting.
export async function edgeDrift(src: string, painted: string, overlay?: string) {
  const width = 1350
  const height = Math.round((width * ((await sharp(src).metadata()).height ?? 0)) / ((await sharp(src).metadata()).width ?? 1))
  const [re, pe] = await Promise.all([edges(src, width, height), edges(painted, width, height)])
  const near = (r: number) => {
    let hit = 0
    let total = 0
    for (let y = r; y < height - r; y++)
      for (let x = r; x < width - r; x++) {
        if (!re[y * width + x]) continue
        total++
        search: for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++)
            if (pe[(y + dy) * width + x + dx]) {
              hit++
              break search
            }
      }
    return Math.round((100 * hit) / total)
  }
  if (overlay) {
    const rgba = Buffer.alloc(width * height * 4)
    for (let p = 0; p < width * height; p++) if (re[p]) rgba.set([255, 40, 40, 255], p * 4)
    await sharp(await sharp(painted).resize(width, height, { fit: "fill" }).modulate({ brightness: 0.75 }).toBuffer())
      .composite([{ input: rgba, raw: { width, height, channels: 4 } }])
      .jpeg({ quality: 85 })
      .toFile(overlay)
  }
  return { within2: near(2), within8: near(8) }
}

export interface InteriorDiffOptions {
  /** Top of the normalized height band in [0, 1] (default 0; e.g. 0..0.19 covers a standing figure's head). */
  from?: number
  /** Bottom of the normalized height band in [0, 1] (default 1). */
  to?: number
  /** Resampling lattice size (default 192). */
  grid?: number
  /** Per-channel distance from border median RGB to treat opaque pixels as foreground (default 18). */
  bgTolerance?: number
}

export interface InteriorDiffResult {
  meanAbsDiff: number | null
  cellsCompared: number
  totalBandCells: number
  from: number
  to: number
  grid: number
}

async function sampleInteriorLattice(src: string | Buffer, grid: number, bgTolerance: number) {
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width, height } = info
  const totalPx = width * height

  let transparentPx = 0
  for (let i = 0; i < totalPx; i++) if (data[i * 4 + 3] < 250) transparentPx++
  const useAlpha = transparentPx > totalPx * 0.02

  let bgR = 0
  let bgG = 0
  let bgB = 0
  if (!useAlpha) {
    const borderR: number[] = []
    const borderG: number[] = []
    const borderB: number[] = []
    const pushBorder = (x: number, y: number) => {
      const o = (y * width + x) * 4
      borderR.push(data[o])
      borderG.push(data[o + 1])
      borderB.push(data[o + 2])
    }
    for (let x = 0; x < width; x++) {
      pushBorder(x, 0)
      if (height > 1) pushBorder(x, height - 1)
    }
    for (let y = 1; y < height - 1; y++) {
      pushBorder(0, y)
      if (width > 1) pushBorder(width - 1, y)
    }
    borderR.sort((a, b) => a - b)
    borderG.sort((a, b) => a - b)
    borderB.sort((a, b) => a - b)
    const mid = borderR.length >> 1
    bgR = borderR[mid] ?? 0
    bgG = borderG[mid] ?? 0
    bgB = borderB[mid] ?? 0
  }

  const mask = new Uint8Array(totalPx)
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x
      const o = idx * 4
      const fg = useAlpha
        ? data[o + 3] >= 128
        : Math.max(Math.abs(data[o] - bgR), Math.abs(data[o + 1] - bgG), Math.abs(data[o + 2] - bgB)) > bgTolerance
      if (fg) {
        mask[idx] = 1
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }

  // Full-frame screenshots with uniform/no cutout fall back to comparing the whole frame.
  const hasFg = maxX >= minX && maxY >= minY
  const x0 = hasFg ? minX : 0
  const y0 = hasFg ? minY : 0
  const x1 = hasFg ? maxX + 1 : width
  const y1 = hasFg ? maxY + 1 : height
  const boxW = Math.max(1, x1 - x0)
  const boxH = Math.max(1, y1 - y0)

  const luma = new Float32Array(grid * grid)
  const solid = new Uint8Array(grid * grid)

  for (let gy = 0; gy < grid; gy++) {
    const ys = y0 + Math.floor((gy * boxH) / grid)
    const ye = Math.min(height, Math.max(ys + 1, y0 + Math.floor(((gy + 1) * boxH) / grid)))
    for (let gx = 0; gx < grid; gx++) {
      const xs = x0 + Math.floor((gx * boxW) / grid)
      const xe = Math.min(width, Math.max(xs + 1, x0 + Math.floor(((gx + 1) * boxW) / grid)))
      let sum = 0
      let count = 0
      let fgCount = 0
      for (let y = ys; y < ye; y++) {
        for (let x = xs; x < xe; x++) {
          const idx = y * width + x
          const o = idx * 4
          sum += (0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2]) / 255
          count++
          if (!hasFg || mask[idx]) fgCount++
        }
      }
      const cell = gy * grid + gx
      luma[cell] = count ? sum / count : 0
      solid[cell] = count > 0 && fgCount > count / 2 ? 1 : 0
    }
  }
  return { luma, solid }
}

// Appearance difference INSIDE the foreground silhouette, banded by height, between two renders or a
// render and its reference. Silhouette/edge metrics miss interior regressions (such as a smeared face);
// this aligns foreground bounding boxes on a common lattice and compares area-averaged luminance only
// on cells that are foreground in both images.
// Adapted from img2threejs (forge/stage4_review/interior_difference.py, Apache-2.0).
export async function interiorDiff(baseline: string | Buffer, render: string | Buffer, opts: InteriorDiffOptions = {}): Promise<InteriorDiffResult> {
  const grid = Math.max(8, Math.round(opts.grid ?? 192))
  const from = Math.max(0, Math.min(1, opts.from ?? 0))
  const to = Math.max(from, Math.min(1, opts.to ?? 1))
  const bgTolerance = opts.bgTolerance ?? 18

  const [a, b] = await Promise.all([sampleInteriorLattice(baseline, grid, bgTolerance), sampleInteriorLattice(render, grid, bgTolerance)])

  const firstRow = Math.min(grid - 1, Math.floor(from * grid))
  const lastRow = Math.min(grid, Math.max(firstRow + 1, Math.ceil(to * grid)))
  let sumDiff = 0
  let cellsCompared = 0
  for (let gy = firstRow; gy < lastRow; gy++) {
    const row = gy * grid
    for (let gx = 0; gx < grid; gx++) {
      const idx = row + gx
      if (a.solid[idx] && b.solid[idx]) {
        sumDiff += Math.abs(a.luma[idx] - b.luma[idx])
        cellsCompared++
      }
    }
  }

  return {
    meanAbsDiff: cellsCompared > 0 ? sumDiff / cellsCompared : null,
    cellsCompared,
    totalBandCells: (lastRow - firstRow) * grid,
    from,
    to,
    grid,
  }
}
