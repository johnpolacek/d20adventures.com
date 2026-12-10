import type { SkillId } from "@d20/srd"
import type { StoryBeat, StoryBy } from "../story/beats"
import type { WorldStateEffects } from "../story/world-state"
import { isDead, hasFled } from "../utils/turn-actors"
import type { Check, CheckResult } from "./check"
import { checkName } from "./check"
import type { ConditionChange } from "./harm"
import { awardHazardLoot, type HazardCharacter, type HazardRef, springTrap } from "./hazards"
import {
  type EncounterHazards,
  type HazardLootEntry,
  type HazardRuntimeState,
  hazardKey,
  normalizeHazardState,
  type PuzzleDef,
  type PuzzleProgress,
  puzzleProgressOf,
  puzzlePromptLines,
  type PuzzleSkill,
  trapStatusOf,
} from "./hazards-state"
import type { Sheet } from "./sheet"

/**
 * Engine-checked puzzles: riddles/passphrases, ordered sequences, item slots, and multi-part skill challenges.
 *
 * Pure rules module: verifies answers, sequences, carried items, and skill-challenge progress deterministically,
 * springs linked traps on wrong guesses/failures, enforces attempt lockouts, unlocks linked locks, sets flags,
 * consumes items when authored, and awards loot — never leaving puzzle correctness to LLM narration.
 */

export type PuzzleAttempt = {
  puzzleId: string
  action: "solve" | "inspect"
  answer?: string
  sequence?: string[]
}

export type PuzzleEvaluation =
  | { kind: "ruling"; ruling: { name: string; text: string } }
  | {
      kind: "roll"
      check: Check
      dc: number
      rollType: string
      hazard: HazardRef
    }
  | {
      kind: "puzzle-attempt"
      puzzle: PuzzleDef
      attempt: PuzzleAttempt
    }

const DEFAULT_HINT_SKILLS: readonly PuzzleSkill[] = ["investigation", "arcana", "perception"]

/** Canonicalize a spoken riddle answer (case, punctuation, whitespace, and leading English article insensitive). */
export function normalizeRiddleAnswer(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  return cleaned.replace(/^(a|an|the)\s+/, "").trim()
}

function countCarried(sheet: Sheet | undefined, itemId: string): number {
  if (!sheet) return 0
  let total = 0
  for (const entry of sheet.pack ?? []) {
    if (entry.id === itemId) total += entry.count ?? 1
  }
  for (const item of sheet.items ?? []) {
    if (item.id === itemId) total += item.count ?? 1
  }
  return total
}

/** Return any required item ids missing (or short in quantity) from `sheet.pack` + `sheet.items`. */
export function missingRequiredItems(sheet: Sheet | undefined, requiredItems: readonly string[] | undefined): string[] {
  if (!requiredItems?.length) return []
  const needed = new Map<string, number>()
  for (const id of requiredItems) needed.set(id, (needed.get(id) ?? 0) + 1)
  const missing: string[] = []
  for (const [id, count] of needed.entries()) {
    if (countCarried(sheet, id) < count) missing.push(id)
  }
  return missing
}

function consumeItemsFromSheet(sheet: Sheet, requiredItems: readonly string[]): Sheet {
  const pack = (sheet.pack ?? []).map((entry) => ({ ...entry }))
  const items = (sheet.items ?? []).map((entry) => ({ ...entry }))
  for (const reqId of requiredItems) {
    const packIdx = pack.findIndex((entry) => entry.id === reqId && (entry.count ?? 1) > 0)
    if (packIdx >= 0) {
      const cur = pack[packIdx]
      const count = cur.count ?? 1
      if (count <= 1) {
        pack.splice(packIdx, 1)
      } else if (count === 2) {
        const { count: _drop, ...rest } = cur
        pack[packIdx] = rest
      } else {
        pack[packIdx] = { ...cur, count: count - 1 }
      }
      continue
    }
    const itemIdx = items.findIndex((entry) => entry.id === reqId && (entry.count ?? 1) > 0)
    if (itemIdx >= 0) {
      const cur = items[itemIdx]
      const count = cur.count ?? 1
      if (count <= 1) {
        items.splice(itemIdx, 1)
      } else if (count === 2) {
        const { count: _drop, ...rest } = cur
        items[itemIdx] = rest
      } else {
        items[itemIdx] = { ...cur, count: count - 1 }
      }
    }
  }
  return { ...sheet, pack, items }
}

