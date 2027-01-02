import assert from "node:assert/strict"
import test from "node:test"
import { activeHotspots } from "../../src/sheet/encounter-mode"
import { influenceModesForCheck } from "../../src/services/roll-requirement-service"
import {
  activeVariants,
  applyIntroVariants,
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
  worldStatePatchPromptNote,
} from "../../src/story/world-state"
import { openingOf } from "../../src/wiki-adventures/active-encounter"
import { adventurePatchSchema } from "../../src/wiki-adventures/adventure-patch"
import { buildLocalWikiTurnCharacters } from "../../src/wiki-adventures/characters"
import { assembleGameplayContextPacket, buildWikiEncounterProgressionPrompt } from "../../src/wiki-adventures/runtime-context"
import type { RuntimeArtifacts, RuntimeEncounter } from "../../src/wiki-adventures/types"

test("a save made before the crate's flags were renamed keeps what happened to it", () => {
  const ws = normalizeWorldState({ flags: { "oathStone.custody": "hidden-ashore", "oathStone.reachedKordavos": false, "cargo.tally": true } })
  assert.deepEqual(ws.flags, { "crate.custody": "hidden-ashore", "crate.reachedKordavos": false, "cargo.tally": true })
})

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
    flags: { "crate.reachedKordavos": false, "kordavos.ending": "the-new-dawn" },
    factions: { "house-blackthorn": -25, "house-valtor": 30 },
    attitudes: { garlan: "friendly" },
  })

  assert.equal(evaluateCondition(ws, { dead: "silas" }), true)
  assert.equal(evaluateCondition(ws, { alive: "silas" }), false)
  assert.equal(evaluateCondition(ws, { alive: "reinhard" }), true)
  assert.equal(evaluateCondition(ws, { flag: { id: "crate.reachedKordavos", equals: false } }), true)
  assert.equal(evaluateCondition(ws, { flag: "crate.reachedKordavos" }), false)
  assert.equal(evaluateCondition(ws, { notFlag: "crate.reachedKordavos" }), true)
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
      setFlags: { "crate.reachedKordavos": false, "local.temp": true },
      factions: { "house-blackthorn": -20 },
      attitudes: { beric: "friendly" },
    }
  )

  const vars = activeVariants(ws, [
    { when: { dead: "silas" }, skipNpcs: ["silas"], gmNotes: "Silas is dead.", intro: "No sign of Silas on the pier." },
    { when: { flag: "crate.reachedKordavos" }, gmNotes: "Crate arrived.", intro: "The crate is already downriver." },
  ])
  assert.equal(vars.matched.length, 1)
  assert.equal(vars.skipNpcs.has("silas"), true)
  assert.deepEqual(vars.gmNotes, ["Silas is dead."])
  assert.deepEqual(vars.intro, ["No sign of Silas on the pier."])
  assert.equal(applyIntroVariants("Base intro.", vars.intro), "Base intro.\n\nNo sign of Silas on the pier.")
  assert.equal(applyIntroVariants("Base intro.", []), "Base intro.")

  const scene = { sections: { intro: "Silas waits." }, variants: [{ when: { dead: "silas" }, opening: "The pier is empty." }] }
  assert.equal(openingOf(scene, ws), "The pier is empty.")
  assert.equal(openingOf(scene), "Silas waits.")

  const carried = carryWorldState(ws, {
    "crate.reachedKordavos": { type: "boolean", carryToNext: true },
    "local.temp": { type: "boolean", carryToNext: false },
  })
  assert.equal(carried.flags["crate.reachedKordavos"], false)
  assert.equal("local.temp" in carried.flags, false)
  assert.equal(isNpcDead(carried, "silas"), true)
  assert.equal(carried.factions["house-blackthorn"], -20)

  const merged = mergeWorldState(carried, { flags: { "kordavos.ending": "the-new-dawn" } })
  assert.equal(merged.flags["crate.reachedKordavos"], false)
  assert.equal(merged.flags["kordavos.ending"], "the-new-dawn")

  const note = worldStateNote(ws, {
    npcNames: { silas: "Silas", beric: "Beric" },
    presentNpcIds: ["beric"],
    factions: [{ id: "house-blackthorn", name: "House Blackthorn" }],
  })
  assert.match(note, /Dead earlier.*Silas/)
  assert.match(note, /crate\.reachedKordavos=false/)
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

