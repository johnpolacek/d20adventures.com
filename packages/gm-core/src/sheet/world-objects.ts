import { z } from "zod"

/**
 * Persistent interactive world objects, containers, deployed structures, floor wards, and summoned utility tokens.
 *
 * Pure, Convex-safe module (zero @d20/srd imports). Supports SRD 5.2.1 mechanics:
 * - Arcane Lock (p. 110): cannot be unlocked by any nonmagical means; designated openers + password within 5 ft (1 min); Knock suppresses 10 min.
 * - Lit mundane light gear & object-targeted Light / Darkness / Daylight / Continual Flame with opaque covering/uncovering (pp. 96-99, 119, 122, 144).
 * - Extradimensional containers (Bag of Holding, Portable Hole, Handy Haversack, Efficient Quiver) + Astral Rift rule (pp. 212, 219, 224, 234).
 * - Deployed structures (Instant Fortress 20x20x30 2-floor adamantine tower, Folding Boat, Passwall passage, pp. 151, 223, 227).
 * - Floor wards (Alarm, Glyph of Warding, Hallow, Guards and Wards, Private Sanctum, Magic Mouth, Programmed Illusion).
 * - Utility tokens & illusions (Mage Hand, Unseen Servant, Floating Disk, Arcane Eye, Clairvoyance, Minor/Silent/Major Illusion).
 * - Permanent adhesive bonds (Sovereign Glue / Universal Solvent, pp. 244, 250).
 */

export const worldObjectKindSchema = z.enum([
  "lock",
  "light-object",
  "container",
  "structure",
  "ward",
  "token",
  "illusion",
  "portal",
  "adhesive",
])
export type WorldObjectKind = z.infer<typeof worldObjectKindSchema>

export const point3Schema = z.object({
  x: z.number(),
  y: z.number(),
  z: z.number().optional(),
})

export const objectLightAuraSchema = z.object({
  bright: z.number().min(0),
  dim: z.number().min(0),
  cone: z.number().positive().optional(),
  /** Facing angle in degrees for directional cones (e.g. Bullseye Lantern). */
  facingDeg: z.number().optional(),
  sunlight: z.boolean().optional(),
  magicalDarkness: z.boolean().optional(),
  spellLevel: z.number().int().min(0).max(9).optional(),
  revealsInvisible: z.boolean().optional(),
  /** Reduced Dim Light radius when hooded (Hooded Lantern lowers to 5 ft Dim Light). */
  hoodedDim: z.number().min(0).optional(),
})
export type ObjectLightAura = z.infer<typeof objectLightAuraSchema>

export const arcaneLockDataSchema = z.object({
  designatedIds: z.array(z.string()),
  password: z.string().min(1).max(80).optional(),
  suppressedUntil: z.number().int().min(0).optional(),
  immuneToKnock: z.boolean().optional(),
})
export type ArcaneLockData = z.infer<typeof arcaneLockDataSchema>

export const containerEntrySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  weightLb: z.number().min(0),
  count: z.number().int().min(1),
})
export type ContainerEntry = z.infer<typeof containerEntrySchema>

export const containerDataSchema = z.object({
  itemId: z.string().min(1),
  maxWeightLb: z.number().min(0),
  carriedWeightLb: z.number().min(0),
  contentsWeightLb: z.number().min(0),
  extradimensional: z.boolean(),
  contents: z.array(containerEntrySchema),
})
export type ContainerData = z.infer<typeof containerDataSchema>

export const structureDataSchema = z.object({
  form: z.string().min(1).max(60),
  widthFt: z.number().positive(),
  depthFt: z.number().positive(),
  heightFt: z.number().positive(),
  floors: z.number().int().min(1).max(10).optional(),
  ac: z.number().int().min(1).max(30).optional(),
  hp: z.number().int().min(0).optional(),
  maxHp: z.number().int().min(1).optional(),
  doorOpen: z.boolean().optional(),
})
export type StructureData = z.infer<typeof structureDataSchema>

