import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { isJudged } from "@d20/gm-core/services/scene-judge-service"
import { heroEpiloguesOf } from "@d20/gm-core/story/epilogue"
import { type JudgedAnswers, needsBoat, sceneConditionRefs, type SceneRecord, wayTaken } from "@d20/gm-core/story/judged"
import { evaluateHazardAction } from "@d20/gm-core/sheet/hazards"
import { activeVariants, evaluateCondition } from "@d20/gm-core/story/world-state"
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

test("Covert Cargo's ten scenes and Midnight Summons's five non-ending scenes are judged, and no other adventure is", () => {
  assert.deepEqual(
    judged.map((encounter) => `${encounter.adventureId}/${encounter.id}`).sort(),
    [
      ...["battle-on-the-boat", "nightfall-at-the-pier", "overboard", "the-crate", "the-disturbance", "the-empty-pier", "the-escape", "the-fake", "the-shipment", "the-transaction"].map((id) => `covert-cargo/${id}`),
      ...["broken-silence", "meeting-at-the-stones", "owlbear-confrontation", "the-owlbear-prowls", "timely-rescue"].map((id) => `the-midnight-summons/${id}`),
    ].sort()
  )
})

test("the sealed crate stays shut at the pier, and opens in Kordavos to the word on the manifest", () => {
  const open = (adventure: string, encounterId: string, hazardId: string, password: boolean) => {
    const encounter = Object.values(packs).map((pack) => pack.artifacts.encounters[encounterId]).find((found) => found?.adventureId === adventure)!
    const tried = (["pick", "force", "unlock"] as const).map((action) =>
      evaluateHazardAction({ encounterId, encounter, hazardId, action, character: { id: "hero", name: "Hero" }, flags: { "crate.password": password } }))
    return tried.map((result) => (result?.kind === "ruling" ? result.ruling.name : result?.kind))
  }
  const shut = ["Arcane Lock", "Arcane Lock", "Arcane Lock"]
  for (const password of [false, true]) assert.deepEqual(open("covert-cargo", "the-crate", "crate-iron-lock", password), shut)
  assert.deepEqual(open("welcome-to-kordavos", "mystery-cargo", "chained-crate-padlock", false), shut)
  assert.deepEqual(open("welcome-to-kordavos", "mystery-cargo", "chained-crate-padlock", true), ["Arcane Lock", "Arcane Lock", "auto-unlock"])
})

const LYRA = "1749159962941"
const REINHARD = "npcs-1749163978757"
const SILAS = "npcs-1749181492795"
const BEFORE_THE_FIGHT = ["the-shipment", "the-disturbance", "the-fake", "the-transaction"]
/** The way a scene takes on what is told here: who is aboard and out of the fight, the flags set, and the judge's answers. */
function wayOf(id: string, told: { aboard?: string[]; ashore?: string[]; out?: string[]; bloodied?: string[]; charmed?: string[]; hidden?: string[]; searched?: string[]; attacked?: string[]; pinned?: string[]; adriftFor?: number; round?: number; midRound?: boolean; flags?: Record<string, boolean>; answers?: JudgedAnswers }) {
  const { aboard = [], ashore = [], out = [], bloodied = [], charmed = [], hidden = [], searched = [], attacked = [], pinned = [], adriftFor = 0, round = 1, midRound = false, flags = {}, answers = {} } = told
  const record: SceneRecord = {
    worldState: { flags },
    round,
    roundOver: !midRound,
    out: (who) => out.includes(who),
    bloodied: (who) => bloodied.includes(who),
    attacked: (who) => (who === "anyone" ? attacked.length > 0 : who.some((id) => attacked.includes(id))),
    aboard: (who) => aboard.includes(who),
    ashore: (who) => ashore.includes(who),
    hiddenAboard: () => aboard.includes("heroes") && hidden.includes("heroes"),
    searched: (who) => who.some((id) => searched.includes(id)),
    adriftFor,
    inWater: () => false,
    pinned: (who) => pinned.includes(who),
    has: (who, condition) => (condition === "charmed" && charmed.includes(who)) || (condition === "invisible" && hidden.includes(who)),
  }
  const { judge, transitions } = judged.find((encounter) => encounter.id === id)!
  const open = transitions.filter((way) => evaluateCondition({ flags }, way.requires)).map((way) => way.toEncounterId)
  return wayTaken(judge!.ways.filter((way) => open.includes(way.to)), record, answers, true).way
}

test("on the drifting tug, a man left behind is as beaten as one who is down", () => {
  const fight = (told: Parameters<typeof wayOf>[1]) => wayOf("battle-on-the-boat", told)
  const adrift = { "cargo.adrift": true }
  const held = { flags: adrift, answers: { tugHeld: "yes" } }
  assert.equal(fight({ aboard: ["heroes", LYRA], out: [SILAS], ...held }), "the-crate")
  assert.equal(fight({ aboard: ["heroes", LYRA], ...held }), "the-crate")
  assert.equal(fight({ aboard: ["heroes", LYRA, REINHARD], out: [SILAS], ...held }), undefined, "he is still fighting, whoever has the pole")
  assert.equal(fight({ aboard: ["heroes", LYRA, REINHARD], out: [SILAS], flags: adrift }), undefined, "he is still fighting")
  assert.equal(fight({ aboard: ["heroes", LYRA], out: [SILAS] }), undefined, "still moored, so he can come back aboard")
  assert.equal(fight({ aboard: [], ashore: [REINHARD], out: [SILAS], flags: adrift }), undefined, "nobody holds the boat, and he fights on ashore")
  assert.equal(fight({ aboard: ["heroes"], out: [SILAS, REINHARD] }), "the-crate")
})

test("once Silas refuses, the men turn on Lyra wherever she is, and the tug leaves if she is gone", () => {
  const refused = { answers: { silasDecides: "refuse" } }
  assert.equal(wayOf("the-fake", refused), "battle-on-the-boat", "on the pier")
  assert.equal(wayOf("the-fake", { answers: { silasDecides: "refuse", lyraFled: "yes" } }), "the-escape")
  assert.equal(wayOf("the-fake", { ...refused, aboard: ["heroes", LYRA] }), "battle-on-the-boat")
  assert.equal(wayOf("the-fake", { ...refused, aboard: ["heroes", LYRA], charmed: [SILAS] }), undefined, "he spares her, and she has not left")
  assert.equal(wayOf("the-fake", { ...refused, charmed: [SILAS] }), "the-escape")
})

