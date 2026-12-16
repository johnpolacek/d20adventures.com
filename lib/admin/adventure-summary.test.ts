import assert from "node:assert/strict"
import { test } from "node:test"
import type { Doc, Id } from "@/convex/_generated/dataModel"
import { buildAdminAdventureSummary, formatDuration, formatSlugTitle } from "./adventure-summary"

function makeAdventure(overrides: Partial<Doc<"adventures">> = {}): Doc<"adventures"> {
  return {
    _id: "j572d8t22w5bry6yz481eenwrn8kz212" as Id<"adventures">,
    _creationTime: 1_700_000_000_000,
    planId: "the-midnight-summons",
    settingId: "realm-of-myr",
    ownerId: "user_owner",
    playerIds: ["user_owner"],
    players: [{ userId: "user_owner", characterId: "thalbern" }],
    status: "active",
    startedAt: 1_700_000_000_000,
    title: "The Midnight Summons",
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_900_000,
    ...overrides,
  }
}

function makeTurn(order: number, overrides: Partial<Doc<"turns">> = {}): Doc<"turns"> {
  return {
    _id: `turn_${order}` as Id<"turns">,
    _creationTime: 1_700_000_000_000 + order * 60_000,
    adventureId: "j572d8t22w5bry6yz481eenwrn8kz212" as Id<"adventures">,
    encounterId: "clearing",
    title: "The Moonlit Clearing",
    mode: "exploration",
    order,
    createdAt: 1_700_000_000_000 + order * 60_000,
    story: [],
    characters: [
      {
        id: "thalbern",
        name: "Thalbern",
        type: "pc",
        userId: "user_owner",
        initiative: 12,
        isComplete: true,
        hasReplied: true,
        hitPoints: 14,
        healthPercent: 70,
        race: "Human",
        archetype: "Fighter",
      },
    ],
    ...overrides,
  }
}

test("buildAdminAdventureSummary groups rounds by scene and formats replies, prose, private beats, and rolls", () => {
  const adventure = makeAdventure({
    endedAt: 1_700_000_900_000,
    status: "completed",
    worldState: {
      deadNpcs: { owlbear: { atEncounterId: "owlbear-den", round: 2, name: "Owlbear" } },
      flags: { rescued_wollandora: true },
      factions: {},
      attitudes: { wollandora: "friendly" },
    },
    knowledge: [{ id: "k1", text: "The cult left tracks north.", knownBy: ["thalbern"] }],
  })

  const turns: Doc<"turns">[] = [
    makeTurn(1, {
      encounterId: "clearing",
      title: "The Moonlit Clearing",
      story: [
        { kind: "narration", by: { step: "intro" }, text: "Mist clings to the roots of the pines." },
        { kind: "reply", by: { step: "reply", character: "thalbern" }, character: "thalbern", text: "I inspect the claw marks on the oak." },
        {
          kind: "roll",
          by: { step: "roll", character: "thalbern" },
          character: "thalbern",
          name: "Thalbern",
          check: "Survival",
          natural: 16,
          modifier: 2,
          total: 18,
          dc: 14,
          success: true,
        },
        {
          kind: "line",
          by: { step: "roll", character: "thalbern" },
          speaker: "thalbern",
          private: true,
          text: "Fresh feathers — an owlbear passed here.",
        },
      ],
    }),
    makeTurn(2, {
      encounterId: "owlbear-den",
      title: "The Owlbear's Den",
      mode: "combat",
      characters: [
        {
          id: "thalbern",
          name: "Thalbern",
          type: "pc",
          userId: "user_owner",
          initiative: 15,
          isComplete: true,
          hasReplied: true,
          hitPoints: 8,
          healthPercent: 40,
          race: "Human",
          archetype: "Fighter",
          conditions: [{ id: "prone" }],
        },
        {
          id: "owlbear",
          name: "Owlbear",
          type: "npc",
          initiative: 10,
          isComplete: true,
          hasReplied: true,
          dead: true,
        },
      ],
      story: [
        { kind: "reply", by: { step: "reply", character: "thalbern" }, character: "thalbern", text: "I swing my longsword at the owlbear." },
        {
          kind: "roll",
          by: { step: "roll", character: "thalbern" },
          character: "thalbern",
          name: "Thalbern",
          check: "Longsword",
          natural: 20,
          modifier: 5,
          total: 25,
          dc: 13,
          success: true,
          attack: { target: "owlbear", critical: true, taken: 17, damage: [{ type: "slashing", dice: [8, 6], bonus: 3, total: 17 }] },
        },
      ],
    }),
  ]

  const summary = buildAdminAdventureSummary(adventure, turns)

  assert.equal(summary.stats.rounds, 2)
  assert.equal(summary.stats.scenes, 2)
  assert.equal(summary.stats.combatRounds, 1)
  assert.equal(summary.stats.playerInputs, 2)
  assert.equal(summary.stats.rolls, 2)
  assert.equal(summary.stats.rollsPassed, 2)
  assert.equal(summary.stats.criticalHits, 1)
  assert.equal(summary.stats.durationMs, 900_000)
  assert.equal(summary.stats.pendingNote, undefined)

  assert.equal(summary.scenes.length, 2)
  assert.equal(summary.scenes[0].rounds[0].entries.length, 4)
  assert.equal(summary.scenes[0].rounds[0].entries[1].kind, "reply")
  assert.equal(summary.scenes[0].rounds[0].entries[3].kind, "prose")
  if (summary.scenes[0].rounds[0].entries[3].kind === "prose") {
    assert.equal(summary.scenes[0].rounds[0].entries[3].privateLabel, "Private · Thalbern")
  }

  const attackRoll = summary.scenes[1].rounds[0].entries[1]
  assert.equal(attackRoll.kind, "roll")
  if (attackRoll.kind === "roll") {
    assert.equal(attackRoll.verdict, "Critical Hit")
    assert.equal(attackRoll.critical, true)
    assert.equal(attackRoll.target, "AC 13 vs Owlbear")
    assert.deepEqual(attackRoll.details, ["Owlbear takes 17 slashing damage"])
  }

  assert.equal(summary.party.length, 1)
  assert.equal(summary.party[0].status, "bloodied")
  assert.deepEqual(summary.party[0].conditions, ["Prone"])
  assert.equal(summary.world.deadNpcs.length, 1)
  assert.equal(summary.world.flags[0].key, "Rescued Wollandora")
  assert.equal(summary.world.knowledge[0].knowers[0], "Thalbern")
})

test("formatSlugTitle and formatDuration format common values cleanly", () => {
  assert.equal(formatSlugTitle("the-road-to-kordavos"), "The Road to Kordavos")
  assert.equal(formatDuration(null), "—")
  assert.equal(formatDuration(20_000), "<1m")
  assert.equal(formatDuration(25 * 60_000), "25m")
  assert.equal(formatDuration(95 * 60_000), "1h 35m")
})
