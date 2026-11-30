import { type AdventureRecord, type Content, createGmCore, type Llm, type Store } from "@d20/gm-core"
import { type Arrival, draftHeroConcept, type HeroConcept, writeArrival } from "@d20/gm-core/character/hero-draft"
import { withCityContext } from "@d20/gm-core/citymap"
import { type FigureJobRequest, type FigureSheetFile, HERO_FIGURE_FILE_RULES, type HeroFigureFile } from "@d20/gm-core/host/figures"
import { type ActionSuggestion, suggestActions } from "@d20/gm-core/services/ai-pc-turn-service"
import { pullIn } from "@d20/gm-core/sheet/focus"
import { canActInTurn, type EncounterMode, type ReplyTarget, spotlightActor, type SpotlightMode } from "@d20/gm-core/sheet/encounter-mode"
import { characterScript } from "@d20/gm-core/story/turn"
import { canAnswerReaction, isReactionWaiting, reactionGuardMessage, reactionPhaseOf } from "@d20/gm-core/sheet/reaction-state"
import { applySlotEvent, slotOf } from "@d20/gm-core/sheet/turn-slot"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import type { PCTemplate } from "@d20/gm-core/types/character"
import { isDown, isDying } from "@d20/gm-core/utils/turn-actors"
import { buildAdventurePlanViewFromArtifacts } from "@d20/gm-core/wiki-adventures/plan-view"
import { scenePlaces } from "./scenes-node"
import { encounterFloor } from "./floor"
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
  kind: "reply" | "roll" | "continue" | "suggest" | "skip" | "arrival" | "paint" | "figure" | "react" | "heroIdea"
  userId: string
  characterId?: string
  // A reply's text, or the hook a created hero's player chose for an arrival job.
  text?: string
  // Structured stage hotspot or NPC clicked before sending a reply.
  target?: ReplyTarget
  result?: number
  // The other d20 of a roll with Advantage or Disadvantage.
  second?: number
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

/** The GM core's store, kept on the website. Every operation is checked there against the games this account hosts. */
export function remoteStore(post: HostPost): Store {
  const op = (name: keyof Store) => async (args: unknown) => ((await post("/api/desktop/host/store", { op: name, args })) as { result: unknown }).result
  return {
    getTurn: op("getTurn") as Store["getTurn"],
    getAdventure: op("getAdventure") as Store["getAdventure"],
    getTurns: op("getTurns") as Store["getTurns"],
    getTurnByOrder: op("getTurnByOrder") as Store["getTurnByOrder"],
    submitReply: op("submitReply") as Store["submitReply"],
    updateTurn: op("updateTurn") as Store["updateTurn"],
    mergeTurn: op("mergeTurn") as Store["mergeTurn"],
    patchAdventure: op("patchAdventure") as Store["patchAdventure"],
    commitWikiTurnAdvance: op("commitWikiTurnAdvance") as Store["commitWikiTurnAdvance"],
    keepHero: op("keepHero") as Store["keepHero"],
    createTurn: async () => {
      throw new Error("Hosted games play authored adventures only.")
    },
    createAdventureWithFirstTurn: async () => {
      throw new Error("Hosted games are created on the website.")
    },
  }
}

function hostContent(packs: Packs): Content {
  const packFor = (plan: string) => {
    const pack = packs[plan]
    if (!pack) throw new Error("This adventure is not installed in the host's app.")
    return pack
  }
  return {
    isWikiAdventure: (setting, plan) => setting === "realm-of-myr" && plan in packs,
    loadWikiRuntime: async (_setting, plan) => packFor(plan),
    loadPlan: async (_setting, plan) => buildAdventurePlanViewFromArtifacts(packFor(plan).artifacts),
    loadLegacyPlan: async () => null,
    spatialContext: async (_setting, plan, encounter, staging) => withCityContext(staging, packFor(plan).cityMap, packFor(plan).artifacts.encounters, encounter),
    places: async (encounter) => scenePlaces(encounter),
    floor: encounterFloor,
  }
}

// Website turns carry who plays each hero, which the core's character type leaves out.
type Actor = TurnCharacter & { controlledBy?: "ai"; userId?: string }

/**
 * What the GM carries on with by itself: the NPC or AI hero whose turn it is, or "round" once everyone has acted.
 * Null while a player's hero is up, or when no player has a hero left who can act or is dying, so a game never plays itself.
 */
export function selfRunning(characters: Actor[], opts?: { mode?: EncounterMode; spotlight?: SpotlightMode }): string | null {
  const actor = spotlightActor({ mode: opts?.mode, characters }, opts?.spotlight)
  if (actor?.type === "pc" && actor.controlledBy !== "ai") return null
  if (!characters.some((c) => c.type === "pc" && c.controlledBy !== "ai" && (!isDown(c) || isDying(c)))) return null
  return actor?.id ?? "round"
}

