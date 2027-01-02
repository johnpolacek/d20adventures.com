import { z } from "zod"
import type { StoryBeat } from "./beats"
import type { Parted } from "./judged"
import { evaluateCondition, type FlagValue, isLeftFlag, leftFlag, type WorldCondition, worldConditionSchema, type WorldState } from "./world-state"

// How each hero left an adventure, in words its content picks, such as `road` or `boat`. A party may part at the end and
// mix with new heroes in the next adventure, so it is kept for each hero, and the next adventure reads it to choose where
// it opens (../wiki-adventures/active-encounter `openingEncounter`) and what each hero remembers of their way there.

/** In an encounter an adventure ends on: the way its heroes leave. The first whose condition holds is taken. */
export type Leaves = { when?: WorldCondition; by: string }[]
export const leavesSchema = z.array(z.object({ when: worldConditionSchema.optional(), by: z.string().min(1) }).strict()).min(1)

/** What a hero who came each way alone reads after an encounter's intro, the first time, with their name for {hero}. */
export type Recalls = Record<string, string>
export const recallsSchema = z.record(z.string().min(1), z.string().min(1))

type Ending = { leaves?: Leaves; lands?: { leaves?: string } }
type Flags = Record<string, FlagValue>

const leftBy = (ending: Ending | undefined, world: Partial<WorldState>) => ending?.leaves?.find(({ when }) => evaluateCondition(world, when))?.by

/** The flags an ending sets. A hero who parted from the others leaves by their own ending, and one still aboard the boat leaves by that. */
export function leftFlags(args: { ending: Ending; encounters: Record<string, Ending>; heroes: readonly { id: string }[]; riding: ReadonlySet<string>; parted: readonly Parted[]; world: Partial<WorldState> }): Flags {
  const { ending, encounters, heroes, riding, parted, world } = args
  if (!ending.leaves) return {}
  return Object.fromEntries(
    heroes.flatMap(({ id }) => {
      const own = parted.find((each) => each.id === id)
      const by = (riding.has(id) && ending.lands?.leaves) || leftBy(own ? encounters[own.to] : ending, world)
      return by ? [[leftFlag(id), by]] : []
    })
  )
}

/** Whether every hero of a party came by one of these ways. Undefined where the last adventure recorded no ways. */
export function allCameBy(ways: readonly string[], heroes: readonly string[], world: Partial<WorldState> | undefined): boolean | undefined {
  if (!Object.keys(world?.flags ?? {}).some(isLeftFlag)) return undefined
  return heroes.every((id) => {
    const way = world?.flags?.[leftFlag(id)]
    return typeof way === "string" && ways.includes(way)
  })
}

/** What each hero remembers of their way here, for them alone to read. Whether the others hear of it is up to them. */
export function recallBeats(recalls: Recalls | undefined, heroes: readonly { id: string; name: string; type: string; dead?: boolean }[], world: Partial<WorldState> | undefined): StoryBeat[] {
  return heroes.flatMap((hero): StoryBeat[] => {
    const way = world?.flags?.[leftFlag(hero.id)]
    const text = hero.type === "pc" && !hero.dead && typeof way === "string" ? recalls?.[way] : undefined
    return text ? [{ kind: "action", by: { step: "intro" }, actor: hero.id, text: text.replaceAll("{hero}", hero.name.split(" ")[0]), private: true }] : []
  })
}
