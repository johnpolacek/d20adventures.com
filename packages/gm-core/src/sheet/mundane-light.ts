import { SECONDS_PER_HOUR } from "./time"
import {
  emptyWorldObjects,
  findWorldObject,
  setWorldObjectCovered,
  upsertWorldObject,
  type ObjectLightAura,
  type WorldObject,
  type WorldObjectsState,
} from "./world-objects"

/**
 * SRD 5.2.1 Mundane Light Sources (pp. 96-99) and Object-Targeted Light/Darkness Spells (pp. 119, 122, 144).
 *
 * Pure engine helpers that create, extinguish, cover/uncover, drop, and pick up tracked light objects
 * persisted in `AdventureRecord.worldObjects` and consumed by `sight.ts` (`lightAt` / `seesInvisible`).
 */

export type MundaneLightKind = "torch" | "candle" | "lamp" | "hooded-lantern" | "bullseye-lantern"

export type MundaneLightProfile = {
  id: MundaneLightKind
  name: string
  burnSeconds: number
  needsOil?: true
  aura: ObjectLightAura
}

export const MUNDANE_LIGHT_PROFILES: Readonly<Record<MundaneLightKind, MundaneLightProfile>> = {
  torch: {
    id: "torch",
    name: "Torch",
    burnSeconds: 1 * SECONDS_PER_HOUR,
    aura: { bright: 20, dim: 40 },
  },
  candle: {
    id: "candle",
    name: "Candle",
    burnSeconds: 1 * SECONDS_PER_HOUR,
    aura: { bright: 5, dim: 10 },
  },
  lamp: {
    id: "lamp",
    name: "Lamp",
    burnSeconds: 6 * SECONDS_PER_HOUR,
    needsOil: true,
    aura: { bright: 15, dim: 45 },
  },
  "hooded-lantern": {
    id: "hooded-lantern",
    name: "Hooded Lantern",
    burnSeconds: 6 * SECONDS_PER_HOUR,
    needsOil: true,
    aura: { bright: 30, dim: 60, hoodedDim: 5 },
  },
  "bullseye-lantern": {
    id: "bullseye-lantern",
    name: "Bullseye Lantern",
    burnSeconds: 6 * SECONDS_PER_HOUR,
    needsOil: true,
    aura: { bright: 60, dim: 120, cone: 60 },
  },
}

const ALIAS_TO_KIND: Readonly<Record<string, MundaneLightKind>> = {
  torch: "torch",
  candle: "candle",
  lamp: "lamp",
  "hooded-lantern": "hooded-lantern",
  "lantern-hooded": "hooded-lantern",
  "bullseye-lantern": "bullseye-lantern",
  "lantern-bullseye": "bullseye-lantern",
}

export const resolveMundaneLightKind = (equipmentId: string): MundaneLightKind | undefined => ALIAS_TO_KIND[equipmentId]

/** Light a mundane light source (carried by `actorId` or placed on the floor at `at`). */
export function lightMundaneSource(args: {
  state: WorldObjectsState | undefined
  encounterId: string
  actorId: string
  equipmentId: string
  objectId?: string
  at?: { x: number; y: number; z?: number }
  facingDeg?: number
}): { state: WorldObjectsState; object?: WorldObject; fact: string } {
  const kind = resolveMundaneLightKind(args.equipmentId)
  if (!kind) {
    return { state: args.state ?? emptyWorldObjects(), fact: `${args.equipmentId} is not a mundane light source.` }
  }
  const profile = MUNDANE_LIGHT_PROFILES[kind]
  const id = args.objectId ?? `light:${args.actorId}:${kind}`
  const existing = findWorldObject(args.state, id)
  const burnSecondsLeft =
    existing && existing.burnSecondsLeft !== undefined && existing.burnSecondsLeft > 0
      ? existing.burnSecondsLeft
      : profile.burnSeconds
  const obj: WorldObject = {
    id,
    encounterId: args.encounterId,
    kind: "light-object",
    name: profile.name,
    ...(args.at ? { at: args.at } : { carrierId: args.actorId }),
    by: args.actorId,
    sourceId: kind,
    lit: true,
    covered: false,
    burnSecondsLeft,
    light: {
      ...profile.aura,
      ...(args.facingDeg !== undefined ? { facingDeg: args.facingDeg } : {}),
    },
  }
  return {
    state: upsertWorldObject(args.state, obj),
    object: obj,
    fact: `Lit ${profile.name} (${profile.aura.bright} ft Bright Light, ${profile.aura.dim - profile.aura.bright} ft Dim Light beyond; ${Math.round(burnSecondsLeft / 60)} min fuel remaining).`,
  }
}

/** Extinguish a lit mundane light source, preserving remaining Oil fuel duration (SRD 5.2.1 p. 99). */
export function extinguishMundaneSource(
  state: WorldObjectsState | undefined,
  objectId: string
): { state: WorldObjectsState; fact: string } {
  const existing = findWorldObject(state, objectId)
  if (!existing) return { state: state ?? emptyWorldObjects(), fact: `Light source ${objectId} not found.` }
  const next = upsertWorldObject(state, { ...existing, lit: false })
  return { state: next, fact: `${existing.name} is extinguished.` }
}

