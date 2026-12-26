import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { attackModesFromActions, checkModesFromActions } from "../../src/sheet/actions"
import { bonusActionsOf, bonusRuleFor, useBonusAction } from "../../src/sheet/features"
import { movementPreview, reachableArea } from "../../src/sheet/floor-move"
import { takeMove } from "../../src/sheet/moves"
import type { EncounterFloor } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { type Floor, remainingSpeedFor, speedsOf } from "../../src/sheet/space"
import { effectiveFloor, linkSizeFit, normalizeFloorLinks, visibleTraversalLinks } from "../../src/sheet/traversal"
import { solveTraversal, type TraversalCreature, type TraversalMover } from "../../src/sheet/traversal-solver"
import type { TraversalLink } from "../../src/sheet/traversal-types"
import type { WorldObjectsState } from "../../src/sheet/world-objects"

const thalbernSheet = (
  JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/the-midnight-summons/characters/thalbern.json", import.meta.url), "utf8")) as {
    sheet: Sheet
  }
).sheet

const poppenSheet = (
  JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/covert-cargo/characters/1749307435667.json", import.meta.url), "utf8")) as {
    sheet: Sheet
  }
).sheet

const hero = (x: number, y: number, extra: Partial<TraversalMover> = {}): TraversalMover => ({
  id: "thalbern",
  name: "Thalbern",
  type: "pc",
  sheet: thalbernSheet,
  hitPoints: 12,
  position: { x, y },
  ...extra,
})

const halfling = (x: number, y: number, extra: Partial<TraversalMover> = {}): TraversalMover => ({
  id: "poppen",
  name: "Poppen",
  type: "pc",
  sheet: poppenSheet,
  hitPoints: 9,
  position: { x, y },
  ...extra,
})

const cabinWithWindowAndDoor = (): EncounterFloor => ({
  // Vertical cabin wall along x = 10 from y = -15 to y = 15, split around window at y = 0 and door at y = 12.
  solids: [
    { kind: "rect", x: 10, y: -9, halfWidth: 0.4, halfDepth: 7, turn: 0 }, // y in [-16, -2]
    { kind: "rect", x: 10, y: 0, halfWidth: 0.4, halfDepth: 2, turn: 0, top: 3.5 }, // open window sill at y in [-2, 2]
    { kind: "rect", x: 10, y: 6, halfWidth: 0.4, halfDepth: 4, turn: 0 }, // y in [2, 10]
    { kind: "rect", x: 10, y: 17, halfWidth: 0.4, halfDepth: 3, turn: 0 }, // y in [14, 20]
  ],
  doors: [[{ x: 8.5, y: 12 }, { x: 11.5, y: 12 }]],
  links: [
    {
      id: "cabin-door",
      label: "main cabin door",
      kind: "door",
      from: { x: 8.5, y: 12 },
      to: { x: 11.5, y: 12 },
      bidirectional: true,
      width: 3,
      methods: ["walk", "open"],
      cost: { kind: "distance" },
      state: "open",
      guardBlockable: true,
      animation: "door",
    },
    {
      id: "port-window-1",
      label: "open port cabin window",
      kind: "window",
      from: { x: 8.5, y: 0 },
      to: { x: 11.5, y: 0 },
      bidirectional: true,
      height: 3.5,
      width: 2.4,
      maxSize: "Medium",
      methods: ["climb", "vault", "squeeze"],
      cost: { kind: "all-movement" },
      state: "open",
      cover: "half",
      animation: "climb",
    },
  ],
  places: [
    { id: "side-deck", label: "the port side deck", at: { x: 7.5, y: 0 } },
    { id: "saloon", label: "the main cabin", at: { x: 14, y: 0 } },
  ],
  cast: [],
  party: [],
  spare: [],
})

