import type { AbilityId, DamageTypeId, Size } from "@d20/srd"
import { damageTypeIds } from "@d20/srd"
import { abilityById } from "@d20/srd/abilities"
import { equipmentById } from "@d20/srd/equipment"
import { featById } from "@d20/srd/feats"
import type { Monster } from "@d20/srd/schema/monsters"
import { weaponPropertyById } from "@d20/srd/weapon-properties"
import { hasFled, isDown, isIncapacitated } from "../utils/turn-actors"
import { blockOf } from "./blocks"
import { checkBonus, combineModes, resolveCheck, type Roller, type RollMode } from "./check"
import {
  attackRescued,
  type Bearing,
  classAttack,
  classIgnoredResistances,
  classMarkDie,
  classMastery,
  classResistances,
  type Extra,
  type HitArgs,
  type HitRider,
  hitRule,
  hitRules,
  reactionRule,
  turnEffectRule,
} from "./class-rules"
import { criticalWhenHit, d20Penalty, exhaustionOf, hasCondition, resistsAllDamage, withCondition } from "./conditions"
import { type DeathRules, type DeathSaves, type Fate, wardedWords, withDamage } from "./death"
import { deriveSheet, type StatPart, trainedWith } from "./derive"
import { type DifficultyMode, foeAttackModifier, foeAttackModifierPart } from "./difficulty"
import { criticalFrom, type OncePerTurn, usedThisTurn } from "./feature-rules"
import type { ConditionChange } from "./harm"
import { type BlockRider, blockRidersOnHit, blockRiderWords, chargeOf, noLargerThan, type RiderHeld, readRiders, STAT_BLOCK_RIDER } from "./hit-riders"
import {
  abilityModifiersWithItemEffects,
  itemActiveImmunities,
  itemActiveResistances,
  itemBlocksCrits,
  itemRangedArmorClass,
  itemResistsRangedWeapons,
  itemTrainsWith,
  itemUnarmedUpgrade,
  itemVulnerabilities,
  itemWeaponDamage,
} from "./item-effects"
import { magicAmmoOf, magicWeaponOf } from "./items"
import { rustWeaponPenalty, weakeningDamageDieSides } from "./monster-effects"
import type { SpellEffect } from "./turn-effect"
import { typesTaken } from "./monster-traits"
import { applyPoisonOnHit, type PoisonHitResult } from "./poisons"
import { answeredSave, type Rescued, saveCheck } from "./save-rules"
import { shapeOf } from "./shape"
import type { Sheet } from "./sheet"
import { sameSide } from "./sides"
import { BASE_REACH, type Cover, coverBonus, isNear, placedOf, type Standing, within } from "./space"
import { enduringTraitOf } from "./species-traits"
import { applySpellDamageReduction, attackWithSpells, d20PenaltyFromSpells, deflectedHit, markDamage, rollAdds, saveBonusFor, saveModesFor, spellDamageImmunities, spellResistances, weaponDamageFromSpells } from "./spell-effects"
import { combatStatsOf } from "./stat-block"
import { cleaveAttack, offHandAttack } from "./two-weapon"
import type { TurnEffect } from "./turn-effect"

/** Damage one attack deals of one type: dice as the SRD writes them ("1d8 + 3"), or a flat amount with no dice. */
export type DamagePart = { dice?: string; amount?: number; type: DamageTypeId /** The least each die counts as: Great Weapon Fighting's 3. */; floor?: number }

/** One way a character can attack: a hero's weapon, or an attack action of an NPC's stat block. */
export type Attack = {
  /** The weapon's equipment id, "unarmed-strike", or a stat block action's name in lower case with dashes. */
  id: string
  name: string
  kind: "melee" | "ranged" | "melee-or-ranged"
  /** What is added to the d20. */
  bonus: number
  damage: DamagePart[]
  /** How far it reaches in melee, in feet: 5, or 10 with the Reach property, or what a stat block prints. A ranged weapon has none. */
  reach?: number
  /** A ranged or thrown attack's normal and long range, in feet. A range with no long range ends at the normal one. */
  range?: { normal: number; long?: number }
  /** Damage a hit deals only when its gate holds: a Goblin's 1d4 with Advantage, a swarm's lesser Bites once it is Bloodied. */
  gated?: GatedDamage[]
  /** What a stat block's attack does on a hit beyond its damage: a condition, a save, a grapple, an attachment (./hit-riders). */
  riders?: BlockRider[]
}

/** The gates on a hit's damage the engine can judge (`gateOf`), and a charge (./hit-riders `chargeOf`). */
export type DamageGate = "advantage" | "bloodied" | "target-bloodied" | "grappled-by-attacker" | "charge"

/**
 * A damage part dealt only when its gate holds. `replaces` is the index in the attack's damage of the part it is dealt
 * in place of. A charge's part holds the feet the attacker must have moved straight toward the target, and the size the
 * target may be at most.
 */
export type GatedDamage = { part: DamagePart; when: DamageGate; replaces?: number; charge?: { feet: number; size?: Size } }

/** The id every character's Unarmed Strike goes by. */
export const UNARMED_STRIKE = "unarmed-strike"

const signed = (dice: string, bonus: number) => (bonus === 0 ? dice : `${dice} ${bonus < 0 ? "-" : "+"} ${Math.abs(bonus)}`)

/**
 * A hero's attack with a weapon, worked out from the sheet. A melee weapon uses Strength and a ranged one Dexterity. A
 * Finesse weapon uses the higher of the two. The Proficiency Bonus is added when the class is trained in the weapon,
 * and the same ability modifier is added to the damage. An Unarmed Strike deals 1 + Strength Bludgeoning damage.
 */
export function weaponAttack(sheet: Sheet, weaponId: string, modsOverride?: Record<AbilityId, number>): Attack {
  const derived = deriveSheet(sheet)
  const mods = modsOverride ?? derived.abilityModifiers
  if (weaponId === UNARMED_STRIKE) {
    const upgrade = itemUnarmedUpgrade(sheet)
    if (upgrade) {
      return {
        id: UNARMED_STRIKE,
        name: "Unarmed Strike",
        kind: "melee",
        bonus: mods.str + derived.proficiencyBonus + upgrade.bonus,
        damage: [{ dice: signed(upgrade.dice, mods.str + upgrade.bonus), type: upgrade.type }],
        reach: BASE_REACH,
      }
    }
    return {
      id: UNARMED_STRIKE,
      name: "Unarmed Strike",
      kind: "melee",
      bonus: mods.str + derived.proficiencyBonus,
      damage: [{ amount: Math.max(0, 1 + mods.str), type: "bludgeoning" }],
      reach: BASE_REACH,
    }
  }
  const weapon = equipmentById.get(weaponId)
  if (weapon?.kind !== "weapon") throw new Error(`"${weaponId}" is not a weapon`)
  const magic = magicWeaponOf(sheet, weaponId)
  const properties: readonly string[] = weapon.properties ?? []
  const isFinesse = properties.includes("finesse") || !!magic?.finesse
  const natural: AbilityId = weapon.attackType === "ranged" ? "dex" : "str"
  const ability: AbilityId = isFinesse ? (mods.dex > mods.str ? "dex" : "str") : natural
  // Bracers of Archery train their wearer with the Longbow and Shortbow (./item-effects); Sun Blade trains Shortsword wielders.
  const altTrained = (magic?.altProficiencies ?? []).some((altId) => {
    const alt = equipmentById.get(altId)
    return alt?.kind === "weapon" && trainedWith(derived.weaponProficiencies, alt)
  })
  const trained = trainedWith(derived.weaponProficiencies, weapon) || altTrained || itemTrainsWith(sheet, weapon.id)
  // Fighting Style feats. Archery: +2 to attack rolls with Ranged weapons. Great Weapon Fighting: a 1 or 2 on a damage
  // die of a Melee weapon held in two hands counts as 3. The engine holds no hands, so it takes a Two-Handed weapon,
  // whose damage it rolls, and leaves a Versatile one, whose one-handed damage it rolls.
  const feats = derived.feats.map((id) => featById.get(id))
  const archery = weapon.attackType === "ranged" ? feats.reduce((sum, feat) => sum + (feat?.attackBonus?.weapon === "ranged" ? feat.attackBonus.bonus : 0), 0) : 0
  const floor =
    weapon.attackType === "melee" && properties.includes("two-handed") ? feats.find((feat) => feat?.damageDieMinimum && feat.damageDieMinimum.weapon === "melee")?.damageDieMinimum?.minimum : undefined
  const damage: DamagePart = weapon.damage.dice
    ? { dice: signed(weapon.damage.dice, mods[ability]), type: weapon.damage.type, ...(floor ? { floor } : {}) }
    : { amount: Math.max(0, (weapon.damage.amount ?? 0) + mods[ability]), type: weapon.damage.type }
  return {
    id: weapon.id,
    name: weapon.name,
    kind: weapon.attackType === "ranged" ? "ranged" : properties.includes("thrown") ? "melee-or-ranged" : "melee",
    bonus: mods[ability] + (trained ? derived.proficiencyBonus : 0) + archery,
    damage: [damage],
    // A melee weapon reaches 5 feet, and the Reach property adds 5: a Glaive reaches 10. A Ranged or Thrown one has its range.
    ...(weapon.attackType === "melee" ? { reach: BASE_REACH + properties.reduce((sum, id) => sum + (weaponPropertyById.get(id)?.reachBonusFeet ?? 0), 0) } : {}),
    ...(weapon.range ? { range: { normal: weapon.range.normal, long: weapon.range.long } } : {}),
  }
}

