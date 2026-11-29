import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { FigureJobMaker } from "@d20/gm-core/host/figures"
import { defaultHeightForHero, type VariantHeroInfo } from "@d20/gm-core/host/variant-plan"
import { locateBlender, locatePainter } from "./capabilities"
import { runBounded } from "./cli.mjs"
import { falQueue, pngDataUri } from "./fal-client"
import { extractGlbImage, inspectGlbBaseColors, renameGlbAnimations, replaceGlbImages } from "./glb-texture"
import { imageCommand, imageOutput } from "./image-cli.mjs"
import type { LocalFigureBundle } from "./local-figures"

const run = runBounded as (
  binary: string,
  args: string[],
  options?: { cwd?: string; input?: string; env?: Record<string, string | undefined>; timeout?: number; limit?: number; signal?: AbortSignal }
) => Promise<{ code: number | null; stdout: string; timedOut: boolean; oversized: boolean }>

const HI3D = { endpoint: "hitem3d/hi3d/v3.0/multi-view-to-3d", faces: 200_000, label: "Hi3D v3.0 on fal, rigged by Hyper3D" }
const LOWPOLY = { endpoint: "hyper3d/lowpoly/image-to-3d", faces: 10_000, label: "Hyper3D Low Poly on fal, rigged by Hyper3D" }
const HYPER_RIG = { endpoint: "hyper3d/rigging", list: "hyper3d/rigging/animations" }
const FAL_SHEET = "fal-ai/flux-pro/v1.1"

const WANT_CLIPS: [string, RegExp, boolean][] = [
  ["Idle", /\bidle\b/i, true],
  ["Walk", /\bwalk\b/i, true],
  ["Run", /\brun\b/i, true],
  ["Sneak", /\b(sneak|crouch)\b/i, true],
  ["Shoot", /\b(bow|archer|arrow|shoot)/i, false],
  ["Swing", /\b(sword|slash|swing)/i, false],
  ["Cast", /\b(cast|magic|spell)/i, false],
  ["Sidestep", /\b(sidestep|dodge|evade)/i, false],
  ["Hit", /\b(hit|hurt|damage|react)/i, false],
  ["Fall", /\b(fall|death|die|knock)/i, false],
]

type StockAnim = { animation_id: string; display_name?: string; content_description?: string; loop?: boolean }
type MeshResponse = { model_mesh?: { url?: string } }
type FluxResponse = { images?: { url?: string }[] }

function resolveSculptScript(): string {
  const candidates = [
    ...(typeof __dirname !== "undefined" ? [join(__dirname, "sculpt.py")] : []),
    join(process.cwd(), "apps", "desktop", "runtime", "sculpt.py"),
    join(process.cwd(), "runtime", "sculpt.py"),
  ]
  const found = candidates.find((p) => existsSync(p))
  if (!found) throw new Error("Blender sculpt helper (sculpt.py) is missing from this build.")
  return found
}

/** Builds the front+back photoreal studio A-pose reference sheet prompt matching asset-library/pipeline/build.ts. */
export function buildAPosePrompt(hero: VariantHeroInfo): string {
  const desc = [hero.gender, hero.race, hero.archetype].filter(Boolean).join(" ")
  return [
    `Make one landscape character reference sheet of a fantasy tabletop hero for building a 3D model: ${hero.name}, ${desc}. ${hero.appearance ?? ""}`.trim(),
    "",
    "Two full-body views side by side at the same scale, each filling the frame's height from the top of the head to the soles of the feet: on the left the front view, on the right the back view seen from directly behind with no face visible.",
    "",
    "Pose, in both views: standing upright in a relaxed A-pose, body straight, feet slightly apart with a clear gap of background between the legs, both arms hanging down and held out from the body at about 40 degrees with a clear gap of background between each arm and the body all the way down, both hands empty and open with fingers relaxed. No weapon in either hand, no shield held (weapons stowed in a scabbard or quiver).",
    "Face: neutral, alert expression, eyes clearly open, mouth closed, looking straight ahead.",
    "Style: realistic-stylized fantasy studio character photograph with worn leather, woven cloth, and muted earthy colors. Soft, even, shadowless studio light from the front, identical in both views, no rim light, no cast shadow.",
    "Background: flat, plain mid-grey (#808080) edge to edge. No text, no labels, no base, no floor line, no border.",
  ].join("\n")
}

