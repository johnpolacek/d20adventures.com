import type { Size } from "@d20/srd"
import { equipmentById } from "@d20/srd/equipment"
import { deriveSheet } from "./derive"
import { speciesById } from "./house-species"
import { packEntryCount } from "./party-pack"
import type { Sheet } from "./sheet"
import { carryingCapacitySizeBonus } from "./species-traits"
import type { SpellEffect } from "./turn-effect"
import type { WorldObjectsState } from "./world-objects"

/**
 * SRD 5.2.1 Carrying Capacity and Push/Drag/Lift (p. 12, p. 178).
 *
 * Carry:
 *   Tiny: STR × 7.5 lb
 *   Small / Medium: STR × 15 lb
 *   Large: STR × 30 lb
 *   Huge: STR × 60 lb
 *   Gargantuan: STR × 120 lb
 *
 * Drag / Lift / Push: 2 × Carry.
 * While dragging, lifting, or pushing weight exceeding Carrying Capacity (up to Drag/Lift/Push),
 * Speed can be no more than 5 feet.
 *
 * Extradimensional containers (Bag of Holding 5 lb, Handy Haversack 5 lb, Efficient Quiver 2 lb,
 * Portable Hole 0 lb) contribute only their fixed external weight; stored items are exempt.
 */

const SIZE_ORDER: readonly Size[] = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"]

const CARRY_MULTIPLIER: Record<Size, number> = {
  Tiny: 7.5,
  Small: 15,
  Medium: 15,
  Large: 30,
  Huge: 60,
  Gargantuan: 120,
}

/** Fixed external weights (lb) for SRD 5.2.1 extradimensional containers. */
export const EXTRADIMENSIONAL_FIXED_WEIGHT_LB: Readonly<Record<string, number>> = {
  "bag-of-holding": 5,
  "handy-haversack": 5,
  "efficient-quiver": 2,
  "portable-hole": 0,
}

export type CarryingSummary = {
  carriedLb: number
  capacityLb: number
  pushDragLiftLb: number
  effectiveSize: Size
  overCapacity: boolean
  overMax: boolean
  /** 5 ft when dragging/carrying above Carrying Capacity up to Push/Drag/Lift; 0 when over Push/Drag/Lift; undefined otherwise. */
  speedCapFt?: number
}

/** Normalize SRD size strings ("medium" or "Medium") to canonical Title Case `Size`. */
function normalizeSize(size: string | undefined): Size {
  if (!size) return "Medium"
  const lower = size.toLowerCase()
  return SIZE_ORDER.find((s) => s.toLowerCase() === lower) ?? "Medium"
}

/** Shift a creature's size for carrying capacity (Powerful Build, Enlarge/Reduce). */
export function effectiveCarrySize(baseSize: Size | string | undefined, sizeDelta: number): Size {
  const idx = SIZE_ORDER.indexOf(normalizeSize(baseSize))
  const clamped = Math.max(0, Math.min(SIZE_ORDER.length - 1, idx + sizeDelta))
  return SIZE_ORDER[clamped]
}

/** Carrying capacity and Push/Drag/Lift maximums (in lb) for a Strength score and effective size. */
export function carryingLimits(strengthScore: number, effectiveSize: Size): { capacityLb: number; pushDragLiftLb: number } {
  const str = Math.max(1, strengthScore)
  const mult = CARRY_MULTIPLIER[effectiveSize]
  const capacityLb = Math.floor(str * mult)
  return { capacityLb, pushDragLiftLb: capacityLb * 2 }
}

/** Weight of coins (SRD standard: 50 coins = 1 lb, counted in minimal GP/SP/CP denominations). */
export function coinWeightLb(copper: number | undefined): number {
  if (!copper || copper <= 0) return 0
  const gp = Math.floor(copper / 100)
  const rem = copper % 100
  const sp = Math.floor(rem / 10)
  const cp = rem % 10
  return Math.round(((gp + sp + cp) / 50) * 100) / 100
}

