import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { isJudged } from "@d20/gm-core/services/scene-judge-service"
import { type JudgedAnswers, needsBoat, sceneConditionRefs, type SceneRecord, wayTaken } from "@d20/gm-core/story/judged"
import { encounterFloor } from "./floor"
import { commandSchema, game, offersIn, type Packs, transitionsOf } from "./game"
import { judgeSays } from "./judged-way"
import { LocalStore } from "./store"

// The judged encounters as they are built and played (plans/judged-encounters.md). The compiler checks the words. Only
// the set can say whether there is a boat to be aboard, and a scene that asks that with none would play unjudged.

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
console.log = console.warn = console.error = () => {}
const judged = Object.values(packs).flatMap((pack) => Object.values(pack.artifacts.encounters).filter((encounter) => encounter.judge))

test("every judged encounter is played on a floor that can answer what it asks", async () => {
  for (const encounter of judged) {
    const floor = await encounterFloor(encounter.id)
    assert.ok(isJudged(encounter, floor), `${encounter.id} asks who is aboard, and its set has no boat`)
    if (needsBoat(encounter.judge!)) assert.ok(floor?.water?.length, `${encounter.id} has a boat and no water`)
  }
})

test("Covert Cargo's eight scenes with a choice to judge are judged, and no other adventure is", () => {
  assert.deepEqual(
    judged.map((encounter) => `${encounter.adventureId}/${encounter.id}`).sort(),
    ["battle-on-the-boat", "overboard", "the-crate", "the-disturbance", "the-escape", "the-fake", "the-shipment", "the-transaction"].map((id) => `covert-cargo/${id}`)
  )
})

const LYRA = "1749159962941"
const REINHARD = "npcs-1749163978757"
const SILAS = "npcs-1749181492795"
/** The way a scene takes on what is told here: who is aboard and out of the fight, the flags set, and the judge's answers. */
function wayOf(id: string, told: { aboard?: string[]; out?: string[]; charmed?: string[]; flags?: Record<string, boolean>; answers?: JudgedAnswers }) {
  const { aboard = [], out = [], charmed = [], flags = {}, answers = {} } = told
  const record: SceneRecord = {
    worldState: { flags },
    round: 1,
    out: (who) => out.includes(who),
    attacked: () => false,
    aboard: (who) => aboard.includes(who),
    inWater: () => false,
    has: (who, condition) => condition === "charmed" && charmed.includes(who),
  }
  return wayTaken(judged.find((encounter) => encounter.id === id)!.judge!.ways, record, answers, true).way
}

test("on the drifting tug, a man left behind is as beaten as one who is down", () => {
  const fight = (told: Parameters<typeof wayOf>[1]) => wayOf("battle-on-the-boat", told)
  const adrift = { "cargo.adrift": true }
  assert.equal(fight({ aboard: ["heroes", LYRA], out: [SILAS], flags: adrift }), "the-crate")
  assert.equal(fight({ aboard: ["heroes", LYRA], flags: adrift }), "the-crate")
  assert.equal(fight({ aboard: ["heroes", LYRA, REINHARD], out: [SILAS], flags: adrift }), undefined, "he is still fighting")
  assert.equal(fight({ aboard: ["heroes", LYRA], out: [SILAS] }), undefined, "still moored, so he can come back aboard")
  assert.equal(fight({ aboard: [], out: [SILAS], flags: adrift }), undefined, "nobody holds the boat")
  assert.equal(fight({ aboard: ["heroes"], out: [SILAS, REINHARD] }), "the-crate")
})

test("once Silas refuses and no hero is aboard, the tug leaves without them", () => {
  const refused = { answers: { silasDecides: "refuse" } }
  assert.equal(wayOf("the-fake", refused), "the-escape")
  assert.equal(wayOf("the-fake", { ...refused, aboard: ["heroes", LYRA] }), "battle-on-the-boat")
  assert.equal(wayOf("the-fake", { ...refused, aboard: ["heroes", LYRA], charmed: [SILAS] }), undefined, "he spares her, and she has not left")
  assert.equal(wayOf("the-fake", { ...refused, charmed: [SILAS] }), "the-escape")
})

test("the men turn on Lyra once Aelar is gone, by the record or by the story", () => {
  const AELAR = "npcs-1749184389465"
  assert.equal(wayOf("the-transaction", { aboard: ["heroes", LYRA] }), undefined, "he is still on the trail")
  assert.equal(wayOf("the-transaction", { aboard: ["heroes", LYRA], out: [AELAR] }), "battle-on-the-boat")
  assert.equal(wayOf("the-transaction", { aboard: ["heroes", LYRA], answers: { aelarGone: "yes" } }), "battle-on-the-boat")
  assert.equal(wayOf("the-transaction", { answers: { aelarGone: "yes" } }), undefined, "she is not aboard to turn on")
})

