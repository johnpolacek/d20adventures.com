import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { hasCondition } from "../../src/sheet/conditions"
import { bonusActionRule } from "../../src/sheet/class-rules"
import { canUseJumpSpell, type Jumper, jumpDistances, resolveJump } from "../../src/sheet/jump"
import { takeMove } from "../../src/sheet/moves"
import type { EncounterFloor } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"

const falls = (...values: number[]) => {
  let i = 0
  return () => {
    const v = values[i++]
    if (v === undefined) throw new Error("No die left to roll.")
    return v
  }
}

function makeHero(opts: {
  id?: string
  name?: string
  str?: number
  dex?: number
  classId?: "fighter" | "monk"
  level?: number
  position?: { x: number; y: number }
  movementUsed?: number
  spellEffects?: Jumper["spellEffects"]
  turnEffects?: Jumper["turnEffects"]
  items?: Sheet["items"]
  conditions?: Jumper["conditions"]
}): Jumper & { type: string; featureUses?: Record<string, number> } {
  const sheet: Sheet = {
    species: "human",
    background: "acolyte",
    class: opts.classId ?? "fighter",
    level: opts.level ?? 3,
    abilityScores: {
      str: opts.str ?? 16,
      dex: opts.dex ?? 12,
      con: 14,
      int: 10,
      wis: 12,
      cha: 10,
    },
    classSkills: ["athletics", "acrobatics"],
    weapons: ["longsword"],
    ...(opts.items ? { items: opts.items } : {}),
  }
  return {
    id: opts.id ?? "hero",
    name: opts.name ?? "Branka",
    type: "player",
    sheet,
    ...(opts.position ? { position: opts.position } : { position: { x: 0, y: 0 } }),
    ...(opts.movementUsed !== undefined ? { movementUsed: opts.movementUsed } : {}),
    ...(opts.spellEffects ? { spellEffects: opts.spellEffects } : {}),
    ...(opts.turnEffects ? { turnEffects: opts.turnEffects } : {}),
    ...(opts.conditions ? { conditions: opts.conditions } : {}),
  }
}

