import { z } from "zod"

// Pure, Convex-safe (ES2021, zero @d20/srd imports) authored definitions and runtime state for
// engine-tracked locks, traps, hidden secrets, and pickpocketable NPC pockets.

const packEntrySchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["equipment", "poison", "custom"]).default("equipment"),
  count: z.number().int().min(2).optional(),
  name: z.string().min(1).max(80).optional(),
  description: z.string().max(240).optional(),
  valueCp: z.number().int().min(0).optional(),
})

const ownedItemSchema = z.object({
  id: z.string().min(1),
  variant: z.string().min(1).optional(),
  base: z.string().min(1).optional(),
  attuned: z.literal(true).optional(),
  damageType: z.string().min(1).optional(),
  count: z.number().int().min(2).optional(),
  spent: z.number().int().min(1).optional(),
  used: z.record(z.string(), z.number().int().min(1)).optional(),
})

export const lockStatusSchema = z.enum(["locked", "unlocked", "broken"])
export type LockStatus = z.infer<typeof lockStatusSchema>

export const trapStatusSchema = z.enum(["hidden", "detected", "disarmed", "sprung"])
export type TrapStatus = z.infer<typeof trapStatusSchema>

export const secretStatusSchema = z.enum(["hidden", "found"])
export type SecretStatus = z.infer<typeof secretStatusSchema>

const hazardLootEntrySchema = z.object({
  id: z.string().min(1),
  variant: z.string().min(1).optional(),
  base: z.string().min(1).optional(),
  copper: z.number().int().min(1).optional(),
  pack: packEntrySchema.optional(),
})
export type HazardLootEntry = z.infer<typeof hazardLootEntrySchema>

export const lockDefSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().min(1).max(120),
  hotspotId: z.string().min(1).optional(),
  dc: z.number().int().min(5).max(30),
  forceDc: z.number().int().min(5).max(30).optional(),
  keyItemId: z.string().min(1).optional(),
  arcaneLock: z.boolean().optional(),
  trapId: z.string().min(1).optional(),
  unlocksFlag: z.string().min(1).optional(),
  unlocksTransition: z.string().min(1).optional(),
  loot: z.array(hazardLootEntrySchema).optional(),
  witnessedBy: z.array(z.string().min(1)).optional(),
  note: z.string().max(240).optional(),
})
export type LockDef = z.infer<typeof lockDefSchema>

export const detectSkillSchema = z.enum(["perception", "investigation", "arcana"])
export type DetectSkill = z.infer<typeof detectSkillSchema>

export const trapEffectSchema = z.object({
  save: z.enum(["str", "dex", "con", "int", "wis", "cha"]),
  dc: z.number().int().min(5).max(30),
  damage: z
    .object({
      dice: z.string().min(1).max(20),
      type: z.string().min(1).max(24),
      halfOnSuccess: z.boolean().optional(),
    })
    .optional(),
  condition: z
    .object({
      id: z.string().min(1).max(24),
      span: z.enum(["turn", "minute", "lasting"]).optional(),
    })
    .optional(),
  area: z.enum(["actor", "at-lock", "room"]).optional(),
  alertGuard: z.boolean().optional(),
})
export type TrapEffect = z.infer<typeof trapEffectSchema>

export const trapDefSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().min(1).max(120),
  hotspotId: z.string().min(1).optional(),
  hidden: z.boolean().default(true),
  detectDc: z.number().int().min(5).max(30),
  detectSkills: z.array(detectSkillSchema).min(1).default(["perception", "investigation"]),
  detectMagic: z.boolean().optional(),
  disarmDc: z.number().int().min(5).max(30),
  /** SRD tool id required to disarm (e.g. "thieves-tools"). Omitted if disarmed without tools once spotted. */
  disarmTool: z.string().min(1).optional(),
  disarmSpell: z.enum(["dispel-magic"]).optional(),
  trigger: z.enum(["tamper", "enter", "open"]).default("tamper"),
  springOnFailedDisarm: z.boolean().optional(),
  resets: z.boolean().optional(),
  effect: trapEffectSchema,
  note: z.string().max(240).optional(),
})
export type TrapDef = z.infer<typeof trapDefSchema>

export const secretDefSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().min(1).max(120),
  hotspotId: z.string().min(1).optional(),
  detectDc: z.number().int().min(5).max(30),
  detectSkills: z.array(detectSkillSchema).min(1).default(["perception", "investigation"]),
  revealsLockId: z.string().min(1).optional(),
  revealsTrapId: z.string().min(1).optional(),
  revealsFlag: z.string().min(1).optional(),
  revealsTransition: z.string().min(1).optional(),
  revealsLoot: z.array(hazardLootEntrySchema).optional(),
  summary: z.string().min(1).max(300),
})
export type SecretDef = z.infer<typeof secretDefSchema>

