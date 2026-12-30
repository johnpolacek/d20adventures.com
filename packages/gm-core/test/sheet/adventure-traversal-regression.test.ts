import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { parse as parseYaml } from "yaml"
import { hazardKey, lockDefSchema, propDefSchema, secretDefSchema } from "../../src/sheet/hazards-state"
import { floorFromMetres, type FloorPlanInMetres } from "../../src/sheet/placement"
import { FEET_PER_METRE } from "../../src/sheet/space"
import { effectiveFloor, isLinkVisibleToPlayer } from "../../src/sheet/traversal"
import { solveTraversal, type TraversalMover } from "../../src/sheet/traversal-solver"
import { encounterTraversalRuleSchema } from "../../src/sheet/traversal-types"

const feetOf = (m: number) => m * FEET_PER_METRE
const readJson = (rel: string) => JSON.parse(readFileSync(new URL(`../../../../${rel}`, import.meta.url), "utf8"))
const readText = (rel: string) => readFileSync(new URL(`../../../../${rel}`, import.meta.url), "utf8")

const heroBase = readJson("content/settings/realm-of-myr/adventures/the-midnight-summons/characters/thalbern.json")
const halflingBase = readJson("content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/1749307435667.json")

function parseEncounterFrontmatter(setting: string, adventure: string, encFile: string) {
  const raw = readText(`content/settings/${setting}/adventures/${adventure}/encounters/${encFile}`)
  const fmMatch = raw.match(/^---\n([\s\S]*?)\n---\n?/)
  assert.ok(fmMatch, `frontmatter present in ${encFile}`)
  const fm = parseYaml(fmMatch[1]) as Record<string, unknown>
  return {
    id: String(fm.id),
    ...(Array.isArray(fm.locks) ? { locks: fm.locks.map((x) => lockDefSchema.parse(x)) } : {}),
    ...(Array.isArray(fm.secrets) ? { secrets: fm.secrets.map((x) => secretDefSchema.parse(x)) } : {}),
    ...(Array.isArray(fm.props) ? { props: fm.props.map((x) => propDefSchema.parse(x)) } : {}),
    ...(Array.isArray(fm.traversal) ? { traversal: fm.traversal.map((x) => encounterTraversalRuleSchema.parse(x)) } : {}),
  }
}

test("Welcome to Kordavos — Watchhouse Cell: locked iron door blocks until unlocked; hidden drain grate reveals when secret found", () => {
  const enc = parseEncounterFrontmatter("realm-of-myr", "welcome-to-kordavos", "kordavos-watchhouse-cell.md")
  const setPlan = readJson("packages/stage/src/plans/sets/realm-of-myr-kordavos-watchhouse-cell.json")
  const encPlan = readJson("packages/stage/src/plans/encounters/kordavos-watchhouse-cell.json")
  const raw = floorFromMetres({ ...setPlan, ...encPlan } as FloorPlanInMetres)

  const lockedFloor = effectiveFloor(raw, {
    encounterId: "kordavos-watchhouse-cell",
    encounter: enc,
    hazards: {
      locks: { [hazardKey("kordavos-watchhouse-cell", "cell-door-lock")]: "locked" },
      traps: {},
      secrets: { [hazardKey("kordavos-watchhouse-cell", "loose-drain-grate")]: "hidden" },
      stolen: [],
    },
  })
  const prisoner: TraversalMover = { ...halflingBase, id: "poppen", type: "pc", position: { x: feetOf(-0.27), y: feetOf(1.5) } }
  const outSpot = { x: feetOf(-0.27), y: feetOf(-1.6) }

  // Locked door refuses crossing cleanly
  const blockedDoor = solveTraversal({
    floor: lockedFloor,
    mover: prisoner,
    others: [],
    destination: outSpot,
    constraint: { viaLinkId: "iron-cell-door", routeIntent: "explicit" },
  })
  assert.equal(blockedDoor.ok, false)
  assert.match(blockedDoor.reason ?? "", /locked/i)

  // Hidden drain grate is invisible to players until discovered
  const grateBefore = (lockedFloor.links ?? []).find((l) => l.id === "sewer-drain-grate")!
  assert.equal(isLinkVisibleToPlayer(grateBefore), false)

  // Unlocking cell-door-lock opens the iron door, and finding loose-drain-grate reveals the Small crawlspace!
  const unlockedFloor = effectiveFloor(raw, {
    encounterId: "kordavos-watchhouse-cell",
    encounter: enc,
    hazards: {
      locks: { [hazardKey("kordavos-watchhouse-cell", "cell-door-lock")]: "unlocked" },
      traps: {},
      secrets: { [hazardKey("kordavos-watchhouse-cell", "loose-drain-grate")]: "found" },
      stolen: [],
    },
  })
  const openDoor = solveTraversal({
    floor: unlockedFloor,
    mover: prisoner,
    others: [],
    destination: outSpot,
    constraint: { viaLinkId: "iron-cell-door", routeIntent: "explicit" },
  })
  assert.equal(openDoor.ok, true)

  const grateAfter = (unlockedFloor.links ?? []).find((l) => l.id === "sewer-drain-grate")!
  assert.equal(isLinkVisibleToPlayer(grateAfter), true)
  const smallCrawl = solveTraversal({
    floor: unlockedFloor,
    mover: { ...prisoner, position: grateAfter.from },
    others: [],
    destination: grateAfter.to,
    constraint: { viaLinkId: "sewer-drain-grate", routeIntent: "explicit" },
  })
  assert.equal(smallCrawl.ok, true)
  assert.equal(smallCrawl.squeezing, false)
})

