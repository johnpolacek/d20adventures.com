import { z } from "zod"
import { OBJECT_KINDS } from "../story/beats"
import { worldConditionSchema } from "../story/world-state"

// Pure, Convex-safe (ES2021, zero @d20/srd imports) authored definitions and runtime state for
// engine-tracked locks, traps, hidden secrets, puzzles, interactive props (doors/chests/levers/books),
// and pickpocketable NPC pockets.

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

export const puzzleKindSchema = z.enum(["riddle", "sequence", "item-slot", "skill-challenge"])
export type PuzzleKind = z.infer<typeof puzzleKindSchema>

export const puzzleStatusSchema = z.enum(["unsolved", "solved", "failed"])
export type PuzzleStatus = z.infer<typeof puzzleStatusSchema>

export const puzzleProgressSchema = z.object({
  status: puzzleStatusSchema,
  attempts: z.number().int().min(0).default(0),
  successes: z.number().int().min(0).optional(),
  progress: z.array(z.string()).optional(),
  hintRevealed: z.boolean().optional(),
})
export type PuzzleProgress = z.infer<typeof puzzleProgressSchema>

export const puzzleSkillSchema = z.enum([
  "acrobatics",
  "animal-handling",
  "arcana",
  "athletics",
  "deception",
  "history",
  "insight",
  "intimidation",
  "investigation",
  "medicine",
  "nature",
  "perception",
  "performance",
  "persuasion",
  "religion",
  "sleight-of-hand",
  "stealth",
  "survival",
])
export type PuzzleSkill = z.infer<typeof puzzleSkillSchema>

export const propKindSchema = z.enum(["door", "chest", "lever", "book", "barrel", "brazier"])
export type PropKind = z.infer<typeof propKindSchema>

export const barrelContentsSchema = z.enum(["powder", "oil", "water", "acid"])
export type BarrelContents = z.infer<typeof barrelContentsSchema>

export const surfaceKindSchema = z.enum(["water", "grease", "oil", "web", "fire", "ice", "steam", "acid", "rubble"])
export type SurfaceKind = z.infer<typeof surfaceKindSchema>

export const surfaceShapeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("circle"), x: z.number(), y: z.number(), radius: z.number().positive() }),
  z.object({ kind: z.literal("rect"), x: z.number(), y: z.number(), halfWidth: z.number().positive(), halfDepth: z.number().positive(), turn: z.number().default(0) }),
])
export type SurfaceShape = z.infer<typeof surfaceShapeSchema>

export const surfaceSourceSchema = z.enum(["set", "spell", "prop", "flask", "reaction"])
export type SurfaceSource = z.infer<typeof surfaceSourceSchema>

export const surfaceRegionSchema = z.object({
  id: z.string().min(1).max(120),
  encounterId: z.string().min(1).max(120).optional(),
  kind: surfaceKindSchema,
  shape: surfaceShapeSchema,
  /** Elevation in feet when the surface lies on an upper level (omitted for ground floor). */
  z: z.number().optional(),
  label: z.string().min(1).max(120),
  source: surfaceSourceSchema,
  permanent: z.boolean().optional(),
  roundsLeft: z.number().int().min(1).max(100).optional(),
  dc: z.number().int().min(5).max(30).optional(),
  damageDice: z.string().min(1).max(20).optional(),
  by: z.string().min(1).optional(),
  spellId: z.string().min(1).optional(),
  obscures: z.enum(["light", "heavy"]).optional(),
  replacesId: z.string().min(1).optional(),
})
export type SurfaceRegion = z.infer<typeof surfaceRegionSchema>

export const propStateSchema = z.object({
  open: z.boolean().optional(),
  locked: z.boolean().optional(),
  looted: z.boolean().optional(),
  pulled: z.boolean().optional(),
  read: z.boolean().optional(),
  hp: z.number().int().min(0).optional(),
  destroyed: z.boolean().optional(),
})
export type PropState = z.infer<typeof propStateSchema>

