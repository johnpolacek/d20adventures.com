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
import { type HostEvent, type HostJob, type HostPost, type HostWorkerPhase, hostLoop, remoteStore, selfRunning } from "./host"
import { LocalStore } from "./store"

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
  await game(store, packs, failLlm)({ kind: "start", provider: "claude" })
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
  const post: HostPost = async (path, body) => {
    const b = body as { op: string; jobId: string; error?: string; suggestions?: unknown; turnId: string; kind: HostJob["kind"] }
    assert.match(path, /^\/api\/desktop\/host\/[^/]+\/jobs$/)
    if (b.op === "claim") return { job: jobs.shift() ?? null }
    if (b.op === "queue") {
      queued.push({ turnId: b.turnId, kind: b.kind })
      if (follow) jobs.push({ _id: `auto-${queued.length}`, adventureId: store.state!.adventure._id, turnId: b.turnId, kind: b.kind, userId: "host" })
      return { jobId: `auto-${queued.length}` }
    }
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
