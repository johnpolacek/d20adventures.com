import assert from "node:assert/strict"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { AdventureAccessError } from "@d20/gm-core/access"
import { hostedStandingOrders } from "@d20/gm-core/host/orders"
import { partyScene, type Scene } from "../src/scenes"
import { probeFigureCapabilities } from "./capabilities"
import { hostCommand, hostCommandSchema } from "./host-commands"

const clip = { kind: "hostVoiceClip" as const, adventureId: "adventure0001", key: "a".repeat(40), data: Buffer.from("RIFFxxxxWAVE").toString("base64"), token: "t" }
type Sent = { url: string; method?: string; body: unknown }
const site = (answer: (sent: Sent) => Response) => {
  const sent: Sent[] = []
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    const one = { url: String(url), method: init?.method, body: typeof init?.body === "string" ? JSON.parse(init.body) : init?.body }
    sent.push(one)
    return answer(one)
  }) as typeof fetch
  return { sent, fetchImpl }
}

test("the host journal returns earlier turns for the current seat without duplicating the live turn", async () => {
  const command = { kind: "hostJournal" as const, adventureId: "adv", token: "t" }
  const story = [
    { kind: "narration", by: { step: "opening" }, text: "The clock strikes." },
    { kind: "line", by: { step: "reply", character: "guest" }, speaker: "guest", private: true, text: "A secret." },
  ]
  for (const watching of [true, false]) {
    const players = watching ? [] : [{ userId: "host", characterId: "hero" }]
    const adventure = { _id: "adv", planId: "test", currentTurnId: "now", host: { userId: "host" }, players }
    const turns = [
      { _id: "past", order: 1, story, characters: [] },
      { _id: "now", order: 2, story: [], characters: [] },
    ]
    const { fetchImpl } = site(({ body }) => Response.json({ result: (body as { op: string }).op === "getTurns" ? turns : adventure }))
    const response = await hostCommand(command, "https://site.test", () => [], fetchImpl, { packs: async () => ({}) })
    assert.equal(response.error, undefined)
    assert.deepEqual(response.history?.map((turn) => turn._id), ["past"])
    assert.deepEqual(response.history?.[0].story, watching ? story : story.slice(0, 1))
  }
})

test("a narrator's clip goes to the bucket by the link the website signs", async () => {
  const { sent, fetchImpl } = site((s) => (s.method === "PUT" ? new Response(null) : Response.json({ link: "https://bucket.test/clip?signed" })))
  assert.deepEqual(await hostCommand(clip, "https://site.test", () => [], fetchImpl), {})
  assert.equal(sent.length, 2)
  assert.deepEqual(sent[0].body, { key: clip.key, size: 12 })
  assert.equal(sent[1].url, "https://bucket.test/clip?signed")
  assert.equal(Buffer.from(sent[1].body as Uint8Array).toString(), "RIFFxxxxWAVE")
})

test("the website carries the clip when it signs no link, or the bucket turns the clip away", async () => {
  const older = site((s) => ((s.body as { data?: string }).data ? Response.json({ ok: true }) : Response.json({ error: "That clip is not a WAV of a usable size." }, { status: 400 })))
  assert.deepEqual(await hostCommand(clip, "https://site.test", () => [], older.fetchImpl), {})
  assert.deepEqual(older.sent[1].body, { key: clip.key, data: clip.data })
  const refused = site((s) => (s.method === "PUT" ? new Response(null, { status: 403 }) : Response.json({ link: "https://bucket.test/clip" })))
  assert.deepEqual(await hostCommand(clip, "https://site.test", () => [], refused.fetchImpl), {})
  assert.deepEqual(refused.sent[2].body, { key: clip.key, data: clip.data })
})

