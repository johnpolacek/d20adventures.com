import assert from "node:assert/strict"
import { test } from "node:test"
import type { GmPorts } from "../../src/ports"
import { createExitCheck } from "../../src/services/exit-check-service"
import { answersIn, createSceneJudge, heroesAsked, judgeAsk, type JudgeTurn, sceneRecord } from "../../src/services/scene-judge-service"
import { wayOffers } from "../../src/services/way-offer"
import type { EncounterFloor } from "../../src/sheet/placement"
import type { StoryBeat } from "../../src/story/beats"
import { agreed, gmFlagsOf, judgeBlockSchema, judgedBeats, mostDecided, needsBoat, partedOn, reopened, type RuntimeJudge, type SceneCondition, sceneConditionSchema, sceneHolds, type SceneRecord, slainBeats, standingsTold, waitsOn, wayTaken } from "../../src/story/judged"

// A judged encounter (plans/judged-encounters.md): a judge says what has happened, and the game picks the way out.

const record = (over: Partial<SceneRecord> = {}): SceneRecord => ({
  worldState: { flags: {} },
  round: 1,
  roundOver: false,
  out: () => false,
  bloodied: () => false,
  attacked: () => false,
  aboard: () => undefined,
  ashore: () => undefined,
  hiddenAboard: () => undefined,
  searched: () => false,
  adriftFor: 0,
  inWater: () => undefined,
  pinned: () => false,
  has: () => false,
  ...over,
})
const says = (id: string, equals?: string): SceneCondition => ({ judged: equals ? { id, equals } : id })

test("a condition is met, not met, or waiting on a question", () => {
  const verdict = says("verdict", "magic")
  assert.equal(sceneHolds(verdict, record(), {}), undefined)
  assert.equal(sceneHolds(verdict, record(), { verdict: "magic" }), true)
  assert.equal(sceneHolds(verdict, record(), { verdict: "fake" }), false)
  // Asked and unsure is not met.
  assert.equal(sceneHolds(verdict, record(), {}, true), false)
  assert.equal(sceneHolds({ roundAtLeast: 3 }, record({ round: 2 }), {}), false)
  assert.equal(sceneHolds({ roundAtLeast: 3 }, record({ round: 3 }), {}), true)
  assert.deepEqual([false, true].map((roundOver) => sceneHolds({ roundOver: true }, record({ roundOver }), {})), [false, true])
  assert.equal(sceneHolds({ flag: "paid" }, record({ worldState: { flags: { paid: true } } }), {}), true)
})

test("one part that settles a condition leaves its questions unasked", () => {
  const stolen = { flag: "stolen" }
  const all: SceneCondition = { all: [stolen, says("noticed")] }
  assert.deepEqual(waitsOn(all, record(), {}), [], "not stolen, so whether he noticed decides nothing")
  assert.deepEqual(waitsOn(all, record({ worldState: { flags: { stolen: true } } }), {}), ["noticed"])
  const any: SceneCondition = { any: [{ attacked: "anyone" }, says("noticed")] }
  assert.deepEqual(waitsOn(any, record(), {}), ["noticed"])
  assert.deepEqual(waitsOn(any, record({ attacked: () => true }), {}), [])
})

test("what the game cannot say holds nothing, and neither does its opposite", () => {
  assert.equal(sceneHolds({ aboard: "lyra" }, record(), {}, true), undefined)
  assert.equal(sceneHolds({ not: { aboard: "lyra" } }, record(), {}, true), undefined)
  assert.equal(wayTaken([{ to: "away", when: { not: { aboard: "lyra" } } }], record(), {}, true).way, undefined)
})

test("the first way out in order wins, and only what could come before it is asked", () => {
  const ways = [
    { to: "deal", when: says("verdict", "magic") },
    { to: "fight", when: { attacked: "anyone" } as SceneCondition },
    { to: "leave", when: says("left") },
  ]
  assert.deepEqual(wayTaken(ways, record({ attacked: () => true }), {}), { way: "fight", open: ["verdict"] })
  assert.deepEqual(wayTaken(ways, record({ attacked: () => true }), { verdict: "magic" }), { way: "deal", open: [] })
  assert.deepEqual(wayTaken(ways, record({ attacked: () => true }), {}, true).way, "fight")
  assert.deepEqual(wayTaken(ways, record(), {}), { open: ["verdict", "left"] })
})

test("a condition that names two things, or a thing the game does not know, is refused", () => {
  for (const good of [{ judged: "a" }, { judged: { id: "a", equals: "b" } }, { attacked: ["x", "y"] }, { bloodied: "x" }, { notFlag: "f" }, { all: [{ out: "x" }, { any: [{ flag: "f" }] }] }])
    assert.ok(sceneConditionSchema.safeParse(good).success, JSON.stringify(good))
  for (const bad of [{ flag: "f", out: "x" }, { judged: "a", flag: "f" }, { lookedAt: "x" }, { all: [{ out: "x" }, { lookedAt: "y" }] }, { all: [] }, {}])
    assert.ok(!sceneConditionSchema.safeParse(bad).success, JSON.stringify(bad))
  assert.ok(!judgeBlockSchema.safeParse({ questions: [{ id: "two words", ask: "?", from: "x" }] }).success)
  assert.ok(!judgeBlockSchema.safeParse({ questions: [], score: 3 }).success)
})

// --- What the game records ---

const by = (step: "reply" | "roll" | "npc" | "round" | "intro", character?: string) => ({ step, ...(character ? { character } : {}) })
const person = (id: string, type: "pc" | "npc", over: object = {}) => ({ id, name: id[0].toUpperCase() + id.slice(1), type, hitPoints: 10, healthPercent: 100, initiative: 1, ...over })
const swing = (character: string, target: string, step: "roll" | "npc" | "intro" = "roll") =>
  ({ kind: "roll", by: by(step, character), character, name: character, check: "Longsword", natural: 5, total: 7, dc: 15, success: false, attack: { target } }) as unknown as StoryBeat

const ring = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]
const hull = ring(10, -10, 20, 20)
const river = ring(0, -200, 60, 200)
const floor = { solids: [], doors: [], water: [river, hull], drops: [], places: [], cast: [], party: [], spare: [], vessel: { name: "the tug", outline: hull, water: [river], down: { x: 0, y: 1 }, out: { x: 1, y: 0 } } } as unknown as EncounterFloor

