import { z } from "zod"
import type { StoryBeat } from "../story/beats"
import { answersOf, heroAnswer, type JudgedAnswers, type RuntimeJudge, YES } from "../story/judged"
import type { TurnCharacter } from "../types/adventure"
import { hasFled, isApart, isDead, isDown } from "../utils/turn-actors"
import { isHidden } from "./conditions"
import { aboard } from "./drift"
import { found } from "./hiding"
import type { EncounterFloor } from "./placement"
import { heightAt, inWater, type Point } from "./space"
import { standSpot } from "./stand-spot"

// A hero who stays hidden aboard a boat as the others are left ashore. The story goes on with the others where they
// stand, and the stowaway plays the ride in the same rounds: they have no place on the floor (../utils/turn-actors
// `isApart`), what they do is theirs alone to read, and nobody ashore can see, reach or wait on them.

/**
 * In an encounter that opens as the boat leaves: `flag` is set by the game while anyone rides, `opens` is what each
 * stowaway alone reads first, with their name for {hero}, and `ashore` is the place one who leaves the boat comes back to.
 */
export const stowawaysSchema = z.object({ flag: z.string().min(1), opens: z.string().min(1), ashore: z.string().min(1) }).strict()
export type Stowaways = z.infer<typeof stowawaysSchema>

/**
 * In an encounter the ride ends before: how each stowaway left the boat, read by all, for one never found out and for one
 * who was. Where the adventure ends there, `leaves` is the way they left it (../story/leaving).
 */
export const landsSchema = z.object({ unseen: z.string().min(1), seen: z.string().min(1), leaves: z.string().min(1).optional() }).strict()
export type Lands = z.infer<typeof landsSchema>

type Rides = { stowaways?: Stowaways; lands?: Lands; judge?: RuntimeJudge }

/** Whom a boat takes along unseen: the heroes able to act who stand on it and are hidden. */
export const stowedOn = (floor: EncounterFloor | undefined, characters: readonly TurnCharacter[]): TurnCharacter[] => {
  const { vessel, water } = floor ?? {}
  if (!vessel) return []
  return characters.filter((c) => c.type === "pc" && !isDown(c) && !hasFled(c) && isHidden(c) && !!c.position && aboard(vessel, c.position) && !(heightAt(c.position) <= 0 && inWater(water, c.position)))
}

/** The heroes who ride on as a round ends, and those the judge says have come back to the others. */
export function ridingOn(args: { from: Rides | undefined; to: Rides; leaving: boolean; characters: readonly TurnCharacter[]; floor?: EncounterFloor; judged?: JudgedAnswers }): { riding: Set<string>; back: Set<string> } {
  const { from, to, leaving, characters, judged = {} } = args
  const apart = characters.filter((c) => isApart(c, characters)).map((c) => c.id)
  const questions = (from?.judge?.questions ?? []).filter((question) => question.eachRider && answersOf(question).includes(YES))
  const back = new Set(apart.filter((id) => questions.some((question) => judged[heroAnswer(question.id, id)] === YES)))
  const still = apart.filter((id) => !back.has(id))
  if (!leaving) return { riding: new Set(still), back }
  const joined = to.stowaways ? stowedOn(args.floor, characters).map((c) => c.id) : []
  return { riding: new Set([...(to.stowaways || to.lands ? still : []), ...joined]), back }
}

/** Those who came back, out of hiding at the place the encounter names. */
export function cameBack<T extends TurnCharacter>(characters: readonly T[], back: ReadonlySet<string>, ashore: string | undefined, floor: EncounterFloor | undefined): T[] {
  const place = floor?.places.find((entry) => entry.id === ashore)
  if (!back.size || !floor || !place) return [...characters]
  const taken: Point[] = characters.flatMap((c) => (c.position && !isDead(c) ? [c.position] : []))
  return characters.map((c) => {
    if (!back.has(c.id)) return c
    const at = standSpot({ floor, to: place.at, walker: place.at, others: taken }) ?? place.at
    taken.push(at)
    return { ...found(c), position: at }
  })
}

/** What an encounter opens on for its stowaways, after its intro. */
export function stowawayBeats(encounter: Rides, riding: ReadonlySet<string>, characters: readonly TurnCharacter[], left: readonly TurnCharacter[]): StoryBeat[] {
  const { stowaways, lands } = encounter
  return characters.flatMap((c): StoryBeat[] => {
    if (!riding.has(c.id)) return []
    // Whether they were still hidden as the last round closed: a change of place ends the Hide itself.
    const unseen = left.some((was) => was.id === c.id && isHidden(was))
    const text = stowaways?.opens ?? (unseen ? lands?.unseen : lands?.seen)
    return text ? [{ kind: "action", by: { step: "intro" }, actor: c.id, text: text.replaceAll("{hero}", c.name.split(" ")[0]), ...(stowaways ? { private: true as const } : {}) }] : []
  })
}
