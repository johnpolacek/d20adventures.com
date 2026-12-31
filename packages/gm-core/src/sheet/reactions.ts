import type { DamageTypeId } from "@d20/srd"
import { spellById } from "@d20/srd/spells"
import { z } from "zod"
import { type ActorLike, findCurrentActor, hasFled, isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import { attackModesFromActions } from "./actions"
import {
  type Attack,
  againstArmorClass,
  attacksOf,
  averageDamage,
  defensesOf,
  hitsAnyway,
  landBlow,
  meleeReachOf,
  type RolledAttack,
  rollAttack,
  type Strike,
  strikeFacts,
  type Target,
  UNARMED_STRIKE,
} from "./attack"
import { blockOf } from "./blocks"
import { checkBonus, type CheckResult, combineModes, type RollMode, rollModes } from "./check"
import { attackRescueRule, classAttackModes, classConcentrationModes, criticalHitByClasses, type DamageAnswer, type Featured, hitRules, type Landed, type Reacted, reactionRules, settledByClasses, turnEffectRule } from "./class-rules"
import { attackModesFrom, cannotAttack, hasCondition } from "./conditions"
import { afterHarm, type DeathRules } from "./death"
import { withFeatureUsed, withUsedThisTurn } from "./feature-rules"
import { canSee, type Lighting } from "./sight"
import type { HazardRuntimeState } from "./hazards-state"
import { releasedHolds } from "./hit-riders"
import {
  MONSTER_REACTION_IDS,
  type MonsterReaction,
  type MonsterReactor,
  monsterReactionsOnMove,
  monsterReactionsOnTurnEnd,
  monsterReactionsOnTurnStart,
  readMonsterReactions,
  tryBurstOfIngenuity,
  tryDeflectMissile,
  tryInkCloud,
  tryMonsterSplit,
  tryRedirectAttack,
  tryReflexiveAntennae,
  tryShieldGuardianProtection,
  tryWhirlwindOfSand,
} from "./monster-reactions"
import { reactionsBlockedByMonsterEffect } from "./monster-effects"
import { readiedOf, type ReadyTrigger, withoutReady } from "./ready"
import { withRescueSpent } from "./save-rules"
import { floorInPlay } from "./floor-areas"
import { areEnemies } from "./sides"
import { attackReach, between, type Cover, coverBetween, type Floor, feetBetween, moveToward, opportunityAttackers, type Point, placedOf, pushed, type Standing, sizeOf, solidWallBetween, speedOf, stopShortFor, type Watcher, within } from "./space"
import { cannotOpportunityAttackBySpell, cannotReactBySpell, endConcentration, sanctuaryWardOf, settleConcentration, withSpellEffect } from "./spell-effects"
import { areasForced, areasWalked, type RoundFact } from "./spell-rounds"
import { type CastCost, castCost, castSpell, rollSave, spellsOf, withCastSpent } from "./spells"
import { combatStatsOf } from "./stat-block"
import { type Order, orderSchema, type ReactionId, reactionIds, type SpellEffect, type StandingOrders, type TurnEffect } from "./turn-effect"

/**
 * Reactions by the SRD 5.2.1 rules, as pure functions. A Reaction is an instant response to a trigger, on anyone's
 * turn. Once one is taken, the one who took it takes no other until the start of their next turn. The engine starts
 * everyone's round at once, so a Reaction comes back as the next round begins. Nothing here asks a model or a player:
 * the turn flow offers a reaction, and a standing order answers when no one does.
 */

/** Who may take a Reaction: one who stands somewhere and may have taken one already. */
type Reactor = Standing & { id: string; hitPoints?: number; healthPercent?: number; dead?: true; fled?: true; turnEffects?: readonly TurnEffect[]; spellEffects?: readonly SpellEffect[] }

/** One who may cast a spell as a Reaction: their slots and uses are spent by it. */
type Caster = Reactor & { spellSlots?: readonly number[]; featureUses?: Record<string, number> }

/** Whether a character has taken their Reaction this round. */
export const hasReacted = (character: { turnEffects?: readonly TurnEffect[] }): boolean => !!character.turnEffects?.some((effect) => effect.id === "reacted")

/**
 * Whether a character can take a Reaction now: up, still here, not Incapacitated, not under Slow, and with none taken
 * this round. A Bandit who made an Opportunity Attack this round cannot make another until the next round begins.
 */
export const canReact = (character: Reactor): boolean =>
  !isDown(character) && !hasFled(character) && !isIncapacitated(character) && !hasReacted(character) && !cannotReactBySpell(character) && !reactionsBlockedByMonsterEffect(character)

/** A character who has taken their Reaction. It lasts this round, and the next round's start ends it. */
export function withReaction<T extends Reactor>(character: T): T {
  return { ...character, turnEffects: [...(character.turnEffects ?? []).filter((effect) => effect.id !== "reacted"), { id: "reacted", by: character.id, turns: 1 }] }
}

/**
 * The attack a character makes an Opportunity Attack with: one melee attack, with a weapon or an Unarmed Strike. The
 * attack falls right before the mover leaves the character's reach, so it is made with an attack that reaches that far,
 * the one with the highest average damage. A hero with a Glaive and a Dagger uses the Glaive, which reaches 10 feet. A
 * hero with only a bow uses an Unarmed Strike. An NPC whose stat block prints no melee attack has none.
 */
export function opportunityWeapon(character: Standing): Attack | undefined {
  const reach = meleeReachOf(character)
  const melee = attacksOf(character).filter((attack) => attack.reach !== undefined && attack.reach >= reach)
  return melee.reduce<Attack | undefined>((best, attack) => (!best || averageDamage(attack) > averageDamage(best) ? attack : best), undefined) ?? melee.find((attack) => attack.id === UNARMED_STRIKE)
}

/**
 * Who may make an Opportunity Attack on a move, and with which attack. An enemy of the mover (./sides), who can
 * react, can see the mover, is not Charmed by them, and whose reach the move leaves. No one may when the mover took the
 * Disengage action, Teleports, or is moved without their own movement. A Bandit beside a hero who walks 20 feet away
 * may, with its Scimitar. The same Bandit Blinded, or with its Reaction spent, may not.
 */
export function opportunityAttacks<T extends Reactor>(args: {
  mover: T
  from: Point
  to: Point
  everyone: readonly T[]
  disengaged?: boolean
  forced?: boolean
  teleport?: boolean
  lighting?: Lighting
  floor?: Floor
}): { attacker: T; weapon: string; cover?: "half" | "three-quarters" }[] {
  const { mover } = args
  const playFloor = args.floor ? floorInPlay(args.floor, args.everyone) : undefined
  const moverAt = { at: args.from, size: sizeOf(mover) }
  const watchers = args.everyone.flatMap((other): (Watcher & { other: T; weapon: string; cover?: "half" | "three-quarters" })[] => {
    const placed = placedOf(other)
    const weapon = other.id !== mover.id && placed ? opportunityWeapon(other) : undefined
    if (!placed || !weapon) return []
    const draggedByMover = !args.teleport && !args.forced && (other.conditions ?? []).some((entry) => entry.id === "grappled" && entry.source === mover.id)
    if (draggedByMover) return []
    const calmedIndifferent = (other.spellEffects ?? []).some((e) => e.spell === "calm-emotions" && e.choice === "indifferent")
    const cover: Cover = playFloor ? coverBetween(playFloor.solids, placed, moverAt, [], "space", playFloor.levels) : "none"
    const wallBlocks = playFloor ? cover === "total" || solidWallBetween(playFloor.solids, placed.at, args.from) : false
    return [
      {
        ...placed,
        other,
        weapon: weapon.id,
        ...(cover === "half" || cover === "three-quarters" ? { cover } : {}),
        reach: meleeReachOf(other),
        hostile: !calmedIndifferent && areEnemies(other, mover),
        // A class's turn effect (Open Hand Technique's Addle) or a spell (Shocking Grasp) may bar Opportunity Attacks.
        canReact:
          canReact(other) &&
          !cannotAttack(other, mover) &&
          !cannotOpportunityAttackBySpell(other) &&
          !(other.turnEffects ?? []).some((effect) => turnEffectRule(effect.id)?.barsOpportunityAttacks),
        // Sight: solid walls/sills, Blinded, Invisible, Darkness, fog, Darkvision, Devil's Sight, Blindsight, Truesight, See Invisibility (./sight).
        seesMover: !wallBlocks && canSee(other, mover, args.everyone, args.lighting),
      },
    ]
  })
  const effectDisengaged = (mover.turnEffects ?? []).some((effect) => !!turnEffectRule(effect.id)?.disengages)
  const move = { from: args.from, to: args.to, size: sizeOf(mover), disengaged: args.disengaged || effectDisengaged, forced: args.forced, teleport: args.teleport }
  return opportunityAttackers(move, watchers).map((watcher) => ({
    attacker: watcher.other,
    weapon: watcher.weapon,
    ...(watcher.cover ? { cover: watcher.cover } : {}),
  }))
}

/**
 * An Opportunity Attack made: one melee attack by the usual rules, at the mover as they stand right before they leave
 * the attacker's reach, and the attacker's Reaction is spent. The attacker and the target come back as it left them,
 * with the strike and its facts for the game master.
 */
export function resolveOpportunityAttack<A extends Reactor, T extends Target>(args: {
  attacker: A
  target: T
  weapon: string
  dice: readonly number[]
  roll: (sides: number) => number
  mode?: RollMode
  rules?: DeathRules
  cover?: Cover
  present?: readonly (Standing & { hitPoints?: number; dead?: true; fled?: true })[]
}): { blow: Strike; attacker: A; target: T; fact: string } {
  const rolled = rollAttack(args)
  const { target, ...blow } = landBlow(args, rolled)
  const attacker = args.attacker.name ?? "The attacker"
  // A miss the attacker's feature turned or rolled again (Peerless Aim, Heroic Inspiration) is spent and told.
  const rescue = rolled.rescued && attackRescueRule(rolled.rescued.feature)
  const rescued = rolled.rescued && rescue ? `${rescue.words(attacker, rolled.rescued.first, rolled.roll)} ` : ""
  const spent = rescue ? rescue.spend(args.attacker, undefined) : args.attacker
  return { blow, attacker: withReaction(spent), target, fact: `${attacker} makes an Opportunity Attack. ${rescued}${strikeFacts(attacker, args.target.name ?? "the target", blow)}` }
}

/** What the Shield spell adds to Armor Class, from its typed data: 5. */
export const SHIELD_BONUS = spellById.get("shield")?.ac?.bonus ?? 5

/** Whether the Shield spell is on a character: until the start of their next turn, Magic Missile does them no damage. */
export const immuneToMagicMissile = (character: { spellEffects?: readonly { spell: string }[] }): boolean => !!character.spellEffects?.some((effect) => effect.spell === "shield")

/** A stat block's reaction the engine can run (all 24 SRD 5.2.1 monster reactions). */
export type { MonsterReaction }

/**
 * The reactions an NPC's stat block gives that the engine can run (all 24 SRD 5.2.1 monster reactions, parsed in ./monster-reactions).
 */
export function monsterReactions(character: Caster): MonsterReaction[] {
  return readMonsterReactions(character)
}

// What casting Shield would spend: a hero's slot or free cast, or a stat block's Protective Magic use.
function shieldCost(character: Caster): CastCost | undefined {
  const cast = castCost(character, "shield")
  if ("cost" in cast) return cast.cost
  const magic = monsterReactions(character).find((reaction) => reaction.id === "shield")
  if (!magic || magic.id !== "shield" || magic.left === 0) return undefined
  // A Lich's Protective Magic prints no count: it spends nothing, as a cantrip does.
  return magic.uses === undefined ? { kind: "cantrip" } : { kind: "free", feature: magic.name }
}

/** A reaction that raises Armor Class against a hit: the Armor Class it makes, and whether that turns the hit into a miss. */
export type ArmorOffer = { armorClass: number; matters: boolean }

/**
 * Whether the one hit may cast Shield in answer: they have it prepared, a slot or a free cast to pay for it, their
 * Reaction, and no Shield on them already. `matters` says whether its 5 turns the hit into a miss: the roll is not a
 * 20 on the die and its total is below their Armor Class plus 5. A 14 against Armor Class 12 matters, and a 17 does not.
 * `armorClass` is what to read the roll against again (./attack `againstArmorClass`).
 */
export function shieldOffer(target: Caster, rolled: RolledAttack): (ArmorOffer & { cost: CastCost }) | undefined {
  if (!rolled.roll.hit || !canReact(target) || immuneToMagicMissile(target)) return undefined
  const cost = shieldCost(target)
  if (!cost) return undefined
  const armorClass = rolled.roll.armorClass + SHIELD_BONUS
  return { cost, armorClass, matters: !hitsAnyway(rolled.roll) && rolled.roll.total < armorClass }
}

/**
 * The target after casting Shield: the slot or use spent, the Reaction taken, and the spell on them until their next
 * turn. Its 5 reaches their Armor Class through the engine's lasting spells, against every attack until it ends. The
 * triggering attack, already rolled, is read again with `againstArmorClass`.
 */
export function withShield<T extends Caster>(target: T): T {
  const cost = shieldCost(target)
  if (!cost) throw new Error(`${target.name ?? "This character"} cannot cast Shield.`)
  return withSpellEffect(withReaction(withCastSpent(target, cost)), { spell: "shield", by: target.id, turns: 1 })
}

/**
 * Shield against Magic Missile: "you take no damage from Magic Missile". Each one the darts are aimed at who may cast
 * Shield (`shieldOffer`'s test, with no roll to read) is offered it through `ask`, and it always matters: it turns
 * every dart. Each who takes it spends their slot or use and their Reaction, and bears Shield until their next turn,
 * which keeps the darts off them (./spells `castSpell`). Everyone comes back as it left them, with the reactions taken.
 */
export function shieldAgainstMagicMissile<T extends Caster & { name?: string }>(args: {
  characters: readonly T[]
  casterId: string
  targets: readonly string[]
  ask: Ask
}): { characters: T[]; reactions: ReactionTaken[] } {
  let characters = [...args.characters]
  const reactions: ReactionTaken[] = []
  const caster = characters.find((character) => character.id === args.casterId)
  for (const id of new Set(args.targets)) {
    const target = characters.find((character) => character.id === id)
    if (!caster || !target || target.id === caster.id || !canReact(target) || immuneToMagicMissile(target) || !shieldCost(target)) continue
    const text = `${caster.name ?? "A caster"} casts Magic Missile at ${target.name ?? "them"}. Shield would keep every dart off them.`
    if (!args.ask({ id: "shield", to: target.id, from: caster.id, weapon: "magic-missile", matters: true }, text)) continue
    const shielded = withShield(target)
    characters = characters.map((character) => (character.id === shielded.id ? shielded : character))
    const armorClass = combatStatsOf(shielded)?.armorClass
    reactions.push({
      by: target.id,
      id: "shield",
      name: "Shield",
      text: `${target.name ?? "They"} casts Shield: no damage from Magic Missile${armorClass === undefined ? "" : `, and Armor Class ${armorClass}`} until their next turn.`,
    })
  }
  return { characters, reactions }
}

/**
 * Whether the one hit may Parry: their stat block gives Parry, they can react, and the hit is a melee attack roll. A
 * Dagger thrown from beyond reach is not. `matters` says whether the bonus turns the hit into a miss. A Bandit Captain,
 * Armor Class 15, parries a 16 into a miss against 17, and cannot parry a 20 on the die. The Reaction is spent with
 * `withReaction`. The bonus is against this attack alone, so nothing lasts.
 */
export function parryOffer(target: Caster, rolled: RolledAttack, attacker?: Standing): (ArmorOffer & { bonus: number }) | undefined {
  const parry = monsterReactions(target).find((reaction) => reaction.id === "parry")
  if (!parry || parry.id !== "parry" || !rolled.roll.hit || !canReact(target)) return undefined
  const { attack } = rolled
  const from = attacker && placedOf(attacker)
  const at = placedOf(target)
  const melee = attack.kind === "melee" || (attack.kind === "melee-or-ranged" && (!from || !at || within(from, at, attack.reach ?? 5)))
  if (!melee) return undefined
  const armorClass = rolled.roll.armorClass + parry.bonus
  return { bonus: parry.bonus, armorClass, matters: !hitsAnyway(rolled.roll) && rolled.roll.total < armorClass }
}

export { type Order, orderSchema, type ReactionId, reactionIds, type StandingOrders }

/** Whether a reaction is one the engine knows: everyone's, a class's own (./classes), or a monster stat block's (./monster-reactions). */
export const isReactionId = (id: string): boolean =>
  (reactionIds as readonly string[]).includes(id) ||
  (MONSTER_REACTION_IDS as readonly string[]).includes(id) ||
  reactionRules().some((rule) => rule.id === id)

/** A reaction's id, of those the engine knows. ./turn-effect's takes any id, since the browser does not read the class files. */
export const reactionIdSchema = z.string().refine(isReactionId, { message: "No such reaction" })

/** A hero's standing orders, for the reactions the engine knows. The engine parses them with this as they are set. */
export const standingOrdersSchema = z.partialRecord(reactionIdSchema, orderSchema)

/**
 * The reactions a hero can take, for the sheet and their standing orders: every hero's Opportunity Attack, Shield when
 * it is prepared, and their class's own (./classes): a Rogue's Uncanny Dodge, a College of Lore Bard's Cutting Words.
 * An NPC's are its stat block's.
 */
export function reactionsOf(character: Caster): ReactionId[] {
  if (!character.sheet) return ["opportunity-attack", ...monsterReactions(character).map((reaction) => reaction.id)]
  const prepared = new Set(spellsOf(character).filter((known) => known.prepared).map((known) => known.spell.id))
  return [
    "opportunity-attack",
    ...(prepared.has("shield") ? (["shield"] as const) : []),
    ...(prepared.has("hellish-rebuke") ? (["hellish-rebuke"] as const) : []),
    ...(prepared.has("feather-fall") ? (["feather-fall"] as const) : []),
    ...reactionRules().flatMap((rule) => (rule.has(character) ? [rule.id] : [])),
  ]
}

/** The default orders: take every Opportunity Attack, and the rest only when they matter. A class's reactions are taken when they matter. */
export const DEFAULT_ORDERS: Record<(typeof reactionIds)[number], Order> = {
  "opportunity-attack": "always",
  shield: "when-it-matters",
  parry: "when-it-matters",
  counterspell: "when-it-matters",
  "hellish-rebuke": "when-it-matters",
  "feather-fall": "when-it-matters",
  ready: "always",
}

/**
 * The answer a standing order gives to an offer: always is yes, never is no, and when-it-matters is whether it matters.
 * An Opportunity Attack always matters. With no orders, Shield is cast on a 14 against Armor Class 12 and not on a 17.
 */
export function ordered(orders: StandingOrders | undefined, id: ReactionId, matters: boolean): boolean {
  const order = orders?.[id] ?? DEFAULT_ORDERS[id as keyof typeof DEFAULT_ORDERS] ?? "when-it-matters"
  return order === "always" || (order === "when-it-matters" && (id === "opportunity-attack" || matters))
}

/** An attack roll kept as plain data, as ./attack `resolveAttack` makes it. */
const attackRollSchema = z.strictObject({
  dice: z.array(z.number().int().min(1).max(20)),
  natural: z.number().int().min(1).max(20),
  bonus: z.number().int(),
  total: z.number().int(),
  armorClass: z.number().int(),
  hit: z.boolean(),
  critical: z.boolean(),
  mode: z.enum(rollModes),
  adds: z.array(z.strictObject({ from: z.string(), amount: z.number().int() })).optional(),
})

/**
 * A reaction offered and not yet answered, as the turn flow keeps it while it waits on a player. `to` is who may react
 * and `from` whose act set it off: the mover for an Opportunity Attack, the attacker for Shield, Parry or a class's
 * reaction to a hit (Uncanny Dodge). `weapon` is the reactor's attack for an Opportunity Attack, and the attacker's for
 * the others, whose rolled attack is `roll`. `inspired` is a Bardic Inspiration die already in the roll's total.
 */
export const reactionOfferSchema = z.strictObject({
  id: reactionIdSchema,
  to: z.string(),
  from: z.string(),
  weapon: z.string().optional(),
  roll: attackRollSchema.optional(),
  inspired: z.number().int().optional(),
  /** Whether it matters, so a standing order can answer it. */
  matters: z.boolean(),
})
export type ReactionOffer = z.infer<typeof reactionOfferSchema>

/** The rolled attack an offer holds, made whole again from the attacker who rolled it. None when the offer holds no roll, or the attacker has no such attack. */
export function offeredAttack(offer: ReactionOffer, attacker: Standing): RolledAttack | undefined {
  const attack = offer.roll && attacksOf(attacker).find((entry) => entry.id === offer.weapon)
  if (!attack || !offer.roll) return undefined
  return { attack, roll: offer.roll, ...(offer.inspired !== undefined ? { inspired: offer.inspired } : {}) }
}

/**
 * How an offer is answered while a turn is resolved: taken or not. For an NPC it is the standing order, at once. For a
 * player's hero the turn flow may stop here to ask, and play the turn again from its start when the answer comes.
 * `text` is the offer in words, for the screen.
 */
export type Ask = (offer: ReactionOffer, text: string) => boolean

/** A reaction taken, for the story: who took it, which, and what it did in words. */
export type ReactionTaken = Reacted

type InPlay = Target & Caster & { name: string; hasReplied?: boolean; isComplete?: boolean }

/**
 * A creature's check that succeeds, answered by the reactions of the classes when `ask` says so (./classes): a Bard's
 * Cutting Words may take its die off it, which may turn it into a failure. Saving throws are not answered. Everyone
 * comes back as it left them, with the check as it now stands.
 */
export function checkWithReactions<T extends Reactor & { name: string; featureUses?: Record<string, number>; spellSlots?: readonly number[] }>(args: {
  characters: readonly T[]
  rollerId: string
  result: CheckResult
  roll: (sides: number) => number
  ask: Ask
  save?: boolean
}): { characters: T[]; result: CheckResult; reactions: ReactionTaken[] } {
  const roller = args.characters.find((character) => character.id === args.rollerId)
  if (!roller) return { characters: [...args.characters], result: args.result, reactions: [] }
  // Sphinx of Wonder — Burst of Ingenuity (+2 to a failed check or saving throw of itself or an ally within 30 ft).
  if (!args.result.success) {
    const burst = tryBurstOfIngenuity({
      characters: args.characters as unknown as MonsterReactor[],
      rollerId: args.rollerId,
      result: args.result,
      ask: (to, matters, text) => args.ask({ id: "burst-of-ingenuity", to, from: roller.id, matters }, text),
    })
    if (burst.reaction) {
      return { characters: burst.characters as unknown as T[], result: burst.result, reactions: [burst.reaction] }
    }
    return { characters: [...args.characters], result: args.result, reactions: [] }
  }
  if (args.save) return { characters: [...args.characters], result: args.result, reactions: [] }
  for (const rule of reactionRules()) {
    const answered = rule.onCheck?.({
      characters: args.characters as unknown as Featured[],
      roller: roller as unknown as Featured,
      result: args.result,
      roll: args.roll,
      ask: (to, matters, text) => args.ask({ id: rule.id, to, from: roller.id, matters }, text),
    })
    if (answered) return { characters: answered.characters as unknown as T[], result: answered.result, reactions: [answered.reaction] }
  }
  return { characters: [...args.characters], result: args.result, reactions: [] }
}

/** Whose turn it is among those in play: the first by Initiative who has not finished it. */
const turnOfIn = (characters: readonly unknown[]): string | undefined => findCurrentActor(characters as (ActorLike & { id: string })[])?.id

/**
 * One attack with the reactions that may answer it. The roll is made, the one hit may cast Shield or Parry when they
 * have it and `ask` says so, and the classes' reactions to an attack roll may answer it (a Bard's Cutting Words). The
 * roll is read again against what that makes, and then the blow lands or does not: the one hit may cut its damage once
 * it is known (a Rogue's Uncanny Dodge). Everyone comes back as it left them, the attacker marked with the once-a-turn
 * features the blow used. A Bandit Captain hit by a 16 against Armor Class 15 parries it into a miss against 17, and
 * has no Reaction left this round.
 */
export function attackWithReactions<T extends InPlay>(args: {
  characters: readonly T[]
  attackerId: string
  targetId: string
  weapon: string
  dice: readonly number[]
  roll: (sides: number) => number
  mode?: RollMode
  rules?: DeathRules
  cover?: Cover
  inspiration?: { die: number }
  /** A Bardic Inspiration die already rolled and applied by the player right on this attack roll. */
  inspiredRoll?: number
  /** What class features the attacker chose for this attack: a Cunning Strike's `cunning`. */
  choices?: Record<string, string>
  /** Feet the attacker moved straight toward the target immediately before this attack, for a stat block's charge. */
  charge?: number
  /** Current turn order, used to check 1-minute Basic Poison coating expiry. */
  currentOrder?: number
  /** Two-Weapon Fighting off-hand attack with a Light weapon. */
  offHand?: boolean
  /** Nick mastery used for this Light off-hand attack. */
  nick?: boolean
  /** Cleave mastery extra melee attack against a second creature within 5 feet of the first. */
  cleave?: boolean
  /** Ambient encounter lighting (./sight), for Hellish Rebuke line of sight. */
  lighting?: Lighting
  /** True when the target is underwater (for Giant Octopus Ink Cloud). */
  underwater?: boolean
  ask: Ask
  /** True when this attack is itself a triggered Ready Reaction (prevents nested Ready loops). */
  fromReady?: boolean
}): { characters: T[]; blow: Strike; target: T; reactions: ReactionTaken[] } {
  let characters = [...args.characters]
  const attacker = characters.find((character) => character.id === args.attackerId)
  let targetId = args.targetId
  let target = characters.find((character) => character.id === targetId)
  if (!attacker || !target) throw new Error("The attacker or the one attacked is no longer here.")
  const turnOf = turnOfIn(characters)
  const reactions: ReactionTaken[] = []
  // Goblin Boss — Redirect Attack: before the roll settles, swap with a Small/Medium ally within 5 feet.
  const redirected = tryRedirectAttack({
    characters: characters as unknown as MonsterReactor[],
    attackerId: args.attackerId,
    targetId,
    ask: (to, matters, text) => args.ask({ id: "redirect-attack", to, from: args.attackerId, weapon: args.weapon, matters }, text),
  })
  if (redirected.reaction) {
    characters = redirected.characters as unknown as T[]
    targetId = redirected.targetId
    target = characters.find((character) => character.id === targetId) as T
    reactions.push(redirected.reaction)
  }
  // Sanctuary (SRD 5.2.1, p. 159): any creature targeting a warded creature with an attack roll must pass a Wisdom save or lose the attack.
  const ward = attacker.id !== target.id ? sanctuaryWardOf(target) : undefined
  if (ward) {
    const saved = rollSave({
      target: attacker,
      ability: ward.ability,
      dc: ward.dc,
      d20: () => args.roll(20),
      roll: args.roll,
      characters,
    })
    if (!saved.success) {
      const raw = attacksOf(attacker).find((entry) => entry.id === args.weapon)
      const attack = raw ? (args.offHand ? raw : raw) : attacksOf(attacker)[0]
      const armorClass = combatStatsOf(target)?.armorClass ?? 10
      const stats = combatStatsOf(target)
      const hp = target.hitPoints ?? stats?.hitPointMaximum ?? 0
      const maxHp = stats?.hitPointMaximum ?? hp
      reactions.push({
        by: target.id,
        id: "sanctuary",
        name: "Sanctuary",
        text: `${attacker.name} fails a DC ${ward.dc} Wisdom save (${saved.total}) against ${target.name}'s Sanctuary and loses the attack.`,
      })
      const missed: Strike = {
        attack: attack ?? { id: args.weapon, name: args.weapon, kind: "melee", bonus: 0, damage: [] },
        roll: {
          dice: [...args.dice],
          natural: args.dice[0] ?? 1,
          bonus: attack?.bonus ?? 0,
          total: (args.dice[0] ?? 1) + (attack?.bonus ?? 0),
          armorClass,
          hit: false,
          critical: false,
          mode: args.mode ?? "normal",
        },
        taken: 0,
        hitPoints: { before: hp, after: hp, maximum: maxHp },
      }
      return { characters, blow: missed, target, reactions }
    }
  }
  let rolled = rollAttack({ attacker, target, weapon: args.weapon, dice: args.dice, mode: args.mode, roll: args.roll, cover: args.cover, inspiration: args.inspiration, inspiredRoll: args.inspiredRoll, offHand: args.offHand, nick: args.nick, cleave: args.cleave })
  const offer = (id: ReactionId, matters: boolean, to = targetId): ReactionOffer => ({
    id,
    to,
    from: args.attackerId,
    weapon: args.weapon,
    roll: rolled.roll,
    ...(rolled.inspired !== undefined ? { inspired: rolled.inspired } : {}),
    matters,
  })
  const put = (changed: T) => {
    characters = characters.map((character) => (character.id === changed.id ? changed : character))
  }
  // A miss the attacker's feature turned or rolled again (Peerless Aim, Heroic Inspiration) is spent and told.
  const rescue = rolled.rescued && attackRescueRule(rolled.rescued.feature)
  if (rolled.rescued && rescue) {
    put(rescue.spend(attacker, turnOf))
    reactions.push({ by: attacker.id, id: rescue.feature, name: rescue.name, text: rescue.words(attacker.name, rolled.rescued.first, rolled.roll) })
  }
  const hit = `${attacker.name}'s ${rolled.attack.name} hits ${target.name}: ${rolled.roll.total} against Armor Class ${rolled.roll.armorClass}.`
  const shield = shieldOffer(target, rolled)
  const parry = shield ? undefined : parryOffer(target, rolled, attacker)
  const riposteRx = !shield && !parry && rolled.roll.hit && canReact(target) ? monsterReactions(target).find((r) => r.id === "riposte") : undefined
  const riposteMelee =
    riposteRx &&
    riposteRx.id === "riposte" &&
    (rolled.attack.kind === "melee" || (rolled.attack.kind === "melee-or-ranged" && (!placedOf(attacker) || !placedOf(target) || within(placedOf(attacker)!, placedOf(target)!, rolled.attack.reach ?? 5))))
  let riposteFollow: { weapon: string } | undefined
  if (shield && args.ask(offer("shield", shield.matters), `${hit} Shield would make it Armor Class ${shield.armorClass}.`)) {
    target = withShield(target)
    rolled = againstArmorClass(rolled, shield.armorClass)
    reactions.push({ by: target.id, id: "shield", name: "Shield", text: `${target.name} casts Shield: Armor Class ${shield.armorClass} until their next turn.` })
  } else if (parry && args.ask(offer("parry", parry.matters), `${hit} Parry would make it Armor Class ${parry.armorClass}.`)) {
    target = withReaction(target)
    rolled = againstArmorClass(rolled, parry.armorClass)
    reactions.push({ by: target.id, id: "parry", name: "Parry", text: `${target.name} parries: Armor Class ${parry.armorClass} against this attack.` })
  } else if (riposteRx && riposteRx.id === "riposte" && riposteMelee) {
    const newAc = rolled.roll.armorClass + riposteRx.bonus
    const matters = !hitsAnyway(rolled.roll) && rolled.roll.total < newAc
    if (args.ask(offer("riposte", matters), `${hit} Riposte would make it Armor Class ${newAc}.`)) {
      target = withReaction(target)
      rolled = againstArmorClass(rolled, newAc)
      reactions.push({ by: target.id, id: "riposte", name: riposteRx.name, text: `${target.name} uses Riposte: Armor Class ${newAc} against this attack.` })
      if (!rolled.roll.hit) riposteFollow = { weapon: riposteRx.weapon }
    }
  }
  put(target)
  // Mummy Lord — Whirlwind of Sand (+2 AC, teleport away, Blind enemies within 5 ft of destination).
  if (rolled.roll.hit) {
    const sand = tryWhirlwindOfSand({
      characters: characters as unknown as MonsterReactor[],
      attackerId: args.attackerId,
      targetId,
      rollTotal: rolled.roll.total,
      armorClass: rolled.roll.armorClass,
      natural20: hitsAnyway(rolled.roll),
      ask: (to, matters, text) => args.ask(offer("whirlwind-of-sand", matters, to), text),
    })
    if (sand.reaction && sand.newArmorClass !== undefined) {
      characters = sand.characters as unknown as T[]
      rolled = againstArmorClass(rolled, sand.newArmorClass)
      reactions.push(sand.reaction)
    }
  }
  // Shield Guardian — Protection (+5 AC to an ally within 5 feet, including against the triggering attack).
  if (rolled.roll.hit) {
    const prot = tryShieldGuardianProtection({
      characters: characters as unknown as MonsterReactor[],
      targetId,
      rollTotal: rolled.roll.total,
      armorClass: rolled.roll.armorClass,
      natural20: hitsAnyway(rolled.roll),
      ask: (to, matters, text) => args.ask(offer("protection", matters, to), text),
    })
    if (prot.reaction && prot.newArmorClass !== undefined) {
      characters = prot.characters as unknown as T[]
      rolled = againstArmorClass(rolled, prot.newArmorClass)
      reactions.push(prot.reaction)
    }
  }
  // Pirate Captain — Riposte counter-attack when Riposte turned the hit into a miss.
  if (riposteFollow && !args.fromReady) {
    const captain = characters.find((c) => c.id === targetId) as T
    const liveAttacker = characters.find((c) => c.id === args.attackerId) as T
    const rapier = attacksOf(captain).find((a) => a.id === riposteFollow!.weapon)
    const dist = feetBetween(captain, liveAttacker)
    if (rapier && (dist === undefined || dist <= (rapier.reach ?? 5))) {
      const counter = attackWithReactions({
        characters,
        attackerId: captain.id,
        targetId: liveAttacker.id,
        weapon: rapier.id,
        dice: [args.roll(20)],
        roll: args.roll,
        rules: args.rules,
        ask: args.ask,
        fromReady: true,
      })
      characters = counter.characters
      reactions.push(
        { by: captain.id, id: "riposte", name: "Riposte", text: `${captain.name} ripostes! ${strikeFacts(captain.name, liveAttacker.name, counter.blow)}` },
        ...counter.reactions
      )
    }
  }
  // The classes' reactions to the roll: a Bard of the target's side may take their die off a roll that hits.
  for (const rule of reactionRules()) {
    const answered = rule.onAttackRoll?.({
      characters: characters as unknown as Featured[],
      attacker: attacker as unknown as Featured,
      rolled,
      hit,
      roll: args.roll,
      ask: (to, matters, text) => args.ask(offer(rule.id, matters, to), text),
    })
    if (!answered) continue
    characters = answered.characters as unknown as T[]
    rolled = answered.rolled
    reactions.push(answered.reaction)
  }
  target = characters.find((character) => character.id === targetId) as T
  // The classes' reactions once the damage is known: a Rogue's Uncanny Dodge halves it, or a Stone Giant's Deflect Missile.
  const struckBy = target
  // What the reaction that cut the damage does once the blow has landed (Deflect Attacks' redirect).
  let answer: DamageAnswer | undefined
  let deflectAfterCharacters: T[] | undefined
  let bystanderDamageCharacters: T[] | undefined
  const reduce = (taken: number, types: readonly DamageTypeId[]) => {
    const deflected = tryDeflectMissile({
      characters: characters as unknown as MonsterReactor[],
      attackerId: args.attackerId,
      targetId,
      ranged: rolled.attack.kind === "ranged" || (rolled.attack.kind === "melee-or-ranged" && !!placedOf(attacker) && !!placedOf(struckBy) && !within(placedOf(attacker)!, placedOf(struckBy)!, rolled.attack.reach ?? 5)),
      taken,
      types,
      roll: args.roll,
      rules: args.rules,
      ask: (to, matters, text) => args.ask(offer("deflect-missile", matters, to), text),
    })
    if (deflected.reduced && deflected.reaction) {
      reactions.push(deflected.reaction)
      deflectAfterCharacters = deflected.characters as unknown as T[]
      return { id: "deflect-missile", taken: deflected.taken }
    }
    for (const rule of reactionRules()) {
      const answered = rule.onDamage?.({
        target: struckBy as unknown as Featured,
        attacker: attacker as unknown as Featured,
        taken,
        hit,
        ask: (matters, text) => args.ask(offer(rule.id, matters), text),
        types,
        roll: args.roll,
      })
      if (!answered) continue
      reactions.push(answered.reaction)
      answer = answered.answer
      return { id: rule.id, taken: answered.taken }
    }
    for (const rule of reactionRules()) {
      const answered = rule.onAnyDamage?.({
        characters: characters as unknown as Featured[],
        target: struckBy as unknown as Featured,
        attacker: attacker as unknown as Featured,
        taken,
        hit,
        ask: (to, matters, text) => args.ask(offer(rule.id, matters, to), text),
        types,
        roll: args.roll,
      })
      if (!answered) continue
      reactions.push(answered.reaction)
      bystanderDamageCharacters = answered.characters as unknown as T[]
      return { id: rule.id, taken: answered.taken }
    }
    return undefined
  }
  const { target: struck, ...blow } = landBlow(
    { attacker, target, roll: args.roll, rules: args.rules, present: characters, turnOf, choices: args.choices, reduce, charged: args.charge, currentOrder: args.currentOrder, offHand: args.offHand, nick: args.nick, cleave: args.cleave },
    rolled
  )
  if (deflectAfterCharacters) {
    characters = deflectAfterCharacters.map((c) => (c.id === struck.id ? { ...struck, turnEffects: c.turnEffects } : c))
  } else if (bystanderDamageCharacters) {
    characters = bystanderDamageCharacters.map((c) => (c.id === struck.id ? struck : c))
  } else {
    put(blow.reduced ? withReaction(struck) : struck)
  }
  if (blow.attackerSheet) {
    const currentAttacker = characters.find((character) => character.id === args.attackerId)
    if (currentAttacker) put({ ...currentAttacker, sheet: blow.attackerSheet })
  }
  if (answer && blow.reduced) {
    const answered = answer({ characters: characters as unknown as Featured[], melee: rolled.attack.kind !== "ranged", roll: args.roll })
    characters = answered.characters as unknown as T[]
    if (answered.reaction) reactions.push(answered.reaction)
  }
  // What the attacker's class leaves on the one attacked once the roll hit or missed (Studied Attacks),
  // and on the attacker after a Critical Hit (Champion Remarkable Athlete).
  put(settledByClasses(attacker, characters.find((character) => character.id === targetId) as T, blow.roll.hit))
  if (blow.roll.hit && blow.roll.critical) {
    const critAttacker = characters.find((character) => character.id === args.attackerId)
    if (critAttacker) put(criticalHitByClasses(critAttacker))
  }
  // The once-a-turn features the blow used are marked on the attacker.
  const usedMarks = [...new Set([...(blow.used ?? []), ...(args.nick ? ["nick"] : []), ...(args.cleave ? ["cleave"] : [])])]
  for (const id of usedMarks) put(withUsedThisTurn(characters.find((character) => character.id === args.attackerId) as T, id, turnOf))
  // What answered the target's save against the hit's rider, where another answered it (Countercharm).
  for (const rescued of blow.rescues ?? []) {
    const answerer = characters.find((character) => character.id === rescued.by)
    if (answerer) put(withRescueSpent(answerer, rescued))
  }
  // And what rode on the hit spent of theirs: a Stunning Strike's Focus Point.
  for (const id of blow.spent ?? []) put(withFeatureUsed(characters.find((character) => character.id === args.attackerId) as T & { featureUses?: Record<string, number> }, id))
  // What the hit leaves on everyone once it has landed: a smite's spell slot, and the spell it leaves on the target.
  for (const rule of hitRules()) {
    if (!rule.landed || !blow.features?.length) continue
    characters = rule.landed({ characters: characters as unknown as Landed[], attackerId: args.attackerId, targetId, added: blow.features, choices: args.choices }) as unknown as T[]
  }
  // What the hit does to another once it has dealt its damage (Superior Hunter's Prey), told beside the reactions.
  for (const rule of hitRules()) {
    if (!rule.spills || !blow.features?.length || blow.taken <= 0) continue
    const spilt = rule.spills({
      characters: characters as unknown as (Landed & Target)[],
      attackerId: args.attackerId,
      targetId,
      added: blow.features,
      taken: blow.taken,
      roll: args.roll,
      turnOf,
      rules: args.rules,
    })
    if (!spilt) continue
    characters = spilt.characters as unknown as T[]
    reactions.push(spilt.told)
  }
  // A grapple or an attachment ends as its holder drops (./hit-riders).
  characters = releasedHolds(characters).characters
  // Monster hit/damage reactions: Rust Monster (Reflexive Antennae), Black Pudding / Ochre Jelly (Split), Giant Octopus (Ink Cloud).
  if (blow.roll.hit) {
    const antennae = tryReflexiveAntennae({
      characters: characters as unknown as MonsterReactor[],
      attackerId: args.attackerId,
      targetId,
      roll: args.roll,
      ask: (to, matters, text) => args.ask(offer("reflexive-antennae", matters, to), text),
    })
    if (antennae.reaction) {
      characters = antennae.characters as unknown as T[]
      reactions.push(antennae.reaction)
    }
    // Black Pudding / Ochre Jelly are Immune to Slashing & Lightning, so Split must check on hit even when taken === 0.
    const split = tryMonsterSplit({
      characters: characters as unknown as MonsterReactor[],
      targetId,
      beforeHp: blow.hitPoints.before,
      damageTypes: [...new Set((blow.damage?.parts ?? []).map((p) => p.type))],
      ask: (to, matters, text) => args.ask(offer("split", matters, to), text),
    })
    if (split.reaction) {
      characters = split.characters as unknown as T[]
      reactions.push(split.reaction)
    }
  }
  if (blow.taken > 0) {
    const ink = tryInkCloud({
      characters: characters as unknown as MonsterReactor[],
      monsterId: targetId,
      trigger: "damaged",
      threatId: args.attackerId,
      underwater: args.underwater,
      ask: (to, matters, text) => args.ask(offer("ink-cloud", matters, to), text),
    })
    if (ink.reaction) {
      characters = ink.characters as unknown as T[]
      reactions.push(ink.reaction)
    }
    characters = struckBack({ characters, hurtId: targetId, strikerId: args.attackerId, melee: rolled.attack.kind !== "ranged", taken: blow.taken, args, reactions })
    const rebuked = hellishRebukeOnDamage({
      characters,
      hurtId: targetId,
      strikerId: args.attackerId,
      d20: () => args.roll(20),
      roll: args.roll,
      rules: args.rules,
      ask: args.ask,
      lighting: args.lighting,
    })
    characters = rebuked.characters
    reactions.push(...rebuked.reactions)
  }
  if (!args.fromReady) {
    const readied = triggerReadyActions({
      characters,
      actorId: args.attackerId,
      event: "attacks",
      d20: () => args.roll(20),
      roll: args.roll,
      rules: args.rules,
      ask: args.ask,
      lighting: args.lighting,
    })
    characters = readied.characters
    reactions.push(...readied.reactions)
  }
  const after = characters.find((character) => character.id === targetId) as T
  return { characters, blow, target: after, reactions }
}

/**
 * Trigger any Readied Actions (SRD 5.2.1, p. 187) whose perceivable trigger just occurred (`approaches`, `attacks`,
 * or `casts`). Each eligible readier spends their Reaction to release their readied attack, held spell (requiring
 * unbroken Concentration, no second slot spent), or movement up to their Speed.
 */
export function triggerReadyActions<T extends InPlay>(args: {
  characters: readonly T[]
  actorId: string
  event: Exclude<ReadyTrigger, "acts">
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
  ask: Ask
  lighting?: Lighting
}): { characters: T[]; reactions: ReactionTaken[] } {
  let characters = [...args.characters]
  const reactions: ReactionTaken[] = []
  const actor = () => characters.find((character) => character.id === args.actorId)
  const candidates = characters.filter((other) => other.id !== args.actorId && readiedOf(other))
  for (const candidate of candidates) {
    const triggerer = actor()
    const readier = characters.find((character) => character.id === candidate.id)
    if (!triggerer || isDead(triggerer) || !readier || !canReact(readier)) continue
    const ready = readiedOf(readier)
    if (!ready) continue
    if (ready.trigger !== args.event && ready.trigger !== "acts") continue
    if (ready.target ? ready.target !== triggerer.id : !areEnemies(readier, triggerer)) continue
    if (!canSee(readier, triggerer, characters, args.lighting)) continue
    const offer: ReactionOffer = { id: "ready", to: readier.id, from: triggerer.id, matters: true }
    if (!args.ask(offer, `${triggerer.name} triggers ${readier.name}'s Readied action.`)) continue
    // Spend Reaction and clear the readied turn effect.
    const spentReadier = withReaction(withoutReady(readier))
    characters = characters.map((character) => (character.id === readier.id ? spentReadier : character))
    if (ready.kind === "attack") {
      const weapon = attacksOf(spentReadier).find((entry) => entry.id === ready.weapon)
      if (!weapon) continue
      const gap = feetBetween(spentReadier, triggerer)
      if (gap !== undefined && attackReach({ distance: gap, reach: weapon.reach, range: weapon.range }) === "out") {
        reactions.push({
          by: readier.id,
          id: "ready",
          name: "Readied Action",
          text: `${readier.name} tries to release their Readied ${weapon.name} against ${triggerer.name}, but ${triggerer.name} is out of range.`,
        })
        continue
      }
      const mode = gap !== undefined && attackReach({ distance: gap, reach: weapon.reach, range: weapon.range }) === "long" ? "disadvantage" : "normal"
      const dice = mode === "normal" ? [args.d20()] : [args.d20(), args.d20()]
      const struck = attackWithReactions({
        characters,
        attackerId: readier.id,
        targetId: triggerer.id,
        weapon: weapon.id,
        dice,
        mode,
        roll: args.roll,
        rules: args.rules,
        ask: args.ask,
        lighting: args.lighting,
        fromReady: true,
      })
      characters = struck.characters
      reactions.push({
        by: readier.id,
        id: "ready",
        name: "Readied Action",
        text: `${readier.name} uses their Reaction to unleash their Readied ${weapon.name}: ${strikeFacts(readier.name, triggerer.name, struck.blow)}`,
      })
      reactions.push(...struck.reactions)
      continue
    }
    if (ready.kind === "spell") {
      const spell = spellById.get(ready.spell)
      const heldConc = (spentReadier as { concentration?: { spell: string } }).concentration
      if (!spell || heldConc?.spell !== spell.id) continue
      const cast = castSpell({
        characters: characters as unknown as Parameters<typeof castSpell>[0]["characters"],
        casterId: readier.id,
        spell,
        level: ready.slot,
        targets: [triggerer.id],
        d20: args.d20,
        roll: args.roll,
        rules: args.rules,
        noSlot: true,
      })
      characters = cast.characters as unknown as T[]
      // If the spell itself is not a Concentration spell, end the temporary Ready Concentration once released.
      if (!spell.duration.concentration) {
        const afterCaster = characters.find((character) => character.id === readier.id) as (T & { concentration?: { spell: string } }) | undefined
        if (afterCaster?.concentration?.spell === spell.id) {
          characters = characters.map((character) => {
            if (character.id !== readier.id) return character
            const { concentration: _, ...rest } = character as T & { concentration?: unknown }
            return rest as T
          })
        }
      }
      reactions.push({
        by: readier.id,
        id: "ready",
        name: "Readied Action",
        text: `${readier.name} uses their Reaction to release their Readied ${spell.name} at ${triggerer.name}. ${cast.facts.join(" ")}`.trim(),
      })
      continue
    }
    // Ready move: move up to Speed away from the triggering creature.
    const speed = speedOf(spentReadier) ?? 0
    if (speed > 0 && spentReadier.position && triggerer.position) {
      const dest = pushed(spentReadier.position, triggerer.position, speed)
      characters = characters.map((character) => (character.id === readier.id ? { ...character, position: dest } : character))
      reactions.push({
        by: readier.id,
        id: "ready",
        name: "Readied Action",
        text: `${readier.name} uses their Reaction to move ${speed} feet away from ${triggerer.name}.`,
      })
    }
  }
  return { characters, reactions }
}

const HELLISH_REBUKE_RANGE = 60
const FEATHER_FALL_RANGE = 60
const FEATHER_FALL_LIMIT = 5

/**
 * Whether `hurt` may cast Hellish Rebuke in response to taking damage from `striker`:
 * can react, up, sees `striker` within 60 feet, and can pay for `hellish-rebuke` (slot or species free cast).
 */
export function hellishRebukeOffer<T extends InPlay>(args: {
  hurt: T
  striker: T
  everyone: readonly T[]
  lighting?: Lighting
}): { cost: CastCost; level: number; matters: boolean } | undefined {
  const { hurt, striker, everyone, lighting } = args
  if (hurt.id === striker.id || !canReact(hurt) || isDown(hurt) || isDown(striker) || striker.dead || striker.fled) return undefined
  const from = placedOf(hurt)
  const at = placedOf(striker)
  if (from && at && !within(from, at, HELLISH_REBUKE_RANGE)) return undefined
  if (!canSee(hurt, striker, everyone, lighting)) return undefined
  const paid = castCost(hurt, "hellish-rebuke")
  if (!("cost" in paid)) return undefined
  const level = paid.cost.kind === "slot" || paid.cost.kind === "item" ? paid.cost.level : 1
  const immuneToFire = (defensesOf(striker).immunities ?? []).includes("fire")
  return { cost: paid.cost, level, matters: !immuneToFire }
}

/**
 * Hellish Rebuke (SRD 5.2.1, p. 140): Reaction in response to taking damage from a creature you can see within 60 feet.
 * The striker makes a Dexterity save or takes 2d10 Fire damage (+1d10 per slot level above 1), half on a success.
 */
export function hellishRebukeOnDamage<T extends InPlay>(args: {
  characters: readonly T[]
  hurtId: string
  strikerId: string
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
  ask: Ask
  lighting?: Lighting
}): { characters: T[]; reactions: ReactionTaken[] } {
  const spell = spellById.get("hellish-rebuke")
  const hurt = args.characters.find((character) => character.id === args.hurtId)
  const striker = args.characters.find((character) => character.id === args.strikerId)
  if (!spell || !hurt || !striker) return { characters: [...args.characters], reactions: [] }
  const offer = hellishRebukeOffer({ hurt, striker, everyone: args.characters, lighting: args.lighting })
  if (!offer) return { characters: [...args.characters], reactions: [] }
  const diceCount = 2 + Math.max(0, offer.level - 1)
  const text = `${striker.name} damaged ${hurt.name}. ${hurt.name} may cast Hellish Rebuke (${diceCount}d10 Fire, Dexterity save).`
  if (!args.ask({ id: "hellish-rebuke", to: hurt.id, from: striker.id, matters: offer.matters }, text)) {
    return { characters: [...args.characters], reactions: [] }
  }
  const spent = args.characters.map((character) => (character.id === hurt.id ? withReaction(withCastSpent(character, offer.cost)) : character))
  const cast = castSpell({
    characters: spent,
    casterId: hurt.id,
    spell,
    targets: [striker.id],
    level: offer.level,
    d20: args.d20,
    roll: args.roll,
    rules: args.rules,
    ...(offer.cost.kind !== "slot" && offer.cost.kind !== "item" ? { noSlot: true } : {}),
  })
  const kept = settleConcentration({
    before: spent,
    after: cast.characters.map(afterHarm),
    bonus: (caster) => checkBonus(caster, { kind: "save", ability: "con" }),
    modes: classConcentrationModes,
    d20: args.d20,
    by: hurt.id,
  })
  const concFacts = kept.saves.map((save) => `${args.characters.find((c) => c.id === save.character)?.name ?? "The caster"} ${save.success ? "keeps" : "loses"} Concentration on ${save.spell}.`)
  const summary = [`${hurt.name} casts Hellish Rebuke.`, ...cast.facts, ...concFacts].join(" ")
  return {
    characters: kept.characters as T[],
    reactions: [{ by: hurt.id, id: "hellish-rebuke", name: "Hellish Rebuke", text: summary }],
  }
}

/**
 * Feather Fall (SRD 5.2.1, p. 130): Reaction when you or a creature you can see within 60 feet falls.
 * Up to five falling creatures slow their descent and take no falling damage on landing.
 */
export function featherFallReactions<T extends InPlay>(args: {
  characters: readonly T[]
  fallingIds: readonly string[]
  ask: Ask
  lighting?: Lighting
}): { characters: T[]; saved: Set<string>; reactions: ReactionTaken[] } {
  let characters = [...args.characters]
  const saved = new Set<string>()
  const reactions: ReactionTaken[] = []
  const remaining = new Set(args.fallingIds.filter((id) => {
    const target = characters.find((character) => character.id === id)
    return !!target && !target.dead && !target.fled
  }))
  if (!remaining.size) return { characters, saved, reactions }

  for (const candidate of characters) {
    if (!remaining.size) break
    const reactor = characters.find((character) => character.id === candidate.id)
    if (!reactor || !canReact(reactor)) continue
    const paid = castCost(reactor, "feather-fall")
    if (!("cost" in paid)) continue
    const from = placedOf(reactor)
    const caught = [...remaining]
      .map((id) => characters.find((character) => character.id === id))
      .filter((target): target is T => {
        if (!target) return false
        if (target.id === reactor.id) return true
        const at = placedOf(target)
        if (from && at && !within(from, at, FEATHER_FALL_RANGE)) return false
        return canSee(reactor, target, characters, args.lighting)
      })
      .slice(0, FEATHER_FALL_LIMIT)
    if (!caught.length) continue
    const names = caught.map((target) => target.name).join(", ")
    const text = `${names} ${caught.length === 1 ? "is" : "are"} falling. ${reactor.name} may cast Feather Fall so they land safely with no falling damage.`
    if (!args.ask({ id: "feather-fall", to: reactor.id, from: caught[0].id, matters: true }, text)) continue
    const spent = withReaction(withCastSpent(reactor, paid.cost))
    characters = characters.map((character) => (character.id === spent.id ? spent : character))
    for (const target of caught) {
      remaining.delete(target.id)
      saved.add(target.id)
    }
    reactions.push({
      by: reactor.id,
      id: "feather-fall",
      name: "Feather Fall",
      text: `${reactor.name} casts Feather Fall: ${names} ${caught.length === 1 ? "floats" : "float"} gently down and ${caught.length === 1 ? "takes" : "take"} no falling damage.`,
    })
  }
  return { characters, saved, reactions }
}

/**
 * The one a blow hurt, striking back with a class's reaction (`strikesBack`) when `ask` says so: one attack at the
 * attacker, who stands within 5 feet, with the Advantage and Disadvantage of the moment. Its reactions are pushed onto
 * `reactions`, the strike first. One with no place on the floor is taken to stand within 5 feet of a melee attacker.
 */
function struckBack<T extends InPlay>(args: {
  characters: T[]
  hurtId: string
  strikerId: string
  melee: boolean
  taken: number
  args: Parameters<typeof attackWithReactions<T>>[0]
  reactions: ReactionTaken[]
}): T[] {
  const hurt = args.characters.find((character) => character.id === args.hurtId)
  const striker = args.characters.find((character) => character.id === args.strikerId)
  if (!hurt || !striker || hurt.id === striker.id || !canReact(hurt) || isDown(striker) || striker.dead || striker.fled) return args.characters
  const from = placedOf(hurt)
  const at = placedOf(striker)
  if (from && at ? !within(from, at, 5) : !args.melee) return args.characters
  for (const rule of reactionRules()) {
    if (!rule.strikesBack || !rule.has(hurt)) continue
    const weapon = rule.strikesBack({ target: hurt as unknown as Featured, attacker: striker as unknown as Featured, taken: args.taken })
    const attack = weapon ? attacksOf(hurt).find((entry) => entry.id === weapon) : undefined
    if (!weapon || !attack) continue
    const text = `${striker.name} hurts ${hurt.name} from within 5 feet. ${hurt.name} may strike back with ${attack.name}.`
    if (!args.args.ask({ id: rule.id, to: hurt.id, from: striker.id, weapon: args.args.weapon, matters: true }, text)) continue
    const mode = combineModes([...attackModesFrom(hurt, striker, true, args.characters), ...attackModesFromActions(hurt, striker, args.characters, attack)].map((source) => source.mode))
    const back = attackWithReactions({
      characters: args.characters.map((character) => (character.id === hurt.id ? withReaction(character) : character)),
      attackerId: hurt.id,
      targetId: striker.id,
      weapon,
      dice: Array.from({ length: mode === "normal" ? 1 : 2 }, () => args.args.roll(20)),
      mode,
      roll: args.args.roll,
      rules: args.args.rules,
      ask: args.args.ask,
    })
    args.reactions.push({ by: hurt.id, id: rule.id, name: rule.name, text: `${hurt.name} strikes back. ${strikeFacts(hurt.name, striker.name, back.blow)}` }, ...back.reactions)
    return back.characters
  }
  return args.characters
}

/** An Opportunity Attack as a move was made: who made it, the blow, and the reactions that answered it. */
export type OpportunityAttackMade = { attacker: string; blow: Strike; reactions: ReactionTaken[] }

/**
 * A move with the Opportunity Attacks it draws. The mover walks the path leg by leg. Each one whose reach a leg leaves
 * may strike, when `ask` says so, right before the mover leaves it, and then has no Reaction left this round. Each area
 * on the floor a leg comes into or crosses touches the mover as its spell says (../spell-rounds `areasWalked`: Moonbeam's
 * save, Spike Growth's spikes), told in `told`. A mover the blow or the area drops stops where it fell. Everyone comes
 * back as the move left them, the mover standing where it ended. One who took the Disengage action draws no attack.
 * A teleport (`teleport`: ./moves `takeTeleport`) draws none either, and only an area it lands in touches the mover.
 * A move made while no fight is on (`fight: false`) draws none: a hero who walks from a stall past a cutpurse they have
 * no quarrel with is not struck. Unset, a fight is taken to be on.
 */
export function moveWithReactions<T extends InPlay>(args: {
  characters: readonly T[]
  moverId: string
  path: readonly Point[]
  disengaged?: boolean
  teleport?: boolean
  dash?: boolean
  fight?: false
  floor?: Floor
  hazards?: Partial<HazardRuntimeState>
  encounterId?: string
  ask: Ask
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
  lighting?: Lighting
}): { characters: T[]; attacks: OpportunityAttackMade[]; stopped: boolean; told: RoundFact[]; walked: Point[]; dragged?: { id: string; path: Point[] }[]; hazards?: HazardRuntimeState } {
  let characters = [...args.characters]
  let hazards: HazardRuntimeState | undefined
  let currentHazards: Partial<HazardRuntimeState> | undefined = args.hazards
  const attacks: OpportunityAttackMade[] = []
  const told: RoundFact[] = []
  const moverNow = () => characters.find((character) => character.id === args.moverId) as T
  // SRD 5.2.1: When a grappler moves (without teleporting), they drag or carry creatures they have Grappled with them.
  const draggedIds = args.teleport
    ? []
    : characters
        .filter(
          (character) =>
            character.id !== args.moverId &&
            !isDead(character) &&
            !hasFled(character) &&
            character.position &&
            (character.conditions ?? []).some((entry) => entry.id === "grappled" && entry.source === args.moverId)
        )
        .map((character) => character.id)
  const dragTrails = new Map<string, Point[]>(
    draggedIds.flatMap((id) => {
      const pos = characters.find((c) => c.id === id)?.position
      return pos ? ([[id, [pos]]] as const) : []
    })
  )
  const draggedResult = (): { id: string; path: Point[] }[] | undefined => {
    const out = [...dragTrails.entries()]
      .filter(([, path]) => path.length > 1)
      .map(([id, path]) => ({ id, path }))
    return out.length ? out : undefined
  }
  // Where the mover stood, then each point it reached: the story's record of the walk (../story/beats `MoveBeat`).
  const trail: Point[] = []
  for (const to of args.path) {
    const mover = moverNow()
    const from = mover.position
    if (!from) break
    if (!trail.length) trail.push(from)
    for (const { attacker, weapon, cover } of args.fight === false ? [] : opportunityAttacks({ mover, from, to, everyone: characters, disengaged: args.disengaged, teleport: args.teleport, lighting: args.lighting, floor: args.floor })) {
      const attack = attacksOf(attacker).find((entry) => entry.id === weapon)
      const text = `${mover.name} is leaving ${attacker.name}'s reach. ${attacker.name} may strike with ${attack?.name ?? "an attack"}.`
      if (!args.ask({ id: "opportunity-attack", to: attacker.id, from: mover.id, weapon, matters: true }, text)) continue
      // A feature of either may put Advantage or Disadvantage on it (Escape the Horde).
      const mode = combineModes(classAttackModes({ attacker, target: mover, opportunity: true }).map((source) => source.mode))
      const dice = mode === "normal" ? [args.d20()] : [args.d20(), args.d20()]
      const made = attackWithReactions({
        characters,
        attackerId: attacker.id,
        targetId: mover.id,
        weapon,
        dice,
        ...(mode === "normal" ? {} : { mode }),
        ...(cover ? { cover } : {}),
        roll: args.roll,
        rules: args.rules,
        ask: args.ask,
      })
      characters = made.characters.map((character) => (character.id === attacker.id ? withReaction(character) : character))
      attacks.push({ attacker: attacker.id, blow: made.blow, reactions: made.reactions })
      if (isDown(made.target)) {
        const dragged = draggedResult()
        return { characters, attacks, stopped: true, told, walked: trail, ...(dragged ? { dragged } : {}), ...(hazards ? { hazards } : {}) }
      }
    }
    // The step, through the areas and ground hazards that stay on the floor.
    const walked = areasWalked({
      characters,
      moverId: args.moverId,
      from,
      to,
      d20: args.d20,
      roll: args.roll,
      rules: args.rules,
      arrives: args.teleport,
      floor: args.floor,
      hazards: currentHazards,
      encounterId: args.encounterId,
      dash: args.dash,
    })
    characters = walked.characters
    told.push(...walked.told)
    if (walked.hazards) {
      hazards = walked.hazards
      currentHazards = walked.hazards
    }
    const reached = moverNow().position
    if (reached) trail.push(reached)
    if (isDown(moverNow())) {
      const dragged = draggedResult()
      return { characters, attacks, stopped: true, told, walked: trail, ...(dragged ? { dragged } : {}), ...(hazards ? { hazards } : {}) }
    }
    if (reached && draggedIds.length) {
      const gap = between(reached, from)
      if (gap > 1e-6) {
        const moverSize = sizeOf(moverNow())
        const beforeDrag = characters
        characters = characters.map((character) => {
          if (!draggedIds.includes(character.id) || !character.position) return character
          if (!(character.conditions ?? []).some((entry) => entry.id === "grappled" && entry.source === args.moverId)) return character
          const short = stopShortFor(moverSize, sizeOf(character))
          const at = gap <= short ? { ...from } : moveToward(reached, from, short).at
          const nextPos = { x: Math.round(at.x * 100) / 100 + 0, y: Math.round(at.y * 100) / 100 + 0, ...(at.z ? { z: Math.round(at.z * 100) / 100 } : {}) }
          const path = dragTrails.get(character.id)
          if (path) path.push(nextPos)
          return { ...character, position: nextPos }
        })
        const draggedAreas = areasForced({
          before: beforeDrag,
          after: characters,
          d20: args.d20,
          roll: args.roll,
          rules: args.rules,
          floor: args.floor,
          hazards: currentHazards,
          encounterId: args.encounterId,
        })
        characters = draggedAreas.characters
        told.push(...draggedAreas.told)
        if (draggedAreas.hazards) {
          hazards = draggedAreas.hazards
          currentHazards = draggedAreas.hazards
        }
      }
    }
  }
  // A holder who moves out of its reach lets go of the one it held (./hit-riders).
  const released = releasedHolds(characters).characters
  // Trigger any Readied Actions waiting on a creature moving/approaching.
  const readied = triggerReadyActions({
    characters: released,
    actorId: args.moverId,
    event: "approaches",
    d20: args.d20,
    roll: args.roll,
    rules: args.rules,
    ask: args.ask,
    lighting: args.lighting,
  })
  // Monster movement reactions: Nalfeshnee (Pursuit) and Shrieker Fungus (Shriek).
  const movedMonsters = monsterReactionsOnMove({
    characters: readied.characters as unknown as MonsterReactor[],
    moverId: args.moverId,
    ask: (id, to, from, matters, text) => args.ask({ id, to, from, matters }, text),
  })
  const dragged = draggedResult()
  return {
    characters: movedMonsters.characters as unknown as T[],
    attacks,
    stopped: false,
    told: [
      ...told,
      ...readied.reactions.map((r) => ({ character: r.by, spell: r.name, text: r.text })),
      ...movedMonsters.reactions.map((r) => ({ character: r.by, spell: r.name, text: r.text })),
    ],
    walked: trail,
    ...(dragged ? { dragged } : {}),
    ...(hazards ? { hazards } : {}),
  }
}

export { monsterReactionsOnMove, monsterReactionsOnTurnEnd, monsterReactionsOnTurnStart, tryBurstOfIngenuity, tryInkCloud, tryMonsterSplit }

/**
 * A reaction offered to a player's hero and not yet answered, as the turn keeps it while the round waits. `npc` is
 * whose turn stopped. `resume` holds what that turn had already settled, so it is played again the same: what the NPC
 * meant to do, how it was read, the dice it rolled, and the answers given so far. `answer` is the player's, when it
 * has come. After `expiresAt` the hero's standing order answers.
 */
export type PendingReactionResume = { action: unknown; reading: unknown; dice: number[]; answers: boolean[] }

export type PendingReactionOffered = {
  status?: "offered"
  offer: ReactionOffer
  text: string
  expiresAt: number
  npc: string
  answer?: undefined
  resume: PendingReactionResume
}

export type PendingReactionAnswered = {
  status?: "answered"
  offer: ReactionOffer
  text: string
  expiresAt: number
  npc: string
  answer: boolean
  resume: PendingReactionResume
}

export type PendingReaction = PendingReactionOffered | PendingReactionAnswered

/** How long the round waits on a player's answer, in milliseconds. */
export const REACTION_WAIT = 20_000