export const propBlastSchema = z.object({
  radius: z.number().min(5).max(60),
  save: z.enum(["dex", "con", "str"]),
  dc: z.number().int().min(5).max(30),
  dice: z.string().min(1).max(20),
  type: z.string().min(1).max(24),
  halfOnSuccess: z.boolean().optional(),
  ignites: z.boolean().optional(),
  proneOnFail: z.boolean().optional(),
})
export type PropBlast = z.infer<typeof propBlastSchema>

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
  keyItemIds: z.array(z.string().min(1)).min(1).optional(),
  // SRD Arcane Lock: no key, pick or strength opens it, only its password, Knock or Dispel Magic.
  arcaneLock: z.boolean().optional(),
  // The world flag that says the heroes have found its password.
  passwordFlag: z.string().min(1).optional(),
  trapId: z.string().min(1).optional(),
  unlocksFlag: z.string().min(1).optional(),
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

export const puzzleDefSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().min(1).max(120),
  kind: puzzleKindSchema,
  /** In-world clue/description shown to heroes and the GM (never includes the secret answer). */
  prompt: z.string().min(1).max(500),
  hotspotId: z.string().min(1).optional(),
  /** Riddle: accepted canonical answers (checked case/article/punctuation-insensitively by the engine). */
  answers: z.array(z.string().min(1).max(120)).min(1).optional(),
  /** Sequence: interactable element ids the player can manipulate in order. */
  elements: z.array(z.string().min(1).max(60)).min(2).optional(),
  /** Sequence: required ordered solution (each entry must appear in `elements`). */
  solution: z.array(z.string().min(1).max(60)).min(2).optional(),
  /** Item-slot: pack entry or owned item ids the hero must carry to fit into the slot. */
  requiredItems: z.array(z.string().min(1).max(80)).min(1).optional(),
  /** Item-slot: whether fitting the required items consumes them from the hero's sheet. */
  consumesItems: z.boolean().optional(),
  /** Skill-challenge: difficulty class, accepted skills, and successes needed to solve. */
  dc: z.number().int().min(5).max(30).optional(),
  skills: z.array(puzzleSkillSchema).min(1).optional(),
  requiredSuccesses: z.number().int().min(1).max(10).optional(),
  /** Wrong guesses or failed checks allowed before the puzzle locks out (`status: "failed"`). */
  maxAttempts: z.number().int().min(1).max(20).optional(),
  /** Authored trap id in the same encounter that springs deterministically on a wrong guess or failed check. */
  wrongTrapId: z.string().min(1).optional(),
  /** Optional hint revealed by inspecting the puzzle (rolls `hintDc` when set, otherwise free). */
  hint: z.string().min(1).max(400).optional(),
  hintDc: z.number().int().min(5).max(30).optional(),
  hintSkills: z.array(puzzleSkillSchema).min(1).optional(),
  /** Deterministic effects when solved. */
  solvesFlag: z.string().min(1).optional(),
  solvesTransition: z.string().min(1).optional(),
  unlocksLockId: z.string().min(1).optional(),
  loot: z.array(hazardLootEntrySchema).optional(),
  summary: z.string().min(1).max(400),
  failureSummary: z.string().min(1).max(400).optional(),
})
export type PuzzleDef = z.infer<typeof puzzleDefSchema>

