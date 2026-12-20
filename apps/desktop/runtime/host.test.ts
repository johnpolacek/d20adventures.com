import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { storyText } from "@d20/gm-core/story/render"
import { turnScript } from "@d20/gm-core/story/turn"
import type { z } from "zod"
import { game, type Packs } from "./game"
import { buildMidGameJoinCharacter, insertMidGameCharacter } from "@d20/gm-core/host/mid-game-join"
import { jobLane, selectNextJob } from "@d20/gm-core/host/jobs"
import { isParallelExploration, type ModeCharacter } from "@d20/gm-core/sheet/encounter-mode"
import { isFocusGathering } from "@d20/gm-core/sheet/focus"
import { type HostEvent, type HostJob, type HostPost, type HostWorkerPhase, hostLoop, remoteStore, runQuestion, runHeroIdeaJob, selfRunning, TargetLockTable, turnLocks } from "./host"
import { askGM } from "@d20/gm-core/services/ask-gm"
import { LocalStore, readSave } from "./store"

// The first of a fake model's answers that the asked-for schema takes.
const firstFit = <T extends z.ZodTypeAny>(schema: T, ...answers: unknown[]): z.infer<T> => {
  for (const answer of answers) {
    const parsed = schema.safeParse(answer)
    if (parsed.success) return parsed.data
  }
  return schema.parse(answers[0])
}

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
console.log = console.warn = console.error = () => {}

const failLlm: Llm = {
  generateText: async () => {
    throw new Error("offline")
  },
  generateObject: async () => {
    throw new Error("offline")
  },
}

