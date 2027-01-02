import { z } from "zod"
import { hasText, type StoryBeat, type TextBeat } from "./beats"
import { evaluateCondition, flagValueSchema, type FlagValue, type WorldCondition, worldConditionSchema, type WorldState } from "./world-state"

// A judged encounter: beside its prose, the questions a judge model answers about what has happened, and the conditions
// that take each way out (plans/judged-encounters.md). The judge says what was said or decided. The game reads the rest
// from its own record, and picks the way out. Pure ES2021 with zero SRD/Next/Clerk/Convex imports, so Convex bundles it.

/** The answer to every question until the story shows another, and whenever the judge is unsure. */
export const NOT_YET = "not yet"
export const YES = "yes"

export type JudgeQuestion = {
  id: string
  ask: string
  /** The sentence of the encounter's prose the question came from. The compiler warns once it is gone. */
  from: string
  /** What each answer means. Without them the question is yes or no. */
  choices?: Record<string, string>
  /** Asked again once answered, for someone who can change their mind. The latest answer stands. */
  canChange?: true
  /** Settled by what someone says, such as an agreement or where they are going. Elsewhere a promise is not the deed. */
  byWord?: true
  /**
   * Asked of each hero here able to act, whom `ask` names as {hero}, and asked again each round. It is answered while
   * they all give one answer. The judge says what each has chosen, and the game sees whether they agree.
   */
  eachHero?: true
  /**
   * Beside `eachHero`: each answer as a player is offered it once another hero has chosen it (../services/way-offer),
   * in words that follow "Let’s", such as "take the road to Kordavos".
   */
  offer?: Record<string, string>
  /**
   * Beside `offer`, where every way the answers take ends the story: most of the heroes settle it, a round after the
   * others are told so, and nobody is dragged along (`mostDecided`, `partedOn`). Without it, they must all agree.
   */
  mostDecide?: true
  /**
   * Beside `mostDecide`: the answers that lead to another scene and not to an ending, each with the ending of one who
   * gives it while most set out. Nobody parts from the others over one of these: where most stay, all do.
   */
  stays?: Record<string, string>
  /**
   * Asked as a round ends of each hero who rides apart from the others (../utils/turn-actors `isApart`), whom `ask` names
   * as {hero}. A yes puts that hero back with them (../sheet/stowaways).
   */
  eachRider?: true
  /**
   * The game answers yes by itself as a round ends with this holding, whether or not the game master has told it yet.
   * For an outside event the notes time, such as a boat casting off, which a model may put off round after round.
   * It may wait on another question, for what the players do to stop it.
   */
  byGame?: SceneCondition
}

/**
 * What takes a way out, or sets a flag, while a scene plays: everything a WorldCondition reads, with what the game
 * records of this scene and what the judge has answered. Read only here. Loot, variants and hotspots are read where
 * there is no round to look at, so they keep to WorldCondition.
 */
export type SceneCondition =
  | WorldCondition
  | { judged: string | { id: string; equals: string } }
  // This many of the scene's rounds have been played out, so it comes true as that round ends and not as it begins. For
  // an outside event only, never a choice that is the players' to make.
  | { roundAtLeast: number }
  // Everyone has had their turn this round. Ways out are looked for after each one acts, so what gives the players a
  // round waits for this.
  | { roundOver: true }
  // Out of it: dead, down, fled, yielded, or no longer in the scene.
  | { out: string }
  // At half their maximum hit points or fewer (SRD 5.2.1 Bloodied).
  | { bloodied: string }
  // Someone else attacked them this round, hit or miss. "anyone" is any of those here.
  | { attacked: string | string[] }
  // Aboard the set's boat. "heroes" is any hero able to act.
  | { aboard: string }
  // Off the set's boat, on land or in the water. "heroes" is any hero able to act.
  | { ashore: string }
  // "heroes" is every hero aboard who is able to act, and there is one: all of them hidden by the Hide action.
  | { hiddenAboard: "heroes" }
  // Any of these took the Search action this round and found nobody.
  | { searched: string | string[] }
  // The set's boat has been adrift for this many rounds as this one opened.
  | { adriftFor: number }
  // In the water now, or at any time this round.
  | { inWater: string }
  // Cannot go anywhere: Grappled, Restrained, or Incapacitated by whatever cause.
  | { pinned: string }
  // Under a condition, such as Charmed.
  | { has: { id: string; condition: string } }
  | { not: SceneCondition }
  | { all: SceneCondition[] }
  | { any: SceneCondition[] }