export const wardDataSchema = z.object({
  radiusFt: z.number().min(0),
  mode: z.string().min(1).max(60).optional(),
  storedSpellId: z.string().min(1).max(80).optional(),
  storedSpellLevel: z.number().int().min(0).max(9).optional(),
  saveDc: z.number().int().min(1).max(30).optional(),
  damageDice: z.string().min(1).max(30).optional(),
  damageType: z.string().min(1).max(30).optional(),
  designatedIds: z.array(z.string()).optional(),
  excludedCreatureTypes: z.array(z.string()).optional(),
  secondaryEffect: z.string().min(1).max(60).optional(),
  triggered: z.boolean().optional(),
  message: z.string().max(300).optional(),
})
export type WardData = z.infer<typeof wardDataSchema>

export const tokenDataSchema = z.object({
  maxCarryLb: z.number().min(0).optional(),
  maxRangeFt: z.number().min(0).optional(),
  ac: z.number().int().min(1).max(30).optional(),
  hp: z.number().int().min(0).optional(),
  invisible: z.boolean().optional(),
  studyDc: z.number().int().min(1).max(30).optional(),
  revealedTo: z.array(z.string()).optional(),
  sensorMode: z.enum(["seeing", "hearing"]).optional(),
  darkvisionFt: z.number().int().min(0).optional(),
  permanent: z.boolean().optional(),
})
export type TokenData = z.infer<typeof tokenDataSchema>

export const worldObjectSchema = z.object({
  id: z.string().min(1).max(120),
  encounterId: z.string().min(1).max(120),
  kind: worldObjectKindSchema,
  name: z.string().min(1).max(120),
  at: point3Schema.optional(),
  carrierId: z.string().min(1).max(120).optional(),
  by: z.string().min(1).max(120).optional(),
  sourceId: z.string().min(1).max(80).optional(),
  expiresAt: z.number().int().min(0).optional(),
  burnSecondsLeft: z.number().int().min(0).optional(),
  lit: z.boolean().optional(),
  covered: z.boolean().optional(),
  light: objectLightAuraSchema.optional(),
  arcaneLock: arcaneLockDataSchema.optional(),
  container: containerDataSchema.optional(),
  structure: structureDataSchema.optional(),
  ward: wardDataSchema.optional(),
  token: tokenDataSchema.optional(),
  gluedTo: z.string().min(1).max(120).optional(),
  note: z.string().max(400).optional(),
})
export type WorldObject = z.infer<typeof worldObjectSchema>

export const worldObjectsStateSchema = z.object({
  objects: z.array(worldObjectSchema),
})
export type WorldObjectsState = z.infer<typeof worldObjectsStateSchema>

export const emptyWorldObjects = (): WorldObjectsState => ({ objects: [] })

/** Extradimensional items that trigger an Astral Plane rift when placed inside one another (SRD 5.2.1 pp. 212, 224, 234). */
export const EXTRADIMENSIONAL_ITEM_IDS = new Set(["bag-of-holding", "handy-haversack", "portable-hole"])

export function upsertWorldObject(state: WorldObjectsState | undefined, obj: WorldObject): WorldObjectsState {
  const list = state?.objects ?? []
  const idx = list.findIndex((o) => o.id === obj.id)
  if (idx === -1) return { objects: [...list, obj] }
  const next = [...list]
  next[idx] = obj
  return { objects: next }
}

export function removeWorldObject(state: WorldObjectsState | undefined, id: string): WorldObjectsState {
  if (!state?.objects.length) return emptyWorldObjects()
  return { objects: state.objects.filter((o) => o.id !== id) }
}

export function findWorldObject(state: WorldObjectsState | undefined, id: string): WorldObject | undefined {
  return state?.objects.find((o) => o.id === id)
}

export function worldObjectsInEncounter(state: WorldObjectsState | undefined, encounterId: string): WorldObject[] {
  return (state?.objects ?? []).filter((o) => o.encounterId === encounterId || o.carrierId !== undefined)
}

