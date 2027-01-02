import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { parse as parseYaml } from "yaml"
import type { AdventureRecord, Llm, Store, TurnRecord } from "../../src/ports"
import { createAdventure } from "../../src/orchestration/adventure"
import { askGM } from "../../src/services/ask-gm"
import { movementPreview } from "../../src/sheet/floor-move"
import { lockDefSchema, propDefSchema, secretDefSchema } from "../../src/sheet/hazards-state"
import { resolveHold, shovedOut } from "../../src/sheet/holds"
import { floorFromMetres, type FloorPlanInMetres } from "../../src/sheet/placement"
import { coverBetween, FEET_PER_METRE, inSolid, inWater } from "../../src/sheet/space"
import { effectiveFloor, isLinkVisibleToPlayer } from "../../src/sheet/traversal"
import { validateCreativeTraversal } from "../../src/sheet/traversal-adjudication"
import { previewMovementAction, tacticalMovementSummary } from "../../src/sheet/traversal-preview"
import { solveTraversal, type TraversalCreature, type TraversalMover } from "../../src/sheet/traversal-solver"
import { encounterTraversalRuleSchema } from "../../src/sheet/traversal-types"
import { emptyWorldObjects, upsertWorldObject } from "../../src/sheet/world-objects"
import type { RuntimeArtifacts, RuntimeEncounter } from "../../src/wiki-adventures/types"

const feetOf = (m: number) => m * FEET_PER_METRE
const readJson = (rel: string) => JSON.parse(readFileSync(new URL(`../../../../${rel}`, import.meta.url), "utf8"))
const readText = (rel: string) => readFileSync(new URL(`../../../../${rel}`, import.meta.url), "utf8")

