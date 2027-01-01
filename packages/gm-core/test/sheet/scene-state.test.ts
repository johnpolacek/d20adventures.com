import assert from "node:assert/strict"
import test from "node:test"
import { buildNpcActionContext, buildNpcActionPrompt, createNpcTurnGenerationService } from "../../src/services/npc-turn-generation-service"
import { actingUnseenByNpc, currentOpenBeat, npcPreviousRound } from "../../src/services/npc-turn-service"
import { npcShouldAct } from "../../src/sheet/encounter-mode"
import type { StoryBeat } from "../../src/story/beats"
import { castLimitsNote } from "../../src/story/limits"
import { cleanSceneFacts, encounterHands, firstHitRoundOf, MAX_SCENE_FACTS, mergeSceneFacts, sceneStateNote, sceneTurnsOf } from "../../src/story/scene-state"
import type { Turn, TurnCharacter } from "../../src/types/adventure"
import { assembleGameplayContextPacket, buildWikiEncounterProgressionPrompt } from "../../src/wiki-adventures/runtime-context"
import type { RuntimeArtifacts } from "../../src/wiki-adventures/types"

const pc = (id: string, name: string, extra: Partial<TurnCharacter> = {}): TurnCharacter =>
  ({ id, name, type: "pc", initiative: 10, hitPoints: 20, healthPercent: 100, hasReplied: false, isComplete: false, ...extra }) as TurnCharacter

const npc = (id: string, name: string, extra: Partial<TurnCharacter> = {}): TurnCharacter =>
  ({ id, name, type: "npc", side: "none", initiative: 5, hitPoints: 20, healthPercent: 100, hasReplied: false, isComplete: false, ...extra }) as TurnCharacter

test("cleanSceneFacts and mergeSceneFacts normalize ids, update in place, clear obsolete ids, and cap length", () => {
  const cleaned = cleanSceneFacts([
    { id: " Silas Nod! ", text: "  Silas has given\nReinhard the nod.  " },
    { id: "", text: "Sellswords have steel drawn." },
    { id: "blank", text: "   " },
  ])
  assert.deepEqual(cleaned, [
    { id: "silas-nod", text: "Silas has given Reinhard the nod." },
    { id: "sellswords-have-steel-drawn", text: "Sellswords have steel drawn." },
  ])

  const merged = mergeSceneFacts(
    [
      { id: "silas-nod", text: "Silas nodded." },
      { id: "reinhard-mace", text: "Reinhard's mace is drawn." },
    ],
    [{ id: "silas-nod", text: "Silas gave Reinhard the nod and guards the door." }],
    ["reinhard-mace"]
  )
  assert.deepEqual(merged, [{ id: "silas-nod", text: "Silas gave Reinhard the nod and guards the door." }])

  const many = Array.from({ length: MAX_SCENE_FACTS + 4 }, (_, i) => ({ id: `fact-${i}`, text: `Fact ${i}` }))
  const capped = mergeSceneFacts([], many)
  assert.equal(capped.length, MAX_SCENE_FACTS)
  assert.equal(capped[0].id, "fact-4")
  assert.equal(capped[capped.length - 1].id, `fact-${MAX_SCENE_FACTS + 3}`)
})

test("sceneTurnsOf returns consecutive turns in the current encounter and resets on return visits", () => {
  const turns = [
    { order: 1, encounterId: "the-shipment", story: [] },
    { order: 2, encounterId: "the-alley", story: [] },
    { order: 3, encounterId: "the-shipment", story: [] },
    { order: 4, encounterId: "the-shipment", story: [] },
  ]
  const current = { order: 5, encounterId: "the-shipment", story: [] }
  assert.deepEqual(
    sceneTurnsOf(turns, current).map((t) => t.order),
    [3, 4, 5]
  )
})