/** Cover or uncover an object (suppresses or restores object-targeted Light/Darkness/Daylight or lowers/raises a Hooded Lantern). */
export function setWorldObjectCovered(
  state: WorldObjectsState | undefined,
  objectId: string,
  covered: boolean
): { state: WorldObjectsState; fact?: string } {
  const obj = findWorldObject(state, objectId)
  if (!obj) return { state: state ?? emptyWorldObjects() }
  const next = upsertWorldObject(state, { ...obj, covered })
  const verb = obj.light?.hoodedDim !== undefined ? (covered ? "lowers the hood on" : "raises the hood on") : covered ? "covers" : "uncovers"
  return { state: next, fact: `${obj.name} is now ${covered ? "covered" : "uncovered"} (${verb} ${obj.name}).` }
}

/** Tick burn durations and expirations when elapsed adventure time advances. */
export function advanceWorldObjectsTime(
  state: WorldObjectsState | undefined,
  deltaSeconds: number,
  nowSeconds: number
): { state: WorldObjectsState; facts: string[] } {
  if (!state?.objects.length) return { state: emptyWorldObjects(), facts: [] }
  const delta = Math.max(0, Math.floor(deltaSeconds))
  const facts: string[] = []
  const kept: WorldObject[] = []
  for (const obj of state.objects) {
    if (obj.expiresAt !== undefined && obj.expiresAt <= nowSeconds) {
      facts.push(`${obj.name} expires and fades away.`)
      continue
    }
    if (obj.lit && obj.burnSecondsLeft !== undefined && delta > 0) {
      const rem = Math.max(0, obj.burnSecondsLeft - delta)
      if (rem === 0) {
        facts.push(`${obj.name} burns out.`)
        kept.push({ ...obj, lit: false, burnSecondsLeft: 0 })
        continue
      }
      kept.push({ ...obj, burnSecondsLeft: rem })
      continue
    }
    kept.push(obj)
  }
  return { state: { objects: kept }, facts }
}

/**
 * SRD 5.2.1 p. 110 Arcane Lock check:
 * "This lock can't be unlocked by any nonmagical means. You and any creatures you designate when you cast
 * the spell can open and close the object despite the lock. You can also set a password that, when spoken
 * within 5 feet of the object, unlocks it for 1 minute."
 */
export function checkArcaneLockAccess(
  obj: WorldObject,
  actorId: string,
  opts: { password?: string; within5Ft?: boolean; nowSeconds?: number } = {}
): { allowed: boolean; suppressedFor1Min?: boolean; reason: string } {
  const lock = obj.arcaneLock
  if (!lock) return { allowed: true, reason: `${obj.name} has no Arcane Lock.` }
  const now = opts.nowSeconds ?? 0
  if (lock.suppressedUntil !== undefined && now < lock.suppressedUntil) {
    return { allowed: true, reason: `${obj.name}'s Arcane Lock is currently suppressed.` }
  }
  if (obj.by === actorId || lock.designatedIds.includes(actorId)) {
    return { allowed: true, reason: `${obj.name} opens for a designated creature.` }
  }
  if (lock.password && opts.password && opts.password.trim().toLowerCase() === lock.password.trim().toLowerCase()) {
    if (opts.within5Ft === false) {
      return { allowed: false, reason: `You must be within 5 feet of ${obj.name} to speak the Arcane Lock password.` }
    }
    return { allowed: true, suppressedFor1Min: true, reason: `Speaking the password unlocks ${obj.name} for 1 minute.` }
  }
  return {
    allowed: false,
    reason: `${obj.name} is sealed by Arcane Lock and cannot be unlocked by any nonmagical means.`,
  }
}

/** Suppress an Arcane Lock (60s for password, 600s for Knock) unless immune to Knock (Instant Fortress door). */
export function suppressArcaneLock(
  state: WorldObjectsState | undefined,
  objectId: string,
  durationSeconds: number,
  nowSeconds: number,
  byKnock = false
): { state: WorldObjectsState; suppressed: boolean; fact: string } {
  const obj = findWorldObject(state, objectId)
  if (!obj?.arcaneLock) {
    return { state: state ?? emptyWorldObjects(), suppressed: false, fact: `No Arcane Lock found on ${objectId}.` }
  }
  if (byKnock && obj.arcaneLock.immuneToKnock) {
    return { state: state ?? emptyWorldObjects(), suppressed: false, fact: `${obj.name} is immune to Knock.` }
  }
  const updated: WorldObject = {
    ...obj,
    arcaneLock: { ...obj.arcaneLock, suppressedUntil: nowSeconds + durationSeconds },
  }
  return {
    state: upsertWorldObject(state, updated),
    suppressed: true,
    fact: `${obj.name}'s Arcane Lock is suppressed for ${Math.round(durationSeconds / 60)} minute(s).`,
  }
}