/**
 * Flags the game sets by itself once their condition holds, whether or not the scene ends. `reopens` names an answer
 * that stands no longer once they are set, for a warning that lands after someone has chosen: they must choose again.
 * `tells` is what the players read as the flags are set, after the round's own story, for what must not wait on a model.
 * `moves` walks NPCs of the scene to places on its floor as the flags are set, outside a fight.
 */
export type JudgedEffect = { when: SceneCondition; setFlags: Record<string, FlagValue>; reopens?: { id: string; equals: string }; tells?: string; moves?: { who: string; to: string }[] }

/**
 * A death a hero is warned of and walks into: `warned` and `goesOn` are yes or no questions asked of each hero as a
 * round ends. One who has gone on, in a later round than the one they were warned in, is killed, with no roll and in
 * an adventure where heroes do not otherwise die. The game tells it: `told` to that hero, and `heard` to those left,
 * with the hero's name for {hero}.
 */
export type JudgedDeath = { warned: string; goesOn: string; told: string; heard: string }

/** As an author writes it. The compiler adds `ways` from the encounter's transition rules. */
export type JudgeBlock = { questions: JudgeQuestion[]; sets?: JudgedEffect[]; deaths?: JudgedDeath[] }

export type RuntimeJudge = JudgeBlock & {
  /** Each way out and what takes it, in the order they are tried. */
  ways: { to: string; when: SceneCondition }[]
}

/** What the judge has settled in this scene: each answered question's answer, and each hero's own to one asked of each. Kept on the turn from round to round. */
export const judgedAnswersSchema = z.record(z.string(), z.string())
export type JudgedAnswers = z.infer<typeof judgedAnswersSchema>

const idSchema = z.string().min(1)
// A question's id is a key of the judge's reply and of a saved record, where Convex takes no other marks. A model's
// tools take a key of 64 at most, and a hero's id may be put after this one.
const questionIdSchema = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,23}$/)

export const sceneConditionSchema: z.ZodType<SceneCondition> = z.lazy(() =>
  z.union([
    z.object({ judged: z.union([idSchema, z.object({ id: idSchema, equals: idSchema }).strict()]) }).strict(),
    z.object({ roundAtLeast: z.number().int().min(1) }).strict(),
    z.object({ roundOver: z.literal(true) }).strict(),
    z.object({ out: idSchema }).strict(),
    z.object({ bloodied: idSchema }).strict(),
    z.object({ attacked: z.union([idSchema, z.array(idSchema).min(1)]) }).strict(),
    z.object({ aboard: idSchema }).strict(),
    z.object({ ashore: idSchema }).strict(),
    z.object({ hiddenAboard: z.literal("heroes") }).strict(),
    z.object({ searched: z.union([idSchema, z.array(idSchema).min(1)]) }).strict(),
    z.object({ adriftFor: z.number().int().min(1) }).strict(),
    z.object({ inWater: idSchema }).strict(),
    z.object({ pinned: idSchema }).strict(),
    z.object({ has: z.object({ id: idSchema, condition: idSchema }).strict() }).strict(),
    z.object({ not: sceneConditionSchema }).strict(),
    z.object({ all: z.array(sceneConditionSchema).min(1) }).strict(),
    z.object({ any: z.array(sceneConditionSchema).min(1) }).strict(),
    // One that names two things would have the second dropped without a word.
    z
      .unknown()
      .refine((condition) => !!condition && typeof condition === "object" && Object.keys(condition).length === 1)
      .pipe(worldConditionSchema),
  ])
) as z.ZodType<SceneCondition>