/** Named parts that sum to a character's attack bonus, for roll-card tooltips. Returns undefined for unmodified NPC stat blocks. */
export function attackBonusParts(character: Roller, attack: Attack, difficulty?: DifficultyMode): StatPart[] | undefined {
  const sheet = character.sheet
  if (!sheet) {
    const diffPart = foeAttackModifierPart(character, difficulty)
    if (!diffPart) return undefined
    const base = attack.bonus - diffPart.value
    const source = blockOf(character)?.name ?? "Stat block"
    return [{ from: source, value: base }, diffPart]
  }
  const penalties: StatPart[] = []
  const exhaustion = exhaustionOf(character)
  if (exhaustion > 0) penalties.push({ from: "Exhaustion", value: -2 * exhaustion })
  const spellPenalty = d20PenaltyFromSpells(character)
  if (spellPenalty > 0) penalties.push({ from: "Spell", value: -spellPenalty })
  const shape = shapeOf(character)
  if (shape) {
    const base = attack.bonus - penalties.reduce((sum, part) => sum + part.value, 0)
    return [{ from: shape.name, value: base }, ...penalties]
  }
  const derived = deriveSheet(sheet)
  const mods = abilityModifiersWithItemEffects(character, derived.abilityModifiers)
  const label = (id: AbilityId) => abilityById.get(id)?.name ?? id.toUpperCase()
  const magic = magicWeaponOf(sheet, attack.id)
  if (attack.id === UNARMED_STRIKE) {
    const dex = mods.dex > mods.str && attack.bonus === mods.dex + derived.proficiencyBonus + penalties.reduce((sum, part) => sum + part.value, 0)
    const ability: AbilityId = dex ? "dex" : "str"
    const out: StatPart[] = [{ from: label(ability), value: mods[ability] }, { from: "Proficiency", value: derived.proficiencyBonus }, ...penalties]
    return out.reduce((sum, part) => sum + part.value, 0) === attack.bonus ? out : undefined
  }
  const weapon = equipmentById.get(attack.id)
  if (weapon?.kind !== "weapon") return undefined
  const properties: readonly string[] = weapon.properties ?? []
  const natural: AbilityId = weapon.attackType === "ranged" ? "dex" : "str"
  const ability: AbilityId = properties.includes("finesse") ? (mods.dex > mods.str ? "dex" : "str") : natural
  const trained = trainedWith(derived.weaponProficiencies, weapon) || itemTrainsWith(sheet, weapon.id)
  const feats = derived.feats.map((id) => featById.get(id))
  const styleParts: StatPart[] =
    weapon.attackType === "ranged" ? feats.flatMap((feat) => (feat?.attackBonus?.weapon === "ranged" ? [{ from: feat.name, value: feat.attackBonus.bonus }] : [])) : []
  const rest: StatPart[] = [
    ...(trained ? [{ from: "Proficiency", value: derived.proficiencyBonus }] : []),
    ...styleParts,
    ...(magic?.attack ? [{ from: magic.name, value: magic.attack }] : []),
    ...penalties,
  ]
  const restSum = rest.reduce((sum, part) => sum + part.value, 0)
  // Match class overrides that swap the attack ability (Martial Arts Dexterity, Pact of the Blade Charisma, Shillelagh Wisdom).
  const usedAbility = mods[ability] + restSum === attack.bonus ? ability : ((["dex", "cha", "wis", "int"] as const).find((alt) => mods[alt] + restSum === attack.bonus) ?? ability)
  const out: StatPart[] = [{ from: label(usedAbility), value: mods[usedAbility] }, ...rest]
  return out.reduce((sum, part) => sum + part.value, 0) === attack.bonus ? out : undefined
}

/**
 * A hero's attack with the magic weapon they wield in place of a plain one: its name, and its bonus added to the attack
 * roll and to the first damage part. A Longsword +1 at +5 for 1d8 + 3 is "Longsword +1" at +6 for 1d8 + 4. A worn item's
 * bonus to a weapon's damage is added to the same part: Bracers of Archery's 2 with a Longbow. A plain weapon's attack
 * is otherwise as it was.
 */
export function withMagicWeapon(sheet: Sheet, attack: Attack, activeEffects?: readonly SpellEffect[]): Attack {
  const magic = magicWeaponOf(sheet, attack.id)
  const ammo = magicAmmoOf(sheet, attack.id)
  // Defender: transferred bonus reduces weapon attack & damage by the amount shifted to AC.
  const defenderShift = magic?.id === "defender" ? (activeEffects?.find((e) => e.spell === "item:defender:ac")?.amount ?? 0) : 0
  const magicAttack = (magic?.attack ?? 0) - defenderShift
  const magicDamage = (magic?.damage ?? 0) - defenderShift
  const added = magicDamage + (ammo?.damage ?? 0) + itemWeaponDamage(sheet, attack.id)
  const unconditional = (magic?.extraDamage ?? []).filter(
    (entry) => !entry.vsTypes && !entry.rangedOnly && (!entry.whenActive || !!activeEffects?.some((e) => e.spell === entry.whenActive))
  )
  if (!magic && !ammo && !added) return attack
  const [part, ...rest] = attack.damage
  const own = part?.dice ? parseDice(part.dice) : undefined
  const baseType = magic?.retype ?? part?.type ?? "bludgeoning"
  const raised = !part
    ? []
    : own
      ? [{ ...part, dice: signed(`${own.count}d${own.sides}`, own.bonus + added), type: baseType }]
      : [{ ...part, amount: Math.max(0, (part.amount ?? 0) + added), type: baseType }]
  const extras: DamagePart[] = unconditional.map((entry) => ({
    dice: entry.dice,
    type: entry.type === "weapon" ? baseType : entry.type,
  }))
  return {
    ...attack,
    name: magic?.name ?? attack.name,
    kind: magic?.thrown ? "melee-or-ranged" : attack.kind,
    ...(magic?.thrown ? { range: { normal: magic.thrown.normal, long: magic.thrown.long } } : {}),
    bonus: attack.bonus + magicAttack + (ammo?.attack ?? 0),
    damage: [...raised, ...rest, ...extras],
  }
}

/** The mastery property a hero can use with a weapon: the weapon's own, when its kind is one their Weapon Mastery feature names. "vex", or none. */
export function masteryOf(character: Roller, weaponId: string): string | undefined {
  if (!character.sheet?.weaponMasteries?.includes(weaponId)) return undefined
  const weapon = equipmentById.get(weaponId)
  return weapon?.kind === "weapon" ? weapon.mastery : undefined
}

/** A stat block action's id: its name in lower case with dashes. "Tree Club" is "tree-club". */
export const actionId = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

/**
 * The attacks a character can make. A hero's are the weapons on its sheet and an Unarmed Strike. An NPC's are the
 * attack actions its SRD stat block prints, with the damage each deals on a hit. A hero with no sheet has none.
 * Exhaustion takes 2 off each attack's bonus for each level.
 */
export function attacksOf(character: Roller, difficulty?: DifficultyMode): Attack[] {
  const penalty = d20Penalty(character)
  const diffDelta = foeAttackModifier(character, difficulty)
  const totalDelta = diffDelta - penalty
  return totalDelta ? baseAttacks(character).map((attack) => ({ ...attack, bonus: attack.bonus + totalDelta })) : baseAttacks(character)
}

function baseAttacks(character: Roller): Attack[] {
  // A hero in a Beast's shape attacks as its stat block does, and not with the weapons they carry (./shape).
  const shape = shapeOf(character)
  if (shape) return blockAttacks(shape)
  if (character.sheet) {
    const sheet = character.sheet
    const mods = abilityModifiersWithItemEffects(character, deriveSheet(sheet).abilityModifiers)
    const derived = deriveSheet(sheet)
    const attacks = [...(sheet.weapons ?? []), UNARMED_STRIKE].map((weapon) =>
      withMagicWeapon(sheet, attackWithSpells(character, classAttack(character, weaponAttack(sheet, weapon, mods))), character.spellEffects)
    )
    // Shield of the Cavalier: Forceful Bash attack (Prof + Str to hit, 2d6 + 2 + Str Force, push 10 ft & optional Prone).
    if (sheet.shield && (sheet.items ?? []).some((owned) => owned.id === "shield-of-the-cavalier" && owned.attuned)) {
      attacks.push({
        id: "shield-of-the-cavalier-bash",
        name: "Forceful Bash (Shield of the Cavalier)",
        kind: "melee",
        bonus: mods.str + derived.proficiencyBonus,
        damage: [{ dice: signed("2d6", 2 + mods.str), type: "force" }],
        reach: BASE_REACH,
      })
    }
    return attacks
  }
  if (character.type !== "npc") return []
  const monster = blockOf(character)
  return monster ? blockAttacks(monster) : []
}

// The attack actions a stat block prints, with the damage each deals on a hit.
function blockAttacks(monster: Monster): Attack[] {
  return (monster.actions ?? []).flatMap((action) => {
    if (!action.attack) return []
    // A hit's damage. A part with a gate is dealt only when its gate holds, and only a gate the engine can judge: one
    // it cannot (a charge, damage at the start of a later turn) is left out.
    const printed = action.damage ?? []
    const plain = printed.filter((part) => part.on === "hit" && part.type && !part.appliesWhen && !part.unless && !part.timing && part.alternativeTo === undefined)
    const own = (part: (typeof printed)[number]): DamagePart => ({ ...(part.dice ? { dice: part.dice } : { amount: part.amount }), type: part.type as DamageTypeId })
    const gated = printed.flatMap((part): GatedDamage[] => {
      const judged = part.on === "hit" && part.type && part.appliesWhen && !part.unless && !part.timing ? part.appliesWhen : undefined
      const charge = judged ? chargeOf(judged) : undefined
      const when = charge ? "charge" : judged ? gateOf(judged) : undefined
      if (!when) return []
      const replaced = part.alternativeTo === undefined ? undefined : plain.indexOf(printed[part.alternativeTo])
      if (replaced === -1) return []
      return [{ part: own(part), when, ...(replaced === undefined ? {} : { replaces: replaced }), ...(charge ? { charge } : {}) }]
    })
    // What the hit does beyond its damage, when its text is read in full (./hit-riders).
    const read = readRiders(action)
    const riders = "riders" in read ? read.riders : []
    const { reach, range } = action.attack
    return [
      {
        id: actionId(action.name),
        name: action.name,
        kind: action.attack.kind,
        bonus: action.attack.bonus,
        damage: plain.map(own),
        ...(gated.length ? { gated } : {}),
        ...(riders.length ? { riders } : {}),
        // A melee attack that prints no reach reaches 5 feet.
        ...(action.attack.kind !== "ranged" ? { reach: reach ?? BASE_REACH } : {}),
        ...(range ? { range: { normal: range.normal, ...(range.long !== undefined ? { long: range.long } : {}) } } : {}),
      },
    ]
  })
}

