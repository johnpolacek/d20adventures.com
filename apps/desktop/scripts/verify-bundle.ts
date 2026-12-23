import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

// Stage subdirectories that belong to individual adventures (downloaded on demand by runtime/files.ts)
// or website-only /about demos (gates), so they are stripped from the desktop app's static stage copy.
export const STRIPPED_STAGE_DIRS = ["fixtures", "paintings", "art", "portraits", "gates"] as const

// Critical stage runtime assets that must always be present in every desktop bundle.
const REQUIRED_STAGE_ENTRIES = [
  "stage/photoreal.json",
  "stage/trees/trees.json",
  "stage/basis/basis_transcoder.js",
  "stage/basis/basis_transcoder.wasm",
  "stage/blackthorn/grate.glb",
] as const

export interface BundleVerificationResult {
  checkedStageFiles: number
  checkedBundledFiles: number
  missingStageFiles: string[]
  missingBundledFiles: string[]
  emptyFiles: string[]
  unexpectedDotfiles: string[]
}

function walkFiles(dir: string, skipTopLevel?: Set<string>, root = dir): string[] {
  if (!existsSync(dir)) return []
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue
    if (dir === root && skipTopLevel?.has(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkFiles(full, undefined, root))
    else if (entry.isFile()) out.push(relative(root, full).split("\\").join("/"))
  }
  return out
}

function findDotfiles(dir: string, root = dir): string[] {
  if (!existsSync(dir)) return []
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.name.startsWith(".")) {
      out.push(relative(root, full).split("\\").join("/"))
      continue
    }
    if (entry.isDirectory()) out.push(...findDotfiles(full, root))
  }
  return out
}

export function verifyBundle(options: {
  repoRoot: string
  bundleDir: string
  bundledManifestPath: string
}): BundleVerificationResult {
  const { repoRoot, bundleDir, bundledManifestPath } = options
  const stripped = new Set<string>(STRIPPED_STAGE_DIRS)
  const expectedStage = walkFiles(join(repoRoot, "public/stage"), stripped).map((p) => `stage/${p}`)
  for (const critical of REQUIRED_STAGE_ENTRIES) {
    if (!expectedStage.includes(critical)) expectedStage.push(critical)
  }
  expectedStage.sort()

  const missingStageFiles: string[] = []
  const emptyFiles: string[] = []
  for (const rel of expectedStage) {
    const full = join(bundleDir, rel)
    if (!existsSync(full)) {
      missingStageFiles.push(rel)
    } else if (statSync(full).size === 0) {
      emptyFiles.push(rel)
    }
  }

  const missingBundledFiles: string[] = []
  let checkedBundledFiles = 0
  if (!existsSync(bundledManifestPath)) {
    missingBundledFiles.push(relative(repoRoot, bundledManifestPath).split("\\").join("/"))
  } else {
    const bundled = JSON.parse(readFileSync(bundledManifestPath, "utf8")) as string[]
    checkedBundledFiles = bundled.length
    for (const rel of bundled) {
      const full = join(bundleDir, rel)
      if (!existsSync(full)) {
        missingBundledFiles.push(rel)
      } else if (statSync(full).size === 0 && !emptyFiles.includes(rel)) {
        emptyFiles.push(rel)
      }
    }
  }

  const unexpectedDotfiles = findDotfiles(join(bundleDir, "stage")).map((p) => `stage/${p}`)

  return {
    checkedStageFiles: expectedStage.length,
    checkedBundledFiles,
    missingStageFiles,
    missingBundledFiles,
    emptyFiles,
    unexpectedDotfiles,
  }
}

export function formatVerificationErrors(result: BundleVerificationResult, label: string): string | null {
  const parts: string[] = []
  if (result.missingStageFiles.length) {
    parts.push(`Missing ${result.missingStageFiles.length} required /stage/ files:\n  ${result.missingStageFiles.slice(0, 20).join("\n  ")}${result.missingStageFiles.length > 20 ? `\n  ... and ${result.missingStageFiles.length - 20} more` : ""}`)
  }
  if (result.missingBundledFiles.length) {
    parts.push(`Missing ${result.missingBundledFiles.length} files listed in bundled.json:\n  ${result.missingBundledFiles.slice(0, 20).join("\n  ")}${result.missingBundledFiles.length > 20 ? `\n  ... and ${result.missingBundledFiles.length - 20} more` : ""}`)
  }
  if (result.emptyFiles.length) {
    parts.push(`Empty (0-byte) bundled files (${result.emptyFiles.length}):\n  ${result.emptyFiles.slice(0, 20).join("\n  ")}`)
  }
  if (result.unexpectedDotfiles.length) {
    parts.push(`Unexpected dotfiles in bundle (${result.unexpectedDotfiles.length}):\n  ${result.unexpectedDotfiles.slice(0, 20).join("\n  ")}`)
  }
  if (!parts.length) return null
  return `Desktop bundle verification failed for ${label}:\n${parts.join("\n")}`
}

export function assertBundleValid(options: {
  repoRoot: string
  bundleDir: string
  bundledManifestPath: string
  label?: string
}): BundleVerificationResult {
  const result = verifyBundle(options)
  const error = formatVerificationErrors(result, options.label ?? options.bundleDir)
  if (error) throw new Error(error)
  return result
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const app = fileURLToPath(new URL("../", import.meta.url))
  const repoRoot = resolve(app, "../..")
  const dirFlag = process.argv.indexOf("--dir")
  const target = dirFlag >= 0 && process.argv[dirFlag + 1] ? process.argv[dirFlag + 1] : "dist"
  const bundleDir = resolve(app, target)
  const bundledManifestPath = resolve(app, "src-tauri/resources/adventures/bundled.json")
  const result = assertBundleValid({ repoRoot, bundleDir, bundledManifestPath, label: target })
  console.log(`Verified ${result.checkedStageFiles} /stage/ files and ${result.checkedBundledFiles} bundled.json entries in apps/desktop/${target}.`)
}