// A hosted game stands in for the website: a local save as the store, and a job queue the loop drains.
async function hosted() {
  const dir = mkdtempSync(join(tmpdir(), "d20-host-test-"))
  const store = new LocalStore(join(dir, "save.sqlite"), packs["welcome-to-kordavos"].artifacts.graph.encounterTransitions)
  await game(store, packs, failLlm)({ kind: "start", provider: "claude", party: ["branka-stoneveil", "milos-radan", "thalbern"].map((id) => ({ id, ai: false })) })
  const turn = store.current()
  const pc = turn.characters.find((c) => c.type === "pc")!
  // The guest acts first, and the rest of the round is done.
  for (const c of turn.characters) {
    c.isComplete = c.id !== pc.id
    c.initiative = c.id === pc.id ? 20 : 0
    if (c.type === "pc") c.userId = c.id === pc.id ? "guest" : "host"
  }
  Object.assign(store.state!.adventure, { ownerId: "host", playerIds: ["host", "guest"] })
  store.save()
  return {
    store,
    turn,
    pc,
    adventureId: store.state!.adventure._id,
    cleanup: () => {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

// The worker's own Continue jobs are kept in `queued`. With `follow` they also join the queue, as on the website.
async function drain(store: LocalStore, jobs: HostJob[], llm: Llm, follow = false) {
  const finished: { jobId: string; error?: string; suggestions?: unknown }[] = []
  const queued: { turnId: string; kind: string }[] = []
  const events: HostEvent[] = []
  const running = new Set<string>()
  const post: HostPost = async (path, body) => {
    const b = body as { op: string; jobId: string; error?: string; suggestions?: unknown; turnId: string; kind: HostJob["kind"] }
    assert.match(path, /^\/api\/desktop\/host\/[^/]+\/jobs$/)
    // As the website does outside parallel exploration, one job at a time.
    if (b.op === "claim") {
      if (running.size) return { job: null }
      const next = jobs.shift() ?? null
      if (next) running.add(next._id)
      return { job: next }
    }
    if (b.op === "queue") {
      queued.push({ turnId: b.turnId, kind: b.kind })
      if (follow) jobs.push({ _id: `auto-${queued.length}`, adventureId: store.state!.adventure._id, turnId: b.turnId, kind: b.kind, userId: "host" })
      return { jobId: `auto-${queued.length}` }
    }
    running.delete(b.jobId)
    finished.push({ jobId: b.jobId, error: b.error, ...(b.suggestions ? { suggestions: b.suggestions } : {}) })
    return { ok: true }
  }
  let stop = false
  await hostLoop({ adventureId: store.state!.adventure._id, post, store, packs, llm, emit: (e) => events.push(e), stopped: () => stop, wait: async () => void (stop = true) })
  return { finished, events, queued }
}

const job = (base: Omit<HostJob, "_id">, id = "job-1"): HostJob => ({ _id: id, ...base })

test("a guest's reply and roll run through the host's GM and finish their jobs", async () => {
  const { store, turn, pc, adventureId, cleanup } = await hosted()
  try {
    const model: Llm = {
      generateText: async () => ({ text: `${pc.name} argues for a lower gate fee.` }),
      generateObject: async ({ schema }) => ({
        object: firstFit(
          schema,
          { check: "persuasion", difficulty: "medium" },
          {
            beats: [{ kind: "action", who: pc.id, text: `${pc.name} argues for a lower gate fee.` }],
          }
        ),
      }),
    }
    const reply = job({ adventureId, turnId: turn._id, kind: "reply", userId: "guest", characterId: pc.id, text: "I bargain with the guard." })
    const first = await drain(store, [reply], model)
    assert.deepEqual(first.finished, [{ jobId: "job-1", error: undefined }])
    assert.deepEqual(
      first.events.map((e) => e.type),
      ["working", "done", "idle"]
    )
    const replied = store.current().characters.find((c) => c.id === pc.id)!
    assert.equal(replied.hasReplied, true)
    assert.ok(store.current().story.some((b) => b.kind === "reply" && b.text === "I bargain with the guard."))
    assert.ok(replied.rollRequired, "the model asked for a roll")
    const roll = job({ adventureId, turnId: turn._id, kind: "roll", userId: "guest", characterId: pc.id, result: 15 }, "job-2")
    const second = await drain(store, [roll], model)
    assert.equal(second.finished[0].error, undefined)
    assert.equal(store.current().characters.find((c) => c.id === pc.id)!.isComplete, true)
  } finally {
    cleanup()
  }
})

test("jobs for someone else's character, a stale turn, or a failed model fail without changing the game", async () => {
  const { store, turn, pc, adventureId, cleanup } = await hosted()
  try {
    const before = JSON.stringify(store.state)
    const { finished, events } = await drain(
      store,
      [
        job({ adventureId, turnId: turn._id, kind: "reply", userId: "host", characterId: pc.id, text: "I act for the guest." }, "a"),
        job({ adventureId, turnId: "stale", kind: "reply", userId: "guest", characterId: pc.id, text: "Too late." }, "b"),
        job({ adventureId, turnId: turn._id, kind: "reply", userId: "guest", characterId: pc.id, text: "I bargain." }, "c"),
        job({ adventureId, turnId: turn._id, kind: "continue", userId: "guest" }, "d"),
      ],
      failLlm
    )
    assert.deepEqual(
      finished.map((f) => [f.jobId, f.error]),
      [
        ["a", "It is another character's turn."],
        ["b", "This turn has already advanced."],
        ["c", "offline"],
        ["d", "A player character still needs to act."],
      ]
    )
    assert.equal(events.filter((e) => e.type === "failed").length, 4)
    assert.equal(JSON.stringify(store.state), before)
  } finally {
    cleanup()
  }
})

test("a skip job ends the guest's own hero's turn with nothing written and no AI", async () => {
  const { store, turn, pc, adventureId, cleanup } = await hosted()
  try {
    const told = JSON.stringify(turn.story)
    const ask = (userId: string, id: string) => job({ adventureId, turnId: turn._id, kind: "skip", userId, characterId: pc.id }, id)
    const { finished } = await drain(store, [ask("host", "a"), ask("guest", "b"), ask("guest", "c")], failLlm)
    assert.deepEqual(
      finished.map((f) => [f.jobId, f.error]),
      [
        ["a", "It is another character's turn."],
        ["b", undefined],
        ["c", "It is another character's turn."],
      ]
    )
    const skipped = store.current().characters.find((c) => c.id === pc.id)!
    assert.equal(skipped.hasReplied && skipped.isComplete, true)
    assert.equal(JSON.stringify(store.current().story), told)
  } finally {
    cleanup()
  }
})

test("a finished job's report the website missed is sent again, never as a failure", async () => {
  const { store, turn, pc, adventureId, cleanup } = await hosted()
  try {
    const jobs = [job({ adventureId, turnId: turn._id, kind: "skip", userId: "guest", characterId: pc.id })]
    const reports: { jobId: string; error?: string }[] = []
    const events: HostEvent[] = []
    let misses = 2
    let stop = false
    const post: HostPost = async (_path, body) => {
      const b = body as { op: string; jobId: string; error?: string }
      if (b.op === "claim") return { job: jobs.shift() ?? ((stop = true), null) }
      if (b.op === "queue") return { jobId: "auto" }
      reports.push({ jobId: b.jobId, error: b.error })
      if (misses-- > 0) throw new Error("fetch failed")
      return { ok: true }
    }
    await hostLoop({ adventureId, post, store, packs, llm: failLlm, emit: (e) => events.push(e), stopped: () => stop, wait: async () => {} })
    assert.deepEqual(
      reports,
      [1, 2, 3].map(() => ({ jobId: "job-1", error: undefined }))
    )
    assert.ok(events.some((e) => e.type === "done"))
    assert.ok(!events.some((e) => e.type === "failed"))
  } finally {
    cleanup()
  }
})

test("a paint job runs beside the GM's work, sends its pictures, and a failure stays out of the host's events", async () => {
  const { store, adventureId, cleanup } = await hosted()
  try {
    const sheet = { id: "mira", name: "Mira", appearance: "Tall." } as HostJob["sheet"]
    const paintJob = (id: string): HostJob => ({ _id: id, adventureId, kind: "paint", userId: "guest", characterId: "characters/guest/mira.json", sheet })
    const queue = [paintJob("painted"), paintJob("unpainted")]
    const posts: { op: string; jobId?: string; picture?: string; painted?: boolean; error?: string }[] = []
    const events: HostEvent[] = []
    let release = () => {}
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    const art = { front: Buffer.from("f"), back: Buffer.from("b"), portrait: Buffer.from("p") }
    let paints = 0
    let claims = 0
    const post: HostPost = async (_path, body) => {
      const b = body as (typeof posts)[number]
      if (b.op === "claim") {
        claims++
        return { job: queue.shift() ?? null }
      }
      posts.push(b)
      return { ok: true }
    }
    let stop = false
    await hostLoop({
      adventureId,
      post,
      store,
      packs,
      llm: failLlm,
      emit: (e) => events.push(e),
      stopped: () => stop,
      paint: async () => {
        if (++paints === 2) throw new Error("No image CLI is installed.")
        await held
        return art
      },
      wait: async () => {
        // The first paint is still held while the loop claims again, so it blocks nothing.
        assert.ok(claims >= 3)
        release()
        await new Promise((resolve) => setTimeout(resolve, 10))
        stop = true
      },
    })
    assert.deepEqual(
      posts.filter((p) => p.op === "art").map((p) => p.picture),
      ["front", "back", "portrait"]
    )
    assert.ok(posts.some((p) => p.op === "finish" && p.jobId === "painted" && p.painted))
    assert.ok(posts.some((p) => p.op === "finish" && p.jobId === "unpainted" && p.error === "No image CLI is installed."))
    assert.ok(!events.some((e) => e.type === "working" || e.type === "failed"))
  } finally {
    cleanup()
  }
})

test("a stopped worker returns only once its paint has wound down, so its scratch folder is not removed under it", async () => {
  const { store, adventureId, cleanup } = await hosted()
  try {
    const sheet = { id: "mira", name: "Mira", appearance: "Tall." } as HostJob["sheet"]
    const queue: HostJob[] = [{ _id: "painting", adventureId, kind: "paint", userId: "guest", characterId: "characters/guest/mira.json", sheet }]
    const order: string[] = []
    let stop = false
    await hostLoop({
      adventureId,
      post: async (_path, body) => ((body as { op: string }).op === "claim" ? { job: queue.shift() ?? null } : { ok: true }),
      store,
      packs,
      llm: failLlm,
      emit: () => {},
      stopped: () => stop,
      // As host-main's paint does once stopController aborts: it stops its CLI, then throws a moment later.
      paint: async () => {
        while (!stop) await new Promise((r) => setTimeout(r, 5))
        await new Promise((r) => setTimeout(r, 30))
        order.push("paint wound down")
        throw new Error("aborted")
      },
      wait: async () => {
        stop = true
      },
    })
    order.push("worker returned")
    assert.deepEqual(order, ["paint wound down", "worker returned"])
  } finally {
    cleanup()
  }
})

test("a suggest job finishes with replies for the guest's own hero and changes nothing", async () => {
  const { store, turn, pc, adventureId, cleanup } = await hosted()
  try {
    const before = JSON.stringify(store.state)
    const four = [1, 2, 3, 4].map((n) => ({ label: `Choice ${n}`, text: `${pc.name} tries idea ${n}.` }))
    let prompt = ""
    const model: Llm = {
      ...failLlm,
      generateObject: async (args) => {
        prompt = args.prompt
        return { object: args.schema.parse({ suggestions: four }) }
      },
    }
    const ask = (userId: string, id: string) => job({ adventureId, turnId: turn._id, kind: "suggest", userId, characterId: pc.id }, id)
    const { finished } = await drain(store, [ask("guest", "a"), ask("host", "b")], model)
    assert.deepEqual(finished, [
      { jobId: "a", error: undefined, suggestions: four.slice(0, 3) },
      { jobId: "b", error: "It is another character's turn." },
    ])
    assert.ok(prompt.includes(`Name: ${pc.name}`) && prompt.includes(turnScript(turn)))
    assert.equal(JSON.stringify(store.state), before)
    assert.equal((await drain(store, [ask("guest", "c")], failLlm)).finished[0].error, "offline")
  } finally {
    cleanup()
  }
})

test("the worker continues on its own with an AI hero's turn and the round's end, once each, and never past a player", async () => {
  const { store, turn, pc, adventureId, cleanup } = await hosted()
  try {
    const friend = store.current().characters.find((c) => c.type === "pc" && c.id !== pc.id)!
    Object.assign(friend, { controlledBy: "ai", isComplete: false, hasReplied: false, initiative: 10 })
    // Address the AI companion so it acts in exploration instead of staying quietly in the back seat.
    store.current().story.push({ kind: "line", by: { step: "reply", character: pc.id }, speaker: pc.id, to: friend.id, text: "Keep an eye on the gate." })
    store.save()
    const skip = [job({ adventureId, turnId: turn._id, kind: "skip", userId: "guest", characterId: pc.id }, "skip")]
    // The AI hero's turn fails: it was queued once and is not queued again.
    const failed = await drain(store, skip, failLlm, true)
    assert.deepEqual(failed.queued, [{ turnId: turn._id, kind: "continue" }])
    assert.deepEqual(
      failed.finished.map((f) => [f.jobId, Boolean(f.error)]),
      [
        ["skip", false],
        ["auto-1", true],
      ]
    )
    assert.equal(store.current()._id, turn._id)
    // A worker starting on that turn takes it up, plays the hero, and ends the round in the same job.
    const model: Llm = {
      generateText: async () => ({ text: `${friend.name} keeps an eye on the gate.` }),
      generateObject: async ({ schema }) => {
        // The roll check, the AI hero's move, then the round's end: the first each schema takes.
        const answers = [
          { met: false },
          { check: "none" },
          { beats: [{ kind: "action", who: friend.id, text: `${friend.name} keeps an eye on the gate.` }] },
          { nextEncounterId: "the-front-of-the-line", beats: [{ kind: "narration", text: "The line moves up to the sergeant's table." }], adventurePatch: { summaryDelta: "Waited in the line." } },
        ]
        for (const answer of answers) {
          const parsed = schema.safeParse(answer)
          if (parsed.success) return { object: parsed.data }
        }
        throw new Error("offline")
      },
    }
    const resumed = await drain(store, [], model, true)
    assert.deepEqual(resumed.queued[0], { turnId: turn._id, kind: "continue" })
    assert.equal(resumed.finished[0].error, undefined)
    assert.equal(store.current().encounterId, "the-front-of-the-line")
    assert.match(storyText(store.state!.turns.find((t) => t._id === turn._id)!.story), /keeps an eye on the gate/)
    // In the new round it stops at a player's hero, or at a turn the GM could not finish.
    assert.ok(resumed.finished[resumed.finished.length - 1].error || selfRunning(store.current().characters) === null)
  } finally {
    cleanup()
  }
})

test("in exploration, an unaddressed AI companion stays quietly in the back seat without model calls", async () => {
  const { store, turn, pc, adventureId, cleanup } = await hosted()
  try {
    const friend = store.current().characters.find((c) => c.type === "pc" && c.id !== pc.id)!
    Object.assign(friend, { controlledBy: "ai", isComplete: false, hasReplied: false, initiative: 10 })
    store.save()
    const prompts: string[] = []
    const model: Llm = {
      generateText: async () => {
        throw new Error("unused")
      },
      generateObject: async ({ schema, prompt }) => {
        prompts.push(prompt)
        const parsed = schema.safeParse({ nextEncounterId: "the-front-of-the-line", beats: [{ kind: "narration", text: "The line moves up." }], adventurePatch: { summaryDelta: "Moved up." } })
        if (parsed.success) return { object: parsed.data }
        throw new Error("unexpected prompt")
      },
    }
    const skip = [job({ adventureId, turnId: turn._id, kind: "skip", userId: "guest", characterId: pc.id }, "skip")]
    const ran = await drain(store, skip, model, true)
    assert.equal(ran.finished.every((f) => !f.error), true)
    assert.equal(
      prompts.some((p) => p.includes("You are the PLAYER (not the GM)")),
      false,
      "unaddressed AI companion made no intent call"
    )
    assert.equal(store.current().encounterId, "the-front-of-the-line")
  } finally {
    cleanup()
  }
})

test("nothing is queued while a player is up, or once no player has a living hero", () => {
  const hero = { id: "h", name: "Hero", type: "pc", initiative: 10 } as Parameters<typeof selfRunning>[0][number]
  const ai = { ...hero, id: "a", controlledBy: "ai" as const, initiative: 5 }
  const npc = { ...hero, id: "n", type: "npc", initiative: 1 } as typeof hero
  assert.equal(selfRunning([hero, npc]), null)
  assert.equal(selfRunning([{ ...hero, isComplete: true }, ai, npc]), "a")
  assert.equal(selfRunning([{ ...hero, isComplete: true }, { ...ai, isComplete: true }, npc]), "n")
  assert.equal(selfRunning([hero, ai, npc].map((c) => ({ ...c, isComplete: true }))), "round")
  assert.equal(selfRunning([{ ...hero, hitPoints: 0, healthPercent: 0, dead: true as const }, ai, npc]), null)
  assert.equal(selfRunning([ai, npc]), null)
})

test("in parallel exploration a reaction that ran out is played on, though heroes are still to act", () => {
  type Actor = Parameters<typeof selfRunning>[0][number]
  const a = { id: "a", name: "A", type: "pc", initiative: 14 } as Actor
  const b = { id: "b", name: "B", type: "pc", initiative: 8, hasReplied: true, isComplete: true } as Actor
  const c = { id: "c", name: "C", type: "pc", initiative: 6 } as Actor
  const bandit = { id: "bandit", name: "Bandit", type: "npc", side: "none", initiative: 12 } as Actor
  const opts = { mode: "exploration" as const, scoped: true }
  const offer = { npc: "bandit", expiresAt: Date.now() - 1 }
  assert.equal(selfRunning([a, bandit, b, c], opts), null)
  assert.equal(selfRunning([a, bandit, b, c], { ...opts, reaction: offer }), "bandit")
})

test("continue advances a finished round to the next encounter", async () => {
  const { store, turn, adventureId, cleanup } = await hosted()
  try {
    for (const c of store.current().characters) Object.assign(c, { isComplete: true, hasReplied: true })
    store.save()
    const model: Llm = {
      ...failLlm,
      generateObject: async ({ schema }) => ({
        object: schema.parse({
          nextEncounterId: "the-front-of-the-line",
          beats: [{ kind: "narration", text: "The line moves up to the sergeant's table." }],
          adventurePatch: { summaryDelta: "Waited in the line." },
        }),
      }),
    }
    const { finished } = await drain(store, [job({ adventureId, turnId: turn._id, kind: "continue", userId: "guest" })], model)
    assert.equal(finished[0].error, undefined)
    assert.equal(store.current().encounterId, "the-front-of-the-line")
  } finally {
    cleanup()
  }
})

test("the website store sends each operation to the host store route", async () => {
  const calls: unknown[] = []
  const store = remoteStore(async (path, body) => {
    calls.push([path, body])
    return { result: { _id: "t1" } }
  })
  assert.deepEqual(await store.getTurn({ turnId: "t1" }), { _id: "t1" })
  assert.deepEqual(calls, [["/api/desktop/host/store", { op: "getTurn", args: { turnId: "t1" } }]])
  await assert.rejects(() => store.createTurn({} as never), /authored adventures only/)
})

test("the website store keeps the turns a game has left and asks only for the latest on", async () => {
  const game = [1, 2, 3].map((order) => ({ _id: `t${order}`, order, story: [`${order}`] }))
  const asked: unknown[] = []
  const store = remoteStore(async (_path, body) => {
    const { args } = body as { args: { adventureId: string; from?: number } }
    asked.push(args)
    return { result: structuredClone(game.filter((t) => t.order >= (args.from ?? 0))) }
  })
  const first = await store.getTurns({ adventureId: "a" })
  assert.deepEqual(first, game)
  // What a caller does to its copy stays out of the kept turns, and the turn being played is read afresh.
  ;(first[0] as unknown as { story: string[] }).story.push("changed")
  game[2].story.push("a new beat")
  assert.deepEqual(await store.getTurns({ adventureId: "a" }), game)
  game.push({ _id: "t4", order: 4, story: ["4"] })
  assert.deepEqual(await store.getTurns({ adventureId: "a" }), game)
  assert.deepEqual(await store.getTurns({ adventureId: "a" }), game)
  assert.deepEqual(await store.getTurns({ adventureId: "b" }), game)
  assert.deepEqual(asked, [{ adventureId: "a" }, { adventureId: "a", from: 3 }, { adventureId: "a", from: 3 }, { adventureId: "a", from: 4 }, { adventureId: "b" }])
})

test("follow retries after a transient error on reaction expiry or a failed queue post", async () => {
  const { store, turn, adventureId, cleanup } = await hosted()
  try {
    // Everyone complete so selfRunning returns "round", and a reaction that has already expired.
    for (const c of store.current().characters) Object.assign(c, { isComplete: true, hasReplied: true })
    ;(store.current() as { reaction?: unknown }).reaction = {
      offer: { kind: "shield", to: store.current().characters[0].id, from: "npc", against: "attack" },
      text: "Shield?",
      expiresAt: Date.now() - 1000,
      npc: "npc",
      resume: { action: null, reading: null, dice: [], answers: [] },
    }
    store.save()

    let getTurnCalls = 0
    let queueCalls = 0
    const queued: unknown[] = []
    const flakyStore = Object.assign(Object.create(store), {
      getAdventure: (args: { adventureId: string }) => store.getAdventure(args),
      getTurn: async (args: { turnId: string }) => {
        getTurnCalls++
        // First call: fail transiently while checking expired reaction.
        if (getTurnCalls === 1) throw new Error("transient store blip")
        return store.getTurn(args)
      },
    })
    const post: HostPost = async (_path, body) => {
      const b = body as { op: string; turnId?: string; kind?: string }
      if (b.op === "claim") return { job: null }
      if (b.op === "queue") {
        queueCalls++
        // First queue post fails; second must still retry (followed was not latched prematurely).
        if (queueCalls === 1) throw new Error("transient queue blip")
        queued.push(b)
        return { jobId: "auto-1" }
      }
      return { ok: true }
    }
    let ticks = 0
    await hostLoop({
      adventureId,
      post,
      store: flakyStore,
      packs,
      llm: failLlm,
      emit: () => {},
      stopped: () => ticks >= 4 || queued.length > 0,
      wait: async () => {
        ticks++
      },
    })
    assert.equal(getTurnCalls, 3)
    assert.equal(queueCalls, 2)
    assert.equal(queued.length, 1)
    assert.deepEqual(queued[0], { op: "queue", turnId: turn._id, kind: "continue" })
  } finally {
    cleanup()
  }
})

test("hostLoop transitions through explicit HostWorkerPhase states (offline -> working -> idle -> stopping)", async () => {
  const { store, turn, pc, adventureId, cleanup } = await hosted()
  try {
    const phases: HostWorkerPhase[] = []
    let claimCount = 0
    let stop = false
    const skip = job({ adventureId, turnId: turn._id, kind: "skip", userId: "guest", characterId: pc.id }, "skip-1")
    const post: HostPost = async (_path, body) => {
      const b = body as { op: string }
      if (b.op === "claim") {
        claimCount++
        if (claimCount === 1) throw new Error("network down")
        if (claimCount === 2) return { job: skip }
        return { job: null }
      }
      if (b.op === "queue") return { jobId: "auto-1" }
      return { ok: true }
    }
    await hostLoop({
      adventureId,
      post,
      store,
      packs,
      llm: failLlm,
      emit: () => {},
      onPhase: (p) => phases.push(p),
      stopped: () => stop,
      wait: async () => {
        if (claimCount >= 3) stop = true
      },
    })
    assert.deepEqual(
      phases.map((p) => p.phase),
      ["offline", "working", "idle", "stopping"]
    )
    assert.equal(phases[0].phase === "offline" && phases[0].error, "network down")
    assert.equal(phases[1].phase === "working" && phases[1].job._id, "skip-1")
  } finally {
    cleanup()
  }
})

test("a heroIdea job with a story request writes the made hero's story on the host's LLM, in a game under way too", async () => {
  const { store, adventureId, cleanup } = await hosted()
  try {
    const story = { appearance: "Lean and weathered.", personality: "Dry.", background: "A scout.", motivation: "Find her brother.", behavior: "Watches first." }
    const rules = { background: "Soldier", strongest: ["Dexterity"], weakest: "Charisma", skills: ["Stealth"], gear: ["Longbow"], spells: [] }
    let seen = ""
    const llm = {
      ...failLlm,
      generateObject: async ({ prompt, schema }: { prompt: string; schema: { parse: (v: unknown) => unknown } }) => {
        seen = prompt
        return { object: schema.parse(story) }
      },
    } as typeof failLlm
    const text = JSON.stringify({ race: "Elf", archetype: "Ranger", gender: "Female", hook: "Her brother went missing there", story: { name: "Elowen Moss", idea: "A quiet tracker", rules } })
    const result = await runHeroIdeaJob(job({ adventureId, kind: "heroIdea", userId: "guest", text }, "story-1"), store, packs, llm)
    assert.deepEqual(result, { heroStory: story })
    assert.match(seen, /Elowen Moss, a Female Elf Ranger/)
    assert.match(seen, /A quiet tracker/)
    assert.match(seen, /They carry Longbow/)
    assert.match(seen, /Her brother went missing there/)
    assert.doesNotMatch(seen, /The opening scene/, "the arrival job writes the arrival")
  } finally {
    cleanup()
  }
})

test("hostLoop runs a heroIdea job through the host's LLM and finishes with heroConcept", async () => {
  const { store, adventureId, cleanup } = await hosted()
  try {
    // Waiting lobby: no currentTurnId yet.
    const lobbyStore = Object.assign(Object.create(store), {
      getAdventure: async () => ({ ...(await store.getAdventure({ adventureId })), currentTurnId: undefined }),
    })
    let claimed = false
    let finishedReport: Record<string, unknown> | undefined
    let seenPrompt = ""
    let hookRequired = false
    const ideaJob = job({ adventureId, kind: "heroIdea", userId: "guest", text: JSON.stringify({ race: "Elf", archetype: "Ranger", gender: "Female" }) }, "idea-1")
    const post: HostPost = async (_path, body) => {
      const b = body as Record<string, unknown>
      if (b.op === "claim") {
        if (!claimed) {
          claimed = true
          return { job: ideaJob }
        }
        return { job: null }
      }
      if (b.op === "finish") {
        finishedReport = b
        return { ok: true }
      }
      return { ok: true }
    }
    const conceptLlm = {
      ...failLlm,
      generateObject: async ({ prompt, schema }: { prompt: string; schema: { safeParse: (v: unknown) => { success: boolean } } }) => {
        seenPrompt = prompt
        hookRequired = !schema.safeParse({ name: "Elowen Moss", background: "A frontier scout." }).success
        return {
          object: {
            name: "Elowen Moss",
            background: "A frontier scout raised along the northern timberline who knows every smuggling trail in the March.",
            hook: "Tracking stolen Valkaran relics rumored to be changing hands at the Harvest Festival.",
          },
        }
      },
    } as typeof failLlm
    await hostLoop({
      adventureId,
      post,
      store: lobbyStore,
      packs,
      llm: conceptLlm,
      emit: () => {},
      stopped: () => Boolean(finishedReport),
      wait: async () => {},
    })
    assert.match(seenPrompt, /Female Elf Ranger/)
    assert.equal(hookRequired, true, "adventures with heroHooks must require hook in the schema")
    assert.deepEqual(finishedReport?.heroConcept, {
      name: "Elowen Moss",
      background: "A frontier scout raised along the northern timberline who knows every smuggling trail in the March.",
      hook: "Tracking stolen Valkaran relics rumored to be changing hands at the Harvest Festival.",
    })
  } finally {
    cleanup()
  }
})

test("hostLoop runs background figure jobs with heartbeats, presigned uploads, and local caching", async () => {
  const { store, adventureId, cleanup } = await hosted()
  const { existsSync, mkdtempSync, readFileSync, rmSync } = await import("node:fs")
  const { tmpdir } = await import("node:os")
  const { join } = await import("node:path")
  const dir = mkdtempSync(join(tmpdir(), "d20-host-fig-loop-"))
  let claimed = false
  let finished = false
  const heartbeats: { jobId: string; progress?: string }[] = []
  const commits: Record<string, unknown>[] = []
  const uploadedUrls: string[] = []
  try {
    const post: HostPost = async (path, body) => {
      const req = body as Record<string, unknown>
      if (path.endsWith("/jobs") && req.op === "claim") {
        if (claimed) return { job: null }
        claimed = true
        return {
          job: {
            _id: "job-fig-99",
            adventureId,
            kind: "figure",
            userId: "guest-1",
            characterId: "characters/guest-1/hero-99.json",
            figureRequest: { mode: "variant", baseId: "branka" },
            sheet: { id: "hero-99", name: "Bramble", race: "Dwarf", archetype: "Fighter", appearance: "Forest-green cloak" },
          },
        }
      }
      if (path.endsWith("/jobs") && req.op === "heartbeat") {
        heartbeats.push({ jobId: String(req.jobId), progress: req.progress as string | undefined })
        return { ok: true, alive: true }
      }
      if (path.endsWith("/figures") && req.op === "links") {
        const hash = String(req.hash)
        return {
          folder: `/hero-figures/guest-1/hero-99/${hash}`,
          links: {
            "lod0.glb": "https://bucket.test/fig/lod0.glb",
            "lod1.glb": "https://bucket.test/fig/lod1.glb",
            "figure.json": "https://bucket.test/fig/figure.json",
          },
        }
      }
      if (path.endsWith("/figures") && req.op === "commit") {
        commits.push(req)
        return { ok: true }
      }
      if (path.endsWith("/jobs") && req.op === "finish") {
        finished = true
        assert.equal(req.error, undefined)
        return { ok: true, finished: true }
      }
      return { ok: true }
    }
    const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
      assert.equal(init?.method, "PUT")
      uploadedUrls.push(String(url))
      return new Response(null, { status: 200 })
    }) as typeof fetch
    const emptyStore = Object.assign(Object.create(store), { getAdventure: async () => null })
    await hostLoop({
      adventureId,
      post,
      store: emptyStore,
      packs,
      llm: failLlm,
      dataDir: dir,
      heartbeatMs: 15,
      fetchImpl,
      buildFigure: async (_job, ctx) => {
        await ctx.progress("Recoloring in Blender…")
        await new Promise((r) => setTimeout(r, 35))
        const lod0 = Buffer.from("glTF-variant-lod0")
        const lod1 = Buffer.from("glTF-variant-lod1")
        const meta = Buffer.from(JSON.stringify({ id: "bramble", name: "Bramble", height: 1.38 }))
        await ctx.upload(
          {
            hash: "0123456789abcdef",
            label: "Bramble",
            height: 1.38,
            files: { "lod0.glb": lod0, "lod1.glb": lod1, "figure.json": meta },
            sizes: { "lod0.glb": lod0.length, "lod1.glb": lod1.length, "figure.json": meta.length },
          },
          { kind: "variant", baseId: "branka" }
        )
      },
      emit: () => {},
      stopped: () => finished,
      wait: async () => new Promise((r) => setTimeout(r, 10)),
    })
    assert.ok(finished)
    assert.ok(heartbeats.length >= 2, `expected periodic heartbeats, got ${heartbeats.length}`)
    assert.ok(heartbeats.some((h) => h.progress === "Recoloring in Blender…"))
    assert.equal(uploadedUrls.length, 3)
    assert.equal(commits[0]?.kind, "variant")
    assert.equal(commits[0]?.baseId, "branka")
    const cached = join(dir, "files", "hero-figures", "guest-1", "hero-99", "0123456789abcdef", "lod0.glb")
    assert.ok(existsSync(cached))
    assert.equal(readFileSync(cached, "utf8"), "glTF-variant-lod0")
  } finally {
    rmSync(dir, { recursive: true, force: true })
    cleanup()
  }
})

test("the lock table takes all of a beat's keys at once, in order, so crossed targets never deadlock and no waiter starves", async () => {
  const table = new TargetLockTable()
  const order: string[] = []
  // Branka holds Dmitri and reaches for Mira, while Milos holds Mira and reaches for Dmitri: each lets go before asking.
  let release = await table.acquire(["char:dmitri"])
  const milos = await table.acquire(["char:mira"])
  release()
  const branka = table.acquire(["char:dmitri", "char:mira"]).then((r) => {
    order.push("branka")
    return r
  })
  milos()
  const milosAgain = table.acquire(["char:mira", "char:dmitri"]).then((r) => {
    order.push("milos")
    return r
  })
  ;(await branka)()
  ;(await milosAgain)()
  assert.deepEqual(order, ["branka", "milos"])
  // A waiter on two keys is served before a later one on one of them.
  release = await table.acquire(["char:dmitri"])
  const both = table.acquire(["char:dmitri", "char:mira"]).then((r) => (order.push("both"), r))
  const mira = table.acquire(["char:mira"]).then((r) => (order.push("mira"), r))
  assert.equal(table.held("char:mira"), false)
  release()
  ;(await both)()
  ;(await mira)()
  assert.deepEqual(order.slice(2), ["both", "mira"])
  assert.equal(table.held("char:dmitri") || table.held("char:mira"), false)
})

test("a turn's commits run one at a time, and a failed one frees the next", async () => {
  const locks = turnLocks()
  const seen: string[] = []
  let open!: () => void
  const first = locks.commit("t1", () => new Promise<void>((resolve) => (open = () => (seen.push("first"), resolve()))))
  const failing = locks.commit("t1", async () => {
    seen.push("second")
    throw new Error("boom")
  })
  const third = locks.commit("t1", async () => void seen.push("third"))
  const other = locks.commit("t2", async () => void seen.push("other turn"))
  await other
  assert.deepEqual(seen, ["other turn"])
  open()
  await first
  await assert.rejects(failing, /boom/)
  await third
  assert.deepEqual(seen, ["other turn", "first", "second", "third"])
})

// Parallel exploration as the website runs it: two players' heroes, two NPCs, and the real lane scheduler.
async function parallelGame() {
  const base = await hosted()
  const { store } = base
  const turn = store.current()
  const by = (id: string) => turn.characters.find((c) => c.id === id)!
  const [thalbern, branka, milos] = [by("thalbern"), by("branka-stoneveil"), by("milos-radan")]
  Object.assign(thalbern, { userId: "host", isComplete: true, hasReplied: true })
  Object.assign(branka, { userId: "a", isComplete: false, hasReplied: false, initiative: 15 })
  Object.assign(milos, { userId: "b", isComplete: false, hasReplied: false, initiative: 12 })
  const npc = (id: string, name: string, initiative: number) => ({ ...structuredClone(thalbern), id, name, type: "npc", side: "none", userId: undefined, isComplete: false, hasReplied: false, initiative })
  turn.characters.push(npc("dmitri", "Dmitri", 9) as typeof thalbern, npc("mira", "Sister Mira", 8) as typeof thalbern)
  turn.mode = "exploration"
  Object.assign(store.state!.adventure, { playerIds: ["host", "guest", "a", "b"] })
  store.save()
  return { ...base, branka, milos }
}

// A barrier the fake model waits at until `count` calls have reached it, which proves they ran side by side.
function barrier(count: number, what: string) {
  let arrived = 0
  let open!: () => void
  const all = new Promise<void>((resolve) => (open = resolve))
  return async () => {
    if (++arrived >= count) open()
    const timer = new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`${what} never ran side by side`)), 3000))
    await Promise.race([all, timer])
  }
}

