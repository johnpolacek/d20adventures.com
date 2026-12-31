import type { RollMode } from "../sheet/check"

export function mapConvexTurnToTurn(raw: unknown): import("../types/adventure").Turn | null {
  if (!raw || typeof raw !== "object" || !("encounterId" in raw) || !("title" in raw)) return null
  const t = raw as {
    _id: string
    encounterId: string
    title: string
    story: import("../story/beats").StoryBeat[]
    characters: import("../types/adventure").TurnCharacter[]
    adventureId: string
    mode?: import("../sheet/encounter-mode").EncounterMode
    hotspots?: import("../sheet/encounter-mode").ActiveHotspot[]
    isFinalEncounter?: boolean
    reaction?: import("../types/adventure").ReactionOffered & { resume?: unknown }
    focus?: import("../sheet/focus").Focus
    sceneFacts?: import("../story/scene-state").SceneFact[]
    drift?: import("../sheet/drift").Drift
    judged?: import("../story/judged").JudgedAnswers
  }
  // A reaction offer is carried without what the engine keeps to play the turn again. A cleared one is null.
  const reaction = t.reaction ? (({ resume: _resume, ...offer }) => offer)(t.reaction) : undefined
  return {
    id: t._id,
    encounterId: t.encounterId,
    title: t.title,
    story: t.story ?? [],
    characters: t.characters,
    adventureId: t.adventureId,
    ...(t.mode ? { mode: t.mode } : {}),
    ...(t.hotspots?.length ? { hotspots: t.hotspots } : {}),
    isFinalEncounter: t.isFinalEncounter,
    ...(reaction ? { reaction } : {}),
    ...(t.focus ? { focus: t.focus } : {}),
    ...(t.sceneFacts?.length ? { sceneFacts: t.sceneFacts } : {}),
    ...(t.drift ? { drift: t.drift } : {}),
    ...(t.judged ? { judged: t.judged } : {}),
  }
}

export type Rng = () => number

function hashSeed(seed: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** Deterministic PRNG (mulberry32) yielding floats in [0, 1) for reproducible turns, replays, and fuzz tests. */
export function createRng(seed: number | string): Rng {
  let a = (typeof seed === "string" ? hashSeed(seed) : seed) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// A playtest child owns one game. Other processes always use the normal random source.
let diceSource: Rng = () => Math.random()
export function setDiceSource(source?: Rng) {
  diceSource = source ?? (() => Math.random())
}

export function diceStreams(seed: string) {
  const streams = new Map<string, Rng>()
  return (encounter: string, action: string) => {
    const key = JSON.stringify([seed, encounter, action])
    if (!streams.has(key)) streams.set(key, createRng(key))
    return streams.get(key)!
  }
}

export function rollD20(rng: Rng = diceSource): number {
  return Math.floor(rng() * 20) + 1
}

/** The d20s for a roll: the ones the roller sent, and any still missing rolled here. Advantage and Disadvantage take two. */
export function d20sFor(mode: RollMode, sent: readonly number[] = [], rng: Rng = diceSource): number[] {
  const dice = sent.slice(0, mode === "normal" ? 1 : 2)
  while (dice.length < (mode === "normal" ? 1 : 2)) dice.push(rollD20(rng))
  return dice
}

/** One die of the given size, for damage. */
export const rollDie = (sides: number, rng: Rng = diceSource): number => Math.floor(rng() * sides) + 1
