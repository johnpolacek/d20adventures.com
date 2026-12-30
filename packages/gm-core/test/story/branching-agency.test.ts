import assert from "node:assert/strict"
import { describe, it } from "node:test"
import type { GmPorts } from "../../src/ports"
import { checkImprovisedExitEvidence, createExitCheck, evaluateImprovisedResolution } from "../../src/services/exit-check-service"
import { eligibleTagOptions, heroIdentityPromptNote, heroIdentityTags, matchesTagRequirement, tagOptionsPromptNote, type RuntimeTagOption } from "../../src/story/identity-tags"
import type { StoryBeat } from "../../src/story/beats"
import type { TurnCharacter } from "../../src/types/adventure"
import { assembleGameplayContextPacket, buildWikiEncounterProgressionPrompt } from "../../src/wiki-adventures/runtime-context"
import type { RuntimeArtifacts, RuntimeEncounter } from "../../src/wiki-adventures/types"
import { validatePacketTransition } from "../../src/wiki-adventures/transition-validator"

function makeHero(overrides: Partial<TurnCharacter> & { id: string; name: string }): TurnCharacter {
  return {
    type: "pc",
    image: "",
    archetype: "Fighter",
    race: "Human",
    appearance: "Weathered traveler",
    initiative: 12,
    hitPoints: 18,
    healthPercent: 100,
    ...overrides,
  } as TurnCharacter
}

function makeThreeOutcomeArtifacts(): RuntimeArtifacts {
  const encounter: RuntimeEncounter = {
    id: "warehouse-watch",
    type: "encounter",
    title: "Warehouse 14 Watch",
    settingId: "realm-of-myr",
    adventureId: "agency-test",
    contentVersion: "1",
    sourcePath: "encounters/warehouse-watch.md",
    sourceHash: "h1",
    assetIds: [],
    objective: "Get past Alaric's dockside thugs and secure the fate of the smuggled crate.",
    npcRefs: [{ id: "alaric", side: "foe" }],
    sections: {
      intro: "Lanterns sway above Warehouse 14 while Alaric leans against a sealed iron-banded crate.",
      gmNotes:
        "Talk: Bluff or bribe Alaric into locking the crate down and walking away (to peace-resolved). Sneak: Slip through the loading loft unseen (to stealth-infiltrated). Fight: Engage Alaric's crew in combat, cracking the crate open (to combat-fallout).",
    },
    typedLinks: [],
    transitions: [
      {
        id: "t-talk",
        fromEncounterId: "warehouse-watch",
        toEncounterId: "peace-resolved",
        condition: "The party talks, bribes, or intimidates Alaric into securing the crate peacefully.",
        publishResolved: true,
      },
      {
        id: "t-sneak",
        fromEncounterId: "warehouse-watch",
        toEncounterId: "stealth-infiltrated",
        condition: "The party slips through the side loft unseen to inspect the manifest without alerting Alaric.",
        publishResolved: true,
      },
      {
        id: "t-fight",
        fromEncounterId: "warehouse-watch",
        toEncounterId: "combat-fallout",
        condition: "Combat breaks out and Alaric's crew is fought in the warehouse.",
        publishResolved: true,
      },
    ],
    tagOptions: [
      {
        id: "criminal-guild-sign",
        label: "Flash Dockside Cant",
        requires: { class: ["rogue"], background: ["criminal"] },
        note: "Alaric's lookout recognizes dockside cant and waves the Rogue toward the loft ladder.",
        to: "stealth-infiltrated",
      },
      {
        id: "dwarf-masonry-flaw",
        label: "Spot Loose Pier Stone",
        requires: { species: ["dwarf"] },
        note: "A Dwarf spots the loose cellar grate under the dock pilings.",
      },
    ],
    validationStatus: "valid",
  }

  const dest = (id: string, title: string, intro: string): RuntimeEncounter => ({
    id,
    type: "encounter",
    title,
    settingId: "realm-of-myr",
    adventureId: "agency-test",
    contentVersion: "1",
    sourcePath: `encounters/${id}.md`,
    sourceHash: id,
    assetIds: [],
    npcRefs: [],
    sections: { intro },
    typedLinks: [],
    transitions: [],
    validationStatus: "valid",
  })

  return {
    manifest: {
      settingId: "realm-of-myr",
      adventureId: "agency-test",
      planId: "agency-test",
      title: "Agency Test",
      startEncounterId: "warehouse-watch",
      contentVersion: "1",
      contentHash: "hash-1",
    },
    encounters: {
      "warehouse-watch": encounter,
      "peace-resolved": dest("peace-resolved", "Crate Secured", "Alaric locks the hasp and steps away."),
      "stealth-infiltrated": dest("stealth-infiltrated", "Loft Manifest", "You slip down the rafters to the ledger."),
      "combat-fallout": dest("combat-fallout", "Shattered Crate", "Splintered timber flies as the fight erupts."),
    },
    entities: { locations: {}, npcProfiles: {}, premadeCharacterProfiles: {}, items: {}, factions: {}, assets: {} },
    characterSheets: { premadeCharacters: {}, npcs: {} },
    graph: {
      encounterTransitions: encounter.transitions,
    },
    validation: { mode: "publish", valid: true, findings: [] },
  } as unknown as RuntimeArtifacts
}

