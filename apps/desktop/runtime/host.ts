import { askGM } from "@d20/gm-core/services/ask-gm"
import { type AdventureRecord, type Content, createGmCore, type GmMeter, type GmPorts, type Llm, type Store, type TurnLocks, type TurnRecord } from "@d20/gm-core"
import { type Arrival, draftHeroConcept, draftHeroStory, type HeroConcept, type HeroRules, type HeroStory, writeArrival } from "@d20/gm-core/character/hero-draft"
import { withCityContext } from "@d20/gm-core/citymap"
import { type FigureJobRequest, type FigureSheetFile, HERO_FIGURE_FILE_RULES, type HeroFigureFile } from "@d20/gm-core/host/figures"
import { type ActionSuggestion, recentHeroMoves, suggestActions, suggestionNarrative, visibleForStanding } from "@d20/gm-core/services/ai-pc-turn-service"
import { createExitCheck } from "@d20/gm-core/services/exit-check-service"
import { canActInTurn, type EncounterMode, inCombat, isParallelExploration, modeOf, type PhaseTurn, type ReplyTarget, spotlightActor, type SpotlightMode } from "@d20/gm-core/sheet/encounter-mode"
import { standingWords } from "@d20/gm-core/sheet/placement"
import { lightingWords } from "@d20/gm-core/sheet/sight"
import { sceneStateNote, sceneTurnsOf } from "@d20/gm-core/story/scene-state"
import { canAnswerReaction, isReactionWaiting, reactionGuardMessage, reactionPhaseOf } from "@d20/gm-core/sheet/reaction-state"
import { applySlotEvent, slotOf } from "@d20/gm-core/sheet/turn-slot"
import { stepCommandSchema } from "@d20/gm-core/sheet/step"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import type { PCTemplate } from "@d20/gm-core/types/character"
import { isDown, isDying } from "@d20/gm-core/utils/turn-actors"
import { buildAdventurePlanViewFromArtifacts } from "@d20/gm-core/wiki-adventures/plan-view"
import { scenePlaces } from "./scenes-node"
import { encounterFloor, floorAt } from "./floor"
import { stoodAt, watchSpots } from "./spot-watch"
import type { Packs } from "./game"
import { heroAdventure } from "./heroes"
import { cacheHeroFigureLocally, type LocalFigureBundle } from "./local-figures"
import type { Art } from "./paint"

// Host mode: the game lives on the website, and this app runs its GM. Guests' actions and the host's own wait on the
// website as jobs. The worker claims one at a time, runs it through the host's CLI, and reports it done or failed.
// A suggest job changes nothing in the game: it writes replies a player could send, which finish the job with it.
// A react job is a player's answer to a reaction offered to their hero, and plays the turn on as Continue does.

export type HostJob = {
  _id: string
  adventureId: string
  // None for an arrival job, which is written before the first turn.
  turnId?: string
  kind: "reply" | "roll" | "continue" | "suggest" | "ask" | "skip" | "arrival" | "paint" | "figure" | "react" | "heroIdea" | "step"
  userId: string
  characterId?: string
  // A reply's text, a step's command as JSON, or the hook a created hero's player chose for an arrival job.
  text?: string
  // Structured stage hotspot or NPC clicked before sending a reply.
  target?: ReplyTarget
  result?: number
  // The other d20 of a roll with Advantage or Disadvantage.
  second?: number
  // The d20 set aside when the player spent their hero's Heroic Inspiration on the throw.
  rerolled?: number
  // A react job's answer: take the reaction or let it pass.
  take?: boolean
  // An arrival, paint, or figure job's hero, as the website sends it.
  sheet?: PCTemplate | null
  // Parameters for a host-run 3D figure build job.
  figureRequest?: FigureJobRequest
  progress?: string
}

export type FigureBuildContext = {
  /** Reports a live progress stage and refreshes the job's heartbeat. */
  progress: (stage: string) => Promise<void>
  /** Uploads a built GLB + figure.json bundle directly to S3 via presigned PUT links, commits it, and caches locally. */
  upload: (bundle: LocalFigureBundle, meta: { kind: "variant" | "custom"; baseId?: string }) => Promise<void>
  /** Uploads an A-pose sheet preview (`sheet.png`, `front.png`, `back.png`) via presigned PUTs, commits it, and caches locally. */
  uploadSheet: (sheet: { hash: string; sheet: Buffer; front: Buffer; back: Buffer }) => Promise<void>
}
// One request to the website's host routes, with the device token added by the caller.
export type HostPost = (path: string, body: unknown) => Promise<unknown>

/**
 * The GM core's store, kept on the website. Every operation is checked there against the games this account hosts.
 * A turn the game has left is never written again, so those are kept here once read, and `getTurns` asks only for the
 * latest turn it knows and any after it. The GM asks for them several times an action.
 */
export function remoteStore(post: HostPost): Store {
  const op = (name: keyof Store) => async (args: unknown) => ((await post("/api/desktop/host/store", { op: name, args })) as { result: unknown }).result
  const past = new Map<string, TurnRecord[]>()
  const getTurns: Store["getTurns"] = async ({ adventureId }) => {
    const known = past.get(adventureId) ?? []
    const from = known.length ? Math.max(...known.map((t) => t.order)) + 1 : undefined
    const read = (await op("getTurns")({ adventureId, ...(from === undefined ? {} : { from }) })) as TurnRecord[]
    const turns = [...known, ...read.filter((t) => from === undefined || t.order >= from)]
    const latest = Math.max(...turns.map((t) => t.order))
    past.set(
      adventureId,
      turns.filter((t) => t.order < latest)
    )
    return structuredClone(turns)
  }
  return {
    getTurn: op("getTurn") as Store["getTurn"],
    getAdventure: op("getAdventure") as Store["getAdventure"],
    getTurns,
    getTurnByOrder: op("getTurnByOrder") as Store["getTurnByOrder"],
    submitReply: op("submitReply") as Store["submitReply"],
    updateTurn: op("updateTurn") as Store["updateTurn"],
    mergeTurn: op("mergeTurn") as Store["mergeTurn"],
    answerReaction: op("answerReaction") as Store["answerReaction"],
    patchAdventure: op("patchAdventure") as Store["patchAdventure"],
    commitWikiTurnAdvance: op("commitWikiTurnAdvance") as Store["commitWikiTurnAdvance"],
    keepHero: op("keepHero") as Store["keepHero"],
    // The website saves a hosted table's gear and trades itself (lib/host/server.ts).
    commitGear: async () => {
      throw new Error("A hosted game's gear changes on the website.")
    },
    createTurn: async () => {
      throw new Error("Hosted games play authored adventures only.")
    },
    createAdventureWithFirstTurn: async () => {
      throw new Error("Hosted games are created on the website.")
    },
  }
}