test("an attack counts whether it lands or not, and by whatever means", () => {
  const seen = (...story: StoryBeat[]) => sceneRecord({ turn: { encounterId: "e", story, characters: [] } }).attacked
  assert.ok(seen(swing("lyra", "silas"))("anyone"))
  assert.ok(seen(swing("lyra", "silas"))(["silas"]))
  assert.ok(!seen(swing("lyra", "silas"))(["lyra"]))
  assert.ok(!seen(swing("lyra", "silas", "intro"))("anyone"), "a blow the intro tells is not this round's")
  const missile = { kind: "feature", by: by("reply", "lyra"), character: "lyra", name: "Magic Missile", text: "", harm: [{ target: "silas", kind: "damage", dice: [3], bonus: 1, amount: 4 }] } as unknown as StoryBeat
  assert.ok(seen(missile)(["silas"]))
  const shove = { kind: "feature", by: by("reply", "lyra"), character: "lyra", name: "Shove", target: "silas", text: "" } as unknown as StoryBeat
  assert.ok(seen(shove)(["silas"]))
  // A save against a caster's fire is the caster's attack. A fall hurts oneself.
  const burn = { ...swing("silas", "x"), attack: undefined, by: by("roll", "lyra"), spell: "Burning Hands", harm: [{ target: "silas", kind: "damage", dice: [3], bonus: 0, amount: 3 }] } as unknown as StoryBeat
  assert.ok(seen(burn)(["silas"]))
  const fall = { ...burn, by: by("reply", "silas"), spell: undefined } as unknown as StoryBeat
  assert.ok(!seen(fall)("anyone"))
  const heal = { ...missile, name: "Healing Word", harm: [{ target: "silas", kind: "healing", dice: [3], bonus: 1, amount: 4 }] } as unknown as StoryBeat
  assert.ok(!seen(heal)("anyone"))
})

test("who is out, aboard and in the water is read from the record", () => {
  const characters = [
    person("lyra", "pc", { position: { x: 5, y: 0 } }),
    person("poppen", "pc", { position: { x: 15, y: 0 }, hitPoints: 0, healthPercent: 0 }),
    person("silas", "npc", { position: { x: 15, y: 5 }, yielded: true }),
    person("reinhard", "npc", { position: { x: 15, y: 6 } }),
  ] as unknown as JudgeTurn["characters"]
  const now = sceneRecord({ turn: { encounterId: "e", story: [], characters }, floor })
  assert.deepEqual(["silas", "reinhard", "aelar"].map(now.out), [true, false, true], "one no longer in the scene is out of it")
  const hurt = sceneRecord({
    turn: {
      encounterId: "e",
      story: [],
      characters: [
        person("owlbear", "npc", { statBlock: "owlbear", hitPoints: 29, healthPercent: 49 }),
        person("healthy", "npc", { statBlock: "owlbear", hitPoints: 30, healthPercent: 51 }),
        person("bare", "pc", { hitPoints: undefined, healthPercent: 50 }),
      ] as unknown as JudgeTurn["characters"],
    },
  })
  assert.deepEqual(["owlbear", "healthy", "bare", "missing"].map(hurt.bloodied), [true, false, true, false])
  assert.equal(sceneHolds({ bloodied: "owlbear" }, hurt, {}), true)
  assert.equal(sceneHolds({ bloodied: "healthy" }, hurt, {}), false)
  assert.equal(now.inWater("lyra"), true)
  assert.equal(now.inWater("reinhard"), false)
  assert.equal(now.aboard("lyra"), false)
  assert.equal(now.aboard("reinhard"), true)
  assert.equal(now.aboard("heroes"), false, "the one hero aboard is down")
  const held = (id: string) => sceneRecord({ turn: { encounterId: "e", story: [], characters: [person("reinhard", "npc", { conditions: [{ id }] })] as unknown as JudgeTurn["characters"] } }).pinned("reinhard")
  assert.deepEqual(["grappled", "restrained", "unconscious", "incapacitated", "prone", "charmed"].map(held), [true, true, true, true, false, false])
  // Shoved over the side, one comes down beside the hull, within a rail's width of the deck.
  const beside = sceneRecord({ turn: { encounterId: "e", story: [], characters: [person("poppen", "pc", { position: { x: 9.6, y: 0 } })] as unknown as JudgeTurn["characters"] }, floor })
  assert.deepEqual([beside.inWater("poppen"), beside.aboard("poppen"), beside.aboard("heroes")], [true, false, false])
  // Over the rail and back within the round. One the last round's end told is not this round's.
  const dip = (step: "npc" | "round"): StoryBeat[] => [{ kind: "move", by: by(step, "reinhard"), character: "reinhard", path: [{ x: 15, y: 6 }, { x: 25, y: 6 }, { x: 15, y: 6 }] }]
  assert.equal(sceneRecord({ turn: { encounterId: "e", story: dip("npc"), characters }, floor }).inWater("reinhard"), true)
  assert.equal(sceneRecord({ turn: { encounterId: "e", story: dip("round"), characters }, floor }).inWater("reinhard"), false)
  assert.equal(sceneRecord({ turn: { encounterId: "e", story: [], characters } }).aboard("reinhard"), undefined)
})

test("who hides aboard a drifting boat, and who has looked for them, is read from the record", () => {
  const hid = { conditions: [{ id: "invisible", dc: 17 }] }
  const on = (x: number, over: object = {}) => ({ position: { x, y: 0 }, ...over })
  const now = (poppen: object, thalbern: object, story: StoryBeat[] = [], rounds = 2) =>
    sceneRecord({ turn: { encounterId: "e", story, drift: { x: 0, y: 0, rounds }, characters: [person("poppen", "pc", poppen), person("thalbern", "pc", thalbern), person("silas", "npc", on(15))] as unknown as JudgeTurn["characters"] }, floor })
  const rides = now(on(15, hid), on(-5))
  assert.deepEqual([rides.hiddenAboard(), rides.ashore("heroes"), rides.ashore("thalbern"), rides.ashore("poppen"), rides.ashore("silas")], [true, true, true, false, false])
  assert.equal(now(on(15), on(-5)).hiddenAboard(), false, "in plain sight")
  assert.equal(now(on(15, hid), on(15)).hiddenAboard(), false, "one of the two is seen")
  assert.equal(now(on(-5, hid), on(-5)).hiddenAboard(), false, "hidden ashore")
  assert.deepEqual([now(on(15, hid), on(15, hid)).hiddenAboard(), now(on(15, hid), on(15, hid)).ashore("heroes")], [true, false])
  assert.equal(now(on(15, hid), on(-5, { hitPoints: 0, healthPercent: 0 })).ashore("heroes"), false, "the one ashore is down")
  const look = (success: boolean) => ({ kind: "roll", by: by("npc", "silas"), character: "silas", name: "Silas", check: "Search (Perception)", natural: 5, total: 7, dc: 17, success }) as unknown as StoryBeat
  assert.deepEqual([now({}, {}, [look(false)]).searched(["silas"]), now({}, {}, [look(false)]).searched(["reinhard"]), now({}, {}, [look(true)]).searched(["silas"])], [true, false, false], "a search that finds someone is not one that found nobody")
  assert.deepEqual([1, 2, 3].map((n) => sceneHolds({ adriftFor: 2 }, now({}, {}, [], n), {})), [false, true, true])
  assert.deepEqual(sceneHolds({ hiddenAboard: "heroes" }, sceneRecord({ turn: { encounterId: "e", story: [], characters: [] } }), {}, true), undefined, "no boat")
})

