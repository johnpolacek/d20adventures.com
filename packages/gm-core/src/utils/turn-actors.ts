// Whose-turn predicates shared by the client turn views and the server-side
// autonomous turn loop. Keep these pure (no "use server", no React) so both
// sides derive the current actor identically.

// No rules data, not even its types: these run in the browser and in Convex (ES2021), which type-checks what it imports.
import { slotOf } from "../sheet/turn-slot"

export type ActorLike = {
  type: string
  controlledBy?: "ai"
  hasReplied?: boolean
  isComplete?: boolean
  hitPoints?: number
  healthPercent?: number
  dead?: true
  fled?: true
  spellEffects?: readonly { spell?: string; away?: true }[]
  conditions?: readonly { id: string }[]
  deathSaves?: { successes?: number; failures?: number; stable?: true }
  initiative?: number
  // The roll asked for (../validations/roll-requirement-schema). Only a Death Saving Throw is read here.
  rollRequired?: unknown
  // Whom a spell binds the character to act for (../types/character `master`).
  master?: {
    id: string
    spell?: string
    side?: "party" | "foe" | "none"
    summoned?: true
    summonerId?: string
    companionKind?: "familiar" | "steed" | "summon" | "companion"
    persistsAcrossScenes?: boolean
    expiresOnLongRest?: boolean
    dismissed?: true
  }
}

// What the three tests below read. Dead, down and dying are three things.
type Standing = {
  type?: string
  hitPoints?: number
  healthPercent?: number
  dead?: true
  fled?: true
  spellEffects?: readonly { spell?: string; away?: true }[]
  conditions?: readonly { id: string }[]
  deathSaves?: { successes?: number; failures?: number; stable?: true }
  master?: { id?: string; dismissed?: true }
}

// An AI-controlled companion: a PC the server plays automatically. Its userId
// is the adventure owner's, so ownership checks must use this predicate too.
export function isAiControlledPc(character: ActorLike): boolean {
  return character.type === "pc" && character.controlledBy === "ai"
}

/**
 * A hero a spell has bound to act for another (Dominate Person): the server plays their turns, as it plays an AI
 * companion's, doing their master's bidding, until the spell ends. Their player is told so in the story.
 */
export function playsForMaster(character: ActorLike): boolean {
  return character.type === "pc" && !!character.master
}

/** A hero a player plays: not an AI companion, and not one a spell has bound to act for another. */
export function isHumanPc(character: ActorLike): boolean {
  return character.type === "pc" && !isAiControlledPc(character) && !playsForMaster(character)
}

/**
 * True when `character` is a summoned familiar, steed, summon, or companion whose summoner is a living human-played PC
 * present in `characters`. Such creatures accept structured commands from their owner rather than always being
 * auto-played by the NPC loop.
 */
export function isHumanOwnedSummon<T extends ActorLike & { id?: string }>(character: ActorLike, characters: readonly T[]): boolean {
  if (character.type !== "npc" || !character.master?.summoned) return false
  const summonerId = character.master.summonerId ?? character.master.id
  const summoner = characters.find((c) => c.id === summonerId)
  return Boolean(summoner && isHumanPc(summoner) && !isDead(summoner) && !hasFled(summoner))
}

/** Dead. It is not a condition: nothing ends it. */
export function isDead(character: Standing): boolean {
  return character.dead === true
}

/** Temporarily dismissed into a pocket dimension (Find Familiar). Stays on the turn to be recalled, but is not on the floor and takes no turn. */
export function isDismissed(character: Standing): boolean {
  return character.master?.dismissed === true
}

/**
 * Not in the encounter: fled, gone for good, temporarily dismissed, or away for now (`isAway`). Neither is a condition.
 * Every rule of who is here reads this. Only the end of a round reads `fled` alone, to let go of those who left for good.
 */
export function hasFled(character: Standing): boolean {
  return character.fled === true || isAway(character) || isDismissed(character)
}