/** The adventures' content as a hosted game reads it, and as D20 Bench's tests do (../scripts/check-probe.ts). */
export function hostContent(packs: Packs): Content {
  const packFor = (plan: string) => {
    const pack = packs[plan]
    if (!pack) throw new Error("This adventure is not installed in the host's app.")
    return pack
  }
  return {
    isWikiAdventure: (setting, plan) => plan in packs && (!setting || packs[plan].artifacts.manifest.settingId === setting),
    loadWikiRuntime: async (_setting, plan) => packFor(plan),
    loadPlan: async (_setting, plan) => buildAdventurePlanViewFromArtifacts(packFor(plan).artifacts),
    loadLegacyPlan: async () => null,
    spatialContext: async (_setting, plan, encounter, staging) => withCityContext(staging, packFor(plan).cityMap, packFor(plan).artifacts.encounters, encounter),
    places: async (encounter) => scenePlaces(encounter),
    floor: encounterFloor,
  }
}

/**
 * The keys parallel exploration's beats hold (../../packages/gm-core/src/ports.ts `TurnLocks`): all of a beat's keys at
 * once or none, so no beat ever waits holding one, and first come first served, so a beat waiting on two keys is not
 * passed over for ever by beats that need one of them.
 */
export class TargetLockTable {
  private readonly taken = new Set<string>()
  private readonly waiting: { keys: string[]; grant: () => void }[] = []
  private readonly fits = (keys: readonly string[], before: number) =>
    keys.every((key) => !this.taken.has(key)) && !this.waiting.slice(0, before).some((w) => w.keys.some((key) => keys.includes(key)))
  acquire(keys: readonly string[]): Promise<() => void> {
    const sorted = [...new Set(keys)].sort()
    let released = false
    const release = () => {
      if (released) return
      released = true
      for (const key of sorted) this.taken.delete(key)
      this.serve()
    }
    if (this.fits(sorted, this.waiting.length)) {
      for (const key of sorted) this.taken.add(key)
      return Promise.resolve(release)
    }
    return new Promise((resolve) => this.waiting.push({ keys: sorted, grant: () => resolve(release) }))
  }
  held(key: string) {
    return this.taken.has(key)
  }
  private serve() {
    for (let i = 0; i < this.waiting.length; i++) {
      const next = this.waiting[i]
      if (!this.fits(next.keys, i)) continue
      for (const key of next.keys) this.taken.add(key)
      this.waiting.splice(i--, 1)
      next.grant()
    }
  }
}

/** A host's locks for its game's turns: the lock table, and one commit at a time per turn. */
export function turnLocks(): TurnLocks {
  const table = new TargetLockTable()
  const tails = new Map<string, Promise<unknown>>()
  return {
    acquire: (keys) => table.acquire(keys),
    held: (key) => table.held(key),
    commit: (turnId, fn) => {
      const run = (tails.get(turnId) ?? Promise.resolve()).then(fn, fn)
      const tail = run.catch(() => {})
      tails.set(turnId, tail)
      void tail.then(() => tails.get(turnId) === tail && tails.delete(turnId))
      return run
    },
  }
}

// Website turns carry who plays each hero, which the core's character type leaves out.
type Actor = TurnCharacter & { controlledBy?: "ai"; userId?: string }

/**
 * What the GM carries on with by itself: the NPC or AI hero whose turn it is, or "round" once everyone has acted.
 * Null while a player's hero is up, or when no player has a hero left who can act or is dying, so a game never plays itself.
 */
export function selfRunning(characters: Actor[], opts?: { mode?: EncounterMode; spotlight?: SpotlightMode; scoped?: boolean; reaction?: PhaseTurn["reaction"]; story?: PhaseTurn["story"] }): string | null {
  const actor = spotlightActor({ mode: opts?.mode, characters, reaction: opts?.reaction, story: opts?.story }, opts?.spotlight, { scoped: opts?.scoped })
  if (actor?.type === "pc" && actor.controlledBy !== "ai") return null
  if (!characters.some((c) => c.type === "pc" && c.controlledBy !== "ai" && (!isDown(c) || isDying(c)))) return null
  return actor?.id ?? "round"
}

/** Whether a turn's reaction offer still holds the round: unanswered and not run out by `now`. */
export const offerWaits = (turn: { reaction?: { answer?: boolean; expiresAt: number; status?: "offered" | "answered" } | null } | null | undefined, now: number) =>
  isReactionWaiting(turn?.reaction, now)

/**
 * Runs one job against the hosted game. Throws with a message players can read when it cannot. A suggest job returns
 * its replies. With `locks`, beats in parallel exploration run side by side (../../plans/parallel-exploration.md).
 */
