import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { parseLore } from "@d20/gm-core/wiki-adventures/lore"
import { s3Client } from "@/lib/aws"
import { createSourceFile } from "./change-sets"
import { compileAdventureSourceTree } from "./compiler"
import { parseMarkdownFile } from "./markdown"
import { discoverLocalWikiAdventures, readDiscoveredAdventureSourceFiles } from "./discovery"
import { S3WikiAdventureSourceService } from "./source-service"
import type { RuntimeArtifacts, SourceFile } from "./types"

export type LocalWikiAdventureDefinition = {
  settingId: string
  planId: string
  contentVersion: string
  versionId: string
  assetHosts: string[]
  sourceRoots: string[]
  promptSlug: string
  /** Shown first and full width on the setting's adventure listing. */
  featured?: boolean
  /** The YouTube id of a gameplay video, shown on the adventure's preview page. */
  video?: string
  /** The demo: the one adventure the site's own GM runs, in a browser. Every other is hosted from the desktop app. */
  demo?: boolean
  /** True for internal rules-coverage / test adventures excluded from public pages, catalogs, and release bundles. */
  internal?: boolean
}

export type LocalWikiContentRef = {
  source: "published"
  settingId: string
  planId: string
  contentVersion: string
  contentHash: string
  versionId: string
  schemaVersion: "1"
}

/**
 * Auto-discovered wiki adventures under `content/settings/<setting>/adventures/<id>/adventure.md`.
 * Zero TypeScript edits are needed to register a new adventure folder.
 */
export const LOCAL_WIKI_ADVENTURES: LocalWikiAdventureDefinition[] = discoverLocalWikiAdventures()

// A deploy's content folder never changes, so production looks through it once. Elsewhere an adventure being written
// shows on the next request.
export function getAllLocalWikiAdventures(): LocalWikiAdventureDefinition[] {
  return process.env.NODE_ENV === "production" ? LOCAL_WIKI_ADVENTURES : discoverLocalWikiAdventures()
}

export function getLocalWikiAdventureDefinition(
  settingId: string,
  planId: string,
  options?: { includeInternal?: boolean }
): LocalWikiAdventureDefinition | null {
  const list = options?.includeInternal ? discoverLocalWikiAdventures(process.cwd(), { includeInternal: true }) : getAllLocalWikiAdventures()
  return list.find((definition) => definition.settingId === settingId && definition.planId === planId) ?? null
}

/**
 * Find any local wiki adventure by planId (preferring `settingId` when given), optionally including
 * `internal: true` rules-coverage adventures. Intended for headless evals and test runners.
 */
export function findLocalWikiAdventureDefinition(
  planId: string,
  options?: { settingId?: string; includeInternal?: boolean; rootDir?: string }
): LocalWikiAdventureDefinition | null {
  const all = discoverLocalWikiAdventures(options?.rootDir ?? process.cwd(), { includeInternal: options?.includeInternal })
  if (options?.settingId) {
    const exact = all.find((definition) => definition.settingId === options.settingId && definition.planId === planId)
    if (exact) return exact
  }
  return all.find((definition) => definition.planId === planId) ?? null
}

export const COMBAT_DEMO_SETTING_ID = "realm-of-myr"
export const COMBAT_DEMO_PLAN_ID = "skirmishes"

/** The standalone web combat demo (Last Stand in the Forgotten Temple), kept off public adventure catalogs and desktop builds. */
export function isCombatDemo(settingId: string, planId: string) {
  return settingId === COMBAT_DEMO_SETTING_ID && planId === COMBAT_DEMO_PLAN_ID
}

/**
 * Whether a new game of this adventure may run on the site's own GM, which the site pays for: the solo demo and the combat demo.
 * Development runs them all.
 */
export function playsOnSite(settingId: string, planId: string) {
  return process.env.NODE_ENV === "development" || isCombatDemo(settingId, planId) || getLocalWikiAdventureDefinition(settingId, planId)?.demo === true
}

/** The setting's demo adventure, if it has one. */
export function demoAdventure(settingId: string): LocalWikiAdventureDefinition | null {
  return getAllLocalWikiAdventures().find((definition: LocalWikiAdventureDefinition) => definition.settingId === settingId && definition.demo) ?? null
}

