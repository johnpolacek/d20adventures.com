import type { Llm } from "@d20/gm-core"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import { NOT_YET } from "@d20/gm-core/story/judged"
import { z } from "zod"
import type { LocalStore } from "./store"

// For tests: how a judged scene (plans/judged-encounters.md) is taken out by the way a test wants. A stand-in game
// master cannot pick it, so the turn is given what the game would have recorded, and the judge its answers.

const LYRA = "1749159962941"
// Feet, on the pier's floor: the thicket up the bank, and the water off the tug's port side.
const BANK = { x: -6.8, y: 30.1 }
const RIVER = { x: 7.6, y: 1.7 }

type Way = { answers?: Record<string, string>; record?: (characters: TurnCharacter[]) => void }
const lyraAt = (position: { x: number; y: number }) => (characters: TurnCharacter[]) => {
  characters.find((c) => c.id === LYRA)!.position = position
}
const roads: Record<string, Way> = {
  "return-to-the-city": { answers: { wayOn: "road" } },
  "down-the-mordava": { answers: { wayOn: "river" } },
  "the-end": { answers: { wayOn: "away" } },
}
const WAYS: Record<string, Record<string, Way>> = {
  "the-shipment": {
    "the-transaction": { answers: { lyraVerdict: "magic" } },
    "the-fake": { answers: { lyraVerdict: "fake" } },
    "the-disturbance": { answers: { watcherNoticed: "yes" } },
  },
  "the-disturbance": { "the-transaction": { answers: { lyraVerdict: "magic" } } },
  "the-fake": { "battle-on-the-boat": { answers: { silasDecides: "refuse" } }, "the-transaction": { answers: { silasDecides: "pay" } } },
  "battle-on-the-boat": {
    "the-crate": {
      record: (characters) => {
        // Beaten, and killed where they never yield.
        for (const c of characters) if (c.type === "npc" && !c.dead) Object.assign(c, c.neverYields ? { hitPoints: 0, healthPercent: 0, dead: true } : { yielded: true })
      },
    },
    overboard: { record: lyraAt(RIVER) },
    "the-escape": { record: lyraAt(BANK), answers: { lyraClear: "yes" } },
  },
  "the-crate": roads,
  "nightfall-at-the-pier": { ...roads, "the-empty-pier": { answers: { tugGone: "yes" } } },
  "the-empty-pier": roads,
  overboard: roads,
  "the-escape": roads,
  "broken-silence": {
    "the-owlbear-prowls": { answers: { trailAction: "evaded" } },
    "owlbear-confrontation": { answers: { trailAction: "provoked" } },
  },
  "the-owlbear-prowls": {
    "meeting-at-the-stones": { answers: { owlbearGone: "yes" } },
    "back-home": { answers: { evadedWay: "home" } },
  },
  "owlbear-confrontation": {
    "meeting-at-the-stones": { answers: { trailCleared: "stones" } },
    "back-home": { answers: { trailCleared: "home" } },
  },
  "timely-rescue": {
    "meeting-at-the-stones": { answers: { rescueChoice: "stones" } },
    "back-home": { answers: { rescueChoice: "home" } },
  },
  "meeting-at-the-stones": {
    "preparing-for-the-city": { answers: { missionChoice: "accept" } },
    "back-home": { answers: { missionChoice: "refuse" } },
  },
}

/** A model that answers the judge with `answers`, and "not yet" to the rest. Everything else goes to `llm`. */
export const judgeSays = (answers: Record<string, string>, llm: Llm): Llm => ({
  ...llm,
  generateObject: async (request) => {
    if (!request.prompt.startsWith("You are the judge of a tabletop scene.")) return llm.generateObject(request)
    const asked = request.schema instanceof z.ZodObject ? Object.keys(request.schema.shape).filter((id) => id !== "improvised") : []
    // One asked of each hero has the hero's id after its own, and they all say the same.
    const answerTo = (id: string) => Object.entries(answers).find(([question]) => id === question || id.startsWith(`${question}_`))?.[1]
    return { object: request.schema.parse(Object.fromEntries(asked.map((id) => [id, answerTo(id) ? { beat: 1, answer: answerTo(id) } : { beat: 0, answer: NOT_YET }]))) }
  },
})

/** The turn made ready to leave by the way to `to`, and the model to leave with. */
export function leadingTo(store: LocalStore, to: string, llm: Llm): Llm {
  const turn = store.current()
  const way = WAYS[turn.encounterId]?.[to]
  if (!way) return judgeSays({}, llm)
  way.record?.(turn.characters)
  // The beat the judge's answers point at.
  turn.story.push({ kind: "narration", by: { step: "npc" }, text: "It is settled." })
  store.save()
  return judgeSays(way.answers ?? {}, llm)
}
