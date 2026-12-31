// What a hero knows of a fight at a glance, for the Tactics Lens on the stage (@d20/ui/stage/tactics): what their turn
// still holds, and for each creature they can see, how far it is, what is on it, and whether they can strike it this
// turn. Nothing is worked out here. Movement left is ./moves' budget, the walk up to strike is ./moves' own `takeMove`
// (the move an attack really makes), odds and range are ./examine's, cover is ./space's, and who swings at a hero
// walking away is ./floor-move's. This file gathers them and says them in plain words. No model is asked anything.
//
// It tells only what the party may know: one hidden from them is left out altogether.

import { attacksOf } from "./attack"
import type { InScene } from "./attack-roll"
import { conditionsOf, isHidden } from "./conditions"
import { dreadHolds } from "./dread"
import type { Drift, Vessel } from "./drift"
import { examineOf, type ExamineOdds } from "./examine"
import { type FloorCreature, type FloorMover, movementPreview } from "./floor-move"
import { moveBudget, takeMove } from "./moves"
import type { EncounterFloor, Place } from "./placement"
import { canReact } from "./reactions"
import { sameSide } from "./sides"
import type { Lighting } from "./sight"
import type { EncounterTraversalRule } from "./traversal-types"
import { type Cover, coverBetween, feetBetween, type Floor, placedOf, type Point, speedOf } from "./space"
import type { Concentration, SpellEffect, TurnEffect } from "./turn-effect"
import { conditionWord, spellWord } from "../utils/condition-label"
import { hasFled, isDead, isDown } from "../utils/turn-actors"

/** A turn character, as far as this reads one. A turn's own characters fit it. */
export type Aware = InScene & {
  id: string
  name: string
  type?: string
  actionUsed?: boolean
  bonusActionUsed?: boolean
  movementUsed?: number
  concentration?: Concentration
  spellEffects?: readonly SpellEffect[]
  turnEffects?: readonly TurnEffect[]
}

/**
 * The floor as the players' side holds it. With `places`, as an encounter's own floor has them, and with the light there
 * and the encounter's authored `rules` on its ways across, less what is secret.
 */
export type AwareFloor = Floor & { places?: readonly Place[]; lighting?: Lighting; rules?: readonly EncounterTraversalRule[]; vessel?: Vessel; drift?: Drift }

export type TurnFacts = {
  heroId: string
  /** The hero's first name, for a sentence: "Poppen". */
  hero: string
  speed: number
  /** Feet of movement left this turn. */
  left: number
  /** Feet the hero could still cover if they spent their action on Dash. */
  dashLeft: number
  actionUsed: boolean
  bonusUsed: boolean
  reactionOpen: boolean
  /** The spell held, in words: "Hunter’s Mark". */
  concentration?: string
}

export type AwareMark = {
  name: string
  kind: "condition" | "effect" | "spell"
  /** Whose spell it is: "Thalbern", or "You" for the hero looking. */
  by?: string
  /** The hero looking cast it. */
  mine?: boolean
}

/** Ready to attack from here, a walk away, too far this turn, nothing left to attack with, or on your side. */
export type Tone = "ready" | "move" | "far" | "spent" | "ally"

export type TargetFacts = {
  id: string
  name: string
  foe: boolean
  /** Whole feet between them and the hero. Absent where either stands nowhere. */
  feet?: number
  marks: AwareMark[]
  /** Cover from where the hero stands. Absent with no floor to read walls from. */
  cover?: Cover
  /** The best the hero can do from where they stand, then their other way of attacking. */
  odds: ExamineOdds[]
  /**
   * Walking up to strike, as the attack itself would walk it: the feet it takes, the way there, who gets a swing as
   * the hero leaves their reach, and what it asks of the turn: its movement, a Dash, or more than a turn has.
   * `blocked`: no way leads there.
   */
  approach?: {
    feet: number
    path: Point[]
    threats: { name: string; at: Point }[]
    needs: "move" | "dash" | "more"
    blocked: boolean
    difficultTerrain?: boolean
    swimming?: boolean
    climbing?: boolean
  }
  /** The walk up to strike is not read yet (`walks: false`): the answer may change once it is. */
  pending?: true
  tone: Tone
  /** The answer in a few words: "In Reach", "Walk 15 Ft, Then Strike". */
  verdict: string
  /** The reasons, a short sentence each. */
  notes: string[]
}

