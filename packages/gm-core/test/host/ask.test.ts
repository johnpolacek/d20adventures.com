import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { Llm, TurnRecord } from "../../src/ports"
import { askGM } from "../../src/services/ask-gm"
import { beatOnItsWay, selectNextJob, type SchedulableJob } from "../../src/host/jobs"
import { filterJobsForViewer } from "../../src/host/private-view"

const game = { status: "active", currentTurnId: "t", knowledge: [{ fact: "HIDDEN plan" }] }
const snapshot = () => {
  const hero = JSON.parse(
    readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/the-midnight-summons/characters/thalbern.json", import.meta.url), "utf8")
  )
  return {
    _id: "t",
    adventureId: "game",
    encounterId: "ship",
    order: 2,
    mode: "combat",
    characters: [
      { ...hero, type: "pc", id: "hero", userId: "me", initiative: 20, hitPoints: 10, healthPercent: 100, movementUsed: 10 },
      { type: "pc", id: "other", userId: "friend", name: "HIDDEN sheet", initiative: 10, hitPoints: 10, healthPercent: 100 },
    ],
    story: [
      { kind: "narration", by: { step: "intro" }, text: "The deck is wet." },
      { kind: "line", by: { step: "npc" }, speaker: "other", private: true, text: "HIDDEN conversation" },
      { kind: "reply", character: "other", by: { step: "reply", character: "other" }, text: "HIDDEN reply" },
      { kind: "action", actor: "other", by: { step: "npc", for: "other" }, text: "HIDDEN elsewhere" },
      { kind: "line", by: { step: "npc" }, speaker: "captain", to: "hero", private: true, text: "Psst. Watch your step." },
    ],
  } as TurnRecord
}

const noModel = { generateObject: assert.fail, generateText: assert.fail } as Llm

test("quick answers read the current movement budget, action economy, conditions and spells without a roll or model", async () => {
  const turn = snapshot()
  Object.assign(turn.characters[0], {
    turnEffects: [{ id: "reacted" }],
    bonusActionUsed: true,
    tempHitPoints: 3,
    concentration: { spell: "detect-magic" },
    conditions: [{ id: "poisoned" }],
  })
  const before = structuredClone(turn)
  assert.match(await askGM(noModel, game, turn, "hero", { topic: "movement" }), /20 ft.*10 ft.*50 ft/)
  assert.match(await askGM(noModel, game, turn, "hero", { topic: "actions" }), /Bonus Action spent.*Reaction unavailable/)
  assert.match(await askGM(noModel, game, turn, "hero", { topic: "effects" }), /3 temporary HP.*Poisoned.*Detect Magic/)
  assert.deepEqual(turn, before)
  Object.assign(turn.characters[0], { conditions: [{ id: "restrained" }] })
  assert.match(await askGM(noModel, game, turn, "hero", { topic: "movement" }), /^You have 0 ft/)
})

test("advice gets only hero-visible context and follow-ups, the engine supplies the modifier", async () => {
  const turn = snapshot()
  Object.assign(turn.characters[0], { conditions: [{ id: "poisoned" }] })
  const before = structuredClone(turn)
  const llm: Llm = {
    generateText: assert.fail,
    async generateObject({ schema, prompt }) {
      assert.doesNotMatch(prompt, /HIDDEN/)
      assert.match(prompt, /deck is wet/)
      assert.match(prompt, /Watch your step/)
      assert.match(prompt, /behind the crate/)
      return { object: schema.parse({ advice: "Wait for the footsteps to fade.", reference: "movement", check: "stealth" }) as ReturnType<typeof schema.parse> }
    },
  }
  const answer = await askGM(
    llm,
    game,
    turn,
    "hero",
    { question: "What might I roll?", history: [{ question: "Hide?", answer: "Try behind the crate." }] },
    "me"
  )
  assert.match(answer, /Stealth.*\+5.*disadvantage/)
  assert.match(answer, /20 ft/)
  assert.deepEqual(turn, before)
})

test("a quiet round can recall only the same hero’s visible scene from the preceding round", async () => {
  const turn = snapshot()
  turn.story = []
  const last = { ...snapshot(), _id: "previous", order: 1 }
  const llm: Llm = {
    generateText: assert.fail,
    async generateObject({ schema, prompt }) {
      assert.doesNotMatch(prompt, /HIDDEN/)
      const advice =
        JSON.parse(prompt)
          .scene.map((beat: { text: string }) => beat.text)
          .join(" ") || "No context"
      return { object: schema.parse({ advice, reference: "none", check: "none" }) as ReturnType<typeof schema.parse> }
    },
  }
  const recall = (prior: TurnRecord) => askGM(llm, game, turn, "hero", { question: "What did I hear?", history: [] }, "me", async () => prior)
  assert.match(await recall(last), /Watch your step/)
  assert.equal(await recall({ ...last, encounterId: "other" }), "No context")
  assert.equal(await recall({ ...last, order: 0 }), "No context")
  last.characters[0].userId = "friend"
  assert.equal(await recall(last), "No context")
})

