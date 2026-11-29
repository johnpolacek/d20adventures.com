import { readFileSync } from "node:fs"
import { s3Client } from "@/lib/aws"
import { compileAdventureSourceTree } from "./compiler"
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
  migrationReportPath?: string
  promptSlug: string
  /** Shown first and full width on the setting's adventure listing. */
  featured?: boolean
  /** The YouTube id of a gameplay video, shown on the adventure's preview page. */
  video?: string
  /** The demo: the one adventure the site's own GM runs, in a browser. Every other is hosted from the desktop app. */
  demo?: boolean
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
export function getAllLocalWikiAdventures(): LocalWikiAdventureDefinition[] {
  return discoverLocalWikiAdventures()
}

export const LOCAL_WIKI_ADVENTURES: LocalWikiAdventureDefinition[] = discoverLocalWikiAdventures()

export function getLocalWikiAdventureDefinition(settingId: string, planId: string): LocalWikiAdventureDefinition | null {
  return getAllLocalWikiAdventures().find((definition) => definition.settingId === settingId && definition.planId === planId) ?? null
}

/**
 * Whether a new game of this adventure may run on the site's own GM, which the site pays for: only the demo.
 * Development runs them all.
 */
export function playsOnSite(settingId: string, planId: string) {
  return process.env.NODE_ENV === "development" || getLocalWikiAdventureDefinition(settingId, planId)?.demo === true
}

/** The setting's demo adventure, if it has one. */
export function demoAdventure(settingId: string): LocalWikiAdventureDefinition | null {
  return getAllLocalWikiAdventures().find((definition: LocalWikiAdventureDefinition) => definition.settingId === settingId && definition.demo) ?? null
}

export function isLocalWikiAdventure(settingId: string, planId: string) {
  return getLocalWikiAdventureDefinition(settingId, planId) !== null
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

export function loadLocalWikiAdventureRuntime(settingId: string, planId: string): { definition: LocalWikiAdventureDefinition; artifacts: RuntimeArtifacts; contentRef: LocalWikiContentRef } {
  const definition = getLocalWikiAdventureDefinition(settingId, planId)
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

function compileLocalWikiAdventureRuntime(
  definition: LocalWikiAdventureDefinition,
  files: ReturnType<typeof readLocalWikiAdventureSourceFiles>
): { definition: LocalWikiAdventureDefinition; artifacts: RuntimeArtifacts; contentRef: LocalWikiContentRef } {
  const artifacts = compileAdventureSourceTree(files, {
    mode: "publish",
    contentVersion: definition.contentVersion,
    allowedAssetHosts: definition.assetHosts,
  })

  if (artifacts.validationReport.status === "blocked") {
    throw new Error(`${definition.planId} wiki source is not publish-valid: ${JSON.stringify(artifacts.validationReport.summary)}`)
  }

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

async function readS3WikiAdventureSourceFiles(definition: LocalWikiAdventureDefinition) {
  const bucket = process.env.bucketData || process.env.AWS_BUCKET_DATA
  if (!bucket || !s3Client) return []

  const service = new S3WikiAdventureSourceService(s3Client, bucket)
  const paths = unique([...definition.sourceRoots, ...readMigrationNpcSourcePaths(definition.migrationReportPath)])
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

function readMigrationNpcSourcePaths(reportPath: string | undefined) {
  if (!reportPath) return []
  const report = JSON.parse(readFileSync(reportPath, "utf8")) as { generatedFiles?: Array<{ path: string }> }
  return (report.generatedFiles ?? []).map((file) => file.path).filter((path) => path.includes("/npcs/") && (path.endsWith(".md") || path.endsWith(".json")))
}

function unique(values: string[]) {
  return Array.from(new Set(values))
}

export { buildLocalWikiTurnCharacters, isLocalWikiFinalEncounter } from "@d20/gm-core/wiki-adventures/characters"
