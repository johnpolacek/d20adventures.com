import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import type { CityMap } from "@d20/gm-core/citymap"
import type { Lighting } from "@d20/gm-core/sheet/sight"
import { cityMapFor } from "@/lib/citymap"
import { createSourceFile } from "./change-sets"
import { worldConditionRefs } from "@d20/gm-core/story/world-state"
import { compileAdventureSourceTree } from "./compiler"
import {
  type AdventureLayoutKind,
  discoverLocalWikiAdventures,
  readDiscoveredAdventureSourceFiles,
} from "./discovery"
import { parseMarkdownFile } from "./markdown"
import { readReviewNotes, type ReviewNote } from "./review-notes"
import {
  discoverAdventureStage,
  type EncounterPlanJson,
  figureExistsInLibrary,
  figureMediaPaths,
  normalizeSetPlanPlaces,
  paintedPortraitPath,
  type SetPlanJson,
  stageArtPath,
} from "./stage-discovery"
import type { RuntimeHotspot, SourceFile, ValidationReport } from "./types"

export type StudioHealthSeverity = "error" | "warning" | "info"
export type StudioHealthCategory = "compiler" | "graph" | "stage" | "cast" | "playtest"

export type StudioHealthFinding = {
  id: string
  severity: StudioHealthSeverity
  category: StudioHealthCategory
  message: string
  targetType?: "encounter" | "location" | "npc" | "file"
  targetId?: string
  sourcePath?: string
}

export type StudioGraphNode = {
  id: string
  title: string
  group: string
  sceneTitle: string
  moduleOrder: number
  mode: "exploration" | "combat"
  lighting?: Lighting
  roundBudget?: number
  rest?: "short" | "long"
  revive?: boolean
  level?: number
  isStart: boolean
  isEnding: boolean
  isRescue: boolean
  isUnreachable: boolean
  isDeadEnd: boolean
  landmarkId?: string
  setId?: string
  hasStaging: boolean
  hasFloorplan: boolean
  lookStatus: "play" | "blockout" | "none"
  hotspotCount: number
  npcCount: number
  lootCount: number
  probeCount: number
  depth: number
  inDegree: number
  outDegree: number
  sourcePath: string
}

export type StudioGraphEdge = {
  id: string
  from: string
  to: string
  label?: string
  condition: string
  publishResolved: boolean
  isRescue?: boolean
  isBackEdge?: boolean
}

export type StudioIntroCue = {
  kind: "actor" | "speaker" | "place"
  target: string
  delivery?: string
}

export type StudioEncounterNpc = {
  id: string
  name: string
  side: string
  waits?: boolean
  proactive?: boolean
  silent?: boolean
  initialInitiative?: number
  behavior?: string
  limits?: string[]
  portraitUrl?: string
  figureId?: string
  figureExists?: boolean
  figureThumbUrl?: string
  figureModelUrl?: string
  cr?: string
  hp?: number
  ac?: number
  onStage: boolean
}

export type StudioProbeRef = {
  id: string
  kind: "check" | "scene"
  encounterId: string
  hero?: string
  summary: string
}

export type StudioEncounterDetail = {
  id: string
  title: string
  sourcePath: string
  summary?: string
  image?: string
  artUrl?: string
  group: string
  sceneTitle: string
  moduleOrder: number
  mode: "exploration" | "combat"
  lighting?: Lighting
  roundBudget?: number
  rest?: "short" | "long"
  revive?: boolean
  level?: number
  landmarkId?: string
  locationId?: string
  intro: string
  introCues: StudioIntroCue[]
  gmNotes: string
  checks?: string
  sections: Record<string, string>
  hotspots: RuntimeHotspot[]
  loot: Array<{ item: string; when: string; to?: string }>
  npcs: StudioEncounterNpc[]
  outgoing: StudioGraphEdge[]
  incoming: StudioGraphEdge[]
  stage: {
    setId?: string
    stagingId?: string
    stagingKey?: string
    locationLabel?: string
    where?: string
    lookStatus: "play" | "blockout" | "none"
    hasStaging: boolean
    hasFloorplan: boolean
    setPlan?: SetPlanJson
    encounterPlan?: EncounterPlanJson
    castOnStage: string[]
    devStageUrl?: string
  }
  probes: {
    checkProbes: StudioProbeRef[]
    sceneProbes: StudioProbeRef[]
    playtestPlans: string[]
  }
}

export type StudioLocationRecord = {
  id: string
  title: string
  setId?: string
  landmarkId?: string
  mapPlaceId?: string
  imageUrl?: string
  defaultStagingKey?: string
  devStageUrl?: string
  lookStatus: "play" | "blockout" | "none"
  hasSetPlan: boolean
  placeCount: number
  doorCount: number
  encounterIds: string[]
  encounterTitles: Record<string, string>
  places: Array<{ id: string; x: number; z: number }>
  source: "authored" | "synthesized"
}

export type StudioCastMember = {
  id: string
  name: string
  race?: string
  archetype?: string
  gender?: string
  cr?: string
  ac?: number
  hp?: number
  summary?: string
  portraitUrl?: string
  sheetPath?: string
  profilePath?: string
  figureId?: string
  figureExists?: boolean
  figureThumbUrl?: string
  figureModelUrl?: string
  hasSpeakWithAnimals: boolean
  hasSpeakWithDead: boolean
  appearances: Array<{
    encounterId: string
    encounterTitle: string
    side: string
    waits?: boolean
    proactive?: boolean
    silent?: boolean
    hasLimits: boolean
  }>
}

