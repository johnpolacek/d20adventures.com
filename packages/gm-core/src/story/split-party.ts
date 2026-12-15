import type { StoryBeat } from "./beats"
import type { KnownFact } from "./knowledge"
import type { SceneFact } from "./scene-state"

/**
 * Split Party — Per-Hero Encounter & Location State Model (Phase 4).
 *
 * Pure ES2021 with zero @d20/srd, Next, Clerk, or Convex imports so both hosts
 * (`convex/` + `lib/gm-server` and `apps/desktop/runtime`) share one source of truth.
 *
 * Preserves full backwards compatibility with single-encounter `currentEncounterId` when
 * all heroes share one encounter, while allowing 2+ active encounters simultaneously with
 * isolated per-encounter scene state, zero cross-location knowledge/journal leaks,
 * independent sub-group turns, and clean regrouping.
 */

export type SplitNpcSnapshot = {
  hitPoints?: number
  alertness?: "unaware" | "suspicious" | "alert"
  x?: number
  y?: number
  z?: number
}

export type SplitSceneState = {
  encounterId: string
  /** Living/present hero ids currently in this active encounter. */
  heroIds: string[]
  /** Encounter-local mode ("exploration" or "combat"). */
  mode?: "exploration" | "combat"
  /** Encounter-scoped settled scene facts, isolated from other active encounters. */
  sceneFacts?: SceneFact[]
  /** Encounter-local story beats for this sub-group's active scene. */
  story?: StoryBeat[]
  /** Independent turn counter for this sub-group so scenes never deadlock each other. */
  turnNumber: number
  /** Encounter-local NPC HP, alertness, and position snapshots keyed by NPC id. */
  npcStates?: Record<string, SplitNpcSnapshot>
  /** Encounter-local hazard / secret / lock flags keyed by hazard id. */
  hazardFlags?: Record<string, boolean>
  /** World-flag keys set or discovered specifically in this scene. */
  discoveredFlags?: string[]
  /** NPC ids met specifically in this scene. */
  seenNpcIds?: string[]
}

export type SplitPartyState = {
  /** Active encounter id per hero id. */
  heroEncounters: Record<string, string>
  /** Isolated live scene state keyed by active encounterId. */
  activeScenes: Record<string, SplitSceneState>
  /** Ordered list of encounters each hero has personally visited (scopes per-hero journal). */
  heroVisitedEncounters: Record<string, string[]>
  /** World-flag keys personally discovered/witnessed by each hero while split. */
  heroDiscoveredFlags?: Record<string, string[]>
  /** NPC ids personally met by each hero while split. */
  heroSeenNpcs?: Record<string, string[]>
}

function uniq(list: readonly string[]): string[] {
  const out: string[] = []
  for (const item of list) {
    if (item && !out.includes(item)) out.push(item)
  }
  return out
}

function cloneScene(scene: SplitSceneState): SplitSceneState {
  return {
    encounterId: scene.encounterId,
    heroIds: [...scene.heroIds],
    ...(scene.mode ? { mode: scene.mode } : {}),
    ...(scene.sceneFacts ? { sceneFacts: scene.sceneFacts.map((f) => ({ ...f })) } : {}),
    ...(scene.story ? { story: [...scene.story] } : {}),
    turnNumber: scene.turnNumber,
    ...(scene.npcStates
      ? {
          npcStates: Object.fromEntries(
            Object.entries(scene.npcStates).map(([k, v]) => [k, { ...v }])
          ),
        }
      : {}),
    ...(scene.hazardFlags ? { hazardFlags: { ...scene.hazardFlags } } : {}),
    ...(scene.discoveredFlags ? { discoveredFlags: [...scene.discoveredFlags] } : {}),
    ...(scene.seenNpcIds ? { seenNpcIds: [...scene.seenNpcIds] } : {}),
  }
}

