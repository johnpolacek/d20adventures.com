import { z } from "zod"

// Deterministic world state: engine-observed NPC deaths, author-declared flags, faction standing, and 5e 2024 SRD
// NPC attitudes. Pure ES2021 with zero SRD/Next/Clerk/Convex imports so Convex bundles it cleanly alongside knowledge.ts.

export type FlagValue = boolean | string | number

/** The flag that keeps how a hero left an adventure (./leaving). It goes on to the next one without being declared. */
export const leftFlag = (hero: string) => `left.${hero}`
export const isLeftFlag = (flag: string) => flag.startsWith("left.")

export const NPC_ATTITUDES = ["hostile", "unfriendly", "indifferent", "friendly", "helpful"] as const
export type NpcAttitude = (typeof NPC_ATTITUDES)[number]

export type FactionTier = "hostile" | "wary" | "neutral" | "friendly" | "allied"

export type DeadNpcRecord = {
  atEncounterId: string
  round: number
  name?: string
}

export type RecruitedCompanionRecord = {
  id: string
  name: string
  archetype?: string
  race?: string
  statBlock?: string
  joinedAtEncounterId: string
  active: boolean
  departed?: true
  departedReason?: string
  hitPoints?: number
  maxHitPoints?: number
}

export type CampTalkEntry = {
  companionId: string
  heroId: string
  topic: string
  atEncounterId?: string
  turnOrder?: number
}

export type NpcGoalEntry = {
  npcId: string
  name?: string
  goal: string
  status: "active" | "achieved" | "failed" | "abandoned"
  progress?: string
  updatedAtEncounterId?: string
}

export type BanterHistoryEntry = {
  encounterId: string
  turnOrder: number
  speakers: string[]
  topic?: string
}

export type WorldState = {
  /** Engine-observed NPC deaths keyed by canonical NPC sheet id (e.g. "npcs-1749181492795", "thaddeus-blackthorn"). */
  deadNpcs: Record<string, DeadNpcRecord>
  /** Author-declared flags keyed by namespaced id (e.g. "crate.reachedKordavos", "kordavos.ending"). */
  flags: Record<string, FlagValue>
  /** Faction standing keyed by faction id (e.g. "house-blackthorn", "house-valtor"), clamped to -100..100. */
  factions: Record<string, number>
  /** 5e 2024 SRD NPC attitudes keyed by canonical NPC id. Absent means the NPC/encounter default ("indifferent"). */
  attitudes: Record<string, NpcAttitude>
  /** Recruited NPC companions traveling with the party or waiting at camp (Phase 3.3). */
  companions?: Record<string, RecruitedCompanionRecord>
  /** Engine-owned companion approval scores (-100..100) keyed by companion/NPC id (Phase 3.3). */
  approval?: Record<string, number>
  /** One-on-one companion camp conversations recorded across Long Rests (Phase 3.3). */
  campTalks?: CampTalkEntry[]
  /** Persistent cross-scene NPC goals keyed by canonical NPC id (Phase 3.3). */
  npcGoals?: Record<string, NpcGoalEntry>
  /** Per-encounter roleplay Heroic Inspiration awards tracker (max 1 per hero per encounter, Phase 3.2). */
  inspirationAwards?: Record<string, string[]>
  /** Unprompted party banter exchanges already played, for cooldowns and topic variety. */
  banterHistory?: BanterHistoryEntry[]
}

export type WorldFlagDecl = {
  type: "boolean" | "enum" | "number" | "string"
  values?: string[]
  carryToNext?: boolean
  /**
   * What the player's journal says once the flag is set, one sentence per value ("true" or "false" for a boolean,
   * each enum value). Player-facing: never a secret. A value with no line stays out of the journal (./journal-book).
   */
  journal?: Record<string, string>
}

export type FactionDecl = {
  id: string
  name: string
}

export type WorldCondition =
  | { flag: string | { id: string; equals: FlagValue } }
  | { notFlag: string }
  | { not: WorldCondition }
  | { alive: string }
  | { dead: string }
  | { factionMin: { id: string; min: number } }
  | { factionMax: { id: string; max: number } }
  | { attitudeMin: { npcId: string; min: NpcAttitude } }
  | { all: WorldCondition[] }
  | { any: WorldCondition[] }