function writePuzzleProgress(state: HazardRuntimeState, encounterId: string, puzzleId: string, progress: PuzzleProgress): HazardRuntimeState {
  return {
    ...state,
    puzzles: {
      ...(state.puzzles ?? {}),
      [hazardKey(encounterId, puzzleId)]: progress,
    },
  }
}

function applySolveEffects(
  state: HazardRuntimeState,
  encounterId: string,
  encounter: EncounterHazards,
  puzzle: PuzzleDef,
  cur: PuzzleProgress
): {
  state: HazardRuntimeState
  worldEffects: WorldStateEffects
  loot: HazardLootEntry[]
  unlockedLabel?: string
} {
  let next = writePuzzleProgress(state, encounterId, puzzle.id, {
    ...cur,
    status: "solved",
    ...(puzzle.kind === "skill-challenge" ? { successes: puzzle.requiredSuccesses ?? (cur.successes ?? 0) + 1 } : {}),
  })
  const setFlags: Record<string, boolean> = {}
  if (puzzle.solvesFlag) setFlags[puzzle.solvesFlag] = true
  let unlockedLabel: string | undefined
  if (puzzle.unlocksLockId) {
    next = {
      ...next,
      locks: {
        ...next.locks,
        [hazardKey(encounterId, puzzle.unlocksLockId)]: "unlocked",
      },
    }
    const linkedLock = encounter.locks?.find((l) => l.id === puzzle.unlocksLockId)
    if (linkedLock) {
      unlockedLabel = linkedLock.label
      if (linkedLock.unlocksFlag) setFlags[linkedLock.unlocksFlag] = true
    }
  }
  return {
    state: next,
    worldEffects: Object.keys(setFlags).length ? { setFlags } : {},
    loot: puzzle.loot ? [...puzzle.loot] : [],
    ...(unlockedLabel ? { unlockedLabel } : {}),
  }
}

function maybeSpringWrongTrap<T extends HazardCharacter>(args: {
  encounterId: string
  encounter: EncounterHazards
  puzzle: PuzzleDef
  actor: T
  characters: readonly T[]
  state: HazardRuntimeState
  d20: () => number
  roll: (sides: number) => number
}): {
  characters: T[]
  state: HazardRuntimeState
  facts: string[]
  conditions: ConditionChange[]
  alertGuard: boolean
} {
  const same = {
    characters: [...args.characters],
    state: args.state,
    facts: [] as string[],
    conditions: [] as ConditionChange[],
    alertGuard: false,
  }
  if (!args.puzzle.wrongTrapId) return same
  const trap = args.encounter.traps?.find((t) => t.id === args.puzzle.wrongTrapId)
  if (!trap) return same
  const tStatus = trapStatusOf(args.state, args.encounterId, trap)
  if (tStatus === "disarmed") return same
  if (tStatus === "sprung" && !trap.resets) return same
  const targets =
    trap.effect.area === "room"
      ? args.characters.filter((c) => c.type === "pc" && !isDead(c) && !hasFled(c))
      : [args.actor]
  return springTrap({
    encounterId: args.encounterId,
    trap,
    targets: targets.length ? targets : [args.actor],
    allCharacters: args.characters,
    state: args.state,
    d20: args.d20,
    roll: args.roll,
  })
}

/**
 * Deterministic pre-roll evaluation for a hero interacting with an authored puzzle.
 *
 * - `inspect`: returns a hint skill check roll (`hintDc`), a free instant hint (`puzzle-attempt`), or a prompt reminder ruling.
 * - `solve` on `skill-challenge`: returns the authored skill check roll with exact DC.
 * - `solve` on `riddle`, `sequence`, or `item-slot`: validates inputs/carried items and returns a `puzzle-attempt`
 *   to be resolved deterministically with zero hallucinated rolls.
 */
