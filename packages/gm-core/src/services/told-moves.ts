import { z } from "zod"
import { type EncounterMode, modeOf } from "../sheet/encounter-mode"
import { destinationOf, takeMove } from "../sheet/moves"
import { berthed } from "../sheet/drift"
import { type EncounterFloor, placeCharacters, spotWords } from "../sheet/placement"
import type { Lighting } from "../sheet/sight"
import { BASE_REACH, between, inWater, type Point } from "../sheet/space"
import { STANCES, standSpot } from "../sheet/stand-spot"
import { moveBeats, type StoryBeat } from "../story/beats"
import type { TurnCharacter } from "../types/adventure"
import { hasFled, isApart, isAway, isDead, isHumanPc } from "../utils/turn-actors"

/**
 * Where a roll's outcome leaves someone, when the telling moves them: Poppen's leap falls short and he is in the river.
 * The game master names who and where to from a menu, and the engine puts them there, so the words and the floor agree.
 */

/** The river, the harbour, or whatever water the floor has: a place to end up that no set names. */
export const IN_WATER = "in-water"

// Feet an outcome may carry someone: a stumble in a fight, whose rules move people, and a walk outside one.
const IN_FIGHT = 15
const OUT_OF_FIGHT = 60

export type ToldMove = { who: string; to: string; stance?: (typeof STANCES)[number]; against?: string }

/** Who an outcome may move: the one who rolled, and outside a fight those the game master plays. Another player's hero is never moved for them. */
export const movable = (characters: readonly TurnCharacter[], rollerId: string, mode: EncounterMode): TurnCharacter[] =>
  // One away from the others moves nobody on the floor they left.
  characters.some((character) => character.id === rollerId && isApart(character, characters)) ? [] : characters.filter((character) => character.position && !isDead(character) && !hasFled(character) && !isAway(character) && (character.id === rollerId || (mode !== "combat" && !isHumanPc(character))))

/** The field the outcome's schema takes, with only who and where there are, and the words that ask for it. None on no floor. */
export function toldMoves(args: { characters: readonly TurnCharacter[]; rollerId: string; mode: EncounterMode; floor?: EncounterFloor }) {
  const { floor, characters } = args
  const who = movable(characters, args.rollerId, args.mode)
  if (!floor || !who.length) return undefined
  const others = characters.filter((character) => character.position && !isDead(character) && !hasFled(character) && !isAway(character))
  const to = [...floor.places.map((place) => place.id), ...others.map((character) => character.id), ...(floor.water?.length ? [IN_WATER] : [])]
  if (!to.length) return undefined
  const spots = z.enum(to as [string, ...string[]])
  return {
    field: {
      moves: z
        .array(z.object({ who: z.enum(who.map((character) => character.id) as [string, ...string[]]), to: spots, stance: z.enum(STANCES).optional(), against: spots.optional() }))
        .max(3)
        .optional()
        .catch(undefined),
    },
    words: `\nIf these beats leave someone somewhere other than where they are shown to stand, as one who falls in the water, is thrown out of a door or steps aside from it, name them in "moves": "who" (${who.map((character) => `${character.id} (${character.name})`).join(", ")}), and "to", where they end up: ${[
      ...floor.places.map((place) => `${place.id} (${place.label})`),
      ...others.map((character) => `${character.id} (${character.name})`),
      ...(floor.water?.length ? [`${IN_WATER} (the water)`] : []),
    ].join(", ")}. "stance" says how they stand to it when it matters: beside, behind, doorway, blocking or between, and "against" who or what that is from. Otherwise leave "moves" out, and tell no one changing place.\n`,
  }
}

