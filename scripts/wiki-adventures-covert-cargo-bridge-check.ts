import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { activePocketsOf, resolvePickpocketAfterRoll } from "@d20/gm-core/sheet/crime"
import { encounterHands } from "@d20/gm-core/story/scene-state"
import { introTurn } from "@d20/gm-core/story/turn"
import { activeVariants, applyWorldEffects, carryWorldState, evaluateCondition } from "@d20/gm-core/story/world-state"
import { activeEncounter } from "@d20/gm-core/wiki-adventures/active-encounter"
import { conditionWords } from "@d20/gm-core/sheet/conditions"
import { killed, withDamage } from "@d20/gm-core/sheet/death"
import { activeHotspots, modeOf } from "@d20/gm-core/sheet/encounter-mode"
import { evaluateHazardAction, hazardsAfterRoll } from "@d20/gm-core/sheet/hazards"
import { pendingRescue } from "@d20/gm-core/wiki-adventures/player-safety"
import { assembleGameplayContextPacket, buildWikiEncounterProgressionPrompt } from "@d20/gm-core/wiki-adventures/runtime-context"
import { buildLocalWikiTurnCharacters, isLocalWikiAdventure, isLocalWikiFinalEncounter, loadWikiAdventureRuntime } from "@/lib/wiki-adventures/local-runtime"

const SETTING_ID = "realm-of-myr"
const PLAN_ID = "covert-cargo"

