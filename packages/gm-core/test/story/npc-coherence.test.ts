import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { buildRollOutcomePrompt } from "../../src/services/adventure-roll-result-service"
import { buildNpcActionContext, isNpcOwnBeat, npcSituationalAwareness } from "../../src/services/npc-turn-generation-service"
import { npcEarlierTurns, npcPreviousRound, selectScopedNpcsForBeat } from "../../src/services/npc-turn-service"
import { npcShouldAct } from "../../src/sheet/encounter-mode"
import { planPartyBanter } from "../../src/story/banter"
import type { StoryBeat } from "../../src/story/beats"
import { storyParagraphs } from "../../src/story/render"
import { sameSetPredicate, sceneTurnsOf } from "../../src/story/scene-state"
import type { Turn, TurnCharacter } from "../../src/types/adventure"

const pc = (id: string, name: string, extra: Partial<TurnCharacter> = {}): TurnCharacter =>
  ({ id, name, type: "pc", initiative: 10, hitPoints: 20, healthPercent: 100, hasReplied: false, isComplete: false, ...extra }) as TurnCharacter

const npc = (id: string, name: string, extra: Partial<TurnCharacter> = {}): TurnCharacter =>
  ({ id, name, type: "npc", side: "none", initiative: 5, hitPoints: 20, healthPercent: 100, hasReplied: false, isComplete: false, ...extra }) as TurnCharacter