/**
 * A character's reach for Opportunity Attacks: the longest of its melee attacks, which is at least 5. A hero holding a
 * Glaive reaches 10. A Hill Giant reaches 10 with its Tree Club.
 */
export const meleeReachOf = (character: Roller): number => Math.max(BASE_REACH, ...attacksOf(character).map((attack) => attack.reach ?? 0))

/** The average of an attack's damage, as the stat block prints it: 1d8 + 3 is 7.5. Gated damage is left out. */
export const averageDamage = (attack: Attack): number =>
  attack.damage.reduce((sum, part) => {
    if (!part.dice) return sum + (part.amount ?? 0)
    const { count, sides, bonus } = parseDice(part.dice)
    return sum + (count * (sides + 1)) / 2 + bonus
  }, 0)

/**
 * What a damage part's gate asks, of those the engine can judge: the attack roll had Advantage, the attacker is
 * Bloodied, the target is Bloodied, or the target is Grappled by the attacker. Read from the gate's printed words. Any
 * other gate is none the engine can judge yet, and its part is left out: a charge of 20 feet in a straight line.
 */
export function gateOf(words: string): DamageGate | undefined {
  if (/\bhad Advantage\b/i.test(words)) return "advantage"
  if (/^if the target is Bloodied$/i.test(words)) return "target-bloodied"
  if (/^if the target is Grappled by the \w+$/i.test(words)) return "grappled-by-attacker"
  if (/^if the (?!target\b)\w+ is Bloodied$/i.test(words)) return "bloodied"
  return undefined
}

/**
 * Whether a part's gate holds as the hit lands. `charged` is the feet the attacker moved straight toward the target
 * immediately before the hit.
 */
function gateHolds(gated: GatedDamage, at: { mode: RollMode; attacker: Roller & { hitPoints?: number }; target: Target; before: number; maximum: number; charged?: number }): boolean {
  switch (gated.when) {
    case "advantage":
      return at.mode === "advantage"
    case "bloodied": {
      const maximum = combatStatsOf(at.attacker)?.hitPointMaximum
      return maximum !== undefined && (at.attacker.hitPoints ?? maximum) * 2 <= maximum
    }
    case "target-bloodied":
      return at.before * 2 <= at.maximum
    case "grappled-by-attacker":
      return (at.target.conditions ?? []).some((entry) => entry.id === "grappled" && entry.source === at.attacker.id)
    case "charge":
      return !!gated.charge && (at.charged ?? 0) >= gated.charge.feet && (!gated.charge.size || noLargerThan(at.target, gated.charge.size))
  }
}

/** The damage a hit deals: the attack's own, with each gated part whose gate holds added, or put in place of the part it replaces. */
export function damageOnHit(attack: Attack, at: Parameters<typeof gateHolds>[1]): DamagePart[] {
  const parts: (DamagePart | undefined)[] = [...attack.damage]
  for (const gated of attack.gated ?? []) {
    if (!gateHolds(gated, at)) continue
    if (gated.replaces === undefined) parts.push(gated.part)
    else parts[gated.replaces] = gated.part
  }
  return parts.filter((part) => part !== undefined)
}

export type AttackResult = {
  /** Every d20 rolled: one, or two with Advantage or Disadvantage. */
  dice: number[]
  /** The die that counts. */
  natural: number
  bonus: number
  total: number
  armorClass: number
  hit: boolean
  /** A 20 on the die: the attack hits whatever the Armor Class, and its damage dice are rolled twice. */
  critical: boolean
  /** The lowest die that scores a Critical Hit, when it is below 20: 19 for a Champion's Improved Critical. */
  criticalFrom?: number
  mode: RollMode
  /** Dice that lasting spells added or took away, each as it fell. `total` includes them. */
  adds?: { from: string; amount: number }[]
}

/**
 * Resolve an attack roll: the d20 plus the attack bonus against the target's Armor Class. A 20 on the die always hits
 * and is a Critical Hit, and so is a 19 for one whose Critical Hits start there (`criticalFrom`). A 1 on the die always
 * misses. Advantage keeps the higher of two dice and Disadvantage the lower.
 */
export function resolveAttack(args: {
  dice: readonly number[]
  bonus: number
  armorClass: number
  mode?: RollMode
  adds?: readonly { from: string; amount: number }[]
  criticalFrom?: number
}): AttackResult {
  const mode = args.mode ?? "normal"
  const needed = mode === "normal" ? 1 : 2
  const dice = args.dice.slice(0, needed)
  if (dice.length < needed) throw new Error(`An attack roll with ${mode === "normal" ? "no Advantage or Disadvantage" : mode} takes ${needed} d20, and ${dice.length} came.`)
  for (const die of dice) if (!Number.isInteger(die) || die < 1 || die > 20) throw new Error(`${die} is not a d20 roll.`)
  const natural = mode === "advantage" ? Math.max(...dice) : mode === "disadvantage" ? Math.min(...dice) : dice[0]
  const total = natural + args.bonus + (args.adds ?? []).reduce((sum, add) => sum + add.amount, 0)
  const from = Math.min(20, args.criticalFrom ?? 20)
  const critical = natural >= from
  return {
    dice,
    natural,
    bonus: args.bonus,
    total,
    armorClass: args.armorClass,
    hit: critical || (natural !== 1 && total >= args.armorClass),
    critical,
    ...(from < 20 ? { criticalFrom: from } : {}),
    mode,
    ...(args.adds?.length ? { adds: [...args.adds] } : {}),
  }
}

/** Dice as the SRD writes them: "2d8 + 5" is two eight-sided dice and 5. */
export function parseDice(formula: string): { count: number; sides: number; bonus: number } {
  const match = /^(\d+)d(\d+)(?: ([+-]) (\d+))?$/.exec(formula)
  if (!match) throw new Error(`"${formula}" is not a dice formula`)
  return { count: Number(match[1]), sides: Number(match[2]), bonus: match[3] ? (match[3] === "-" ? -1 : 1) * Number(match[4]) : 0 }
}

export type DamageRoll = {
  /** Each type's dice as they fell, its flat bonus, and what it comes to. A part never deals less than 0. */
  parts: { type: DamageTypeId; dice: number[]; sides?: number; bonus: number; total: number }[]
  total: number
}

/**
 * Roll an attack's damage. `roll` throws one die of the given size. A Critical Hit rolls every damage die twice and
 * adds the modifier once.
 */
export function rollDamage(damage: readonly DamagePart[], roll: (sides: number) => number, critical = false): DamageRoll {
  const parts = damage.map((part) => {
    if (!part.dice) return { type: part.type, dice: [], bonus: part.amount ?? 0, total: Math.max(0, part.amount ?? 0) }
    const { count, sides, bonus } = parseDice(part.dice)
    const thrown = Array.from({ length: critical ? count * 2 : count }, () => roll(sides))
    for (const die of thrown) if (!Number.isInteger(die) || die < 1 || die > sides) throw new Error(`${die} is not a d${sides} roll.`)
    // Each die as it counts: a 1 or 2 counts as 3 with Great Weapon Fighting.
    const dice = thrown.map((die) => Math.max(die, part.floor ?? 0))
    return { type: part.type, dice, sides, bonus, total: Math.max(0, dice.reduce((sum, die) => sum + die, 0) + bonus) }
  })
  return { parts, total: parts.reduce((sum, part) => sum + part.total, 0) }
}

/** The damage types a character shrugs off, takes half of, or takes double of. */
export type Defenses = { immunities?: readonly DamageTypeId[]; resistances?: readonly DamageTypeId[]; vulnerabilities?: readonly DamageTypeId[] }

/**
 * A character's defenses: a hero's Resistances from its sheet and from a class feature while it lasts (Rage), an NPC's
 * from its stat block. A condition that gives Resistance to all damage, as Petrified does, gives it for every type.
 */
export function defensesOf(character: Bearing): Defenses {
  const own = ownDefenses(character)
  // Immunity a spell on them gives (Mind Blank's Psychic), beside their own.
  const immune = spellDamageImmunities(character)
  const warded = immune.length ? { ...own, immunities: [...new Set([...(own.immunities ?? []), ...immune])] } : own
  return resistsAllDamage(character) ? { ...warded, resistances: damageTypeIds } : warded
}

/**
 * A target's defenses against the damage one deals: theirs, less the Resistances the dealer's damage ignores (Boon of
 * Irresistible Offense's Bludgeoning, Piercing and Slashing).
 */
export function defensesAgainst(target: Bearing, dealer: Bearing | undefined): Defenses {
  const defenses = defensesOf(target)
  const ignored = dealer ? classIgnoredResistances(dealer) : []
  if (!ignored.length || !defenses.resistances?.some((type) => ignored.includes(type))) return defenses
  return { ...defenses, resistances: defenses.resistances.filter((type) => !ignored.includes(type)) }
}