export async function runHostJob(job: HostJob, store: Store, packs: Packs, llm: Llm, locks?: TurnLocks, meter?: GmMeter): Promise<ActionSuggestion[] | undefined> {
  if (job.kind === "ask") throw new Error("Questions require a private GM.")
  // Some inherited web services recover failed inference with default prose or no roll. A hosted game must keep
  // its last good state instead, so a failed job can simply be retried.
  let inferenceFailure: unknown
  const tracked: Llm = {
    generateText: (args) =>
      llm.generateText(args).catch((error) => {
        inferenceFailure = error
        throw error
      }),
    generateObject: (args) =>
      llm.generateObject(args).catch((error) => {
        inferenceFailure = error
        throw error
      }),
  }
  const writes = new Set(["submitReply", "updateTurn", "mergeTurn", "answerReaction", "patchAdventure", "commitWikiTurnAdvance"])
  const guarded = new Proxy(store, {
    get(target, key) {
      const value = Reflect.get(target, key)
      if (typeof value !== "function") return value
      return (...args: unknown[]) => {
        if (writes.has(String(key)) && inferenceFailure) throw inferenceFailure
        return value.apply(target, args)
      }
    },
  })
  const core = createGmCore({ llm: tracked, store: guarded, content: hostContent(packs), narration: { afterTurn() {} }, identity: async () => job.userId, sleep: async () => {}, locks, ...(meter ? { meter } : {}) })
  const adventure = (await store.getAdventure({ adventureId: job.adventureId })) as (AdventureRecord & { currentTurnId?: string; status?: string }) | null
  if (!adventure) throw new Error("The hosted game is missing.")
  if (!job.turnId || adventure.currentTurnId !== job.turnId) throw new Error("This turn has already advanced.")
  if (adventure.status === "completed") throw new Error("This adventure is complete.")
  const turn = await store.getTurn({ turnId: job.turnId })
  if (!turn) throw new Error("The turn is missing.")
  const spotlight = adventure.spotlight
  // With locks, each hero's beat was answered as it was taken: only AI companions, and the round's end, are owed.
  const scoped = { scoped: !!locks }
  const actor = spotlightActor(turn, spotlight, scoped) as Actor | undefined
  // A player's answer to a reaction: kept, and the NPC's turn that waited on it is played on.
  if (job.kind === "react") {
    if (typeof job.take !== "boolean" || !job.characterId) throw new Error("An answer is to take the reaction or not.")
    const check = canAnswerReaction(turn.reaction, job.characterId)
    if (!check.ok) throw new Error(reactionGuardMessage(check.reason))
    await core.answerReaction({ turnId: turn._id, characterId: job.characterId, take: job.take })
  }
  if (job.kind === "continue" || job.kind === "react") {
    if (actor?.type === "pc" && actor.controlledBy !== "ai") throw new Error("A player character still needs to act.")
    let next = actor
    if (actor) {
      // The answer already played the turns on, as the host's GM plays every turn that needs no player at once.
      if (job.kind === "continue") await core.processNpcTurnsAfterCurrent(turn._id)
      const after = await store.getTurn({ turnId: turn._id })
      // A turn that stopped to offer a hero a reaction is not a failure: the round waits on the answer.
      if (isReactionWaiting(after?.reaction)) return
      next = after ? (spotlightActor(after, spotlight, scoped) as Actor | undefined) : undefined
      if (next?.type === "npc" || next?.controlledBy === "ai") throw inferenceFailure ?? new Error("The GM could not finish this character's turn. Continue to retry.")
    }
    // With everyone done the round ends in the same job. Local play ends it on a Continue of its own, once the last
    // turns are read.
    if (!next) await core.advanceTurn({ turnId: turn._id, settingId: adventure.settingId, adventurePlanId: adventure.planId })
    return
  }
  const acting = job.characterId ? (canActInTurn(turn, job.characterId, spotlight) as Actor | undefined) : undefined
  if (!acting || acting.userId !== job.userId) throw new Error("It is another character's turn.")
  const slot = slotOf(acting)
  if (job.kind !== "roll" && (slot.phase !== "pending" || acting.hasReplied)) throw new Error("This reply is already saved. Resolve the pending roll.")
  if (job.kind === "suggest") {
    const pack = packs[adventure.planId]
    const manifest = pack?.artifacts.manifest
    const encounter = pack?.artifacts.encounters[turn.encounterId]
    const allTurns = await store.getTurns({ adventureId: adventure._id })
    const sceneTurns = sceneTurnsOf(allTurns, turn)
    const sceneStory = sceneTurns.flatMap((t) => t.story)
    const floor = await floorAt(turn).catch(() => undefined)
    const visible = visibleForStanding(turn.characters, acting.id, { strangers: manifest?.strangers, story: sceneStory, knowledge: adventure.knowledge })
    const standing = [floor ? standingWords(visible, floor) : undefined, encounter?.lighting ? lightingWords(encounter.lighting, visible) : undefined].filter(Boolean).join("\n") || undefined
    const sceneState = sceneStateNote({ sceneTurns, characters: turn.characters, sceneFacts: turn.sceneFacts }) || undefined
    const lately = recentHeroMoves(allTurns, turn.order, acting.id)
    return suggestActions(
      llm,
      acting,
      suggestionNarrative(allTurns, turn, acting.id),
      turn.characters,
      "",
      manifest?.premise,
      adventure.knowledge,
      manifest?.strangers ? { story: sceneStory } : undefined,
      {
        standing,
        sceneState,
        lately,
        inCombat: modeOf(turn) === "combat",
        urgent: encounter?.roundBudget !== undefined && encounter.roundBudget <= 2,
        relationships: manifest?.relationships,
      }
    )
  }
  // A skip ends the hero's turn with nothing written and no AI.
  if (job.kind === "skip") {
    // A pass is still a beat taken: a focus moment has pulled the hero in. Merged, so another hero's beat committed
    // meanwhile is kept.
    const pass = async () => {
      const latest = (await store.getTurn({ turnId: turn._id })) ?? turn
      const hero = latest.characters.find((c) => c.id === acting.id) ?? acting
      if (slotOf(hero).phase !== "pending") throw new Error("This reply is already saved. Resolve the pending roll.")
      await store.mergeTurn({ turnId: turn._id, patchCharacters: [{ id: hero.id, character: applySlotEvent(hero, { type: "complete" }) }], ...(latest.focus ? { focus: { pullIn: hero.id } } : {}), updatedAt: Date.now() })
    }
    await (locks ? locks.commit(turn._id, pass) : pass())
    return
  }
  // A step the player pointed at: the engine makes it, and the hero's turn is still theirs.
  if (job.kind === "step") {
    const moved = await core.moveHero({ turnId: turn._id, characterId: acting.id, command: stepCommandSchema.parse(JSON.parse(job.text ?? "null")) })
    if (!moved.ok) throw new Error(moved.reason)
    return
  }
  if (job.kind === "reply") {
    const text = job.text?.trim()
    if (!text) throw new Error("The action is empty.")
    const beats = core.writeReply({ character: acting, playerInput: text, turn, target: job.target, judged: !!packs[adventure.planId]?.artifacts.encounters[turn.encounterId]?.judge })
    await core.processTurnReply({ turnId: turn._id, characterId: acting.id, originalPlayerInput: text, story: beats, target: job.target })
    return
  }
  if (slot.phase !== "awaiting_roll") throw new Error("There is no pending roll.")
  const d20 = (n: number | undefined) => Number.isInteger(n) && n! >= 1 && n! <= 20
  if (!d20(job.result) || (job.second !== undefined && !d20(job.second)) || (job.rerolled !== undefined && !d20(job.rerolled))) throw new Error("A roll is a whole number from 1 to 20.")
  await core.resolvePlayerRollResult({ turnId: turn._id, characterId: acting.id, result: job.result!, second: job.second, ...(job.rerolled === undefined ? {} : { rerolled: job.rerolled }) })
}

