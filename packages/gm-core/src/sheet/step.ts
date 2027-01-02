import { z } from "zod"
import { hasFled, isAway, isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import { type Aware, type AwareFloor, knownTo } from "./awareness"
import { cannotMove, hideRolled, isHidden } from "./conditions"
import { dreadHolds } from "./dread"
import { bonusActionsOf, bonusRuleFor, usable } from "./features"
import type { HazardRuntimeState } from "./hazards-state"
import { type Moved, mayHide, moveBudget, onlookers, takeMove } from "./moves"
import type { EncounterFloor } from "./placement"
import { areEnemies } from "./sides"
import type { Lighting } from "./sight"
import { between, inWater, type Point, solidAt, spanThrough, surfaceElevationAt } from "./space"
import { standable, standSpot } from "./stand-spot"
import { activeSurfaces } from "./surface-reactions"
import { effectiveFloor, type EffectiveFloorContext } from "./traversal"
import { threatsAlong, type TraversalCreature, type TraversalMover, type TraversalSolveResult } from "./traversal-solver"

export { inWater } from "./space"

/**
 * A step a player takes by pointing at the scene, as in Baldur's Gate 3: walk here, jump there, go quietly. No game
 * master is asked. What it comes to is worked out here, by the same moves a hero's words make (./moves `takeMove`),
 * both to show it under the pointer and to take it, so the screen never offers what the engine refuses.
 */
export const stepCommandSchema = z.object({
  at: z.object({ x: z.number(), y: z.number(), z: z.number().optional() }),
  how: z.enum(["walk", "jump"]),
  /** The opening gone through, by its route's id: a window jumped in at. */
  via: z.string().max(200).optional(),
  /** Go quietly: the Hide action, with a Stealth check. */
  sneak: z.boolean().optional(),
})
export type StepCommand = z.infer<typeof stepCommandSchema>

/** How far a hero may walk at once beside their Speed when no fight is on: any set's whole floor. */
export const OUT_OF_FIGHT_FEET = 500
// How near the spot asked for a walk ends to have got there, in feet.
const THERE = 3

export type Stepping = TraversalMover & { name: string }

/** How a hero goes quietly: hidden as they are, hiding before they set off, or once they are there, and what it takes. */
export type Quiet = { when: "already" | "first" | "after"; spends?: "action" | "bonus"; bonus?: string }

export type Step =
  | {
      ok: true
      move: Moved
      /** Their feet run out before the spot asked for. */
      short?: true
      /** The feet left to them after it, in a fight. */
      left?: number
      /** Who may strike as they leave their reach. */
      threats: { id: string; name: string; at: Point }[]
      /** What is on the way: fire, ice, water to swim. */
      dangers: string[]
      quiet?: Quiet
    }
  | { ok: false; reason: string; /** They stand there now. */ here?: true }

/**
 * The spot a player points at, as the engine reads it: up on the level it lies on, else on the ground, where a low thing
 * under it is jumped onto. `height` is how high the scene stands there, in feet.
 */
export function pointedAt(floor: Pick<EncounterFloor, "levels">, at: { x: number; y: number }, height: number): Point {
  const level = surfaceElevationAt(floor, { ...at, z: Math.max(0, height) })
  return level > 0 ? { ...at, z: level } : { x: at.x, y: at.y }
}

/**
 * What any step of a hero's would come to, from what their player may know: the page's own floor, with the encounter's
 * rules and the game's state on it as the engine puts them, and nobody the hero has not noticed. The engine decides again
 * when the step is taken.
 */
export function stepper(args: {
  floor: AwareFloor
  hero: Stepping
  others: readonly Stepping[]
  fight: boolean
  encounterId?: string
  game?: Pick<EffectiveFloorContext, "hazards" | "worldObjects" | "worldState">
}): { floor: EncounterFloor; step: (command: StepCommand) => Step } {
  const { hero, encounterId, fight, game } = args
  const others = args.others.filter((other) => knownTo(hero as unknown as Aware, other as unknown as Aware))
  const { rules, lighting, ...bare } = args.floor
  const ground: EncounterFloor = { places: [], cast: [], party: [], spare: [], ...bare } as EncounterFloor
  const floor = effectiveFloor(ground, { encounterId, characters: [hero, ...others], ...game, ...(rules ? { encounter: { traversal: rules } } : {}) })
  return { floor, step: (command) => stepOf({ floor, hero, others, command, fight, ...(lighting ? { lighting } : {}), ...(game?.hazards ? { hazards: game.hazards } : {}), ...(encounterId ? { encounterId } : {}) }) }
}

type StepArgs = {
  floor: EncounterFloor
  hero: Stepping
  /** Everyone else here, as far as the one asking may know of them. */
  others: readonly Stepping[]
  command: StepCommand
  fight: boolean
  lighting?: Lighting
  hazards?: Partial<HazardRuntimeState>
  encounterId?: string
}

const no = (reason: string): Step => ({ ok: false, reason })
const watching = (hero: Stepping, others: readonly Stepping[]) =>
  others.filter((other) => areEnemies(other, hero) && !isDead(other) && !hasFled(other) && !isAway(other) && !isDown(other) && !isIncapacitated(other)).map((other) => other.id)

// What hiding takes in a fight: a Bonus Action for one who may hide with it (Cunning Action), else the Action. None is
// left when both are spent.
function hidingCost(hero: Stepping): Pick<Quiet, "spends" | "bonus"> | undefined {
  const cunning = hero.bonusActionUsed ? undefined : bonusActionsOf(hero as Parameters<typeof bonusActionsOf>[0]).find((action) => usable(action) && bonusRuleFor(hero as Parameters<typeof bonusRuleFor>[0], action.id)?.follow === "hide")
  if (cunning) return { spends: "bonus", bonus: cunning.id }
  return hero.actionUsed ? undefined : { spends: "action" }
}

/**
 * How the hero goes quietly to a spot. They hide where no enemy sees them: before they set off, or once they get there.
 * In plain sight at both ends there is no hiding, and who sees them is said.
 */
function quietly(args: StepArgs, at: Point): Quiet | { refused: string } {
  const { floor, hero, others, lighting } = args
  // One the scene opened on as hidden has thrown no Stealth yet, and throws it as they first move (./hiding).
  const hidden = isHidden(hero)
  if (hidden && hideRolled(hero)) return { when: "already" }
  const from = watching(hero, others)
  const seen = (spot: Point) => {
    const look = { floor, mover: hero, others, from, at: spot, ...(lighting ? { lighting } : {}) }
    return mayHide(look) ? [] : onlookers(look)
  }
  const [here, there] = [hero.position && !hidden ? seen(hero.position) : [], seen(at)]
  if (here.length && there.length) {
    const names = there.map((id) => others.find((other) => other.id === id)?.name ?? id)
    return { refused: `In plain sight of ${names.length > 2 ? `${names[0]} and ${names.length - 1} more` : names.join(" and ")}.` }
  }
  const cost = args.fight ? hidingCost(hero) : {}
  return cost ? { when: here.length ? "after" : "first", ...cost } : { refused: "No action left to hide with this turn." }
}

// What the ground does along the way, in a word each.
function dangersAlong(args: StepArgs, path: readonly Point[]): string[] {
  const { floor, hero, others } = args
  const surfaces =
    floor.hazards?.length || args.hazards?.surfaces?.length
      ? activeSurfaces({ floor, characters: [hero, ...others] as unknown as Parameters<typeof activeSurfaces>[0]["characters"], state: args.hazards, encounterId: args.encounterId })
      : []
  const found = new Set<string>()
  path.slice(1).forEach((to, index) => {
    for (const surface of surfaces) if (spanThrough(surface.shape, path[index], to) || solidAt([surface.shape], to)) found.add(surface.label)
    if (inWater(floor.water, to)) found.add("Water")
  })
  const end = path[path.length - 1]
  if (found.has("Water") && end && !end.z && inWater(floor.water, end)) {
    found.delete("Water")
    found.add("Ends in the Water")
  }
  return [...found]
}

/** What a step comes to, or why it cannot be taken. It changes nothing: `../services/hero-step` takes it. */
export function stepOf(args: StepArgs): Step {
  const { floor, hero, others, command, fight } = args
  const from = hero.position
  if (!from) return no("Not in the scene.")
  const budget = moveBudget(hero, others)
  if (budget <= 0) return no(cannotMove(hero) ? "Cannot move." : "No movement left this turn.")
  // One Frightened is told that is why, and not that there is no way (./dread).
  const dread = dreadHolds(hero, others, command.at)
  const afraid = dread && `Frightened of ${dread.name ?? "them"}. Cannot move closer.`
  // What the solver last made of the way.
  const told: TraversalSolveResult[] = []
  const base = {
    floor,
    mover: hero,
    others,
    ...(fight ? {} : { extra: OUT_OF_FIGHT_FEET }),
    ...(args.lighting ? { lighting: args.lighting } : {}),
    ...(args.hazards ? { hazards: args.hazards } : {}),
    ...(args.encounterId ? { encounterId: args.encounterId } : {}),
    solved: (result: TraversalSolveResult) => void told.push(result),
  }
  let move: Moved | undefined
  let goal: Point = command.at
  if (command.how === "jump") {
    move = takeMove({ ...base, ask: { at: goal, jump: "long", constraint: { method: "jump", routeIntent: "explicit", ...(command.via ? { viaLinkId: command.via } : {}) } } })
    if (!move) return no(afraid ?? told.at(-1)?.reason ?? "Too far to jump.")
  } else {
    const wet = inWater(floor.water, goal)
    const standing = others.flatMap((other) => (other.position && !isAway(other) && !isDead(other) ? [other.position] : []))
    if (!wet && !(standable(floor, goal) && standing.every((other) => between(other, goal) >= THERE))) goal = standSpot({ floor, to: goal, walker: from, others: standing }) ?? goal
    if (between(from, goal) < 1) return { ok: false, reason: "Already there.", here: true }
    // Round by land when there is a way, and into the water only when there is none.
    const walk = (allowSwim: boolean) => {
      told.length = 0
      const went = takeMove({ ...base, ask: { at: goal, constraint: { routeIntent: "flexible", allowSwim } } })
      const why = told.at(-1)
      const arrives = !!went && (between(went.at, goal) <= THERE || (why ? why.fullCost !== undefined && !why.blocked : true))
      return { went, arrives }
    }
    const dry = walk(wet)
    const swum = !dry.arrives && !wet && floor.water?.length ? walk(true) : undefined
    move = swum?.arrives ? swum.went : dry.went
    if (!move || (!dry.arrives && !swum?.arrives)) return no(afraid ?? "No way there.")
  }
  const path = [from, ...move.path]
  const quiet = command.sneak ? quietly(args, move.at) : undefined
  if (quiet && "refused" in quiet) return no(quiet.refused)
  // One who hid before they set off is not seen to go, and no one strikes at them.
  const unseen = quiet && quiet.when !== "after"
  const threats = fight && !unseen ? threatsAlong({ floor, mover: hero, others: others as readonly TraversalCreature[], path, ...(args.lighting ? { lighting: args.lighting } : {}) }) : []
  const short = command.how === "walk" && between(move.at, goal) > THERE
  return {
    ok: true,
    move,
    ...(short ? { short: true as const } : {}),
    ...(fight ? { left: Math.max(0, budget - move.feet) } : {}),
    threats: threats.map((threat) => ({ id: threat.id, name: threat.name, at: threat.leaveAt })),
    dangers: dangersAlong(args, path),
    ...(quiet ? { quiet } : {}),
  }
}
