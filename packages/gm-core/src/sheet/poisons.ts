import type { ConditionId, DamageTypeId } from "@d20/srd"
import { equipmentById } from "@d20/srd/equipment"
import { poisonById } from "@d20/srd/poisons"
import type { Poison } from "@d20/srd/schema/equipment"
import type { ConditionChange } from "./harm"
import { useOf } from "./ammunition"
import { checkBonus, type Roller } from "./check"
import { conditionName, withCondition } from "./conditions"
import { withDamage } from "./death"
import { normalizePackEntry, packEntryCount, removePackEntryAt } from "./party-pack"
import type { PackEntry, Sheet, WeaponCoating } from "./sheet"

/** Canonical SRD equipment id for Basic Poison, plus the shorthand alias used in authored content. */
export const BASIC_POISON_ID = "poison-basic"
export const BASIC_POISON_ALIAS = "basic-poison"

export type WeaponPoisonSpec = {
  id: string
  canonicalId: string
  name: string
  activation: "bonus-action" | "action"
  triggerDamageTypes: readonly DamageTypeId[]
  hitsForWeapon: number
  hitsForAmmo: number
  /** Rounds until coating dries out (Basic Poison: 1 minute = 10 rounds). Undefined = lasts until delivered. */
  potencyRounds?: number
  /** Flat/dice extra poison damage with no save (SRD 5.2.1 Basic Poison: 1d4 Poison). */
  extraDamageDice?: string
  /** Injury poison CON saving throw, damage dice, and conditions from @d20/srd/poisons. */
  save?: Poison["save"]
  damage?: Poison["damage"]
  conditions?: Poison["conditions"]
}

export function isBasicPoisonId(poisonId: string): boolean {
  return poisonId === BASIC_POISON_ID || poisonId === BASIC_POISON_ALIAS
}

/** Resolve an SRD weapon-coating poison (Basic Poison from equipment.json or an injury poison from poisons.json). */
export function resolveWeaponPoison(poisonId: string): WeaponPoisonSpec | undefined {
  if (isBasicPoisonId(poisonId)) {
    const entry = equipmentById.get(BASIC_POISON_ID)
    if (!entry || entry.kind !== "gear" || !entry.coating) return undefined
    return {
      id: poisonId,
      canonicalId: BASIC_POISON_ID,
      name: "Basic Poison",
      activation: "bonus-action",
      triggerDamageTypes: entry.coating.triggerDamageTypes,
      hitsForWeapon: entry.coating.weapons,
      hitsForAmmo: entry.coating.ammunitionPieces,
      potencyRounds: entry.coating.potencyMinutes * 10,
      extraDamageDice: entry.coating.extraDamage.dice,
    }
  }
  const poison = poisonById.get(poisonId)
  if (!poison || poison.type !== "injury") return undefined
  return {
    id: poison.id,
    canonicalId: poison.id,
    name: poison.name,
    // SRD 5.2.1 Poison: "Injury poison can be applied as a Bonus Action to a weapon, a piece of ammunition, or similar object."
    activation: "bonus-action",
    triggerDamageTypes: ["piercing", "slashing"],
    hitsForWeapon: 1,
    hitsForAmmo: 1,
    save: poison.save,
    damage: poison.damage,
    conditions: poison.conditions,
  }
}

export type CoatResult =
  | { ok: true; sheet: Sheet; actionCost: "bonus-action" | "action" | "free"; summary: string }
  | { ok: false; reason: string }

/**
 * Coat an owned slashing/piercing weapon or ammunition bundle with a carried poison from `sheet.pack`.
 * - Basic Poison: Bonus Action in combat, 1 weapon (1 hit) or 3 pieces of ammunition, dries out after 1 minute (10 rounds).
 * - Other SRD injury poisons: Bonus Action in combat, 1 weapon or 1 piece of ammunition, lasts until delivered.
 * Ammunition must be the hero's own, and no more pieces are coated than they carry (`ammunitionOwned`).
 */
