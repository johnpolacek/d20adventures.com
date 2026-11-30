import assert from "node:assert/strict"
import test from "node:test"
import {
  activeVariants,
  applyWorldEffects,
  applyWorldStatePatch,
  carryWorldState,
  clampFaction,
  emptyWorldState,
  evaluateCondition,
  factionTier,
  influenceRollMode,
  isNpcDead,
  mergeWorldState,
  normalizeWorldState,
  recordDeaths,
  shiftAttitude,
  worldStateNote,
} from "../../src/story/world-state"
import { buildLocalWikiTurnCharacters } from "../../src/wiki-adventures/characters"
import type { RuntimeArtifacts, RuntimeEncounter } from "../../src/wiki-adventures/types"

test("recordDeaths tracks slain non-summoned NPCs and preserves earlier death records", () => {
  const ws1 = recordDeaths(
    undefined,
    [
      { id: "silas", name: "Silas", type: "npc", hitPoints: 0 },
      { id: "wolf-summon", name: "Wolf", type: "npc", hitPoints: 0, master: { summoned: true } },
      { id: "hero-1", name: "Thalbern", type: "pc", hitPoints: 0, dead: true },
      { id: "reinhard", name: "Reinhard", type: "npc", hitPoints: 14 },
    ],
    "battle-on-the-boat",
    3
  )
  assert.equal(isNpcDead(ws1, "silas"), true)
  assert.equal(isNpcDead(ws1, "wolf-summon"), false)
  assert.equal(isNpcDead(ws1, "hero-1"), false)
  assert.equal(isNpcDead(ws1, "reinhard"), false)
  assert.deepEqual(ws1.deadNpcs.silas, { atEncounterId: "battle-on-the-boat", round: 3, name: "Silas" })

  // Later encounter does not overwrite original death location/round.
  const ws2 = recordDeaths(ws1, [{ id: "silas", name: "Silas", type: "npc", dead: true }], "later-scene", 9)
  assert.deepEqual(ws2.deadNpcs.silas, { atEncounterId: "battle-on-the-boat", round: 3, name: "Silas" })
})

test("evaluateCondition supports flags, alive/dead, factions, attitudes, and boolean combinators", () => {
  const ws = normalizeWorldState({
    deadNpcs: { silas: { atEncounterId: "battle-on-the-boat", round: 2, name: "Silas" } },
    flags: { "oathStone.reachedKordavos": false, "kordavos.ending": "the-new-dawn" },
    factions: { "house-blackthorn": -25, "house-valtor": 30 },
    attitudes: { garlan: "friendly" },
  })

  assert.equal(evaluateCondition(ws, { dead: "silas" }), true)
  assert.equal(evaluateCondition(ws, { alive: "silas" }), false)
  assert.equal(evaluateCondition(ws, { alive: "reinhard" }), true)
  assert.equal(evaluateCondition(ws, { flag: { id: "oathStone.reachedKordavos", equals: false } }), true)
  assert.equal(evaluateCondition(ws, { flag: "oathStone.reachedKordavos" }), false)
  assert.equal(evaluateCondition(ws, { notFlag: "oathStone.reachedKordavos" }), true)
  assert.equal(evaluateCondition(ws, { flag: { id: "kordavos.ending", equals: "the-new-dawn" } }), true)
  assert.equal(evaluateCondition(ws, { factionMin: { id: "house-valtor", min: 20 } }), true)
  assert.equal(evaluateCondition(ws, { factionMax: { id: "house-blackthorn", max: -15 } }), true)
  assert.equal(evaluateCondition(ws, { attitudeMin: { npcId: "garlan", min: "friendly" } }), true)
  assert.equal(evaluateCondition(ws, { attitudeMin: { npcId: "garlan", min: "helpful" } }), false)
  assert.equal(
    evaluateCondition(ws, {
      all: [{ dead: "silas" }, { any: [{ flag: "missing" }, { factionMin: { id: "house-valtor", min: 15 } }] }],
    }),
    true
  )
})

test("applyWorldStatePatch enforces closed allowlists, enum validation, faction clamps, and 1-step attitude shifts", () => {
  const decls = {
    "clanConflict.outcome": {
      type: "enum" as const,
      values: ["compromise", "backed-blackthorn", "backed-valtor"],
    },
    "secret.flag": { type: "boolean" as const },
  }

  const next = applyWorldStatePatch(
    { factions: { "house-blackthorn": 95 }, attitudes: { garlan: "indifferent" } },
    {
      flagChanges: {
        "clanConflict.outcome": "compromise",
        "secret.flag": true, // not in settableFlags -> rejected
        "undeclared.flag": true, // undeclared -> rejected
      },
      factionDeltas: [
        { factionId: "house-blackthorn", delta: 40, reason: "huge bonus" }, // clamped to +15 then total to 100
        { factionId: "house-raskov", delta: 10, reason: "not in factionEffects" }, // rejected
      ],
      attitudeChanges: [
        { npcId: "garlan", shift: "up", reason: "helped" },
        { npcId: "garlan", shift: "up", reason: "second shift same turn" }, // ignored (max 1 step/turn)
        { npcId: "absent-npc", shift: "down", reason: "not here" }, // rejected
      ],
    },
    {
      worldFlags: decls,
      settableFlags: ["clanConflict.outcome"],
      factionEffects: ["house-blackthorn"],
      presentNpcIds: ["garlan"],
    }
  )

  assert.deepEqual(next.flags, { "clanConflict.outcome": "compromise" })
  assert.equal(next.factions["house-blackthorn"], 100)
  assert.equal(next.factions["house-raskov"], undefined)
  assert.equal(next.attitudes.garlan, "friendly")
  assert.equal(next.attitudes["absent-npc"], undefined)

  // Invalid enum value is rejected.
  const rejectedEnum = applyWorldStatePatch(
    emptyWorldState(),
    { flagChanges: { "clanConflict.outcome": "invented-by-model" } },
    { worldFlags: decls, settableFlags: ["clanConflict.outcome"] }
  )
  assert.deepEqual(rejectedEnum.flags, {})
})

