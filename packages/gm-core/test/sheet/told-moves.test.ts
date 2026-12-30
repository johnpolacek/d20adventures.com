import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { z } from "zod"
import { applyOpening, applyToldMoves, IN_WATER, roundMoves, STAYS, stayedFrom, toldMoves } from "../../src/services/told-moves"
import { type EncounterFloor, type FloorPlanInMetres, floorFromMetres, placeCharacters } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { between, FEET_PER_METRE, inWater, type Point } from "../../src/sheet/space"
import { sameSpace, standable } from "../../src/sheet/stand-spot"
import type { TurnCharacter } from "../../src/types/adventure"

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../../../${path}`, import.meta.url), "utf8"))
const sheet = (read("content/settings/realm-of-myr/adventures/covert-cargo/characters/1749159962941.json") as { sheet: Sheet }).sheet
const floor: EncounterFloor = floorFromMetres({ ...read("packages/stage/src/plans/sets/realm-of-myr-mordava-river-pier.json"), ...read("packages/stage/src/plans/encounters/battle-on-the-boat.json") } as FloorPlanInMetres)
const metres = (x: number, z: number): Point => ({ x: x * FEET_PER_METRE, y: z * FEET_PER_METRE })
const someone = (id: string, type: "pc" | "npc", position: Point) => ({ id, name: id, type, sheet, hitPoints: 10, healthPercent: 100, position }) as unknown as TurnCharacter
const bank = metres(-2.35, 9.36)
const poppen = someone("poppen", "pc", bank)
const lyra = someone("lyra", "pc", metres(4.84, 1.2))
const silas = someone("silas", "npc", metres(5.2, 0.6))
const characters = [poppen, lyra, silas]
const by = { step: "roll" as const, character: "poppen" }

test("Poppen's leap falls short, and the engine has him in the river", () => {
  const went = applyToldMoves({ moves: [{ who: "poppen", to: IN_WATER }], characters, rollerId: "poppen", turn: { mode: "combat", characters }, floor, by })
  const at = went.characters[0].position as Point
  assert.ok(inWater(floor.water, at), JSON.stringify(at))
  assert.ok(between(at, bank) <= 15, `${between(at, bank)} feet from the bank`)
  assert.equal(went.beats.length, 1)
  assert.ok(went.beats[0].kind === "move" && went.beats[0].segments?.[0].method === "jump")
})

test("a fight's rules move everyone but the one who rolled, and no one moves another player's hero", () => {
  const moves = [{ who: "silas", to: "cabinDoor" }, { who: "lyra", to: "cabinDoor" }]
  const fight = applyToldMoves({ moves, characters, rollerId: "poppen", turn: { mode: "combat", characters }, floor, by })
  assert.deepEqual(fight.characters, characters)
  const calm = applyToldMoves({ moves, characters, rollerId: "poppen", turn: { mode: "exploration", characters }, floor, by })
  assert.deepEqual(calm.characters[1].position, lyra.position)
  const stood = calm.characters[2].position as Point
  assert.ok(standable(floor, stood) && between(stood, floor.places.find((place) => place.id === "cabinDoor")!.at) < 6)
})

test("the outcome is offered only who is here and where there is to go", () => {
  const offered = toldMoves({ characters, rollerId: "poppen", mode: "combat", floor })
  assert.ok(offered)
  const schema = z.object(offered.field)
  assert.ok(schema.parse({ moves: [{ who: "poppen", to: IN_WATER }] }).moves)
  // A name off the menu is dropped, and the outcome is told all the same.
  assert.equal(schema.parse({ moves: [{ who: "silas", to: IN_WATER }] }).moves, undefined)
  assert.match(offered.words, /cabinDoor/)
  assert.equal(toldMoves({ characters, rollerId: "poppen", mode: "combat" }), undefined)
})

test("a scene that goes on in the same place opens with each one where the round's end says, and else as it is staged", () => {
  const next = floorFromMetres({ ...read("packages/stage/src/plans/sets/realm-of-myr-mordava-river-pier.json"), ...read("packages/stage/src/plans/encounters/the-transaction.json") } as FloorPlanInMetres)
  const now = floorFromMetres({ ...read("packages/stage/src/plans/sets/realm-of-myr-mordava-river-pier.json"), ...read("packages/stage/src/plans/encounters/mystery-cargo.json") } as FloorPlanInMetres)
  const staged = (id: string) => now.cast.find((member) => member.id === id || member.name?.toLowerCase().startsWith(id))!.at
  const before = [
    { ...someone("1749159962941", "pc", metres(4.95, -0.3)), name: "Lyra Silvanus" },
    { ...someone("1749307435667", "pc", staged("poppen")), name: "Poppen Quickfoot" },
    { ...someone("npcs-1749181492795", "npc", staged("npcs-1749181492795")), name: "Silas" },
  ]
  const offered = roundMoves({ characters: before, mode: "exploration", floor: now, openings: [{ id: "the-transaction", title: "The Transaction", floor: next }] })
  assert.ok(offered)
  assert.match(offered.words, /the-transaction \(The Transaction\): 1749159962941 \(Lyra Silvanus\) stays /)
  const arriving = placeCharacters(before, next, stayedFrom(before, now))
  assert.deepEqual(applyOpening({ moves: undefined, arriving, before, floor: next }), arriving)
  const opened = applyOpening({ moves: [{ who: "npcs-1749181492795", to: "cabinDoor", stance: "blocking", against: "1749159962941" }, { who: "1749159962941", to: STAYS }], arriving, before, floor: next })
  const at = (id: string) => opened.find((character) => character.id === id)!.position as Point
  assert.ok(between(at("1749159962941"), metres(4.95, -0.3)) < 0.1)
  assert.ok(sameSpace(next, metres(4.95, -0.3), at("1749159962941")))
  const door = next.doors.find(([, outside]) => between(outside, next.places.find((place) => place.id === "cabinDoor")!.at) < 3)!
  assert.ok(between(at("npcs-1749181492795"), { x: (door[0].x + door[1].x) / 2, y: (door[0].y + door[1].y) / 2 }) < 0.5, "Silas stands in the doorway")
  assert.deepEqual(at("1749307435667"), arriving[1].position)
})