test("requires gates both legalTransitions and activeHotspots, and active variants append gmNotes", () => {
  const gatedTransition = {
    fromEncounterId: "square",
    toEncounterId: "blackthorn-hall",
    condition: "House Blackthorn invites the party inside.",
    sourceText: "- To [[encounter:blackthorn-hall]] when invited",
    publishResolved: true,
    requires: { factionMin: { id: "house-blackthorn", min: 15 } },
  }
  const openTransition = {
    fromEncounterId: "square",
    toEncounterId: "inn",
    condition: "Head to the inn.",
    sourceText: "- To [[encounter:inn]] when resting",
    publishResolved: true,
  }
  const encounter = {
    id: "square",
    type: "encounter",
    title: "Harvest Square",
    settingId: "realm-of-myr",
    adventureId: "welcome-to-kordavos",
    contentVersion: "1",
    sourcePath: "encounters/square.md",
    sourceHash: "h1",
    assetIds: [],
    npcRefs: [],
    sections: { intro: "Lanterns sway above the square.", gmNotes: "Base GM notes." },
    typedLinks: [],
    transitions: [gatedTransition, openTransition],
    settableFlags: ["clanConflict.outcome"],
    factionEffects: ["house-blackthorn"],
    variants: [
      {
        when: { flag: { id: "crate.reachedKordavos", equals: false } },
        gmNotes: "Variant note: the tug never reached Kordavos.",
      },
    ],
    hotspots: [
      { id: "hallDoor", kind: "exit" as const, label: "Blackthorn Hall", prompt: "Enter hall", to: "blackthorn-hall" },
      { id: "innDoor", kind: "exit" as const, label: "Dragonbone Inn", prompt: "Enter inn", to: "inn" },
      { id: "secretNote", kind: "prop" as const, label: "Seal Tally", prompt: "Read tally", requires: { flag: { id: "crate.reachedKordavos", equals: false } } },
    ],
    validationStatus: "valid",
  } as unknown as RuntimeEncounter

  const artifacts = {
    manifest: {
      schemaVersion: 1,
      settingId: "realm-of-myr",
      adventureId: "welcome-to-kordavos",
      planId: "welcome-to-kordavos",
      contentVersion: "1",
      title: "Welcome to Kordavos",
      startEncounterId: "square",
      premadeCharacterIds: [],
      sourcePath: "adventure.md",
      contentHash: "hash-1",
      worldFlags: {
        "crate.reachedKordavos": { type: "boolean", carryToNext: true },
        "clanConflict.outcome": { type: "enum", values: ["compromise", "backed-blackthorn"] },
      },
      factions: [{ id: "house-blackthorn", name: "House Blackthorn" }],
      validation: { mode: "publish", status: "passed", errorCount: 0, warningCount: 0, suggestionCount: 0 },
    },
    encounters: {
      square: encounter,
      inn: { ...encounter, id: "inn", title: "Dragonbone Inn", sections: { intro: "Warm hearth." }, transitions: [] },
      "blackthorn-hall": { ...encounter, id: "blackthorn-hall", title: "Blackthorn Hall", sections: { intro: "Gilded hall." }, transitions: [] },
    },
    entities: { locations: {}, npcProfiles: {}, premadeCharacterProfiles: {}, factions: {}, items: {}, assets: {} },
    characterSheets: { premadeCharacters: {}, npcs: {} },
    graph: { startEncounterId: "square", encounterTransitions: [gatedTransition, openTransition], typedLinks: [] },
    retrievalIndex: { records: [] },
    validationReport: { mode: "publish", status: "passed", summary: { errorCount: 0, warningCount: 0, suggestionCount: 0 }, findings: [] },
  } as unknown as RuntimeArtifacts

  const makePacket = (worldState?: ReturnType<typeof normalizeWorldState>) =>
    assembleGameplayContextPacket({
      artifacts,
      contentRef: { source: "published", settingId: "realm-of-myr", planId: "welcome-to-kordavos", versionId: "1", contentHash: "hash-1" },
      session: {
        adventureInstanceId: "adv-1",
        currentTurnOrder: 1,
        currentTurn: {
          id: "t1",
          adventureId: "adv-1",
          encounterId: "square",
          title: "Harvest Square",
          story: [],
          characters: [{ id: "hero-1", name: "Lyra", type: "pc" } as never],
        },
        allTurns: [],
        worldState,
      },
    })

  // Before Blackthorn standing >= 15 and before oathStone flag is false:
  const locked = makePacket(emptyWorldState())
  assert.deepEqual(locked.outputContract.allowedNextEncounterIds, ["square", "inn"])
  assert.equal(locked.currentEncounter.gmNotes?.includes("Variant note"), false)
  assert.deepEqual(
    activeHotspots(encounter.hotspots, locked.graph.legalTransitions, emptyWorldState()).map((h) => h.id),
    ["innDoor"]
  )

  // Once Blackthorn standing reaches 20 and crate.reachedKordavos is false:
  const unlockedWs = normalizeWorldState({
    factions: { "house-blackthorn": 20 },
    flags: { "crate.reachedKordavos": false },
  })
  const unlocked = makePacket(unlockedWs)
  assert.deepEqual(unlocked.outputContract.allowedNextEncounterIds, ["square", "blackthorn-hall", "inn"])
  assert.equal(unlocked.currentEncounter.gmNotes?.includes("Variant note: the tug never reached Kordavos."), true)
  assert.deepEqual(
    activeHotspots(encounter.hotspots, unlocked.graph.legalTransitions, unlockedWs).map((h) => h.id),
    ["hallDoor", "innDoor", "secretNote"]
  )

  // Round-end prompt includes bounded worldStateContract when settableFlags/factionEffects are declared — in quiet mode too.
  const prompt = buildWikiEncounterProgressionPrompt(unlocked)
  assert.match(prompt, /clanConflict\.outcome/)
  assert.match(prompt, /House Blackthorn/)
  const quietPrompt = buildWikiEncounterProgressionPrompt(unlocked, undefined, { quiet: true })
  assert.match(quietPrompt, /clanConflict\.outcome/)
  assert.match(quietPrompt, /House Blackthorn/)
  assert.match(quietPrompt, /"adventurePatch"\?: object/)
  // Present NPCs prompt for attitudeChanges even without settableFlags or factionEffects.
  assert.match(worldStatePatchPromptNote({ presentNpcs: [{ id: "garlan-ironfist", name: "Garlan Ironfist" }] }), /attitudeChanges[\s\S]*garlan-ironfist/)
  assert.equal(worldStatePatchPromptNote({}), "")
})