test("charmed, Silas tells Lyra to go, and she has one round to do it before Reinhard comes for her", () => {
  const fake = (told: Parameters<typeof wayOf>[1]) => wayOf("the-fake", { aboard: ["heroes", LYRA], charmed: [SILAS], ...told })
  const warned = { flags: { "cargo.lyraWarned": true }, answers: { silasDecides: "refuse", lyraWarned: "yes" } }
  assert.equal(fake({ answers: { silasDecides: "refuse", lyraWarned: "yes" } }), undefined, "told as this round ends, so the next is hers")
  assert.equal(fake(warned), "battle-on-the-boat")
  assert.equal(fake({ ...warned, aboard: [] }), "the-escape", "she goes, and the tug leaves")
  assert.equal(fake({ ...warned, aboard: ["heroes"] }), "battle-on-the-boat", "she goes, with another hero still aboard")
  assert.equal(fake({ aboard: ["heroes"], answers: { silasDecides: "refuse" } }), "battle-on-the-boat", "she was ashore already, and another hero is aboard")
  assert.equal(fake({ ...warned, charmed: [SILAS, REINHARD] }), undefined, "neither will lay a hand on her")
  assert.equal(fake({ ...warned, answers: { silasDecides: "pay", lyraWarned: "yes" } }), "the-transaction", "he was talked round")
})

test("the men turn on Lyra once Aelar is gone, by the record or by the story", () => {
  const AELAR = "npcs-1749184389465"
  assert.equal(wayOf("the-transaction", { aboard: ["heroes", LYRA] }), undefined, "he is still on the trail")
  assert.equal(wayOf("the-transaction", { aboard: ["heroes", LYRA], out: [AELAR] }), "battle-on-the-boat")
  assert.equal(wayOf("the-transaction", { aboard: ["heroes", LYRA], answers: { aelarGone: "yes" } }), "battle-on-the-boat")
  assert.equal(wayOf("the-transaction", { answers: { aelarGone: "yes" }, hidden: [LYRA] }), undefined, "they cannot see her ashore")
})

test("with the tug cut loose, one round is left to step across, and no verdict or trade holds it up", () => {
  for (const scene of BEFORE_THE_FIGHT) {
    const cut = (told: Parameters<typeof wayOf>[1]) => wayOf(scene, { aboard: ["heroes", LYRA], flags: { "cargo.lineCut": true }, ...told })
    assert.equal(cut({ midRound: true }), undefined, `${scene}: the round is still being played`)
    assert.equal(cut({}), "battle-on-the-boat", scene)
    assert.equal(cut({ aboard: [] }), "the-escape", `${scene}: nobody is aboard`)
    assert.equal(cut({ midRound: true, attacked: [SILAS] }), "battle-on-the-boat", `${scene}: a fight does not wait`)
  }
  const said = { aboard: ["heroes", LYRA], midRound: true, flags: { "cargo.lineCut": true } }
  for (const scene of ["the-shipment", "the-disturbance"]) for (const lyraVerdict of ["magic", "fake"]) assert.equal(wayOf(scene, { ...said, answers: { lyraVerdict } }), undefined, `${scene}: ${lyraVerdict}`)
  assert.equal(wayOf("the-fake", { ...said, answers: { silasDecides: "pay" } }), undefined)
  for (const scene of ["the-fake", "the-transaction"]) assert.equal(wayOf(scene, { flags: said.flags, answers: { silasDecides: "refuse", aelarGone: "yes" } }), "the-escape", `${scene}: the men do not go back for her`)
})

test("Silas cannot gamble on the crate with a case he no longer has", () => {
  const gamble = { aboard: ["heroes", LYRA], flags: { "cargo.caseStolen": true }, answers: { paysAnyway: "yes" } }
  assert.equal(wayOf("the-shipment", gamble), "the-disturbance")
  assert.equal(wayOf("the-disturbance", gamble), "battle-on-the-boat")
})

test("with Lyra away, the fight is over once the last hero is off the boat", () => {
  const away = { "cargo.lyraAway": true }
  assert.equal(wayOf("battle-on-the-boat", { aboard: ["heroes", SILAS, REINHARD], flags: away }), undefined, "one is still aboard")
  assert.equal(wayOf("battle-on-the-boat", { aboard: [SILAS, REINHARD], flags: away }), "the-escape")
  assert.equal(wayOf("battle-on-the-boat", { aboard: [SILAS, REINHARD] }), undefined, "she may still be theirs to catch")
  assert.equal(wayOf("battle-on-the-boat", { aboard: ["heroes"], out: [SILAS, REINHARD], flags: away }), "the-crate")
})

test("with Lyra ashore, the fight lasts until the tug is away or she is", () => {
  const ashore = { "cargo.lyraAshore": true }
  const fight = (told: Parameters<typeof wayOf>[1]) => wayOf("battle-on-the-boat", { aboard: [SILAS, REINHARD], ...told })
  assert.equal(fight({ flags: ashore, answers: { lyraClear: "yes" } }), undefined, "they turn back for the boat, and can still be stopped")
  assert.equal(fight({ flags: ashore, answers: { lyraFled: "yes" } }), "the-escape")
  assert.equal(fight({ flags: { ...ashore, "cargo.adrift": true } }), "the-escape")
  assert.equal(fight({ flags: { ...ashore, "cargo.lyraWet": true } }), "overboard")
  assert.equal(fight({ answers: { lyraFled: "yes" } }), undefined, "one who began aboard is asked about as before")
  assert.equal(fight({ answers: { lyraClear: "yes" } }), "the-escape")
})

test("a hero hidden aboard the drifting tug rides on once it has been searched, and not before", () => {
  const ride = (told: Parameters<typeof wayOf>[1]) => wayOf("battle-on-the-boat", { aboard: ["heroes", SILAS, REINHARD], ashore: ["heroes"], hidden: ["heroes"], adriftFor: 2, ...told, flags: { "cargo.adrift": true, ...told.flags } })
  assert.equal(ride({}), undefined, "nobody has looked yet")
  assert.equal(ride({ searched: [SILAS] }), "the-escape", "Lyra is dry on the bank")
  assert.equal(ride({ searched: [REINHARD], flags: { "cargo.lyraWet": true } }), "overboard")
  assert.equal(ride({ searched: [SILAS], hidden: [] }), undefined, "found, and fighting")
  const lyraToo = { aboard: ["heroes", LYRA, SILAS, REINHARD], flags: { "cargo.searched": true, "cargo.lyraWet": true } }
  assert.equal(ride({ ...lyraToo, hidden: ["heroes", LYRA] }), "the-escape", "she hides aboard too, so she is not hauling herself out of the river")
  assert.equal(ride({ ...lyraToo, hidden: ["heroes"] }), undefined, "she lies aboard, down, and the men are not done with her")
  const nobodyAshore = { aboard: ["heroes", LYRA, SILAS, REINHARD], ashore: [], hidden: ["heroes", LYRA], flags: { "cargo.searched": true } }
  assert.equal(ride({ ...nobodyAshore, adriftFor: 3 }), undefined, "a quiet round yet")
  assert.equal(ride({ ...nobodyAshore, adriftFor: 4 }), "down-the-mordava")
})

