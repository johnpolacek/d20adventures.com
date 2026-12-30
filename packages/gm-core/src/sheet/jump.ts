import { type Check, checkBonus, type CheckResult, resolveCheck, type Roller } from "./check"
import { movementEffects } from "./actions"
import { type Afflicted, cannotMove, withCondition } from "./conditions"
import { blockOf } from "./blocks"
import { deriveSheet } from "./derive"
import { floorAreas, floorInPlay, roughGround } from "./floor-areas"
import { isActive } from "./items"
import { spellJumpBonus } from "./late-rules"
import { shapeOf } from "./shape"
import { between, type Floor, heightOf, movementBudgetOf, type Point, sizeOf, solidAt, spanThrough, standingRoom, type Standing } from "./space"
import type { SpellEffect, TurnEffect } from "./turn-effect"

/**
 * SRD 5.2.1 Jumping rules (Long Jump, p. 184–185; High Jump, p. 184):
 * - Long Jump: horizontally up to Strength score in feet after moving at least 10 feet on foot immediately before
 *   the jump; half that distance (rounded down) from a standing start. Each foot jumped costs 1 foot of movement.
 *   Landing in Difficult Terrain requires a DC 10 Dexterity (Acrobatics) check or the Prone condition.
 *   Clearing a low obstacle (no taller than a quarter of the jump's distance) requires a DC 10 Strength (Athletics) check.
 * - High Jump: vertically 3 + Strength modifier feet (minimum 0) after a 10-foot run-up; half that distance standing.
 *   Each foot jumped costs 1 foot of movement. Reach equals jump height + 1.5 × creature height.
 * - Jump spell: once on each turn, spend 10 feet of movement to jump up to 30 feet.
 * - Monk Step of the Wind (Focus): doubles jump distance for the turn.
 * - Boots of Striding and Springing: triples jump distance while worn and attuned.
 */

export type JumpKind = "long" | "high"

export type Jumper = Afflicted &
  Roller &
  Standing & {
    id: string
    name: string
    turnEffects?: readonly TurnEffect[]
    spellEffects?: readonly SpellEffect[]
    movementUsed?: number
  }

export type JumpDistances = {
  longRunning: number
  longStanding: number
  highRunning: number
  highStanding: number
  /** Height plus 1.5× creature height for a running High Jump. */
  highReachRunning: number
  /** Height plus 1.5× creature height for a standing High Jump. */
  highReachStanding: number
  /** Multiplier applied from Step of the Wind (×2) or Boots of Striding and Springing (×3). */
  multiplier: number
  /** Maximum feet available via the Jump spell (30 ft for 10 ft movement, once per turn), or 0. */
  jumpSpellFeet: number
}

export type JumpResult<T extends Jumper = Jumper> = {
  characters: T[]
  jumped: boolean
  kind: JumpKind
  feet: number
  movementCost: number
  at?: Point
  /** For High Jump: total vertical reach (jump height + 1.5× creature height). */
  reachFeet?: number
  usedJumpSpell?: boolean
  clearedObstacle?: boolean
  landedProne?: boolean
  checks: { purpose: "obstacle" | "difficult-terrain"; check: Check; result: CheckResult }[]
  fact: string
  problem?: string
}

const JUMP_SPELL_FEET = 30
const JUMP_SPELL_COST = 10
const OBSTACLE_DC = 10
const LANDING_DC = 10
const OBSTACLE_CHECK: Check = { kind: "skill", skill: "athletics" }
const LANDING_CHECK: Check = { kind: "skill", skill: "acrobatics" }

const rounded = (point: Point): Point => ({ x: Math.round(point.x * 100) / 100 + 0, y: Math.round(point.y * 100) / 100 + 0 })

/** A creature's Strength score, from its Wild Shape, hero sheet, or NPC stat block (defaults to 10). */
export function strengthScoreOf(character: Roller): number {
  const shape = shapeOf(character)
  if (shape) return shape.abilities.str.score
  if (character.sheet) return deriveSheet(character.sheet).abilityScores.str
  if (character.type === "npc") return blockOf(character)?.abilities.str.score ?? 10
  return 10
}

/** A creature's Strength modifier, from its Wild Shape, hero sheet, or NPC stat block. */
export function strengthModifierOf(character: Roller): number {
  return Math.floor((strengthScoreOf(character) - 10) / 2)
}

/** Jump distance multiplier active on the creature: Step of the Wind (×2), Boots of Striding and Springing (×3). */
export function jumpMultiplier(character: Pick<Jumper, "sheet" | "turnEffects">): number {
  let mult = 1
  if (character.turnEffects?.some((effect) => effect.id === "step-of-the-wind")) mult *= 2
  const sheet = character.sheet
  if (sheet?.items?.some((entry) => entry.id === "boots-of-striding-and-springing" && isActive(sheet, entry))) mult *= 3
  return mult
}