/** Away for now: a spell has taken them out of the encounter until it ends (Banishment, Maze), marked on its effect as `away`. They come back to the place they left. */
export function isAway(character: Standing): boolean {
  return !!character.spellEffects?.some((effect) => effect.away)
}

/**
 * A hero who rides apart from the others: here, alive and taking turns, and nowhere on the floor the others stand on, as
 * one hidden aboard a tug that has left (../sheet/stowaways). Where nobody has a place, nobody is apart.
 */
export function isApart<T extends Standing & { id?: string; position?: unknown }>(character: T, everyone: readonly T[]): boolean {
  return character.type === "pc" && !character.position && !isDead(character) && !hasFled(character) && everyone.some((other) => other.type === "pc" && !!other.position)
}

/** Those a character shares a place with, themselves among them: who a turn of theirs can see, reach or speak to. */
export function companyOf<T extends Standing & { id?: string; position?: unknown }>(character: { id?: string }, everyone: readonly T[]): T[] {
  const apart = new Set(everyone.filter((other) => isApart(other, everyone)))
  if (!apart.size) return [...everyone]
  const rides = everyone.some((other) => other.id === character.id && apart.has(other))
  return everyone.filter((other) => apart.has(other) === rides)
}

/** Down: at 0 hit points, so dead, dying or Stable. A character who is down cannot act or speak, and no one attacks them by choice. */
export function isDown(character: Standing): boolean {
  return isDead(character) || character.hitPoints === 0 || character.healthPercent === 0
}

/** Dying: a hero at 0 hit points who is neither dead nor Stable, and makes a Death Saving Throw on their turn. */
export function isDying(character: Standing): boolean {
  return character.type === "pc" && isDown(character) && !isDead(character) && !character.deathSaves?.stable
}

// The conditions that carry Incapacitated, by the SRD (../sheet/conditions has every condition's rules, and a test
// holds this list to them). Kept here as plain words so the browser needs none of the rules data.
const INCAPACITATING = new Set(["incapacitated", "paralyzed", "petrified", "stunned", "unconscious"])

/** Incapacitated by a condition they bear: they take no action. One at 0 hit points is down, which is its own test. */
export function isIncapacitated(character: Standing): boolean {
  return !!character.conditions?.some((entry) => INCAPACITATING.has(entry.id))
}

/**
 * Takes a turn this round: anyone up and able to act, and a dying hero whose Death Saving Throw is asked for. A hero who
 * drops mid-round makes theirs next round. One away takes none: what their spell lets them do there, the engine does.
 * Nor does one who left the fight mid-round with their turn still open (a banished fiend, a steed sent away).
 */
export function takesTurn(character: ActorLike): boolean {
  if (hasFled(character)) return false
  if (isDying(character)) return isDeathSave(character.rollRequired)
  return !isDown(character) && !isIncapacitated(character)
}

/** Whether a roll asked for is a dying hero's Death Saving Throw. */
export function isDeathSave(required: unknown): boolean {
  return !!required && typeof required === "object" && "deathSave" in required
}

// Highest initiative, not complete, and taking a turn: a dying hero stops on their save, and the Stable, the dead and the Incapacitated are skipped.
export function findCurrentActor<T extends ActorLike>(characters: readonly T[]): T | undefined {
  return characters
    .slice()
    .sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0))
    .find((c) => slotOf(c).phase !== "complete" && takesTurn(c))
}

// True when the server should act for this character without human input.
// NPCs are pending until they reply (except human-owned summons when `characters` is passed); AI PCs are pending until
// their slot is complete — an AI PC that crashed mid-roll has hasReplied=true but still needs its roll resolved.
export function hasPendingAutonomousAction(character: ActorLike, characters?: readonly (ActorLike & { id?: string })[]): boolean {
  const slot = slotOf(character)
  if (slot.phase === "complete") return false
  if (character.type === "npc") {
    if (characters && isHumanOwnedSummon(character, characters)) return false
    return slot.phase === "pending" && !character.hasReplied
  }
  return isAiControlledPc(character) || playsForMaster(character)
}