export function cloneSplitPartyState(state: SplitPartyState): SplitPartyState {
  const activeScenes: Record<string, SplitSceneState> = {}
  for (const [id, scene] of Object.entries(state.activeScenes)) {
    activeScenes[id] = cloneScene(scene)
  }
  const heroVisitedEncounters: Record<string, string[]> = {}
  for (const [heroId, encs] of Object.entries(state.heroVisitedEncounters)) {
    heroVisitedEncounters[heroId] = [...encs]
  }
  const heroDiscoveredFlags: Record<string, string[]> | undefined = state.heroDiscoveredFlags
    ? Object.fromEntries(Object.entries(state.heroDiscoveredFlags).map(([k, v]) => [k, [...v]]))
    : undefined
  const heroSeenNpcs: Record<string, string[]> | undefined = state.heroSeenNpcs
    ? Object.fromEntries(Object.entries(state.heroSeenNpcs).map(([k, v]) => [k, [...v]]))
    : undefined
  return {
    heroEncounters: { ...state.heroEncounters },
    activeScenes,
    heroVisitedEncounters,
    ...(heroDiscoveredFlags ? { heroDiscoveredFlags } : {}),
    ...(heroSeenNpcs ? { heroSeenNpcs } : {}),
  }
}

/** Initialize grouped split-party tracking when all heroes share a starting encounter. */
export function initGroupedSplitParty(
  encounterId: string,
  heroIds: readonly string[],
  priorVisited: readonly string[] = []
): SplitPartyState {
  const heroes = uniq(heroIds)
  const visited = uniq([...priorVisited, encounterId])
  const heroEncounters: Record<string, string> = {}
  const heroVisitedEncounters: Record<string, string[]> = {}
  for (const h of heroes) {
    heroEncounters[h] = encounterId
    heroVisitedEncounters[h] = [...visited]
  }
  return {
    heroEncounters,
    activeScenes: {
      [encounterId]: {
        encounterId,
        heroIds: heroes,
        mode: "exploration",
        turnNumber: 1,
      },
    },
    heroVisitedEncounters,
  }
}

/** Resolve the encounter a specific hero currently occupies, falling back cleanly to party-wide currentEncounterId. */
export function heroEncounterId(
  state: SplitPartyState | undefined,
  heroId: string | undefined,
  fallbackEncounterId: string
): string {
  if (!state || !heroId) return fallbackEncounterId
  return state.heroEncounters[heroId] ?? fallbackEncounterId
}

/** Distinct active encounter ids currently occupied by at least one hero. */
export function activeEncounterIds(state: SplitPartyState | undefined): string[] {
  if (!state) return []
  const ids = new Set<string>()
  for (const encId of Object.values(state.heroEncounters)) {
    if (encId) ids.add(encId)
  }
  return [...ids]
}

/** True when heroes currently occupy two or more distinct encounters simultaneously. */
export function isPartySplit(state: SplitPartyState | undefined): boolean {
  return activeEncounterIds(state).length > 1
}

/** Hero ids currently sharing `encounterId`. */
export function subGroupHeroIds(state: SplitPartyState | undefined, encounterId: string): string[] {
  if (!state) return []
  return Object.entries(state.heroEncounters)
    .filter(([, encId]) => encId === encounterId)
    .map(([heroId]) => heroId)
}

/**
 * Split one or more heroes out of their current encounter into `toEncounterId`
 * (e.g., scouting ahead, entering a different hub room, or jailbreak separation).
 * Remaining heroes stay undisturbed in their original encounter with their own room state intact.
 */