export type WorldStateEffects = {
  setFlags?: Record<string, FlagValue>
  factions?: Record<string, number>
  attitudes?: Record<string, NpcAttitude>
  /** More of the same, each only where its condition holds. They are read in order, after the effects above. */
  cases?: ({ when: WorldCondition } & Omit<WorldStateEffects, "cases">)[]
}

export type EncounterLeaveEffect = WorldStateEffects & {
  to?: string
}

export type EncounterVariant = {
  when: WorldCondition
  opening?: string
  intro?: string
  gmNotes?: string
  skipNpcs?: string[]
}

export type WorldStatePatchInput = {
  flagChanges?: Record<string, FlagValue>
  factionDeltas?: Array<{ factionId: string; delta: number; reason?: string }>
  attitudeChanges?: Array<{ npcId: string; shift: "up" | "down"; reason?: string }>
}

export const flagValueSchema = z.union([z.boolean(), z.string(), z.number()])
export const npcAttitudeSchema = z.enum(NPC_ATTITUDES)

export const worldFlagDeclSchema = z.object({
  type: z.enum(["boolean", "enum", "number", "string"]),
  values: z.array(z.string().min(1)).optional(),
  carryToNext: z.boolean().optional(),
  journal: z.record(z.string(), z.string().min(1)).optional(),
})

export const factionDeclSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
})

const plainEffectsSchema = z.object({
  setFlags: z.record(z.string(), flagValueSchema).optional(),
  factions: z.record(z.string(), z.number()).optional(),
  attitudes: z.record(z.string(), npcAttitudeSchema).optional(),
})
export const worldStateEffectsSchema = plainEffectsSchema.extend({
  cases: z.array(plainEffectsSchema.extend({ when: z.lazy(() => worldConditionSchema) })).min(1).optional(),
})

export const encounterLeaveEffectSchema = worldStateEffectsSchema.extend({
  to: z.string().min(1).optional(),
})

export const deadNpcRecordSchema = z.object({
  atEncounterId: z.string().min(1),
  round: z.number().int().min(0),
  name: z.string().optional(),
})

export const worldStateSchema = z.object({
  deadNpcs: z.record(z.string(), deadNpcRecordSchema).default({}),
  flags: z.record(z.string(), flagValueSchema).default({}),
  factions: z.record(z.string(), z.number()).default({}),
  attitudes: z.record(z.string(), npcAttitudeSchema).default({}),
  companions: z
    .record(
      z.string(),
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        archetype: z.string().optional(),
        race: z.string().optional(),
        statBlock: z.string().optional(),
        joinedAtEncounterId: z.string().min(1),
        active: z.boolean(),
        departed: z.literal(true).optional(),
        departedReason: z.string().optional(),
        hitPoints: z.number().int().min(0).optional(),
        maxHitPoints: z.number().int().min(1).optional(),
      })
    )
    .optional(),
  approval: z.record(z.string(), z.number()).optional(),
  campTalks: z
    .array(
      z.object({
        companionId: z.string().min(1),
        heroId: z.string().min(1),
        topic: z.string().min(1),
        atEncounterId: z.string().optional(),
        turnOrder: z.number().int().min(0).optional(),
      })
    )
    .optional(),
  npcGoals: z
    .record(
      z.string(),
      z.object({
        npcId: z.string().min(1),
        name: z.string().optional(),
        goal: z.string().min(1),
        status: z.enum(["active", "achieved", "failed", "abandoned"]),
        progress: z.string().optional(),
        updatedAtEncounterId: z.string().optional(),
      })
    )
    .optional(),
  inspirationAwards: z.record(z.string(), z.array(z.string())).optional(),
  banterHistory: z
    .array(
      z.object({
        encounterId: z.string().min(1),
        turnOrder: z.number().int().min(0),
        speakers: z.array(z.string().min(1)).min(1),
        topic: z.string().optional(),
      })
    )
    .optional(),
})

export const worldConditionSchema: z.ZodType<WorldCondition> = z.lazy(() =>
  z.union([
    z.object({ flag: z.union([z.string().min(1), z.object({ id: z.string().min(1), equals: flagValueSchema })]) }),
    z.object({ not: worldConditionSchema }),
    z.object({ notFlag: z.string().min(1) }),
    z.object({ alive: z.string().min(1) }),
    z.object({ dead: z.string().min(1) }),
    z.object({ factionMin: z.object({ id: z.string().min(1), min: z.number() }) }),
    z.object({ factionMax: z.object({ id: z.string().min(1), max: z.number() }) }),
    z.object({ attitudeMin: z.object({ npcId: z.string().min(1), min: npcAttitudeSchema }) }),
    z.object({ all: z.array(worldConditionSchema).min(1) }),
    z.object({ any: z.array(worldConditionSchema).min(1) }),
  ])
)

