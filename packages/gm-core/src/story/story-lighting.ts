import { metres } from "../sheet/space"
import type { AdventureClock } from "../sheet/time"
import type { SpellEffect } from "../sheet/turn-effect"
import { worldObjectsInEncounter, type WorldObject, type WorldObjectsState } from "../sheet/world-objects"

/**
 * Pure, browser-safe extraction of dynamic stage lighting inputs from story state:
 * - Elapsed adventure clock (`adventure.clock.seconds`)
 * - Active lit world light objects (`adventure.worldObjects`: lit torches, lanterns, candles,
 *   and object-targeted Light / Daylight / Continual Flame / Darkness spells)
 * - Active character-held light & darkness spell effects (`Light`, `Daylight`, `Darkness`,
 *   `Produce Flame`, `Flame Blade`, `Fire Shield`, `Faerie Fire`, `Shining Smite`, `Moonbeam`,
 *   `Dancing Lights`, plus lit magic items like `Sun Blade`, `Flame Tongue`, `Lantern of Revealing`,
 *   `Candle of Invocation`, `Gem of Brightness`, and Paladin `Holy Nimbus`)
 *
 * Reads only typed engine state (zero free-text patterns, zero @d20/srd imports).
 */

export type ExtractedLightKind = "torch" | "lantern" | "candle" | "light-spell" | "daylight" | "flame-spell" | "darkness"

export interface ExtractedLightSource {
  id: string
  kind: ExtractedLightKind
  /** Character id carrying or emitting this light (mapped to a Stage cast id by the viewer). */
  carrierId?: string
  /** Stage-space world coordinates [x, y_height, z] in metres when placed on the floor or without a cast target. */
  atMeters?: [number, number, number]
  brightMeters: number
  dimMeters: number
  sunlight?: boolean
  dimmed?: boolean
  spellLevel?: number
  /** Held hand prop kind ("torch" | "lantern") when this light is a carried mundane torch or lantern. */
  handProp?: "torch" | "lantern"
}

export interface ExtractedStoryLighting {
  clockSeconds: number
  sources: ExtractedLightSource[]
}

export interface LightingCharacterLike {
  id: string
  dead?: boolean
  fled?: boolean
  position?: { x: number; y: number; z?: number }
  spellEffects?: readonly SpellEffect[]
  sheet?: {
    items?: readonly { id: string; attuned?: boolean }[]
  }
}

type SpellLightProfile = {
  kind: ExtractedLightKind
  brightFt: number
  dimFt: number
  sunlight?: boolean
  defaultLevel: number
  /** True when the spell sits at `effect.at` when placed rather than following the caster. */
  placed?: boolean
}

const SPELL_LIGHT_PROFILES: Readonly<Record<string, SpellLightProfile>> = {
  daylight: { kind: "daylight", brightFt: 60, dimFt: 120, sunlight: true, defaultLevel: 3, placed: true },
  light: { kind: "light-spell", brightFt: 20, dimFt: 40, defaultLevel: 0 },
  darkness: { kind: "darkness", brightFt: 0, dimFt: 15, defaultLevel: 2, placed: true },
  "continual-flame": { kind: "flame-spell", brightFt: 20, dimFt: 40, defaultLevel: 2 },
  "produce-flame": { kind: "flame-spell", brightFt: 20, dimFt: 40, defaultLevel: 0 },
  "flame-blade": { kind: "flame-spell", brightFt: 10, dimFt: 20, defaultLevel: 2 },
  "fire-shield": { kind: "flame-spell", brightFt: 10, dimFt: 20, defaultLevel: 4 },
  "faerie-fire": { kind: "light-spell", brightFt: 0, dimFt: 10, defaultLevel: 1 },
  "shining-smite": { kind: "light-spell", brightFt: 5, dimFt: 5, defaultLevel: 2 },
  "dancing-lights": { kind: "light-spell", brightFt: 0, dimFt: 10, defaultLevel: 0, placed: true },
  moonbeam: { kind: "light-spell", brightFt: 0, dimFt: 5, defaultLevel: 2, placed: true },
  "starry-wisp": { kind: "light-spell", brightFt: 0, dimFt: 10, defaultLevel: 0 },
  "holy-nimbus": { kind: "daylight", brightFt: 30, dimFt: 60, sunlight: true, defaultLevel: 9 },
  "item:lantern-of-revealing:lit": { kind: "lantern", brightFt: 30, dimFt: 60, defaultLevel: 0 },
  "item:flame-tongue:ablaze": { kind: "flame-spell", brightFt: 40, dimFt: 80, defaultLevel: 0 },
  "item:candle-of-invocation:lit": { kind: "candle", brightFt: 30, dimFt: 60, defaultLevel: 0 },
  "item:gem-of-brightness:light": { kind: "light-spell", brightFt: 30, dimFt: 60, defaultLevel: 0 },
}

