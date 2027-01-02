import type { ConditionId } from "@d20/srd"
import { z } from "zod"
import type { GmPorts } from "../ports"
import { CAST_OFF } from "../sheet/cast-off"
import { hasCondition, isHidden } from "../sheet/conditions"
import { aboard, adrift, type Drift } from "../sheet/drift"
import { SEARCH_ROLL } from "../sheet/hiding"
import { hitPointsOf } from "../sheet/hit-points"
import type { EncounterFloor } from "../sheet/placement"
import { heightAt, inWater, type Point } from "../sheet/space"
import type { StoryBeat } from "../story/beats"
import {
  agreed,
  answersOf,
  deathsAsked,
  heroAnswer,
  type JudgedAnswers,
  judgedBeats,
  type JudgeQuestion,
  mostDecided,
  NOT_YET,
  needsBoat,
  type Parted,
  partedOn,
  perHero,
  picksOf,
  reopened,
  type RuntimeJudge,
  sceneHolds,
  type SceneRecord,
  type Slain,
  slainOf,
  standingsTold,
  waitsOn,
  wayTaken,
  YES,
} from "../story/judged"
import { playersNote } from "../story/players-note"
import { nameOf, scriptLine, storyNames, storyText } from "../story/render"
import { type SceneFact, sceneTurnsOf } from "../story/scene-state"
import type { FlagValue, WorldState } from "../story/world-state"
import type { TurnCharacter } from "../types/adventure"
import { hasFled, isApart, isDead, isDown, isHumanPc, isIncapacitated } from "../utils/turn-actors"
import type { RuntimeEncounter } from "../wiki-adventures/types"
import { checkImprovisedExitEvidence, evaluateImprovisedResolution, type ImprovisedResolutionCandidate, type ImprovisedResolutionVerdict, improvisedResolutionCandidateSchema } from "./improvised-exit"

// Judged encounters (plans/judged-encounters.md). A judge model answers the questions an encounter lists about what has
// happened, and the game does the rest: it reads what it already records, picks the way out by the encounter's own
// conditions, and sets the flags they set. The game master is then told where the story goes, and tells it.

export type JudgeTurn = {
  // Its answers are kept while the round is played, so a story already asked about is not asked about again.
  id?: string
  encounterId: string
  order?: number
  story: StoryBeat[]
  characters: TurnCharacter[]
  sceneFacts?: SceneFact[]
  judged?: JudgedAnswers
  drift?: Drift
}

export type JudgeArgs = {
  encounter: RuntimeEncounter
  turn: JudgeTurn
  /** The ways out open now, by the encounter they lead to: those the world state does not close. */
  open: readonly string[]
  /** Those of them still waiting for the whole party (../sheet/focus). */
  held?: ReadonlySet<string>
  worldState?: Partial<WorldState>
  summary?: string
  priorTurns?: readonly { encounterId: string; story: readonly StoryBeat[]; order?: number }[]
  /** The floor the scene is played on, as its boat has drifted. Read from the content when it is left out. */
  floor?: EncounterFloor
  /**
   * The round is over, so every flag the scene sets for itself is settled too, and a judge that cannot be asked fails
   * the round's end, as a game master that cannot be asked does. Before that, the round only plays on.
   */
  final?: boolean
  /** Told as the model is asked, and not when the game's record settles the scene by itself. */
  onAsk?: () => void
}

export type SceneVerdict = {
  /** The way out taken, or none. One still waiting on the party is named here too, for the round's end to gather them. */
  way?: string
  improvised?: ImprovisedResolutionVerdict
  /** What is settled in this scene so far, to keep on the turn. */
  judged: JudgedAnswers
  /** The flags whose condition holds as the round ends. */
  setFlags: Record<string, FlagValue>
  /** Heroes who walked into a death they had been warned of. The scene goes on for another round, so the others hear of it. */
  slain?: Slain[]
  /** What the game tells of where the heroes stand, once most have chosen a way or the party is split (../story/judged `mostDecided`), and with a flag it has just set (`tells`). */
  told?: string[]
  /** Those of `told` that came with a flag, which the game master is to leave to the game. */
  tells?: string[]
  /** The NPCs a flag it has just set walks somewhere. */
  moves?: { who: string; to: string }[]
  /** Heroes who chose another way than most, and do not go with them. */
  parted?: Parted[]
}

