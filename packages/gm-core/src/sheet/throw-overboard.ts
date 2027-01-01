import { isDown, isIncapacitated } from "../utils/turn-actors"
import type { RequiredAttack, RequiredFeature } from "../validations/roll-requirement-schema"
import { type Attack, attacksOf, averageDamage } from "./attack"
import { attackAfter, attackRequirement, type InScene } from "./attack-roll"
import { type Check, checkBonus, combineModes } from "./check"
import { checkModesFrom, hasCondition, isCharmedBy, isHidden, saveFailedBy } from "./conditions"
import { hitOdds, saveOdds } from "./hit-odds"
import { hitPointsOf } from "./hit-points"
import { aboard } from "./drift"
import { shovedTo } from "./floor-areas"
import { strengthAndProficiency } from "./hit-riders"
import { bestSave, canHold, type HoldId, holdBarred, PUSH_FEET, shovedOut, waysOut } from "./holds"
import { type Moved, moveBudget, takeMove } from "./moves"
import type { EncounterFloor } from "./placement"
import { saveBonusFor, saveModesFor } from "./spell-effects"
import type { Lighting } from "./sight"
import { BASE_REACH, between2D, feetBetween, inWater, type Point, solidWallBetween, walkOver } from "./space"
import { standable } from "./stand-spot"

/**
 * The turn of one who means to put another overboard, where the encounter says so (../services/npc-turn-service
 * `throwsOverboard`). A model left to choose shoved from the wrong side: in a played game Reinhard stood between Lyra
 * and the window, pushed her 5 feet inboard, and the story told her out of it. So the engine settles the turn:
 *
 * 1. Shove, where there is a spot in reach of his movement to shove them over from. Ashore, that is one the 5 feet of
 *    a push puts them in the water from, off a pier or a bank. With hold of them aboard, he hauls them round to it. One who is down is heaved over, since they fail the save outright.
 * 2. Otherwise, within reach of them, whichever should take fewer turns: to seize them, haul them round and shove, or
 *    to strike them down and heave them over.
 *
 * None where he cannot lay a hand on them this turn, does not know where they are, is Charmed by them, or is Bloodied
 * and may sooner run. The turn is then his own to choose.
 */
export type Overboard = {
  how: "shove" | "grab" | "strike"
  /** What he does, for the game master who tells it. */
  summary: string
  /** The turn as the read of a told one would give it (../services/roll-requirement-service `TurnReading`). */
  reading: { roll: RequiredAttack | null; move?: Moved; feature?: RequiredFeature }
}

type Scene = { npc: InScene; target: InScene; present: readonly InScene[]; floor: EncounterFloor; lighting?: Lighting }

// How many spots a turn is tried from, the nearest first: each is a walk worked out over the floor.
const TRIES = 6
const TURNS_ROUND = 16
const ringOf = (at: Point, feet = BASE_REACH): Point[] =>
  Array.from({ length: TURNS_ROUND }, (_, i) => ({ x: at.x + feet * Math.cos((2 * Math.PI * i) / TURNS_ROUND), y: at.y + feet * Math.sin((2 * Math.PI * i) / TURNS_ROUND) }))
const nearest = (from: Point, spots: readonly Point[]) => [...spots].sort((a, b) => between2D(a, from) - between2D(b, from))

const holds = (npc: InScene, target: InScene) => !!target.conditions?.some((entry) => entry.id === "grappled" && entry.source === npc.id)

/** Whether he can lay a hand on them from a spot: within 5 feet, with no wall between. */
function touches({ npc, target, floor }: Scene, at: Point): boolean {
  const feet = feetBetween({ ...npc, position: at }, target)
  return feet !== undefined && feet <= BASE_REACH && !!target.position && !solidWallBetween(floor.solids, at, target.position)
}

