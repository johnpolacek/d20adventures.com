import assert from "node:assert/strict"
import test from "node:test"
import { movesFor, UNARMED_MOVES, WEAPON_MOVES } from "./uses"

test("Shove, Grapple, and Unarmed Strike never fall back to weapon melee Swing", () => {
  assert.deepEqual(movesFor("impact", "Shove"), ["shove", "punch"])
  assert.deepEqual(movesFor("impact", "Grapple"), ["shove", "punch"])
  assert.deepEqual(movesFor("impact", "Unarmed Strike"), ["punch"])
  for (const using of ["Shove", "Grapple", "Unarmed Strike"]) {
    const kinds = movesFor("impact", using)
    assert.ok(!kinds.includes("melee"), `${using} should not fall back to melee Swing`)
    assert.ok(!WEAPON_MOVES.includes(kinds[0]), `${using} should not be treated as a weapon move`)
    assert.ok(UNARMED_MOVES.includes(kinds[0]), `${using} should be classified as an unarmed move`)
  }
})