describe("SRD 5.2.1 Long Jump & High Jump", () => {
  it("calculates running and standing Long Jump and High Jump distances and High Jump reach", () => {
    const branka = makeHero({ str: 16 }) // STR 16 (+3), Medium height 6 ft -> reach bonus 9 ft
    const d = jumpDistances(branka)
    assert.equal(d.longRunning, 16)
    assert.equal(d.longStanding, 8)
    assert.equal(d.highRunning, 6) // 3 + 3
    assert.equal(d.highStanding, 3)
    assert.equal(d.highReachRunning, 15) // 6 + 1.5 * 6
    assert.equal(d.highReachStanding, 12) // 3 + 1.5 * 6
    assert.equal(d.multiplier, 1)

    // Weak creature (STR 4, mod -3): High Jump floors at 0
    const weak = makeHero({ str: 4 })
    const dw = jumpDistances(weak)
    assert.equal(dw.highRunning, 0)
    assert.equal(dw.highStanding, 0)
    assert.equal(dw.longRunning, 4)
    assert.equal(dw.longStanding, 2)
  })

  it("executes running and standing Long Jumps, spending 1 ft movement per foot jumped", () => {
    const branka = makeHero({ str: 16, position: { x: 0, y: 0 } })
    const running = resolveJump({
      characters: [branka],
      moverId: "hero",
      kind: "long",
      to: { x: 20, y: 0 },
      runUpFeet: 10,
    })
    assert.equal(running.jumped, true)
    assert.equal(running.feet, 16) // capped at STR score 16
    assert.equal(running.movementCost, 26) // 10 run-up + 16 jump
    assert.deepEqual(running.at, { x: 16, y: 0 })
    assert.equal(running.characters[0].movementUsed, 26)

    const standing = resolveJump({
      characters: [branka],
      moverId: "hero",
      kind: "long",
      to: { x: 20, y: 0 },
      running: false,
    })
    assert.equal(standing.jumped, true)
    assert.equal(standing.feet, 8) // half STR score
    assert.equal(standing.movementCost, 8)
    assert.deepEqual(standing.at, { x: 8, y: 0 })
  })

  it("executes High Jumps with vertical reach and movement cost", () => {
    const branka = makeHero({ str: 18 }) // STR 18 (+4) -> running high jump 7 ft, reach 16 ft
    const res = resolveJump({
      characters: [branka],
      moverId: "hero",
      kind: "high",
      running: true,
    })
    assert.equal(res.jumped, true)
    assert.equal(res.feet, 7)
    assert.equal(res.reachFeet, 16)
    assert.equal(res.movementCost, 7)
  })

  it("supports the Jump spell: spend 10 ft movement to jump up to 30 ft, once per turn", () => {
    const branka = makeHero({
      str: 10,
      position: { x: 0, y: 0 },
      spellEffects: [{ spell: "jump", by: "ally", turns: 10 }],
    })
    assert.equal(canUseJumpSpell(branka), true)
    const first = resolveJump({
      characters: [branka],
      moverId: "hero",
      kind: "long",
      to: { x: 30, y: 0 },
      running: false,
    })
    assert.equal(first.jumped, true)
    assert.equal(first.usedJumpSpell, true)
    assert.equal(first.feet, 30)
    assert.equal(first.movementCost, 10)
    assert.deepEqual(first.at, { x: 30, y: 0 })
    // Second jump on the same turn cannot use Jump spell again
    assert.equal(canUseJumpSpell(first.characters[0]), false)
  })

  it("doubles jump distance via Monk Step of the Wind (Focus) and triples via Boots of Striding and Springing", () => {
    const monk = makeHero({ id: "monk", name: "Kira", classId: "monk", level: 3, str: 14 })
    const rule = bonusActionRule("step-of-the-wind-focus")!
    const step = rule.use({
      characters: [monk],
      actor: monk,
      action: { id: "step-of-the-wind-focus", name: "Step of the Wind", targeted: false },
      roll: falls(),
    })
    const boosted = step.characters[0] as Jumper
    const d = jumpDistances(boosted)
    assert.equal(d.multiplier, 2)
    assert.equal(d.longRunning, 28) // 14 * 2
    assert.equal(d.highRunning, 10) // (3 + 2) * 2

    const booted = makeHero({
      str: 12,
      items: [{ id: "boots-of-striding-and-springing", attuned: true }],
    })
    const db = jumpDistances(booted)
    assert.equal(db.multiplier, 3)
    assert.equal(db.longRunning, 36) // 12 * 3
    assert.equal(db.highRunning, 12) // (3 + 1) * 3
  })

  it("checks DC 10 Athletics to clear a low obstacle (<= 1/4 jump distance) and DC 10 Acrobatics for Difficult Terrain landing", () => {
    const branka = makeHero({ str: 16, dex: 12, position: { x: 0, y: 0 } })
    // Clear a 3-ft hedge on a 16-ft Long Jump (3 <= 4): d20=10 + 5 = 15 >= 10 -> clears!
    const cleared = resolveJump({
      characters: [branka],
      moverId: "hero",
      kind: "long",
      to: { x: 16, y: 0 },
      running: true,
      obstacleHeight: 3,
      d20: falls(10),
    })
    assert.equal(cleared.jumped, true)
    assert.equal(cleared.clearedObstacle, true)
    assert.deepEqual(cleared.at, { x: 16, y: 0 })

    // Fail the DC 10 Athletics check (d20=2 + 5 = 7 < 10) -> hits obstacle and stops short
    const hit = resolveJump({
      characters: [branka],
      moverId: "hero",
      kind: "long",
      to: { x: 16, y: 0 },
      running: true,
      obstacleHeight: 3,
      d20: falls(2),
    })
    assert.equal(hit.jumped, false)
    assert.equal(hit.clearedObstacle, false)
    assert.equal(hit.feet, 8)

    // Land in Difficult Terrain (fail DC 10 Acrobatics: d20=3 + 3 = 6 < 10 -> Prone!)
    const rough = resolveJump({
      characters: [branka],
      moverId: "hero",
      kind: "long",
      to: { x: 12, y: 0 },
      running: true,
      landsInDifficultTerrain: true,
      d20: falls(3),
    })
    assert.equal(rough.jumped, true)
    assert.equal(rough.landedProne, true)
    assert.equal(hasCondition(rough.characters[0], "prone"), true)
  })

  it("leaps across water via takeMove({ ask: { to, jump: 'long' } }) without paying Swimming extra cost", () => {
    const branka = makeHero({ str: 16, position: { x: 0, y: 0 } })
    const floor: EncounterFloor = {
      solids: [],
      doors: [],
      // 10-foot wide stream from x=3 to x=13
      water: [[{ x: 3, y: -20 }, { x: 13, y: -20 }, { x: 13, y: 20 }, { x: 3, y: 20 }]],
      places: [{ id: "far-bank", label: "Far Bank", at: { x: 15, y: 0 } }],
      cast: [],
      party: [],
      spare: [],
    }
    const jumped = takeMove({
      floor,
      mover: branka,
      others: [],
      ask: { to: "far-bank", jump: "long", running: true },
    })
    assert.ok(jumped)
    assert.deepEqual(jumped.at, { x: 15, y: 0 })
    // 10 feet of run-up and a foot for each foot jumped, not swimming's double.
    assert.ok(jumped.feet >= 20 && jumped.feet < 25, `${jumped.feet}`)
  })

  it("refuses jumping when cannotMove (Grappled)", () => {
    const held = makeHero({ conditions: [{ id: "grappled", source: "bandit" }] })
    const res = resolveJump({
      characters: [held],
      moverId: "hero",
      kind: "long",
      to: { x: 10, y: 0 },
      running: false,
    })
    assert.equal(res.jumped, false)
    assert.ok(res.problem?.includes("cannot jump"))
  })
})