const others = ({ npc, present }: Scene) => present.filter((other) => other.id !== npc.id)
const walk = (scene: Scene, ask: NonNullable<Parameters<typeof takeMove>[0]["ask"]>, close?: { target: string; reach: number }) =>
  takeMove({ floor: scene.floor, mover: scene.npc as Parameters<typeof takeMove>[0]["mover"], others: others(scene) as Parameters<typeof takeMove>[0]["others"], ask, ...(close ? { close } : {}) })

/** The move, if any, to a spot he can shove them over from. None where there is no such spot this turn. */
function shoveFrom(scene: Scene): { move?: Moved } | undefined {
  const { npc, target, floor } = scene
  const from = npc.position!
  const at = target.position!
  const ashore = !!floor.vessel && !aboard(floor.vessel, at)
  const over = (spot: Point) => (ashore ? inWater(floor.water, shovedTo(floor, scene.present, at, spot, PUSH_FEET)) : !!shovedOut(floor, { position: at }, spot))
  const puts = (spot: Point) => touches(scene, spot) && over(spot)
  if (puts(from)) return {}
  if (holds(npc, target)) return ashore ? undefined : haul(scene)
  if (!ashore && !waysOut(floor, { position: at }).length) return undefined
  const spots = nearest(from, ringOf(at).filter((spot) => puts(spot) && standable(floor, spot))).slice(0, TRIES)
  for (const spot of spots) {
    const move = walk(scene, { at: spot })
    if (move && puts(move.at)) return { move }
  }
  return undefined
}

/**
 * The haul that leaves the one he holds between him and the water: to a spot by a way out, and then 5 feet inboard of
 * it, since one who is dragged comes to where the other last stood (./reactions `moveWithReactions`).
 */
function haul(scene: Scene): { move: Moved } | undefined {
  const { npc, target, floor } = scene
  const from = npc.position!
  const budget = moveBudget(npc as Parameters<typeof moveBudget>[0], others(scene) as Parameters<typeof moveBudget>[1])
  const clear = (a: Point, b: Point) => standable(floor, b) && !walkOver(floor.solids, a, b, between2D(a, b)).blocked
  const free = (spot: Point) => others(scene).every((other) => other.id === target.id || !other.position || isDown(other) || between2D(other.position, spot) >= BASE_REACH / 2)
  const openings = [
    ...(floor.links ?? []).flatMap((link) => (link.shoveThrough ? [link.from, link.to] : [])),
    ...(floor.shoveOver ? (floor.vessel?.outline ?? []) : []).flatMap((edge) => ringOf(edge, BASE_REACH / 2)),
  ].filter((spot) => standable(floor, spot) && waysOut(floor, { position: spot }).length)
  for (const stop of [from, ...nearest(from, openings).slice(0, TRIES)]) {
    const lead = stop === from ? { at: from, feet: 0, path: [] } : between2D(from, stop) + BASE_REACH <= budget ? walk(scene, { at: stop }) : undefined
    if (!lead || lead.feet + BASE_REACH > budget) continue
    const back = ringOf(lead.at).find((spot) => shovedOut(floor, { position: lead.at }, spot) && clear(lead.at, spot) && free(spot))
    if (!back) continue
    const end = { x: Math.round(back.x * 100) / 100, y: Math.round(back.y * 100) / 100 }
    return { move: { at: end, feet: lead.feet + BASE_REACH, path: [...lead.path, end] } }
  }
  return undefined
}

/** The share of his Shoves and Grapples they should fail to save against, from 0 to 1. */
function holdOdds({ npc, target, present, lighting }: Scene): number {
  const check: Check = { kind: "save", ability: bestSave(target) }
  if (saveFailedBy(target, check)) return 1
  const mode = combineModes([...checkModesFrom(target, check, present, lighting), ...saveModesFor(target, check)].map((source) => source.mode))
  return saveOdds({ dc: 8 + strengthAndProficiency(npc), bonus: checkBonus(target, check) + saveBonusFor(target, check), mode }).fail
}

