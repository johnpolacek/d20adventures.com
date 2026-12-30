import assert from "node:assert/strict"
import { test } from "node:test"
import {
  ABANDONED_MS,
  beatOnItsWay,
  hasAllArtKinds,
  isArtKind,
  isAssetJob,
  type JobLane,
  jobLane,
  type LaneJob,
  MAX_PARALLEL_EXPLORATION,
  missingArtKinds,
  recordUploadedArt,
  selectNextJob,
  type SchedulableJob,
  staleJobs,
} from "@d20/gm-core/host/jobs"

const job = (id: string, kind: SchedulableJob["kind"], createdAt = 1000, startedAt?: number, heartbeatAt?: number): SchedulableJob => ({
  _id: id,
  kind,
  createdAt,
  ...(startedAt !== undefined ? { startedAt } : {}),
  ...(heartbeatAt !== undefined ? { heartbeatAt } : {}),
})

test("selectNextJob enforces 3 priority lanes: actions > suggest > paint", () => {
  const now = 5000
  const paint = job("p1", "paint", 100)
  const suggest = job("s1", "suggest", 200)
  const reply = job("r1", "reply", 300)
  const react = job("rx1", "react", 400)

  assert.equal(selectNextJob([], [paint, suggest, reply, react], now).next?._id, "r1")
  assert.equal(selectNextJob([], [paint, suggest], now).next?._id, "s1")
  assert.equal(selectNextJob([], [paint], now).next?._id, "p1")
  assert.equal(selectNextJob([], [], now).next, null)
})

test("selectNextJob allows at most 1 non-paint job and 1 paint job concurrently", () => {
  const now = 5000
  const runningAction = job("r0", "reply", 1000, 4000)
  const runningPaint = job("p0", "paint", 1000, 4000)
  const queuedAction = job("r1", "continue", 2000)
  const queuedSuggest = job("s1", "suggest", 2100)
  const queuedPaint = job("p1", "paint", 2200)

  // A running non-paint job blocks everything, including paint.
  assert.equal(selectNextJob([runningAction], [queuedAction, queuedSuggest, queuedPaint], now).next, null)

  // A running paint job allows actions and suggestions, but blocks a second paint job.
  assert.equal(selectNextJob([runningPaint], [queuedPaint, queuedSuggest, queuedAction], now).next?._id, "r1")
  assert.equal(selectNextJob([runningPaint], [queuedPaint, queuedSuggest], now).next?._id, "s1")
  assert.equal(selectNextJob([runningPaint], [queuedPaint], now).next, null)
})

test("selectNextJob marks running jobs >= ABANDONED_MS old as abandoned and unblocks the queue", () => {
  const start = 10_000
  const runningAction = job("r0", "reply", start - 500, start)
  const runningPaint = job("p0", "paint", start - 500, start)
  const queuedPaint = job("p1", "paint", start + 1000)

  // 1ms before timeout: still running.
  const almost = selectNextJob([runningAction], [queuedPaint], start + ABANDONED_MS - 1)
  assert.deepEqual(almost.abandoned, [])
  assert.equal(almost.next, null)

  // At exact timeout: abandoned and unblocks next job.
  const timedOut = selectNextJob([runningAction, runningPaint], [queuedPaint], start + ABANDONED_MS)
  assert.deepEqual(
    timedOut.abandoned.map((j) => j._id),
    ["r0", "p0"]
  )
  assert.equal(timedOut.next?._id, "p1")
})

test("paint art upload tracking requires front, back, and portrait before completing", () => {
  assert.equal(isArtKind("front"), true)
  assert.equal(isArtKind("side"), false)
  assert.equal(hasAllArtKinds(undefined), false)
  assert.deepEqual(missingArtKinds(undefined), ["front", "back", "portrait"])

  let uploaded = recordUploadedArt(undefined, "front")
  uploaded = recordUploadedArt(uploaded, "front")
  assert.deepEqual(uploaded, ["front"])
  assert.equal(hasAllArtKinds(uploaded), false)

  uploaded = recordUploadedArt(uploaded, "back")
  assert.deepEqual(missingArtKinds(uploaded), ["portrait"])
  assert.equal(hasAllArtKinds(uploaded), false)

  uploaded = recordUploadedArt(uploaded, "portrait")
  assert.deepEqual(missingArtKinds(uploaded), [])
  assert.equal(hasAllArtKinds(uploaded), true)
})