test("encounterHands and sceneStateNote track drawn weapons, stowed objects, first hit, and enforce hidden privacy", () => {
  const silas = npc("silas", "Silas")
  const reinhard = npc("reinhard", "Reinhard")
  const poppen = pc("poppen", "Poppen Quickfoot", { conditions: [{ id: "invisible", source: "hide", dc: 22 }] })
  const barok = npc("barok", "Barok Redbeard")

  const r1: StoryBeat[] = [
    { kind: "action", by: { step: "intro" }, actor: "silas", text: "Silas draws a sealed scrollcase.", object: { kind: "scrollcase" } },
    { kind: "action", by: { step: "reply", character: "poppen" }, actor: "poppen", text: "Poppen draws his dagger in the bushes.", ready: "blade", private: true },
    { kind: "roll", by: { step: "npc", character: "barok" }, character: "barok", name: "Barok Redbeard", check: "Mace", natural: 15, total: 19, dc: 12, success: true, attack: { target: "reinhard", taken: 5 } },
  ]
  const r2: StoryBeat[] = [
    { kind: "action", by: { step: "npc", character: "silas" }, actor: "silas", text: "Silas slides the scrollcase inside his coat.", ready: "away" },
    { kind: "action", by: { step: "npc", character: "reinhard" }, actor: "reinhard", text: "Reinhard draws his blade.", ready: "blade" },
  ]

  const turns = [{ story: r1 }, { story: r2 }]
  const npcView = encounterHands(turns, { viewer: "reinhard" })
  assert.equal(npcView.get("silas")?.stowed, "scrollcase")
  assert.equal(npcView.get("silas")?.object, undefined)
  assert.equal(npcView.get("reinhard")?.weapon, "blade")
  assert.equal(npcView.get("barok")?.weapon, "Mace")
  // Poppen's private blade draw must not appear in Reinhard's view.
  assert.equal(npcView.get("poppen"), undefined)

  assert.equal(firstHitRoundOf(turns), 1)

  const note = sceneStateNote({
    sceneTurns: turns,
    characters: [silas, reinhard, poppen, barok],
    sceneFacts: [{ id: "silas-nod", text: "Silas has given Reinhard the nod." }],
    viewer: "reinhard",
    hiddenIds: new Set(["poppen"]),
    includeIds: true,
  })
  assert.match(note, /SETTLED IN THIS SCENE/)
  assert.match(note, /Silas: scrollcase put away/)
  assert.match(note, /Reinhard: weapon in hand \(blade\)/)
  assert.match(note, /Barok Redbeard: weapon in hand \(Mace\)/)
  assert.match(note, /Blows have already landed in this scene \(since round 1\)/)
  assert.match(note, /\[silas-nod\] Silas has given Reinhard the nod\./)
  assert.doesNotMatch(note, /Poppen/)
})

test("currentOpenBeat prevents unaddressed NPCs from piling on after one NPC answers in Open Spotlight", () => {
  const lyra = pc("lyra", "Lyra", { hasReplied: true, isComplete: true })
  const reinhard = npc("reinhard", "Reinhard", { initiative: 6 })
  const silas = npc("silas", "Silas", { initiative: 5 })
  const aelar = npc("aelar", "Aelar", { initiative: 4 })
  const cast = [lyra, reinhard, silas, aelar]

  const lyraBeat: StoryBeat[] = [
    { kind: "reply", by: { step: "reply", character: "lyra" }, character: "lyra", text: "Lyra studies the crate." },
    { kind: "action", by: { step: "reply", character: "lyra" }, actor: "lyra", text: "Lyra studies the crate." },
  ]
  const afterReinhard: StoryBeat[] = [
    ...lyraBeat,
    { kind: "action", by: { step: "npc", character: "reinhard" }, actor: "reinhard", text: "Reinhard glares at Lyra." },
  ]

  // Before Reinhard answers: beat has Lyra's action, so Reinhard (highest initiative) answers.
  const before = currentOpenBeat(lyraBeat, cast)
  assert.equal(npcShouldAct({ npc: reinhard, turn: { mode: "exploration", characters: cast, story: before }, storySince: before }), true)

  // After Reinhard answers: currentOpenBeat keeps both Lyra's beat and Reinhard's answer, so unaddressed Silas and Aelar stay quiet.
  const after = currentOpenBeat(afterReinhard, cast)
  assert.equal(after.length, 3)
  assert.equal(npcShouldAct({ npc: silas, turn: { mode: "exploration", characters: cast, story: after }, storySince: after }), false)
  assert.equal(npcShouldAct({ npc: aelar, turn: { mode: "exploration", characters: cast, story: after }, storySince: after }), false)
})

