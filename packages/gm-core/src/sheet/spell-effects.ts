import type { AbilityId, ConditionId, DamageTypeId, SkillId } from "@d20/srd"
import { damageTypeIds } from "@d20/srd"
import type { Spell } from "@d20/srd/schema/spells"
import { spellById } from "@d20/srd/spells"
import { isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import type { Attack } from "./attack"
import type { Check } from "./check"
import type { ModeSource } from "./conditions"
import { itemDamageReductions, itemSaveModes, itemWardsSpell } from "./item-effects"
import { answerDowned, answerSaveLate, auraOnSaveLate, featureBreathesWater, keepsConcentration, registerSizeDelta, registerSpellSpeeds } from "./late-rules"
import { freedFrom } from "./masters"
import { sameSide } from "./sides"
import { speciesSaveModes } from "./species-traits"
import { type Bearer, type Deflected, heldRule, spellRule } from "./spell-rules"
import type { SpellEffect, TurnEffect } from "./turn-effect"

/**
 * Spells that last. A spell that goes on working after it is cast leaves an effect on each creature it took, by the
 * spell's SRD id and its caster. What the effect does is read from the spell's own typed data when a roll is made:
 * dice added to or taken from attack rolls, saves or checks (Bless, Bane, Guidance), Armor Class (Shield of Faith,
 * Mage Armor), damage added to its caster's hits (Hunter's Mark), and Temporary Hit Points each turn (Heroism).
 *
 * What a spell does while it lasts in words its data does not type is its own rules' `held` (./spell-rules), from the
 * files of ./spell-mechanics: Faerie Fire's Advantage against its bearer, Slow's lost Armor Class.
 */

/** Whether the caster alone holds a spell's effect, with the slot it was cast at as its `amount`: Spirit Guardians. */
export const heldByCaster = (spellId: string): boolean => !!heldRule(spellId)?.byCaster

/** Whether a spell leaves an effect on those it takes. */
export function lasts(spell: Spell): boolean {
  // One whose own rules put its effect (./spell-rules `placed`: Harm's lowered maximum) leaves none of the cast's.
  if (heldRule(spell.id)?.placed) return false
  return !!(spell.ac || spell.rollModifier || spell.hitPointMaximum || heldRule(spell.id) || markOf(spell) || (spell.healing?.temporary && spell.healing.timing))
}

// Damage a spell adds to its caster's later hits on the one it marks: Hunter's Mark. A spell with a spell attack deals
// its hit damage at the cast, so it is not a mark, and so does a spell cast right after a hit (a smite, ./classes/paladin).
const markOf = (spell: Spell) => (spell.attack || spell.castingTime.trigger ? undefined : spell.damage?.find((entry) => entry.trigger === "hit" && !entry.timing && !entry.appliesWhen && entry.dice))

const effectsOf = (character: Bearer) => (character.spellEffects ?? []).flatMap((effect) => (spellById.get(effect.spell) ? [{ effect, spell: spellById.get(effect.spell) as Spell }] : []))

/** A character with a spell's effect on them. A second casting of the same spell renews it and does not stack. */
export function withSpellEffect<T extends Bearer>(character: T, effect: SpellEffect): T {
  return { ...character, spellEffects: [...(character.spellEffects ?? []).filter((held) => held.spell !== effect.spell), effect] }
}

const strip = <T extends Bearer>(character: T, gone: (effect: SpellEffect) => boolean): T => {
  if (!character.spellEffects?.some(gone)) return character
  const spellEffects = character.spellEffects.filter((effect) => !gone(effect))
  const { spellEffects: _, ...rest } = character
  return (spellEffects.length ? { ...rest, spellEffects } : rest) as T
}

/**
 * What a character's spells add to their Armor Class, with the parts that sum to it. A base replaces unarmored AC when
 * higher (Mage Armor's 13 + Dexterity + worn items); a floor replaces it when higher (Barkskin's 17); bonuses and
 * penalties add after (Shield of Faith's +2, Slow's −2).
 */
export function armorClassWithSpellsParts(
  character: Bearer,
  baseParts: readonly { from: string; value: number }[],
  unarmored?: { dexterityModifier: number; itemParts: readonly { from: string; value: number }[] }
): { armorClass: number; parts: { from: string; value: number }[] } {
  let parts = [...baseParts]
  let total = parts.reduce((sum, part) => sum + part.value, 0)
  const unarmoredItems = unarmored ? unarmored.itemParts.reduce((sum, part) => sum + part.value, 0) : 0
  for (const { effect, spell } of effectsOf(character)) {
    if (spell.ac?.base !== undefined && unarmored) {
      const candidate = spell.ac.base + unarmored.dexterityModifier + unarmoredItems
      if (candidate > total) {
        total = candidate
        parts = [
          { from: spell.name, value: spell.ac.base },
          ...(unarmored.dexterityModifier !== 0 ? [{ from: "Dexterity", value: unarmored.dexterityModifier }] : []),
          ...unarmored.itemParts,
        ]
      }
    }
  }
  // A floor on the Armor Class before bonuses: Barkskin's 17 "if its AC is lower than that".
  for (const { effect, spell } of effectsOf(character)) {
    if (spell.ac?.minimum !== undefined && spell.ac.minimum > total) {
      total = spell.ac.minimum
      parts = [{ from: spell.name, value: spell.ac.minimum }]
    }
  }
  // What a spell adds or takes away, from its text (Shield of Faith's +2, Slow's −2).
  for (const { effect, spell } of effectsOf(character)) {
    const delta = (spell.ac?.bonus ?? 0) + (heldRule(spell.id)?.armorClassBonus?.(effect) ?? 0) - (heldRule(spell.id)?.armorClassLess ?? 0)
    if (delta !== 0) {
      total += delta
      parts.push({ from: spell.name, value: delta })
    }
  }
  return { armorClass: total, parts }
}

/**
 * What a character's spells add to their Armor Class. A bonus adds (Shield of Faith's 2). A base replaces the Armor
 * Class of one who wears no armor, with their Dexterity modifier added, when that is higher (Mage Armor's 13).
 */
export function armorClassWithSpells(character: Bearer, armorClass: number, unarmored?: { dexterityModifier: number }): number {
  let total = armorClass
  for (const { effect, spell } of effectsOf(character)) {
    if (spell.ac?.base !== undefined && unarmored) total = Math.max(total, spell.ac.base + unarmored.dexterityModifier)
  }
  // A floor on the Armor Class before bonuses: Barkskin's 17 "if its AC is lower than that".
  for (const { spell } of effectsOf(character)) if (spell.ac?.minimum !== undefined) total = Math.max(total, spell.ac.minimum)
  // What a spell takes away, from its text (./spell-rules `armorClassLess`): Slow's 2.
  for (const { effect, spell } of effectsOf(character)) total += (spell.ac?.bonus ?? 0) + (heldRule(spell.id)?.armorClassBonus?.(effect) ?? 0) - (heldRule(spell.id)?.armorClassLess ?? 0)
  return total
}

/** Whether a spell on a character prevents their Hit Point maximum from being reduced (Aura of Life). */
export const noMaximumReductionBySpell = (character: Bearer): boolean => effectsOf(character).some(({ spell }) => !!heldRule(spell.id)?.noMaximumReduction)

/** Each spell's change to a character's Hit Point maximum: Aid's +5, Harm's lowered maximum. */
export const hitPointMaximumSpellParts = (character: Bearer): { from: string; value: number }[] => {
  const shielded = noMaximumReductionBySpell(character)
  return effectsOf(character).flatMap(({ effect, spell }) => {
    const delta = spell.hitPointMaximum ? (effect.amount ?? spell.hitPointMaximum.amount ?? 0) : heldRule(spell.id)?.maximumLess ? -(effect.amount ?? 0) : 0
    if (shielded && delta < 0) return []
    return delta !== 0 ? [{ from: spell.name, value: delta }] : []
  })
}

/**
 * What a character's spells add to their Hit Point maximum: Aid's 5, and 5 more for each slot level above 2, held as
 * the effect's `amount`.
 */
export const hitPointMaximumFromSpells = (character: Bearer): number => hitPointMaximumSpellParts(character).reduce((sum, part) => sum + part.value, 0)

/**
 * Advantage a character's spells give their own saving throw, each with the spell: Haste on Dexterity saves, Beacon of
 * Hope on Wisdom saves and Death Saving Throws ("death"), and what a spell gives the saves of one ability by its effect
 * (`checkModesFromSpells`).
 */
export function saveModesFromSpells(character: Bearer, ability: AbilityId | "death", against: readonly ConditionId[] = [], present?: readonly Bearer[]): ModeSource[] {
  return [
    ...effectsOf(character).flatMap(({ spell }) => (heldRule(spell.id)?.saveAdvantage?.includes(ability) ? [{ mode: "advantage" as const, from: spell.name }] : [])),
    // A save made to avoid or end a condition the spell guards against: Protection from Poison's Poisoned.
    ...effectsOf(character).flatMap(({ spell }) => (heldRule(spell.id)?.saveAdvantageAgainst?.some((id) => against.includes(id)) ? [{ mode: "advantage" as const, from: spell.name }] : [])),
    // Advantage on saves to end existing conditions from matching sources: Protection from Evil and Good.
    ...effectsOf(character).flatMap(({ spell }) =>
      heldRule(spell.id)?.saveAdvantageAgainstFrom?.(against, character, present) ? [{ mode: "advantage" as const, from: spell.name }] : []
    ),
    ...(ability === "death" ? [] : checkModesFromSpells(character, { kind: "save", ability })),
  ]
}

/**
 * Advantage and Disadvantage a character's spells give one of their checks or saves by what was chosen as each was cast
 * (./spell-rules `checkModes`): Enhance Ability's Advantage on checks with its ability, Hex's Disadvantage.
 */
export const checkModesFromSpells = (character: Bearer, check: Check): ModeSource[] => [
  ...effectsOf(character).flatMap(({ effect, spell }) => heldRule(spell.id)?.checkModes?.(effect, check) ?? []),
  ...(character.concentration?.spell ? (heldRule(character.concentration.spell)?.casterCheckModes?.(check) ?? []) : []),
]

/** Whether a character's spells give their Initiative, a Dexterity check, Advantage and nothing Disadvantage: Enhance Ability on Dexterity. */
export function initiativeAdvantageBySpell(character: Bearer): boolean {
  const modes = checkModesFromSpells(character, { kind: "ability", ability: "dex" }).map((source) => source.mode)
  return modes.includes("advantage") && !modes.includes("disadvantage")
}

/** Damage types a character resists while a spell or potion is on them (Protection from Energy, Potion of Invulnerability, Potion of Resistance). */
export const spellResistances = (character: Bearer): DamageTypeId[] => {
  const fromSpells = effectsOf(character).flatMap(({ effect, spell }) => heldRule(spell.id)?.resistances?.(effect) ?? [])
  const fromPotions = (character.spellEffects ?? []).flatMap((effect): DamageTypeId[] => {
    if (effect.spell === "potion-of-invulnerability") return [...damageTypeIds]
    if (effect.spell === "potion-of-resistance" && effect.choice && (damageTypeIds as readonly string[]).includes(effect.choice)) {
      return [effect.choice as DamageTypeId]
    }
    return []
  })
  return [...new Set([...fromSpells, ...fromPotions])]
}

/** Damage types a character is immune to while a spell is on them (./spell-rules `damageImmunities`): Mind Blank's Psychic, Silence's Thunder. */
export const spellDamageImmunities = (character: Bearer): DamageTypeId[] => [
  ...new Set(
    effectsOf(character).flatMap(({ effect, spell }) => {
      const imm = heldRule(spell.id)?.damageImmunities
      return typeof imm === "function" ? imm(effect) : (imm ?? [])
    })
  ),
]

/** What a character's spells take from each of their D20 Tests (./spell-rules `d20Less`): Raise Dead's −4, easing by 1 each Long Rest. */
export const d20PenaltyFromSpells = (character: Bearer): number => effectsOf(character).reduce((sum, { effect, spell }) => sum + (heldRule(spell.id)?.d20Less?.(effect) ?? 0), 0)

/** Whether a spell on a character prevents magical Speed reductions (Freedom of Movement). */
export const noMagicalSpeedReduction = (character: Bearer): boolean => effectsOf(character).some(({ spell }) => !!heldRule(spell.id)?.noMagicalSpeedReduction)

/** Whether a spell on a character makes their Speed 0 (./spell-rules `speedZero`): Power Word Stun, Flesh to Stone on a passed save. */
export const stillBySpell = (character: Bearer): boolean =>
  !noMagicalSpeedReduction(character) &&
  effectsOf(character).some(({ effect, spell }) => {
    const sz = heldRule(spell.id)?.speedZero
    return typeof sz === "function" ? sz(effect) : !!sz
  })

/** Whether a spell on a character bars them from casting this spell (Befuddlement, Silence on Verbal spells). */
export const spellBarsCasting = (character: Bearer, spell?: Spell): string | undefined => {
  const found = effectsOf(character).find(({ effect, spell: held }) => {
    const rule = heldRule(held.id)?.barsCasting
    return typeof rule === "function" ? rule(effect) : !!rule
  })
  if (found) return `${character.name ?? "This character"} is affected by ${found.spell.name} and cannot cast spells or take the Magic action.`
  if (spell?.components?.verbal) {
    const silenced = effectsOf(character).find(({ effect, spell: held }) => {
      const rule = heldRule(held.id)?.barsVerbalCasting
      return typeof rule === "function" ? rule(effect) : !!rule
    })
    if (silenced) return `${character.name ?? "This character"} is inside ${silenced.spell.name} and cannot cast a spell with a Verbal component.`
  }
  return undefined
}

/** Whether a spell on a character blocks Divination, scrying, thought-reading, and magical location detection (Mind Blank, Nondetection). */
export const divinationBlockedBySpell = (character: Bearer): boolean => effectsOf(character).some(({ spell }) => !!heldRule(spell.id)?.blocksDivination)

/** The spell on a character that wards them from death (./spell-rules `wardsDeath`): Death Ward. */
export const deathWardOf = (character: Bearer): SpellEffect | undefined => character.spellEffects?.find((effect) => !!heldRule(effect.spell)?.wardsDeath)

/** A character with the spell that warded them from death spent, and its name, or none where no spell wards them. */
export function withDeathWardSpent<T extends Bearer>(character: T): { character: T; name: string } | undefined {
  const ward = deathWardOf(character)
  return ward ? { character: strip(character, (effect) => effect === ward), name: spellById.get(ward.spell)?.name ?? ward.spell } : undefined
}

/** A character's lasting spells after a rest (./spell-rules `rested`): those a rest changes, changed, and those it ends, gone. The rest are left to their duration. */
export function spellEffectsRested<T extends Bearer>(character: T, long: boolean): T {
  if (!character.spellEffects?.some((effect) => heldRule(effect.spell)?.rested)) return character
  const spellEffects = character.spellEffects.flatMap((effect) => {
    const rested = heldRule(effect.spell)?.rested
    if (!rested) return [effect]
    const left = rested(effect, long)
    return left ? [left] : []
  })
  const { spellEffects: _, ...rest } = character
  return (spellEffects.length ? { ...rest, spellEffects } : rest) as T
}

/** Whether a spell's own rules keep its effect through a rest, so the rest's hours do not end it: Harm's lowered maximum. */
export const keptByRest = (effect: SpellEffect): boolean => !!heldRule(effect.spell)?.rested

/** What a character's spells add to or take from a saving throw of one ability, each spell once: Slow's −2 on Dexterity saves. */
export const saveBonusFromSpells = (character: Bearer, ability: AbilityId): number =>
  [...new Set(effectsOf(character).map(({ spell }) => spell.id))].reduce((sum, id) => sum + (heldRule(id)?.saveBonus?.[ability] ?? 0), 0)

/**
 * The Advantage a character's spells, species and worn magic items give a check, when it is a saving throw: for a save
 * rolled outside ./spells `rollSave`, which is against no spell. `against` names the conditions the save is made to
 * avoid or end (Fey Ancestry on Charmed, a Periapt of Health on Poisoned). An ability check takes what their spells give
 * it (`checkModesFromSpells`).
 */
export const saveModesFor = (character: Bearer, check: Check, against: readonly ConditionId[] = []): ModeSource[] =>
  check.kind === "save"
    ? [...saveModesFromSpells(character, check.ability, against), ...speciesSaveModes(character, check.ability, against), ...itemSaveModes(character.sheet, against)]
    : checkModesFromSpells(character, check)

/** What a character's spells add to a check, when it is a saving throw: for a save rolled outside ./spells `rollSave`. */
export const saveBonusFor = (character: Bearer, check: Check): number => (check.kind === "save" ? saveBonusFromSpells(character, check.ability) : 0)

/** Whether a character's spells keep them from taking Reactions: Slow. */
export const cannotReactBySpell = (character: Bearer): boolean => effectsOf(character).some(({ spell }) => !!heldRule(spell.id)?.noReactions)

/** Whether a character's spells bar them from taking an action or Bonus Action this turn (Stinking Cloud). */
export const cannotActBySpell = (character: Bearer): boolean =>
  effectsOf(character).some(({ effect, spell }) => {
    const rule = heldRule(spell.id)?.noActions
    return typeof rule === "function" ? rule(effect) : !!rule
  })

/** Whether a character's spells bar Opportunity Attacks: Shocking Grasp. */
export const cannotOpportunityAttackBySpell = (character: Bearer): boolean => effectsOf(character).some(({ spell }) => !!heldRule(spell.id)?.noOpportunityAttacks)

/** Whether a character's spells bar regaining Hit Points: Chill Touch. */
export const cannotHealBySpell = (character: Bearer): boolean => effectsOf(character).some(({ spell }) => !!heldRule(spell.id)?.noHealing)

/** Whether a character's spells cancel the benefits of the Invisible condition: Faerie Fire, Starry Wisp, Shining Smite. */
export const invisibleRevealedBySpell = (character: Bearer): boolean => effectsOf(character).some(({ spell }) => !!heldRule(spell.id)?.revealsInvisible)

/** Whether a character's spells make every healing die count its most: Beacon of Hope. */
export const healsMost = (character: Bearer): boolean => effectsOf(character).some(({ spell }) => !!heldRule(spell.id)?.healsMost)

/** Whether a character's spells or worn magic items keep a spell off them (Shield, Brooch of Shielding vs Magic Missile). */
export const wardedFrom = (character: Bearer, spell: Spell): boolean =>
  effectsOf(character).some(({ spell: held }) => !!heldRule(held.id)?.wards?.(spell)) || itemWardsSpell(character.sheet, spell.id)

/**
 * A hit by an attack roll on one whose spell may take it in their place (Mirror Image's duplicates): the first of their
 * spells that answers. `duplicates` is how many there were before the roll.
 */
export function deflectedHit<T extends Bearer>(target: T, attacker: Bearer, roll: (sides: number) => number): Deflected<T> {
  for (const { spell } of effectsOf(target)) {
    const answered = heldRule(spell.id)?.deflects?.(target, attacker, roll)
    if (answered) return answered
  }
  return { character: target, deflected: false, dice: [], duplicates: 0 }
}

/** One die a lasting spell adds to a roll, or takes from it, as it fell. */
export type RollAdd = { from: string; amount: number }

/**
 * The dice a character's spells add to a roll of theirs: an attack roll, a saving throw, or an ability check with the
 * skill the spell was cast for. `roll` throws one die of the given size.
 */
export function rollAdds(character: Bearer, kind: "attack-rolls" | "saving-throws" | "ability-checks", roll: (sides: number) => number, skill?: SkillId, options: { spell?: boolean } = {}): RollAdd[] {
  const found: RollAdd[] = []
  for (const { effect, spell } of effectsOf(character)) {
    const modifier = spell.rollModifier
    if (!modifier) continue
    // A check with one skill: Pass without Trace's +10 to Stealth, Enthrall's −10 to Perception.
    const forSkill = kind === "ability-checks" && !!skill && modifier.to.includes(`${skill}-checks`)
    if (!modifier.to.includes(kind) && !forSkill) continue
    const held = heldRule(spell.id)
    // A weapon's spell (Magic Weapon) adds to weapon attacks, not to spell attacks.
    if (held?.weapon && options.spell) continue
    // Guidance is for one skill, chosen as it is cast. A limit the engine does not measure always holds (`unmeasured`).
    if (modifier.appliesWhen && !forSkill && !held?.unmeasured && (kind !== "ability-checks" || !effect.skill || effect.skill !== skill)) continue
    const match = /^(\d+)d(\d+)$/.exec(modifier.dice ?? "")
    // Magic Weapon's bonus grows with the slot, and is held as the effect's `amount`.
    const amount = match ? Array.from({ length: Number(match[1]) }, () => roll(Number(match[2]))).reduce((sum, die) => sum + die, 0) : (effect.amount ?? modifier.amount ?? 0)
    found.push({ from: spell.name, amount: modifier.subtract ? -amount : amount })
  }
  return found
}

/**
 * Damage a character's own spells add to (or subtract from) their weapon / Unarmed Strike hits:
 * Magic Weapon's bonus, Divine Favor's +1d4 Radiant, Enlarge's +1d4, Reduce's -1d4 (min 1).
 */
export function weaponDamageFromSpells(
  attacker: Bearer,
  options: { weapon?: boolean; unarmed?: boolean } = { weapon: true, unarmed: false }
): { name: string; damage: { dice?: string; amount?: number; type?: DamageTypeId; subtract?: true } }[] {
  const isWeapon = options.weapon ?? true
  const isUnarmed = options.unarmed ?? false
  return effectsOf(attacker).flatMap(({ effect, spell }) => {
    const held = heldRule(spell.id)
    const parts: { name: string; damage: { dice?: string; amount?: number; type?: DamageTypeId; subtract?: true } }[] = []
    if (isWeapon && held?.weapon) {
      parts.push({ name: spell.name, damage: { amount: effect.amount ?? spell.rollModifier?.amount ?? 1 } })
    }
    const custom = held?.weaponDamage?.(effect, { weapon: isWeapon, unarmed: isUnarmed })
    if (custom) parts.push({ name: spell.name, damage: custom })
    return parts
  })
}

/** Net size category shift from lasting spells on a character: Enlarge (+1) or Reduce (-1). */
export const sizeDeltaFromSpells = (character: Bearer): number =>
  effectsOf(character).reduce((sum, { effect, spell }) => sum + (heldRule(spell.id)?.sizeDelta?.(effect) ?? 0), 0)
registerSizeDelta((character) => sizeDeltaFromSpells(character as Bearer))

/** Speed changes from lasting spells: Longstrider (+10), Fly (60 ft Fly Speed), Spider Climb (Climb Speed), Jump (+20 ft once per turn). */
export const speedBonusFromSpells = (character: Bearer): number => {
  const shielded = noMagicalSpeedReduction(character)
  return effectsOf(character).reduce((sum, { spell }) => {
    const bonus = heldRule(spell.id)?.speedBonus ?? 0
    return sum + (shielded && bonus < 0 ? 0 : bonus)
  }, 0)
}
export const speedMultiplierFromSpells = (character: Bearer): number => {
  const shielded = noMagicalSpeedReduction(character)
  return effectsOf(character).reduce((mult, { spell }) => {
    const factor = heldRule(spell.id)?.speedMultiplier
    if (factor === undefined) return mult
    if (shielded && factor < 1) return mult
    return mult * factor
  }, 1)
}
export const flySpeedFromSpells = (character: Bearer): number | undefined => {
  const speeds = [
    ...effectsOf(character).flatMap(({ spell }) => (heldRule(spell.id)?.flySpeed ? [heldRule(spell.id)?.flySpeed as number] : [])),
    ...(character.spellEffects ?? []).flatMap((effect) => (effect.spell === "potion-of-flying" ? [effect.amount ?? 30] : [])),
  ]
  return speeds.length ? Math.max(...speeds) : undefined
}
export const hoverFromSpells = (character: Bearer): boolean => effectsOf(character).some(({ spell }) => !!heldRule(spell.id)?.hover)
export const climbSpeedFromSpells = (character: Bearer): boolean =>
  effectsOf(character).some(({ spell }) => !!heldRule(spell.id)?.climbSpeed) ||
  (character.spellEffects ?? []).some((effect) => effect.spell === "potion-of-climbing")
export const swimSpeedFromSpells = (character: Bearer): boolean =>
  effectsOf(character).some(({ effect, spell }) => {
    const rule = heldRule(spell.id)?.swimSpeed
    return typeof rule === "function" ? rule(effect) : !!rule
  })
export const breathesWaterBySpell = (character: Bearer): boolean =>
  effectsOf(character).some(({ effect, spell }) => {
    const rule = heldRule(spell.id)?.breathesWater
    return typeof rule === "function" ? rule(effect) : !!rule
  })
export const breathesWater = (character: Bearer): boolean => breathesWaterBySpell(character) || featureBreathesWater(character)
export const cannotAttackBySpell = (character: Bearer): boolean => effectsOf(character).some(({ spell }) => !!heldRule(spell.id)?.noAttacks)
export const corpsePreservedBySpell = (character: Bearer): boolean => effectsOf(character).some(({ spell }) => !!heldRule(spell.id)?.preservesCorpse)
export const spellD20Floor = (character: Bearer, check: Check): number | undefined =>
  effectsOf(character).reduce<number | undefined>((most, { effect, spell }) => Math.max(most ?? 0, heldRule(spell.id)?.d20Floor?.(effect, check) ?? 0) || undefined, undefined)

/** Whether an active aura on anyone in the scene suppresses `caster` from casting spells (Antimagic Field). */
export const spellSuppressedBy = (caster: Bearer, characters: readonly Bearer[]): string | undefined => {
  for (const holder of characters) {
    for (const { effect, spell } of effectsOf(holder)) {
      const reason = heldRule(spell.id)?.suppressesCasting?.(effect, holder, caster)
      if (reason) return reason
    }
  }
  return undefined
}

/** Whether an active barrier on anyone in the scene blocks `spell` from affecting `target` (Globe of Invulnerability, Antimagic Field). */
export const spellBlockedBy = (spell: Spell, slot: number, caster: Bearer, target: Bearer, characters: readonly Bearer[]): string | undefined => {
  for (const holder of characters) {
    for (const { effect, spell: ward } of effectsOf(holder)) {
      const reason = heldRule(ward.id)?.blocksSpell?.(effect, holder, spell, slot, caster, target)
      if (reason) return reason
    }
  }
  return undefined
}
export const ignoresDifficultTerrainBySpell = (character: Bearer): boolean => effectsOf(character).some(({ spell }) => !!heldRule(spell.id)?.ignoresDifficultTerrain)
export const jumpBonusFromSpells = (character: Bearer): number =>
  Math.max(0, ...effectsOf(character).map(({ spell }) => heldRule(spell.id)?.jumpBonus ?? 0))

registerSpellSpeeds({
  bonus: (character) => speedBonusFromSpells(character as Bearer),
  multiplier: (character) => speedMultiplierFromSpells(character as Bearer),
  fly: (character) => flySpeedFromSpells(character as Bearer),
  hover: (character) => hoverFromSpells(character as Bearer),
  climb: (character) => climbSpeedFromSpells(character as Bearer),
  swim: (character) => swimSpeedFromSpells(character as Bearer),
  ignoresDifficultTerrain: (character) => ignoresDifficultTerrainBySpell(character as Bearer),
  jump: (character) => jumpBonusFromSpells(character as Bearer),
})

/**
 * Reduce incoming damage from a matching held spell (Resistance: -1d4 to chosen damage type, once per turn).
 * Records a 1-turn `spell-reduce:<spell>` turn effect when `oncePerTurn` is set so it triggers at most once per turn.
 */
export function applySpellDamageReduction<T extends Bearer & { turnEffects?: readonly TurnEffect[] }>(
  target: T,
  damageTypes: readonly DamageTypeId[],
  amount: number,
  roll: (sides: number) => number
): { target: T; amount: number; reduced: number; from?: string } {
  if (amount <= 0 || !damageTypes.length) return { target, amount, reduced: 0 }
  for (const { effect, spell } of effectsOf(target)) {
    const rule = heldRule(spell.id)?.reduceDamage?.(effect, damageTypes)
    if (!rule) continue
    const mark = `spell-reduce:${spell.id}`
    if (rule.oncePerTurn && target.turnEffects?.some((entry) => entry.id === mark)) continue
    const match = /^(\d+)d(\d+)$/.exec(rule.dice)
    const rolled = match ? Array.from({ length: Number(match[1]) }, () => roll(Number(match[2]))).reduce((sum, die) => sum + die, 0) : 0
    const reduced = Math.min(amount, Math.max(0, rolled))
    const nextTarget: T = rule.oncePerTurn
      ? { ...target, turnEffects: [...(target.turnEffects ?? []).filter((entry) => entry.id !== mark), { id: mark, by: effect.by, turns: 1 }] }
      : target
    return { target: nextTarget, amount: amount - reduced, reduced, from: spell.name }
  }
  for (const reduction of itemDamageReductions(target.sheet)) {
    if (!damageTypes.includes(reduction.type)) continue
    const match = /^(\d+)d(\d+)$/.exec(reduction.dice)
    const rolled = match ? Array.from({ length: Number(match[1]) }, () => roll(Number(match[2]))).reduce((sum, die) => sum + die, 0) : 0
    const reduced = Math.min(amount, Math.max(0, rolled))
    return { target, amount: amount - reduced, reduced, from: reduction.from }
  }
  return { target, amount, reduced: 0 }
}

/** Active Sanctuary-style ward on a target: forces a saving throw before an attack or single-target damaging spell can target them. */
export function sanctuaryWardOf(target: Bearer): { spell: Spell; ability: AbilityId; dc: number; by: string } | undefined {
  for (const { effect, spell } of effectsOf(target)) {
    const ward = heldRule(spell.id)?.wardSave
    if (ward && typeof effect.amount === "number") return { spell, ability: ward.ability, dc: effect.amount, by: effect.by }
  }
  return undefined
}

/** Strip spells (or Mislead's Invisible condition) that end when their bearer makes an attack roll, casts a spell, or deals damage. */
export function endOnOffense<T extends Bearer>(character: T): { character: T; ended: string[] } {
  const ended = effectsOf(character)
    .filter(({ spell }) => !!heldRule(spell.id)?.endsOnAttackOrDamage)
    .map(({ spell }) => spell.name)
  let next = ended.length ? strip(character, (effect) => !!heldRule(effect.spell)?.endsOnAttackOrDamage) : character
  const dropInv = (next.conditions ?? []).filter((entry) => entry.id === "invisible" && entry.spell && !!heldRule(entry.spell)?.endsInvisibleOnOffense)
  if (dropInv.length) {
    const conditions = (next.conditions ?? []).filter((entry) => !(entry.id === "invisible" && entry.spell && !!heldRule(entry.spell)?.endsInvisibleOnOffense))
    const { conditions: _, ...rest } = next
    next = (conditions.length ? { ...rest, conditions } : rest) as T
    for (const entry of dropInv) ended.push(`${spellById.get(entry.spell ?? "")?.name ?? entry.spell}'s invisibility`)
  }
  return { character: next, ended }
}

/** One of a character's weapon attacks as their spells make it (./spell-rules `weaponAttack`): Shillelagh's Club. */
export const attackWithSpells = (character: Bearer, attack: Attack): Attack =>
  effectsOf(character).reduce((made, { effect, spell }) => heldRule(spell.id)?.weaponAttack?.(effect, made, character) ?? made, attack)

/** The dice for a check or a save, from the check's kind. */
export const checkAdds = (character: Bearer, check: Check, roll: (sides: number) => number): RollAdd[] =>
  check.kind === "save" ? rollAdds(character, "saving-throws", roll) : rollAdds(character, "ability-checks", roll, check.kind === "skill" ? check.skill : undefined)

/**
 * Damage an attacker's own spell adds to a hit on this target: Hunter's Mark's d6 on the one marked. `die` is the size
 * of its die where the attacker's feature changes it (Foe Slayer's d10).
 */
export function markDamage(attackerId: string | undefined, target: Bearer, die?: (spellId: string) => number | undefined): { name: string; damage: { dice: string; type: DamageTypeId } }[] {
  if (!attackerId) return []
  return effectsOf(target).flatMap(({ effect, spell }) => {
    if (effect.by !== attackerId) return []
    const extra = heldRule(spell.id)?.extraDamageFromCaster?.(effect)
    if (extra) return [{ name: spell.name, damage: extra }]
    const mark = markOf(spell)
    if (!mark?.dice) return []
    const sides = die?.(spell.id)
    return [{ name: spell.name, damage: { dice: sides ? mark.dice.replace(/d\d+$/, `d${sides}`) : mark.dice, type: mark.types[0] } }]
  })
}

/** Advantage and Disadvantage that lasting spells put on an attack roll: Faerie Fire and Guiding Bolt on the one attacked, Vicious Mockery on the attacker. */
export function attackModesFromSpells(attacker: Bearer, target: Bearer): ModeSource[] {
  const found: ModeSource[] = []
  for (const { effect, spell } of effectsOf(target)) {
    const rawSide = heldRule(spell.id)?.attacked
    const side = typeof rawSide === "function" ? rawSide(effect) : rawSide
    if (side) found.push({ mode: side, from: spell.name })
    // By who attacks: Protection from Evil and Good against a Fiend.
    const from = heldRule(spell.id)?.attackedFrom?.(attacker, effect)
    if (from) found.push({ mode: from, from: spell.name })
  }
  for (const { effect, spell } of effectsOf(attacker)) {
    const side = heldRule(spell.id)?.attacks
    if (side) found.push({ mode: side, from: spell.name })
    const against = heldRule(spell.id)?.attacksAgainst?.(effect, target)
    if (against) found.push({ mode: against, from: spell.name })
  }
  return found
}

/** Everyone after an attack roll, with the spells it used up: one that is for the next attack only is spent by it, and Sanctuary ends on its bearer when they attack. */
export function afterAttackRoll<T extends Bearer>(characters: readonly T[], attackerId: string, targetId: string): T[] {
  const once = (side: "attacked" | "attacks") => (effect: SpellEffect) => {
    const rule = heldRule(effect.spell)
    const onAttack = side === "attacks" && (typeof rule?.endsOnAttack === "function" ? rule.endsOnAttack(effect) : !!rule?.endsOnAttack)
    return (!!rule?.once && !!rule?.[side]) || onAttack
  }
  return characters.map((character) => {
    if (character.id === targetId) return strip(character, once("attacked"))
    if (character.id === attackerId) return endOnOffense(strip(character, once("attacks"))).character
    return character
  })
}

/** Conditions a character cannot be given while a spell is on them: Heroism shuts out Frightened. */
export const spellImmunities = (character: Bearer): ConditionId[] => [...new Set((character.spellEffects ?? []).flatMap((effect) => heldRule(effect.spell)?.immunities ?? []))]

/** Whether a spell on a character keeps a condition off them, given by this spell or creature (`source`): Freedom of Movement, Calm Emotions, Protection from Evil and Good. */
export const shutOutBySpell = (character: Bearer, condition: ConditionId, spell: string | undefined, source?: Bearer): boolean =>
  (character.spellEffects ?? []).some((effect) => !!heldRule(effect.spell)?.shutsOut?.(condition, spell, effect, source))

/**
 * A character's lasting spells as a round begins: each with a count of turns loses one, and one that runs out ends.
 * Heroism gives its Temporary Hit Points again. Blink returns its bearer from the Ethereal Plane at turn start.
 */
export function spellEffectsAtRoundStart<T extends Bearer>(character: T): T {
  if (!character.spellEffects?.length) return character
  const spellEffects = character.spellEffects.flatMap((effect): SpellEffect[] => {
    const next = effect.turns === undefined ? effect : effect.turns > 1 ? { ...effect, turns: effect.turns - 1 } : undefined
    if (!next) return []
    if (next.away && heldRule(next.spell)?.returnsAtTurnStart) {
      const { away: _, ...returned } = next
      return [returned]
    }
    return [next]
  })
  const refresh = Math.max(0, ...spellEffects.map((effect) => (spellById.get(effect.spell)?.healing?.temporary ? (effect.amount ?? 0) : 0)))
  const { spellEffects: _, ...rest } = character
  const next = (spellEffects.length ? { ...rest, spellEffects } : rest) as T
  return refresh > (next.tempHitPoints ?? 0) ? { ...next, tempHitPoints: refresh } : next
}

// Whether a spell outlasts an encounter transition: on the same physical set (seconds later), anything longer than a
// 1-minute combat spell stays (Detect Magic, Shield of Faith, Hunter's Mark, Mage Armor). Moving to a different set
// implies meaningful travel time, so 10-minute spells expire and only hour+ spells stay.
const outlasts = (spell: Spell | undefined, sameSet = true): boolean => {
  const duration = spell?.duration
  if (!duration || duration.kind === "instantaneous") return false
  if (duration.kind !== "timed") return true
  if (duration.unit === "round") return false
  if (duration.unit === "minute") return sameSet ? (duration.amount ?? 1) > 1 : (duration.amount ?? 1) > 10
  return true
}

/**
 * A character as the story moves on to another encounter: spells counted in turns are over, with Concentration on
 * them. Temporary Hit Points stay: they last until they are lost or a Long Rest. On the same set, a spell that lasts
 * longer than a minute stays (Mage Armor, Hunter's Mark, Shield of Faith, Detect Magic). When leaving for a different
 * set (`sameSet: false`), 10-minute spells also expire while hour+ spells stay. An area that stays on the floor (Web,
 * Moonbeam, a wall) ends, with Concentration on it.
 */
export function spellEffectsAtEncounterEnd<T extends Bearer>(character: T, options: { sameSet?: boolean } = {}): T {
  const sameSet = options.sameSet ?? true
  // An area left on the floor stays where it was put, and the story has left it: its spell ends (./floor-areas).
  const left = (character.spellEffects ?? []).filter((effect) => effect.at).map((effect) => effect.spell)
  // One away comes back as the story moves on: what took them is over (Maze).
  const kept = (character.spellEffects ?? []).filter((effect) => effect.turns === undefined && !effect.at && !effect.away && outlasts(spellById.get(effect.spell), sameSet))
  const concentrating = character.concentration && !left.includes(character.concentration.spell) ? character.concentration : undefined
  const held = concentrating && outlasts(spellById.get(concentrating.spell), sameSet) ? concentrating : undefined
  const { spellEffects: _, concentration: __, ...rest } = character
  return { ...rest, ...(kept.length ? { spellEffects: kept } : {}), ...(held ? { concentration: held } : {}) } as T
}

/** A character's lasting spells in words, for the screen and the game master: "Bless, Mage Armor". */
export const spellEffectWords = (character: Bearer): string => [...new Set(effectsOf(character).map(({ spell }) => spell.name))].join(", ")

/**
 * End a caster's Concentration: the spell's effects, and the conditions it gave, leave everyone it took. Returns the
 * spell's name when there was one to end.
 */
export function endConcentration<T extends Bearer>(characters: readonly T[], casterId: string): { characters: T[]; ended?: string } {
  const caster = characters.find((character) => character.id === casterId)
  const held = caster?.concentration?.spell
  if (!caster || !held) return { characters: [...characters] }
  return {
    characters: characters.map((before) => {
      // What the spell's ending does to one it was on (./spell-rules `ended`): Haste's lethargy.
      const character = spellRule(held)?.ended?.(before, casterId) ?? before
      const cleared = strip(character, (effect) => effect.spell === held && effect.by === casterId)
      const conditions = (cleared.conditions ?? []).filter((entry) => !(entry.spell === held && entry.source === casterId))
      const { conditions: _, ...rest } = cleared
      // One the spell summoned is gone, one it dominated is their own again, and a shape it gave falls away (./masters).
      const freed = freedFrom((conditions.length ? { ...rest, conditions } : rest) as T, (spell, by) => spell === held && by === casterId)
      if (character.id !== casterId) return freed
      // SRD 5.2.1 (Ready action): if Concentration breaks on a readied spell before its trigger occurs, the spell dissipates.
      const heldPrefix = `ready:spell:${held}:`
      const turnEffects = (freed as { turnEffects?: readonly TurnEffect[] }).turnEffects
      const cleaned = turnEffects?.some((effect) => effect.id.startsWith(heldPrefix))
        ? (() => {
            const left = turnEffects.filter((effect) => !effect.id.startsWith(heldPrefix))
            const { turnEffects: _, ...rest } = freed as T & { turnEffects?: readonly TurnEffect[] }
            return (left.length ? { ...rest, turnEffects: left } : rest) as T
          })()
        : freed
      const { concentration: __, ...done } = cleaned
      return done as T
    }),
    ended: spellById.get(held)?.name ?? held,
  }
}

/** A caster begins to concentrate on a spell. One they were holding ends first. */
export function withConcentration<T extends Bearer>(characters: readonly T[], casterId: string, spellId: string): T[] {
  return endConcentration(characters, casterId).characters.map((character) => (character.id === casterId ? { ...character, concentration: { spell: spellId } } : character))
}

/** A Concentration saving throw as it fell. */
export type ConcentrationSave = { character: string; spell: string; natural: number; bonus: number; total: number; dc: number; success: boolean }

/** Concentration ended automatically without a save (0 HP, dead, Incapacitated, or fled). */
export type ConcentrationLoss = { character: string; spell: string }

/**
 * Settle Concentration after something has happened: everyone as they were before it, and as they are now. A caster
 * who is now dead, down or Incapacitated loses it. One who lost hit points makes a Constitution saving throw against
 * 10 or half the damage, whichever is higher and never over 30, and loses it on a failure. Each blow is its own save,
 * so a turn of several attacks is settled after each. `bonus` gives a caster's Constitution save bonus, and `d20`
 * throws the die. Before that, a hero it dropped to 0 hit points may still stand by a class feature
 * (../class-rules `afterDowned` through ./late-rules: Relentless Rage), told with the facts.
 */
export function settleConcentration<T extends Bearer>(args: {
  before: readonly T[]
  after: readonly T[]
  bonus: (character: T) => number
  /** Advantage or Disadvantage a caster's class gives the save (../class-rules `classConcentrationModes`). */
  modes?: (character: T) => readonly ModeSource[]
  d20: () => number
  /** Who dealt the damage, where one did: a charm ends only on damage from its caster's side, and Fire Shield retaliates. */
  by?: string
  /** Damage die roller for retaliatory spells (Fire Shield). */
  roll?: (sides: number) => number
  /** Whether the blow was a melee attack (Fire Shield). */
  melee?: boolean
}): { characters: T[]; saves: ConcentrationSave[]; ended: ConcentrationLoss[]; facts: string[] } {
  const stood = answerDowned({ before: args.before, after: args.after, d20: args.d20 })
  let characters = stood.characters
  const saves: ConcentrationSave[] = []
  const ended: ConcentrationLoss[] = []
  const facts: string[] = stood.told.map((told) => told.text)
  for (const was of args.before) {
    const now = characters.find((character) => character.id === was.id)
    if (!was.id || !now?.concentration) continue
    const spell = spellById.get(now.concentration.spell)?.name ?? now.concentration.spell
    const hpLost = Math.max(0, (was.hitPoints ?? 0) - (now.hitPoints ?? 0))
    const thpLost = Math.max(0, (was.tempHitPoints ?? 0) - (now.tempHitPoints ?? 0))
    const lost = hpLost + thpLost
    // One away for now keeps it: no rule ends Concentration for being elsewhere (Maze).
    const autoBreaks = isDead(now) || isDown(now) || isIncapacitated(now) || now.fled === true
    let breaks = autoBreaks
    // A class feature may keep damage from breaking it, and then no save is made (Relentless Hunter's Hunter's Mark).
    if (!breaks && lost > 0 && !keepsConcentration(now, now.concentration.spell)) {
      // A class (Eldritch Mind), spell (Foresight), or turn effect (Black Dragon's Cloud of Insects) may give Advantage or Disadvantage.
      const turnDisadv = (now as { turnEffects?: readonly { id: string }[] }).turnEffects?.some((e) => e.id === "conc-disadvantage")
        ? (["disadvantage"] as const)
        : []
      const modes = [
        ...(args.modes?.(now) ?? []).map((source) => source.mode),
        ...saveModesFromSpells(now, "con").map((source) => source.mode),
        ...turnDisadv,
      ]
      const mode = modes.includes("advantage") === modes.includes("disadvantage") ? "normal" : modes.includes("advantage") ? "advantage" : "disadvantage"
      const dice = mode === "normal" ? [args.d20()] : [args.d20(), args.d20()]
      const natural = mode === "normal" ? dice[0] : (mode === "advantage" ? Math.max : Math.min)(...dice)
      // An aura of one near (Aura of Protection) and active spells (Bless, Bane, Warding Bond) apply to Concentration saves,
      // and a failure may still be rescued (Indomitable, Heroic Inspiration), as every save is.
      const bonus = args.bonus(now) + saveBonusFromSpells(now, "con") + auraOnSaveLate(now, characters)
      const adds = args.roll ? rollAdds(now, "saving-throws", args.roll) : []
      const added = adds.reduce((sum, add) => sum + add.amount, 0)
      const dc = Math.min(30, Math.max(10, Math.floor(lost / 2)))
      const total = natural + bonus + added
      const thrown = { dice, natural, bonus, total, dc, success: total >= dc, mode, ...(adds.length ? { adds } : {}) } as const
      const answered = answerSaveLate({ characters, saverId: was.id, name: now.name ?? "The caster", result: { ...thrown, dice }, stakes: { concentration: now.concentration.spell }, d20: args.d20 })
      characters = answered.characters
      facts.push(...answered.facts)
      const { result } = answered
      saves.push({ character: was.id, spell, natural: result.natural, bonus: result.total - result.natural, total: result.total, dc, success: result.success })
      breaks = !result.success
    }
    if (breaks) {
      characters = endConcentration(characters, was.id).characters
      if (autoBreaks) ended.push({ character: was.id, spell })
      facts.push(`${now.name ?? "The caster"} loses Concentration, and ${spell} ends.`)
    }
  }
  // A spell that ends on its bearer when they take damage (./spell-rules `endsOnDamage`): Hypnotic Pattern. A charm
  // ends only on damage its caster or the caster's allies deal (Charm Person), so a foe's blow leaves it.
  const dealer = args.by === undefined ? undefined : args.before.find((character) => character.id === args.by)
  const castersOf = (bearer: T, id: string) => [
    ...(bearer.spellEffects ?? []).filter((effect) => effect.spell === id).map((effect) => effect.by),
    ...(bearer.conditions ?? []).flatMap((entry) => (entry.spell === id && entry.source ? [entry.source] : [])),
  ]
  const endsOnDamageOf = (bearer: T) => (id: string) => {
    const rule = spellRule(id)?.endsOnDamage
    if (rule !== "from-caster-side" || !dealer) return !!rule
    return castersOf(bearer, id).some((casterId) => {
      const caster = args.before.find((character) => character.id === casterId)
      return casterId === dealer.id || !caster || sameSide(dealer, caster)
    })
  }
  const spellsOn = (character: T) => [...new Set([...(character.spellEffects ?? []).map((effect) => effect.spell), ...(character.conditions ?? []).flatMap((entry) => entry.spell ?? [])])]
  for (const was of args.before) {
    const now = characters.find((character) => character.id === was.id)
    if (!now || ((was.hitPoints ?? 0) <= (now.hitPoints ?? 0) && (was.tempHitPoints ?? 0) <= (now.tempHitPoints ?? 0))) continue
    const endsOnDamage = endsOnDamageOf(now)
    const ended = spellsOn(now).filter(endsOnDamage)
    if (!ended.length) continue
    characters = characters.map((character) => (character.id === was.id ? spellEnded(character, endsOnDamage) : character))
    for (const id of ended) facts.push(`${now.name ?? "They"} took damage, and ${spellById.get(id)?.name ?? id} ends on them.`)
  }
  // What else damage to its bearer does, by the spell's own rules (./spell-rules `damaged`).
  for (const was of args.before) {
    // Damage the Temporary Hit Points took is damage taken too, and a shape a spell gave is the spell's (Polymorph).
    const now = characters.find((character) => character.id === was.id)
    const lost = (was.hitPoints ?? 0) + (was.tempHitPoints ?? 0) - (now?.hitPoints ?? 0) - (now?.tempHitPoints ?? 0)
    if (lost <= 0 || !now) continue
    const shaped = (now as { shape?: { spell?: string } }).shape?.spell
    for (const id of [...new Set([...spellsOn(now), ...(shaped ? [shaped] : [])])]) {
      const bearer = characters.find((character) => character.id === was.id)
      const answered = bearer && spellRule(id)?.damaged?.({ bearer, lost, d20: args.d20, characters, by: args.by, roll: args.roll, melee: args.melee })
      if (!answered) continue
      // Another its answer spent from (a Bard whose Countercharm rerolled the bearer's save) comes back too, as `others`.
      characters = characters.map((character) => (character.id === was.id ? answered.bearer : (answered.others?.find((other) => other.id === character.id) ?? character)))
      facts.push(...answered.facts)
    }
  }
  return { characters, saves, ended, facts }
}

/** A character with the effects and the conditions of the spells `gone` names taken off them, whoever cast them. */
export function spellEnded<T extends Bearer>(character: T, gone: (spellId: string) => boolean): T {
  // What the spell bound them to or made of them ends with it too (./masters).
  const cleared = freedFrom(
    strip(character, (effect) => gone(effect.spell)),
    gone
  )
  if (!cleared.conditions?.some((entry) => entry.spell && gone(entry.spell))) return cleared
  const conditions = cleared.conditions.filter((entry) => !(entry.spell && gone(entry.spell)))
  const { conditions: _, ...rest } = cleared
  return (conditions.length ? { ...rest, conditions } : rest) as T
}
