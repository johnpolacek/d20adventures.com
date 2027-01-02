import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { takeMove } from "../../src/sheet/moves"
import { floorFromMetres, type FloorPlanInMetres } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { FEET_PER_METRE, type Floor, inWater, type Point, solidAt } from "../../src/sheet/space"
import { effectiveFloor } from "../../src/sheet/traversal"
import { solveTraversal, type TraversalMover } from "../../src/sheet/traversal-solver"
import type { EncounterTraversalRule, RouteConstraint } from "../../src/sheet/traversal-types"

const json = (path: string) => JSON.parse(readFileSync(new URL(`../../../../${path}`, import.meta.url), "utf8"))
const metres = (x: number, z: number): Point => ({ x: x * FEET_PER_METRE, y: z * FEET_PER_METRE })
const pier = floorFromMetres({ ...json("packages/stage/src/plans/sets/realm-of-myr-mordava-river-pier.json"), ...json("packages/stage/src/plans/encounters/battle-on-the-boat.json") } as FloorPlanInMetres)
// As the battle plays it: getting in at a window takes all of one's movement, with no check.
const windowRule = { id: "cabin-window", matchKind: "window", cost: { kind: "all-movement" }, check: null } as unknown as EncounterTraversalRule
const boat = effectiveFloor(pier, { encounterId: "battle-on-the-boat", encounter: { traversal: [windowRule] } })
const heroOf = (file: string) => (json(`content/settings/realm-of-myr/adventures/covert-cargo/characters/${file}.json`) as { sheet: Sheet }).sheet
// Poppen has Strength 10 and Speed 30: a leap of 10 feet with a run, and 5 from standing.
const poppen = (position: Point, more: Partial<TraversalMover> = {}): TraversalMover => ({ id: "poppen", name: "Poppen", type: "pc", sheet: heroOf("1749307435667"), position, ...more })
const bank = metres(-0.6, 0.5)
const jump = (floor: Floor, from: Point, destination: Point, more: { via?: Partial<RouteConstraint>; budget?: number; mover?: Partial<TraversalMover>; standing?: true; others?: TraversalMover[] } = {}) =>
  solveTraversal({
    floor,
    mover: poppen(from, more.mover),
    others: more.others ?? [],
    destination,
    budget: more.budget ?? 30,
    constraint: { method: "jump", routeIntent: "explicit", ...more.via },
    ...(more.standing ? { standingJump: true } : {}),
    skipAlternatives: true,
  })

test("Poppen on the bank leaps the river and the rail and lands in the cabin through a middle window, with no check", () => {
  const window = boat.links!.find((link) => link.id === "port-window-3")!
  for (const [to, via] of [[window.to, { viaLinkId: window.id }], [{ x: (window.from.x + window.to.x) / 2, y: window.from.y }, {}]] as const) {
    const leapt = jump(boat, bank, to, { via })
    assert.ok(leapt.ok, leapt.reason)
    assert.deepEqual(leapt.checksRequired, [])
    assert.deepEqual(leapt.usedLinkIds, ["port-window-3"])
    assert.ok(leapt.usedAllMovement)
    assert.ok(leapt.endpoint.x > window.to.x - 0.5 && !solidAt(boat.solids, leapt.endpoint))
    const leg = leapt.segments.find((segment) => segment.method === "jump")!
    const takeoff = leapt.path[leg.fromIndex]
    assert.equal(inWater(boat.water, takeoff), false)
    assert.ok((leg.peakZ ?? 0) >= 3.2, "over the rail")
  }
})

test("every window on the tug is gone in at by a jump from the deck outside it, and out of by one from inside", () => {
  const windows = boat.links!.filter((link) => link.kind === "window")
  assert.equal(windows.length, 16)
  for (const link of windows) {
    assert.ok(jump(boat, link.from, link.to, { via: { viaLinkId: link.id } }).ok, `in at ${link.id}`)
    assert.ok(jump(boat, link.to, link.from, { via: { viaLinkId: link.id } }).ok, `out of ${link.id}`)
  }
})