async function main() {
  // The start action hands wiki adventures to lib/wiki-adventures/start.ts.
  const startAction = readFileSync("app/_actions/start-adventure.ts", "utf8") + readFileSync("lib/wiki-adventures/start.ts", "utf8")
  const createAction = readFileSync("app/_actions/create-adventure.ts", "utf8")
  const advanceAction = readFileSync("packages/gm-core/src/orchestration/advance-turn.ts", "utf8")
  const adventureManifest = readFileSync("content/settings/realm-of-myr/adventures/covert-cargo/adventure.md", "utf8")
  const shipmentEncounter = readFileSync("content/settings/realm-of-myr/adventures/covert-cargo/encounters/the-shipment.md", "utf8")

  assert.equal(isLocalWikiAdventure(SETTING_ID, PLAN_ID), true)
  assert.ok(createAction.includes("isLocalWikiAdventure"), "createAdventure does not detect local wiki adventures")
  assert.ok(createAction.includes("loadWikiAdventureRuntime"), "createAdventure does not load wiki runtime")
  assert.ok(startAction.includes("loadWikiAdventureRuntime"), "startAdventure does not load wiki runtime")
  assert.ok(startAction.includes("buildLocalWikiTurnCharacters"), "startAdventure does not build local wiki characters")
  assert.ok(advanceAction.includes("loadWikiAdventureRuntime"), "advanceTurn does not load wiki runtime")
  assert.ok(advanceAction.includes("isLocalWikiFinalEncounter"), "advanceTurn does not use generic wiki final-encounter detection")

  assert.ok(adventureManifest.includes('startEncounter: "the-shipment"'), "Covert Cargo manifest does not start at the-shipment")
  assert.ok(adventureManifest.includes('  - "1749159962941"'), "Lyra premade ID is not quoted as a string")
  assert.ok(adventureManifest.includes('  - "1749307435667"'), "Poppen premade ID is not quoted as a string")
  assert.equal(shipmentEncounter.includes("[[encounter:]]"), false, "the-shipment has a blank transition target")

  const { artifacts, contentRef } = await loadWikiAdventureRuntime(SETTING_ID, PLAN_ID)
  assert.equal(contentRef.settingId, SETTING_ID)
  assert.equal(contentRef.planId, PLAN_ID)
  assert.equal(artifacts.validationReport.status, "passed")
  assert.equal(artifacts.manifest.startEncounterId, "the-shipment")
  assert.deepEqual(artifacts.manifest.premadeCharacterIds, ["1749159962941", "1749307435667", "thalbern"])
  assert.deepEqual([artifacts.manifest.minPlayers, artifacts.manifest.maxPlayers], [3, 3])
  assert.equal(Object.keys(artifacts.encounters).length, 11)
  assert.equal(Object.keys(artifacts.characterSheets.npcs).length, 4)
  assert.equal(Object.keys(artifacts.characterSheets.premadeCharacters).length, 3)
  assert.equal(artifacts.characterSheets.premadeCharacters.thalbern.sheet.name, "Thalbern")
  assert.equal(
    artifacts.graph.encounterTransitions.some((transition) => transition.toEncounterId === ""),
    false
  )
  assert.equal(isLocalWikiFinalEncounter(artifacts, "return-to-the-city"), true)
  assert.equal(isLocalWikiFinalEncounter(artifacts, "down-the-mordava"), true)
  assert.equal(isLocalWikiFinalEncounter(artifacts, "the-end"), true)
  assert.equal(isLocalWikiFinalEncounter(artifacts, "the-shipment"), false)

  const firstEncounter = artifacts.encounters[artifacts.manifest.startEncounterId]
  const characters = buildLocalWikiTurnCharacters({
    artifacts,
    encounter: firstEncounter,
    players: [
      { userId: "user_test", characterId: "characters/user_test/1749159962941.json" },
      { userId: "user_test", characterId: "characters/user_test/1749307435667.json" },
    ],
  })

  assert.equal(
    characters.some((character) => character.id === "1749159962941" && character.name === "Lyra Silvanus" && character.type === "pc"),
    true
  )
  assert.equal(
    characters.some((character) => character.id === "1749307435667" && character.name === "Poppen Quickfoot" && character.type === "pc"),
    true
  )

  // Three heroes: Thalbern plays, so nobody comes to the rescue. Heroes still cannot die.
  assert.equal(artifacts.manifest.playerDeath, false)
  assert.equal(artifacts.manifest.rescue, undefined)
  const premise = artifacts.manifest.premise ?? ""
  assert.match(premise, /^Lyra, Poppen and Thalbern have never met/)
  assert.match(premise, /Poppen and Thalbern do not know of each other/)
  assert.match(premise, /Once Silas hands over the payment they leave the boat/)
  // The two watchers stay strangers until a check passes, in every encounter at the pier.
  for (const id of ["the-shipment", "the-transaction", "the-fake", "the-disturbance", "battle-on-the-boat"])
    assert.match(artifacts.encounters[id].sections.gmNotes ?? "", /Perception check, DC 15/, id)
  assert.match(artifacts.encounters["the-shipment"].sections.intro ?? "", /No one has seen him\./)
  const hurt = (hitPoints: number, dead?: true) => [
    { type: "pc", hitPoints, ...(dead ? { dead } : {}) },
    { type: "pc", hitPoints: 6 },
    { type: "npc", hitPoints: 0, dead: true as const },
  ]
  assert.equal(pendingRescue({ artifacts, encounterId: "battle-on-the-boat", characters: hurt(0), playedEncounterIds: [] }), undefined, "no rescue is authored")
  // The rescue rule itself, on a copy that authors one: the fight leads to the crate when a hero is at 0 and not dead.
  const rescued = structuredClone(artifacts)
  rescued.manifest.rescue = { encounterId: "the-crate" }
  const rescueFrom = (encounterId: string, hitPoints: number, playedEncounterIds: string[] = [], dead?: true) =>
    pendingRescue({ artifacts: rescued, encounterId, characters: hurt(hitPoints, dead), playedEncounterIds })
  assert.equal(rescueFrom("battle-on-the-boat", 0)?.toEncounterId, "the-crate")
  assert.equal(rescueFrom("battle-on-the-boat", 1), undefined, "the rescue waits for a hero at 0")
  assert.equal(rescueFrom("battle-on-the-boat", 0, [], true), undefined, "the dead are not rescued")
  assert.equal(rescueFrom("battle-on-the-boat", 0, ["the-crate"]), undefined, "the rescue plays once")
  assert.equal(rescueFrom("the-shipment", 0), undefined, "the rescue needs an authored transition")

  // An NPC who goes on into the next encounter comes as they left the last: hurt, marked by a spell that lasts, or
  // not at all when dead. One who was not there starts whole.
  const reinhard = characters.find((character) => character.name === "Reinhard")
  const silas = characters.find((character) => character.name === "Silas")
  assert.ok(reinhard && silas, "Reinhard and Silas open the-shipment")
  const scene = { cast: characters }
  const offer = introTurn(firstEncounter.sections.intro!, scene)
  const paid = introTurn(artifacts.encounters["the-transaction"].sections.intro!, scene)
  const aelar = characters.find(c => c.name === "Aelar Moonglimmer")!
  assert.equal(encounterHands([offer]).get(silas.id)?.object, "scrollcase")
  const hands = encounterHands([offer, paid])
  assert.equal(hands.get(silas.id)?.object, undefined)
  assert.equal(hands.get(aelar.id)?.object, "scrollcase")
  assert.equal(paid.story.filter(b => b.kind === "action" && b.object?.to === aelar.id).length, 1)

  const fake = artifacts.encounters["the-fake"]
  const theft = resolvePickpocketAfterRoll({
    encounterId: firstEncounter.id, encounter: firstEncounter, characters, actorId: "1749307435667",
    pocketId: "silas-scrollcase", result: { success: true, total: 30 },
  })
  assert.equal(theft.worldState.flags["cargo.caseStolen"], true)
  assert.equal(theft.updatedHeroSheet?.pack?.filter(p => p.id === "blackthorn-scrollcase").length, 1)
  assert.equal(encounterHands([offer, { story: theft.beats }]).get(silas.id)?.object, undefined)
  assert.deepEqual(activePocketsOf(fake.id, fake, theft.hazards, characters).map(p => p.id), ["silas-purse"])
  const purse = resolvePickpocketAfterRoll({
    encounterId: fake.id, encounter: fake, characters: theft.characters, actorId: "1749307435667",
    pocketId: "silas-purse", result: { success: true, total: 30 }, hazards: theft.hazards,
  })
  assert.deepEqual(activePocketsOf(firstEncounter.id, firstEncounter, purse.hazards, characters).map(p => p.id), ["reinhard-coin"])
  for (const enc of [firstEncounter, fake, artifacts.encounters["the-disturbance"]]) {
    const pay = enc.transitions.find(t => t.toEncounterId === "the-transaction")
    assert.ok(pay)
    assert.equal(evaluateCondition(undefined, pay.requires), true)
    assert.equal(evaluateCondition(theft.worldState, pay.requires), false)
    assert.match(activeVariants(theft.worldState, enc.variants).gmNotes.join(" "), /cannot pay/)
  }
  // Attacked before he has paid, Silas pays in a hurry: the elves take the case, and the heroes cannot find it on him.
  const boat = artifacts.encounters["battle-on-the-boat"]
  const casesAt = (world: typeof theft.worldState) => ({
    onSilas: activeEncounter(boat, world).pockets?.some((p) => p.id === "silas-scrollcase" && evaluateCondition(world, p.requires)),
    notes: activeVariants(world, boat.variants).gmNotes.join(" "),
    recovered: (artifacts.encounters["the-crate"].loot ?? []).filter((l) => evaluateCondition(world, l.when)).length,
  })
  const attacked = artifacts.encounters["the-disturbance"].transitions.find((t) => t.toEncounterId === boat.id)
  const rushed = casesAt(applyWorldEffects(undefined, attacked!.sets!))
  assert.deepEqual([rushed.onSilas, rushed.recovered], [false, 0])
  assert.match(rushed.notes, /elves left with the sealed scrollcase/)
  // A case stolen before the attack stays stolen, and nobody is told the elves have it.
  const robbed = casesAt(applyWorldEffects(theft.worldState, attacked!.sets!))
  assert.equal(robbed.recovered, 0)
  assert.doesNotMatch(robbed.notes, /elves left with/)
  // In The Fake Silas may refuse to pay, so the GM records which it was. Unpaid, he still carries the case.
  assert.deepEqual(fake.settableFlags, ["cargo.paid"])
  assert.equal(fake.transitions.find((t) => t.toEncounterId === boat.id)?.sets, undefined)
  const refused = casesAt(applyWorldEffects(undefined, {}))
  assert.deepEqual([refused.onSilas, refused.recovered], [true, 1])
  for (const pledge of [true, false, undefined]) {
    const world = pledge === undefined ? undefined : { flags: { "summons.pledgedToWollandora": pledge } }
    const intro = [firstEncounter.sections.intro, ...activeVariants(world, firstEncounter.variants).intro].join(" ")
    assert.equal(intro.includes("ward-token"), pledge === true)
    assert.equal(intro.includes("refused her summons"), pledge === false)
  }
  const crate = artifacts.encounters["the-crate"]
  const search = {
    encounter: crate, encounterId: crate.id, characters, rollerId: "1749307435667", d20: () => 10, roll: () => 1,
  }
  // The crate stays shut at the pier, whatever they have learned.
  for (const action of ["pick", "force", "open", "unlock"] as const) {
    const tried = evaluateHazardAction({
      encounter: crate, encounterId: crate.id, hazardId: "crate-iron-lock", action, flags: { "crate.password": true },
      character: characters.find(c => c.id === search.rollerId)!,
    })
    assert.equal(tried?.kind === "ruling" && tried.ruling.name, "Arcane Lock")
  }
  const tally = { kind: "secret" as const, id: "crate-shipping-tally", action: "detect" as const }
  const found = hazardsAfterRoll({ ...search, hazard: tally, result: { success: true, total: 14 } })
  assert.equal(found.worldEffects.setFlags?.["cargo.tally"], true)
  assert.equal(found.loot.length, 1)
  const repeat = evaluateHazardAction({
    encounter: crate, encounterId: crate.id, state: found.state, hazardId: tally.id, action: tally.action,
    character: characters.find(c => c.id === search.rollerId)!,
  })
  assert.equal(repeat?.kind === "ruling" && repeat.ruling.name, "Already Found")
  const wetWin = applyWorldEffects({ flags: { "cargo.lyraWet": true } }, artifacts.encounters["the-crate"].onEnter!)
  assert.equal(wetWin.flags["cargo.lyraWet"], true)
  assert.equal(wetWin.flags["crate.reachedKordavos"], false)
  const riverEnd = applyWorldEffects(applyWorldEffects(wetWin, found.worldEffects), artifacts.encounters["down-the-mordava"].onEnter!)
  const atDocks = carryWorldState(riverEnd, artifacts.manifest.worldFlags)
  assert.equal(atDocks.flags["cargo.tally"], true)
  assert.equal(atDocks.flags["crate.reachedKordavos"], false)
  assert.equal(atDocks.flags["cargo.lyraWet"], true)
  assert.equal(atDocks.flags["cargo.outcome"], "held-boat")
  assert.equal(atDocks.flags["road.approach"], "river-bank")
  const warehouse = (await loadWikiAdventureRuntime(SETTING_ID, "welcome-to-kordavos")).artifacts.encounters["mystery-cargo"]
  for (const arrived of [false, true, undefined]) {
    const world = arrived === undefined ? undefined : { flags: { "crate.reachedKordavos": arrived } }
    const room = activeEncounter(warehouse, world)
    const spots = activeHotspots(room.hotspots, room.transitions, world)
    assert.ok(spots.some(h => h.id === "lockbox"))
    assert.equal(spots.some(h => h.id === "chainedCrate"), arrived !== false)
    assert.equal(room.locks?.some(l => l.id === "chained-crate-padlock"), arrived !== false)
  }
  // The men who brought the crate guard it in Kordavos, unless it never came or they died at the pier.
  const kordavos = (await loadWikiAdventureRuntime(SETTING_ID, "welcome-to-kordavos")).artifacts
  const guards = (worldState?: Parameters<typeof activeVariants>[0]) =>
    buildLocalWikiTurnCharacters({
      artifacts: kordavos,
      encounter: warehouse,
      players: [{ userId: "user_test", characterId: "1749159962941" }],
      worldState,
      skipNpcs: activeVariants(worldState, warehouse.variants).skipNpcs,
    }).filter((c) => c.type === "npc").map((c) => c.id).sort()
  assert.deepEqual(guards(), [reinhard.id, silas.id, "scarface-alaric"].sort())
  assert.deepEqual(guards({ flags: { "crate.reachedKordavos": false } }), ["scarface-alaric", "warehouse-thug"])
  const oneLeft = { flags: { "crate.reachedKordavos": true, "cargo.outcome": "overboard" }, deadNpcs: { [reinhard.id]: { atEncounterId: "battle-on-the-boat", round: 3 } } }
  assert.deepEqual(guards(oneLeft), [silas.id, "scarface-alaric"].sort())
  assert.doesNotMatch(activeVariants(oneLeft, warehouse.variants).intro.join("\n"), /Reinhard/)
  assert.match(activeVariants(oneLeft, warehouse.variants).intro.join("\n"), /I know a face here/)

  const onward = buildLocalWikiTurnCharacters({
    artifacts,
    encounter: artifacts.encounters["the-disturbance"],
    players: [{ userId: "user_test", characterId: "1749159962941" }],
    existingNpcs: [
      {
        ...reinhard,
        hitPoints: 2,
        spellEffects: [
          { spell: "hunters-mark", by: "thalbern" },
          { spell: "guiding-bolt", by: "thalbern", turns: 1 },
        ],
      },
      killed(silas),
    ],
  })
  const still = onward.find((character) => character.id === reinhard.id)
  assert.deepEqual([still?.hitPoints, still?.spellEffects], [2, [{ spell: "hunters-mark", by: "thalbern" }]])
  assert.equal(
    onward.some((character) => character.id === silas.id),
    false,
    "a dead NPC came back"
  )
  assert.ok(onward.filter((character) => character.type === "npc" && character.id !== reinhard.id).every((character) => character.healthPercent === 100))

  const battle = artifacts.encounters["battle-on-the-boat"]
  const battleCharacters = buildLocalWikiTurnCharacters({ artifacts, encounter: battle, players: [{ userId: "user_test", characterId: "1749159962941" }] })
  const packet = assembleGameplayContextPacket({
    artifacts,
    contentRef,
    session: {
      adventureInstanceId: "a",
      currentTurnOrder: 1,
      currentTurn: { id: "t", adventureId: "a", encounterId: battle.id, title: battle.title, story: [], characters: battleCharacters },
      allTurns: [],
    },
  })
  // The fight is written to end with Lyra in the river and the tug gone, and that way out is offered first.
  assert.deepEqual(packet.outputContract.allowedNextEncounterIds, ["battle-on-the-boat", "overboard", "the-crate", "the-escape"])
  assert.match(battle.sections.gmNotes ?? "", /throw her over the side into the river, and cast off with the crate for Kordavos\./)
  assert.deepEqual(artifacts.encounters.overboard.npcRefs, [])
  assert.deepEqual(
    artifacts.graph.encounterTransitions.filter((t) => t.fromEncounterId === "overboard").map((t) => t.toEncounterId),
    ["return-to-the-city", "down-the-mordava", "the-end"]
  )
  // With a rescue authored, the GM is never offered it.
  const rescuedPacket = assembleGameplayContextPacket({
    artifacts: rescued,
    contentRef,
    session: {
      adventureInstanceId: "a",
      currentTurnOrder: 1,
      currentTurn: { id: "t", adventureId: "a", encounterId: battle.id, title: battle.title, story: [], characters: battleCharacters },
      allTurns: [],
    },
  })
  assert.deepEqual(rescuedPacket.outputContract.allowedNextEncounterIds, ["battle-on-the-boat", "overboard", "the-escape"], "the GM is never offered the rescue")
  assert.match(buildWikiEncounterProgressionPrompt(packet), /Perception check, DC 15/)
  assert.match(packet.currentEncounter.gmNotes ?? "", /cannot die/)

  // Lyra has 6 hit points. Player death is off here, so a blow that would kill her outright, 12 or more with 6 left
  // over, leaves her Stable at 0 instead. Where it is on, the same blow kills.
  const lyra = battleCharacters.find((c) => c.id === "1749159962941")
  assert.ok(lyra)
  const outright = withDamage(lyra, 12, { rules: artifacts.manifest })
  assert.deepEqual(
    [outright.character.hitPoints, outright.character.dead, conditionWords(outright.character).includes("Unconscious"), outright.character.deathSaves?.stable, outright.fate],
    [0, undefined, true, true, "stable"]
  )
  assert.deepEqual([killed(lyra, artifacts.manifest).dead, conditionWords(killed(lyra, artifacts.manifest)).includes("Unconscious")], [undefined, true])
  assert.equal(killed(lyra, {}).dead, true, "other adventures keep their deaths")

  // Aftermath exploration scenes anchor every authored hotspot and exit to a real set place.
  const aftermathSuites: ReadonlyArray<readonly [encounterId: string, setPlanFile: string, expectedHotspots: readonly string[]]> = [
    ["the-crate", "realm-of-myr-mordava-river-pier.json", ["crate", "helm", "cabinDoor", "reeds", "woods"]],
    ["overboard", "realm-of-myr-mordava-river-pier-empty.json", ["pierEnd", "trail", "reeds", "woods"]],
    ["nightfall-at-the-pier", "realm-of-myr-mordava-river-pier.json", ["crate", "treeline", "thicket", "reeds", "woods"]],
    ["the-empty-pier", "realm-of-myr-mordava-river-pier-empty.json", ["pierEnd", "trail", "reeds", "woods"]],
    ["the-escape", "realm-of-myr-mordava-river-pier-empty.json", ["bank", "trail", "reeds", "woods"]],
  ]
  for (const [encounterId, setPlanFile, expectedIds] of aftermathSuites) {
    const encounter = artifacts.encounters[encounterId]
    assert.ok(encounter, `missing encounter ${encounterId}`)
    assert.equal(encounter.mode, "exploration", `${encounterId} should author mode: exploration`)
    const turnChars = buildLocalWikiTurnCharacters({
      artifacts,
      encounter,
      players: [{ userId: "user_test", characterId: "1749159962941" }],
    })
    assert.equal(modeOf({ characters: turnChars }), "exploration", `${encounterId} should stay in exploration mode`)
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

  console.log("Covert Cargo playthrough bridge checks passed")
}

main()
