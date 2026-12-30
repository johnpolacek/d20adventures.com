import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { misplaced, misplacedLine } from "../../src/sheet/misplaced"
import { type EncounterFloor, type FloorPlanInMetres, floorFromMetres } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { FEET_PER_METRE, inWater, type Point, solidAt } from "../../src/sheet/space"
import { moveBeats } from "../../src/story/beats"
import type { TurnCharacter } from "../../src/types/adventure"

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../../../${path}`, import.meta.url), "utf8"))
const sheet = (read("content/settings/realm-of-myr/adventures/covert-cargo/characters/1749159962941.json") as { sheet: Sheet }).sheet
const floor: EncounterFloor = floorFromMetres({ ...read("packages/stage/src/plans/sets/realm-of-myr-mordava-river-pier.json"), ...read("packages/stage/src/plans/encounters/battle-on-the-boat.json") } as FloorPlanInMetres)
const metres = (x: number, z: number): Point => ({ x: x * FEET_PER_METRE, y: z * FEET_PER_METRE })
const someone = (id: string, position: Point, more: object = {}) => ({ id, name: id, type: "pc", sheet, hitPoints: 10, healthPercent: 100, position, ...more }) as unknown as TurnCharacter
const crate = floor.places.find((place) => place.id === "crate")!.at
const bank = metres(-2.35, 9.36)
// The nearest open water to the bank Poppen leaps from.
const river = Array.from({ length: 30 }, (_, far) => Array.from({ length: 24 }, (_, turn) => ({ x: bank.x + Math.sin((turn * Math.PI) / 12) * far, y: bank.y + Math.cos((turn * Math.PI) / 12) * far })))
  .flat()
  .find((point) => inWater(floor.water, point) && !solidAt(floor.solids, point)) as Point
const kinds = (characters: TurnCharacter[], more: Partial<Parameters<typeof misplaced>[0]> = {}) => misplaced({ floor, characters, ...more }).map((spot) => `${spot.id} ${spot.kind}`)

test("Lyra in the middle of the crate is found, and Lyra on top of it is not", () => {
  assert.ok(solidAt(floor.solids, crate))
  assert.deepEqual(kinds([someone("lyra", crate)]), ["lyra solid"])
  assert.match(misplacedLine(misplaced({ floor, characters: [someone("lyra", crate)] })[0]), /^lyra stands in /)
  assert.deepEqual(kinds([someone("lyra", { ...crate, z: 3.35 })]), [])
})

test("one in the river is out of place only when nothing put them there", () => {
  const lyra = someone("lyra", river)
  assert.deepEqual(kinds([lyra]), ["lyra water"])
  assert.deepEqual(kinds([lyra], { story: moveBeats({ step: "roll", character: "lyra" }, "lyra", [bank, river]) }), [])
  assert.deepEqual(kinds([lyra], { before: [lyra] }), [])
  // Reinhard shoved her out of the cabin window.
  const shove = (target: string) => [{ kind: "feature" as const, by: { step: "npc" as const, character: "reinhard" }, character: "reinhard", name: "Shove", text: "Reinhard uses Shove.", target }]
  assert.deepEqual(kinds([lyra], { story: shove("lyra"), before: [someone("lyra", bank)] }), [])
  assert.deepEqual(kinds([lyra], { story: shove("poppen"), before: [someone("lyra", bank)] }), ["lyra water"])
  assert.deepEqual(kinds([lyra], { before: [someone("lyra", bank)] }), ["lyra water"])
})

test("two on one spot are found once, and the dead and the gone are not counted", () => {
  const at = metres(4.84, 1.2)
  assert.deepEqual(kinds([someone("lyra", at), someone("silas", { x: at.x + 1, y: at.y })]), ["lyra crowded"])
  assert.deepEqual(kinds([someone("lyra", at), someone("silas", { x: at.x + 1, y: at.y }, { hitPoints: 0, dead: true })]), [])
  assert.deepEqual(kinds([someone("lyra", at), someone("silas", { x: at.x + 5, y: at.y })]), [])
})

test("no encounter opens with its cast out of place", () => {
  assert.deepEqual(misplaced({ floor, characters: floor.cast.map((member) => someone(member.id, member.at)) }), [])
})