function parallelModel(opts: { readings?: () => Promise<void>; answers?: () => Promise<void>; onReading?: (prompt: string) => void | Promise<void>; exit?: () => Promise<boolean> }): Llm {
  const heroes: [string, string][] = [
    ["Dmitri about the road", "branka-stoneveil"],
    ["Sister Mira about the spring", "milos-radan"],
    ["Dmitri about his cart", "milos-radan"],
  ]
  const npcs: [string, string][] = [
    ["Name: Dmitri", "dmitri"],
    ["Name: Sister Mira", "mira"],
  ]
  return {
    generateText: async () => ({ text: "The road is long." }),
    generateObject: async ({ prompt, schema }) => {
      const shape = (schema as unknown as { shape?: Record<string, unknown> }).shape ?? {}
      if ("met" in shape) return { object: schema.parse({ met: (await opts.exit?.()) ?? false }) }
      if ("check" in shape) {
        await opts.onReading?.(prompt)
        await opts.readings?.()
        return { object: firstFit(schema, { check: "none" }) }
      }
      if ("actionSummary" in shape) {
        await opts.answers?.()
        const id = npcs.find(([key]) => prompt.includes(key))?.[1] ?? "dmitri"
        return { object: firstFit(schema, { actionSummary: "answers", actionType: "pass", beats: [{ kind: "line", who: id, text: `${id} answers.` }] }) }
      }
      const who = heroes.find(([key]) => prompt.includes(key))?.[1] ?? "branka-stoneveil"
      return { object: firstFit(schema, { beats: [{ kind: "action", who, text: `${who} asks.` }] }) }
    },
  }
}