/**
 * Place an item into an extradimensional container (Bag of Holding, Handy Haversack, Portable Hole, Efficient Quiver).
 * Enforces weight capacity and triggers the SRD 5.2.1 Astral Rift if an extradimensional item is placed inside another.
 */
export function storeInWorldContainer(
  state: WorldObjectsState | undefined,
  containerId: string,
  entry: ContainerEntry
): { state: WorldObjectsState; ok: boolean; astralRift?: true; fact: string } {
  const obj = findWorldObject(state, containerId)
  if (!obj?.container) {
    return { state: state ?? emptyWorldObjects(), ok: false, fact: `Container ${containerId} not found.` }
  }
  if (obj.container.extradimensional && EXTRADIMENSIONAL_ITEM_IDS.has(entry.id)) {
    const nextState = removeWorldObject(state, containerId)
    return {
      state: nextState,
      ok: false,
      astralRift: true,
      fact: `Placing ${entry.name} inside ${obj.name} destroys both items and opens a 10-foot-radius gate to the Astral Plane!`,
    }
  }
  const addedWeight = entry.weightLb * entry.count
  if (obj.container.contentsWeightLb + addedWeight > obj.container.maxWeightLb) {
    return {
      state: state ?? emptyWorldObjects(),
      ok: false,
      fact: `${obj.name} cannot hold ${entry.name} (${addedWeight} lb exceeds ${obj.container.maxWeightLb} lb capacity).`,
    }
  }
  const existing = obj.container.contents.find((c) => c.id === entry.id && c.name === entry.name)
  const contents = existing
    ? obj.container.contents.map((c) => (c === existing ? { ...c, count: c.count + entry.count } : c))
    : [...obj.container.contents, entry]
  const updated: WorldObject = {
    ...obj,
    container: {
      ...obj.container,
      contentsWeightLb: obj.container.contentsWeightLb + addedWeight,
      contents,
    },
  }
  return {
    state: upsertWorldObject(state, updated),
    ok: true,
    fact: `Stored ${entry.count > 1 ? `${entry.count}x ` : ""}${entry.name} in ${obj.name} (${updated.container!.contentsWeightLb}/${updated.container!.maxWeightLb} lb).`,
  }
}

export function removeFromWorldContainer(
  state: WorldObjectsState | undefined,
  containerId: string,
  entryId: string,
  count = 1
): { state: WorldObjectsState; removed?: ContainerEntry; fact: string } {
  const obj = findWorldObject(state, containerId)
  if (!obj?.container) return { state: state ?? emptyWorldObjects(), fact: `Container ${containerId} not found.` }
  const found = obj.container.contents.find((c) => c.id === entryId)
  if (!found) return { state: state ?? emptyWorldObjects(), fact: `${entryId} is not inside ${obj.name}.` }
  const take = Math.min(found.count, Math.max(1, Math.floor(count)))
  const contents = obj.container.contents
    .map((c) => (c.id === entryId ? { ...c, count: c.count - take } : c))
    .filter((c) => c.count > 0)
  const nextWeight = Math.max(0, obj.container.contentsWeightLb - found.weightLb * take)
  const updated: WorldObject = {
    ...obj,
    container: { ...obj.container, contentsWeightLb: nextWeight, contents },
  }
  return {
    state: upsertWorldObject(state, updated),
    removed: { ...found, count: take },
    fact: `Retrieved ${take > 1 ? `${take}x ` : ""}${found.name} from ${obj.name}.`,
  }
}