function ownDefenses(character: Bearing): Defenses {
  // A hero in a Beast's shape has the stat block's defenses, and those a class feature gives while it lasts (./shape).
  // Anyone has those a spell on them gives (Protection from Energy).
  const spelled = [...spellResistances(character), ...itemActiveResistances(character)]
  const activeImm = itemActiveImmunities(character)
  const shape = shapeOf(character)
  if (shape)
    return {
      immunities: [...new Set([...(shape.immunities ?? []), ...activeImm])],
      resistances: [...new Set([...(shape.resistances ?? []), ...classResistances(character), ...spelled])],
      vulnerabilities: shape.vulnerabilities,
    }
  if (character.sheet) {
    const derived = deriveSheet(character.sheet)
    const immunities = [...new Set([...derived.immunities, ...activeImm])]
    const vulnerabilities = itemVulnerabilities(character.sheet)
    return {
      ...(immunities.length ? { immunities } : {}),
      resistances: [...new Set([...derived.resistances, ...classResistances(character), ...spelled])],
      ...(vulnerabilities.length ? { vulnerabilities } : {}),
    }
  }
  const monster = character.type === "npc" ? blockOf(character) : undefined
  if (!monster) return {}
  const resistances = spelled.length ? [...new Set([...(monster.resistances ?? []), ...spelled])] : monster.resistances
  const immunities = activeImm.length ? [...new Set([...(monster.immunities ?? []), ...activeImm])] : monster.immunities
  return { immunities, resistances, vulnerabilities: monster.vulnerabilities }
}

/**
 * What a damage roll takes from a target's hit points. Immunity takes a type's damage to 0. Resistance halves it,
 * rounded down, and then Vulnerability doubles it, in that order.
 */
export function damageTaken(damage: DamageRoll, defenses: Defenses = {}): number {
  return damage.parts.reduce((sum, part) => {
    if (defenses.immunities?.includes(part.type)) return sum
    let amount = part.total
    if (defenses.resistances?.includes(part.type)) amount = Math.floor(amount / 2)
    if (defenses.vulnerabilities?.includes(part.type)) amount *= 2
    return sum + amount
  }, 0)
}

/**
 * Extra damage a hero's class features add to a hit, each class's own (./classes): a Rogue's Sneak Attack, a Hunter's
 * Colossus Slayer. `weapon` is the hero's weapon, when the attack is made with one.
 */
function featureDamage(args: Omit<HitArgs, "weapon">): Extra[] {
  const weapon = equipmentById.get(args.attack.id)
  return hitRules().flatMap((rule) => rule.damage?.({ ...args, weapon: weapon?.kind === "weapon" ? weapon : undefined }) ?? [])
}

/** The damage type a class feature has a hit's own damage dealt as, in place of its own (Sacred Weapon's Radiant), or none. */
function featureDamageType(args: Omit<HitArgs, "weapon">): DamageTypeId | undefined {
  const weapon = equipmentById.get(args.attack.id)
  return hitRules().reduce<DamageTypeId | undefined>((found, rule) => found ?? rule.retype?.({ ...args, weapon: weapon?.kind === "weapon" ? weapon : undefined }), undefined)
}

export type Strike = {
  attack: Attack
  /** Class features and feats that added to this hit: "Sneak Attack", "Savage Attacker". */
  features?: string[]
  /** Spells actually paid for on this hit, even if the target dropped before saving. */
  spells?: string[]
  roll: AttackResult
  /** The damage dice as they fell, on a hit. */
  damage?: DamageRoll
  /** What the target lost, after its Immunities, Resistances and Vulnerabilities. 0 on a miss. */
  taken: number
  /** The target's hit points before and after the blow. */
  hitPoints: { before: number; after: number; maximum: number }
  /** What the rules of 0 hit points made of a target the blow left at 0 (./death). */
  fate?: Fate
  /** The species trait that held a target the blow would have dropped to 0 at 1 hit point: "Relentless Endurance". */
  endured?: string
  /** A spell that warded them against death held them at 1 hit point, and ended (Death Ward). */
  warded?: true
  /** A Bardic Inspiration die rolled and added to an attack roll that had missed. The roll's total includes it. */
  inspired?: number
  /** The once-a-turn features this blow used, for the attacker to be marked with (./feature-rules). */
  used?: OncePerTurn[]
  /** Uses of the attacker's features that what rode on the hit spent, by feature id, for the attacker to be charged: a Stunning Strike's Focus Point. */
  spent?: string[]
  /** The target cut the damage with a Reaction, by its id (Uncanny Dodge), and what it would have taken. `taken` is already cut. */
  reduced?: { id: string; from: number }
  /** What rode on the hit once its damage was dealt: a Cunning Strike's Trip and its save. */
  riders?: HitRider[]
  /** Conditions the blow gave: Prone from a Cunning Strike's Trip. */
  conditions?: ConditionChange[]
  /** The hit struck one of the target's illusory duplicates (Mirror Image), which is destroyed: no damage. */
  deflected?: true
  /** Rescues of the target's saves against what rode on the hit that another answered (Countercharm), for the caller to spend on them. */
  rescues?: Rescued[]
  /** Weapon poison coating triggered on hit (./poisons). */
  poison?: PoisonHitResult
  /** Updated attacker sheet when a weapon poison coating hit was consumed or expired. */
  attackerSheet?: Sheet
  /** Temporary Hit Points gained by the attacker from this hit (Sword of Life Stealing). */
  attackerTempHp?: number
  /** Extra magic weapon effect note (e.g. Vorpal Sword decapitation, Mace of Disruption destruction). */
  magicEffect?: string
}

/** Whom an attack is made at: one who stands somewhere, with hit points to lose. */
export type Target = Standing & {
  type: string
  hitPoints?: number
  healthPercent?: number
  dead?: true
  fled?: true
  deathSaves?: DeathSaves
  tempHitPoints?: number
  turnEffects?: readonly TurnEffect[]
}

/** What one attack is made with and against: who, at whom, with which attack, and the dice. */
export type StrikeArgs<T extends Target> = {
  attacker: Standing & { hitPoints?: number; turnEffects?: readonly TurnEffect[] }
  target: T
  weapon: string
  dice: readonly number[]
  mode?: RollMode
  roll: (sides: number) => number
  rules?: DeathRules
  /** The cover the target has from the attacker, which adds to its Armor Class: 2 for half, 5 for three-quarters. */
  cover?: Cover
  /** Everyone in the scene, for the rules that read who stands where: Sneak Attack's ally beside the target. */
  present?: readonly (Standing & { hitPoints?: number; dead?: true; fled?: true })[]
  /** A Bardic Inspiration die the attacker holds. It is rolled on a miss it could turn into a hit, and never on a 1. */
  inspiration?: { die: number }
  /** A Bardic Inspiration die already rolled and applied by the player right on this attack roll. */
  inspiredRoll?: number
  /** Whose turn it is, for the features a hero uses once a turn. */
  turnOf?: string
  /** What class features the attacker chose for this attack: a Cunning Strike's `cunning`. */
  choices?: Record<string, string>
  /** Asked once the damage is known, before it is dealt: a Reaction that cuts it, by its id, and what is taken instead (Uncanny Dodge). */
  reduce?: (taken: number, types: readonly DamageTypeId[]) => { id: string; taken: number } | undefined
  /** Feet the attacker moved straight toward the target immediately before this attack, for a stat block's charge (./hit-riders). */
  charged?: number
  /** Current turn order, used to check 1-minute Basic Poison coating expiry. */
  currentOrder?: number
  /** Two-Weapon Fighting off-hand attack with a Light weapon (strips positive ability mod unless Two-Weapon Fighting feat). */
  offHand?: boolean
  /** Nick mastery used for this Light off-hand attack (marked once per turn). */
  nick?: boolean
  /** Cleave mastery extra melee attack against a second creature within 5 feet of the first (marked once per turn). */
  cleave?: boolean
}

/** An attack rolled and not yet landed: everything decided before the damage, where a reaction to the hit may fall. */
export type RolledAttack = {
  attack: Attack
  roll: AttackResult
  /** A Bardic Inspiration die rolled and added to an attack roll that had missed. The roll's total includes it. */
  inspired?: number
  /** A miss a hero's feature or feat turned or rolled again (./class-rules `attackRescues`), and the roll that missed. The caller spends it. */
  rescued?: { feature: string; first: AttackResult }
}

/**
 * The first half of an attack: the attacker's own weapon or stat block action rolled against the target's Armor Class
 * with its cover. Lasting spells add their dice (Bless). A held Bardic Inspiration die is rolled on a near miss. A hit
 * from within 5 feet on a target who is Paralyzed or Unconscious is a Critical Hit, and a Champion scores one on a 19.
 * Nothing is dealt yet.
 */
/** The ability modifier a hero used to make `attack` (used by Graze and Topple weapon masteries). */
export function attackAbilityModifier(attacker: Roller, attack: Attack): number {
  const sheet = attacker.sheet
  if (!sheet) return 0
  const derived = deriveSheet(sheet)
  const mods = abilityModifiersWithItemEffects(attacker, derived.abilityModifiers)
  const weapon = equipmentById.get(attack.id)
  if (weapon?.kind !== "weapon") return mods.str
  const properties: readonly string[] = weapon.properties ?? []
  const natural: AbilityId = weapon.attackType === "ranged" ? "dex" : "str"
  const ability: AbilityId = properties.includes("finesse") ? (mods.dex > mods.str ? "dex" : "str") : natural
  const parts = attackBonusParts(attacker, attack)
  const abilityPart = parts?.[0]
  if (abilityPart) return abilityPart.value
  return mods[ability]
}