export function coatWeapon(
  sheet: Sheet,
  weaponId: string,
  poisonId: string,
  ctx: { inCombat: boolean; currentOrder: number; bonusActionAvailable?: boolean; actionAvailable?: boolean }
): CoatResult {
  const spec = resolveWeaponPoison(poisonId)
  if (!spec) return { ok: false, reason: `"${poisonId}" is not a weapon-coating poison.` }

  if (ctx.inCombat) {
    if (spec.activation === "bonus-action" && ctx.bonusActionAvailable === false) {
      return { ok: false, reason: `Applying ${spec.name} in combat requires your Bonus Action.` }
    }
    if (spec.activation === "action" && ctx.actionAvailable === false) {
      return { ok: false, reason: `Applying ${spec.name} in combat requires your Action.` }
    }
  }

  const equip = equipmentById.get(weaponId)
  if (!equip) return { ok: false, reason: `"${weaponId}" is not a known weapon or ammunition.` }

  let hitsLeft = spec.hitsForWeapon
  if (equip.kind === "weapon") {
    if (!(sheet.weapons ?? []).includes(weaponId)) {
      return { ok: false, reason: `${equip.name} must be equipped before coating it.` }
    }
    if (!spec.triggerDamageTypes.includes(equip.damage.type)) {
      return { ok: false, reason: `${spec.name} can only coat a weapon that deals Piercing or Slashing damage.` }
    }
  } else if (equip.kind === "ammunition") {
    const owned = ammunitionOwned(sheet, weaponId)
    if (owned < 1) return { ok: false, reason: `The hero has no ${equip.name} to coat.` }
    hitsLeft = Math.min(spec.hitsForAmmo, owned)
  } else {
    return { ok: false, reason: `${equip.name} cannot be coated with poison.` }
  }

  const pack = sheet.pack ?? []
  const packIndex = pack.findIndex((raw) => {
    const entry = normalizePackEntry(raw)
    if (entry.kind !== "poison" && entry.kind !== "equipment") return false
    if (entry.id === poisonId) return true
    return isBasicPoisonId(poisonId) && isBasicPoisonId(entry.id)
  })
  if (packIndex < 0) {
    return { ok: false, reason: `No ${spec.name} found in the hero's backpack.` }
  }

  const { entries: nextPack } = removePackEntryAt(pack, packIndex, 1)
  const coating: WeaponCoating = {
    poisonId: spec.canonicalId,
    hitsLeft,
    ...(spec.potencyRounds ? { expiresAtOrder: Math.max(1, ctx.currentOrder) + spec.potencyRounds } : {}),
  }

  const baseSheet: Sheet = nextPack.length > 0 ? { ...sheet, pack: nextPack as PackEntry[] } : (() => {
    const { pack: _removed, ...rest } = sheet
    return rest
  })()
  const nextSheet: Sheet = {
    ...baseSheet,
    coated: {
      ...(baseSheet.coated ?? {}),
      [weaponId]: coating,
    },
  }

  return {
    ok: true,
    sheet: nextSheet,
    actionCost: ctx.inCombat ? spec.activation : "free",
    summary: `Coats ${equip.name} with ${spec.name}.`,
  }
}

/**
 * How many pieces of an ammunition the sheet shows the hero owns: those in their backpack, and those in their quiver or
 * case. The quiver's count is kept once a piece is spent (`stock.carried`). Before then a weapon equipped that shoots it
 * comes with one bundle (./ammunition `equippedCount`), and with no such weapon the hero has none at hand.
 */
export function ammunitionOwned(sheet: Sheet, ammunitionId: string): number {
  const item = equipmentById.get(ammunitionId)
  const bundle = item?.kind === "ammunition" ? (item.bundleSize ?? 20) : 0
  const packed = (sheet.pack ?? []).reduce((sum, raw) => {
    const entry = normalizePackEntry(raw)
    return entry.id === ammunitionId ? sum + packEntryCount(entry) * bundle : sum
  }, 0)
  const counted = sheet.stock?.carried?.[ammunitionId]
  if (counted !== undefined) return counted + packed
  const shoots = (sheet.weapons ?? []).some((id) => {
    const use = useOf(id)
    return use?.kind === "ammunition" && use.id === ammunitionId
  })
  return (shoots ? bundle : 0) + packed
}