export function isLocalWikiAdventure(settingId: string, planId: string) {
  return getLocalWikiAdventureDefinition(settingId, planId) !== null
}

/** True for public local wiki adventures plus the web combat demo. */
export function isPlayableLocalWikiAdventure(settingId: string, planId: string) {
  return isLocalWikiAdventure(settingId, planId) || isCombatDemo(settingId, planId)
}

/** Registered wiki adventures for a setting, ordered by planId to match legacy S3 key ordering. */
export function getLocalWikiAdventuresForSetting(settingId: string): LocalWikiAdventureDefinition[] {
  return getAllLocalWikiAdventures()
    .filter((definition) => definition.settingId === settingId)
    .sort((a, b) => a.planId.localeCompare(b.planId))
}

export function settingHasLocalWikiAdventures(settingId: string): boolean {
  return getAllLocalWikiAdventures().some((definition) => definition.settingId === settingId)
}

export function loadLocalWikiAdventureRuntime(
  settingId: string,
  planId: string,
  options?: { includeInternal?: boolean }
): { definition: LocalWikiAdventureDefinition; artifacts: RuntimeArtifacts; contentRef: LocalWikiContentRef } {
  const definition = getLocalWikiAdventureDefinition(settingId, planId, options)
  if (!definition) {
    throw new Error(`No local wiki adventure is registered for ${settingId}/${planId}`)
  }

  const files = readLocalWikiAdventureSourceFiles(definition)
  return compileLocalWikiAdventureRuntime(definition, files)
}

export async function loadWikiAdventureRuntime(settingId: string, planId: string): Promise<{ definition: LocalWikiAdventureDefinition; artifacts: RuntimeArtifacts; contentRef: LocalWikiContentRef }> {
  const definition = getLocalWikiAdventureDefinition(settingId, planId)
  if (!definition) {
    throw new Error(`No wiki adventure is registered for ${settingId}/${planId}`)
  }
  return compileLocalWikiAdventureRuntime(definition, await readWikiAdventureSourceFiles(definition))
}

/** Loads a public local wiki adventure or the repo-backed web combat demo. */
export async function loadPlayableWikiAdventureRuntime(
  settingId: string,
  planId: string
): Promise<{ definition: LocalWikiAdventureDefinition; artifacts: RuntimeArtifacts; contentRef: LocalWikiContentRef }> {
  if (isCombatDemo(settingId, planId)) {
    return loadLocalWikiAdventureRuntime(settingId, planId, { includeInternal: true })
  }
  return loadWikiAdventureRuntime(settingId, planId)
}

export type WikiSourceSelection = {
  files: SourceFile[]
  source: "s3" | "local"
  missingPaths: string[]
}

/**
 * Choose between remote S3 source and repo-local source. Repo-local is the
 * known-good baseline, so S3 is only preferred when it covers every expected
 * local path. A partial S3 seed (missing any local path) is rejected in favor
 * of local source, instead of letting incomplete remote source override it.
 */
export function selectWikiAdventureSourceFiles(localFiles: SourceFile[], remoteFiles: SourceFile[]): WikiSourceSelection {
  if (remoteFiles.length === 0) return { files: localFiles, source: "local", missingPaths: [] }
  const remotePaths = new Set(remoteFiles.map((file) => file.path))
  const missingPaths = localFiles.filter((file) => !remotePaths.has(file.path)).map((file) => file.path)
  if (missingPaths.length > 0) return { files: localFiles, source: "local", missingPaths }
  return { files: remoteFiles, source: "s3", missingPaths: [] }
}

export async function readWikiAdventureSourceFiles(definition: LocalWikiAdventureDefinition) {
  const localFiles = readLocalWikiAdventureSourceFiles(definition)
  const remoteFiles = await readS3WikiAdventureSourceFiles(definition)
  const selection = selectWikiAdventureSourceFiles(localFiles, remoteFiles)
  if (selection.source === "local" && remoteFiles.length > 0) {
    console.warn(
      `[wiki-adventures] Ignoring incomplete S3 source for ${definition.settingId}/${definition.planId}: ${remoteFiles.length} remote file(s) missing ${selection.missingPaths.length} expected path(s) (e.g. ${selection.missingPaths[0]}). Using repo-local source.`
    )
  }
  return selection.files
}