export function rollAttack(args: Omit<StrikeArgs<Target>, "rules" | "present">): RolledAttack {
  const raw = attacksOf(args.attacker).find((entry) => entry.id === args.weapon)
  if (!raw) throw new Error(`${args.attacker.name ?? "The attacker"} has no attack "${args.weapon}".`)
  const attack = args.offHand ? offHandAttack(args.attacker, raw) : args.cleave ? cleaveAttack(args.attacker, raw) : raw
  const stats = combatStatsOf(args.target)
  if (!stats) throw new Error(`${args.target.name ?? "The target"} has no sheet or stat block to attack.`)
  // Lasting spells add their dice to the roll (Bless), or take them away (Bane).
  const magicWeapon = args.attacker.sheet ? magicWeaponOf(args.attacker.sheet, attack.id) : undefined
  // Oathbow: sworn enemy gains no benefit from Half Cover or Three-Quarters Cover.
  const swornEnemy =
    magicWeapon?.id === "oathbow" &&
    !!args.target.id &&
    args.attacker.spellEffects?.some((e) => e.spell === "item:oathbow:sworn" && e.choice === args.target.id)
  const effectiveCover = swornEnemy && (args.cover === "half" || args.cover === "three-quarters") ? "none" : (args.cover ?? "none")
  const isRangedAttack = attack.kind === "ranged" || (attack.kind === "melee-or-ranged" && !isNear(args.attacker, args.target, "melee"))
  const rangedAcBonus = isRangedAttack ? itemRangedArmorClass(args.target.sheet) : 0
  const armorClass = stats.armorClass + coverBonus(effectiveCover) + rangedAcBonus
  const targetType = args.target.type === "npc" ? blockOf(args.target)?.type.toLowerCase() : undefined
  const vsTypeAttack = magicWeapon?.vsTypeBonus && targetType && magicWeapon.vsTypeBonus.vsTypes.includes(targetType) ? magicWeapon.vsTypeBonus.attackDelta : 0
  const rolled = resolveAttack({
    dice: args.dice,
    bonus: attack.bonus + vsTypeAttack + rustWeaponPenalty(args.attacker),
    armorClass,
    mode: args.mode,
    adds: [...rollAdds(args.attacker, "attack-rolls", args.roll), ...attackedAdds(args.attacker, args.target)],
    criticalFrom: criticalFrom(args.attacker),
  })
  // A player-applied Bardic Inspiration die (rolled on the card), or a miss by no more than the held die could add (never on a 1).
  const short = armorClass - rolled.total
  const inspired =
    args.inspiredRoll !== undefined
      ? args.inspiredRoll
      : !rolled.hit && rolled.natural !== 1 && args.inspiration && short <= args.inspiration.die
        ? args.roll(args.inspiration.die)
        : undefined
  const lifted =
    inspired === undefined ? rolled : { ...rolled, total: rolled.total + inspired, hit: rolled.hit || (rolled.natural !== 1 && rolled.total + inspired >= armorClass) }
  // A hero's own feature or feat may still turn a miss (Peerless Aim), and last Heroic Inspiration's reroll.
  const rescue = attackRescued({ attacker: args.attacker, target: args.target, roll: lifted, extra: inspired ?? 0, d20: () => args.roll(20) })
  const settled = rescue?.roll ?? lifted
  const promoted = settled.hit && !settled.critical && criticalWhenHit(args.target, isNear(args.attacker, args.target, attack.kind)) ? { ...settled, critical: true } : settled
  // Adamantine Armor: any Critical Hit against the wearer becomes a normal hit (still hits on a natural 20).
  const roll = promoted.critical && itemBlocksCrits(args.target.sheet) ? { ...promoted, critical: false } : promoted
  return { attack, roll, ...(inspired === undefined ? {} : { inspired }), ...(rescue ? { rescued: { feature: rescue.feature, first: lifted } } : {}) }
}

/** What a class's turn effects on the target add to an attack roll against them (Sundering Blow's 5): the most of each kind. */
function attackedAdds(attacker: Roller & { id?: string }, target: Target): { from: string; amount: number }[] {
  const best = new Map<string, number>()
  for (const effect of target.turnEffects ?? []) {
    const amount = turnEffectRule(effect.id)?.attackedBonus?.(effect, attacker) ?? 0
    if (amount > 0) best.set(effect.id, Math.max(best.get(effect.id) ?? 0, amount))
  }
  return [...best].map(([id, amount]) => ({ from: turnEffectRule(id)?.words?.({ id, by: "", turns: 1 }) ?? id, amount }))
}

/** Whether an attack roll hits whatever the Armor Class: its die scored a Critical Hit, a 20 or a Champion's 19. */
export const hitsAnyway = (roll: AttackResult): boolean => roll.natural >= (roll.criticalFrom ?? 20)

/**
 * A rolled attack read again against a new Armor Class, as a reaction that raises it does (Shield, Parry). A hit whose
 * total is now below it misses. A 20 on the die still hits. A miss stays a miss. A 15 that hit Armor Class 12 misses
 * against 17, and a 20 on the die hits 17 still.
 */
export function againstArmorClass(rolled: RolledAttack, armorClass: number): RolledAttack {
  const { roll } = rolled
  const hit = roll.hit && (hitsAnyway(roll) || roll.total >= armorClass)
  return { ...rolled, roll: { ...roll, armorClass, hit, critical: hit && roll.critical } }
}

/**
 * The second half of an attack: on a hit the damage dice, with the attacker's features (Sneak Attack, Colossus Slayer)
 * and their own spell on this target (Hunter's Mark), against the target's defenses and hit points, by the rules of 0
 * hit points. A stat block's gated damage is dealt only when its gate holds (`damageOnHit`): a Goblin's 1d4 with
 * Advantage. Savage Attacker rolls the weapon's dice twice, once a turn, and keeps the higher. `reduce` may cut what
 * the target takes (Uncanny Dodge). What rides on the hit then falls (a Cunning Strike's Trip). A hit on one with
 * Mirror Image may strike a duplicate, and deal nothing. Magic Weapon adds its bonus to a weapon's damage. `target`
 * comes back as the blow left them.
 */
