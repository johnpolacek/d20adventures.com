import { spellById } from "@d20/srd/spells"
import { z } from "zod"
import { blockOf } from "./blocks"
import type { Check, Roller } from "./check"
import type { ConditionEntry } from "./condition-entry"
import type { ModeSource, SenseRequirement } from "./conditions"
import { deriveSheet } from "./derive"
import { darknessBlocked, floorAreas, fogBlocked, inFloorArea, lightlyObscuredByArea } from "./floor-areas"
import { classSunlightAuras } from "./late-rules"
import { shapeOf } from "./shape"
import { between, type Point, type Standing, sizeOf, spaceOf } from "./space"
import { heldRule, spellRule } from "./spell-rules"
import type { SpellEffect } from "./turn-effect"
import type { WorldObject, WorldObjectsState } from "./world-objects"

/**
 * Sight, light, darkness and obscurement, by SRD 5.2.1 (Exploration: Obscured Areas, Light, Special Senses; Rules
 * Glossary: Blinded, Blindsight, Darkness, Darkvision, Invisible, Truesight; Warlock: Devil's Sight, One with Shadows,
 * Witch Sight; Spells: Darkness, Darkvision, Daylight, Light, See Invisibility).
 *
 * Pure rules module: reads only typed encounter lighting, active spell effects on present characters, derived hero
 * sheets, and SRD stat blocks. Never inspects free text.
 */

/** Authored ambient encounter lighting. Omitted encounters default to "bright". */
export const lightings = ["sunlight", "bright", "dim", "dark"] as const
export type Lighting = (typeof lightings)[number]
export const lightingSchema = z.enum(lightings)

export const DEFAULT_LIGHTING: Lighting = "bright"

/** Effective light at a specific spot, adding magical Darkness on top of ambient lighting. */
export type SpotLight = Lighting | "magical-dark"

/** How obscured a spot or target appears to a specific viewer. */
export type Obscurement = "clear" | "lightly" | "heavily"

/** All vision/sight senses a creature currently possesses, in feet (or boolean for See Invisibility). */
export type CreatureSenses = {
  darkvision: number
  blindsight: number
  truesight: number
  devilsSight: number
  seeInvisibility: boolean
}

/** What the sight engine reads of a creature in a scene. */
export type SightCreature = Roller &
  Standing & {
    id?: string
    name?: string
    conditions?: readonly ConditionEntry[]
    spellEffects?: readonly SpellEffect[]
    equipment?: readonly { name: string; description?: string }[]
  }

/** Context for lighting-aware rules checks. */
export type SightContext = {
  lighting?: Lighting
  present?: readonly SightCreature[]
  worldObjects?: WorldObjectsState
}

const INVOCATIONS = "warlock-eldritch-invocations"
const DEVILS_SIGHT_RANGE = 120
const DARKVISION_SPELL_RANGE = 150
const TRUE_SEEING_RANGE = 120
const LIGHT_PACK_IDS = new Set(["torch", "hooded-lantern", "lantern-hooded", "bullseye-lantern", "lantern-bullseye", "lamp", "candle"])

const hasConditionId = (character: { conditions?: readonly ConditionEntry[] }, id: "blinded" | "invisible"): boolean => !!character.conditions?.some((entry) => entry.id === id)

