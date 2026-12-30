import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"
import { takeMove } from "../../src/sheet/moves"
import { type EncounterFloor, type FloorPlanInMetres, floorFromMetres, placeCharacters } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { between, edgeGap, FEET_PER_METRE, inWater, type Point, type Solid, solidAt, solidWallBetween } from "../../src/sheet/space"
import { sameSpace, standable, standSpot } from "../../src/sheet/stand-spot"

const PLANS = new URL("../../../stage/src/plans/", import.meta.url)
const plan = (path: string) => JSON.parse(readFileSync(new URL(path, PLANS), "utf8"))
const pier = plan("sets/realm-of-myr-mordava-river-pier.json")
// A Covert Cargo encounter on the river pier, in feet.
const scene = (id: string): EncounterFloor => {
  const staged = plan(`encounters/${id}.json`)
  return floorFromMetres({ ...pier, ...staged, solids: pier.solids, places: [...pier.places, ...(staged.places ?? [])], doors: [...(staged.doors ?? []), ...pier.doors] } as FloorPlanInMetres)
}
const metres = (x: number, z: number): Point => ({ x: x * FEET_PER_METRE, y: z * FEET_PER_METRE })
const placeOf = (floor: EncounterFloor, id: string) => floor.places.find((place) => place.id === id)!.at
const sheet = (JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/covert-cargo/characters/1749159962941.json", import.meta.url), "utf8")) as { sheet: Sheet }).sheet
const lyra = (position: Point) => ({ id: "lyra", name: "Lyra", type: "pc" as const, sheet, position })
const npc = (id: string, position: Point) => ({ id, name: id, type: "npc" as const, position })
const inside = metres(5, 0.15)

// A room 20 feet square with walls a foot thick, a doorway in the middle of its north wall, and a crate in the middle.
const wall = (x: number, y: number, halfWidth: number, halfDepth: number): Solid => ({ kind: "rect", x, y, halfWidth, halfDepth, turn: 0 })
const room = (): EncounterFloor => ({
  solids: [wall(10, -0.5, 11, 0.5), wall(-0.5, 10, 0.5, 11), wall(20.5, 10, 0.5, 11), wall(4.25, 20.5, 4.75, 0.5), wall(15.75, 20.5, 4.75, 0.5), { ...wall(10, 10, 2, 2), top: 3 }],
  doors: [[{ x: 10, y: 19 }, { x: 10, y: 22 }]],
  places: [{ id: "crate", label: "the crate", at: { x: 10, y: 10 } }, { id: "door", label: "the door", at: { x: 10, y: 20.5 } }],
  cast: [],
  party: [],
  spare: [],
})

test("Lyra goes to examine the crate and stands beside it, not in it", () => {
  const floor = scene("mystery-cargo")
  const crate = placeOf(floor, "crate")
  const thing = solidAt(floor.solids, crate)
  assert.ok(thing)
  const moved = takeMove({ floor, mover: lyra(inside), others: [], ask: { to: "crate" } })
  assert.ok(moved)
  assert.equal(solidAt(floor.solids, moved.at), undefined)
  // Within arm's reach of it, on her own side.
  assert.ok(edgeGap(thing, moved.at) >= 1 && edgeGap(thing, moved.at) <= 3, `${edgeGap(thing, moved.at)} feet off the crate`)
  assert.ok(sameSpace(floor, inside, moved.at))
})

test("one who stood on the crate as a scene ended is still in the cabin as the next begins", () => {
  const [was, now] = [scene("mystery-cargo"), scene("the-transaction")]
  const cast = [lyra(inside), ...was.cast.filter((member) => member.id.startsWith("npcs")).map((member) => npc(member.id, member.at))]
  const staged = new Map(placeCharacters(cast, was).map((one) => [one.id, one.position as Point]))
  const standing = new Map(staged).set("lyra", metres(5.2, -1.3))
  const after = placeCharacters(cast, now, { staged, standing }).find((one) => one.id === "lyra")?.position
  assert.ok(after && standable(now, after))
  assert.ok(sameSpace(now, inside, after), `${after.x / FEET_PER_METRE}, ${after.y / FEET_PER_METRE} is out of the cabin`)
  assert.ok(between(after, metres(5.2, -1.3)) <= 8)
})

test("one told to the doorway stands in it, though another is close by inside", () => {
  const floor = scene("the-transaction")
  const door = placeOf(floor, "cabinDoor")
  // Lyra stands 3.9 feet from the mark, as she did in play.
  const near = { x: door.x, y: door.y - 3.9 }
  const moved = takeMove({ floor, mover: { ...npc("silas", inside), sheet }, others: [lyra(near)], ask: { to: "cabinDoor" } })
  assert.ok(moved && between(moved.at, door) < 0.1, JSON.stringify(moved?.at))
})

test("behind a crate from a guard is its far side, and between a guard and a door is in the way", () => {
  const floor = room()
  const guard = { x: 10, y: 3 }
  const behind = standSpot({ floor, to: { x: 10, y: 10 }, walker: { x: 4, y: 4 }, stance: "behind", other: guard })
  assert.ok(behind && Math.abs(behind.x - 10) <= 1.5 && behind.y >= 13 && behind.y <= 15, JSON.stringify(behind))
  const kept = standSpot({ floor, to: { x: 4, y: 16 }, walker: { x: 16, y: 16 }, stance: "between", other: { x: 4, y: 4 }, others: [{ x: 4, y: 16 }, { x: 4, y: 4 }] })
  assert.ok(kept && between(kept, { x: 4, y: 10 }) <= 1.5, JSON.stringify(kept))
  const barred = standSpot({ floor, to: { x: 10, y: 20.5 }, walker: { x: 10, y: 14 }, stance: "blocking" })
  assert.ok(barred && between(barred, { x: 10, y: 20.5 }) < 0.1, JSON.stringify(barred))
})

test("a spot is found on the walker's side of a thing, and stays on its side of the wall", () => {
  const floor = room()
  const west = standSpot({ floor, to: { x: 10, y: 10 }, walker: { x: 3, y: 10 } })
  assert.ok(west && west.x < 8 && Math.abs(west.y - 10) <= 2, JSON.stringify(west))
  // A chest against the west wall is not stood at from the yard beyond it.
  const chest = { ...floor, solids: [...floor.solids, { ...wall(1, 10, 1, 1.5), top: 2 }] }
  const spot = standSpot({ floor: chest, to: { x: 1, y: 10 }, walker: { x: -10, y: 10 } })
  assert.ok(spot && spot.x > 0, JSON.stringify(spot))
  assert.equal(sameSpace(floor, { x: 10, y: 15 }, { x: 10, y: 25 }), false)
  assert.equal(sameSpace(floor, { x: 3, y: 3 }, { x: 17, y: 17 }), true)
})

test("two and three can stand at any named place of any set, dry and clear of walls and of each other", () => {
  const missed: string[] = []
  for (const file of readdirSync(new URL("sets/", PLANS))) {
    const set = plan(`sets/${file}`)
    const floor = floorFromMetres({ ...set, cast: [], party: [], spare: [] } as FloorPlanInMetres)
    for (const place of floor.places) {
      if (inWater(floor.water, place.at)) continue
      const others: Point[] = []
      for (let count = 0; count < 3; count++) {
        const spot = standSpot({ floor, to: place.at, walker: { x: place.at.x + 10, y: place.at.y + 10 }, others })
        const clear = spot && standable(floor, spot) && others.every((other) => between(other, spot) >= 3.4 || solidWallBetween(floor.solids, other, spot))
        if (!clear) missed.push(`${set.id} ${place.id} ${count}`)
        else others.push(spot)
      }
    }
  }
  assert.deepEqual(missed, [])
})

test("a move is made as the words say it: behind, blocking and between, turned to whom it is against", () => {
  const floor = room()
  const guard = npc("guard", { x: 10, y: 2 })
  const friend = npc("friend", { x: 3, y: 17 })
  const hero = lyra({ x: 3, y: 8 })
  const behind = takeMove({ floor, mover: hero, others: [guard, friend], ask: { to: "crate", stance: "behind", other: "guard" } })
  assert.ok(behind && behind.at.y >= 13 && between(behind.at, { x: 10, y: 14 }) <= 2.5, JSON.stringify(behind))
  assert.equal(behind.faces, "guard")
  const between_ = takeMove({ floor, mover: hero, others: [guard, friend], ask: { to: "friend", stance: "between", other: "guard" } })
  assert.ok(between_ && Math.abs(between(between_.at, guard.position) - between(between_.at, friend.position)) <= 5, JSON.stringify(between_))
  const barred = takeMove({ floor, mover: hero, others: [guard, friend], ask: { to: "door", stance: "blocking", other: "guard" } })
  assert.ok(barred && between(barred.at, { x: 10, y: 20.5 }) < 0.2, JSON.stringify(barred))
  // One who looks at the crate is turned to it.
  assert.equal(takeMove({ floor, mover: hero, others: [], ask: { to: "crate" } })?.faces, "crate")
})

test("one climbs onto a crate only when they mean to, and steps down off it as they go", () => {
  const floor = scene("the-transaction")
  const crate = placeOf(floor, "crate")
  const top = solidAt(floor.solids, crate)?.top as number
  const up = takeMove({ floor, mover: lyra(inside), others: [], ask: { to: "crate", constraint: { method: "climb", routeIntent: "explicit" } } })
  assert.ok(up && Math.abs((up.at.z ?? 0) - top) < 0.05 && standable(floor, up.at), JSON.stringify(up?.at))
  const down = takeMove({ floor, mover: lyra(up.at), others: [], ask: { to: "cabinDoor" } })
  assert.ok(down && !down.at.z && standable(floor, down.at) && between(down.at, placeOf(floor, "cabinDoor")) < 0.1, JSON.stringify(down?.at))
  // Feet that run out half way over it leave them at its edge, and a click in the middle of it does too.
  const short = takeMove({ floor, mover: lyra(inside), others: [], ask: { at: crate } })
  assert.ok(short && standable(floor, short.at), JSON.stringify(short?.at))
})