export const encounterVariantSchema = z.object({
  when: worldConditionSchema,
  // Read in place of the encounter's own intro, where that would tell what is not so (../wiki-adventures/active-encounter `openingOf`).
  opening: z.string().optional(),
  // Read after the intro.
  intro: z.string().optional(),
  gmNotes: z.string().optional(),
  skipNpcs: z.array(z.string().min(1)).optional(),
})

export const emptyWorldState = (): WorldState => ({
  deadNpcs: {},
  flags: {},
  factions: {},
  attitudes: {},
})

// Flags a save may still hold under the name they had when it was made. The GM reads flag names, and the old ones told
// it what was in Covert Cargo's sealed crate.
const RENAMED_FLAGS: Record<string, string> = { "oathStone.custody": "crate.custody", "oathStone.reachedKordavos": "crate.reachedKordavos" }

export function normalizeWorldState(raw?: Partial<WorldState> | null): WorldState {
  if (!raw || typeof raw !== "object") return emptyWorldState()
  return {
    deadNpcs: raw.deadNpcs ? { ...raw.deadNpcs } : {},
    flags: Object.fromEntries(Object.entries(raw.flags ?? {}).map(([id, value]) => [RENAMED_FLAGS[id] ?? id, value])),
    factions: raw.factions ? { ...raw.factions } : {},
    attitudes: raw.attitudes ? { ...raw.attitudes } : {},
    ...(raw.companions && Object.keys(raw.companions).length ? { companions: { ...raw.companions } } : {}),
    ...(raw.approval && Object.keys(raw.approval).length ? { approval: { ...raw.approval } } : {}),
    ...(raw.campTalks?.length ? { campTalks: [...raw.campTalks] } : {}),
    ...(raw.npcGoals && Object.keys(raw.npcGoals).length ? { npcGoals: { ...raw.npcGoals } } : {}),
    ...(raw.inspirationAwards && Object.keys(raw.inspirationAwards).length ? { inspirationAwards: { ...raw.inspirationAwards } } : {}),
    ...(raw.banterHistory?.length ? { banterHistory: raw.banterHistory.map((b) => ({ ...b, speakers: [...b.speakers] })) } : {}),
  }
}

export function isWorldStateEmpty(state?: Partial<WorldState> | null): boolean {
  if (!state) return true
  return (
    Object.keys(state.deadNpcs ?? {}).length === 0 &&
    Object.keys(state.flags ?? {}).length === 0 &&
    Object.keys(state.factions ?? {}).length === 0 &&
    Object.keys(state.attitudes ?? {}).length === 0 &&
    Object.keys(state.companions ?? {}).length === 0 &&
    Object.keys(state.approval ?? {}).length === 0 &&
    (state.campTalks?.length ?? 0) === 0 &&
    Object.keys(state.npcGoals ?? {}).length === 0 &&
    Object.keys(state.inspirationAwards ?? {}).length === 0 &&
    (state.banterHistory?.length ?? 0) === 0
  )
}

export function clampFaction(score: number): number {
  return Math.max(-100, Math.min(100, Math.round(score)))
}

export function factionTier(score: number): FactionTier {
  if (score <= -50) return "hostile"
  if (score <= -15) return "wary"
  if (score <= 14) return "neutral"
  if (score <= 49) return "friendly"
  return "allied"
}

export function attitudeRank(attitude: NpcAttitude): number {
  return NPC_ATTITUDES.indexOf(attitude)
}

export function shiftAttitude(current: NpcAttitude | undefined, direction: "up" | "down"): NpcAttitude {
  const rank = attitudeRank(current ?? "indifferent")
  const next = direction === "up" ? Math.min(NPC_ATTITUDES.length - 1, rank + 1) : Math.max(0, rank - 1)
  return NPC_ATTITUDES[next]
}

/** 5e 2024 SRD Influence check roll mode from tracked NPC attitude. */
export function influenceRollMode(attitude?: NpcAttitude): "advantage" | "disadvantage" | "normal" {
  if (attitude === "friendly" || attitude === "helpful") return "advantage"
  if (attitude === "unfriendly" || attitude === "hostile") return "disadvantage"
  return "normal"
}

