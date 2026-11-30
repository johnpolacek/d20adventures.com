import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, posix, relative } from "node:path"
import { createSourceFile } from "./change-sets"
import { parseMarkdownFile } from "./markdown"
import type { SourceFile } from "./types"

export type AdventureLayoutKind = "v1" | "v2"

export type LocalWikiAdventureOverride = {
  contentVersion?: string
  versionId?: string
  assetHosts?: string[]
  extraSourceRoots?: string[]
  migrationReportPath?: string
  promptSlug?: string
  featured?: boolean
  video?: string
  demo?: boolean
}

export type DiscoveredAdventureDefinition = {
  settingId: string
  planId: string
  contentVersion: string
  versionId: string
  assetHosts: string[]
  sourceRoots: string[]
  migrationReportPath?: string
  promptSlug: string
  featured?: boolean
  video?: string
  demo?: boolean
  layout: AdventureLayoutKind
  adventureDir: string
}

export const DEFAULT_ASSET_HOSTS = [
  "d20-public.s3.us-east-1.amazonaws.com",
  "d1dkwd3w4hheqw.cloudfront.net",
  "s3.us-east-1.amazonaws.com",
] as const

/**
 * Optional metadata overrides for existing migrated/published adventures.
 * New adventures do NOT need an entry here — dropping a folder with `adventure.md`
 * under `content/settings/<setting>/adventures/<id>/` is enough for discovery.
 */
export const ADVENTURE_OVERRIDES: Record<string, LocalWikiAdventureOverride> = {
  "realm-of-myr/the-midnight-summons": {
    contentVersion: "2026-05-22T00-00-00Z-midnight-migration",
    versionId: "local-midnight-migration",
    assetHosts: ["d20-public.s3.us-east-1.amazonaws.com"],
    promptSlug: "midnight",
    demo: true,
  },
  "realm-of-myr/covert-cargo": {
    contentVersion: "2026-05-23T00-00-00Z-covert-cargo-migration",
    versionId: "local-covert-cargo-migration",
    assetHosts: ["d20-public.s3.us-east-1.amazonaws.com", "d1dkwd3w4hheqw.cloudfront.net"],
    promptSlug: "covert-cargo",
  },
  "realm-of-myr/the-road-to-kordavos": {
    contentVersion: "2026-05-23T00-00-00Z-road-to-kordavos-migration",
    versionId: "local-road-to-kordavos-migration",
    assetHosts: ["d20-public.s3.us-east-1.amazonaws.com", "d1dkwd3w4hheqw.cloudfront.net"],
    promptSlug: "road-to-kordavos",
  },
  "realm-of-myr/welcome-to-kordavos": {
    contentVersion: "2026-07-29T00-00-00Z-welcome-to-kordavos-companions",
    versionId: "local-welcome-to-kordavos-companions",
    assetHosts: ["d20-public.s3.us-east-1.amazonaws.com", "d1dkwd3w4hheqw.cloudfront.net", "s3.us-east-1.amazonaws.com"],
    migrationReportPath: "content/settings/realm-of-myr/adventures/welcome-to-kordavos/migration-report.json",
    promptSlug: "welcome-to-kordavos",
    featured: true,
  },
}

/** Directories inside an adventure folder that are NOT compiled as story markdown/character JSON. */
const NON_STORY_DIRS = new Set(["stage", "playtest"])
const NON_STORY_FILES = new Set(["migration-report.json", "map.json"])

function toPosixPath(value: string): string {
  return value.replaceAll("\\", "/")
}

function listStoryPathsUnder(absDir: string, rootDir: string, isAdventureRoot: boolean): string[] {
  if (!existsSync(absDir)) return []
  return readdirSync(absDir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      if (entry.name.startsWith(".")) return []
      if (isAdventureRoot && entry.isDirectory() && NON_STORY_DIRS.has(entry.name)) return []
      const absPath = join(absDir, entry.name)
      if (entry.isDirectory()) return listStoryPathsUnder(absPath, rootDir, false)
      if (!entry.name.endsWith(".md") && !entry.name.endsWith(".json")) return []
      if (isAdventureRoot && NON_STORY_FILES.has(entry.name)) return []
      return [toPosixPath(relative(rootDir, absPath))]
    })
}