describe("NPC behavioral coherence engine invariants", () => {
  it("spans continuous same-set encounter transitions while stopping at different locations or rests and filtering private beats", () => {
    const encounters = {
      "the-shipment": { locationId: "forest-pier" },
      "the-disturbance": { locationId: "forest-pier" },
      "the-transaction": { locationId: "forest-pier" },
      "camp-rest": { locationId: "forest-pier", rest: "long" },
      "well-met": { locationId: "marquis-road" },
    }
    const samePier = sameSetPredicate(encounters, "the-disturbance")
    assert.equal(samePier("the-shipment"), true)
    assert.equal(samePier("the-disturbance"), true)
    assert.equal(samePier("the-transaction"), true)
    assert.equal(samePier("camp-rest"), false)
    assert.equal(samePier("well-met"), false)

    const lyra = pc("lyra", "Lyra")
    const poppen = pc("poppen", "Poppen")
    const silas = npc("silas", "Silas")
    const aelar = npc("aelar", "Aelar")
    const cast = [lyra, poppen, silas, aelar]

    const allTurns = [
      { order: 1, encounterId: "well-met", characters: cast, story: [{ kind: "line", by: { step: "npc", character: "silas" }, speaker: "silas", text: "Old road line." } as StoryBeat] },
      {
        order: 2,
        encounterId: "the-shipment",
        characters: cast,
        story: [
          { kind: "action", by: { step: "reply", character: "poppen" }, actor: "poppen", text: "Poppen whispers to himself in the brush.", private: true } as StoryBeat,
          { kind: "line", by: { step: "roll", character: "lyra" }, speaker: "silas", to: "lyra", text: "Hurry with the crate, scholar." } as StoryBeat,
          { kind: "line", by: { step: "npc", character: "aelar" }, speaker: "aelar", to: "silas", text: "Were you followed, Silas?" } as StoryBeat,
        ],
      },
    ]
    const current = { order: 3, encounterId: "the-disturbance", story: [] as StoryBeat[] }

    assert.deepEqual(
      sceneTurnsOf(allTurns, current, samePier).map((t) => t.order),
      [2, 3]
    )

    // Previous round carries over across the-shipment -> the-disturbance, filtering Poppen's private beat
    const prevSeen = npcPreviousRound(allTurns, current, "silas", samePier)
    assert.match(prevSeen, /Hurry with the crate, scholar\./)
    assert.match(prevSeen, /Were you followed, Silas\?/)
    assert.doesNotMatch(prevSeen, /Poppen/)

    // npcEarlierTurns also sees beats Silas spoke inside step: "roll" across same-set transitions
    const earlier = npcEarlierTurns(allTurns, current, "silas", samePier)
    assert.match(earlier, /Hurry with the crate, scholar\./)
    assert.doesNotMatch(earlier, /Old road line/)
  })

  it("builds deterministic per-NPC situational awareness across roll and npc steps without leaking private beats", () => {
    const lyra = pc("lyra", "Lyra")
    const poppen = pc("poppen", "Poppen")
    const silas = npc("silas", "Silas")
    const turn: Turn = {
      id: "t2",
      adventureId: "a1",
      encounterId: "the-disturbance",
      title: "The Disturbance",
      characters: [lyra, poppen, silas],
      story: [
        { kind: "line", by: { step: "intro" }, speaker: "silas", to: "lyra", text: "Intro line." },
        { kind: "line", by: { step: "roll", character: "lyra" }, speaker: "silas", to: "lyra", text: "Stop stalling and give me your word." },
        { kind: "action", by: { step: "reply", character: "poppen" }, actor: "poppen", text: "Poppen draws a dagger silently.", private: true },
        { kind: "line", by: { step: "reply", character: "lyra" }, speaker: "lyra", to: "silas", text: "Wait, Silas, do you still want my reading?" },
      ],
    }

    assert.equal(isNpcOwnBeat(turn.story[0], "silas"), false)
    assert.equal(isNpcOwnBeat(turn.story[1], "silas"), true)

    const awareness = npcSituationalAwareness(turn, silas)
    assert.match(awareness, /What Silas has ALREADY said or done earlier in this round/)
    assert.match(awareness, /Stop stalling and give me your word\./)
    assert.match(awareness, /Visible developments since Silas's last beat \(Silas was directly addressed\)/)
    assert.match(awareness, /Wait, Silas, do you still want my reading\?/)
    assert.doesNotMatch(awareness, /Poppen/)

    const ctx = buildNpcActionContext({
      turn,
      npc: silas,
      worldState: { attitudes: { silas: "unfriendly" } },
    })
    assert.match(ctx.contextString, /Current Attitude toward the party: unfriendly\./)
    assert.match(ctx.contextString, /What Silas has ALREADY said or done earlier in this round/)
  })

  it("defers NPC dialogue in non-social roll outcomes when upcoming NPC turns exist, while allowing social check responses", () => {
    const base = {
      narrativeContext: "Lyra studies the crate.",
      encounterInstructions: "Keep the crate shut.",
      presentNpcs: "Silas, Reinhard, Aelar",
      dead: [],
      playerActionText: "Poppen creeps closer.",
      characterName: "Poppen",
      rollType: "Dexterity (Stealth)",
      totalResult: 7,
      difficulty: 14,
      margin: -7,
      scene: { cast: [{ id: "poppen", name: "Poppen", type: "pc" as const }, { id: "silas", name: "Silas", type: "npc" as const }] },
    }

    const deferred = buildRollOutcomePrompt({
      ...base,
      upcomingNpcs: ["Silas", "Reinhard", "Aelar"],
      previousRound: 'Silas to Lyra: "Give me your word."',
    })
    assert.match(deferred, /UPCOMING NPC TURNS THIS ROUND: Silas, Reinhard, Aelar/)
    assert.match(deferred, /Do NOT put spoken dialogue \("line" beats\)/)
    assert.match(deferred, /Previous Round \(same scene, for continuity\):/)

    const social = buildRollOutcomePrompt({
      ...base,
      rollType: "Charisma (Persuasion)",
      totalResult: 16,
      difficulty: 12,
      margin: 4,
      isSocialCheck: true,
      upcomingNpcs: ["Sister Mira"],
    })
    assert.doesNotMatch(social, /UPCOMING NPC TURNS THIS ROUND/)
    assert.match(social, /An NPC's spoken line is optional and brief/)
  })

  it("prevents Open Spotlight roll+turn double-reactions and stops unaddressed exit chasing in parallel exploration", () => {
    const lyra = pc("lyra", "Lyra", { hasReplied: true, isComplete: true })
    const mira = npc("mira", "Sister Mira", { initiative: 10 })
    const dmitri = npc("dmitri", "Dmitri Volkov", { initiative: 8 })
    const cast = [lyra, mira, dmitri]

    const rollAnsweredBeat: StoryBeat[] = [
      { kind: "line", by: { step: "reply", character: "lyra" }, speaker: "lyra", to: "mira", text: "Bless our road, Sister." },
      { kind: "line", by: { step: "roll", character: "lyra" }, speaker: "mira", to: "lyra", text: "Valkara keep your steps sure." },
    ]
    const exploreTurn = { mode: "exploration" as const, characters: cast, story: rollAnsweredBeat }

    // Mira already spoke in Lyra's roll outcome: neither Mira nor unaddressed Dmitri double-reacts in exploration
    assert.equal(npcShouldAct({ npc: mira, turn: exploreTurn, storySince: rollAnsweredBeat }), false)
    assert.equal(npcShouldAct({ npc: dmitri, turn: exploreTurn, storySince: rollAnsweredBeat }), false)

    // In combat, mechanical turns still run
    const combatTurn = { mode: "combat" as const, characters: cast, story: rollAnsweredBeat }
    assert.equal(npcShouldAct({ npc: mira, turn: combatTurn, storySince: rollAnsweredBeat }), true)

    // Parallel exploration: clicking an exit without addressing any NPC does not fire an unaddressed lead NPC
    const exitBeat: StoryBeat[] = [{ kind: "action", by: { step: "reply", character: "lyra" }, actor: "lyra", text: "Lyra walks on down the road." }]
    assert.deepEqual(
      selectScopedNpcsForBeat({ characters: cast, story: exitBeat, beat: exitBeat, clickedKind: "exit" }),
      []
    )
    // Explicitly addressing Dmitri while exiting still lets Dmitri answer
    const addressedExitBeat: StoryBeat[] = [{ kind: "line", by: { step: "reply", character: "lyra" }, speaker: "lyra", to: "dmitri", text: "Safe travels, Dmitri!" }]
    assert.deepEqual(
      selectScopedNpcsForBeat({ characters: cast, story: addressedExitBeat, beat: addressedExitBeat, clickedKind: "exit" }),
      ["dmitri"]
    )

    // Physical notice in a roll outcome (without speaking) gives the follow-up turn to the noticing NPC, not a higher-initiative bystander
    const reinhard = npc("reinhard", "Reinhard", { initiative: 12 })
    const sentry = npc("sentry", "Elven Fighter", { initiative: 4 })
    const failedHideBeat: StoryBeat[] = [
      { kind: "action", by: { step: "reply", character: "lyra" }, actor: "lyra", text: "Lyra slips into the bushes." },
      { kind: "action", by: { step: "roll", character: "lyra" }, actor: "sentry", text: "The elven fighter snaps his head toward the shaking leaves." },
    ]
    const hideTurn = { mode: "exploration" as const, characters: [lyra, reinhard, sentry], story: failedHideBeat }
    assert.equal(npcShouldAct({ npc: sentry, turn: hideTurn, storySince: failedHideBeat }), true)
    assert.equal(npcShouldAct({ npc: reinhard, turn: hideTurn, storySince: failedHideBeat }), false)
    assert.deepEqual(selectScopedNpcsForBeat({ characters: [lyra, reinhard, sentry], story: failedHideBeat, beat: failedHideBeat }), ["sentry"])
  })

  it("keeps consecutive lines by the same speaker separate when switching recipients in storyParagraphs", () => {
    const by = { step: "npc" as const, character: "silas" }
    const story: StoryBeat[] = [
      { kind: "action", by, actor: "silas", target: "aelar", text: "Silas faces Aelar." },
      { kind: "line", by, speaker: "silas", to: "aelar", text: "Nobody followed me." },
      { kind: "line", by, speaker: "silas", to: "aelar", text: "Keep your guard on the bank." },
      { kind: "line", by, speaker: "silas", to: "lyra", text: "Now give me your word on the crate, scholar." },
    ]
    const paragraphs = storyParagraphs(story)
    assert.equal(paragraphs.length, 2)
    assert.equal(paragraphs[0].beats.length, 3)
    assert.match(paragraphs[0].text, /Nobody followed me\. Keep your guard on the bank\./)
    assert.equal(paragraphs[1].beats.length, 1)
    assert.equal(paragraphs[1].text, '"Now give me your word on the crate, scholar."')
  })

  it("skips casual party banter when positioned companions are far apart across a floor plan", () => {
    const intro: StoryBeat = { kind: "narration", by: { step: "intro" }, text: "A sudden disturbance throws the meeting off course." }
    const lyra = pc("lyra", "Lyra", { controlledBy: "player", position: { x: 14, y: 5 } })
    const poppen = pc("poppen", "Poppen", { controlledBy: "ai", position: { x: -16, y: 14 } })
    const thalbern = pc("thalbern", "Thalbern", { controlledBy: "ai", position: { x: -5, y: -21 } })

    assert.equal(
      planPartyBanter({
        turn: { order: 2, encounterId: "the-disturbance", mode: "exploration", story: [intro], characters: [lyra, poppen, thalbern] },
      }),
      null
    )

    // When standing side by side within 20 feet, banter plans normally
    const closePoppen = { ...poppen, position: { x: 0, y: 0 } }
    const closeThalbern = { ...thalbern, position: { x: 6, y: 4 } }
    const plan = planPartyBanter({
      turn: { order: 2, encounterId: "the-gates", mode: "exploration", story: [intro], characters: [lyra, closePoppen, closeThalbern] },
    })
    assert.ok(plan)
    assert.equal(plan.mode, "dialogue")
  })
})
