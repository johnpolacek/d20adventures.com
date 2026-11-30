import { backgroundById } from "@d20/srd/backgrounds"
import { classById } from "@d20/srd/classes"
import { coins } from "@d20/srd/coins"
import type { Cost } from "@d20/srd/schema/common"

export type CoinUnit = Cost["unit"]

// Copper value of each SRD coin denomination, derived from @d20/srd/coins (`gpValue * 100`).
const cpByAbbr = new Map<CoinUnit, number>(coins.map((coin) => [coin.abbreviation, Math.round(coin.gpValue * 100)]))

/** Copper value of a single coin of `unit` (`cp: 1`, `sp: 10`, `ep: 50`, `gp: 100`, `pp: 1000`). */
export function copperPer(unit: CoinUnit): number {
  const value = cpByAbbr.get(unit)
  if (value === undefined) throw new Error(`Unknown coin unit "${unit}"`)
  return value
}

/** Convert an amount in a given SRD coin denomination into canonical integer copper. */
export function toCopper(amount: number, unit: CoinUnit): number {
  if (!Number.isFinite(amount) || amount < 0) return 0
  return Math.round(amount * copperPer(unit))
}

/** Convert an SRD Cost object (`{ amount, unit }`) into canonical integer copper. */
export function costToCopper(cost?: Cost | null): number {
  if (!cost) return 0
  return toCopper(cost.amount, cost.unit)
}

/** Split canonical integer copper into standard display coins (gp, sp, cp). */
export function splitCopper(cp: number): { gp: number; sp: number; cp: number } {
  const total = Math.max(0, Math.floor(cp))
  const gpRate = copperPer("gp")
  const spRate = copperPer("sp")
  const gp = Math.floor(total / gpRate)
  const afterGp = total % gpRate
  const sp = Math.floor(afterGp / spRate)
  const rem = afterGp % spRate
  return { gp, sp, cp: rem }
}

/** Format integer copper cleanly for UI & narration (`14 gp 5 sp`, `40 gp`, `2 cp`, `0 cp`). */
export function formatCopper(cp: number): string {
  const total = Math.max(0, Math.floor(cp))
  if (total === 0) return "0 cp"
  const { gp, sp, cp: rem } = splitCopper(total)
  const parts: string[] = []
  if (gp > 0) parts.push(`${gp} gp`)
  if (sp > 0) parts.push(`${sp} sp`)
  if (rem > 0) parts.push(`${rem} cp`)
  return parts.join(" ")
}

/**
 * Starting coin in copper from SRD 5.2.1 starting equipment Option A for a hero's background
 * (and optionally their class when fitted with standard starting gear).
 */
export function startingCopperFor(backgroundId: string, classId?: string): number {
  const bg = backgroundById.get(backgroundId)
  const bgOption = bg?.equipment.find((opt) => opt.items?.length) ?? bg?.equipment[0]
  let total = costToCopper(bgOption?.money)
  if (classId) {
    const cls = classById.get(classId)
    const clsOption = cls?.startingEquipment.find((opt) => opt.items?.length) ?? cls?.startingEquipment[0]
    total += costToCopper(clsOption?.money)
  }
  return total
}