/** Whether a scene is judged where it is played. One that asks who is aboard is not where there is no boat to ask of. */
export const isJudged = (encounter: RuntimeEncounter | undefined, floor: EncounterFloor | undefined): encounter is RuntimeEncounter & { judge: RuntimeJudge } =>
  !!encounter?.judge && (!needsBoat(encounter.judge) || !!floor?.vessel)

/**
 * Whom this round's attacks were aimed at, hit or miss: attack rolls, harm one deals another, and the Shove or
 * Grapple of an Unarmed Strike, by the engine's own record of each.
 */
function attackedThisRound(story: readonly StoryBeat[]): Set<string> {
  const found = new Set<string>()
  const add = (attacker: string | undefined, target: string | undefined) => {
    if (attacker && target && attacker !== target) found.add(target)
  }
  for (const beat of story) {
    if (beat.by.step === "intro" || beat.by.step === "round") continue
    if (beat.kind === "roll") {
      if (beat.attack) add(beat.character, beat.attack.target)
      for (const harm of beat.harm ?? []) if (harm.kind === "damage") add(beat.spell ? beat.by.character : beat.character, harm.target)
    } else if (beat.kind === "feature") {
      if (beat.name === "Shove" || beat.name === "Grapple") add(beat.character, beat.target)
      for (const harm of beat.harm ?? []) if (harm.kind === "damage") add(beat.character, harm.target)
    }
  }
  return found
}

/** What the game records of a scene as it stands, for the conditions to read. */
export function sceneRecord(args: { turn: JudgeTurn; worldState?: Partial<WorldState>; floor?: EncounterFloor; round?: number; roundOver?: boolean }): SceneRecord {
  const { turn, floor } = args
  const find = (id: string) => turn.characters.find((c) => c.id === id)
  const attacked = attackedThisRound(turn.story)
  // The water comes up to the hull, so one shoved over the side lies within a rail's width of the deck: in the water,
  // and not aboard. One up on something over the water is in neither.
  const wet = (point: Point) => heightAt(point) <= 0 && inWater(floor?.water, point)
  const isAboard = (c: TurnCharacter) => (floor?.vessel && c.position ? aboard(floor.vessel, c.position) && !wet(c.position) : undefined)
  const able = () => turn.characters.filter((c) => c.type === "pc" && !isDown(c) && !hasFled(c))
  const anyOf = (found: (boolean | undefined)[]) => (found.includes(true) ? true : found.includes(undefined) ? undefined : false)
  const off = (c: TurnCharacter) => {
    const on = isAboard(c)
    return on === undefined ? undefined : !on
  }
  return {
    worldState: args.worldState,
    round: args.round ?? 0,
    roundOver: args.roundOver ?? false,
    // One no longer on the turn died, left for good, or was never brought in.
    out: (id) => {
      const c = find(id)
      return !c || isDead(c) || isDown(c) || hasFled(c) || (c.type === "npc" && !!c.yielded)
    },
    bloodied: (id) => {
      const c = find(id)
      if (!c) return false
      const hp = hitPointsOf(c)
      return hp ? hp.current * 2 <= hp.maximum : (c.healthPercent ?? 100) <= 50
    },
    attacked: (ids) => (ids === "anyone" ? attacked.size > 0 : ids.some((id) => attacked.has(id))),
    aboard: (id) => {
      if (!floor?.vessel) return undefined
      if (id !== "heroes") {
        const c = find(id)
        return c && !isDead(c) && !hasFled(c) ? isAboard(c) : false
      }
      return anyOf(able().map(isAboard))
    },
    ashore: (id) => {
      if (!floor?.vessel) return undefined
      if (id === "heroes") return anyOf(able().map(off))
      const c = find(id)
      return c && !isDead(c) && !hasFled(c) ? off(c) : false
    },
    hiddenAboard: () => {
      if (!floor?.vessel) return undefined
      const on = able().filter(isAboard)
      return on.length > 0 && on.every(isHidden)
    },
    searched: (ids) => turn.story.some((beat) => beat.kind === "roll" && beat.check === SEARCH_ROLL && !beat.success && ids.includes(beat.character)),
    adriftFor: turn.drift?.rounds ?? 0,
    inWater: (id) => {
      if (!floor?.water) return undefined
      const c = find(id)
      if (!c) return false
      if (c.position && wet(c.position)) return true
      // In and out again within the round: thrown over the rail, and pulled back. A walk told as the last round ended is
      // left out, since a boat adrift has moved the river's edges since.
      if (turn.story.some((beat) => beat.kind === "move" && beat.by.step !== "round" && beat.character === id && beat.path.some(wet))) return true
      return c.position ? false : undefined
    },
    pinned: (id) => {
      const c = find(id)
      return !!c && (isIncapacitated(c) || hasCondition(c, "grappled") || hasCondition(c, "restrained"))
    },
    has: (id, condition) => {
      const c = find(id)
      return !!c && hasCondition(c, condition as ConditionId)
    },
  }
}