test("factionTier, shiftAttitude, influenceRollMode, activeVariants, carryWorldState, and worldStateNote", () => {
  assert.equal(clampFaction(150), 100)
  assert.equal(clampFaction(-200), -100)
  assert.equal(factionTier(-50), "hostile")
  assert.equal(factionTier(-20), "wary")
  assert.equal(factionTier(0), "neutral")
  assert.equal(factionTier(25), "friendly")
  assert.equal(factionTier(55), "allied")

  assert.equal(shiftAttitude("helpful", "up"), "helpful")
  assert.equal(shiftAttitude("hostile", "down"), "hostile")
  assert.equal(influenceRollMode("friendly"), "advantage")
  assert.equal(influenceRollMode("unfriendly"), "disadvantage")
  assert.equal(influenceRollMode("indifferent"), "normal")

  const ws = applyWorldEffects(
    recordDeaths(undefined, [{ id: "silas", name: "Silas", type: "npc", hitPoints: 0 }], "pier", 2),
    {
      setFlags: { "oathStone.reachedKordavos": false, "local.temp": true },
      factions: { "house-blackthorn": -20 },
      attitudes: { beric: "friendly" },
    }
  )

  const vars = activeVariants(ws, [
    { when: { dead: "silas" }, skipNpcs: ["silas"], gmNotes: "Silas is dead." },
    { when: { flag: "oathStone.reachedKordavos" }, gmNotes: "Crate arrived." },
  ])
  assert.equal(vars.matched.length, 1)
  assert.equal(vars.skipNpcs.has("silas"), true)
  assert.deepEqual(vars.gmNotes, ["Silas is dead."])

  const carried = carryWorldState(ws, {
    "oathStone.reachedKordavos": { type: "boolean", carryToNext: true },
    "local.temp": { type: "boolean", carryToNext: false },
  })
  assert.equal(carried.flags["oathStone.reachedKordavos"], false)
  assert.equal("local.temp" in carried.flags, false)
  assert.equal(isNpcDead(carried, "silas"), true)
  assert.equal(carried.factions["house-blackthorn"], -20)

  const merged = mergeWorldState(carried, { flags: { "kordavos.ending": "the-new-dawn" } })
  assert.equal(merged.flags["oathStone.reachedKordavos"], false)
  assert.equal(merged.flags["kordavos.ending"], "the-new-dawn")

  const note = worldStateNote(ws, {
    npcNames: { silas: "Silas", beric: "Beric" },
    presentNpcIds: ["beric"],
    factions: [{ id: "house-blackthorn", name: "House Blackthorn" }],
  })
  assert.match(note, /Dead earlier.*Silas/)
  assert.match(note, /oathStone\.reachedKordavos=false/)
  assert.match(note, /House Blackthorn: wary \(-20\)/)
  assert.match(note, /Beric: friendly/)
})

test("buildLocalWikiTurnCharacters never respawns an NPC recorded dead in worldState or skipped by a variant", () => {
  const encounter = {
    id: "later-encounter",
    title: "Later Encounter",
    sectionId: "s1",
    sectionTitle: "Act 1",
    kind: "social",
    locationId: "loc-1",
    npcRefs: [{ id: "silas" }, { id: "reinhard" }, { id: "garlan" }],
    intro: "",
    gmNotes: "",
    sourcePath: "encounters/later-encounter.md",
  } as unknown as RuntimeEncounter

  const artifacts = {
    manifest: { id: "test-adv", level: 1 },
    characterSheets: {
      premadeCharacters: {},
      npcs: {
        silas: { sheet: { id: "silas", name: "Silas", type: "npc", maxHitPoints: 12 } },
        reinhard: { sheet: { id: "reinhard", name: "Reinhard", type: "npc", maxHitPoints: 16 } },
        garlan: { sheet: { id: "garlan", name: "Garlan", type: "npc", maxHitPoints: 14 } },
      },
    },
  } as unknown as RuntimeArtifacts

  // Silas died two encounters ago (absent from existingNpcs); Garlan is suppressed by an active variant.
  const worldState = recordDeaths(undefined, [{ id: "silas", name: "Silas", type: "npc", hitPoints: 0 }], "earlier-pier", 2)
  const chars = buildLocalWikiTurnCharacters({
    artifacts,
    encounter,
    players: [],
    existingNpcs: [],
    worldState,
    skipNpcs: new Set(["garlan"]),
  })

  assert.deepEqual(
    chars.map((c) => c.id),
    ["reinhard"]
  )
})