test("explicit window route uses all movement without a check and never silently substitutes the door", () => {
  const floor = cabinWithWindowAndDoor()
  const silas: TraversalCreature = {
    id: "silas",
    name: "Silas",
    type: "npc",
    statBlock: "thug",
    hitPoints: 32,
    position: { x: 15, y: 0 },
  }

  // Hero standing near window at (7.5, 0) asks to climb through the window toward Silas at (15, 0).
  const res = solveTraversal({
    floor,
    mover: hero(7.5, 0),
    others: [silas],
    destination: silas.position!,
    stopShort: 5,
    targetId: silas.id,
    budget: 30,
    constraint: { viaKind: "window", method: "climb", routeIntent: "explicit" },
  })
  assert.equal(res.ok, true)
  assert.equal(res.reachable, true)
  assert.deepEqual(res.usedLinkIds, ["port-window-1"])
  assert.equal(res.usedAllMovement, true)
  assert.equal(res.cost, 30)
  assert.equal(res.remainingAfter, 0)
  assert.equal(res.checksRequired.length, 0)
  assert.equal(res.linkActionCost, "none") // Action remains available for attack!
  assert.ok(res.segments.some((s) => s.linkId === "port-window-1" && s.method === "climb"))

  // Hero approaching from 20 ft away (x = -11.5, y = 0): reaches the window (20 ft) but crossing requires Dash!
  const distant = solveTraversal({
    floor,
    mover: hero(-11.5, 0),
    others: [silas],
    destination: silas.position!,
    stopShort: 5,
    targetId: silas.id,
    budget: 30,
    constraint: { viaKind: "window", method: "climb", routeIntent: "explicit" },
  })
  assert.equal(distant.ok, false)
  assert.equal(distant.reachable, false)
  assert.equal(distant.needsDash, true)
  assert.equal(distant.reachesEntry, true)
  assert.ok(distant.reason?.includes("Dash"))
  // Explicit route is NOT silently replaced by takeMove!
  const refusedMove = takeMove({
    floor,
    mover: hero(-11.5, 0),
    others: [silas],
    ask: { to: "silas", constraint: { viaKind: "window", method: "climb", routeIntent: "explicit" } },
  })
  assert.equal(refusedMove, undefined)

  // With Dash allowed (60 ft budget), the distant hero gets through the window!
  const dashed = solveTraversal({
    floor,
    mover: hero(-11.5, 0),
    others: [silas],
    destination: silas.position!,
    stopShort: 5,
    targetId: silas.id,
    budget: 30,
    constraint: { viaKind: "window", method: "climb", routeIntent: "explicit", allowDash: true },
  })
  assert.equal(dashed.ok, true)
  assert.deepEqual(dashed.usedLinkIds, ["port-window-1"])
})

test("closed/locked window rejects explicit window traversal without detouring and suggests alternatives", () => {
  const base = cabinWithWindowAndDoor()
  const closedFloor = effectiveFloor(base, {
    encounter: {
      traversal: [{ linkId: "port-window-1", state: "closed" }],
    },
  })
  const res = solveTraversal({
    floor: closedFloor,
    mover: hero(7.5, 0),
    others: [],
    destination: { x: 14, y: 0 },
    budget: 30,
    constraint: { viaKind: "window", method: "climb", routeIntent: "explicit" },
  })
  assert.equal(res.ok, false)
  assert.equal(res.blocked, true)
  assert.match(res.reason ?? "", /closed/i)
  assert.ok(res.alternatives.some((a) => a.viaLinkId === "cabin-door"))
})

test("guardBlockable doorway bars even Halfling Nimbleness until guard is shoved or downed", () => {
  const floor = cabinWithWindowAndDoor()
  const silasAtDoor: TraversalCreature = {
    id: "silas",
    name: "Silas",
    type: "npc",
    statBlock: "thug",
    hitPoints: 32,
    position: { x: 10, y: 12 }, // standing right in the doorway
  }

  // Halfling Poppen explicitly trying to walk through Silas's barred doorway is blocked!
  const barred = solveTraversal({
    floor,
    mover: halfling(7, 12),
    others: [silasAtDoor],
    destination: { x: 14, y: 12 },
    budget: 30,
    constraint: { viaLinkId: "cabin-door", routeIntent: "explicit" },
  })
  assert.equal(barred.ok, false)
  assert.equal(barred.blocked, true)
  assert.match(barred.reason ?? "", /barring/i)
  assert.ok(barred.alternatives.some((a) => a.viaLinkId === "port-window-1"))

  // Once Silas is shoved 5 ft aside (to y = 17), Poppen walks straight through the door!
  const silasShoved = { ...silasAtDoor, position: { x: 14, y: 17 } }
  const open = solveTraversal({
    floor,
    mover: halfling(7, 12),
    others: [silasShoved],
    destination: { x: 14, y: 12 },
    budget: 30,
    constraint: { viaLinkId: "cabin-door", routeIntent: "explicit" },
  })
  assert.equal(open.ok, true)
  assert.deepEqual(open.usedLinkIds, ["cabin-door"])
})