/** Find an active (non-expired, hitsLeft > 0) poison coating for a weapon or its ammunition. */
export function activeCoatingFor(
  sheet: Sheet | undefined,
  weaponId: string,
  currentOrder?: number
): { key: string; coating: WeaponCoating; spec: WeaponPoisonSpec } | undefined {
  if (!sheet?.coated) return undefined
  const candidates = [weaponId]
  const equip = equipmentById.get(weaponId)
  if (equip?.kind === "weapon" && equip.ammunition) candidates.push(equip.ammunition)

  for (const key of candidates) {
    const coating = sheet.coated[key]
    if (!coating || coating.hitsLeft <= 0) continue
    if (currentOrder !== undefined && coating.expiresAtOrder !== undefined && currentOrder > coating.expiresAtOrder) continue
    const spec = resolveWeaponPoison(coating.poisonId)
    if (spec) return { key, coating, spec }
  }
  return undefined
}

/** Clear expired weapon coatings whose `expiresAtOrder` has passed. */
export function expireCoatings(sheet: Sheet, currentOrder: number): Sheet {
  if (!sheet.coated) return sheet
  const kept: Record<string, WeaponCoating> = {}
  let changed = false
  for (const [key, coating] of Object.entries(sheet.coated)) {
    if (coating.expiresAtOrder !== undefined && currentOrder > coating.expiresAtOrder) {
      changed = true
      continue
    }
    kept[key] = coating
  }
  if (!changed) return sheet
  if (Object.keys(kept).length === 0) {
    const { coated: _removed, ...rest } = sheet
    return rest
  }
  return { ...sheet, coated: kept }
}

/** A sheet with every coating wiped: the hero kept for adventures to come, when time has passed and poison dried. */
export function withoutCoatings(sheet: Sheet): Sheet {
  if (!sheet.coated) return sheet
  const { coated: _removed, ...rest } = sheet
  return rest
}

/**
 * A sheet after an hour or more passes, as on a rest: a coating that keeps its potency for a time (Basic Poison, 1
 * minute) dries, and an injury poison, potent until delivered, stays.
 */
export function coatingsAfterHours(sheet: Sheet): Sheet {
  if (!sheet.coated) return sheet
  const kept = Object.fromEntries(Object.entries(sheet.coated).filter(([, coating]) => coating.expiresAtOrder === undefined))
  if (Object.keys(kept).length === Object.keys(sheet.coated).length) return sheet
  return Object.keys(kept).length ? { ...sheet, coated: kept } : withoutCoatings(sheet)
}

/** Decrement `hitsLeft` on a weapon coating, deleting the coating at 0. */
export function consumeCoatingHit(sheet: Sheet, key: string): Sheet {
  const current = sheet.coated?.[key]
  if (!current) return sheet
  const nextCoated = { ...sheet.coated }
  if (current.hitsLeft <= 1) {
    delete nextCoated[key]
  } else {
    nextCoated[key] = { ...current, hitsLeft: current.hitsLeft - 1 }
  }
  if (Object.keys(nextCoated).length === 0) {
    const { coated: _removed, ...rest } = sheet
    return rest
  }
  return { ...sheet, coated: nextCoated }
}

export type PoisonHitResult = {
  poisonId: string
  poisonName: string
  /** CON saving throw details, present for SRD injury poisons (absent for 2024 Basic Poison's automatic 1d4). */
  save?: { dc: number; natural: number; bonus: number; total: number; success: boolean }
  /** Poison damage rolled and actually taken (after immunities/resistances/vulnerabilities). */
  damageTaken: number
  /** Conditions inflicted by a failed poison save. */
  conditions: ConditionChange[]
  /** Concise narration fact describing the poison's effect. */
  fact: string
}

/**
 * Trigger a weapon's active poison coating on a hit that deals Piercing or Slashing damage.
 * Applies poison damage & CON save/conditions against `target`, decrements `hitsLeft`, and returns updated state.
 */
export function applyPoisonOnHit<
  T extends Roller & {
    id?: string
    name?: string
    type: string
    hitPoints?: number
    healthPercent?: number
    dead?: true
    fled?: true
    tempHitPoints?: number
    conditions?: readonly { id: ConditionId; source?: string; turns?: number }[]
  },