// The nearest point of the water to someone, far enough in to be off the bank.
function nearestWater(floor: EncounterFloor, from: Point, reach: number): Point | undefined {
  for (let far = 1; far <= reach; far++) {
    const wet = Array.from({ length: 24 }, (_, index) => ({ x: from.x + Math.sin((index * Math.PI) / 12) * far, y: from.y + Math.cos((index * Math.PI) / 12) * far })).filter((point) =>
      [0, 1, 2, 3].every((turn) => inWater(floor.water, { x: point.x + Math.sin((turn * Math.PI) / 2) * 2, y: point.y + Math.cos((turn * Math.PI) / 2) * 2 }))
    )
    if (wet.length) return wet[0]
  }
  return undefined
}

/** The outcome's moves, made: each to a spot the engine finds, by a way there is, and no farther than one could be carried. One it cannot make is left out. */
export function applyToldMoves(args: {
  moves: readonly ToldMove[] | undefined
  characters: readonly TurnCharacter[]
  rollerId: string
  turn: { mode?: EncounterMode; characters: readonly TurnCharacter[] }
  floor?: EncounterFloor
  by: StoryBeat["by"]
  lighting?: Lighting
}): { characters: TurnCharacter[]; beats: StoryBeat[] } {
  const { floor, by } = args
  const mode = modeOf(args.turn)
  let characters = [...args.characters]
  const beats: StoryBeat[] = []
  if (!floor) return { characters, beats }
  const most = mode === "combat" ? IN_FIGHT : OUT_OF_FIGHT
  for (const told of args.moves ?? []) {
    const mover = movable(characters, args.rollerId, mode).find((character) => character.id === told.who)
    const from = mover?.position
    if (!mover || !from || told.to === mover.id) continue
    if (told.to === IN_WATER) {
      const at = inWater(floor.water, from) ? undefined : nearestWater(floor, from, most)
      if (!at) continue
      const to = { x: Math.round(at.x * 100) / 100, y: Math.round(at.y * 100) / 100 }
      characters = characters.map((character) => (character.id === mover.id ? { ...character, position: to } : character))
      beats.push(...moveBeats(by, mover.id, [from, to], false, undefined, [{ fromIndex: 0, toIndex: 1, method: "jump" }]))
      continue
    }
    const move = takeMove({
      floor,
      mover: { ...mover, movementUsed: 0 } as Parameters<typeof takeMove>[0]["mover"],
      others: characters.filter((character) => character.id !== mover.id && !isDead(character) && !hasFled(character)) as Parameters<typeof takeMove>[0]["others"],
      ask: { to: told.to, ...(told.stance ? { stance: told.stance } : {}), ...(told.against ? { other: told.against } : {}) },
      extra: most,
      lighting: args.lighting,
    })
    if (!move || move.fellFeet || move.checksRequired?.length || move.feet > most + 5 || between(move.at, from) < 1) continue
    characters = characters.map((character) => (character.id === mover.id ? { ...character, position: move.at } : character))
    beats.push(...moveBeats(by, mover.id, [from, ...move.path], false, undefined, move.segments, move.faces))
  }
  return { characters, beats }
}

/** Where one stands as a scene goes on in the same place: no spot named, only the word that they have not moved. */
export const STAYS = "stay"

/** A way on whose encounter opens on the floor the party stands on now. */
export type Opening = { id: string; title: string; floor: EncounterFloor; heroesStay?: true }

const positions = (characters: readonly TurnCharacter[]) => new Map(characters.flatMap((character) => (character.position ? [[character.id, character.position] as const] : [])))

/** Where an encounter that goes on in the same place puts those already there, told nothing more (../sheet/placement `placeCharacters`). */
export const stayedFrom = (characters: readonly TurnCharacter[], floorNow: EncounterFloor) => ({ staged: positions(placeCharacters(characters, floorNow)), standing: positions(characters) })

/**
 * The same field for the end of a round. The game master may say where its telling leaves an NPC, and, for a way on that
 * opens in this same place, where each one there is found as it opens. The next scene's own staging stands where they
 * say nothing. It is part of the one call that ends the round.
 *
 * With a boat adrift, `floor` is as the drift has it and `berth` as the set draws it, which the next scene opens on.
 */