/** Every sight-relevant sense a creature currently has: sheet/stat block senses, Wild Shape, Devil's Sight, and active spells. */
export function sensesOf(character: SightCreature): CreatureSenses {
  let darkvision = 0
  let blindsight = 0
  let truesight = 0
  let devilsSight = 0
  let seeInvisibility = false

  if (character.sheet) {
    const derived = deriveSheet(character.sheet)
    for (const sense of derived.senses) {
      if (sense.type === "darkvision") darkvision = Math.max(darkvision, sense.range)
      else if (sense.type === "blindsight") blindsight = Math.max(blindsight, sense.range)
      else if (sense.type === "truesight") truesight = Math.max(truesight, sense.range)
    }
    if (derived.classFeatures.includes(INVOCATIONS) && character.sheet.featurePicks?.[INVOCATIONS]?.some((pick) => pick.option === "devils-sight")) {
      devilsSight = Math.max(devilsSight, DEVILS_SIGHT_RANGE)
    }
    const shape = shapeOf(character)
    if (shape?.senses) {
      darkvision = Math.max(darkvision, shape.senses.darkvision ?? 0)
      blindsight = Math.max(blindsight, shape.senses.blindsight ?? 0)
      truesight = Math.max(truesight, shape.senses.truesight ?? 0)
    }
  } else if (character.type === "npc") {
    const block = blockOf(character)
    if (block?.senses) {
      darkvision = Math.max(darkvision, block.senses.darkvision ?? 0)
      blindsight = Math.max(blindsight, block.senses.blindsight ?? 0)
      truesight = Math.max(truesight, block.senses.truesight ?? 0)
    }
    if (block?.traits?.some((trait) => trait.name === "Devil's Sight" || trait.name === "Devil’s Sight")) {
      devilsSight = Math.max(devilsSight, DEVILS_SIGHT_RANGE)
    }
  }

  for (const effect of character.spellEffects ?? []) {
    if (effect.spell === "darkvision") darkvision = Math.max(darkvision, DARKVISION_SPELL_RANGE)
    else if (effect.spell === "see-invisibility") seeInvisibility = true
    else if (effect.spell === "true-seeing") truesight = Math.max(truesight, TRUE_SEEING_RANGE)
  }

  return { darkvision, blindsight, truesight, devilsSight, seeInvisibility }
}

/** Whether a sense with `range` feet reaches from `viewer` to `target` (a creature or a point). In floorless scenes (no positions), returns true whenever `range > 0`. */
export function senseReaches(viewer: SightCreature, target: SightCreature | Point, range: number): boolean {
  if (range <= 0) return false
  if (!viewer.position) return true
  if ("x" in target) return between(viewer.position, target) <= range + 0.5
  if (!target.position) return true
  return between(viewer.position, target.position) - spaceOf(sizeOf(viewer)) / 2 - spaceOf(sizeOf(target)) / 2 + 5 <= range + 0.5
}

/** Whether `viewer`'s Blindsight reaches `target` (ignoring physical sight, Blinded, Darkness, fog, and Invisible). */
export const blindsightReaches = (viewer: SightCreature, target: SightCreature | Point): boolean => senseReaches(viewer, target, sensesOf(viewer).blindsight)

// Unplaced magical fog/darkness/light effects in floorless scenes (or effects without `at`).
function unplacedEffects(present: readonly SightCreature[]) {
  let fog = false
  let darkLevel = -1
  let brightLevel = -1
  let sunlight = false
  for (const character of present) {
    for (const effect of character.spellEffects ?? []) {
      if (effect.by !== character.id) continue
      const spell = spellById.get(effect.spell)
      const stays = spellRule(effect.spell)?.stays
      if (!spell || !stays) continue
      const level = effect.amount ?? spell.level
      if (stays.obscures === true || stays.obscures === "fog") fog = true
      if (stays.obscures === "magical-darkness") darkLevel = Math.max(darkLevel, level)
      if (stays.light) {
        brightLevel = Math.max(brightLevel, level)
        if (stays.light.sunlight) sunlight = true
      }
    }
  }
  for (const aura of classSunlightAuras(present)) {
    brightLevel = Math.max(brightLevel, 9)
    sunlight = true
    void aura
  }
  return { fog, darkLevel, brightLevel, sunlight }
}

/** Whether `viewer` can see into the Ethereal Plane (See Invisibility or Truesight, SRD 5.2.1 pp. 160, 189). */
export function canSeeEthereal(viewer: SightCreature): boolean {
  const senses = sensesOf(viewer)
  return senses.seeInvisibility || senses.truesight > 0
}