export type Fight = { turn: TurnFacts; targets: TargetFacts[] }

const first = (name: string) => name.split(" ")[0]
const COVER_WORD: Record<Cover, string> = { none: "", half: "Half Cover", "three-quarters": "Three-Quarters Cover", total: "Total Cover" }
/** Cover in two or three words, and none in none. */
export const coverWord = (cover: Cover) => COVER_WORD[cover]
const COVER_NOTE: Record<Cover, string> = {
  none: "",
  half: "Half cover: +2 to their Armor Class.",
  "three-quarters": "Three-quarters cover: +5 to their Armor Class.",
  total: "Total cover: you cannot aim at them from here.",
}
// Feet past any walk a floor holds, for reading a way whole.
const ANY_DISTANCE = 1000

/** What the hero's turn still holds. */
export function turnFacts(hero: Aware, everyone: readonly Aware[]): TurnFacts {
  const others = everyone.filter((c) => c.id !== hero.id) as FloorCreature[]
  return {
    heroId: hero.id,
    hero: first(hero.name),
    speed: speedOf(hero) ?? 30,
    left: moveBudget(hero as FloorMover, others),
    dashLeft: moveBudget(hero as FloorMover, others, true),
    actionUsed: Boolean(hero.actionUsed),
    bonusUsed: Boolean(hero.bonusActionUsed),
    reactionOpen: canReact(hero as Parameters<typeof canReact>[0]),
    ...(hero.concentration ? { concentration: spellWord(hero.concentration.spell) } : {}),
  }
}

function marksOf(target: Aware, hero: Aware, everyone: readonly Aware[]): AwareMark[] {
  const marks: AwareMark[] = []
  for (const id of conditionsOf(target)) if (!(id === "invisible" && isHidden(target))) marks.push({ name: conditionWord(id), kind: "condition" })
  for (const effect of target.turnEffects ?? []) if (effect.id !== "reacted") marks.push({ name: conditionWord(effect.id), kind: "effect" })
  for (const effect of target.spellEffects ?? []) {
    const caster = everyone.find((c) => c.id === effect.by)
    marks.push({ name: spellWord(effect.spell), kind: "spell", ...(caster ? { by: caster.id === hero.id ? "You" : first(caster.name), mine: caster.id === hero.id } : {}) })
  }
  return marks
}

const oddsLine = (o: ExamineOdds) =>
  `${o.name}${o.percent !== undefined ? `, ${o.percent}% to ${o.kind === "save" ? "land" : "hit"}` : ""}${o.mode && o.mode !== "normal" ? ` with ${o.mode === "advantage" ? "Advantage" : "Disadvantage"}` : ""}.`