export function evaluatePuzzleAction(args: {
  encounterId: string
  encounter: EncounterHazards | undefined
  state?: Partial<HazardRuntimeState>
  character: HazardCharacter
  puzzleId: string
  action: "solve" | "inspect" | "detect"
  skillHint?: PuzzleSkill
  answer?: string
  sequence?: readonly string[]
}): PuzzleEvaluation | undefined {
  const { encounterId, encounter, character, puzzleId } = args
  if (!encounter?.puzzles?.length) return undefined
  const puzzle = encounter.puzzles.find((p) => p.id === puzzleId)
  if (!puzzle) return undefined
  const state = normalizeHazardState(args.state)
  const cur = puzzleProgressOf(state, encounterId, puzzle.id)
  const actorName = character.name ?? "They"
  const action: "solve" | "inspect" = args.action === "detect" ? "inspect" : args.action

  if (cur.status === "solved") {
    return { kind: "ruling", ruling: { name: "Already Solved", text: `${puzzle.label} has already been solved.` } }
  }
  if (cur.status === "failed") {
    return {
      kind: "ruling",
      ruling: {
        name: "Puzzle Locked",
        text: puzzle.failureSummary ?? `${puzzle.label} has locked shut after too many failed attempts.`,
      },
    }
  }

  if (action === "inspect") {
    if (cur.hintRevealed && puzzle.hint) {
      return { kind: "ruling", ruling: { name: puzzle.label, text: puzzle.hint } }
    }
    if (puzzle.hint && puzzle.hintDc !== undefined) {
      const hintSkills = puzzle.hintSkills?.length ? puzzle.hintSkills : DEFAULT_HINT_SKILLS
      const skill: SkillId = (args.skillHint && hintSkills.includes(args.skillHint) ? args.skillHint : hintSkills[0]) as SkillId
      const check: Check = { kind: "skill", skill }
      return {
        kind: "roll",
        check,
        dc: puzzle.hintDc,
        rollType: `${checkName(check)} — Inspect ${puzzle.label}`,
        hazard: { kind: "puzzle", id: puzzle.id, action: "inspect" },
      }
    }
    if (puzzle.hint) {
      return {
        kind: "puzzle-attempt",
        puzzle,
        attempt: { puzzleId: puzzle.id, action: "inspect" },
      }
    }
    return { kind: "ruling", ruling: { name: puzzle.label, text: puzzle.prompt } }
  }

  if (puzzle.kind === "skill-challenge") {
    const skills = puzzle.skills?.length ? puzzle.skills : (["arcana"] as PuzzleSkill[])
    const skill: SkillId = (args.skillHint && skills.includes(args.skillHint) ? args.skillHint : skills[0]) as SkillId
    const check: Check = { kind: "skill", skill }
    return {
      kind: "roll",
      check,
      dc: puzzle.dc ?? 15,
      rollType: `${checkName(check)} — ${puzzle.label}`,
      hazard: { kind: "puzzle", id: puzzle.id, action: "solve" },
    }
  }

  if (puzzle.kind === "riddle") {
    const trimmed = args.answer?.trim()
    if (!trimmed) {
      return {
        kind: "ruling",
        ruling: { name: "Answer Needed", text: `${actorName} must give an answer for ${puzzle.label}: ${puzzle.prompt}` },
      }
    }
    return {
      kind: "puzzle-attempt",
      puzzle,
      attempt: { puzzleId: puzzle.id, action: "solve", answer: trimmed },
    }
  }

  if (puzzle.kind === "sequence") {
    const elements = puzzle.elements ?? []
    if (!args.sequence?.length) {
      return {
        kind: "ruling",
        ruling: {
          name: "Sequence Needed",
          text: `${actorName} must choose which elements of ${puzzle.label} to engage (${elements.join(", ")}).`,
        },
      }
    }
    const byLower = new Map(elements.map((el) => [el.toLowerCase(), el]))
    const canonical: string[] = []
    for (const raw of args.sequence) {
      const match = byLower.get(raw.trim().toLowerCase())
      if (!match) {
        return {
          kind: "ruling",
          ruling: {
            name: "Unknown Element",
            text: `"${raw}" is not part of ${puzzle.label}. Available elements: ${elements.join(", ")}.`,
          },
        }
      }
      canonical.push(match)
    }
    return {
      kind: "puzzle-attempt",
      puzzle,
      attempt: { puzzleId: puzzle.id, action: "solve", sequence: canonical },
    }
  }

  // item-slot
  const missing = missingRequiredItems(character.sheet, puzzle.requiredItems)
  if (missing.length) {
    return {
      kind: "ruling",
      ruling: {
        name: "Missing Required Item",
        text: `${actorName} does not carry what ${puzzle.label} requires (${missing.join(", ")}).`,
      },
    }
  }
  return {
    kind: "puzzle-attempt",
    puzzle,
    attempt: { puzzleId: puzzle.id, action: "solve" },
  }
}