test("effectiveFloor projects locks, props, secrets, flags, and persistent worldObjects traversal links", () => {
  const base: Floor = {
    solids: [{ kind: "rect", x: 10, y: 0, halfWidth: 0.5, halfDepth: 20, turn: 0 }],
    doors: [[{ x: 8, y: 0 }, { x: 12, y: 0 }]],
    links: [
      {
        id: "cell-door",
        label: "iron cell door",
        kind: "door",
        from: { x: 8, y: 0 },
        to: { x: 12, y: 0 },
        methods: ["walk", "open"],
        cost: { kind: "distance" },
        state: "locked",
        lockId: "cell-lock",
      },
      {
        id: "drain-grate",
        label: "loose sewer drain grate",
        kind: "crawlspace",
        from: { x: 5, y: 5 },
        to: { x: 15, y: 5 },
        maxSize: "Small",
        methods: ["crawl", "squeeze"],
        cost: { kind: "crawl" },
        state: "hidden",
        secretId: "sewer-secret",
      },
    ],
  }

  // Initially: cell door is locked, drain grate is hidden (never shown to players!).
  const lockedFloor = effectiveFloor(base, {
    encounterId: "cell",
    hazards: { locks: {}, traps: {}, secrets: {}, stolen: [] },
  })
  assert.equal(visibleTraversalLinks(lockedFloor).some((l) => l.id === "drain-grate"), false)
  assert.equal(lockedFloor.links?.find((l) => l.id === "cell-door")?.state, "locked")

  // After unlocking cell-lock & finding sewer-secret: both become open and visible!
  const openedFloor = effectiveFloor(base, {
    encounterId: "cell",
    hazards: { locks: { "cell:cell-lock": "unlocked" }, traps: {}, secrets: { "cell:sewer-secret": "found" }, stolen: [] },
  })
  assert.equal(openedFloor.links?.find((l) => l.id === "cell-door")?.state, "open")
  assert.equal(openedFloor.links?.find((l) => l.id === "drain-grate")?.state, "open")
  assert.equal(visibleTraversalLinks(openedFloor).some((l) => l.id === "drain-grate"), true)

  // Dynamic GM-adjudicated improvised bridge in worldObjects survives turns & reloads!
  const improvisedLink: TraversalLink = {
    id: "improvised-plank",
    label: "fallen timber bridge",
    kind: "improvised",
    from: { x: 0, y: 10 },
    to: { x: 15, y: 10 },
    methods: ["walk"],
    cost: { kind: "difficult" },
    state: "open",
    source: "adjudicated",
  }
  const worldObjects: WorldObjectsState = {
    objects: [
      {
        id: "traversal:improvised-plank",
        encounterId: "cell",
        kind: "traversal",
        name: "Fallen Timber Bridge",
        traversal: improvisedLink,
      },
    ],
  }
  const withBridge = effectiveFloor(base, { encounterId: "cell", worldObjects })
  assert.ok(withBridge.links?.some((l) => l.id === "improvised-plank" && l.source === "adjudicated"))
})

