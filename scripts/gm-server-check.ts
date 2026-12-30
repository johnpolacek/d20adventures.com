import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import vm from "node:vm"
import { ConvexError } from "convex/values"
import { transformSync } from "esbuild"
import { z } from "zod"
import { adventurePatchValidator } from "../convex/lib/adventureTransitions"
import { knowledgeValidator } from "../convex/story"
import { assertPlayerCharacterControl } from "../packages/gm-core/src/access"
import { canActInTurn } from "../packages/gm-core/src/sheet/encounter-mode"
import { applySlotEvent, slotOf } from "../packages/gm-core/src/sheet/turn-slot"
import { askGM } from "../packages/gm-core/src/services/ask-gm"
import { composeSystemPrompt } from "../lib/ai/style"
import { runSiteContinue, trackServerLlmErrors } from "../lib/gm-server/site-continue"
import * as sponsorQueue from "../lib/sponsors/queue"
import { sanitizeUserVisibleProse } from "../lib/utils/narrative-utils"
import { COMBAT_DEMO_PLAN_ID, COMBAT_DEMO_SETTING_ID } from "../lib/wiki-adventures/local-runtime"
import { loadAdventurePlanForRuntime } from "../lib/wiki-adventures/plan-view"

// Execute the actual server adapters with only transport/auth/time stubbed.
// No Clerk session, model API, or live token ledger is touched by these checks.
function load(path: string, stubs: Record<string, unknown>, delays: number[], globals: Record<string, unknown> = {}) {
  const mod: { exports: any } = { exports: {} }
  const source = readFileSync(path, "utf8")
  vm.runInNewContext(
    transformSync(source, { loader: "ts", format: "cjs", target: "es2022" }).code,
    {
      module: mod,
      exports: mod.exports,
      Error,
      require: (name: string) => {
        assert.ok(Object.hasOwn(stubs, name), `Unexpected dependency: ${name}`)
        return stubs[name]
      },
      console: { log() {}, warn() {}, error() {} },
      setTimeout: (fn: () => void, ms: number) => {
        delays.push(ms)
        fn()
      },
      ...globals,
    },
    { filename: path, timeout: 1000 }
  )
  return mod.exports
}

// Starting a lobby: only someone at its table may, once, and the game itself says which adventure it plays.
async function startAdventureChecks() {
  let viewer: string | null = null
  let adventure: any
  const started: any[] = []
  const { startAdventure } = load(
    "app/_actions/start-adventure.ts",
    {
      "@clerk/nextjs/server": { auth: async () => ({ userId: viewer }) },
      "@d20/gm-core/story/turn": {},
      "next/navigation": { redirect: (to: string) => to },
      "next/server": {},
      "@/convex/_generated/api": { api: { adventure: { getAdventureById: "getAdventureById" } } },
      "@/lib/convex/server": { convex: { query: async () => adventure } },
      "@/lib/host/server": { seatHost: async (it: unknown) => it },
      "@/lib/s3-utils": {},
      "@/lib/services/turn-audio-service": {},
      "@/lib/wiki-adventures/local-runtime": { isLocalWikiAdventure: () => true },
      "@/lib/wiki-adventures/plan-view": { loadAdventurePlanForRuntime: async () => ({ title: "Plan" }) },
      "@/lib/wiki-adventures/start": { startWikiAdventure: async (it: unknown) => started.push(it) },
    },
    []
  )
  const lobby = { _id: "a1", ownerId: "owner", settingId: "myr", planId: "demo", status: "waitingForPlayers", players: [{ userId: "guest", characterId: "pc" }] }
  const start = (as: string | null, game: unknown) => {
    viewer = as
    adventure = game
    // What a tampered browser might add is ignored.
    return startAdventure({ adventureId: "a1", settingId: "other", adventurePlanId: "other" })
  }
  await assert.rejects(start(null, lobby), /Unauthorized/)
  await assert.rejects(start("stranger", lobby), /players can start/)
  await assert.rejects(start("owner", null), /not found/)
  await assert.rejects(start("guest", { ...lobby, host: { userId: "owner" } }), /Only the host/)
  await assert.rejects(start("owner", { ...lobby, status: "active", currentTurnId: "t1" }), /already started/)
  await assert.rejects(start("owner", { ...lobby, currentTurnId: "t1" }), /already started/)
  await assert.rejects(start("owner", { ...lobby, status: "completed" }), /already started/)
  assert.equal(started.length, 0, "a refused start creates no turn")
  assert.equal(await start("owner", lobby), "/settings/myr/demo/a1")
  assert.equal(await start("guest", lobby), "/settings/myr/demo/a1")
  assert.equal(await start("owner", { ...lobby, host: { userId: "owner" } }), "/settings/myr/demo/a1")
  assert.equal(started.length, 3)
}