export const propDefSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().min(1).max(120),
  kind: propKindSchema,
  hotspotId: z.string().min(1).optional(),
  /** Initial state overrides (defaults: door/chest closed, lever unpulled, book unread; locked defaults true if `lockId` or `keyItemId` is set). */
  startsOpen: z.boolean().optional(),
  startsLocked: z.boolean().optional(),
  /** Optional linked LockDef id in the same encounter (picking/forcing/unlocking syncs lock state). */
  lockId: z.string().min(1).optional(),
  /** Optional carried pack/item key id(s) that unlock or lock this prop without a roll. */
  keyItemId: z.string().min(1).optional(),
  keyItemIds: z.array(z.string().min(1)).min(1).optional(),
  /** Optional linked TrapDef id in the same encounter that springs if opened/pulled while armed. */
  trapId: z.string().min(1).optional(),
  /** Engine-tracked loot awarded once when looted (chests, desks, hidden compartments). */
  loot: z.array(hazardLootEntrySchema).optional(),
  /** Text revealed deterministically when read (books, journals, ledgers, letters). */
  readText: z.string().min(1).max(800).optional(),
  /** Levers: whether pulling again toggles it back (default false = one-shot latch). */
  toggleable: z.boolean().optional(),
  /** Levers: optional door/chest prop id in the same encounter opened/unlocked when pulled. */
  activatesPropId: z.string().min(1).optional(),
  /** Levers: optional lock id in the same encounter unlocked when pulled. */
  unlocksLockId: z.string().min(1).optional(),
  /** Optional declared world flag set when opened, looted, pulled, or read. */
  setsFlag: z.string().min(1).optional(),
  /** Optional hidden hotspot id unhidden when opened, pulled, read, or smashed. */
  revealsHotspotId: z.string().min(1).optional(),
  /** Destructible prop overrides (SRD object AC/HP/damage threshold; defaults apply by kind). */
  destructible: z.boolean().optional(),
  armorClass: z.number().int().min(5).max(30).optional(),
  hitPoints: z.number().int().min(1).max(500).optional(),
  damageThreshold: z.number().int().min(0).max(100).optional(),
  immunities: z.array(z.string().min(1)).optional(),
  vulnerabilities: z.array(z.string().min(1)).optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
  blast: propBlastSchema.optional(),
  /** Optional barrel contents controlling what spills onto the floor when broken/burst (oil, powder, water, acid). */
  contents: barrelContentsSchema.optional(),
  /** Optional surface spill radius in feet when a barrel or brazier breaks open (defaults to 10 ft). */
  spillRadius: z.number().min(2.5).max(30).optional(),
  note: z.string().max(300).optional(),
})
export type PropDef = z.infer<typeof propDefSchema>

export const pocketItemDefSchema = z.object({
  // Repeated appearances of the same item share its first encounter’s theft record.
  sharedFrom: z.string().min(1).optional(),
  heldObject: z.enum(OBJECT_KINDS).optional(),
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
  /** Optional world-state gate controlling when this pocket is carried (e.g. unpaid scrollcase). */
  requires: worldConditionSchema.optional(),
  note: z.string().max(240).optional(),
})
export type PocketItemDef = z.infer<typeof pocketItemDefSchema>

/** All authored key item ids accepted by a lock or prop (`keyItemId` plus `keyItemIds`). */
export function keyIdsOf(def?: { keyItemId?: string; keyItemIds?: readonly string[] }): string[] {
  if (!def) return []
  const ids = [
    ...(def.keyItemId ? [def.keyItemId] : []),
    ...(def.keyItemIds ?? []),
  ]
  return ids.length > 1 ? [...new Set(ids)] : ids
}

export const hazardRuntimeStateSchema = z.object({
  locks: z.record(z.string(), lockStatusSchema).default({}),
  traps: z.record(z.string(), trapStatusSchema).default({}),
  secrets: z.record(z.string(), secretStatusSchema).default({}),
  stolen: z.array(z.string()).default([]),
  puzzles: z.record(z.string(), puzzleProgressSchema).optional(),
  props: z.record(z.string(), propStateSchema).optional(),
  surfaces: z.array(surfaceRegionSchema).optional(),
})
export type HazardRuntimeState = z.infer<typeof hazardRuntimeStateSchema>