// --- The judge ---

const judge: RuntimeJudge = {
  questions: [
    { id: "verdict", ask: "What has Lyra told the buyer the crate is?", from: "x", choices: { magic: "She has said it is magical.", fake: "She has said it is a fake." } },
    { id: "noticed", ask: "Has anyone aboard noticed the watcher?", from: "x" },
    { id: "pays", ask: "Does Silas pay?", from: "x", choices: { pay: "He pays.", refuse: "He refuses." }, canChange: true },
  ],
  ways: [
    { to: "deal", when: { judged: { id: "verdict", equals: "magic" } } },
    { to: "fake", when: { judged: { id: "verdict", equals: "fake" } } },
    { to: "brawl", when: { any: [{ attacked: "anyone" }, { judged: "noticed" }] } },
  ],
}
const line = (text: string, speaker = "lyra") => ({ kind: "line", by: by("reply", speaker), speaker, text }) as unknown as StoryBeat
const intro = { kind: "narration", by: by("intro"), text: "A crate waits on the pier. Lyra calls it magical in the sign on its lid." } as unknown as StoryBeat
const scene = { id: "pier", adventureId: "a", title: "The Pier", sections: { gmNotes: "SECRET: the crate is a fake." }, npcRefs: [], transitions: [{ fromEncounterId: "pier", toEncounterId: "deal", condition: "Lyra says it is magical." }], judge } as never

let turns = 0
const turnOf = (story: StoryBeat[], over: Partial<JudgeTurn> = {}): JudgeTurn => ({ id: `t${++turns}`, encounterId: "pier", order: 1, story, characters: [person("lyra", "pc"), person("silas", "npc")] as never, ...over })
function court(...replies: unknown[]) {
  const asked: string[] = []
  const ports = {
    content: {},
    llm: {
      generateObject: async ({ prompt }: { prompt: string }) => {
        asked.push(prompt)
        const reply = replies.shift()
        if (reply instanceof Error || reply === undefined) throw reply ?? new Error("asked once too often")
        return { object: reply }
      },
    },
  } as unknown as GmPorts
  return { asked, ports, judged: createSceneJudge(ports) }
}
const open = ["deal", "fake", "brawl"]
const none = { beat: 0, answer: "not yet" }

