import assert from "node:assert/strict"
import { test } from "node:test"
import type { GmPorts } from "@d20/gm-core/ports"
import { answersOf, judgedBeats, NOT_YET } from "@d20/gm-core/story/judged"
import { hasText } from "@d20/gm-core/story/beats"
import { type Answer, askCase, asksOf, type Case, casesOf, cutBefore, labelOf, loadRows, questionsOf, scoreOf } from "./exit-test"
import { loadPack } from "./scene-judge"

const rows = loadRows()
const { artifacts } = loadPack("covert-cargo")
type Ask = { prompt: string; schema: { parse: (value: unknown) => unknown } }
const llm = (reply: (ask: Ask) => unknown) => ({ generateObject: async (ask: Ask) => ({ object: ask.schema.parse(reply(ask)) }) }) as unknown as GmPorts["llm"]
// A label on a question asked of each hero holds what they all chose, so each of them is asked and says the same. One
// kept under a hero's own id is that hero's alone.
const replyWith = (c: Case, answers: Record<string, string>) =>
  Object.fromEntries(questionsOf(artifacts.encounters[c.row.encounterId]!.judge!.questions, c.row).map(({ id }) => {
    const answer = answers[id] ?? answers[labelOf(id)]
    return [id, answer ? { beat: 1, answer } : { beat: 0, answer: NOT_YET }]
  }))

test("every label answers a question its scene still asks, from a beat the judge can point at", () => {
  for (const row of rows) {
    const encounter = artifacts.encounters[row.encounterId]!
    for (const [id, { answer, beat }] of Object.entries(row.answers)) {
      const question = encounter.judge?.questions.find((each) => each.id === labelOf(id))
      assert.ok(question, `${row.id} labels ${id}`)
      assert.ok([NOT_YET, ...answersOf(question)].includes(answer), `${row.id} ${id}: ${answer}`)
      assert.equal(answer === NOT_YET, beat === undefined, `${row.id} ${id} names its beat`)
      if (beat) assert.ok(judgedBeats(row.story).round.includes(row.story.filter(hasText)[beat - 1]! as never), `${row.id} beat ${beat}`)
    }
    if (row.way) assert.ok(encounter.judge?.ways.some((way) => way.to === row.way), `${row.id} leads to ${row.way}`)
  }
})

test("a met round is stopped where the one who met it began to act", () => {
  const by = (character: string, step = "npc") => ({ kind: "narration" as const, by: { step, character }, text: character })
  const story = [by("a", "intro"), by("a", "reply"), by("a", "roll"), by("b"), by("b"), by("c")] as never[]
  assert.equal(cutBefore(story, 5).length, 3)
  assert.equal(cutBefore(story, 2).length, 1, "the intro stays")
})

test("the labels' own answers score full marks, and a judge that is never sure misses only what was met", async () => {
  const cases = casesOf(rows.filter((row) => row.split === "tune"))
  const score = async (reply: (c: Case) => unknown) => {
    const answers: Answer[] = []
    for (const { arm, case: c } of asksOf(cases, ["new"])) answers.push({ key: c.key, kind: c.kind, arm, run: 1, byRecord: c.byRecord, ms: 1, ...(await askCase(artifacts, arm, c, llm(() => reply(c)))) })
    return scoreOf(answers, "new")
  }
  const best = await score((c) => replyWith(c, c.want))
  assert.deepEqual(best.wrong, [])
  assert.ok(best.caught.of > 10 && best.passed.of > 30 && best.cuts.of > 5)
  assert.equal(best.onRecord.of, 0, "the game settles those with no judge")
  const unsure = await score((c) => replyWith(c, {}))
  assert.equal(unsure.caught.right, 0)
  assert.equal(unsure.passed.right, unsure.passed.of)
  assert.equal(unsure.cuts.right, unsure.cuts.of)
})