test("hostAssignFigure assigns stock 3D figures, clears back to 2D, and uploads host-local GLBs via presigned PUTs", async () => {
  const data = mkdtempSync(join(tmpdir(), "d20-host-fig-"))
  try {
    // Stock assignment
    const stockCall = site((s) =>
      s.url.endsWith("/figures") ? Response.json({ ok: true }) : Response.json({ adventure: { _id: "adv1" }, turn: null, jobs: [], summary: {}, userId: "host1" })
    )
    const stockRes = await hostCommand(
      { kind: "hostAssignFigure", adventureId: "adv1", userId: "guest1", characterId: "characters/guest1/hero-1.json", mode: "stock", figureId: "branka", token: "t" },
      "https://site.test",
      () => [],
      stockCall.fetchImpl
    )
    assert.equal(stockRes.error, undefined)
    assert.deepEqual(stockCall.sent[0].body, { op: "stock", userId: "guest1", characterId: "characters/guest1/hero-1.json", figureId: "branka-hi3d" })

    // Clear back to 2D standee
    const clearCall = site((s) =>
      s.url.endsWith("/figures") ? Response.json({ ok: true }) : Response.json({ adventure: { _id: "adv1" }, turn: null, jobs: [], summary: {}, userId: "host1" })
    )
    const clearRes = await hostCommand(
      { kind: "hostAssignFigure", adventureId: "adv1", userId: "guest1", characterId: "characters/guest1/hero-1.json", mode: "clear", token: "t" },
      "https://site.test",
      () => [],
      clearCall.fetchImpl
    )
    assert.equal(clearRes.error, undefined)
    assert.deepEqual(clearCall.sent[0].body, { op: "clear", userId: "guest1", characterId: "characters/guest1/hero-1.json" })

    // Host-local custom figure discovery + direct S3 upload + local cache
    const figDir = join(data, "creator", "figures", "my-hero")
    mkdirSync(figDir, { recursive: true })
    writeFileSync(join(figDir, "lod0.glb"), Buffer.from("glTF-lod0-bytes"))
    writeFileSync(join(figDir, "lod1.glb"), Buffer.from("glTF-lod1-bytes"))
    writeFileSync(join(figDir, "figure.json"), JSON.stringify({ id: "my-hero", name: "Sir Bramble", height: 1.75, source: { generator: "Hi3D" } }))
    writeFileSync(join(figDir, "thumb.webp"), Buffer.from("RIFFxxxxWEBP"))

    const listed = await hostCommand({ kind: "hostLocalFigures" }, "https://site.test", () => [], fetch, { data })
    const mine = listed.localFigures?.find((f) => f.id === "my-hero")
    assert.ok(mine)
    assert.equal(mine.name, "Sir Bramble")
    assert.ok(mine.thumb?.startsWith("data:image/webp;base64,"))

    const localCall = site((s) => {
      if (s.method === "PUT") return new Response(null, { status: 200 })
      const body = s.body as { op?: string; hash?: string } | undefined
      if (s.url.endsWith("/figures") && body?.op === "links") {
        return Response.json({
          folder: `/hero-figures/guest1/hero-1/${body.hash}`,
          links: {
            "lod0.glb": "https://bucket.test/lod0",
            "lod1.glb": "https://bucket.test/lod1",
            "figure.json": "https://bucket.test/figure.json",
            "thumb.webp": "https://bucket.test/thumb.webp",
          },
        })
      }
      if (s.url.endsWith("/figures") && body?.op === "commit") return Response.json({ ok: true })
      return Response.json({ adventure: { _id: "adv1" }, turn: null, jobs: [], summary: {}, userId: "host1" })
    })
    const uploaded = await hostCommand(
      { kind: "hostAssignFigure", adventureId: "adv1", userId: "guest1", characterId: "characters/guest1/hero-1.json", mode: "local", localDir: figDir, token: "t" },
      "https://site.test",
      () => [],
      localCall.fetchImpl,
      { data }
    )
    assert.equal(uploaded.error, undefined)
    const puts = localCall.sent.filter((s) => s.method === "PUT")
    assert.equal(puts.length, 4)
    const commit = localCall.sent.find((s) => (s.body as { op?: string } | undefined)?.op === "commit")
    assert.ok(commit)
    const hash = (commit.body as { hash: string }).hash
    const cachedLod0 = join(data, "files", "hero-figures", "guest1", "hero-1", hash, "lod0.glb")
    assert.ok(existsSync(cachedLod0))
    assert.equal(readFileSync(cachedLod0, "utf8"), "glTF-lod0-bytes")
  } finally {
    rmSync(data, { recursive: true, force: true })
  }
})

