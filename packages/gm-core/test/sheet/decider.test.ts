import assert from "node:assert/strict"
import test from "node:test"
import { z } from "zod"
import type { Decider, GmPorts } from "../../src/ports"
import type { TurnCharacter } from "../../src/types/adventure"
import { createExitCheck } from "../../src/services/exit-check-service"
import { tryDecideRollPick } from "../../src/services/roll-requirement-decider"

function mockExitPorts(decider: Decider | undefined, llmResult: { met: boolean }): { ports: GmPorts; llmCalls: number } {
  const state = { llmCalls: 0 }
  const ports = {
    decider,
    llm: {
      async generateObject() {
        state.llmCalls++
        return { object: llmResult }
      },
      async generateText() {
        throw new Error("unexpected generateText")
      },
    },
    content: {
      isWikiAdventure: () => true,
      async loadWikiRuntime() {
        return {
          definition: { promptSlug: "test" },
          contentRef: { source: "published", settingId: "s", planId: "p", contentVersion: "1", contentHash: "h", versionId: "v", schemaVersion: "1" },
          artifacts: {
            manifest: {},
            encounters: {
              "enc-1": { title: "The Trail", sections: { gmNotes: "Ends when the beast flees." }, hotspots: [], transitions: [] },
            },
            graph: {
              encounterTransitions: [
                { fromEncounterId: "enc-1", toEncounterId: "enc-2", condition: "The owlbear flees or is slain.", publishResolved: true },
              ],
            },
          },
        }
      },
    },
  } as unknown as GmPorts
  return { ports, get llmCalls() { return state.llmCalls } }
}

const sampleTurn = {
  encounterId: "enc-1",
  story: [{ kind: "action" as const, by: { step: "reply" as const, character: "hero-1" }, actor: "hero-1", text: "Thalbern looses an arrow." }],
  characters: [{ id: "hero-1", name: "Thalbern", type: "pc" as const }] as unknown as TurnCharacter[],
}

test("exitMet uses decider when probability clears threshold and skips LLM", async () => {
  const decider: Decider = {
    async decide() {
      return {
        answers: {
          exit_choice: { type: "choice", choice: "enc-2", probabilities: { none: 0.1, "enc-2": 0.9 }, confidence: 0.9 },
        } as never,
      }
    },
  }
  const mock = mockExitPorts(decider, { met: false })
  const exitMet = createExitCheck(mock.ports)
  assert.equal(await exitMet({ settingId: "s", planId: "p", turn: sampleTurn }), true)
  assert.equal(mock.llmCalls, 0)
})

test("exitMet rejects below-threshold exit choice without calling LLM", async () => {
  const decider: Decider = {
    async decide() {
      return {
        answers: {
          exit_choice: { type: "choice", choice: "enc-2", probabilities: { none: 0.28, "enc-2": 0.72 }, confidence: 0.72 },
        } as never,
      }
    },
  }
  const mock = mockExitPorts(decider, { met: true })
  const exitMet = createExitCheck(mock.ports)
  assert.equal(await exitMet({ settingId: "s", planId: "p", turn: sampleTurn }), false)
  assert.equal(mock.llmCalls, 0)
})

test("exitMet falls back to LLM if decider throws", async () => {
  const decider: Decider = {
    async decide() {
      throw new Error("upstream 503")
    },
  }
  const mock = mockExitPorts(decider, { met: true })
  const exitMet = createExitCheck(mock.ports)
  assert.equal(await exitMet({ settingId: "s", planId: "p", turn: sampleTurn }), true)
  assert.equal(mock.llmCalls, 1)
})

const testRollSchema = z.object({
  check: z.enum(["none", "attack", "cast", "perception", "help"]),
  difficulty: z.enum(["easy", "moderate", "hard"]).optional(),
  mode: z.enum(["normal", "advantage", "disadvantage"]).optional(),
  weapon: z.enum(["longbow", "shortsword"]).optional(),
  target: z.string().optional(),
  bonus: z.enum(["hunters-mark"]).optional(),
  moveTo: z.enum(["ferns", "owlbear"]).optional(),
  fight: z.boolean().optional(),
  surge: z.boolean().optional(),
})

const present = [
  { id: "thalbern", name: "Thalbern", type: "pc" },
  { id: "owlbear", name: "Owlbear", type: "npc" },
]