test("the made rounds give every question asked of them a yes and a not yet, and never score the judge", async () => {
  const made = rows.filter((row) => row.split === "made")
  assert.ok(made.length > 50 && made.every((row) => row.id.startsWith("made/")))
  assert.equal(new Set(rows.map((row) => row.id)).size, rows.length, "no two rounds share an id")
  const given = new Map<string, Set<string>>()
  for (const row of made) for (const [id, { answer }] of Object.entries(row.answers)) given.set(labelOf(id), (given.get(labelOf(id)) ?? new Set()).add(answer))
  for (const id of ["foundSlip", "offBoat", "elvesWarned", "elvesFollowed", "dockWarned", "caseMissed", "lyraWarned", "paysAnyway", "lyraFled"]) assert.deepEqual([...given.get(id)!].sort(), [NOT_YET, "yes"], id)
  assert.deepEqual([...given.get("wayOn")!].sort(), ["away", NOT_YET, "river", "road", "sail"])
  assert.deepEqual([...given.get("stone")!].sort(), [NOT_YET, "sunk", "upriver"])
  assert.deepEqual([...given.get("silasDecides")!].sort(), [NOT_YET, "pay", "refuse"])

  const cases = casesOf(made)
  assert.ok(cases.every((c) => c.kind !== "cut" && !c.byRecord))
  assert.equal(asksOf(cases, ["old"]).length, 0, "the old check knows nothing of these questions")
  for (const c of cases) {
    assert.equal((await askCase(artifacts, "new", c, llm(() => replyWith(c, c.want)))).right, true, c.key)
    assert.equal((await askCase(artifacts, "new", c, llm(() => replyWith(c, {})))).right, c.kind === "none", c.key)
  }
})

test("a label kept under one hero's id is that hero's alone, and the judge is asked only who is labeled", async () => {
  const c = casesOf(rows.filter((row) => row.id === "made/elves-voice"))[0]!
  let prompt = ""
  const ask = (reply: Record<string, unknown>) => askCase(artifacts, "new", c, llm((each) => ((prompt = each.prompt), reply)))
  const right = replyWith(c, c.want)
  assert.equal((await ask(right)).right, true)
  assert.match(prompt, /elvesWarned_thalbern: Has Thalbern, gone north/)
  assert.doesNotMatch(prompt, /elvesFollowed/)
  const other = { ...right, elvesWarned_1749307435667: { beat: 1, answer: "yes" } }
  assert.equal((await ask(other)).right, false, "Poppen was not warned")

  const before = casesOf(rows.filter((row) => row.id === "made/elves-goes-on"))[0]!
  await askCase(artifacts, "new", before, llm((each) => ((prompt = each.prompt), replyWith(before, before.want))))
  assert.match(prompt, /Answered already in this scene:\n- Has Thalbern, gone north/)
  assert.match(prompt, /elvesFollowed_thalbern: Has Thalbern gone on north/)
  const rides = casesOf(rows.filter((row) => row.id === "made/rider-swims"))[0]!
  await askCase(artifacts, "new", rides, llm((each) => ((prompt = each.prompt), replyWith(rides, rides.want))))
  assert.match(prompt, /offBoat_1749307435667: Has Poppen/)
})

test("the old check is right for ending a met round, and wrong for ending it toward another way out", async () => {
  const c = casesOf(rows).find((each) => each.kind === "met" && each.way === "the-fake")!
  const say = async (object: unknown, each = c) => (await askCase(artifacts, "old", each, llm(() => object))).right
  const ways = artifacts.graph.encounterTransitions.filter((way) => way.fromEncounterId === c.row.encounterId && way.publishResolved)
  const number = (to: string) => ways.findIndex((way) => way.toEncounterId === to) + 1
  assert.equal(await say({ met: true, condition: number("the-fake") }), true)
  assert.equal(await say({ met: true }), true)
  assert.equal(await say({ met: true, condition: number("the-transaction") }), false)
  assert.equal(await say({ met: false }), false)
  const none = casesOf(rows).find((each) => each.kind === "none")!
  assert.equal(await say({ met: false }, none), true)
  assert.equal(await say({ met: true, condition: 1 }, none), false)
})

test("a call that fails is an error and not an answer", async () => {
  const c = casesOf(rows)[0]!
  for (const arm of ["old", "new"] as const) await assert.rejects(askCase(artifacts, arm, c, { generateObject: async () => { throw new Error("no") } } as unknown as GmPorts["llm"]), /no/)
})