test("actingUnseenByNpc suppresses NPC wake-ups on private hidden beats and side:'none' Hidden heroes, but allows addressed whispers", () => {
  const poppen = pc("poppen", "Poppen")
  const hiddenPoppen = pc("poppen", "Poppen", { conditions: [{ id: "invisible", source: "hide", dc: 26 }] })
  const lyra = pc("lyra", "Lyra")
  const silas = npc("silas", "Silas", { side: "none" })
  const reinhard = npc("reinhard", "Reinhard", { side: "none" })

  // Private stay-hidden beat (no mechanical Hidden condition): unseen by all NPCs on deck.
  const privateWait: StoryBeat[] = [
    { kind: "reply", by: { step: "reply", character: "poppen" }, character: "poppen", text: "Poppen stays hidden." },
    { kind: "action", by: { step: "reply", character: "poppen" }, actor: "poppen", text: "Poppen stays hidden.", private: true },
  ]
  assert.equal(actingUnseenByNpc(privateWait, silas, [poppen, silas, reinhard]), true)
  assert.equal(actingUnseenByNpc(privateWait, reinhard, [poppen, silas, reinhard]), true)

  // Mechanically Hidden hero even when NPC is side:"none": unseen by bystander NPCs.
  const sneakRoll: StoryBeat[] = [
    { kind: "reply", by: { step: "reply", character: "poppen" }, character: "poppen", text: "Poppen creeps closer." },
    { kind: "roll", by: { step: "roll", character: "poppen" }, character: "poppen", name: "Poppen", check: "Stealth", natural: 19, total: 26, dc: 15, success: true },
  ]
  assert.equal(actingUnseenByNpc(sneakRoll, silas, [hiddenPoppen, silas, reinhard]), true)

  // Private whisper from Lyra to Silas: Silas hears it, Reinhard does not.
  const whisper: StoryBeat[] = [
    { kind: "reply", by: { step: "reply", character: "lyra" }, character: "lyra", text: "Lyra whispers to Silas." },
    { kind: "line", by: { step: "reply", character: "lyra" }, speaker: "lyra", to: "silas", text: "Keep it locked.", private: true },
  ]
  assert.equal(actingUnseenByNpc(whisper, silas, [lyra, silas, reinhard]), false)
  assert.equal(actingUnseenByNpc(whisper, reinhard, [lyra, silas, reinhard]), true)
})

test("npcPreviousRound shows other NPCs' prior-round visible beats while hiding private beats from others", () => {
  const poppen = pc("poppen", "Poppen")
  const silas = npc("silas", "Silas")
  const reinhard = npc("reinhard", "Reinhard")
  const cast = [poppen, silas, reinhard]

  const allTurns = [
    {
      order: 2,
      encounterId: "the-shipment",
      characters: cast,
      story: [
        { kind: "action", by: { step: "reply", character: "poppen" }, actor: "poppen", text: "Poppen crouches unseen behind the crate.", private: true } as StoryBeat,
        { kind: "action", by: { step: "npc", character: "silas" }, actor: "silas", target: "reinhard", text: "Silas gives Reinhard a single slow nod." } as StoryBeat,
      ],
    },
  ]

  const seenByReinhard = npcPreviousRound(allTurns, { order: 3, encounterId: "the-shipment" }, "reinhard")
  assert.match(seenByReinhard, /Silas gives Reinhard a single slow nod\./)
  assert.doesNotMatch(seenByReinhard, /Poppen/)

  // New encounter does not pull in another encounter's previous round.
  assert.equal(npcPreviousRound(allTurns, { order: 3, encounterId: "the-transaction" }, "reinhard"), "")
})

test("buildNpcActionContext and buildWikiEncounterProgressionPrompt (full and quiet) include SETTLED IN THIS SCENE", () => {
  const lyra = pc("lyra", "Lyra")
  const reinhard = npc("reinhard", "Reinhard")
  const turn: Turn = {
    id: "t3",
    adventureId: "adv1",
    encounterId: "the-shipment",
    title: "The Shipment",
    story: [],
    characters: [lyra, reinhard],
    sceneFacts: [{ id: "silas-nod", text: "Silas has given Reinhard the nod." }],
  }

  const ctx = buildNpcActionContext({
    turn,
    npc: reinhard,
    previousRound: "Silas gives Reinhard a single slow nod.",
    sceneState: sceneStateNote({ sceneTurns: [turn], characters: turn.characters, sceneFacts: turn.sceneFacts, viewer: "reinhard" }),
  })
  assert.match(ctx.contextString, /SETTLED IN THIS SCENE/)
  assert.match(ctx.contextString, /Silas has given Reinhard the nod\./)
  assert.match(ctx.contextString, /Previous Round \(what Reinhard saw and heard\):/)

  const npcPrompt = buildNpcActionPrompt({
    contextString: ctx.contextString,
    npcDetails: ctx.npcDetails,
    npc: reinhard,
    alivePlayerCharacters: [lyra],
    deadPlayerCharacters: [],
    scene: { cast: [{ id: "lyra", name: "Lyra", type: "pc" }, { id: "reinhard", name: "Reinhard", type: "npc" }] },
  })
  assert.match(npcPrompt, /Only once this NPC itself has already voiced its demand/)
  assert.match(npcPrompt, /do NOT say the same demand or threat again in new words/)

  const withoutFirstHit = sceneStateNote({
    sceneTurns: [
      {
        story: [
          { kind: "roll", by: { step: "npc", character: "reinhard" }, character: "reinhard", name: "Reinhard", check: "Mace", natural: 15, total: 19, dc: 12, success: true, attack: { target: "lyra", taken: 5 } },
        ],
      },
    ],
    characters: [lyra, reinhard],
    includeFirstHit: false,
  })
  assert.doesNotMatch(withoutFirstHit, /Blows have already landed/)

  const artifacts = {
    manifest: {
      settingId: "realm-of-myr",
      adventureId: "covert-cargo",
      planId: "covert-cargo",
      title: "Covert Cargo",
      startEncounterId: "the-shipment",
      contentVersion: "1",
      contentHash: "abc",
    },
    encounters: {
      "the-shipment": {
        id: "the-shipment",
        title: "The Shipment",
        sections: { intro: "A boat at a pier.", gmNotes: "Notes." },
        npcRefs: [{ id: "reinhard" }],
        assetIds: [],
        typedLinks: [],
        transitions: [],
      },
    },
    graph: { encounterTransitions: [] },
    entities: { locations: {}, npcProfiles: {}, premadeCharacterProfiles: {}, items: {}, factions: {}, assets: {} },
    characterSheets: { premadeCharacters: {}, npcs: { reinhard: { sheet: reinhard, sheetPath: "reinhard.json" } } },
  } as unknown as RuntimeArtifacts

  const packet = assembleGameplayContextPacket({
    artifacts,
    contentRef: { source: "published", settingId: "realm-of-myr", planId: "covert-cargo", versionId: "1", contentHash: "abc" },
    session: {
      adventureInstanceId: "adv1",
      currentTurnOrder: 3,
      currentTurn: turn,
      allTurns: [],
    },
  })

  const fullPrompt = buildWikiEncounterProgressionPrompt(packet)
  const quietPrompt = buildWikiEncounterProgressionPrompt(packet, undefined, { quiet: true })
  for (const prompt of [fullPrompt, quietPrompt]) {
    assert.match(prompt, /SETTLED IN THIS SCENE/)
    assert.match(prompt, /\[silas-nod\] Silas has given Reinhard the nod\./)
    assert.match(prompt, /"sceneFacts"\?:/)
    assert.match(prompt, /"clearSceneFacts"\?:/)
  }
})