test("adventurePatchSchema parses world-state fields and independently drops malformed ones", () => {
  const valid = adventurePatchSchema.parse({
    summaryDelta: "Settled the square.",
    flagChanges: { "clanConflict.outcome": "compromise" },
    factionDeltas: [{ factionId: "house-blackthorn", delta: 10, reason: "fair compromise" }],
    attitudeChanges: [{ npcId: "barok-redbeard", shift: "up", reason: "saved face" }],
  })
  assert.deepEqual(valid.flagChanges, { "clanConflict.outcome": "compromise" })
  assert.equal(valid.factionDeltas?.[0]?.delta, 10)
  assert.equal(valid.attitudeChanges?.[0]?.shift, "up")

  // Malformed factionDeltas (e.g. out of -15..15 range or wrong shape) drops only that field.
  const partial = adventurePatchSchema.parse({
    summaryDelta: "Still kept.",
    flagChanges: { "clanConflict.outcome": "compromise" },
    factionDeltas: ["bad-shape"],
    attitudeChanges: [{ npcId: "barok-redbeard", shift: "sideways", reason: "invalid" }],
  })
  assert.equal(partial.summaryDelta, "Still kept.")
  assert.deepEqual(partial.flagChanges, { "clanConflict.outcome": "compromise" })
  assert.equal(partial.factionDeltas, undefined)
  assert.equal(partial.attitudeChanges, undefined)
})