test("the bank and the gangway between them reach every window that faces them", () => {
  const from = { "port-window": bank, "bow-window": metres(2, 5.6) }
  for (const [side, at] of Object.entries(from)) {
    for (const link of boat.links!.filter((entry) => entry.id.startsWith(side))) {
      const leapt = jump(boat, at, link.to, { via: { viaLinkId: link.id } })
      assert.ok(leapt.ok, `${link.id}: ${leapt.reason}`)
    }
  }
})

test("a jump onto the side deck clears the river and costs its run-up and its feet, with some to spare", () => {
  const leapt = jump(boat, bank, metres(2.77, -1.13))
  assert.ok(leapt.ok, leapt.reason)
  assert.ok(leapt.cost >= 17 && leapt.cost <= 21, `${leapt.cost}`)
  assert.ok(!inWater(boat.water, leapt.endpoint) || !!solidAt(boat.solids, leapt.endpoint) || leapt.endpoint.x > 2.4 * FEET_PER_METRE)
})

// Two banks and a river between them, 10 feet across at y = 0 and wider to the south.
const river = (width: number): Floor => ({
  solids: [],
  doors: [],
  water: [[{ x: 0, y: -40 }, { x: width, y: -40 }, { x: width, y: 40 }, { x: 0, y: 40 }]],
})

test("a gap is leapt by the SRD's feet: with a run, or from standing, or with Athletics for up to 5 feet more", () => {
  // 9 feet of river, 10 with a run: no roll.
  const clean = jump(river(9), { x: -8, y: 0 }, { x: 9.5, y: 0 })
  assert.ok(clean.ok, clean.reason)
  assert.deepEqual(clean.checksRequired, [])
  // 13 feet asks for Strength (Athletics), and one who fails comes down in the water.
  const stretched = jump(river(13), { x: -8, y: 0 }, { x: 13.5, y: 0 })
  assert.ok(stretched.ok, stretched.reason)
  assert.deepEqual(stretched.checksRequired.map(({ check }) => [check.skill, check.dc]), [["athletics", 10]])
  assert.ok(inWater(river(13).water, stretched.checksRequired[0].short!))
  // 17 is past anyone with Strength 10.
  const far = jump(river(17), { x: -8, y: 0 }, { x: 17.5, y: 0 })
  assert.equal(far.ok, false)
  assert.match(far.reason ?? "", /10 ft with a run and 5 ft from standing/)
  // From standing, 9 feet is 4 more than their own.
  const standing = jump(river(9), { x: -0.5, y: 0 }, { x: 9, y: 0 }, { standing: true })
  assert.equal(standing.checksRequired[0]?.check.skill, "athletics")
})

test("the run-up is paid for, unless they have moved that far this turn", () => {
  const from = { x: -0.6, y: 0 }
  const fresh = jump(river(8), from, { x: 8.5, y: 0 })
  const moved = jump(river(8), from, { x: 8.5, y: 0 }, { mover: { movementUsed: 12 }, budget: 18 })
  assert.ok(fresh.ok && moved.ok)
  assert.ok(fresh.cost - moved.cost >= 9, `${fresh.cost} against ${moved.cost}`)
})

test("a wall is not jumped, a low crate is landed on top of, and nobody lands on another", () => {
  const crate = { kind: "rect" as const, x: 6, y: 0, halfWidth: 1.5, halfDepth: 1.5, turn: 0, top: 3 }
  const wall = { kind: "rect" as const, x: 12, y: 0, halfWidth: 0.5, halfDepth: 40, turn: 0 }
  const floor: Floor = { solids: [crate, wall], doors: [] }
  assert.equal(jump(floor, { x: 0, y: 0 }, { x: 14, y: 0 }).ok, false)
  assert.equal(jump(floor, { x: 0, y: 0 }, { x: 6, y: 0 }).endpoint.z, 3)
  const other = poppen({ x: 8.5, y: 6 }, { id: "lyra", name: "Lyra" })
  const beside = jump(floor, { x: 0, y: 6 }, { x: 8.5, y: 6 }, { others: [other] })
  assert.ok(beside.ok, beside.reason)
  assert.ok(Math.hypot(beside.endpoint.x - 8.5, beside.endpoint.y - 6) >= 2)
})