/**
 * Deterministic instant puzzle resolution for `riddle`, `sequence`, `item-slot`, and free `inspect` hints.
 * Applies item consumption, loot, lock unlocks, world flags, and linked wrong-answer traps cleanly.
 */
export function resolvePuzzleAttempt<T extends HazardCharacter>(args: {
  encounterId: string
  encounter: EncounterHazards | undefined
  attempt: PuzzleAttempt
  actorId: string
  characters: readonly T[]
  state?: Partial<HazardRuntimeState>
  d20: () => number
  roll: (sides: number) => number
  by: StoryBy
}): {
  characters: T[]
  state: HazardRuntimeState
  beats: StoryBeat[]
  facts: string[]
  conditions: ConditionChange[]
  worldEffects: WorldStateEffects
  loot: HazardLootEntry[]
  alertGuard: boolean
  updatedHeroSheet?: Sheet
  solved: boolean
  failed: boolean
} {
  let state = normalizeHazardState(args.state)
  let characters = [...args.characters]
  const empty = {
    characters,
    state,
    beats: [] as StoryBeat[],
    facts: [] as string[],
    conditions: [] as ConditionChange[],
    worldEffects: {} as WorldStateEffects,
    loot: [] as HazardLootEntry[],
    alertGuard: false,
    solved: false,
    failed: false,
  }
  const { encounter, encounterId, attempt } = args
  if (!encounter?.puzzles?.length) return empty
  const puzzle = encounter.puzzles.find((p) => p.id === attempt.puzzleId)
  if (!puzzle) return empty
  const actor = characters.find((c) => c.id === args.actorId)
  if (!actor) return empty

  const cur = puzzleProgressOf(state, encounterId, puzzle.id)
  if (cur.status !== "unsolved") return empty

  const beat = (text: string): StoryBeat => ({
    kind: "feature",
    by: args.by,
    character: actor.id,
    name: puzzle.label,
    text,
  })

  // Free hint reveal (inspect without hintDc).
  if (attempt.action === "inspect" && puzzle.hint) {
    state = writePuzzleProgress(state, encounterId, puzzle.id, { ...cur, hintRevealed: true })
    const fact = `${actor.name} examines ${puzzle.label}: ${puzzle.hint}`
    return { ...empty, state, facts: [fact], beats: [beat(fact)] }
  }

  let updatedHeroSheet: Sheet | undefined
  const beats: StoryBeat[] = []
  const facts: string[] = []

  const finalizeSolve = (solveText: string) => {
    const applied = applySolveEffects(state, encounterId, encounter, puzzle, cur)
    state = applied.state
    const unlockNote = applied.unlockedLabel ? ` ${applied.unlockedLabel} unlocks.` : ""
    const fullText = `${solveText} ${puzzle.summary}${unlockNote}`
    facts.push(fullText)
    beats.push(beat(fullText))
    if (applied.loot.length) {
      const awarded = awardHazardLoot({
        loot: applied.loot,
        recipientId: actor.id,
        characters,
        by: args.by,
      })
      characters = awarded.characters
      if (awarded.updatedHeroSheet) updatedHeroSheet = awarded.updatedHeroSheet
      facts.push(...awarded.facts)
      beats.push(...awarded.beats)
    }
    return {
      characters,
      state,
      beats,
      facts,
      conditions: [] as ConditionChange[],
      worldEffects: applied.worldEffects,
      loot: applied.loot,
      alertGuard: false,
      ...(updatedHeroSheet ? { updatedHeroSheet } : {}),
      solved: true,
      failed: false,
    }
  }

  const finalizeWrong = (wrongText: string, resetProgress: boolean) => {
    const nextAttempts = cur.attempts + 1
    const lockedOut = puzzle.maxAttempts !== undefined && nextAttempts >= puzzle.maxAttempts
    const nextProg: PuzzleProgress = {
      status: lockedOut ? "failed" : "unsolved",
      attempts: nextAttempts,
      ...(cur.successes !== undefined ? { successes: cur.successes } : {}),
      ...(!resetProgress && cur.progress?.length ? { progress: cur.progress } : {}),
      ...(cur.hintRevealed ? { hintRevealed: true } : {}),
    }
    state = writePuzzleProgress(state, encounterId, puzzle.id, nextProg)
    const remainingNote =
      lockedOut
        ? ` ${puzzle.failureSummary ?? `${puzzle.label} locks shut after too many failed attempts.`}`
        : puzzle.maxAttempts !== undefined
          ? ` (${puzzle.maxAttempts - nextAttempts} attempt${puzzle.maxAttempts - nextAttempts === 1 ? "" : "s"} remaining.)`
          : ""
    const sprung = maybeSpringWrongTrap({
      encounterId,
      encounter,
      puzzle,
      actor,
      characters,
      state,
      d20: args.d20,
      roll: args.roll,
    })
    characters = sprung.characters
    state = sprung.state
    const mainFact = `${wrongText}${remainingNote}`
    facts.push(mainFact, ...sprung.facts)
    beats.push(beat(mainFact))
    for (const tf of sprung.facts) beats.push(beat(tf))
    return {
      characters,
      state,
      beats,
      facts,
      conditions: sprung.conditions,
      worldEffects: {} as WorldStateEffects,
      loot: [] as HazardLootEntry[],
      alertGuard: sprung.alertGuard,
      solved: false,
      failed: lockedOut,
    }
  }

  if (puzzle.kind === "riddle") {
    const given = attempt.answer?.trim() ?? ""
    const normalized = normalizeRiddleAnswer(given)
    const accepted = (puzzle.answers ?? []).map(normalizeRiddleAnswer).filter(Boolean)
    if (normalized && accepted.includes(normalized)) {
      return finalizeSolve(`${actor.name} answers "${given}" — ${puzzle.label} accepts the answer!`)
    }
    return finalizeWrong(`${actor.name} answers "${given}", but ${puzzle.label} rejects it.`, false)
  }

  if (puzzle.kind === "sequence") {
    const solution = puzzle.solution ?? []
    const submitted = attempt.sequence ?? []
    if (!solution.length || !submitted.length) return empty
    const currentProgress = cur.progress ?? []
    const remaining = solution.slice(currentProgress.length)
    const matchesFull = submitted.length === solution.length && submitted.every((v, i) => v === solution[i])
    const matchesRemaining = submitted.length === remaining.length && submitted.every((v, i) => v === remaining[i])
    if (matchesFull || matchesRemaining) {
      return finalizeSolve(`${actor.name} completes the sequence (${solution.join(" → ")}) on ${puzzle.label}!`)
    }
    const matchesPrefix =
      submitted.length < remaining.length && submitted.every((v, i) => v === remaining[i])
    if (matchesPrefix) {
      const nextProgress = [...currentProgress, ...submitted]
      state = writePuzzleProgress(state, encounterId, puzzle.id, {
        ...cur,
        status: "unsolved",
        progress: nextProgress,
      })
      const fact = `${actor.name} engages ${submitted.join(" → ")} on ${puzzle.label} — it clicks into place (${nextProgress.length}/${solution.length}).`
      return { ...empty, state, facts: [fact], beats: [beat(fact)] }
    }
    const resetNote = currentProgress.length ? " The mechanism resets with a harsh click." : ""
    return finalizeWrong(`${actor.name} tries ${submitted.join(" → ")} on ${puzzle.label}, but it is the wrong order.${resetNote}`, true)
  }

  if (puzzle.kind === "item-slot") {
    const required = puzzle.requiredItems ?? []
    const missing = missingRequiredItems(actor.sheet, required)
    if (missing.length) {
      const fact = `${actor.name} does not carry what ${puzzle.label} requires (${missing.join(", ")}).`
      return { ...empty, facts: [fact], beats: [beat(fact)] }
    }
    if (puzzle.consumesItems && actor.sheet) {
      const consumed = consumeItemsFromSheet(actor.sheet, required)
      updatedHeroSheet = consumed
      characters = characters.map((c) => (c.id === actor.id ? ({ ...c, sheet: consumed } as T) : c))
    }
    const consumeNote = puzzle.consumesItems ? " (consumed)" : ""
    return finalizeSolve(`${actor.name} fits ${required.join(", ")}${consumeNote} into ${puzzle.label}!`)
  }

  return empty
}