const FLOOR_LIGHT_HEIGHT_M = 0.45

function floorPointToStageMeters(at: { x: number; y: number; z?: number }): [number, number, number] {
  return [metres(at.x), metres(at.z ?? 0) + FLOOR_LIGHT_HEIGHT_M, metres(at.y)]
}

function classifyWorldLight(obj: WorldObject): { kind: ExtractedLightKind; handProp?: "torch" | "lantern" } {
  if (obj.light?.magicalDarkness || obj.sourceId === "darkness") return { kind: "darkness" }
  if (obj.sourceId === "daylight" || obj.light?.sunlight) return { kind: "daylight" }
  if (obj.sourceId === "light") return { kind: "light-spell" }
  if (obj.sourceId === "continual-flame") return { kind: "flame-spell" }
  if (obj.sourceId === "torch") return { kind: "torch", handProp: "torch" }
  if (obj.sourceId === "candle") return { kind: "candle" }
  if (obj.sourceId === "hooded-lantern" || obj.sourceId === "bullseye-lantern" || obj.sourceId === "lamp") {
    return { kind: "lantern", handProp: "lantern" }
  }
  return { kind: "torch" }
}

/**
 * Extracts active dynamic light sources and elapsed adventure clock seconds for the current encounter.
 */
export function extractStoryLighting(args: {
  clock?: AdventureClock
  worldObjects?: WorldObjectsState
  encounterId?: string
  characters?: readonly LightingCharacterLike[]
  /** Characters the scene is staged with a lit Hooded Lantern in hand. It goes out of the picture as they fall or leave. */
  lanterns?: readonly string[]
}): ExtractedStoryLighting {
  const clockSeconds = Math.max(0, args.clock?.seconds ?? 0)
  const sources: ExtractedLightSource[] = []
  const now = clockSeconds
  const characters = args.characters ?? []
  const byId = new Map(characters.map((c) => [c.id, c]))

  // Track object-targeted spell lights so we do not duplicate the same spell if also listed in character.spellEffects.
  const spellKeysFromObjects = new Set<string>()

  if (args.worldObjects?.objects.length && args.encounterId) {
    for (const obj of worldObjectsInEncounter(args.worldObjects, args.encounterId)) {
      if (obj.kind !== "light-object" || !obj.lit || !obj.light) continue
      if (obj.expiresAt !== undefined && obj.expiresAt <= now) continue
      if (obj.burnSecondsLeft !== undefined && obj.burnSecondsLeft <= 0) continue

      const covered = Boolean(obj.covered)
      const hoodedDim = obj.light.hoodedDim
      // Completely covered objects emit no light unless they are a Hooded Lantern with lowered hood.
      if (covered && !(hoodedDim && hoodedDim > 0)) continue

      // If carried by a character who fled or is no longer in the encounter, skip unless still present.
      const carrier = obj.carrierId ? byId.get(obj.carrierId) : undefined
      if (obj.carrierId && carrier?.fled) continue

      const { kind, handProp } = classifyWorldLight(obj)
      const brightFt = covered ? 0 : obj.light.bright
      const dimFt = covered ? (hoodedDim ?? 0) : obj.light.dim
      const atMeters = !obj.carrierId && obj.at ? floorPointToStageMeters(obj.at) : carrier?.position ? floorPointToStageMeters(carrier.position) : undefined

      if (obj.sourceId && obj.by) {
        spellKeysFromObjects.add(`${obj.sourceId}:${obj.by}`)
      }

      sources.push({
        id: obj.id,
        kind,
        ...(obj.carrierId ? { carrierId: obj.carrierId } : {}),
        ...(atMeters ? { atMeters } : {}),
        brightMeters: metres(brightFt),
        dimMeters: metres(Math.max(brightFt, dimFt)),
        ...(obj.light.sunlight ? { sunlight: true } : {}),
        ...(covered ? { dimmed: true } : {}),
        ...(obj.light.spellLevel !== undefined ? { spellLevel: obj.light.spellLevel } : {}),
        ...(obj.carrierId && handProp && !covered ? { handProp } : {}),
      })
    }
  }

  for (const character of characters) {
    if (character.fled) continue

    if (args.lanterns?.includes(character.id) && !character.dead && !sources.some((s) => s.carrierId === character.id && s.handProp)) {
      sources.push({
        id: `staged:lantern:${character.id}`,
        // Turned low, as several walk together: a full lantern each burns out the faces beside it.
        kind: "candle",
        carrierId: character.id,
        ...(character.position ? { atMeters: floorPointToStageMeters(character.position) } : {}),
        brightMeters: metres(10),
        dimMeters: metres(20),
        handProp: "lantern",
      })
    }

    for (const effect of character.spellEffects ?? []) {
      if (effect.expiresAtSeconds !== undefined && effect.expiresAtSeconds <= now) continue
      const profile = SPELL_LIGHT_PROFILES[effect.spell]
      if (!profile) continue

      // Caster-centered area spells (`daylight`, `light`, `darkness`, `dancing-lights`, `moonbeam`) are recorded on the caster (`effect.by === character.id`).
      // Target-centered glow spells (`faerie-fire`, `shining-smite`, `starry-wisp`) glow on the target (`character.id`).
      const targetCentered = effect.spell === "faerie-fire" || effect.spell === "shining-smite" || effect.spell === "starry-wisp"
      if (!targetCentered && effect.by !== character.id) continue

      if (spellKeysFromObjects.has(`${effect.spell}:${effect.by}`)) continue

      const at = profile.placed && effect.at ? floorPointToStageMeters(effect.at) : undefined
      const fallbackAt = !at && character.position ? floorPointToStageMeters(character.position) : undefined

      sources.push({
        id: `spell:${effect.spell}:${character.id}`,
        kind: profile.kind,
        ...(!at ? { carrierId: character.id } : {}),
        ...(at ? { atMeters: at } : fallbackAt ? { atMeters: fallbackAt } : {}),
        brightMeters: metres(profile.brightFt),
        dimMeters: metres(Math.max(profile.brightFt, profile.dimFt)),
        ...(profile.sunlight ? { sunlight: true } : {}),
        spellLevel: effect.amount ?? profile.defaultLevel,
      })
    }

    // Attuned Sun Blade sheds 15-ft Bright / 30-ft Dim sunlight unless explicitly toggled off.
    const hasSunBlade = character.sheet?.items?.some((it) => it.id === "sun-blade" && it.attuned)
    const sunBladeOff = character.spellEffects?.some((e) => e.spell === "item:sun-blade:off")
    if (hasSunBlade && !sunBladeOff && !character.dead) {
      sources.push({
        id: `item:sun-blade:${character.id}`,
        kind: "daylight",
        carrierId: character.id,
        ...(character.position ? { atMeters: floorPointToStageMeters(character.position) } : {}),
        brightMeters: metres(15),
        dimMeters: metres(30),
        sunlight: true,
        spellLevel: 3,
      })
    }
  }

  return { clockSeconds, sources }
}