test("a jump asked for in a reply is made by the same leap", () => {
  const moved = takeMove({ floor: { ...pier, links: boat.links }, mover: poppen(bank), others: [], ask: { at: metres(3.17, -1.679), jump: "long" } })
  assert.ok(moved)
  assert.deepEqual(moved.usedLinkIds, ["port-window-3"])
  assert.equal(moved.feet, 30)
})

test("naming only the window is enough: a jump lands inside it, a walk goes up to it, and abreast of it is on the bank", () => {
  const ask = (more: object) => takeMove({ floor: { ...pier, links: boat.links }, mover: poppen(bank), others: [], ask: { to: "port-window-3", ...more } })
  const inside = ask({ jump: "long" })
  assert.ok(inside && inside.at.x > metres(3.4, 0).x && inside.usedLinkIds?.includes("port-window-3"))
  const viaOnly = takeMove({ floor: { ...pier, links: boat.links }, mover: poppen(bank), others: [], ask: { constraint: { viaLinkId: "port-window-3", method: "jump", routeIntent: "explicit" } } })
  assert.deepEqual(viaOnly?.at, inside.at)
  // "I sneak along the shore toward the middle of the boat."
  const level = ask({ stance: "abreast" })
  assert.ok(level)
  assert.equal(inWater(boat.water, level.at), false)
  assert.ok(level.at.x < metres(0.6, 0).x, "on the bank")
  assert.ok(Math.abs(level.at.y - metres(0, -1.679).y) < 2.5, "level with the window")
})

// Thalbern and the elven spearman where a played game had them, before and after the elf came for him.
const thalbern = { x: -3.44, y: -11.07 }
const stern = { x: 17.06, y: -28.22 }
const jumps = (moved: ReturnType<typeof takeMove>) => !!moved?.segments?.some((segment) => segment.method === "jump")

test("a vault or a climb in at a window from across the river is a leap, and not a walk round by the gangway", () => {
  const ways = [
    { constraint: { viaLinkId: "port-window-1", method: "vault", routeIntent: "explicit" } },
    { constraint: { viaKind: "window", method: "climb", routeIntent: "explicit" } },
    { to: "port-window-1", constraint: { method: "vault", routeIntent: "explicit" } },
  ] as const
  for (const ask of ways) {
    const moved = takeMove({ floor: { ...pier, links: boat.links }, mover: poppen(thalbern), others: [], ask, extra: 500 })
    assert.ok(moved && jumps(moved), JSON.stringify(ask))
    assert.ok(moved.feet <= 30, `${moved.feet} feet`)
    assert.ok(moved.at.x > metres(3.4, 0).x, "in the cabin")
  }
  // From the side deck just outside it, a climb in is still a climb.
  const window = boat.links!.find((link) => link.id === "port-window-1")!
  const near = takeMove({ floor: { ...pier, links: boat.links }, mover: poppen(window.from), others: [], ask: ways[0], extra: 500 })
  assert.ok(near && !jumps(near))
})

test("one in a hurry leaps from the boat to the bank, and one who is not goes by the gangway", () => {
  const mark = poppen(thalbern, { id: "mark", name: "Mark" })
  // Strength 13, as the elf has: from the side deck to the bank is past what Poppen clears with no roll.
  const sheet = heroOf("thalbern")
  const go = (leaps: boolean, from = stern) => takeMove({ floor: { ...pier, links: boat.links }, mover: poppen(from, { id: "spearman", sheet }), others: [mark], ask: { to: "mark" }, extra: 500, leaps })
  const hurried = go(true)
  assert.ok(hurried && jumps(hurried) && hurried.feet < 45, `${hurried?.feet} feet`)
  assert.ok(Math.hypot(hurried.at.x - thalbern.x, hurried.at.y - thalbern.y) <= 7, "beside the one he went to")
  const calm = go(false)
  assert.ok(calm && !jumps(calm) && calm.feet > 90)
  // Along the bank there is nothing to leap.
  assert.ok(!jumps(go(true, { x: -3.94, y: 25 })))
})