test("partyScene attaches assigned 3D hero figures to created heroes and preserves height", () => {
  const base: Scene = {
    set: { title: "Square", marks: {} },
    staging: {
      cast: [
        { id: "wrenna", name: "Wrenna", role: "Elf", height: 1.76, at: [0, 0], art: { front: "/stage/a.webp" } },
      ],
    },
    location: "Square",
    where: "Square",
    party: ["wrenna"],
  }
  const built = partyScene(
    base,
    [{ id: "hero-abc123", name: "Bramble", type: "pc", race: "Dwarf", archetype: "Fighter", gender: "female" }],
    {},
    {},
    {
      "hero-abc123": {
        kind: "stock",
        folder: "/asset-library/characters/branka",
        label: "Branka",
        baseId: "branka",
        height: 1.38,
        hash: "branka",
      },
    }
  )
  const hero = built.staging.cast.find((c) => c.id === "hero-abc123")
  assert.ok(hero)
  assert.equal(hero.height, 1.38)
  assert.equal(hero.figure?.model, "/asset-library/characters/branka-hi3d/lod0.glb")
})

test("probeFigureCapabilities and hostQueueFigure report local tool readiness and queue background figure builds", async () => {
  const none = probeFigureCapabilities({ falKeyConfigured: false, findBlender: () => null, findPainter: () => null })
  assert.equal(none.stock, true)
  assert.equal(none.variant, false)
  assert.equal(none.sculpt, false)

  const blenderOnly = probeFigureCapabilities({ falKeyConfigured: false, findBlender: () => "/usr/bin/blender", findPainter: () => "codex" })
  assert.equal(blenderOnly.variant, true)
  assert.equal(blenderOnly.sculpt, false)
  assert.equal(blenderOnly.painter.provider, "codex")

  const full = probeFigureCapabilities({ falKeyConfigured: true, findBlender: () => "/usr/bin/blender", findPainter: () => "grok" })
  assert.equal(full.variant, true)
  assert.equal(full.sculpt, true)

  const queueCall = site((s) =>
    s.url.endsWith("/figures")
      ? Response.json({ ok: true, jobId: "job-fig-1" })
      : Response.json({ adventure: { _id: "adv1" }, turn: null, jobs: [], summary: {}, userId: "host1" })
  )
  const queued = await hostCommand(
    {
      kind: "hostQueueFigure",
      adventureId: "adv1",
      userId: "guest1",
      characterId: "characters/guest1/hero-1.json",
      mode: "sculpt",
      maker: "lowpoly",
      token: "t",
    },
    "https://site.test",
    () => [],
    queueCall.fetchImpl
  )
  assert.equal(queued.error, undefined)
  assert.equal(queued.jobId, "job-fig-1")
  assert.deepEqual(queueCall.sent[0].body, {
    op: "queue",
    userId: "guest1",
    characterId: "characters/guest1/hero-1.json",
    mode: "sculpt",
    maker: "lowpoly",
  })
})

// Standing orders in a hosted game: the host's app sends its own hero's through hostAct, a guest's browser sends
// theirs through the website, and both are checked by hostedStandingOrders before the website keeps them.
const table = {
  characters: [
    { id: "mira", name: "Mira", type: "pc", userId: "host-user", standingOrders: { shield: "always" } },
    { id: "tam", name: "Tam", type: "pc", userId: "guest-user" },
    { id: "brann", name: "Brann", type: "pc", userId: "host-user", controlledBy: "ai" },
    { id: "wolf", name: "Wolf", type: "npc" },
  ],
} as unknown as Parameters<typeof hostedStandingOrders>[1]