/** When an NPC gives its turn to the Search action, where the encounter settles it (../services/npc-turn-service `looksNow`). */
export const searchRuleSchema = z
  .object({
    /** While it holds, the turn is a search for whoever hides on the NPC's side of the boat's rail. */
    when: sceneConditionSchema.optional(),
    /** While it holds and `when` does not, the NPC does not choose a search of its own. */
    never: sceneConditionSchema.optional(),
  })
  .strict()
export type SearchRule = z.infer<typeof searchRuleSchema>

/** Whom an NPC means to put overboard, and while what holds. Its turns then go to that, as the engine plans them (../sheet/throw-overboard). */
export const throwRuleSchema = z.object({ who: idSchema, when: sceneConditionSchema }).strict()
export type ThrowRule = z.infer<typeof throwRuleSchema>

/**
 * How an NPC cuts the scene's boat loose: the place the line is tied `at`, and `when` it makes for it. The engine plans
 * those turns (../sheet/cast-off), tells them in the authored words, and sets the flag the encounter's `drift` waits on
 * as the round of the cut ends. Once over the line it cuts it, whether `when` or its own choice brought it there.
 */
export const castOffRuleSchema = z.object({ at: idSchema, when: sceneConditionSchema, stands: z.string().min(1), cuts: z.string().min(1) }).strict()
export type CastOffRule = z.infer<typeof castOffRuleSchema>

export const judgeBlockSchema = z
  .object({
    questions: z.array(
      z
        .object({
          id: questionIdSchema,
          ask: z.string().min(1),
          from: z.string().min(1),
          choices: z.record(z.string().min(1), z.string().min(1)).optional(),
          canChange: z.literal(true).optional(),
          byWord: z.literal(true).optional(),
          eachHero: z.literal(true).optional(),
          offer: z.record(z.string().min(1), z.string().min(1)).optional(),
          mostDecide: z.literal(true).optional(),
          stays: z.record(z.string().min(1), idSchema).optional(),
          eachRider: z.literal(true).optional(),
          byGame: sceneConditionSchema.optional(),
        })
        .strict()
        .refine((question) => !(question.eachHero && question.eachRider), "a question is asked of each hero or of each rider, not both")
    ),
    sets: z
      .array(
        z
          .object({
            when: sceneConditionSchema,
            setFlags: z.record(z.string(), flagValueSchema),
            reopens: z.object({ id: idSchema, equals: idSchema }).strict().optional(),
            tells: z.string().min(1).optional(),
            moves: z.array(z.object({ who: idSchema, to: idSchema }).strict()).min(1).optional(),
          })
          .strict()
      )
      .optional(),
    deaths: z.array(z.object({ warned: idSchema, goesOn: idSchema, told: z.string().min(1), heard: z.string().min(1) }).strict()).optional(),
  })
  .strict()

/** A question's answers besides "not yet". */
export const answersOf = (question: JudgeQuestion): string[] => (question.choices ? Object.keys(question.choices) : [YES])

/** The id one hero's own answer to a question asked of each is kept under. */
export const heroAnswer = (question: string, hero: string) => `${question}_${hero}`

type Asked = { id: string; name: string }

/** The questions as the judge is asked them, one asked of each hero once for each of them here, and one of each rider once for each of those. */
export const perHero = (questions: readonly JudgeQuestion[], heroes: readonly Asked[], riders: readonly Asked[] = []): JudgeQuestion[] =>
  questions.flatMap(({ eachHero, eachRider, ...question }) => {
    const each = ({ id, name }: Asked) => ({ ...question, id: heroAnswer(question.id, id), ask: question.ask.replaceAll("{hero}", name) })
    return eachHero ? heroes.map((hero) => ({ ...each(hero), canChange: true as const })) : eachRider ? riders.map(each) : [question]
  })