export function splitHeroesToEncounter(args: {
  state?: SplitPartyState
  fromEncounterId: string
  toEncounterId: string
  movingHeroIds: readonly string[]
  allHeroIds: readonly string[]
  priorVisited?: readonly string[]
  mode?: "exploration" | "combat"
}): { ok: true; state: SplitPartyState } | { ok: false; problem: string } {
  const moving = uniq(args.movingHeroIds)
  if (moving.length === 0) {
    return { ok: false, problem: "At least one hero must move to split into another encounter." }
  }
  if (!args.toEncounterId.trim()) {
    return { ok: false, problem: "Destination encounter id is required." }
  }

  const base = args.state
    ? cloneSplitPartyState(args.state)
    : initGroupedSplitParty(args.fromEncounterId, args.allHeroIds, args.priorVisited)

  const movingSet = new Set(moving)
  for (const h of moving) {
    const prevEnc = base.heroEncounters[h] ?? args.fromEncounterId
    if (base.activeScenes[prevEnc]) {
      base.activeScenes[prevEnc].heroIds = base.activeScenes[prevEnc].heroIds.filter((id) => id !== h)
      if (base.activeScenes[prevEnc].heroIds.length === 0 && prevEnc !== args.toEncounterId) {
        delete base.activeScenes[prevEnc]
      }
    }
    base.heroEncounters[h] = args.toEncounterId
    base.heroVisitedEncounters[h] = uniq([...(base.heroVisitedEncounters[h] ?? [args.fromEncounterId]), args.toEncounterId])
  }

  const existingDest = base.activeScenes[args.toEncounterId]
  base.activeScenes[args.toEncounterId] = existingDest
    ? {
        ...existingDest,
        heroIds: uniq([...existingDest.heroIds, ...moving]),
        ...(args.mode ? { mode: args.mode } : {}),
      }
    : {
        encounterId: args.toEncounterId,
        heroIds: [...moving],
        mode: args.mode ?? "exploration",
        turnNumber: 1,
      }

  // Ensure any non-moving hero present in allHeroIds stays anchored in their current encounter
  for (const h of args.allHeroIds) {
    if (!movingSet.has(h) && !base.heroEncounters[h]) {
      base.heroEncounters[h] = args.fromEncounterId
      base.heroVisitedEncounters[h] = uniq([...(base.heroVisitedEncounters[h] ?? []), args.fromEncounterId])
      if (!base.activeScenes[args.fromEncounterId]) {
        base.activeScenes[args.fromEncounterId] = {
          encounterId: args.fromEncounterId,
          heroIds: [h],
          mode: "exploration",
          turnNumber: 1,
        }
      } else {
        base.activeScenes[args.fromEncounterId].heroIds = uniq([...base.activeScenes[args.fromEncounterId].heroIds, h])
      }
    }
  }

  return { ok: true, state: base }
}

/**
 * Record encounter-local story beats, settled scene facts, NPC alertness/positions, hazards,
 * discovered world flags, or met NPCs strictly inside `encounterId` without touching any
 * other active encounter's state or leaking discoveries to heroes elsewhere.
 */
export function recordSubGroupUpdate(args: {
  state: SplitPartyState
  encounterId: string
  beats?: readonly StoryBeat[]
  sceneFacts?: readonly SceneFact[]
  npcStates?: Record<string, SplitNpcSnapshot>
  hazardFlags?: Record<string, boolean>
  discoveredFlags?: readonly string[]
  seenNpcIds?: readonly string[]
  mode?: "exploration" | "combat"
}): SplitPartyState {
  const next = cloneSplitPartyState(args.state)
  const scene = next.activeScenes[args.encounterId]
  if (!scene) return next

  if (args.beats?.length) {
    scene.story = [...(scene.story ?? []), ...args.beats]
  }
  if (args.sceneFacts?.length) {
    const byId = new Map((scene.sceneFacts ?? []).map((f) => [f.id, f]))
    for (const fact of args.sceneFacts) byId.set(fact.id, { ...fact })
    scene.sceneFacts = [...byId.values()]
  }
  if (args.npcStates) {
    scene.npcStates = { ...(scene.npcStates ?? {}) }
    for (const [npcId, snap] of Object.entries(args.npcStates)) {
      scene.npcStates[npcId] = { ...(scene.npcStates[npcId] ?? {}), ...snap }
    }
  }
  if (args.hazardFlags) {
    scene.hazardFlags = { ...(scene.hazardFlags ?? {}), ...args.hazardFlags }
  }
  if (args.mode) {
    scene.mode = args.mode
  }

  const presentHeroes = scene.heroIds
  if (args.discoveredFlags?.length) {
    scene.discoveredFlags = uniq([...(scene.discoveredFlags ?? []), ...args.discoveredFlags])
    next.heroDiscoveredFlags = { ...(next.heroDiscoveredFlags ?? {}) }
    for (const h of presentHeroes) {
      next.heroDiscoveredFlags[h] = uniq([...(next.heroDiscoveredFlags[h] ?? []), ...args.discoveredFlags])
    }
  }
  if (args.seenNpcIds?.length) {
    scene.seenNpcIds = uniq([...(scene.seenNpcIds ?? []), ...args.seenNpcIds])
    next.heroSeenNpcs = { ...(next.heroSeenNpcs ?? {}) }
    for (const h of presentHeroes) {
      next.heroSeenNpcs[h] = uniq([...(next.heroSeenNpcs[h] ?? []), ...args.seenNpcIds])
    }
  }

  return next
}