export type StudioPremadeHero = {
  id: string
  name: string
  race?: string
  archetype?: string
  level?: number
  portraitUrl?: string
  figureId?: string
  figureExists?: boolean
  figureThumbUrl?: string
  figureModelUrl?: string
  sheetPath: string
}

export type StudioWorldStateView = {
  endings: Array<{ encounterId: string; title: string }>
  milestones: Array<{ encounterId: string; title: string; level?: number; rest?: string; revive?: boolean }>
  lootEntries: Array<{ encounterId: string; encounterTitle: string; item: string; when: string; to?: string }>
  declaredFlags: Array<{ id: string; type: string; carryToNext?: boolean; writers: string[]; readers: string[] }>
  declaredFactions: Array<{ id: string; name: string }>
  merchants: Array<{ encounterId: string; encounterTitle: string; id: string; name: string; npcId?: string; stockCount: number }>
  premadeCharacters: StudioPremadeHero[]
}

export type StudioFileRecord = SourceFile & {
  mtimeMs: number
  editable: boolean
}

export type StudioAdventureModel = {
  meta: {
    settingId: string
    planId: string
    title: string
    teaser?: string
    summary?: string
    premise?: string
    heroHookPrompt?: string
    heroHooks?: string[]
    image?: string
    level?: number
    minPlayers?: number
    maxPlayers?: number
    strangers?: boolean
    nextAdventureId?: string
    startEncounterId: string
    rescueEncounterId?: string
    layout: AdventureLayoutKind
    stageSource: "v2" | "v1" | "none"
    adventureDir: string
    fileCount: number
    lastModifiedMs: number
    isLocalEditable: boolean
  }
  files: StudioFileRecord[]
  stageFigures: Record<string, string>
  validation: ValidationReport
  healthFindings: StudioHealthFinding[]
  graph: {
    nodes: StudioGraphNode[]
    edges: StudioGraphEdge[]
  }
  encounters: Record<string, StudioEncounterDetail>
  locations: StudioLocationRecord[]
  map: {
    cityMap: CityMap
    encountersByLandmark: Record<string, Array<{ id: string; title: string }>>
  } | null
  cast: StudioCastMember[]
  worldState: StudioWorldStateView
  playtest: {
    checkProbes: StudioProbeRef[]
    sceneProbes: StudioProbeRef[]
    plans: Array<{ id: string; hero: string; encounters: string[] }>
    coveredEncounterIds: string[]
  }
  reviewNotes: ReviewNote[]
}

export type StudioAdventureSummary = {
  settingId: string
  planId: string
  title: string
  teaser?: string
  image?: string
  level?: number
  layout: AdventureLayoutKind
  stageSource: "v2" | "v1" | "none"
  status: ValidationReport["status"]
  fileCount: number
  encounterCount: number
  locationCount: number
  npcCount: number
  stagedCount: number
  playedLookCount: number
  totalSetCount: number
  figureCount: number
  errorCount: number
  warningCount: number
  healthWarningCount: number
  openReviewNotes: number
  probeCount: number
  playtestPlanCount: number
}

const CUE_RE = /\{(actor|speaker|place):\s*([^,}]+?)(?:,\s*delivery:\s*([^}]+?))?\}/g

function parseIntroCues(intro: string): StudioIntroCue[] {
  const cues: StudioIntroCue[] = []
  for (const match of intro.matchAll(CUE_RE)) {
    const kind = match[1] as StudioIntroCue["kind"]
    const target = match[2]?.trim()
    const delivery = match[3]?.trim()
    if (target) cues.push({ kind, target, ...(delivery ? { delivery } : {}) })
  }
  return cues
}

function readJsonSafe<T>(filePath: string): T | null {
  if (!existsSync(filePath)) return null
  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as T
  } catch {
    return null
  }
}

function loadPlaytestCoverage(planId: string, adventureDir: string, rootDir: string) {
  const checkProbes: StudioProbeRef[] = []
  const sceneProbes: StudioProbeRef[] = []
  const plans: Array<{ id: string; hero: string; encounters: string[] }> = []

  // Shared desktop eval files
  const globalChecks = readJsonSafe<Array<{ id: string; adventure?: string; encounter?: string; hero?: string; action?: string }>>(
    join(rootDir, "apps/desktop/scripts/check-probes.json")
  )
  const localChecks = readJsonSafe<Array<{ id: string; adventure?: string; encounter?: string; hero?: string; action?: string }>>(
    join(rootDir, adventureDir, "playtest/probes.json")
  )
  for (const probe of [...(globalChecks ?? []), ...(localChecks ?? [])]) {
    if ((probe.adventure && probe.adventure !== planId) || !probe.encounter) continue
    checkProbes.push({
      id: probe.id,
      kind: "check",
      encounterId: probe.encounter,
      hero: probe.hero,
      summary: (probe.action ?? "").slice(0, 120),
    })
  }

  const globalScenes = readJsonSafe<Record<string, { adventure?: string; encounter?: string; rounds?: number; replies?: string[] }>>(
    join(rootDir, "apps/desktop/scripts/scene-probes.json")
  )
  for (const [id, probe] of Object.entries(globalScenes ?? {})) {
    if (probe.adventure !== planId || !probe.encounter) continue
    sceneProbes.push({
      id,
      kind: "scene",
      encounterId: probe.encounter,
      summary: `${probe.rounds ?? probe.replies?.length ?? 1} rounds · ${(probe.replies?.[0] ?? "").slice(0, 90)}`,
    })
  }

  const globalPlans = readJsonSafe<Record<string, { adventure?: string; hero?: string; lines?: Record<string, string[]> }>>(
    join(rootDir, "apps/desktop/scripts/playtest-plans.json")
  )
  const localPlans = readJsonSafe<Record<string, { adventure?: string; hero?: string; lines?: Record<string, string[]> }>>(
    join(rootDir, adventureDir, "playtest/plans.json")
  )
  for (const [id, plan] of Object.entries({ ...(globalPlans ?? {}), ...(localPlans ?? {}) })) {
    if (plan.adventure && plan.adventure !== planId) continue
    plans.push({
      id,
      hero: plan.hero ?? "party",
      encounters: Object.keys(plan.lines ?? {}),
    })
  }

  const covered = new Set<string>()
  for (const p of checkProbes) covered.add(p.encounterId)
  for (const p of sceneProbes) covered.add(p.encounterId)
  for (const plan of plans) for (const encId of plan.encounters) covered.add(encId)

  return {
    checkProbes,
    sceneProbes,
    plans,
    coveredEncounterIds: Array.from(covered).sort(),
  }
}