/** Magic item light/obscurement effects tracked on characters in item-spend.ts. */
function itemLightAurasOf(character: SightCreature): Array<{ bright: number; dim: number; sunlight?: boolean; revealsInvisible?: boolean; fog?: boolean; fogRadius?: number }> {
  const out: Array<{ bright: number; dim: number; sunlight?: boolean; revealsInvisible?: boolean; fog?: boolean; fogRadius?: number }> = []
  for (const effect of character.spellEffects ?? []) {
    if (effect.spell === "item:lantern-of-revealing:lit") {
      out.push({ bright: 30, dim: 60, revealsInvisible: true })
    } else if (effect.spell === "item:flame-tongue:ablaze") {
      out.push({ bright: 40, dim: 80 })
    } else if (effect.spell === "item:candle-of-invocation:lit") {
      out.push({ bright: 30, dim: 60 })
    } else if (effect.spell === "item:eversmoking-bottle:open") {
      out.push({ bright: 0, dim: 0, fog: true, fogRadius: 60 })
    }
  }
  const hasSunBlade = character.sheet?.items?.some((it) => it.id === "sun-blade" && it.attuned)
  const sunBladeOff = character.spellEffects?.some((e) => e.spell === "item:sun-blade:off")
  if (hasSunBlade && !sunBladeOff) {
    out.push({ bright: 15, dim: 30, sunlight: true })
  }
  return out
}

/** Resolve world position of a tracked WorldObject (carrier's position if carried, else its floor `at`). */
function worldObjectPosition(obj: WorldObject, present: readonly SightCreature[]): Point | undefined {
  if (obj.carrierId) {
    return present.find((c) => c.id === obj.carrierId)?.position
  }
  return obj.at
}

/** Check whether `point` falls inside a directional light cone (e.g. Bullseye Lantern 60-ft Cone). */
function inLightCone(origin: Point, point: Point, maxRange: number, facingDeg: number | undefined): boolean {
  const dist = between(origin, point)
  if (dist > maxRange + 1e-6) return false
  if (dist < 1e-6 || facingDeg === undefined) return true
  const angle = (Math.atan2(point.y - origin.y, point.x - origin.x) * 180) / Math.PI
  let diff = ((angle - facingDeg + 540) % 360) - 180
  if (diff < 0) diff = -diff
  // SRD 5.2.1 Cone width equals distance from origin → half-angle ≈ atan(0.5) ≈ 26.57° (53° cone; use 30° half-angle tolerance).
  return diff <= 30
}

/**
 * Effective light at a point (or for the scene when no point/floor is present), combining ambient encounter lighting
 * with active magical light (`Daylight`, `Light`), magical Darkness (`Darkness`), mundane light gear, object-targeted
 * light/darkness spells (`worldObjects`), and light-shedding magic items.
 */