test("hostAct sends a party rename or clear without a GM job", async () => {
  for (const name of ["The Lantern Keepers", ""]) {
    const command = hostCommandSchema.parse({ kind: "hostAct", adventureId: "adventure0001", turnId: "turn0001", action: { kind: "nameParty", name }, token: "t" })
    const { sent, fetchImpl } = site((s) => Response.json(s.method === "POST" ? {} : { adventure: { partyName: name } }))
    const res = (await hostCommand(command, "https://site.test", () => [], fetchImpl)) as { jobId?: string; error?: string }
    assert.equal(res.error, undefined)
    assert.equal(res.jobId, undefined)
    assert.deepEqual(sent[0].body, { op: "queue", turnId: "turn0001", kind: "nameParty", name })
  }
})

test("hostAct carries the host's own standing orders to the website, and queues no job", async () => {
  const command = hostCommandSchema.parse({ kind: "hostAct", adventureId: "adventure0001", turnId: "turn0001", action: { kind: "orders", characterId: "mira", orders: { "opportunity-attack": "never" } }, token: "t" })
  const { sent, fetchImpl } = site((s) => (s.method === "POST" ? Response.json({}) : Response.json({ turn: null })))
  const res = (await hostCommand(command, "https://site.test", () => [], fetchImpl)) as { jobId?: string; error?: string }
  assert.equal(res.error, undefined)
  assert.equal(res.jobId, undefined)
  assert.ok(sent[0].url.endsWith("/api/desktop/host/adventure0001/jobs"))
  assert.deepEqual(sent[0].body, { op: "queue", turnId: "turn0001", kind: "orders", characterId: "mira", orders: { "opportunity-attack": "never" } })
})

test("hostAct refuses standing orders that are not an order for each reaction", () => {
  const act = (orders: unknown) => hostCommandSchema.safeParse({ kind: "hostAct", adventureId: "adventure0001", turnId: "turn0001", action: { kind: "orders", characterId: "mira", orders }, token: "t" }).success
  assert.equal(act({ shield: "always", "opportunity-attack": "when-it-matters", "uncanny-dodge": "never" }), true)
  assert.equal(act({}), true)
  assert.equal(act({ shield: "sometimes" }), false)
  assert.equal(act({ shield: true }), false)
  assert.equal(act("always"), false)
})

test("a host and a guest each set their own hero's standing orders in a hosted game", () => {
  const host = hostedStandingOrders("host-user", table, "mira", { "opportunity-attack": "never" })
  assert.deepEqual(host.was.standingOrders, { shield: "always" })
  assert.deepEqual(host.next.standingOrders, { "opportunity-attack": "never" })
  assert.equal(host.next.id, "mira")
  const guest = hostedStandingOrders("guest-user", table, "tam", { shield: "always" })
  assert.equal(guest.was.standingOrders, undefined)
  assert.deepEqual(guest.next.standingOrders, { shield: "always" })
  // The turn itself is not changed: the website commits `next` against `was`.
  assert.equal(table.characters[1].standingOrders, undefined)
})

test("standing orders are refused for a hero that is not the player's own", () => {
  const refused = (userId: string | null, characterId: string, status: number) =>
    assert.throws(
      () => hostedStandingOrders(userId, table, characterId, { shield: "always" }),
      (error: unknown) => error instanceof AdventureAccessError && error.status === status
    )
  refused("guest-user", "mira", 403) // another player's hero
  refused("host-user", "tam", 403) // the host has no say over a guest's hero
  refused("host-user", "brann", 403) // an AI companion follows its own
  refused("host-user", "wolf", 403) // an NPC
  refused("host-user", "nobody", 404)
  refused(null, "mira", 401)
  assert.throws(() => hostedStandingOrders("host-user", table, "mira", { shield: "sometimes" }))
})