/**
 * Advance one sub-group's turn independently (or move that sub-group to a new encounter)
 * without requiring or blocking other sub-groups in different encounters.
 */
export function advanceSubGroupTurn(args: {
  state: SplitPartyState
  encounterId: string
  nextEncounterId?: string
  mode?: "exploration" | "combat"
}): { ok: true; state: SplitPartyState; turnNumber: number } | { ok: false; problem: string } {
  const next = cloneSplitPartyState(args.state)
  const scene = next.activeScenes[args.encounterId]
  if (!scene || scene.heroIds.length === 0) {
    return { ok: false, problem: `No active sub-group found in encounter "${args.encounterId}".` }
  }

  if (!args.nextEncounterId || args.nextEncounterId === args.encounterId) {
    scene.turnNumber += 1
    if (args.mode) scene.mode = args.mode
    return { ok: true, state: next, turnNumber: scene.turnNumber }
  }

  const moved = splitHeroesToEncounter({
    state: next,
    fromEncounterId: args.encounterId,
    toEncounterId: args.nextEncounterId,
    movingHeroIds: scene.heroIds,
    allHeroIds: Object.keys(next.heroEncounters),
    mode: args.mode,
  })
  if (!moved.ok) return moved
  const destScene = moved.state.activeScenes[args.nextEncounterId]
  return { ok: true, state: moved.state, turnNumber: destScene?.turnNumber ?? 1 }
}

/**
 * Share knowledge facts learned while split when heroes reunite in the same encounter:
 * every fact known by at least one regrouping hero becomes known by all regrouping heroes.
 */
export function mergeSharedKnowledgeOnRegroup(
  knowledge: readonly KnownFact[] | undefined,
  regroupingHeroIds: readonly string[]
): KnownFact[] {
  const heroes = uniq(regroupingHeroIds)
  if (!knowledge?.length || heroes.length < 2) return knowledge ? knowledge.map((f) => ({ ...f, knownBy: [...f.knownBy] })) : []
  const groupSet = new Set(heroes)
  return knowledge.map((fact) => {
    const knownByMember = fact.knownBy.some((id) => groupSet.has(id))
    if (!knownByMember) return { ...fact, knownBy: [...fact.knownBy] }
    return { ...fact, knownBy: uniq([...fact.knownBy, ...heroes]) }
  })
}

/**
 * Reunite the entire party into `targetEncounterId`, merging newly shared journal visits,
 * discovered flags, seen NPCs, and knowledge facts so every hero catches up cleanly.
 */