/** Index setting-level NPC files under `content/settings/<settingId>/npcs/` by stem and frontmatter/sheet id. */
function indexSettingNpcs(settingId: string, rootDir: string): Map<string, string[]> {
  const npcsDir = join(rootDir, "content/settings", settingId, "npcs")
  const byId = new Map<string, Set<string>>()
  if (!existsSync(npcsDir)) return new Map()

  const add = (id: string, relPath: string) => {
    const clean = id.trim()
    if (!clean) return
    let set = byId.get(clean)
    if (!set) {
      set = new Set()
      byId.set(clean, set)
    }
    set.add(relPath)
  }

  for (const entry of readdirSync(npcsDir, { withFileTypes: true })) {
    if (!entry.isFile() || entry.name.startsWith(".")) continue
    if (!entry.name.endsWith(".md") && !entry.name.endsWith(".json")) continue
    const absPath = join(npcsDir, entry.name)
    const relPath = toPosixPath(relative(rootDir, absPath))
    const stem = entry.name.replace(/\.(md|json)$/, "")
    add(stem, relPath)

    if (entry.name.endsWith(".md")) {
      const content = readFileSync(absPath, "utf8")
      const idMatch = /^id:\s*"?([^"\n]+)"?\s*$/m.exec(content)
      if (idMatch?.[1]) add(idMatch[1], relPath)
      const sheetMatch = /^sheet:\s*"?([^"\n]+)"?\s*$/m.exec(content)
      if (sheetMatch?.[1]) {
        const sheetRel = toPosixPath(posix.join(`content/settings/${settingId}/npcs`, sheetMatch[1]))
        if (existsSync(join(rootDir, sheetRel))) {
          add(stem, sheetRel)
          if (idMatch?.[1]) add(idMatch[1], sheetRel)
        }
      }
    } else if (entry.name.endsWith(".json")) {
      try {
        const parsed = JSON.parse(readFileSync(absPath, "utf8")) as { id?: unknown }
        if (typeof parsed.id === "string") add(parsed.id, relPath)
      } catch {
        // Ignore malformed JSON during index scan; compiler will report if directly referenced.
      }
    }
  }

  return new Map(Array.from(byId.entries()).map(([id, paths]) => [id, Array.from(paths).sort()]))
}

/** Collect every NPC id referenced across an adventure's own markdown files (`npcs` frontmatter or `[[npc:...]]` links). */
function extractReferencedNpcIds(storyFiles: SourceFile[]): Set<string> {
  const ids = new Set<string>()
  for (const file of storyFiles) {
    if (!file.path.endsWith(".md")) continue
    const parsed = parseMarkdownFile(file)
    const npcs = parsed.frontmatter.npcs
    if (Array.isArray(npcs)) {
      for (const entry of npcs) {
        if (typeof entry === "string" && entry.trim()) ids.add(entry.trim())
        else if (entry && typeof entry === "object" && typeof (entry as { id?: unknown }).id === "string") {
          ids.add(((entry as { id: string }).id).trim())
        }
      }
    }
    for (const link of parsed.typedLinks) {
      if (link.type === "npc" && link.id.trim()) ids.add(link.id.trim())
    }
  }
  return ids
}