export function landBlow<T extends Target>(
  args: Pick<StrikeArgs<T>, "attacker" | "target" | "roll" | "rules" | "present" | "turnOf" | "choices" | "reduce" | "charged" | "currentOrder" | "offHand" | "nick" | "cleave">,
  rolled: RolledAttack
): Strike & { target: T } {
  const { attack, roll } = rolled
  const stats = combatStatsOf(args.target)
  if (!stats) throw new Error(`${args.target.name ?? "The target"} has no sheet or stat block to attack.`)
  const before = Math.min(stats.hitPointMaximum, Math.max(0, args.target.hitPoints ?? stats.hitPointMaximum))
  const spent = rolled.inspired === undefined ? {} : { inspired: rolled.inspired }
  const effectiveMastery = args.attacker.sheet ? (classMastery(args.attacker, attack.id, args.choices) ?? masteryOf(args.attacker, attack.id)) : undefined
  if (!roll.hit) {
    const missUsed: OncePerTurn[] = [...(args.nick ? ["nick"] : []), ...(args.cleave ? ["cleave"] : [])]
    // Graze weapon mastery (SRD 5.2.1 p. 90): on a miss, deal damage equal to the attack's ability modifier of the weapon's damage type.
    if (effectiveMastery === "graze" && args.attacker.sheet) {
      const mod = attackAbilityModifier(args.attacker, attack)
      if (mod > 0) {
        const type = attack.damage[0]?.type ?? "slashing"
        const grazeDamage: DamageRoll = { parts: [{ type, dice: [], bonus: mod, total: mod }], total: mod }
        const defenses = defensesAgainst(args.target, args.attacker)
        const full = damageTaken(grazeDamage, defenses)
        const spellReduced = applySpellDamageReduction(args.target, [type], full, args.roll)
        const taken = spellReduced.amount
        const struck = withDamage({ ...spellReduced.target, hitPoints: before }, taken, { critical: false, rules: args.rules, types: typesTaken(grazeDamage, defenses) })
        return {
          attack,
          features: ["Graze"],
          roll,
          damage: grazeDamage,
          taken,
          hitPoints: { before, after: struck.character.hitPoints ?? 0, maximum: stats.hitPointMaximum },
          ...(struck.fate ? { fate: struck.fate } : {}),
          ...(struck.fate === "endures" ? { endured: enduringTraitOf(struck.character)?.name ?? "endurance" } : {}),
          ...(struck.fate === "warded" ? { warded: true as const } : {}),
          ...spent,
          ...(missUsed.length ? { used: missUsed } : {}),
          target: struck.character,
        }
      }
    }
    return {
      attack,
      roll,
      taken: 0,
      hitPoints: { before, after: before, maximum: stats.hitPointMaximum },
      ...(missUsed.length ? { used: missUsed } : {}),
      target: args.target,
      ...spent,
    }
  }
  // A spell on the target may take the hit in their place (Mirror Image: a duplicate, which is destroyed).
  const imaged = deflectedHit(args.target, args.attacker, args.roll)
  if (imaged.deflected) return { attack, roll, taken: 0, hitPoints: { before, after: before, maximum: stats.hitPointMaximum }, target: imaged.character, ...spent, deflected: true }
  // A feature's dice (Sneak Attack), and the attacker's own spell on this target (Hunter's Mark).
  // An ally of the attacker's stands within 5 feet of the target, on their feet and able to act. An ally is one on the
  // attacker's side (./sides): a hero, or an NPC with the party, for a hero.
  const beside = placedOf(args.target)
  const allyBeside =
    !!beside &&
    (args.present ?? []).some((other) => {
      const at = placedOf(other)
      return (
        !!at &&
        other.id !== args.attacker.id &&
        other.id !== args.target.id &&
        sameSide(other, args.attacker) &&
        (other.hitPoints ?? 1) > 0 &&
        !other.dead &&
        !hasFled(other) &&
        !isIncapacitated(other) &&
        within(at, beside, 5)
      )
    })
  const hitArgs = { attacker: args.attacker, attack, roll, allyBeside, hurt: before < stats.hitPointMaximum, turnOf: args.turnOf, choices: args.choices, target: args.target }
  const features = featureDamage(hitArgs)
  const retyped = featureDamageType(hitArgs)
  // Savage Attacker: once a turn, a weapon's damage dice are rolled twice, and the higher is kept.
  const weapon = equipmentById.get(attack.id)?.kind === "weapon"
  const unarmed = attack.id === UNARMED_STRIKE
  // Spells that add to or reduce weapon/unarmed damage: Magic Weapon, Divine Favor (+1d4 Radiant), Enlarge (+1d4), Reduce (-1d4, min 1).
  const spellWeaponMods = weaponDamageFromSpells(args.attacker, { weapon, unarmed })
  const enchanted = spellWeaponMods
    .filter(({ damage: d }) => !d.subtract)
    .map(({ name, damage: d }) => ({
      name,
      damage: {
        ...(d.dice ? { dice: d.dice } : { amount: d.amount ?? 0 }),
        type: d.type ?? attack.damage[0]?.type ?? "force",
      },
    }))
  const weakSides = weakeningDamageDieSides(args.attacker)
  const damageReductions = [
    ...spellWeaponMods.filter(({ damage: d }) => d.subtract),
    ...(weakSides > 0 ? [{ name: "Weakening Breath", damage: { dice: `1d${weakSides}`, subtract: true as const } }] : []),
  ]
  // Conditional magic weapon extra damage against matching creature types, ranged throws, and nat-20 riders.
  const magicWeapon = args.attacker.sheet ? magicWeaponOf(args.attacker.sheet, attack.id) : undefined
  const magicAmmo = args.attacker.sheet ? magicAmmoOf(args.attacker.sheet, attack.id) : undefined
  const targetMonsterType = args.target.type === "npc" ? blockOf(args.target)?.type.toLowerCase() : undefined
  const targetMonsterBlock = args.target.type === "npc" ? blockOf(args.target) : undefined
  const isRangedThrow = attack.kind === "ranged" || (attack.kind === "melee-or-ranged" && !isNear(args.attacker, args.target, "melee"))
  const baseType = attack.damage[0]?.type ?? "bludgeoning"
  const slayerExtra: Extra[] = []
  if (magicWeapon) {
    for (const entry of magicWeapon.extraDamage) {
      if (entry.whenActive && !args.attacker.spellEffects?.some((e) => e.spell === entry.whenActive)) continue
      if (entry.rangedOnly && !isRangedThrow) continue
      if (entry.vsTypes && (!targetMonsterType || !entry.vsTypes.includes(targetMonsterType))) continue
      if (!entry.vsTypes && !entry.rangedOnly) continue // already added unconditionally in withMagicWeapon
      slayerExtra.push({
        name: magicWeapon.name,
        damage: { dice: entry.dice, type: entry.type === "weapon" ? baseType : entry.type },
      })
    }
    if (magicWeapon.vsTypeBonus && targetMonsterType && magicWeapon.vsTypeBonus.vsTypes.includes(targetMonsterType)) {
      slayerExtra.push({ name: magicWeapon.name, damage: { amount: magicWeapon.vsTypeBonus.damageDelta, type: baseType } })
    }
    if (magicWeapon.id === "oathbow" && args.target.id && args.attacker.spellEffects?.some((e) => e.spell === "item:oathbow:sworn" && e.choice === args.target.id)) {
      slayerExtra.push({ name: magicWeapon.name, damage: { dice: "3d6", type: "piercing" } })
    }
  }
  if (args.attacker.spellEffects?.some((e) => e.spell === "item:helm-of-brilliance:flames") && attack.id !== "unarmed-strike") {
    slayerExtra.push({ name: "Helm of Brilliance", damage: { dice: "1d6", type: "fire" } })
  }
  let nat20TempHpAmount = 0
  let nat20Exhaustion = 0
  let nat20Decapitate = false
  let nat20DestroyThreshold: { vsTypes: string[]; maxHp: number } | undefined
  if (magicWeapon?.onNat20 && roll.natural === 20) {
    const n20 = magicWeapon.onNat20
    const excluded = !!(n20.excludeTypes && targetMonsterType && n20.excludeTypes.includes(targetMonsterType))
    if (!excluded) {
      if (n20.decapitateOrExtra) {
        const targetDef = defensesAgainst(args.target, args.attacker)
        const immuneSlashing = !!targetDef.immunities?.includes("slashing")
        const hasLegendaryResistance = !!targetMonsterBlock?.traits?.some((t) => /legendary resistance/i.test(t.name))
        if (!immuneSlashing && !hasLegendaryResistance) {
          nat20Decapitate = true
        } else {
          slayerExtra.push({ name: magicWeapon.name, damage: { amount: n20.decapitateOrExtra, type: n20.type } })
        }
      } else {
        const amt = n20.vsTypes && targetMonsterType && n20.vsTypes.includes(targetMonsterType) && n20.vsTypeAmount ? n20.vsTypeAmount : (n20.amount ?? 0)
        if (amt > 0) {
          slayerExtra.push({ name: magicWeapon.name, damage: { amount: amt, type: n20.type } })
          if (n20.tempHpFromDamage) nat20TempHpAmount = amt
        }
        if (n20.exhaustion) nat20Exhaustion = n20.exhaustion
        if (n20.destroyVsTypesAtOrBelow) nat20DestroyThreshold = n20.destroyVsTypesAtOrBelow
      }
    }
  }
  // The mark's die may be another by the attacker's feature (Foe Slayer's d10).
  const extra = [...features, ...markDamage(args.attacker.id, args.target, (spellId) => classMarkDie(args.attacker, spellId)), ...enchanted, ...slayerExtra]
  const savage = weapon && !!args.attacker.sheet && deriveSheet(args.attacker.sheet).feats.includes("savage-attacker") && !usedThisTurn(args.attacker, "savage-attacker", args.turnOf)
  const own = damageOnHit(attack, { mode: roll.mode, attacker: args.attacker, target: args.target, before, maximum: stats.hitPointMaximum, charged: args.charged })
  const dealt = retyped ? own.map((part) => ({ ...part, type: retyped })) : own
  const first = rollDamage(dealt, args.roll, roll.critical)
  const second = savage ? rollDamage(dealt, args.roll, roll.critical) : undefined
  const kept = second && second.total > first.total ? second : first
  const added = rollDamage(
    extra.map((feature) => feature.damage),
    args.roll,
    roll.critical
  )
  let rawParts = [...kept.parts, ...added.parts]
  let rawTotal = kept.total + added.total
  // Reduce spell: subtract 1d4 (not below 1 total damage on a hit).
  if (damageReductions.length && rawTotal > 1) {
    const minus = damageReductions.reduce((sum, entry) => {
      const part: DamagePart = entry.damage.dice ? { dice: entry.damage.dice, type: rawParts[0]?.type ?? "bludgeoning" } : { amount: entry.damage.amount ?? 0, type: rawParts[0]?.type ?? "bludgeoning" }
      return sum + rollDamage([part], args.roll, false).total
    }, 0)
    const cut = Math.min(minus, rawTotal - 1)
    if (cut > 0 && rawParts.length) {
      rawTotal -= cut
      rawParts = [{ ...rawParts[0], bonus: rawParts[0].bonus - cut, total: Math.max(0, rawParts[0].total - cut) }, ...rawParts.slice(1)]
    }
  }
  const damage: DamageRoll = { parts: rawParts, total: rawTotal }
  const rawDefenses = defensesAgainst(args.target, args.attacker)
  // Vorpal Sword ignores Resistance to Slashing damage; Shield of Missile Attraction grants Resistance to Ranged weapon damage.
  const attackerEq = equipmentById.get(attack.id)
  const isRangedWeaponAttack =
    (attackerEq?.kind === "weapon" && attackerEq.attackType === "ranged") || (attack.kind === "ranged" && !args.attacker.sheet)
  const withShieldResist =
    isRangedWeaponAttack && itemResistsRangedWeapons(args.target.sheet)
      ? { ...rawDefenses, resistances: [...new Set([...(rawDefenses.resistances ?? []), ...damage.parts.map((p) => p.type)])] }
      : rawDefenses
  const defenses =
    magicWeapon?.ignoresResistance && withShieldResist.resistances?.includes(magicWeapon.ignoresResistance)
      ? { ...withShieldResist, resistances: withShieldResist.resistances.filter((r) => r !== magicWeapon.ignoresResistance) }
      : withShieldResist
  const full = damageTaken(damage, defenses)
  const damageTypes = [...new Set(damage.parts.map((part) => part.type))]
  const reduced = full > 0 ? args.reduce?.(full, damageTypes) : undefined
  const afterReduce = reduced ? reduced.taken : full
  const spellReduced = applySpellDamageReduction(args.target, damageTypes, afterReduce, args.roll)
  const taken = spellReduced.amount
  // Acid or Fire taken stops a Troll's Regeneration (./monster-traits).
  let struck = withDamage({ ...spellReduced.target, hitPoints: before }, taken, { critical: roll.critical, rules: args.rules, types: typesTaken(damage, defenses) })
  const used: OncePerTurn[] = [
    ...extra.flatMap((feature) => ("once" in feature && feature.once ? [feature.once] : [])),
    ...(savage ? (["savage-attacker"] as const) : []),
    ...(args.nick ? (["nick"] as const) : []),
    ...(args.cleave ? (["cleave"] as const) : []),
  ]
  const names = [...extra.map((feature) => feature.name), ...(savage ? ["Savage Attacker"] : [])]
  // What rides on the hit falls after the damage: a Cunning Strike's Trip, on a target still up. What it spends of
  // the attacker's (a Stunning Strike's Focus Point) and the once-a-turn mark it leaves are charged to them.
  const riders: HitRider[] = []
  const conditions: ConditionChange[] = []
  const charged: string[] = []
  for (const rule of hitRules()) {
    if (!rule.after) continue
    const rode = rule.after({ attacker: args.attacker, target: struck.character, added: features.map((feature) => feature.name), choices: args.choices, roll: args.roll, attack })
    if (!rode) continue
    struck = { ...struck, character: rode.target }
    riders.push(rode.rider)
    conditions.push(...rode.conditions)
    if (rode.spends) charged.push(rode.spends)
    if (rode.once) used.push(rode.once)
  }
  // Topple weapon mastery (SRD 5.2.1 p. 90): on a hit, target makes a Constitution save (DC 8 + attack ability mod + PB) or falls Prone.
  if (effectiveMastery === "topple" && args.attacker.sheet && !isDown(struck.character) && !struck.character.dead && !hasCondition(struck.character, "prone")) {
    const dc = 8 + attackAbilityModifier(args.attacker, attack) + deriveSheet(args.attacker.sheet).proficiencyBonus
    const saveCheckDef = { kind: "save" as const, ability: "con" as const }
    const modes = saveModesFor(struck.character, saveCheckDef, ["prone"])
    const mode = combineModes(modes.map((m) => m.mode))
    const dice = mode === "normal" ? [args.roll(20)] : [args.roll(20), args.roll(20)]
    const bonus = checkBonus(struck.character, saveCheckDef) + saveBonusFor(struck.character, saveCheckDef)
    const rawSave = resolveCheck({ dice, bonus, dc, mode, adds: rollAdds(struck.character, "saving-throws", args.roll) })
    const answered = answeredSave({
      character: struck.character as Parameters<typeof answeredSave>[0]["character"],
      ability: "con",
      result: rawSave,
      stakes: { conditions: ["prone"] },
      d20: () => args.roll(20),
      present: (args.present ?? []) as Parameters<typeof answeredSave>[0]["present"],
    })
    const finalSave = answered.result
    const given = finalSave.success ? undefined : withCondition(struck.character, { id: "prone" })
    if (given?.given) {
      struck = { ...struck, character: given.character }
      conditions.push({ target: struck.character.id ?? "", condition: "prone" })
    }
    riders.push({ id: "weapon-mastery", effect: "topple", save: saveCheck(finalSave), took: !!given?.given })
  }
  // What a stat block's attack does beyond its damage, after a class's: a Wolf's Prone, a Giant Crab's grapple.
  const block = blockRidersOnHit({
    attacker: args.attacker,
    target: struck.character,
    attack,
    roll: args.roll,
    present: args.present as RiderHeld[] | undefined,
    charged: args.charged,
    mode: roll.mode,
  })
  struck = { ...struck, character: block.target }
  riders.push(...block.riders)
  conditions.push(...block.conditions)
  // Weapon poison coating triggered on Piercing/Slashing hit (./poisons).
  let poison: PoisonHitResult | undefined
  let attackerSheet: Sheet | undefined
  if (args.attacker.sheet?.coated && taken > 0) {
    const coatedHit = applyPoisonOnHit({
      attackerSheet: args.attacker.sheet,
      target: struck.character,
      weaponId: attack.id,
      dealtDamageTypes: [...new Set(damage.parts.map((part) => part.type))],
      roll: args.roll,
      damageAfterDefenses: (amount, type) => damageTaken({ parts: [{ type, dice: [], bonus: amount, total: amount }], total: amount }, defenses),
      rollDice: (dice) => rollDamage([{ dice, type: "poison" }], args.roll).total,
      currentOrder: args.currentOrder,
    })
    if (coatedHit) {
      struck = { ...struck, character: coatedHit.target as typeof struck.character }
      attackerSheet = coatedHit.attackerSheet
      poison = coatedHit.result
      conditions.push(...coatedHit.result.conditions)
    }
  }
  let attackerTempHp: number | undefined
  let magicEffect: string | undefined
  if (nat20TempHpAmount > 0) {
    const necroticDef = defenses.immunities?.includes("necrotic") ? 0 : defenses.resistances?.includes("necrotic") ? Math.floor(nat20TempHpAmount / 2) : nat20TempHpAmount
    if (necroticDef > 0) attackerTempHp = necroticDef
  }
  if (nat20Exhaustion > 0 && !struck.character.dead) {
    let gaveAny = false
    for (let i = 0; i < nat20Exhaustion; i++) {
      const gave = withCondition(struck.character, { id: "exhaustion" })
      if (gave.given) {
        struck = { ...struck, character: gave.character }
        gaveAny = true
      }
    }
    if (gaveAny) conditions.push({ target: struck.character.id ?? "", condition: "exhaustion" })
  }
  if (nat20Decapitate && !struck.character.dead) {
    struck = withDamage(struck.character, (struck.character.hitPoints ?? 0) + stats.hitPointMaximum, { rules: args.rules })
    magicEffect = `${magicWeapon?.name ?? "Vorpal Sword"} severs the target's head!`
  }
  if (nat20DestroyThreshold && targetMonsterType && nat20DestroyThreshold.vsTypes.includes(targetMonsterType) && !struck.character.dead && (struck.character.hitPoints ?? 0) <= nat20DestroyThreshold.maxHp) {
    struck = withDamage(struck.character, (struck.character.hitPoints ?? 0) + stats.hitPointMaximum, { rules: args.rules })
    magicEffect = `${magicWeapon?.name ?? "Mace of Smiting"} destroys the Construct!`
  }
  // Nat-20 save-or-slay weapons (Nine Lives Stealer, Hammer of Thunderbolts Giant's Bane).
  if (magicWeapon?.onNat20?.saveOrSlay && roll.natural === 20 && !struck.character.dead) {
    const sos = magicWeapon.onNat20.saveOrSlay
    const excluded = !!(sos.excludeTypes && targetMonsterType && sos.excludeTypes.includes(targetMonsterType))
    const typeOk = !sos.vsTypes || (!!targetMonsterType && sos.vsTypes.includes(targetMonsterType))
    const hpOk = sos.maxHp === undefined || before <= sos.maxHp
    const gearOk =
      !sos.requiresItem ||
      (!!args.attacker.sheet && sos.requiresItem.some((reqId) => (args.attacker.sheet?.items ?? []).some((owned) => owned.id === reqId && owned.attuned)))
    if (!excluded && typeOk && hpOk && gearOk) {
      const saveCheckDef = { kind: "save" as const, ability: sos.ability }
      const modes = saveModesFor(struck.character, saveCheckDef, [])
      const mode = combineModes(modes.map((m) => m.mode))
      const dice = mode === "normal" ? [args.roll(20)] : [args.roll(20), args.roll(20)]
      const bonus = checkBonus(struck.character, saveCheckDef) + saveBonusFor(struck.character, saveCheckDef)
      const saveRes = resolveCheck({ dice, bonus, dc: sos.dc, mode, adds: rollAdds(struck.character, "saving-throws", args.roll) })
      if (!saveRes.success) {
        struck = withDamage(struck.character, (struck.character.hitPoints ?? 0) + stats.hitPointMaximum, { rules: args.rules })
        magicEffect = `${magicWeapon.name} slays the target instantly!`
      }
      riders.push({ id: magicWeapon.id, effect: "slay", save: saveCheck(saveRes), took: !saveRes.success })
    }
  }
  // Magic weapon on-hit saving throws (Giant Slayer, Sword of Wounding, Mace of Disruption, Dagger of Venom).
  if (magicWeapon?.hitSave && !struck.character.dead && !isDown(struck.character)) {
    const hs = magicWeapon.hitSave
    const activeOk = !hs.whenActive || !!args.attacker.spellEffects?.some((e) => e.spell === hs.whenActive)
    const typeOk = !hs.vsTypes || (!!targetMonsterType && hs.vsTypes.includes(targetMonsterType))
    const hpOk = hs.maxHpAfter === undefined || (struck.character.hitPoints ?? 0) <= hs.maxHpAfter
    if (activeOk && typeOk && hpOk) {
      const saveCheckDef = { kind: "save" as const, ability: hs.ability }
      const against = hs.onFail === "prone" ? (["prone"] as const) : hs.onFail === "poison-2d10" ? (["poisoned"] as const) : ([] as const)
      const modes = saveModesFor(struck.character, saveCheckDef, [...against])
      const mode = combineModes(modes.map((m) => m.mode))
      const dice = mode === "normal" ? [args.roll(20)] : [args.roll(20), args.roll(20)]
      const bonus = checkBonus(struck.character, saveCheckDef) + saveBonusFor(struck.character, saveCheckDef)
      const saveRes = resolveCheck({ dice, bonus, dc: hs.dc, mode, adds: rollAdds(struck.character, "saving-throws", args.roll) })
      if (!saveRes.success) {
        if (hs.onFail === "prone") {
          const gave = withCondition(struck.character, { id: "prone" })
          if (gave.given) {
            struck = { ...struck, character: gave.character }
            conditions.push({ target: struck.character.id ?? "", condition: "prone" })
          }
        } else if (hs.onFail === "block-healing") {
          const prev = struck.character.spellEffects ?? []
          struck = {
            ...struck,
            character: {
              ...struck.character,
              spellEffects: [...prev.filter((e) => e.spell !== "item:sword-of-wounding"), { spell: "item:sword-of-wounding", by: args.attacker.id ?? "" }],
            },
          }
          magicEffect = "Target cannot regain Hit Points until it succeeds on a DC 15 Constitution save at the end of its turn."
        } else if (hs.onFail === "destroy") {
          struck = withDamage(struck.character, (struck.character.hitPoints ?? 0) + stats.hitPointMaximum, { rules: args.rules })
          magicEffect = `${magicWeapon.name} destroys the ${targetMonsterType ?? "creature"}!`
        } else if (hs.onFail === "poison-2d10") {
          const pRoll = rollDamage([{ dice: "2d10", type: "poison" }], args.roll)
          const pTaken = damageTaken(pRoll, defenses)
          struck = withDamage(struck.character, pTaken, { rules: args.rules, types: ["poison"] })
          const gave = withCondition(struck.character, { id: "poisoned", span: "lasting" })
          if (gave.given) {
            struck = { ...struck, character: gave.character }
            conditions.push({ target: struck.character.id ?? "", condition: "poisoned" })
          }
        }
      } else if (hs.onSuccess === "frightened") {
        const gave = withCondition(struck.character, { id: "frightened", source: args.attacker.id, span: "turn" })
        if (gave.given) {
          struck = { ...struck, character: gave.character }
          conditions.push({ target: struck.character.id ?? "", condition: "frightened" })
        }
      }
      riders.push({ id: magicWeapon.id, effect: hs.onFail, save: saveCheck(saveRes), took: !saveRes.success })
    }
  }
  // Ammunition of Slaying: DC 17 Con save for 6d10 Force (half on success) vs matching creature type.
  let slayingExtraTaken = 0
  if (magicAmmo?.slaying && taken > 0 && targetMonsterType === magicAmmo.slaying.creatureType && !struck.character.dead) {
    const saveCheckDef = { kind: "save" as const, ability: "con" as const }
    const modes = saveModesFor(struck.character, saveCheckDef, [])
    const mode = combineModes(modes.map((m) => m.mode))
    const dice = mode === "normal" ? [args.roll(20)] : [args.roll(20), args.roll(20)]
    const bonus = checkBonus(struck.character, saveCheckDef) + saveBonusFor(struck.character, saveCheckDef)
    const saveRes = resolveCheck({ dice, bonus, dc: magicAmmo.slaying.dc, mode, adds: rollAdds(struck.character, "saving-throws", args.roll) })
    const sRoll = rollDamage([{ dice: magicAmmo.slaying.dice, type: magicAmmo.slaying.type }], args.roll)
    const rawS = saveRes.success ? Math.floor(sRoll.total / 2) : sRoll.total
    slayingExtraTaken = damageTaken({ parts: [{ type: magicAmmo.slaying.type, dice: sRoll.parts[0]?.dice ?? [], bonus: 0, total: rawS }], total: rawS }, defenses)
    struck = withDamage(struck.character, slayingExtraTaken, { rules: args.rules, types: [magicAmmo.slaying.type] })
    riders.push({ id: "ammunition-of-slaying", effect: "slaying", save: saveCheck(saveRes), took: !saveRes.success })
  }
  const totalTaken = taken + (poison?.damageTaken ?? 0) + slayingExtraTaken
  return {
    attack,
    ...(names.length ? { features: names } : {}),
    ...(features.some((f) => f.spell) ? { spells: features.flatMap((f) => f.spell ?? []) } : {}),
    roll,
    damage,
    taken: totalTaken,
    hitPoints: { before, after: struck.character.hitPoints ?? 0, maximum: stats.hitPointMaximum },
    ...(struck.fate ? { fate: struck.fate } : {}),
    ...(struck.fate === "endures" ? { endured: enduringTraitOf(struck.character)?.name ?? "endurance" } : {}),
    ...(struck.fate === "warded" ? { warded: true as const } : {}),
    ...spent,
    ...(used.length ? { used } : {}),
    ...(charged.length ? { spent: charged } : {}),
    ...(reduced ? { reduced: { id: reduced.id, from: full } } : {}),
    ...(riders.length ? { riders } : {}),
    ...(conditions.length ? { conditions } : {}),
    ...(block.spent.length ? { rescues: block.spent } : {}),
    ...(poison ? { poison } : {}),
    ...(attackerSheet ? { attackerSheet } : {}),
    ...(attackerTempHp ? { attackerTempHp } : {}),
    ...(magicEffect ? { magicEffect } : {}),
    target: struck.character,
  }
}

