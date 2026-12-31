import assert from "node:assert/strict"
import { test } from "node:test"
import type { GmPorts } from "@d20/gm-core/ports"
import { heroesAsked } from "@d20/gm-core/services/scene-judge-service"
import { answersOf, judgedBeats, NOT_YET, perHero } from "@d20/gm-core/story/judged"
import { hasText } from "@d20/gm-core/story/beats"
import { type Answer, askCase, asksOf, type Case, casesOf, cutBefore, loadRows, scoreOf } from "./exit-test"
import { loadPack } from "./scene-judge"

const rows = loadRows()
const { artifacts } = loadPack("covert-cargo")
type Ask = { prompt: string; schema: { parse: (value: unknown) => unknown } }
const llm = (reply: (ask: Ask) => unknown) => ({ generateObject: async (ask: Ask) => ({ object: ask.schema.parse(reply(ask)) }) }) as unknown as GmPorts["llm"]
const asked = (c: Case) => artifacts.encounters[c.row.encounterId]!.judge!.questions.filter((question) => question.id in c.row.answers)
// A label holds what the heroes all chose, so each of them is asked and says the same.
const replyWith = (c: Case, answers: Record<string, string>) =>
  Object.fromEntries(asked(c).flatMap((question) => perHero([question], heroesAsked(c.row.characters)).map(({ id }) => [id, answers[question.id] ? { beat: 1, answer: answers[question.id] } : { beat: 0, answer: NOT_YET }])))

test("every label answers a question its scene still asks, from a beat the judge can point at", () => {
  for (const row of rows) {
    const encounter = artifacts.encounters[row.encounterId]!
    for (const [id, { answer, beat }] of Object.entries(row.answers)) {
      const question = encounter.judge?.questions.find((each) => each.id === id)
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