/**
 * Post-roll puzzle resolution for `inspect` hint checks and `skill-challenge` checks.
 */
export function puzzleAfterRoll<T extends HazardCharacter>(args: {
  encounterId: string
  encounter: EncounterHazards | undefined
  hazard: HazardRef | undefined
  characters: readonly T[]
  rollerId: string
  result: Pick<CheckResult, "total" | "success">
  state?: Partial<HazardRuntimeState>
  d20: () => number
  roll: (sides: number) => number
}): {
  characters: T[]
  state: HazardRuntimeState
  facts: string[]
  conditions: ConditionChange[]
  worldEffects: WorldStateEffects
  loot: HazardLootEntry[]
  alertGuard: boolean
} {
  let state = normalizeHazardState(args.state)
  let characters = [...args.characters]
  const same = {
    characters,
    state,
    facts: [] as string[],
    conditions: [] as ConditionChange[],
    worldEffects: {} as WorldStateEffects,
    loot: [] as HazardLootEntry[],
    alertGuard: false,
  }
  const { hazard, encounter, encounterId } = args
  if (!hazard || hazard.kind !== "puzzle" || !encounter?.puzzles?.length) return same
  const puzzle = encounter.puzzles.find((p) => p.id === hazard.id)
  if (!puzzle) return same
  const actor = characters.find((c) => c.id === args.rollerId)
  if (!actor) return same

  const cur = puzzleProgressOf(state, encounterId, puzzle.id)
  if (cur.status !== "unsolved") return same

  if (hazard.action === "inspect") {
    if (args.result.success && puzzle.hint) {
      state = writePuzzleProgress(state, encounterId, puzzle.id, { ...cur, hintRevealed: true })
      return {
        ...same,
        state,
        facts: [`${actor.name} examines ${puzzle.label} (${args.result.total} vs DC ${puzzle.hintDc}): ${puzzle.hint}`],
      }
    }
    return {
      ...same,
      facts: [`${actor.name} studies ${puzzle.label} (${args.result.total} vs DC ${puzzle.hintDc}) but uncovers no additional clue.`],
    }
  }

  if (hazard.action === "solve" && puzzle.kind === "skill-challenge") {
    const needed = puzzle.requiredSuccesses ?? 1
    if (args.result.success) {
      const nextSuccesses = (cur.successes ?? 0) + 1
      if (nextSuccesses >= needed) {
        const applied = applySolveEffects(state, encounterId, encounter, puzzle, { ...cur, successes: nextSuccesses })
        const unlockNote = applied.unlockedLabel ? ` ${applied.unlockedLabel} unlocks.` : ""
        return {
          ...same,
          state: applied.state,
          facts: [
            `${actor.name} completes ${puzzle.label} (${nextSuccesses}/${needed} successes, ${args.result.total} vs DC ${puzzle.dc ?? 15}). ${puzzle.summary}${unlockNote}`,
          ],
          worldEffects: applied.worldEffects,
          loot: applied.loot,
        }
      }
      state = writePuzzleProgress(state, encounterId, puzzle.id, {
        ...cur,
        status: "unsolved",
        successes: nextSuccesses,
      })
      return {
        ...same,
        state,
        facts: [
          `${actor.name} makes progress on ${puzzle.label} (${nextSuccesses}/${needed} successes, ${args.result.total} vs DC ${puzzle.dc ?? 15}).`,
        ],
      }
    }

    const nextAttempts = cur.attempts + 1
    const lockedOut = puzzle.maxAttempts !== undefined && nextAttempts >= puzzle.maxAttempts
    state = writePuzzleProgress(state, encounterId, puzzle.id, {
      ...cur,
      status: lockedOut ? "failed" : "unsolved",
      attempts: nextAttempts,
    })
    const sprung = maybeSpringWrongTrap({
      encounterId,
      encounter,
      puzzle,
      actor,
      characters,
      state,
      d20: args.d20,
      roll: args.roll,
    })
    characters = sprung.characters
    state = sprung.state
    const failNote = lockedOut
      ? ` ${puzzle.failureSummary ?? `${puzzle.label} fails after ${nextAttempts} failed checks.`}`
      : puzzle.maxAttempts !== undefined
        ? ` (${nextAttempts}/${puzzle.maxAttempts} failures).`
        : "."
    return {
      ...same,
      characters,
      state,
      facts: [
        `${actor.name} fails the check for ${puzzle.label} (${args.result.total} vs DC ${puzzle.dc ?? 15})${failNote}`,
        ...sprung.facts,
      ],
      conditions: sprung.conditions,
      alertGuard: sprung.alertGuard,
    }
  }

  return same
}

export { puzzlePromptLines }