/**
 * One attack, start to finish: `rollAttack`, then `landBlow`. The attacker's own weapon or stat block action against
 * the target's Armor Class, and on a hit the damage dice against the target's defenses and hit points, by the rules of
 * 0 hit points. A hit from within 5 feet on a target who is Paralyzed or Unconscious is a Critical Hit. `roll` throws
 * one damage die of the given size. `target` comes back as the blow left them.
 */
export function strike<T extends Target>(args: StrikeArgs<T>): Strike & { target: T } {
  return landBlow(args, rollAttack(args))
}

/** How a target the blow left at 0 stands, in words: "Thalbern drops to 0 hit points, falls Unconscious and is dying." */
export function fallen(target: string, blow: Strike): string {
  const down = blow.hitPoints.before === 0
  switch (blow.fate) {
    case "dies":
      return down ? `${target} dies.` : `${target} drops to 0 hit points and dies.`
    case "killed":
      return down ? `${target} dies.` : `${target} is killed outright.`
    case "stable":
      return `${target} ${down ? "is" : "drops to 0 hit points and is"} Unconscious and Stable, out of the fight.`
    case "dying":
      return down ? `${target} is at 0 hit points, Unconscious and dying.` : `${target} drops to 0 hit points, falls Unconscious and is dying.`
    default:
      return `${target} is at 0 hit points.`
  }
}