test("Welcome to Kordavos — The Chase (Blackthorn Grounds): party starts raised at 5.4m and descends safely by balcony rope", () => {
  const setPlan = readJson("packages/stage/src/plans/sets/realm-of-myr-blackthorn-grounds.json")
  const encPlan = readJson("packages/stage/src/plans/encounters/the-chase.json")
  const floor = floorFromMetres({ ...setPlan, ...encPlan } as FloorPlanInMetres)

  // Every party slot carries the 5.4m balcony elevation (~17.7 ft).
  for (const slot of floor.party) {
    assert.ok((slot.at.z ?? 0) > 17, `party slot ${slot.id} must start on the 5.4m balcony`)
  }
  const heroOnBalcony: TraversalMover = { ...heroBase, id: "hero", type: "pc", position: floor.party[0].at }
  const gardenSpot = { x: feetOf(16.4), y: feetOf(-13.6), z: 0 }

  // Descending via balcony-rope incurs 0 falling damage; needs Dash for 30ft hero without Climb Speed (17.7 ft vertical at 2x).
  const ropeClimb = solveTraversal({
    floor,
    mover: heroOnBalcony,
    others: [],
    destination: gardenSpot,
    budget: 60,
    constraint: { viaLinkId: "balcony-rope", method: "climb", routeIntent: "explicit", allowDash: true },
  })
  assert.equal(ropeClimb.ok, true)
  assert.equal(ropeClimb.fellFeet, 0)
  assert.equal(ropeClimb.endpoint.z ?? 0, 0)
  assert.ok(ropeClimb.usedLinkIds.includes("balcony-rope"))

  // Jumping/dropping off the balcony records ~18 ft fall!
  const drop = solveTraversal({
    floor,
    mover: heroOnBalcony,
    others: [],
    destination: gardenSpot,
    constraint: { viaLinkId: "balcony-drop", method: "drop", routeIntent: "explicit" },
  })
  assert.equal(drop.ok, true)
  assert.ok(drop.fellFeet >= 15, `balcony drop from 5.4m should record >= 15 ft fall (got ${drop.fellFeet})`)
})

test("Welcome to Kordavos — Docks Wrecked: climbing crates to Warehouse 14 roof requires Athletics DC 10 unless mover has Climb Speed", () => {
  const setPlan = readJson("packages/stage/src/plans/sets/realm-of-myr-kordavos-docks-wrecked.json")
  const encPlan = readJson("packages/stage/src/plans/encounters/the-beast-escapes.json")
  const floor = floorFromMetres({ ...setPlan, ...encPlan } as FloorPlanInMetres)
  const crateLink = (floor.links ?? []).find((l) => l.id === "warehouse-crate-climb")!
  assert.ok(crateLink)

  const normalHero: TraversalMover = { ...heroBase, id: "hero", type: "pc", position: crateLink.from }
  const climb = solveTraversal({
    floor,
    mover: normalHero,
    others: [],
    destination: crateLink.to,
    budget: 60,
    constraint: { viaLinkId: "warehouse-crate-climb", routeIntent: "explicit", allowDash: true },
  })
  assert.equal(climb.ok, true)
  assert.equal(climb.checksRequired.length, 1)
  assert.equal(climb.checksRequired[0].check.skill, "athletics")
  assert.equal(climb.checksRequired[0].check.dc, 10)

  const spider: TraversalMover = { id: "spider", name: "Giant Wolf Spider", type: "npc", statBlock: "giant-wolf-spider", position: crateLink.from }
  const spiderClimb = solveTraversal({
    floor,
    mover: spider,
    others: [],
    destination: crateLink.to,
    budget: 40,
    constraint: { viaLinkId: "warehouse-crate-climb", routeIntent: "explicit" },
  })
  assert.equal(spiderClimb.ok, true)
  assert.equal(spiderClimb.checksRequired.length, 0, "Climb Speed bypasses onlyWhen: no-climb-speed Athletics check")
})

