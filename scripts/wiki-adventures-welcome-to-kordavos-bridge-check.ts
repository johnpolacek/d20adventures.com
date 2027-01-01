import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { activeHotspots, castHotspots, modeOf } from "@d20/gm-core/sheet/encounter-mode"
import { applyHaggleRoll, basePriceCpOf, buyItem, merchantProblems, merchantView, sellItem } from "@d20/gm-core/sheet/merchants"
import { withDamage } from "@d20/gm-core/sheet/death"
import { resolvePropAttempt } from "@d20/gm-core/sheet/props"
import { giveLoot } from "@d20/gm-core/sheet/loot"
import { carriesIlmarin, emptyPartyPack } from "@d20/gm-core/sheet/party-pack"
import { authoredStory } from "@d20/gm-core/story/authored"
import { cleanStory } from "@d20/gm-core/story/clean"
import { activeVariants, applyIntroVariants, evaluateCondition, type WorldState } from "@d20/gm-core/story/world-state"
import { buildLocalWikiTurnCharacters, isLocalWikiAdventure, isLocalWikiFinalEncounter, loadLocalWikiAdventureRuntime } from "@/lib/wiki-adventures/local-runtime"
import type { TurnCharacter } from "@/types/adventure"

const SETTING_ID = "realm-of-myr"
const PLAN_ID = "welcome-to-kordavos"

