// The roll on the card as the player makes it, for the page's card (./prompt-card) and for the panel in a headset: what
// is asked, how the dice read until the engine answers, and what may still save a throw that fails.

import type { CardRoll, CardRollAssist } from "./prompt-card"
import { type RollAsk, type RollView, thrownView } from "./roll-view"

type Roller = { name: string; portrait?: string }

/** The roll to make. `inspired` is a Bardic Inspiration die added after the throw. */
export function cardAsk(roll: CardRoll, actor: Roller, inspired?: number): RollAsk {
  const applied = roll.appliedAssists ?? []
  const adds = applied.flatMap((a) => (a.kind === "guidance" && a.bonus !== undefined ? [{ from: "Guidance", amount: a.bonus }] : []))
  const bardic = inspired ?? applied.find((a) => a.kind === "bardic-inspiration" && a.bonus !== undefined)?.bonus
  return {
    kind: roll.kind,
    character: actor.name,
    check: roll.skill,
    // A Death Saving Throw shows no modifier unless it has one.
    ...(roll.kind === "death" && roll.modifier === 0 ? {} : { modifier: roll.modifier, ...(roll.modifierParts?.length ? { modifierParts: roll.modifierParts } : {}) }),
    dc: roll.dc,
    portrait: actor.portrait,
    mode: roll.mode,
    reasons: roll.reasons,
    target: roll.target,
    deathSaves: roll.deathSaves,
    ...(roll.spell ? { spell: roll.spell } : {}),
    ...(adds.length ? { adds } : {}),
    ...(bardic !== undefined ? { inspired: bardic } : {}),
  }
}

/** The roll as the card shows it: still to make, then the verdict as the dice read, then the engine's answer. */
export function cardShown(ask: RollAsk, roll: CardRoll, dice: number[] | null, result?: RollView): RollAsk | RollView {
  if (dice === null) return ask
  if (!result) return thrownView(ask, dice)
  return { ...result, portrait: ask.portrait, reasons: roll.reasons, ...(roll.modifierParts?.length ? { modifierParts: roll.modifierParts } : {}) }
}

export const cardRollTitle = (roll: CardRoll) =>
  roll.kind === "attack" ? (roll.spell ? "Spell Attack" : "Attack Roll") : roll.kind === "death" ? "Death Saving Throw" : "Dice Roll"

/** Bardic Inspiration that may be added to a throw that fails. */
export const bardicAfterMiss = (roll: CardRoll, ask: RollAsk): CardRollAssist[] =>
  ask.inspired === undefined ? (roll.assists ?? []).filter((a) => a.kind === "bardic-inspiration" && a.afterMiss) : []

// Per SRD 5.2.1, a natural 1 on an attack roll always misses, so only Heroic Inspiration (reroll) can rescue it.
export const alwaysMisses = (view: RollView) => view.kind === "attack" && view.natural === 1

export const throwDice = (roll: CardRoll, forced?: number[]) => Array.from({ length: roll.mode ? 2 : 1 }, (_, i) => forced?.[i] ?? 1 + Math.floor(Math.random() * 20))

/** Throws the lowest die again, for Heroic Inspiration: the dice after it, and the one set aside. */
export function throwAgain(dice: number[]) {
  const lowest = dice.indexOf(Math.min(...dice))
  return { dice: dice.map((die, i) => (i === lowest ? 1 + Math.floor(Math.random() * 20) : die)), setAside: dice[lowest] }
}

/** How long a failed throw waits on Keep the Roll or Spend Heroic Inspiration before Keep the Roll starts to fill. */
export const AUTO_KEEP_WAIT = 8000
