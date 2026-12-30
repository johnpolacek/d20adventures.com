import assert from "node:assert/strict"
import test from "node:test"
import type { GmPorts } from "../../src/ports"
import { createAiPcTurnService } from "../../src/services/ai-pc-turn-service"
import { createNpcTurnService } from "../../src/services/npc-turn-service"
import type { TurnCharacter } from "../../src/types/adventure"

function makePorts(initialTurn: Record<string, unknown>, onLlmCall: () => void): { ports: GmPorts; getTurn: () => Record<string, unknown> } {
  let turn = structuredClone(initialTurn)
  const adventure = { _id: "adv-1", settingId: "realm-of-myr", planId: "test-plan", title: "Test", currentTurnId: "t1", spotlight: "open" as const }
  const plan = {
    id: "test-plan",
    title: "Test",
    sections: [
      {
        id: "s1",
        title: "S1",
        scenes: [
          {
            id: "sc1",
            title: "SC1",
            encounters: [{ id: "enc-1", title: "E1", narrative: "A tense courtyard.", transitions: [] }],
          },
        ],
      },
    ],
  }
  const ports = {
    store: {
      getTurn: async () => structuredClone(turn),
      getAdventure: async () => adventure,
      getTurns: async () => [structuredClone(turn)],
      updateTurn: async ({ patch }: { patch: Record<string, unknown> }) => {
        turn = { ...turn, ...patch }
      },
      mergeTurn: async ({ patchCharacters, reaction }: { patchCharacters?: Array<{ id: string; character: TurnCharacter }>; reaction?: unknown }) => {
        if (patchCharacters) {
          const chars = (turn.characters as TurnCharacter[]).slice()
          for (const p of patchCharacters) {
            const idx = chars.findIndex((c) => c.id === p.id)
            if (idx >= 0) chars[idx] = p.character
          }
          turn.characters = chars
        }
        if (reaction !== undefined) turn.reaction = reaction === null ? undefined : reaction
        return structuredClone(turn)
      },
    },
    content: {
      adventurePlan: async () => plan,
      loadPlan: async () => plan,
      loadLegacyPlan: async () => plan,
      isWikiAdventure: () => false,
      loadWikiRuntime: async () => null,
    },
    billing: {
      chargeUsage: async () => {},
    },
    llm: {
      generateObject: async () => {
        onLlmCall()
        throw new Error("LLM should not have been called")
      },
      generateText: async () => {
        onLlmCall()
        throw new Error("LLM should not have been called")
      },
    },
  } as unknown as GmPorts
  return { ports, getTurn: () => turn }
}

test("processNpcTurnsAfterCurrent waits for a mid-roll hero in combat even when an NPC rolled higher initiative", async () => {
  let llmCalls = 0
  const { ports } = makePorts(
    {
      _id: "t1",
      adventureId: "adv-1",
      encounterId: "enc-1",
      order: 1,
      mode: "combat",
      story: [],
      characters: [
        { id: "guard", name: "Guard", type: "npc", initiative: 19, hitPoints: 11, maxHitPoints: 11, hasReplied: false, isComplete: false },
        {
          id: "lyra",
          name: "Lyra",
          type: "pc",
          initiative: 6,
          hitPoints: 12,
          maxHitPoints: 12,
          hasReplied: true,
          isComplete: false,
          rollRequired: { skill: "Attack", target: "guard", dc: 14, reason: "Longsword strike" },
        },
      ],
    },
    () => {
      llmCalls++
    }
  )

  const service = createNpcTurnService(ports)
  await service.processNpcTurnsAfterCurrent("t1")
  assert.equal(llmCalls, 0)
})

test("processNpcTurnsAfterCurrent hoists a reaction holder ahead of a dying hero in initiative instead of deadlocking", async () => {
  let llmCalls = 0
  const { ports, getTurn } = makePorts(
    {
      _id: "t1",
      adventureId: "adv-1",
      encounterId: "enc-1",
      order: 1,
      mode: "combat",
      story: [],
      reaction: {
        status: "answered",
        answer: false,
        npc: "bandit",
        text: "Opportunity Attack",
        expiresAt: Date.now() + 30_000,
        offer: { id: "shield", to: "lyra", from: "bandit", matters: true },
        resume: {
          action: {
            actionType: "pass",
            actionSummary: "The bandit steps back.",
            beats: [{ kind: "action", actor: "bandit", text: "The bandit steps back." }],
          },
          reading: { requiresRoll: false, narrative: "The bandit steps back." },
          dice: [],
          answers: [],
        },
      },
      characters: [
        {
          id: "lyra",
          name: "Lyra",
          type: "pc",
          initiative: 18,
          hitPoints: 0,
          maxHitPoints: 12,
          hasReplied: false,
          isComplete: false,
          rollRequired: { skill: "Death Saving Throw", dc: 10, reason: "Dying", deathSave: true },
        },
        { id: "bandit", name: "Bandit", type: "npc", initiative: 5, hitPoints: 11, maxHitPoints: 11, hasReplied: false, isComplete: false },
      ],
    },
    () => {
      llmCalls++
    }
  )

  const service = createNpcTurnService(ports)
  await service.processNpcTurnsAfterCurrent("t1")
  const after = getTurn()
  // Resumed from saved reaction state without calling the LLM and cleared the reaction cleanly.
  assert.equal(llmCalls, 0)
  assert.equal(after.reaction ?? null, null)
  const bandit = (after.characters as TurnCharacter[]).find((c) => c.id === "bandit")
  assert.equal(bandit?.isComplete, true)
})

test("a companion with nothing to do or say keeps quiet outside a fight, and is asked again in one", async () => {
  // Branka had nothing to add at the inn. The empty answer was an error, and the round stopped until it was asked again.
  const play = async (mode: "exploration" | "combat") => {
    const { ports, getTurn } = makePorts(
      {
        _id: "t1",
        adventureId: "adv-1",
        encounterId: "enc-1",
        order: 1,
        mode,
        story: [],
        characters: [
          { id: "thalbern", name: "Thalbern", type: "pc", controlledBy: "player", hitPoints: 11, healthPercent: 100, hasReplied: true, isComplete: true },
          { id: "branka", name: "Branka", type: "pc", controlledBy: "ai", hitPoints: 12, healthPercent: 100, hasReplied: false, isComplete: false },
        ],
      },
      () => {}
    )
    Object.assign(ports, { llm: { ...ports.llm, generateObject: async () => ({ object: { beats: [] } }) } })
    await createAiPcTurnService(ports).processAiPcTurn({ turnId: "t1", characterId: "branka", adventure: { _id: "adv-1", settingId: "realm-of-myr", planId: "test-plan" } })
    return getTurn()
  }
  const quiet = await play("exploration")
  assert.equal((quiet.characters as TurnCharacter[]).find((c) => c.id === "branka")?.isComplete, true)
  assert.deepEqual(quiet.story, [])
  await assert.rejects(play("combat"), /Empty intent/)
})