/** Whether the Jump spell's once-per-turn 30-foot leap (for 10 feet of movement) is currently available. */
export function canUseJumpSpell(character: Pick<Jumper, "spellEffects" | "turnEffects">): boolean {
  if (spellJumpBonus(character) <= 0) return false
  return !character.turnEffects?.some((effect) => effect.id === "jump-spell-used")
}

/** Compute a creature's SRD 5.2.1 Long Jump and High Jump capabilities. */
export function jumpDistances(character: Pick<Jumper, "sheet" | "type" | "statBlock" | "size" | "spellEffects" | "turnEffects">): JumpDistances {
  const str = strengthScoreOf(character)
  const strMod = Math.floor((str - 10) / 2)
  const mult = jumpMultiplier(character)
  const longRunning = Math.max(0, str * mult)
  const longStanding = Math.floor(str / 2) * mult
  const baseHigh = Math.max(0, 3 + strMod)
  const highRunning = baseHigh * mult
  const highStanding = Math.floor(baseHigh / 2) * mult
  const creatureHeight = heightOf(sizeOf(character))
  const reachBonus = Math.round(creatureHeight * 1.5 * 10) / 10
  return {
    longRunning,
    longStanding,
    highRunning,
    highStanding,
    highReachRunning: Math.round((highRunning + reachBonus) * 10) / 10,
    highReachStanding: Math.round((highStanding + reachBonus) * 10) / 10,
    multiplier: mult,
    jumpSpellFeet: canUseJumpSpell(character) ? JUMP_SPELL_FEET : 0,
  }
}

/**
 * Resolve an SRD 5.2.1 Long Jump or High Jump for `moverId`.
 * - Enforces movement budget (`moveBudget`) and `cannotMove`.
 * - Supports running (>= 10 ft run-up) vs standing starts, Jump spell (10 ft movement for up to 30 ft leap),
 *   Step of the Wind (×2), and Boots of Striding and Springing (×3).
 * - For Long Jumps over a `floor`, leaps across water and low obstacles (top <= distance / 4) without swimming
 *   or climbing penalties, stopping before walls taller than a quarter of the jump distance.
 * - Rolls DC 10 Strength (Athletics) to clear a low obstacle and DC 10 Dexterity (Acrobatics) on landing in
 *   Difficult Terrain (explicit or from floor spell areas like Web/Grease), knocking Prone on failure.
 */