/** Writes a created hero's arrival in the adventure's opening scene, before the game starts. */
export async function runArrivalJob(job: HostJob, store: Store, packs: Packs, llm: Llm): Promise<Arrival> {
  const adventure = (await store.getAdventure({ adventureId: job.adventureId })) as (AdventureRecord & { currentTurnId?: string }) | null
  if (!adventure) throw new Error("The hosted game is missing.")
  if (adventure.currentTurnId) throw new Error("The game has started without this hero's arrival.")
  const pack = packs[adventure.planId]
  const { hooks, opening, ...about } = pack ? heroAdventure(pack) : { title: "" }
  if (!hooks?.length || !opening) throw new Error("This adventure has no arrivals.")
  if (!job.sheet?.name || !job.sheet.appearance) throw new Error("The hero's sheet could not be read.")
  return writeArrival(llm, job.sheet, { ...about, hooks, opening }, job.text)
}

/**
 * Generates a starting name, gender, and background for a player building a hero for a hosted table, or writes the
 * story of one whose rules the website has made, where the request holds a `story`.
 */
export async function runHeroIdeaJob(job: HostJob, store: Store, packs: Packs, llm: Llm): Promise<{ heroConcept: HeroConcept } | { heroStory: HeroStory }> {
  const adventure = (await store.getAdventure({ adventureId: job.adventureId })) as (AdventureRecord & { currentTurnId?: string; status?: string }) | null
  if (!adventure) throw new Error("The hosted game is missing.")
  if (adventure.status === "completed") throw new Error("This adventure is complete.")
  type Request = { race?: string; archetype?: string; gender?: string; hook?: string; people?: string; story?: { name: string; idea?: string; rules: HeroRules } }
  let req: Request = {}
  try {
    req = JSON.parse(job.text ?? "{}") as Request
  } catch {
    throw new Error("The hero concept request could not be read.")
  }
  const race = req.race?.trim()
  const archetype = req.archetype?.trim()
  if (!race || !archetype) throw new Error("Choose a species and class first.")
  const pack = packs[adventure.planId]
  const about = pack ? heroAdventure(pack) : undefined
  const gender = req.gender?.trim() || undefined
  const hook = req.hook?.trim() || undefined
  const people = req.people?.trim() || undefined
  if (req.story) {
    // Their arrival is not written here: an arrival job writes it once the hero takes a seat.
    const { name, idea, rules } = req.story
    const heroStory = await draftHeroStory(llm, { name, race, archetype, gender, idea, people }, rules, about && { title: about.title, teaser: about.teaser }, hook)
    return { heroStory }
  }
  const avoidNames = pack
    ? Object.values(pack.artifacts.characterSheets.premadeCharacters)
        .map((c) => (c.sheet as { name?: string } | undefined)?.name)
        .filter((name): name is string => Boolean(name))
    : []
  return { heroConcept: await draftHeroConcept(llm, { race, archetype, gender, adventure: about, hook, avoidNames, people }) }
}

export type HostEvent =
  | { type: "idle" }
  | { type: "working"; job: Pick<HostJob, "_id" | "kind" | "characterId"> }
  | { type: "done"; jobId: string }
  | { type: "failed"; jobId: string; error: string }
  | { type: "offline"; error: string }

/** Explicit lifecycle phase of the desktop host worker loop. */
export type HostWorkerPhase =
  | { phase: "starting" }
  | { phase: "idle"; retryFollowAt: number | null }
  | { phase: "working"; job: Pick<HostJob, "_id" | "kind" | "characterId"> }
  | { phase: "offline"; error: string; retryFollowAt: number | null }
  | { phase: "stopping" }

/** Claims and runs jobs until stopped. Waits between asks while there is no work or the website cannot be reached. */

// How long the worker waits between asks for work, by how long it has been since the last job, while it cannot follow
// its queue live.
const idlePause = (idleMs: number) => (idleMs < 30_000 ? 1500 : idleMs < 180_000 ? 4000 : 8000)
// While it follows its queue live, a queued job wakes it at once, so it asks only this often.
const LIVE_PAUSE_MS = 20_000
// With that queue empty and guests told the host is online by beats (host-watch.ts), it asks only in case a wake was
// missed, so a game left open costs next to nothing.
const QUIET_PAUSE_MS = 10 * 60_000

