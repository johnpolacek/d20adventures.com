import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { LOOKS } from "@/asset-library/looks"

export type StageSceneEntry = {
  set: string
  staging: string
  location?: string
  where?: string
  party?: string[]
  spare?: Array<[number, number]>
  score?: string
  patch?: Record<string, unknown>
  at?: Record<string, number[]>
}

export type StageStagingEntry = {
  set?: string
  cast?: Array<{ id: string; name?: string; at?: [number, number] | string; facing?: number | string }>
  [key: string]: unknown
}

export type SetPlanPlaceJson = {
  id: string
  label?: string
  x: number
  z: number
  obscured?: true
}

export type SetPlanJson = {
  id: string
  title?: string
  solids?: Array<Record<string, unknown>>
  places?: SetPlanPlaceJson[] | Record<string, [number, number]>
  doors?: Array<unknown>
  water?: Array<Array<{ x: number; z: number }>>
  [key: string]: unknown
}

export function normalizeSetPlanPlaces(places: SetPlanJson["places"]): SetPlanPlaceJson[] {
  if (!places) return []
  if (Array.isArray(places)) {
    return places.filter(
      (p): p is SetPlanPlaceJson =>
        Boolean(p) && typeof p.id === "string" && Number.isFinite(p.x) && Number.isFinite(p.z)
    )
  }
  return Object.entries(places)
    .map(([id, pt]) => ({
      id,
      x: Array.isArray(pt) ? Number(pt[0]) : NaN,
      z: Array.isArray(pt) ? Number(pt[1]) : NaN,
    }))
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.z))
}

export type EncounterPlanJson = {
  encounterId: string
  set: string
  location?: string
  where?: string
  cast?: Array<{ id: string; name?: string; x: number; z: number }>
  party?: Array<{ id: string; x: number; z: number }>
  spare?: Array<{ x: number; z: number }>
  [key: string]: unknown
}

export type ResolvedAdventureStage = {
  source: "v2" | "v1" | "none"
  scenes: Record<string, StageSceneEntry>
  stagings: Record<string, StageStagingEntry>
  figures: Record<string, string>
  cardPortraits: Record<string, string>
  looks: Record<string, Record<string, unknown>>
  setFiles: Record<string, string>
  encounterPlans: Record<string, EncounterPlanJson>
  setPlans: Record<string, SetPlanJson>
}

function readJsonIfExists<T>(filePath: string): T | null {
  if (!existsSync(filePath)) return null
  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as T
  } catch {
    return null
  }
}

function readStagingsDir(dir: string): Record<string, StageStagingEntry> {
  if (!existsSync(dir)) return {}
  const skip = new Set(["scenes.json", "figures.json", "portraits.json"])
  const out: Record<string, StageStagingEntry> = {}
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".json") || skip.has(entry.name)) continue
    const id = entry.name.slice(0, -".json".length)
    const parsed = readJsonIfExists<StageStagingEntry>(join(dir, entry.name))
    if (parsed) out[id] = parsed
  }
  return out
}

function setSlug(setId: string): string {
  return setId.replaceAll("/", "-")
}