function equipmentWeight(id: string, fallback = 0): number {
  const entry = equipmentById.get(id)
  return entry && "weight" in entry && typeof entry.weight === "number" ? entry.weight : fallback
}

/** Total weight (lb) carried by a hero sheet (equipped armor/shield/weapons, pack gear, coins, magic items). */
export function carriedWeightLb(sheet: Sheet, extraWeightLb = 0): number {
  let total = 0
  if (sheet.armor) {
    total += equipmentWeight(sheet.armor)
  }
  if (sheet.shield) {
    total += equipmentWeight("shield", 6)
  }
  const countedWeapons = new Set<string>()
  for (const weaponId of sheet.weapons ?? []) {
    total += equipmentWeight(weaponId)
    countedWeapons.add(weaponId)
  }
  for (const entry of sheet.pack ?? []) {
    if ((entry.kind ?? "equipment") === "equipment") {
      const w = equipmentWeight(entry.id)
      total += w * packEntryCount(entry)
    } else if (entry.kind === "poison") {
      total += 0.25 * packEntryCount(entry)
    }
  }
  for (const item of sheet.items ?? []) {
    if (item.id in EXTRADIMENSIONAL_FIXED_WEIGHT_LB) {
      total += EXTRADIMENSIONAL_FIXED_WEIGHT_LB[item.id] * (item.count ?? 1)
    } else if (item.base && item.base !== sheet.armor && !countedWeapons.has(item.base) && !(sheet.shield && item.base === "shield")) {
      total += equipmentWeight(item.base) * (item.count ?? 1)
    }
  }
  total += coinWeightLb(sheet.copper)
  total += Math.max(0, extraWeightLb)
  return Math.round(total * 100) / 100
}

/**
 * Full SRD 5.2.1 carrying-capacity evaluation for a character, factoring in species traits
 * (Powerful Build / `carryingCapacitySizeBonus`), active *Enlarge/Reduce*, and optional dragged load.
 */
export function carryingSummaryOf(
  character: { id?: string; sheet?: Sheet; spellEffects?: readonly SpellEffect[] },
  opts: { extraWeightLb?: number; worldObjects?: WorldObjectsState } = {}
): CarryingSummary | undefined {
  if (!character.sheet) return undefined
  const derived = deriveSheet(character.sheet)
  const speciesBonus = carryingCapacitySizeBonus({ sheet: character.sheet })
  const enlargeDelta = (character.spellEffects ?? []).reduce((delta, e) => {
    if (e.spell !== "enlarge-reduce") return delta
    if (e.choice === "enlarge") return delta + 1
    if (e.choice === "reduce") return delta - 1
    return delta
  }, 0)
  const baseSize = character.sheet.size ?? speciesById.get(character.sheet.species)?.sizes[0]?.size ?? "Medium"
  const effectiveSize = effectiveCarrySize(baseSize, speciesBonus + enlargeDelta)
  const { capacityLb, pushDragLiftLb } = carryingLimits(derived.abilityScores.str, effectiveSize)
  const carriedLb = carriedWeightLb(character.sheet, opts.extraWeightLb ?? 0)
  const overCapacity = carriedLb > capacityLb
  const overMax = carriedLb > pushDragLiftLb
  const speedCapFt = overMax ? 0 : overCapacity ? 5 : undefined
  return {
    carriedLb,
    capacityLb,
    pushDragLiftLb,
    effectiveSize,
    overCapacity,
    overMax,
    ...(speedCapFt !== undefined ? { speedCapFt } : {}),
  }
}

/** Apply SRD 5.2.1 p. 178 carrying-capacity speed cap (5 ft when over Carrying Capacity, 0 when over Push/Drag/Lift). */
export function applyCarryingSpeedCap(baseSpeed: number, summary: CarryingSummary | undefined): number {
  if (!summary || summary.speedCapFt === undefined) return baseSpeed
  return Math.min(baseSpeed, summary.speedCapFt)
}