// The website's queue with the real lane scheduler. Whole-turn writes while a hero's beat runs are refused.
async function runParallel(
  store: LocalStore,
  jobs: HostJob[],
  llm: Llm,
  waiting?: { wakes: (listener: () => void) => () => void; done: (finished: number) => boolean; onEmptyClaim?: () => void }
) {
  const running = new Map<string, HostJob>()
  const finished: { jobId: string; error?: string }[] = []
  const order: string[] = []
  const lane = (j: HostJob) => {
    const turn = store.current()
    const chars = turn.characters as (ModeCharacter & { rollRequired?: { target?: { id: string; kind: string } } })[]
    return jobLane(j, { gathering: isFocusGathering(turn.focus, chars), rollTarget: (id) => chars.find((c) => c.id === id)?.rollRequired?.target })
  }
  const guarded = new Proxy(store, {
    get(target, key) {
      const value = Reflect.get(target, key)
      if (key !== "updateTurn" || typeof value !== "function") return typeof value === "function" ? value.bind(target) : value
      return (...args: unknown[]) => {
        if ([...running.values()].some((j) => j.kind === "reply" || j.kind === "roll" || j.kind === "skip")) throw new Error("A whole-turn write ran beside a hero's beat.")
        return value.apply(target, args)
      }
    },
  })
  const post: HostPost = async (_path, body) => {
    const b = body as { op: string; jobId: string; error?: string }
    if (b.op === "claim") {
      const turn = store.current()
      const parallel = isParallelExploration(turn, store.state!.adventure.spotlight) ? { lane } : undefined
      const now = Date.now()
      const { next } = selectNextJob(
        [...running.values()].map((j) => ({ ...j, createdAt: now, startedAt: now })),
        jobs.map((j) => ({ ...j, createdAt: now })),
        now,
        parallel as never
      )
      if (!next) {
        waiting?.onEmptyClaim?.()
        return { job: null }
      }
      const claimed = jobs.splice(
        jobs.findIndex((j) => j._id === next._id),
        1
      )[0]
      running.set(claimed._id, claimed)
      order.push(`start ${claimed._id}`)
      return { job: claimed }
    }
    if (b.op === "queue") return { jobId: "ignored" }
    running.delete(b.jobId)
    order.push(`finish ${b.jobId}`)
    finished.push({ jobId: b.jobId, error: b.error })
    return { ok: true }
  }
  let stop = false
  await hostLoop({
    adventureId: store.state!.adventure._id,
    post,
    store: guarded,
    packs,
    llm,
    emit: () => {},
    stopped: () => stop || (waiting?.done(finished.length) ?? false),
    wait: async () => void (stop = jobs.length === 0),
    wakes: waiting?.wakes,
  })
  return { finished, order }
}