function summarizeLootItem(entry: unknown): { item: string; when: string; to?: string } {
  if (!entry || typeof entry !== "object") return { item: String(entry ?? "item"), when: "enter" }
  const rec = entry as Record<string, unknown>
  const item =
    (typeof rec.variant === "string" && rec.variant) ||
    (typeof rec.id === "string" && rec.id) ||
    (typeof rec.item === "string" && rec.item) ||
    "Item"
  const when = typeof rec.on === "string" ? rec.on : "enter"
  const to = typeof rec.to === "string" ? rec.to : undefined
  return { item, when, ...(to ? { to } : {}) }
}

function isNpcFoe(side?: string): boolean {
  return !side || side === "foe"
}

export function loadStudioAdventureModel(
  settingId: string,
  planId: string,
  rootDir = process.cwd()
): StudioAdventureModel {
  const discovered = discoverLocalWikiAdventures(rootDir)
  const definition = discovered.find((d) => d.settingId === settingId && d.planId === planId)
  if (!definition) {
    throw new Error(`Adventure not found: ${settingId}/${planId}`)
  }

  const rawFiles = readDiscoveredAdventureSourceFiles(definition, rootDir)
  const files: StudioFileRecord[] = rawFiles.map((file) => {
    const abs = join(rootDir, file.path)
    const mtimeMs = existsSync(abs) ? statSync(abs).mtimeMs : 0
    return { ...file, mtimeMs, editable: true }
  })
  const lastModifiedMs = files.reduce((max, f) => Math.max(max, f.mtimeMs), 0)

  const artifacts = compileAdventureSourceTree(rawFiles, {
    mode: "draftPreview",
    contentVersion: definition.contentVersion,
    allowedAssetHosts: definition.assetHosts,
  })
  const stage = discoverAdventureStage(settingId, planId, rootDir)
  const playtest = loadPlaytestCoverage(planId, definition.adventureDir, rootDir)
  const reviewNotes = readReviewNotes(settingId, planId, rootDir)

  // Parse per-file frontmatter once so we can inspect v1 & v2 optional fields cleanly.
  const parsedByPath = new Map<string, ReturnType<typeof parseMarkdownFile>>()
  for (const file of rawFiles) {
    if (file.path.endsWith(".md")) parsedByPath.set(file.path, parseMarkdownFile(file))
  }

  const adventureFile = rawFiles.find((f) => f.path.endsWith("/adventure.md"))
  const adventureFrontmatter = adventureFile ? parsedByPath.get(adventureFile.path)?.frontmatter ?? {} : {}

  // Merge adventure-wide figures.json with any per-set played look figure overrides.
  const allStageFigures: Record<string, string> = { ...stage.figures }
  for (const look of Object.values(stage.looks)) {
    const lookFigs = (look as { figures?: Record<string, string> }).figures
    if (!lookFigs) continue
    for (const [castId, figId] of Object.entries(lookFigs)) {
      if (!allStageFigures[castId]) allStageFigures[castId] = figId
    }
  }
  const resolveStageFigure = (id: string): string | undefined =>
    allStageFigures[id] ?? (id.includes("-") ? allStageFigures[id.split("-")[0]] : undefined)

  // Build NPC lookup (profile + sheet + portrait + 3D figure).
  const npcInfoById = new Map<
    string,
    {
      id: string
      name: string
      race?: string
      archetype?: string
      gender?: string
      cr?: string
      ac?: number
      hp?: number
      summary?: string
      portraitUrl?: string
      sheetPath?: string
      profilePath?: string
      figureId?: string
      figureExists?: boolean
      figureThumbUrl?: string
      figureModelUrl?: string
      hasSpeakWithAnimals: boolean
      hasSpeakWithDead: boolean
    }
  >()

  const allNpcIds = new Set<string>([
    ...Object.keys(artifacts.characterSheets.npcs),
    ...Object.keys(artifacts.entities.npcProfiles),
  ])

  for (const npcId of allNpcIds) {
    const sheetRec = artifacts.characterSheets.npcs[npcId]
    const profileRec = artifacts.entities.npcProfiles[npcId]
    const sheet = sheetRec?.sheet as Record<string, unknown> | undefined
    const name =
      (typeof sheet?.name === "string" && sheet.name) ||
      profileRec?.title ||
      npcId
    const painted = paintedPortraitPath(npcId, rootDir)
    const portraitUrl =
      painted ??
      stage.cardPortraits[npcId] ??
      profileRec?.image ??
      (typeof sheet?.image === "string" ? sheet.image : undefined)
    const figureId = resolveStageFigure(npcId)
    const figureExists = figureId ? figureExistsInLibrary(figureId, rootDir) : undefined
    const figureMedia = figureId && figureExists ? figureMediaPaths(figureId, rootDir) : {}
    const profileBlob = [
      profileRec?.summary ?? "",
      ...Object.values(profileRec?.sections ?? {}),
    ]
      .join("\n")
      .toLowerCase()
    const stats = sheet?.stats as Record<string, unknown> | undefined
    npcInfoById.set(npcId, {
      id: npcId,
      name,
      race: typeof sheet?.race === "string" ? sheet.race : undefined,
      archetype: typeof sheet?.archetype === "string" ? sheet.archetype : undefined,
      gender: typeof sheet?.gender === "string" ? sheet.gender : undefined,
      cr: stats?.challengeRating != null ? String(stats.challengeRating) : sheet?.challengeRating != null ? String(sheet.challengeRating) : undefined,
      ac: typeof sheet?.armorClass === "number" ? sheet.armorClass : typeof stats?.armorClass === "number" ? stats.armorClass : undefined,
      hp: typeof sheet?.hitPoints === "number" ? sheet.hitPoints : typeof stats?.hitPoints === "number" ? stats.hitPoints : undefined,
      summary: profileRec?.summary ?? profileRec?.sections.summary,
      portraitUrl,
      sheetPath: sheetRec?.sheetPath,
      profilePath: profileRec?.sourcePath,
      figureId,
      figureExists,
      figureThumbUrl: figureMedia.thumbUrl,
      figureModelUrl: figureMedia.modelUrl,
      hasSpeakWithAnimals: profileBlob.includes("speak with animals"),
      hasSpeakWithDead: profileBlob.includes("speak with dead"),
    })
  }

  // BFS from startEncounterId to compute depth & reachability.
  const startId = artifacts.manifest.startEncounterId
  const rescueId = artifacts.manifest.rescue?.encounterId
  const depthById = new Map<string, number>()
  const outgoingById = new Map<string, StudioGraphEdge[]>()
  const incomingById = new Map<string, StudioGraphEdge[]>()

  for (const id of Object.keys(artifacts.encounters)) {
    outgoingById.set(id, [])
    incomingById.set(id, [])
  }

  const allEdges: StudioGraphEdge[] = []
  artifacts.graph.encounterTransitions.forEach((tr, idx) => {
    const edge: StudioGraphEdge = {
      id: `edge-${idx}-${tr.fromEncounterId}-${tr.toEncounterId}`,
      from: tr.fromEncounterId,
      to: tr.toEncounterId,
      label: tr.label,
      condition: tr.condition,
      publishResolved: tr.publishResolved,
      isRescue: tr.toEncounterId === rescueId,
    }
    allEdges.push(edge)
    outgoingById.get(tr.fromEncounterId)?.push(edge)
    incomingById.get(tr.toEncounterId)?.push(edge)
  })

  if (startId && artifacts.encounters[startId]) {
    depthById.set(startId, 0)
    const queue = [startId, ...Object.values(artifacts.encounters).filter(e => e.startWhen).map(e => e.id)]
    for (const id of queue) depthById.set(id, 0)
    while (queue.length > 0) {
      const current = queue.shift()!
      const currentDepth = depthById.get(current) ?? 0
      for (const edge of outgoingById.get(current) ?? []) {
        if (!artifacts.encounters[edge.to]) continue
        if (!depthById.has(edge.to)) {
          depthById.set(edge.to, currentDepth + 1)
          queue.push(edge.to)
        }
      }
    }
  }
  // If rescue encounter is configured, mark reachable from the graph as well.
  if (rescueId && artifacts.encounters[rescueId] && !depthById.has(rescueId)) {
    depthById.set(rescueId, 1)
    const queue: string[] = [rescueId]
    while (queue.length > 0) {
      const current = queue.shift()!
      const currentDepth = depthById.get(current) ?? 1
      for (const edge of outgoingById.get(current) ?? []) {
        if (!artifacts.encounters[edge.to]) continue
        if (!depthById.has(edge.to)) {
          depthById.set(edge.to, currentDepth + 1)
          queue.push(edge.to)
        }
      }
    }
  }

  // Flag back edges (cycles) based on BFS depth.
  for (const edge of allEdges) {
    const fromD = depthById.get(edge.from)
    const toD = depthById.get(edge.to)
    if (fromD !== undefined && toD !== undefined && toD <= fromD) {
      edge.isBackEdge = true
    }
  }

  const healthFindings: StudioHealthFinding[] = []
  let findingSeq = 0
  const pushFinding = (finding: Omit<StudioHealthFinding, "id">) => {
    healthFindings.push({ id: `hf-${++findingSeq}`, ...finding })
  }

  for (const f of artifacts.validationReport.findings) {
    pushFinding({
      severity: f.severity === "suggestion" ? "info" : f.severity,
      category: "compiler",
      message: f.message,
      targetType: f.sourceType === "encounter" ? "encounter" : f.sourceType === "npc" ? "npc" : "file",
      targetId: f.sourceId,
      sourcePath: f.sourcePath,
    })
  }

  const encounters: Record<string, StudioEncounterDetail> = {}
  const graphNodes: StudioGraphNode[] = []
  const appearancesByNpc = new Map<string, StudioCastMember["appearances"]>()
  const locationsByKey = new Map<string, StudioLocationRecord>()

  const sortedEncounterIds = Object.keys(artifacts.encounters).sort((a, b) => {
    const fa = parsedByPath.get(artifacts.encounters[a].sourcePath)?.frontmatter ?? {}
    const fb = parsedByPath.get(artifacts.encounters[b].sourcePath)?.frontmatter ?? {}
    const oa = typeof fa.moduleOrder === "number" ? fa.moduleOrder : 9999
    const ob = typeof fb.moduleOrder === "number" ? fb.moduleOrder : 9999
    if (oa !== ob) return oa - ob
    return (depthById.get(a) ?? 999) - (depthById.get(b) ?? 999) || a.localeCompare(b)
  })

  const endings: StudioWorldStateView["endings"] = []
  const milestones: StudioWorldStateView["milestones"] = []
  const lootEntries: StudioWorldStateView["lootEntries"] = []
  const merchants: StudioWorldStateView["merchants"] = []

  for (const encId of sortedEncounterIds) {
    const enc = artifacts.encounters[encId]
    const fm = parsedByPath.get(enc.sourcePath)?.frontmatter ?? {}
    const group =
      (typeof fm.act === "string" && fm.act) ||
      (typeof fm.sectionTitle === "string" && fm.sectionTitle) ||
      "Adventure"
    const sceneTitle = (typeof fm.sceneTitle === "string" && fm.sceneTitle) || enc.title
    const moduleOrder = typeof fm.moduleOrder === "number" ? fm.moduleOrder : 9999
    const outgoing = outgoingById.get(encId) ?? []
    const incoming = incomingById.get(encId) ?? []
    const isStart = encId === startId
    const isRescue = encId === rescueId
    const isEnding = outgoing.length === 0
    const isUnreachable = !depthById.has(encId)
    const isDeadEnd = isEnding && !isStart && !(enc.sections.gmNotes ?? "").toLowerCase().includes("ending") && !enc.title.toLowerCase().includes("end") && !enc.title.toLowerCase().includes("dawn") && !enc.title.toLowerCase().includes("vengeance") && !enc.title.toLowerCase().includes("settles")

    const scene = stage.scenes[encId]
    const staging = scene ? stage.stagings[scene.staging] : stage.stagings[encId]
    const setId = scene?.set ?? (typeof staging?.set === "string" ? staging.set : undefined)
    const hasStaging = Boolean(staging)
    const encounterPlan = stage.encounterPlans[encId]
    const setPlan = setId ? stage.setPlans[setId] : undefined
    const hasFloorplan = Boolean(encounterPlan && setPlan)
    const lookStatus: "play" | "blockout" | "none" = !setId
      ? "none"
      : stage.looks[setId]
        ? "play"
        : "blockout"

    const castOnStage = (staging?.cast ?? []).map((c) => c.id)
    const castOnStageSet = new Set(castOnStage)
    const hasAnyFoe = enc.npcRefs.some((ref) => isNpcFoe(ref.side))
    const mode: "exploration" | "combat" = enc.mode ?? (hasAnyFoe ? "combat" : "exploration")

    const encGmNotes = enc.sections.gmNotes ?? ""
    const encBlob = `${encGmNotes}\n${enc.sections.intro ?? ""}`.toLowerCase()

    const encNpcs: StudioEncounterNpc[] = enc.npcRefs.map((ref) => {
      const info = npcInfoById.get(ref.id)
      const onStage = castOnStageSet.has(ref.id)
      const side = ref.side ?? "foe"
      const list = appearancesByNpc.get(ref.id) ?? []
      list.push({
        encounterId: encId,
        encounterTitle: enc.title,
        side,
        waits: ref.waits,
        proactive: ref.proactive,
        silent: ref.silent,
        hasLimits: Boolean(ref.limits?.length),
      })
      appearancesByNpc.set(ref.id, list)

      if (info) {
        if (encBlob.includes("speak with animals")) info.hasSpeakWithAnimals = true
        if (encBlob.includes("speak with dead")) info.hasSpeakWithDead = true
      }

      if (hasStaging && !onStage) {
        pushFinding({
          severity: "warning",
          category: "stage",
          message: `NPC "${info?.name ?? ref.id}" is in encounter "${enc.title}" but missing from its 3D staging.`,
          targetType: "encounter",
          targetId: encId,
          sourcePath: enc.sourcePath,
        })
      }

      return {
        id: ref.id,
        name: info?.name ?? ref.id,
        side,
        waits: ref.waits,
        proactive: ref.proactive,
        silent: ref.silent,
        initialInitiative: ref.initialInitiative,
        behavior: ref.behavior,
        limits: ref.limits,
        portraitUrl: info?.portraitUrl,
        figureId: info?.figureId,
        figureExists: info?.figureExists,
        figureThumbUrl: info?.figureThumbUrl,
        figureModelUrl: info?.figureModelUrl,
        cr: info?.cr,
        hp: info?.hp,
        ac: info?.ac,
        onStage,
      }
    })

    const summarizedLoot = (enc.loot ?? []).map(summarizeLootItem)
    for (const item of summarizedLoot) {
      lootEntries.push({ encounterId: encId, encounterTitle: enc.title, ...item })
    }

    if (Array.isArray(fm.merchants)) {
      for (const m of fm.merchants) {
        if (m && typeof m === "object") {
          const rec = m as Record<string, unknown>
          merchants.push({
            encounterId: encId,
            encounterTitle: enc.title,
            id: String(rec.id ?? "merchant"),
            name: String(rec.name ?? rec.id ?? "Merchant"),
            npcId: typeof rec.npcId === "string" ? rec.npcId : undefined,
            stockCount: Array.isArray(rec.stock) ? rec.stock.length : 0,
          })
        }
      }
    }

    if (isEnding) endings.push({ encounterId: encId, title: enc.title })
    if (enc.level || enc.rest || enc.revive) {
      milestones.push({
        encounterId: encId,
        title: enc.title,
        level: enc.level,
        rest: enc.rest,
        revive: enc.revive,
      })
    }

    const encCheckProbes = playtest.checkProbes.filter((p) => p.encounterId === encId)
    const encSceneProbes = playtest.sceneProbes.filter((p) => p.encounterId === encId)
    const encPlans = playtest.plans.filter((p) => p.encounters.includes(encId)).map((p) => p.id)

    if (isUnreachable) {
      pushFinding({
        severity: "warning",
        category: "graph",
        message: `Encounter "${enc.title}" (${encId}) is unreachable from start encounter "${startId}".`,
        targetType: "encounter",
        targetId: encId,
        sourcePath: enc.sourcePath,
      })
    }
    if (!hasStaging) {
      pushFinding({
        severity: "warning",
        category: "stage",
        message: `Encounter "${enc.title}" has no 3D staging or scene entry yet.`,
        targetType: "encounter",
        targetId: encId,
        sourcePath: enc.sourcePath,
      })
    } else if (!hasFloorplan) {
      pushFinding({
        severity: "info",
        category: "stage",
        message: `Encounter "${enc.title}" has a staging but no generated floor plan (run pnpm stage:plans).`,
        targetType: "encounter",
        targetId: encId,
        sourcePath: enc.sourcePath,
      })
    }
    if (!encGmNotes.trim() && !isEnding) {
      pushFinding({
        severity: "warning",
        category: "compiler",
        message: `Encounter "${enc.title}" has no GM Notes section.`,
        targetType: "encounter",
        targetId: encId,
        sourcePath: enc.sourcePath,
      })
    }

    const stagingId = scene?.staging ?? (hasStaging ? encId : undefined)
    const stagingKey = stagingId ? `${planId}/${stagingId}` : undefined
    const devStageUrl = stagingKey
      ? `/dev/stage?staging=${encodeURIComponent(stagingKey)}&look=play`
      : setId
        ? `/dev/stage?set=${encodeURIComponent(setId)}&look=play`
        : undefined
    const artUrl = stageArtPath(planId, encId, rootDir) ?? enc.image

    // Group into Locations (synthesized by setId or landmarkId for v1, or explicit locationId).
    const locKey = enc.locationId ?? setId ?? enc.landmarkId ?? `scene:${encId}`
    let loc = locationsByKey.get(locKey)
    if (!loc) {
      const places = normalizeSetPlanPlaces(setPlan?.places).map((p) => ({
        id: p.id,
        x: p.x,
        z: p.z,
      }))
      loc = {
        id: locKey,
        title: setPlan?.title ?? scene?.location ?? enc.title,
        setId,
        landmarkId: enc.landmarkId,
        mapPlaceId: enc.landmarkId?.includes("/") ? enc.landmarkId.split("/")[1] : undefined,
        imageUrl: artUrl,
        defaultStagingKey: stagingKey,
        devStageUrl,
        lookStatus,
        hasSetPlan: Boolean(setPlan),
        placeCount: places.length,
        doorCount: Array.isArray(setPlan?.doors) ? setPlan.doors.length : 0,
        encounterIds: [],
        encounterTitles: {},
        places,
        source: enc.locationId ? "authored" : "synthesized",
      }
      locationsByKey.set(locKey, loc)
    }
    loc.encounterIds.push(encId)
    loc.encounterTitles[encId] = enc.title
    if (!loc.imageUrl && artUrl) loc.imageUrl = artUrl
    if (!loc.defaultStagingKey && stagingKey) loc.defaultStagingKey = stagingKey
    if (!loc.devStageUrl && devStageUrl) loc.devStageUrl = devStageUrl
    if (!loc.landmarkId && enc.landmarkId) {
      loc.landmarkId = enc.landmarkId
      loc.mapPlaceId = enc.landmarkId.includes("/") ? enc.landmarkId.split("/")[1] : undefined
    }

    const intro = enc.sections.intro ?? enc.sections.body ?? ""

    encounters[encId] = {
      id: encId,
      title: enc.title,
      sourcePath: enc.sourcePath,
      summary: enc.summary,
      image: enc.image,
      artUrl,
      group,
      sceneTitle,
      moduleOrder,
      mode,
      lighting: enc.lighting,
      roundBudget: enc.roundBudget,
      rest: enc.rest,
      revive: enc.revive,
      level: enc.level,
      landmarkId: enc.landmarkId,
      locationId: enc.locationId,
      intro,
      introCues: parseIntroCues(intro),
      gmNotes: encGmNotes,
      checks: enc.sections.checks,
      sections: enc.sections,
      hotspots: enc.hotspots ?? [],
      loot: summarizedLoot,
      npcs: encNpcs,
      outgoing,
      incoming,
      stage: {
        setId,
        stagingId,
        stagingKey,
        locationLabel: scene?.location ?? encounterPlan?.location,
        where: scene?.where ?? encounterPlan?.where,
        lookStatus,
        hasStaging,
        hasFloorplan,
        setPlan,
        encounterPlan,
        castOnStage,
        devStageUrl,
      },
      probes: {
        checkProbes: encCheckProbes,
        sceneProbes: encSceneProbes,
        playtestPlans: encPlans,
      },
    }

    graphNodes.push({
      id: encId,
      title: enc.title,
      group,
      sceneTitle,
      moduleOrder,
      mode,
      lighting: enc.lighting,
      roundBudget: enc.roundBudget,
      rest: enc.rest,
      revive: enc.revive,
      level: enc.level,
      isStart,
      isEnding,
      isRescue,
      isUnreachable,
      isDeadEnd,
      landmarkId: enc.landmarkId,
      setId,
      hasStaging,
      hasFloorplan,
      lookStatus,
      hotspotCount: enc.hotspots?.length ?? 0,
      npcCount: enc.npcRefs.length,
      lootCount: summarizedLoot.length,
      probeCount: encCheckProbes.length + encSceneProbes.length,
      depth: depthById.get(encId) ?? 99,
      inDegree: incoming.length,
      outDegree: outgoing.length,
      sourcePath: enc.sourcePath,
    })
  }

  // Assemble Cast Matrix + cast findings.
  const cast: StudioCastMember[] = Array.from(npcInfoById.values())
    .map((info) => ({
      ...info,
      appearances: appearancesByNpc.get(info.id) ?? [],
    }))
    .sort((a, b) => b.appearances.length - a.appearances.length || a.name.localeCompare(b.name))

  for (const member of cast) {
    if (member.appearances.length === 0) continue
    if (member.figureId && !member.figureExists) {
      pushFinding({
        severity: "error",
        category: "cast",
        message: `NPC "${member.name}" maps to 3D figure "${member.figureId}", which is missing from asset-library/characters.`,
        targetType: "npc",
        targetId: member.id,
        sourcePath: member.profilePath ?? member.sheetPath,
      })
    }
    if (!member.portraitUrl) {
      pushFinding({
        severity: "info",
        category: "cast",
        message: `NPC "${member.name}" has no painted portrait or card image.`,
        targetType: "npc",
        targetId: member.id,
        sourcePath: member.profilePath ?? member.sheetPath,
      })
    }
  }

  // Premade heroes.
  const premadeCharacters: StudioPremadeHero[] = Object.values(artifacts.characterSheets.premadeCharacters).map((entry) => {
    const sheet = entry.sheet as Record<string, unknown>
    const id = String(sheet.id ?? "")
    const figureId = resolveStageFigure(id)
    const figureExists = figureId ? figureExistsInLibrary(figureId, rootDir) : undefined
    const figureMedia = figureId && figureExists ? figureMediaPaths(figureId, rootDir) : {}
    const painted = paintedPortraitPath(id, rootDir)
    return {
      id,
      name: String(sheet.name ?? id),
      race: typeof sheet.race === "string" ? sheet.race : undefined,
      archetype: typeof sheet.archetype === "string" ? sheet.archetype : undefined,
      level: typeof sheet.level === "number" ? sheet.level : undefined,
      portraitUrl: painted ?? (typeof sheet.image === "string" ? sheet.image : undefined),
      figureId,
      figureExists,
      figureThumbUrl: figureMedia.thumbUrl,
      figureModelUrl: figureMedia.modelUrl,
      sheetPath: entry.sheetPath,
    }
  })

  // Declared worldFlags & factions with real writers/readers collected from compiled encounters.
  const flagWriters = new Map<string, Set<string>>()
  const flagReaders = new Map<string, Set<string>>()
  const addFlagRef = (map: Map<string, Set<string>>, flagId: string, encounterId: string) => {
    const set = map.get(flagId) ?? new Set<string>()
    set.add(encounterId)
    map.set(flagId, set)
  }
  for (const enc of Object.values(artifacts.encounters)) {
    for (const flagId of Object.keys(enc.onEnter?.setFlags ?? {})) addFlagRef(flagWriters, flagId, enc.id)
    for (const leave of enc.onLeave ?? []) {
      for (const flagId of Object.keys(leave.setFlags ?? {})) addFlagRef(flagWriters, flagId, enc.id)
    }
    for (const flagId of enc.settableFlags ?? []) addFlagRef(flagWriters, flagId, enc.id)
    for (const tr of enc.transitions) {
      for (const flagId of Object.keys(tr.sets?.setFlags ?? {})) addFlagRef(flagWriters, flagId, enc.id)
      if (tr.requires) {
        for (const ref of worldConditionRefs(tr.requires).flags) addFlagRef(flagReaders, ref.id, enc.id)
      }
    }
    for (const variant of enc.variants ?? []) {
      for (const ref of worldConditionRefs(variant.when).flags) addFlagRef(flagReaders, ref.id, enc.id)
    }
    for (const hotspot of enc.hotspots ?? []) {
      if (hotspot.requires) {
        for (const ref of worldConditionRefs(hotspot.requires).flags) addFlagRef(flagReaders, ref.id, enc.id)
      }
    }
  }
  const declaredFlags: StudioWorldStateView["declaredFlags"] = Object.entries(artifacts.manifest.worldFlags ?? {}).map(([flagId, spec]) => ({
    id: flagId,
    type: spec.type === "enum" && spec.values?.length ? `enum (${spec.values.join(" | ")})` : spec.type,
    carryToNext: spec.carryToNext === true ? true : undefined,
    writers: Array.from(flagWriters.get(flagId) ?? []),
    readers: Array.from(flagReaders.get(flagId) ?? []),
  }))
  const declaredFactions: StudioWorldStateView["declaredFactions"] = (artifacts.manifest.factions ?? []).map((entry) => ({
    id: entry.id,
    name: entry.name,
  }))

  // Map data (cityMapFor or adventure-local map.json).
  const cityMap = cityMapFor(planId) ?? null
  let mapData: StudioAdventureModel["map"] = null
  if (cityMap) {
    const encountersByLandmark: Record<string, Array<{ id: string; title: string }>> = {}
    for (const enc of Object.values(artifacts.encounters)) {
      if (!enc.landmarkId) continue
      const [mapId, placeId] = enc.landmarkId.split("/")
      if (mapId !== cityMap.id || !placeId) continue
      const list = encountersByLandmark[placeId] ?? []
      list.push({ id: enc.id, title: enc.title })
      encountersByLandmark[placeId] = list
    }
    mapData = { cityMap, encountersByLandmark }
  }

  const locations = Array.from(locationsByKey.values()).sort(
    (a, b) => b.encounterIds.length - a.encounterIds.length || a.title.localeCompare(b.title)
  )

  return {
    meta: {
      settingId,
      planId,
      title: artifacts.manifest.title,
      teaser: artifacts.manifest.teaser,
      summary: artifacts.manifest.summary,
      premise: artifacts.manifest.premise,
      heroHookPrompt: artifacts.manifest.heroHookPrompt,
      heroHooks: artifacts.manifest.heroHooks,
      image: artifacts.manifest.image,
      level: artifacts.manifest.level,
      minPlayers: artifacts.manifest.minPlayers,
      maxPlayers: artifacts.manifest.maxPlayers,
      strangers: artifacts.manifest.strangers,
      nextAdventureId: artifacts.manifest.nextAdventureId,
      startEncounterId: startId,
      rescueEncounterId: rescueId,
      layout: definition.layout,
      stageSource: stage.source,
      adventureDir: definition.adventureDir,
      fileCount: files.length,
      lastModifiedMs,
      isLocalEditable: process.env.NODE_ENV === "development",
    },
    files,
    stageFigures: allStageFigures,
    validation: artifacts.validationReport,
    healthFindings,
    graph: {
      nodes: graphNodes,
      edges: allEdges,
    },
    encounters,
    locations,
    map: mapData,
    cast,
    worldState: {
      endings,
      milestones,
      lootEntries,
      declaredFlags,
      declaredFactions,
      merchants,
      premadeCharacters,
    },
    playtest,
    reviewNotes,
  }
}