test("selectNextJob shares the background visual-asset lane between paint and figure jobs and honors heartbeats", () => {
  assert.equal(isAssetJob("paint"), true)
  assert.equal(isAssetJob("figure"), true)
  assert.equal(isAssetJob("reply"), false)

  const start = 10_000
  const runningFigure = job("f0", "figure", start - 500, start, start + ABANDONED_MS - 1_000)
  const queuedPaint = job("p1", "paint", start + 100)
  const queuedFigure = job("f1", "figure", start + 200)
  const queuedReply = job("r1", "reply", start + 300)

  // Past startedAt + ABANDONED_MS, but heartbeatAt keeps the figure job alive!
  const aliveNow = start + ABANDONED_MS + 5_000
  const whileAlive = selectNextJob([runningFigure], [queuedPaint, queuedFigure, queuedReply], aliveNow)
  assert.deepEqual(whileAlive.abandoned, [])
  assert.equal(whileAlive.next?._id, "r1")

  // Blocks a second asset job (paint or figure) while a figure job is running.
  assert.equal(selectNextJob([runningFigure], [queuedPaint, queuedFigure], aliveNow).next, null)

  // Once heartbeatAt itself expires (>= ABANDONED_MS), the figure job is marked abandoned and unblocks the lane.
  const expiredNow = runningFigure.heartbeatAt! + ABANDONED_MS
  const afterExpiry = selectNextJob([runningFigure], [queuedPaint, queuedFigure], expiredNow)
  assert.deepEqual(
    afterExpiry.abandoned.map((j) => j._id),
    ["f0"]
  )
  assert.equal(afterExpiry.next?._id, "p1")
})

type Job = SchedulableJob & LaneJob
const act = (id: string, kind: SchedulableJob["kind"], extra: Partial<Job> = {}): Job => ({ _id: id, kind, createdAt: 1000, ...extra })
const npcTarget = (id: string) => ({ id, kind: "npc", label: id })
const lanes = (gathering = false, rolls: Record<string, string> = {}) => ({
  lane: (j: Job): JobLane => jobLane(j, { gathering, rollTarget: (hero) => (rolls[hero] ? { id: rolls[hero], kind: "npc" } : undefined) }),
})

test("jobLane locks the hero and the clicked or rolled-against target, and runs round-level jobs alone", () => {
  const ctx = { gathering: false, rollTarget: (hero: string) => (hero === "branka" ? { id: "dmitri", kind: "npc" } : undefined) }
  assert.deepEqual(jobLane({ kind: "reply", characterId: "branka", target: npcTarget("dmitri") }, ctx), { exclusive: false, keys: ["hero:branka", "npc:dmitri"] })
  assert.deepEqual(jobLane({ kind: "reply", characterId: "branka" }, ctx), { exclusive: false, keys: ["hero:branka"] })
  assert.deepEqual(jobLane({ kind: "roll", characterId: "branka" }, ctx), { exclusive: false, keys: ["hero:branka", "npc:dmitri"] })
  assert.deepEqual(jobLane({ kind: "skip", characterId: "milos" }, ctx), { exclusive: false, keys: ["hero:milos"] })
  assert.deepEqual(jobLane({ kind: "step", characterId: "milos" }, ctx), { exclusive: false, keys: ["hero:milos"] })
  assert.deepEqual(jobLane({ kind: "reply", characterId: "branka", target: { id: "gate", kind: "exit" } }, ctx), { exclusive: true })
  assert.deepEqual(jobLane({ kind: "continue" }, ctx), { exclusive: true })
  assert.deepEqual(jobLane({ kind: "react", characterId: "branka" }, ctx), { exclusive: true })
  // While a focus moment gathers the party, replies and rolls run alone, but a pass still runs beside them.
  assert.deepEqual(jobLane({ kind: "reply", characterId: "branka", target: npcTarget("barok") }, { gathering: true }), { exclusive: true })
  assert.deepEqual(jobLane({ kind: "roll", characterId: "branka" }, { gathering: true }), { exclusive: true })
  assert.deepEqual(jobLane({ kind: "skip", characterId: "milos" }, { gathering: true }), { exclusive: false, keys: ["hero:milos"] })
})

test("selectNextJob runs different targets side by side and queues the same target first come, first served", () => {
  const now = 5000
  const branka = act("b", "reply", { characterId: "branka", target: npcTarget("dmitri"), startedAt: now })
  const milos = act("m", "reply", { characterId: "milos", target: npcTarget("mira") })
  const thalbern = act("t", "reply", { characterId: "thalbern", target: npcTarget("dmitri") })
  const typed = act("y", "reply", { characterId: "wren" })
  // Without parallel lanes, one gameplay job at a time as before.
  assert.equal(selectNextJob([branka], [milos], now).next, null)
  assert.equal(selectNextJob([branka], [milos], now, lanes()).next?._id, "m")
  // Thalbern waits on Dmitri behind Branka, and a later job on Dmitri waits behind Thalbern.
  assert.equal(selectNextJob([branka], [thalbern], now, lanes()).next, null)
  assert.equal(selectNextJob([branka], [thalbern, typed], now, lanes()).next?._id, "y")
  const later = act("l", "reply", { characterId: "lyra", target: npcTarget("dmitri") })
  assert.equal(selectNextJob([], [thalbern, later], now, lanes()).next?._id, "t")
  assert.equal(selectNextJob([{ ...thalbern, startedAt: now }], [later], now, lanes()).next, null)
  // One hero's jobs never overlap.
  assert.equal(selectNextJob([branka], [act("b2", "skip", { characterId: "branka" })], now, lanes()).next, null)
  // A roll waits on the target it is rolling against.
  assert.equal(selectNextJob([branka], [act("r", "roll", { characterId: "thalbern" })], now, lanes(false, { thalbern: "dmitri" })).next, null)
  assert.equal(selectNextJob([branka], [act("r", "roll", { characterId: "thalbern" })], now, lanes(false, { thalbern: "mira" })).next?._id, "r")
})