test("influenceModesForCheck applies SRD 5.2.1 Persuasion Advantage/Disadvantage from tracked NPC attitudes", () => {
  const attitudes = {
    garlan: "friendly" as const,
    barok: "unfriendly" as const,
    larya: "indifferent" as const,
  }
  const present = [
    { id: "garlan", name: "Garlan", type: "npc" },
    { id: "barok", name: "Barok Redbeard", type: "npc" },
    { id: "larya", name: "Larya Halloway", type: "npc" },
  ]

  // Targeted friendly NPC -> Advantage on Persuasion
  assert.deepEqual(
    influenceModesForCheck(
      { kind: "skill", skill: "persuasion" },
      { attitudes, target: { id: "garlan", kind: "npc", label: "Garlan" }, present }
    ),
    [{ mode: "advantage", from: "Garlan (friendly)" }]
  )

  // Targeted unfriendly NPC via pickTarget -> Disadvantage on Persuasion
  assert.deepEqual(
    influenceModesForCheck(
      { kind: "skill", skill: "persuasion" },
      { attitudes, pickTarget: "barok", present }
    ),
    [{ mode: "disadvantage", from: "Barok Redbeard (unfriendly)" }]
  )

  // Indifferent NPC -> normal (empty)
  assert.deepEqual(
    influenceModesForCheck(
      { kind: "skill", skill: "persuasion" },
      { attitudes, target: { id: "larya", kind: "npc", label: "Larya Halloway" }, present }
    ),
    []
  )

  // Non-Persuasion skill check -> unaffected
  assert.deepEqual(
    influenceModesForCheck(
      { kind: "skill", skill: "stealth" },
      { attitudes, target: { id: "garlan", kind: "npc", label: "Garlan" }, present }
    ),
    []
  )

  // Single living NPC present -> applies even without explicit target click
  assert.deepEqual(
    influenceModesForCheck(
      { kind: "skill", skill: "persuasion" },
      { attitudes: { garlan: "helpful" }, present: [{ id: "garlan", name: "Garlan", type: "npc" }] }
    ),
    [{ mode: "advantage", from: "Garlan (helpful)" }]
  )

  // Hostile NPC -> Disadvantage on Persuasion
  assert.deepEqual(
    influenceModesForCheck(
      { kind: "skill", skill: "persuasion" },
      { attitudes: { barok: "hostile" }, target: { id: "barok", kind: "npc", label: "Barok Redbeard" }, present }
    ),
    [{ mode: "disadvantage", from: "Barok Redbeard (hostile)" }]
  )

  // Multiple living NPCs with neither explicit target nor pickTarget -> empty (never guesses wrong NPC)
  assert.deepEqual(
    influenceModesForCheck({ kind: "skill", skill: "persuasion" }, { attitudes, present }),
    []
  )

  // Dead or fled NPCs do not block the single living NPC fallback
  assert.deepEqual(
    influenceModesForCheck(
      { kind: "skill", skill: "persuasion" },
      {
        attitudes: { garlan: "friendly", barok: "hostile" },
        present: [
          { id: "garlan", name: "Garlan", type: "npc" },
          { id: "barok", name: "Barok Redbeard", type: "npc", dead: true },
          { id: "larya", name: "Larya Halloway", type: "npc", fled: true },
        ],
      }
    ),
    [{ mode: "advantage", from: "Garlan (friendly)" }]
  )

  // Other social skills (Intimidation, Deception) are unaffected by Persuasion Influence attitude
  for (const skill of ["intimidation", "deception"]) {
    assert.deepEqual(
      influenceModesForCheck(
        { kind: "skill", skill },
        { attitudes: { garlan: "friendly", barok: "hostile" }, target: { id: "barok", kind: "npc", label: "Barok Redbeard" }, present }
      ),
      []
    )
  }
})

test("effects with cases apply each one whose condition holds, in order, after the plain ones", () => {
  const effects = {
    setFlags: { found: true },
    cases: [
      { when: { flag: "found" }, setFlags: { told: true } },
      { when: { flag: "told" }, factions: { watch: 1 } },
      { when: { flag: "never" }, setFlags: { wrong: true } },
    ],
  }
  const world = applyWorldEffects(emptyWorldState(), effects)
  assert.deepEqual(world.flags, { found: true, told: true })
  assert.equal(world.factions.watch, 1)
})
