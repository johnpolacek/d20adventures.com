import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { isHidden } from "@d20/gm-core/sheet/conditions"
import { adrift, driftOn } from "@d20/gm-core/sheet/drift"
import { SEARCH_ROLL } from "@d20/gm-core/sheet/hiding"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import { encounterFloor } from "./floor"
import { commandSchema, game, offersIn, type Packs, transitionsOf } from "./game"
import { judgeSays } from "./judged-way"
import { LocalStore } from "./store"

// Covert Cargo's stowaway (plans/judged-encounters-gaps.md, gap 5), played with a stand-in game master: a hero stays
// hidden aboard as the tug drifts off, Silas searches once, and whoever he does not find rides to Kordavos.

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
console.log = console.warn = console.error = () => {}
const LYRA = "1749159962941"
const POPPEN = "1749307435667"
const REINHARD = "npcs-1749163978757"
const SILAS = "npcs-1749181492795"
const FIGHT = "battle-on-the-boat"
const hidden = (dc: number) => [{ id: "invisible", dc }]
const words = (beats: readonly StoryBeat[]) => beats.map((beat) => ("text" in beat ? beat.text : "")).join("\n")

type Table = Awaited<ReturnType<typeof table>>
/** The fight with the line cut and the mist closed, and the heroes at the places named. `answers` may change as it goes. */
async function table(stand: Record<string, { at: string; hides?: number }>, flags: Record<string, boolean> = {}) {
  const dir = mkdtempSync(join(tmpdir(), "d20-stowaway-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  const prompts: string[] = []
  const answers: Record<string, string> = {}
  // Whom the end of a round tells giving up.
  const yields: string[] = []
  // How a hero's next words are told, and where the story leaves them.
  const told: { beats?: object[]; ends?: string; pick?: object } = {}
  const teller: Llm = {
    generateText: async () => ({ text: "", usage: undefined }) as never,
    generateObject: async ({ schema, prompt }) => {
      const to = /the story goes on to '([\w-]+)'/.exec(prompt)?.[1] ?? store.current().encounterId
      const beats = [{ kind: "narration", text: "The water slides by." }]
      if (told.beats && /A player has written what their hero does/.test(prompt)) return { object: schema.parse({ beats: told.beats, ends: told.ends }) }
      for (const reply of [{ actionSummary: "Waits.", beats, actionType: "pass" }, { actionSummary: "Looks about.", beats, actionType: "search" }, { nextEncounterId: to, beats, adventurePatch: {}, yields }, { check: "none", difficulty: "very-easy", ...told.pick }, { beats, effects: [] }, {}]) {
        const parsed = schema.safeParse(reply)
        if (parsed.success) return { object: parsed.data }
      }
      throw new Error(`No reply for: ${prompt.slice(0, 200)}`)
    },
  }
  const llm = (): Llm => {
    const judge = judgeSays(answers, teller)
    return { ...judge, generateObject: (request) => (prompts.push(request.prompt), judge.generateObject(request)) }
  }
  const play = (command: object) => game(store, packs, llm(), { dropIn: true })(commandSchema.parse(command))
  await play({ kind: "start", provider: "claude", adventure: "covert-cargo", party: [LYRA, POPPEN, "thalbern"].map((id) => ({ id, ai: false })), dropIn: { encounter: FIGHT } })
  const turn = store.current()
  const berth = (await encounterFloor(FIGHT))!
  const rule = packs["covert-cargo"].artifacts.encounters[FIGHT].drift!
  turn.drift = driftOn(rule, berth.vessel!, driftOn(rule, berth.vessel!))
  const floor = adrift(berth, turn.drift)
  const place = (id: string) => ({ ...floor.places.find((entry) => entry.id === id)!.at })
  for (const c of turn.characters) {
    const spot = stand[c.id] ?? { at: c.id === SILAS ? "helm" : "cabinDoor" }
    Object.assign(c, { position: place(spot.at), ...(spot.hides ? { conditions: hidden(spot.hides) } : {}) })
  }
  store.state!.adventure.worldState = { ...store.state!.adventure.worldState, flags: { ...store.state!.adventure.worldState?.flags, "cargo.adrift": true, ...flags } } as never
  store.save()
  const who = (id: string) => store.current().characters.find((c) => c.id === id) as TurnCharacter
  return {
    store, prompts, answers, yields, told, play, who,
    flags: () => store.state!.adventure.worldState!.flags,
    /** Everyone has had their say, and the round plays out to the next. */
    async round() {
      const now = store.current()
      for (const c of now.characters) if (c.type === "pc") Object.assign(c, { hasReplied: true, isComplete: true })
      now.story.push({ kind: "narration", by: { step: "npc" }, text: "The moment passes." })
      store.save()
      for (let n = 0; n < 8 && store.current()._id === now._id; n++) await play({ kind: "continue", turnId: now._id })
      assert.notEqual(store.current()._id, now._id, "the round ends")
      return store.state!.turns.find((t) => t._id === now._id)!
    },
    close: () => (store.close(), rmSync(dir, { recursive: true, force: true })),
  }
}
async function at(stand: Parameters<typeof table>[0], run: (played: Table) => Promise<void>, flags?: Record<string, boolean>) {
  const played = await table(stand, flags)
  try {
    await run(played)
  } finally {
    played.close()
  }
}
const searches = (turn: { story: readonly StoryBeat[] }) => turn.story.flatMap((beat) => (beat.kind === "roll" && beat.check === SEARCH_ROLL ? [beat.character] : []))
// Hidden from the men, as neither man's way to them is measured then, which takes seconds over open water.
const ashore = { [LYRA]: { at: "bank", hides: 40 }, thalbern: { at: "trail", hides: 40 } }

test("Silas searches the drifting boat once, and the hero he does not find rides on as the others talk ashore", () =>
  at({ ...ashore, [POPPEN]: { at: "foredeck", hides: 40 } }, async ({ store, prompts, answers, round, who, flags, play }) => {
    const fight = await round()
    assert.deepEqual(searches(fight), [SILAS])
    assert.equal(store.current().encounterId, "overboard")
    assert.deepEqual([flags()["cargo.searched"], flags()["cargo.stowaway"]], [true, true])
    // Poppen is nowhere on the bank, and still hidden.
    assert.equal(who(POPPEN).position, undefined)
    assert.ok(isHidden(who(POPPEN)))
    assert.ok(who(LYRA).position && who("thalbern").position)
    const opening = store.current().story.find((beat) => beat.kind === "action" && beat.actor === POPPEN)
    assert.ok(opening?.kind === "action" && opening.private && opening.text.startsWith("Poppen keeps still"))
    assert.match(words(store.current().story), /Lyra is out of the river/)
    assert.doesNotMatch(words(store.current().story), /Lyra plunges/, "she went in rounds ago")
    // The one who tells the scene change is told he is aboard, and that nobody knows.
    assert.ok(prompts.some((prompt) => /Still hidden aboard as it goes: Poppen/.test(prompt)))
    // He plays the same rounds. What he does is his alone.
    prompts.length = 0
    await play({ kind: "reply", turnId: store.current()._id, characterId: POPPEN, text: "I lie still and listen." })
    const deeds = store.current().story.filter((beat) => beat.by.step === "reply" && beat.kind !== "reply" && beat.by.character === POPPEN)
    assert.ok(deeds.length && deeds.every((beat) => "private" in beat && beat.private), JSON.stringify(deeds))
    assert.ok(prompts.some((prompt) => /Gone with the tug/.test(prompt)), "the notes of the ride")
    // The others choose their road with nobody waiting on him, and he lands ahead of them, never found.
    prompts.length = 0
    Object.assign(answers, { wayOn: "road", foundSlip: "yes" })
    await round()
    assert.ok(!prompts.some((prompt) => prompt.includes(`- wayOn_${POPPEN}:`)), "he is not asked which road they take")
    assert.ok(prompts.some((prompt) => prompt.includes(`- offBoat_${POPPEN}:`)))
    assert.equal(store.current().encounterId, "return-to-the-city")
    assert.match(words(store.current().story), /Poppen slips over the rail and in among the stacked cargo.*a shed marked 14/)
    assert.deepEqual([flags()["cargo.stowaway"], flags()["cargo.tally"]], [false, true])
    assert.deepEqual([LYRA, "thalbern", POPPEN].map((id) => flags()[`left.${id}`]), ["road", "road", "boat"])
  }, { "cargo.lyraWet": true }))

test("a hero Silas finds is hidden no more, and the fight goes on", () =>
  at({ ...ashore, [POPPEN]: { at: "foredeck", hides: 1 } }, async ({ store, round, who, flags }) => {
    assert.deepEqual(searches(await round()), [SILAS])
    assert.equal(store.current().encounterId, FIGHT)
    assert.ok(!isHidden(who(POPPEN)))
    assert.ok(!flags()["cargo.searched"], "one who hides again is searched for again")
    Object.assign(who(POPPEN), { conditions: hidden(40) })
    assert.deepEqual(searches(await round()), [SILAS])
    assert.equal(store.current().encounterId, "overboard")
  }, { "cargo.lyraWet": true }))

test("with Silas out of the fight, Reinhard makes the search", () =>
  at({ ...ashore, [POPPEN]: { at: "foredeck", hides: 40 } }, async ({ store, round, who }) => {
    Object.assign(who(SILAS), { hitPoints: 0, healthPercent: 0, dead: true })
    store.save()
    assert.deepEqual(searches(await round()), [REINHARD])
    assert.equal(store.current().encounterId, "the-escape", "Lyra is dry on the bank")
  }))

const leftBehind = { [LYRA]: { at: "pier", hides: 40 }, thalbern: { at: "bank", hides: 40 }, [POPPEN]: { at: "reeds", hides: 40 }, [REINHARD]: { at: "pier" } }

test("Silas leaves Reinhard on the bank, and neither man surrenders, though a round is told as both giving up", () =>
  at(leftBehind, async ({ store, prompts, yields, round, who }) => {
    yields.push(SILAS, REINHARD)
    await round()
    assert.equal(store.current().encounterId, FIGHT, "he is still on his feet")
    assert.ok(prompts.some((prompt) => /\*\*Left behind\.\*\*/.test(prompt)))
    for (const [id, name] of [[SILAS, "Silas"], [REINHARD, "Reinhard"]]) {
      assert.equal(who(id).yielded, undefined, name)
      // Their own turns are told so, and so is whoever tells the end of the round.
      assert.ok(prompts.some((prompt) => prompt.includes(`${name} never surrenders, drops`)), name)
      assert.ok(prompts.some((prompt) => prompt.includes(`- ${name}: Never surrenders`)), name)
    }
  }))

test("once Reinhard is killed on the bank, or away into the trees, the story goes on", async () => {
  for (const end of [{ hitPoints: 0, healthPercent: 0, dead: true }, { fled: true }])
    await at(leftBehind, async ({ store, round, who }) => {
      Object.assign(who(REINHARD), end)
      await round()
      assert.equal(store.current().encounterId, "the-escape")
    })
})

test("nobody is made to search with a hero in plain sight aboard, and a man may still choose to", () =>
  at({ ...ashore, [POPPEN]: { at: "foredeck" } }, async ({ store, round, prompts }) => {
    assert.deepEqual(searches(await round()), [])
    assert.equal(store.current().encounterId, FIGHT)
    assert.ok(prompts.some((prompt) => /To look for them it gives its turn to searching/.test(prompt)))
  }))

test("a hero told running for the bank, and left on the drifting tug, is told still aboard", () =>
  at({ [LYRA]: { at: "bank" }, [POPPEN]: { at: "foredeck" }, thalbern: { at: "stern" } }, async ({ store, told, play }) => {
    const turn = store.current()
    // Nobody's turn comes before his.
    for (const c of turn.characters) if (c.id !== "thalbern") Object.assign(c, { hasReplied: true, isComplete: true })
    store.save()
    Object.assign(told, { beats: [{ kind: "action", who: "thalbern", text: "Thalbern runs for the bank, to follow along it after the tug." }], ends: "bank", pick: { moveTo: POPPEN, fight: true } })
    await play({ kind: "reply", turnId: turn._id, characterId: "thalbern", text: "I run along the bank after the tug." })
    const story = words(store.state!.turns.find((t) => t._id === turn._id)!.story)
    assert.match(story, /after the tug\.\nThalbern[^.\n]* is still aboard the tug\./)
  }))

test("a stowaway who goes over the side is back with the others", () =>
  at({ ...ashore, [POPPEN]: { at: "foredeck", hides: 40 } }, async ({ store, answers, round, who, flags }) => {
    await round()
    assert.equal(who(POPPEN).position, undefined)
    Object.assign(answers, { offBoat: "yes" })
    await round()
    assert.equal(store.current().encounterId, "overboard")
    const bank = (await encounterFloor("overboard"))!.places.find((entry) => entry.id === "bank")!.at
    const stands = who(POPPEN).position!
    assert.ok(Math.hypot(stands.x - bank.x, stands.y - bank.y) < 12, `at ${stands.x}, ${stands.y}`)
    assert.ok(!isHidden(who(POPPEN)))
    assert.equal(flags()["cargo.stowaway"], false)
    store.current().judged = { [`wayOn_${LYRA}`]: "road" }
    assert.ok(offersIn(store.state, packs)[POPPEN], "and is offered the way the others chose")
  }, { "cargo.lyraWet": true }))

test("a stowaway is offered no road ashore", () =>
  at({ ...ashore, [POPPEN]: { at: "foredeck", hides: 40 } }, async ({ store, round }) => {
    await round()
    store.current().judged = { [`wayOn_${LYRA}`]: "road" }
    assert.deepEqual(Object.keys(offersIn(store.state, packs)), ["thalbern"])
  }, { "cargo.lyraWet": true }))

test("with every hero hidden aboard, the story rides with them to the quay", () =>
  at({ [LYRA]: { at: "saloon", hides: 40 }, thalbern: { at: "stern", hides: 40 }, [POPPEN]: { at: "foredeck", hides: 40 } }, async ({ store, round, flags, prompts }) => {
    assert.deepEqual(searches(await round()), [SILAS])
    assert.equal(store.current().encounterId, FIGHT)
    assert.ok(flags()["cargo.searched"])
    prompts.length = 0
    assert.deepEqual(searches(await round()), [], "he looks once")
    assert.ok(prompts.some((prompt) => /The quiet ride/.test(prompt)))
    assert.ok(prompts.some((prompt) => /It does not look for them this turn/.test(prompt)))
    assert.ok(!prompts.some((prompt) => /gives its turn to searching/.test(prompt)))
    assert.equal(store.current().encounterId, FIGHT)
    await round()
    assert.equal(store.current().encounterId, "down-the-mordava")
    const told = words(store.current().story)
    assert.match(told, /waves the tug through the water gate without a look inside[^]*a shed marked 14/)
    assert.doesNotMatch(told, /follow the reed-lined|already made port|barge|slips over the rail/)
    for (const id of [LYRA, "thalbern", POPPEN]) assert.equal(flags()[`left.${id}`], "boat")
    assert.deepEqual([flags()["cargo.outcome"], flags()["crate.reachedKordavos"]], ["escaped", true])
  }))
