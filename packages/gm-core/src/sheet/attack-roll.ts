import { hasFled, isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import type { FollowKey, RequiredAttack, RequiredRoll } from "../validations/roll-requirement-schema"
import { type Acting, attackModesFromActions, hideRoll } from "./actions"
import { attackStockRuling, useOf } from "./ammunition"
import { type Attack, attackBonusParts, attacksOf, averageDamage, masteryOf } from "./attack"
import { cleaveAttack, offHandAttack } from "./two-weapon"
import { combineModes, type RollMode } from "./check"
import { classCovers, classMastery, type FollowRule, followRules, withAdvantageBarred } from "./class-rules"
import { attackModesFrom, cannotAttack, hasCondition, type ModeSource } from "./conditions"
import { deriveSheet } from "./derive"
import { attacksPerAction as attacksPerActionOf, usedThisTurn } from "./feature-rules"
import { floorInPlay } from "./floor-areas"
import { riderBars } from "./hit-riders"
import { itemAttackDefenseModes, itemAttackOffenseModes } from "./item-effects"
import { multiattackAfter } from "./multiattack"
import { shapeOf } from "./shape"
import { areEnemies } from "./sides"
import { type Lighting, obscuredModes } from "./sight"
import { attackReach, type Cover, coverBetween, coverBonus, type Floor, feetBetween, greaterCover, isNear, placedOf, solidWallBetween, type Standing, within } from "./space"
import { attackModesFromSpells } from "./spell-effects"
import { combatStatsOf } from "./stat-block"
import { isUnderwater, underwaterAttackPenalty } from "./underwater"

/**
 * An attack roll the engine asks for, worked out from where everyone stands: the target's Armor Class with its cover,
 * and every Advantage and Disadvantage the rules settle, each with its reason. The read of a turn asks for the first
 * attack of an action this way, and the turn asks for the attacks that follow it the same way (`followingRoll`).
 */

/** One in the scene, as the attack reads them. */
export type InScene = Acting & Standing & { hitPoints?: number; healthPercent?: number; dead?: true; fled?: true; isComplete?: boolean; statBlock?: string }

/** What a turn still holds after the roll it is making: the rest of an Attack action, a class's follow-ups (Horde Breaker), and a Hide. */
export type After = NonNullable<RequiredRoll["after"]>

export type AttackAsk = {
  character: InScene
  target: InScene
  attack: Attack
  /** Everyone in the scene, the roller among them. */
  present: readonly InScene[]
  floor?: Floor
  /** Ambient encounter lighting (./sight). Omitted defaults to "bright". */
  lighting?: Lighting
  /** Explicit underwater flag (otherwise inferred from floor water via ./underwater). */
  underwater?: boolean
  /** The game master's read of the moment, with what gives it. */
  mode?: RollMode
  reason?: string
  /** Cover the story put between them that the place does not hold. */
  cover?: Cover
  /** Advantage or Disadvantage from a feature used this turn: Steady Aim. */
  modes?: readonly ModeSource[]
  /** Feet the roller moved before the attack, for the words of a ruling. */
  moved?: number
  /** Feet the roller moved straight toward the target immediately before the attack, for a stat block's charge (./hit-riders). */
  charged?: number
  /** What class features the attacker chose for this attack, kept on it until the blow lands: a Cunning Strike's `cunning`. */
  choices?: Record<string, string>
  /**
   * The keys of `choices` that give up any Advantage on this roll as their price (Brutal Strike): the roll is made with
   * none, and they are left off a roll that has Disadvantage.
   */
  forgo?: readonly string[]
  /** When true, the player's words throw the weapon ("throws a dagger"); when false, they strike with it in hand (melee only). */
  throws?: boolean
  /** Two-Weapon Fighting extra attack with a Light weapon. */
  offHand?: boolean
  /** Nick mastery used for this Light off-hand attack. */
  nick?: boolean
  /** Cleave mastery extra melee attack against a second creature within 5 feet of the first. */
  cleave?: boolean
  after?: After
}

/** Something the rules of space do not allow, told in the story: an attack out of reach. */
export type Ruling = { name: string; text: string }

/**
 * The roll for one attack from where the attacker stands: out of reach or range, or through total cover, there is
 * none, and a ruling says why. Otherwise the Armor Class with cover, Long Range and an enemy within 5 feet for a ranged
 * attack, the conditions of the two, actions taken (Dodge, Help, Vex), lasting spells, and any feature's own. A
 * choice that forgoes Advantage (`forgo`) takes every Advantage off the roll, and is dropped where it has Disadvantage.
 */
export function attackRequirement(ask: AttackAsk): { roll: RequiredAttack } | { ruling: Ruling } {
  const { character, target, attack, floor } = ask
  const armorClass = combatStatsOf(target)?.armorClass
  if (armorClass === undefined) throw new Error(`${target.name} has no sheet or stat block to attack.`)
  const others = ask.present.filter((other) => other.id !== character.id && !isDead(other) && !hasFled(other))
  const moved = ask.moved ? ` moves ${ask.moved} ${ask.moved === 1 ? "foot" : "feet"} and` : ""
  const feet = floor ? feetBetween(character, target) : undefined
  const band =
    feet === undefined
      ? undefined
      : attackReach({ distance: feet, reach: attack.reach, range: ask.throws === false && attack.reach !== undefined ? undefined : attack.range })
  if (band === "out" && feet !== undefined) {
    const what = attack.range && attack.reach === undefined ? "Range" : "Reach"
    const rounded = Math.round(feet)
    return {
      ruling: { name: `Out Of ${what}`, text: `${character.name}${moved} is ${rounded} ${rounded === 1 ? "foot" : "feet"} from ${target.name}, out of ${what.toLowerCase()} with ${attack.name}. The attack is not made.` },
    }
  }
  // A hero with no ammunition left, or no thrown weapon in hand or within 5 feet, cannot make it (./ammunition).
  const empty = attackStockRuling(character, attack)
  if (empty) return { ruling: empty }
  // A Thrown weapon is thrown at one beyond its reach, or where no floor measures it, when the words throw it.
  const thrown = useOf(attack.id)?.kind === "thrown" && (band === "normal" || band === "long" || (band === undefined && (attack.reach === undefined || !!ask.throws)))
  // Cover, from the solid things and the creatures on the line between the two, by their height. The game master may
  // name cover the place does not hold, and the greater stands. Through total cover no attack is made.
  const from = placedOf(character)
  const aimed = placedOf(target)
  const between = others.flatMap((other) => {
    const at = other.id === target.id || isDown(other) ? undefined : placedOf(other)
    return at ? [at] : []
  })
  // A feature of one present may give the target cover too (Smite of Protection).
  const named = classCovers(target, ask.present).reduce(greaterCover, ask.cover ?? "none")
  // A wall that stands on the floor in play is among its solid things (./floor-areas: Wall of Force).
  const playSolids = floor ? floorInPlay(floor, ask.present).solids : undefined
  const cover = playSolids && from && aimed ? greaterCover(coverBetween(playSolids, from, aimed, between), named) : named
  const meleeBlocked = playSolids && from && aimed && band === "reach" && !thrown && solidWallBetween(playSolids, from.at, aimed.at)
  if (cover === "total" || meleeBlocked) {
    return { ruling: { name: "Total Cover", text: `${character.name}${moved} has no clear line to ${target.name}: something solid stands between them. The attack is not made.` } }
  }
  // A stat block's hold bars some attacks: a grapple holding with every part, an attachment, a held one its Tail spares.
  const barred = riderBars(character, target, attack, ask.present)
  if (barred) return { ruling: { name: "Holding On", text: `${barred} The attack is not made.` } }
  // A ranged attack has Disadvantage at long range, and with an enemy within 5 feet who is up and able to act.
  const ranged = band === "normal" || band === "long"
  const crowded =
    ranged &&
    !!from &&
    others.some((other) => {
      const at = placedOf(other)
      return !!at && areEnemies(other, character) && !isDown(other) && !isIncapacitated(other) && within(from, at, 5)
    })
  // SRD 5.2.1 p. 16 Underwater Combat: ranged weapons auto-miss beyond normal range and have Disadvantage within normal range;
  // melee weapons have Disadvantage without Swim Speed unless dealing Piercing damage. Freedom of Movement exempts both.
  const underwaterCheck = underwaterAttackPenalty({
    attacker: character,
    attack,
    band,
    thrown,
    underwater: isUnderwater(character, { floor, underwater: ask.underwater }),
  })
  if (underwaterCheck.autoMiss) {
    return {
      ruling: {
        name: "Underwater Range",
        text: `${character.name}${moved} cannot hit ${target.name} beyond normal range underwater with ${attack.name}. The attack automatically misses.`,
      },
    }
  }
  const spaced: ModeSource[] = [
    ...(band === "long" ? [{ mode: "disadvantage" as const, from: "Long Range" }] : []),
    ...(crowded ? [{ mode: "disadvantage" as const, from: "Enemy Within 5 Feet" }] : []),
    ...underwaterCheck.modes,
  ]
  const read = ask.mode ?? "normal"
  const found = [
    ...attackModesFrom(character, target, feet === undefined ? attack.kind !== "ranged" : isNear(character, target, attack.kind), ask.present, ask.lighting),
    ...attackModesFromActions(character, target, ask.present, attack),
    ...attackModesFromSpells(character, target),
    ...itemAttackDefenseModes(target),
    ...itemAttackOffenseModes(character, target, attack),
    // Lighting, Darkness, or an area that hides one from the other (./sight).
    ...obscuredModes(character, target, ask.present, ask.lighting),
    ...featModes(character, target),
    ...spaced,
    ...(ask.modes ?? []),
  ]
  // A choice that forgoes Advantage goes only with a roll that has no Disadvantage, and takes every Advantage off it.
  const forgone = (ask.forgo ?? []).filter((key) => ask.choices?.[key] !== undefined)
  const hindered = read === "disadvantage" || found.some((source) => source.mode === "disadvantage")
  const forgoes = forgone.length > 0 && !hindered
  const choices = forgone.length && hindered ? Object.fromEntries(Object.entries(ask.choices ?? {}).filter(([key]) => !forgone.includes(key))) : ask.choices
  // No Advantage at all against one whose feature bars it (Elusive).
  const { picked, typed, barred: elusive } = withAdvantageBarred(target, forgoes && read === "advantage" ? "normal" : read, forgoes ? found.filter((source) => source.mode !== "advantage") : found)
  const reasons = [
    ...(picked !== "normal" && ask.reason?.trim() ? [ask.reason.trim()] : []),
    ...typed.map((source) => source.from),
    ...(forgoes ? ["Advantage Forgone"] : []),
    ...(elusive ? [elusive] : []),
  ]
  const counted = cover === "half" || cover === "three-quarters" ? cover : undefined
  const modifierParts = attackBonusParts(character, attack)
  return {
    roll: {
      attack: {
        weapon: attack.id,
        target: target.id,
        ...(counted ? { cover: counted } : {}),
        ...(choices && Object.keys(choices).length ? { choices } : {}),
        // Kept only for an attack whose stat block gives a charge something (./hit-riders).
        ...(ask.charged && charges(attack) ? { charge: ask.charged } : {}),
        ...(thrown ? { thrown: true as const } : {}),
        ...(ask.offHand ? { offHand: true as const } : {}),
        ...(ask.nick ? { nick: true as const } : {}),
        ...(ask.cleave ? { cleave: true as const } : {}),
      },
      rollType: attack.name,
      difficulty: armorClass + coverBonus(cover),
      modifier: attack.bonus,
      ...(modifierParts?.length ? { modifierParts } : {}),
      mode: combineModes([picked, ...typed.map((source) => source.mode)]),
      ...(reasons.length ? { reasons } : {}),
      ...(ask.after && Object.keys(ask.after).length ? { after: ask.after } : {}),
    },
  }
}

// Whether a stat block's attack gives a charge anything: damage, or a condition.
const charges = (attack: Attack): boolean => !!attack.gated?.some((part) => part.charge) || !!attack.riders?.some((rider) => "gate" in rider && rider.gate?.charge !== undefined)

/** Advantage a feat gives an attack: Grappler's on a creature the attacker has Grappled. */
function featModes(attacker: InScene, target: InScene): ModeSource[] {
  if (!attacker.sheet || !deriveSheet(attacker.sheet).feats.includes("grappler")) return []
  const held = (target.conditions ?? []).some((entry) => entry.id === "grappled" && entry.source === attacker.id)
  return held && hasCondition(target, "grappled") ? [{ mode: "advantage", from: "Grappler" }] : []
}

// Whether one can still be attacked: another, up, here, and not one the attacker is Charmed by.
const standing = (attacker: InScene, other: InScene): boolean => other.id !== attacker.id && !isDown(other) && !hasFled(other) && !cannotAttack(attacker, other)

/** Whether one is an enemy the attacker can still attack: of the other side (./sides), up, here, and not one they are Charmed by. A bystander is not. */
export const attackable = (attacker: InScene, other: InScene): boolean => areEnemies(attacker, other) && standing(attacker, other)

/**
 * The roll a turn asks for after one is resolved, or none when the turn is done. What it still holds is on the roll
 * just made (`after`):
 *
 * - The rest of an Attack action. With Extra Attack a hero attacks twice, and Action Surge gives another action's
 *   worth. Each attack is with the same weapon.
 * - The rest of an NPC's Multiattack: each attack with one of the attacks the Multiattack allows for it. Where it
 *   allows several ("in any combination"), the engine takes the best at the target: one with no Disadvantage over one
 *   with it, then the most average damage, then the longest reach.
 * - A class's follow-ups that come with the action's attacks, after the rest of them (./classes): Horde Breaker.
 * - A Hide taken with Cunning Action, and any other follow-up of a class's: the roll, after the rest.
 *
 * An attack of the action or the Multiattack goes at the same target, or once that one is down or out of the weapon's
 * reach or range, at the nearest enemy the weapon reaches from where the attacker stands, with no move (./sides): an
 * NPC who fights beside the heroes goes on to the nearest foe, as a hero does, and a bystander is never taken. With
 * none, the rest is lost. The player throws each d20 as they throw the first.
 */
export function followingRoll(args: { character: InScene; made: RequiredRoll; present: readonly InScene[]; floor?: Floor; lighting?: Lighting; hit?: boolean }): RequiredRoll | undefined {
  const { character, made } = args
  if (isDown(character) || isIncapacitated(character) || hasCondition(character, "incapacitated")) return undefined
  const then = made.after ?? {}
  const next = { ...then }
  if ("attack" in made && made.attack) {
    const own = attacksOf(character)
    const attack = own.find((entry) => entry.id === made.attack.weapon)
    const struck = [...new Set([...(then.struck ?? []), made.attack.target])]
    // Carry unspent per-hit choices (Divine/Searing/Shining Smite, Eldritch Smite, Ensnaring Strike) onto Extra
    // Attacks so a smite declared for the Attack action still lands if the first swing missed (and never fires twice).
    const carried = made.attack.choices
      ? Object.fromEntries(
          Object.entries(made.attack.choices).filter(([key]) => {
            if (key === "smite") return !usedThisTurn(character, "smite", character.id)
            if (key === "eldritch-smite") return !usedThisTurn(character, "eldritch-smite", character.id)
            if (key === "ensnaring") return !usedThisTurn(character, "ensnaring", character.id)
            return false
          })
        )
      : undefined
    const carryChoices = carried && Object.keys(carried).length ? carried : undefined
    const asked = (using: Attack, target: InScene, rest: After, extra?: { offHand?: boolean; nick?: boolean; cleave?: boolean }): RequiredAttack | undefined => {
      const required = attackRequirement({
        character,
        target,
        attack: using,
        present: args.present,
        floor: args.floor,
        lighting: args.lighting,
        after: rest,
        ...(carryChoices && !extra?.offHand && !extra?.cleave ? { choices: carryChoices } : {}),
        ...(extra?.offHand ? { offHand: true } : {}),
        ...(extra?.nick ? { nick: true } : {}),
        ...(extra?.cleave ? { cleave: true } : {}),
      })
      return "roll" in required ? required.roll : undefined
    }
    // Cleave weapon mastery (SRD 5.2.1 p. 90): on a melee hit, once per turn, make an extra melee attack with the same
    // weapon against a second enemy within 5 feet of the first that is also within reach (positive ability mod stripped).
    const effectiveMastery = attack && character.sheet ? (classMastery(character, attack.id, made.attack.choices) ?? masteryOf(character, attack.id)) : undefined
    if (args.hit === true && attack && attack.kind !== "ranged" && !made.attack.cleave && effectiveMastery === "cleave" && !usedThisTurn(character, "cleave", character.id)) {
      const first = args.present.find((other) => other.id === made.attack.target)
      const firstPos = first ? placedOf(first) : undefined
      const cleaveWeapon = cleaveAttack(character, attack)
      const candidates = args.present.filter((other) => {
        if (other.id === made.attack.target || !attackable(character, other)) return false
        const otherPos = placedOf(other)
        if (firstPos && otherPos && !within(firstPos, otherPos, 5)) return false
        return asked(cleaveWeapon, other, {}, { cleave: true }) !== undefined
      })
      const second = nearestEnemy(character, candidates)
      if (second) {
        const roll = asked(cleaveWeapon, second, tidy({ ...next, struck }), { cleave: true })
        if (roll) return roll
      }
    }
    if (!made.after) return undefined
    // The best of some attacks at a target, as the roll for it: no Disadvantage over Disadvantage, avoid ranged in close
    // combat when modes tie (e.g. both Disadvantage in darkness), then the most damage, then the longest reach.
    const closeRanged = (roll: RequiredAttack) => (roll.reasons?.includes("Enemy Within 5 Feet") ? 1 : 0)
    const best = (from: readonly Attack[], target: InScene, rest: After, extra?: { offHand?: boolean; nick?: boolean }): RequiredAttack | undefined =>
      from
        .flatMap((entry) => {
          const roll = asked(entry, target, rest, extra)
          return roll ? [{ entry, roll }] : []
        })
        .sort(
          (a, b) =>
            MODE_RANK[b.roll.mode] - MODE_RANK[a.roll.mode] ||
            closeRanged(a.roll) - closeRanged(b.roll) ||
            averageDamage(b.entry) - averageDamage(a.entry) ||
            (b.entry.reach ?? 0) - (a.entry.reach ?? 0)
        )[0]?.roll
    // The next attack of an action or a Multiattack: the same target while it stands in reach, or the nearest enemy in reach.
    const onward = (from: readonly Attack[], rest: After, extra?: { offHand?: boolean; nick?: boolean }): RequiredAttack | undefined => {
      const reached = (other: InScene) => best(from, other, {}, extra) !== undefined
      const first = args.present.find((other) => other.id === made.attack.target)
      const same = first && standing(character, first) ? first : undefined
      const target =
        same && reached(same)
          ? same
          : nearestEnemy(
              character,
              args.present.filter((other) => attackable(character, other) && reached(other))
            )
      return target && best(from, target, tidy(rest), extra)
    }
    // The rest of the Attack action, with the same weapon.
    if (attack && (then.attacks ?? 0) > 0) {
      const roll = onward([attack], { ...next, attacks: (then.attacks ?? 1) - 1, struck })
      if (roll) return roll
      next.attacks = 0
    }
    // Two-Weapon Fighting / Nick extra attack with a Light weapon.
    if (then.offHand) {
      const base = own.find((entry) => entry.id === then.offHand?.weapon)
      if (base) {
        const off = offHandAttack(character, base)
        const roll = onward([off], { ...next, offHand: undefined, struck }, { offHand: true, ...(then.offHand.nick ? { nick: true } : {}) })
        if (roll) return roll
      }
      next.offHand = undefined
    }
    // The rest of a Multiattack, each attack with one it allows.
    const [slot, ...slots] = then.multiattack ?? []
    if (slot) {
      const roll = onward(
        own.filter((entry) => slot.includes(entry.id)),
        { ...next, multiattack: slots, struck }
      )
      if (roll) return roll
      next.multiattack = undefined
    }
    // A class's follow-ups that come with the attacks: each once, after the rest of them.
    for (const rule of follows().filter((entry) => entry.attack)) {
      if (!attack || !then[rule.key]) continue
      const rest = (extra: After = {}) => tidy({ ...next, attacks: 0, multiattack: undefined, [rule.key]: undefined, ...extra })
      const roll = rule.next({ character, made, attack, struck, present: args.present, floor: args.floor, ask: asked, rest })
      if (roll) return roll
    }
    next.attacks = 0
    next.multiattack = undefined
    for (const rule of follows().filter((entry) => entry.attack)) next[rule.key] = undefined
  }
  // What follows everything else: a Hide.
  const rule = follows().find((entry) => !entry.attack && then[entry.key])
  return rule?.next({
    character,
    made,
    struck: then.struck ?? [],
    present: args.present,
    floor: args.floor,
    ask: () => undefined,
    rest: (extra = {}) => tidy({ ...next, [rule.key]: undefined, ...extra }),
  })
}

/** The Hide action's Stealth check, taken with Cunning Action, after the turn's own roll or as it. */
const HIDE: FollowRule = { key: "hide", first: hideRoll, next: ({ character }) => hideRoll(character) }

// Every follow-up: the classes', then Hide, which follows everything else.
const follows = (): FollowRule[] => [...followRules(), HIDE]

/** A follow-up by its key on `after`: "hide", "horde". */
export const followRule = (key: FollowKey | undefined): FollowRule | undefined => follows().find((rule) => rule.key === key)

// How a roll's mode ranks when the engine picks a weapon: Advantage over none, none over Disadvantage.
const MODE_RANK: Record<RollMode, number> = { advantage: 2, normal: 1, disadvantage: 0 }

// An `after` with nothing left in it left out. A follow-up's key is kept while it is still to come.
function tidy(then: After): After {
  const kept: After = {}
  if (then.attacks) kept.attacks = then.attacks
  if (then.multiattack?.length) kept.multiattack = then.multiattack
  if (then.offHand) kept.offHand = then.offHand
  if (then.moveAfter) kept.moveAfter = then.moveAfter
  for (const rule of follows()) if (rule.attack && then[rule.key]) kept[rule.key] = true
  if (then.struck?.length) kept.struck = then.struck
  for (const rule of follows()) if (!rule.attack && then[rule.key]) kept[rule.key] = true
  return kept
}

/** The nearest of some, from where a character stands. With no floor, the first. */
export function nearestEnemy(character: InScene, from: readonly InScene[]): InScene | undefined {
  const feet = (other: InScene) => feetBetween(character, other) ?? 0
  return [...from].sort((a, b) => feet(a) - feet(b))[0]
}

/**
 * What a turn holds after its first attack: a hero's other attacks of the Attack action, as many actions' worth as the
 * turn has (`actions`, 2 with Action Surge), and the follow-ups their class gives (Horde Breaker), or the rest of an
 * NPC's Multiattack once its first attack is made with `weapon` (./multiattack).
 */
export function attackAfter(character: InScene, options: { actions?: number; weapon?: string } = {}): After {
  // A hero in a Beast's shape attacks as its stat block does: its Multiattack, where it has one (./shape).
  if (!character.sheet || shapeOf(character)) return tidy({ multiattack: options.weapon ? multiattackAfter(character, options.weapon) : [] })
  const attacks = attacksPerActionOf(character) * (options.actions ?? 1) - 1
  const flags = Object.fromEntries(follows().flatMap((rule) => (rule.attack && rule.offer?.(character) ? [[rule.key, true]] : [])))
  return tidy({ attacks, ...flags })
}