test("selectNextJob caps parallel lanes, runs exclusive jobs alone, and lets suggest and assets through as before", () => {
  const now = 5000
  const running = ["a", "b", "c"].slice(0, MAX_PARALLEL_EXPLORATION).map((hero) => act(hero, "reply", { characterId: hero, target: npcTarget(`n${hero}`), startedAt: now }))
  assert.equal(selectNextJob(running, [act("d", "reply", { characterId: "d" })], now, lanes()).next, null)
  assert.equal(selectNextJob(running.slice(0, 1), [act("d", "reply", { characterId: "d" })], now, lanes()).next?._id, "d")
  // A continue waits for the lanes to drain, and holds back actions queued after it.
  const cont = act("c1", "continue")
  assert.equal(selectNextJob(running.slice(0, 1), [cont, act("d", "reply", { characterId: "d" })], now, lanes()).next, null)
  assert.equal(selectNextJob([], [cont, act("d", "reply", { characterId: "d" })], now, lanes()).next?._id, "c1")
  assert.equal(selectNextJob([{ ...cont, startedAt: now }], [act("d", "reply", { characterId: "d" })], now, lanes()).next, null)
  // While a focus moment gathers, replies run one at a time.
  assert.equal(selectNextJob(running.slice(0, 1), [act("d", "reply", { characterId: "d" })], now, lanes(true)).next, null)
  // A suggest runs beside gameplay, one at a time. Assets still wait for the GM to be free.
  const suggest = act("s", "suggest", { characterId: "d" })
  assert.equal(selectNextJob(running, [suggest], now, lanes()).next?._id, "s")
  assert.equal(selectNextJob([...running, { ...suggest, _id: "s0", startedAt: now }], [suggest], now, lanes()).next, null)
  assert.equal(selectNextJob(running.slice(0, 1), [act("p", "paint")], now, lanes()).next, null)
  assert.equal(selectNextJob([], [act("p", "paint")], now, lanes()).next?._id, "p")
})

test("selectNextJob holds a suggest while an exclusive job plays the round on or gathers the party", () => {
  const now = 5000
  const suggest = act("s", "suggest", { characterId: "d" })
  assert.equal(selectNextJob([act("c1", "continue", { startedAt: now })], [suggest], now, lanes()).next, null)
  assert.equal(selectNextJob([act("x", "react", { characterId: "b", startedAt: now })], [suggest], now, lanes()).next, null)
  assert.equal(selectNextJob([act("r", "reply", { characterId: "b", target: npcTarget("n"), startedAt: now })], [suggest], now, lanes(true)).next, null)
  // Once it is done, the suggest runs.
  assert.equal(selectNextJob([], [suggest], now, lanes()).next?._id, "s")
})

test("beatOnItsWay finds a hero's other beat for the turn, a reply or a pass, already waiting or running", () => {
  const active = [
    { _id: "r", kind: "reply" as const, turnId: "t1", characterId: "branka" },
    { _id: "s", kind: "suggest" as const, turnId: "t1", characterId: "milos" },
    { _id: "old", kind: "skip" as const, turnId: "t0", characterId: "milos" },
  ]
  assert.equal(beatOnItsWay(active, { kind: "skip", turnId: "t1", characterId: "branka" })?._id, "r")
  // Another hero, another turn, or a suggest waiting beside it is no beat of theirs.
  assert.equal(beatOnItsWay(active, { kind: "skip", turnId: "t1", characterId: "milos" }), undefined)
  assert.equal(beatOnItsWay(active, { kind: "reply", turnId: "t2", characterId: "branka" }), undefined)
  // A roll answers the reply's roll, and a suggest or a reaction takes no beat.
  assert.equal(beatOnItsWay(active, { kind: "roll", turnId: "t1", characterId: "branka" }), undefined)
  assert.equal(beatOnItsWay(active, { kind: "suggest", turnId: "t1", characterId: "branka" }), undefined)
  assert.equal(beatOnItsWay(active, { kind: "react", turnId: "t1", characterId: "branka" }), undefined)
})

test("staleJobs are the queued jobs of a turn the game has left, or of a game that has ended", () => {
  const queued = [
    { _id: "now", turnId: "t2" },
    { _id: "old", turnId: "t1" },
    { _id: "paint" },
  ]
  assert.deepEqual(
    staleJobs(queued, { currentTurnId: "t2", ended: false }).map((j) => j._id),
    ["old"]
  )
  assert.deepEqual(
    staleJobs(queued, { currentTurnId: "t2", ended: true }).map((j) => j._id),
    ["now", "old"]
  )
})
