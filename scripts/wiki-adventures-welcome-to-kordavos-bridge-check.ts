import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { activeHotspots, modeOf } from "@d20/gm-core/sheet/encounter-mode"
import { buildLocalWikiTurnCharacters, isLocalWikiAdventure, isLocalWikiFinalEncounter, loadLocalWikiAdventureRuntime } from "@/lib/wiki-adventures/local-runtime"
import type { TurnCharacter } from "@/types/adventure"

const SETTING_ID = "realm-of-myr"
const PLAN_ID = "welcome-to-kordavos"

function main() {
  const migrationReport = JSON.parse(readFileSync("content/settings/realm-of-myr/adventures/welcome-to-kordavos/migration-report.json", "utf8")) as {
    warnings: Array<{ code: string }>
  }
  const adventureManifest = readFileSync("content/settings/realm-of-myr/adventures/welcome-to-kordavos/adventure.md", "utf8")
  const firstEncounter = readFileSync("content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-gates-of-kordavos.md", "utf8")

  assert.equal(isLocalWikiAdventure(SETTING_ID, PLAN_ID), true)
  assert.ok(adventureManifest.includes('startEncounter: "the-gates-of-kordavos"'), "Welcome to Kordavos manifest does not start at the-gates-of-kordavos")
  assert.equal(firstEncounter.includes("[[encounter:the-front-of-the-line]]"), true, "First encounter does not lead to the front of the line")
  assert.equal(
    migrationReport.warnings.some((warning) => warning.code === "legacy-format-normalized"),
    true
  )
  assert.equal(
    migrationReport.warnings.some((warning) => warning.code === "linear-transitions-inferred"),
    true
  )
  assert.equal(
    migrationReport.warnings.some((warning) => warning.code === "legacy-start-repaired"),
    true
  )

  const { artifacts, contentRef } = loadLocalWikiAdventureRuntime(SETTING_ID, PLAN_ID)
  assert.equal(contentRef.settingId, SETTING_ID)
  assert.equal(contentRef.planId, PLAN_ID)
  assert.equal(artifacts.validationReport.status, "passed")
  assert.equal(artifacts.manifest.startEncounterId, "the-gates-of-kordavos")
  assert.deepEqual(artifacts.manifest.premadeCharacterIds, ["branka-stoneveil", "milos-radan", "thalbern", "1749159962941", "1749307435667"])
  // Reasons a created hero may have come to Kordavos, offered in the hero creator.
  assert.equal(artifacts.manifest.heroHooks?.length, 9)
  assert.match(artifacts.manifest.heroHooks?.[0] ?? "", /^Bringing an offering to the Church of Valkara/)
  assert.equal(Object.keys(artifacts.encounters).length, 49)
  assert.equal(Object.keys(artifacts.characterSheets.npcs).length, 54)
  assert.equal(Object.keys(artifacts.characterSheets.premadeCharacters).length, 9)
  assert.equal(artifacts.graph.encounterTransitions.length, 62)
  // The heroes wait in the line, then meet Garlan at its front, then enter the festival. Caught anywhere in the
  // mansion's rooms, or back in the hall, they are taken to the ballroom for the speech.
  for (const [from, to] of [
    ["the-gates-of-kordavos", "the-front-of-the-line"],
    ["the-front-of-the-line", "the-harvest-festival"],
    ["through-the-halls", "the-speech"],
    ["the-rangers-quarters", "the-speech"],
    ["the-lavish-corridor", "the-speech"],
    ["thaddeus-blackthorns-private-chambers", "the-speech"],
    ["the-wine-cellar", "the-speech"],
    // The master's wing is reached from the stairway hall, and its chambers lead back out to the corridor.
    ["through-the-halls", "the-lavish-corridor"],
    ["the-lavish-corridor", "through-the-halls"],
    ["thaddeus-blackthorns-private-chambers", "the-lavish-corridor"],
  ])
    assert.equal(
      artifacts.graph.encounterTransitions.some((transition) => transition.fromEncounterId === from && transition.toEncounterId === to),
      true
    )
  // The confrontation is played, and the party's choice leads to one of three endings.
  assert.equal(isLocalWikiFinalEncounter(artifacts, "final-confrontation"), false)
  for (const ending of ["the-new-dawn", "vengeance-of-the-blackthorn", "the-dust-settles"]) assert.equal(isLocalWikiFinalEncounter(artifacts, ending), true)
  assert.equal(isLocalWikiFinalEncounter(artifacts, "the-gates-of-kordavos"), false)

  const savedCharacter: TurnCharacter = {
    id: "saved-fighter",
    name: "Saved Fighter",
    type: "pc",
    userId: "user_test",
    initiative: 0,
    hasReplied: false,
    isComplete: false,
    image: "https://d20-public.s3.us-east-1.amazonaws.com/images/test/saved-fighter.png",
    race: "Human",
    archetype: "Fighter",
    appearance: "A traveler ready for the March of Davos.",
    // A Fighter with Constitution 13 has 11 hit points: d10 + 1.
    hitPoints: 11,
    healthPercent: 100,
    sheet: {
      class: "fighter",
      level: 1,
      species: "human",
      background: "soldier",
      abilityScores: { str: 14, dex: 12, con: 13, int: 10, wis: 10, cha: 10 },
      classSkills: ["acrobatics", "perception"],
    },
    attributes: {
      strength: 14,
      dexterity: 12,
      constitution: 13,
      intelligence: 10,
      wisdom: 10,
      charisma: 10,
    },
  }
  const characters = buildLocalWikiTurnCharacters({
    artifacts,
    encounter: artifacts.encounters[artifacts.manifest.startEncounterId],
    players: [
      { userId: "user_test", characterId: "saved-fighter" },
      // AI companion resolved from the compiled premade sheets by key tail,
      // carrying the owner's userId plus the controlledBy marker.
      { userId: "user_test", characterId: "characters/user_test/branka-stoneveil.json", controlledBy: "ai" },
    ],
    existingPlayerCharacters: [savedCharacter],
  })
  assert.equal(
    characters.some((character) => character.id === "saved-fighter" && character.name === "Saved Fighter" && character.type === "pc"),
    true
  )
  const companion = characters.find((character) => character.id === "branka-stoneveil")
  assert.ok(companion, "AI companion premade sheet did not resolve")
  assert.equal(companion.type, "pc")
  assert.equal(companion.type === "pc" && companion.userId, "user_test")
  assert.equal(companion.type === "pc" && companion.controlledBy, "ai")
  // The heroes wait in the line alone. Garlan is up at his table, in the next scene.
  assert.equal(
    characters.some((character) => character.type === "npc"),
    false
  )
  const atTheTable = buildLocalWikiTurnCharacters({
    artifacts,
    encounter: artifacts.encounters["the-front-of-the-line"],
    players: [{ userId: "user_test", characterId: "saved-fighter" }],
    existingPlayerCharacters: [savedCharacter],
  })
  assert.equal(
    atTheTable.some((character) => character.id === "garlan-ironfist" && character.type === "npc"),
    true
  )

  // A character saved from the creator is filed under a slug of its name while
  // its sheet keeps an unrelated generated id, so it only resolves when the
  // caller supplies the loaded sheet keyed by storage key.
  const savedWithGeneratedId = {
    ...savedCharacter,
    id: "1749965201054",
    name: "Bok",
  }
  const savedKey = "characters/user_test/bok.json"
  const withSavedCharacter = buildLocalWikiTurnCharacters({
    artifacts,
    encounter: artifacts.encounters[artifacts.manifest.startEncounterId],
    players: [{ userId: "user_test", characterId: savedKey }],
    existingPlayerCharacters: [savedWithGeneratedId],
    sheetsByCharacterId: { [savedKey]: savedWithGeneratedId },
  })
  assert.ok(
    withSavedCharacter.some((character) => character.id === "1749965201054" && character.name === "Bok"),
    "saved character whose file name differs from its sheet id did not resolve"
  )

  // Exploration suites across all major Kordavos hubs: every encounter starts in exploration mode,
  // stays in exploration mode across non-hostile/allied NPCs, and anchors every authored hotspot to a real set place.
  const explorationSuites: ReadonlyArray<readonly [encounterId: string, setPlanFile: string, expectedHotspots: readonly string[]]> = [
    ["the-gates-of-kordavos", "realm-of-myr-kordavos-south-gate.json", ["banner", "cart", "ledger", "brazier"]],
    ["the-front-of-the-line", "realm-of-myr-kordavos-south-gate.json", ["ledger", "banner", "gateArch"]],
    ["the-harvest-festival", "realm-of-myr-kordavos-harvest-square.json", ["jewelStall", "spiceStall", "fortuneTent", "fireRing", "musicStage", "gameStall", "foodStalls"]],
    ["clan-conflict", "realm-of-myr-kordavos-harvest-square-conflict.json", ["barokSide", "laryaSide", "gateStreet", "square"]],
    ["the-dragonbone-inn", "realm-of-myr-dragonbone-inn.json", ["hearth", "bar", "bard", "darkCorner", "backroomDoor", "kitchen", "stairs", "frontDoor"]],
    ["an-unsolicited-opportunity", "realm-of-myr-dragonbone-inn.json", ["backroomDoor", "backroom", "bar", "darkCorner", "hearth", "stairs", "frontDoor"]],
    ["morning-at-the-dragonbone", "realm-of-myr-dragonbone-inn-morning.json", ["frontDoor", "bar", "window", "hearth", "backroomDoor", "stairs"]],
    ["the-old-grand-library", "realm-of-myr-old-grand-library.json", ["readingTable", "stacks", "archiveDoor", "archiveTable", "cabinet", "globe", "entrance"]],
    ["the-silver-serpent-tavern", "realm-of-myr-silver-serpent-tavern.json", ["bar", "dockworkers", "seaMap", "quay", "door"]],
    ["arrival-at-the-docks", "realm-of-myr-kordavos-docks.json", ["quay", "cargo", "gangway", "warehouse14"]],
    ["the-aftermath", "realm-of-myr-kordavos-docks-wrecked.json", ["deck", "cargo", "gangway"]],
    ["an-invitation", "realm-of-myr-kordavos-docks-wrecked.json", ["quay", "street"]],
    ["welcome-to-the-lower-districts", "realm-of-myr-kordavos-lower-districts.json", ["stall", "alleyMouth", "cart"]],
    ["finding-the-black-market", "realm-of-myr-kordavos-lower-districts.json", ["serpent", "sign", "stall", "archway"]],
    ["the-entrance-to-the-black-market", "realm-of-myr-kordavos-black-market.json", ["court", "doorway"]],
    ["labyrinthine-stalls", "realm-of-myr-kordavos-black-market.json", ["grendar", "blades", "curios", "elven", "auction"]],
    ["the-auction-begins", "realm-of-myr-black-market-auction.json", ["lectern", "backRow", "frontRow"]],
    ["a-relic-of-old-valkara", "realm-of-myr-black-market-auction-relic.json", ["lectern", "backRow", "frontRow"]],
    ["the-winning-bid", "realm-of-myr-black-market-auction-sold.json", ["lectern", "sideExit"]],
    ["face-to-face-with-silverhand", "realm-of-myr-silverhand-hideout.json", ["table", "chairs", "crates", "door"]],
    ["entry-to-the-ball", "realm-of-myr-blackthorn-grounds.json", ["gates", "garden", "doors"]],
    ["inside-the-ball", "realm-of-myr-blackthorn-ballroom.json", ["tables", "gems", "floor"]],
    ["the-blackthorns", "realm-of-myr-blackthorn-ballroom.json", ["floor", "gems", "tables"]],
    ["the-lady-and-the-bishop", "realm-of-myr-blackthorn-ballroom.json", ["balconyDoor", "musicians"]],
    ["a-distraction", "realm-of-myr-blackthorn-ballroom.json", ["stage", "cage", "entrance"]],
    ["through-the-halls", "realm-of-myr-blackthorn-stair-hall.json", ["leftStair", "rightStair", "down", "hall"]],
    ["the-rangers-quarters", "realm-of-myr-blackthorn-corridor.json", ["astridDoor", "thaddeusDoor", "corridor"]],
    ["the-lavish-corridor", "realm-of-myr-blackthorn-corridor.json", ["thaddeusDoor", "astridDoor", "corridor"]],
    ["thaddeus-blackthorns-private-chambers", "realm-of-myr-blackthorn-study.json", ["desk", "cabinet", "shelves", "tapestry", "door"]],
    ["the-wine-cellar", "realm-of-myr-blackthorn-wine-cellar.json", ["farRack", "eastCasks", "westCasks", "stair"]],
    ["the-hunt-for-the-assassin", "realm-of-myr-blackthorn-grounds.json", ["garden", "grate"]],
    ["through-the-labyrinth", "realm-of-myr-catacombs-labyrinth.json", ["runes", "junction", "wall"]],
    ["the-sealed-door", "realm-of-myr-catacombs-sealed-door.json", ["wall", "runes"]],
    ["forgotten-temple", "realm-of-myr-forgotten-temple.json", ["runes", "altar"]],
  ]
  for (const [encounterId, setPlanFile, expectedIds] of explorationSuites) {
    const encounter = artifacts.encounters[encounterId]
    assert.ok(encounter, `missing encounter ${encounterId}`)
    assert.equal(encounter.mode, "exploration", `${encounterId} should author mode: exploration`)
    const turnChars = buildLocalWikiTurnCharacters({
      artifacts,
      encounter,
      players: [{ userId: "user_test", characterId: "saved-fighter" }],
      existingPlayerCharacters: [savedCharacter],
    })
    assert.equal(modeOf({ characters: turnChars }), "exploration", `${encounterId} NPCs should not force combat mode on round 2`)
    const active = activeHotspots(encounter.hotspots, encounter.transitions)
    assert.deepEqual(
      active.map((h) => h.id),
      expectedIds,
      `${encounterId} active hotspots mismatch`
    )
    const setPlan = JSON.parse(readFileSync(`packages/stage/src/plans/sets/${setPlanFile}`, "utf8")) as { places: Array<{ id: string }> }
    const placeIds = new Set(setPlan.places.map((p) => p.id))
    for (const h of active) {
      assert.ok(placeIds.has(h.id), `${encounterId} hotspot "${h.id}" is missing from ${setPlanFile} places`)
    }
  }

  console.log("Welcome to Kordavos playthrough bridge checks passed")
}

main()