test("reject stale, unowned, automated, already committed and malformed questions before inference", async () => {
  const turn = snapshot()
  const ask = (request: unknown, user = "me") => askGM(noModel, game, turn, "hero", request, user)
  for (const invalid of [
    { question: " ", history: [] },
    { question: "x".repeat(601), history: [] },
    { topic: "movement", hero: {} },
    { question: "Why?", history: Array(5).fill({ question: "q", answer: "a" }) },
  ]) {
    await assert.rejects(ask(invalid), { name: "ZodError" })
  }
  const quick = { topic: "actions" }
  await assert.rejects(ask(quick, "friend"), /turn/)
  for (const change of [{ controlledBy: "ai" }, { hasReplied: true }, { rollRequired: {} }, { isComplete: true }]) {
    turn.characters[0] = Object.assign(snapshot().characters[0], change)
    await assert.rejects(ask(quick), /turn/)
  }
  turn.characters = snapshot().characters
  turn._id = "old"
  await assert.rejects(ask(quick), /turn/)
})

test("asking never consumes or locks a beat and no shared view receives the job, even an observer", () => {
  const question = { _id: "q", kind: "ask", characterId: "hero", createdAt: 0, startedAt: 1, text: "secret", answer: "private" } as const
  const reply = { ...question, kind: "reply" } as const
  assert.equal(beatOnItsWay([question], reply), undefined)
  assert.equal(selectNextJob<SchedulableJob>([question], [reply], 2).next, reply)
  for (const observer of [true, false]) assert.deepEqual(filterJobsForViewer([question], { observer, userId: "me", mine: new Set(["hero"]) }), [])
})

test("askGM with spatial floor reports routed distances, open windows and Action tradeoffs while hiding unseen enemies and secret doors", async () => {
  const turn = snapshot()
  turn.characters[0] = Object.assign(turn.characters[0], { movementUsed: 0, position: { x: 0, y: 0 } })
  turn.characters.push(
    {
      type: "npc",
      id: "silas",
      name: "Silas",
      role: "enemy",
      initiative: 12,
      hitPoints: 18,
      healthPercent: 100,
      position: { x: 10, y: 0 },
    } as TurnRecord["characters"][number],
    {
      type: "npc",
      id: "assassin",
      name: "SECRET Assassin",
      role: "enemy",
      initiative: 15,
      hitPoints: 20,
      healthPercent: 100,
      position: { x: 6, y: 0 },
      conditions: [{ id: "invisible" }],
    } as TurnRecord["characters"][number]
  )
  const floor = {
    solids: [{ kind: "rect" as const, x: 5, y: 0, halfWidth: 1, halfDepth: 25, turn: 0 }],
    doors: [[{ x: 3, y: 26 }, { x: 7, y: 26 }] as [{ x: number; y: number }, { x: number; y: number }]],
    places: [],
    links: [
      {
        id: "cabin-window",
        label: "Open Cabin Window",
        kind: "window" as const,
        from: { x: 3, y: 0 },
        to: { x: 7, y: 0 },
        methods: ["climb" as const],
        cost: { kind: "all-movement" as const },
        state: "open" as const,
        cover: "half" as const,
      },
      {
        id: "secret-panel",
        label: "SECRET Smuggler Hatch",
        kind: "secret" as const,
        from: { x: 3, y: -5 },
        to: { x: 7, y: -5 },
        methods: ["crawl" as const],
        cost: { kind: "crawl" as const },
        state: "hidden" as const,
      },
    ],
  }
  const before = structuredClone(turn)
  const quick = await askGM(noModel, game, turn, "hero", { topic: "movement" }, "me", undefined, { floor })
  assert.match(quick, /Open Cabin Window/)
  assert.match(quick, /Silas/)
  assert.match(quick, /Action/i)
  assert.doesNotMatch(quick, /SECRET/)
  assert.doesNotMatch(quick, /Assassin/)
  assert.doesNotMatch(quick, /Smuggler Hatch/)

  const llm: Llm = {
    generateText: assert.fail,
    async generateObject({ schema, prompt }) {
      assert.match(prompt, /tacticalMovement/)
      assert.match(prompt, /Open Cabin Window/)
      assert.match(prompt, /Silas/)
      assert.doesNotMatch(prompt, /SECRET/)
      assert.doesNotMatch(prompt, /Assassin/)
      assert.doesNotMatch(prompt, /Smuggler Hatch/)
      return {
        object: schema.parse({
          advice: "You can climb through the open cabin window and still have your Action to strike Silas.",
          reference: "movement",
          check: "none",
        }) as ReturnType<typeof schema.parse>,
      }
    },
  }
  const reply = await askGM(
    llm,
    game,
    turn,
    "hero",
    { question: "Can I climb through the window and hit Silas this turn?", history: [] },
    "me",
    undefined,
    { floor }
  )
  assert.match(reply, /climb through the open cabin window/)
  assert.match(reply, /Open Cabin Window/)
  assert.doesNotMatch(reply, /SECRET/)
  assert.deepEqual(turn, before)
})
