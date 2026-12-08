import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import type { Llm } from "@d20/gm-core"
import { matchStock3DFigure, resolveStock3DId, STOCK_3D_BY_ID } from "@d20/gm-core/host/figures"
import { planVariantFromHero, type VariantHeroInfo } from "@d20/gm-core/host/variant-plan"
import { locateBlender } from "./capabilities"
import { runBounded } from "./cli.mjs"
import { syncFigureFiles } from "./files"
import { extractGlbImage, inspectGlbBaseColors, replaceGlbImages, withoutFaceCard } from "./glb-texture"
import type { LocalFigureBundle } from "./local-figures"
import { artDir } from "./paint"

const run = runBounded as (
  binary: string,
  args: string[],
  options?: { cwd?: string; input?: string; env?: Record<string, string | undefined>; timeout?: number; limit?: number; signal?: AbortSignal }
) => Promise<{ code: number | null; stdout: string; timedOut: boolean; oversized: boolean }>

const extOf = (mimeType: string) => (mimeType === "image/webp" ? "webp" : mimeType === "image/jpeg" ? "jpg" : "png")

function resolveVariantScript(): string {
  const candidates = [
    ...(typeof __dirname !== "undefined" ? [join(__dirname, "variant.py")] : []),
    join(process.cwd(), "apps", "desktop", "runtime", "variant.py"),
    join(process.cwd(), "runtime", "variant.py"),
  ]
  const found = candidates.find((p) => existsSync(p))
  if (!found) throw new Error("Blender variant script (variant.py) is missing from this build.")
  return found
}

function findWorkspaceDir(rel: string): string | undefined {
  const starts = [process.cwd(), ...(typeof __dirname !== "undefined" ? [__dirname] : [])]
  for (const start of starts) {
    let dir = resolve(start)
    for (let depth = 0; depth < 6; depth++) {
      const candidate = join(dir, rel)
      if (existsSync(candidate)) return candidate
      const parent = dirname(dir)
      if (parent === dir) break
      dir = parent
    }
  }
  return undefined
}

export async function resolveBaseFigureDir(data: string, baseId: string, fetchImpl: typeof fetch = fetch): Promise<string> {
  const rel = join("asset-library", "characters", baseId)
  const localCache = join(data, "files", rel)
  const repoDir = findWorkspaceDir(rel)
  const hasAll = (dir: string | undefined): dir is string =>
    Boolean(dir && existsSync(join(dir, "lod0.glb")) && existsSync(join(dir, "lod1.glb")) && existsSync(join(dir, "figure.json")))
  if (hasAll(localCache)) return localCache
  if (hasAll(repoDir)) return repoDir
  await syncFigureFiles(data, [`/asset-library/characters/${baseId}`], fetchImpl)
  if (hasAll(localCache)) return localCache
  throw new Error(`Base 3D figure "${baseId}" could not be downloaded.`)
}

export type BuildVariantOptions = {
  data: string
  scratch: string
  hero: VariantHeroInfo & { id: string }
  baseId?: string
  recolor?: string
  llm?: Llm
  blenderPath?: string | null
  faceImagePath?: string | null
  progress?: (stage: string) => Promise<void>
  signal?: AbortSignal
  fetchImpl?: typeof fetch
}

/**
 * Builds a $0 3D hero variant on the host using headless Blender + lossless GLB texture swapping:
 * - Preserves the base stock figure's verified skeleton, skin weights, and animation clips
 * - Recolors cloth/leather from the hero's appearance (or host note) while protecting skin, metal, and face
 * - Optionally projects a custom face onto front-facing head UVs when a local portrait PNG is available
 */
