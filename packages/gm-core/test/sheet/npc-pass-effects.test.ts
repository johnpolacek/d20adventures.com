import assert from "node:assert/strict"
import { test } from "node:test"
import { handleSkipPassNpcTurn } from "../../src/services/npc-turn-branch-service"
import type { TurnCharacter } from "../../src/types/adventure"

// An NPC who yields and hands over what it carries, with no roll to make: the hero it hands to gets it, as one an NPC
// hands over on a turn with a roll does.
test("an NPC's turn with no roll still hands over what it gives", () => {
  const hero = { id: "lyra", name: "Lyra", type: "pc", hitPoints: 6, equipment: [{ name: "Rope" }] } as unknown as TurnCharacter
  const bandit = { id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 4, isComplete: false, hasReplied: false } as unknown as TurnCharacter
  const effects = [{ targetId: "lyra", equipmentToAdd: [{ name: "Cellar Key", description: "Iron, cold to the touch." }] }]
  const result = handleSkipPassNpcTurn({
    turn: { characters: [hero, bandit] } as never,
    npc: bandit,
    actionResult: { actionSummary: "The bandit yields and hands Lyra the key.", beats: [], actionType: "yield", effects },
    scene: { characters: [hero, bandit] } as never,
  })
  assert.deepEqual(result.effects, effects)
  const lyra = result.updatedCharacters.find((c) => c.id === "lyra")
  assert.deepEqual(lyra?.equipment, [{ name: "Rope" }, { name: "Cellar Key", description: "Iron, cold to the touch." }])
  const yielded = result.updatedCharacters.find((c) => c.id === "bandit")
  assert.deepEqual([yielded?.yielded, yielded?.isComplete], [true, true])
})