// A private job has no writer and does not enter the gameplay, follow or exit paths.
export async function runQuestion(
  job: HostJob,
  store: Pick<Store, "getAdventure" | "getTurn" | "getTurnByOrder">,
  llm: Llm,
  packs?: Packs
) {
  if (job.kind !== "ask" || !job.turnId || !job.characterId || !job.text) throw new Error("Missing question.")
  const game = await store.getAdventure({ adventureId: job.adventureId }) as (AdventureRecord & { currentTurnId?: string; status?: string }) | null
  const turn = await store.getTurn({ turnId: job.turnId })
  if (!game || !turn || turn.adventureId !== game._id) throw new Error("Turn not found.")
  const previous = () => store.getTurnByOrder({ adventureId: game._id, order: turn.order - 1 })
  const pack = packs?.[game.planId]
  const enc = pack?.artifacts.encounters[turn.encounterId]
  const manifest = pack?.artifacts.manifest
  const floor = await floorAt(turn).catch(() => undefined)
  return askGM(llm, game, turn, job.characterId, JSON.parse(job.text), job.userId, previous, {
    floor,
    encounter: enc,
    hazards: game.hazards,
    worldObjects: game.worldObjects,
    worldState: game.worldState,
    lighting: enc?.lighting,
    relationships: manifest?.relationships,
    knowledge: game.knowledge,
    worldFlags: manifest?.worldFlags,
  })
}