export async function buildVariantFigure(opts: BuildVariantOptions): Promise<{ baseId: string; bundle: LocalFigureBundle }> {
  const blender = opts.blenderPath ?? locateBlender()
  if (!blender) throw new Error("Install Blender on this host to build $0 3D variants.")
  const script = resolveVariantScript()

  const resolvedBaseId = opts.baseId ? resolveStock3DId(opts.baseId) : undefined
  const baseStock = (resolvedBaseId && STOCK_3D_BY_ID[resolvedBaseId]) || matchStock3DFigure(opts.hero)
  const baseId = baseStock.id

  await opts.progress?.(`Preparing ${baseStock.name} base model…`)
  const baseDir = await resolveBaseFigureDir(opts.data, baseId, opts.fetchImpl)
  if (opts.signal?.aborted) throw new Error("aborted")

  // A base figure's face may be a part of its own with its own texture, which a variant's colours and face would
  // lie under: the variant draws its face from the body's texture, as it recolours and repaints that.
  const lod0Buf = withoutFaceCard(readFileSync(join(baseDir, "lod0.glb")))
  const lod1Buf = withoutFaceCard(readFileSync(join(baseDir, "lod1.glb")))
  const baseMeta = JSON.parse(readFileSync(join(baseDir, "figure.json"), "utf8")) as Record<string, unknown>

  const lod0Info = inspectGlbBaseColors(lod0Buf)
  const lod1Info = inspectGlbBaseColors(lod1Buf)
  if (!lod0Info.baseColorIndices.length) throw new Error(`Base figure "${baseId}" has no BaseColor texture to recolor.`)

  await opts.progress?.("Planning outfit colors…")
  const plan = opts.llm
    ? await planVariantFromHero(opts.llm, opts.hero, baseStock, opts.recolor)
    : (await import("@d20/gm-core/host/variant-plan")).fallbackVariantPlan(opts.hero, baseStock, opts.recolor)
  if (opts.signal?.aborted) throw new Error("aborted")

  const workDir = join(opts.scratch, `variant-${opts.hero.id.replace(/[^a-z0-9-]/gi, "")}-${Date.now()}`)
  mkdirSync(workDir, { recursive: true })

  // Use explicit faceImagePath if given, else reuse any already-painted local portrait for this hero ($0, instant).
  const localPortrait = join(artDir(opts.data, opts.hero.id), "portrait.png")
  const faceImage = opts.faceImagePath && existsSync(opts.faceImagePath) ? opts.faceImagePath : existsSync(localPortrait) ? localPortrait : undefined

  const textureSpecs: {
    index: number
    lod1Index?: number
    base: string
    metal?: string
    outLod0: string
    outLod1?: string
    lod1Size: number
  }[] = []

  for (let i = 0; i < lod0Info.baseColorIndices.length; i++) {
    const idx = lod0Info.baseColorIndices[i]
    const raw = extractGlbImage(lod0Buf, idx)
    if (!raw) continue
    const basePath = join(workDir, `in_base_${idx}.${extOf(raw.mimeType)}`)
    writeFileSync(basePath, raw.bytes)

    let metalPath: string | undefined
    const mrIdx = lod0Info.metallicRoughnessByBase[idx]
    if (mrIdx !== undefined) {
      const mrRaw = extractGlbImage(lod0Buf, mrIdx)
      if (mrRaw) {
        metalPath = join(workDir, `in_mr_${mrIdx}.${extOf(mrRaw.mimeType)}`)
        writeFileSync(metalPath, mrRaw.bytes)
      }
    }

    const lod1Index = lod1Info.baseColorIndices[i]
    textureSpecs.push({
      index: idx,
      ...(lod1Index !== undefined ? { lod1Index } : {}),
      base: basePath,
      ...(metalPath ? { metal: metalPath } : {}),
      outLod0: join(workDir, `out_lod0_${idx}.webp`),
      ...(lod1Index !== undefined ? { outLod1: join(workDir, `out_lod1_${lod1Index}.webp`) } : {}),
      lod1Size: 1024,
    })
  }

  const baseThumbPath = join(baseDir, "thumb.webp")
  const outThumbPath = join(workDir, "thumb.webp")
  const specPath = join(workDir, "spec.json")
  writeFileSync(
    specPath,
    JSON.stringify({
      lod0: join(baseDir, "lod0.glb"),
      rules: plan.rules,
      ...(faceImage ? { faceImage } : {}),
      ...(existsSync(baseThumbPath) ? { baseThumb: baseThumbPath } : {}),
      outThumb: outThumbPath,
      textures: textureSpecs,
    })
  )

  await opts.progress?.("Recoloring 3D variant in Blender…")
  const result = await run(blender, ["-b", "--factory-startup", "-P", script, "--", specPath], {
    cwd: workDir,
    timeout: 180_000,
    limit: 4 * 1024 * 1024,
    signal: opts.signal,
  })
  if (opts.signal?.aborted) throw new Error("aborted")
  if (result.code !== 0 || result.timedOut) {
    throw new Error(result.timedOut ? "Blender timed out while building the 3D variant." : `Blender failed while building the 3D variant (exit ${result.code}).`)
  }
  const okLine = result.stdout.split("\n").find((line) => line.startsWith("VARIANT_OK "))
  if (!okLine) throw new Error("Blender did not finish writing the 3D variant.")

  await opts.progress?.("Packing 3D variant GLBs…")
  const lod0Rep = new Map<number, { bytes: Buffer; mimeType: "image/webp" | "image/png" }>()
  const lod1Rep = new Map<number, { bytes: Buffer; mimeType: "image/webp" | "image/png" }>()
  for (const t of textureSpecs) {
    if (existsSync(t.outLod0)) lod0Rep.set(t.index, { bytes: readFileSync(t.outLod0), mimeType: "image/webp" })
    if (t.lod1Index !== undefined && t.outLod1 && existsSync(t.outLod1)) {
      lod1Rep.set(t.lod1Index, { bytes: readFileSync(t.outLod1), mimeType: "image/webp" })
    }
  }

  const nextLod0 = replaceGlbImages(lod0Buf, lod0Rep)
  const nextLod1 = lod1Rep.size ? replaceGlbImages(lod1Buf, lod1Rep) : lod1Buf
  const height = plan.height ?? baseStock.height
  const baseSource = (baseMeta.source as Record<string, unknown> | undefined) ?? {}
  const nextMeta = {
    ...baseMeta,
    id: `variant-${opts.hero.id}`,
    name: opts.hero.name,
    role: [opts.hero.race, opts.hero.archetype].filter(Boolean).join(" ") || String(baseMeta.role ?? "Hero"),
    height,
    source: {
      ...baseSource,
      variantOf: baseId,
      built: new Date().toISOString().slice(0, 10),
    },
  }
  const metaBuf = Buffer.from(JSON.stringify(nextMeta, null, 2), "utf8")
  const thumbBuf = existsSync(outThumbPath) ? readFileSync(outThumbPath) : existsSync(baseThumbPath) ? readFileSync(baseThumbPath) : undefined

  const hasher = createHash("sha256")
  hasher.update("lod0.glb")
  hasher.update(nextLod0)
  hasher.update("lod1.glb")
  hasher.update(nextLod1)
  hasher.update("figure.json")
  hasher.update(metaBuf)
  if (thumbBuf) {
    hasher.update("thumb.webp")
    hasher.update(thumbBuf)
  }

  const files: LocalFigureBundle["files"] = {
    "lod0.glb": nextLod0,
    "lod1.glb": nextLod1,
    "figure.json": metaBuf,
    ...(thumbBuf ? { "thumb.webp": thumbBuf } : {}),
  }
  const sizes: LocalFigureBundle["sizes"] = {
    "lod0.glb": nextLod0.length,
    "lod1.glb": nextLod1.length,
    "figure.json": metaBuf.length,
    ...(thumbBuf ? { "thumb.webp": thumbBuf.length } : {}),
  }

  return {
    baseId,
    bundle: {
      hash: hasher.digest("hex").slice(0, 16),
      label: opts.hero.name,
      height,
      generator: typeof baseSource.generator === "string" ? baseSource.generator : undefined,
      files,
      sizes,
    },
  }
}