const reply = (turnId: string, adventureId: string, id: string, userId: string, characterId: string, text: string, target?: HostJob["target"]): HostJob => ({
  _id: id,
  adventureId,
  turnId,
  kind: "reply",
  userId,
  characterId,
  text,
  ...(target ? { target } : {}),
})

test("parallel exploration runs two heroes' beats on different targets side by side, each answered by its own NPC", async () => {
  const { store, turn, adventureId, cleanup } = await parallelGame()
  try {
    const llm = parallelModel({ readings: barrier(2, "the heroes' readings"), answers: barrier(2, "the NPCs' answers") })
    const { finished } = await runParallel(
      store,
      [
        reply(turn._id, adventureId, "a", "a", "branka-stoneveil", "I ask Dmitri about the road.", { id: "dmitri", kind: "npc", label: "Dmitri" }),
        reply(turn._id, adventureId, "b", "b", "milos-radan", "I ask Sister Mira about the spring.", { id: "mira", kind: "npc", label: "Sister Mira" }),
      ],
      llm
    )
    assert.deepEqual(
      finished.map((f) => [f.jobId, f.error]).sort(),
      [
        ["a", undefined],
        ["b", undefined],
      ]
    )
    const story = store.current().story
    assert.ok(story.some((b) => b.kind === "reply" && b.character === "branka-stoneveil"))
    assert.ok(story.some((b) => b.kind === "reply" && b.character === "milos-radan"))
    const answers = story.filter((b) => b.by.step === "npc")
    assert.deepEqual(answers.map((b) => [b.by.character, b.by.for]).sort(), [
      ["dmitri", "branka-stoneveil"],
      ["mira", "milos-radan"],
    ])
    const heroes = store.current().characters.filter((c) => c.id === "branka-stoneveil" || c.id === "milos-radan")
    assert.ok(heroes.every((c) => c.isComplete))
  } finally {
    cleanup()
  }
})

