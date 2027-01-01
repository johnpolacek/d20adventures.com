import { isDown, isIncapacitated } from "../utils/turn-actors"
import { takeAction } from "./actions"
import type { InScene } from "./attack-roll"
import { hasCondition } from "./conditions"
import { hitPointsOf } from "./hit-points"
import { type Moved, takeMove } from "./moves"
import type { EncounterFloor } from "./placement"
import { BASE_REACH, between2D, inWater, type Point } from "./space"

/** What the story calls it when a boat's line is cut, which is how the round's end knows (../services/scene-judge-service). */
export const CAST_OFF = "Cast Off"

/**
 * The turn of one who means to cut a boat loose, where the encounter says so (../services/npc-turn-service `castsOff`).
 * A model told never to cut it on the turn he reached it stood over the line for four rounds and never did. So the engine
 * settles it: one turn to reach the line and crouch over it with the Dodge action, and the next to cut it, which leaves
 * the heroes a turn between.
 *
 * None where he is held or in the water, cannot act or cannot reach it this turn, or is Bloodied and may sooner run. The turn is then
 * his own to choose. Once he has crouched over the line he cuts it, whoever chose that he should go there.
 */
export function castOff(scene: { npc: InScene; present: readonly InScene[]; floor: EncounterFloor; at: string; going: boolean }): { cuts: true } | { cuts: false; move?: Moved } | undefined {
  const { npc, present, floor, at: place, going } = scene
  const line = floor.places.find(({ id }) => id === place)?.at
  if (!line || !npc.position || inWater(floor.water, npc.position) || isDown(npc) || isIncapacitated(npc) || hasCondition(npc, "grappled") || hasCondition(npc, "restrained")) return undefined
  const reaches = (at: Point) => between2D(at, line) <= BASE_REACH
  const there = reaches(npc.position)
  if (there && npc.turnEffects?.some((effect) => effect.id === "dodging" && effect.by === npc.id)) return { cuts: true }
  const health = hitPointsOf(npc)
  if (!going || (health && health.current * 2 <= health.maximum)) return undefined
  if (there) return { cuts: false }
  const others = present.filter((other) => other.id !== npc.id)
  const move = takeMove({ floor, mover: npc as Parameters<typeof takeMove>[0]["mover"], others: others as Parameters<typeof takeMove>[0]["others"], ask: { to: place } })
  return move && reaches(move.at) ? { cuts: false, move } : undefined
}

/** Him crouched over the line: the Dodge action, which also tells his next turn that he was there. */
export const crouched = <T extends Parameters<typeof takeAction>[0][number]>(characters: readonly T[], id: string): T[] => takeAction(characters, id, { action: "dodge" }).characters
