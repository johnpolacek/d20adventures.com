import { inCombat, type ModeTurn } from "../sheet/encounter-mode"
import { heroAnswer, picksOf } from "../story/judged"
import { isHumanPc } from "../utils/turn-actors"
import type { RuntimeEncounter } from "../wiki-adventures/types"
import { heroesAsked, type JudgeTurn } from "./scene-judge-service"

// In a judged scene the party leaves once its heroes agree where to go (plans/judged-encounters.md). Once one of them
// has chosen, a player whose hero has not is offered that way to click, and may always answer in their own words
// instead. Only what a hero has already chosen is offered, so no way on is pushed or given away.

export type WayOfferOption = {
  answer: string
  /** The heroes who have chosen it, by id. */
  with: string[]
  /** The way, as a button says it. */
  way: string
  /** What the hero says by clicking it. It names nobody, since the heroes may not know each other's names. */
  text: string
}
export type WayOffer = { question: string; options: WayOfferOption[] }

/** What each player's hero may click, by hero id, with the way most have chosen first. None in a fight. */
export function wayOffers(encounter: RuntimeEncounter | undefined, turn: Pick<JudgeTurn, "story" | "characters" | "judged"> & Pick<ModeTurn, "mode">): Record<string, WayOffer> {
  const question = encounter?.judge?.questions.find((each) => each.eachHero && each.offer)
  if (!question?.offer || inCombat(turn)) return {}
  const { offer } = question
  const heroes = heroesAsked(turn.characters)
  const answers = { ...turn.judged, ...picksOf([question], heroes, turn.story) }
  const chose = (hero: string) => answers[heroAnswer(question.id, hero)]
  const offered = heroes.flatMap(({ id }): [string, WayOffer][] => {
    if (!isHumanPc(turn.characters.find((c) => c.id === id)!)) return []
    const others = new Map<string, string[]>()
    for (const other of heroes) {
      const answer = chose(other.id)
      if (other.id !== id && answer && answer !== chose(id) && offer[answer]) others.set(answer, [...(others.get(answer) ?? []), other.id])
    }
    const options = [...others]
      .sort(([, a], [, b]) => b.length - a.length)
      .map(([answer, with_]) => ({ answer, with: with_, way: offer[answer][0].toUpperCase() + offer[answer].slice(1), text: `I’ll come with you. Let’s ${offer[answer]}.` }))
    return options.length ? [[id, { question: question.id, options }]] : []
  })
  return Object.fromEntries(offered)
}