export const pocketItemDefSchema = z.object({
  id: z.string().min(1).max(80),
  npcId: z.string().min(1),
  name: z.string().min(1).max(120),
  kind: z.enum(["pack", "copper", "magic", "key"]),
  packEntry: packEntrySchema.optional(),
  copper: z.number().int().min(1).optional(),
  item: ownedItemSchema.optional(),
  keyForLockId: z.string().min(1).optional(),
  /** Floor DC; runtime uses max(dc ?? 10, target Passive Perception). */
  dc: z.number().int().min(5).max(30).optional(),
  stolenFlag: z.string().min(1).optional(),
  severity: z.enum(["petty", "major"]).default("petty"),
  note: z.string().max(240).optional(),
})
export type PocketItemDef = z.infer<typeof pocketItemDefSchema>

export const hazardRuntimeStateSchema = z.object({
  locks: z.record(z.string(), lockStatusSchema).default({}),
  traps: z.record(z.string(), trapStatusSchema).default({}),
  secrets: z.record(z.string(), secretStatusSchema).default({}),
  stolen: z.array(z.string()).default([]),
})
export type HazardRuntimeState = z.infer<typeof hazardRuntimeStateSchema>

export type EncounterHazards = {
  locks?: readonly LockDef[]
  traps?: readonly TrapDef[]
  secrets?: readonly SecretDef[]
  pockets?: readonly PocketItemDef[]
}

export const emptyHazardState = (): HazardRuntimeState => ({
  locks: {},
  traps: {},
  secrets: {},
  stolen: [],
})

export function normalizeHazardState(raw?: Partial<HazardRuntimeState> | null): HazardRuntimeState {
  if (!raw || typeof raw !== "object") return emptyHazardState()
  return {
    locks: raw.locks ? { ...raw.locks } : {},
    traps: raw.traps ? { ...raw.traps } : {},
    secrets: raw.secrets ? { ...raw.secrets } : {},
    stolen: Array.isArray(raw.stolen) ? [...raw.stolen] : [],
  }
}

export const hazardKey = (encounterId: string, id: string): string => `${encounterId}:${id}`

export function lockStatusOf(state: Partial<HazardRuntimeState> | undefined, encounterId: string, lockId: string): LockStatus {
  return state?.locks?.[hazardKey(encounterId, lockId)] ?? "locked"
}

export function trapStatusOf(state: Partial<HazardRuntimeState> | undefined, encounterId: string, trap: Pick<TrapDef, "id" | "hidden">): TrapStatus {
  const stored = state?.traps?.[hazardKey(encounterId, trap.id)]
  if (stored) return stored
  return trap.hidden ? "hidden" : "detected"
}

export function secretStatusOf(state: Partial<HazardRuntimeState> | undefined, encounterId: string, secretId: string): SecretStatus {
  return state?.secrets?.[hazardKey(encounterId, secretId)] ?? "hidden"
}

export function isPocketStolen(state: Partial<HazardRuntimeState> | undefined, encounterId: string, pocketId: string): boolean {
  return Boolean(state?.stolen?.includes(hazardKey(encounterId, pocketId)))
}

/**
 * Hotspot ids in `encounter` that have been uncovered via Passive Perception, active Search, or Detect Magic,
 * so `activeHotspots()` can unhide `hidden: true` props/exits on stage immediately.
 */
export function revealedHotspotIds(
  encounterId: string,
  encounter: EncounterHazards | undefined,
  state: Partial<HazardRuntimeState> | undefined
): Set<string> {
  const revealed = new Set<string>()
  if (!encounter) return revealed
  for (const secret of encounter.secrets ?? []) {
    if (secret.hotspotId && secretStatusOf(state, encounterId, secret.id) === "found") {
      revealed.add(secret.hotspotId)
    }
  }
  for (const trap of encounter.traps ?? []) {
    if (trap.hotspotId && trapStatusOf(state, encounterId, trap) !== "hidden") {
      revealed.add(trap.hotspotId)
    }
  }
  for (const lock of encounter.locks ?? []) {
    if (lock.hotspotId && lockStatusOf(state, encounterId, lock.id) !== "locked") {
      revealed.add(lock.hotspotId)
    }
  }
  return revealed
}