test("SRD squeezing, crawling, size clearance, and squeezing combat penalties", () => {
  assert.equal(linkSizeFit("Small", "Small"), "fits")
  assert.equal(linkSizeFit("Medium", "Small"), "squeeze")
  assert.equal(linkSizeFit("Large", "Small"), "too-large")

  const crawlFloor: Floor = {
    solids: [{ kind: "rect", x: 10, y: 0, halfWidth: 0.5, halfDepth: 30, turn: 0 }],
    doors: [],
    links: [
      {
        id: "pier-joists",
        label: "space under the pier planks",
        kind: "crawlspace",
        from: { x: 8, y: 0 },
        to: { x: 13, y: 0 },
        maxSize: "Small",
        methods: ["crawl", "squeeze"],
        cost: { kind: "crawl" },
        state: "open",
      },
    ],
  }

  // Small Halfling fits without squeezing (5 ft crawl = 10 ft movement).
  const smallRes = solveTraversal({
    floor: crawlFloor,
    mover: halfling(8, 0),
    others: [],
    destination: { x: 13, y: 0 },
    budget: 30,
    constraint: { viaLinkId: "pier-joists", routeIntent: "explicit" },
  })
  assert.equal(smallRes.ok, true)
  assert.equal(smallRes.squeezing, false)
  assert.equal(smallRes.cost, 10)

  // Medium Human must squeeze (+1 ft extra on top of crawl: 5 * 3 = 15 ft).
  const medRes = solveTraversal({
    floor: crawlFloor,
    mover: hero(8, 0),
    others: [],
    destination: { x: 13, y: 0 },
    budget: 30,
    constraint: { viaLinkId: "pier-joists", routeIntent: "explicit" },
  })
  assert.equal(medRes.ok, true)
  assert.equal(medRes.squeezing, true)
  assert.equal(medRes.cost, 15)

  // Large creature cannot fit through a Small crawlspace at all.
  const largeMover: TraversalMover = { id: "ogre", name: "Ogre", type: "npc", statBlock: "ogre", position: { x: 8, y: 0 } }
  const largeRes = solveTraversal({
    floor: crawlFloor,
    mover: largeMover,
    others: [],
    destination: { x: 13, y: 0 },
    budget: 40,
    constraint: { viaLinkId: "pier-joists", routeIntent: "explicit" },
  })
  assert.equal(largeRes.ok, false)
  assert.equal(largeRes.blocked, true)
  assert.match(largeRes.reason ?? "", /too large/i)

  // Squeezing turnEffect applies Disadvantage on attacks & DEX saves, and Advantage to attackers!
  const squeezed = { ...hero(0, 0), turnEffects: [{ id: "squeezing", by: "thalbern", turns: 1 }] }
  const foe = { id: "bandit", name: "Bandit", type: "npc" as const, statBlock: "bandit" }
  assert.ok(attackModesFromActions(squeezed, foe).some((m) => m.mode === "disadvantage" && m.from === "Squeezing"))
  assert.ok(attackModesFromActions(foe, squeezed).some((m) => m.mode === "advantage" && m.from.includes("Squeezing")))
  assert.ok(checkModesFromActions(squeezed, { kind: "save", ability: "dex" }).some((m) => m.mode === "disadvantage" && m.from === "Squeezing"))
})

test("SRD speed switching, multi-level ladder/stairs/rope routing, and Orc Adrenaline Rush", () => {
  // Monster with 30 ft Walk and 40 ft Climb Speed (Spider / Giant Wolf Spider).
  const spider: TraversalMover = { id: "spider", name: "Giant Wolf Spider", type: "npc", statBlock: "giant-wolf-spider", position: { x: 0, y: 0 } }
  const sp = speedsOf(spider)
  assert.equal(sp.walk, 40)
  assert.equal(sp.climb, 40)
  // After moving 25 ft, 15 ft remains when switching to Climb Speed.
  assert.equal(remainingSpeedFor(spider, "climb", 25), 15)

  // Multi-level floor: ground (z = 0) + parapet (z = 20) connected by a 20 ft ladder.
  const parapetFloor: Floor = {
    solids: [],
    doors: [],
    levels: [
      {
        id: "parapet",
        label: "upper parapet",
        z: 20,
        polygon: [
          { x: 10, y: -10 },
          { x: 30, y: -10 },
          { x: 30, y: 10 },
          { x: 10, y: 10 },
        ],
        dropEdge: true,
      },
    ],
    connectors: [{ id: "parapet-ladder", kind: "ladder", from: { x: 10, y: 0, z: 0 }, to: { x: 12, y: 0, z: 20 } }],
  }
  assert.equal(normalizeFloorLinks(parapetFloor).length, 1)

  // Human without Climb Speed: 20 ft vertical + 2 ft horiz at 2x = 44 ft (needs Dash to reach top!).
  const climber = solveTraversal({
    floor: parapetFloor,
    mover: hero(10, 0),
    others: [],
    destination: { x: 12, y: 0, z: 20 },
    budget: 30,
  })
  assert.equal(climber.reachable, false)
  assert.equal(climber.needsDash, true)

  // Creature with Climb Speed 40 climbs the 20 ft ladder for 22 ft (1x cost) and reaches the top!
  const spiderUp = solveTraversal({
    floor: parapetFloor,
    mover: { ...spider, position: { x: 10, y: 0 } },
    others: [],
    destination: { x: 12, y: 0, z: 20 },
    budget: 40,
  })
  assert.equal(spiderUp.reachable, true)
  assert.equal(spiderUp.endpoint.z, 20)
  assert.ok(spiderUp.cost <= 25)

  // Preview (`movementPreview`) agrees with `solveTraversal` on the parapet floor.
  const preview = movementPreview(parapetFloor, { ...spider, position: { x: 10, y: 0 } }, { x: 12, y: 0, z: 20 }, 40, [])
  assert.equal(preview.reachable, true)
  assert.equal(preview.cost, spiderUp.cost)

  // Orc Adrenaline Rush wired into bonusActionsOf as Bonus Action Dash + Temp HP.
  const orcSheet: Sheet = { ...thalbernSheet, species: "orc" }
  const orc = { id: "orc", name: "Grim", type: "pc" as const, sheet: orcSheet, hitPoints: 12 }
  const bonuses = bonusActionsOf(orc)
  const rush = bonuses.find((b) => b.id === "species-adrenaline-rush")
  assert.ok(rush, "Orc should have Adrenaline Rush Bonus Action")
  assert.equal(bonusRuleFor(orc, rush.id)?.dash, true)
  const used = useBonusAction({ characters: [orc], actorId: "orc", feature: rush.id, roll: () => 4 })
  assert.ok(used.use?.fact.includes("Adrenaline Rush"))
  assert.equal(used.characters[0].tempHitPoints, 2)
})