describe("Phase 3.1: branching agency, improvised exits, and tag-gated options", () => {
  it("drives a single encounter to 3 distinct outcomes (talk, sneak, fight)", () => {
    const artifacts = makeThreeOutcomeArtifacts()
    const hero = makeHero({ id: "lyra", name: "Lyra", race: "Human", archetype: "Wizard" })
    const alaric: TurnCharacter = {
      id: "alaric",
      name: "Alaric",
      type: "npc",
      image: "",
      archetype: "Thug",
      race: "Human",
      appearance: "Scarred dock boss",
      initiative: 10,
      hitPoints: 24,
      healthPercent: 100,
    } as TurnCharacter

    const runOutcome = (story: StoryBeat[], chosenNext: string) => {
      const packet = assembleGameplayContextPacket({
        artifacts,
        contentRef: { source: "published", settingId: "realm-of-myr", adventureId: "agency-test", planId: "agency-test", contentVersion: "1", contentHash: "hash-1" },
        session: {
          adventureInstanceId: "adv-1",
          currentTurnOrder: 1,
          currentTurn: {
            id: "turn-1",
            adventureId: "adv-1",
            encounterId: "warehouse-watch",
            title: "Warehouse 14 Watch",
            story,
            characters: [hero, alaric],
          },
          allTurns: [],
        },
      })
      const verdict = validatePacketTransition(packet, chosenNext)
      assert.equal(verdict.allowed, true)
      assert.equal(verdict.nextEncounterId, chosenNext)
      return verdict.nextEncounterId
    }

    const talkDest = runOutcome(
      [
        { kind: "line", speaker: "lyra", to: "alaric", text: "Inspector's seal — lock that crate down now.", by: { step: "reply", character: "lyra" } },
        { kind: "roll", character: "lyra", name: "Lyra", check: "Deception", total: 18, dc: 14, success: true, text: "Deception 18 vs DC 14: success.", by: { step: "roll", character: "lyra" } },
      ],
      "peace-resolved"
    )
    const sneakDest = runOutcome(
      [
        { kind: "action", actor: "lyra", text: "Lyra creeps along the side loading loft beams.", by: { step: "reply", character: "lyra" } },
        { kind: "roll", character: "lyra", name: "Lyra", check: "Stealth", total: 17, dc: 14, success: true, text: "Stealth 17 vs DC 14: success.", by: { step: "roll", character: "lyra" } },
      ],
      "stealth-infiltrated"
    )
    const fightDest = runOutcome(
      [
        { kind: "action", actor: "lyra", target: "alaric", text: "Lyra hurls a bolt of fire at Alaric.", by: { step: "reply", character: "lyra" } },
        { kind: "roll", character: "lyra", name: "Lyra", check: "Fire Bolt", attack: { target: "alaric", taken: 9 }, total: 19, dc: 13, success: true, text: "Fire Bolt hits Alaric for 9 fire damage.", by: { step: "roll", character: "lyra" } },
      ],
      "combat-fallout"
    )

    assert.equal(new Set([talkDest, sneakDest, fightDest]).size, 3)
  })

  it("validates improvised objective completion only when backed by settled evidence and a legal exit", () => {
    const allowed = ["peace-resolved", "stealth-infiltrated", "combat-fallout"]
    const objective = "Get past Alaric's dockside thugs and secure the fate of the smuggled crate."

    // Unlisted approach (using a spilled barrel of fish oil + settled Sleight of Hand roll) -> accepted
    const backedByRoll = evaluateImprovisedResolution({
      objective,
      allowedDestinationIds: allowed,
      candidate: {
        destinationId: "stealth-infiltrated",
        backing: "roll",
        summary: "Lyra popped the oil barrel bung with a passed Sleight of Hand check, drawing every guard away while she slipped to the ledger.",
      },
      turn: {
        story: [{ kind: "roll", character: "lyra", check: "Sleight of Hand", total: 16, dc: 13, success: true, text: "Sleight of Hand succeeded.", by: { step: "roll", character: "lyra" } }],
      },
    })
    assert.equal(backedByRoll.accepted, true)
    assert.equal(backedByRoll.destinationId, "stealth-infiltrated")

    // Unbacked claim (failed roll / no sceneFact / no worldFlag) -> rejected
    const unbacked = evaluateImprovisedResolution({
      objective,
      allowedDestinationIds: allowed,
      candidate: {
        destinationId: "peace-resolved",
        backing: "roll",
        summary: "Claims guards ran away without any roll.",
      },
      turn: {
        story: [{ kind: "action", actor: "lyra", text: "Lyra declares the guards leave.", by: { step: "reply", character: "lyra" } }],
      },
    })
    assert.equal(unbacked.accepted, false)

    // The passed roll stands behind the way out whatever the game master calls it
    const misnamed = evaluateImprovisedResolution({
      objective,
      allowedDestinationIds: allowed,
      candidate: { destinationId: "stealth-infiltrated", backing: "scene-fact", summary: "Lyra drew every guard away." },
      turn: {
        story: [{ kind: "roll", character: "lyra", check: "Sleight of Hand", total: 16, dc: 13, success: true, text: "Sleight of Hand succeeded.", by: { step: "roll", character: "lyra" } }],
      },
    })
    assert.equal(misnamed.accepted, true)
    assert.equal(checkImprovisedExitEvidence({ story: [] }).hasAnyBacking, false)

    // Invented destination outside open legal exits -> rejected even with a passed roll
    const invented = evaluateImprovisedResolution({
      objective,
      allowedDestinationIds: allowed,
      candidate: {
        destinationId: "secret-sewer-tunnel",
        backing: "roll",
        summary: "Found an invented tunnel.",
      },
      turn: {
        story: [{ kind: "roll", character: "lyra", check: "Investigation", total: 20, dc: 12, success: true, text: "Passed.", by: { step: "roll", character: "lyra" } }],
      },
    })
    assert.equal(invented.accepted, false)
  })

  it("wires improvised resolution enforcement into createExitCheck", async () => {
    const artifacts = makeThreeOutcomeArtifacts()
    const hero = makeHero({ id: "lyra", name: "Lyra" })

    const makePorts = (llmResponse: unknown): GmPorts =>
      ({
        content: {
          isWikiAdventure: () => true,
          loadWikiRuntime: async () => ({ artifacts, definition: {} as never, contentRef: {} as never }),
        },
        llm: {
          generateObject: async () => ({ object: llmResponse }),
        },
      }) as unknown as GmPorts

    // Valid improvised exit backed by a settled roll -> returns true
    const exitOk = createExitCheck(
      makePorts({
        met: true,
        improvised: {
          destinationId: "stealth-infiltrated",
          backing: "roll",
          summary: "Distracted guards by cutting the cargo pulley rope.",
        },
      })
    )
    const met = await exitOk({
      settingId: "realm-of-myr",
      planId: "agency-test",
      turn: {
        encounterId: "warehouse-watch",
        characters: [hero],
        story: [
          { kind: "action", actor: "lyra", text: "Lyra slices the hoist line.", by: { step: "reply", character: "lyra" } },
          { kind: "roll", character: "lyra", check: "Sleight of Hand", total: 17, dc: 13, success: true, text: "Success.", by: { step: "roll", character: "lyra" } },
        ],
      },
    })
    assert.equal(met, true)

    // Invented destination via improvised -> rejected (returns false)
    const exitBad = createExitCheck(
      makePorts({
        met: true,
        improvised: {
          destinationId: "invented-harbor-tunnel",
          backing: "roll",
          summary: "Escaped into an unlisted tunnel.",
        },
      })
    )
    const rejected = await exitBad({
      settingId: "realm-of-myr",
      planId: "agency-test",
      turn: {
        encounterId: "warehouse-watch",
        characters: [hero],
        story: [
          { kind: "action", actor: "lyra", text: "Lyra checks the floor.", by: { step: "reply", character: "lyra" } },
          { kind: "roll", character: "lyra", check: "Investigation", total: 19, dc: 12, success: true, text: "Success.", by: { step: "roll", character: "lyra" } },
        ],
      },
    })
    assert.equal(rejected, false)
  })

  it("filters tag-gated options strictly per class, species, and background with zero leak to ineligible heroes", () => {
    const artifacts = makeThreeOutcomeArtifacts()
    const options = artifacts.encounters["warehouse-watch"].tagOptions as RuntimeTagOption[]

    const rogueCriminal = makeHero({
      id: "poppen",
      name: "Poppen",
      race: "Halfling",
      sheet: { id: "poppen", name: "Poppen", level: 3, class: "rogue", species: "halfling", background: "criminal" } as TurnCharacter["sheet"],
    })
    const dwarfFighter = makeHero({
      id: "branka",
      name: "Branka",
      race: "Dwarf",
      sheet: { id: "branka", name: "Branka", level: 3, class: "fighter", subclass: "champion", species: "dwarf", background: "soldier" } as TurnCharacter["sheet"],
    })
    const humanWizard = makeHero({
      id: "lyra",
      name: "Lyra",
      race: "Human",
      sheet: { id: "lyra", name: "Lyra", level: 3, class: "wizard", species: "human", background: "sage" } as TurnCharacter["sheet"],
    })

    // Poppen matches rogue+criminal, NOT dwarf
    assert.equal(matchesTagRequirement(rogueCriminal, { class: ["rogue"], background: ["criminal"] }), true)
    assert.equal(matchesTagRequirement(rogueCriminal, { species: ["dwarf"] }), false)
    // Empty requirement fails closed
    assert.equal(matchesTagRequirement(rogueCriminal, {}), false)

    // Ineligible lone hero gets zero options and zero prompt leak
    assert.equal(eligibleTagOptions(options, [humanWizard]).length, 0)
    assert.equal(tagOptionsPromptNote(options, [humanWizard]), "")

    // Prompt assembled for ineligible hero contains neither tag option label nor note
    const ineligiblePacket = assembleGameplayContextPacket({
      artifacts,
      contentRef: { source: "published", settingId: "realm-of-myr", adventureId: "agency-test", planId: "agency-test", contentVersion: "1", contentHash: "hash-1" },
      session: {
        adventureInstanceId: "adv-2",
        currentTurnOrder: 1,
        currentTurn: { id: "t1", adventureId: "adv-2", encounterId: "warehouse-watch", title: "Warehouse 14 Watch", story: [], characters: [humanWizard] },
        allTurns: [],
      },
    })
    const ineligiblePrompt = buildWikiEncounterProgressionPrompt(ineligiblePacket)
    assert.equal(ineligiblePrompt.includes("Flash Dockside Cant"), false)
    assert.equal(ineligiblePrompt.includes("Spot Loose Pier Stone"), false)
    assert.equal(ineligiblePrompt.includes("species: human; class: wizard; background: sage"), true)

    // Eligible heroes unlock only their matching options
    const eligiblePromptNote = tagOptionsPromptNote(options, [rogueCriminal, dwarfFighter])
    assert.equal(eligiblePromptNote.includes("Flash Dockside Cant — unlocked only for Poppen"), true)
    assert.equal(eligiblePromptNote.includes("Spot Loose Pier Stone — unlocked only for Branka"), true)
    // Scoped to viewerHeroId ("branka") excludes Poppen's option
    const brankaOnly = tagOptionsPromptNote(options, [rogueCriminal, dwarfFighter], "branka")
    assert.equal(brankaOnly.includes("Spot Loose Pier Stone"), true)
    assert.equal(brankaOnly.includes("Flash Dockside Cant"), false)

    // Hero identity tags respect knownHeroIds in strangers mode (never leak unheard names)
    const tags = heroIdentityTags(dwarfFighter)
    assert.deepEqual(tags.classes, ["fighter"])
    assert.deepEqual(tags.subclasses, ["champion"])
    const strangerNote = heroIdentityPromptNote([dwarfFighter], { knownHeroIds: new Set() })
    assert.equal(strangerNote.includes("Branka"), false)
    assert.equal(strangerNote.includes("unnamed traveler (branka)"), true)
    assert.equal(strangerNote.includes("species: dwarf; class: fighter (champion)"), true)
  })
})
