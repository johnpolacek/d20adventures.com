import { hasFled, isAway, isDead } from "../utils/turn-actors"
import { type Afflicted, isHidden } from "./conditions"
import { featureImmunities } from "./late-rules"
import { areEnemies } from "./sides"
import { between, between2D, type Point, type Solid, type Standing } from "./space"

/**
 * The second half of Frightened (SRD 5.2.1): "You can't willingly move closer to the source of fear." The first half,
 * the Disadvantage, is ./conditions'.
 *
 * It is measured from where a move sets out. The ground nearer to the feared one than that is barred to the mover's own
 * walking, climbing, swimming, flying and leaping, as a wall would be, so they may back off or go round. It is no cover
 * and hides nothing. Nothing else is held back: a push, a turn a spell rules (`unwilling`), or a teleport, which crosses
 * no ground.
 *
 * Taro, Frightened of Malakor 35 feet off, runs for the vault behind him: he goes round no nearer than 35 feet, or
 * where there is no such way he stays where he is.
 */

type Mover = Afflicted & Standing

// A hair inside where they stand, so they are not themselves on barred ground.
const HAIR = 0.02

/**
 * Those a mover is Frightened of and may not go closer to: here, alive, and not hidden from them, since no one keeps
 * their distance from what they cannot find. None while an aura beside them shuts fear out (Aura of Courage).
 */
export function dreadedBy<T extends Mover>(mover: Mover, others: readonly T[]): T[] {
  const sources = new Set((mover.conditions ?? []).flatMap((entry) => (entry.id === "frightened" && entry.source ? [entry.source] : [])))
  if (!sources.size || !mover.position || featureImmunities(mover, [mover, ...others]).includes("frightened")) return []
  return others.filter((other) => !!other.id && sources.has(other.id) && !!other.position && !isDead(other) && !hasFled(other) && !isAway(other) && !(isHidden(other) && areEnemies(other, mover)))
}

/** The ground a mover's fear bars, as solid things for their route alone. */
export const dreadGround = (mover: Mover, others: readonly Mover[]): Solid[] =>
  dreadedBy(mover, others).flatMap((other): Solid[] => {
    const at = other.position as Point
    const radius = between2D(mover.position as Point, at) - HAIR
    return radius > 0 ? [{ id: `dread:${other.id}`, kind: "circle", x: at.x, y: at.y, radius, climbable: false }] : []
  })

/** The one a mover fears too much to go to a point: a goal nearer to them than the mover stands. `reach` is how far short of it they may stop. */
export const dreadHolds = <T extends Mover>(mover: Mover, others: readonly T[], goal: Point | undefined, reach = 0): T | undefined =>
  goal && dreadedBy(mover, others).find((other) => between(goal, other.position as Point) + reach < between(mover.position as Point, other.position as Point) - 0.5)

/** Whether a way takes a mover nearer to one they fear, at any point of it: down a rope, through a window, out of the air. */
export const dreadCrossed = (mover: Mover, others: readonly Mover[], path: readonly Point[]): boolean => path.some((point) => !!dreadHolds(mover, others, point))

/** Why they do not go, for the story and the player alike. */
export const dreadRuling = (mover: { name?: string }, feared: { name?: string }): { name: string; text: string } => ({
  name: "Frightened",
  text: `${mover.name ?? "They"} is Frightened of ${feared.name ?? "someone here"} and cannot willingly move closer to them.`,
})

/** One moved by something other than their own will: Command's word, or a flight the Fear spell sets the way of. */
export const unwilling = <T extends Afflicted>(mover: T): T => ({ ...mover, conditions: (mover.conditions ?? []).filter((entry) => entry.id !== "frightened") })