test("Welcome to Kordavos — Wine Cellar & Thaddeus Study: secret passages stay hidden until discovered and unlocked", () => {
  const cellarEncDef = parseEncounterFrontmatter("realm-of-myr", "welcome-to-kordavos", "the-wine-cellar.md")
  const cellarSet = readJson("packages/stage/src/plans/sets/realm-of-myr-blackthorn-wine-cellar.json")
  const cellarEnc = readJson("packages/stage/src/plans/encounters/the-wine-cellar.json")
  const cellarRaw = floorFromMetres({ ...cellarSet, ...cellarEnc } as FloorPlanInMetres)

  const cellarHidden = effectiveFloor(cellarRaw, {
    encounterId: "the-wine-cellar",
    encounter: cellarEncDef,
    hazards: {
      locks: { [hazardKey("the-wine-cellar", "vault-lock")]: "locked" },
      traps: {},
      secrets: { [hazardKey("the-wine-cellar", "hidden-alcove-latch")]: "hidden" },
      stolen: [],
    },
  })
  assert.equal(isLinkVisibleToPlayer((cellarHidden.links ?? []).find((l) => l.id === "sliding-wine-rack")!), false)

  const cellarOpen = effectiveFloor(cellarRaw, {
    encounterId: "the-wine-cellar",
    encounter: cellarEncDef,
    hazards: {
      locks: { [hazardKey("the-wine-cellar", "vault-lock")]: "unlocked" },
      traps: {},
      secrets: { [hazardKey("the-wine-cellar", "hidden-alcove-latch")]: "found" },
      props: { [hazardKey("the-wine-cellar", "drakovan-vault-door")]: { open: true } },
      stolen: [],
    },
  })
  const rack = (cellarOpen.links ?? []).find((l) => l.id === "sliding-wine-rack")!
  assert.equal(isLinkVisibleToPlayer(rack), true)
  assert.equal(rack.state, "open")
})

test("Rules Lab (v2 adventure-local plans) preserves multi-level Parapet Ridge geometry and Courtyard crate armorClass/hitPoints", () => {
  const parapetSet = readJson("content/settings/rules-lab/adventures/tactical-sandbox/stage/plans/sets/rules-lab-parapet-ridge.json")
  const parapetEnc = readJson("content/settings/rules-lab/adventures/tactical-sandbox/stage/plans/encounters/parapet-ridge.json")
  const parapetFloor = floorFromMetres({ ...parapetSet, ...parapetEnc } as FloorPlanInMetres)
  assert.ok((parapetFloor.levels?.length ?? 0) >= 1)
  assert.ok((parapetFloor.connectors?.length ?? 0) >= 1)
  // The parapet is a place up on its wall, not the ground beneath it: 20 feet to the stair, 20 up it, and along the top.
  const parapet = parapetFloor.places.find((p) => p.id === "upper-parapet")!.at
  const climb = solveTraversal({
    floor: parapetFloor,
    mover: { ...heroBase, id: "nyx", type: "pc", position: { x: feetOf(-2.5), y: feetOf(2.4) } } as TraversalMover,
    others: [],
    destination: parapet,
    constraint: { viaLinkId: "west-stone-stair", routeIntent: "explicit", allowDash: true },
  })
  assert.equal(Math.round(parapet.z ?? 0), 20)
  assert.match(climb.reason ?? "", /requires 6\d ft/)

  const courtyard = parseEncounterFrontmatter("rules-lab", "tactical-sandbox", "courtyard-hub.md")
  const crate = courtyard.props?.find((p) => p.id === "iron-supply-crate")
  assert.ok(crate)
  assert.equal(crate.armorClass, 19)
  assert.equal(crate.hitPoints, 40)
})
