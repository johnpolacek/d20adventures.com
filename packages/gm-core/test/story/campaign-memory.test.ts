import assert from "node:assert/strict"
import test from "node:test"
import { askGM } from "../../src/services/ask-gm"
import { type CampaignChapter, recallCampaignMemory } from "../../src/story/campaign-memory"
import type { KnownFact } from "../../src/story/knowledge"
import type { WorldFlagDecl } from "../../src/story/world-state"
import type { TurnCharacter } from "../../src/types/adventure"

const CHAPTERS: CampaignChapter[] = [
  {
    adventureId: "the-midnight-summons",
    title: "The Midnight Summons",
    ending: "Meeting at the Stones, then Preparing for the City",
    heroes: [{ id: "thalbern", name: "Thalbern" }],
    summary: "Wollandora warned Thalbern that Valkaran relics were stolen from the elven vaults and are moving by riverboat toward Kordavos.",
    open: ["Stolen Relics: Watch the smugglers' pier on the Mordava and learn who is buying."],
    known: [
      { text: "Wollandora said the Oath Stone is too heavy for one person to lift.", knownBy: ["thalbern"] },
    ],
  },
  {
    adventureId: "covert-cargo",
    title: "Covert Cargo",
    ending: "The Crate, then Return to the City",
    heroes: [
      { id: "thalbern", name: "Thalbern" },
      { id: "lyra", name: "Lyra Silvanus" },
    ],
    summary: "At the hidden pier, Silas traded a black-wax scrollcase to Aelar Moonglimmer before turning on Lyra.",
    open: ["Warehouse 14: The recovered tally points to Warehouse 14 on Kordavos Quay."],
    known: [
      { text: "Lyra saw the Blackthorn dock pass naming Warehouse 14.", knownBy: ["lyra"] },
      { text: "Thalbern tracked Aelar along the bank trail.", knownBy: ["thalbern"] },
    ],
  },
]

const KNOWLEDGE: KnownFact[] = [
  { id: "name-lyra", text: "Lyra Silvanus", knownBy: ["thalbern", "lyra"] },
  { id: "drakovan-archive", text: "In the private archives, Sister Danica confirmed the Drakovan line became House Blackthorn.", knownBy: ["lyra"] },
  { id: "watch-payroll", text: "The Imperial treasury pays the City Watch at the South Gate.", knownBy: ["thalbern", "lyra"] },
]

const WORLD_FLAGS: Record<string, WorldFlagDecl> = {
  "cargo.tally": {
    type: "boolean",
    journal: { true: "The tally under the wax seal names Warehouse 14 on Kordavos Quay and the account of T.B." },
  },
  "secret.gmOnly": {
    type: "boolean",
  },
}

test("recallCampaignMemory retrieves only relevant, viewer-safe memories across chapters, knowledge, and journal flags", () => {
  // Thalbern asking about Wollandora and the Oath Stone recalls his own chapter facts, never Lyra's private facts.
  const thalbernRecall = recallCampaignMemory({
    viewerId: "thalbern",
    query: "What did Wollandora tell me about the Oath Stone and the stolen relics?",
    chapters: CHAPTERS,
    knowledge: KNOWLEDGE,
    worldState: { flags: { "cargo.tally": true, "secret.gmOnly": true } },
    worldFlags: WORLD_FLAGS,
  })
  assert.ok(thalbernRecall.length >= 2)
  assert.ok(thalbernRecall.some((m) => m.text.includes("Oath Stone")))
  assert.ok(thalbernRecall.some((m) => m.text.includes("Wollandora")))
  assert.ok(!thalbernRecall.some((m) => m.text.includes("Drakovan")), "must never leak Lyra's private fact to Thalbern")
  assert.ok(!thalbernRecall.some((m) => m.text.includes("dock pass")), "must never leak Lyra-only chapter fact to Thalbern")

  // Lyra asking about Wollandora recalls NOTHING from Midnight Summons because she was not in that chapter.
  const lyraWollandora = recallCampaignMemory({
    viewerId: "lyra",
    query: "What did Wollandora say at the Standing Stones?",
    chapters: CHAPTERS,
    knowledge: KNOWLEDGE,
  })
  assert.deepEqual(lyraWollandora, [])

  // Lyra asking about Drakovan + Warehouse 14 recalls her private archive fact and the Warehouse 14 tally.
  const lyraMystery = recallCampaignMemory({
    viewerId: "lyra",
    query: "How does Drakovan connect to Warehouse 14?",
    chapters: CHAPTERS,
    knowledge: KNOWLEDGE,
    worldState: { flags: { "cargo.tally": true } },
    worldFlags: WORLD_FLAGS,
  })
  assert.ok(lyraMystery.some((m) => m.text.includes("Drakovan")))
  assert.ok(lyraMystery.some((m) => m.text.includes("Warehouse 14")))

  // Unrelated question returns empty (zero prompt bloat).
  const unrelated = recallCampaignMemory({
    viewerId: "thalbern",
    query: "Can I jump across the roof?",
    chapters: CHAPTERS,
    knowledge: KNOWLEDGE,
  })
  assert.deepEqual(unrelated, [])
})

test("askGM injects zero-latency recalledMemory only when relevant to the player's question", async () => {
  const thalbern = { id: "thalbern", name: "Thalbern", type: "pc", hitPoints: 12, maxHitPoints: 12, image: "", archetype: "Ranger", race: "Human", appearance: "", attributes: { strength: 13, dexterity: 17, constitution: 13, intelligence: 11, wisdom: 13, charisma: 10 }, equipment: [], skills: [], specialAbilities: [], hasReplied: false, isComplete: false, userId: "u1" } as unknown as TurnCharacter
  const prompts: string[] = []
  const llm = {
    generateText: async () => {
      throw new Error("unused")
    },
    generateObject: async ({ prompt }: { prompt: string }) => {
      prompts.push(prompt)
      return { object: { advice: "You remember Wollandora's warning.", reference: "none", check: "none" } } as never
    },
  }

  await askGM(
    llm,
    { status: "active", currentTurnId: "t1" },
    { _id: "t1", adventureId: "a2", encounterId: "the-gates-of-kordavos", order: 1, characters: [thalbern], story: [] },
    "thalbern",
    { question: "Does this tie back to Warehouse 14 or Wollandora's Oath Stone?", history: [] },
    "u1",
    undefined,
    { chapters: CHAPTERS, knowledge: KNOWLEDGE, worldState: { flags: { "cargo.tally": true } }, worldFlags: WORLD_FLAGS }
  )
  const relevantPayload = JSON.parse(prompts[0])
  assert.ok(Array.isArray(relevantPayload.recalledMemory) && relevantPayload.recalledMemory.length >= 2)
  assert.ok(relevantPayload.recalledMemory.some((line: string) => line.includes("Warehouse 14")))
  assert.ok(relevantPayload.recalledMemory.some((line: string) => line.includes("Oath Stone")))

  await askGM(
    llm,
    { status: "active", currentTurnId: "t1" },
    { _id: "t1", adventureId: "a2", encounterId: "the-gates-of-kordavos", order: 1, characters: [thalbern], story: [] },
    "thalbern",
    { question: "Can I use Dash this turn?", history: [] },
    "u1",
    undefined,
    { chapters: CHAPTERS, knowledge: KNOWLEDGE, worldState: { flags: { "cargo.tally": true } }, worldFlags: WORLD_FLAGS }
  )
  const tacticalPayload = JSON.parse(prompts[1])
  assert.equal(tacticalPayload.recalledMemory, undefined, "irrelevant questions add zero memory tokens")
})