test("in a fight an NPC may not choose to die of its wounds, and in a story scene it may", async () => {
  const lyra = pc("lyra", "Lyra")
  const drake = npc("drake", "Forest Drake", { hitPoints: 1 })
  const ask = (fight: boolean) =>
    buildNpcActionPrompt({ contextString: "", npcDetails: "", npc: drake, alivePlayerCharacters: [lyra], deadPlayerCharacters: [], scene: { cast: [{ id: "drake", name: "Forest Drake", type: "npc" }] }, fight })
  assert.match(ask(false), /set actionType to "die"/)
  assert.match(ask(true), /in a fight only the game's damage kills/)
  assert.doesNotMatch(ask(true), /"die"/)
  const taken: boolean[] = []
  const { generateNpcAction } = createNpcTurnGenerationService({
    llm: {
      generateObject: async ({ schema }: { schema: { safeParse: (value: unknown) => { success: boolean } } }) => {
        taken.push(schema.safeParse({ actionSummary: "It falls dead.", beats: [], actionType: "die" }).success)
        return { object: {} }
      },
    },
  } as never)
  await generateNpcAction("", "drake", undefined, false, true)
  await generateNpcAction("", "drake", undefined, true, true)
  await generateNpcAction("", "drake", undefined, true, false)
  await generateNpcAction("", "drake")
  assert.deepEqual(taken, [false, false, true, true])
})

test("an NPC who never yields is told so, and may not choose to surrender", async () => {
  const lyra = pc("lyra", "Lyra")
  const ask = (extra: Partial<TurnCharacter>) =>
    buildNpcActionPrompt({ contextString: "", npcDetails: "", npc: npc("silas", "Silas", extra), alivePlayerCharacters: [lyra], deadPlayerCharacters: [], scene: { cast: [{ id: "silas", name: "Silas", type: "npc" }] } })
  assert.match(ask({}), /set actionType to "yield"/)
  assert.match(ask({ neverYields: true }), /Silas never surrenders/)
  assert.doesNotMatch(ask({ neverYields: true }), /"yield"/)
  const taken: boolean[] = []
  const { generateNpcAction } = createNpcTurnGenerationService({
    llm: {
      generateObject: async ({ schema }: { schema: { safeParse: (value: unknown) => { success: boolean } } }) => {
        taken.push(schema.safeParse({ actionSummary: "He drops his blade.", beats: [], actionType: "yield" }).success)
        return { object: {} }
      },
    },
  } as never)
  await generateNpcAction("", "silas")
  await generateNpcAction("", "silas", undefined, false, true, true)
  await generateNpcAction("", "silas", undefined, false, false, true)
  assert.deepEqual(taken, [true, false, false])
  // What is told of him on anyone else's turn is bound by the same rule.
  assert.match(castLimitsNote([npc("silas", "Silas", { neverYields: true })]), /Silas: Never surrenders/)
})