// The walk up to strike, made by the move an attack makes (./moves `takeMove`, closing to reach) with what the turn
// has: first its movement, then a Dash, then all the feet a floor could ask, to tell a long way from no way. So what
// is said here of reaching someone is what the engine does when the hero tries.
function approachOf(hero: Aware, target: Aware, present: readonly Aware[], floor: AwareFloor, reach: number, turn: TurnFacts, lighting?: Lighting): TargetFacts["approach"] {
  const others = present.filter((c) => c.id !== hero.id)
  const whole: EncounterFloor = { ...floor, places: floor.places ?? [], cast: [], party: [], spare: [] }
  const walk = (more: { dash?: true; extra?: number }) =>
    takeMove({
      floor: whole,
      mover: hero as Parameters<typeof takeMove>[0]["mover"],
      others: others as Parameters<typeof takeMove>[0]["others"],
      close: { target: target.id, reach },
      ...more,
      ...(lighting ? { lighting } : {}),
    })
  const arrives = (moved: ReturnType<typeof takeMove>) => {
    const gap = moved && feetBetween({ ...hero, position: moved.at }, target)
    return gap !== undefined && gap <= reach + 0.5
  }
  const tries: { needs: "move" | "dash" | "more"; more: { dash?: true; extra?: number } }[] = [
    ...(turn.left > 0 ? [{ needs: "move" as const, more: {} }] : []),
    ...(turn.dashLeft > 0 ? [{ needs: "dash" as const, more: { dash: true as const } }] : []),
    ...(turn.dashLeft > 0 ? [{ needs: "more" as const, more: { dash: true as const, extra: ANY_DISTANCE } }] : []),
  ]
  for (const { needs, more } of tries) {
    const moved = walk(more)
    if (!moved || !arrives(moved)) continue
    // Who swings as the hero goes: the floor's own reading of that walk.
    const way = movementPreview(floor, hero as FloorMover, moved.at, ANY_DISTANCE, others as FloorCreature[], { fight: true, ...(lighting ? { lighting } : {}) })
    return {
      feet: moved.feet,
      path: moved.path,
      threats: way.opportunityAttackers.map((t) => ({ name: first(t.name), at: t.leaveAt })),
      needs,
      blocked: false,
      ...(way.difficultTerrain ? { difficultTerrain: true } : {}),
      ...(way.swimming ? { swimming: true } : {}),
      ...(way.climbing ? { climbing: true } : {}),
    }
  }
  return { feet: 0, path: [], threats: [], needs: "more", blocked: true }
}

/** One creature, as the hero sees it from where they stand. */
export function targetFacts(hero: Aware, target: Aware, everyone: readonly Aware[], floor: AwareFloor | undefined, turn: TurnFacts, options: { lighting?: Lighting; walks?: boolean } = {}): TargetFacts {
  const { lighting } = options
  const present = everyone.filter((c) => !hasFled(c))
  const examined = examineOf({ target, viewer: hero, present, ...(floor ? { floor } : {}), ...(lighting ? { lighting } : {}) })
  const from = placedOf(hero)
  const to = placedOf(target)
  const between = present.filter((c) => c.id !== hero.id && c.id !== target.id && !isDown(c)).flatMap((c) => placedOf(c) ?? [])
  const cover: Cover | undefined = floor && from && to ? coverBetween(floor.solids, from, to, between) : undefined
  const foe = examined.odds.length > 0
  const told = { id: target.id, name: target.name, foe, ...(examined.feet !== undefined ? { feet: examined.feet } : {}), marks: marksOf(target, hero, everyone), ...(cover ? { cover } : {}), odds: examined.odds }
  if (!foe) return { ...told, tone: "ally", verdict: sameSide(hero, target) ? "Ally" : "Not A Foe", notes: [] }

  const open = examined.odds.filter((o) => !o.barred)
  const best = open[0]
  const melee = attacksOf(hero).filter((a) => a.reach !== undefined)
  const meleeNames = new Set(melee.map((a) => a.name))
  const reach = Math.max(0, ...melee.map((a) => a.reach ?? 0))
  // A dagger thrown across the cabin is in range, not in reach: reach is the distance against the weapon's own.
  const gap = feetBetween(hero, target) ?? Number.POSITIVE_INFINITY
  const inReach = open.some((o) => meleeNames.has(o.name)) && melee.some((a) => gap <= (a.reach ?? 0) + 0.5)
  const coverNote = cover && cover !== "none" ? [COVER_NOTE[cover]] : []
  // A walk up to strike is no answer for one with no action left to strike with, so none is read.
  const walkable = !!floor && melee.length > 0 && !inReach && !!target.position && !turn.actionUsed
  const approach = walkable && options.walks !== false ? approachOf(hero, target, present, floor, reach, turn, lighting) : undefined
  const base = { ...told, ...(walkable && !approach ? { pending: true as const } : {}) }
  const names = approach?.threats.map((t) => t.name) ?? []
  const threats = names.length ? `Leaving ${names.join(" and ")}’s reach lets them strike at you first.` : ""

  if (turn.actionUsed) {
    return {
      ...base,
      tone: "spent",
      verdict: "Action Spent",
      notes: [`${turn.hero} has already used this turn’s action.`, ...coverNote, turn.left > 0 ? `You can still move ${turn.left} ft.` : "No movement left either."],
    }
  }
  if (inReach && best) {
    const strike = open.find((o) => meleeNames.has(o.name)) ?? best
    return { ...base, tone: "ready", verdict: "In Reach", notes: [oddsLine(strike), ...coverNote] }
  }
  if (best) {
    const notes = [oddsLine(best)]
    for (const reason of best.reasons ?? []) if (!cover || reason !== COVER_WORD[cover]) notes.push(`${reason}.`)
    notes.push(...coverNote)
    if (approach && !approach.blocked && approach.needs === "move") notes.push(`Or walk ${approach.feet} ft to strike up close.`)
    return { ...base, ...(approach ? { approach } : {}), tone: "ready", verdict: "In Range", notes }
  }
  if (cover === "total" && !approach) return { ...base, tone: "far", verdict: "Out Of Sight", notes: [COVER_NOTE.total] }
  const dread = approach?.blocked ? dreadHolds(hero, present, target.position, reach) : undefined
  if (dread) {
    return { ...base, approach, tone: "far", verdict: "Too Frightened To Approach", notes: [`You are Frightened of ${first(dread.name)} and cannot move closer to them.`, ...(cover === "total" ? [COVER_NOTE.total] : [])] }
  }
  if (!approach || approach.blocked) {
    return {
      ...base,
      ...(approach ? { approach } : {}),
      tone: "far",
      verdict: approach?.blocked ? "No Way Through" : "Out Of Reach",
      notes: [cover === "total" ? COVER_NOTE.total : "Nothing you carry reaches that far.", ...(approach?.blocked ? ["Something solid stands between you."] : [])],
    }
  }
  if (approach.needs === "move") {
    const after = Math.max(0, turn.left - approach.feet)
    return {
      ...base,
      approach,
      tone: "move",
      verdict: `Walk ${approach.feet} Ft, Then Strike`,
      notes: [`You keep your action${turn.bonusUsed ? "" : " and Bonus Action"}.`, after > 0 ? `${after} ft of movement left after.` : "That uses all your movement.", ...(threats ? [threats] : [])],
    }
  }
  if (approach.needs === "dash") {
    return {
      ...base,
      approach,
      tone: "far",
      verdict: "Too Far To Strike This Turn",
      notes: [`${approach.feet} ft by the way round. You have ${turn.left} ft.`, "Dash gets you there, but Dash is your action: no attack until next turn.", ...(threats ? [threats] : [])],
    }
  }
  return {
    ...base,
    approach,
    tone: "far",
    verdict: "Out Of Reach This Turn",
    notes: [`${approach.feet} ft by the way round, more than a Dash covers.`, ...(cover === "total" ? [COVER_NOTE.total] : [])],
  }
}

