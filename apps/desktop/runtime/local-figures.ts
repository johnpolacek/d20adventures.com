import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { HERO_FIGURE_FILE_RULES, HERO_FIGURE_FILES, type HeroFigureFile, STOCK_3D_BY_ID } from "@d20/gm-core/host/figures"

export type LocalFigureOption = {
  id: string
  name: string
  role?: string
  height?: number
  generator?: string
  /** Absolute directory on the host's disk holding lod0.glb, lod1.glb, figure.json (and optional thumb.webp). */
  dir: string
  /** Base64 data URL of thumb.webp if present, so the lobby picker can preview it. */
  thumb?: string
}

const REQUIRED = HERO_FIGURE_FILES.filter((f) => HERO_FIGURE_FILE_RULES[f].required)

function hasRequiredFiles(dir: string) {
  return REQUIRED.every((file) => existsSync(join(dir, file)))
}

function readOption(dir: string, fallbackId: string): LocalFigureOption | null {
  if (!hasRequiredFiles(dir)) return null
  try {
    const meta = JSON.parse(readFileSync(join(dir, "figure.json"), "utf8")) as {
      id?: string
      name?: string
      role?: string
      height?: number
      source?: { generator?: string }
    }
    const id = typeof meta.id === "string" && meta.id.trim() ? meta.id.trim() : fallbackId
    const name = typeof meta.name === "string" && meta.name.trim() ? meta.name.trim() : id
    const thumbPath = join(dir, "thumb.webp")
    const thumb =
      existsSync(thumbPath) && statSync(thumbPath).size <= HERO_FIGURE_FILE_RULES["thumb.webp"].maxBytes
        ? `data:image/webp;base64,${readFileSync(thumbPath).toString("base64")}`
        : undefined
    return {
      id,
      name,
      ...(typeof meta.role === "string" && meta.role.trim() ? { role: meta.role.trim() } : {}),
      ...(typeof meta.height === "number" && Number.isFinite(meta.height) ? { height: meta.height } : {}),
      ...(typeof meta.source?.generator === "string" && meta.source.generator.trim() ? { generator: meta.source.generator.trim() } : {}),
      dir: resolve(dir),
      ...(thumb ? { thumb } : {}),
    }
  } catch {
    return null
  }
}

/** Directories on this host where local custom 3D figures may live. */
export function localFigureRoots(data?: string): string[] {
  const roots: string[] = []
  if (data) roots.push(resolve(join(data, "creator", "figures")))
  const starts = [process.cwd(), ...(typeof __dirname !== "undefined" ? [__dirname] : [])]
  for (const start of starts) {
    let dir = resolve(start)
    for (let depth = 0; depth < 6; depth++) {
      const candidate = join(dir, "asset-library", "characters")
      if (existsSync(candidate)) {
        if (!roots.includes(candidate)) roots.push(candidate)
        return roots
      }
      const parent = dirname(dir)
      if (parent === dir) break
      dir = parent
    }
  }
  return roots
}

/** Lists host-local custom 3D figure folders (excluding figures already published in the stock catalog). */
export function listLocalFigures(data?: string): LocalFigureOption[] {
  const found: LocalFigureOption[] = []
  const seen = new Set<string>()
  for (const root of localFigureRoots(data)) {
    if (!existsSync(root)) continue
    let entries: string[]
    try {
      entries = readdirSync(root)
    } catch {
      continue
    }
    const isRepo = root.endsWith(join("asset-library", "characters"))
    for (const name of entries.sort()) {
      if (isRepo && name in STOCK_3D_BY_ID) continue
      const dir = join(root, name)
      try {
        if (!statSync(dir).isDirectory()) continue
      } catch {
        continue
      }
      const option = readOption(dir, name)
      if (!option || seen.has(option.id)) continue
      seen.add(option.id)
      found.push(option)
    }
  }
  return found
}

export type LocalFigureBundle = {
  hash: string
  label: string
  height?: number
  generator?: string
  files: Partial<Record<HeroFigureFile, Buffer>>
  sizes: Partial<Record<HeroFigureFile, number>>
}

/** Reads and validates a host-local 3D figure folder inside the allowed roots, ready for presigned S3 upload. */
export function readLocalFigureBundle(dir: string, data?: string): LocalFigureBundle {
  const target = resolve(dir)
  const allowed = localFigureRoots(data).some((root) => {
    const rel = relative(root, target)
    return Boolean(rel) && !rel.startsWith("..") && !rel.includes("..")
  })
  if (!allowed) throw new Error("Choose a 3D figure from your local figures folder.")
  const option = readOption(target, "custom")
  if (!option) throw new Error("That figure folder is missing lod0.glb, lod1.glb, or figure.json.")
  const files: Partial<Record<HeroFigureFile, Buffer>> = {}
  const sizes: Partial<Record<HeroFigureFile, number>> = {}
  const hasher = createHash("sha256")
  for (const name of HERO_FIGURE_FILES) {
    const filePath = join(target, name)
    const rule = HERO_FIGURE_FILE_RULES[name]
    if (!existsSync(filePath)) {
      if (rule.required) throw new Error(`Missing required figure file: ${name}.`)
      continue
    }
    const buf = readFileSync(filePath)
    if (buf.length < 2 || buf.length > rule.maxBytes) throw new Error(`${name} is outside the allowed size limit.`)
    files[name] = buf
    sizes[name] = buf.length
    hasher.update(name)
    hasher.update(buf)
  }
  return {
    hash: hasher.digest("hex").slice(0, 16),
    label: option.name,
    height: option.height,
    generator: option.generator,
    files,
    sizes,
  }
}

/** Copies an uploaded bundle into `<data>/files/<folder>/` so the host's own 127.0.0.1 file server serves it immediately. */
export function cacheHeroFigureLocally(data: string | undefined, folder: string, files: Partial<Record<HeroFigureFile, Buffer>>) {
  if (!data) return
  const destDir = join(data, "files", folder.replace(/^\/+/, ""))
  mkdirSync(destDir, { recursive: true })
  for (const [name, buf] of Object.entries(files)) {
    if (buf) writeFileSync(join(destDir, name), buf)
  }
}