export async function hostLoop(opts: {
  adventureId: string
  post: HostPost
  store: Store
  packs: Packs
  llm: Llm
  privateModel?: () => { llm: Llm; close: () => void }
  // Paints a guest's hero through the host's image CLI. It throws where there is none.
  paint?: (hero: PCTemplate) => Promise<Art>
  // Builds a guest hero's 3D figure (Blender variant or fal sculpt) on the slow background asset lane.
  buildFigure?: (job: HostJob, ctx: FigureBuildContext) => Promise<void>
  // Interval between heartbeats for long-running background figure builds (defaults to 60s).
  heartbeatMs?: number
  // Optional fetch implementation for direct presigned S3 PUT uploads during figure builds.
  fetchImpl?: typeof fetch
  // Optional local app data dir for caching uploaded hero figures beside `<data>/files/`.
  dataDir?: string
  emit: (event: HostEvent) => void
  // Optional observer for worker phase transitions (used by tests and diagnostics).
  onPhase?: (phase: HostWorkerPhase) => void
  stopped: () => boolean
  // Waits, or less once woken: by a queued job while the queue is followed live, or by the host's own action.
  wait: (ms: number) => Promise<void>
  // Subscribes to the same outside wakes, for the waits while beats run. Returns the unsubscribe.
  wakes?: (listener: () => void) => () => void
  // Whether the queue is followed live just now (host-main.ts). Without it the worker asks every few seconds.
  live?: () => boolean
  // Whether that queue is empty and the host's beats reach guests without an ask (host-watch.ts).
  quiet?: () => boolean
  // Optional eval/runtime telemetry passed to each job's GmPorts.
  meter?: GmMeter
}) {
  const jobs = `/api/desktop/host/${opts.adventureId}/jobs`
  let worker: HostWorkerPhase = { phase: "starting" }
  const transition = (next: HostWorkerPhase): HostWorkerPhase => {
    opts.onPhase?.(next)
    return next
  }
  // A report the website missed is sent again. Finishing a job twice changes nothing, and a job left running holds
  // every later one for ten minutes.
  const finish = async (jobId: string, report: { answer?: string; suggestions?: ActionSuggestion[]; arrival?: Arrival; heroConcept?: HeroConcept; heroStory?: HeroStory; painted?: boolean; error?: string }) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await opts.post(jobs, { op: "finish", jobId, ...report })
      } catch (error) {
        if (attempt === 3) throw error
        await opts.wait(2000)
      }
    }
  }
  // A paint runs beside the GM's work and takes minutes. A hero it fails for stays on their stock figure, and the game
  // goes on, so nothing is shown to the table.
  const paintHero = async (job: HostJob) => {
    try {
      if (!opts.paint) throw new Error("This app cannot paint.")
      if (!job.sheet?.name || !job.sheet.appearance) throw new Error("The hero's sheet could not be read.")
      const art = await opts.paint(job.sheet)
      if (opts.stopped()) return
      for (const picture of ["front", "back", "portrait"] as const) {
        if (opts.stopped()) return
        await opts.post(jobs, { op: "art", jobId: job._id, picture, data: art[picture].toString("base64") })
      }
      if (opts.stopped()) return
      await finish(job._id, { painted: true })
    } catch (error) {
      if (opts.stopped()) return
      await finish(job._id, { error: error instanceof Error ? error.message : "The hero could not be painted." }).catch(() => {})
    }
  }
  // A 3D figure build runs beside gameplay on the slow asset lane, sending periodic heartbeats so long sculpts
  // (up to ~15 min) are never marked abandoned. Failures leave the hero on their current stock figure or standee.
  const runFigure = async (job: HostJob) => {
    let lastStage: string | undefined
    const sendHeartbeat = async (stage?: string) => {
      if (opts.stopped()) return
      if (stage !== undefined) lastStage = stage
      await opts.post(jobs, { op: "heartbeat", jobId: job._id, ...(lastStage ? { progress: lastStage } : {}) }).catch(() => {})
    }
    const timer = setInterval(() => void sendHeartbeat(), opts.heartbeatMs ?? 60_000)
    try {
      if (!opts.buildFigure) throw new Error("This host cannot build 3D figures yet.")
      if (!job.sheet?.name || !job.characterId) throw new Error("The hero's sheet could not be read.")
      const figuresPath = `/api/desktop/host/${opts.adventureId}/figures`
      const putFetch = opts.fetchImpl ?? fetch
      const upload: FigureBuildContext["upload"] = async (bundle, meta) => {
        if (opts.stopped()) throw new Error("aborted")
        await sendHeartbeat("Uploading 3D figure…")
        const { folder, links } = (await opts.post(figuresPath, {
          op: "links",
          userId: job.userId,
          characterId: job.characterId,
          hash: bundle.hash,
          files: bundle.sizes,
        })) as { folder: string; links: Partial<Record<HeroFigureFile, string>> }
        for (const [name, url] of Object.entries(links) as [HeroFigureFile, string][]) {
          if (opts.stopped()) throw new Error("aborted")
          const buf = bundle.files[name]
          if (!buf) continue
          const res = await putFetch(url, {
            method: "PUT",
            headers: { "Content-Type": HERO_FIGURE_FILE_RULES[name].contentType, "Content-Length": String(buf.length) },
            body: new Uint8Array(buf),
            signal: AbortSignal.timeout(120_000),
          })
          if (!res.ok) throw new Error(`Could not upload ${name} (${res.status}).`)
        }
        await opts.post(figuresPath, {
          op: "commit",
          userId: job.userId,
          characterId: job.characterId,
          hash: bundle.hash,
          kind: meta.kind,
          label: bundle.label,
          ...(meta.baseId ? { baseId: meta.baseId } : {}),
          ...(bundle.generator ? { generator: bundle.generator } : {}),
          ...(bundle.height !== undefined ? { height: bundle.height } : {}),
        })
        cacheHeroFigureLocally(opts.dataDir, folder, bundle.files)
      }
      const uploadSheet: FigureBuildContext["uploadSheet"] = async (sheet) => {
        if (opts.stopped()) throw new Error("aborted")
        await sendHeartbeat("Uploading A-pose preview…")
        const filesMap: Record<FigureSheetFile, Buffer> = {
          "sheet.png": sheet.sheet,
          "front.png": sheet.front,
          "back.png": sheet.back,
        }
        const sizes = {
          "sheet.png": sheet.sheet.length,
          "front.png": sheet.front.length,
          "back.png": sheet.back.length,
        }
        const { folder, links } = (await opts.post(figuresPath, {
          op: "sheetLinks",
          userId: job.userId,
          characterId: job.characterId,
          hash: sheet.hash,
          files: sizes,
        })) as { folder: string; links: Record<FigureSheetFile, string> }
        for (const [name, url] of Object.entries(links) as [FigureSheetFile, string][]) {
          if (opts.stopped()) throw new Error("aborted")
          const buf = filesMap[name]
          const res = await putFetch(url, {
            method: "PUT",
            headers: { "Content-Type": "image/png", "Content-Length": String(buf.length) },
            body: new Uint8Array(buf),
            signal: AbortSignal.timeout(60_000),
          })
          if (!res.ok) throw new Error(`Could not upload ${name} (${res.status}).`)
        }
        await opts.post(figuresPath, {
          op: "commitSheet",
          userId: job.userId,
          characterId: job.characterId,
          hash: sheet.hash,
        })
        if (opts.dataDir) {
          const { mkdirSync, writeFileSync } = await import("node:fs")
          const { join } = await import("node:path")
          const destDir = join(opts.dataDir, "files", folder.replace(/^\/+/, ""))
          mkdirSync(destDir, { recursive: true })
          for (const [name, buf] of Object.entries(filesMap)) writeFileSync(join(destDir, name), buf)
        }
      }
      await opts.buildFigure(job, { progress: sendHeartbeat, upload, uploadSheet })
      if (opts.stopped()) return
      await finish(job._id, {})
    } catch (error) {
      if (opts.stopped()) return
      await finish(job._id, { error: error instanceof Error ? error.message : "The 3D figure could not be built." }).catch(() => {})
    } finally {
      clearInterval(timer)
    }
  }
  // Turns that need no player run on their own: the worker queues a Continue for them. Each is queued once, so one
  // that fails waits for a player's Continue instead of being retried for ever. A reaction offered to a hero holds the
  // round: nothing is queued while it waits on its answer, and once it runs out unanswered a Continue is queued once,
  // which plays it by the hero's standing order. `retryFollowAt` tracks when an active offer expires or when a failed
  // follow check should be retried.
  let followedKey: string | null = null
  let retryFollowAt: number | null = null
  const follow = async (recordOnly = false) => {
    const previousRetryAt = retryFollowAt
    try {
      const adventure = (await opts.store.getAdventure({ adventureId: opts.adventureId })) as (AdventureRecord & { currentTurnId?: string; status?: string }) | null
      if (!adventure?.currentTurnId || adventure.status === "completed") {
        retryFollowAt = null
        return false
      }
      const turn = await opts.store.getTurn({ turnId: adventure.currentTurnId })
      const phase = reactionPhaseOf(turn?.reaction, Date.now())
      retryFollowAt = phase === "offered" ? turn!.reaction!.expiresAt : null
      // An answered offer is played on by its own job.
      if (phase === "offered" || phase === "answered") return false
      const who = turn && selfRunning(turn.characters, { mode: turn.mode, spotlight: adventure.spotlight, scoped: true, reaction: turn.reaction, story: turn.story })
      const key = turn && who && `${turn._id}:${who}${turn.reaction ? `:${turn.reaction.expiresAt}` : ""}`
      // Clear latched follow key whenever a human owns the turn again, so a later handoff back to AI triggers immediately.
      if (!key) {
        followedKey = null
        return false
      }
      if (!turn || followedKey === key) return false
      if (recordOnly) {
        followedKey = key
        return false
      }
      await opts.post(jobs, { op: "queue", turnId: turn._id, kind: "continue" })
      followedKey = key
      return true
    } catch {
      // Preserve any pending retry deadline so a transient network error retries on the next idle tick.
      retryFollowAt = previousRetryAt ?? Date.now()
      return false
    }
  }
  // Parallel exploration (../../plans/parallel-exploration.md): the website hands out heroes' beats on different targets
  // side by side, and each runs here at once, holding its targets (`locks`). Those still running are `inFlight`.
  const locks = turnLocks()
  const inFlight = new Map<string, { kind: HostJob["kind"]; done: Promise<void> }>()
  // Wait for private questions and asset builds before removing their scratch files.
  const background = new Set<Promise<void>>()
  const gameplayInFlight = () => [...inFlight.values()].filter((j) => j.kind !== "suggest").length
  const wakers = new Set<() => void>()
  let externalWake = false
  let wokeIdle = false
  const wake = () => {
    for (const resolve of wakers) resolve()
    wakers.clear()
  }
  const wakeExternal = () => {
    externalWake = true
    wokeIdle = true
    wake()
  }
  // Waits for a job in flight to finish, or the loop to be woken.
  const settle = () =>
    new Promise<void>((resolve) => {
      wakers.add(resolve)
      for (const job of inFlight.values()) void job.done.then(resolve)
    })
  // A wake from outside, as the queue followed live gets a new job, the host acts or the worker is stopped (host-main.ts),
  // ends a settle too, and stays sticky across an in-flight claim so another hero's beat is claimed at once.
  const unwake = opts.wakes?.(wakeExternal)
  // A way out of the scene met in parallel exploration is asked after each beat, one ask at a time and holding no
  // commit, as the model takes seconds. Met, no new beat is claimed while the beats running finish, and the round is
  // closed once the turn, as they left it, still meets it. Beats queued for the round are then told it moved on.
  const exitMet = createExitCheck({ llm: opts.llm, store: opts.store, content: hostContent(opts.packs) } as GmPorts)
  const asked = new Map<string, number>()
  const closed = new Set<string>()
  let exitRunning = false
  let recheckExit = false
  let exitPending = false
  const drained = async () => {
    while (gameplayInFlight() > 0 && !opts.stopped()) await settle()
  }
  const checkExit = async () => {
    if (exitRunning) {
      recheckExit = true
      return
    }
    exitRunning = true
    try {
      do {
        recheckExit = false
        const adventure = (await opts.store.getAdventure({ adventureId: opts.adventureId })) as (AdventureRecord & { currentTurnId?: string; status?: string }) | null
        if (!adventure?.currentTurnId || adventure.status === "completed") break
        const snapshot = await opts.store.getTurn({ turnId: adventure.currentTurnId })
        if (!snapshot || !isParallelExploration(snapshot, adventure.spotlight) || asked.get(snapshot._id) === snapshot.story.length) continue
        asked.set(snapshot._id, snapshot.story.length)
        const allTurns = await opts.store.getTurns({ adventureId: opts.adventureId })
        const ask = (turn: typeof snapshot) =>
          exitMet({
            settingId: adventure.settingId,
            planId: adventure.planId,
            turn: { id: turn._id, encounterId: turn.encounterId, order: turn.order, story: turn.story, characters: turn.characters as TurnCharacter[], focus: turn.focus, sceneFacts: turn.sceneFacts, judged: turn.judged, drift: turn.drift },
            worldState: adventure.worldState,
            summary: adventure.adventureSummaryMarkdown,
            playedEncounterIds: allTurns.map((t) => t.encounterId),
            priorTurns: allTurns.map((t) => ({ encounterId: t.encounterId, story: t.story, order: t.order })),
          })
        if (!(await ask(snapshot))) continue
        exitPending = true
        try {
          await drained()
          if (opts.stopped()) break
          const latest = await opts.store.getTurn({ turnId: snapshot._id })
          // A beat that finished meanwhile started a fight, or changed the round so it no longer meets the way out.
          if (!latest || inCombat(latest)) continue
          if (latest.story.length !== snapshot.story.length) {
            asked.set(latest._id, latest.story.length)
            if (!(await ask(latest).catch(() => false))) continue
          }
          await locks.commit(latest._id, async () => {
            const now = await opts.store.getTurn({ turnId: latest._id })
            if (!now) return
            const open = now.characters.filter((c) => slotOf(c).phase !== "complete")
            await opts.store.mergeTurn({
              turnId: now._id,
              patchCharacters: open.map((c) => ({ id: c.id, character: applySlotEvent(c, { type: "complete" }) })),
              ...(now.reaction ? { reaction: null } : {}),
              updatedAt: Date.now(),
            })
          })
          closed.add(latest._id)
        } finally {
          exitPending = false
        }
      } while (recheckExit && !opts.stopped())
    } catch {
      // The round plays on: the next beat asks again.
    } finally {
      exitRunning = false
      wake()
    }
    if (gameplayInFlight() === 0 && !opts.stopped()) await follow()
  }
  const parallelNow = async () => {
    try {
      const adventure = (await opts.store.getAdventure({ adventureId: opts.adventureId })) as (AdventureRecord & { currentTurnId?: string }) | null
      const turn = adventure?.currentTurnId ? await opts.store.getTurn({ turnId: adventure.currentTurnId }) : null
      return !!turn && isParallelExploration(turn, adventure?.spotlight)
    } catch {
      return false
    }
  }
  const answerQuestion = async (job: HostJob) => {
    let session: ReturnType<NonNullable<typeof opts.privateModel>> | undefined
    let result: { answer: string } | { error: string }
    try {
      session = opts.privateModel?.()
      if (!session) throw new Error("No private GM.")
      result = { answer: await runQuestion(job, opts.store, session.llm, opts.packs) }
    } catch {
      // Provider exceptions may contain the prompt. Never send them to the table or the host UI.
      result = { error: "The GM couldn’t answer this question." }
    } finally {
      session?.close()
    }
    await finish(job._id, result).catch(() => {})
  }
  // Runs one gameplay job, beside others in parallel exploration, and reports it.
  const runGameplay = async (job: HostJob) => {
    let result: { suggestions?: ActionSuggestion[] } | { error: string }
    try {
      if (job.turnId && closed.has(job.turnId) && (job.kind === "reply" || job.kind === "skip" || job.kind === "step" || job.kind === "roll")) {
        throw new Error("The party moved on from this scene before this action ran.")
      }
      const now = async () => (opts.meter?.misplaced && job.turnId ? await opts.store.getTurn({ turnId: job.turnId }) : null)
      const before = stoodAt(await now())
      const suggestions = await runHostJob(job, opts.store, opts.packs, opts.llm, locks, opts.meter)
      await watchSpots(opts.meter, before, await now())
      result = { suggestions }
    } catch (error) {
      result = { error: error instanceof Error ? error.message : "The GM could not finish this action." }
    }
    // Queued before this job is reported done, so no screen sees the game waiting on a Continue. With other beats still
    // running, the last of them to finish follows, so the round never ends under one.
    if (job.kind !== "suggest") {
      if (gameplayInFlight() <= 1 && !exitRunning && !exitPending) {
        // A failed continue may have skipped a quiet NPC/AI companion before failing; record the new follow key without
        // re-queueing so a failed continue waits for a player's retry instead of looping.
        await follow(job.kind === "continue" && "error" in result)
      }
      if (!("error" in result) && (job.kind === "reply" || job.kind === "roll" || job.kind === "skip")) void checkExit()
    }
    // The game is already saved, so a missed report never turns a finished action into a failed one.
    await finish(job._id, result).catch((error) => opts.emit({ type: "offline", error: error instanceof Error ? error.message : String(error) }))
    opts.emit("error" in result ? { type: "failed", jobId: job._id, error: result.error } : { type: "done", jobId: job._id })
  }
  // Followed live, the queue wakes the worker when a job is queued, and it asks otherwise every 20s, or every 10 minutes
  // while the queue is empty. Without that it asks
  // every 1.5s, every 4s once nothing has come for 30s, and every 8s once nothing has come for 3 minutes. Either way the
  // host's own actions wake it at once (host-main.ts), and a reaction offer that runs out is played on when it does.
  let lastWork = Date.now()
  while (!opts.stopped()) {
    // A way out met: no new beat is claimed until the beats running have finished and the round is closed.
    if (exitPending) {
      await settle()
      continue
    }
    // A second job is asked for only while the turn runs heroes' beats side by side. Otherwise one runs at a time.
    if (inFlight.size > 0 && !(await parallelNow())) {
      if (inFlight.size > 0) await settle()
      continue
    }
    externalWake = false
    let job: HostJob | null
    try {
      job = ((await opts.post(jobs, { op: "claim" })) as { job: HostJob | null }).job
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      worker = transition({ phase: "offline", error: message, retryFollowAt })
      opts.emit({ type: "offline", error: message })
      await opts.wait(5000)
      continue
    }
    if (!job) {
      // Jobs still running: the next to finish frees its lane, so the queue is asked again at once.
      if (inFlight.size > 0 || exitRunning) {
        if (externalWake) {
          externalWake = false
          continue
        }
        await settle()
        continue
      }
      const enteringIdle = worker.phase !== "idle"
      const retryDue = worker.phase === "idle" && worker.retryFollowAt !== null && Date.now() >= worker.retryFollowAt
      const externalFollow = wokeIdle
      wokeIdle = false
      // Going idle, in case the game was left on such a turn: the app reopened, or a job stopped partway. Also when an
      // external wake arrives (e.g. a seat switched to AI mid-turn) or once a reaction offer expires / follow retries.
      if ((enteringIdle || retryDue || externalFollow) && (await follow())) continue
      if (enteringIdle) {
        worker = transition({ phase: "idle", retryFollowAt })
        opts.emit({ type: "idle" })
      } else if (worker.phase === "idle" && worker.retryFollowAt !== retryFollowAt) {
        worker = transition({ phase: "idle", retryFollowAt })
      }
      const pause = opts.quiet?.() ? QUIET_PAUSE_MS : opts.live?.() ? LIVE_PAUSE_MS : idlePause(Date.now() - lastWork)
      await opts.wait(retryFollowAt === null ? pause : Math.min(pause, Math.max(1500, retryFollowAt - Date.now())))
      continue
    }
    lastWork = Date.now()
    if (job.kind === "ask") {
      const task = answerQuestion(job).finally(() => background.delete(task))
      background.add(task)
      continue
    }
    if (job.kind === "paint" || job.kind === "figure") {
      const task = (job.kind === "paint" ? paintHero(job) : runFigure(job)).finally(() => background.delete(task))
      background.add(task)
      continue
    }
    const activeJob = { _id: job._id, kind: job.kind, characterId: job.characterId }
    worker = transition({ phase: "working", job: activeJob })
    opts.emit({ type: "working", job: activeJob })
    if (job.kind === "arrival" || job.kind === "heroIdea") {
      let result: { arrival?: Arrival; heroConcept?: HeroConcept; heroStory?: HeroStory } | { error: string }
      try {
        result = job.kind === "arrival" ? { arrival: await runArrivalJob(job, opts.store, opts.packs, opts.llm) } : await runHeroIdeaJob(job, opts.store, opts.packs, opts.llm)
      } catch (error) {
        result = { error: error instanceof Error ? error.message : "The GM could not finish this action." }
      }
      await finish(job._id, result).catch((error) => opts.emit({ type: "offline", error: error instanceof Error ? error.message : String(error) }))
      opts.emit("error" in result ? { type: "failed", jobId: job._id, error: result.error } : { type: "done", jobId: job._id })
      continue
    }
    // Every other job runs in flight: the website hands out a second one only when its lane allows.
    const id = job._id
    const done = runGameplay(job).finally(() => {
      inFlight.delete(id)
      wake()
    })
    inFlight.set(id, { kind: job.kind, done })
  }
  unwake?.()
  // Stopping: the jobs still running finish their writes first, and a paint or figure build, told to stop by the same
  // signal, winds down before the caller removes the scratch folder it works in.
  await Promise.allSettled([...inFlight.values()].map((j) => j.done))
  await Promise.allSettled([...background])
  worker = transition({ phase: "stopping" })
}