export function readLocalWikiAdventureSourceFiles(definition: LocalWikiAdventureDefinition) {
  return readDiscoveredAdventureSourceFiles(definition)
}

// The last compile of each adventure, by what went into it. An edit changes a file's hash, so it is never served stale.
const compiled = new Map<string, { key: string; artifacts: RuntimeArtifacts }>()

function compileOnce(definition: LocalWikiAdventureDefinition, files: SourceFile[]): RuntimeArtifacts {
  const id = `${definition.settingId}/${definition.planId}`
  const key = JSON.stringify([definition.contentVersion, definition.assetHosts, files.map((file) => [file.path, file.hash])])
  let kept = compiled.get(id)
  if (kept?.key !== key) {
    const artifacts = compileAdventureSourceTree(files, {
      mode: "publish",
      contentVersion: definition.contentVersion,
      allowedAssetHosts: definition.assetHosts,
    })
    kept = { key, artifacts }
    compiled.set(id, kept)
  }
  // A copy, since a game takes sheets from it and changes them.
  return structuredClone(kept.artifacts)
}

function compileLocalWikiAdventureRuntime(
  definition: LocalWikiAdventureDefinition,
  files: ReturnType<typeof readLocalWikiAdventureSourceFiles>
): { definition: LocalWikiAdventureDefinition; artifacts: RuntimeArtifacts; contentRef: LocalWikiContentRef } {
  const artifacts = compileOnce(definition, files)

  if (artifacts.validationReport.status === "blocked") {
    const wrong = artifacts.validationReport.findings.filter((finding) => finding.severity === "error").map((finding) => `\n- ${finding.sourceId ?? finding.sourcePath}: ${finding.message}`)
    throw new Error(`${definition.planId} wiki source is not publish-valid: ${JSON.stringify(artifacts.validationReport.summary)}${wrong.join("")}`)
  }
  const lore = settingLore(definition.settingId)
  if (lore.length) artifacts.lore = lore

  return {
    definition,
    artifacts,
    contentRef: {
      source: "published",
      settingId: definition.settingId,
      planId: definition.planId,
      contentVersion: definition.contentVersion,
      contentHash: artifacts.manifest.contentHash,
      versionId: definition.versionId,
      schemaVersion: "1",
    },
  }
}

/**
 * The setting's lore book for the player's journal, from content/settings/<setting>/lore/*.md. It rides with each
 * adventure's compiled runtime, so the desktop app has it with the story pack. Read from the repo, apart from the
 * adventure's own sources, so it leaves the content hash and the S3 source selection alone.
 */
export function settingLore(settingId: string, rootDir = process.cwd()) {
  const dir = join(rootDir, "content/settings", settingId, "lore")
  if (!existsSync(dir)) return []
  const files = readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => parseMarkdownFile(createSourceFile(`content/settings/${settingId}/lore/${name}`, readFileSync(join(dir, name), "utf8"))))
  return parseLore(files.map((f) => ({ path: f.path, frontmatter: f.frontmatter, body: f.body })))
}

async function readS3WikiAdventureSourceFiles(definition: LocalWikiAdventureDefinition) {
  const bucket = process.env.bucketData || process.env.AWS_BUCKET_DATA
  if (!bucket || !s3Client) return []

  const service = new S3WikiAdventureSourceService(s3Client, bucket)
  const paths = unique(definition.sourceRoots)
  try {
    const files = await Promise.all(
      paths.map(async (path) => {
        if (path.endsWith(".md") || path.endsWith(".json")) {
          const file = await service.readFile(path)
          return file ? [file] : []
        }
        return service.listFiles(path)
      })
    )
    return files.flat()
  } catch (error) {
    // A transient S3 failure (timeout, ECONNRESET) must not crash the runtime.
    // selectWikiAdventureSourceFiles treats repo-local as the known-good baseline,
    // so degrade to local by returning no remote files instead of throwing.
    console.warn(`[wiki-adventures] S3 source read failed for ${definition.settingId}/${definition.planId}; falling back to repo-local source: ${error instanceof Error ? error.message : error}`)
    return []
  }
}

function unique(values: string[]) {
  return Array.from(new Set(values))
}

export { buildLocalWikiTurnCharacters, isLocalWikiFinalEncounter } from "@d20/gm-core/wiki-adventures/characters"