function collectLocalNpcIds(storyFiles: SourceFile[]): Set<string> {
  const ids = new Set<string>()
  for (const file of storyFiles) {
    if (!file.path.includes("/npcs/")) continue
    const stem = posix.basename(file.path).replace(/\.(md|json)$/, "")
    ids.add(stem)
    if (file.path.endsWith(".md")) {
      const parsed = parseMarkdownFile(file)
      if (typeof parsed.frontmatter.id === "string") ids.add(parsed.frontmatter.id)
    } else if (file.path.endsWith(".json")) {
      try {
        const parsed = JSON.parse(file.content) as { id?: unknown }
        if (typeof parsed.id === "string") ids.add(parsed.id)
      } catch {
        // Ignore malformed JSON.
      }
    }
  }
  return ids
}

function readMigrationNpcPaths(reportPath: string | undefined, rootDir: string): string[] {
  if (!reportPath) return []
  const abs = join(rootDir, reportPath)
  if (!existsSync(abs)) return []
  const report = JSON.parse(readFileSync(abs, "utf8")) as { generatedFiles?: Array<{ path: string }> }
  return (report.generatedFiles ?? [])
    .map((file) => toPosixPath(file.path))
    .filter((path) => path.includes("/npcs/") && (path.endsWith(".md") || path.endsWith(".json")) && existsSync(join(rootDir, path)))
}

function readAdventureFrontmatter(adventureMdPath: string): Record<string, unknown> {
  const content = readFileSync(adventureMdPath, "utf8")
  return parseMarkdownFile(createSourceFile(toPosixPath(adventureMdPath), content)).frontmatter
}

/**
 * Resolve every story source root for an adventure automatically:
 * 1. The adventure directory itself (`content/settings/<setting>/adventures/<planId>`)
 * 2. Any setting-shared NPC files (`content/settings/<setting>/npcs/<id>.{md,json}`) referenced in encounters/links
 * 3. Any explicit override `extraSourceRoots` or legacy `migrationReportPath` NPC paths
 */
export function resolveAdventureSourceRoots(
  settingId: string,
  planId: string,
  rootDir = process.cwd(),
  override?: LocalWikiAdventureOverride
): string[] {
  const adventureRelDir = toPosixPath(posix.join("content/settings", settingId, "adventures", planId))
  const adventureAbsDir = join(rootDir, adventureRelDir)
  const ownPaths = listStoryPathsUnder(adventureAbsDir, rootDir, true)
  const ownFiles = ownPaths.map((relPath) => createSourceFile(relPath, readFileSync(join(rootDir, relPath), "utf8")))
  const localNpcIds = collectLocalNpcIds(ownFiles)
  const referencedNpcIds = extractReferencedNpcIds(ownFiles)
  const settingNpcIndex = indexSettingNpcs(settingId, rootDir)

  const resolvedSettingNpcPaths: string[] = []
  for (const npcId of Array.from(referencedNpcIds).sort()) {
    if (localNpcIds.has(npcId)) continue
    const matches = settingNpcIndex.get(npcId)
    if (matches) resolvedSettingNpcPaths.push(...matches)
  }

  const extra = override?.extraSourceRoots ?? []
  const migrated = readMigrationNpcPaths(override?.migrationReportPath, rootDir)
  const migratedSet = new Set(migrated)
  const autoOnly = resolvedSettingNpcPaths.filter((path) => !migratedSet.has(path))
  return Array.from(new Set([adventureRelDir, ...autoOnly, ...extra, ...migrated]))
}

/**
 * Discover every adventure under `content/settings/<settingId>/adventures/<planId>/adventure.md`.
 * Zero TypeScript edits are required to register a new adventure folder.
 */
