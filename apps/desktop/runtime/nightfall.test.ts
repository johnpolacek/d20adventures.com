import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { isHidden } from "@d20/gm-core/sheet/conditions"
import type { FlagValue } from "@d20/gm-core/story/world-state"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import { encounterFloor } from "./floor"
import { commandSchema, game, type Packs, transitionsOf } from "./game"
import { judgeSays } from "./judged-way"
import { LocalStore } from "./store"

// Covert Cargo's night at the pier (plans/covert-cargo-ending.md), played with a stand-in game master: the heroes wait
// by the crate, rest if they choose to, and House Blackthorn's eight come down the trail for it after dark.

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
console.log = console.warn = console.error = () => {}
const LYRA = "1749159962941"
const POPPEN = "1749307435667"
const THALBERN = "thalbern"
const CRATE = "the-crate"
const NIGHT = "nightfall-at-the-pier"
const EMPTY = "the-empty-pier"
const words = (beats: readonly StoryBeat[]) => beats.map((beat) => ("text" in beat ? beat.text : "")).join("\n")

type Stand = Record<string, { at?: string; hides?: number; down?: boolean }>
async function table(encounter: string, { stand = {}, flags = {}, party = [LYRA, POPPEN, THALBERN] }: { stand?: Stand; flags?: Record<string, FlagValue>; party?: string[] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "d20-nightfall-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  const prompts: string[] = []
  const answers: Record<string, string> = {}
  const told: { pick?: object; beats?: object[] } = {}
  const teller: Llm = {
    generateText: async () => ({ text: "", usage: undefined }) as never,
    generateObject: async ({ schema, prompt }) => {
      const to = /the story goes on to '([\w-]+)'/.exec(prompt)?.[1] ?? store.current().encounterId
      const beats = told.beats ?? [{ kind: "narration", text: "The water slides by." }]
      for (const reply of [{ actionSummary: "Waits.", beats, actionType: "pass" }, { nextEncounterId: to, beats, adventurePatch: {} }, { check: "none", difficulty: "very-easy", ...told.pick }, { beats, effects: [] }, {}]) {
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
  await play({ kind: "start", provider: "claude", adventure: "covert-cargo", party: party.map((id) => ({ id, ai: false })), dropIn: { encounter } })
  const places = (await encounterFloor(encounter))!.places
  for (const c of store.current().characters) {
    const { at, hides, down } = stand[c.id] ?? {}
    if (at) c.position = { ...places.find((place) => place.id === at)!.at }
    if (hides) Object.assign(c, { conditions: [{ id: "invisible", dc: hides }] })
    if (down) Object.assign(c, { hitPoints: 0, healthPercent: 0 })
  }
  store.state!.adventure.worldState = { ...store.state!.adventure.worldState, flags: { ...store.state!.adventure.worldState?.flags, ...flags } } as never
  store.save()
  return {
    store, prompts, answers, told, play,
    where: () => store.current().encounterId,
    who: (id: string) => store.current().characters.find((c) => c.id === id) as TurnCharacter,
    men: () => store.current().characters.filter((c) => c.id.startsWith("pier-")) as TurnCharacter[],
    flags: () => store.state!.adventure.worldState!.flags,
    spot: (id: string) => places.find((place) => place.id === id)!.at,
    async round() {
      const now = store.current()
      for (const c of now.characters) if (c.type === "pc") Object.assign(c, { hasReplied: true, isComplete: true })
      now.story.push({ kind: "narration", by: { step: "npc" }, text: "The moment passes." })
      store.save()
      for (let n = 0; n < 12 && store.current()._id === now._id; n++) await play({ kind: "continue", turnId: now._id })
      assert.notEqual(store.current()._id, now._id, "the round ends")
      return store.state!.turns.find((turn) => turn._id === now._id)!
    },
    close: () => (store.close(), rmSync(dir, { recursive: true, force: true })),
  }
}
type Table = Awaited<ReturnType<typeof table>>
const at = async (encounter: string, setup: Parameters<typeof table>[1], run: (played: Table) => Promise<void>) => {
  const played = await table(encounter, setup)
  try {
    await run(played)
  } finally {
    played.close()
  }
}
const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

test("those who wait are told how long it is until dark, have a round to rest in, and wake to the lanterns", () =>
  at(CRATE, {}, async ({ answers, round, where, flags, told, play, store, who, men }) => {
    Object.assign(answers, { wayOn: "wait" })
    const before = who(LYRA)
    before.hitPoints = 1
    store.save()
    const settled = await round()
    assert.equal(where(), CRATE, "the day is theirs first")
    assert.match(words([...settled.story, ...store.current().story]), /hours yet until dark[^]*Long Rest/)
    assert.equal(flags()["cargo.waiting"], true)
    assert.equal(flags()["cargo.waited"], undefined)
    told.pick = { check: "long-rest" }
    await play({ kind: "reply", turnId: store.current()._id, characterId: LYRA, text: "We take a Long Rest under the trees, sleeping in shifts." })
    assert.ok(store.current().story.some((beat) => beat.kind === "feature" && beat.name === "Long Rest"), words(store.current().story))
    assert.ok(who(LYRA).hitPoints! > 1)
    told.pick = undefined
    await round()
    assert.equal(where(), NIGHT)
    assert.equal(flags()["cargo.waited"], true)
    const opening = words(store.current().story)
    assert.match(opening, /The day goes by, and nobody comes/)
    assert.doesNotMatch(opening, /wake|slept|asleep/)
    assert.equal(men().length, 8)
  }))

test("nobody is told asleep who did not rest, and a camp with nobody on watch wakes late", async () => {
  for (const unwatched of [false, true])
    await at(CRATE, { party: [LYRA] }, async ({ answers, round, where, store, flags }) => {
      Object.assign(answers, { wayOn: "wait" })
      await round()
      if (unwatched) Object.assign(answers, { unwatched: "yes" })
      await round()
      assert.equal(where(), NIGHT)
      assert.equal(flags()["cargo.unwatched"], unwatched || undefined)
      const opening = words(store.current().story)
      if (unwatched) assert.match(opening, /Voices wake the heroes/)
      else assert.doesNotMatch(opening, /wake|slept|asleep/)
    })
})

test("the first round is the heroes' own, and then the eight are at the pier, with no hidden hero found", () =>
  at(NIGHT, { stand: { [LYRA]: { at: "treeline", hides: 40 }, [THALBERN]: { at: "thicket", hides: 40 }, [POPPEN]: { at: "reeds", hides: 40 } } }, async ({ men, spot, round, store, who, where, flags }) => {
    for (const man of men()) assert.ok(distance(man.position!, spot("pierEnd")) > 30, `${man.name} starts up the trail`)
    await round()
    assert.equal(where(), NIGHT)
    assert.match(words(store.state!.turns.flatMap((turn) => turn.story)), /Eight people come out of the trees/)
    assert.equal(flags()["cargo.menAtPier"], true)
    assert.ok(distance(men().find((man) => man.id === "pier-sergeant")!.position!, spot("pierEnd")) < 6, "the sergeant leads them in")
    for (const man of men()) assert.ok(distance(man.position!, spot("bank")) < 32, `${man.name} at ${JSON.stringify(man.position)}`)
    for (const id of [LYRA, THALBERN, POPPEN]) assert.ok(isHidden(who(id)), id)
    const walked = men().map((man) => ({ ...man.position }))
    await round()
    assert.deepEqual(men().map((man) => ({ ...man.position })), walked, "they are walked in once")
  }))

const seen = { "cargo.menAtPier": true }
const ashore: Stand = { [LYRA]: { at: "treeline", hides: 40 }, [THALBERN]: { at: "thicket", hides: 40 }, [POPPEN]: { at: "reeds", hides: 40 } }

test("the tug leaves with the crate, and those ashore are left at an empty pier", () =>
  at(NIGHT, { stand: ashore, flags: { ...seen, "crate.custody": "left-at-pier" } }, async ({ answers, round, where, flags, store, men }) => {
    Object.assign(answers, { tugGone: "yes", heardWhere: "yes" })
    await round()
    assert.equal(where(), EMPTY)
    assert.equal(men().length, 0)
    assert.deepEqual([flags()["crate.reachedKordavos"], flags()["crate.custody"], flags()["cargo.menOverheard"], flags()["cargo.stowaway"]], [true, "blackthorn-tug", true, undefined])
    Object.assign(answers, { wayOn: "road" })
    await round()
    assert.equal(where(), "return-to-the-city")
    const ending = words(store.current().story)
    assert.match(ending, /The tug has hours on them/)
    assert.doesNotMatch(ending, /lanterns were still moving|tied to the hidden pier/)
  }))

test("a hero hidden aboard rides off with it, and with all of them aboard the story goes along", async () => {
  await at(NIGHT, { stand: { ...ashore, [POPPEN]: { at: "stern", hides: 40 } }, flags: seen }, async ({ answers, round, where, flags, who, store }) => {
    Object.assign(answers, { tugGone: "yes" })
    await round()
    assert.equal(where(), EMPTY)
    assert.equal(flags()["cargo.stowaway"], true)
    assert.equal(who(POPPEN).position, undefined)
    assert.ok(who(LYRA).position)
    Object.assign(answers, { wayOn: "river" })
    await round()
    assert.equal(where(), "down-the-mordava")
    assert.match(words(store.current().story), /a shed marked 14/)
  })
  const aboard = { [LYRA]: { at: "saloon", hides: 40 }, [THALBERN]: { at: "stern", hides: 40 }, [POPPEN]: { at: "crate", hides: 40 } }
  await at(NIGHT, { stand: aboard, flags: seen }, async ({ answers, round, where, flags, store }) => {
    Object.assign(answers, { tugGone: "yes" })
    await round()
    assert.equal(where(), "down-the-mordava")
    assert.equal(flags()["cargo.allAboard"], true)
    const ending = words(store.current().story)
    assert.match(ending, /a shed marked 14/)
    assert.doesNotMatch(ending, /The tug has hours on them|lanterns were still moving/)
  })
})

test("heroes beaten down wake at the empty pier, alive", () =>
  at(NIGHT, { stand: { [LYRA]: { down: true }, [THALBERN]: { down: true }, [POPPEN]: { down: true } }, flags: seen }, async ({ round, where, who, flags }) => {
    await round()
    assert.equal(where(), EMPTY)
    for (const id of [LYRA, THALBERN, POPPEN]) assert.ok(who(id).hitPoints! > 0 && !who(id).dead, id)
    assert.equal(flags()["crate.reachedKordavos"], true)
  }))

test("with the eight beaten the crate stays, and comes late to Kordavos", () =>
  at(NIGHT, { flags: { ...seen, "crate.custody": "left-at-pier" } }, async ({ men, store, answers, round, where, flags }) => {
    for (const man of men()) Object.assign(man, { hitPoints: 0, healthPercent: 0, dead: true })
    store.save()
    Object.assign(answers, { wayOn: "road" })
    await round()
    if (where() === NIGHT) await round()
    assert.equal(where(), "return-to-the-city")
    assert.equal(flags()["cargo.menBeaten"], true)
    assert.notEqual(flags()["crate.reachedKordavos"], true)
    assert.match(words(store.current().story), /Nobody came back for the eight/)
  }))

test("slipping away leaves them the crate, unless it is in the river", async () => {
  for (const sunk of [false, true])
    await at(NIGHT, { stand: ashore, flags: { ...seen, "crate.custody": sunk ? "hidden-sunk" : "hidden-ashore" } }, async ({ answers, round, where, flags, store }) => {
      Object.assign(answers, { wayOn: "road" })
      await round()
      assert.equal(where(), "return-to-the-city")
      assert.deepEqual([flags()["crate.reachedKordavos"] === true, flags()["crate.custody"]], sunk ? [false, "hidden-sunk"] : [true, "blackthorn-tug"])
      assert.match(words(store.current().story), /lanterns were still moving on the pier/)
    })
})

const pier = (custody: string, more: Record<string, FlagValue> = {}) => ({ flags: { ...more, "crate.custody": custody } })
const struck = (played: Table) =>
  played.store.current().story.push({ kind: "roll", by: { step: "roll", character: POPPEN }, character: POPPEN, name: "Poppen", check: "Dagger", natural: 3, modifier: 5, total: 8, dc: 12, success: false, attack: { target: "pier-thug" } } as never)

test("the game casts the tug off itself, after two quiet rounds at the pier, or three for a crate that was hidden", async () => {
  for (const [custody, rounds] of [["left-at-pier", 3], ["hidden-ashore", 4]] as const)
    await at(NIGHT, { stand: ashore, ...pier(custody) }, async ({ round, where, flags, men }) => {
      for (let n = 1; n < rounds; n++) {
        await round()
        assert.equal(where(), NIGHT, `${custody}, round ${n}`)
      }
      if (custody === "left-at-pier") assert.equal(flags()["cargo.menLoading"], true)
      await round()
      assert.equal(where(), EMPTY, custody)
      assert.equal(men().length, 0)
      assert.equal(flags()["crate.reachedKordavos"], true)
    })
})

test("a blow struck, a way found to hold it, or a crate in the river keeps the tug at the pier", async () => {
  await at(NIGHT, { stand: ashore, ...pier("left-at-pier") }, async (played) => {
    await played.round()
    await played.round()
    struck(played)
    await played.round()
    assert.equal(played.where(), NIGHT)
    assert.equal(played.store.current().mode, "combat")
  })
  await at(NIGHT, { stand: ashore, ...pier("left-at-pier") }, async ({ round, where, answers }) => {
    Object.assign(answers, { tugHeld: "yes" })
    for (let n = 0; n < 4; n++) await round()
    assert.equal(where(), NIGHT)
  })
  await at(NIGHT, { stand: ashore, ...pier("hidden-sunk") }, async ({ round, where }) => {
    for (let n = 0; n < 5; n++) await round()
    assert.equal(where(), NIGHT)
  })
})

test("with every hero hidden no fight begins, nobody is searched for, and the hands go to their work", () =>
  at(NIGHT, { stand: ashore, ...pier("left-at-pier") }, async ({ round, store, prompts, men, spot, flags }) => {
    await round()
    assert.equal(store.current().mode, "exploration")
    await round()
    assert.equal(store.current().mode, "exploration")
    const hauler = men().find((man) => man.id === "pier-hauler")!
    assert.ok(distance(hauler.position!, spot("saloon")) < 8, JSON.stringify(hauler.position))
    assert.equal(flags()["cargo.menRoused"], undefined)
    assert.ok(!prompts.some((prompt) => /gives its turn to searching/.test(prompt)))
  }))

test("the game master leaves the arrival to the game", () =>
  at(NIGHT, { stand: ashore, ...pier("left-at-pier") }, async ({ round, prompts }) => {
    await round()
    assert.ok(prompts.some((prompt) => /the game tells the players this, word for word: "Eight people come out/.test(prompt)))
  }))

test("the heroes open the night where they chose to be, unless the eight come in there", () =>
  at(CRATE, { stand: { [LYRA]: { at: "treeline" }, [POPPEN]: { at: "thicket" }, [THALBERN]: { at: "trail" } } }, async ({ answers, round, where, who, spot, men, store }) => {
    Object.assign(answers, { wayOn: "wait" })
    await round()
    const stood = Object.fromEntries([LYRA, POPPEN].map((id) => [id, { ...who(id).position! }]))
    await round()
    assert.equal(where(), NIGHT)
    for (const id of [LYRA, POPPEN]) assert.deepEqual({ ...who(id).position }, stood[id], id)
    for (const man of men()) assert.ok(distance(who(THALBERN).position!, man.position!) > 20, `${man.name} on top of Thalbern`)
    assert.ok(distance(who(THALBERN).position!, spot("trail")) > 20)
    assert.ok(store.current().story.length)
  }))

test("a trap laid by day is met by those who come, who then know that somebody is here", async () => {
  await at(CRATE, {}, async ({ answers, round, flags }) => {
    Object.assign(answers, { wayOn: "wait", trapLaid: "yes" })
    await round()
    await round()
    assert.equal(flags()["cargo.trapLaid"], true)
  })
  await at(NIGHT, { stand: ashore, ...pier("left-at-pier", { "cargo.trapLaid": true }) }, async ({ round, flags, store }) => {
    await round()
    assert.equal(flags()["cargo.menRoused"], true)
    assert.match(words(store.state!.turns.flatMap((turn) => turn.story)), /gone down hard[^]*Eight people come out of the trees/)
  })
})

test("a hero who hides with a weapon ready still owes the roll, and nobody trails after them", () =>
  at(NIGHT, { stand: { [LYRA]: { at: "bank" }, [POPPEN]: { at: "bank" }, [THALBERN]: { at: "bank" } } }, async ({ play, store, told, who }) => {
    const before = [LYRA, POPPEN].map((id) => ({ ...who(id).position }))
    told.pick = { check: "hide", moveTo: "thicket" }
    told.beats = [{ kind: "action", who: THALBERN, text: "Thalbern hides in the thicket with an arrow on the string.", ready: "bow" }]
    await play({ kind: "reply", turnId: store.current()._id, characterId: THALBERN, text: "Thalbern hides in the thicket with an arrow on the string." })
    assert.equal((who(THALBERN) as { rollRequired?: { rollType: string } }).rollRequired?.rollType, "Hide (Stealth)")
    assert.deepEqual([LYRA, POPPEN].map((id) => ({ ...who(id).position })), before)
  }))
