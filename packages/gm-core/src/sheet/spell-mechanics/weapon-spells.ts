import type { DamageTypeId } from "@d20/srd"
import { equipmentById } from "@d20/srd/equipment"
import { type Attack, attacksOf, parseDice } from "../attack"
import type { Roller } from "../check"
import { deriveSheet, trainedWith } from "../derive"
import { itemTrainsWith } from "../item-effects"
import { itemWeaponDamage } from "../item-effects"
import { magicWeaponOf } from "../items"
import type { SpellRules } from "../spell-rules"
import { type Castee, spellcastingFor } from "../spells"

// The weapons Shillelagh takes: "A Club or Quarterstaff you are holding".
const SHILLELAGH_WEAPONS = ["club", "quarterstaff"]

/**
 * Shillelagh: "you can use your spellcasting ability instead of Strength for the attack and damage rolls of melee
 * attacks using that weapon, and the weapon's damage die becomes a d8. If the attack deals damage, it can be Force
 * damage or the weapon's normal damage type (your choice)." The higher of the two abilities is used, and the type is
 * chosen as it is cast. "The damage die changes when you reach levels 5 (d10), 11 (d12), and 17 (2d6)."
 */
export const shillelagh: SpellRules = {
  spells: ["shillelagh"],
  choice: { values: ["bludgeoning", "force"], field: "damageType", words: "the damage type of the weapon's hits" },
  held: {
    weaponAttack: (effect, attack, bearer) => {
      const [part, ...rest] = attack.damage
      if (!SHILLELAGH_WEAPONS.includes(attack.id) || !part?.dice) return attack
      const casting = spellcastingFor(bearer as Castee, "shillelagh")
      if (!casting) return attack
      const strength = bearer.sheet ? deriveSheet(bearer.sheet).abilityModifiers.str : 0
      const better = Math.max(0, casting.modifier - strength)
      const level = bearer.sheet?.level ?? 1
      const die = level >= 17 ? "2d6" : level >= 11 ? "1d12" : level >= 5 ? "1d10" : "1d8"
      const bonus = parseDice(part.dice).bonus + better
      const dice = bonus === 0 ? die : `${die} ${bonus < 0 ? "-" : "+"} ${Math.abs(bonus)}`
      return { ...attack, bonus: attack.bonus + better, damage: [{ ...part, dice, type: (effect.choice as DamageTypeId | undefined) ?? part.type }, ...rest] }
    },
  },
}

/**
 * Divine Favor (SRD 5.2.1, p. 125): Level 1 Paladin, Bonus Action, 1 minute, no Concentration.
 * "Until the spell ends, your attacks with weapons deal an extra 1d4 Radiant damage on a hit."
 */
export const divineFavor: SpellRules = {
  spells: ["divine-favor"],
  held: {
    weaponDamage: (_effect, { weapon }) => (weapon ? { dice: "1d4", type: "radiant" } : undefined),
  },
}

/** Weapons on a character's sheet that they are proficient with (eligible for True Strike). */
export function proficientWeaponsFor(character: Roller): Attack[] {
  const sheet = character.sheet
  if (!sheet) return []
  const derived = deriveSheet(sheet)
  return attacksOf(character).filter((attack) => {
    const item = equipmentById.get(attack.id)
    if (item?.kind !== "weapon") return false
    return trainedWith(derived.weaponProficiencies, item) || itemTrainsWith(sheet, item.id)
  })
}

const signed = (dice: string, bonus: number) => (bonus === 0 ? dice : `${dice} ${bonus < 0 ? "-" : "+"} ${Math.abs(bonus)}`)

/**
 * Build the weapon attack made by casting True Strike (SRD 5.2.1, p. 171):
 * uses the caster's spellcasting ability instead of STR/DEX for attack and damage rolls,
 * deals Radiant or the weapon's normal damage type, and adds extra Radiant dice at levels 5 (1d6), 11 (2d6), 17 (3d6).
 */
export function trueStrikeAttack(caster: Castee, weaponId: string, damageType?: string): Attack | undefined {
  const sheet = caster.sheet
  if (!sheet) return undefined
  const casting = spellcastingFor(caster, "true-strike")
  if (!casting) return undefined
  const base = proficientWeaponsFor(caster).find((entry) => entry.id === weaponId)
  if (!base) return undefined
  const derived = deriveSheet(sheet)
  const magic = magicWeaponOf(sheet, base.id)
  const itemDmg = itemWeaponDamage(sheet, base.id)
  const magicDamage = (magic?.damage ?? 0) + itemDmg
  const magicAttack = magic?.attack ?? 0
  // Replace STR/DEX with spellcasting modifier while keeping Proficiency (+magic attack + Archery if ranged).
  const weapon = equipmentById.get(base.id)
  const mods = derived.abilityModifiers
  const natural = weapon?.kind === "weapon" && weapon.attackType === "ranged" ? "dex" : "str"
  const finesse = weapon?.kind === "weapon" && (weapon.properties ?? []).includes("finesse")
  const oldAbility = finesse ? (mods.dex > mods.str ? "dex" : "str") : natural
  const delta = casting.modifier - mods[oldAbility]
  const [first, ...rest] = base.damage
  const chosenType: DamageTypeId = damageType === "radiant" ? "radiant" : (first?.type ?? "bludgeoning")
  const updatedFirst = first
    ? first.dice
      ? (() => {
          const parsed = parseDice(first.dice)
          const nextBonus = casting.modifier + magicDamage
          return { ...first, dice: signed(`${parsed.count}d${parsed.sides}`, nextBonus), type: chosenType }
        })()
      : { ...first, amount: Math.max(0, (first.amount ?? 0) + delta), type: chosenType }
    : undefined
  const level = sheet.level
  const extraDice = level >= 17 ? "3d6" : level >= 11 ? "2d6" : level >= 5 ? "1d6" : undefined
  const damage = [
    ...(updatedFirst ? [updatedFirst] : []),
    ...rest,
    ...(extraDice ? [{ dice: extraDice, type: "radiant" as const }] : []),
  ]
  // Preserve any Fighting Style bonus (e.g., Archery) already included in base.bonus.
  const styleExtra = base.bonus - (mods[oldAbility] + derived.proficiencyBonus + magicAttack)
  return {
    ...base,
    name: `True Strike (${base.name})`,
    bonus: casting.modifier + derived.proficiencyBonus + magicAttack + Math.max(0, styleExtra),
    damage,
  }
}

/**
 * True Strike (SRD 5.2.1, p. 171): Cantrip, Action, S, M (proficient weapon worth 1+ CP).
 * Makes one weapon attack using the caster's spellcasting ability, dealing Radiant or normal weapon damage,
 * with cantrip Radiant dice scaling at levels 5, 11, and 17.
 */
export const trueStrike: SpellRules = {
  spells: ["true-strike"],
  weaponStrike: true,
  barred: (caster) => (proficientWeaponsFor(caster).length === 0 ? `${caster.name ?? "The caster"} has no proficient weapon for True Strike.` : undefined),
  choice: { values: ["radiant", "normal"], field: "spellChoice", words: "whether True Strike deals radiant damage or the weapon's normal damage type" },
}