export function listStudioAdventures(rootDir = process.cwd()): StudioAdventureSummary[] {
  const definitions = discoverLocalWikiAdventures(rootDir)
  return definitions.map((def) => {
    const model = loadStudioAdventureModel(def.settingId, def.planId, rootDir)
    const setIds = new Set(model.locations.map((l) => l.setId).filter((s): s is string => Boolean(s)))
    const playedSets = new Set(
      model.locations.filter((l) => l.setId && l.lookStatus === "play").map((l) => l.setId as string)
    )
    const figureIds = new Set(model.cast.map((c) => c.figureId).filter((f): f is string => Boolean(f)))
    return {
      settingId: def.settingId,
      planId: def.planId,
      title: model.meta.title,
      teaser: model.meta.teaser,
      image: model.meta.image,
      level: model.meta.level,
      layout: def.layout,
      stageSource: model.meta.stageSource,
      status: model.validation.status,
      fileCount: model.meta.fileCount,
      encounterCount: model.graph.nodes.length,
      locationCount: model.locations.length,
      npcCount: model.cast.length,
      stagedCount: model.graph.nodes.filter((n) => n.hasStaging).length,
      playedLookCount: playedSets.size,
      totalSetCount: setIds.size,
      figureCount: figureIds.size,
      errorCount: model.validation.summary.errorCount,
      warningCount: model.validation.summary.warningCount,
      healthWarningCount: model.healthFindings.filter((f) => f.severity === "warning" || f.severity === "error").length,
      openReviewNotes: model.reviewNotes.filter((n) => !n.resolved).length,
      probeCount: model.playtest.checkProbes.length + model.playtest.sceneProbes.length,
      playtestPlanCount: model.playtest.plans.length,
    }
  })
}