/** The answers with those the heroes give as one, and without any they no longer agree on. */
export function agreed(questions: readonly JudgeQuestion[], heroes: readonly { id: string }[], answers: JudgedAnswers): JudgedAnswers {
  const each = new Map(questions.filter((question) => question.eachHero).map(({ id }) => [id, new Set(heroes.map((hero) => answers[heroAnswer(id, hero.id)]))]))
  const kept = Object.entries(answers).filter(([id]) => !each.has(id))
  return Object.fromEntries([...kept, ...[...each].flatMap(([id, given]) => ([...given].length === 1 && [...given][0] ? [[id, [...given][0]!]] : []))])
}

// How a question most decide stood as the last round ended, kept beside the heroes' own answers: what most had chosen, or
// `NOT_YET` for a party split down the middle. No hero's id is this.
const mostKey = (question: string) => heroAnswer(question, "_most")
const SPLIT = "The party is split over where to go. Nobody sets out until most of them agree."
const readyTo = (way: string) => `The party is ready to ${way}. Anyone with other plans may still say so, and go their own way.`
const stayingTo = (way: string) => `The party is ready to ${way}. Nobody sets out until most of them agree to.`
const toldOf = (question: JudgeQuestion, answer: string) => (question.stays?.[answer] ? stayingTo : readyTo)(question.offer![answer])

/** All the game may tell of where the heroes stand on a question. It is no hero's word, so the judge is not shown it. */
export const standingsTold = (questions: readonly JudgeQuestion[]): Set<string> =>
  new Set(questions.flatMap((question) => (question.mostDecide && question.offer ? [SPLIT, ...Object.keys(question.offer).map((answer) => toldOf(question, answer))] : [])))

/**
 * Heads counted as a round ends, for the questions most decide, over answers `agreed` has been through. An answer leads
 * once half the heroes or more have given it, and more than have given any other. The first round it leads, the others
 * are told. If it still leads a round later, it is the party's answer.
 */
export function mostDecided(questions: readonly JudgeQuestion[], heroes: readonly { id: string }[], answers: JudgedAnswers): { answers: JudgedAnswers; told: string[] } {
  const next = { ...answers }
  const told: string[] = []
  for (const question of questions) {
    if (!question.mostDecide || !question.offer) continue
    const key = mostKey(question.id)
    const stood = answers[key]
    delete next[key]
    if (answers[question.id]) continue
    const given = heroes.flatMap(({ id }) => answers[heroAnswer(question.id, id)] ?? [])
    const lead = answersOf(question).find((answer) => {
      const chose = 2 * given.filter((each) => each === answer).length
      return chose >= heroes.length && chose > given.length
    })
    if (lead) next[key] = lead
    else if (given.length && given.length === heroes.length) next[key] = NOT_YET
    if (lead && lead === stood) next[question.id] = lead
    else if (next[key] && next[key] !== stood) told.push(lead ? toldOf(question, lead) : SPLIT)
  }
  return { answers: next, told }
}

/** A hero who did not go with the others, and the ending their own choice leads to. */
export type Parted = { id: string; to: string }

/** The world flag that keeps where a hero's own story ended. Its epilogue reads it (./epilogue), and it goes no further. */
export const partedFlag = (hero: string) => `parted.${hero}`

/** Who chose otherwise than the party that now leaves by `way`. One who never chose goes along. */
export function partedOn(judge: RuntimeJudge, way: string, heroes: readonly { id: string }[], answers: JudgedAnswers): Parted[] {
  const ways = judge.ways.map(({ to, when }) => ({ to, reads: sceneConditionRefs(when).judged }))
  return judge.questions
    .filter(({ id, mostDecide, stays }) => mostDecide && answers[id] && !stays?.[answers[id]] && ways.some(({ to, reads }) => to === way && reads.some((ref) => ref.id === id)))
    .flatMap((question) =>
      heroes.flatMap(({ id }) => {
        const own = answers[heroAnswer(question.id, id)]
        if (!own || own === answers[question.id]) return []
        return [{ id, to: question.stays?.[own] ?? ways.find(({ reads }) => reads.some((ref) => ref.id === question.id && ref.equals === own))?.to ?? way }]
      })
    )
}