/** Whether a turn's reaction offer still holds the round: unanswered and not run out by `now`. */
export const offerWaits = (turn: { reaction?: { answer?: boolean; expiresAt: number; status?: "offered" | "answered" } | null } | null | undefined, now: number) =>
  isReactionWaiting(turn?.reaction, now)

/** Runs one job against the hosted game. Throws with a message players can read when it cannot. A suggest job returns its replies. */
export async function runHostJob(job: HostJob, store: Store, packs: Packs, llm: Llm): Promise<ActionSuggestion[] | undefined> {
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
  const writes = new Set(["submitReply", "updateTurn", "mergeTurn", "patchAdventure", "commitWikiTurnAdvance"])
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
  const core = createGmCore({ llm: tracked, store: guarded, content: hostContent(packs), narration: { afterTurn() {} }, identity: async () => job.userId, sleep: async () => {} })
  const adventure = (await store.getAdventure({ adventureId: job.adventureId })) as (AdventureRecord & { currentTurnId?: string; status?: string }) | null
  if (!adventure) throw new Error("The hosted game is missing.")
  if (!job.turnId || adventure.currentTurnId !== job.turnId) throw new Error("This turn has already advanced.")
  if (adventure.status === "completed") throw new Error("This adventure is complete.")
  const turn = await store.getTurn({ turnId: job.turnId })
  if (!turn) throw new Error("The turn is missing.")
  const spotlight = adventure.spotlight
  const actor = spotlightActor(turn, spotlight) as Actor | undefined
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
      if (after?.reaction) return
      next = after ? (spotlightActor(after, spotlight) as Actor | undefined) : undefined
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
    const manifest = packs[adventure.planId]?.artifacts.manifest
    return suggestActions(llm, acting, characterScript(turn, acting.id), turn.characters, "", manifest?.premise, adventure.knowledge, manifest?.strangers ? { story: turn.story } : undefined)
  }
  // A skip ends the hero's turn with nothing written and no AI.
  if (job.kind === "skip") {
    const nextCharacters = turn.characters.map((c) => (c.id === acting.id ? applySlotEvent(c, { type: "complete" }) : c))
    // A pass is still a beat taken: a focus moment has pulled the hero in.
    await store.updateTurn({ turnId: turn._id, patch: { characters: nextCharacters, ...(turn.focus ? { focus: pullIn(turn.focus, acting.id) } : {}), updatedAt: Date.now() } })
    return
  }
  if (job.kind === "reply") {
    const text = job.text?.trim()
    if (!text) throw new Error("The action is empty.")
    const beats = core.writeReply({ character: acting, playerInput: text, turn, target: job.target })
    await core.processTurnReply({ turnId: turn._id, characterId: acting.id, originalPlayerInput: text, story: beats, target: job.target })
    return
  }
  if (slot.phase !== "awaiting_roll") throw new Error("There is no pending roll.")
  const d20 = (n: number | undefined) => Number.isInteger(n) && n! >= 1 && n! <= 20
  if (!d20(job.result) || (job.second !== undefined && !d20(job.second))) throw new Error("A roll is a whole number from 1 to 20.")
  await core.resolvePlayerRollResult({ turnId: turn._id, characterId: acting.id, result: job.result!, second: job.second })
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

