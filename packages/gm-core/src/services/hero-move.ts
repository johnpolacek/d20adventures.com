import { fallen } from "../sheet/attack"
import { checkBonus } from "../sheet/check"
import { classConcentrationModes } from "../sheet/class-rules"
import { withCondition } from "../sheet/conditions"
import type { DeathRules } from "../sheet/death"
import { afterHarm } from "../sheet/death"
import { resolveFall } from "../sheet/falling"
import { companionMoves } from "../sheet/companions"
import type { HazardRuntimeState } from "../sheet/hazards-state"
import type { Moved } from "../sheet/moves"
import { hidesFrom, takeMove } from "../sheet/moves"
import type { EncounterFloor } from "../sheet/placement"
import { moveWithReactions, ordered } from "../sheet/reactions"
import type { Lighting } from "../sheet/sight"
import { inWater } from "../sheet/space"
import { settleConcentration } from "../sheet/spell-effects"
import type { TraversalLink } from "../sheet/traversal-types"
import { moveBeats, type Pace, type StoryBeat } from "../story/beats"
import { storyNames } from "../story/render"
import { reactionBeat, attackBeat, concentrationBeat, concentrationEndedBeat } from "../story/turn"
import type { Turn, TurnCharacter } from "../types/adventure"
import { rollD20, rollDie } from "../utils/game-utils"
import { hasFled, isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import type { MoveAfter } from "../validations/roll-requirement-schema"

/**
 * A hero's move on their turn, made on the floor with all it draws: those whose reach it leaves may strike as it does,
 * each by their standing order at once, and the hero may answer them. The areas on the floor touch the hero as they
 * walk. A caster the blows hurt saves to keep Concentration. One who took the Disengage action draws no attack, and
 * neither does a move while no fight is on (`fight: false`). `stopped` says a blow dropped the hero as they moved: the
 * rest of their turn is lost, and the story says so.
 *
 * Outside a fight, the companions who stood with the hero come along behind (../sheet/companions), given the `turn`.
 *
 * Made before the action as a reply is read (./adventure-turn-reply-service), and after it when a check broke the grapple
 * that held the hero (./adventure-roll-result-service): Lyra, held by Reinhard, breaks free and climbs out the window.
 */
export function heroMove(args: {
  characters: TurnCharacter[]
  moverId: string
  move: Moved
  fight?: false
  disengaged?: boolean
  floor?: EncounterFloor
  hazards?: Partial<HazardRuntimeState>
  encounterId?: string
  by: StoryBeat["by"]
  rules?: DeathRules
  lighting?: Lighting
  turn?: Pick<Turn, "mode" | "story" | "characters">
  /** How they go, where the story has no words for it: a step taken quietly. */
  pace?: Pace
}): { characters: TurnCharacter[]; beats: StoryBeat[]; facts: string[]; stopped?: true; hazards?: HazardRuntimeState } {
  const { characters, moverId, move, by } = args
  const went = moveWithReactions({
    characters,
    moverId,
    path: move.path,
    fight: args.fight,
    // A spell's teleport walks nothing (../sheet/moves `takeTeleport`).
    teleport: move.teleport,
    dash: move.dash,
    disengaged: args.disengaged,
    floor: args.floor,
    hazards: args.hazards,
    encounterId: args.encounterId,
    ask: (offer) => ordered(characters.find((character) => character.id === offer.to)?.standingOrders, offer.id, offer.matters),
    d20: rollD20,
    roll: rollDie,
    // With `playerDeath: false` a blow that would kill the hero leaves them Stable at 0 Hit Points.
    rules: args.rules,
    lighting: args.lighting,
  })
  const mover = characters.find((character) => character.id === moverId)
  // Track combat movement spent on this turn so Move-Attack-Move uses only remaining Speed,
  // and record temporary SRD Squeezing turn effect when squeezing through a narrower opening.
  let tracked =
    !move.teleport && move.feet > 0 && args.fight !== false
      ? went.characters.map((character) => (character.id === moverId ? { ...character, movementUsed: (character.movementUsed ?? 0) + move.feet } : character))
      : went.characters
  if (move.squeezing) {
    tracked = tracked.map((character) =>
      character.id === moverId
        ? {
            ...character,
            turnEffects: [...(character.turnEffects ?? []).filter((e) => e.id !== "squeezing"), { id: "squeezing", by: moverId, turns: 1 }],
          }
        : character
    )
  }
  if (move.jumpSpell) {
    tracked = tracked.map((character) =>
      character.id === moverId ? { ...character, turnEffects: [...(character.turnEffects ?? []), { id: "jump-spell-used", by: moverId, turns: 1 }] } : character
    )
  }
  const fallBeats: StoryBeat[] = []
  const fallFacts: string[] = []
  if (move.fellFeet && move.fellFeet > 0 && !went.stopped) {
    const fell = resolveFall({
      characters: tracked as Parameters<typeof resolveFall>[0]["characters"],
      fallingId: moverId,
      ownTurn: true,
      feet: move.fellFeet,
      floor: args.floor,
      roll: rollDie,
      d20: rollD20,
      rules: args.rules,
      ask: (offer) => ordered(tracked.find((c) => c.id === offer.to)?.standingOrders, offer.id, offer.matters),
      lighting: args.lighting,
    })
    tracked = fell.characters as TurnCharacter[]
    if (fell.fact) {
      fallFacts.push(fell.fact)
      fallBeats.push({ kind: "feature", by, character: moverId, name: "Fall", text: fell.fact })
    }
    fallBeats.push(...fell.reactions.map((taken) => reactionBeat(by, taken)))
  }
  const kept = settleConcentration({
    before: characters,
    after: tracked.map(afterHarm),
    bonus: (caster) => checkBonus(caster, { kind: "save", ability: "con" }),
    modes: classConcentrationModes,
    d20: rollD20,
  })
  const beats: StoryBeat[] = [
    ...moveBeats(by, moverId, went.walked, move.teleport, move.dash ? "hurry" : args.pace, move.segments, move.faces),
    ...(went.dragged ?? []).flatMap((drag) => moveBeats(by, drag.id, drag.path)),
    ...fallBeats,
  ]
  const facts: string[] = [...fallFacts]
  const names = storyNames(characters)
  for (const made of went.attacks) {
    const attacker = kept.characters.find((character) => character.id === made.attacker)
    if (!attacker || !mover) continue
    const outcome = made.blow.roll.hit
      ? `${attacker.name}'s ${made.blow.attack.name} hits ${mover.name} for ${made.blow.taken} damage${made.blow.roll.critical ? " (Critical Hit)" : ""}.`
      : `${attacker.name}'s ${made.blow.attack.name} misses ${mover.name}.`
    facts.push(`${attacker.name} strikes as ${mover.name} leaves their reach: ${outcome}`)
    beats.push(
      { kind: "feature", by, character: attacker.id, name: "Opportunity Attack", text: `${attacker.name} strikes as ${mover.name} leaves their reach.`, target: mover.id },
      ...made.reactions.map((taken) => reactionBeat(by, taken)),
      attackBeat(by, attacker, mover.id, made.blow)
    )
  }
  // What the areas on the floor did to the hero as they walked (../sheet/spell-rounds `areasWalked`).
  beats.push(...went.told.map((fact): StoryBeat => ({ kind: "feature", by, character: fact.character, name: fact.spell, text: fact.text })))
  facts.push(...went.told.map((fact) => fact.text))
  for (const save of kept.saves) {
    beats.push(concentrationBeat(by, save, names))
    const who = names[save.character] ?? mover?.name ?? save.character
    facts.push(
      save.success
        ? `${who} keeps Concentration on ${save.spell} (Constitution save ${save.total} vs DC ${save.dc}).`
        : `${who} loses Concentration on ${save.spell} (Constitution save ${save.total} vs DC ${save.dc}).`
    )
  }
  for (const loss of kept.ended) {
    beats.push(concentrationEndedBeat(by, loss, names))
  }
  facts.push(...kept.facts)
  if (!went.stopped) {
    const along =
      args.turn && args.fight === false
        ? companionMoves({ characters: kept.characters, heroId: moverId, walked: went.walked, move, turn: args.turn, floor: args.floor, lighting: args.lighting, hazards: args.hazards, encounterId: args.encounterId })
        : []
    const came = new Map(along.map((entry) => [entry.id, entry.move.at]))
    const walks = along.flatMap(({ id, move }) => {
      const start = kept.characters.find((character) => character.id === id)?.position
      return start ? moveBeats(by, id, [start, ...move.path], false, undefined, move.segments) : []
    })
    return {
      characters: came.size ? kept.characters.map((character) => (came.has(character.id) ? { ...character, position: came.get(character.id) } : character)) : kept.characters,
      // Beside the hero's own walk, so the stage sets the party off together.
      beats: walks.length ? [...beats.slice(0, 1), ...walks, ...beats.slice(1)] : beats,
      facts,
      ...(went.hazards ? { hazards: went.hazards } : {}),
    }
  }
  // A hero the blow dropped does nothing more this turn: what they meant to do is lost. The story says so, or the
  // action they set out on would simply vanish from it.
  const dropped = [...went.attacks].reverse().find((made) => made.blow.hitPoints.after === 0)
  if (mover && dropped) {
    const fallText = fallen(mover.name, dropped.blow)
    const text = `${fallText} What ${mover.name} set out to do is not done.`
    const attacker = kept.characters.find((character) => character.id === dropped.attacker)
    beats.push({ kind: "feature", by, character: mover.id, name: "Down", text })
    if (attacker) {
      beats.push({
        kind: "action",
        by,
        actor: attacker.id,
        target: mover.id,
        text: `${attacker.name}'s ${dropped.blow.attack.name.toLowerCase()} catches ${mover.name} as they pull away. ${fallText}`,
      })
    }
    facts.push(text)
  }
  return { characters: kept.characters, beats, facts, stopped: true, ...(went.hazards ? { hazards: went.hazards } : {}) }
}

/**
 * A leap that fell short (../sheet/leap): the same way to the take-off, and down where their own legs took them. None
 * for a move with no jump in it.
 */
export function shortJump(move: Pick<Moved, "path" | "segments">, at: Moved["at"], feet: number): Moved | undefined {
  const index = (move.segments ?? []).findIndex((segment) => segment.method === "jump")
  const jump = move.segments?.[index]
  if (!jump) return undefined
  const path = [...move.path.slice(0, jump.fromIndex), at]
  const { linkId: _link, ...leg } = jump
  return { at, feet, path, segments: [...(move.segments ?? []).slice(0, index), { ...leg, toIndex: path.length }] }
}

/**
 * A way that asked a check of the hero, tried and failed: what the attempt cost, and where it leaves them. A leap that
 * fell short plays as one and comes down short. Whatever else the way does to one who fails it (Prone, a fall) is done.
 */
export function failedCrossing(args: {
  characters: TurnCharacter[]
  moverId: string
  crossing: { label: string; move?: Moved; entryAt?: Moved["at"]; attemptFeet?: number; fight?: false; disengaged?: boolean; onFail?: TraversalLink["onFail"] }
  floor?: EncounterFloor
  hazards?: Partial<HazardRuntimeState>
  encounterId?: string
  by: StoryBeat["by"]
  rules?: DeathRules
  lighting?: Lighting
}): { characters: TurnCharacter[]; beats: StoryBeat[]; facts: string[]; stopped?: true } {
  const { moverId, crossing, floor, by, rules, lighting } = args
  const name = args.characters.find((character) => character.id === moverId)?.name ?? "They"
  const spent = crossing.attemptFeet ?? Math.min(15, crossing.move?.feet ?? 0)
  const leapt = crossing.entryAt && crossing.move ? shortJump(crossing.move, crossing.entryAt, spent) : undefined
  let characters = args.characters
  const beats: StoryBeat[] = []
  const facts: string[] = []
  let stopped: true | undefined
  if (leapt) {
    const fell = heroMove({ characters, moverId, move: leapt, fight: crossing.fight, disengaged: crossing.disengaged, floor, hazards: args.hazards, encounterId: args.encounterId, by, rules, lighting })
    characters = fell.characters
    stopped = fell.stopped
    const note = `${name} jumps short and comes down ${floor && inWater(floor.water, leapt.at) ? "in the water" : "before the far side"}.`
    beats.push(...fell.beats, ...(stopped ? [] : [{ kind: "feature" as const, by, character: moverId, name: "Jump", text: note }]))
    facts.push(...fell.facts, ...(stopped ? [] : [note]))
  } else if (spent > 0 && crossing.fight !== false) {
    characters = characters.map((c) =>
      c.id === moverId
        ? { ...c, ...(crossing.entryAt && crossing.onFail?.stopBefore !== false ? { position: crossing.entryAt } : {}), movementUsed: (c.movementUsed ?? 0) + spent }
        : c
    )
  }
  const fail = crossing.onFail
  if (fail?.prone) {
    characters = characters.map((c) => (c.id === moverId ? withCondition(c, { id: "prone", span: "turn" }, { acted: true, present: characters }).character : c))
    const note = `${name} fails the check for ${crossing.label} and falls Prone.`
    facts.push(note)
    beats.push({ kind: "feature", by, character: moverId, name: "Prone", text: note })
  }
  if (fail?.fallFeet && fail.fallFeet > 0) {
    const present = characters
    const fell = resolveFall({
      characters: present as Parameters<typeof resolveFall>[0]["characters"],
      fallingId: moverId,
      ownTurn: true,
      feet: fail.fallFeet,
      intoWater: fail.intoWater,
      floor,
      roll: rollDie,
      d20: rollD20,
      rules,
      ask: (offer) => ordered(present.find((c) => c.id === offer.to)?.standingOrders, offer.id, offer.matters),
      lighting,
      label: crossing.label,
    })
    characters = fell.characters as TurnCharacter[]
    if (fell.fact) {
      facts.push(fell.fact)
      beats.push({ kind: "feature", by, character: moverId, name: "Fall", text: fell.fact })
    }
    beats.push(...fell.reactions.map((taken) => reactionBeat(by, taken)))
  } else if (fail?.note) facts.push(fail.note)
  return { characters, beats, facts, ...(stopped ? { stopped } : {}) }
}

/**
 * Resolve deferred post-action movement (Move-Attack-Move) after an action or final attack resolves,
 * using whatever Speed remains (`movementUsed` already reflects pre-action movement) and the live
 * post-attack positions/deaths on the floor.
 */
export function heroMoveAfter(args: {
  characters: TurnCharacter[]
  moverId: string
  moveAfter: MoveAfter
  floor?: EncounterFloor
  hazards?: Partial<HazardRuntimeState>
  encounterId?: string
  by: StoryBeat["by"]
  rules?: DeathRules
  lighting?: Lighting
  turn?: Pick<Turn, "mode" | "story" | "characters">
}): { characters: TurnCharacter[]; beats: StoryBeat[]; facts: string[]; moved?: Moved; stopped?: true; hazards?: HazardRuntimeState } {
  const { characters, moverId, moveAfter, floor, hazards, encounterId, by, rules, lighting } = args
  if (!floor) return { characters, beats: [], facts: [] }
  const mover = characters.find((character) => character.id === moverId)
  if (!mover || isDown(mover) || isDead(mover) || hasFled(mover) || isIncapacitated(mover)) {
    return { characters, beats: [], facts: [] }
  }
  const others = characters.filter((character) => character.id !== moverId && !isDead(character) && !hasFled(character))
  const moved = takeMove({
    floor,
    mover,
    others,
    ask: {
      ...(moveAfter.to ? { to: moveAfter.to } : {}),
      ...(moveAfter.away ? { away: moveAfter.away } : {}),
      ...(moveAfter.feet !== undefined ? { feet: moveAfter.feet } : {}),
      ...(moveAfter.spot ? { spot: moveAfter.spot } : {}),
      ...(moveAfter.stance ? { stance: moveAfter.stance } : {}),
    },
    dash: moveAfter.dash,
    ...(moveAfter.extra ? { extra: moveAfter.extra } : {}),
    ...(moveAfter.hide ? { hide: { from: hidesFrom(mover, others) } } : {}),
    lighting,
    hazards,
    encounterId,
  })
  if (!moved) return { characters, beats: [], facts: [] }
  const went = heroMove({
    characters,
    moverId,
    move: moved,
    fight: moveAfter.fight,
    disengaged: moveAfter.disengaged,
    floor,
    hazards,
    encounterId,
    by,
    rules,
    lighting,
    turn: args.turn,
  })
  return { ...went, moved }
}