export type GeneratedSheet = {
  hash: string
  sheet: Buffer
  front: Buffer
  back: Buffer
}

/** Generates and splits an A-pose front+back reference sheet using the host's image CLI ($0) or fal ($0.04 fallback). */
export async function generateAPoseSheet(opts: {
  hero: VariantHeroInfo & { id: string }
  scratch: string
  falKey?: string | null
  blenderPath?: string | null
  progress?: (stage: string) => Promise<void>
  signal?: AbortSignal
  fetchImpl?: typeof fetch
}): Promise<GeneratedSheet> {
  const blender = opts.blenderPath ?? locateBlender()
  if (!blender) throw new Error("Install Blender on this host to prepare A-pose sheets.")
  const script = resolveSculptScript()
  const workDir = join(opts.scratch, `sheet-${opts.hero.id.replace(/[^a-z0-9-]/gi, "")}-${Date.now()}`)
  mkdirSync(workDir, { recursive: true })

  const prompt = buildAPosePrompt(opts.hero)
  const rawInput = join(workDir, "raw-sheet.png")
  const painter = locatePainter()
  const get = opts.fetchImpl ?? fetch

  if (painter) {
    await opts.progress?.(`Painting A-pose sheet with ${painter} ($0)…`)
    const cliPrompt = `Use only your built-in ${painter === "codex" ? "image generation" : "image_gen"} tool exactly once to generate one landscape image. Do not use any other tools or write files yourself. Then stop.\n\n${prompt}`
    const cmd = imageCommand(painter, workDir, cliPrompt, "apose")
    const res = await run(cmd.executable, cmd.args, { cwd: workDir, env: cmd.env, input: cmd.input, timeout: 300_000, limit: 8_388_608, signal: opts.signal })
    if (opts.signal?.aborted) throw new Error("aborted")
    if (res.code !== 0 || res.timedOut || res.oversized) {
      throw new Error(`${painter} could not generate the A-pose sheet for ${opts.hero.name}.`)
    }
    const events = res.stdout.split("\n").flatMap((line) => {
      try {
        return [JSON.parse(line)]
      } catch {
        return []
      }
    })
    const produced = imageOutput(painter, events)
    writeFileSync(rawInput, readFileSync(produced))
  } else {
    if (!opts.falKey?.trim()) throw new Error("Add your fal API key in Settings (or install Codex/Grok CLI) to paint A-pose sheets.")
    await opts.progress?.("Generating A-pose sheet on fal…")
    const out = await falQueue<FluxResponse>({
      key: opts.falKey,
      endpoint: FAL_SHEET,
      label: `sheet ${opts.hero.name}`,
      input: {
        prompt,
        image_size: "landscape_4_3",
        output_format: "png",
        safety_tolerance: "2",
      },
      signal: opts.signal,
      fetchImpl: get,
    })
    const url = out.images?.[0]?.url
    if (!url) throw new Error("fal did not return an A-pose sheet image.")
    const imgRes = await get(url, { signal: opts.signal })
    if (!imgRes.ok) throw new Error(`Could not download A-pose sheet (${imgRes.status}).`)
    writeFileSync(rawInput, Buffer.from(await imgRes.arrayBuffer()))
  }

  await opts.progress?.("Splitting front & back A-pose views…")
  const outSheet = join(workDir, "sheet.png")
  const outFront = join(workDir, "apose-front.png")
  const outBack = join(workDir, "apose-back.png")
  const specPath = join(workDir, "split-spec.json")
  writeFileSync(specPath, JSON.stringify({ mode: "split-sheet", input: rawInput, outSheet, outFront, outBack }))

  const splitRes = await run(blender, ["-b", "--factory-startup", "-P", script, "--", specPath], {
    cwd: workDir,
    timeout: 90_000,
    limit: 2 * 1024 * 1024,
    signal: opts.signal,
  })
  if (opts.signal?.aborted) throw new Error("aborted")
  if (splitRes.code !== 0 || !splitRes.stdout.includes("SCULPT_OK ")) {
    throw new Error("Could not split the A-pose sheet into front and back views.")
  }

  const sheet = readFileSync(outSheet)
  const front = readFileSync(outFront)
  const back = readFileSync(outBack)
  const hash = createHash("sha256").update(front).update(back).digest("hex").slice(0, 16)
  return { hash, sheet, front, back }
}