// Hit Point Dice in a hosted game: the host's app sends its own hero's spend through hostAct, rolled on the website at
// once (lib/host/server.ts `applyHostedHitDice`), with no job for the GM.
test("hostAct carries the host's Hit Point Dice to the website, and queues no job", async () => {
  const command = hostCommandSchema.parse({ kind: "hostAct", adventureId: "adventure0001", turnId: "turn0001", action: { kind: "hitDice", characterId: "mira", count: 2 }, token: "t" })
  const { sent, fetchImpl } = site((s) => (s.method === "POST" ? Response.json({}) : Response.json({ turn: null })))
  const res = (await hostCommand(command, "https://site.test", () => [], fetchImpl)) as { jobId?: string; error?: string }
  assert.equal(res.error, undefined)
  assert.equal(res.jobId, undefined)
  assert.ok(sent[0].url.endsWith("/api/desktop/host/adventure0001/jobs"))
  assert.deepEqual(sent[0].body, { op: "queue", turnId: "turn0001", kind: "hitDice", characterId: "mira", count: 2 })
  // With no count the engine chooses, as for a scripted hero.
  const engine = hostCommandSchema.parse({ kind: "hostAct", adventureId: "adventure0001", turnId: "turn0001", action: { kind: "hitDice", characterId: "mira" }, token: "t" })
  assert.equal(engine.kind === "hostAct" && "count" in engine.action, false)
})

test("hostAct refuses a count of Hit Point Dice that is not a whole number from 0 to 20", () => {
  const act = (count: unknown) => hostCommandSchema.safeParse({ kind: "hostAct", adventureId: "adventure0001", turnId: "turn0001", action: { kind: "hitDice", characterId: "mira", count }, token: "t" }).success
  assert.equal(act(0), true)
  assert.equal(act(20), true)
  assert.equal(act(-1), false)
  assert.equal(act(21), false)
  assert.equal(act(1.5), false)
  assert.equal(act("2"), false)
})

test("hostAct carries the d20 set aside for Heroic Inspiration with a roll, and refuses one that is not a d20's", () => {
  const roll = (rerolled: unknown) => hostCommandSchema.safeParse({ kind: "hostAct", adventureId: "adventure0001", turnId: "turn0001", action: { kind: "roll", characterId: "mira", result: 16, rerolled }, token: "t" })
  const kept = roll(4)
  assert.equal(kept.success && kept.data.kind === "hostAct" && kept.data.action.kind === "roll" ? kept.data.action.rerolled : undefined, 4)
  assert.equal(roll(undefined).success, true)
  assert.equal(roll(0).success, false)
  assert.equal(roll(21).success, false)
})