export function roundMoves(args: { characters: readonly TurnCharacter[]; mode: EncounterMode; floor?: EncounterFloor; berth?: EncounterFloor; openings: readonly Opening[] }) {
  const { floor, characters, openings } = args
  if (!floor) return undefined
  const here = characters.filter((character) => character.position && !isDead(character) && !hasFled(character) && !isAway(character))
  const told = toldMoves({ characters, rollerId: "", mode: args.mode, floor })
  if (!openings.length) return told
  const goesOn = openings.map((opening) => {
    const back = berthed(here, floor, opening.floor)
    const opens = positions(placeCharacters(back, opening.floor, { ...stayedFrom(back, args.berth ?? floor), heroesStay: opening.heroesStay }))
    const lines = back.flatMap((character, i) => {
      const at = opens.get(character.id)
      if (!at) return []
      const now = spotWords(here[i], floor) ?? "where they are"
      return [`${character.id} (${character.name}) ${between(at, character.position as Point) <= BASE_REACH ? `stays ${now}` : `stands ${now} and opens ${spotWords({ ...character, position: at }, opening.floor) ?? "elsewhere"}`}`]
    })
    return `- ${opening.id} (${opening.title}): ${lines.join("; ")}.`
  })
  const places = new Map([floor, ...openings.map((opening) => opening.floor)].flatMap((plan) => plan.places.map((place) => [place.id, place.label] as const)))
  const to = z.enum([STAYS, ...places.keys(), ...here.map((character) => character.id), ...(floor.water?.length ? [IN_WATER] : [])] as [string, ...string[]])
  return {
    field: {
      moves: z
        .array(z.object({ who: z.enum(here.map((character) => character.id) as [string, ...string[]]), to, stance: z.enum(STANCES).optional(), against: to.optional() }))
        .max(6)
        .optional()
        .catch(undefined),
    },
    words: `${told?.words ?? ""}
These ways on open in this same place, straight after your telling, with each one where this says:
${goesOn.join("\n")}
When you take one of them and the story has left someone elsewhere, name them in "moves" too: "to" is "${STAYS}" for one the story has not moved, or the id of the place or person they are by: ${[...places].map(([id, label]) => `${id} (${label})`).join(", ")}. Leave out everyone this already has right.
`,
  }
}

/** Those a scene opens on, put where the end of the round said it left them. One it did not name, or that was not there before, opens where the scene has them. */
export function applyOpening<T extends TurnCharacter>(args: { moves: readonly ToldMove[] | undefined; arriving: readonly T[]; before: readonly TurnCharacter[]; floor: EncounterFloor }): T[] {
  const { floor } = args
  let arriving = [...args.arriving]
  for (const told of args.moves ?? []) {
    const mover = arriving.find((character) => character.id === told.who && character.position)
    const stood = args.before.find((character) => character.id === told.who)?.position
    if (!mover || !stood || told.to === mover.id) continue
    const others = arriving.filter((character) => character.id !== mover.id && character.position && !isDead(character) && !hasFled(character))
    const taken = others.map((character) => character.position as Point)
    const place = floor.places.find((entry) => entry.id === told.to)
    const someone = others.find((character) => character.id === told.to)?.position
    const by = (): Point | undefined => {
      if (told.to === STAYS) return standSpot({ floor, to: stood, walker: stood, others: taken })
      if (!place && someone && (!told.stance || told.stance === "beside")) return standSpot({ floor, to: someone, walker: stood, others: taken, creature: true })
      return destinationOf({
        floor,
        mover: { ...mover, position: stood } as Parameters<typeof destinationOf>[0]["mover"],
        others: others as Parameters<typeof destinationOf>[0]["others"],
        ask: { to: told.to, ...(told.stance ? { stance: told.stance } : {}), ...(told.against ? { other: told.against } : {}) },
        ...(place ? { place } : {}),
      })
    }
    const at = by()
    if (at) arriving = arriving.map((character) => (character.id === mover.id ? { ...character, position: at } : character))
  }
  return arriving
}
