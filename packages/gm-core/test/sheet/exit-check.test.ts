import assert from "node:assert/strict"
import { test } from "node:test"
import type { GmPorts } from "../../src/ports"
import { createExitCheck } from "../../src/services/exit-check-service"
import type { StoryBeat } from "../../src/story/beats"

// The cellar's one way out waits on the world: the hatch opens only once the key is found. A round that has not set
// that flag cannot end on it, whatever the model would answer, and the model is not asked.
function exitPorts() {
  const asked: string[] = []
  const artifacts = {
    manifest: {},
    encounters: { cellar: { id: "cellar", title: "The Cellar", sections: {} } },
    graph: {
      encounterTransitions: [
        { fromEncounterId: "cellar", toEncounterId: "yard", condition: "The heroes climb out through the hatch.", sourceText: "", publishResolved: true, requires: { flag: "found-key" } },
      ],
    },
  }
  const ports = {
    content: { isWikiAdventure: () => true, loadWikiRuntime: async () => ({ artifacts }) },
    llm: {
      generateObject: async ({ prompt }: { prompt: string }) => {
        asked.push(prompt)
        return { object: { met: true } }
      },
    },
  } as unknown as GmPorts
  return { ports, asked }
}

const turn = {
  encounterId: "cellar",
  story: [{ kind: "action", by: { step: "reply", character: "lyra" }, actor: "lyra", text: "Lyra climbs the ladder." }] as StoryBeat[],
  characters: [],
}

test("a way out whose world condition is unmet cannot end the round", async () => {
  const { ports, asked } = exitPorts()
  const met = await createExitCheck(ports)({ settingId: "s", planId: "p", turn, worldState: { flags: {} } })
  assert.equal(met, false)
  assert.equal(asked.length, 0)
})

test("a way out whose world condition is met is asked about", async () => {
  const { ports, asked } = exitPorts()
  const met = await createExitCheck(ports)({ settingId: "s", planId: "p", turn, worldState: { flags: { "found-key": true } } })
  assert.equal(met, true)
  assert.equal(asked.length, 1)
})

test("exitMet passes prior summary and settled sceneFacts so it knows who triggered the scene", async () => {
  const { ports, asked } = exitPorts()
  await createExitCheck(ports)({
    settingId: "s",
    planId: "p",
    turn: { ...turn, sceneFacts: [{ id: "sentry-alerted", text: "The elven spearman turned toward the windows where Thalbern snapped a reed." }] },
    worldState: { flags: { "found-key": true } },
    summary: "Thalbern snapped a reed below the windows, alerting the elven sentry.",
  })
  assert.equal(asked.length, 1)
  assert.match(asked[0], /What happened before this round:\nThalbern snapped a reed below the windows/)
  assert.match(asked[0], /Settled scene facts:\n- The elven spearman turned toward the windows/)
})
