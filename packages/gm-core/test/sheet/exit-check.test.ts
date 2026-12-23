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

test("with two players, exitMet is told who else is playing and that they have not acted", async () => {
  const pc = (id: string, name: string, controlledBy?: string) => ({ id, name, type: "pc", ...(controlledBy ? { controlledBy } : {}) })
  const ask = async (characters: unknown[]) => {
    const { ports, asked } = exitPorts()
    await createExitCheck(ports)({ settingId: "s", planId: "p", turn: { ...turn, characters: characters as never }, worldState: { flags: { "found-key": true } } })
    return asked[0]
  }
  const table = await ask([pc("lyra", "Lyra"), pc("yeva", "Yeva"), pc("wrenna", "Wrenna", "ai")])
  assert.match(table, /Lyra \(has acted this round\), Yeva \(has not acted yet this round\)/)
  assert.match(table, /AI companions who go along with the players' heroes: Wrenna\./)
  assert.doesNotMatch(await ask([pc("lyra", "Lyra"), pc("wrenna", "Wrenna", "ai")]), /played by different people/)
})

test("when every hero is down in combat and a rescue waits, exitMet ends the round without asking the model", async () => {
  const asked: string[] = []
  const artifacts = {
    manifest: { rescue: { encounterId: "timely-rescue" } },
    encounters: {
      "owlbear-confrontation": { id: "owlbear-confrontation", title: "Owlbear Confrontation", sections: {} },
      "meeting-at-the-stones": { id: "meeting-at-the-stones", title: "Meeting at the Stones", sections: {} },
      "timely-rescue": { id: "timely-rescue", title: "Timely Rescue", sections: {} },
    },
    graph: {
      encounterTransitions: [
        { fromEncounterId: "owlbear-confrontation", toEncounterId: "meeting-at-the-stones", condition: "Thalbern defeats the Owlbear.", sourceText: "", publishResolved: true },
        { fromEncounterId: "owlbear-confrontation", toEncounterId: "timely-rescue", condition: "Thalbern falls to 0 hit points.", sourceText: "", publishResolved: true },
      ],
    },
  }
  const ports = {
    content: { isWikiAdventure: () => true, loadWikiRuntime: async () => ({ artifacts }) },
    llm: {
      generateObject: async ({ prompt }: { prompt: string }) => {
        asked.push(prompt)
        return { object: { met: false } }
      },
    },
  } as unknown as GmPorts

  const downedTurn = {
    encounterId: "owlbear-confrontation",
    mode: "combat" as const,
    story: [{ kind: "action", by: { step: "npc", character: "owlbear" }, actor: "owlbear", text: "The owlbear knocks Thalbern down." }] as StoryBeat[],
    characters: [
      { id: "thalbern", name: "Thalbern", type: "pc" as const, hitPoints: 0, healthPercent: 0 },
      { id: "owlbear", name: "Owlbear", type: "npc" as const, side: "foe" as const, hitPoints: 59, healthPercent: 100 },
    ],
  }

  const met = await createExitCheck(ports)({
    settingId: "realm-of-myr",
    planId: "the-midnight-summons",
    turn: downedTurn,
    playedEncounterIds: ["broken-silence", "owlbear-confrontation"],
  })
  assert.equal(met, true)
  assert.equal(asked.length, 0)

  // Once the rescue has already played, exitMet does not short-circuit on it again.
  const afterRescue = await createExitCheck(ports)({
    settingId: "realm-of-myr",
    planId: "the-midnight-summons",
    turn: downedTurn,
    playedEncounterIds: ["broken-silence", "owlbear-confrontation", "timely-rescue"],
  })
  assert.equal(afterRescue, false)
  assert.equal(asked.length, 1)
})