export function resolveJump<T extends Jumper>(args: {
  characters: readonly T[]
  moverId: string
  kind: JumpKind
  /** Requested jump distance in feet. Defaults to straight distance to `to`, or the character's max jump. */
  distance?: number
  /** Target landing point for a Long Jump (leaps along the line from current position toward `to`). */
  to?: Point
  /** Whether the mover has already moved at least 10 feet on foot immediately before the jump. */
  running?: boolean
  /** Extra feet of run-up spent as part of this jump (e.g. 10 to qualify for a running jump from rest). */
  runUpFeet?: number
  /** Explicit low obstacle height in feet (Long Jump only). Ignored if > distance / 4 (too tall). */
  obstacleHeight?: number
  /** Explicit Difficult Terrain landing flag (also auto-detected from spell floor areas at the landing spot). */
  landsInDifficultTerrain?: boolean
  /** Encounter floor for obstacle and landing checks. */
  floor?: Floor
  /** Whether to spend the Jump spell's once-per-turn 30 ft leap (defaults to auto-use when needed and active). */
  useJumpSpell?: boolean
  /** Optional pre-computed remaining movement budget (defaults to `movementBudgetOf` minus `movementUsed`). */
  budget?: number
  d20?: () => number
  roll?: (sides: number) => number
}): JumpResult<T> {
  const characters = [...args.characters]
  const mover = characters.find((character) => character.id === args.moverId)
  const fail = (problem: string): JumpResult<T> => ({
    characters,
    jumped: false,
    kind: args.kind,
    feet: 0,
    movementCost: 0,
    checks: [],
    fact: problem,
    problem,
  })
  if (!mover) return fail("The jumping character is no longer here.")
  if (cannotMove(mover)) return fail(`${mover.name} cannot move and cannot jump.`)

  const others = characters.filter((character) => character.id !== mover.id)
  const effects = movementEffects(mover, characters as Parameters<typeof movementEffects>[1])
  const fullBudget = movementBudgetOf(mover, { ...effects, dash: effects.dashed })
  const remaining = args.budget ?? Math.max(0, fullBudget - Math.max(0, mover.movementUsed ?? 0))
  if (remaining <= 0) return fail(`${mover.name} has no movement remaining to jump.`)

  const runUp = Math.max(0, args.runUpFeet ?? 0)
  if (runUp > remaining) return fail(`${mover.name} does not have ${runUp} feet of movement for a run-up.`)
  const hasRunUp = Boolean(args.running) || runUp >= 10
  const budgetAfterRunUp = remaining - runUp

  const caps = jumpDistances(mover)
  const normalMax =
    args.kind === "long"
      ? hasRunUp
        ? caps.longRunning
        : caps.longStanding
      : hasRunUp
        ? caps.highRunning
        : caps.highStanding

  const from = mover.position
  const requested =
    args.distance !== undefined
      ? Math.max(0, args.distance)
      : args.kind === "long" && from && args.to
        ? between(from, args.to)
        : normalMax

  // Decide whether the Jump spell applies: spend 10 ft of movement to jump up to 30 ft (once per turn).
  const spellReady = caps.jumpSpellFeet > 0 && budgetAfterRunUp >= JUMP_SPELL_COST
  const wantsSpell =
    spellReady &&
    (args.useJumpSpell === true ||
      (args.useJumpSpell !== false && (requested > normalMax || requested > budgetAfterRunUp)))

  const maxLeap = wantsSpell ? Math.max(normalMax, caps.jumpSpellFeet) : normalMax
  const maxByMovement = wantsSpell ? JUMP_SPELL_FEET : budgetAfterRunUp
  const actualFeet = Math.floor(Math.min(requested, maxLeap, maxByMovement))

  if (actualFeet <= 0) {
    return fail(`${mover.name} cannot jump any distance${!hasRunUp && normalMax === 0 ? " from a standing start" : ""}.`)
  }

  const movementCost = runUp + (wantsSpell ? JUMP_SPELL_COST : actualFeet)
  const checks: JumpResult<T>["checks"] = []
  const d20 = args.d20 ?? (() => 10)
  const roll = args.roll ?? ((sides: number) => Math.ceil(sides / 2))

  // High Jump resolves vertically (no horizontal displacement unless paired with a separate move).
  if (args.kind === "high") {
    const reachFeet = Math.round((actualFeet + heightOf(sizeOf(mover)) * 1.5) * 10) / 10
    const nextEffects: TurnEffect[] = wantsSpell
      ? [...(mover.turnEffects ?? []), { id: "jump-spell-used", by: mover.id, turns: 1 }]
      : [...(mover.turnEffects ?? [])]
    const updated: T = {
      ...mover,
      movementUsed: (mover.movementUsed ?? 0) + movementCost,
      ...(wantsSpell ? { turnEffects: nextEffects } : {}),
    }
    return {
      characters: characters.map((character) => (character.id === mover.id ? updated : character)),
      jumped: true,
      kind: "high",
      feet: actualFeet,
      movementCost,
      ...(from ? { at: { ...from } } : {}),
      reachFeet,
      ...(wantsSpell ? { usedJumpSpell: true } : {}),
      checks,
      fact: `${mover.name} makes a ${hasRunUp ? "running" : "standing"} High Jump of ${actualFeet} feet (reaching ${reachFeet} feet high, spending ${movementCost} feet of movement${wantsSpell ? " via Jump" : ""}).`,
    }
  }

  // Long Jump: check obstacle height & floor geometry along the jump arc.
  const floor = args.floor ? floorInPlay(args.floor, characters) : undefined
  let landing: Point | undefined = from ? { ...from } : undefined
  let jumpedFeet = actualFeet
  let obstacleHeight = args.obstacleHeight ?? 0
  let hitObstacle = false
  let clearedObstacle: boolean | undefined

  if (from && args.to) {
    const gap = between(from, args.to)
    const dirX = gap > 0 ? (args.to.x - from.x) / gap : 1
    const dirY = gap > 0 ? (args.to.y - from.y) / gap : 0
    const intended: Point = { x: from.x + dirX * actualFeet, y: from.y + dirY * actualFeet }
    const maxClearable = actualFeet / 4

    // Check floor solids along the jump arc: walls taller than maxClearable block; low solids <= maxClearable trigger obstacle check.
    if (floor) {
      let stopDist = actualFeet
      for (const solid of floor.solids) {
        const span = spanThrough(solid, from, intended)
        if (!span) continue
        if (solid.top === undefined || solid.top > maxClearable) {
          stopDist = Math.min(stopDist, Math.max(0, span[0] * actualFeet))
        } else {
          obstacleHeight = Math.max(obstacleHeight, solid.top)
        }
      }
      if (stopDist < jumpedFeet) {
        jumpedFeet = Math.floor(stopDist)
      }
    }
    landing = rounded({ x: from.x + dirX * jumpedFeet, y: from.y + dirY * jumpedFeet })
    if (floor) {
      const othersPos = others.flatMap((other) => (other.position ? [other.position] : []))
      landing = rounded(standingRoom(floor.solids, othersPos, from, landing))
    }
  }

  // Low obstacle check (SRD 5.2.1, p. 185): no taller than 1/4 jump distance -> DC 10 STR (Athletics) check.
  if (obstacleHeight > 0) {
    const maxClearable = actualFeet / 4
    if (obstacleHeight > maxClearable) {
      hitObstacle = true
      clearedObstacle = false
    } else {
      const result = resolveCheck({
        dice: [d20()],
        bonus: checkBonus(mover, OBSTACLE_CHECK),
        dc: OBSTACLE_DC,
      })
      checks.push({ purpose: "obstacle", check: OBSTACLE_CHECK, result })
      clearedObstacle = result.success
      if (!result.success) hitObstacle = true
    }
  }

  if (hitObstacle) {
    // Hitting the obstacle halts the jump halfway (or before the obstacle) and still spends the movement attempted.
    const stoppedFeet = Math.floor(jumpedFeet / 2)
    if (from && args.to) {
      const gap = between(from, args.to)
      const dirX = gap > 0 ? (args.to.x - from.x) / gap : 1
      const dirY = gap > 0 ? (args.to.y - from.y) / gap : 0
      landing = rounded({ x: from.x + dirX * stoppedFeet, y: from.y + dirY * stoppedFeet })
    }
    const nextEffects: TurnEffect[] = wantsSpell
      ? [...(mover.turnEffects ?? []), { id: "jump-spell-used", by: mover.id, turns: 1 }]
      : [...(mover.turnEffects ?? [])]
    const updated: T = {
      ...mover,
      ...(landing ? { position: landing } : {}),
      movementUsed: (mover.movementUsed ?? 0) + movementCost,
      ...(wantsSpell ? { turnEffects: nextEffects } : {}),
    }
    const obstacleCheck = checks.find((entry) => entry.purpose === "obstacle")?.result
    const reason = obstacleCheck
      ? `fails the DC ${OBSTACLE_DC} Strength (Athletics) check (${obstacleCheck.total}) and hits the ${obstacleHeight}-foot obstacle`
      : `cannot clear the ${obstacleHeight}-foot obstacle (taller than a quarter of the ${actualFeet}-foot jump)`
    return {
      characters: characters.map((character) => (character.id === mover.id ? updated : character)),
      jumped: false,
      kind: "long",
      feet: stoppedFeet,
      movementCost,
      ...(landing ? { at: landing } : {}),
      ...(wantsSpell ? { usedJumpSpell: true } : {}),
      clearedObstacle: false,
      checks,
      fact: `${mover.name} attempts a ${actualFeet}-foot Long Jump, but ${reason}.`,
    }
  }

  // Landing in Difficult Terrain check (SRD 5.2.1, p. 185): DC 10 DEX (Acrobatics) or Prone.
  const rough = roughGround(floorAreas(characters))
  const inRough = Boolean(args.landsInDifficultTerrain) || (landing !== undefined && Boolean(solidAt(rough.map((entry) => entry.shape), landing)))
  let landedProne = false
  let updatedMover: T = {
    ...mover,
    ...(landing ? { position: landing } : {}),
    movementUsed: (mover.movementUsed ?? 0) + movementCost,
    ...(wantsSpell
      ? { turnEffects: [...(mover.turnEffects ?? []), { id: "jump-spell-used", by: mover.id, turns: 1 }] }
      : {}),
  }

  if (inRough) {
    const result = resolveCheck({
      dice: [d20()],
      bonus: checkBonus(updatedMover, LANDING_CHECK),
      dc: LANDING_DC,
    })
    checks.push({ purpose: "difficult-terrain", check: LANDING_CHECK, result })
    if (!result.success) {
      const proned = withCondition(updatedMover, { id: "prone", span: "turn" }, { acted: true, present: characters })
      updatedMover = proned.character
      landedProne = proned.given
    }
  }

  const parts: string[] = [
    `${mover.name} makes a ${hasRunUp ? "running" : "standing"} Long Jump of ${jumpedFeet} feet (spending ${movementCost} feet of movement${wantsSpell ? " via Jump" : ""})`,
  ]
  if (clearedObstacle) parts.push("clearing the low obstacle")
  if (inRough) parts.push(landedProne ? "landing in Difficult Terrain and falling Prone" : "keeping their footing in Difficult Terrain")

  return {
    characters: characters.map((character) => (character.id === mover.id ? updatedMover : character)),
    jumped: true,
    kind: "long",
    feet: jumpedFeet,
    movementCost,
    ...(landing ? { at: landing } : {}),
    ...(wantsSpell ? { usedJumpSpell: true } : {}),
    ...(clearedObstacle !== undefined ? { clearedObstacle } : {}),
    ...(inRough ? { landedProne } : {}),
    checks,
    fact: `${parts.join(", ")}.`,
  }
}