test("a beat queued while another runs is claimed at once when the queue wakes the worker", async () => {
  const { store, turn, adventureId, cleanup } = await parallelGame()
  try {
    const jobs = [reply(turn._id, adventureId, "a", "a", "branka-stoneveil", "I ask Dmitri about the road.", { id: "dmitri", kind: "npc", label: "Dmitri" })]
    // followQueue's onChange, as host-main.ts wires it: it wakes the worker.
    let woken: (() => void) | null = null
    let queuedB = false
    const llm = parallelModel({
      readings: barrier(2, "the heroes' readings"),
      answers: barrier(2, "the NPCs' answers"),
      onReading: () => {
        if (queuedB) return
        queuedB = true
        jobs.push(reply(turn._id, adventureId, "b", "b", "milos-radan", "I ask Sister Mira about the spring.", { id: "mira", kind: "npc", label: "Sister Mira" }))
        woken?.()
      },
    })
    const { finished } = await runParallel(store, jobs, llm, {
      wakes: (listener) => {
        woken = listener
        return () => {
          woken = null
        }
      },
      done: (n) => n >= 2,
    })
    assert.deepEqual(
      finished.map((f) => [f.jobId, f.error]).sort(),
      [
        ["a", undefined],
        ["b", undefined],
      ]
    )
  } finally {
    cleanup()
  }
})

test("a wake that arrives during an in-flight empty claim is not dropped before settle() parks", async () => {
  const { store, turn, adventureId, cleanup } = await parallelGame()
  try {
    const jobs = [reply(turn._id, adventureId, "a", "a", "branka-stoneveil", "I ask Dmitri about the road.", { id: "dmitri", kind: "npc", label: "Dmitri" })]
    let woken: (() => void) | null = null
    let queuedB = false
    const llm = parallelModel({
      readings: barrier(2, "the heroes' readings"),
      answers: barrier(2, "the NPCs' answers"),
    })
    const { finished } = await runParallel(store, jobs, llm, {
      wakes: (listener) => {
        woken = listener
        return () => {
          woken = null
        }
      },
      onEmptyClaim: () => {
        if (queuedB) return
        queuedB = true
        // Simulate Hero B queueing and followQueue firing wake while claim is still returning null, before settle() runs.
        jobs.push(reply(turn._id, adventureId, "b", "b", "milos-radan", "I ask Sister Mira about the spring.", { id: "mira", kind: "npc", label: "Sister Mira" }))
        woken?.()
      },
      done: (n) => n >= 2,
    })
    assert.deepEqual(
      finished.map((f) => [f.jobId, f.error]).sort(),
      [
        ["a", undefined],
        ["b", undefined],
      ]
    )
  } finally {
    cleanup()
  }
})

test("two heroes clicking one NPC queue on it, first come first served", async () => {
  const { store, turn, adventureId, cleanup } = await parallelGame()
  try {
    const { finished, order } = await runParallel(
      store,
      [
        reply(turn._id, adventureId, "a", "a", "branka-stoneveil", "I ask Dmitri about the road.", { id: "dmitri", kind: "npc", label: "Dmitri" }),
        reply(turn._id, adventureId, "b", "b", "milos-radan", "I ask Dmitri about his cart.", { id: "dmitri", kind: "npc", label: "Dmitri" }),
      ],
      parallelModel({})
    )
    assert.deepEqual(order, ["start a", "finish a", "start b", "finish b"])
    assert.ok(finished.every((f) => !f.error))
    const answers = store.current().story.filter((b) => b.by.step === "npc")
    assert.deepEqual(
      answers.map((b) => [b.by.character, b.by.for]),
      [
        ["dmitri", "branka-stoneveil"],
        ["dmitri", "milos-radan"],
      ]
    )
  } finally {
    cleanup()
  }
})

test("a hero's beat is not written once combat breaks out while it is read, and the hero keeps their beat", async () => {
  const { store, turn, adventureId, cleanup } = await parallelGame()
  try {
    const llm = parallelModel({
      onReading: () => {
        store.current().mode = "combat"
        store.save()
      },
    })
    const { finished } = await runParallel(store, [reply(turn._id, adventureId, "b", "b", "milos-radan", "I ask Sister Mira about the spring.", { id: "mira", kind: "npc", label: "Sister Mira" })], llm)
    assert.deepEqual(finished, [{ jobId: "b", error: "Combat broke out. Your draft is still here." }])
    assert.ok(!store.current().story.some((b) => b.kind === "reply" && b.character === "milos-radan"))
    assert.equal(store.current().characters.find((c) => c.id === "milos-radan")!.isComplete, false)
  } finally {
    cleanup()
  }
})

test("a way out met mid-round is asked holding no commit: the beats running finish, then the round closes", async () => {
  const { store, turn, adventureId, cleanup } = await parallelGame()
  try {
    let exitAsked!: () => void
    const asked = new Promise<void>((resolve) => (exitAsked = resolve))
    let milosDone = false
    let first = true
    const llm = parallelModel({
      exit: async () => {
        if (!first) return true
        first = false
        exitAsked()
        // Milos's beat runs and commits while the way out is being asked.
        for (let waited = 0; !milosDone; waited += 5) {
          if (waited > 3000) throw new Error("Milos's beat waited on the way out")
          await new Promise((resolve) => setTimeout(resolve, 5))
        }
        return true
      },
      onReading: async (prompt) => {
        if (prompt.includes("Sister Mira about the spring")) await asked
      },
    })
    const jobs = [
      reply(turn._id, adventureId, "a", "a", "branka-stoneveil", "I ask Dmitri about the road.", { id: "dmitri", kind: "npc", label: "Dmitri" }),
      reply(turn._id, adventureId, "b", "b", "milos-radan", "I ask Sister Mira about the spring.", { id: "mira", kind: "npc", label: "Sister Mira" }),
    ]
    const result = runParallel(store, jobs, llm)
    const watch = setInterval(() => {
      if (store.current().story.some((b) => b.by.step === "npc" && b.by.for === "milos-radan")) milosDone = true
    }, 2)
    const { finished } = await result.finally(() => clearInterval(watch))
    assert.ok(finished.every((f) => !f.error), JSON.stringify(finished))
    // The way out closed the round once Milos's beat was in: every slot is done, his answer kept.
    assert.ok(milosDone)
    assert.ok(store.current().characters.every((c) => c.isComplete))
  } finally {
    cleanup()
  }
})