/** Whether the hero looking may know of this one at all: not themselves, not gone, not dead, not hidden from their side. */
export const knownTo = (hero: Aware, other: Aware): boolean => other.id !== hero.id && !hasFled(other) && !isDead(other) && !(isHidden(other) && !sameSide(hero, other))

/**
 * The fight as one hero sees it: their turn, and everyone they may know of, foes first and nearest first. `present` is
 * everyone in the scene as the turn holds them, the hero among them. With no `floor`, distances, range and marks are
 * still read, and cover, routes and who swings at a walk are not. `walks: false` leaves the walk up to each foe unread
 * (`pending`), for a first answer at once: reading a walk is the floor's slowest sum, a fraction of a second each.
 */
export function fightFacts(args: { viewer: Aware; present: readonly Aware[]; floor?: AwareFloor; lighting?: Lighting; walks?: boolean }): Fight {
  const { viewer, present } = args
  const turn = turnFacts(viewer, present)
  const targets = present
    .filter((c) => knownTo(viewer, c))
    .map((c) => targetFacts(viewer, c, present, args.floor, turn, { ...(args.lighting ? { lighting: args.lighting } : {}), ...(args.walks === false ? { walks: false } : {}) }))
    .sort((a, b) => Number(b.foe) - Number(a.foe) || (a.feet ?? Number.POSITIVE_INFINITY) - (b.feet ?? Number.POSITIVE_INFINITY))
  return { turn, targets }
}