export const partedBeats = (parted: readonly Parted[], characters: readonly { id: string; name: string }[]): StoryBeat[] =>
  parted.flatMap(({ id }) => {
    const hero = characters.find((c) => c.id === id)
    return hero ? [{ kind: "narration" as const, by: { step: "round" as const }, text: `${hero.name.split(" ")[0]} parts ways with the others here.` }] : []
  })

/** The answers without those an effect reopens, whoever gave them. */
export function reopened(effects: readonly JudgedEffect[], answers: JudgedAnswers): JudgedAnswers {
  const gone = effects.flatMap(({ reopens }) => (reopens ? [reopens] : []))
  // A hero's own answer is kept under the question's id and theirs.
  const of = (key: string, id: string) => key === id || key.startsWith(heroAnswer(id, ""))
  return gone.length ? Object.fromEntries(Object.entries(answers).filter(([key, answer]) => !gone.some(({ id, equals }) => of(key, id) && answer === equals))) : answers
}

/**
 * What is still to be asked of each hero about a death they can walk into: whether they have been warned, and from the
 * round after that, whether they went on. `before` is what was settled as the round opened.
 */
export const deathsAsked = (judge: JudgeBlock, heroes: readonly Asked[], before: JudgedAnswers): JudgeQuestion[] =>
  (judge.deaths ?? []).flatMap(({ warned, goesOn }) =>
    heroes.flatMap((hero) => {
      const id = before[heroAnswer(warned, hero.id)] === YES ? goesOn : warned
      return perHero(judge.questions.filter((question) => question.id === id), [hero])
    })
  )

/** Who a round has killed, by the death they were warned of. */
export type Slain = { id: string; death: JudgedDeath }

/** The heroes warned before this round who have gone on in it. */
export const slainOf = (judge: JudgeBlock, heroes: readonly { id: string }[], before: JudgedAnswers, answers: JudgedAnswers): Slain[] =>
  heroes.flatMap(({ id }) => {
    const death = judge.deaths?.find(({ warned, goesOn }) => before[heroAnswer(warned, id)] === YES && answers[heroAnswer(goesOn, id)] === YES)
    return death ? [{ id, death }] : []
  })

/** Each death as its hero reads it, and what the heroes still living hear, if any are. */
export const slainBeats = (slain: readonly Slain[], characters: readonly { id: string; name: string }[], living: boolean): StoryBeat[] =>
  slain.flatMap(({ id, death }): StoryBeat[] => {
    const say = (text: string) => text.replaceAll("{hero}", characters.find((c) => c.id === id)?.name.split(" ")[0] ?? "")
    return [
      { kind: "action", by: { step: "round" }, actor: id, text: say(death.told), private: true },
      ...(living ? [{ kind: "narration" as const, by: { step: "round" as const }, text: say(death.heard) }] : []),
    ]
  })

/**
 * What heroes clicked this round, each under their own answer's id. A click is exact, so no judge is asked about it, and
 * it stands until the hero says something more.
 */
export function picksOf(questions: readonly JudgeQuestion[], heroes: readonly { id: string }[], story: readonly StoryBeat[]): JudgedAnswers {
  const last = new Map(story.flatMap((beat) => (beat.kind === "reply" ? [[beat.character, beat.pick]] : [])))
  return Object.fromEntries(
    heroes.flatMap(({ id }) => {
      const pick = last.get(id)
      const question = pick && questions.find((each) => each.id === pick.question && each.eachHero)
      return question && answersOf(question).includes(pick.answer) ? [[heroAnswer(question.id, id), pick.answer]] : []
    })
  )
}