export type SaveLocalFileResult =
  | { ok: true; model: StudioAdventureModel }
  | { ok: false; error: string; validation?: ValidationReport }

/**
 * Validate and save an inline edit directly to a local repo file (development only).
 * Refuses to write if the path is not part of the adventure's discovered source files or if compilation is blocked.
 */
export function saveStudioLocalFile(
  settingId: string,
  planId: string,
  targetPath: string,
  nextContent: string,
  rootDir = process.cwd()
): SaveLocalFileResult {
  if (process.env.NODE_ENV !== "development") {
    return { ok: false, error: "Direct file edits are only enabled on localhost (development mode)." }
  }

  const discovered = discoverLocalWikiAdventures(rootDir)
  const definition = discovered.find((d) => d.settingId === settingId && d.planId === planId)
  if (!definition) {
    return { ok: false, error: `Adventure not found: ${settingId}/${planId}` }
  }

  const currentFiles = readDiscoveredAdventureSourceFiles(definition, rootDir)
  const normalizedTarget = targetPath.replaceAll("\\", "/")
  const allowed = currentFiles.some((file) => file.path === normalizedTarget)
  if (!allowed) {
    return { ok: false, error: `Refused to write outside adventure source set: ${normalizedTarget}` }
  }

  const absRoot = resolve(rootDir)
  const absTarget = resolve(rootDir, normalizedTarget)
  if (!absTarget.startsWith(`${absRoot}/`)) {
    return { ok: false, error: `Invalid target path: ${normalizedTarget}` }
  }

  const proposedFiles = currentFiles.map((file) =>
    file.path === normalizedTarget ? createSourceFile(file.path, nextContent) : file
  )
  const compiled = compileAdventureSourceTree(proposedFiles, {
    mode: "draftPreview",
    contentVersion: definition.contentVersion,
    allowedAssetHosts: definition.assetHosts,
  })
  if (compiled.validationReport.status === "blocked") {
    const firstError = compiled.validationReport.findings.find((f) => f.severity === "error")
    return {
      ok: false,
      error: firstError ? `Validation blocked save: ${firstError.message}` : "Validation blocked save.",
      validation: compiled.validationReport,
    }
  }

  writeFileSync(absTarget, nextContent, "utf8")
  return { ok: true, model: loadStudioAdventureModel(settingId, planId, rootDir) }
}