// Every way the browser can make a game on the site's GM first asks playsOnSite, or that the plan is the caller's own.
async function createAdventureChecks() {
  const stubs = (path: string) => Object.fromEntries([...readFileSync(path, "utf8").matchAll(/from "([^"]+)"/g)].map(([, name]) => [name, {}]))
  const actions = load("app/_actions/adventure.ts", stubs("app/_actions/adventure.ts"), [])
  assert.ok(!("createAdventureWithFirstTurn" in actions), "no action makes a game without asking where the adventure is played")

  const { createAdventure } = load(
    "app/_actions/create-adventure.ts",
    {
      ...stubs("app/_actions/create-adventure.ts"),
      "@clerk/nextjs/server": { auth: async () => ({ userId: "player" }) },
      "@/lib/wiki-adventures/local-runtime": { playsOnSite: () => false },
    },
    []
  )
  await assert.rejects(createAdventure({ settingId: "myr", adventurePlanId: "covert-cargo", characterChoices: [] }), /desktop app/)
}

// Skipping ends one hero's turn. A hosted game's is refused, as is a skip out of turn or over a roll still to make, and
// only the hero's own slot is written.
async function skipTurnChecks() {
  let host: { userId: string } | undefined = { userId: "host" }
  const merges: any[] = []
  const hero = { id: "pc", name: "Lyra", type: "pc", userId: "player", initiative: 5 }
  const goblin = { id: "goblin", name: "Goblin", type: "npc", initiative: 9, hasReplied: true, isComplete: true }
  let turn: any = { _id: "t1", adventureId: "a1", encounterId: "e1", mode: "combat", characters: [goblin, hero] }
  const convexStub = {
    "@/convex/_generated/api": { api: { adventure: { getTurnById: "turn", getAdventureById: "adventure" } } },
    "@/lib/convex/server": { convex: { query: async (name: string) => (name === "turn" ? turn : { _id: "a1", host }) } },
  }
  const { skipTurn } = load(
    "app/_actions/skip-turn.ts",
    {
      "@clerk/nextjs/server": { auth: async () => ({ userId: "player" }) },
      "@d20/gm-core/sheet/encounter-mode": { canActInTurn },
      "@d20/gm-core/sheet/turn-slot": { applySlotEvent, slotOf },
      "next/server": { after: () => undefined },
      "@/lib/adventure-access": { assertPlayerCharacterControl, assertAdventureAccessByTurn: async () => ({ adventure: { _id: "a1", host }, turn }) },
      "@/lib/gm-server/store": { serverStore: { mergeTurn: async (args: unknown) => void merges.push(args) } },
      "@/lib/host/guard": load("lib/host/guard.ts", convexStub, []),
      "@/lib/services/turn-audio-service": {},
    },
    []
  )
  const skip = () => skipTurn({ turnId: "t1", characterId: "pc" })
  await assert.rejects(skip(), /runs in the host's app/)
  host = undefined
  turn = { ...turn, characters: [{ ...goblin, hasReplied: false, isComplete: false }, hero] }
  await assert.rejects(skip(), /not this character's turn/, "the goblin goes first")
  turn = { ...turn, characters: [goblin, { ...hero, hasReplied: true, rollRequired: { type: "stealth" } }] }
  await assert.rejects(skip(), /already saved/)
  turn = { ...turn, characters: [goblin, { ...hero, hasReplied: true, isComplete: true }] }
  await assert.rejects(skip(), /not this character's turn/, "a turn already taken")
  assert.equal(merges.length, 0, "a refused skip writes nothing")

  turn = { ...turn, characters: [goblin, hero] }
  await skip()
  assert.equal(merges.length, 1)
  const [{ updatedAt: _, ...merge }] = merges
  assert.deepEqual(JSON.parse(JSON.stringify(merge)), {
    turnId: "t1",
    actor: "pc",
    patchCharacters: [{ id: "pc", character: { ...hero, hasReplied: true, isComplete: true }, was: hero }],
  })
}

// Gear, trade and steps take no model call, but they write to the turn beside the host's app, so a hosted game's are refused too.
async function hostedTurnChecks() {
  const path = "app/_actions/adventure.ts"
  let host: { userId: string } | undefined = { userId: "host" }
  const ran: string[] = []
  const parsed = { parse: (it: unknown) => it }
  const core = Object.fromEntries(["moveHero", "applyInventoryAction", "applyTradeAction"].map((name) => [name, async () => void ran.push(name)]))
  const convexStub = {
    "@/convex/_generated/api": { api: { adventure: { getTurnById: "turn", getAdventureById: "adventure" } } },
    "@/lib/convex/server": { convex: { query: async (name: string) => (name === "turn" ? { _id: "t1", adventureId: "a1" } : { _id: "a1", host }) } },
  }
  const actions = load(
    path,
    {
      ...Object.fromEntries([...readFileSync(path, "utf8").matchAll(/from "([^"]+)"/g)].map(([, name]) => [name, {}])),
      ...convexStub,
      "@d20/gm-core/sheet/inventory": { inventoryActionSchema: parsed },
      "@d20/gm-core/sheet/merchants": { tradeActionSchema: parsed },
      "@d20/gm-core/sheet/step": { stepCommandSchema: parsed },
      "@/lib/gm-server/core": { createServerCore: () => core },
      "@/lib/host/guard": load("lib/host/guard.ts", convexStub, []),
    },
    []
  )
  const names = ["stepHero", "applyInventoryAction", "applyTradeAction"]
  for (const name of names) await assert.rejects(actions[name]({ turnId: "t1", characterId: "pc" }), /runs in the host's app/, name)
  assert.deepEqual(ran, [], "a hosted game's turn is never written from the site")
  host = undefined
  for (const name of names) await actions[name]({ turnId: "t1", characterId: "pc" })
  assert.deepEqual(ran, ["moveHero", "applyInventoryAction", "applyTradeAction"])
}

// A trade the database refuses as out of date is answered as one to try again. Any other failure is still an error.
async function gearCommitChecks() {
  let failure: unknown
  const sent: any[] = []
  const { serverStore } = load(
    "lib/gm-server/store.ts",
    {
      "convex/values": { ConvexError },
      "@d20/gm-core/sheet/poisons": {},
      "@/convex/_generated/api": { api: { adventure: { commitGearAndPack: "commitGearAndPack" } } },
      "@/lib/convex/server": {
        convex: {
          mutation: async (name: string, args: unknown) => {
            assert.equal(name, "commitGearAndPack")
            sent.push(args)
            if (failure) throw failure
          },
        },
      },
      "@/lib/host/seats": {},
      "@/lib/s3-utils": {},
    },
    []
  )
  const gear = { adventureId: "a1", turnId: "t1", patchCharacters: [], partyPack: { copper: 1 }, expected: { partyPack: null } }
  assert.equal(await serverStore.commitGear(gear), true)
  assert.deepEqual(JSON.parse(JSON.stringify(sent[0])), gear)
  failure = new ConvexError({ code: "stale_gear_commit", message: "Stale" })
  assert.equal(await serverStore.commitGear(gear), false)
  failure = new Error("The database is down.")
  await assert.rejects(serverStore.commitGear(gear), /database is down/)
}

// A hosted party that goes on to an adventure of strangers keeps the names it knows, written as that adventure starts.
function continuationChecks() {
  assert.deepEqual((adventurePatchValidator.fields.knowledge as any)?.element, knowledgeValidator.element, "an adventure's start may write what its heroes know")
}

// A code approved in its last seconds is still there for the app's next poll.
async function deviceLinkChecks() {
  let now = 1_000_000
  let link: any
  const same = <T>(it: T) => it
  const { approveLink } = load(
    "convex/devices.ts",
    {
      "convex/values": { v: { id: same, string: same, optional: same, number: same } },
      "./_generated/server": { mutation: same, query: same },
      "./serverSecret": { requireServer: () => undefined },
    },
    [],
    { Date: { now: () => now } }
  )
  const db = {
    query: () => ({ withIndex: () => ({ first: async () => (link ? { ...link } : null) }) }),
    patch: async (_id: string, change: object) => void Object.assign(link, change),
  }
  const approve = async (expiresAt: number) => {
    link = { _id: "l1", userCode: "CODE", deviceName: "Mac", expiresAt }
    return (await approveLink.handler({ db }, { secret: "", userCode: "CODE", userId: "u1" })).status
  }
  assert.equal(await approve(now + 1), "approved")
  assert.ok(link.expiresAt >= now + 30_000, "the app has time to poll again")
  assert.equal(await approve(now + 600_000), "approved")
  assert.equal(link.expiresAt, now + 600_000, "a code with time left keeps it")
  assert.equal(await approve(now - 1), "expired")
  assert.equal(link.userId, undefined)
}

// A refund or dispute at Stripe ends the sponsorship and lets the next sponsor pay, from the webhook to the stored row.
async function sponsorRefundChecks() {
  const rows: any[] = []
  // Convex hands out copies, so a row read before a write keeps its old status.
  const copy = (row: any) => (row ? { ...row } : null)
  const db = {
    get: async (id: string) => copy(rows.find((row) => row._id === id)),
    patch: async (id: string, change: object) => void Object.assign(rows.find((row) => row._id === id), change),
    query: () => ({
      withIndex: (_name: string, where: (q: unknown) => unknown) => {
        let found = rows
        where({ eq: (field: string, value: unknown) => (found = rows.filter((row) => row[field] === value)) })
        return { unique: async () => copy(found[0]), collect: async () => found.map(copy) }
      },
    }),
  }
  const same = <T>(it: T) => it
  const sponsors = load(
    "convex/sponsors.ts",
    {
      "convex/values": { v: { id: same, string: same, optional: same, number: same, boolean: same } },
      "../lib/sponsors/math": {},
      "../lib/sponsors/queue": sponsorQueue,
      "./serverSecret": { serverMutation: same, serverQuery: same },
    },
    []
  )
  const api = { api: { sponsors: { markPaymentRefunded: "markPaymentRefunded", markRefunded: "markRefunded", adminList: "adminList" } } }
  const convex = { query: async () => rows, mutation: (name: string, args: unknown) => sponsors[name].handler({ db }, args) }
  const server = load(
    "lib/sponsors/server.ts",
    {
      ai: {},
      stripe: { default: class {} },
      zod: { z },
      "@/convex/_generated/api": api,
      "@/lib/ai/llm": {},
      "@/lib/convex/server": { convex },
      "@/lib/convex/server-secret": { serverSecret: () => "test-secret" },
    },
    []
  )
  let event: unknown
  const { POST } = load(
    "app/api/stripe/webhook/route.ts",
    { "@/lib/sponsors/server": { ...server, endRefundedSponsorship: server.endRefundedSponsorship, stripe: () => ({ webhooks: { constructEvent: () => event } }) } },
    [],
    { process: { env: { STRIPE_WEBHOOK_SECRET: "whsec_test" } }, Response }
  )
  const send = async (type: string, object: object) => {
    event = { id: "evt", type, data: { object } }
    const response = await POST(new Request("https://example.com", { method: "POST", body: "{}", headers: { "stripe-signature": "test" } }))
    assert.equal(response.status, 200, type)
  }
  const reset = () => {
    const row = (id: string, status: string, paidAt: number) => ({ _id: id, status, remainingUsd: 5, paidAt, createdAt: paidAt, stripePaymentIntentId: `pi_${id}` })
    rows.splice(0, rows.length, row("a", "active", 1), row("c", "queued", 3), row("b", "queued", 2))
  }
  const statuses = () => Object.fromEntries(rows.map((row) => [row._id, row.status]))
  const ended = { a: "refunded", b: "active", c: "queued" }
  const untouched = { a: "active", b: "queued", c: "queued" }

  reset()
  await send("charge.refunded", { object: "charge", refunded: false, payment_intent: "pi_a" })
  await send("charge.dispute.created", { object: "dispute", status: "warning_needs_response", payment_intent: "pi_a" })
  await send("charge.refunded", { object: "charge", refunded: true, payment_intent: "pi_someone_elses" })
  await send("charge.refunded", { object: "charge", refunded: true, payment_intent: null })
  assert.deepEqual(statuses(), untouched, "a part refund, a bank's question and another payment end no sponsorship")
  await send("charge.refunded", { object: "charge", refunded: true, payment_intent: "pi_a" })
  assert.deepEqual(statuses(), ended)
  assert.equal(rows[0].remainingUsd, 0)
  await send("charge.refunded", { object: "charge", refunded: true, payment_intent: "pi_a" })
  assert.deepEqual(statuses(), ended, "a repeated event changes nothing")

  reset()
  await send("charge.dispute.created", { object: "dispute", status: "needs_response", payment_intent: { id: "pi_a" } })
  assert.deepEqual(statuses(), ended)

  // The owner's refund, when Stripe had already given the money back.
  reset()
  let refusal = "charge_already_refunded"
  const { refundSponsor } = load(
    "app/_actions/admin/sponsors.ts",
    {
      "next/cache": { revalidatePath: () => undefined },
      "@/convex/_generated/api": api,
      "@/lib/auth-utils": { requireAdmin: async () => ({ isAdmin: true }) },
      "@/lib/convex/server": { convex },
      "@/lib/convex/server-secret": { serverSecret: () => "test-secret" },
      "@/lib/sponsors/math": {},
      "@/lib/sponsors/server": { stripe: () => ({ refunds: { create: async () => Promise.reject(Object.assign(new Error("Refused"), { code: refusal })) } }) },
    },
    []
  )
  refusal = "api_error"
  assert.equal((await refundSponsor("a")).error, "Refused")
  assert.deepEqual(statuses(), untouched, "a refund that failed ends nothing")
  refusal = "charge_already_refunded"
  assert.equal((await refundSponsor("a")).ok, true)
  assert.deepEqual(statuses(), ended)
}

async function main() {
  await startAdventureChecks()
  await createAdventureChecks()
  await skipTurnChecks()
  await hostedTurnChecks()
  await gearCommitChecks()
  continuationChecks()
  await deviceLinkChecks()
  await sponsorRefundChecks()
  const charges: any[] = [],
    requests: any[] = [],
    delays: number[] = []
  let chargeResult: any = { success: true }
  let responses: any[] = []
  let funded = true
  const billing = load(
    "lib/gm-server/billing.ts",
    {
      "@/app/_actions/tokens": {
        userHasTokens: async () => funded,
        decrementUserTokensAction: async (args: unknown) => {
          charges.push(args)
          return chargeResult
        },
      },
    },
    delays
  )
  // The real budget, over a stubbed ledger, in production mode so the limit applies.
  const ledger = { usd: 0, limit: 1, sponsorRemainingUsd: 0 },
    spends: number[] = []
  const budget = load(
    "lib/gm-server/budget.ts",
    {
      "@/convex/_generated/api": { api: { aiBudget: { day: "day", spend: "spend" } } },
      "@/lib/convex/server": {
        convex: {
          query: async () => ({ ...ledger }),
          mutation: async (_name: unknown, args: { usd: number }) => {
            spends.push(args.usd)
            ledger.usd += args.usd
          },
        },
      },
      "@/lib/convex/server-secret": { serverSecret: () => "test-secret" },
    },
    delays,
    { process: { env: { NODE_ENV: "production" } } }
  )
  const provider = async (args: unknown) => {
    requests.push(args)
    const response = responses.shift()
    assert.ok(response, "unexpected provider request")
    if (response instanceof Error) throw response
    return structuredClone(response)
  }
  const chargeUsage = billing.serverBilling.chargeUsage
  billing.serverBilling.chargeUsage = function (...args: unknown[]) {
    assert.equal(this, billing.serverBilling, "billing adapter lost its receiver")
    return chargeUsage(...args)
  }
  const llm = load(
    "lib/gm-server/llm.ts",
    {
      "@clerk/nextjs/server": { auth: async () => ({ userId: "test-user" }) },
      ai: { generateText: provider, streamText: provider, Output: { object: (opts: unknown) => opts } },
      "@/lib/utils/narrative-utils": { sanitizeUserVisibleProse },
      "../ai/llm": { currentModel: { modelId: "fixture-model" } },
      "../ai/style": { composeSystemPrompt },
      "./billing": billing,
      "./budget": budget,
    },
    delays
  )
  const adapter = llm.createServerLlm()
  const args = { prompt: "test", system: "extra rule", schema: z.object({ text: z.string(), characterId: z.string() }) }
  responses = [{ output: { text: "**Bold**", characterId: "literal-key" }, usage: { totalTokens: 17 } }]
  const result = await adapter.generateObject(args)
  assert.equal(result.object.text, sanitizeUserVisibleProse("**Bold**"))
  assert.equal(result.object.characterId, "literal-key")
  assert.equal(charges[0].tokensUsed, 17)
  assert.equal(requests[0].instructions, composeSystemPrompt("extra rule"))

  responses = [new Error("rate exceeded"), { text: "Recovered.", usage: { totalTokens: 9 } }]
  assert.equal((await adapter.generateText({ prompt: "retry" })).text, "Recovered.")
  assert.equal(delays.at(-1), 10000)
  assert.equal(charges.length, 2)

  responses = [new Error("temporary failure"), { output: { text: "Recovered.", characterId: "pc" }, usage: { totalTokens: 4 } }]
  await adapter.generateObject(args)
  assert.equal(delays.at(-1), 2000)
  assert.equal(charges.length, 3)

  const spendsBeforeCleaned = spends.length
  responses = [Object.assign(new Error("JSON parsing failed"), { text: '```json\n{"text":"Cleaned.","characterId":"pc"}\n```', usage: { totalTokens: 3 } })]
  assert.equal((await adapter.generateObject(args)).object.text, "Cleaned.")
  assert.equal(charges.length, 4)
  assert.equal(spends.length, spendsBeforeCleaned + 1, "cleaned JSON recovery must still record daily budget spend")

  // Cleaned JSON that violates the Zod schema must be rejected rather than returned unvalidated.
  responses = [
    Object.assign(new Error("JSON parsing failed"), { text: '```json\n{"text":123}\n```', usage: { totalTokens: 2 } }),
    Object.assign(new Error("JSON parsing failed"), { text: '```json\n{"text":456}\n```', usage: { totalTokens: 2 } }),
  ]
  const spendsBeforeUnread = spends.length
  await assert.rejects(adapter.generateObject(args))
  assert.equal(spends.length, spendsBeforeUnread + 2, "an answer that could not be read still counts toward the day")

  for (const code of ["INSUFFICIENT_TOKENS", "CHARGE_FAILED"]) {
    chargeResult = { success: false, errorCode: code }
    for (const method of ["generateText", "generateObject"]) {
      const count = requests.length
      responses = [{ text: "Charged output.", output: { text: "Charged output.", characterId: "pc" }, usage: { totalTokens: 5 } }]
      await assert.rejects(adapter[method](args), (error: any) => error.name === "TokenChargeError" && error.code === code)
      assert.equal(requests.length, count + 1, "billing failure must not trigger another model call")
    }
  }
  // A player with nothing left is refused before the site pays for an answer it would have to throw away.
  funded = false
  for (const method of ["generateText", "generateObject"]) {
    const asked = requests.length
    await assert.rejects(adapter[method](args), (error: any) => error.code === "INSUFFICIENT_TOKENS")
    assert.equal(requests.length, asked, "no model is asked")
  }
  funded = true
  const count = charges.length
  await billing.serverBilling.chargeUsage(0, "usage_generate_text", "empty")
  assert.equal(charges.length, count)

  assert.ok(spends.length > 0 && spends.every((usd) => usd > 0), "each paid call records its cost")
  ledger.usd = ledger.limit
  chargeResult = { success: true }
  for (const method of ["generateText", "generateObject"]) {
    const before = requests.length
    responses = [{ text: "Over budget.", output: { text: "Over budget.", characterId: "pc" }, usage: { totalTokens: 5 } }]
    await assert.rejects(adapter[method](args), (error: any) => error.name === "BudgetError")
    assert.equal(requests.length, before, "a spent budget refuses before the model is called")
  }
  // A demo sponsor with money left keeps the demo open past the owner's limit.
  ledger.sponsorRemainingUsd = 2
  responses = [{ text: "Sponsored.", output: { text: "Sponsored.", characterId: "pc" }, usage: { totalTokens: 5 } }]
  assert.equal((await adapter.generateText(args)).text, "Sponsored.")

  // Exercise the demo server action with the real read-only service and budget adapter.
  let viewer: string | null = null
  const adventure = { status: "active", currentTurnId: "turn", host: false }
  const turn = {
    _id: "turn",
    mode: "combat",
    characters: [{ id: "pc", userId: "test-user", type: "pc", hitPoints: 12, healthPercent: 100, initiative: 20 }],
    story: [{ kind: "narration", by: { step: "intro" }, text: "A rope hangs from the rail." }],
  }
  const { askSiteGM } = load(
    "app/_actions/site-play.ts",
    {
      "@clerk/nextjs/server": { auth: async () => ({ userId: viewer }) },
      "@d20/gm-core/services/ask-gm": { askGM },
      "@/lib/adventure-access": { assertPlayerCharacterControl, assertAdventureAccessByTurn: async () => ({ adventure, turn }) },
      "@/lib/gm-server/billing": billing,
      "@/lib/gm-server/llm": llm,
      "@d20/gm-core/sheet/encounter-mode": {},
      "@d20/gm-core/services/ai-pc-turn-service": {},
      "@d20/gm-core/story/turn": {},
      "@/apps/desktop/runtime/characters": {},
      "@/lib/gm-server/store": {},
      "@/lib/gm-server/content": { encounterFloor: async () => undefined },
      "@/lib/gm-server/core": {},
      "@/lib/gm-server/site-continue": {},
      "@/lib/wiki-adventures/local-runtime": { loadWikiAdventureRuntime: async () => undefined, loadPlayableWikiAdventureRuntime: async () => undefined },
    },
    delays
  )
  const beforeAsk = structuredClone(turn)
  const requestCount = requests.length
  const chargesBeforeAsk = charges.length
  const spendsBeforeAsk = spends.length
  const ask = () => askSiteGM("turn", "pc", { question: "Could I climb aboard?", history: [] })
  await assert.rejects(ask(), /Unauthorized/)
  viewer = "another-user"
  await assert.rejects(ask(), /not authorized/)
  viewer = "test-user"
  adventure.host = true
  await assert.rejects(ask(), /host/)
  adventure.host = false
  assert.match(await askSiteGM("turn", "pc", { topic: "effects" }), /12 HP/)
  assert.equal(requests.length, requestCount)
  responses = [{ output: { advice: "Try the rope.", reference: "none", check: "none" }, usage: { totalTokens: 8 } }]
  assert.equal(await ask(), "Try the rope.")
  assert.equal(charges.length, chargesBeforeAsk, "playing the demo takes none of the player's tokens")
  assert.equal(spends.length, spendsBeforeAsk + 1, "and counts toward the day's budget")
  responses = [new Error("private provider diagnostic")]
  await assert.rejects(ask(), { message: "The GM couldn’t answer this question." })
  assert.equal(requests.length, requestCount + 2)
  // The day's limit is told as itself, so the page can say the demo is full. Nothing of the question is in it.
  const day = { ...ledger }
  Object.assign(ledger, { usd: ledger.limit, sponsorRemainingUsd: 0 })
  await assert.rejects(ask(), (error: any) => error.name === "BudgetError")
  assert.equal(requests.length, requestCount + 2, "and no model is asked")
  Object.assign(ledger, day)
  assert.deepEqual(turn, beforeAsk)

  // DeepSeek V4.1 Flash pricing: uncached input + cached input + output.
  assert.equal(budget.costOf("deepseek/deepseek-v4.1-flash", { inputTokens: 1_000_000, outputTokens: 1_000_000 }), 0.73)
  assert.equal(
    budget.costOf("deepseek/deepseek-v4.1-flash", {
      inputTokens: 1_000_000,
      outputTokens: 0,
      inputTokenDetails: { cacheReadTokens: 1_000_000 },
    }),
    0.018
  )

  // Site decision model adapter: priced at $0.10/M input ($0 output), respects daily budget and charges tokens.
  assert.equal(budget.costOf("gemini-decision-1", { inputTokens: 1_000_000, outputTokens: 0, totalTokens: 1_000_000 }), 0.1)
  const deciderCalls: any[] = []
  const loadDecider = (apiKey?: string) =>
    load(
      "lib/gm-server/decider.ts",
      {
        "@clerk/nextjs/server": { auth: async () => ({ userId: "test-user" }) },
        "./billing": billing,
        "./budget": budget,
      },
      delays,
      {
        process: { env: apiKey ? { GOOGLE_GENERATIVE_AI_API_KEY: apiKey } : {} },
        AbortSignal: { timeout: () => undefined },
        fetch: async (url: string, init: any) => {
          deciderCalls.push({ url, init })
          return {
            ok: true,
            status: 200,
            json: async () => ({
              answers: { ok: { type: "noul", noul: 0.92, confidence: 0.92 } },
              usage: { total_input_tokens: 1000, total_output_tokens: 0 },
            }),
          }
        },
      }
    ).createServerDecider()
  assert.equal(loadDecider(undefined), undefined, "decider is disabled when no Google API key is present")
  const decider = loadDecider("test-key")
  const chargesBeforeDecider = charges.length
  const spendsBeforeDecider = spends.length
  const decided = await decider.decide({ input: "test", questions: { ok: { type: "noul", instructions: "ok?" } } })
  assert.equal(decided.answers.ok.noul, 0.92)
  assert.equal(deciderCalls.length, 1)
  assert.equal(charges.length, chargesBeforeDecider + 1)
  assert.equal(charges.at(-1).tokensUsed, 1000)
  assert.equal(spends.length, spendsBeforeDecider + 1)
  assert.equal(spends.at(-1), 0.0001)
  ledger.sponsorRemainingUsd = 0
  ledger.usd = ledger.limit
  await assert.rejects(
    () => decider.decide({ input: "test", questions: { ok: { type: "noul", instructions: "ok?" } } }),
    (error: any) => error.name === "BudgetError"
  )
  assert.equal(deciderCalls.length, 1, "decider refuses before fetch when daily budget is spent")

  // Site demo continue guard: failed NPC turns must surface the error immediately instead of looping 8x or resolving silently.
  const baseAdventure = { currentTurnId: "t4", settingId: "realm-of-myr", planId: "the-midnight-summons" }
  function makeStuckTurn() {
    return {
      _id: "t4",
      mode: "exploration" as const,
      story: [{ by: { step: "reply" as const, character: "thalbern" }, kind: "action" as const, text: "Thalbern watches." }] as {
        by: { step: "reply" | "npc"; character: string }
        kind: "action"
        text: string
      }[],
      characters: [
        { id: "thalbern", name: "Thalbern", type: "pc" as const, hasReplied: true, isComplete: true, initiative: 25 },
        { id: "wollandora", name: "Wollandora", type: "npc" as const, hasReplied: false, isComplete: false, initiative: 1 },
      ],
    }
  }

  // 1. Captured inference failure (e.g. BudgetError / LLM error swallowed by processNpcTurnsAfterCurrent) throws on the first attempt.
  {
    const budgetErr = Object.assign(new Error("Daily limit reached"), { name: "BudgetError" })
    let trackedErr: unknown
    const trackedLlm = trackServerLlmErrors(
      {
        generateText: async () => {
          throw budgetErr
        },
        generateObject: async () => {
          throw budgetErr
        },
      },
      (err) => {
        trackedErr = err
      }
    )
    let npcCalls = 0
    let advances = 0
    const turn = makeStuckTurn()
    await assert.rejects(
      () =>
        runSiteContinue({
          turnId: "t4",
          load: async () => ({ adventure: baseAdventure, turn }),
          processNpcTurns: async () => {
            npcCalls++
            // Simulate processNpcTurnsAfterCurrent catching the LLM error and breaking cleanly.
            await trackedLlm.generateObject({ prompt: "x", schema: z.object({}) }).catch(() => undefined)
          },
          advance: async () => {
            advances++
          },
          getInferenceFailure: () => trackedErr,
          clearInferenceFailure: () => {
            trackedErr = undefined
          },
        }),
      (err: any) => err === budgetErr
    )
    assert.equal(npcCalls, 1, "failed NPC turn must not retry 8 more times in a loop")
    assert.equal(advances, 0, "failed NPC turn must not advance the round")
  }

  // 2. No-progress failure without an LLM error throws the fallback retry error immediately.
  {
    let npcCalls = 0
    const turn = makeStuckTurn()
    await assert.rejects(
      () =>
        runSiteContinue({
          turnId: "t4",
          load: async () => ({ adventure: baseAdventure, turn }),
          processNpcTurns: async () => {
            npcCalls++
          },
          advance: async () => {},
        }),
      /could not finish/i
    )
    assert.equal(npcCalls, 1)
  }

  // 3. Silent NPC turn that makes progress (completes without adding story beats) advances the round when done.
  {
    const turn = makeStuckTurn()
    let npcCalls = 0
    let advances = 0
    await runSiteContinue({
      turnId: "t4",
      load: async () => ({ adventure: baseAdventure, turn }),
      processNpcTurns: async () => {
        npcCalls++
        turn.characters[1] = { ...turn.characters[1], hasReplied: true, isComplete: true }
      },
      advance: async () => {
        advances++
      },
    })
    assert.equal(npcCalls, 1)
    assert.equal(advances, 1, "silent NPC completion with nobody left advances the round")
  }

  // 4. NPC turn that adds story beats returns without advancing so the player reads them first.
  {
    const turn = makeStuckTurn()
    let advances = 0
    await runSiteContinue({
      turnId: "t4",
      load: async () => ({ adventure: baseAdventure, turn }),
      processNpcTurns: async () => {
        turn.characters[1] = { ...turn.characters[1], hasReplied: true, isComplete: true }
        turn.story.push({ by: { step: "npc" as const, character: "wollandora" }, kind: "action" as const, text: "Wollandora waits." })
      },
      advance: async () => {
        advances++
      },
    })
    assert.equal(advances, 0, "turn with new narration stays on screen for reading")
  }

  // 5. NPC turn paused on an offered reaction returns cleanly without throwing.
  {
    const turn: any = makeStuckTurn()
    await runSiteContinue({
      turnId: "t4",
      load: async () => ({ adventure: baseAdventure, turn }),
      processNpcTurns: async () => {
        turn.reaction = { npc: "wollandora", status: "offered", expiresAt: Date.now() + 30_000 }
      },
      advance: async () => {
        throw new Error("should not advance while reaction is offered")
      },
    })
  }

  // 5b. An offer that has run out no longer holds the round, so a GM that fails to play it on says so.
  {
    const turn: any = { ...makeStuckTurn(), reaction: { npc: "wollandora", status: "offered", expiresAt: Date.now() - 1 } }
    const run = () => runSiteContinue({ turnId: "t4", load: async () => ({ adventure: baseAdventure, turn }), processNpcTurns: async () => {}, advance: async () => {} })
    await assert.rejects(run, /could not finish/i)
  }

  // 5c. Continue on a finished game, or on a round the game has left, asks no model and ends no round.
  for (const past of [{ status: "completed" }, { endedAt: 1 }, { currentTurnId: "t9" }]) {
    let calls = 0
    const count = async () => void calls++
    await runSiteContinue({ turnId: "t4", load: async () => ({ adventure: { ...baseAdventure, ...past }, turn: makeStuckTurn() }), processNpcTurns: count, advance: count })
    assert.equal(calls, 0, `${JSON.stringify(past)} plays nothing on`)
  }

  // 6. Combat turn waiting on a human-owned summon refuses on entry and pauses cleanly if reached mid-loop.
  {
    const summonTurn = {
      _id: "t5",
      mode: "combat" as const,
      story: [],
      characters: [
        { id: "hero", name: "Lyra", type: "pc" as const, hasReplied: true, isComplete: true, initiative: 18 },
        { id: "owl", name: "Owl", type: "npc" as const, master: { id: "hero", side: "party" as const, summoned: true as const }, hasReplied: false, isComplete: false, initiative: 12 },
      ],
    }
    await assert.rejects(
      () =>
        runSiteContinue({
          turnId: "t5",
          load: async () => ({ adventure: { ...baseAdventure, currentTurnId: "t5" }, turn: summonTurn }),
          processNpcTurns: async () => {},
          advance: async () => {},
        }),
      /familiar or summon/i
    )
    const midLoopTurn = {
      _id: "t5b",
      mode: "combat" as const,
      story: [],
      characters: [
        { id: "hero", name: "Lyra", type: "pc" as const, hasReplied: true, isComplete: true, initiative: 18 },
        { id: "goblin", name: "Goblin", type: "npc" as const, hasReplied: false, isComplete: false, initiative: 15 },
        { id: "owl", name: "Owl", type: "npc" as const, master: { id: "hero", side: "party" as const, summoned: true as const }, hasReplied: false, isComplete: false, initiative: 12 },
      ],
    }
    let npcCalls = 0
    await runSiteContinue({
      turnId: "t5b",
      load: async () => ({ adventure: { ...baseAdventure, currentTurnId: "t5b" }, turn: midLoopTurn }),
      processNpcTurns: async () => {
        npcCalls++
        midLoopTurn.characters[1] = { ...midLoopTurn.characters[1], hasReplied: true, isComplete: true }
      },
      advance: async () => {
        throw new Error("should not advance while a human-owned summon still acts")
      },
    })
    assert.equal(npcCalls, 1)
  }

  // Every attack reads the adventure's plan. The combat demo is off the public lists, so it was looked for in storage and
  // each blow was refused.
  const battle = await loadAdventurePlanForRuntime(COMBAT_DEMO_SETTING_ID, COMBAT_DEMO_PLAN_ID)
  assert.ok(JSON.stringify(battle.sections).includes("forge-span-skirmish"), "the combat demo's own plan loads for a hero's turn")

  console.log("GM server: style, sanitation, successful charges, retry delays, cleaned JSON, non-retried billing errors, the daily budget, sponsors, decider, site-continue and the combat demo's plan passed.")
}
main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
