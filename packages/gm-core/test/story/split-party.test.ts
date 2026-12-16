import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { jobLane, selectNextJob } from "../../src/host/jobs"
import { filterAdventureForViewer, filterSplitPartyForViewer } from "../../src/host/private-view"
import { journalOf } from "../../src/story/journal-book"
import {
  activeEncounterIds,
  advanceSubGroupTurn,
  heroEncounterId,
  initGroupedSplitParty,
  isPartySplit,
  recordSubGroupUpdate,
  regroupParty,
  splitHeroesToEncounter,
  subGroupHeroIds,
} from "../../src/story/split-party"
import type { KnownFact } from "../../src/story/knowledge"

describe("Phase 4: Split Party — multi-encounter state, per-hero journal/knowledge isolation, independent lanes & regrouping", () => {
  it("splits heroes into separate encounters, keeps room states isolated, advances independently, and regroups cleanly", () => {
    const grouped = initGroupedSplitParty("through-the-halls", ["lyra", "poppen", "branka"])
    assert.equal(isPartySplit(grouped), false)
    assert.equal(heroEncounterId(grouped, "lyra", "through-the-halls"), "through-the-halls")

    // Poppen splits to scout the wine cellar while Lyra and Branka head to the lavish corridor
    const step1 = splitHeroesToEncounter({
      state: grouped,
      fromEncounterId: "through-the-halls",
      toEncounterId: "the-wine-cellar",
      movingHeroIds: ["poppen"],
      allHeroIds: ["lyra", "poppen", "branka"],
    })
    assert.equal(step1.ok, true)
    assert.equal(isPartySplit(step1.state), true)

    const step2 = splitHeroesToEncounter({
      state: step1.state,
      fromEncounterId: "through-the-halls",
      toEncounterId: "the-lavish-corridor",
      movingHeroIds: ["lyra", "branka"],
      allHeroIds: ["lyra", "poppen", "branka"],
    })
    assert.equal(step2.ok, true)
    assert.deepEqual(activeEncounterIds(step2.state).sort(), ["the-lavish-corridor", "the-wine-cellar"])
    assert.deepEqual(subGroupHeroIds(step2.state, "the-wine-cellar"), ["poppen"])
    assert.deepEqual(subGroupHeroIds(step2.state, "the-lavish-corridor").sort(), ["branka", "lyra"])

    // Record encounter-scoped state in both scenes — zero clobbering
    let state = recordSubGroupUpdate({
      state: step2.state,
      encounterId: "the-wine-cellar",
      beats: [{ kind: "narration", by: { step: "round" }, text: "Poppen spots the false wine rack seam." }],
      sceneFacts: [{ id: "rack-seam", text: "Poppen unlatched the false wine rack." }],
      npcStates: { "clive-stonebrook": { alertness: "unaware", x: 10, y: 15 } },
      hazardFlags: { "cellar-hidden-latch": true },
      discoveredFlags: ["cellar.smugglerNote"],
      seenNpcIds: ["clive-stonebrook"],
    })
    state = recordSubGroupUpdate({
      state,
      encounterId: "the-lavish-corridor",
      beats: [{ kind: "narration", by: { step: "round" }, text: "A Blackthorn guard eyes Branka suspiciously." }],
      sceneFacts: [{ id: "guard-bribed", text: "Lyra slipped the guard five silver marks." }],
      npcStates: { "blackthorn-guard": { alertness: "suspicious", x: 5, y: 20 } },
      hazardFlags: { "corridor-door-unlocked": true },
      discoveredFlags: ["corridor.guardBribed"],
      seenNpcIds: ["blackthorn-guard"],
      mode: "combat",
    })

    // Verify zero cross-scene clobbering
    assert.equal(state.activeScenes["the-wine-cellar"].mode, "exploration")
    assert.equal(state.activeScenes["the-lavish-corridor"].mode, "combat")
    assert.equal(state.activeScenes["the-wine-cellar"].npcStates?.["clive-stonebrook"]?.alertness, "unaware")
    assert.equal(state.activeScenes["the-wine-cellar"].npcStates?.["blackthorn-guard"], undefined)
    assert.equal(state.activeScenes["the-lavish-corridor"].hazardFlags?.["cellar-hidden-latch"], undefined)

    // Advance sub-group A twice independently without touching sub-group B
    const adv1 = advanceSubGroupTurn({ state, encounterId: "the-wine-cellar" })
    assert.equal(adv1.ok, true)
    assert.equal(adv1.turnNumber, 2)
    assert.equal(adv1.state.activeScenes["the-lavish-corridor"].turnNumber, 1)

    // Regroup everyone at the-speech and share knowledge discovered while split
    const knowledge: KnownFact[] = [
      { id: "k-cellar", text: "The wine rack hides a smuggler's shipping ledger.", knownBy: ["poppen"] },
      { id: "k-corridor", text: "Thaddeus's guards take bribes from Silverhand.", knownBy: ["lyra", "branka"] },
    ]
    const reunited = regroupParty({ state: adv1.state, targetEncounterId: "the-speech", knowledge })
    assert.equal(isPartySplit(reunited.state), false)
    assert.deepEqual(activeEncounterIds(reunited.state), ["the-speech"])
    assert.deepEqual(reunited.reunitedHeroIds.sort(), ["branka", "lyra", "poppen"])
    assert.equal(reunited.knowledge.find((f) => f.id === "k-cellar")?.knownBy.includes("lyra"), true)
    assert.equal(reunited.knowledge.find((f) => f.id === "k-corridor")?.knownBy.includes("poppen"), true)
  })

  it("isolates per-hero journal, lore book, stage beats, and knowledge while split, and merges on regroup", () => {
    const content = {
      artifacts: {
        manifest: {
          title: "Welcome to Kordavos",
          startEncounterId: "through-the-halls",
          factions: [],
          worldFlags: {
            "cellar.smugglerNote": { type: "boolean" as const, journal: { true: "Found a smuggler ledger behind the wine rack." } },
            "corridor.guardBribed": { type: "boolean" as const, journal: { true: "Bribed the Blackthorn corridor guard." } },
          },
        },
        encounters: {
          "through-the-halls": {
            id: "through-the-halls",
            title: "Through the Halls",
            objective: "Split up to search Blackthorn Manor.",
            locationId: "manor-halls",
            npcRefs: [],
            transitions: [
              { fromEncounterId: "through-the-halls", toEncounterId: "the-wine-cellar" },
              { fromEncounterId: "through-the-halls", toEncounterId: "the-lavish-corridor" },
            ],
          },
          "the-wine-cellar": {
            id: "the-wine-cellar",
            title: "The Wine Cellar",
            objective: "Search the casks for hidden contraband.",
            locationId: "wine-cellar",
            npcRefs: [{ id: "clive-stonebrook" }],
            settableFlags: ["cellar.smugglerNote"],
            transitions: [{ fromEncounterId: "the-wine-cellar", toEncounterId: "the-speech" }],
          },
          "the-lavish-corridor": {
            id: "the-lavish-corridor",
            title: "The Lavish Corridor",
            objective: "Get past the upstairs guards.",
            locationId: "lavish-corridor",
            npcRefs: [{ id: "blackthorn-guard" }],
            settableFlags: ["corridor.guardBribed"],
            transitions: [{ fromEncounterId: "the-lavish-corridor", toEncounterId: "the-speech" }],
          },
          "the-speech": {
            id: "the-speech",
            title: "The Speech",
            objective: "Rejoin the ballroom before Thaddeus speaks.",
            locationId: "ballroom",
            npcRefs: [],
            transitions: [],
          },
        },
        graph: {
          encounterTransitions: [
            { fromEncounterId: "through-the-halls", toEncounterId: "the-wine-cellar" },
            { fromEncounterId: "through-the-halls", toEncounterId: "the-lavish-corridor" },
            { fromEncounterId: "the-wine-cellar", toEncounterId: "the-speech" },
            { fromEncounterId: "the-lavish-corridor", toEncounterId: "the-speech" },
          ],
        },
        entities: {
          locations: {
            "manor-halls": { id: "manor-halls", title: "Manor Halls", sections: {} },
            "wine-cellar": { id: "wine-cellar", title: "Wine Cellar", sections: {} },
            "lavish-corridor": { id: "lavish-corridor", title: "Lavish Corridor", sections: {} },
            ballroom: { id: "ballroom", title: "Grand Ballroom", sections: {} },
          },
          npcProfiles: {
            "clive-stonebrook": { id: "clive-stonebrook", title: "Clive Stonebrook", sections: {} },
            "blackthorn-guard": { id: "blackthorn-guard", title: "Blackthorn Guard", sections: {} },
          },
        },
      },
    } as never

    let split = initGroupedSplitParty("through-the-halls", ["poppen", "lyra"])
    split = (splitHeroesToEncounter({ state: split, fromEncounterId: "through-the-halls", toEncounterId: "the-wine-cellar", movingHeroIds: ["poppen"], allHeroIds: ["poppen", "lyra"] }) as { ok: true; state: typeof split }).state
    split = (splitHeroesToEncounter({ state: split, fromEncounterId: "through-the-halls", toEncounterId: "the-lavish-corridor", movingHeroIds: ["lyra"], allHeroIds: ["poppen", "lyra"] }) as { ok: true; state: typeof split }).state
    split = recordSubGroupUpdate({
      state: split,
      encounterId: "the-wine-cellar",
      beats: [{ kind: "narration", by: { step: "round" }, text: "Poppen unlocks the hidden rack." }],
      discoveredFlags: ["cellar.smugglerNote"],
      seenNpcIds: ["clive-stonebrook"],
    })
    split = recordSubGroupUpdate({
      state: split,
      encounterId: "the-lavish-corridor",
      beats: [{ kind: "narration", by: { step: "round" }, text: "Lyra slips past the velvet curtain." }],
      discoveredFlags: ["corridor.guardBribed"],
      seenNpcIds: ["blackthorn-guard"],
    })

    const turns = [
      { encounterId: "through-the-halls", order: 1, characters: [] },
      { encounterId: "the-wine-cellar", order: 2, characters: [{ id: "clive-stonebrook", name: "Clive Stonebrook", type: "npc" }] },
      { encounterId: "the-lavish-corridor", order: 3, characters: [{ id: "blackthorn-guard", name: "Blackthorn Guard", type: "npc" }] },
    ]
    const worldState = { deadNpcs: {}, flags: { "cellar.smugglerNote": true, "corridor.guardBribed": true }, factions: {}, attitudes: {} }

    // Poppen's journal: sees ONLY Wine Cellar objective, cellar flag, and Clive — ZERO leak of Lavish Corridor, guard bribe, or Blackthorn Guard
    const poppenJournal = journalOf(content, { turns, worldState, viewerHeroId: "poppen", splitParty: split })
    assert.equal(poppenJournal.quests.objective?.title, "The Wine Cellar")
    assert.equal(poppenJournal.quests.facts.some((f) => f.id === "flag:cellar.smugglerNote"), true)
    assert.equal(poppenJournal.quests.facts.some((f) => f.id === "flag:corridor.guardBribed"), false)
    assert.equal(poppenJournal.lore.some((l) => !l.locked && l.title === "Clive Stonebrook"), true)
    assert.equal(poppenJournal.lore.some((l) => !l.locked && l.title === "Blackthorn Guard"), false)
    assert.equal(poppenJournal.lore.some((l) => !l.locked && l.title === "Lavish Corridor"), false)

    // Lyra's journal: sees ONLY Lavish Corridor objective, guard bribe, and Blackthorn Guard — ZERO leak of Wine Cellar
    const lyraJournal = journalOf(content, { turns, worldState, viewerHeroId: "lyra", splitParty: split })
    assert.equal(lyraJournal.quests.objective?.title, "The Lavish Corridor")
    assert.equal(lyraJournal.quests.facts.some((f) => f.id === "flag:corridor.guardBribed"), true)
    assert.equal(lyraJournal.quests.facts.some((f) => f.id === "flag:cellar.smugglerNote"), false)
    assert.equal(lyraJournal.lore.some((l) => !l.locked && l.title === "Blackthorn Guard"), true)
    assert.equal(lyraJournal.lore.some((l) => !l.locked && l.title === "Clive Stonebrook"), false)

    // Stage & beat isolation via filterSplitPartyForViewer
    const knowledge: KnownFact[] = [
      { id: "k1", text: "Cellar secret", knownBy: ["poppen"] },
      { id: "k2", text: "Corridor secret", knownBy: ["lyra"] },
    ]
    const poppenView = filterSplitPartyForViewer({
      splitParty: split,
      viewer: { observer: false, mine: new Set(["poppen"]), userId: "u-poppen" },
      fallbackEncounterId: "through-the-halls",
      knowledge,
    })
    assert.equal(poppenView.activeEncounterId, "the-wine-cellar")
    assert.equal(poppenView.visibleScenes.length, 1)
    assert.equal(poppenView.visibleScenes[0].encounterId, "the-wine-cellar")
    assert.deepEqual(poppenView.knowledge.map((k) => k.id), ["k1"])

    // Observing host sees both active scenes and all knowledge
    const hostView = filterSplitPartyForViewer({
      splitParty: split,
      viewer: { observer: true, mine: new Set(), userId: "u-host" },
      fallbackEncounterId: "through-the-halls",
      knowledge,
    })
    assert.equal(hostView.visibleScenes.length, 2)
    assert.equal(hostView.knowledge.length, 2)

    // After regrouping, both heroes share each other's journal flags and places!
    const reunited = regroupParty({ state: split, targetEncounterId: "the-speech", knowledge })
    const lyraAfterRegroup = journalOf(content, { turns, worldState, viewerHeroId: "lyra", splitParty: reunited.state })
    assert.equal(lyraAfterRegroup.quests.facts.some((f) => f.id === "flag:cellar.smugglerNote"), true)
    assert.equal(lyraAfterRegroup.quests.facts.some((f) => f.id === "flag:corridor.guardBribed"), true)
    assert.equal(lyraAfterRegroup.lore.some((l) => !l.locked && l.title === "Wine Cellar"), true)
  })

  it("schedules split-party jobs in separate encounters concurrently without deadlocking", () => {
    const now = 1_000_000
    const running = [
      { _id: "j1", kind: "continue" as const, characterId: "poppen", encounterId: "the-wine-cellar", createdAt: now - 500, startedAt: now - 400 },
    ]
    const queued = [
      { _id: "j2", kind: "reply" as const, characterId: "lyra", encounterId: "the-lavish-corridor", target: { id: "guard", kind: "npc" }, createdAt: now - 300 },
      { _id: "j3", kind: "reply" as const, characterId: "poppen", encounterId: "the-wine-cellar", createdAt: now - 200 },
    ]

    const lane = (job: (typeof running)[number] | (typeof queued)[number]) =>
      jobLane(job, { gathering: false, splitParty: true })

    // Sub-group B (the-lavish-corridor) runs immediately alongside Sub-group A's continue job in the-wine-cellar!
    const picked = selectNextJob(running, queued, now, { lane, max: 3 })
    assert.equal(picked.next?._id, "j2")
  })

  it("filterAdventureForViewer scrubs other sub-groups' splitParty scenes, locations, and discovery logs", () => {
    const grouped = initGroupedSplitParty("through-the-halls", ["lyra", "poppen"])
    let split = splitHeroesToEncounter({
      state: grouped,
      fromEncounterId: "through-the-halls",
      toEncounterId: "the-wine-cellar",
      movingHeroIds: ["poppen"],
      allHeroIds: ["lyra", "poppen"],
    }).state
    split = recordSubGroupUpdate({
      state: split,
      encounterId: "the-wine-cellar",
      discoveredFlags: ["cellar.smugglerNote"],
      seenNpcIds: ["clive-stonebrook"],
    })
    const adventure = {
      ownerId: "u-host",
      playerIds: ["u-lyra", "u-poppen"],
      knowledge: [
        { id: "k1", text: "Cellar secret", knownBy: ["poppen"] },
        { id: "k2", text: "Hall secret", knownBy: ["lyra"] },
      ],
      splitParty: split,
    }
    const forLyra = filterAdventureForViewer(adventure, { observer: false, mine: new Set(["lyra"]), userId: "u-lyra" })
    assert.deepEqual(Object.keys(forLyra.splitParty?.activeScenes ?? {}), ["through-the-halls"])
    assert.equal(forLyra.splitParty?.heroEncounters.poppen, undefined)
    assert.equal(forLyra.splitParty?.heroDiscoveredFlags?.poppen, undefined)
    assert.equal(forLyra.splitParty?.heroSeenNpcs?.poppen, undefined)
    assert.deepEqual(forLyra.knowledge?.map((k) => k.id), ["k2"])

    const forHost = filterAdventureForViewer(adventure, { observer: true, mine: new Set(), userId: "u-host" })
    assert.deepEqual(Object.keys(forHost.splitParty?.activeScenes ?? {}).sort(), ["the-wine-cellar", "through-the-halls"])
    assert.deepEqual(forHost.splitParty?.heroDiscoveredFlags?.poppen, ["cellar.smugglerNote"])
  })
})