export function discoverLocalWikiAdventures(rootDir = process.cwd()): DiscoveredAdventureDefinition[] {
  const settingsRoot = join(rootDir, "content/settings")
  if (!existsSync(settingsRoot)) return []

  const results: DiscoveredAdventureDefinition[] = []
  for (const settingEntry of readdirSync(settingsRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!settingEntry.isDirectory() || settingEntry.name.startsWith(".")) continue
    const settingId = settingEntry.name
    const adventuresDir = join(settingsRoot, settingId, "adventures")
    if (!existsSync(adventuresDir)) continue

    for (const advEntry of readdirSync(adventuresDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!advEntry.isDirectory() || advEntry.name.startsWith(".")) continue
      const planId = advEntry.name
      const advAbsDir = join(adventuresDir, planId)
      const adventureMdAbs = join(advAbsDir, "adventure.md")
      if (!existsSync(adventureMdAbs)) continue

      const key = `${settingId}/${planId}`
      const override = ADVENTURE_OVERRIDES[key]
      const frontmatter = readAdventureFrontmatter(adventureMdAbs)
      const layout: AdventureLayoutKind =
        existsSync(join(advAbsDir, "stage")) ||
        (existsSync(join(advAbsDir, "locations")) && !existsSync(join(advAbsDir, "migration-report.json")))
          ? "v2"
          : "v1"

      const assetHosts =
        override?.assetHosts ??
        (Array.isArray(frontmatter.assetHosts)
          ? frontmatter.assetHosts.filter((host): host is string => typeof host === "string")
          : [...DEFAULT_ASSET_HOSTS])

      const contentVersion =
        override?.contentVersion ??
        (typeof frontmatter.contentVersion === "string" ? frontmatter.contentVersion : `local-${planId}`)

      const versionId = override?.versionId ?? `local-${planId}`
      const promptSlug =
        override?.promptSlug ?? (typeof frontmatter.promptSlug === "string" ? frontmatter.promptSlug : planId)

      const demo = override?.demo ?? (frontmatter.demo === true ? true : undefined)
      const featured = override?.featured ?? (frontmatter.featured === true ? true : undefined)
      const video = override?.video ?? (typeof frontmatter.video === "string" ? frontmatter.video : undefined)
      const sourceRoots = resolveAdventureSourceRoots(settingId, planId, rootDir, override)

      results.push({
        settingId,
        planId,
        contentVersion,
        versionId,
        assetHosts,
        sourceRoots,
        migrationReportPath: override?.migrationReportPath,
        promptSlug,
        ...(featured ? { featured } : {}),
        ...(video ? { video } : {}),
        ...(demo ? { demo } : {}),
        layout,
        adventureDir: toPosixPath(posix.join("content/settings", settingId, "adventures", planId)),
      })
    }
  }

  return results
}

/**
 * Read all story SourceFiles for a discovered adventure (ignoring stage/, playtest/, map.json, migration-report.json).
 */
export function readDiscoveredAdventureSourceFiles(
  definition: Pick<DiscoveredAdventureDefinition, "settingId" | "planId" | "sourceRoots" | "migrationReportPath">,
  rootDir = process.cwd()
): SourceFile[] {
  const adventureRelDir = toPosixPath(posix.join("content/settings", definition.settingId, "adventures", definition.planId))
  const seen = new Set<string>()
  const out: SourceFile[] = []

  const addFile = (relPath: string) => {
    const clean = toPosixPath(relPath)
    if (seen.has(clean)) return
    const absPath = join(rootDir, clean)
    if (!existsSync(absPath)) return
    seen.add(clean)
    out.push(createSourceFile(clean, readFileSync(absPath, "utf8")))
  }

  const roots = Array.from(new Set([...definition.sourceRoots, ...readMigrationNpcPaths(definition.migrationReportPath, rootDir)]))
  for (const root of roots) {
    const cleanRoot = toPosixPath(root)
    const absRoot = join(rootDir, cleanRoot)
    if (!existsSync(absRoot)) continue
    if (statSync(absRoot).isDirectory()) {
      const isAdventureRoot = cleanRoot === adventureRelDir
      for (const relPath of listStoryPathsUnder(absRoot, rootDir, isAdventureRoot)) {
        addFile(relPath)
      }
    } else if ((cleanRoot.endsWith(".md") || cleanRoot.endsWith(".json")) && !cleanRoot.endsWith("/migration-report.json")) {
      addFile(cleanRoot)
    }
  }

  return out
}