function main() {
  const adventureManifest = readFileSync("content/settings/realm-of-myr/adventures/welcome-to-kordavos/adventure.md", "utf8")
  const firstEncounter = readFileSync("content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-gates-of-kordavos.md", "utf8")

  assert.equal(isLocalWikiAdventure(SETTING_ID, PLAN_ID), true)
  assert.ok(adventureManifest.includes('startEncounter: "the-gates-of-kordavos"'), "Welcome to Kordavos manifest does not start at the-gates-of-kordavos")
  assert.equal(firstEncounter.includes("[[encounter:the-front-of-the-line]]"), true, "First encounter does not lead to the front of the line")

  const { artifacts, contentRef } = loadLocalWikiAdventureRuntime(SETTING_ID, PLAN_ID)
  assert.equal(contentRef.settingId, SETTING_ID)
  assert.equal(contentRef.planId, PLAN_ID)
  assert.equal(artifacts.validationReport.status, "passed")
  assert.equal(artifacts.manifest.startEncounterId, "the-gates-of-kordavos")
  assert.deepEqual(artifacts.manifest.premadeCharacterIds, ["thalbern", "1749159962941", "1749307435667", "branka-stoneveil", "milos-radan"])
  // Reasons a created hero may have come to Kordavos, offered in the hero creator.
  assert.equal(artifacts.manifest.heroHooks?.length, 9)
  assert.match(artifacts.manifest.heroHooks?.[0] ?? "", /^Bringing an offering to the Church of Valkara/)
  assert.equal(Object.keys(artifacts.encounters).length, 52)
  // Every NPC a scene names has a sheet, and every way out of a scene leads to a real one.
  for (const [id, encounter] of Object.entries(artifacts.encounters)) {
    for (const npc of encounter.npcRefs) assert.ok(artifacts.characterSheets.npcs[npc.id], `${id} names ${npc.id}, who has no sheet`)
  }
  assert.equal(Object.keys(artifacts.characterSheets.premadeCharacters).length, 9)
  assert.ok(artifacts.graph.encounterTransitions.length > 0)
  for (const { fromEncounterId, toEncounterId } of artifacts.graph.encounterTransitions) {
    assert.ok(artifacts.encounters[fromEncounterId] && artifacts.encounters[toEncounterId], `${fromEncounterId} leads to ${toEncounterId}, which is missing`)
  }
  // The heroes wait in the line, then meet Garlan at its front, then enter the festival. Caught anywhere in the
  // mansion's rooms, or back in the hall, they are taken to the ballroom for the speech.
  for (const [from, to] of [
    ["the-gates-of-kordavos", "the-front-of-the-line"],
    ["the-front-of-the-line", "the-harvest-festival"],
    ["the-eastern-quay", "the-harvest-festival"],
    ["entry-to-the-ball", "inside-the-ball"],
    ["death-to-the-murderer", "the-chase"],
    ["the-chase", "the-hunt-for-the-assassin"],
    ["the-hunt-for-the-assassin", "into-the-catacombs"],
    ["through-the-halls", "the-speech"],
    ["the-rangers-quarters", "the-speech"],
    ["the-lavish-corridor", "the-speech"],
    ["thaddeus-blackthorns-private-chambers", "the-speech"],
    ["the-wine-cellar", "the-speech"],
    // Heroes who stay hidden through the speech hear the murder instead.
    ["through-the-halls", "death-to-the-murderer"],
    ["the-rangers-quarters", "death-to-the-murderer"],
    ["the-lavish-corridor", "death-to-the-murderer"],
    ["thaddeus-blackthorns-private-chambers", "death-to-the-murderer"],
    ["the-wine-cellar", "death-to-the-murderer"],
    // The master's wing is reached from the stairway hall, and its chambers lead back out to the corridor.
    ["through-the-halls", "the-lavish-corridor"],
    ["the-lavish-corridor", "through-the-halls"],
    ["thaddeus-blackthorns-private-chambers", "the-lavish-corridor"],
  ])
    assert.equal(
      artifacts.graph.encounterTransitions.some((transition) => transition.fromEncounterId === from && transition.toEncounterId === to),
      true
    )
  // A dead NPC loses their beats. The escape and the lifting of the lid
  // must survive that filter, including when Eamon leads the hunt alone.
  function grounds(id: string, dead?: string) {
    const encounter = artifacts.encounters[id]
    const worldState: WorldState = {
      deadNpcs: dead ? { [dead]: { atEncounterId: "clan-conflict", round: 1 } } : {},
      attitudes: {}, factions: {}, flags: {},
    }
    const { skipNpcs, intro: extra } = activeVariants(worldState, encounter.variants)
    const cast = buildLocalWikiTurnCharacters({ artifacts, encounter, players: [], worldState, skipNpcs })
    const intro = authoredStory(applyIntroVariants(encounter.sections.intro ?? "", extra), { cast }, new Set(Object.keys(worldState.deadNpcs)))
    const beats = cleanStory(intro, { cast }, { step: "intro" })
    return { cast, text: beats.flatMap((b) => "text" in b ? [b.text] : []).join(" ") }
  }
  for (const id of ["the-aftermath", "an-invitation", "the-blackthorns", "a-distraction", "death-to-the-murderer", "the-hunt-for-the-assassin", "into-the-catacombs", "through-the-labyrinth", "the-sealed-door", "forgotten-temple"]) {
    const legacy = grounds(id, "astrid-blackthorn")
    assert.ok(!legacy.cast.some((c) => c.id === "astrid-blackthorn"), id)
    if (id !== "the-aftermath") assert.ok(!legacy.text.includes("Astrid"), id + ": " + legacy.text)
  }
  assert.ok(grounds("an-invitation", "astrid-blackthorn").text.includes("steward"))
  assert.ok(grounds("the-blackthorns", "astrid-blackthorn").text.includes("Thaddeus Blackthorn beckons"))
  const door = grounds("entry-to-the-ball", "barok-redbeard")
  assert.ok(door.cast.some((c) => c.id === "door-guard"))
  assert.ok(!door.cast.some((c) => c.id === "barok-redbeard"))
  const chase = grounds("the-chase")
  assert.ok(chase.cast.find((c) => c.id === "covenant-assassin")?.fled)
  assert.ok(chase.text.includes("already swallowed by the tunnel beneath"))
  for (const dead of [undefined, "astrid-blackthorn"]) {
    const hunt = grounds("the-hunt-for-the-assassin", dead)
    assert.equal(hunt.cast.some((c) => c.id === "astrid-blackthorn"), !dead)
    assert.ok(!hunt.cast.some((c) => c.id === "covenant-assassin"))
    assert.match(hunt.text, /Eamon begins to unravel the seal.*The grate grinds open/)
  }
  // The confrontation is played, and the party's choice leads to one of four endings.
  assert.equal(isLocalWikiFinalEncounter(artifacts, "final-confrontation"), false)
  const endings = ["the-new-dawn", "vengeance-of-the-blackthorn", "the-dust-settles", "the-fugitives"]
  const choices = artifacts.encounters["final-confrontation"].transitions
  assert.deepEqual(choices.map(c => c.toEncounterId).sort(), [...endings].sort())
  const truce = choices.find(c => c.toEncounterId === "the-dust-settles")
  assert.ok(truce?.requires)
  assert.ok(evaluateCondition({}, truce.requires))
  // The Key goes into Sister Danica's keeping, so she must live. It can still reach her after Joran falls.
  for (const [id, open] of [["sister-danica", false], ["joran-antonov", true]] as const) {
    assert.equal(evaluateCondition({ deadNpcs: { [id]: { atEncounterId: "final-confrontation", round: 1 } } }, truce.requires), open, id)
  }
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

  const atDocks = grounds("the-beast-escapes").cast.find(c => c.id === "astrid-blackthorn")
  const atSanctum = grounds("final-confrontation").cast.find(c => c.id === "astrid-blackthorn")
  assert.ok(atDocks && atSanctum)
  const saved = withDamage(atDocks, 999)
  assert.equal(saved.fate, "warded")
  assert.equal(saved.character.hitPoints, 1)
  // The white thorn saves her once. She stays in the scene, and the next blow that drops her kills her.
  assert.ok(!saved.character.fled)
  assert.equal(withDamage(saved.character, 999).character.dead, true)
  assert.equal(withDamage(atSanctum, 999).character.dead, true)

  const chambers = artifacts.encounters["thaddeus-blackthorns-private-chambers"]
  assert.ok(!chambers.loot?.some((item) => item.base === "longsword"))
  const takeSword = {
    encounterId: chambers.id, encounter: chambers, actorId: savedCharacter.id, characters,
    attempt: { propId: "sword-case", action: "loot" as const }, by: { step: "reply" as const, character: savedCharacter.id },
    d20: () => 1, roll: () => 1,
  }
  const opened = resolvePropAttempt({ ...takeSword, attempt: { ...takeSword.attempt, action: "open" } })
  assert.equal(opened.loot.length, 0)
  const claimed = resolvePropAttempt({ ...takeSword, state: opened.state })
  assert.ok(claimed.facts.some((line) => line.includes("Longsword +1")))
  assert.equal(resolvePropAttempt({ ...takeSword, state: claimed.state }).loot.length, 0)
  assert.equal(artifacts.encounters["entry-to-the-ball"].preRestHours, 4)
  assert.equal(artifacts.encounters["the-ambush"].npcRefs.some((c) => c.id === "bram"), false)
  // Failed tries in the labyrinth cost time and never lock the party out. The hunt waits until they go down the stairs.
  const fork = artifacts.encounters["through-the-labyrinth"].puzzles?.[0]
  assert.equal(fork?.requiredSuccesses, 2)
  assert.equal(fork.maxAttempts, undefined)
  assert.equal(artifacts.encounters["the-hunt-for-the-assassin"].roundBudget, undefined)
  assert.equal(grounds("through-the-labyrinth").text.split("Valtor chapel").length, 2)

  const fees = artifacts.encounters["inside-the-ball"].loot ?? []
  for (const [fee, copper] of [["declined", 0], ["accepted", 20000], ["raised", 30000]] as const) {
    assert.equal(giveLoot(characters, fees, undefined, { flags: { "job.fee": fee } }).partyPack.copper, copper)
  }
  for (const id of endings) {
    assert.equal(isLocalWikiFinalEncounter(artifacts, id), true)
    const ending = artifacts.encounters[id]
    assert.equal(ending.onEnter?.setFlags?.["kordavos.ending"], id)
    const reward = ending.loot ?? []
    const first: ReturnType<typeof giveLoot<TurnCharacter>> = giveLoot(characters, reward, undefined, { flags: { "ilmarin.bearer": companion.id } })
    const again: ReturnType<typeof giveLoot<TurnCharacter>> = giveLoot(first.characters, reward)
    assert.deepEqual(again.characters.filter(carriesIlmarin).map(c => c.id), id === "the-fugitives" ? [companion.id] : [])
    assert.equal(again.given.length, 0)
  }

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
  // stays in exploration mode across non-hostile/allied NPCs, and anchors every authored hotspot to a real set mark or cast member.
  const explorationSuites: ReadonlyArray<readonly [encounterId: string, setPlanFile: string, expectedHotspots: readonly string[]]> = [
    ["the-gates-of-kordavos", "realm-of-myr-kordavos-south-gate.json", ["banner", "cart", "brazier", "oskar", "gateBook"]],
    ["the-front-of-the-line", "realm-of-myr-kordavos-south-gate.json", ["oskar", "ledger", "banner", "gateArch"]],
    ["the-harvest-festival", "realm-of-myr-kordavos-harvest-square.json", ["jewelStall", "fortuneTent", "fireRing", "musicStage", "harvestOfferings", "gameStall", "foodStalls", "square"]],
    ["clan-conflict", "realm-of-myr-kordavos-harvest-square-conflict.json", ["barokSide", "laryaSide", "gateStreet", "square"]],
    ["the-dragonbone-inn", "realm-of-myr-dragonbone-inn.json", ["hearth", "bar", "bard", "darkCorner", "backroomDoor", "kitchen", "stairs", "frontDoor"]],
    ["an-unsolicited-opportunity", "realm-of-myr-dragonbone-inn.json", ["backroomDoor", "backroom", "bar", "darkCorner", "hearth", "stairs", "frontDoor"]],
    ["morning-at-the-dragonbone", "realm-of-myr-dragonbone-inn-morning.json", ["frontDoor", "bar", "window", "hearth", "backroomDoor", "stairs"]],
    ["the-old-grand-library", "realm-of-myr-old-grand-library.json", ["readingTable", "stacks", "archiveDoor", "archiveTable", "cabinet", "globe", "entrance"]],
    ["the-silver-serpent-tavern", "realm-of-myr-silver-serpent-tavern.json", ["bar", "dockworkers", "seaMap", "quay", "door"]],
    ["arrival-at-the-docks", "realm-of-myr-kordavos-docks.json", ["quay", "cargo", "gangway", "warehouse14", "street"]],
    ["the-aftermath", "realm-of-myr-kordavos-docks-wrecked.json", ["deck", "cargo", "gangway"]],
    ["an-invitation", "realm-of-myr-kordavos-docks-wrecked.json", ["quay", "street"]],
    ["kordavos-watchhouse-cell", "realm-of-myr-kordavos-watchhouse-cell.json", ["cellDoor"]],
    ["welcome-to-the-lower-districts", "realm-of-myr-kordavos-lower-districts.json", ["stall", "alleyMouth", "cart"]],
    ["beset-by-street-urchins", "realm-of-myr-kordavos-lower-districts.json", ["cart", "stall", "alleyMouth", "archway"]],
    ["finding-the-black-market", "realm-of-myr-kordavos-lower-districts.json", ["serpent", "sign", "stall", "archway"]],
    ["the-entrance-to-the-black-market", "realm-of-myr-kordavos-black-market.json", ["court", "doorway"]],
    ["labyrinthine-stalls", "realm-of-myr-kordavos-black-market.json", ["grendar", "blades", "curios", "elven", "auction", "eastLane"]],
    ["the-auction-begins", "realm-of-myr-black-market-auction.json", ["lectern", "backRow", "frontRow"]],
    ["a-relic-of-old-valkara", "realm-of-myr-black-market-auction-relic.json", ["lectern", "backRow", "frontRow"]],
    ["the-winning-bid", "realm-of-myr-black-market-auction-sold.json", ["lectern", "sideExit"]],
    ["shadowing-silverhand", "realm-of-myr-kordavos-night-lanes.json", ["doorway", "sideAlley", "crossing", "eastAlley", "beyond"]],
    ["the-hideout", "realm-of-myr-kordavos-waterfront.json", ["shadows", "crates", "quay", "door", "lane"]],
    ["face-to-face-with-silverhand", "realm-of-myr-silverhand-hideout.json", ["table", "chairs", "crates", "door"]],
    ["the-ambush", "realm-of-myr-kordavos-ambush-lanes.json", ["arrowDoor", "doorway", "sideAlley", "beyond"]],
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
    ["the-speech", "realm-of-myr-blackthorn-ballroom-drake.json", ["stage", "cage", "balconyDoor", "entrance"]],
    ["death-to-the-murderer", "realm-of-myr-blackthorn-ballroom-drake.json", ["stage", "balconyDoor", "balcony", "entrance"]],
    ["the-chase", "realm-of-myr-blackthorn-grounds.json", ["grate", "balconyBelow", "garden", "gates"]],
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
    // As the game opens the scene: no way out whose condition is unmet.
    const active = activeHotspots(encounter.hotspots, encounter.transitions.filter((t) => evaluateCondition({}, t.requires)), {})
    assert.deepEqual(
      active.map((h) => h.id),
      expectedIds,
      `${encounterId} active hotspots mismatch`
    )
    const setPlan = JSON.parse(readFileSync(`packages/stage/src/plans/sets/${setPlanFile}`, "utf8")) as { places: Array<{ id: string }> }
    const placeIds = new Set(setPlan.places.map((p) => p.id))
    const plan = JSON.parse(readFileSync(`packages/stage/src/plans/encounters/${encounterId}.json`, "utf8"))
    const extras = castHotspots(active, plan.cast, (id) => placeIds.has(id))
    const set = JSON.parse(readFileSync(`packages/stage/src/sets/${plan.set}.json`, "utf8"))
    for (const h of active) {
      assert.ok(placeIds.has(h.id) || set.marks[h.id] || extras.includes(h), `${encounterId} hotspot "${h.id}" has no mark or cast member`)
    }
  }

  const hideout = artifacts.encounters["face-to-face-with-silverhand"]
  assert.deepEqual(hideout.transitions.map(t => t.toEncounterId), ["the-ambush"])
  assert.equal(activeHotspots(hideout.hotspots, hideout.transitions).find(h => h.id === "door")?.to, "the-ambush")

  // Multi-destination physical doors keep both targets while allowed and collapse cleanly when filtered to one.
  for (const [encounterId, hotspotId, targets] of [
    ["morning-at-the-dragonbone", "frontDoor", ["the-old-grand-library", "the-silver-serpent-tavern"]],
    ["the-old-grand-library", "entrance", ["the-silver-serpent-tavern", "arrival-at-the-docks"]],
    ["the-sealed-door", "wall", ["big-empty", "forgotten-temple"]],
  ] as const) {
    const enc = artifacts.encounters[encounterId]
    const allOpen = activeHotspots(enc.hotspots, enc.transitions).find((h) => h.id === hotspotId)
    assert.equal(allOpen?.to, targets.join(" or "), `${encounterId}.${hotspotId} should expose both legal exits`)
    const secondOnly = activeHotspots(enc.hotspots, [{ toEncounterId: targets[1] }]).find((h) => h.id === hotspotId)
    assert.equal(secondOnly?.to, targets[1], `${encounterId}.${hotspotId} should collapse to the sole allowed exit`)
  }

  // Watchhouse cell binds cellDoor as a named exit to the Dragonbone Inn while drainGrate stays hidden until found.
  const watchhouse = artifacts.encounters["kordavos-watchhouse-cell"]
  assert.ok(watchhouse, "missing kordavos-watchhouse-cell encounter")
  const cellPlan = JSON.parse(readFileSync("packages/stage/src/plans/sets/realm-of-myr-kordavos-watchhouse-cell.json", "utf8"))
  for (const h of watchhouse.hotspots ?? []) {
    const mark = cellPlan.places.find((p: { id: string }) => p.id === h.id)
    assert.ok(mark, `Missing watchhouse mark ${h.id}`)
    assert.deepEqual(h.at, [mark.x, mark.z])
  }
  const cellBefore = activeHotspots(watchhouse.hotspots, watchhouse.transitions)
  assert.deepEqual(
    cellBefore.map((h) => [h.id, h.kind, h.to]),
    [["cellDoor", "exit", "the-dragonbone-inn"]]
  )
  // The drain comes up behind the inn until the docks are done, and only in the Lower Districts after.
  for (const [docksDone, drainTo] of [
    [false, "the-dragonbone-inn"],
    [true, "welcome-to-the-lower-districts"],
  ] as const) {
    const world = { flags: { "watchhouse.foundDrain": true, ...(docksDone ? { "docks.completed": true } : {}) } }
    const legal = watchhouse.transitions.filter((t) => evaluateCondition(world, t.requires))
    assert.deepEqual(
      activeHotspots(watchhouse.hotspots, legal, world, new Set(["drainGrate"])).map((h) => [h.id, h.kind, h.to]),
      [
        ["cellDoor", "exit", "the-dragonbone-inn"],
        ["drainGrate", "exit", drainTo],
      ]
    )
  }

  // Pilot merchants across Kordavos: validate stock, SRD auto-pricing, fixed-price locks, and buy/sell/haggle.
  const expectedMerchants: ReadonlyArray<{ encounterId: string; merchantId: string; npcId: string; fixedPrice: boolean }> = [
    { encounterId: "the-dragonbone-inn", merchantId: "bram-taproom", npcId: "bram", fixedPrice: true },
    { encounterId: "the-harvest-festival", merchantId: "dmitri-goods", npcId: "npcs-1749870310278", fixedPrice: true },
    { encounterId: "labyrinthine-stalls", merchantId: "grendar-charms", npcId: "grendel-one-eye", fixedPrice: false },
    { encounterId: "labyrinthine-stalls", merchantId: "vera-blades", npcId: "vera-azimov", fixedPrice: false },
    { encounterId: "labyrinthine-stalls", merchantId: "mizrith-curios", npcId: "mizrith-the-cackler", fixedPrice: false },
    { encounterId: "labyrinthine-stalls", merchantId: "vesk-fence", npcId: "vesk-the-fence", fixedPrice: false },
  ]
  for (const spec of expectedMerchants) {
    const encounter = artifacts.encounters[spec.encounterId]
    assert.ok(encounter, `missing merchant encounter ${spec.encounterId}`)
    const merchant = encounter.merchants?.find((m) => m.id === spec.merchantId)
    assert.ok(merchant, `missing merchant ${spec.merchantId} in ${spec.encounterId}`)
    assert.equal(merchant.npcId, spec.npcId)
    assert.deepEqual(
      merchantProblems(
        merchant,
        encounter.npcRefs.map((ref) => ref.id)
      ),
      [],
      `merchant ${spec.merchantId} failed validation`
    )
    for (const entry of merchant.stock) {
      const price = basePriceCpOf(entry)
      assert.ok(typeof price === "number" && price > 0, `${spec.merchantId} item "${entry.id}" missing positive price`)
    }
    const view = merchantView(merchant, undefined, [{ id: savedCharacter.id, sheet: { ...savedCharacter.sheet!, copper: 10000 } }], emptyPartyPack())
    assert.equal(view.fixedPrice, spec.fixedPrice, `${spec.merchantId} fixedPrice mismatch`)
    assert.equal(view.canHaggle, !spec.fixedPrice, `${spec.merchantId} canHaggle mismatch`)
  }

  // Fixed-price enforcement: Bram and Dmitri refuse haggling even on a high roll.
  const bram = artifacts.encounters["the-dragonbone-inn"].merchants!.find((m) => m.id === "bram-taproom")!
  const dmitri = artifacts.encounters["the-harvest-festival"].merchants!.find((m) => m.id === "dmitri-goods")!
  assert.equal(applyHaggleRoll(bram, undefined, 30, { inCombat: false }).ok, false)
  assert.equal(applyHaggleRoll(dmitri, undefined, 30, { inCombat: false }).ok, false)
  // Dmitri's Asterian-cut blue sapphire is 40 gp (4000 cp); Bram's bed is 2 sp (20 cp) and ale is 2 cp.
  const sapphire = dmitri.stock.find((s) => s.id === "asterian-blue-sapphire")!
  assert.equal(basePriceCpOf(sapphire), 4000)
  assert.equal(basePriceCpOf(bram.stock.find((s) => s.id === "room-for-the-night")!), 20)
  assert.equal(basePriceCpOf(bram.stock.find((s) => s.id === "mug-of-ale")!), 2)

  // Smoke-test haggle + buy + sell against Vesk the Fence (SRD auto-priced poison, potion, scroll).
  const vesk = artifacts.encounters["labyrinthine-stalls"].merchants!.find((m) => m.id === "vesk-fence")!
  const veskHaggle = applyHaggleRoll(vesk, undefined, 20, { inCombat: false })
  assert.equal(veskHaggle.ok, true)
  const buyPotion = buyItem(
    vesk,
    veskHaggle.ok ? veskHaggle.state : undefined,
    { ...savedCharacter.sheet!, copper: 10000 },
    emptyPartyPack(),
    "magic:potions-of-healing:Potion of Healing",
    "hero",
    { inCombat: false }
  )
  assert.equal(buyPotion.ok, true)
  if (buyPotion.ok) {
    assert.equal(buyPotion.hero.copper, 5750, "15% discount on 50 gp Potion of Healing should cost 4250 cp")
    const soldBack = sellItem(vesk, buyPotion.state, buyPotion.hero, buyPotion.partyPack, { source: "item", index: 0 }, { inCombat: false })
    assert.equal(soldBack.ok, true)
    if (soldBack.ok) {
      assert.equal(soldBack.hero.copper, 8250, "50% buyback of 50 gp Potion of Healing should credit 2500 cp")
    }
  }

  console.log("Welcome to Kordavos playthrough bridge checks passed")
}

main()