/** His best melee attack on them from a spot, and how many turns of it should put them down. */
function strikeFrom({ npc, target, present, floor, lighting }: Scene, move?: Moved): { attack: Attack; roll: RequiredAttack; turns: number } | undefined {
  const left = hitPointsOf(target)?.current ?? 0
  if (left <= 0) return undefined
  const character = { ...npc, position: move?.at ?? npc.position } as InScene
  return attacksOf(character)
    .filter((attack) => attack.reach !== undefined)
    .flatMap((attack) => {
      const after = attackAfter(character, { weapon: attack.id })
      const made = attackRequirement({ character, target, attack, present: present.map((one) => (one.id === npc.id ? character : one)), floor, lighting, throws: false, after })
      if ("ruling" in made) return []
      const { hit } = hitOdds({ bonus: made.roll.modifier, armorClass: made.roll.difficulty, mode: made.roll.mode })
      const blows = hit * (1 + (after.multiattack?.length ?? 0) + (after.attacks ?? 0))
      const damage = averageDamage(attack)
      // The last blow overshoots by half its damage on average: 6 hit points go to a 1d6 + 2 mace in about 1.6 hits.
      return blows > 0 && damage > 0 ? [{ attack, roll: made.roll, turns: Math.max(1, Math.max(1, left / damage + 0.5) / blows) }] : []
    })
    .sort((a, b) => a.turns - b.turns)[0]
}

export function throwOverboard(scene: Scene): Overboard | undefined {
  const { npc, target, present, floor } = scene
  if (!npc.position || !target.position || !canHold(npc) || isDown(npc) || isIncapacitated(npc)) return undefined
  if (isCharmedBy(npc, target, present) || (isHidden(target) && !isDown(target)) || inWater(floor.water, npc.position) || inWater(floor.water, target.position)) return undefined
  const health = hitPointsOf(npc)
  if (health && health.current * 2 <= health.maximum) return undefined

  const down = isDown(target)
  const hold = (id: HoldId, rollType: string): RequiredFeature => ({ feature: { id, targets: [target.id] }, rollType, difficulty: 8 + strengthAndProficiency(npc), modifier: 0, mode: "normal" })
  const shove = holdBarred("unarmed-shove-push", npc, target, present) ? undefined : shoveFrom(scene)
  if (shove) {
    const hauled = !!shove.move && holds(npc, target)
    return {
      how: "shove",
      summary: down
        ? `${npc.name} drags up ${target.name}, who is unconscious, and heaves them over the side.`
        : `${npc.name} ${hauled ? `hauls ${target.name} round by the hold on them and shoves` : `goes at ${target.name} and shoves`} with both hands, to put them over the side.`,
      reading: { roll: null, ...shove, feature: hold("unarmed-shove-push", "Shove") },
    }
  }
  const near: { move?: Moved } | undefined = touches(scene, npc.position) ? {} : closing(scene)
  if (!near) return undefined
  const grip = holds(npc, target) || hasCondition(target, "grappled") || holdBarred("unarmed-grapple", npc, target, present) ? 0 : holdOdds(scene)
  const strike = strikeFrom(scene, near.move)
  // A grip and then a shove, each until it takes, against blows until they drop and one turn to heave them over.
  if (grip > 0 && (!strike || 2 / grip <= strike.turns + 1))
    return { how: "grab", summary: `${npc.name} seizes hold of ${target.name}, to haul them to the side and put them over it.`, reading: { roll: null, ...near, feature: hold("unarmed-grapple", "Grapple") } }
  if (!strike) return undefined
  return { how: "strike", summary: `${npc.name} strikes at ${target.name} with ${strike.attack.name}, to put them down and heave them over the side.`, reading: { roll: strike.roll, ...near } }
}

// The walk that brings him within reach of them, where his movement gets him there.
function closing(scene: Scene): { move: Moved } | undefined {
  const move = walk(scene, { to: scene.target.id }, { target: scene.target.id, reach: BASE_REACH })
  return move && touches(scene, move.at) ? { move } : undefined
}