/** Lower or raise the hood of a Hooded Lantern (Bonus Action, SRD 5.2.1 p. 98: lowers to 5-ft Dim Light). */
export function setLanternHood(
  state: WorldObjectsState | undefined,
  objectId: string,
  lowered: boolean
): { state: WorldObjectsState; fact: string } {
  const res = setWorldObjectCovered(state, objectId, lowered)
  return { state: res.state, fact: res.fact ?? `No lantern found (${objectId}).` }
}

/** Drop a carried light object onto the floor at `at`, keeping it lit/active where it lands. */
export function dropLightObject(
  state: WorldObjectsState | undefined,
  objectId: string,
  at: { x: number; y: number; z?: number }
): { state: WorldObjectsState; fact: string } {
  const existing = findWorldObject(state, objectId)
  if (!existing) return { state: state ?? emptyWorldObjects(), fact: `Light object ${objectId} not found.` }
  const { carrierId: _c, ...rest } = existing
  return {
    state: upsertWorldObject(state, { ...rest, at }),
    fact: `${existing.name} is dropped on the ground at (${Math.round(at.x)}, ${Math.round(at.y)}).`,
  }
}

/** Pick up a floor light object onto `actorId`. */
export function pickupLightObject(
  state: WorldObjectsState | undefined,
  objectId: string,
  actorId: string
): { state: WorldObjectsState; fact: string } {
  const existing = findWorldObject(state, objectId)
  if (!existing) return { state: state ?? emptyWorldObjects(), fact: `Light object ${objectId} not found.` }
  const { at: _a, ...rest } = existing
  return {
    state: upsertWorldObject(state, { ...rest, carrierId: actorId }),
    fact: `${existing.name} is picked up.`,
  }
}

export type ObjectLightSpellId = "light" | "darkness" | "daylight" | "continual-flame"

const OBJECT_LIGHT_SPELLS: Readonly<Record<ObjectLightSpellId, { durationSec?: number; aura: ObjectLightAura; defaultLevel: number }>> = {
  light: { durationSec: 1 * SECONDS_PER_HOUR, defaultLevel: 0, aura: { bright: 20, dim: 40, spellLevel: 0 } },
  darkness: { durationSec: 10 * 60, defaultLevel: 2, aura: { bright: 0, dim: 15, magicalDarkness: true, spellLevel: 2 } },
  daylight: { durationSec: 1 * SECONDS_PER_HOUR, defaultLevel: 3, aura: { bright: 60, dim: 120, sunlight: true, spellLevel: 3 } },
  "continual-flame": { defaultLevel: 2, aura: { bright: 20, dim: 40, spellLevel: 2 } },
}

/**
 * Cast `Light`, `Darkness`, `Daylight`, or `Continual Flame` onto a carried or floor object (SRD 5.2.1 pp. 119, 122, 144).
 * Casting `Light` again replaces the caster's previous `Light` object. Covering the object with an opaque bowl/cloak suppresses it.
 */
export function castObjectLightSpell(args: {
  state: WorldObjectsState | undefined
  encounterId: string
  casterId: string
  spellId: ObjectLightSpellId
  objectName: string
  objectId?: string
  carrierId?: string
  at?: { x: number; y: number; z?: number }
  spellLevel?: number
  nowSeconds?: number
}): { state: WorldObjectsState; object: WorldObject; fact: string } {
  const spec = OBJECT_LIGHT_SPELLS[args.spellId]
  let state = args.state ?? emptyWorldObjects()
  // SRD 5.2.1 p. 144: Light ends if you cast it again.
  if (args.spellId === "light") {
    state = { objects: state.objects.filter((o) => !(o.sourceId === "light" && o.by === args.casterId)) }
  }
  const id = args.objectId ?? `spell-light:${args.spellId}:${args.casterId}:${args.objectName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
  const level = args.spellLevel ?? spec.defaultLevel
  const now = args.nowSeconds ?? 0
  const obj: WorldObject = {
    id,
    encounterId: args.encounterId,
    kind: "light-object",
    name: `${args.objectName} (${args.spellId})`,
    ...(args.carrierId ? { carrierId: args.carrierId } : args.at ? { at: args.at } : { carrierId: args.casterId }),
    by: args.casterId,
    sourceId: args.spellId,
    lit: true,
    covered: false,
    ...(spec.durationSec !== undefined ? { expiresAt: now + spec.durationSec } : {}),
    light: { ...spec.aura, spellLevel: level },
  }
  return {
    state: upsertWorldObject(state, obj),
    object: obj,
    fact: `${args.spellId} illuminates ${args.objectName}${args.carrierId ? "" : " on the ground"}.`,
  }
}