export function regroupParty(args: {
  state: SplitPartyState
  targetEncounterId: string
  knowledge?: readonly KnownFact[]
}): {
  state: SplitPartyState
  knowledge: KnownFact[]
  reunitedHeroIds: string[]
  sharedFlags: string[]
} {
  const base = cloneSplitPartyState(args.state)
  const allHeroes = Object.keys(base.heroEncounters)
  const mergedVisited = uniq([
    ...Object.values(base.heroVisitedEncounters).flat(),
    args.targetEncounterId,
  ])
  const mergedFlags = uniq([
    ...Object.values(base.heroDiscoveredFlags ?? {}).flat(),
    ...Object.values(base.activeScenes).flatMap((s) => s.discoveredFlags ?? []),
  ])
  const mergedSeenNpcs = uniq([
    ...Object.values(base.heroSeenNpcs ?? {}).flat(),
    ...Object.values(base.activeScenes).flatMap((s) => s.seenNpcIds ?? []),
  ])
  const existingTarget = base.activeScenes[args.targetEncounterId]

  const heroEncounters: Record<string, string> = {}
  const heroVisitedEncounters: Record<string, string[]> = {}
  const heroDiscoveredFlags: Record<string, string[]> = {}
  const heroSeenNpcs: Record<string, string[]> = {}
  for (const h of allHeroes) {
    heroEncounters[h] = args.targetEncounterId
    heroVisitedEncounters[h] = [...mergedVisited]
    if (mergedFlags.length) heroDiscoveredFlags[h] = [...mergedFlags]
    if (mergedSeenNpcs.length) heroSeenNpcs[h] = [...mergedSeenNpcs]
  }

  const nextState: SplitPartyState = {
    heroEncounters,
    activeScenes: {
      [args.targetEncounterId]: {
        ...(existingTarget ? cloneScene(existingTarget) : { encounterId: args.targetEncounterId, heroIds: [], turnNumber: 1 }),
        encounterId: args.targetEncounterId,
        heroIds: [...allHeroes],
        ...(mergedFlags.length ? { discoveredFlags: mergedFlags } : {}),
        ...(mergedSeenNpcs.length ? { seenNpcIds: mergedSeenNpcs } : {}),
      },
    },
    heroVisitedEncounters,
    ...(mergedFlags.length ? { heroDiscoveredFlags } : {}),
    ...(mergedSeenNpcs.length ? { heroSeenNpcs } : {}),
  }

  return {
    state: nextState,
    knowledge: mergeSharedKnowledgeOnRegroup(args.knowledge, allHeroes),
    reunitedHeroIds: allHeroes,
    sharedFlags: mergedFlags,
  }
}

/**
 * Determine which encounters, discovered flags, and seen NPCs are visible to a specific hero
 * for per-hero journal and lore scoping while split.
 */
export function heroJournalScope(
  state: SplitPartyState | undefined,
  heroId: string | undefined
): {
  visitedEncounters?: ReadonlySet<string>
  allowedFlags?: ReadonlySet<string>
  hiddenFlags?: ReadonlySet<string>
  allowedNpcIds?: ReadonlySet<string>
  hiddenNpcIds?: ReadonlySet<string>
  activeEncounterId?: string
} {
  if (!state || !heroId) return {}
  const activeEncounterId = state.heroEncounters[heroId]
  const visited = new Set([...(state.heroVisitedEncounters[heroId] ?? []), ...(activeEncounterId ? [activeEncounterId] : [])])

  const allSplitFlags = new Set([
    ...Object.values(state.heroDiscoveredFlags ?? {}).flat(),
    ...Object.values(state.activeScenes).flatMap((s) => s.discoveredFlags ?? []),
  ])
  const heroFlags = new Set(state.heroDiscoveredFlags?.[heroId] ?? [])
  const hiddenFlags = new Set([...allSplitFlags].filter((f) => !heroFlags.has(f)))

  const allSplitNpcs = new Set([
    ...Object.values(state.heroSeenNpcs ?? {}).flat(),
    ...Object.values(state.activeScenes).flatMap((s) => s.seenNpcIds ?? []),
  ])
  const heroNpcs = new Set(state.heroSeenNpcs?.[heroId] ?? [])
  const hiddenNpcIds = new Set([...allSplitNpcs].filter((n) => !heroNpcs.has(n)))

  return {
    visitedEncounters: visited,
    allowedFlags: heroFlags,
    hiddenFlags,
    allowedNpcIds: heroNpcs,
    hiddenNpcIds,
    activeEncounterId,
  }
}