/** What a scene condition reads. `undefined` where the game cannot say. */
export type SceneRecord = {
  worldState?: Partial<WorldState>
  /** The rounds of the scene played out so far. */
  round: number
  /** Whether the round is ending, with everyone's turn taken. */
  roundOver: boolean
  out: (id: string) => boolean
  bloodied: (id: string) => boolean
  attacked: (ids: readonly string[] | "anyone") => boolean
  aboard: (id: string) => boolean | undefined
  ashore: (id: string) => boolean | undefined
  hiddenAboard: () => boolean | undefined
  searched: (ids: readonly string[]) => boolean
  /** The rounds the boat had been adrift as this one opened. */
  adriftFor: number
  inWater: (id: string) => boolean | undefined
  pinned: (id: string) => boolean
  has: (id: string, condition: string) => boolean
}

/**
 * Whether a condition holds: true, false, or undefined while it waits on a question, or on a fact the game cannot say.
 * `answers` holds what is settled. With `closed`, a question still open counts as not met, since the judge has been
 * asked and is not sure.
 */
export function sceneHolds(condition: SceneCondition, record: SceneRecord, answers: JudgedAnswers, closed = false): boolean | undefined {
  const each = (inner: SceneCondition) => sceneHolds(inner, record, answers, closed)
  if ("judged" in condition) {
    const want = typeof condition.judged === "string" ? { id: condition.judged, equals: YES } : condition.judged
    const got = answers[want.id]
    return got === undefined ? (closed ? false : undefined) : got === want.equals
  }
  if ("roundAtLeast" in condition) return record.round >= condition.roundAtLeast
  if ("roundOver" in condition) return record.roundOver
  if ("out" in condition) return record.out(condition.out)
  if ("bloodied" in condition) return record.bloodied(condition.bloodied)
  if ("attacked" in condition) return record.attacked(condition.attacked === "anyone" ? "anyone" : [condition.attacked].flat())
  if ("aboard" in condition) return record.aboard(condition.aboard)
  if ("ashore" in condition) return record.ashore(condition.ashore)
  if ("hiddenAboard" in condition) return record.hiddenAboard()
  if ("searched" in condition) return record.searched([condition.searched].flat())
  if ("adriftFor" in condition) return record.adriftFor >= condition.adriftFor
  if ("inWater" in condition) return record.inWater(condition.inWater)
  if ("pinned" in condition) return record.pinned(condition.pinned)
  if ("has" in condition) return record.has(condition.has.id, condition.has.condition)
  if ("not" in condition) {
    const inner = each(condition.not)
    return inner === undefined ? undefined : !inner
  }
  if ("all" in condition) {
    const found = condition.all.map(each)
    return found.includes(false) ? false : found.includes(undefined) ? undefined : true
  }
  if ("any" in condition) {
    const found = condition.any.map(each)
    return found.includes(true) ? true : found.includes(undefined) ? undefined : false
  }
  return evaluateCondition(record.worldState, condition)
}

/** The questions a condition still waits on. One that cannot change how it comes out is left out. */
export function waitsOn(condition: SceneCondition, record: SceneRecord, answers: JudgedAnswers): string[] {
  if (sceneHolds(condition, record, answers) !== undefined) return []
  if ("judged" in condition) return [typeof condition.judged === "string" ? condition.judged : condition.judged.id]
  if ("not" in condition) return waitsOn(condition.not, record, answers)
  if ("all" in condition) return condition.all.flatMap((inner) => waitsOn(inner, record, answers))
  if ("any" in condition) return condition.any.flatMap((inner) => waitsOn(inner, record, answers))
  return []
}

/**
 * The way out taken, by the first in order whose condition holds, and the questions that could still put another
 * before it. With none open, `way` is the last word on what has happened so far.
 */
export function wayTaken(ways: RuntimeJudge["ways"], record: SceneRecord, answers: JudgedAnswers, closed = false): { way?: string; open: string[] } {
  const open: string[] = []
  for (const { to, when } of ways) {
    const holds = sceneHolds(when, record, answers, closed)
    if (holds) return { way: to, open: [...new Set(open)] }
    if (holds === undefined) open.push(...waitsOn(when, record, answers))
  }
  return { open: [...new Set(open)] }
}