test("switching a guest's pending seat to AI while idle wakes hostLoop to run the AI turn immediately, and reclaiming stops AI", async () => {
  const { store, turn, pc, adventureId, cleanup } = await hosted()
  try {
    // Combat mode so initiative order is strict: guest `pc` is up first (initiative 20), host hero already complete.
    turn.mode = "combat"
    store.save()

    const jobs: HostJob[] = []
    const queued: { turnId: string; kind: string }[] = []
    const finished: { jobId: string; error?: string }[] = []
    let wakeWorker: (() => void) | null = null
    let waitCount = 0
    let stop = false

    const model: Llm = {
      generateText: async () => ({ text: `${pc.name} braces behind their shield.` }),
      generateObject: async ({ schema }) => ({
        object: firstFit(
          schema,
          { met: false },
          { check: "none" },
          { beats: [{ kind: "action", who: pc.id, text: `${pc.name} holds the line at the gate.` }] },
          { nextEncounterId: "the-front-of-the-line", beats: [{ kind: "narration", text: "The round turns." }], adventurePatch: { summaryDelta: "Held the line." } }
        ),
      }),
    }

    const post: HostPost = async (_path, body) => {
      const b = body as { op: string; jobId?: string; error?: string; turnId?: string; kind?: HostJob["kind"] }
      if (b.op === "claim") return { job: jobs.shift() ?? null }
      if (b.op === "queue") {
        queued.push({ turnId: b.turnId!, kind: b.kind! })
        jobs.push({ _id: `auto-${queued.length}`, adventureId, turnId: b.turnId!, kind: b.kind!, userId: "host" })
        return { jobId: `auto-${queued.length}` }
      }
      if (b.op === "finish") {
        finished.push({ jobId: b.jobId!, error: b.error })
        if (b.jobId === "auto-1") stop = true
      }
      return { ok: true }
    }

    const loopPromise = hostLoop({
      adventureId,
      post,
      store,
      packs,
      llm: model,
      emit: () => {},
      wakes: (listener) => {
        wakeWorker = listener
        return () => {
          wakeWorker = null
        }
      },
      stopped: () => stop,
      wait: async () => {
        waitCount++
        if (waitCount === 1) {
          // While parked idle waiting on the guest, hand the guest's seat to AI and wake the worker (as hostQueue does).
          const hero = store.current().characters.find((c) => c.type === "pc" && c.id === pc.id)!
          Object.assign(hero, { userId: "host", controlledBy: "ai" })
          store.save()
          wakeWorker?.()
        } else {
          stop = true
        }
      },
    })

    await loopPromise
    assert.deepEqual(queued, [{ turnId: turn._id, kind: "continue" }])
    assert.equal(finished.length, 1)
    assert.equal(finished[0].error, undefined)
    // AI acted for the handed-off seat and advanced the turn.
    assert.notEqual(store.current()._id, turn._id)
  } finally {
    cleanup()
  }
})

test("when a human reclaims an AI seat mid-turn during a continue job, the GM stops before playing AI for that hero", async () => {
  const { store, turn, pc, adventureId, cleanup } = await hosted()
  try {
    turn.mode = "combat"
    const pcs = turn.characters.filter((c) => c.type === "pc")
    const hostHero = pcs.find((c) => c.id !== pc.id)!
    const firstAi = pcs.find((c) => c.id !== pc.id && c.id !== hostHero.id)!
    // Initiative order: hostHero (25, complete human) -> firstAi (20, AI pending) -> pc (15, AI pending).
    Object.assign(hostHero, { userId: "host", controlledBy: undefined, initiative: 25, isComplete: true, hasReplied: true })
    Object.assign(firstAi, { userId: "host", controlledBy: "ai", initiative: 20, isComplete: false, hasReplied: false })
    Object.assign(pc, { userId: "host", controlledBy: "ai", initiative: 15, isComplete: false, hasReplied: false })
    store.save()

    let firstAiRan = false
    let pcAiPrompted = false
    const model: Llm = {
      generateText: async () => ({ text: `${firstAi.name} holds position.` }),
      generateObject: async ({ schema, prompt }) => {
        if (prompt.includes("You are the PLAYER (not the GM)") && prompt.includes(`Name: ${pc.name}`)) {
          pcAiPrompted = true
        }
        if (!firstAiRan && prompt.includes(`Name: ${firstAi.name}`)) {
          firstAiRan = true
          // While firstAi's turn is resolving, the returning guest reclaims `pc`!
          const livePc = store.current().characters.find((c) => c.type === "pc" && c.id === pc.id)!
          if (livePc.type === "pc") {
            livePc.userId = "guest"
            delete livePc.controlledBy
          }
          store.save()
        }
        return {
          object: firstFit(
            schema,
            { met: false },
            { check: "none" },
            { beats: [{ kind: "action", who: firstAi.id, text: `${firstAi.name} raises a hand to signal the party.` }] }
          ),
        }
      },
    }

    const { finished, queued } = await drain(store, [job({ adventureId, turnId: turn._id, kind: "continue", userId: "host" }, "cont-1")], model)
    assert.equal(finished[0].error, undefined)
    assert.equal(firstAiRan, true, "first AI companion should complete its turn")
    assert.equal(pcAiPrompted, false, "reclaimed seat must not run an AI turn")
    assert.deepEqual(queued, [], "no follow-up continue should be queued while reclaimed human hero is up")
    const afterPc = store.current().characters.find((c) => c.type === "pc" && c.id === pc.id)!
    assert.equal(afterPc.type === "pc" ? afterPc.userId : undefined, "guest")
    assert.equal(afterPc.type === "pc" ? afterPc.controlledBy : undefined, undefined)
    assert.equal(afterPc.isComplete, false)
    assert.equal(selfRunning(store.current().characters, { mode: "combat" }), null)
  } finally {
    cleanup()
  }
})

test("after a seat returns to human and later passes back to AI on the same turn, follow triggers again cleanly", async () => {
  const { store, turn, pc, adventureId, cleanup } = await hosted()
  try {
    turn.mode = "combat"
    // Initially `pc` is AI (failed continue once, latching followedKey).
    pc.userId = "host"
    pc.controlledBy = "ai"
    store.save()

    const queued: { turnId: string; kind: string }[] = []
    let wakeWorker: (() => void) | null = null
    let releaseWait: (() => void) | null = null
    let step = 0
    let stop = false

    const post: HostPost = async (_path, body) => {
      const b = body as { op: string; turnId?: string; kind?: HostJob["kind"] }
      if (b.op === "claim") return { job: null }
      if (b.op === "queue") {
        queued.push({ turnId: b.turnId!, kind: b.kind! })
        if (queued.length === 2) stop = true
        return { jobId: `auto-${queued.length}` }
      }
      return { ok: true }
    }

    await hostLoop({
      adventureId,
      post,
      store,
      packs,
      llm: failLlm,
      emit: () => {},
      wakes: (listener) => {
        wakeWorker = listener
        return () => {
          wakeWorker = null
        }
      },
      stopped: () => stop,
      wait: async () => {
        step++
        if (step === 1) {
          // 1) Human reclaims seat -> external wake runs follow(), sees human up, clears followedKey.
          const live = store.current().characters.find((c) => c.type === "pc" && c.id === pc.id)!
          if (live.type === "pc") {
            live.userId = "guest"
            delete live.controlledBy
          }
          store.save()
          wakeWorker?.()
        } else if (step === 2) {
          // 2) Seat passes back to AI on the same turn -> external wake runs follow(), queues continue again!
          const live = store.current().characters.find((c) => c.type === "pc" && c.id === pc.id)!
          if (live.type === "pc") {
            live.userId = "host"
            live.controlledBy = "ai"
          }
          store.save()
          wakeWorker?.()
        } else {
          stop = true
        }
        void releaseWait
      },
    })

    assert.equal(queued.length, 2, "follow must queue again after seat cycled AI -> human -> AI on the same turn")
  } finally {
    cleanup()
  }
})

