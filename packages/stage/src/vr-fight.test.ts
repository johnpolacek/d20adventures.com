import assert from "node:assert/strict"
import test from "node:test"
import { type Fighter, fightRound } from "./vr-fight"

const at = (id: string, side: Fighter["side"], x: number, z = 0): Fighter => ({ id, side, x, z })

test("everyone acts once in a round, hero and foe in turn, against the nearest of the other side", () => {
  const round = fightRound([at("branka", "party", 0), at("lyra", "party", 10), at("cultist", "foe", 1), at("undead", "foe", 9), at("assassin", "foe", 4)])
  assert.deepEqual(round, [
    { from: "branka", to: "cultist" },
    { from: "cultist", to: "branka" },
    { from: "lyra", to: "undead" },
    { from: "undead", to: "lyra" },
    { from: "assassin", to: "branka" },
  ])
})

test("there is no round with one side missing", () => {
  assert.deepEqual(fightRound([at("branka", "party", 0), at("lyra", "party", 1)]), [])
  assert.deepEqual(fightRound([]), [])
})
