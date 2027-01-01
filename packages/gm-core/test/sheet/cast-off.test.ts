import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { InScene } from "../../src/sheet/attack-roll"
import { castOff, crouched } from "../../src/sheet/cast-off"
import { floorFromMetres, type FloorPlanInMetres } from "../../src/sheet/placement"
import { between2D, type Point } from "../../src/sheet/space"
import { effectiveFloor } from "../../src/sheet/traversal"

// Silas means to cut Covert Cargo's tug loose. He goes to the line and crouches over it on one turn, and cuts it on the
// next. Left to a model, he stood over it for four rounds and never did.

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../../../${path}`, import.meta.url), "utf8"))
const SILAS = "npcs-1749181492795"
const LYRA = "1749159962941"
const floor = effectiveFloor(
  floorFromMetres({ ...read("packages/stage/src/plans/sets/realm-of-myr-mordava-river-pier.json"), ...read("packages/stage/src/plans/encounters/battle-on-the-boat.json") } as FloorPlanInMetres),
  {}
)
const line = floor.places.find((place) => place.id === "bow")!.at
const DOOR = { x: 17.06, y: 7.71 }
const silas = (position: Point, more: object = {}) => ({ ...read(`content/settings/realm-of-myr/npcs/${SILAS}.json`), id: SILAS, type: "npc", role: "enemy", position, ...more }) as InScene
const planned = (npc: InScene, going = true, present: InScene[] = []) => castOff({ npc, present: [npc, ...present], floor: floor as never, at: "bow", going })

test("he walks to the line and crouches over it, and cuts it on his next turn", () => {
  const first = planned(silas(DOOR))
  assert.ok(first && !first.cuts && first.move, "he walks")
  assert.ok(between2D(first.move.at, line) <= 5)
  const [over] = crouched([silas(first.move.at) as never], SILAS) as InScene[]
  assert.deepEqual(planned(over), { cuts: true })
  // Whoever chose that he should crouch there, and however badly hurt he is by then.
  assert.deepEqual(planned({ ...over, healthPercent: 10, hitPoints: 2 }, false), { cuts: true })
})

test("there already and not yet crouched, he gives the heroes their turn first", () => {
  assert.deepEqual(planned(silas(line)), { cuts: false })
})

test("with no reason to go, or hurt and not there yet, the turn is his own", () => {
  assert.equal(planned(silas(DOOR), false), undefined)
  assert.equal(planned(silas(DOOR, { healthPercent: 40, hitPoints: 8 })), undefined)
})

test("held, or pulled away from the line, he does not cut it", () => {
  const dodging = { turnEffects: [{ id: "dodging", by: SILAS, turns: 1 }] }
  assert.equal(planned(silas(line, { ...dodging, conditions: [{ id: "grappled", source: LYRA, span: "lasting" }] })), undefined)
  const away = planned(silas(DOOR, dodging))
  assert.ok(away && !away.cuts && away.move, "he goes back to it first")
  // With no steps left he cannot reach it this turn.
  assert.equal(planned(silas(DOOR, { movementUsed: 30 })), undefined)
})