/** A strike in plain words for the game master, who tells it and never changes it: who was hit, how hard, and how they stand. */
export function strikeFacts(attacker: string, target: string, blow: Strike): string {
  const { roll, attack, hitPoints } = blow
  if (blow.deflected)
    return `${attacker}'s ${attack.name} attack HITS (${roll.total} against Armor Class ${roll.armorClass}), but strikes one of ${target}'s illusory duplicates, which is destroyed. ${target} takes no damage.`
  if (!roll.hit) {
    if (blow.taken > 0) {
      const types = [...new Set(blow.damage?.parts.map((part) => part.type) ?? [])].join(" and ")
      const stands = blow.endured
        ? `${target} would drop to 0 hit points and drops to 1 instead, by ${blow.endured}.`
        : blow.warded
          ? wardedWords(target)
          : hitPoints.after === 0
            ? fallen(target, blow)
            : `${target} has ${hitPoints.after} of ${hitPoints.maximum} hit points left${hitPoints.after * 2 <= hitPoints.maximum ? " and is Bloodied" : ""}.`
      return `${attacker}'s ${attack.name} attack on ${target} MISSES (${roll.total} against Armor Class ${roll.armorClass}), but Grazes for ${blow.taken} ${types} damage. ${stands}`
    }
    return `${attacker}'s ${attack.name} attack on ${target} MISSES (${roll.total} against Armor Class ${roll.armorClass}). ${target} takes no damage.`
  }
  const types = [...new Set(blow.damage?.parts.map((part) => part.type) ?? [])].join(" and ")
  const stands = blow.endured
    ? `${target} would drop to 0 hit points and drops to 1 instead, by ${blow.endured}.`
    : blow.warded
      ? wardedWords(target)
      : hitPoints.after === 0
        ? fallen(target, blow)
        : `${target} has ${hitPoints.after} of ${hitPoints.maximum} hit points left${hitPoints.after * 2 <= hitPoints.maximum ? " and is Bloodied" : ""}.`
  const halved = blow.reduced ? (reactionRule(blow.reduced.id)?.damageWords?.(target) ?? "") : ""
  const trip = (blow.riders ?? [])
    .map((rider) =>
      rider.id === STAT_BLOCK_RIDER
        ? blockRiderWords(attacker, target, rider)
        : rider.id === "weapon-mastery" && rider.effect === "topple"
          ? ` ${attacker}'s Topple forces a Constitution save (DC ${rider.save?.dc ?? 0}): ${rider.took ? `${target} fails and falls Prone.` : `${target} succeeds and stays standing.`}`
          : (hitRule(rider.id)?.words?.(attacker, target, rider) ?? "")
    )
    .join("")
  const poisonNote = blow.poison?.fact ?? ""
  return `${attacker}'s ${attack.name} attack on ${target} ${roll.critical ? "is a CRITICAL HIT" : "HITS"}${blow.features?.length ? ` with a ${blow.features.join(" and ")}` : ""} (${roll.total} against Armor Class ${roll.armorClass}) for ${blow.taken} ${types} damage.${halved}${poisonNote} ${stands}${trip}`
}

/** The attack entry for the weapon the character currently holds, if any and still available on their sheet/block. */
export function armedAttackOf(character: Roller & { armedWeapon?: string }): Attack | undefined {
  if (!character.armedWeapon) return undefined
  return attacksOf(character).find((a) => a.id === character.armedWeapon)
}

/** Update `armedWeapon` after attacking with a weapon: thrown weapons leave the hand; unarmed strikes leave it as-is. */
export function withArmedWeapon<T extends Roller & { armedWeapon?: string }>(character: T, weaponId: string, options: { thrown?: boolean } = {}): T {
  if (!weaponId || weaponId === "unarmed-strike") return character
  if (options.thrown) {
    if (character.armedWeapon !== weaponId) return character
    const { armedWeapon: _, ...rest } = character
    return rest as T
  }
  const match = attacksOf(character).find((a) => a.id === weaponId)
  if (!match || character.armedWeapon === match.id) return character
  return { ...character, armedWeapon: match.id }
}

/** Update `armedWeapon` from a story action beat's `ready` cue ("bow", "blade", or "away"). */
export function withReadyWeapon<T extends Roller & { armedWeapon?: string }>(character: T, ready: "bow" | "blade" | "away"): T {
  if (ready === "away") {
    if (!character.armedWeapon) return character
    const { armedWeapon: _, ...rest } = character
    return rest as T
  }
  const own = attacksOf(character).filter((a) => a.id !== "unarmed-strike")
  const wantsRanged = ready === "bow"
  const current = character.armedWeapon ? own.find((a) => a.id === character.armedWeapon) : undefined
  if (current && (wantsRanged ? current.kind === "ranged" : current.kind !== "ranged")) return character
  const picked = own.find((a) => (wantsRanged ? a.kind === "ranged" : a.kind !== "ranged"))
  if (!picked || character.armedWeapon === picked.id) return character
  return { ...character, armedWeapon: picked.id }
}