test("mid-exploration drop-in hero joins parallel exploration cleanly without breaking existing turn locks or lanes", async () => {
  const { store, turn, adventureId, cleanup } = await parallelGame()
  try {
    // Drop-in guest "c" joins mid-exploration with a ready hero placed safely beside the party.
    const existingHero = turn.characters.find((c) => c.id === "thalbern")!
    const newcomerSheet = {
      ...(existingHero as unknown as Parameters<typeof buildMidGameJoinCharacter>[0]["sheet"]),
      id: "lyra-dropin",
      name: "Lyra",
    }
    const dropIn = buildMidGameJoinCharacter({
      sheet: newcomerSheet,
      userId: "c",
      encounterLevel: 1,
      turn: { mode: "exploration", characters: turn.characters },
      rollD20Fn: () => 12,
    })
    turn.characters = insertMidGameCharacter(turn.characters, dropIn, false)
    store.state!.adventure.playerIds = [...store.state!.adventure.playerIds, "c"]
    store.save()

    // Existing guest "a" (Branka -> Dmitri) and drop-in guest "c" (Lyra -> Sister Mira) run beats side by side!
    const llm = parallelModel({})
    const jobs = [
      reply(turn._id, adventureId, "a", "a", "branka-stoneveil", "I ask Dmitri about the road.", { id: "dmitri", kind: "npc", label: "Dmitri" }),
      reply(turn._id, adventureId, "c", "c", "lyra-dropin", "I ask Sister Mira about the spring.", { id: "mira", kind: "npc", label: "Sister Mira" }),
    ]
    const { finished } = await runParallel(store, jobs, llm)
    assert.deepEqual(
      finished.map((f) => [f.jobId, f.error]),
      [
        ["a", undefined],
        ["c", undefined],
      ]
    )
    assert.equal(store.current().characters.find((c) => c.id === "branka-stoneveil")!.isComplete, true)
    assert.equal(store.current().characters.find((c) => c.id === "lyra-dropin")!.isComplete, true)
    // Milos (still pending) was untouched.
    assert.equal(store.current().characters.find((c) => c.id === "milos-radan")!.isComplete, false)
  } finally {
    cleanup()
  }
})

test("mid-combat drop-in hero joins at the end of the current round and acts after higher-initiative combatants", async () => {
  const { store, turn, pc, adventureId, cleanup } = await hosted()
  try {
    turn.mode = "combat"
    // Guest `pc` is currently up at initiative 20; all others complete.
    const newcomerSheet = {
      ...(pc as unknown as Parameters<typeof buildMidGameJoinCharacter>[0]["sheet"]),
      id: "lyra-combat-join",
      name: "Lyra",
    }
    const dropIn = buildMidGameJoinCharacter({
      sheet: newcomerSheet,
      userId: "newcomer",
      encounterLevel: 1,
      turn: { mode: "combat", characters: turn.characters },
      rollD20Fn: () => 20,
    })
    assert.ok(dropIn.initiative < pc.initiative, "mid-combat join must be placed at the end of the round")
    turn.characters = insertMidGameCharacter(turn.characters, dropIn, true)
    store.save()

    // Newcomer cannot preempt `pc` while `pc` is still up.
    const premature = await drain(
      store,
      [job({ adventureId, turnId: turn._id, kind: "skip", userId: "newcomer", characterId: "lyra-combat-join" }, "early")],
      failLlm
    )
    assert.equal(premature.finished[0].error, "It is another character's turn.")

    // Once `pc` finishes, newcomer acts at the end of the current round!
    const both = await drain(
      store,
      [
        job({ adventureId, turnId: turn._id, kind: "skip", userId: "guest", characterId: pc.id }, "pc-skip"),
        job({ adventureId, turnId: turn._id, kind: "skip", userId: "newcomer", characterId: "lyra-combat-join" }, "lyra-skip"),
      ],
      failLlm
    )
    assert.deepEqual(
      both.finished.map((f) => [f.jobId, f.error]),
      [
        ["pc-skip", undefined],
        ["lyra-skip", undefined],
      ]
    )
    assert.equal(store.current().characters.find((c) => c.id === "lyra-combat-join")!.isComplete, true)
  } finally {
    cleanup()
  }
})

test("claiming an AI-held seat mid-game immediately grants control without losing HP or turn state", async () => {
  const { store, turn, pc, adventureId, cleanup } = await hosted()
  try {
    turn.mode = "combat"
    // Seat starts AI-held with injured HP and position.
    Object.assign(pc, { userId: "host", controlledBy: "ai", hitPoints: 7, position: { x: 12, y: 8 }, isComplete: false, hasReplied: false })
    store.save()

    // Arriving guest claims the AI-held seat: control transfers, HP & position stay intact.
    if (pc.type === "pc") {
      pc.userId = "returning-guest"
      delete pc.controlledBy
    }
    store.save()

    const res = await drain(
      store,
      [job({ adventureId, turnId: turn._id, kind: "skip", userId: "returning-guest", characterId: pc.id }, "claimed-act")],
      failLlm
    )
    assert.equal(res.finished[0].error, undefined)
    const after = store.current().characters.find((c) => c.id === pc.id)!
    assert.equal(after.isComplete, true)
    assert.equal(after.hitPoints, 7)
    assert.deepEqual(after.position, { x: 12, y: 8 })
  } finally {
    cleanup()
  }
})

test("hostLoop seldom asks for work while the followed queue is quiet, and soon again once it is not", async () => {
  const { store, adventureId, cleanup } = await hosted()
  try {
    const pauses: number[] = []
    const states = [
      { live: true, quiet: true },
      { live: true, quiet: false },
      { live: false, quiet: false },
    ]
    await hostLoop({
      adventureId,
      post: async (_path, body) => ((body as { op: string }).op === "claim" ? { job: null } : { ok: true }),
      store,
      packs,
      llm: failLlm,
      emit: () => {},
      live: () => states[pauses.length]?.live ?? false,
      quiet: () => states[pauses.length]?.quiet ?? false,
      stopped: () => pauses.length >= states.length,
      wait: async (ms) => void pauses.push(ms),
    })
    assert.deepEqual(pauses, [600_000, 20_000, 1500])
  } finally {
    cleanup()
  }
})

test("a guest’s question runs in a separate session without a beat, public event, follow or save change", async () => {
  const { store, turn, pc, adventureId, cleanup } = await hosted()
  try {
    const before = structuredClone(store.state)
    const request = { question: "Could I bargain privately?", history: [] }
    const ask = job({ adventureId, turnId: turn._id, kind: "ask", userId: "guest", characterId: pc.id, text: JSON.stringify(request) })
    await assert.rejects(runQuestion({ ...ask, userId: "host" }, store, failLlm), /turn/)
    const answers: unknown[] = []
    const events: HostEvent[] = []
    let closed = false
    let claimed = false
    const post: HostPost = async (_, body) => {
      const command = body as { op: string }
      if (command.op === "claim") {
        claimed = true
        return { job: ask }
      }
      answers.push(body)
      return { ok: true }
    }
    await hostLoop({
      adventureId, post, store, packs, llm: failLlm,
      privateModel: () => ({
        llm: {
          generateText: failLlm.generateText,
          generateObject: async ({ prompt, schema }) => {
            assert.match(prompt, /bargain privately/)
            return { object: firstFit(schema, { advice: "You could offer to trade.", reference: "none", check: "persuasion" }) }
          },
        },
        close: () => { closed = true },
      }),
      emit: e => events.push(e),
      stopped: () => claimed,
      wait: async () => {},
    })
    assert.equal(closed, true)
    assert.equal(answers.length, 1)
    assert.match(JSON.stringify(answers), /You could offer to trade.*Persuasion/)
    assert.doesNotMatch(JSON.stringify(answers), /bargain privately/)
    assert.deepEqual(events, [])
    assert.deepEqual(store.state, before)

    const path = store.db.location()
    assert.ok(path)
    const bytes = readFileSync(path)
    const local = readSave(path)!
    const read = await askGM(failLlm, local.adventure, local.turns.find(t => t._id === turn._id)!, pc.id, { topic: "effects" })
    assert.match(read, /HP/)
    assert.deepEqual(readFileSync(path), bytes)
  } finally {
    cleanup()
  }
})