export function isNpcDead(state: Partial<WorldState> | undefined, npcId: string): boolean {
  return Boolean(state?.deadNpcs?.[npcId])
}

type DeathCandidate = {
  id: string
  name?: string
  type: "pc" | "npc"
  hitPoints?: number
  dead?: boolean
  master?: { summoned?: boolean }
}

/**
 * Engine-observed death recording. Any non-summoned NPC whose hitPoints <= 0 or `dead === true` is recorded in
 * `deadNpcs[id]` so it can never respawn in later encounters. Earlier death records are preserved.
 */
export function recordDeaths(
  current: Partial<WorldState> | undefined,
  characters: readonly DeathCandidate[],
  encounterId: string,
  round: number
): WorldState {
  const next = normalizeWorldState(current)
  for (const c of characters) {
    if (c.type !== "npc") continue
    if (c.master?.summoned) continue
    const dead = c.dead === true || (typeof c.hitPoints === "number" && c.hitPoints <= 0)
    if (!dead) continue
    if (!next.deadNpcs[c.id]) {
      next.deadNpcs[c.id] = {
        atEncounterId: encounterId,
        round,
        ...(c.name ? { name: c.name } : {}),
      }
    }
  }
  return next
}

export function evaluateCondition(state: Partial<WorldState> | undefined, condition?: WorldCondition): boolean {
  if (!condition) return true
  const ws = normalizeWorldState(state)
  if ("flag" in condition) {
    if (typeof condition.flag === "string") {
      const value = ws.flags[condition.flag]
      return value !== undefined && value !== false
    }
    return ws.flags[condition.flag.id] === condition.flag.equals
  }
  if ("not" in condition) return !evaluateCondition(ws, condition.not)
  if ("notFlag" in condition) {
    const value = ws.flags[condition.notFlag]
    return value === undefined || value === false
  }
  if ("alive" in condition) {
    return !ws.deadNpcs[condition.alive]
  }
  if ("dead" in condition) {
    return Boolean(ws.deadNpcs[condition.dead])
  }
  if ("factionMin" in condition) {
    return (ws.factions[condition.factionMin.id] ?? 0) >= condition.factionMin.min
  }
  if ("factionMax" in condition) {
    return (ws.factions[condition.factionMax.id] ?? 0) <= condition.factionMax.max
  }
  if ("attitudeMin" in condition) {
    const current = ws.attitudes[condition.attitudeMin.npcId] ?? "indifferent"
    return attitudeRank(current) >= attitudeRank(condition.attitudeMin.min)
  }
  if ("all" in condition) {
    return condition.all.every((c) => evaluateCondition(ws, c))
  }
  if ("any" in condition) {
    return condition.any.some((c) => evaluateCondition(ws, c))
  }
  return true
}

export function activeVariants(
  state: Partial<WorldState> | undefined,
  variants?: readonly EncounterVariant[]
): { matched: EncounterVariant[]; skipNpcs: Set<string>; gmNotes: string[]; intro: string[] } {
  const matched = (variants ?? []).filter((v) => evaluateCondition(state, v.when))
  const skipNpcs = new Set<string>()
  const gmNotes: string[] = []
  const intro: string[] = []
  for (const v of matched) {
    for (const id of v.skipNpcs ?? []) skipNpcs.add(id)
    if (v.gmNotes?.trim()) gmNotes.push(v.gmNotes.trim())
    if (v.intro?.trim()) intro.push(v.intro.trim())
  }
  return { matched, skipNpcs, gmNotes, intro }
}

/** Append condition-matched variant intro passages after an encounter's base intro. */
export function applyIntroVariants(baseIntro: string, variantIntros?: readonly string[]): string {
  const extras = (variantIntros ?? []).map((s) => s.trim()).filter(Boolean)
  if (extras.length === 0) return baseIntro
  return [baseIntro.trim(), ...extras].filter(Boolean).join("\n\n")
}

export function isValidFlagValue(value: FlagValue, decl: WorldFlagDecl): boolean {
  if (decl.type === "boolean") return typeof value === "boolean"
  if (decl.type === "number") return typeof value === "number" && Number.isFinite(value)
  if (decl.type === "string") return typeof value === "string" && value.length > 0
  if (decl.type === "enum") return typeof value === "string" && Array.isArray(decl.values) && decl.values.includes(value)
  return false
}