test("nothing a judged encounter waits on is out of reach", () => {
  for (const { id, judge } of judged) {
    const { sets = [], ways } = judge!
    const asked = new Set(judge!.questions.map((question) => question.id))
    for (const { when } of [...ways, ...sets]) for (const ref of sceneConditionRefs(when).judged) assert.ok(asked.has(ref.id), `${id} waits on ${ref.id}`)
  }
})

test("a player clicks the way the others chose, and the party sets out with nobody asked about that hero", async () => {
  const POPPEN = "1749307435667"
  const dir = mkdtempSync(join(tmpdir(), "d20-offer-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  const asked: string[] = []
  // Tells whatever it is asked to, and leaves by the way the game picked.
  const teller: Llm = {
    generateText: async () => ({ text: "", usage: undefined }) as never,
    generateObject: async ({ schema, prompt }) => {
      const beats = [{ kind: "narration", text: "They set out." }]
      for (const reply of [{ beats }, { check: "none", difficulty: "very-easy" }, { nextEncounterId: "return-to-the-city", beats, adventurePatch: {} }, {}]) {
        const parsed = schema.safeParse(reply)
        if (parsed.success) return { object: parsed.data }
      }
      throw new Error(`No reply for: ${prompt.slice(0, 200)}`)
    },
  }
  const answering = judgeSays({}, teller)
  const llm: Llm = { ...answering, generateObject: (request) => (asked.push(request.prompt), answering.generateObject(request)) }
  const play = (command: object) => game(store, packs, llm, { dropIn: true })(commandSchema.parse(command))
  try {
    await play({ kind: "start", provider: "claude", adventure: "covert-cargo", party: [LYRA, POPPEN, "thalbern"].map((id) => ({ id, ai: false })), dropIn: { encounter: "the-crate" } })
    assert.deepEqual(offersIn(store.state, packs), {}, "nobody has chosen yet")
    const turn = store.current()
    turn.judged = { [`wayOn_${LYRA}`]: "road", wayOn_thalbern: "road" }
    for (const c of turn.characters) if (c.id !== POPPEN) Object.assign(c, { hasReplied: true, isComplete: true })
    store.save()
    const offer = offersIn(store.state, packs)
    assert.deepEqual(Object.keys(offer), [POPPEN])
    const [{ answer, text, way }] = offer[POPPEN].options
    assert.deepEqual([answer, way], ["road", "Take the road to Kordavos"])
    const reply = { kind: "reply", turnId: turn._id, characterId: POPPEN, text }
    await assert.rejects(play({ ...reply, pick: { question: "wayOn", answer: "river" } }), /no longer offered/)
    await play({ ...reply, pick: { question: "wayOn", answer } })
    assert.deepEqual(store.current().story.find((beat) => beat.kind === "reply"), { kind: "reply", by: { step: "reply", character: POPPEN }, character: POPPEN, text, pick: { question: "wayOn", answer: "road" } })
    assert.deepEqual(offersIn(store.state, packs), {}, "all three agree")
    for (let n = 0; n < 4 && store.current().encounterId === "the-crate"; n++) await play({ kind: "continue", turnId: store.current()._id })
    assert.equal(store.current().encounterId, "return-to-the-city")
    assert.ok(asked.some((prompt) => prompt.includes(`- wayOn_${LYRA}:`)))
    assert.ok(!asked.some((prompt) => prompt.includes(`- wayOn_${POPPEN}:`)))
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

// What the reader may make of the same words, as Haiku and then GPT-6 Luna did in play.
for (const [read, move] of Object.entries({ "going to the deck": { moveTo: "foredeck" }, "going to the gangway": { moveTo: "pier" }, "going nowhere": {}, "holding still": { staysPut: true } }))
  test(`a hero read as ${read}, whose feet run out on the bank, is told there and never aboard`, async () => {
    const POPPEN = "1749307435667"
    const dir = mkdtempSync(join(tmpdir(), "d20-short-"))
    const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
    // Haiku's telling in play: he sneaks for the deck from the treeline, and the words put him on it.
    const deed = { kind: "action", actor: POPPEN, pace: "sneak", text: "Poppen creeps down to the gangway and onto the deck, quiet as he can." }
    const teller: Llm = {
      generateText: async () => ({ text: "", usage: undefined }) as never,
      generateObject: async ({ schema, prompt }) => {
        for (const reply of [{ check: "none", difficulty: "very-easy", ...move, fight: true }, { beats: [deed], ends: "foredeck" }, { actionSummary: "Waits.", beats: [{ kind: "narration", text: "He waits." }], actionType: "pass" }, {}]) {
          const parsed = schema.safeParse(reply)
          if (parsed.success) return { object: parsed.data }
        }
        throw new Error(`No reply for: ${prompt.slice(0, 200)}`)
      },
    }
    const play = (command: object) => game(store, packs, judgeSays({}, teller), { dropIn: true })(commandSchema.parse(command))
    try {
      await play({ kind: "start", provider: "claude", adventure: "covert-cargo", party: [LYRA, POPPEN, "thalbern"].map((id) => ({ id, ai: false })), dropIn: { encounter: "battle-on-the-boat" } })
      const turn = store.current()
      const poppen = turn.characters.find((c) => c.id === POPPEN)!
      // By the bushes at the treeline, 31 feet from the foredeck as a bird flies, and well over his 30 by the gangway.
      Object.assign(poppen, { position: { x: -16.4, y: 14.1 }, movementUsed: 0, hasReplied: false, isComplete: false })
      for (const c of turn.characters) if (c.id !== POPPEN) Object.assign(c, { hasReplied: true, isComplete: true })
      store.save()
      await play({ kind: "reply", turnId: turn._id, characterId: POPPEN, text: "I creep down to the gangway and onto the deck, quiet as I can." })
      const told = store.current().story.filter((beat) => beat.kind === "action" && beat.actor === POPPEN)
      assert.deepEqual(told.map((beat) => "text" in beat && beat.text), ["Poppen Quickfoot gets as far as the riverbank, still 27 feet from the tug's foredeck."])
      const stands = store.current().characters.find((c) => c.id === POPPEN)!.position!
      assert.ok(Math.hypot(stands.x + 6.84, stands.y - 30.1) < 1, "and the record has him there")
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

for (const [answer, next] of [[undefined, "the-crate"], ["road", "return-to-the-city"]] as const)
  test(`the game master is asked beside the judge as a round ends, and what it wrote is ${answer ? "thrown away when the scene is over" : "kept when the scene goes on"}`, async () => {
    const dir = mkdtempSync(join(tmpdir(), "d20-ahead-"))
    const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
    const rounds: string[] = []
    let asked = () => {}
    const underWay = new Promise<void>((resolve) => (asked = resolve))
    const teller: Llm = {
      generateText: async () => ({ text: "", usage: undefined }) as never,
      generateObject: async ({ schema, prompt }) => {
        const goesOn = prompt.includes("This scene goes on in 'the-crate'")
        const reply = { nextEncounterId: goesOn ? "the-crate" : "return-to-the-city", beats: [{ kind: "narration", text: goesOn ? "The tug drifts on." : "They set out." }], adventurePatch: {} }
        if (prompt.includes("Where the Story Goes, which the game has settled")) {
          rounds.push(goesOn ? "goes on" : "leaves")
          asked()
        }
        const parsed = schema.safeParse(reply)
        return { object: parsed.success ? parsed.data : schema.parse({}) }
      },
    }
    const judge = judgeSays(answer ? { wayOn: answer } : {}, teller)
    // The judge answers only once the game master is under way, so a round that asked them in turn would never end.
    const llm: Llm = { ...judge, generateObject: async (request) => (request.prompt.startsWith("You are the judge") && (await underWay), judge.generateObject(request)) }
    const play = (command: object) => game(store, packs, llm, { dropIn: true })(commandSchema.parse(command))
    try {
      await play({ kind: "start", provider: "claude", adventure: "covert-cargo", party: [LYRA, "1749307435667", "thalbern"].map((id) => ({ id, ai: false })), dropIn: { encounter: "the-crate" } })
      const turn = store.current()
      turn.story.push({ kind: "narration", by: { step: "npc" }, text: "The heroes talk it over." })
      for (const c of turn.characters) Object.assign(c, { hasReplied: true, isComplete: true })
      store.save()
      await play({ kind: "continue", turnId: turn._id })
      assert.equal(store.current().encounterId, next)
      assert.deepEqual(rounds, answer ? ["goes on", "leaves"] : ["goes on"])
      assert.equal(JSON.stringify(store.state).includes("The tug drifts on."), !answer)
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
