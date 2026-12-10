import { equipmentById } from "@d20/srd/equipment"
import { type Attack, attacksOf, masteryOf, parseDice } from "./attack"
import type { Roller } from "./check"
import { deriveSheet } from "./derive"
import { usedThisTurn } from "./feature-rules"
import { itemWeaponDamage } from "./item-effects"
import { magicWeaponOf } from "./items"
import { shapeOf } from "./shape"
import type { TurnEffect } from "./turn-effect"

const signed = (dice: string, bonus: number) => (bonus === 0 ? dice : `${dice} ${bonus < 0 ? "-" : "+"} ${Math.abs(bonus)}`)

/** Whether an equipment id is a weapon with the Light property (SRD 5.2.1, p. 89). */
export function isLightWeapon(weaponId: string): boolean {
  const item = equipmentById.get(weaponId)
  return item?.kind === "weapon" && (item.properties ?? []).includes("light")
}

/** Whether a character has the Two-Weapon Fighting Style feat (adds ability modifier to Light off-hand damage). */
export function hasTwoWeaponFighting(character: Roller): boolean {
  return !!character.sheet && deriveSheet(character.sheet).feats.includes("two-weapon-fighting")
}

/** How many copies of a weapon id a hero carries across sheet.weapons, pack, and stock. */
function weaponCopyCount(character: Roller, weaponId: string): number {
  const sheet = character.sheet
  if (!sheet) return 0
  const inWeapons = (sheet.weapons ?? []).filter((id) => id === weaponId).length
  const weapon = equipmentById.get(weaponId)
  const name = weapon?.kind === "weapon" ? weapon.name.toLowerCase() : ""
  const stockCount = sheet.stock?.carried?.[weaponId]
  if (typeof stockCount === "number" && stockCount > inWeapons) return stockCount
  const packCount = (sheet.pack ?? []).reduce((sum, entry) => {
    const label = (entry.name ?? entry.id ?? "").trim().toLowerCase()
    const matches = label === weaponId || (name && (label === name || label === `${name}s`))
    return matches ? sum + (entry.count ?? 1) : sum
  }, 0)
  return Math.max(inWeapons, packCount)
}

/**
 * Light weapons a hero may make the Two-Weapon Fighting extra attack with (SRD 5.2.1, Light property):
 * requires no Shield equipped, not in Wild Shape, and a different Light weapon from `mainWeaponId`
 * (or a second carried copy of the same Light weapon, e.g. two Daggers).
 * When `mainWeaponId` is omitted, returns all Light weapons available whenever the hero can pair two Light weapons.
 */
export function offHandWeaponsFor(character: Roller, mainWeaponId?: string): Attack[] {
  const sheet = character.sheet
  if (!sheet || sheet.shield || shapeOf(character)) return []
  const lightAttacks = attacksOf(character).filter((attack) => isLightWeapon(attack.id))
  if (!lightAttacks.length) return []
  if (mainWeaponId !== undefined) {
    if (!isLightWeapon(mainWeaponId)) return []
    return lightAttacks.filter((attack) => attack.id !== mainWeaponId || weaponCopyCount(character, mainWeaponId) >= 2)
  }
  const canPair = lightAttacks.length >= 2 || lightAttacks.some((attack) => weaponCopyCount(character, attack.id) >= 2)
  return canPair ? lightAttacks : []
}

/**
 * Whether the Light extra attack uses the Nick weapon mastery (SRD 5.2.1, p. 90):
 * either the main-hand or off-hand weapon has Nick mastery unlocked on the hero's sheet,
 * and Nick has not already been used this turn. When true, the extra attack is part of
 * the Attack action instead of the Bonus Action.
 */
export function usesNick(
  character: Roller & { turnEffects?: readonly TurnEffect[] },
  mainWeaponId: string,
  offHandWeaponId: string,
  turnOf?: string
): boolean {
  if (!isLightWeapon(mainWeaponId) || !isLightWeapon(offHandWeaponId)) return false
  const hasNick = masteryOf(character, mainWeaponId) === "nick" || masteryOf(character, offHandWeaponId) === "nick"
  if (!hasNick) return false
  return !usedThisTurn(character, "nick", turnOf)
}

/**
 * Whether any Light weapon pairing available to this character can trigger Nick mastery this turn.
 */
export function hasNickPairing(character: Roller & { turnEffects?: readonly TurnEffect[] }, turnOf?: string): boolean {
  const weapons = offHandWeaponsFor(character)
  if (!weapons.length || usedThisTurn(character, "nick", turnOf)) return false
  return weapons.some((attack) => masteryOf(character, attack.id) === "nick")
}

/**
 * Adjust a Light weapon attack for the Two-Weapon Fighting extra attack:
 * without the Two-Weapon Fighting feat, don't add a positive ability modifier to the damage roll
 * (a negative ability modifier and any magic weapon / item damage bonus are kept).
 */
export function offHandAttack(character: Roller, attack: Attack): Attack {
  if (!character.sheet || hasTwoWeaponFighting(character)) return attack
  const [part, ...rest] = attack.damage
  if (!part) return attack
  const magicBonus = (magicWeaponOf(character.sheet, attack.id)?.damage ?? 0) + itemWeaponDamage(character.sheet, attack.id)
  if (part.dice) {
    const parsed = parseDice(part.dice)
    const abilityAdded = parsed.bonus - magicBonus
    if (abilityAdded <= 0) return attack
    return { ...attack, damage: [{ ...part, dice: signed(`${parsed.count}d${parsed.sides}`, magicBonus) }, ...rest] }
  }
  const weapon = equipmentById.get(attack.id)
  const baseAmount = weapon?.kind === "weapon" ? (weapon.damage.amount ?? 0) : 0
  const expectedFloor = baseAmount + magicBonus
  if ((part.amount ?? 0) <= expectedFloor) return attack
  return { ...attack, damage: [{ ...part, amount: Math.max(0, expectedFloor) }, ...rest] }
}

/**
 * Adjust a melee weapon attack for the Cleave weapon mastery extra strike (SRD 5.2.1, p. 90):
 * strips positive ability modifier from the first damage roll (negative modifier and magic/item bonuses stay).
 */
export function cleaveAttack(character: Roller, attack: Attack): Attack {
  if (!character.sheet) return attack
  const [part, ...rest] = attack.damage
  if (!part) return attack
  const magicBonus = (magicWeaponOf(character.sheet, attack.id)?.damage ?? 0) + itemWeaponDamage(character.sheet, attack.id)
  if (part.dice) {
    const parsed = parseDice(part.dice)
    const abilityAdded = parsed.bonus - magicBonus
    if (abilityAdded <= 0) return attack
    return { ...attack, damage: [{ ...part, dice: signed(`${parsed.count}d${parsed.sides}`, magicBonus) }, ...rest] }
  }
  const weapon = equipmentById.get(attack.id)
  const baseAmount = weapon?.kind === "weapon" ? (weapon.damage.amount ?? 0) : 0
  const expectedFloor = baseAmount + magicBonus
  if ((part.amount ?? 0) <= expectedFloor) return attack
  return { ...attack, damage: [{ ...part, amount: Math.max(0, expectedFloor) }, ...rest] }
}