export function applyWorldEffects(
  current: Partial<WorldState> | undefined,
  effects?: WorldStateEffects | null
): WorldState {
  const next = normalizeWorldState(current)
  if (!effects) return next
  if (effects.setFlags) {
    for (const [k, v] of Object.entries(effects.setFlags)) next.flags[k] = v
  }
  if (effects.factions) {
    for (const [factionId, delta] of Object.entries(effects.factions)) {
      if (typeof delta === "number" && Number.isFinite(delta)) {
        next.factions[factionId] = clampFaction((next.factions[factionId] ?? 0) + delta)
      }
    }
  }
  if (effects.attitudes) {
    for (const [npcId, attitude] of Object.entries(effects.attitudes)) {
      if ((NPC_ATTITUDES as readonly string[]).includes(attitude)) {
        next.attitudes[npcId] = attitude
      }
    }
  }
  return (effects.cases ?? []).reduce((state, { when, ...more }) => (evaluateCondition(state, when) ? applyWorldEffects(state, more) : state), next)
}

/**
 * Apply model-emitted world-state changes inside closed, author-declared allowlists:
 * - `flagChanges` accepts only keys in `settableFlags` whose values satisfy `worldFlags[key]`
 * - `factionDeltas` accepts only factions in `factionEffects`, clamping each delta to [-15, 15] and standing to [-100, 100]
 * - `attitudeChanges` shifts at most one step per turn and only for NPCs present in `presentNpcIds`
 */
export function applyWorldStatePatch(
  current: Partial<WorldState> | undefined,
  patch: WorldStatePatchInput | undefined,
  allowlist: {
    worldFlags?: Record<string, WorldFlagDecl>
    settableFlags?: readonly string[]
    factionEffects?: readonly string[]
    presentNpcIds?: readonly string[]
  }
): WorldState {
  const next = normalizeWorldState(current)
  if (!patch) return next

  const allowedFlags = new Set(allowlist.settableFlags ?? [])
  const flagDecls = allowlist.worldFlags ?? {}
  if (patch.flagChanges) {
    for (const [key, value] of Object.entries(patch.flagChanges)) {
      if (!allowedFlags.has(key)) continue
      const decl = flagDecls[key]
      if (!decl || !isValidFlagValue(value, decl)) continue
      next.flags[key] = value
    }
  }

  const allowedFactions = new Set(allowlist.factionEffects ?? [])
  if (patch.factionDeltas) {
    for (const entry of patch.factionDeltas) {
      if (!allowedFactions.has(entry.factionId)) continue
      if (typeof entry.delta !== "number" || !Number.isFinite(entry.delta)) continue
      const step = Math.max(-15, Math.min(15, Math.round(entry.delta)))
      if (step === 0) continue
      next.factions[entry.factionId] = clampFaction((next.factions[entry.factionId] ?? 0) + step)
    }
  }

  const present = new Set(allowlist.presentNpcIds ?? [])
  const shiftedThisTurn = new Set<string>()
  if (patch.attitudeChanges) {
    for (const entry of patch.attitudeChanges) {
      if (!present.has(entry.npcId)) continue
      if (shiftedThisTurn.has(entry.npcId)) continue
      if (entry.shift !== "up" && entry.shift !== "down") continue
      next.attitudes[entry.npcId] = shiftAttitude(next.attitudes[entry.npcId], entry.shift)
      shiftedThisTurn.add(entry.npcId)
    }
  }

  return next
}

export function mergeWorldState(
  base: Partial<WorldState> | undefined,
  incoming: Partial<WorldState> | undefined
): WorldState {
  const a = normalizeWorldState(base)
  if (!incoming) return a
  const b = normalizeWorldState(incoming)
  const companions = { ...(a.companions ?? {}), ...(b.companions ?? {}) }
  const approval = { ...(a.approval ?? {}), ...(b.approval ?? {}) }
  const campTalks = [...(a.campTalks ?? []), ...(b.campTalks ?? [])]
  const npcGoals = { ...(a.npcGoals ?? {}), ...(b.npcGoals ?? {}) }
  const inspirationAwards = { ...(a.inspirationAwards ?? {}), ...(b.inspirationAwards ?? {}) }
  const seenBanter = new Set<string>()
  const banterHistory: BanterHistoryEntry[] = []
  for (const entry of [...(a.banterHistory ?? []), ...(b.banterHistory ?? [])]) {
    const key = `${entry.encounterId}:${entry.turnOrder}`
    if (seenBanter.has(key)) continue
    seenBanter.add(key)
    banterHistory.push({ ...entry, speakers: [...entry.speakers] })
  }
  return {
    // Preserve earlier death records first.
    deadNpcs: { ...b.deadNpcs, ...a.deadNpcs },
    flags: { ...a.flags, ...b.flags },
    factions: { ...a.factions, ...b.factions },
    attitudes: { ...a.attitudes, ...b.attitudes },
    ...(Object.keys(companions).length ? { companions } : {}),
    ...(Object.keys(approval).length ? { approval } : {}),
    ...(campTalks.length ? { campTalks } : {}),
    ...(Object.keys(npcGoals).length ? { npcGoals } : {}),
    ...(Object.keys(inspirationAwards).length ? { inspirationAwards } : {}),
    ...(banterHistory.length ? { banterHistory } : {}),
  }
}