>(args: {
  attackerSheet: Sheet
  target: T
  weaponId: string
  dealtDamageTypes: readonly DamageTypeId[]
  roll: (sides: number) => number
  damageAfterDefenses: (amount: number, type: DamageTypeId) => number
  rollDice: (dice: string) => number
  currentOrder?: number
}): { attackerSheet: Sheet; target: T; result: PoisonHitResult } | undefined {
  const cleaned = args.currentOrder !== undefined ? expireCoatings(args.attackerSheet, args.currentOrder) : args.attackerSheet
  const active = activeCoatingFor(cleaned, args.weaponId, args.currentOrder)
  if (!active) return undefined
  if (!args.dealtDamageTypes.some((type) => active.spec.triggerDamageTypes.includes(type))) return undefined

  const { key, spec } = active
  const nextAttackerSheet = consumeCoatingHit(cleaned, key)
  const targetName = args.target.name ?? "The target"

  // Basic Poison (SRD 5.2.1): automatic extra 1d4 Poison damage on hit, no saving throw.
  if (spec.extraDamageDice && !spec.save) {
    const raw = args.rollDice(spec.extraDamageDice)
    const taken = args.damageAfterDefenses(raw, "poison")
    const struck = taken > 0 ? withDamage(args.target, taken, { types: ["poison"] }).character : args.target
    return {
      attackerSheet: nextAttackerSheet,
      target: struck as T,
      result: {
        poisonId: spec.canonicalId,
        poisonName: spec.name,
        damageTaken: taken,
        conditions: [],
        fact: taken > 0 ? ` ${spec.name} deals an extra ${taken} poison damage.` : ` ${targetName} shrugs off the ${spec.name}.`,
      },
    }
  }

  // SRD injury poison: CON saving throw against spec.save.dc.
  const saveDc = spec.save?.dc ?? 10
  const natural = args.roll(20)
  const bonus = checkBonus(args.target, { kind: "save", ability: "con" }) ?? 0
  const total = natural + bonus
  const success = total >= saveDc
  const failedBy = success ? 0 : saveDc - total

  let rawDamage = 0
  if (spec.damage?.dice) {
    rawDamage = args.rollDice(spec.damage.dice)
    if (success) {
      rawDamage = spec.save?.halfDamageOnSuccess ? Math.floor(rawDamage / 2) : 0
    }
  }
  const taken = rawDamage > 0 ? args.damageAfterDefenses(rawDamage, "poison") : 0
  let nextTarget = (taken > 0 ? withDamage(args.target, taken, { types: ["poison"] }).character : args.target) as T

  const conditions: ConditionChange[] = []
  if (!success && spec.conditions?.length) {
    for (const cond of spec.conditions) {
      if (cond.failedByAtLeast && failedBy < cond.failedByAtLeast) continue
      const durationAmount = cond.duration
        ? typeof cond.duration.amount === "number"
          ? cond.duration.amount
          : args.rollDice(cond.duration.amount)
        : undefined
      const turns =
        cond.duration && durationAmount !== undefined
          ? cond.duration.unit === "minute"
            ? durationAmount * 10
            : durationAmount * 600
          : undefined
      const applied = withCondition(nextTarget, { id: cond.condition, source: spec.name, ...(turns ? { turns } : {}) })
      nextTarget = applied.character
      if (applied.given) {
        conditions.push({ target: args.target.id ?? "", condition: cond.condition })
      }
    }
  }

  const condNames = conditions.map((c) => conditionName(c.condition)).join(" and ")
  const factParts: string[] = [
    `${targetName} ${success ? "succeeds on" : "fails"} the DC ${saveDc} Constitution save against ${spec.name} (${total})`,
  ]
  if (taken > 0) factParts.push(`taking ${taken} poison damage`)
  if (condNames) factParts.push(`and becomes ${condNames}`)

  return {
    attackerSheet: nextAttackerSheet,
    target: nextTarget,
    result: {
      poisonId: spec.canonicalId,
      poisonName: spec.name,
      save: { dc: saveDc, natural, bonus, total, success },
      damageTaken: taken,
      conditions,
      fact: ` ${factParts.join(", ")}.`,
    },
  }
}