export function lightAt(
  point: Point | undefined,
  present: readonly SightCreature[] = [],
  lighting: Lighting = DEFAULT_LIGHTING,
  worldObjects?: WorldObjectsState
): SpotLight {
  let darkLevel = -1
  let brightLevel = -1
  let dimLevel = -1
  let sunlight = false

  if (point) {
    for (const area of floorAreas(present)) {
      if (area.rules.light) {
        const d = between(area.at, point)
        if (d <= area.rules.light.bright + 1e-6) {
          brightLevel = Math.max(brightLevel, area.slot)
          if (area.rules.light.sunlight) sunlight = true
        } else if (d <= area.rules.light.dim + 1e-6) {
          dimLevel = Math.max(dimLevel, area.slot)
        }
      }
      if (area.rules.obscures === "magical-darkness" && inFloorArea(area, point)) {
        darkLevel = Math.max(darkLevel, area.slot)
      }
    }
    for (const character of present) {
      if (!character.position) continue
      for (const effect of character.spellEffects ?? []) {
        const light = heldRule(effect.spell)?.light
        if (!light) continue
        const level = effect.amount ?? spellById.get(effect.spell)?.level ?? 0
        const d = between(character.position, point)
        if (light.bright > 0 && d <= light.bright + 1e-6) {
          brightLevel = Math.max(brightLevel, level)
          if (light.sunlight) sunlight = true
        } else if (light.dim > 0 && d <= light.dim + 1e-6) {
          dimLevel = Math.max(dimLevel, level)
        }
      }
      for (const itemAura of itemLightAurasOf(character)) {
        const d = between(character.position, point)
        if (itemAura.bright > 0 && d <= itemAura.bright + 1e-6) {
          brightLevel = Math.max(brightLevel, itemAura.sunlight ? 3 : 0)
          if (itemAura.sunlight) sunlight = true
        } else if (itemAura.dim > 0 && d <= itemAura.dim + 1e-6) {
          dimLevel = Math.max(dimLevel, 0)
        }
      }
    }
    for (const obj of worldObjects?.objects ?? []) {
      if (obj.kind !== "light-object" || !obj.lit || !obj.light) continue
      const origin = worldObjectPosition(obj, present)
      if (!origin) continue
      const d = between(origin, point)
      if (obj.covered) {
        // Completely covered object blocks Light/Darkness/Daylight; Hooded Lantern lowers to 5 ft Dim Light.
        if (obj.light.hoodedDim && obj.light.hoodedDim > 0 && d <= obj.light.hoodedDim + 1e-6) {
          dimLevel = Math.max(dimLevel, -0.5)
        }
        continue
      }
      if (obj.light.magicalDarkness) {
        if (d <= obj.light.dim + 1e-6) {
          darkLevel = Math.max(darkLevel, obj.light.spellLevel ?? 2)
        }
        continue
      }
      const inBright = obj.light.cone ? inLightCone(origin, point, obj.light.bright, obj.light.facingDeg) : d <= obj.light.bright + 1e-6
      const inDim = obj.light.cone ? inLightCone(origin, point, obj.light.dim, obj.light.facingDeg) : d <= obj.light.dim + 1e-6
      // Mundane light uses level -0.5 so even level-2 magical Darkness beats it, while magical light uses its spell level.
      const lvl = obj.light.spellLevel !== undefined ? obj.light.spellLevel : -0.5
      if (obj.light.bright > 0 && inBright) {
        brightLevel = Math.max(brightLevel, lvl)
        if (obj.light.sunlight) sunlight = true
      } else if (obj.light.dim > 0 && inDim) {
        dimLevel = Math.max(dimLevel, lvl)
      }
    }
    for (const aura of classSunlightAuras(present)) {
      if (!aura.at) continue
      const d = between(aura.at, point)
      if (d <= aura.bright + 1e-6) {
        brightLevel = Math.max(brightLevel, 9)
        sunlight = true
      } else if (d <= aura.dim + 1e-6) {
        dimLevel = Math.max(dimLevel, 9)
      }
    }
  } else if (present.length || worldObjects?.objects.length) {
    const unplaced = unplacedEffects(present)
    darkLevel = unplaced.darkLevel
    brightLevel = unplaced.brightLevel
    sunlight = unplaced.sunlight
    for (const character of present) {
      for (const itemAura of itemLightAurasOf(character)) {
        if (itemAura.bright > 0) {
          brightLevel = Math.max(brightLevel, itemAura.sunlight ? 3 : 0)
          if (itemAura.sunlight) sunlight = true
        }
      }
    }
    for (const obj of worldObjects?.objects ?? []) {
      if (obj.kind !== "light-object" || !obj.lit || !obj.light) continue
      if (obj.covered) {
        if (obj.light.hoodedDim) dimLevel = Math.max(dimLevel, -0.5)
        continue
      }
      if (obj.light.magicalDarkness) {
        darkLevel = Math.max(darkLevel, obj.light.spellLevel ?? 2)
      } else {
        const lvl = obj.light.spellLevel !== undefined ? obj.light.spellLevel : -0.5
        if (obj.light.bright > 0) {
          brightLevel = Math.max(brightLevel, lvl)
          if (obj.light.sunlight) sunlight = true
        } else if (obj.light.dim > 0) {
          dimLevel = Math.max(dimLevel, lvl)
        }
      }
    }
  }

  // Magical Darkness beats nonmagical light (-0.5) and equal-or-lower magical light; higher-level magical light (Daylight 3 > Darkness 2) beats it.
  if (darkLevel >= 0 && darkLevel >= brightLevel) return "magical-dark"
  if (sunlight) return "sunlight"
  if (brightLevel > -1) return lighting === "sunlight" ? "sunlight" : "bright"
  if (dimLevel > -1) return lighting === "dark" ? "dim" : lighting
  return lighting
}