/** Check whether a mover triggers any active floor wards (Alarm, Glyph of Warding, Programmed Illusion, Magic Mouth) or Hallow exclusion. */
export function checkFloorWardTriggers(
  state: WorldObjectsState | undefined,
  encounterId: string,
  mover: { id: string; name: string; position: { x: number; y: number; z?: number }; creatureType?: string }
): {
  triggeredWards: WorldObject[]
  blockedByHallow: WorldObject[]
} {
  const triggeredWards: WorldObject[] = []
  const blockedByHallow: WorldObject[] = []
  for (const obj of state?.objects ?? []) {
    if (obj.encounterId !== encounterId || obj.kind !== "ward" || !obj.ward || !obj.at) continue
    if (obj.ward.triggered) continue
    const dx = mover.position.x - obj.at.x
    const dy = mover.position.y - obj.at.y
    const dz = (mover.position.z ?? 0) - (obj.at.z ?? 0)
    const dist = Math.hypot(dx, dy, dz)
    if (dist > obj.ward.radiusFt + 0.5) continue
    if (obj.by === mover.id || obj.ward.designatedIds?.includes(mover.id)) continue
    if (obj.sourceId === "hallow" && mover.creatureType && obj.ward.excludedCreatureTypes?.includes(mover.creatureType.toLowerCase())) {
      blockedByHallow.push(obj)
      continue
    }
    if (obj.sourceId === "alarm" || obj.sourceId === "glyph-of-warding" || obj.sourceId === "magic-mouth" || obj.sourceId === "programmed-illusion") {
      triggeredWards.push(obj)
    }
  }
  return { triggeredWards, blockedByHallow }
}

/** Concise GM-prompt summary of active world objects in an encounter. */
export function worldObjectsPromptLines(state: WorldObjectsState | undefined, encounterId: string, nowSeconds = 0): string[] {
  const lines: string[] = []
  for (const obj of worldObjectsInEncounter(state, encounterId)) {
    const loc = obj.carrierId ? `carried by ${obj.carrierId}` : obj.at ? `at (${Math.round(obj.at.x)}, ${Math.round(obj.at.y)}${obj.at.z ? `, z=${Math.round(obj.at.z)}` : ""})` : "in scene"
    if (obj.kind === "light-object") {
      const status = !obj.lit ? "unlit" : obj.covered ? (obj.light?.hoodedDim ? `hooded (${obj.light.hoodedDim}ft dim)` : "covered") : `lit (${obj.light?.bright ?? 0}ft bright / ${obj.light?.dim ?? 0}ft dim)`
      lines.push(`- ${obj.name} (${loc}): ${status}.`)
    } else if (obj.kind === "lock" && obj.arcaneLock) {
      const sup = obj.arcaneLock.suppressedUntil !== undefined && nowSeconds < obj.arcaneLock.suppressedUntil
      lines.push(`- ${obj.name} (${loc}): Arcane Lock (${sup ? "temporarily suppressed" : "cannot be unlocked nonmagically"}).`)
    } else if (obj.kind === "structure" && obj.structure) {
      lines.push(`- ${obj.name} (${loc}): ${obj.structure.form} (${obj.structure.widthFt}x${obj.structure.depthFt}x${obj.structure.heightFt} ft${obj.structure.hp !== undefined ? `, HP ${obj.structure.hp}/${obj.structure.maxHp}` : ""}).`)
    } else if (obj.kind === "ward" && obj.ward) {
      lines.push(`- ${obj.name} (${loc}): ${obj.ward.radiusFt}-ft ward${obj.ward.mode ? ` (${obj.ward.mode})` : ""}.`)
    } else if (obj.kind === "token" || obj.kind === "illusion") {
      lines.push(`- ${obj.name} (${loc})${obj.token?.studyDc ? ` [Study Investigation DC ${obj.token.studyDc}]` : ""}${obj.note ? `: ${obj.note}` : "."}`)
    } else if (obj.kind === "container" && obj.container) {
      lines.push(`- ${obj.name} (${loc}): ${obj.container.contentsWeightLb}/${obj.container.maxWeightLb} lb stored.`)
    } else if (obj.kind === "portal" || obj.kind === "adhesive") {
      lines.push(`- ${obj.name} (${loc})${obj.note ? `: ${obj.note}` : "."}`)
    }
  }
  return lines
}