test("the tug goes without Reinhard, and the fight with him ashore is finished first", () => {
  const bank = (told: Parameters<typeof wayOf>[1]) => wayOf("battle-on-the-boat", { aboard: [SILAS], ashore: ["heroes", LYRA, REINHARD], ...told })
  const [moored, adrift] = [{ "cargo.lyraAshore": true }, { "cargo.lyraAshore": true, "cargo.adrift": true }]
  assert.equal(bank({ flags: adrift }), undefined, "he is left on the pier, still on his feet")
  assert.equal(bank({ flags: { ...adrift, "cargo.lyraWet": true } }), undefined)
  for (const { how, ...told } of [{ how: "dead", out: [REINHARD] }, { how: "fled, or back aboard", ashore: ["heroes", LYRA] }]) {
    assert.equal(bank({ ...told, flags: adrift }), "the-escape", how)
    assert.equal(bank({ ...told, flags: { ...adrift, "cargo.lyraWet": true } }), "overboard", how)
    assert.equal(bank({ ...told, flags: { "cargo.adrift": true } }), "the-escape", `${how}, and the judge need not say that the tug has gone without her`)
  }
  // Before the line is cut, one who is held or fought there is not aboard as the scene closes.
  const wet = { ...moored, "cargo.lyraWet": true }
  assert.equal(bank({ flags: wet }), "overboard", "he threw her in, and walks back aboard")
  assert.equal(bank({ flags: wet, pinned: [REINHARD] }), undefined)
  assert.equal(bank({ flags: wet, attacked: [REINHARD] }), undefined)
  assert.equal(bank({ flags: moored, answers: { lyraFled: "yes" }, attacked: [REINHARD] }), undefined)
  assert.equal(bank({ flags: moored, answers: { lyraFled: "yes" }, attacked: [REINHARD], aboard: [SILAS, REINHARD], ashore: ["heroes", LYRA] }), "the-escape", "shot at as he goes aboard")
  // Lyra down in the cabin has not been left behind.
  assert.equal(bank({ flags: { "cargo.adrift": true }, aboard: [LYRA, SILAS, REINHARD], ashore: ["heroes"], out: [LYRA] }), undefined)
})

test("a tug cut loose comes back only if a hero brings it back, and runs aground after two warnings", () => {
  const won = (told: Parameters<typeof wayOf>[1]) => wayOf("battle-on-the-boat", { aboard: ["heroes", LYRA], out: [SILAS, REINHARD], ...told, flags: { "cargo.adrift": true, ...told.flags } })
  const [loose, last] = [{ "cargo.tugLoose": true }, { "cargo.tugLoose": true, "cargo.tugLast": true }]
  for (const flags of [{}, loose]) {
    assert.equal(won({ flags }), undefined)
    assert.equal(won({ flags, aboard: [], ashore: ["heroes", LYRA] }), undefined, "they may still get to it from the bank")
  }
  assert.equal(won({ flags: last, midRound: true }), undefined, "the last round is theirs to play out")
  for (const flags of [{}, loose, last]) assert.equal(won({ flags, midRound: true, answers: { tugHeld: "yes" } }), "the-crate")
  assert.equal(won({ flags: last }), "the-crate")
  assert.equal(won({ flags: { ...last, "cargo.lyraWet": true }, aboard: ["heroes"], ashore: ["heroes", LYRA] }), "the-crate", "some aboard and some ashore")
  assert.equal(won({ flags: { ...last, "cargo.searched": true }, aboard: ["heroes"], ashore: ["heroes", LYRA], hidden: ["heroes"] }), "the-crate", "no man is left to hide from")
  for (const lyraWet of [false, true]) assert.equal(won({ flags: { ...last, "cargo.lyraWet": lyraWet }, aboard: [], ashore: ["heroes", LYRA] }), "the-crate", "nobody is aboard, and it goes no farther")
  const alive = { flags: last, out: [SILAS], aboard: ["heroes"], ashore: [LYRA] }
  assert.equal(won(alive), "the-crate", "Reinhard is in the river")
  assert.equal(won({ ...alive, ashore: [LYRA, REINHARD] }), "the-crate", "left on the bank as they drift, he gets away")
  assert.equal(won({ ...alive, aboard: [], ashore: ["heroes", LYRA, REINHARD] }), undefined, "he is on the bank with them, still on his feet")
})