function parseEncounterMd(rel: string): RuntimeEncounter {
  const raw = readText(rel)
  const fmMatch = raw.match(/^---\n([\s\S]*?)\n---\n?/)
  assert.ok(fmMatch, `frontmatter present in ${rel}`)
  const fm = parseYaml(fmMatch[1]) as Record<string, unknown>
  const body = raw.slice(fmMatch[0].length)
  const gmNotesMatch = body.match(/## GM Notes\n([\s\S]*?)(?:\n## |$)/)
  return {
    id: String(fm.id),
    type: "encounter",
    title: String(fm.title ?? fm.id),
    settingId: String(fm.settingId ?? "realm-of-myr"),
    adventureId: String(fm.adventureId ?? "covert-cargo"),
    contentVersion: "test",
    sourcePath: rel,
    sourceHash: "test",
    assetIds: [],
    npcRefs: Array.isArray(fm.npcs) ? (fm.npcs as RuntimeEncounter["npcRefs"]) : [],
    sections: gmNotesMatch ? { gmNotes: gmNotesMatch[1].trim() } : {},
    typedLinks: [],
    transitions: [],
    ...(Array.isArray(fm.locks) ? { locks: fm.locks.map((x) => lockDefSchema.parse(x)) } : {}),
    ...(Array.isArray(fm.secrets) ? { secrets: fm.secrets.map((x) => secretDefSchema.parse(x)) } : {}),
    ...(Array.isArray(fm.props) ? { props: fm.props.map((x) => propDefSchema.parse(x)) } : {}),
    ...(Array.isArray(fm.traversal) ? { traversal: fm.traversal.map((x) => encounterTraversalRuleSchema.parse(x)) } : {}),
    ...(fm.waterRecovery ? { waterRecovery: true as const } : {}),
    validationStatus: "valid",
  }
}

function loadCovertCargoEncounter(encounterId: string) {
  const enc = parseEncounterMd(`content/settings/realm-of-myr/adventures/covert-cargo/encounters/${encounterId}.md`)
  const compiled = {
    manifest: {
      schemaVersion: 1,
      settingId: "realm-of-myr",
      adventureId: "covert-cargo",
      planId: "covert-cargo",
      contentVersion: "test",
      title: "Covert Cargo",
      startEncounterId: encounterId,
      premadeCharacterIds: [],
      sourcePath: "adventure.md",
      contentHash: "test",
      validation: { mode: "draftPreview", status: "passed", errorCount: 0, warningCount: 0, suggestionCount: 0 },
    },
    encounters: { [encounterId]: enc },
    entities: { locations: {}, npcProfiles: {}, premadeCharacterProfiles: {}, factions: {}, items: {}, assets: {} },
    characterSheets: { premadeCharacters: {}, npcs: {} },
    graph: { nodes: [], edges: [] },
    validationReport: { mode: "draftPreview", status: "passed", summary: { errorCount: 0, warningCount: 0, suggestionCount: 0 }, findings: [] },
  } as unknown as RuntimeArtifacts
  return { enc, compiled }
}

function loadBattleOnTheBoat() {
  const { enc } = loadCovertCargoEncounter("battle-on-the-boat")
  const setPlan = readJson("packages/stage/src/plans/sets/realm-of-myr-mordava-river-pier.json")
  const encPlan = readJson("packages/stage/src/plans/encounters/battle-on-the-boat.json")
  const rawFloor = floorFromMetres({ ...setPlan, ...encPlan } as FloorPlanInMetres)
  const floor = effectiveFloor(rawFloor, { encounterId: "battle-on-the-boat", encounter: enc })
  const lyraRaw = readJson("content/settings/realm-of-myr/adventures/covert-cargo/characters/1749159962941.json")
  const poppenRaw = readJson("content/settings/realm-of-myr/adventures/covert-cargo/characters/1749307435667.json")
  const thalbernRaw = readJson("content/settings/realm-of-myr/adventures/covert-cargo/characters/thalbern.json")
  const reinhardRaw = readJson("content/settings/realm-of-myr/npcs/npcs-1749163978757.json")
  const silasRaw = readJson("content/settings/realm-of-myr/npcs/npcs-1749181492795.json")
  const spotOf = (id: string) => rawFloor.cast.find((c) => c.id === id)!.at

  const lyra: TraversalMover = { ...lyraRaw, id: "lyra", type: "pc", position: spotOf("lyra") }
  const poppen: TraversalMover = { ...poppenRaw, id: "poppen", type: "pc", position: spotOf("poppen") }
  const thalbern: TraversalMover = { ...thalbernRaw, id: "thalbern", type: "pc", position: spotOf("thalbern") }
  const reinhard: TraversalCreature = { ...reinhardRaw, id: "npcs-1749163978757", type: "npc", role: "enemy", position: spotOf("npcs-1749163978757") }
  const silas: TraversalCreature = { ...silasRaw, id: "npcs-1749181492795", type: "npc", role: "enemy", position: spotOf("npcs-1749181492795") }
  return { enc, rawFloor, floor, lyra, poppen, thalbern, reinhard, silas }
}

test("1. Battle on the Boat: climbing through open cabin window uses all movement, needs no check, and preserves Action to attack Silas", () => {
  const { floor, lyra, poppen, silas, reinhard } = loadBattleOnTheBoat()
  // Poppen stands on the tugboat foredeck / side deck outside the open windows.
  const poppenOnDeck: TraversalMover = { ...poppen, position: { x: feetOf(4.6), y: feetOf(4.4) } }
  const preview = previewMovementAction({
    floor,
    mover: poppenOnDeck,
    characters: [poppenOnDeck, lyra, silas, reinhard],
    destination: silas.position!,
    targetId: silas.id,
    constraint: { viaKind: "window", method: "climb", routeIntent: "explicit" },
    followUp: "attack",
  })
  assert.equal(preview.reachable, true)
  assert.equal(preview.requiresDash, false)
  assert.equal(preview.followUpPossible, true, "spending all movement on window climb must keep Action free for melee attack")
  assert.equal(preview.checksRequired.length, 0, "authored open windows require no ability check")
  assert.equal(preview.usedAllMovement, true)
  assert.ok(preview.usedLinkIds.some((id) => id.includes("window")), "must cross an actual cabin window link")
  assert.ok(preview.segments.some((s) => s.method === "climb" && s.peakZ && s.peakZ > 3), "3D climb segment must carry sill peakZ")

  // Execution via solveTraversal agrees 100% with read-only preview.
  const executed = solveTraversal({
    floor,
    mover: poppenOnDeck,
    others: [lyra, silas, reinhard],
    destination: silas.position!,
    stopShort: 5,
    constraint: { viaKind: "window", method: "climb", routeIntent: "explicit" },
  })
  assert.equal(executed.ok, preview.reachable)
  assert.deepEqual(executed.usedLinkIds, preview.usedLinkIds)
  assert.deepEqual(executed.endpoint, preview.landingPoint)
})

test("2. Battle on the Boat: approaching window from treeline explains Dash tradeoff and offers ranged attack through open window", () => {
  const { floor, lyra, poppen, silas, reinhard } = loadBattleOnTheBoat()
  // Poppen starts far away at the treeline (-5 m, 4.3 m).
  const preview = previewMovementAction({
    floor,
    mover: poppen,
    characters: [poppen, lyra, silas, reinhard],
    destination: silas.position!,
    targetId: silas.id,
    constraint: { viaKind: "window", method: "climb", routeIntent: "explicit" },
    followUp: "attack",
  })
  assert.equal(preview.reachable, false, "treeline to cabin window + interior is out of 30 ft walk range")
  assert.equal(preview.followUpPossible, true, "Poppen carries a Sling and can attack through the open window instead")
  assert.ok(preview.summary.length > 10)
  // Poppen is level 1 Rogue — must NOT advertise Cunning Action Bonus Dash.
  assert.equal(preview.bonusDashAvailable, undefined)
  assert.doesNotMatch(preview.summary, /Cunning Action/)
})

test("3. Battle on the Boat: shooting through an open cabin window grants half cover from the sill, while aft bulkhead gives total cover", () => {
  const { floor, reinhard, silas } = loadBattleOnTheBoat()
  const onBankFacingPortWindow = { x: feetOf(-0.6), y: feetOf(0.5) }
  const portCover = coverBetween(floor.solids, { at: onBankFacingPortWindow }, { at: silas.position! }, [], "space", floor.levels)
  assert.equal(portCover, "half", "shooting from the bank through an open unglazed port window meets the 3.44 ft sill as half cover")

  const behindStern = { x: feetOf(5.2), y: feetOf(-8.6) }
  const sternCover = coverBetween(floor.solids, { at: behindStern }, { at: reinhard.position! }, [], "space", floor.levels)
  assert.equal(sternCover, "total", "solid aft cabin bulkhead blocks line of sight from the stern deck")
})

test("4. Battle on the Boat: attempting compound climb + attack when Action is already spent reports Action unavailable", () => {
  const { floor, lyra, poppen, silas, reinhard } = loadBattleOnTheBoat()
  const poppenSpentAction: TraversalMover = { ...poppen, position: { x: feetOf(4.6), y: feetOf(4.4) }, actionUsed: true }
  const preview = previewMovementAction({
    floor,
    mover: poppenSpentAction,
    characters: [poppenSpentAction, lyra, silas, reinhard],
    destination: silas.position!,
    targetId: silas.id,
    constraint: { viaKind: "window", method: "climb", routeIntent: "explicit" },
    followUp: "attack",
  })
  assert.equal(preview.reachable, true, "movement through the window itself is still legal")
  assert.equal(preview.followUpPossible, false, "attack follow-up is unavailable because Action is already spent")
  assert.match(preview.summary, /Action/i)
})

test("5. Battle on the Boat: insufficient remaining movement rejects explicit window climb without silently detouring through cabin door", () => {
  const { floor, lyra, poppen, silas, reinhard } = loadBattleOnTheBoat()
  // Poppen has only 10 ft remaining (< 15 ft half-speed minimum for all-movement window climb).
  const tiredPoppen: TraversalMover = { ...poppen, position: { x: feetOf(4.6), y: feetOf(4.4) }, movementUsed: 20 }
  const res = solveTraversal({
    floor,
    mover: tiredPoppen,
    others: [lyra, silas, reinhard],
    destination: silas.position!,
    stopShort: 5,
    constraint: { viaKind: "window", method: "climb", routeIntent: "explicit" },
  })
  assert.equal(res.ok, false)
  assert.equal(res.needsDash, true)
  assert.equal(res.usedLinkIds.includes("door-1"), false, "must NEVER silently substitute the cabin door")
})

test("6. Battle on the Boat: explicit cabin door route is barred by Silas (even against Halfling Nimbleness) until Silas is moved or downed", () => {
  const { floor, lyra, poppen, silas, reinhard } = loadBattleOnTheBoat()
  const poppenOnForedeck: TraversalMover = { ...poppen, position: { x: feetOf(4.6), y: feetOf(4.4) } }
  // Silas stands at (5.2, 2.35) barring Main Cabin Door (`door-1`, guardBlockable: true).
  const blockedPoppen = solveTraversal({
    floor,
    mover: poppenOnForedeck,
    others: [lyra, silas, reinhard],
    destination: reinhard.position!,
    stopShort: 5,
    constraint: { viaKind: "door", routeIntent: "explicit" },
  })
  assert.equal(blockedPoppen.ok, false)
  assert.match(blockedPoppen.reason ?? "", /Silas.*barring|shove/i)
  assert.equal(blockedPoppen.usedLinkIds.length, 0, "must not silently take a window when explicit door route is barred")

  // Once Silas is knocked unconscious (0 HP) or shoved aside, the cabin door opens cleanly.
  const downedSilas: TraversalCreature = { ...silas, hitPoints: 0, dead: true }
  const clearPoppen = solveTraversal({
    floor,
    mover: poppenOnForedeck,
    others: [lyra, downedSilas, reinhard],
    destination: reinhard.position!,
    stopShort: 5,
    constraint: { viaKind: "door", routeIntent: "explicit" },
  })
  assert.equal(clearPoppen.ok, true)
  assert.ok(clearPoppen.usedLinkIds.includes("door-1") || clearPoppen.path.length >= 2)
})

test("6b. Battle on the Boat: Silas, Charmed by Lyra, bars the cabin door to others and not to her", () => {
  const { floor, lyra, poppen, silas, reinhard } = loadBattleOnTheBoat()
  const charmed: TraversalCreature = { ...silas, conditions: [{ id: "charmed", source: lyra.id, spell: "charm-person" }] }
  const foredeck = { x: feetOf(4.6), y: feetOf(4.4) }
  const through = (mover: TraversalMover, others: TraversalCreature[], destination: { x: number; y: number }) =>
    solveTraversal({ floor, mover, others, destination, stopShort: 5, constraint: { viaKind: "door", routeIntent: "explicit" } })
  assert.match(through(lyra, [poppen, silas, reinhard], foredeck).reason ?? "", /Silas.*barring|shove/i)
  const out = through(lyra, [poppen, charmed, reinhard], foredeck)
  assert.equal(out.ok, true, out.reason)
  assert.match(through({ ...poppen, position: foredeck }, [lyra, charmed, reinhard], reinhard.position!).reason ?? "", /Silas.*barring|shove/i)
})

test("7. Battle on the Boat: closed or barred window rejects explicit climb cleanly without detouring", () => {
  const { floor, lyra, poppen, silas, reinhard } = loadBattleOnTheBoat()
  const shutteredFloor = {
    ...floor,
    links: (floor.links ?? []).map((l) => (l.kind === "window" ? { ...l, state: "barred" as const } : l)),
  }
  const poppenOnForedeck: TraversalMover = { ...poppen, position: { x: feetOf(4.6), y: feetOf(4.4) } }
  const res = solveTraversal({
    floor: shutteredFloor,
    mover: poppenOnForedeck,
    others: [lyra, silas, reinhard],
    destination: silas.position!,
    stopShort: 5,
    constraint: { viaKind: "window", method: "climb", routeIntent: "explicit" },
  })
  assert.equal(res.ok, false)
  assert.match(res.reason ?? "", /barred/i)
  assert.equal(res.usedLinkIds.length, 0)
})

test("8. Creature sizes: Small crawls freely under pier planks (The Disturbance), Medium squeezes (+1 ft/ft), Large is blocked", () => {
  const { enc } = loadCovertCargoEncounter("the-disturbance")
  const setPlan = readJson("packages/stage/src/plans/sets/realm-of-myr-mordava-river-pier.json")
  const encPlan = readJson("packages/stage/src/plans/encounters/the-disturbance.json")
  const rawFloor = floorFromMetres({ ...setPlan, ...encPlan } as FloorPlanInMetres)
  const floor = effectiveFloor(rawFloor, { encounterId: "the-disturbance", encounter: enc })
  const crawl = (floor.links ?? []).find((l) => l.id === "pier-undercrawl")
  assert.ok(crawl, "The Disturbance must define pier-undercrawl crawlspace")

  const { poppen, lyra } = loadBattleOnTheBoat()
  const smallCrawl = solveTraversal({
    floor,
    mover: { ...poppen, position: crawl.from },
    others: [],
    destination: crawl.to,
    constraint: { viaLinkId: "pier-undercrawl", method: "crawl", routeIntent: "explicit" },
  })
  assert.equal(smallCrawl.ok, true)
  assert.equal(smallCrawl.squeezing, false, "Small Halfling fits under pier planks without squeezing")

  const medCrawl = solveTraversal({
    floor,
    mover: { ...lyra, position: crawl.from },
    others: [],
    destination: crawl.to,
    budget: 60,
    constraint: { viaLinkId: "pier-undercrawl", routeIntent: "explicit" },
  })
  assert.equal(medCrawl.ok, true)
  assert.equal(medCrawl.squeezing, true, "Medium creature must squeeze through Small pier crawlspace")
  assert.ok(medCrawl.cost > smallCrawl.cost, "squeezing costs extra movement")

  const largeCreature: TraversalMover = { id: "ogre", name: "Ogre", type: "npc", statBlock: "ogre", position: crawl.from }
  const largeCrawl = solveTraversal({
    floor,
    mover: largeCreature,
    others: [],
    destination: crawl.to,
    constraint: { viaLinkId: "pier-undercrawl", routeIntent: "explicit" },
  })
  assert.equal(largeCrawl.ok, false)
  assert.match(largeCrawl.reason ?? "", /too large|fit/i)
})

test("9. Enemies threatening route: Opportunity Attacks flagged when leaving reach, suppressed by Disengage", () => {
  const { floor, lyra, reinhard, silas } = loadBattleOnTheBoat()
  // Place Reinhard directly in melee reach (4 ft) of Lyra inside the cabin; Lyra climbs out a bow window.
  const closeReinhard: TraversalCreature = { ...reinhard, position: { x: lyra.position!.x + 3.5, y: lyra.position!.y } }
  const openRes = solveTraversal({
    floor,
    mover: lyra,
    others: [closeReinhard, silas],
    destination: { x: feetOf(3.158), y: feetOf(2.549) },
    constraint: { viaKind: "window", method: "climb", routeIntent: "explicit" },
    fight: true,
  })
  assert.equal(openRes.ok, true)
  assert.ok(openRes.opportunityAttackers.some((t) => t.id === closeReinhard.id), "leaving Reinhard's melee reach triggers OA warning")

  const disengaged = solveTraversal({
    floor,
    mover: lyra,
    others: [closeReinhard, silas],
    destination: { x: feetOf(3.158), y: feetOf(2.549) },
    constraint: { viaKind: "window", method: "climb", routeIntent: "explicit" },
    fight: true,
    disengaged: true,
  })
  assert.equal(disengaged.opportunityAttackers.length, 0, "Disengage suppresses Opportunity Attacks along the window exit")
})

test("10. NPCs use the same traversal solver to climb through open cabin windows", () => {
  const { floor, lyra, reinhard, silas } = loadBattleOnTheBoat()
  const npcMover: TraversalMover = { ...reinhard, position: { x: feetOf(4.6), y: feetOf(4.4) } }
  const npcClimb = solveTraversal({
    floor,
    mover: npcMover,
    others: [lyra, silas],
    destination: lyra.position!,
    stopShort: 5,
    constraint: { viaKind: "window", method: "climb", routeIntent: "explicit" },
  })
  assert.equal(npcClimb.ok, true)
  assert.ok(npcClimb.usedLinkIds.some((id) => id.includes("window")))
})

test("11. Grappled hero cannot move through window while Grappled (Speed 0), but can climb through immediately once freed", () => {
  const { floor, lyra, reinhard, silas } = loadBattleOnTheBoat()
  const grappledLyra: TraversalMover = { ...lyra, conditions: [{ id: "grappled", source: reinhard.id }] }
  const stuck = solveTraversal({
    floor,
    mover: grappledLyra,
    others: [reinhard, silas],
    destination: { x: feetOf(3.158), y: feetOf(2.549) },
    constraint: { viaKind: "window", method: "climb", routeIntent: "explicit" },
  })
  assert.equal(stuck.ok, false)
  assert.match(stuck.reason ?? "", /cannot move|Speed 0/i)

  // Once Lyra escapes the grapple (conditions cleared), she can climb out the open window cleanly.
  const freed = solveTraversal({
    floor,
    mover: lyra,
    others: [reinhard, silas],
    destination: { x: feetOf(3.158), y: feetOf(2.549) },
    constraint: { viaKind: "window", method: "climb", routeIntent: "explicit" },
  })
  assert.equal(freed.ok, true)
  assert.ok(freed.usedLinkIds.some((id) => id.includes("window")))
})

test("12. Revising an impossible action leaves TurnSlot pending, appends a private advisory beat, and spends zero resources", async () => {
  const { enc, compiled } = loadCovertCargoEncounter("battle-on-the-boat")
  const { rawFloor, lyra, poppen, silas, reinhard } = loadBattleOnTheBoat()
  const poppenOnForedeck = { ...poppen, userId: "player-1", position: { x: feetOf(4.6), y: feetOf(4.4) }, initiative: 18, hitPoints: 9, healthPercent: 100 }
  const turn: TurnRecord = {
    _id: "turn-1",
    adventureId: "adv-1",
    encounterId: "battle-on-the-boat",
    order: 1,
    mode: "combat",
    characters: [
      poppenOnForedeck as TurnRecord["characters"][number],
      { ...lyra, userId: "player-2", initiative: 14, hitPoints: 8, healthPercent: 100 } as TurnRecord["characters"][number],
      { ...silas, initiative: 12, hitPoints: 18, healthPercent: 100 } as TurnRecord["characters"][number],
      { ...reinhard, initiative: 10, hitPoints: 22, healthPercent: 100 } as TurnRecord["characters"][number],
    ],
    story: [{ kind: "narration", by: { step: "intro" }, text: "Silas bars the cabin door." }],
  }
  const adventure: AdventureRecord = {
    _id: "adv-1",
    ownerId: "player-1",
    settingId: "realm-of-myr",
    planId: "covert-cargo",
    status: "active",
    currentTurnId: "turn-1",
  }

  let patchedStory: TurnRecord["story"] = turn.story
  let updatedTurnCalled = false
  let setReplyCalled = false
  const store: Store = {
    getAdventure: async () => adventure,
    getTurn: async () => turn,
    getTurns: async () => [turn],
    getTurnByOrder: async () => null,
    getRecentTurns: async () => [turn],
    setCharacterReply: async () => {
      setReplyCalled = true
      return turn
    },
    updateTurn: async () => {
      updatedTurnCalled = true
      return turn
    },
    mergeTurn: async (args) => {
      const added = (args as { appendStory?: TurnRecord["story"]; story?: TurnRecord["story"] }).appendStory ?? (args as { story?: TurnRecord["story"] }).story ?? []
      patchedStory = [...turn.story, ...added]
      turn.story = patchedStory
      return turn
    },
    applyTurnChanges: async () => turn,
    applyTransition: async () => turn,
    createNextTurn: async () => turn,
    finishAdventure: async () => {},
    advanceClock: async () => {},
  } as unknown as Store

  // Stub LLM returns a valid reply beat when asked to narrate, and an explicit cabin-door move when classifying rolls.
  const llm: Llm = {
    generateText: async () => ({ text: "" }),
    async generateObject({ schema, prompt }) {
      if (prompt.includes("check") || prompt.includes("moveVia")) {
        return {
          object: schema.parse({
            check: "none",
            moveTo: reinhard.id,
            moveVia: "door-1",
            routeIntent: "explicit",
            fight: true,
          }) as ReturnType<typeof schema.parse>,
        }
      }
      return {
        object: schema.parse({
          beats: [{ kind: "action", actor: "poppen", text: "Poppen darts toward the cabin door." }],
        }) as ReturnType<typeof schema.parse>,
      }
    },
  }

  const content = {
    isWikiAdventure: () => true,
    loadWikiRuntime: async () => ({ manifest: compiled.manifest, artifacts: compiled }),
    loadPlan: async () => null,
    loadLegacyPlan: async () => null,
    floor: async () => rawFloor,
    spatialContext: async (_s: string, _p: string, _e: string, staging: string) => staging,
  }

  const replyResult = await createAdventure({
    store,
    llm,
    content,
    identity: async () => "player-1",
  } as unknown as Parameters<typeof createAdventure>[0]).processTurnReply(
    {
      turnId: "turn-1",
      characterId: "poppen",
      narrativeAction: "Poppen tries to run straight through the cabin door to stab Reinhard.",
      originalPlayerInput: "I run straight through the cabin door to stab Reinhard.",
      story: [],
    }
  )

  assert.equal(setReplyCalled, false, "rejected pre-attempt action must NOT lock the hero's TurnSlot")
  assert.equal(updatedTurnCalled, false, "rejected pre-attempt action must NOT overwrite character movement or Action")
  assert.equal(turn.characters[0].hasReplied, undefined)
  assert.equal(turn.characters[0].movementUsed, undefined)
  assert.ok(replyResult && "revised" in replyResult && replyResult.revised, "must return structured revised guidance")
  const adviceBeat = patchedStory.find((b) => b.kind === "feature" && b.private === true)
  assert.ok(adviceBeat && adviceBeat.kind === "feature", "must append a private advisory FeatureBeat explaining why")
  assert.match(adviceBeat.text, /Silas|barring|shove/i)
  void enc
})

test("13. Hidden info protection: unseen hidden enemies and secret links never leak in previews, floorplan views, or askGM", async () => {
  const { floor, lyra, silas, reinhard, poppen } = loadBattleOnTheBoat()
  const hiddenThalbern: TraversalCreature = {
    id: "thalbern",
    name: "SECRET Hidden Thalbern",
    type: "npc",
    role: "enemy",
    position: { x: feetOf(3.2), y: feetOf(2.5) },
    conditions: [{ id: "invisible" }],
  }
  const floorWithSecret = {
    ...floor,
    links: [
      ...(floor.links ?? []),
      {
        id: "smuggler-bilge-hatch",
        label: "SECRET Smuggler Bilge Hatch",
        kind: "secret" as const,
        from: { x: feetOf(4.8), y: feetOf(0.5) },
        to: { x: feetOf(4.8), y: feetOf(-2.0) },
        methods: ["crawl" as const],
        cost: { kind: "crawl" as const },
        state: "hidden" as const,
      },
    ],
  }
  assert.equal(isLinkVisibleToPlayer(floorWithSecret.links.at(-1)!), false)
  const summary = tacticalMovementSummary({
    floor: floorWithSecret,
    mover: lyra,
    characters: [lyra, poppen, silas, reinhard, hiddenThalbern],
    fight: true,
    respectVisibility: true,
  })
  assert.doesNotMatch(summary, /SECRET/)
  assert.doesNotMatch(summary, /Bilge Hatch/)

  const turn = {
    _id: "t1",
    adventureId: "a1",
    encounterId: "battle-on-the-boat",
    order: 1,
    mode: "combat",
    characters: [
      { ...lyra, userId: "u1", initiative: 25, hitPoints: 8, healthPercent: 100 },
      { ...silas, initiative: 12, hitPoints: 18, healthPercent: 100 },
      { ...hiddenThalbern, initiative: 10, hitPoints: 12, healthPercent: 100 },
    ],
    story: [],
  } as TurnRecord
  const quick = await askGM({ generateObject: assert.fail, generateText: assert.fail } as Llm, { status: "active", currentTurnId: "t1" }, turn, "lyra", { topic: "movement" }, "u1", undefined, {
    floor: floorWithSecret,
  })
  assert.doesNotMatch(quick, /SECRET/)
  assert.doesNotMatch(quick, /Bilge Hatch/)
})

test("14. Creative GM adjudication validates spells/items/geometry and persists dynamic traversal across JSON save/reload", () => {
  const { floor, lyra, silas, reinhard } = loadBattleOnTheBoat()
  const lyraOnBank: TraversalMover = { ...lyra, position: { x: feetOf(-0.6), y: feetOf(0.5) } }

  // (a) Lyra casts Ray of Frost to freeze a strip of river water -> persists as an ice SurfaceRegion.
  const freeze = validateCreativeTraversal({
    proposal: {
      kind: "water-edge",
      label: "Frozen Mordava Ice Crossing",
      method: "walk",
      toPlaceOrActor: "foredeck",
      usesSpell: "ray-of-frost",
      modifiesEnvironment: "freeze-water",
      checkSkill: "none",
      costKind: "difficult",
    },
    floor,
    mover: lyraOnBank,
    characters: [lyraOnBank, silas, reinhard],
    encounterId: "battle-on-the-boat",
    fight: true,
  })
  assert.equal(freeze.ok, true, freeze.reason)
  assert.ok(freeze.surface, "freeze-water must produce a persistent ice SurfaceRegion")

  // (b) Stacking pier crates to create an improvised boarding plank/bridge -> persists as a WorldObject (`kind: "traversal"`).
  const bridge = validateCreativeTraversal({
    proposal: {
      kind: "improvised",
      label: "Boarding Plank Across the Water Gap",
      method: "walk",
      toPlaceOrActor: "foredeck",
      modifiesEnvironment: "create-link",
      checkSkill: "none",
      costKind: "difficult",
    },
    floor,
    mover: lyraOnBank,
    characters: [lyraOnBank, silas, reinhard],
    encounterId: "battle-on-the-boat",
    fight: true,
  })
  assert.equal(bridge.ok, true, bridge.reason)
  assert.ok(bridge.worldObject, "create-link must produce a persistent WorldObject")

  // Persist into worldObjects + hazards.surfaces and round-trip through JSON save/reload.
  const worldObjects = upsertWorldObject(emptyWorldObjects(), bridge.worldObject!)
  const reloadedWorldObjects = JSON.parse(JSON.stringify(worldObjects))
  const reloadedHazards = JSON.parse(JSON.stringify({ locks: {}, traps: {}, secrets: {}, stolen: [], surfaces: [freeze.surface!] }))

  const nextTurnFloor = effectiveFloor(floor, {
    encounterId: "battle-on-the-boat",
    worldObjects: reloadedWorldObjects,
    hazards: reloadedHazards,
  })
  const createdId = bridge.worldObject!.traversal!.id
  const createdLink = (nextTurnFloor.links ?? []).find((l) => l.id === createdId)
  assert.ok(createdLink, "persisted improvised bridge must survive save/reload")

  // Subsequent movement and FloorPlan movementPreview can cross the persisted improvised bridge!
  const cross = solveTraversal({
    floor: nextTurnFloor,
    mover: lyraOnBank,
    others: [silas, reinhard],
    destination: createdLink.to,
    budget: 60,
    constraint: { viaLinkId: createdId, routeIntent: "explicit", allowDash: true },
  })
  assert.equal(cross.ok, true, cross.reason)
  assert.ok(cross.usedLinkIds.includes(createdId))

  const uiPreview = movementPreview(nextTurnFloor, lyraOnBank, createdLink.to, 60, [silas, reinhard], {
    hazards: reloadedHazards,
    encounterId: "battle-on-the-boat",
  })
  assert.ok(uiPreview && uiPreview.path.length >= 2)

  // Anti-cheat check: GM cannot grant unowned gear (e.g., grappling-hook Lyra doesn't carry).
  const unownedGear = validateCreativeTraversal({
    proposal: {
      kind: "rope",
      label: "Grappling Hook Line",
      method: "climb",
      toPlaceOrActor: "foredeck",
      usesItem: "grappling-hook",
      modifiesEnvironment: "create-link",
      checkSkill: "none",
    },
    floor,
    mover: lyraOnBank,
    characters: [lyraOnBank, silas, reinhard],
    encounterId: "battle-on-the-boat",
    fight: true,
  })
  assert.equal(unownedGear.ok, false, "engine must reject creative proposals requiring gear the hero does not carry")
  assert.equal(unownedGear.revise, true)
  void inSolid
})

test("Reinhard shoves Lyra straight out of an open cabin window into the river in one action", () => {
  const { floor, rawFloor, lyra, reinhard } = loadBattleOnTheBoat()
  const shove = (on: typeof floor, face: number) =>
    resolveHold({
      characters: [reinhard, lyra] as never[],
      actorId: reinhard.id!,
      feature: { id: "unarmed-shove-push", targets: [lyra.id!] },
      d20: () => face,
      roll: () => 1,
      floor: on,
    })
  const out = shove(floor, 2)
  assert.match(out.facts[0], /FAILS .* and is pushed out through Port Cabin Window \d, over the low rail and into the river\.$/)
  assert.ok(out.facts.length > 1, "the plunge into the water is told")
  const landed = (out.characters as { id: string; position: { x: number; y: number } }[]).find((c) => c.id === lyra.id)!.position
  assert.ok(landed.x < feetOf(2.773), "she comes down outside the hull")
  assert.equal(inWater(floor.water, landed), true, "she comes down inside the river water")
  assert.ok(out.facts.some((f) => /in the river.*swimming to the bank or climbing back aboard/i.test(f)), "the river recovery rule is told plainly")
  // A save keeps her inside, and a scene that does not mark its windows stops the shove at the sill.
  assert.match(shove(floor, 18).facts[0], /SUCCEEDS .* and is not pushed\.$/)
  assert.doesNotMatch(shove(rawFloor, 2).facts[0], /pushed out/)
})

test("Battle on the Boat river rule: casting or attacking from the water is revised, swimming out clears it, and SRD scenes without waterRecovery allow casting", async () => {
  const { createRollRequirementService } = await import("../../src/services/roll-requirement-service")
  const { enc, floor, rawFloor, lyra, poppen, reinhard, silas } = loadBattleOnTheBoat()
  assert.equal(enc.waterRecovery, true)

  // Shove Lyra out into the river so we test from the real shove landing position.
  const shoved = resolveHold({
    characters: [reinhard, lyra] as never[],
    actorId: reinhard.id!,
    feature: { id: "unarmed-shove-push", targets: [lyra.id!] },
    d20: () => 2,
    roll: () => 1,
    floor,
  })
  const wetLyra = (shoved.characters as (typeof lyra)[]).find((c) => c.id === lyra.id)!
  const wetPoppen = { ...poppen, position: wetLyra.position }
  assert.equal(inWater(floor.water, wetLyra.position), true)

  const stubPorts = (pick: Record<string, unknown>) =>
    ({
      llm: {
        generateText: async () => ({ text: "" }),
        async generateObject({ schema }: { schema: { parse: (v: unknown) => unknown } }) {
          return { object: schema.parse(pick) }
        },
      },
    }) as never

  // 1. Lyra tries to cast Ray of Frost from the river -> refused with revise: true and clear alternatives.
  const lyraCast = await createRollRequirementService(stubPorts({ check: "cast", spell: "ray-of-frost", targets: [reinhard.id!], fight: true })).readAction(
    "Lyra casts Ray of Frost at Reinhard.",
    wetLyra as never,
    { encounterId: "battle-on-the-boat", encounter: enc, floor: rawFloor, present: [wetLyra, reinhard, silas] as never[], encounterMode: "combat" }
  )
  assert.equal(lyraCast.roll, null)
  assert.equal(lyraCast.cast, undefined)
  assert.equal(lyraCast.ruling?.name, "In The River")
  assert.equal(lyraCast.ruling?.revise, true)
  assert.match(lyraCast.ruling?.text ?? "", /in the river.*swimming to the bank or climbing back aboard/i)
  assert.equal(lyraCast.ruling?.alternatives?.length, 2)

  // 2. Poppen tries to stab from the river -> refused by the same rule.
  const poppenAttack = await createRollRequirementService(stubPorts({ check: "attack", weapon: "dagger", target: reinhard.id!, fight: true })).readAction(
    "Poppen stabs Reinhard with his dagger.",
    wetPoppen as never,
    { encounterId: "battle-on-the-boat", encounter: enc, floor: rawFloor, present: [wetPoppen, reinhard, silas] as never[], encounterMode: "combat" }
  )
  assert.equal(poppenAttack.roll, null)
  assert.equal(poppenAttack.ruling?.name, "In The River")
  assert.equal(poppenAttack.ruling?.revise, true)

  // 3. Lyra swims to the bank -> moves onto dry land; on her next turn she casts normally.
  const lyraSwim = await createRollRequirementService(stubPorts({ check: "none", moveTo: "windows", moveMethod: "swim", fight: true })).readAction(
    "Lyra swims to the river bank.",
    wetLyra as never,
    { encounterId: "battle-on-the-boat", encounter: enc, floor: rawFloor, present: [wetLyra, reinhard, silas] as never[], encounterMode: "combat" }
  )
  assert.equal(lyraSwim.ruling, undefined)
  assert.ok(lyraSwim.move, "swimming to the bank moves Lyra")
  assert.equal(inWater(floor.water, lyraSwim.move.at), false, "Lyra reaches dry land on the bank")

  // Climbing back aboard, however it is read, gets her over the rail and is never refused.
  const aboard = [
    { moveTo: "crate", moveVia: "port-window-4", moveMethod: "climb" },
    { moveTo: "crate", moveVia: "port-window-4", moveMethod: "swim" },
    { moveTo: "crate", moveMethod: "climb" },
    { moveTo: "saloon", moveMethod: "swim" },
    { moveTo: "foredeck", moveMethod: "climb" },
  ]
  for (const way of aboard) {
    const climbed = await createRollRequirementService(stubPorts({ check: "none", fight: true, routeIntent: "explicit", ...way })).readAction(
      "Lyra climbs back aboard the tug.",
      wetLyra as never,
      { encounterId: "battle-on-the-boat", encounter: enc, floor: rawFloor, present: [wetLyra, reinhard, silas] as never[], encounterMode: "combat" }
    )
    assert.equal(climbed.ruling, undefined, `${JSON.stringify(way)}: ${climbed.ruling?.text}`)
    assert.ok(climbed.move && !inWater(rawFloor.water, climbed.move.at) && climbed.move.at.x > 8.3, `${JSON.stringify(way)}: ${JSON.stringify(climbed.move?.at)}`)
  }

  // Said to be a swim or not, the bank is as near: every model names the stroke, and that alone once cost a Dash.
  for (const stroke of [{}, { moveMethod: "swim" }, { moveMethod: "swim", routeIntent: "explicit" }]) {
    const banked = await createRollRequirementService(stubPorts({ check: "none", moveTo: "bank", fight: true, ...stroke })).readAction(
      "Lyra kicks for the bank and drags herself out.",
      wetLyra as never,
      { encounterId: "battle-on-the-boat", encounter: enc, floor: rawFloor, present: [wetLyra, reinhard, silas] as never[], encounterMode: "combat" }
    )
    assert.equal(banked.ruling, undefined, JSON.stringify(stroke))
    assert.ok(banked.move && !inWater(floor.water, banked.move.at), "Lyra is out of the water")
  }

  const dryLyra = { ...wetLyra, position: lyraSwim.move.at }
  const nextTurnCast = await createRollRequirementService(stubPorts({ check: "cast", spell: "ray-of-frost", targets: [reinhard.id!], fight: true })).readAction(
    "Lyra casts Ray of Frost at Reinhard.",
    dryLyra as never,
    { encounterId: "battle-on-the-boat", encounter: enc, floor: rawFloor, present: [dryLyra, reinhard, silas] as never[], encounterMode: "combat" }
  )
  assert.equal(nextTurnCast.ruling, undefined)
  assert.ok(nextTurnCast.roll && "cast" in nextTurnCast.roll, "after reaching the bank, Lyra casts normally")

  // 4. SRD 5.2.1 default: an encounter without waterRecovery still allows casting from water.
  const srdEnc = { ...enc, waterRecovery: undefined }
  const srdCast = await createRollRequirementService(stubPorts({ check: "cast", spell: "ray-of-frost", targets: [reinhard.id!], fight: true })).readAction(
    "Lyra casts Ray of Frost at Reinhard.",
    wetLyra as never,
    { encounterId: "battle-on-the-boat", encounter: srdEnc, floor: rawFloor, present: [wetLyra, reinhard, silas] as never[], encounterMode: "combat" }
  )
  assert.equal(srdCast.ruling, undefined)
  assert.ok(srdCast.roll && "cast" in srdCast.roll, "SRD 5.2.1 does not bar casting in water when waterRecovery is not set")
})

test("a reply may name a window as where a leap lands, as the prompt tells it to", async () => {
  const { createRollRequirementService } = await import("../../src/services/roll-requirement-service")
  const { enc, rawFloor, floor, poppen: aboard, reinhard, silas } = loadBattleOnTheBoat()
  const poppen = { ...aboard, position: { x: -2, y: -2 } }
  const window = floor.links!.find((link) => link.id === "port-window-4")!
  assert.ok(window)
  const pick = { check: "none", moveTo: window.id, jumpKind: "long", jumpRunning: false, fight: true }
  const llm = { generateText: async () => ({ text: "" }), generateObject: async ({ schema }: { schema: { parse: (v: unknown) => unknown } }) => ({ object: schema.parse(pick) }) }
  const read = await createRollRequirementService({ llm } as never).readAction("Poppen leaps in through the open window.", poppen as never, {
    encounterId: "battle-on-the-boat", encounter: enc, floor: rawFloor, present: [poppen, reinhard, silas] as never[], encounterMode: "combat",
  })
  assert.equal(read.ruling, undefined)
  assert.ok(read.move?.usedLinkIds?.includes(window.id), "through the window named")
})

test("a shove goes out of a window only away from the shover, near the sill, with water beyond", () => {
  const { floor, lyra } = loadBattleOnTheBoat()
  const from = (x: number, z: number) => ({ x: feetOf(x), y: feetOf(z) })
  // The shover on the window's side of her pushes her into the room.
  assert.equal(shovedOut(floor, lyra, from(3.8, 0.6)), undefined)
  // Too far from any sill.
  assert.equal(shovedOut(floor, { position: from(5.4, 0) }, from(6.6, 0)), undefined)
  // The bow windows open on the foredeck, not the water.
  assert.equal(shovedOut(floor, { position: from(5.7, 1.9) }, from(5.4, 0.7)), undefined)
  // Shut windows hold.
  assert.equal(shovedOut({ ...floor, links: floor.links?.map((l) => ({ ...l, state: "closed" as const })) }, lyra, from(6.2, -0.35)), undefined)
})