test("hostReassignSeat and hostPassSeatToAi validate targets, post seat updates, and auto-queue continue when AI is now up", async () => {
  // Schema checks
  assert.equal(
    hostCommandSchema.safeParse({ kind: "hostReassignSeat", adventureId: "adv1", characterId: "characters/g1/branka.json", target: { kind: "ai" }, token: "t" }).success,
    true
  )
  assert.equal(
    hostCommandSchema.safeParse({ kind: "hostReassignSeat", adventureId: "adv1", characterId: "characters/g1/branka.json", target: { kind: "host" }, token: "t" }).success,
    true
  )
  assert.equal(
    hostCommandSchema.safeParse({ kind: "hostReassignSeat", adventureId: "adv1", characterId: "characters/g1/branka.json", target: { kind: "guest", userId: "g2" }, token: "t" }).success,
    true
  )
  assert.equal(
    hostCommandSchema.safeParse({ kind: "hostReassignSeat", adventureId: "adv1", characterId: "characters/g1/branka.json", target: { kind: "guest", userId: "" }, token: "t" }).success,
    false
  )

  const stateWithAiUp = {
    adventure: { _id: "adv1", spotlight: "open" },
    turn: {
      _id: "t1",
      mode: "combat",
      characters: [
        { id: "thalbern", name: "Thalbern", type: "pc", userId: "host1", initiative: 10, isComplete: true, hasReplied: true },
        { id: "branka", name: "Branka", type: "pc", userId: "host1", controlledBy: "ai", initiative: 20, isComplete: false, hasReplied: false },
      ],
      story: [],
    },
    jobs: [],
    summary: {},
    userId: "host1",
  }

  // Passing seat to AI when AI is now up queues a continue job automatically.
  const passCall = site((s) => {
    if (s.method === "POST" && s.url.endsWith("/adv1")) return Response.json({ reassigned: true })
    if (s.method === "POST" && s.url.endsWith("/adv1/jobs")) return Response.json({ jobId: "cont-1" })
    return Response.json(stateWithAiUp)
  })
  const passRes = await hostCommand(
    { kind: "hostPassSeatToAi", adventureId: "adv1", characterId: "characters/g1/branka.json", token: "t" },
    "https://site.test",
    () => [],
    passCall.fetchImpl
  )
  assert.equal(passRes.error, undefined)
  assert.deepEqual(passCall.sent[0].body, { action: "passSeatToAi", characterId: "characters/g1/branka.json" })
  assert.deepEqual(passCall.sent[2].body, { op: "queue", turnId: "t1", kind: "continue" })

  // Reassigning a seat to a human guest does NOT queue a continue job.
  const humanCall = site((s) => {
    if (s.method === "POST") return Response.json({ reassigned: true })
    return Response.json({
      ...stateWithAiUp,
      turn: {
        ...stateWithAiUp.turn,
        characters: [
          stateWithAiUp.turn.characters[0],
          { id: "branka", name: "Branka", type: "pc", userId: "g2", initiative: 20, isComplete: false, hasReplied: false },
        ],
      },
    })
  })
  const humanRes = await hostCommand(
    { kind: "hostReassignSeat", adventureId: "adv1", characterId: "characters/g1/branka.json", target: { kind: "guest", userId: "g2" }, token: "t" },
    "https://site.test",
    () => [],
    humanCall.fetchImpl
  )
  assert.equal(humanRes.error, undefined)
  assert.deepEqual(humanCall.sent[0].body, { action: "reassignSeat", characterId: "characters/g1/branka.json", target: { kind: "guest", userId: "g2" } })
  assert.equal(humanCall.sent.some((s) => s.url.endsWith("/jobs")), false)
})

test("hostAct carries conversation votes and clears to the website without queuing a GM job", async () => {
  const voteCmd = hostCommandSchema.parse({
    kind: "hostAct",
    adventureId: "adventure0001",
    turnId: "turn0001",
    action: { kind: "vote", speakerId: "tam", stance: "press", nudge: "Ask about the iron seal", suggestionIndex: 0, suggestionLabel: "Press Silas" },
    token: "t",
  })
  const { sent, fetchImpl } = site((s) => (s.method === "POST" ? Response.json({}) : Response.json({ turn: null })))
  const res = (await hostCommand(voteCmd, "https://site.test", () => [], fetchImpl)) as { jobId?: string; error?: string }
  assert.equal(res.error, undefined)
  assert.equal(res.jobId, undefined)
  assert.deepEqual(sent[0].body, {
    op: "queue",
    turnId: "turn0001",
    kind: "vote",
    speakerId: "tam",
    stance: "press",
    nudge: "Ask about the iron seal",
    suggestionIndex: 0,
    suggestionLabel: "Press Silas",
  })

  const clearCmd = hostCommandSchema.parse({
    kind: "hostAct",
    adventureId: "adventure0001",
    turnId: "turn0001",
    action: { kind: "clearVote", speakerId: "tam" },
    token: "t",
  })
  assert.equal(clearCmd.kind === "hostAct" && clearCmd.action.kind, "clearVote")

  // Invalid stance or overly long nudge rejected at schema boundary
  assert.equal(
    hostCommandSchema.safeParse({
      kind: "hostAct",
      adventureId: "adventure0001",
      turnId: "turn0001",
      action: { kind: "vote", speakerId: "tam", stance: "invalid" },
      token: "t",
    }).success,
    false
  )
  assert.equal(
    hostCommandSchema.safeParse({
      kind: "hostAct",
      adventureId: "adventure0001",
      turnId: "turn0001",
      action: { kind: "vote", speakerId: "tam", nudge: "x".repeat(81) },
      token: "t",
    }).success,
    false
  )
})
