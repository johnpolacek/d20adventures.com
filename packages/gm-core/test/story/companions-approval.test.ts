import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"
import type { Sheet } from "../../src/sheet/sheet"
import {
  activeRecruitedCompanions,
  applyApprovalPatch,
  APPROVAL_DEPARTURE_THRESHOLD,
  approvalBand,
  campCompanions,
  companionApprovalPromptNote,
  npcGoalsPromptNote,
  prepareCampBeat,
  recruitCompanion,
  retrieveItemFromCamp,
  runCompanionCampTalk,
  setNpcGoal,
  settleCampLongRest,
  storeItemAtCamp,
  swapCampCompanion,
  updateNpcGoal,
} from "../../src/story/companions"
import { questJournal } from "../../src/story/journal-book"
import { carryWorldState, emptyWorldState } from "../../src/story/world-state"
import { buildLocalWikiTurnCharacters } from "../../src/wiki-adventures/characters"
import type { RuntimeArtifacts } from "../../src/wiki-adventures/types"

describe("Phase 3.3: Companion recruitment, approval, departure, camp talks & cross-scene NPC goals", () => {
  it("recruits an NPC companion, carries them across scenes and adventures, and supports active/camp swapping", () => {
    const recruited = recruitCompanion(emptyWorldState(), {
      id: "astrid-blackthorn",
      name: "Lady Astrid Blackthorn",
      archetype: "Ranger",
      race: "Human",
      joinedAtEncounterId: "the-aftermath",
      hitPoints: 26,
      maxHitPoints: 32,
      initialApproval: 10,
    })
    assert.equal(recruited.ok, true)
    assert.equal(recruited.active, true)
    assert.equal(activeRecruitedCompanions(recruited.worldState).length, 1)

    // Carries into next encounter via buildLocalWikiTurnCharacters even when encounter has no npcRef for them
    const nextArtifacts = {
      manifest: { level: 3 },
      characterSheets: { premadeCharacters: {}, npcs: {} },
    } as unknown as RuntimeArtifacts
    const nextChars = buildLocalWikiTurnCharacters({
      artifacts: nextArtifacts,
      encounter: { id: "forgotten-temple", npcRefs: [] } as never,
      players: [],
      worldState: recruited.worldState,
    })
    const astridInScene = nextChars.find((c) => c.id === "astrid-blackthorn")
    assert.ok(astridInScene)
    assert.equal(astridInScene.side, "party")
    assert.equal(astridInScene.hitPoints, 26)

    // Carries across adventures via carryWorldState
    const nextAdventureWs = carryWorldState(recruited.worldState)
    assert.equal(nextAdventureWs.companions?.["astrid-blackthorn"]?.name, "Lady Astrid Blackthorn")
    assert.equal(nextAdventureWs.approval?.["astrid-blackthorn"], 10)

    // Swap to camp and back
    const toCamp = swapCampCompanion(recruited.worldState, "astrid-blackthorn", false)
    assert.equal(toCamp.ok, true)
    assert.equal(activeRecruitedCompanions(toCamp.worldState).length, 0)
    assert.equal(campCompanions(toCamp.worldState).length, 1)

    const backActive = swapCampCompanion(toCamp.worldState, "astrid-blackthorn", true)
    assert.equal(backActive.ok, true)
    assert.equal(activeRecruitedCompanions(backActive.worldState).length, 1)
  })

  it("bounds per-turn approval deltas to ±10, computes bands, feeds prompt/journal, and triggers departure at <= -75", () => {
    const start = recruitCompanion(emptyWorldState(), {
      id: "eamon",
      name: "Eamon",
      joinedAtEncounterId: "an-unsolicited-opportunity",
      initialApproval: 5,
    })
    assert.equal(start.ok, true)

    // Clamps oversized +40 delta to +10
    const warmed = applyApprovalPatch(start.worldState, [
      { npcId: "eamon", delta: 40, reason: "Protected innocent dockworkers from the drake." },
    ])
    assert.equal(warmed.changes[0].delta, 10)
    assert.equal(warmed.worldState.approval?.eamon, 15)
    assert.equal(approvalBand(warmed.worldState.approval!.eamon), "warm")
    assert.equal(warmed.departures.length, 0)

    // Prompt note includes score and band
    const note = companionApprovalPromptNote(warmed.worldState)
    assert.match(note, /Eamon.*approval \+15 \(warm/)

    // Journal exposes companion approval to the player UI
    const journal = questJournal(
      {
        artifacts: {
          manifest: { title: "Welcome to Kordavos", startEncounterId: "s1", factions: [] } as never,
          encounters: { s1: { id: "s1", title: "Docks", transitions: [{ toEncounterId: "s2" }] } as never },
          graph: { encounterTransitions: [] },
          entities: { locations: {}, npcProfiles: {} },
        },
      },
      { turns: [{ encounterId: "s1", order: 1, characters: [] }], worldState: warmed.worldState }
    )
    assert.equal(journal.companions?.length, 1)
    assert.equal(journal.companions?.[0].score, 15)
    assert.equal(journal.companions?.[0].band, "warm")
    assert.equal(journal.companions?.[0].status, "active")

    // Drive approval down past departure threshold (-75)
    let ws = { ...warmed.worldState, approval: { eamon: -70 } }
    const snapped = applyApprovalPatch(ws, [{ npcId: "eamon", delta: -10, reason: "Betrayed Joran's lead to House Blackthorn." }])
    assert.equal(snapped.worldState.approval?.eamon, -80)
    assert.ok(snapped.worldState.approval!.eamon <= APPROVAL_DEPARTURE_THRESHOLD)
    assert.equal(snapped.departures.length, 1)
    assert.equal(snapped.worldState.companions?.eamon?.departed, true)
    assert.equal(snapped.worldState.companions?.eamon?.active, false)
    assert.equal(activeRecruitedCompanions(snapped.worldState).length, 0)
  })

  it("runs structured camp beat (swap, one-on-one private talk, pack storage, Long Rest with 16h cooldown) and tracks cross-scene NPC goals", () => {
    let ws = recruitCompanion(emptyWorldState(), {
      id: "wollandora",
      name: "Wollandora",
      joinedAtEncounterId: "meeting-at-the-stones",
      initialApproval: 12,
    }).worldState

    // Persist a cross-scene NPC goal and advance it across encounters
    ws = setNpcGoal(ws, {
      npcId: "wollandora",
      name: "Wollandora",
      goal: "Recover the Valkaran Oath Stone before the Covenant reaches Kordavos.",
      status: "active",
      updatedAtEncounterId: "meeting-at-the-stones",
    })
    ws = updateNpcGoal(ws, "wollandora", { progress: "Tracked barge manifests to Warehouse 14.", updatedAtEncounterId: "arrival-at-the-docks" })
    const goalPrompt = npcGoalsPromptNote(ws, ["wollandora"])
    assert.match(goalPrompt, /Recover the Valkaran Oath Stone/)
    assert.match(goalPrompt, /Warehouse 14/)
    assert.equal(carryWorldState(ws).npcGoals?.wollandora?.status, "active")

    const thalbernSheet = (
      JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/the-midnight-summons/characters/thalbern.json", import.meta.url), "utf8")) as { sheet: Sheet }
    ).sheet
    const pc = {
      id: "thalbern",
      name: "Thalbern",
      type: "pc" as const,
      hitPoints: 10,
      sheet: thalbernSheet,
    }

    // Refuses camp beat while active foe is present
    const refusedInFight = prepareCampBeat({
      characters: [pc, { type: "npc", side: "foe", hitPoints: 20 }],
      worldState: ws,
    })
    assert.equal(refusedInFight.available, false)

    // Opens camp beat outside combat
    const camp = prepareCampBeat({ characters: [pc], worldState: ws })
    assert.equal(camp.available, true)
    assert.deepEqual(camp.talkableCompanionIds, ["wollandora"])

    // One-on-one private campfire talk
    const talk = runCompanionCampTalk({
      worldState: ws,
      companionId: "wollandora",
      heroId: "thalbern",
      topic: "Asked why the Circle fears the Oath Stone.",
      companionReply: "Because whoever wakes it decides whether Valkara remembers its kings or its people.",
      approvalDelta: 6,
      approvalReason: "Listened earnestly at camp.",
      encounterId: "the-dragonbone-inn",
      turnOrder: 4,
    })
    assert.equal(talk.ok, true)
    assert.equal(talk.beat.kind, "line")
    assert.equal(talk.beat.private, true)
    assert.equal(talk.worldState.approval?.wollandora, 18)
    assert.equal(talk.worldState.campTalks?.length, 1)

    // Store and retrieve gear at camp via shared party pack
    const packed = storeItemAtCamp(undefined, { id: "lantern-hooded", kind: "equipment", count: 1 })
    assert.equal(packed.gear.length, 1)
    const taken = retrieveItemFromCamp(packed, "lantern-hooded", 1)
    assert.equal(taken.removed?.id, "lantern-hooded")
    assert.equal(taken.pack.gear.length, 0)

    // Settle Long Rest & enforce SRD 5.2.1 16h post-rest cooldown
    const firstRest = settleCampLongRest({
      characters: [pc as never],
      worldState: talk.worldState,
      roll: () => 5,
    })
    assert.equal(firstRest.ok, true)
    const immediateSecond = settleCampLongRest({
      characters: firstRest.rest.characters,
      worldState: firstRest.worldState,
      clock: firstRest.clock,
      roll: () => 5,
    })
    assert.equal(immediateSecond.ok, false)
  })
})