/**
 * Extract world state that carries into the next adventure in a campaign:
 * - all `deadNpcs`
 * - `flags` whose manifest declaration has `carryToNext === true`, and how each hero left (./leaving)
 * - all `factions`, `attitudes`, recruited `companions`, `approval`, `campTalks`, and `npcGoals`
 */
export function carryWorldState(
  state: Partial<WorldState> | undefined,
  worldFlags?: Record<string, WorldFlagDecl>
): WorldState {
  const ws = normalizeWorldState(state)
  const carriedFlags: Record<string, FlagValue> = Object.fromEntries(Object.entries(ws.flags).filter(([id]) => isLeftFlag(id)))
  if (worldFlags) {
    for (const [id, decl] of Object.entries(worldFlags)) {
      if (decl.carryToNext && id in ws.flags) {
        carriedFlags[id] = ws.flags[id]
      }
    }
  }
  return {
    deadNpcs: { ...ws.deadNpcs },
    flags: carriedFlags,
    factions: { ...ws.factions },
    attitudes: { ...ws.attitudes },
    ...(ws.companions && Object.keys(ws.companions).length ? { companions: { ...ws.companions } } : {}),
    ...(ws.approval && Object.keys(ws.approval).length ? { approval: { ...ws.approval } } : {}),
    ...(ws.campTalks?.length ? { campTalks: [...ws.campTalks] } : {}),
    ...(ws.npcGoals && Object.keys(ws.npcGoals).length ? { npcGoals: { ...ws.npcGoals } } : {}),
  }
}

/**
 * Render a concise, high-signal engine-fact block for GM prompts.
 * Scopes output to dead NPCs, flags, factions, and attitudes relevant to the current adventure/scene.
 */
export function worldStateNote(
  state: Partial<WorldState> | undefined,
  opts: {
    npcNames?: Record<string, string>
    relevantNpcIds?: readonly string[]
    presentNpcIds?: readonly string[]
    factions?: readonly FactionDecl[]
    relevantFactionIds?: readonly string[]
    relevantFlagIds?: readonly string[]
  } = {}
): string {
  const ws = normalizeWorldState(state)
  const lines: string[] = []

  // Dead NPCs relevant to the adventure or encounter.
  const deadIds = Object.keys(ws.deadNpcs).filter(
    (id) => !opts.relevantNpcIds || opts.relevantNpcIds.includes(id)
  )
  if (deadIds.length > 0) {
    const names = deadIds.map((id) => ws.deadNpcs[id]?.name || opts.npcNames?.[id] || id)
    lines.push(`- Dead earlier in this story (never depict them alive): ${names.join(", ")}.`)
  }

  // Settled flags.
  const flagIds = Object.keys(ws.flags).filter(
    (id) => !opts.relevantFlagIds || opts.relevantFlagIds.includes(id)
  )
  if (flagIds.length > 0) {
    const pairs = flagIds.map((id) => `${id}=${String(ws.flags[id])}`)
    lines.push(`- Settled world flags: ${pairs.join(", ")}.`)
  }

  // Faction standings (only non-zero or explicitly relevant factions).
  const factionNames = new Map((opts.factions ?? []).map((f) => [f.id, f.name]))
  const factionIds = Object.keys(ws.factions).filter((id) => {
    if (opts.relevantFactionIds && !opts.relevantFactionIds.includes(id)) return false
    return ws.factions[id] !== 0
  })
  if (factionIds.length > 0) {
    const pairs = factionIds.map((id) => {
      const score = ws.factions[id]
      return `${factionNames.get(id) ?? id}: ${factionTier(score)} (${score >= 0 ? `+${score}` : score})`
    })
    lines.push(`- Faction standing: ${pairs.join("; ")}.`)
  }

  // NPC attitudes (only for NPCs present in the current scene whose attitude is tracked).
  const presentSet = opts.presentNpcIds ? new Set(opts.presentNpcIds) : null
  const attIds = Object.keys(ws.attitudes).filter((id) => !presentSet || presentSet.has(id))
  if (attIds.length > 0) {
    const pairs = attIds.map((id) => `${opts.npcNames?.[id] ?? id}: ${ws.attitudes[id]}`)
    lines.push(`- NPC attitudes here: ${pairs.join("; ")}.`)
  }

  if (lines.length === 0) return ""
  return `WORLD STATE (engine facts — obey strictly):\n${lines.join("\n")}`
}