/** Whether a creature is currently in direct sunlight (ambient "sunlight" or inside Daylight's bright sphere, not covered by magical Darkness). */
export const inSunlight = (character: SightCreature, present: readonly SightCreature[] = [], lighting: Lighting = DEFAULT_LIGHTING): boolean =>
  lightAt(character.position, present.length ? present : [character], lighting) === "sunlight"

/** Whether a creature is currently in Dim Light or Darkness (nonmagical or magical), e.g. for Warlock's One with Shadows. */
export function inDimOrDark(character: SightCreature, present: readonly SightCreature[] = [], lighting: Lighting = DEFAULT_LIGHTING): boolean {
  const spot = lightAt(character.position, present.length ? present : [character], lighting)
  return spot === "dim" || spot === "dark" || spot === "magical-dark"
}

/**
 * How obscured `target` (a creature or point) is to `viewer` from lighting, Darkness, and physical obscurement (fog),
 * taking `viewer`'s senses into account. Does not read Blinded or Invisible conditions.
 */
export function obscurementBetween(
  viewer: SightCreature,
  target: SightCreature | Point,
  present: readonly SightCreature[] = [],
  lighting: Lighting = DEFAULT_LIGHTING,
  worldObjects?: WorldObjectsState
): Obscurement {
  const senses = sensesOf(viewer)
  if (senseReaches(viewer, target, senses.blindsight)) return "clear"

  const targetPoint = "x" in target ? target : target.position
  const areas = floorAreas(present)

  // Physical obscurement (Fog Cloud, Stinking Cloud, Sleet Storm, Cloudkill, Wall of Fire/Thorns, Eversmoking Bottle): only Blindsight pierces.
  const eversmokingFog = present.some((c) =>
    itemLightAurasOf(c).some((a) => a.fog && (!targetPoint || !c.position || between(c.position, targetPoint) <= (a.fogRadius ?? 60) + 1e-6))
  )
  if (eversmokingFog) return "heavily"
  if (viewer.position && targetPoint) {
    if (fogBlocked(areas, viewer.position, targetPoint)) return "heavily"
  } else if (present.length && unplacedEffects(present).fog) {
    return "heavily"
  }

  // Magical Darkness along the sight line or at either endpoint: pierced by Truesight or Devil's Sight, NOT Darkvision.
  const inMagicalDark =
    viewer.position && targetPoint
      ? darknessBlocked(areas, viewer.position, targetPoint) && lightAt(targetPoint, present, lighting, worldObjects) !== "sunlight"
      : lightAt(undefined, present, lighting, worldObjects) === "magical-dark"
  if (inMagicalDark) {
    if (senseReaches(viewer, target, senses.truesight) || senseReaches(viewer, target, senses.devilsSight)) return "clear"
    return "heavily"
  }

  const spot = lightAt(targetPoint, present, lighting, worldObjects)
  const lightArea = viewer.position && targetPoint ? lightlyObscuredByArea(areas, viewer.position, targetPoint) : false
  if (spot === "sunlight" || spot === "bright") return lightArea ? "lightly" : "clear"
  if (spot === "dim") {
    if (senseReaches(viewer, target, senses.truesight) || senseReaches(viewer, target, senses.devilsSight) || senseReaches(viewer, target, senses.darkvision)) return "clear"
    return "lightly"
  }
  if (spot === "dark") {
    if (senseReaches(viewer, target, senses.truesight) || senseReaches(viewer, target, senses.devilsSight)) return "clear"
    if (senseReaches(viewer, target, senses.darkvision)) return "lightly"
    return "heavily"
  }
  // spot === "magical-dark"
  if (senseReaches(viewer, target, senses.truesight) || senseReaches(viewer, target, senses.devilsSight)) return "clear"
  return "heavily"
}

