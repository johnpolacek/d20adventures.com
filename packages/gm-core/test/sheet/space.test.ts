import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { attacksOf, meleeReachOf } from "../../src/sheet/attack"
import type { Sheet } from "../../src/sheet/sheet"
import {
  attackReach,
  between,
  caughtIn,
  climbCost,
  coverBetween,
  coverBonus,
  distance,
  FEET_PER_METRE,
  type Floor,
  feet,
  greaterCover,
  inArea,
  inWater,
  mayPassThrough,
  metres,
  movementBudget,
  movementBudgetOf,
  moveToward,
  opportunityAttackers,
  pushed,
  rangedInCloseCombat,
  routeThrough,
  type Solid,
  sizeOf,
  solidAt,
  spaceOf,
  speedOf,
  standingRoom,
  stopShortFor,
  type Watcher,
  walk,
  walkOver,
  waterSpans,
  within,
} from "../../src/sheet/space"

// Every expected value below was worked out by hand from the SRD 5.2.1 rules, not copied from the function's output.

const sheet = JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/the-midnight-summons/characters/thalbern.json", import.meta.url), "utf8")).sheet as Sheet
// Thalbern, a level 1 human Ranger: Speed 30, a Longbow, a Shortsword and a Dagger.
const thalbern = { id: "thalbern", name: "Thalbern", type: "pc", sheet, hitPoints: 11 }
const owlbear = { id: "owlbear", name: "Owlbear", type: "npc", statBlock: "owlbear", hitPoints: 59 }
const hillGiant = { id: "giant", name: "Hill Giant", type: "npc", statBlock: "hill-giant", hitPoints: 105 }
const o = { x: 0, y: 0 }
const at = (x: number, y: number) => ({ x, y })
const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`)

test("a creature's space is its size's, and distance reads as a grid would", () => {
  assert.deepEqual([spaceOf("Tiny"), spaceOf("Small"), spaceOf(), spaceOf("Large"), spaceOf("Huge"), spaceOf("Gargantuan")], [2.5, 5, 5, 10, 15, 20])
  assert.equal(sizeOf(thalbern), "Medium")
  assert.equal(sizeOf(owlbear), "Large")
  // An NPC grown past its stat block takes its own size: a wyrmling's numbers, a Large drake's space.
  assert.equal(sizeOf({ type: "npc", statBlock: "green-dragon-wyrmling" }), "Medium")
  assert.equal(sizeOf({ type: "npc", statBlock: "green-dragon-wyrmling", size: "Large" }), "Large")
  // Two Medium creatures 5 feet apart, and 3 across by 4 up.
  assert.equal(distance({ at: o }, { at: at(5, 0) }), 5)
  assert.equal(distance({ at: o }, { at: at(3, 4) }), 5)
  // A Large creature 7.5 feet from a Medium one: 7.5 − 2.5 = 5. A Huge one 10 feet from a Large one: 10 − 5 − 2.5 = 2.5.
  assert.equal(distance({ at: o, size: "Large" }, { at: at(7.5, 0) }), 5)
  assert.equal(distance({ at: o, size: "Huge" }, { at: at(10, 0), size: "Large" }), 2.5)
  // A Medium creature 1 foot from a Large one's centre is inside its space: 1 − 2.5 is below 0.
  assert.equal(distance({ at: o, size: "Large" }, { at: at(1, 0) }), 0)
  // A Tiny creature is measured as if it filled its square: 5 feet away.
  assert.equal(distance({ at: o, size: "Tiny" }, { at: at(5, 0) }), 5)
  // Within 5 feet, half a foot either way: 5.4 is within, 5.6 is not. One who walked up and stopped 3.6 feet off is.
  assert.equal(within({ at: o }, { at: at(5.4, 0) }, 5), true)
  assert.equal(within({ at: o }, { at: at(5.6, 0) }, 5), false)
  assert.equal(within({ at: o }, { at: at(3.6, 0) }, 5), true)
})

test("an attack reaches, shoots at normal or long range, or cannot be made", () => {
  // A Spear: reach 5, thrown 20/60.
  const spear = { reach: 5, range: { normal: 20, long: 60 } }
  assert.equal(attackReach({ distance: 5, ...spear }), "reach")
  assert.equal(attackReach({ distance: 15, ...spear }), "normal")
  assert.equal(attackReach({ distance: 20, ...spear }), "normal")
  assert.equal(attackReach({ distance: 40, ...spear }), "long")
  assert.equal(attackReach({ distance: 60, ...spear }), "long")
  assert.equal(attackReach({ distance: 70, ...spear }), "out")
  // A Glaive reaches 10 and no farther. A single range of 30 has no long range.
  assert.equal(attackReach({ distance: 10, reach: 10 }), "reach")
  assert.equal(attackReach({ distance: 11, reach: 10 }), "out")
  assert.equal(attackReach({ distance: 31, range: { normal: 30 } }), "out")
})

test("a weapon's and a stat block attack's reach and range come from the SRD data", () => {
  // The Reach property adds 5 to the 5 every creature has. A Dagger is Thrown 20/60. A Longbow is Ammunition 150/600.
  const reaches = (character: Parameters<typeof attacksOf>[0]) =>
    Object.fromEntries(attacksOf(character).map(({ id, reach, range }) => [id, { ...(reach ? { reach } : {}), ...(range ? { range } : {}) }]))
  const armed = reaches({ ...thalbern, sheet: { ...sheet, weapons: ["glaive", "dagger", "longbow"] } })
  assert.deepEqual(armed, { glaive: { reach: 10 }, dagger: { reach: 5, range: { normal: 20, long: 60 } }, longbow: { range: { normal: 150, long: 600 } }, "unarmed-strike": { reach: 5 } })
  // A Hill Giant's Tree Club reaches 10 and its Trash Lob throws 60/240. An Ogre's Javelin is melee or ranged.
  assert.deepEqual(reaches(hillGiant), { "tree-club": { reach: 10 }, "trash-lob": { range: { normal: 60, long: 240 } } })
  assert.deepEqual(reaches({ ...owlbear, statBlock: "ogre" }).javelin, { reach: 5, range: { normal: 30, long: 120 } })
  assert.deepEqual(reaches(owlbear).rend, { reach: 5 })
  // Reach for Opportunity Attacks is the longest melee reach: Thalbern's Shortsword and Dagger reach 5, a Glaive 10.
  assert.equal(meleeReachOf(thalbern), 5)
  assert.equal(meleeReachOf({ ...thalbern, sheet: { ...sheet, weapons: ["glaive"] } }), 10)
  assert.equal(meleeReachOf(hillGiant), 10)
})

test("a ranged attack has Disadvantage beside an enemy who can see the attacker and is not Incapacitated", () => {
  const goblin = { at: at(5, 0), hostile: true, seesAttacker: true, incapacitated: false }
  assert.equal(rangedInCloseCombat({ at: o }, [goblin]), true)
  assert.equal(rangedInCloseCombat({ at: o }, [{ ...goblin, incapacitated: true }]), false)
  assert.equal(rangedInCloseCombat({ at: o }, [{ ...goblin, seesAttacker: false }]), false)
  assert.equal(rangedInCloseCombat({ at: o }, [{ ...goblin, hostile: false }]), false)
  assert.equal(rangedInCloseCombat({ at: o }, [{ ...goblin, at: at(10, 0) }]), false)
  // A Large Owlbear 7.5 feet off is within 5 feet: 7.5 − 2.5 = 5.
  assert.equal(rangedInCloseCombat({ at: o }, [{ ...goblin, at: at(7.5, 0), size: "Large" }]), true)
})

test("a turn's movement: Speed, Dash, standing from Prone, Slow and Exhaustion", () => {
  assert.equal(speedOf(thalbern), 30)
  assert.equal(speedOf(owlbear), 40)
  assert.equal(speedOf({ type: "pc" }), undefined)
  assert.equal(movementBudget({ speed: 30 }), 30)
  // Dash adds the Speed again: 30 + 30. Standing costs half: 30 − 15. Both: 30 + 30 − 15.
  assert.equal(movementBudget({ speed: 30, dash: true }), 60)
  assert.equal(movementBudget({ speed: 30, stands: true }), 15)
  assert.equal(movementBudget({ speed: 30, dash: true, stands: true }), 45)
  // Half of 35, rounded down, is 17: 35 − 17 = 18.
  assert.equal(movementBudget({ speed: 35, stands: true }), 18)
  // Slow takes 10 before Dash doubles it: (30 − 10) × 2. Exhaustion 2 takes 10: 30 − 10. A Speed of 5 slowed is 0.
  assert.equal(movementBudget({ speed: 30, slowed: true, dash: true }), 40)
  assert.equal(movementBudget({ speed: 30, exhaustion: 2 }), 20)
  assert.equal(movementBudget({ speed: 5, slowed: true, dash: true }), 0)
  assert.equal(movementBudget({ speed: 30, cannotMove: true, dash: true }), 0)
  // Read from characters: a Grappled hero's Speed is 0, an Owlbear Dashes 40 + 40, Exhaustion 1 takes 5 from 30.
  assert.equal(movementBudgetOf({ ...thalbern, conditions: [{ id: "grappled" }] }), 0)
  assert.equal(movementBudgetOf(owlbear, { dash: true }), 80)
  assert.equal(movementBudgetOf({ ...thalbern, conditions: [{ id: "exhaustion", level: 1 }] }), 25)
})

test("moving toward a point stops at the budget or short of it, and Push drives straight away", () => {
  // 20 feet off, stopping 5 short: 15 feet used.
  assert.deepEqual(moveToward(o, at(20, 0), 30, 5), { at: at(15, 0), used: 15 })
  // 50 feet off along 3-4-5, with 25 feet: halfway, at (15, 20).
  assert.deepEqual(moveToward(o, at(30, 40), 25), { at: at(15, 20), used: 25 })
  // Already within 5 of a point 3 feet off: no move.
  assert.deepEqual(moveToward(o, at(3, 0), 30, 5), { at: o, used: 0 })
  // A Medium creature closing to 5 feet of a Large one stops 5 + 2.5 from its centre, then stands 5 feet off.
  assert.equal(stopShortFor("Medium", "Large"), 7.5)
  const closed = moveToward(o, at(30, 0), 30, stopShortFor("Medium", "Large"))
  assert.equal(distance({ at: closed.at }, { at: at(30, 0), size: "Large" }), 5)
  // Pushed 10 feet: from (5, 0) to (15, 0), and from (3, 4) along 3-4-5 to (3 + 6, 4 + 8).
  assert.deepEqual(pushed(at(5, 0), o, 10), at(15, 0))
  assert.deepEqual(pushed(at(3, 4), o, 10), at(9, 12))
  assert.deepEqual(pushed(o, o, 10), o)
})

test("an Opportunity Attack falls to an enemy whose reach the mover leaves", () => {
  const goblin: Watcher & { id: string } = { id: "goblin", at: o, reach: 5, hostile: true, canReact: true, seesMover: true }
  const ids = (found: { id: string }[]) => found.map((watcher) => watcher.id)
  // Starting 5 feet off and walking to 30: it leaves reach.
  assert.deepEqual(ids(opportunityAttackers({ from: at(5, 0), to: at(30, 0) }, [goblin])), ["goblin"])
  // Disengage, a shove and a Teleport provoke nothing.
  assert.deepEqual(opportunityAttackers({ from: at(5, 0), to: at(30, 0), disengaged: true }, [goblin]), [])
  assert.deepEqual(opportunityAttackers({ from: at(5, 0), to: at(30, 0), forced: true }, [goblin]), [])
  assert.deepEqual(opportunityAttackers({ from: at(5, 0), to: at(30, 0), teleport: true }, [goblin]), [])
  // Stepping around from (5, 0) to (0, 4) stays within 5 feet. Walking in from 20 and stopping at 5 does not leave either.
  assert.deepEqual(opportunityAttackers({ from: at(5, 0), to: at(0, 4) }, [goblin]), [])
  assert.deepEqual(opportunityAttackers({ from: at(20, 0), to: at(5, 0) }, [goblin]), [])
  // Passing 3 feet from the goblin on the way from (−20, 3) to (20, 3): in reach mid-path, out at the end.
  assert.deepEqual(ids(opportunityAttackers({ from: at(-20, 3), to: at(20, 3) }, [goblin])), ["goblin"])
  // Passing 10 feet off never comes within reach.
  assert.deepEqual(opportunityAttackers({ from: at(-20, 10), to: at(20, 10) }, [goblin]), [])
  // An ally, one who has spent its Reaction, and one who cannot see the mover take none.
  assert.deepEqual(
    opportunityAttackers({ from: at(5, 0), to: at(30, 0) }, [
      { ...goblin, hostile: false },
      { ...goblin, canReact: false },
      { ...goblin, seesMover: false },
    ]),
    []
  )
  // A Huge Hill Giant reaches 10: a Medium mover 15 feet from its centre is 15 − 5 = 10 away, so walking off leaves reach.
  const giant = { ...goblin, id: "giant", size: "Huge" as const, reach: 10 }
  assert.deepEqual(ids(opportunityAttackers({ from: at(15, 0), to: at(40, 0) }, [giant])), ["giant"])
})

test("areas of effect: Sphere, Cylinder and Emanation by radius", () => {
  const sphere = { shape: "sphere" as const, size: 20 }
  // 12-16-20: exactly on the edge. (15, 15) is about 21.2 feet off. The origin is inside.
  assert.equal(inArea(sphere, o, o, at(12, 16)), true)
  assert.equal(inArea(sphere, o, o, at(15, 15)), false)
  assert.equal(inArea(sphere, o, o, o), true)
  // A Cylinder's height is not read on the flat plane.
  const cylinder = { shape: "cylinder" as const, size: 10, height: 40 }
  assert.equal(inArea(cylinder, o, o, at(0, 10)), true)
  assert.equal(inArea(cylinder, o, o, at(0, 11)), false)
  // A 10-foot Emanation from a Large creature: 10 + 10 / 2 = 15 feet from its centre. Its origin is not caught.
  const emanation = { shape: "emanation" as const, size: 10 }
  assert.equal(inArea(emanation, o, o, at(15, 0), spaceOf("Large")), true)
  assert.equal(inArea(emanation, o, o, at(15.5, 0), spaceOf("Large")), false)
  assert.equal(inArea(emanation, o, o, o, spaceOf("Large")), false)
  assert.equal(inArea(emanation, o, o, at(11, 0)), false)
})

test("areas of effect: Cube, Cone and Line toward a point", () => {
  const east = at(10, 0)
  // A 15-foot Cube from a point on its near face: 15 feet out, 7.5 to each side. Behind the face is outside.
  const cube = { shape: "cube" as const, size: 15 }
  assert.equal(inArea(cube, o, east, at(15, 0)), true)
  assert.equal(inArea(cube, o, east, at(7.5, 7.5)), true)
  assert.equal(inArea(cube, o, east, at(7.5, 8)), false)
  assert.equal(inArea(cube, o, east, at(16, 0)), false)
  assert.equal(inArea(cube, o, east, at(-1, 0)), false)
  // Thunderwave from a Medium caster: the Cube starts at the edge of its space, 2.5 + 15 = 17.5 out, and not on the caster.
  assert.equal(inArea(cube, o, east, at(17.5, 0), 5), true)
  assert.equal(inArea(cube, o, east, at(18, 0), 5), false)
  assert.equal(inArea(cube, o, east, o, 5), false)
  // A 15-foot Cone is 10 wide 10 feet along, so 5 to each side: (10, 5) is on its edge and (10, 5.1) outside.
  const cone = { shape: "cone" as const, size: 15 }
  assert.equal(inArea(cone, o, east, at(10, 5)), true)
  assert.equal(inArea(cone, o, east, at(10, 5.1)), false)
  assert.equal(inArea(cone, o, east, at(15.5, 0)), false)
  assert.equal(inArea(cone, o, east, o), false)
  // Aimed northeast, (7, 7) is on its axis, and (10, 0) is 7.07 along and 7.07 aside, past the 3.54 the Cone is there.
  assert.equal(inArea(cone, o, at(1, 1), at(7, 7)), true)
  assert.equal(inArea(cone, o, at(1, 1), at(10, 0)), false)
  // A 60-foot Line is 5 feet wide unless it says: 2.5 to each side. A 10-foot-wide one is 5 to each side.
  const line = { shape: "line" as const, size: 60 }
  const north = at(0, 60)
  assert.equal(inArea(line, o, north, at(2.5, 30)), true)
  assert.equal(inArea(line, o, north, at(2.6, 30)), false)
  assert.equal(inArea(line, o, north, at(0, 60)), true)
  assert.equal(inArea(line, o, north, at(0, 61)), false)
  assert.equal(inArea({ ...line, width: 10 }, o, north, at(5, 30)), true)
  // With no direction, a directed area covers nothing.
  assert.equal(inArea(cone, o, o, at(5, 0)), false)
})

test("a creature is caught in an area when its centre is inside", () => {
  // A Fireball's 20-foot Sphere centred at (30, 0).
  const creatures = [
    { id: "near", at: at(30, 0) },
    { id: "edge", at: at(50, 0) },
    { id: "far", at: at(51, 0) },
    // A Large creature whose edge is in the Sphere but whose centre, 24 feet off, is not.
    { id: "large", at: at(30, 24), size: "Large" as const },
  ]
  assert.deepEqual(
    caughtIn({ shape: "sphere", size: 20 }, at(30, 0), at(30, 0), creatures).map((creature) => creature.id),
    ["near", "edge"]
  )
})

test("feet and metres", () => {
  assert.equal(FEET_PER_METRE, 3.28084)
  assert.equal(feet(1), 3.28084)
  // 30 / 3.28084 is about 9.144 metres.
  close(metres(30), 9.144)
  close(metres(feet(7)), 7)
})

// A room for the tests below. A wall runs north to south at x = 20, from y = -20 to y = 20, a foot thick, to the
// ceiling. Its doorway is around its north end: a point just inside at (15, 25) and one just outside at (25, 25). A
// crate 4 feet high sits at (40, 0), 2 feet to each side.
const wall: Solid = { kind: "rect", x: 20, y: 0, halfWidth: 0.5, halfDepth: 20, turn: 0 }
const crate: Solid = { kind: "rect", x: 40, y: 0, halfWidth: 2, halfDepth: 2, turn: 0, top: 4 }
const room: Floor = { solids: [wall, crate], doors: [[at(15, 25), at(25, 25)]] }

test("a walk stops at the first solid thing, and goes round by a doorway", () => {
  assert.equal(solidAt(room.solids, at(20, 5)), wall)
  assert.equal(solidAt(room.solids, at(20, 21)), undefined)
  // A pillar 3 feet across, turned or not, is a circle.
  assert.ok(solidAt([{ kind: "circle", x: 0, y: 0, radius: 1.5 }], at(1, 0)))
  // Toward (30, 0) with 60 feet: the wall's near face is at 19.5. Standing on the face is not inside it, and the next
  // half foot is: the walk stops at 19.5.
  const stopped = walkOver(room.solids, o, at(30, 0), 60)
  assert.deepEqual([stopped.at, stopped.used, stopped.blocked], [at(19.5, 0), 19.5, true])
  // With nothing in the way the feet run out first: 10 of the 15 to (0, 15).
  assert.deepEqual(walkOver(room.solids, o, at(0, 15), 10), { at: at(0, 10), used: 10, blocked: false })
  // The way round: the wall ends at y = 20, so the walk turns a foot clear of its two north corners and goes on. The
  // doorway's points lie farther round, so the way does not pass by them.
  assert.deepEqual(routeThrough(room, o, at(30, 10)), [at(18.5, 21), at(21.5, 21), at(30, 10)])
  assert.deepEqual(routeThrough(room, o, at(10, 10)), [at(10, 10)])
  // A wall thinner than any step is still a wall: one 0.2 feet thick, turned 45°, across the way from the origin to
  // (10, 10), stops the walk at its face, √50 less 0.1 along, and is total cover.
  const thin: Solid = { kind: "rect", x: 5, y: 5, halfWidth: 10, halfDepth: 0.1, turn: Math.PI / 4 }
  const crossed = walkOver([thin], o, at(10, 10), 60)
  assert.equal(crossed.blocked, true)
  close(crossed.used, Math.sqrt(50) - 0.1)
  assert.equal(coverBetween([thin], { at: o }, { at: at(10, 10) }), "total")
  // It runs from the north-east to the south-west of (5, 5). Walking along beside it, 1.4 feet off, touches nothing.
  assert.equal(walkOver([thin], at(0, 8), at(8, 0), 60).blocked, false)
  // A way round takes the shortest of the turns open to it. A second wall, from x = 10 to 40 at y = 30, closes the
  // doorway's far side: the way passes the waypoints by and turns once, a foot off the second wall's west end.
  const shut: Solid = { kind: "rect", x: 25, y: 30, halfWidth: 15, halfDepth: 0.5, turn: 0 }
  const maze: Floor = { solids: [wall, shut], doors: [[at(15, 25), at(25, 25)]], waypoints: [at(45, 25), at(45, 35)] }
  assert.deepEqual(routeThrough(maze, o, at(30, 40)), [at(9, 31.5), at(30, 40)])
  // Round a deckhouse: one walking from astern to its forward door goes up the side deck past it, not the long way by
  // the doorway and waypoints off its far end.
  const house: Solid = { kind: "rect", x: 0, y: 0, halfWidth: 7, halfDepth: 10, turn: 0 }
  const boat: Floor = { solids: [house], doors: [[at(0, 11), at(0, 14)]], waypoints: [at(-40, 0), at(-40, 30)] }
  assert.deepEqual(routeThrough(boat, at(0, -14), at(0, 14)), [at(8, -11), at(8, 11), at(0, 14)])
  // A goal shut in on every side has no way to it.
  const box: Solid[] = [
    { kind: "rect", x: 30, y: 5, halfWidth: 5, halfDepth: 0.5, turn: 0 },
    { kind: "rect", x: 30, y: -5, halfWidth: 5, halfDepth: 0.5, turn: 0 },
    { kind: "rect", x: 25, y: 0, halfWidth: 0.5, halfDepth: 5, turn: 0 },
    { kind: "rect", x: 35, y: 0, halfWidth: 0.5, halfDepth: 5, turn: 0 },
  ]
  assert.equal(routeThrough({ solids: box, doors: [] }, o, at(30, 0)), undefined)
  // 30 feet of the way round the wall: √(18.5² + 21²) = 27.99 to its first corner, and 2.01 on toward the second.
  const round = walk(room, o, at(30, 10), 30)
  close(round.used, 30)
  close(round.at.x, 18.5 + (30 - Math.hypot(18.5, 21)))
  assert.equal(round.at.y, 21)
  assert.equal(round.path.length, 2)
  // With no way round, the walker goes as far as the wall.
  assert.deepEqual(walk({ solids: box, doors: [] }, o, at(30, 0), 60).at, at(24.5, 0))
})

test("a walker climbs over what is no taller than they stand, each foot climbed costing 1 more", () => {
  // A rail 3 feet high and half a foot thick runs north to south at x = 10. Over it is 3 up, half a foot across and
  // 3 down: 6.5 feet climbed, 13 spent. With a Climb Speed the extra is spared: 6.5.
  const rail: Solid = { kind: "rect", x: 10, y: 0, halfWidth: 0.25, halfDepth: 20, turn: 0, top: 3 }
  const medium = { height: 6 }
  assert.equal(climbCost(3, 0.5, medium), 13)
  assert.equal(climbCost(3, 0.5, { height: 6, speed: true }), 6.5)
  // To (20, 0): 9.75 feet to the rail, 13 over it, 9.75 on: 32.5 spent.
  const over = walkOver([rail], o, at(20, 0), 60, [], medium)
  assert.deepEqual([over.at, over.blocked], [at(20, 0), false])
  close(over.used, 32.5)
  // With 20 feet there is not enough to get over after the 9.75 to it: they stop at its foot.
  const short = walkOver([rail], o, at(20, 0), 20, [], medium)
  assert.deepEqual([short.at, short.blocked], [at(9.75, 0), true])
  close(short.used, 9.75)
  // One who does not climb, and one shorter than the rail (a Tiny one 2 feet tall), stop at it as at a wall.
  assert.equal(walkOver([rail], o, at(20, 0), 60).blocked, true)
  assert.equal(walkOver([rail], o, at(20, 0), 60, [], { height: 2 }).blocked, true)
  // A wall to the ceiling is never climbed.
  assert.equal(walkOver([{ ...rail, top: undefined }], o, at(20, 0), 60, [], medium).blocked, true)
  // The way: over the rail, 32.5, is shorter than round its end at y = 20, about 2 × √(10² + 21²) = 46.5. A rail 100
  // feet long has no way round in reach, and one 2 feet long is walked round, √(9.75² + 2²) × 2 or so, not climbed.
  assert.deepEqual(routeThrough({ solids: [rail], doors: [] }, o, at(20, 0), medium), [at(20, 0)])
  const post: Solid = { ...rail, halfDepth: 1 }
  const round = routeThrough({ solids: [post], doors: [] }, o, at(20, 0), medium) ?? []
  assert.equal(round.length, 2)
  assert.ok(Math.abs(round[0].y) > 1, "round the post's end")
  // A walk with climbing goes over: from the reeds at (0, 0) to the deck at (20, 0) with 30 feet, 9.75 + 13 = 22.75 to
  // the far side of the rail and 7.25 on.
  const boarded = walk({ solids: [rail], doors: [] }, o, at(20, 0), 30, { climb: medium })
  close(boarded.at.x, 10.25 + 7.25)
  close(boarded.used, 30)
})

test("a walker closes to reach of a creature, and stands beside whoever is there", () => {
  // Closing with someone 20 feet off stops 5 short: 15 feet walked.
  assert.deepEqual(walk({ solids: [], doors: [] }, o, at(20, 0), 30, { stopShort: 5 }), { at: at(15, 0), used: 15, path: [at(15, 0)] })
  // Already within 5 feet: no step is taken.
  assert.deepEqual(walk({ solids: [], doors: [] }, o, at(4, 0), 30, { stopShort: 5 }), { at: o, used: 0, path: [] })
  // A spot someone stands on is not taken: the walker from the west ends 5 feet west of it.
  const beside = standingRoom([], [at(10, 0)], o, at(10, 0))
  close(beside.x, 5)
  close(beside.y, 0)
  assert.deepEqual(standingRoom([], [at(30, 0)], o, at(10, 0)), at(10, 0))
})

test("cover is read from what stands between the two, by its height", () => {
  const archer = { at: at(25, 0) }
  // The 4-foot crate in front of a 6-foot target hides 4 ÷ 6 of them: half cover. Against a 3.5-foot Small target it
  // is as tall as they are, but only 4 feet across: from the side of their space the archer sees round it to the edge
  // of the target's, and it hides most of them, three-quarters cover. One 10 feet across hides all of them.
  assert.equal(coverBetween(room.solids, archer, { at: at(45, 0) }), "half")
  assert.equal(coverBetween(room.solids, archer, { at: at(45, 0), size: "Small" }), "three-quarters")
  assert.equal(coverBetween([{ ...crate, halfDepth: 5 }], archer, { at: at(45, 0), size: "Small" }), "total")
  // A wall to the ceiling with a window in it: a target seen through the gap has cover, and not total cover. Two
  // stretches of wall along x = 35, 5 feet short of the target, leave a 3-foot gap from y = -1 to 2. Seen across it
  // from straight on, the wall hides a side of the target's space: half cover. With the line from centre to centre on
  // the wall, the target is still in sight through the gap: cover, but not total cover.
  const windowed: Solid[] = [
    { kind: "rect", x: 35, y: -11, halfWidth: 0.5, halfDepth: 10, turn: 0 },
    { kind: "rect", x: 35, y: 12, halfWidth: 0.5, halfDepth: 10, turn: 0 },
  ]
  assert.equal(coverBetween(windowed, { at: o }, { at: at(40, 0) }), "half")
  assert.notEqual(coverBetween(windowed, { at: o }, { at: at(40, 3) }), "total")
  assert.equal(coverBetween(windowed, { at: o }, { at: at(40, 20) }), "total")
  // A 5-foot crate hides 5 ÷ 6: three-quarters cover.
  assert.equal(coverBetween([{ ...crate, top: 5 }], archer, { at: at(45, 0) }), "three-quarters")
  // The one who stands at the crate shoots over it: it is nearer them than the target.
  assert.equal(coverBetween(room.solids, { at: at(45, 0) }, archer), "none")
  // A wall to the ceiling is total cover from either side, and nothing between is none.
  assert.equal(coverBetween(room.solids, { at: o }, archer), "total")
  assert.equal(coverBetween(room.solids, archer, { at: o }), "total")
  assert.equal(coverBetween(room.solids, archer, { at: at(25, 15) }), "none")
  // Another creature on the line is half cover. One beside the line is not.
  assert.equal(coverBetween([], { at: o }, { at: at(30, 0) }, [{ at: at(15, 1) }]), "half")
  assert.equal(coverBetween([], { at: o }, { at: at(30, 0) }, [{ at: at(15, 6) }]), "none")
  // Only the greater cover counts. Half adds 2 to Armor Class and Dexterity saves, three-quarters 5.
  assert.equal(greaterCover("half", "three-quarters"), "three-quarters")
  assert.deepEqual([coverBonus("none"), coverBonus("half"), coverBonus("three-quarters"), coverBonus("total")], [0, 2, 5, 0])
})

test("water is read by the even-odd rule, and a path's stretch in it by where it crosses the rings", () => {
  // A river from x = 10 to x = 20, and in it a pier's boards from x = 14 to x = 16, a ring inside a ring.
  const rect = (x0: number, x1: number) => [
    { x: x0, y: -50 },
    { x: x1, y: -50 },
    { x: x1, y: 50 },
    { x: x0, y: 50 },
  ]
  const water = [rect(10, 20), rect(14, 16)]
  assert.equal(inWater(water, { x: 12, y: 0 }), true)
  assert.equal(inWater(water, { x: 15, y: 0 }), false)
  assert.equal(inWater(water, { x: 5, y: 0 }), false)
  assert.equal(inWater(undefined, { x: 12, y: 0 }), false)
  // Along y = 0 from (0, 0) to (30, 0): in the water from a third to 14/30, and from 16/30 to two thirds.
  const spans = waterSpans(water, { x: 0, y: 0 }, { x: 30, y: 0 })
  assert.equal(spans.length, 2)
  assert.ok(Math.abs(spans[0][0] - 1 / 3) < 1e-9 && Math.abs(spans[0][1] - 14 / 30) < 1e-9)
  assert.ok(Math.abs(spans[1][0] - 16 / 30) < 1e-9 && Math.abs(spans[1][1] - 2 / 3) < 1e-9)
  assert.deepEqual(waterSpans(water, { x: 0, y: 60 }, { x: 30, y: 60 }), [])
})

test("a river drawn in hundreds of points reads as the same river drawn in four", () => {
  // Straight banks at x = 10 and x = 20, from y = -50 to 50, drawn once by their corners and once by a point every half foot.
  const plain = [[at(10, -50), at(20, -50), at(20, 50), at(10, 50)]]
  const bank = (x: number, up: boolean) => Array.from({ length: 201 }, (_, index) => at(x, up ? -50 + index / 2 : 50 - index / 2))
  const drawn = [[...bank(20, true), ...bank(10, false)]]
  assert.equal(drawn[0].length, 402)
  const places = [-60.3, -50, -33.1, -12.25, 0, 7.5, 26.8, 49.9, 61].flatMap((y) => [3, 10.4, 15, 19.7, 27].map((x) => at(x, y)))
  for (const from of places) {
    assert.equal(inWater(drawn, from), inWater(plain, from), `(${from.x}, ${from.y})`)
    for (const to of places) {
      const [one, other] = [waterSpans(drawn, from, to), waterSpans(plain, from, to)]
      assert.equal(one.length, other.length, `(${from.x}, ${from.y}) to (${to.x}, ${to.y})`)
      one.flat().forEach((share, index) => close(share, other.flat()[index]))
    }
  }
})

test("no dry way leads from a boat in midriver to the bank, unless the water is frozen or they swim", () => {
  // A boat from (12, -10) to (18, 10) in a river from x = 10 to x = 20, and a crate in the middle of its deck.
  const river = [at(10, -50), at(20, -50), at(20, 50), at(10, 50)]
  const boat = [at(12, -10), at(18, -10), at(18, 10), at(12, 10)]
  const crate: Solid = { kind: "rect", x: 15, y: 0, halfWidth: 1, halfDepth: 1, turn: 0 }
  const floor: Floor = { solids: [crate], doors: [], water: [river, boat] }
  const water = [river, boat]
  assert.equal(routeThrough(floor, at(15, 5), at(0, 0), undefined, { water, shut: true }), undefined)
  // Nor to a goal in the water. About the deck, round the crate, there is one, and so there is along the bank.
  assert.equal(routeThrough(floor, at(15, 5), at(11, 0), undefined, { water, shut: true }), undefined)
  assert.deepEqual(routeThrough(floor, at(15, 5), at(15, -5), undefined, { water, shut: true })?.at(-1), at(15, -5))
  assert.deepEqual(routeThrough(floor, at(0, 5), at(0, -5), undefined, { water, shut: true }), [at(0, -5)])
  const ice: Solid = { kind: "rect", x: 11, y: 5, halfWidth: 2, halfDepth: 3, turn: 0 }
  assert.deepEqual(routeThrough(floor, at(15, 5), at(0, 5), undefined, { water, shut: true, frozen: [ice] }), [at(0, 5)])
  assert.deepEqual(routeThrough(floor, at(15, 5), at(0, 5), undefined, { water }), [at(0, 5)])
})

test("a walk over water stops at its edge, or swims it for 1 extra foot a foot unless there is a Swim Speed", () => {
  const floor: Floor = {
    solids: [],
    doors: [],
    water: [
      [
        { x: 10, y: -50 },
        { x: 20, y: -50 },
        { x: 20, y: 50 },
        { x: 10, y: 50 },
      ],
    ],
  }
  // Bound for the far bank at (40, 0) with no way round, 40 feet to give: stops 0.1 foot short of the water, at 9.9.
  const stopped = walk(floor, { x: 0, y: 0 }, { x: 40, y: 0 }, 40)
  assert.ok(Math.abs(stopped.at.x - 9.9) < 1e-9)
  assert.ok(Math.abs(stopped.used - 9.9) < 1e-9)
  // Bound for a goal in the river at (15, 0), it swims: 10 feet of bank and 5 of water at 2 is 20 spent. Over the whole
  // river to (20, 0) is 30; the 10 feet across cost 20.
  const swum = walk(floor, { x: 0, y: 0 }, { x: 20, y: 0 }, 40, { swim: { into: true } })
  assert.ok(Math.abs(swum.at.x - 20) < 1e-9 && Math.abs(swum.used - 30) < 1e-9)
  // With 25 feet to give, the same swim is stopped by its cost: 10 on the bank, 15 left at 2 each is 7.5 feet in, to 17.5.
  const tired = walk(floor, { x: 0, y: 0 }, { x: 20, y: 0 }, 25, { swim: { into: true } })
  assert.ok(Math.abs(tired.at.x - 17.5) < 1e-9 && Math.abs(tired.used - 25) < 1e-9)
  // With a Swim Speed it costs nothing extra: 20 feet is 20 spent.
  const swimmer = walk(floor, { x: 0, y: 0 }, { x: 20, y: 0 }, 40, { swim: { into: true, speed: true } })
  assert.ok(Math.abs(swimmer.at.x - 20) < 1e-9 && Math.abs(swimmer.used - 20) < 1e-9)
  // The way round goes by named places on dry ground when the river is shut: here past its end at y = 50, by (5, 60) and (25, 60).
  const round = { ...floor, waypoints: [{ x: 5, y: 60 }, { x: 25, y: 60 }] }
  assert.deepEqual(routeThrough(round, { x: 0, y: 0 }, { x: 30, y: 0 }, undefined, { water: floor.water ?? [], shut: true }), [{ x: 5, y: 60 }, { x: 25, y: 60 }, { x: 30, y: 0 }])
  assert.equal(routeThrough(floor, { x: 0, y: 0 }, { x: 30, y: 0 }, undefined, { water: floor.water ?? [], shut: true }), undefined)
})

test("a walker passes through the space of an ally, an Incapacitated or Tiny creature, or one two sizes off, and no other", () => {
  const foe = { at: at(5, 0), ally: false, incapacitated: false }
  assert.equal(mayPassThrough({}, foe), false)
  assert.equal(mayPassThrough({}, { ...foe, size: "Small" }), false)
  assert.equal(mayPassThrough({}, { ...foe, size: "Large" }), false)
  assert.equal(mayPassThrough({}, { ...foe, ally: true }), true)
  assert.equal(mayPassThrough({}, { ...foe, incapacitated: true }), true)
  assert.equal(mayPassThrough({}, { ...foe, size: "Tiny" }), true)
  assert.equal(mayPassThrough({}, { ...foe, size: "Huge" }), true)
  // A Small walker passes a Large foe, two sizes up, and not a Medium one. A Large walker passes a Small foe.
  assert.equal(mayPassThrough({ size: "Small" }, { ...foe, size: "Large" }), true)
  assert.equal(mayPassThrough({ size: "Small" }, foe), false)
  assert.equal(mayPassThrough({ size: "Large" }, { ...foe, size: "Small" }), true)
  // A Halfling's Nimbleness adds a creature a size larger, and none a size smaller.
  assert.equal(mayPassThrough({ size: "Small", nimble: true }, foe), true)
  assert.equal(mayPassThrough({ size: "Medium", nimble: true }, { ...foe, size: "Small" }), false)
})

test("a foe of near size bars a doorway, and other creatures' spaces are Difficult Terrain unless Tiny or an ally's", () => {
  // A closed passage 5 feet wide, so a creature standing in it leaves no way round, as in a cabin doorway.
  const door: Floor = {
    solids: [
      { kind: "rect", x: 0, y: -3.5, halfWidth: 100, halfDepth: 1, turn: 0 },
      { kind: "rect", x: 0, y: 3.5, halfWidth: 100, halfDepth: 1, turn: 0 },
      { kind: "rect", x: -101, y: 0, halfWidth: 1, halfDepth: 5, turn: 0 },
      { kind: "rect", x: 101, y: 0, halfWidth: 1, halfDepth: 5, turn: 0 },
    ],
    doors: [],
  }
  const target = at(40, 0)
  const walkTo = (floor: Floor, crowd: NonNullable<Parameters<typeof walk>[4]>["crowd"], walker?: NonNullable<Parameters<typeof walk>[4]>["walker"]) => walk(floor, o, target, 60, { crowd, walker })
  const stands = { at: at(20, 0), ally: false, incapacitated: false }
  // Silas, Medium, hostile, in the doorway: no way through, and the walk stops short of him.
  const blocked = walkTo(door, [stands])
  assert.deepEqual([blocked.at, blocked.used], [at(17.5, 0), 17.5])
  // With no one there, 40 feet to the goal.
  assert.deepEqual([walkTo(door, []).at, walkTo(door, []).used], [target, 40])
  // An ally is passed through, and is no Difficult Terrain.
  assert.deepEqual([walkTo(door, [{ ...stands, ally: true }]).at, walkTo(door, [{ ...stands, ally: true }]).used], [target, 40])
  // An Incapacitated foe is passed through, and his 5-foot space costs double: 5 feet more.
  const down = walkTo(door, [{ ...stands, incapacitated: true }])
  assert.deepEqual([down.at, down.used], [target, 45])
  // A Tiny foe is passed through at no extra cost.
  const tiny = walkTo(door, [{ ...stands, size: "Tiny" }])
  assert.deepEqual([tiny.at, tiny.used], [target, 40])
  // A Huge foe is two sizes larger: passed through, his 15 feet of space costing 15 more.
  const huge = walkTo(door, [{ ...stands, size: "Huge" }])
  assert.deepEqual([huge.at, huge.used], [target, 55])
  // A Large foe bars a Medium walker, and a Small one passes him, his 10 feet costing double.
  assert.ok(walkTo(door, [{ ...stands, size: "Large" }]).at.x <= 15)
  assert.deepEqual(walkTo(door, [{ ...stands, size: "Large" }], { size: "Small" }).used, 50)
  // A Halfling's Nimbleness takes a Small walker through a Medium foe, a size larger, at his 5 feet doubled.
  const nimble = walkTo(door, [stands], { size: "Small", nimble: true })
  assert.deepEqual([nimble.at, nimble.used], [target, 45])
  // In the open the walk goes round a foe, and so costs more than the straight 40 feet, with no step inside his space.
  const open = walk({ solids: [], doors: [] }, o, target, 80, { crowd: [stands] })
  assert.deepEqual(open.at, target)
  assert.ok(open.used > 40)
  for (const step of open.path) assert.ok(between(step, stands.at) >= 2.5)
})