/** The flags a judged scene sets for itself, which its game master therefore may not. */
export const judgedFlags = (judge: RuntimeJudge | undefined): Set<string> => new Set((judge?.sets ?? []).flatMap((effect) => Object.keys(effect.setFlags)))

/** The flags a round-end game master may set in an encounter: those it lists, less those the game sets for itself. */
export function gmFlagsOf(encounter: { settableFlags?: string[]; judge?: RuntimeJudge } | undefined, judged = true): string[] | undefined {
  if (!judged || !encounter?.judge?.sets?.length) return encounter?.settableFlags
  const own = judgedFlags(encounter.judge)
  return encounter.settableFlags?.filter((flag) => !own.has(flag))
}

type SceneRefs = { judged: { id: string; equals: string }[]; characters: string[]; conditions: string[]; boat: boolean; world: WorldCondition[] }

/** Everything a condition names, for the compiler and for telling which scenes need a boat to be judged. */
export function sceneConditionRefs(condition: SceneCondition): SceneRefs {
  const none: SceneRefs = { judged: [], characters: [], conditions: [], boat: false, world: [] }
  if ("judged" in condition) return { ...none, judged: [typeof condition.judged === "string" ? { id: condition.judged, equals: YES } : condition.judged] }
  if ("roundAtLeast" in condition || "roundOver" in condition) return none
  if ("out" in condition) return { ...none, characters: [condition.out] }
  if ("bloodied" in condition) return { ...none, characters: [condition.bloodied] }
  if ("attacked" in condition) return { ...none, characters: condition.attacked === "anyone" ? [] : [condition.attacked].flat() }
  if ("aboard" in condition) return { ...none, characters: condition.aboard === "heroes" ? [] : [condition.aboard], boat: true }
  if ("ashore" in condition) return { ...none, characters: condition.ashore === "heroes" ? [] : [condition.ashore], boat: true }
  if ("hiddenAboard" in condition || "adriftFor" in condition) return { ...none, boat: true }
  if ("searched" in condition) return { ...none, characters: [condition.searched].flat() }
  if ("inWater" in condition) return { ...none, characters: [condition.inWater], boat: true }
  if ("pinned" in condition) return { ...none, characters: [condition.pinned] }
  if ("has" in condition) return { ...none, characters: [condition.has.id], conditions: [condition.has.condition] }
  const inner: SceneCondition[] | undefined = "not" in condition ? [condition.not] : "all" in condition ? condition.all : "any" in condition ? condition.any : undefined
  if (!inner) return { ...none, world: [condition as WorldCondition] }
  const parts = inner.map(sceneConditionRefs)
  return {
    judged: parts.flatMap((part) => part.judged),
    characters: parts.flatMap((part) => part.characters),
    conditions: parts.flatMap((part) => part.conditions),
    boat: parts.some((part) => part.boat),
    world: parts.flatMap((part) => part.world),
  }
}

/** Whether any part of a judged scene asks who is aboard or in the water, which only a set with a boat can say. */
export const needsBoat = (judge: RuntimeJudge): boolean => [...judge.ways, ...(judge.sets ?? [])].some(({ when }) => sceneConditionRefs(when).boat) || judge.questions.some(({ byGame }) => byGame && sceneConditionRefs(byGame).boat)

/**
 * The beats a judge answers from, and those before them: how the last scene closed, and this one's intro, which can
 * answer nothing about what happened after it. A player's own words are left out, since they say what the player wants.
 * What came of it is in the game master's beats that follow.
 */
export function judgedBeats(story: readonly StoryBeat[]): { opening: TextBeat[]; round: TextBeat[] } {
  const start = story.reduce((after, beat, i) => (beat.by.step === "intro" ? i + 1 : after), 0)
  const worded = (beats: readonly StoryBeat[]) => beats.filter((beat): beat is TextBeat => hasText(beat) && beat.kind !== "reply")
  return { opening: worded(story.slice(0, start)), round: worded(story.slice(start)) }
}