/** Picks Hyper3D stock animation IDs for our game clip roles from the fal stock list. */
export function pickHyper3DClips(animations: StockAnim[]): Record<string, string> {
  const picks: Record<string, string> = {}
  for (const [role, match, loops] of WANT_CLIPS) {
    const found = animations.filter((a) => match.test(`${a.display_name ?? ""} ${a.content_description ?? ""} ${a.animation_id}`))
    const pick = found.find((a) => Boolean(a.loop) === loops) ?? found[0]
    if (pick) picks[role] = pick.animation_id
  }
  return picks
}

/** Builds a figure.json `motion` map from the renamed clips actually present in the rigged GLB. */
export function motionFromClips(clips: readonly string[]) {
  const has = (name: string) => clips.includes(name)
  const moves: Record<string, string> = {}
  if (has("Swing")) moves.melee = "Swing"
  if (has("Shoot")) moves.ranged = "Shoot"
  if (has("Sidestep")) moves.dodge = "Sidestep"
  else if (has("Dodge")) moves.dodge = "Dodge"
  if (has("Cast")) moves.cast = "Cast"
  return {
    ...(has("Idle") ? { idle: "Idle" } : {}),
    ...(has("Walk") ? { walk: "Walk" } : {}),
    ...(has("Hit") ? { hit: "Hit" } : {}),
    ...(has("Fall") ? { fall: "Fall" } : {}),
    ...(Object.keys(moves).length ? { moves } : {}),
  }
}

export type BuildSculptOptions = {
  hero: VariantHeroInfo & { id: string }
  maker: FigureJobMaker
  falKey: string
  scratch: string
  frontPng: Buffer
  backPng: Buffer
  blenderPath?: string | null
  progress?: (stage: string) => Promise<void>
  signal?: AbortSignal
  fetchImpl?: typeof fetch
  pollMs?: number
}

/**
 * Runs a bespoke 3D sculpt on fal (Hyper3D Low Poly ~$0.40 or Hi3D v3.0 ~$2.30) + Hyper3D Rigging,
 * then compresses textures to WebP for lod0/lod1 and crops thumb.webp via headless Blender.
 */