test("tryDecideRollPick accepts confident plain attack and omits __none__ fields", async () => {
  const decider: Decider = {
    async decide() {
      return {
        answers: {
          check: { type: "choice", choice: "attack", probabilities: { attack: 0.96 }, confidence: 0.96 },
          weapon: { type: "choice", choice: "longbow", probabilities: { longbow: 0.95 }, confidence: 0.95 },
          target: { type: "choice", choice: "owlbear", probabilities: { owlbear: 0.98 }, confidence: 0.98 },
          mode: { type: "choice", choice: "normal", probabilities: { normal: 0.9 }, confidence: 0.9 },
          difficulty: { type: "choice", choice: "__none__", probabilities: { __none__: 0.99 }, confidence: 0.99 },
          bonus: { type: "choice", choice: "__none__", probabilities: { __none__: 0.95 }, confidence: 0.95 },
          moveTo: { type: "choice", choice: "__none__", probabilities: { __none__: 0.95 }, confidence: 0.95 },
          fight: { type: "noul", noul: 0.95, confidence: 0.95 },
          surge: { type: "noul", noul: 0.02, confidence: 0.98 },
          __escalate_complex__: { type: "noul", noul: 0.05, confidence: 0.95 },
        } as never,
      }
    },
  }
  const picked = await tryDecideRollPick({ decider, prompt: "shoot owlbear", schema: testRollSchema, present })
  assert.deepEqual(picked, { check: "attack", weapon: "longbow", target: "owlbear", mode: "normal", fight: true })
})

test("tryDecideRollPick escalates on cast, bonus action, floor move, class choice, high escalate, or low confidence", async () => {
  const base = {
    check: { type: "choice", choice: "attack", probabilities: { attack: 0.96 }, confidence: 0.96 },
    weapon: { type: "choice", choice: "longbow", probabilities: { longbow: 0.95 }, confidence: 0.95 },
    target: { type: "choice", choice: "owlbear", probabilities: { owlbear: 0.98 }, confidence: 0.98 },
    bonus: { type: "choice", choice: "__none__", probabilities: { __none__: 0.95 }, confidence: 0.95 },
    moveTo: { type: "choice", choice: "__none__", probabilities: { __none__: 0.95 }, confidence: 0.95 },
    surge: { type: "noul", noul: 0.02, confidence: 0.98 },
    __escalate_complex__: { type: "noul", noul: 0.05, confidence: 0.95 },
  }
  const cases = [
    { ...base, check: { type: "choice", choice: "cast", probabilities: { cast: 0.99 }, confidence: 0.99 } },
    { ...base, bonus: { type: "choice", choice: "hunters-mark", probabilities: { "hunters-mark": 0.7 }, confidence: 0.7 } },
    { ...base, moveTo: { type: "choice", choice: "ferns", probabilities: { ferns: 0.9 }, confidence: 0.9 } },
    { ...base, surge: { type: "noul", noul: 0.4, confidence: 0.6 } },
    { ...base, __escalate_complex__: { type: "noul", noul: 0.35, confidence: 0.65 } },
    { ...base, target: { type: "choice", choice: "owlbear", probabilities: { owlbear: 0.54 }, confidence: 0.54 } },
  ]
  for (const answers of cases) {
    const decider: Decider = { async decide() { return { answers: answers as never } } }
    assert.equal(await tryDecideRollPick({ decider, prompt: "test", schema: testRollSchema, present }), undefined)
  }
})

test("tryDecideRollPick falls back on transient error and rethrows BudgetError", async () => {
  const transient: Decider = { async decide() { throw new Error("timeout") } }
  assert.equal(await tryDecideRollPick({ decider: transient, prompt: "test", schema: testRollSchema, present }), undefined)

  const budgetErr = new Error("spent")
  budgetErr.name = "BudgetError"
  const budgeted: Decider = { async decide() { throw budgetErr } }
  await assert.rejects(() => tryDecideRollPick({ decider: budgeted, prompt: "test", schema: testRollSchema, present }), { name: "BudgetError" })
})

test("tryDecideRollPick takes a DC the notes print only when sure the task is the one it is printed for", async () => {
  const schema = testRollSchema.extend({ dc: z.enum(["12", "13"]).optional() })
  const choice = (value: string, confidence = 0.95) => ({ type: "choice", choice: value, probabilities: { [value]: confidence }, confidence })
  const pick = (dc: object, difficulty: object) =>
    tryDecideRollPick({
      decider: { decide: async () => ({ answers: { check: choice("perception"), dc, difficulty, __escalate_complex__: { type: "noul", noul: 0.05, confidence: 0.95 } } as never }) },
      prompt: "listen",
      schema,
      present,
    })
  assert.deepEqual(await pick(choice("13"), choice("__none__")), { check: "perception", dc: "13" })
  assert.deepEqual(await pick(choice("__none__"), choice("easy")), { check: "perception", difficulty: "easy" })
  assert.equal(await pick(choice("13", 0.6), choice("easy")), undefined, "not sure it is this task's")
  assert.equal(await pick(choice("__none__", 0.6), choice("easy")), undefined, "not sure it is not")
  assert.equal(await pick(choice("__none__"), choice("__none__")), undefined)
})
