import { fallen } from "../sheet/attack"
import { checkBonus } from "../sheet/check"
import { classConcentrationModes } from "../sheet/class-rules"
import type { DeathRules } from "../sheet/death"
import { afterHarm } from "../sheet/death"
import { resolveFall } from "../sheet/falling"
import { companionMoves } from "../sheet/companions"
import type { HazardRuntimeState } from "../sheet/hazards-state"
import type { Moved } from "../sheet/moves"
import { takeMove } from "../sheet/moves"
import type { EncounterFloor } from "../sheet/placement"
import { moveWithReactions, ordered } from "../sheet/reactions"
import type { Lighting } from "../sheet/sight"
import { settleConcentration } from "../sheet/spell-effects"
import { moveBeats, type StoryBeat } from "../story/beats"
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
  const fallBeats: StoryBeat[] = []
  const fallFacts: string[] = []
  if (move.fellFeet && move.fellFeet > 0 && !went.stopped) {
    const fell = resolveFall({
      characters: tracked as Parameters<typeof resolveFall>[0]["characters"],
      fallingId: moverId,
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
    ...moveBeats(by, moverId, went.walked, move.teleport, move.dash ? "hurry" : undefined, move.segments, move.faces),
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