/**
 * Whom a question asked of each hero is asked of: those here who can still speak for themselves. AI companions go where
 * the players do, so they are asked only where no player's hero can answer. One who rides apart has no say in where the
 * others go.
 */
export const heroesAsked = (characters: readonly TurnCharacter[]) => {
  const names = storyNames(characters)
  const able = characters.filter((c) => c.type === "pc" && !isDead(c) && !isDown(c) && !hasFled(c) && !isApart(c, characters))
  const played = able.filter(isHumanPc)
  return (played.length ? played : able).map(({ id }) => ({ id, name: nameOf(names, id) }))
}

/** Whom a question asked of each rider is asked of. */
export const ridersAsked = (characters: readonly TurnCharacter[]) => {
  const names = storyNames(characters)
  return characters.filter((c) => isApart(c, characters)).map(({ id }) => ({ id, name: nameOf(names, id) }))
}

const readsAs = (question: JudgeQuestion, answer: string) => (answer === YES && !question.choices ? "yes" : `${answer} (${question.choices?.[answer] ?? answer})`)

/** What the judge is asked, with one asked of each hero as `perHero` gives it, and the shape of its reply. The reply names the beat before the answer, so it looks first. */
export function judgeAsk(args: { encounter: RuntimeEncounter & { judge: RuntimeJudge }; turn: JudgeTurn; questions: readonly JudgeQuestion[]; summary?: string; improvise?: readonly string[] }) {
  const { encounter, turn, questions } = args
  const names = storyNames(turn.characters)
  const { opening, round: played } = judgedBeats(turn.story)
  const standings = standingsTold(encounter.judge.questions)
  const round = played.filter((beat) => !(beat.kind === "narration" && standings.has(beat.text)))
  const settled = perHero(encounter.judge.questions, heroesAsked(turn.characters), ridersAsked(turn.characters)).flatMap((question) => {
    const answer = turn.judged?.[question.id]
    return answer ? [`- ${question.ask} ${readsAs(question, answer)}`] : []
  })
  const state = (c: TurnCharacter) => (isDead(c) ? ", dead" : hasFled(c) ? ", gone" : isDown(c) ? ", down" : isApart(c, turn.characters) ? ", away from the others" : "")
  const before = (args.summary ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-3)
  const ways = encounter.transitions.filter((way) => args.improvise?.includes(way.toEncounterId))
  const spoken = questions.filter((question) => question.byWord).length
  const deeds = spoken === questions.length ? "" : ` A plan, a threat, an offer, a question or a promise is not the deed${spoken ? ", except where a question says their word settles it" : ""}, and what may come next has not happened.`
  const parts = [
    `You are the judge of a tabletop scene. You say what has happened in it. The game decides what follows from that, so give no thought to where it leads.`,
    `The scene is "${encounter.title}".${encounter.objective ? ` The heroes' objective: ${encounter.objective}` : ""}`,
    `Who is here: ${turn.characters.map((c) => `${nameOf(names, c.id)} (${c.type === "pc" ? "hero" : "not a hero"}${state(c)})`).join(", ")}.`,
    before.length ? `What happened before this round:\n${before.join("\n")}` : "",
    turn.sceneFacts?.length ? `Settled scene facts:\n${turn.sceneFacts.map((fact) => `- ${fact.text}`).join("\n")}` : "",
    settled.length ? `Answered already in this scene:\n${settled.join("\n")}` : "",
    playersNote(turn).trim(),
    opening.length ? `How the scene opened, before anyone here did anything:\n${storyText(opening, names)}` : "",
    `This round so far, by beat:\n${round.map((beat, i) => `${i + 1}. ${scriptLine(beat, names)}`).join("\n")}`,
    questions.length
      ? `Your questions:\n${questions
          .map((question) => {
            const now = question.canChange && turn.judged?.[question.id]
            const choices = question.choices ? `\n${Object.entries(question.choices).map(([id, means]) => `  "${id}": ${means}`).join("\n")}` : ` Answer "${YES}" once it has.`
            const byWord = question.byWord ? "\n  Their word settles this one, before anything is done about it." : ""
            return `- ${question.id}: ${question.ask}${choices}${byWord}${now ? `\n  It stands at "${now}". Answer again only if a beat above changes that, and "${NOT_YET}" if none does.` : ""}`
          })
          .join("\n")}

For each question, first find the one beat above that answers it and give its number as "beat". Then give the "answer". When no beat does, give beat 0 and the answer "${NOT_YET}".
- Judge only what the beats above tell as done or said.${deeds}
- Every part of an answer must be true, of the very person the question names.
- Judge what people mean, not the words they use. The same thing said another way counts.
- When you are not sure, the answer is "${NOT_YET}".`
      : "",
    ways.length
      ? `Then "improvised", for a solution nobody planned. Give it only if a hero has already reached the scene's objective in a way none of these describes, and a roll, spell or settled fact above made it so. Never for a plan, a claim or a hope. Its destinationId is the one of these that such an ending fits best:\n${ways
          .map((way) => `- ${way.toEncounterId}: ${way.condition}`)
          .join("\n")}\nOtherwise leave "improvised" out.`
      : "",
  ]
  const schema = z.object({
    ...Object.fromEntries(
      questions.map((question) => [
        question.id,
        z.object({
          beat: z.number().int().min(0).describe("The number of the beat that answers it, or 0 when none does."),
          answer: z.enum([NOT_YET, ...answersOf(question)] as [string, ...string[]]),
        }),
      ])
    ),
    ...(ways.length ? { improvised: improvisedResolutionCandidateSchema.optional() } : {}),
  })
  return { prompt: parts.filter(Boolean).join("\n\n"), schema, beats: round.length }
}