/** Collect all flag ids, flag equality checks, faction ids, and NPC ids referenced by a WorldCondition AST. */
export function worldConditionRefs(condition: WorldCondition): {
  flags: Array<{ id: string; equals?: FlagValue }>
  factions: string[]
  npcs: string[]
} {
  const flags: Array<{ id: string; equals?: FlagValue }> = []
  const factions: string[] = []
  const npcs: string[] = []
  const walk = (c: WorldCondition) => {
    if ("flag" in c) {
      if (typeof c.flag === "string") flags.push({ id: c.flag })
      else flags.push({ id: c.flag.id, equals: c.flag.equals })
    } else if ("not" in c) {
      walk(c.not)
    } else if ("notFlag" in c) {
      flags.push({ id: c.notFlag })
    } else if ("alive" in c) {
      npcs.push(c.alive)
    } else if ("dead" in c) {
      npcs.push(c.dead)
    } else if ("factionMin" in c) {
      factions.push(c.factionMin.id)
    } else if ("factionMax" in c) {
      factions.push(c.factionMax.id)
    } else if ("attitudeMin" in c) {
      npcs.push(c.attitudeMin.npcId)
    } else if ("all" in c) {
      for (const child of c.all) walk(child)
    } else if ("any" in c) {
      for (const child of c.any) walk(child)
    }
  }
  walk(condition)
  return { flags, factions, npcs }
}

/** Build round-end prompt instructions for structured world-state mutations when an encounter declares them. */
export function worldStatePatchPromptNote(opts: {
  worldFlags?: Record<string, WorldFlagDecl>
  settableFlags?: readonly string[]
  factions?: readonly FactionDecl[]
  factionEffects?: readonly string[]
  presentNpcs?: ReadonlyArray<{ id: string; name: string }>
}): string {
  const lines: string[] = []
  if (opts.settableFlags?.length) {
    const specs = opts.settableFlags.map((id) => {
      const decl = opts.worldFlags?.[id]
      if (decl?.type === "enum" && decl.values?.length) return `"${id}": one of [${decl.values.map((v) => `"${v}"`).join(", ")}]`
      if (decl?.type === "boolean") return `"${id}": true | false`
      if (decl?.type === "number") return `"${id}": number`
      return `"${id}": string`
    })
    lines.push(`- "flagChanges": record settled outcomes for this scene only when clearly decided. Allowed keys: ${specs.join("; ")}.`)
  }
  if (opts.factionEffects?.length) {
    const names = new Map((opts.factions ?? []).map((f) => [f.id, f.name]))
    const specs = opts.factionEffects.map((id) => `"${id}" (${names.get(id) ?? id})`)
    lines.push(
      `- "factionDeltas": array of { "factionId", "delta": integer -15..15, "reason" } when the party's choices visibly helped or alienated a faction. Allowed factionId values: ${specs.join(", ")}.`
    )
  }
  if (opts.presentNpcs?.length) {
    const specs = opts.presentNpcs.map((n) => `"${n.id}" (${n.name})`)
    lines.push(
      `- "attitudeChanges": optional array of { "npcId", "shift": "up" | "down", "reason" } when a present NPC's attitude meaningfully softened or hardened this round (at most one shift per NPC). Present NPCs: ${specs.join(", ")}.`
    )
  }
  if (lines.length === 0) return ""
  return `Structured World-State Fields in "adventurePatch" (omit if unchanged):\n${lines.join("\n")}`
}