const POPPEN = "1749307435667"
for (const brought of [true, false])
  test(`with both men dead as the line is cut, the heroes are warned, and ${brought ? "bring the tug in" : "run aground"}`, async () => {
    const dir = mkdtempSync(join(tmpdir(), "d20-loose-"))
    const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
    const teller: Llm = {
      generateText: async () => ({ text: "", usage: undefined }) as never,
      generateObject: async ({ schema, prompt }) => {
        const nextEncounterId = ["the-crate", "down-the-mordava", "the-escape", "overboard"].find((id) => prompt.includes(`the story goes on to '${id}'`)) ?? "battle-on-the-boat"
        const parsed = schema.safeParse({ nextEncounterId, beats: [{ kind: "narration", text: "The round ends." }], adventurePatch: {} })
        return { object: parsed.success ? parsed.data : schema.parse({}) }
      },
    }
    const answers: Record<string, string> = {}
    const play = (command: object) => game(store, packs, judgeSays(answers, teller), { dropIn: true })(commandSchema.parse(command))
    const round = async (cut = false) => {
      const turn = store.current()
      turn.story.push({ kind: "narration", by: { step: "npc" }, text: "The heroes look about them." })
      if (cut) turn.story.push({ kind: "feature", by: { step: "npc", character: SILAS }, character: SILAS, name: "Cast Off", text: "Silas casts off." })
      for (const c of turn.characters) Object.assign(c, { hasReplied: true, isComplete: true })
      store.save()
      await play({ kind: "continue", turnId: turn._id })
      return store.current().encounterId
    }
    const told = () => JSON.stringify(store.current().story)
    try {
      await play({ kind: "start", provider: "claude", adventure: "covert-cargo", party: [LYRA, POPPEN, "thalbern"].map((id) => ({ id, ai: false })), dropIn: { encounter: "battle-on-the-boat" } })
      for (const c of store.current().characters) if (c.type === "npc") Object.assign(c, { dead: true })
      store.save()
      assert.equal(await round(true), "battle-on-the-boat", "cut this very round, and not yet back at the pier")
      assert.match(told(), /Someone must bring it back now/)
      assert.equal(store.current().drift?.rounds, 1)
      if (brought) answers.tugHeld = "yes"
      else {
        assert.equal(await round(), "battle-on-the-boat")
        assert.match(told(), /last chance to bring it in, or it will run aground/)
        assert.doesNotMatch(told(), /Someone must bring it back now/)
      }
      assert.equal(await round(), "the-crate")
      const flags = store.state!.adventure.worldState!.flags
      assert.deepEqual([flags["cargo.aground"], flags["crate.custody"]], [brought ? undefined : true, "left-at-pier"])
      assert.equal(/its keel grinds into the mud/.test(told()), !brought)
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) < 6
/** Ends a round of a scene, or as many as are named, with the judge's answers and heroes at the places named, and gives the fight it leads to. */
async function fightAfter(from: string, answers: Record<string, string>, stand: { lyra?: string; poppen?: string; charmed?: boolean; cut?: boolean }, rounds = 1) {
  const dir = mkdtempSync(join(tmpdir(), "d20-fight-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  let asked = ""
  const teller: Llm = {
    generateText: async () => ({ text: "", usage: undefined }) as never,
    generateObject: async ({ schema, prompt }) => {
      const over = prompt.includes("the story goes on to 'battle-on-the-boat'")
      if (over) asked = prompt
      const parsed = schema.safeParse({ nextEncounterId: over ? "battle-on-the-boat" : from, beats: [{ kind: "narration", text: "The round ends." }], adventurePatch: stand.cut && !over ? { flagChanges: { "cargo.lineCut": true } } : {} })
      return { object: parsed.success ? parsed.data : schema.parse({}) }
    },
  }
  const play = (command: object) => game(store, packs, judgeSays(answers, teller), { dropIn: true })(commandSchema.parse(command))
  try {
    await play({ kind: "start", provider: "claude", adventure: "covert-cargo", party: [LYRA, POPPEN, "thalbern"].map((id) => ({ id, ai: false })), dropIn: { encounter: from } })
    const places = Object.fromEntries((await encounterFloor(from))!.places.map((place) => [place.id, place.at]))
    for (let n = 1; n <= rounds; n++) {
      const turn = store.current()
      assert.equal(turn.encounterId, from, `still there for round ${n}`)
      turn.story.push({ kind: "narration", by: { step: "npc" }, text: "The moment passes." })
      for (const c of turn.characters) {
        const place = c.id === LYRA ? stand.lyra : c.id === POPPEN ? stand.poppen : undefined
        const charmed = stand.charmed && c.id === SILAS ? { conditions: [{ id: "charmed", source: LYRA, spell: "charm-person" }] } : {}
        Object.assign(c, { hasReplied: true, isComplete: true, ...charmed }, place ? { position: places[place] } : {})
      }
      store.save()
      await play({ kind: "continue", turnId: turn._id })
    }
    const fight = store.current()
    assert.equal(fight.encounterId, "battle-on-the-boat")
    const at = (id: string) => fight.characters.find((c) => c.id === id)!.position!
    return { told: JSON.stringify(fight.story), prompt: asked, flags: store.state!.adventure.worldState!.flags, at, places }
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

for (const from of ["the-shipment", "the-disturbance", "the-fake", "the-transaction"])
  test(`Lyra gets away from ${from} with Poppen aboard, and the fight opens on him and not on her`, async () => {
    const { told, prompt, flags, at, places } = await fightAfter(from, { lyraFled: "yes" }, { lyra: "trail", poppen: "foredeck" })
    for (const text of [told, prompt]) {
      assert.match(text, /Let her run\. Cast off before she brings company\./)
      assert.doesNotMatch(text, /Your service here is done/)
    }
    assert.equal(flags["cargo.lyraAway"], true)
    assert.equal(!!flags["cargo.paid"], from !== "the-fake")
    assert.ok(near(at(LYRA), places.trail), "she is where she ran to")
    assert.ok(near(at(POPPEN), places.foredeck), "and he is still aboard")
  })

for (const [from, answers] of [["the-transaction", { aelarGone: "yes" }], ["the-fake", { silasDecides: "refuse" }]] as const)
  for (const lyra of ["pier", undefined])
    test(`the men turn on Lyra out of ${from} ${lyra ? "on the pier, and the fight opens on her there" : "in the cabin, and the fight opens as it is written"}`, async () => {
      const { told, prompt, flags, at, places } = await fightAfter(from, answers, { lyra })
      for (const text of [told, prompt]) {
        assert.match(text, /Your service here is done/)
        assert.equal(/looks ashore at Lyra/.test(text), !!lyra)
        assert.equal(/cabin door clicks shut/.test(text), !lyra)
      }
      assert.equal(flags["cargo.lyraAshore"], !!lyra)
      if (lyra) assert.ok(near(at(LYRA), places.pier), "she is where she stood")
    })

for (const [from, answers, rounds] of [["the-transaction", { aelarGone: "yes" }, 1], ["the-fake", { silasDecides: "refuse", lyraWarned: "yes" }, 2]] as const)
  test(`with Silas charmed, the fight out of ${from} is Reinhard's alone`, async () => {
    const { told, prompt, flags } = await fightAfter(from, answers, { charmed: true }, rounds)
    for (const text of [told, prompt]) {
      assert.match(text, /You have gone soft on her, Silas/)
      assert.doesNotMatch(text, /No loose ends/)
    }
    assert.equal(flags["cargo.silasCharmed"], true)
    const notes = activeVariants({ flags }, packs["covert-cargo"].artifacts.encounters["battle-on-the-boat"].variants).gmNotes.join("\n")
    assert.match(notes, /Silas is charmed/)
    assert.doesNotMatch(notes, /Lyra is ashore|Silas lets Lyra go/)
  })

test("with Silas charmed and Lyra ashore, neither man goes after her, and the fight opens on the hero aboard", async () => {
  const { told, flags } = await fightAfter("the-fake", { silasDecides: "refuse" }, { lyra: "pier", poppen: "foredeck", charmed: true })
  assert.match(told, /She is off the boat, and that will do/)
  assert.doesNotMatch(told, /Your service here is done|No loose ends/)
  assert.deepEqual([flags["cargo.silasCharmed"], flags["cargo.lyraAshore"]], [true, true])
})

for (const from of BEFORE_THE_FIGHT)
  for (const lyra of [undefined, "pier"])
    test(`the tug is cut loose in ${from} with ${lyra ? "Lyra ashore and Poppen" : "Lyra"} aboard, and the fight opens adrift a round later`, async () => {
      const { told, prompt, flags } = await fightAfter(from, {}, { lyra, poppen: lyra && "foredeck", cut: true }, 2)
      for (const text of [told, prompt]) {
        assert.match(text, /The tug swings off the pier/)
        assert.equal(/Then we put the elves ashore/.test(text), !lyra)
        assert.equal(/Leave her\. The river has us/.test(text), !!lyra)
      }
      assert.deepEqual([flags["cargo.adrift"], flags["cargo.paid"], !!flags["cargo.lyraAshore"]], [true, true, !!lyra])
      const notes = activeVariants({ flags }, packs["covert-cargo"].artifacts.encounters["battle-on-the-boat"].variants).gmNotes.join("\n")
      assert.match(notes, /The line was cut before the fight/)
      assert.doesNotMatch(notes, /Early ambush|Reinhard goes after her/)
    })

// The game looks for a way out after each one acts, and the round Silas gives her is hers to the end of it.
for (const first of [POPPEN, LYRA])
  test(`${first === LYRA ? "Lyra" : "Poppen"} acts first in the round after Silas warns her, and the fight waits for the round to end`, async () => {
    const dir = mkdtempSync(join(tmpdir(), "d20-warned-"))
    const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
    const teller: Llm = {
      generateText: async () => ({ text: "", usage: undefined }) as never,
      generateObject: async ({ schema, prompt }) => {
        const nextEncounterId = prompt.includes("the story goes on to 'battle-on-the-boat'") ? "battle-on-the-boat" : "the-fake"
        for (const reply of [{ nextEncounterId, beats: [{ kind: "narration", text: "The round ends." }], adventurePatch: {} }, { actionSummary: "Waits.", beats: [{ kind: "narration", text: "He waits." }], actionType: "pass" }, {}]) {
          const parsed = schema.safeParse(reply)
          if (parsed.success) return { object: parsed.data }
        }
        throw new Error("No reply fits")
      },
    }
    const play = (command: object) => game(store, packs, judgeSays({ silasDecides: "refuse", lyraWarned: "yes" }, teller), { dropIn: true })(commandSchema.parse(command))
    const done = { hasReplied: true, isComplete: true }
    try {
      await play({ kind: "start", provider: "claude", adventure: "covert-cargo", party: [LYRA, POPPEN, "thalbern"].map((id) => ({ id, ai: false })), dropIn: { encounter: "the-fake" } })
      const warning = store.current()
      warning.story.push({ kind: "narration", by: { step: "npc" }, text: "Silas refuses to pay, and tells Lyra to go ashore." })
      for (const c of warning.characters) Object.assign(c, done, c.id === SILAS ? { conditions: [{ id: "charmed", source: LYRA, spell: "charm-person" }] } : {})
      store.save()
      await play({ kind: "continue", turnId: warning._id })

      const hers = store.current()
      assert.equal(store.state!.adventure.worldState!.flags["cargo.lyraWarned"], true)
      const order: Record<string, number> = { [POPPEN]: 15, [LYRA]: 10, thalbern: 5, [first]: 20 }
      for (const c of hers.characters) if (c.id in order) c.initiative = order[c.id]
      hers.story.push({ kind: "narration", by: { step: "reply", character: first }, text: "They wait and watch." })
      Object.assign(hers.characters.find((c) => c.id === first)!, done)
      store.save()
      await play({ kind: "continue", turnId: hers._id })
      assert.deepEqual([store.current().encounterId, store.current()._id], ["the-fake", hers._id], "her round is still being played")

      for (const c of store.current().characters) Object.assign(c, done)
      store.save()
      await play({ kind: "continue", turnId: hers._id })
      assert.equal(store.current().encounterId, "battle-on-the-boat", "she stayed it out")
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

// Where a player can take a scene and nothing follows, by its number in plans/judged-encounters-gaps.md. One that is given
// an outcome changes here from `undefined` to the scene it leads to, so an edit that closes it again is seen.
const DEAD_ENDS: [gap: number, what: string, scene: string, told: Parameters<typeof wayOf>[1], way: string | undefined][] = [
  ...["the-shipment", "the-disturbance", "the-fake", "the-transaction"].map((scene): (typeof DEAD_ENDS)[number] => [3, "Lyra gets away while another hero is aboard", scene, { aboard: ["heroes"], answers: { lyraFled: "yes" } }, "battle-on-the-boat"]),
  [4, "Aelar has gone, and Lyra is on the pier", "the-transaction", { answers: { aelarGone: "yes" } }, "battle-on-the-boat"],
  [5, "a hero hides aboard as the tug drifts, with Lyra in the river", "battle-on-the-boat", { aboard: ["heroes", SILAS, REINHARD], ashore: ["heroes"], hidden: ["heroes"], searched: [SILAS], adriftFor: 2, flags: { "cargo.adrift": true, "cargo.lyraWet": true } }, "overboard"],
  [18, "the tug leaves Reinhard ashore, and he is beaten there", "battle-on-the-boat", { aboard: [SILAS], ashore: ["heroes", LYRA, REINHARD], out: [REINHARD], flags: { "cargo.adrift": true } }, "the-escape"],
  [6, "Silas is charmed and refuses, and Lyra stays aboard once he has told her to go", "the-fake", { aboard: ["heroes", LYRA], charmed: [SILAS], flags: { "cargo.lyraWarned": true }, answers: { silasDecides: "refuse" } }, "battle-on-the-boat"],
  ...["the-shipment", "the-disturbance"].map((scene): (typeof DEAD_ENDS)[number] => [7, "Lyra never gives a verdict, and Silas pays all the same", scene, { aboard: ["heroes", LYRA], answers: { paysAnyway: "yes" } }, "the-transaction"]),
  [8, "Lyra runs before her verdict", "the-shipment", { answers: { lyraFled: "yes" } }, "the-escape"],
  ...BEFORE_THE_FIGHT.map((scene): (typeof DEAD_ENDS)[number] => [12, "the tug is cut loose before the fight", scene, { aboard: ["heroes", LYRA], flags: { "cargo.lineCut": true } }, "battle-on-the-boat"]),
]
test("the dead ends are the ones written down", () => {
  for (const [gap, what, scene, told, way] of DEAD_ENDS) assert.equal(wayOf(scene, told), way, `gap ${gap}, ${scene}: ${what}`)
})

test("nothing a judged encounter waits on is out of reach", () => {
  for (const { id, judge } of judged) {
    const { sets = [], ways } = judge!
    const asked = new Set(judge!.questions.map((question) => question.id))
    for (const { when } of [...ways, ...sets]) for (const ref of sceneConditionRefs(when).judged) assert.ok(asked.has(ref.id), `${id} waits on ${ref.id}`)
  }
})

test("a player clicks the way the others chose, and the party sets out with nobody asked about that hero", async () => {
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

test("two heroes of three take the road a round after it is said, and the third parts from them to an ending of their own", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-part-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  const prompts: string[] = []
  const teller: Llm = {
    generateText: async () => ({ text: "", usage: undefined }) as never,
    generateObject: async ({ schema, prompt }) => {
      prompts.push(prompt)
      const nextEncounterId = prompt.includes("the story goes on to 'return-to-the-city'") ? "return-to-the-city" : "the-escape"
      const parsed = schema.safeParse({ nextEncounterId, beats: [{ kind: "narration", text: "The round ends." }], adventurePatch: {} })
      return { object: parsed.success ? parsed.data : schema.parse({}) }
    },
  }
  const answers: Record<string, string> = { [`wayOn_${LYRA}`]: "road", [`wayOn_${POPPEN}`]: "away", wayOn_thalbern: "road" }
  const play = (command: object) => game(store, packs, judgeSays(answers, teller), { dropIn: true })(commandSchema.parse(command))
  const round = async () => {
    const turn = store.current()
    turn.story.push({ kind: "narration", by: { step: "npc" }, text: "The heroes talk of where to go." })
    for (const c of turn.characters) Object.assign(c, { hasReplied: true, isComplete: true })
    store.save()
    prompts.length = 0
    await play({ kind: "continue", turnId: turn._id })
    return store.current().encounterId
  }
  const said = (words: string) => store.current().story.filter((beat) => "text" in beat && beat.text.includes(words)).length
  try {
    await play({ kind: "start", provider: "claude", adventure: "covert-cargo", party: [LYRA, POPPEN, "thalbern"].map((id) => ({ id, ai: false })), dropIn: { encounter: "the-escape" } })
    assert.equal(await round(), "the-escape")
    assert.equal(said("The party is ready to take the road to Kordavos."), 1)
    assert.deepEqual(offersIn(store.state, packs)[POPPEN].options.map((option) => option.answer), ["road"], "and is asked to come along")
    assert.equal(await round(), "return-to-the-city")
    assert.equal(said("Poppen parts ways with the others here."), 1)
    assert.ok(prompts.some((prompt) => prompt.includes("Not going with the others: Poppen")))
    const { adventure, turns } = store.state!
    assert.equal(adventure.status, "completed")
    assert.equal(adventure.worldState!.flags[`parted.${POPPEN}`], "the-end")
    assert.deepEqual([LYRA, "thalbern", POPPEN].map((id) => adventure.worldState!.flags[`left.${id}`]), ["road", "road", "woods"])
    const { characters, encounterId } = store.current()
    assert.ok(!characters.find((c) => c.id === POPPEN)!.position, "not among those on the road")
    const closing = heroEpiloguesOf({ planId: "covert-cargo", endingEncounterId: encounterId, characters, turns, worldState: adventure.worldState })
    assert.deepEqual(closing.map((each) => [each.characterId, each.epithet]).sort(), [[LYRA, "Scholar Beyond the Library Walls"], [POPPEN, "Ghost of the Smugglers' Bank"], ["thalbern", "Tracker on the Marquis Road"]].sort())
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

const LEFT_BEHIND: { wayOn: string; stone?: string; to: string; custody: string; told: RegExp; not?: RegExp }[] = [
  { wayOn: "road", stone: "ashore", to: "return-to-the-city", custody: "hidden-ashore", told: /marks where it was dragged/ },
  { wayOn: "away", stone: "ashore", to: "the-end", custody: "hidden-ashore", told: /marks where it was dragged/ },
]
for (const { wayOn, stone, to, custody, told: tells, not } of LEFT_BEHIND)
  test(`from the pier by “${wayOn}”, with the crate ${stone ?? "aboard"}, the story goes to ${to} and tells what becomes of it`, async () => {
    const dir = mkdtempSync(join(tmpdir(), "d20-crate-"))
    const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
    const teller: Llm = {
      generateText: async () => ({ text: "", usage: undefined }) as never,
      generateObject: async ({ schema, prompt }) => {
        const nextEncounterId = prompt.includes(`the story goes on to '${to}'`) ? to : "the-crate"
        const parsed = schema.safeParse({ nextEncounterId, beats: [{ kind: "narration", text: "The round ends." }], adventurePatch: {} })
        return { object: parsed.success ? parsed.data : schema.parse({}) }
      },
    }
    const play = (command: object) => game(store, packs, judgeSays({ wayOn, ...(stone ? { stone } : {}) }, teller), { dropIn: true })(commandSchema.parse(command))
    try {
      await play({ kind: "start", provider: "claude", adventure: "covert-cargo", party: [LYRA, POPPEN, "thalbern"].map((id) => ({ id, ai: false })), dropIn: { encounter: "the-crate" } })
      const turn = store.current()
      turn.story.push({ kind: "narration", by: { step: "npc" }, text: "The heroes settle it between them." })
      for (const c of turn.characters) Object.assign(c, { hasReplied: true, isComplete: true })
      store.save()
      await play({ kind: "continue", turnId: turn._id })
      assert.equal(store.current().encounterId, to)
      const flags = store.state!.adventure.worldState!.flags
      assert.deepEqual([flags["crate.custody"], flags["crate.reachedKordavos"], flags["cargo.waited"]], [custody, false, undefined])
      const told = JSON.stringify(store.current().story)
      assert.match(told, tells)
      if (not) assert.doesNotMatch(told, not)
      assert.doesNotMatch(told, /still tied to the hidden pier|remains tied to the hidden pier/)
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

const THALBERN = "thalbern"
for (const { what, scene, then, dead } of [
  { what: "one hero who goes on after the elves is shot dead, and the others set out without them", scene: "the-escape", then: { [`elvesFollowed_${THALBERN}`]: "yes" }, dead: [THALBERN] },
  { what: "a hero who turns back from the elves lives", scene: "the-crate", then: {}, dead: [] },
  { what: "when every hero goes on after the elves, the story ends there", scene: "overboard", then: { elvesFollowed: "yes" }, dead: [LYRA, POPPEN, THALBERN] },
] as { what: string; scene: string; then: Record<string, string>; dead: string[] }[])
  test(`warned in the round before, ${what}`, async () => {
    const dir = mkdtempSync(join(tmpdir(), "d20-elves-"))
    const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
    const prompts: string[] = []
    const teller: Llm = {
      generateText: async () => ({ text: "", usage: undefined }) as never,
      generateObject: async ({ schema, prompt }) => {
        prompts.push(prompt)
        const nextEncounterId = prompt.includes("the story goes on to 'return-to-the-city'") ? "return-to-the-city" : scene
        const parsed = schema.safeParse({ nextEncounterId, beats: [{ kind: "narration", text: "The round ends." }], adventurePatch: {} })
        return { object: parsed.success ? parsed.data : schema.parse({}) }
      },
    }
    const all = dead.length === 3
    // They go on in the very round they are warned in, which kills nobody.
    const answers: Record<string, string> = all ? { elvesWarned: "yes", ...then } : { [`elvesWarned_${THALBERN}`]: "yes", ...then }
    const play = (command: object) => game(store, packs, judgeSays(answers, teller), { dropIn: true })(commandSchema.parse(command))
    const heroes = () => store.current().characters.filter((c) => c.type === "pc")
    const fallen = () => heroes().flatMap((c) => (c.dead ? [c.id] : []))
    const round = async () => {
      const turn = store.current()
      turn.story.push({ kind: "narration", by: { step: "npc" }, text: "Someone goes north between the trees." })
      for (const c of turn.characters) Object.assign(c, { hasReplied: true, isComplete: true })
      store.save()
      prompts.length = 0
      await play({ kind: "continue", turnId: turn._id })
      return store.current().encounterId
    }
    try {
      await play({ kind: "start", provider: "claude", adventure: "covert-cargo", party: [LYRA, POPPEN, THALBERN].map((id) => ({ id, ai: false })), dropIn: { encounter: scene } })
      assert.equal(await round(), scene)
      assert.deepEqual(fallen(), [], "warned as this round ends, so the next is theirs")
      assert.equal(await round(), scene)
      assert.deepEqual(fallen().sort(), [...dead].sort())
      const told = JSON.stringify(store.current().story)
      assert.equal(/falls among the ferns, dead/.test(told), dead.length > 0)
      assert.equal(/Thalbern does not come back/.test(told), dead.length > 0 && !all, "heard by whoever is left")
      assert.equal(prompts.some((prompt) => /Killed as this round ends.*Thalbern/.test(prompt)), dead.length > 0)
      assert.ok(heroes().every((c) => !c.dead || !c.position), "out in the woods, and not on the bank")
      assert.equal(store.state!.adventure.status, all ? "completed" : "active")
      if (all) return
      answers.wayOn = "road"
      assert.equal(await round(), "return-to-the-city")
      const notes = (words: string) => prompts.some((prompt) => prompt.includes(words))
      assert.deepEqual([notes("died in this adventure and will not come back"), notes("Player characters cannot die in this adventure")], [dead.length > 0, !dead.length])
      assert.deepEqual(fallen(), dead, "still dead in the scene after")
      assert.ok(heroes().every((c) => !!c.position !== !!c.dead), "and only the living are there")
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

// What the reader and the writer may make of the same words, as Haiku and then GPT-6 Luna did in play.
const DEED = "Poppen creeps down to the gangway and onto the deck, quiet as he can."
const SHORT = "Poppen Quickfoot gets as far as the riverbank, still 27 feet from the tug's foredeck."
const ASHORE = "Poppen Quickfoot gets as far as the gangway, not yet aboard the tug."
const [BANK, GANGWAY] = [{ x: -6.84, y: 30.1 }, { x: 2.95, y: 25.59 }]
for (const { read, pick, ends = "foredeck", encounter = "battle-on-the-boat", told = [SHORT], at = BANK } of [
  { read: "as going to the deck", pick: { moveTo: "foredeck" } },
  { read: "as going to the gangway", pick: { moveTo: "pier" } },
  { read: "as going nowhere", pick: {} },
  { read: "as holding still", pick: { staysPut: true } },
  { read: "by both as going to the gangway", pick: { moveTo: "pier", check: "stealth", difficulty: "medium" }, ends: "pier", told: [ASHORE], at: GANGWAY },
  { read: "by both as going to the gangway, with nothing to roll", pick: { moveTo: "pier" }, ends: "pier", told: [DEED, ASHORE], at: GANGWAY },
  { read: "by both as going to the gangway, with no fight on", pick: { moveTo: "pier", fight: false }, ends: "pier", encounter: "the-shipment", told: [DEED], at: GANGWAY },
])
  test(`a hero bound for the deck and read ${read} is told where they stand`, async () => {
    const dir = mkdtempSync(join(tmpdir(), "d20-short-"))
    const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
    // Haiku's telling in play: he sneaks for the deck from the treeline, and the words put him on it.
    const deed = { kind: "action", who: POPPEN, pace: "sneak", text: DEED }
    const teller: Llm = {
      generateText: async () => ({ text: "", usage: undefined }) as never,
      generateObject: async ({ schema, prompt }) => {
        for (const reply of [{ check: "none", difficulty: "very-easy", fight: true, ...pick }, { beats: [deed], ends }, { actionSummary: "Waits.", beats: [{ kind: "narration", text: "He waits." }], actionType: "pass" }, {}]) {
          const parsed = schema.safeParse(reply)
          if (parsed.success) return { object: parsed.data }
        }
        throw new Error(`No reply for: ${prompt.slice(0, 200)}`)
      },
    }
    const play = (command: object) => game(store, packs, judgeSays({}, teller), { dropIn: true })(commandSchema.parse(command))
    try {
      await play({ kind: "start", provider: "claude", adventure: "covert-cargo", party: [LYRA, POPPEN, "thalbern"].map((id) => ({ id, ai: false })), dropIn: { encounter } })
      const turn = store.current()
      const poppen = turn.characters.find((c) => c.id === POPPEN)!
      // By the bushes at the treeline, 31 feet from the foredeck as a bird flies, and well over his 30 by the gangway.
      Object.assign(poppen, { position: { x: -16.4, y: 14.1 }, movementUsed: 0, hasReplied: false, isComplete: false })
      for (const c of turn.characters) if (c.id !== POPPEN) Object.assign(c, { hasReplied: true, isComplete: true })
      store.save()
      await play({ kind: "reply", turnId: turn._id, characterId: POPPEN, text: "I creep down to the gangway and onto the deck, quiet as I can." })
      const deeds = store.current().story.filter((beat) => beat.kind === "action" && beat.actor === POPPEN && beat.by.step === "reply")
      assert.deepEqual(deeds.map((beat) => "text" in beat && beat.text), told)
      const stands = store.current().characters.find((c) => c.id === POPPEN)!.position!
      assert.ok(Math.hypot(stands.x - at.x, stands.y - at.y) < 1, `and the record has him there, at ${stands.x}, ${stands.y}`)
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

test("The Midnight Summons's five judged scenes route every trail, beast, rescue and pledge path", () => {
  // broken-silence: Hide or evade -> the-owlbear-prowls; warning keeps one reaction beat; stalling 2 rounds -> owlbear-confrontation.
  assert.equal(wayOf("broken-silence", { hidden: [THALBERN] }), "the-owlbear-prowls")
  assert.equal(wayOf("broken-silence", { answers: { trailAction: "evaded" } }), "the-owlbear-prowls")
  assert.equal(wayOf("broken-silence", { answers: { trailAction: "provoked" } }), "owlbear-confrontation")
  assert.equal(wayOf("broken-silence", { answers: { warned: "yes" } }), undefined, "warned on round 1 keeps one reaction beat")
  assert.equal(wayOf("broken-silence", { round: 2, flags: { "summons.trailWarned": true } }), "owlbear-confrontation")
  assert.equal(wayOf("broken-silence", { round: 2, flags: { "summons.trailWarned": true }, hidden: [THALBERN] }), "the-owlbear-prowls", "hiding on the reaction beat beats the confrontation")
  assert.equal(wayOf("broken-silence", { round: 2, answers: { warned: "yes" } }), undefined, "warned on round 2 still gets a reaction beat")
  assert.equal(wayOf("broken-silence", { round: 2 }), "owlbear-confrontation", "stalling two rounds brings the beast out")

  // the-owlbear-prowls: back-home beats meeting-at-the-stones; out, bloodied, owlbearGone, and evadedWay=stones all clear the trail.
  assert.equal(wayOf("the-owlbear-prowls", { out: ["owlbear"] }), "meeting-at-the-stones")
  assert.equal(wayOf("the-owlbear-prowls", { bloodied: ["owlbear"] }), "meeting-at-the-stones")
  assert.equal(wayOf("the-owlbear-prowls", { answers: { owlbearGone: "yes" } }), "meeting-at-the-stones")
  assert.equal(wayOf("the-owlbear-prowls", { answers: { evadedWay: "stones" } }), "meeting-at-the-stones")
  assert.equal(wayOf("the-owlbear-prowls", { answers: { evadedWay: "home", owlbearGone: "yes" } }), "back-home")

  // owlbear-confrontation: bloodied or out clears the trail; hiding alone does not end the fight.
  assert.equal(wayOf("owlbear-confrontation", { hidden: [THALBERN] }), undefined, "hiding in combat may be for an ambush shot")
  assert.equal(wayOf("owlbear-confrontation", { out: ["owlbear"] }), "meeting-at-the-stones")
  assert.equal(wayOf("owlbear-confrontation", { bloodied: ["owlbear"] }), "meeting-at-the-stones")
  assert.equal(wayOf("owlbear-confrontation", { answers: { trailCleared: "stones" } }), "meeting-at-the-stones")
  assert.equal(wayOf("owlbear-confrontation", { answers: { trailCleared: "home" } }), "back-home")

  // timely-rescue: attacking Wollandora or refusing -> back-home; agreeing -> meeting-at-the-stones.
  assert.equal(wayOf("timely-rescue", { attacked: ["wollandora"] }), "back-home")
  assert.equal(wayOf("timely-rescue", { answers: { rescueChoice: "home" } }), "back-home")
  assert.equal(wayOf("timely-rescue", { answers: { rescueChoice: "stones" } }), "meeting-at-the-stones")

  // meeting-at-the-stones: attacking Wollandora ends immediately; accept/refuse wait for roundOver so Wollandora speaks.
  assert.equal(wayOf("meeting-at-the-stones", { attacked: ["wollandora"], midRound: true }), "back-home")
  assert.equal(wayOf("meeting-at-the-stones", { answers: { missionChoice: "accept" }, midRound: true }), undefined)
  assert.equal(wayOf("meeting-at-the-stones", { answers: { missionChoice: "accept" } }), "preparing-for-the-city")
  assert.equal(wayOf("meeting-at-the-stones", { answers: { missionChoice: "refuse" }, midRound: true }), undefined)
  assert.equal(wayOf("meeting-at-the-stones", { answers: { missionChoice: "refuse" } }), "back-home")
})

test("in The Midnight Summons, back-home tells the right opening for turning back early, attacking Wollandora, or refusing at the Stones", async () => {
  for (const { from, answers, attacked, flags, match, not } of [
    { from: "the-owlbear-prowls", answers: { evadedWay: "home" }, attacked: false, flags: {}, match: /never reached the Old Standing Stones/, not: /stolen relics/ },
    { from: "timely-rescue", answers: {}, attacked: true, flags: {}, match: /raised steel against an old friend/, not: /stolen relics/ },
    { from: "meeting-at-the-stones", answers: { missionChoice: "refuse" }, attacked: false, flags: { "summons.reachedStones": true }, match: /stolen relics, elven kin/, not: /never reached|raised steel/ },
  ]) {
    const dir = mkdtempSync(join(tmpdir(), "d20-summons-home-"))
    const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
    const teller: Llm = {
      generateText: async () => ({ text: "", usage: undefined }) as never,
      generateObject: async ({ schema, prompt }) => {
        const nextEncounterId = prompt.includes("the story goes on to 'back-home'") ? "back-home" : from
        const parsed = schema.safeParse({ nextEncounterId, beats: [{ kind: "narration", text: "He turns back." }], adventurePatch: {} })
        return { object: parsed.success ? parsed.data : schema.parse({}) }
      },
    }
    const play = (command: object) => game(store, packs, judgeSays(answers, teller), { dropIn: true })(commandSchema.parse(command))
    try {
      await play({ kind: "start", provider: "claude", adventure: "the-midnight-summons", party: [{ id: THALBERN, ai: false }], dropIn: { encounter: from } })
      store.state!.adventure.worldState = { flags: { ...store.state!.adventure.worldState?.flags, ...flags }, factions: {}, npcAttitudes: {}, deadNpcs: {} }
      const turn = store.current()
      turn.story.push(
        attacked
          ? { kind: "roll", by: { step: "roll", character: THALBERN }, character: THALBERN, name: "Thalbern", check: "Shortsword", natural: 5, modifier: 5, total: 10, dc: 14, success: false, attack: { target: "wollandora" } }
          : { kind: "narration", by: { step: "npc" }, text: "Thalbern makes his choice." }
      )
      for (const c of turn.characters) Object.assign(c, { hasReplied: true, isComplete: true })
      store.save()
      await play({ kind: "continue", turnId: turn._id })
      assert.equal(store.current().encounterId, "back-home", from)
      const told = JSON.stringify(store.current().story)
      assert.match(told, match, from)
      assert.doesNotMatch(told, not, from)
      assert.equal(store.state!.adventure.worldState!.flags["summons.pledgedToWollandora"], false)
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  }
})

test("in The Owlbear Prowls, a non-Hide escape still starts hidden and a failed Search lets the Owlbear wander off by game rule on round 2", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-summons-prowl-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  const teller: Llm = {
    generateText: async () => ({ text: "", usage: undefined }) as never,
    generateObject: async ({ schema, prompt }) => {
      const nextEncounterId = prompt.includes("the story goes on to 'meeting-at-the-stones'") ? "meeting-at-the-stones" : prompt.includes("the story goes on to 'the-owlbear-prowls'") ? "the-owlbear-prowls" : store.current().encounterId
      const parsed = schema.safeParse({ nextEncounterId, beats: [{ kind: "narration", text: "The forest holds its breath." }], adventurePatch: {} })
      return { object: parsed.success ? parsed.data : schema.parse({}) }
    },
  }
  const answers: Record<string, string> = { trailAction: "evaded" }
  const play = (command: object) => game(store, packs, judgeSays(answers, teller), { dropIn: true })(commandSchema.parse(command))
  try {
    await play({ kind: "start", provider: "claude", adventure: "the-midnight-summons" })
    // Evade without Hide in broken-silence -> starts hidden in the-owlbear-prowls.
    store.current().story.push({ kind: "narration", by: { step: "reply", character: THALBERN }, text: "Thalbern climbs into the oak boughs." })
    for (const c of store.current().characters) Object.assign(c, { hasReplied: true, isComplete: true })
    store.save()
    await play({ kind: "continue", turnId: store.current()._id })
    assert.equal(store.current().encounterId, "the-owlbear-prowls")
    assert.ok(store.current().characters.find((c) => c.id === THALBERN)!.conditions?.some((cond) => cond.id === "invisible"))
    // Round 1: Owlbear searches and fails -> summons.owlbearSearched set; stays in scene.
    delete answers.trailAction
    store.current().story.push({ kind: "roll", by: { step: "npc", character: "owlbear" }, character: "owlbear", name: "Owlbear", check: "Search (Perception)", natural: 4, modifier: 5, total: 9, dc: 15, success: false })
    for (const c of store.current().characters) Object.assign(c, { hasReplied: true, isComplete: true })
    store.save()
    await play({ kind: "continue", turnId: store.current()._id })
    assert.equal(store.current().encounterId, "the-owlbear-prowls")
    assert.equal(store.state!.adventure.worldState!.flags["summons.owlbearSearched"], true)
    // Round 2: Thalbern stays hidden and nobody attacks -> byGame answers owlbearGone -> meeting-at-the-stones.
    store.current().story.push({ kind: "narration", by: { step: "reply", character: THALBERN }, text: "Thalbern stays still." })
    for (const c of store.current().characters) Object.assign(c, { hasReplied: true, isComplete: true })
    store.save()
    await play({ kind: "continue", turnId: store.current()._id })
    assert.equal(store.current().encounterId, "meeting-at-the-stones")
    assert.equal(store.state!.adventure.worldState!.flags["summons.reachedStones"], true)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