/**
 * How obscured `viewer`'s own surroundings are for sight-based checks and Passive Perception (looking around where
 * they stand).
 */
export function obscurementAround(
  viewer: SightCreature,
  present: readonly SightCreature[] = [],
  lighting: Lighting = DEFAULT_LIGHTING,
  worldObjects?: WorldObjectsState
): Obscurement {
  const everyone = present.length ? present : [viewer]
  const senses = sensesOf(viewer)
  if (senses.blindsight > 0) return "clear"
  const areas = floorAreas(everyone)
  if (everyone.some((c) => itemLightAurasOf(c).some((a) => a.fog && (!viewer.position || !c.position || between(c.position, viewer.position) <= (a.fogRadius ?? 60) + 1e-6)))) {
    return "heavily"
  }
  if (viewer.position && areas.some((area) => (area.rules.obscures === true || area.rules.obscures === "fog") && inFloorArea(area, viewer.position as Point))) return "heavily"
  if (!viewer.position && unplacedEffects(everyone).fog) return "heavily"
  const spot = lightAt(viewer.position, everyone, lighting, worldObjects)
  if (spot === "magical-dark") return senses.truesight > 0 || senses.devilsSight > 0 ? "clear" : "heavily"
  if (spot === "dark") {
    if (senses.truesight > 0 || senses.devilsSight > 0) return "clear"
    return senses.darkvision > 0 ? "lightly" : "heavily"
  }
  if (spot === "dim") {
    return senses.truesight > 0 || senses.devilsSight > 0 || senses.darkvision > 0 ? "clear" : "lightly"
  }
  if (viewer.position && areas.some((area) => area.rules.obscures === "lightly" && inFloorArea(area, viewer.position as Point))) return "lightly"
  return "clear"
}

/**
 * Whether `viewer` sees through the environment (lighting, nonmagical/magical Darkness, fog) to `other`.
 * Conditions (Blinded, Invisible) are checked separately in `canSee` and `conditions.ts`.
 */
export function seesThrough(
  viewer: SightCreature,
  other: SightCreature | Point,
  present: readonly SightCreature[] = [],
  lighting: Lighting = DEFAULT_LIGHTING,
  worldObjects?: WorldObjectsState
): boolean {
  return obscurementBetween(viewer, other, present, lighting, worldObjects) !== "heavily"
}

/**
 * Whether `viewer` can see an Invisible `target`: Blindsight within range (even if Blinded or in fog/darkness), or
 * See Invisibility / Truesight / Lantern of Revealing bright light within range when not Blinded and not blocked by fog or unpierced Darkness.
 */
export function seesInvisible(
  viewer: SightCreature,
  target: SightCreature,
  present: readonly SightCreature[] = [],
  lighting: Lighting = DEFAULT_LIGHTING,
  worldObjects?: WorldObjectsState
): boolean {
  const senses = sensesOf(viewer)
  if (senseReaches(viewer, target, senses.blindsight)) return true
  if (hasConditionId(viewer, "blinded")) return false
  if (!seesThrough(viewer, target, present, lighting, worldObjects)) return false
  if ((target.spellEffects ?? []).some((effect) => !!heldRule(effect.spell)?.revealsInvisible)) return true
  if (viewer.id && (target.spellEffects ?? []).some((effect) => effect.by === viewer.id && !!heldRule(effect.spell)?.revealsInvisibleToCaster)) return true
  // Lantern of Revealing sheds 30-ft Bright Light that reveals Invisible creatures and objects (SRD 5.2.1 p. 228).
  const revealedByLantern = present.some((holder) =>
    itemLightAurasOf(holder).some(
      (a) => a.revealsInvisible && (!target.position || !holder.position || between(holder.position, target.position) <= a.bright + 1e-6)
    )
  )
  if (revealedByLantern) return true
  return senses.seeInvisibility || senseReaches(viewer, target, senses.truesight)
}

/**
 * Full sight check: whether `viewer` can currently see `other`, accounting for Blinded, Invisible, Blindsight,
 * Truesight, See Invisibility, Devil's Sight, Darkvision, Darkness, Dim Light, fog, and world light objects.
 */