test("Small hero can climb waist-high 3.6 ft boat railing and reachableArea includes open window portals", () => {
  const railFloor: Floor = {
    solids: [{ kind: "rect", x: 10, y: 0, halfWidth: 0.25, halfDepth: 20, turn: 0, top: 3.6 }],
    doors: [],
  }
  const smallOver = solveTraversal({
    floor: railFloor,
    mover: halfling(5, 0),
    others: [],
    destination: { x: 15, y: 0 },
    budget: 30,
  })
  assert.equal(smallOver.reachable, true)
  assert.equal(smallOver.climbing, true)

  // reachableArea sees across the open window portal on cabinWithWindowAndDoor.
  const area = reachableArea(cabinWithWindowAndDoor(), hero(7.5, 0), 30, [])
  assert.ok(area.cells.some((c) => c.x >= 12.5 && Math.abs(c.y) <= 2.5), "cells inside cabin should be reachable through open window")
})

test("explicit crawlspace crossing whose destination is the portal hotspot succeeds via crawl or drop", () => {
  const cellFloor: EncounterFloor = {
    solids: [
      { kind: "rect", x: -12.3, y: 2.3, halfWidth: 0.5, halfDepth: 15.6, turn: 0 },
      { kind: "rect", x: 12.3, y: 2.3, halfWidth: 0.5, halfDepth: 15.6, turn: 0 },
      { kind: "rect", x: 0, y: -1.8, halfWidth: 11.8, halfDepth: 0.25, turn: 0 },
      { kind: "rect", x: 0, y: 18.2, halfWidth: 11.8, halfDepth: 0.5, turn: 0 },
    ],
    doors: [],
    places: [{ id: "drainGrate", label: "Loose Sewer Drain Grate", at: { x: -9.3, y: 14.7 } }],
    links: [
      {
        id: "sewer-drain-grate",
        label: "Loose Sewer Drain Grate",
        kind: "crawlspace",
        from: { x: -9.3, y: 14.7, z: 0 },
        to: { x: -9.3, y: 16.7, z: -4.9 },
        bidirectional: true,
        width: 2.1,
        clearance: 2.1,
        maxSize: "Small",
        methods: ["crawl", "squeeze"],
        cost: { kind: "crawl" },
        state: "open",
        animation: "crawl",
      },
    ],
    cast: [],
    party: [],
    spare: [],
  }

  // Hero standing 11 ft away clicks drainGrate (destination === link.from) and asks to crawl through sewer-drain-grate.
  const crawl = solveTraversal({
    floor: cellFloor,
    mover: halfling(-2, 7),
    others: [],
    destination: { x: -9.3, y: 14.7 },
    budget: 25,
    constraint: { viaLinkId: "sewer-drain-grate", method: "crawl", routeIntent: "explicit" },
  })
  assert.equal(crawl.ok, true)
  assert.equal(crawl.blocked, false)
  assert.equal(crawl.reachable, true)
  assert.deepEqual(crawl.usedLinkIds, ["sewer-drain-grate"])
  assert.equal(crawl.endpoint.z, -4.9)

  // Descending crawlspace also accepts "drop" without rejecting the method.
  const drop = solveTraversal({
    floor: cellFloor,
    mover: halfling(-2, 7),
    others: [],
    destination: { x: -9.3, y: 14.7 },
    budget: 25,
    constraint: { viaLinkId: "sewer-drain-grate", method: "drop", routeIntent: "explicit" },
  })
  assert.equal(drop.ok, true)
  assert.equal(drop.blocked, false)
  assert.equal(drop.reachable, true)
  assert.equal(drop.endpoint.z, -4.9)
})