test("the judge reads the round by beat, and neither the GM's secrets nor the player's bare wishes", () => {
  const story = [intro, { kind: "reply", by: by("reply", "lyra"), character: "lyra", text: "I tell them it's magic!" } as StoryBeat, line("I must look closer."), line("Well?", "silas")]
  const { opening, round } = judgedBeats(story)
  assert.equal(opening.length, 1)
  assert.equal(round.length, 2)
  const { prompt, beats, schema } = judgeAsk({ encounter: scene, turn: turnOf(story), questions: judge.questions })
  assert.equal(beats, 2)
  assert.match(prompt, /1\. Lyra: "I must look closer\."\n2\. Silas: "Well\?"/)
  assert.doesNotMatch(prompt, /SECRET|it's magic!/)
  assert.ok(prompt.indexOf("A crate waits") < prompt.indexOf("This round so far"))
  assert.ok(schema.safeParse({ verdict: none, noticed: none, pays: { beat: 1, answer: "pay" } }).success)
  assert.ok(!schema.safeParse({ verdict: { beat: 1, answer: "perhaps" }, noticed: none, pays: none }).success)
})

test("someone's word settles a question that is marked for it, and no other", () => {
  const turn = turnOf([line("You will have your payment.", "silas")])
  const plain = judgeAsk({ encounter: scene, turn, questions: judge.questions }).prompt
  assert.doesNotMatch(plain, /word settles/)
  const marked = judgeAsk({ encounter: scene, turn, questions: judge.questions.map((question) => (question.id === "pays" ? { ...question, byWord: true as const } : question)) }).prompt
  assert.match(marked, /"refuse": He refuses\.\n  Their word settles this one/)
  assert.match(marked, /is not the deed, except where a question says their word settles it/)
  assert.equal(marked.match(/Their word settles this one/g)?.length, 1)
  const alone = judgeAsk({ encounter: scene, turn, questions: [{ ...judge.questions[2], byWord: true }] }).prompt
  assert.doesNotMatch(alone, /is not the deed/, "nothing asked here is a deed")
  assert.ok(judgeBlockSchema.safeParse({ questions: [{ id: "pays", ask: "Does he?", from: "x", byWord: true }] }).success)
})

test("an unsure answer, or one that points at no beat, settles nothing", () => {
  const reply = { verdict: { beat: 9, answer: "magic" }, noticed: { beat: 0, answer: "yes" }, pays: { beat: 2, answer: "not yet" } }
  assert.deepEqual(answersIn(reply, judge.questions, 3), {})
  assert.deepEqual(answersIn({ ...reply, verdict: { beat: 3, answer: "magic" } }, judge.questions, 3), { verdict: "magic" })
})

test("the game picks the way out from the answers, and asks only what bears on it", async () => {
  const { judged, asked } = court({ verdict: { beat: 1, answer: "magic" }, noticed: none })
  const verdict = await judged({ encounter: scene, turn: turnOf([intro, line("It is real power.")]), open })
  assert.equal(verdict?.way, "deal")
  assert.deepEqual(verdict?.judged, { verdict: "magic" })
  assert.doesNotMatch(asked[0], /Does Silas pay/)
})

test("what the record settles is not asked, and a way the world closes is not taken", async () => {
  const facts = court()
  const only = { ...(scene as object), judge: { questions: [], ways: [{ to: "brawl", when: { attacked: "anyone" } }] } } as never
  assert.equal((await facts.judged({ encounter: only, turn: turnOf([swing("lyra", "silas")]), open }))?.way, "brawl")
  assert.equal((await facts.judged({ encounter: only, turn: turnOf([line("Hello.")]), open }))?.way, undefined)
  assert.equal(facts.asked.length, 0)
  const closed = court({ verdict: { beat: 1, answer: "magic" }, noticed: none })
  assert.equal((await closed.judged({ encounter: scene, turn: turnOf([line("It is real power.")]), open: ["fake", "brawl"] }))?.way, undefined)
})

test("a hero warned of a death in one round dies by going on in a later one, and nobody else does", async () => {
  const asks = (id: string) => ({ id, ask: `Is {hero} ${id}?`, from: "x", eachHero: true as const })
  const deadly = { ...judge, questions: [...judge.questions, asks("warned"), asks("goesOn")], deaths: [{ warned: "warned", goesOn: "goesOn", told: "{hero} falls.", heard: "{hero} is gone." }] }
  const woods = { ...(scene as object), judge: deadly } as never
  const characters = [person("lyra", "pc"), person("thalbern", "pc"), person("silas", "npc")] as never
  const yes = { beat: 1, answer: "yes" }
  const ask = async (turn: JudgeTurn, final: boolean, answers: object) => {
    const { judged, asked } = court({ verdict: none, noticed: none, ...answers })
    return { verdict: await judged({ encounter: woods, turn, open, final }), asked: asked[0].match(/^- (warned|goesOn)_\w+(?=:)/gm) }
  }
  const midRound = await ask(turnOf([line("North, then.", "thalbern")], { characters }), false, {})
  assert.deepEqual([midRound.asked, midRound.verdict?.slain], [null, undefined], "asked only as a round ends")
  const first = await ask(turnOf([line("North, then.", "thalbern")], { characters }), true, { warned_lyra: none, warned_thalbern: yes })
  assert.deepEqual(first.asked, ["- warned_lyra", "- warned_thalbern"], "what comes after the warning waits a round")
  assert.equal(first.verdict?.slain, undefined)
  assert.equal(first.verdict?.judged.warned_thalbern, "yes")
  const second = { characters, judged: first.verdict?.judged }
  const turnedBack = await ask(turnOf([line("No further.", "thalbern")], second), true, { warned_lyra: yes, goesOn_thalbern: none })
  assert.deepEqual(turnedBack.asked, ["- warned_lyra", "- goesOn_thalbern"])
  assert.equal(turnedBack.verdict?.slain, undefined)
  // The round would have ended the scene, and the others hear of the death first.
  const goneOn = await ask(turnOf([line("I go on. It is magical.", "thalbern")], second), true, { verdict: { beat: 1, answer: "magic" }, warned_lyra: yes, goesOn_thalbern: yes })
  assert.deepEqual(goneOn.verdict?.slain?.map(({ id }) => id), ["thalbern"])
  assert.equal(goneOn.verdict?.way, undefined)
  const named = [{ id: "thalbern", name: "Thalbern Wintersgale" }]
  const beats = slainBeats(goneOn.verdict!.slain!, named, true)
  assert.deepEqual(beats.map((beat) => [beat.kind, "text" in beat && beat.text, "private" in beat]), [["action", "Thalbern falls.", true], ["narration", "Thalbern is gone.", false]])
  assert.equal(slainBeats(goneOn.verdict!.slain!, named, false).length, 1, "nobody is left to hear it")
})

test("a story already judged is not judged again, and what it settled holds as the round goes on", async () => {
  const { judged, asked } = court({ verdict: none, noticed: { beat: 1, answer: "yes" } })
  const turn = turnOf([line("Who goes there?", "silas")])
  assert.equal((await judged({ encounter: scene, turn, open }))?.way, "brawl")
  assert.equal((await judged({ encounter: scene, turn, open, final: true }))?.way, "brawl")
  assert.equal(asked.length, 1)
  // The story grew. `noticed` is settled, and `verdict` could still put another way before it.
  const more = court({ verdict: { beat: 2, answer: "fake" } })
  const later = await more.judged({ encounter: scene, turn: { ...turn, story: [...turn.story, line("It is a fake.")] }, open, final: true })
  assert.equal(later?.way, "fake")
  assert.deepEqual(later?.judged, { noticed: "yes", verdict: "fake" })
  assert.doesNotMatch(more.asked[0], /noticed: Has anyone/)
  assert.match(more.asked[0], /Answered already in this scene:\n- Has anyone aboard noticed the watcher\? yes/)
  // A player takes their last words back, and the round is judged afresh.
  const again = court({ verdict: none, noticed: none })
  assert.equal((await again.judged({ encounter: scene, turn, open, final: true }))?.way, undefined)
})

test("answers come with the turn from round to round, and one who can change their mind is asked again", async () => {
  const pays = { ...(scene as object), judge: { questions: [judge.questions[2]], ways: [{ to: "deal", when: { judged: { id: "pays", equals: "pay" } } }] } } as never
  const same = court({ pays: none })
  const still = await same.judged({ encounter: pays, turn: turnOf([line("Think on it.")], { judged: { pays: "refuse" } }), open })
  assert.deepEqual(still?.judged, { pays: "refuse" })
  assert.match(same.asked[0], /It stands at "refuse"/)
  const turned = court({ pays: { beat: 1, answer: "pay" } })
  assert.equal((await turned.judged({ encounter: pays, turn: turnOf([line("Very well.", "silas")], { judged: { pays: "refuse" } }), open }))?.way, "deal")
  // One who cannot is not.
  const settled = court({ noticed: none })
  await settled.judged({ encounter: scene, turn: turnOf([line("Hm.")], { judged: { verdict: "fake" } }), open: ["deal", "brawl"] })
  assert.doesNotMatch(settled.asked[0], /verdict: What has Lyra/)
})

test("a question asked of each hero is answered once they agree, by the game's own count", async () => {
  const road = { id: "wayOn", ask: "Where has {hero} chosen to go?", from: "x", choices: { road: "By road.", river: "By river." }, eachHero: true as const }
  const fork = { ...(scene as object), judge: { questions: [road], ways: [{ to: "deal", when: says("wayOn", "road") }, { to: "fake", when: says("wayOn", "river") }] } } as never
  const party = [person("lyra", "pc"), person("poppen", "pc"), person("silas", "npc")] as never
  const at = (story: StoryBeat[], judged = {}, characters = party) => ({ encounter: fork, turn: turnOf(story, { characters, judged }), open, final: true })
  const one = court({ wayOn_lyra: { beat: 1, answer: "road" }, wayOn_poppen: none })
  const first = await one.judged(at([line("The road.")]))
  assert.equal(first?.way, undefined)
  assert.deepEqual(first?.judged, { wayOn_lyra: "road" }, "what one hero said is kept for the round after")
  assert.match(one.asked[0], /wayOn_lyra: Where has lyra chosen/i)
  assert.doesNotMatch(one.asked[0], /wayOn_silas|\{hero\}/)
  const both = court({ wayOn_lyra: none, wayOn_poppen: { beat: 1, answer: "road" } })
  const second = await both.judged(at([line("I'm coming.", "poppen")], first?.judged))
  assert.equal(second?.way, "deal")
  assert.match(both.asked[0], /It stands at "road"/)
  // One who changes their mind parts the party again, and one who cannot answer is not waited for.
  const parted = court({ wayOn_lyra: { beat: 1, answer: "river" }, wayOn_poppen: none })
  assert.equal((await parted.judged(at([line("No, the river.")], second?.judged)))?.way, undefined)
  const down = [person("lyra", "pc"), person("poppen", "pc", { currentHp: 0, dead: true })] as never
  assert.equal((await court({ wayOn_lyra: { beat: 1, answer: "river" } }).judged(at([line("The river, then.")], {}, down)))?.way, "fake")
  assert.deepEqual(agreed([road], [], { wayOn: "road" }), {})
})

const wayOn = { id: "wayOn", ask: "Where has {hero} chosen to go?", from: "x", choices: { road: "By road.", river: "By river." }, eachHero: true as const, byWord: true as const, offer: { road: "take the road", river: "go down the river" } }
const crossroads = { ...(scene as object), judge: { questions: [wayOn], ways: [{ to: "deal", when: says("wayOn", "road") }, { to: "fake", when: says("wayOn", "river") }] } } as never
const three = (over: object = {}) => [person("lyra", "pc"), person("poppen", "pc", over), person("thalbern", "pc")] as never
const clicks = (character: string, answer: string) => ({ kind: "reply", by: by("reply", character), character, text: "I’ll come with you.", pick: { question: "wayOn", answer } }) as unknown as StoryBeat

test("a hero is offered the ways others have chosen, and only those", () => {
  const offers = (judged: Record<string, string>, story: StoryBeat[] = [], characters = three(), mode: "exploration" | "combat" = "exploration") =>
    wayOffers(crossroads, { ...turnOf(story, { characters, judged }), mode })
  assert.deepEqual(offers({}), {}, "nobody has chosen, so nothing is pushed on anyone")
  assert.deepEqual(offers({ wayOn_lyra: "road", wayOn_thalbern: "road" }), {
    poppen: { question: "wayOn", options: [{ answer: "road", with: ["lyra", "thalbern"], way: "Take the road", text: "I’ll come with you. Let’s take the road." }] },
  })
  // A party of two minds: the one yet to choose sees both ways, the more chosen first, and the others see each other's.
  const four = [...(three() as unknown as object[]), person("marta", "pc")] as never
  const split = offers({ wayOn_lyra: "river", wayOn_thalbern: "road", wayOn_marta: "road" }, [], four)
  assert.deepEqual(split.poppen.options.map((option) => option.answer), ["road", "river"])
  assert.deepEqual(split.lyra.options.map((option) => option.with), [["thalbern", "marta"]])
  assert.deepEqual(split.thalbern.options.map((option) => option.answer), ["river"])
  // A click this round counts at once, before any judge is asked.
  assert.deepEqual(Object.keys(offers({}, [clicks("lyra", "road")])), ["poppen", "thalbern"])
  // Not in a fight, not to an AI companion, and not where the author wrote no words for it.
  assert.deepEqual(offers({ wayOn_lyra: "road" }, [], three(), "combat"), {})
  assert.deepEqual(Object.keys(offers({ wayOn_lyra: "road" }, [], three({ controlledBy: "ai" }))), ["thalbern"])
  assert.deepEqual(wayOffers({ ...(crossroads as object), judge: { questions: [{ ...wayOn, offer: undefined }], ways: [] } } as never, turnOf([], { characters: three(), judged: { wayOn_lyra: "road" } })), {})
  assert.deepEqual(wayOffers(undefined, turnOf([])), {})
})

test("a click is an exact answer, so the judge is not asked about it", async () => {
  const at = (story: StoryBeat[], judged = {}) => ({ encounter: crossroads, turn: turnOf(story, { characters: three(), judged }), open, final: true })
  const some = court({ wayOn_lyra: none, wayOn_thalbern: none })
  const agreedNow = await some.judged(at([clicks("poppen", "road"), line("Good.", "poppen")], { wayOn_lyra: "road", wayOn_thalbern: "road" }))
  assert.equal(agreedNow?.way, "deal")
  assert.equal(agreedNow?.judged.wayOn_poppen, "road")
  assert.doesNotMatch(some.asked[0], /- wayOn_poppen:/)
  // Everyone clicked, so nothing is asked at all.
  const all = court()
  assert.equal((await all.judged(at([clicks("lyra", "river"), clicks("poppen", "river"), clicks("thalbern", "river"), line("Off we go.")])))?.way, "fake")
  assert.equal(all.asked.length, 0)
  // Words said after a click are read again, and may change it.
  const back = court({ wayOn_lyra: none, wayOn_poppen: { beat: 2, answer: "river" }, wayOn_thalbern: none })
  const typed = { kind: "reply", by: by("reply", "poppen"), character: "poppen", text: "No, the river." } as unknown as StoryBeat
  const changed = await back.judged(at([clicks("poppen", "road"), line("Good.", "poppen"), typed, line("No, the river.", "poppen")], { wayOn_lyra: "road", wayOn_thalbern: "road" }))
  assert.equal(changed?.way, undefined)
  assert.equal(changed?.judged.wayOn_poppen, "river")
  // An answer the question does not have is no answer.
  const odd = court({ wayOn_lyra: none, wayOn_poppen: none, wayOn_thalbern: none })
  assert.equal((await odd.judged(at([clicks("poppen", "sky"), line("Up.")])))?.judged.wayOn_poppen, undefined)
  assert.match(odd.asked[0], /- wayOn_poppen:/)
})

// --- Most decide ---

const most = { ...wayOn, mostDecide: true as const }
const parting = { ...(scene as object), judge: { questions: [most], ways: [{ to: "deal", when: says("wayOn", "road") }, { to: "fake", when: says("wayOn", "river") }] } } as never
const party = (...ids: string[]) => ids.map((id) => person(id, "pc")) as never
/** A round of that scene played out, each hero's choice in it as the judge hears it. */
const roundOf = async (heroes: string[], chosen: Record<string, string>, before: Record<string, string> = {}, final = true) => {
  const replies = Object.fromEntries(heroes.map((id) => [`wayOn_${id}`, chosen[id] ? { beat: 1, answer: chosen[id] } : none]))
  const { judged, asked } = court(replies)
  const verdict = (await judged({ encounter: parting, turn: turnOf([line("Well?")], { characters: party(...heroes), judged: before }), open, final }))!
  return { ...verdict, asked }
}
const THREE = ["lyra", "poppen", "thalbern"]

test("most of the heroes decide, a round after they are told so, and one who chose otherwise parts from them", async () => {
  const first = await roundOf(THREE, { lyra: "road", poppen: "river", thalbern: "road" })
  assert.equal(first.way, undefined, "the third has a round to come along")
  assert.deepEqual(first.told, ["The party is ready to take the road. Anyone with other plans may still say so, and go their own way."])
  const second = await roundOf(THREE, {}, first.judged)
  assert.deepEqual([second.way, second.told, second.parted], ["deal", undefined, [{ id: "poppen", to: "fake" }]])
  // Coming along after all, nobody parts.
  const along = await roundOf(THREE, { poppen: "road" }, first.judged)
  assert.deepEqual([along.way, along.parted], ["deal", undefined])
  // With everyone of one mind there is nothing to wait for.
  const one = await roundOf(THREE, { lyra: "road", poppen: "road", thalbern: "road" })
  assert.deepEqual([one.way, one.told, one.parted], ["deal", undefined, undefined])
})

test("one who never says goes along with the rest", async () => {
  for (const heroes of [THREE, ["lyra", "thalbern"]]) {
    const chosen = heroes.length === 3 ? { lyra: "road", thalbern: "road" } : { lyra: "road" }
    const first = await roundOf(heroes, chosen)
    assert.deepEqual([first.way, first.told?.length], [undefined, 1])
    const second = await roundOf(heroes, {}, first.judged)
    assert.deepEqual([second.way, second.parted], ["deal", undefined], `${heroes.length} heroes`)
  }
  // One of three has not spoken for the others.
  const alone = await roundOf(THREE, { lyra: "road" })
  assert.deepEqual([alone.told, alone.judged], [undefined, { wayOn_lyra: "road" }])
  assert.equal((await roundOf(THREE, {}, alone.judged)).way, undefined)
})

test("nobody parts over an answer that stays, and one who stays while most set out has an ending", async () => {
  const camp = { ...most, choices: { ...most.choices, wait: "Nowhere yet." }, offer: { ...most.offer, wait: "wait here" }, stays: { wait: "fake" } }
  const ways = [{ to: "deal", when: says("wayOn", "road") }, { to: "night", when: says("wayOn", "wait") }]
  const heroes = THREE.map((id) => ({ id }))
  const waits = { wayOn_lyra: "wait", wayOn_thalbern: "wait", wayOn_poppen: "road" }
  const { answers, told } = mostDecided([camp], heroes, waits)
  assert.deepEqual(told, ["The party is ready to wait here. Nobody sets out until most of them agree to."])
  assert.ok(standingsTold([camp]).has(told[0]), "and the judge is not shown it")
  const settled = mostDecided([camp], heroes, answers).answers
  assert.equal(settled.wayOn, "wait")
  assert.deepEqual(partedOn({ questions: [camp], ways } as never, "night", heroes, settled), [])
  assert.deepEqual(partedOn({ questions: [camp], ways } as never, "deal", heroes, { wayOn: "road", wayOn_lyra: "road", wayOn_poppen: "wait" }), [{ id: "poppen", to: "fake" }])
})

test("a flag the scene sets walks its people where it says, once", async () => {
  const moves = [{ who: "silas", to: "pier" }]
  const walking = { ...(scene as object), judge: { questions: [wayOn], sets: [{ when: { roundOver: true }, setFlags: { come: true }, moves, tells: "They come." }], ways: [{ to: "deal", when: says("wayOn", "road") }] } } as never
  const ended = async (flags: Record<string, boolean>) => {
    const { judged } = court({ wayOn_lyra: none, wayOn_poppen: none, wayOn_thalbern: none })
    return judged({ encounter: walking, turn: turnOf([line("Hm.")], { characters: three() }), open, final: true, worldState: { flags } })
  }
  const verdict = await ended({})
  assert.deepEqual([verdict?.moves, verdict?.told], [moves, ["They come."]])
  assert.equal((await ended({ come: true }))?.moves, undefined)
})

test("a party split down the middle is told so once, and waits", async () => {
  const two = ["lyra", "thalbern"]
  const first = await roundOf(two, { lyra: "road", thalbern: "river" })
  assert.deepEqual([first.way, first.told], [undefined, ["The party is split over where to go. Nobody sets out until most of them agree."]])
  const second = await roundOf(two, {}, first.judged)
  assert.deepEqual([second.way, second.told], [undefined, undefined])
  assert.equal((await roundOf(two, { thalbern: "road" }, second.judged)).way, "deal")
  // Two and two, one each of three, and two against one and one: none of them is most.
  for (const chosen of [["road", "road", "river", "river"], ["road", "road", "river", "away"]]) {
    const four = ["a", "b", "c", "d"]
    const wide = { ...most, choices: { ...most.choices, away: "Away." }, offer: { ...most.offer, away: "walk away" } }
    const answers = Object.fromEntries(four.map((id, i) => [`wayOn_${id}`, chosen[i]]))
    assert.match(mostDecided([wide], four.map((id) => ({ id })), answers).told.join(), /split/)
  }
})

test("a new majority gives the others a round of its own, and one that breaks up is forgotten", async () => {
  const first = await roundOf(THREE, { lyra: "road", thalbern: "road" })
  const turned = await roundOf(THREE, { lyra: "river", poppen: "river" }, first.judged)
  assert.deepEqual([turned.way, turned.told?.[0].includes("go down the river")], [undefined, true])
  assert.deepEqual((await roundOf(THREE, {}, turned.judged)).parted, [{ id: "thalbern", to: "deal" }])
  const broken = await roundOf(THREE, { lyra: "river" }, first.judged)
  assert.deepEqual([broken.way, broken.told], [undefined, undefined])
  assert.deepEqual(broken.judged, { wayOn_lyra: "river", wayOn_thalbern: "road" })
})

test("only a round's end counts heads, and a round's end asked for twice counts them once", async () => {
  const before = (await roundOf(THREE, { lyra: "road", thalbern: "road" })).judged
  assert.equal((await roundOf(THREE, {}, before, false)).way, undefined, "the others are still to have their turn")
  const { judged } = court({ wayOn_lyra: { beat: 1, answer: "road" }, wayOn_poppen: none, wayOn_thalbern: { beat: 1, answer: "road" } })
  const at = { encounter: parting, turn: turnOf([line("The road.")], { characters: three() }), open, final: true }
  const first = await judged(at)
  // The game master could not be reached, say, and the round is ended again.
  assert.deepEqual(await judged(at), first)
})

test("what the game tells of a majority is no hero's word to the judge", async () => {
  const first = await roundOf(THREE, { lyra: "road", thalbern: "road" })
  const { judged, asked } = court({ wayOn_lyra: none, wayOn_poppen: none, wayOn_thalbern: none })
  const told = { kind: "narration", by: { step: "round" }, text: first.told![0] } as unknown as StoryBeat
  await judged({ encounter: parting, turn: turnOf([told, line("Hm.")], { characters: three(), judged: first.judged }), open, final: true })
  assert.doesNotMatch(asked[0], /The party is ready/)
  assert.match(asked[0], /^1\. .*Hm\./m)
  assert.doesNotMatch(asked[0], /_most|not yet \(/)
})

test("an answer reopened takes its majority with it, and a question without the mark still waits for everyone", () => {
  const heroes = THREE.map((id) => ({ id }))
  const stood = mostDecided([most], heroes, { wayOn_lyra: "road", wayOn_thalbern: "road" }).answers
  assert.deepEqual(reopened([{ when: says("x"), setFlags: {}, reopens: { id: "wayOn", equals: "road" } }], stood), {})
  assert.deepEqual(mostDecided([wayOn], heroes, { wayOn_lyra: "road", wayOn_thalbern: "road" }), { answers: { wayOn_lyra: "road", wayOn_thalbern: "road" }, told: [] })
})

test("AI companions go where the players do, and speak for the party only with no player in it", () => {
  const ids = (characters: unknown[]) => heroesAsked(characters as never).map((hero) => hero.id)
  const ai = { controlledBy: "ai" }
  assert.deepEqual(ids([person("lyra", "pc"), person("poppen", "pc", ai), person("silas", "npc")]), ["lyra"])
  assert.deepEqual(ids([person("lyra", "pc", ai), person("poppen", "pc", ai)]), ["lyra", "poppen"])
  assert.deepEqual(ids([person("lyra", "pc", { fled: true }), person("poppen", "pc", ai)]), ["poppen"])
})

test("one who rides apart has no say in where the others go, and is asked about alone as the round ends", async () => {
  const off = { id: "offBoat", ask: "Has {hero} left the tug?", from: "x", eachRider: true as const }
  const bank = { ...(crossroads as object), stowaways: { flag: "rides", opens: "{hero} waits.", ashore: "bank" }, judge: { questions: [wayOn, off], ways: [{ to: "deal", when: says("wayOn", "road") }] } } as never
  const at = { position: { x: 0, y: 0 } }
  const party = [person("lyra", "pc", at), person("poppen", "pc"), person("thalbern", "pc", at)] as never
  const turn = turnOf([line("The road, all of us.")], { characters: party })
  assert.deepEqual(heroesAsked(party).map((hero) => hero.id), ["lyra", "thalbern"])
  const during = court({ wayOn_lyra: none, wayOn_thalbern: none })
  await during.judged({ encounter: bank, turn, open })
  assert.doesNotMatch(during.asked[0], /wayOn_poppen|offBoat/)
  const ends = court({ wayOn_lyra: { beat: 1, answer: "road" }, wayOn_thalbern: { beat: 1, answer: "road" }, offBoat_poppen: { beat: 1, answer: "yes" } })
  const verdict = await ends.judged({ encounter: bank, turn: { ...turn, story: [...turn.story, line("Aye.", "thalbern")] }, open, final: true })
  assert.equal(verdict?.way, "deal", "and nobody waits on the rider")
  assert.equal(verdict?.judged.offBoat_poppen, "yes")
  assert.match(ends.asked[0], /offBoat_poppen: Has Poppen left the tug\?/)
  assert.match(ends.asked[0], /Poppen[^\n;]*away from the others/)
  // With nobody riding, it is never asked.
  const ashore = court({ wayOn_lyra: none, wayOn_poppen: none, wayOn_thalbern: none })
  await ashore.judged({ encounter: bank, turn: turnOf([line("Well?")], { characters: three() }), open, final: true })
  assert.doesNotMatch(ashore.asked[0], /offBoat/)
  assert.ok(!judgeBlockSchema.safeParse({ questions: [{ ...off, eachHero: true }] }).success)
})

test("the scene sets its own flags as the round ends, asking what they wait on", async () => {
  const sets = { ...(scene as object), judge: { questions: [judge.questions[1]], ways: [{ to: "brawl", when: { attacked: "anyone" } }], sets: [{ when: { judged: "noticed" }, setFlags: { alarm: true } }] }, settableFlags: ["alarm", "mood"] }
  const { judged, asked } = court({ noticed: { beat: 1, answer: "yes" } })
  const turn = turnOf([line("Who goes there?", "silas")])
  assert.deepEqual((await judged({ encounter: sets as never, turn, open }))?.setFlags, {})
  assert.equal(asked.length, 0, "no way out waits on it, so the round is not held up to ask")
  assert.deepEqual((await judged({ encounter: sets as never, turn, open, final: true }))?.setFlags, { alarm: true })
  assert.deepEqual(gmFlagsOf(sets as never), ["mood"], "the GM may not set it too")
  assert.deepEqual(gmFlagsOf(sets as never, false), ["alarm", "mood"])
})

test("a round limit holds as that round ends, and not as it begins", async () => {
  const fuse = { ...(scene as object), judge: { questions: [], ways: [{ to: "brawl", when: { roundAtLeast: 2 } }] } }
  const { judged } = court({})
  const turn = { ...turnOf([line("It is still burning.")]), order: 2 }
  const priorTurns = [{ encounterId: turn.encounterId, story: [line("A fuse is lit.")], order: 1 }]
  assert.equal((await judged({ encounter: fuse as never, turn, open, priorTurns }))?.way, undefined, "the second round is still being played")
  assert.equal((await judged({ encounter: fuse as never, turn, open, priorTurns, final: true }))?.way, "brawl")
})

test("a round with nothing told in it is not asked about", async () => {
  const { judged, asked } = court({ verdict: { beat: 1, answer: "magic" } })
  assert.equal((await judged({ encounter: scene, turn: turnOf([]), open, final: true }))?.way, undefined)
  assert.equal(asked.length, 0)
})

test("a flag that already stands is not asked about again", async () => {
  const sets = { ...(scene as object), judge: { questions: [judge.questions[1]], ways: [], sets: [{ when: { judged: "noticed" }, setFlags: { alarm: true } }] } }
  const { judged, asked } = court({ noticed: { beat: 1, answer: "yes" } })
  const at = { encounter: sets as never, turn: turnOf([line("Who goes there?", "silas")]), open, final: true }
  await judged({ ...at, worldState: { flags: { alarm: true } } as never })
  assert.equal(asked.length, 0)
  await judged(at)
  assert.equal(asked.length, 1)
})

test("a judge that cannot be asked lets the round play on, but not end", async () => {
  const quiet = console.warn
  console.warn = () => {}
  try {
    const { judged } = court(new Error("down"), new Error("down"))
    const turn = turnOf([line("It is real power.")])
    assert.equal((await judged({ encounter: scene, turn, open }))?.way, undefined)
    await assert.rejects(() => judged({ encounter: scene, turn, open, final: true }), /down/)
  } finally {
    console.warn = quiet
  }
})

test("a solution nobody wrote still leads somewhere, once the dice have backed it", async () => {
  const goal = { ...(scene as object), objective: "Get the crate." } as never
  const improvised = { destinationId: "deal", backing: "roll", summary: "Lyra talked the crew into handing it over." }
  const won = { kind: "roll", by: by("roll", "lyra"), character: "lyra", name: "Lyra", check: "Persuasion", natural: 18, total: 21, dc: 15, success: true } as unknown as StoryBeat
  const backed = court({ verdict: none, noticed: none, improvised })
  const verdict = await backed.judged({ encounter: goal, turn: turnOf([won]), open })
  assert.equal(verdict?.way, "deal")
  assert.equal(verdict?.improvised?.accepted, true)
  // Nothing settled, so it is not offered. And a listed way goes before it.
  const talk = court({ verdict: none, noticed: none })
  await talk.judged({ encounter: goal, turn: turnOf([line("Give it to me.")]), open })
  assert.doesNotMatch(talk.asked[0], /improvised/)
  const both = court({ verdict: { beat: 2, answer: "fake" }, noticed: none, improvised })
  assert.equal((await both.judged({ encounter: goal, turn: turnOf([won, line("It is a fake.")]), open }))?.way, "fake")
})

test("a scene that asks who is aboard is judged only where there is a boat", async () => {
  const boat = { ...(scene as object), judge: { questions: [], ways: [{ to: "brawl", when: { not: { aboard: "heroes" } } }] } } as never as { judge: RuntimeJudge }
  assert.ok(needsBoat(boat.judge))
  assert.ok(!needsBoat(judge))
  const { judged } = court()
  assert.equal(await judged({ encounter: boat as never, turn: turnOf([line("Off we go.")]), open }), undefined)
  const ashore = turnOf([line("Off we go.")], { characters: [person("lyra", "pc", { position: { x: 5, y: 0 } })] as never })
  assert.equal((await judged({ encounter: boat as never, turn: ashore, open, floor }))?.way, "brawl")
})

test("the exit check ends a judged round on the game's own pick, and holds one the party must gather for", async () => {
  const way = (toEncounterId: string, focus = false) => ({ fromEncounterId: "pier", toEncounterId, condition: "x", sourceText: "", publishResolved: true, ...(focus ? { focus: true } : {}) })
  const met = async (reply: unknown, focus = false) => {
    const { ports, asked } = court(reply)
    const artifacts = { manifest: {}, encounters: { pier: scene }, graph: { encounterTransitions: [way("deal", focus), way("fake"), way("brawl")] } }
    Object.assign(ports, { content: { isWikiAdventure: () => true, loadWikiRuntime: async () => ({ artifacts }) } })
    return { met: await createExitCheck(ports)({ settingId: "s", planId: "p", turn: turnOf([intro, line("It is real power.")]) }), asked }
  }
  assert.equal((await met({ verdict: { beat: 1, answer: "magic" }, noticed: none })).met, true)
  assert.equal((await met({ verdict: none, noticed: none })).met, false)
  assert.equal((await met({ verdict: { beat: 1, answer: "magic" }, noticed: none }, true)).met, false)
})

test("a flag that reopens an answer puts that one back to be given again, once, and leaves the others", async () => {
  const warned = { id: "warned", ask: "Have they been told?", from: "x" }
  const rapids = {
    ...(scene as object),
    judge: {
      questions: [wayOn, warned],
      ways: [{ to: "deal", when: says("wayOn", "road") }, { to: "fake", when: { all: [says("wayOn", "river"), { flag: "warned" }] } }],
      sets: [{ when: { judged: "warned" }, setFlags: { warned: true }, reopens: { id: "wayOn", equals: "river" } }],
    },
  } as never
  const at = (story: StoryBeat[], judged = {}, flags = {}, final = true) => ({ encounter: rapids, turn: turnOf(story, { characters: three(), judged }), worldState: { flags } as never, open, final })
  const [river, yes] = [{ beat: 1, answer: "river" }, { beat: 1, answer: "yes" }]
  const all = { wayOn_lyra: river, wayOn_poppen: river, wayOn_thalbern: river }
  // Nobody has told them yet, so what they chose stands and the scene waits to be told.
  const untold = await court({ ...all, warned: none }).judged(at([line("The river.")]))
  assert.deepEqual([untold?.way, untold?.judged.wayOn, untold?.setFlags], [undefined, "river", {}])
  const told = await court({ ...all, wayOn_poppen: { beat: 1, answer: "road" }, warned: yes }).judged(at([line("The river. There are rapids.")]))
  assert.deepEqual(told?.setFlags, { warned: true })
  assert.deepEqual(told?.judged, { wayOn_poppen: "road", warned: "yes" }, "the road stands, and the river is to be chosen again")
  const early = await court({ ...all, warned: yes }).judged(at([line("The river. There are rapids.")], {}, {}, false))
  assert.deepEqual([early?.way, early?.judged.wayOn], [undefined, "river"], "nothing is set before the round ends")
  // Told, they hesitate, and nothing holds them to what they said before.
  const flags = { warned: true }
  const unsure = { wayOn_lyra: none, wayOn_poppen: none, wayOn_thalbern: none }
  const both = await court({ ...all, warned: yes }).judged(at([line("The river. There are rapids.")]))
  assert.equal((await court(unsure).judged(at([line("Let me think.")], both?.judged, flags)))?.way, undefined)
  assert.equal((await court(all).judged(at([line("The river all the same.")], both?.judged, flags)))?.way, "fake")
  const kept = await court({ ...all, wayOn_thalbern: none }).judged(at([line("The river.")], both?.judged, flags))
  assert.deepEqual([kept?.judged.wayOn_lyra, kept?.judged.wayOn_thalbern], ["river", undefined], "it reopens nothing once the flag stands")
  // With a warning of the game's own, nobody waits to be told.
  const sets = [...(rapids as { judge: { sets: object[] } }).judge.sets, { when: { all: [says("wayOn", "river"), { notFlag: "warned" }, { not: { judged: "warned" } }] }, setFlags: { warned: true }, reopens: { id: "wayOn", equals: "river" }, tells: "There are rapids." }]
  const warns = (story: StoryBeat[], flags = {}, final = true) => ({ ...at(story, {}, flags, final), encounter: { ...(rapids as object), judge: { ...(rapids as { judge: object }).judge, sets } } as never })
  const given = await court({ ...all, warned: none }).judged(warns([line("The river.")]))
  assert.deepEqual([given?.way, given?.judged, given?.setFlags, given?.told], [undefined, {}, { warned: true }, ["There are rapids."]])
  assert.equal((await court({ ...all, warned: yes }).judged(warns([line("The river. There are rapids.")])))?.told, undefined, "they have heard it already")
  const on = await court(all).judged(warns([line("The river all the same.")], flags))
  assert.deepEqual([on?.way, on?.told], ["fake", undefined])
})