export function canSee(
  viewer: SightCreature,
  other: SightCreature,
  present: readonly SightCreature[] = [],
  lighting: Lighting = DEFAULT_LIGHTING,
  worldObjects?: WorldObjectsState
): boolean {
  if (blindsightReaches(viewer, other)) return true
  if (hasConditionId(viewer, "blinded")) return false
  if (!seesThrough(viewer, other, present, lighting, worldObjects)) return false
  if (hasConditionId(other, "invisible")) return seesInvisible(viewer, other, present, lighting, worldObjects)
  return true
}

/**
 * Advantage and Disadvantage that lighting, Darkness, and fog put on an attack roll as Unseen Target / Unseen Attacker.
 * Skips duplicating modes already accounted for by Blinded or Invisible conditions on either combatant.
 */
export function obscuredModes(
  attacker: SightCreature,
  target: SightCreature,
  present: readonly SightCreature[] | undefined,
  lighting: Lighting = DEFAULT_LIGHTING
): ModeSource[] {
  const everyone = present?.length ? present : [attacker, target]
  const attackerBlinded = hasConditionId(attacker, "blinded") && !blindsightReaches(attacker, target)
  const targetBlinded = hasConditionId(target, "blinded") && !blindsightReaches(target, attacker)
  const targetHiddenFromAttacker = hasConditionId(target, "invisible") && !seesInvisible(attacker, target, everyone, lighting)
  const attackerHiddenFromTarget = hasConditionId(attacker, "invisible") && !seesInvisible(target, attacker, everyone, lighting)

  const modes: ModeSource[] = []
  if (!attackerBlinded && !targetHiddenFromAttacker && !seesThrough(attacker, target, everyone, lighting)) {
    modes.push({ mode: "disadvantage", from: `${target.name ?? "Target"} Unseen` })
  }
  if (!targetBlinded && !attackerHiddenFromTarget && !seesThrough(target, attacker, everyone, lighting)) {
    modes.push({ mode: "advantage", from: `${attacker.name ?? "Attacker"} Unseen` })
  }
  return modes
}

/**
 * Why a sight-only ability check automatically fails due to lighting or heavy obscurement (Darkness, Magical Darkness,
 * Heavily Obscured), or undefined when the viewer can see at least dimly. Saving throws never fail this way.
 */
export function sightFailedBy(
  character: SightCreature,
  check: Check,
  requires: SenseRequirement | undefined,
  present: readonly SightCreature[] = [],
  lighting: Lighting = DEFAULT_LIGHTING,
  worldObjects?: WorldObjectsState
): string | undefined {
  if (requires !== "sight" || check.kind === "save") return undefined
  const everyone = present.length ? present : [character]
  if (obscurementAround(character, everyone, lighting, worldObjects) !== "heavily") return undefined
  const spot = lightAt(character.position, everyone, lighting, worldObjects)
  if (spot === "magical-dark") return "Magical Darkness"
  if (spot === "dark") return "Darkness"
  return "Heavily Obscured"
}

/**
 * Disadvantage that Lightly Obscured lighting (Dim Light for normal vision, or nonmagical Darkness for Darkvision) puts
 * on sight-based Wisdom (Perception) checks (and Passive Perception when `requires` is "sight").
 */
export function sightCheckModes(
  character: SightCreature,
  check: Check,
  requires: SenseRequirement | undefined,
  present: readonly SightCreature[] = [],
  lighting: Lighting = DEFAULT_LIGHTING,
  worldObjects?: WorldObjectsState
): ModeSource[] {
  if (check.kind !== "skill" || check.skill !== "perception" || requires !== "sight") return []
  const everyone = present.length ? present : [character]
  const level = obscurementAround(character, everyone, lighting, worldObjects)
  if (level === "lightly") return [{ mode: "disadvantage", from: "Dim Light" }]
  if (level === "heavily") return [{ mode: "disadvantage", from: lightAt(character.position, everyone, lighting, worldObjects) === "magical-dark" ? "Magical Darkness" : "Darkness" }]
  return []
}