export async function buildSculptFigure(opts: BuildSculptOptions): Promise<LocalFigureBundle> {
  const blender = opts.blenderPath ?? locateBlender()
  if (!blender) throw new Error("Install Blender on this host to finalize sculpted 3D figures.")
  const script = resolveSculptScript()
  const get = opts.fetchImpl ?? fetch
  const workDir = join(opts.scratch, `sculpt-${opts.hero.id.replace(/[^a-z0-9-]/gi, "")}-${Date.now()}`)
  mkdirSync(workDir, { recursive: true })

  const frontPath = join(workDir, "apose-front.png")
  writeFileSync(frontPath, opts.frontPng)

  await opts.progress?.("Fetching Hyper3D animation library…")
  const listOut = await falQueue<{ animations?: StockAnim[] }>({
    key: opts.falKey,
    endpoint: HYPER_RIG.list,
    label: "hyper3d animations",
    input: { category: "human" },
    signal: opts.signal,
    fetchImpl: get,
    pollMs: opts.pollMs,
  })
  const picks = pickHyper3DClips(listOut.animations ?? [])
  const frontUri = pngDataUri(opts.frontPng)
  const backUri = pngDataUri(opts.backPng)

  const isHi3d = opts.maker === "hi3d"
  const makerMeta = isHi3d ? HI3D : LOWPOLY
  await opts.progress?.(isHi3d ? "Sculpting Hi3D 3D model on fal (~5–10 min)…" : "Sculpting Low Poly 3D model on fal (~2–3 min)…")

  const modelOut = await falQueue<MeshResponse>({
    key: opts.falKey,
    endpoint: makerMeta.endpoint,
    label: `${opts.maker} ${opts.hero.name}`,
    input: isHi3d
      ? {
          front_image_url: frontUri,
          back_image_url: backUri,
          resolution: "2048quality",
          face_count: HI3D.faces,
          enable_texture: true,
          enable_pbr: true,
          shading: 0.5,
          export_format: "glb",
        }
      : {
          image_urls: [frontUri, backUri],
          image_labels: ["F", "B"],
          prompt: `${opts.hero.name}, ${[opts.hero.gender, opts.hero.race, opts.hero.archetype].filter(Boolean).join(" ")}. ${opts.hero.appearance ?? ""}`.trim(),
          face_count: LOWPOLY.faces,
          mesh_mode: "Quad",
          material: "PBR",
          resolution: "High",
          texture_mode: "high",
          geometry_file_format: "glb",
        },
    signal: opts.signal,
    fetchImpl: get,
    pollMs: opts.pollMs,
    onStatus: async (status, i) => {
      if (i % 4 === 0) await opts.progress?.(`Sculpting 3D model on fal (${status.toLowerCase()})…`)
    },
  })
  const modelUrl = modelOut.model_mesh?.url
  if (!modelUrl) throw new Error("fal did not return a 3D model URL.")

  await opts.progress?.("Rigging & animating on Hyper3D…")
  const rigOut = await falQueue<MeshResponse>({
    key: opts.falKey,
    endpoint: HYPER_RIG.endpoint,
    label: `rig ${opts.hero.name}`,
    input: {
      model_url: modelUrl,
      bone_template: "human",
      image_url: frontUri,
      skinning_method: "core",
      animation_presets: Object.values(picks),
      in_place: true,
      geometry_file_format: "glb",
    },
    signal: opts.signal,
    fetchImpl: get,
    pollMs: opts.pollMs,
    onStatus: async (status, i) => {
      if (i % 4 === 0) await opts.progress?.(`Rigging on Hyper3D (${status.toLowerCase()})…`)
    },
  })
  const riggedUrl = rigOut.model_mesh?.url
  if (!riggedUrl) throw new Error("Hyper3D rigging did not return a rigged GLB URL.")

  await opts.progress?.("Downloading rigged GLB…")
  const glbRes = await get(riggedUrl, { signal: opts.signal })
  if (!glbRes.ok) throw new Error(`Could not download rigged GLB (${glbRes.status}).`)
  const rawGlb = Buffer.from(await glbRes.arrayBuffer())

  const stockToRole = Object.fromEntries(Object.entries(picks).map(([role, stockId]) => [stockId, role]))
  const { glb: namedGlb, clips } = renameGlbAnimations(rawGlb, stockToRole)

  await opts.progress?.("Optimizing textures & thumbnail in Blender…")
  const info = inspectGlbBaseColors(namedGlb)
  const texSpecs: { index: number; input: string; outLod0: string; outLod1: string; lod0Max: number; lod1Max: number }[] = []
  for (const idx of info.allImageIndices) {
    const raw = extractGlbImage(namedGlb, idx)
    if (!raw) continue
    const ext = raw.mimeType === "image/webp" ? "webp" : raw.mimeType === "image/jpeg" ? "jpg" : "png"
    const inPath = join(workDir, `in_tex_${idx}.${ext}`)
    writeFileSync(inPath, raw.bytes)
    texSpecs.push({
      index: idx,
      input: inPath,
      outLod0: join(workDir, `lod0_tex_${idx}.webp`),
      outLod1: join(workDir, `lod1_tex_${idx}.webp`),
      lod0Max: 2048,
      lod1Max: 1024,
    })
  }

  const outThumb = join(workDir, "thumb.webp")
  const specPath = join(workDir, "compress-spec.json")
  writeFileSync(specPath, JSON.stringify({ mode: "compress-textures", textures: texSpecs, frontImage: frontPath, outThumb }))

  const compRes = await run(blender, ["-b", "--factory-startup", "-P", script, "--", specPath], {
    cwd: workDir,
    timeout: 180_000,
    limit: 2 * 1024 * 1024,
    signal: opts.signal,
  })
  if (opts.signal?.aborted) throw new Error("aborted")
  if (compRes.code !== 0 || !compRes.stdout.includes("SCULPT_OK ")) {
    throw new Error(`Blender failed while optimizing sculpted textures (exit ${compRes.code}).`)
  }

  const lod0Rep = new Map<number, { bytes: Buffer; mimeType: "image/webp" | "image/png" }>()
  const lod1Rep = new Map<number, { bytes: Buffer; mimeType: "image/webp" | "image/png" }>()
  for (const t of texSpecs) {
    if (existsSync(t.outLod0)) lod0Rep.set(t.index, { bytes: readFileSync(t.outLod0), mimeType: "image/webp" })
    if (existsSync(t.outLod1)) lod1Rep.set(t.index, { bytes: readFileSync(t.outLod1), mimeType: "image/webp" })
  }

  const lod0Buf = lod0Rep.size ? replaceGlbImages(namedGlb, lod0Rep) : namedGlb
  const lod1Buf = lod1Rep.size ? replaceGlbImages(namedGlb, lod1Rep) : lod0Buf
  const thumbBuf = existsSync(outThumb) ? readFileSync(outThumb) : undefined
  const height = defaultHeightForHero(opts.hero)

  const figureJson = {
    id: `custom-${opts.hero.id}`,
    name: opts.hero.name,
    role: [opts.hero.race, opts.hero.archetype].filter(Boolean).join(" ") || "Hero",
    party: true,
    height,
    thumb: "thumb.webp",
    source: {
      generator: makerMeta.label,
      built: new Date().toISOString().slice(0, 10),
    },
    rig: { bones: 0, weights: "hyper3d" },
    clips,
    motion: motionFromClips(clips),
  }
  const metaBuf = Buffer.from(JSON.stringify(figureJson, null, 2), "utf8")

  const hasher = createHash("sha256")
  hasher.update("lod0.glb")
  hasher.update(lod0Buf)
  hasher.update("lod1.glb")
  hasher.update(lod1Buf)
  hasher.update("figure.json")
  hasher.update(metaBuf)
  if (thumbBuf) {
    hasher.update("thumb.webp")
    hasher.update(thumbBuf)
  }

  return {
    hash: hasher.digest("hex").slice(0, 16),
    label: opts.hero.name,
    height,
    generator: makerMeta.label,
    files: {
      "lod0.glb": lod0Buf,
      "lod1.glb": lod1Buf,
      "figure.json": metaBuf,
      ...(thumbBuf ? { "thumb.webp": thumbBuf } : {}),
    },
    sizes: {
      "lod0.glb": lod0Buf.length,
      "lod1.glb": lod1Buf.length,
      "figure.json": metaBuf.length,
      ...(thumbBuf ? { "thumb.webp": thumbBuf.length } : {}),
    },
  }
}
