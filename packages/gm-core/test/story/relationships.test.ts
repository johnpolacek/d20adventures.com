import assert from "node:assert/strict"
import test from "node:test"
import { suggestActions } from "../../src/services/ai-pc-turn-service"
import { askGM } from "../../src/services/ask-gm"
import { buildNpcActionContext } from "../../src/services/npc-turn-generation-service"
import { carriedCompanionRelationships, mergeRelationships, type RelationshipDecl, relationshipsFor, relationshipsNote, relationshipTag } from "../../src/story/relationships"
import type { TurnCharacter } from "../../src/types/adventure"

const RELS: RelationshipDecl[] = [
  {
    actor: "thalbern",
    with: "wollandora",
    standing: "trusted old friend",
    note: "Elven druid who sent the summons to the Standing Stones",
  },
  {
    actor: "silas",
    with: "lyra",
    standing: "hired specialist",
    symmetric: false,
  },
]

test("relationshipsFor and relationshipTag handle symmetric and one-way bonds", () => {
  assert.equal(relationshipTag(RELS, "thalbern", "wollandora"), "trusted old friend")
  assert.equal(relationshipTag(RELS, "wollandora", "thalbern"), "trusted old friend")
  assert.equal(relationshipTag(RELS, "silas", "lyra"), "hired specialist")
  assert.equal(relationshipTag(RELS, "lyra", "silas"), undefined)

  const presentOnlySilas = new Set(["silas"])
  assert.deepEqual(relationshipsFor(RELS, "thalbern", presentOnlySilas), [])
  const presentBoth = new Set(["thalbern", "wollandora"])
  assert.equal(relationshipsFor(RELS, "thalbern", presentBoth).length, 1)
  assert.match(
    relationshipsNote(RELS, { id: "thalbern", name: "Thalbern" }, [
      { id: "thalbern", name: "Thalbern" },
      { id: "wollandora", name: "Wollandora" },
    ]),
    /KNOWN RELATIONSHIPS \(Thalbern already knows these people; they are NOT strangers\):\n- Wollandora: trusted old friend/
  )
})

test("suggestActions and buildNpcActionContext project structured relationships into roster and context", async () => {
  const thalbern = { id: "thalbern", name: "Thalbern", type: "pc", hitPoints: 10, maxHitPoints: 12, image: "", archetype: "Ranger", race: "Human", appearance: "", attributes: { strength: 13, dexterity: 17, constitution: 13, intelligence: 11, wisdom: 13, charisma: 10 }, equipment: [], skills: [], specialAbilities: [], hasReplied: false, isComplete: false, userId: "u1" } as unknown as TurnCharacter
  const wollandora = { id: "wollandora", name: "Wollandora", type: "npc", hitPoints: 30, maxHitPoints: 30, image: "", archetype: "Druid", race: "Elf", appearance: "", attributes: { strength: 10, dexterity: 12, constitution: 12, intelligence: 14, wisdom: 16, charisma: 12 }, equipment: [], skills: [], specialAbilities: [], hasReplied: false, isComplete: false } as unknown as TurnCharacter

  const prompts: string[] = []
  await suggestActions(
    {
      generateText: async () => {
        throw new Error("unused")
      },
      generateObject: async ({ prompt }) => {
        prompts.push(prompt)
        return { object: { suggestions: [{ label: "Greet Wollandora", text: 'Thalbern nods. "Thank you, Wollandora."' }] } } as never
      },
    },
    thalbern,
    "Wollandora steps from the shadows and binds Thalbern's wound.",
    [thalbern, wollandora],
    "",
    undefined,
    undefined,
    undefined,
    { relationships: RELS }
  )
  assert.equal(prompts.length, 1)
  assert.match(prompts[0], /Others present in the scene: Wollandora \(trusted old friend\)/)
  assert.match(prompts[0], /KNOWN RELATIONSHIPS \(Thalbern already knows these people; they are NOT strangers\)/)

  const npcCtx = buildNpcActionContext({
    turn: { id: "t1", order: 1, encounterId: "timely-rescue", characters: [thalbern, wollandora], story: [] } as never,
    npc: wollandora,
    relationships: RELS,
  })
  assert.match(npcCtx.contextString, /KNOWN RELATIONSHIPS \(Wollandora already knows these people; they are NOT strangers\)/)
  assert.match(npcCtx.contextString, /- Thalbern: trusted old friend/)

  // askGM also receives knownRelationships in its structured JSON payload.
  let askPrompt = ""
  await askGM(
    {
      generateText: async () => {
        throw new Error("unused")
      },
      generateObject: async ({ prompt }) => {
        askPrompt = prompt
        return { object: { advice: "Wollandora is your trusted friend.", reference: "none", check: "none" } } as never
      },
    },
    { status: "active", currentTurnId: "t1" },
    { _id: "t1", adventureId: "a1", encounterId: "timely-rescue", order: 1, characters: [thalbern, wollandora], story: [] },
    "thalbern",
    { question: "Do I know this druid?", history: [] },
    "u1",
    undefined,
    { relationships: RELS }
  )
  const parsed = JSON.parse(askPrompt)
  assert.equal(parsed.knownRelationships?.[0]?.name, "Wollandora")
  assert.equal(parsed.knownRelationships?.[0]?.standing, "trusted old friend")
})

test("carriedCompanionRelationships derives pairwise bonds for heroes continuing from the prior chapter only", () => {
  // Solo prior chapter (Midnight Summons) produces no companion pairs.
  assert.deepEqual(
    carriedCompanionRelationships([{ title: "The Midnight Summons", heroes: [{ id: "thalbern" }] }]),
    []
  )
  // Three heroes finishing Covert Cargo together become symmetric traveling companions in Welcome to Kordavos.
  const carried = carriedCompanionRelationships(
    [
      { title: "The Midnight Summons", heroes: [{ id: "thalbern" }] },
      { title: "Covert Cargo", heroes: [{ id: "lyra" }, { id: "poppen" }, { id: "thalbern" }], partyName: "River Watch" },
    ]
  )
  assert.equal(carried.length, 3)
  assert.equal(relationshipTag(carried, "thalbern", "lyra"), "traveling companion from Covert Cargo")
  assert.equal(relationshipTag(carried, "lyra", "poppen"), "traveling companion from Covert Cargo")
  assert.equal(relationshipTag(carried, "thalbern", "branka-stoneveil"), undefined)
  assert.equal(carried[0].note, "Member of River Watch")

  // mergeRelationships lets authored entries win over dynamic pairs without duplicates.
  const merged = mergeRelationships(
    [{ actor: "lyra", with: "poppen", standing: "old partner" }],
    carried
  )
  assert.equal(merged?.length, 3)
  assert.equal(relationshipTag(merged, "lyra", "poppen"), "old partner")
  assert.equal(relationshipTag(merged, "thalbern", "lyra"), "traveling companion from Covert Cargo")
})