export type EncounterHazards = {
  locks?: readonly LockDef[]
  traps?: readonly TrapDef[]
  secrets?: readonly SecretDef[]
  puzzles?: readonly PuzzleDef[]
  props?: readonly PropDef[]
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
  const puzzles =
    raw.puzzles && Object.keys(raw.puzzles).length
      ? Object.fromEntries(
          Object.entries(raw.puzzles).map(([k, v]) => [
            k,
            {
              status: v.status,
              attempts: v.attempts ?? 0,
              ...(v.successes !== undefined ? { successes: v.successes } : {}),
              ...(v.progress ? { progress: [...v.progress] } : {}),
              ...(v.hintRevealed ? { hintRevealed: true } : {}),
            },
          ])
        )
      : undefined
  const props =
    raw.props && Object.keys(raw.props).length
      ? Object.fromEntries(Object.entries(raw.props).map(([k, v]) => [k, { ...v }]))
      : undefined
  const surfaces =
    Array.isArray(raw.surfaces) && raw.surfaces.length
      ? raw.surfaces.map((s) => ({ ...s, shape: { ...s.shape } }))
      : undefined
  return {
    locks: raw.locks ? { ...raw.locks } : {},
    traps: raw.traps ? { ...raw.traps } : {},
    secrets: raw.secrets ? { ...raw.secrets } : {},
    stolen: Array.isArray(raw.stolen) ? [...raw.stolen] : [],
    ...(puzzles ? { puzzles } : {}),
    ...(props ? { props } : {}),
    ...(surfaces ? { surfaces } : {}),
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

export function puzzleProgressOf(state: Partial<HazardRuntimeState> | undefined, encounterId: string, puzzleId: string): PuzzleProgress {
  const stored = state?.puzzles?.[hazardKey(encounterId, puzzleId)]
  if (!stored) return { status: "unsolved", attempts: 0 }
  return {
    status: stored.status,
    attempts: stored.attempts ?? 0,
    ...(stored.successes !== undefined ? { successes: stored.successes } : {}),
    ...(stored.progress ? { progress: [...stored.progress] } : {}),
    ...(stored.hintRevealed ? { hintRevealed: true } : {}),
  }
}

export function puzzleStatusOf(state: Partial<HazardRuntimeState> | undefined, encounterId: string, puzzleId: string): PuzzleStatus {
  return puzzleProgressOf(state, encounterId, puzzleId).status
}

/**
 * Plain-English prompt lines for encounter puzzles (never leaks secret riddle answers or sequence solutions).
 */
export function puzzlePromptLines(
  encounterId: string,
  encounter: EncounterHazards | undefined,
  state: Partial<HazardRuntimeState> | undefined
): string[] {
  if (!encounter?.puzzles?.length) return []
  const lines: string[] = []
  for (const puzzle of encounter.puzzles) {
    const prog = puzzleProgressOf(state, encounterId, puzzle.id)
    if (prog.status === "solved") {
      lines.push(`- Puzzle "${puzzle.id}" (${puzzle.label}, ${puzzle.kind}): solved — ${puzzle.summary}`)
      continue
    }
    if (prog.status === "failed") {
      lines.push(
        `- Puzzle "${puzzle.id}" (${puzzle.label}, ${puzzle.kind}): failed (locked out)${puzzle.failureSummary ? ` — ${puzzle.failureSummary}` : ""}.`
      )
      continue
    }
    const attemptsNote = puzzle.maxAttempts ? `, ${prog.attempts}/${puzzle.maxAttempts} failed attempts` : prog.attempts > 0 ? `, ${prog.attempts} failed attempts` : ""
    const hintNote = prog.hintRevealed && puzzle.hint ? ` [Hint already uncovered: ${puzzle.hint}]` : puzzle.hint ? ` [Inspectable for a hint${puzzle.hintDc ? `: DC ${puzzle.hintDc} ${(puzzle.hintSkills ?? ["investigation", "arcana", "perception"]).join("/")}` : ""}]` : ""
    if (puzzle.kind === "riddle") {
      lines.push(`- Puzzle "${puzzle.id}" (${puzzle.label}, riddle): unsolved${attemptsNote}. Clue: "${puzzle.prompt}"${hintNote}`)
    } else if (puzzle.kind === "sequence") {
      const done = prog.progress?.length ?? 0
      const total = puzzle.solution?.length ?? puzzle.elements?.length ?? 0
      const progressNote = done > 0 ? `, progress: ${prog.progress!.join(" -> ")} (${done}/${total})` : ""
      lines.push(
        `- Puzzle "${puzzle.id}" (${puzzle.label}, sequence): unsolved${progressNote}${attemptsNote}. Elements: [${(puzzle.elements ?? []).join(", ")}]. Clue: "${puzzle.prompt}"${hintNote}`
      )
    } else if (puzzle.kind === "item-slot") {
      lines.push(`- Puzzle "${puzzle.id}" (${puzzle.label}, item-slot): unsolved${attemptsNote}. Clue: "${puzzle.prompt}"${hintNote}`)
    } else {
      const needed = puzzle.requiredSuccesses ?? 1
      const successes = prog.successes ?? 0
      const skills = (puzzle.skills ?? []).join("/")
      lines.push(
        `- Puzzle "${puzzle.id}" (${puzzle.label}, skill-challenge): unsolved (${successes}/${needed} successes${attemptsNote}). Check: DC ${puzzle.dc ?? 15} (${skills}). Clue: "${puzzle.prompt}"${hintNote}`
      )
    }
  }
  return lines
}

export function propStateOf(
  state: Partial<HazardRuntimeState> | undefined,
  encounterId: string,
  prop: Pick<PropDef, "id" | "kind" | "startsOpen" | "startsLocked" | "lockId" | "keyItemId" | "keyItemIds" | "hitPoints">
): { open: boolean; locked: boolean; looted: boolean; pulled: boolean; read: boolean; destroyed: boolean; hp?: number } {
  const stored = state?.props?.[hazardKey(encounterId, prop.id)]
  const destroyed = Boolean(stored?.destroyed)
  const linkedLock = prop.lockId ? state?.locks?.[hazardKey(encounterId, prop.lockId)] : undefined
  const defaultLocked = prop.startsLocked ?? Boolean(prop.lockId || prop.keyItemId || prop.keyItemIds?.length)
  const locked = destroyed
    ? false
    : linkedLock !== undefined
      ? linkedLock === "locked"
      : stored?.locked !== undefined
        ? stored.locked
        : defaultLocked
  const open = destroyed ? true : (stored?.open ?? Boolean(prop.startsOpen))
  const hp = destroyed ? 0 : (stored?.hp ?? prop.hitPoints)
  return {
    open,
    locked,
    looted: Boolean(stored?.looted),
    pulled: Boolean(stored?.pulled),
    read: Boolean(stored?.read),
    destroyed,
    ...(hp !== undefined ? { hp } : {}),
  }
}

export function propPromptLines(
  encounterId: string,
  encounter: EncounterHazards | undefined,
  state: Partial<HazardRuntimeState> | undefined
): string[] {
  if (!encounter?.props?.length) return []
  const lines: string[] = []
  for (const prop of encounter.props) {
    const st = propStateOf(state, encounterId, prop)
    const note = prop.note ? ` ${prop.note}` : ""
    if (prop.kind === "door") {
      const lockNote = prop.lockId ? ` [lock "${prop.lockId}"]` : ""
      const status = st.destroyed ? "smashed open" : `${st.open ? "open" : "closed"}, ${st.locked ? "locked" : "unlocked"}`
      lines.push(`- Door "${prop.id}" (${prop.label}): ${status}.${lockNote}${note}`)
    } else if (prop.kind === "chest") {
      const lockNote = prop.lockId ? ` [lock "${prop.lockId}"]` : ""
      const lootNote = prop.loot?.length ? (st.looted ? ", looted (empty)" : ", unlooted") : ""
      const status = st.destroyed ? "smashed open" : `${st.open ? "open" : "closed"}, ${st.locked ? "locked" : "unlocked"}`
      lines.push(`- Chest "${prop.id}" (${prop.label}): ${status}${lootNote}.${lockNote}${note}`)
    } else if (prop.kind === "lever") {
      lines.push(`- Lever "${prop.id}" (${prop.label}): ${st.destroyed ? "broken" : st.pulled ? "pulled" : "unpulled"}${prop.toggleable ? " (toggleable)" : ""}.${note}`)
    } else if (prop.kind === "barrel") {
      lines.push(`- Barrel "${prop.id}" (${prop.label}): ${st.destroyed ? "detonated" : "intact (flammable/explosive)"}.${note}`)
    } else if (prop.kind === "brazier") {
      lines.push(`- Brazier "${prop.id}" (${prop.label}): ${st.destroyed ? "dropped and extinguished" : "hanging and burning"}.${note}`)
    } else {
      const readDetail = st.read && prop.readText ? ` — "${prop.readText}"` : ""
      lines.push(`- Book "${prop.id}" (${prop.label}): ${st.destroyed ? "destroyed" : st.read ? "read" : "unread"}${readDetail}.${note}`)
    }
  }
  return lines
}

/**
 * Hotspot ids in `encounter` that have been uncovered via Passive Perception, active Search, Detect Magic, solved puzzles, or activated props,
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
  for (const puzzle of encounter.puzzles ?? []) {
    if (puzzle.hotspotId && puzzleStatusOf(state, encounterId, puzzle.id) === "solved") {
      revealed.add(puzzle.hotspotId)
    }
  }
  for (const prop of encounter.props ?? []) {
    if (!prop.revealsHotspotId) continue
    const st = propStateOf(state, encounterId, prop)
    if (st.open || st.pulled || st.read || st.destroyed) revealed.add(prop.revealsHotspotId)
  }
  return revealed
}