/** Generates a starting name, gender, and background for a player building a hero in the lobby. */
export async function runHeroIdeaJob(job: HostJob, store: Store, packs: Packs, llm: Llm): Promise<HeroConcept> {
  const adventure = (await store.getAdventure({ adventureId: job.adventureId })) as (AdventureRecord & { currentTurnId?: string }) | null
  if (!adventure) throw new Error("The hosted game is missing.")
  if (adventure.currentTurnId) throw new Error("This game has already started.")
  let req: { race?: string; archetype?: string; gender?: string; hook?: string; people?: string } = {}
  try {
    req = JSON.parse(job.text ?? "{}") as { race?: string; archetype?: string; gender?: string; hook?: string; people?: string }
  } catch {
    throw new Error("The hero concept request could not be read.")
  }
  const race = req.race?.trim()
  const archetype = req.archetype?.trim()
  if (!race || !archetype) throw new Error("Choose a species and class first.")
  const pack = packs[adventure.planId]
  const about = pack ? heroAdventure(pack) : undefined
  const avoidNames = pack
    ? Object.values(pack.artifacts.characterSheets.premadeCharacters)
        .map((c) => (c.sheet as { name?: string } | undefined)?.name)
        .filter((name): name is string => Boolean(name))
    : []
  return draftHeroConcept(llm, { race, archetype, gender: req.gender?.trim() || undefined, adventure: about, hook: req.hook?.trim() || undefined, avoidNames, people: req.people?.trim() || undefined })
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
// While it follows its queue live, a queued job wakes it at once, so it asks only this often. Each ask tells guests the
// host is online, and the website marks that at most every 30s and shows the host offline after 90s without it.
const LIVE_PAUSE_MS = 20_000

export async function hostLoop(opts: {
  adventureId: string
  post: HostPost
  store: Store
  packs: Packs
  llm: Llm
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
  // Whether the queue is followed live just now (host-main.ts). Without it the worker asks every few seconds.
  live?: () => boolean
}) {
  const jobs = `/api/desktop/host/${opts.adventureId}/jobs`
  let worker: HostWorkerPhase = { phase: "starting" }
  const transition = (next: HostWorkerPhase): HostWorkerPhase => {
    opts.onPhase?.(next)
    return next
  }
  // A report the website missed is sent again. Finishing a job twice changes nothing, and a job left running holds
  // every later one for ten minutes.
  const finish = async (jobId: string, report: { suggestions?: ActionSuggestion[]; arrival?: Arrival; heroConcept?: HeroConcept; painted?: boolean; error?: string }) => {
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
  const follow = async () => {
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
      const who = turn && selfRunning(turn.characters, { mode: turn.mode, spotlight: adventure.spotlight })
      const key = turn && who && `${turn._id}:${who}${turn.reaction ? `:${turn.reaction.expiresAt}` : ""}`
      if (!turn || !key || followedKey === key) return false
      await opts.post(jobs, { op: "queue", turnId: turn._id, kind: "continue" })
      followedKey = key
      return true
    } catch {
      // Preserve any pending retry deadline so a transient network error retries on the next idle tick.
      retryFollowAt = previousRetryAt ?? Date.now()
      return false
    }
  }
  // Followed live, the queue wakes the worker when a job is queued, and it asks otherwise every 20s. Without that it asks
  // every 1.5s, every 4s once nothing has come for 30s, and every 8s once nothing has come for 3 minutes. Either way the
  // host's own actions wake it at once (host-main.ts), and a reaction offer that runs out is played on when it does.
  let lastWork = Date.now()
  while (!opts.stopped()) {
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
      const enteringIdle = worker.phase !== "idle"
      const retryDue = worker.phase === "idle" && worker.retryFollowAt !== null && Date.now() >= worker.retryFollowAt
      // Going idle, in case the game was left on such a turn: the app reopened, or a job stopped partway. And once a
      // reaction offer the round waits on runs out (or a previous follow check failed transiently).
      if ((enteringIdle || retryDue) && (await follow())) continue
      if (enteringIdle) {
        worker = transition({ phase: "idle", retryFollowAt })
        opts.emit({ type: "idle" })
      } else if (worker.phase === "idle" && worker.retryFollowAt !== retryFollowAt) {
        worker = transition({ phase: "idle", retryFollowAt })
      }
      const pause = opts.live?.() ? LIVE_PAUSE_MS : idlePause(Date.now() - lastWork)
      await opts.wait(retryFollowAt === null ? pause : Math.min(pause, Math.max(1500, retryFollowAt - Date.now())))
      continue
    }
    lastWork = Date.now()
    if (job.kind === "paint") {
      void paintHero(job)
      continue
    }
    if (job.kind === "figure") {
      void runFigure(job)
      continue
    }
    const activeJob = { _id: job._id, kind: job.kind, characterId: job.characterId }
    worker = transition({ phase: "working", job: activeJob })
    opts.emit({ type: "working", job: activeJob })
    let result: { suggestions?: ActionSuggestion[]; arrival?: Arrival; heroConcept?: HeroConcept } | { error: string }
    try {
      if (job.kind === "arrival") {
        result = { arrival: await runArrivalJob(job, opts.store, opts.packs, opts.llm) }
        await finish(job._id, result).catch((error) => opts.emit({ type: "offline", error: error instanceof Error ? error.message : String(error) }))
        opts.emit({ type: "done", jobId: job._id })
        continue
      }
      if (job.kind === "heroIdea") {
        result = { heroConcept: await runHeroIdeaJob(job, opts.store, opts.packs, opts.llm) }
        await finish(job._id, result).catch((error) => opts.emit({ type: "offline", error: error instanceof Error ? error.message : String(error) }))
        opts.emit({ type: "done", jobId: job._id })
        continue
      }
      const suggestions = await runHostJob(job, opts.store, opts.packs, opts.llm)
      // Queued before this job is reported done, so no screen sees the game waiting on a Continue.
      if (job.kind !== "suggest") await follow()
      result = { suggestions }
    } catch (error) {
      result = { error: error instanceof Error ? error.message : "The GM could not finish this action." }
    }
    // The game is already saved, so a missed report never turns a finished action into a failed one.
    await finish(job._id, result).catch((error) => opts.emit({ type: "offline", error: error instanceof Error ? error.message : String(error) }))
    opts.emit("error" in result ? { type: "failed", jobId: job._id, error: result.error } : { type: "done", jobId: job._id })
  }
  worker = transition({ phase: "stopping" })
}