/** A creature's senses in plain words for GM prompts: "Darkvision 60 ft., Devil's Sight 120 ft., See Invisibility". */
export function senseWords(character: SightCreature): string {
  const s = sensesOf(character)
  const parts: string[] = []
  if (s.blindsight > 0) parts.push(`Blindsight ${s.blindsight} ft.`)
  if (s.truesight > 0) parts.push(`Truesight ${s.truesight} ft.`)
  if (s.devilsSight > 0) parts.push(`Devil's Sight ${s.devilsSight} ft.`)
  if (s.darkvision > 0) parts.push(`Darkvision ${s.darkvision} ft.`)
  if (s.seeInvisibility) parts.push("See Invisibility")
  return parts.join(", ")
}

function carriedLightGear(character: SightCreature): string[] {
  const names = new Set<string>()
  for (const item of character.sheet?.pack ?? []) {
    if (LIGHT_PACK_IDS.has(item.id) && (item.count ?? 1) > 0) names.add(item.id.replaceAll("-", " "))
  }
  for (const item of character.equipment ?? []) {
    const low = item.name.toLowerCase()
    if (low.includes("torch") || low.includes("lantern") || low.includes("lamp") || low.includes("candle")) names.add(item.name)
  }
  return [...names]
}

/**
 * The scene's current lighting, active light/darkness spells, and carried light gear, in plain words for GM prompts
 * alongside `standingWords`.
 */
export function lightingWords(lighting: Lighting | undefined, characters: readonly SightCreature[] = []): string | undefined {
  const ambient = lighting ?? DEFAULT_LIGHTING
  const ambientLine =
    ambient === "sunlight"
      ? "Scene lighting: Direct sunlight (Bright Light; creatures with Sunlight Sensitivity have Disadvantage on attack rolls and ability checks)."
      : ambient === "dim"
        ? "Scene lighting: Dim Light (Lightly Obscured — normal vision has Disadvantage on sight-based Wisdom (Perception) checks and -5 Passive Perception; Darkvision sees Dim Light as Bright Light)."
        : ambient === "dark"
          ? "Scene lighting: Darkness (Heavily Obscured — creatures without Darkvision, Devil's Sight, Blindsight, or Truesight cannot see without a light source; Darkvision sees nonmagical Darkness as Dim Light)."
          : "Scene lighting: Bright Light."

  const activeMagic: string[] = []
  for (const character of characters) {
    const who = character.name ?? character.id ?? "Someone"
    for (const effect of character.spellEffects ?? []) {
      if (effect.spell === "darkness" && effect.by === character.id) {
        activeMagic.push(`${who}'s Darkness (15-ft-radius magical Darkness — blocks Darkvision)`)
      } else if (effect.spell === "daylight" && effect.by === character.id) {
        activeMagic.push(`${who}'s Daylight (60-ft-radius bright sunlight, +60-ft Dim Light)`)
      } else if (effect.spell === "light" && effect.by === character.id) {
        activeMagic.push(`${who}'s Light (20-ft-radius Bright Light, +20-ft Dim Light)`)
      } else if (effect.spell === "darkvision") {
        activeMagic.push(`${who} has Darkvision (150 ft.)`)
      } else if (effect.spell === "see-invisibility") {
        activeMagic.push(`${who} has See Invisibility`)
      }
    }
  }

  const lightGear = characters
    .filter((c) => c.type === "pc")
    .flatMap((c) => {
      const gear = carriedLightGear(c)
      return gear.length ? [`${c.name ?? c.id}: ${gear.join(", ")}`] : []
    })

  // Only add carried light gear when lighting isn't bright/sunlight or when light/darkness magic is active.
  const lines = [
    ambientLine,
    activeMagic.length ? `Active light & sight magic: ${activeMagic.join("; ")}.` : undefined,
    (ambient === "dim" || ambient === "dark" || activeMagic.length > 0) && lightGear.length ? `Carried light gear (must be lit/held to shed light): ${lightGear.join("; ")}.` : undefined,
  ].filter(Boolean)

  return lines.join("\n")
}