type Reply = Record<string, { beat: number; answer: string } | ImprovisedResolutionCandidate | undefined>

/** The answers a reply gives, less those it is unsure of and those that point at no beat. */
export function answersIn(reply: Reply, questions: readonly JudgeQuestion[], beats: number): JudgedAnswers {
  return Object.fromEntries(
    questions.flatMap((question) => {
      const given = reply[question.id] as { beat: number; answer: string } | undefined
      return given && answersOf(question).includes(given.answer) && given.beat >= 1 && given.beat <= beats ? [[question.id, given.answer]] : []
    })
  )
}

// What the judge has said of a round still being played: the story it read, what it was asked, and what it settled. What
// it settled holds as the story grows, and not once a player has gone back on a part of it.
type Heard = { story: string; asked: Set<string>; answers: JudgedAnswers; improvised?: ImprovisedResolutionCandidate; askedToImprovise?: boolean }
const heard = new Map<string, Heard>()
const KEPT = 24

export function createSceneJudge(ports: Pick<GmPorts, "llm" | "content">) {
  /** What the judge and the game make of a scene so far, or undefined where the scene is not judged. */
  return async function judgeScene(args: JudgeArgs): Promise<SceneVerdict | undefined> {
    const { encounter, worldState, final = false } = args
    if (!encounter.judge) return undefined
    const berth = args.floor ?? (await ports.content.floor?.(encounter.id))
    const floor = args.floor ?? (berth && adrift(berth, args.turn.drift))
    if (!isJudged(encounter, floor)) return undefined
    const { judge } = encounter
    const scene = args.priorTurns?.length
      ? sceneTurnsOf(
          args.priorTurns.map((t) => ({ encounterId: t.encounterId, story: [...t.story], order: t.order })),
          { encounterId: args.turn.encounterId, story: args.turn.story, order: args.turn.order }
        )
      : [args.turn]
    const priorTurns = scene.slice(0, -1)
    // The line was cut this round, by one the encounter has cut it (../sheet/cast-off). The flag is saved as the round
    // ends, and the boat is loose from the cut on.
    const loosed = encounter.drift && args.turn.story.some((beat) => beat.kind === "feature" && beat.name === CAST_OFF) ? { [encounter.drift.flag]: true } : undefined
    const record = sceneRecord({ turn: args.turn, worldState: loosed ? { ...worldState, flags: { ...worldState?.flags, ...loosed } } : worldState, floor, round: final ? scene.length : scene.length - 1, roundOver: final })
    const ways = judge.ways.filter((way) => args.open.includes(way.to))

    const key = args.turn.id ? `${encounter.adventureId}/${encounter.id}/${args.turn.id}` : undefined
    const story = JSON.stringify(args.turn.story)
    const last = key ? heard.get(key) : undefined
    const kept = last && story.startsWith(last.story.slice(0, -1)) ? last : undefined
    const heroes = heroesAsked(args.turn.characters)
    const picks = picksOf(judge.questions, heroes, args.turn.story)
    const now: Heard = kept?.story === story ? kept : { story, asked: new Set(), answers: agreed(judge.questions, heroes, { ...args.turn.judged, ...kept?.answers, ...picks }) }
    // What the game answers by itself needs no asking, unless that waits on another question.
    const timed = final ? judge.questions.filter((question) => question.byGame && !now.answers[question.id]) : []
    const byGame = (closed: boolean) => {
      for (const { id, byGame: when } of timed) if (when && sceneHolds(when, record, now.answers, closed)) now.answers = { ...now.answers, [id]: YES }
    }
    byGame(false)
    const turn: JudgeTurn = { ...args.turn, judged: now.answers }

    // One who can change their mind is asked again while the story goes on, so what they last said settles nothing yet.
    // One who clicked their answer this round has given it.
    const clicked = (id: string) => heroes.every((hero) => heroAnswer(id, hero.id) in picks)
    const mayChange = new Set(judge.questions.filter((question) => (question.eachHero ? !clicked(question.id) : question.canChange) && !now.asked.has(question.id)).map((question) => question.id))
    const firm = Object.fromEntries(Object.entries(now.answers).filter(([id]) => !mayChange.has(id)))
    const { way: sure, open: undecided } = wayTaken(ways, record, firm)
    // A flag that stands as an effect would set it needs no asking.
    const unset = (judge.sets ?? []).filter((effect) => Object.entries(effect.setFlags).some(([flag, value]) => worldState?.flags?.[flag] !== value))
    const forFlags = unset.flatMap((effect) => waitsOn(effect.when, record, firm))
    // Whether one who rides apart has come back is settled as the round ends, since the game then puts them there.
    const riders = ridersAsked(args.turn.characters)
    const forRiders = final && riders.length ? judge.questions.filter((question) => question.eachRider).map((question) => question.id) : []
    const forTimed = timed.flatMap(({ byGame: when }) => (when ? waitsOn(when, record, firm) : []))
    const waiting = new Set([...undecided, ...forTimed, ...(undecided.length || final ? forFlags : []), ...forRiders].filter((id) => !now.asked.has(id)))
    // A round nobody has acted in yet has nothing to answer from.
    const acted = judgedBeats(turn.story).round.length > 0
    const asking = acted ? judge.questions.filter((question) => waiting.has(question.id)) : []
    // A death a hero is warned of is settled as the round ends, by what stood as it opened (../story/judged).
    const before = args.turn.judged ?? {}
    const ofDeaths = final && acted ? deathsAsked(judge, heroes, before).filter((question) => !now.asked.has(question.id)) : []
    const questions = [...perHero(asking, heroes, riders).filter((question) => !(question.id in picks)), ...ofDeaths]

    // A solution nobody wrote needs an objective, and a roll, a spell or a flag behind it. It is asked about beside the
    // questions, or by itself as a round ends that settled something new.
    const evidenceOptions = { priorTurns, encounter }
    const allowed = args.open.filter((id) => !args.held?.has(id))
    const backed = !sure && !now.askedToImprovise && !!encounter.objective && allowed.length > 0 && checkImprovisedExitEvidence(turn, worldState, evidenceOptions).hasAnyBacking
    const improvising = backed && (questions.length > 0 || (final && checkImprovisedExitEvidence({ story: turn.story, characters: turn.characters }, undefined, { encounter }).hasSettledRoll))

    if (questions.length || improvising) {
      const ask = judgeAsk({ encounter, turn, questions, summary: args.summary, ...(improvising ? { improvise: allowed } : {}) })
      let reply: Reply
      args.onAsk?.()
      try {
        reply = (await ports.llm.generateObject({ prompt: ask.prompt, schema: ask.schema })).object as Reply
      } catch (error) {
        if (final) throw error
        console.warn("[judge] Could not ask, so the round plays on:", error)
        return { judged: now.answers, setFlags: {} }
      }
      const given = answersIn(reply, questions, ask.beats)
      now.answers = agreed(judge.questions, heroes, { ...now.answers, ...given })
      for (const question of [...asking, ...ofDeaths]) now.asked.add(question.id)
      if (improvising) {
        now.askedToImprovise = true
        now.improvised = reply.improvised as ImprovisedResolutionCandidate | undefined
      }
      console.log(`[judge] ${encounter.id}: ${questions.map((question) => `${question.id}=${given[question.id] ?? NOT_YET}`).join(", ")}${now.improvised ? `, improvised ${now.improvised.destinationId}` : ""}`)
    }
    byGame(true)
    if (key) {
      heard.delete(key)
      heard.set(key, now)
      for (const old of [...heard.keys()].slice(0, Math.max(0, heard.size - KEPT))) heard.delete(old)
    }

    // Heads are counted once, as the round ends. What is kept of the round itself is left as it was, so a round ended
    // again after a failed call counts the same.
    const { answers, told } = final ? mostDecided(judge.questions, heroes, now.answers) : { answers: now.answers, told: [] }
    const setFlags: Record<string, FlagValue> = final ? { ...loosed } : {}
    const holding = final ? (judge.sets ?? []).filter((effect) => sceneHolds(effect.when, record, answers, true)) : []
    for (const effect of holding) Object.assign(setFlags, effect.setFlags)
    const slain = final ? slainOf(judge, heroes, before, now.answers) : []
    if (slain.length) return { judged: now.answers, setFlags, slain }
    const { way } = wayTaken(ways, record, answers, true)
    const parted = way ? partedOn(judge, way, heroes, answers) : []
    if (way) return { way, judged: answers, setFlags, ...(parted.length ? { parted } : {}) }
    if (now.improvised) {
      const improvised = evaluateImprovisedResolution({ objective: encounter.objective, allowedDestinationIds: allowed, candidate: now.improvised, turn, worldState, evidenceOptions })
      if (improvised.accepted) return { way: improvised.destinationId, improvised, judged: now.answers, setFlags }
      console.warn(`[judge] Unbacked improvised way out of ${encounter.id}: ${improvised.reason}`)
    }
    const fired = holding.filter((effect) => unset.includes(effect))
    const tells = fired.flatMap((effect) => effect.tells ?? [])
    const all = [...told, ...tells]
    const moves = fired.flatMap((effect) => effect.moves ?? [])
    return { judged: reopened(fired, answers), setFlags, ...(all.length ? { told: all } : {}), ...(tells.length ? { tells } : {}), ...(moves.length ? { moves } : {}) }
  }
}