function resolveSetFilePath(setId: string, v2StageDir: string, legacyStageRoot: string): string | null {
  const shortName = setId.includes("/") ? setId.split("/").slice(1).join("/") : setId
  const candidates = [
    join(v2StageDir, "sets", `${setId}.json`),
    join(v2StageDir, "sets", `${shortName}.json`),
    join(legacyStageRoot, "sets", `${setId}.json`),
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  return null
}

/**
 * Resolve all stage assets (scenes, stagings, sets, plans, looks, figures, portraits) for an adventure.
 * Prefers a self-contained `<adventure>/stage/` folder (v2), falling back transparently to `packages/stage/src/`
 * and `asset-library/looks.ts` (v1) so existing adventures need zero file moves.
 */
export function discoverAdventureStage(
  settingId: string,
  planId: string,
  rootDir = process.cwd()
): ResolvedAdventureStage {
  const v2StageDir = join(rootDir, "content/settings", settingId, "adventures", planId, "stage")
  const legacyStageRoot = join(rootDir, "packages/stage/src")
  const legacyStagingDir = join(legacyStageRoot, "stagings", planId)

  const hasV2 = existsSync(v2StageDir)
  const hasV1 = existsSync(legacyStagingDir)
  const source: ResolvedAdventureStage["source"] = hasV2 ? "v2" : hasV1 ? "v1" : "none"

  const v1Scenes = readJsonIfExists<Record<string, StageSceneEntry>>(join(legacyStagingDir, "scenes.json")) ?? {}
  const v2Scenes = readJsonIfExists<Record<string, StageSceneEntry>>(join(v2StageDir, "scenes.json")) ?? {}
  const scenes = { ...v1Scenes, ...v2Scenes }

  const v1Stagings = readStagingsDir(legacyStagingDir)
  const v2Stagings = readStagingsDir(join(v2StageDir, "stagings"))
  const stagings = { ...v1Stagings, ...v2Stagings }

  const v1Figures = readJsonIfExists<Record<string, string>>(join(legacyStagingDir, "figures.json")) ?? {}
  const v2Figures = readJsonIfExists<Record<string, string>>(join(v2StageDir, "figures.json")) ?? {}
  const figures = { ...v1Figures, ...v2Figures }

  const v1CardPortraits = readJsonIfExists<Record<string, string>>(join(legacyStagingDir, "portraits.json")) ?? {}
  const v2CardPortraits = readJsonIfExists<Record<string, string>>(join(v2StageDir, "portraits.json")) ?? {}
  const cardPortraits = { ...v1CardPortraits, ...v2CardPortraits }

  const v2Looks = readJsonIfExists<Record<string, Record<string, unknown>>>(join(v2StageDir, "looks.json")) ?? {}
  const allLooks: Record<string, Record<string, unknown>> = {
    ...(LOOKS as unknown as Record<string, Record<string, unknown>>),
    ...v2Looks,
  }

  // Collect every set referenced by scenes, stagings, or joined looks.
  const setIds = new Set<string>()
  for (const scene of Object.values(scenes)) if (scene.set) setIds.add(scene.set)
  for (const staging of Object.values(stagings)) if (typeof staging.set === "string" && staging.set) setIds.add(staging.set)
  for (const setId of Array.from(setIds)) {
    const look = allLooks[setId] as { join?: Array<{ set?: string }> } | undefined
    for (const joined of look?.join ?? []) {
      if (typeof joined.set === "string" && joined.set) setIds.add(joined.set)
    }
  }

  const setFiles: Record<string, string> = {}
  const looks: Record<string, Record<string, unknown>> = {}
  const setPlans: Record<string, SetPlanJson> = {}

  for (const setId of setIds) {
    const filePath = resolveSetFilePath(setId, v2StageDir, legacyStageRoot)
    if (filePath) setFiles[setId] = filePath
    if (allLooks[setId]) looks[setId] = allLooks[setId]

    const slug = setSlug(setId)
    const plan =
      readJsonIfExists<SetPlanJson>(join(v2StageDir, "plans/sets", `${slug}.json`)) ??
      readJsonIfExists<SetPlanJson>(join(legacyStageRoot, "plans/sets", `${slug}.json`))
    if (plan) setPlans[setId] = plan
  }

  const encounterPlans: Record<string, EncounterPlanJson> = {}
  for (const encounterId of new Set([...Object.keys(scenes), ...Object.keys(stagings)])) {
    const plan =
      readJsonIfExists<EncounterPlanJson>(join(v2StageDir, "plans/encounters", `${encounterId}.json`)) ??
      readJsonIfExists<EncounterPlanJson>(join(legacyStageRoot, "plans/encounters", `${encounterId}.json`))
    if (plan) encounterPlans[encounterId] = plan
  }

  return {
    source,
    scenes,
    stagings,
    figures,
    cardPortraits,
    looks,
    setFiles,
    encounterPlans,
    setPlans,
  }
}

export function figureExistsInLibrary(figureId: string, rootDir = process.cwd()): boolean {
  const bare = figureId.includes("/") ? figureId.split("/").pop() ?? figureId : figureId
  return existsSync(join(rootDir, "asset-library/characters", bare, "figure.json"))
}

export function figureMediaPaths(
  figureId: string,
  rootDir = process.cwd()
): { thumbUrl?: string; modelUrl?: string } {
  const bare = figureId.includes("/") ? figureId.split("/").pop() ?? figureId : figureId
  const dir = join(rootDir, "asset-library/characters", bare)
  const thumbUrl = existsSync(join(dir, "thumb.webp")) ? `/asset-library/characters/${bare}/thumb.webp` : undefined
  const modelUrl = existsSync(join(dir, "lod1.glb"))
    ? `/asset-library/characters/${bare}/lod1.glb`
    : existsSync(join(dir, "lod0.glb"))
      ? `/asset-library/characters/${bare}/lod0.glb`
      : undefined
  return { thumbUrl, modelUrl }
}

export function stageArtPath(planId: string, encounterId: string, rootDir = process.cwd()): string | null {
  const rel = `stage/art/${planId}/${encounterId}.webp`
  return existsSync(join(rootDir, "public", rel)) ? `/${rel}` : null
}

export function paintedPortraitPath(characterId: string, rootDir = process.cwd()): string | null {
  const rel = `stage/portraits/${characterId}.webp`
  return existsSync(join(rootDir, "public", rel)) ? `/${rel}` : null
}
