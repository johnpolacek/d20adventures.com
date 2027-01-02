import { hasFled, isApart } from "../utils/turn-actors"
import { sideOf } from "./sides"
import { type Drift, driftWords, type Vessel } from "./drift"
import type { HazardRuntimeState, SurfaceRegion } from "./hazards-state"
import {
  BASE_REACH,
  between,
  between2D,
  coverBetween,
  distance,
  type Drop,
  FEET_PER_METRE,
  type Floor,
  type FloorLevel,
  inWater,
  type LevelConnector,
  type Point,
  placedOf,
  type SetHazard,
  type SetHazardKind,
  type Solid,
  type Standing,
} from "./space"
import { besideOne, standable, standSpot } from "./stand-spot"
import { activeSurfaces, surfacePromptLines } from "./surface-reactions"
import { traversalPromptLines } from "./traversal"
import type { TraversalAnimation, TraversalCheckSpec, TraversalDynamicState, TraversalFailSpec, TraversalKind, TraversalLink, TraversalMethod, TraversalSize } from "./traversal-types"

// How near a foe comes in, in feet, before a hero can no longer have been standing there unseen.
const COMES_IN = 20

/** A named place of the floor, which a character may walk to: "the gangway", "the cabin door". */
export type Place = {
  id: string
  label: string
  at: Point
  /** Whoever stands here is Heavily Obscured, in thick growth or the like: they may take the Hide action here. */
  obscured?: true
}

/** One of the cast as the encounter stages them: who, and where they start. */
export type Staged = { id: string; name?: string; at: Point; /** They start in a seat, and leave it only of their own accord. */ seated?: true }

/**
 * An encounter's floor as the engine reads it, in feet: its solid things and doorways, its water to swim in, its named
 * places, where the cast starts, the spots where the party stands, and spare spots for heroes beyond them.
 */
export type EncounterFloor = Floor & {
  places: readonly Place[]
  cast: readonly Staged[]
  party: readonly Staged[]
  spare: readonly Point[]
  /** The place in a sentence or two, for the game master. */
  where?: string
  /** The 3D set the floor is drawn from. Encounters on one set share a floor. */
  set?: string
  /** Another set sharing this exact physical floor and coordinates (e.g. a pier after the boat leaves). */
  sameAs?: string
  /** The boat lying here that may cast off (./drift), and how far the bank has gone by on the floor of a turn when it has. */
  vessel?: Vessel
  drift?: Drift
}

type Metres = { x: number; z: number }

type SolidInMetres = (({ kind: "rect"; hw: number; hd: number; ry: number } | { kind: "circle"; r: number }) &
  Metres & { id?: string; height?: number; illusory?: true; climbable?: boolean })

type TraversalCostInMetres =
  | { kind: "distance" }
  | { kind: "climb" }
  | { kind: "swim" }
  | { kind: "difficult" }
  | { kind: "crawl" }
  | { kind: "jump" }
  | { kind: "flat"; metres?: number; feet?: number }
  | { kind: "all-movement" }
  | { kind: "half-movement" }

export type TraversalLinkInMetres = {
  id: string
  label: string
  kind: TraversalKind
  from: Metres & { y?: number }
  to: Metres & { y?: number }
  bidirectional?: boolean
  height?: number
  width?: number
  depth?: number
  clearance?: number
  maxSize?: TraversalSize
  methods: readonly TraversalMethod[]
  cost?: TraversalCostInMetres
  actionCost?: "none" | "action" | "bonus" | "free-object"
  requiresAbility?: readonly ("climb-speed" | "swim-speed" | "fly" | "teleport")[]
  requiresItem?: string
  check?: TraversalCheckSpec | null
  onFail?: Omit<TraversalFailSpec, "fallFeet"> & { fallMetres?: number; fallFeet?: number }
  state?: TraversalDynamicState
  lockId?: string
  propId?: string
  secretId?: string
  flag?: string
  absentWhenFlag?: string
  guardBlockable?: boolean
  cover?: "none" | "half" | "three-quarters" | "total"
  blocksSightWhenClosed?: boolean
  animation?: TraversalAnimation
  source?: "geometry" | "authored" | "adjudicated"
  note?: string
}

export type DropInMetres = {
  id?: string
  shape: SolidInMetres
  height: number
  water?: boolean
  label?: string
}

/**
 * A floor plan as the 3D stage authors it, in metres with x and z, read here by its shape alone: the engine imports
 * nothing of the stage.
 */
export type FloorPlanInMetres = {
  solids: readonly SolidInMetres[]
  doors: readonly (readonly [Metres, Metres])[]
  places: readonly ({ id: string; label: string; raised?: number; obscured?: boolean } & Metres)[]
  /** Water to swim in, as rings read by the even-odd rule (the set's plan: `water`). */
  water?: readonly (readonly Metres[])[]
  waterDepth?: number
  /** Static ground hazards extracted from the 3D set (fire, ice, rubble). */
  hazards?: readonly (({ shape: "rect"; hw: number; hd: number; ry: number } | { shape: "circle"; r: number }) & Metres & { id: string; kind: SetHazardKind; label: string })[]
  /** Elevated walkable surfaces (balconies, galleries, lofts) in metres. */
  levels?: readonly { id: string; label: string; elevation: number; polygon: readonly Metres[]; dropEdge?: true }[]
  /** Vertical connectors (stairs, ladders, ramps) in metres. */
  connectors?: readonly { id: string; kind: "stairs" | "ladder" | "ramp"; from: Metres & { y: number }; to: Metres & { y: number } }[]
  /** Reusable traversal connections (windows, doors, rails, ropes, crawlspaces, gaps, ledges) in metres. */
  links?: readonly TraversalLinkInMetres[]
  /** Drop-offs / pits / gunwale edges in metres. */
  drops?: readonly DropInMetres[]
  cast: readonly ({ id: string; name?: string; raised?: number; seated?: true } & Metres)[]
  party: readonly ({ id: string; raised?: number } & Metres)[]
  spare: readonly Metres[]
  where?: string
  set?: string
  sameAs?: string
  /** A boat that may cast off (./drift): what it is called, its outline, the water without it, and the ways it goes. */
  vessel?: { name: string; outline: readonly Metres[]; water: readonly (readonly Metres[])[]; down: Metres; out: Metres }
}

/** Whether two encounter floors share the same physical ground and coordinate frame. */
export function sameFloor(a?: Pick<EncounterFloor, "set" | "sameAs">, b?: Pick<EncounterFloor, "set" | "sameAs">): boolean {
  const rootA = a?.sameAs ?? a?.set
  const rootB = b?.sameAs ?? b?.set
  return !!rootA && rootA === rootB
}

const inFeet = (point: Metres & { raised?: number; y?: number }): Point => {
  const elev = point.raised ?? point.y
  return {
    x: point.x * FEET_PER_METRE,
    y: point.z * FEET_PER_METRE,
    ...(elev !== undefined && elev !== 0 ? { z: elev * FEET_PER_METRE } : {}),
  }
}

// A stair is drawn to its very edges, where a foot is half on the stair. One stands a step clear of it at either end.
const STEP_OFF = 1.25
const offStair = (end: Point, other: Point): Point => {
  const run = between2D(other, end)
  if (run < 2) return end
  return { ...end, x: end.x + ((end.x - other.x) / run) * STEP_OFF, y: end.y + ((end.y - other.y) / run) * STEP_OFF }
}

const solidFromMetres = (solid: SolidInMetres): Solid => {
  const extras = {
    ...(solid.id ? { id: solid.id } : {}),
    ...(solid.height !== undefined ? { top: solid.height * FEET_PER_METRE } : {}),
    ...(solid.illusory ? { illusory: true as const } : {}),
    ...(solid.climbable !== undefined ? { climbable: solid.climbable } : {}),
  }
  return solid.kind === "circle"
    ? { kind: "circle", ...inFeet(solid), radius: solid.r * FEET_PER_METRE, ...extras }
    : { kind: "rect", ...inFeet(solid), halfWidth: solid.hw * FEET_PER_METRE, halfDepth: solid.hd * FEET_PER_METRE, turn: solid.ry, ...extras }
}

/** A stage's floor plan in the engine's feet: a metre is 3.28084 feet, and the stage's z is the floor's y. */
export function floorFromMetres(plan: FloorPlanInMetres): EncounterFloor {
  const hazards: SetHazard[] | undefined = plan.hazards?.length
    ? plan.hazards.map((h) => ({
        id: h.id,
        kind: h.kind,
        label: h.label,
        shape:
          h.shape === "circle"
            ? { kind: "circle", ...inFeet(h), radius: h.r * FEET_PER_METRE }
            : { kind: "rect", ...inFeet(h), halfWidth: h.hw * FEET_PER_METRE, halfDepth: h.hd * FEET_PER_METRE, turn: h.ry },
      }))
    : undefined
  const levels: FloorLevel[] | undefined = plan.levels?.length
    ? plan.levels.map((l) => ({
        id: l.id,
        label: l.label,
        z: l.elevation * FEET_PER_METRE,
        polygon: l.polygon.map(inFeet),
        ...(l.dropEdge ? { dropEdge: true as const } : {}),
      }))
    : undefined
  const connectors: LevelConnector[] | undefined = plan.connectors?.length
    ? plan.connectors.map((c) => {
        const from = inFeet({ x: c.from.x, z: c.from.z, raised: c.from.y })
        const to = inFeet({ x: c.to.x, z: c.to.z, raised: c.to.y })
        return { id: c.id, kind: c.kind, from: offStair(from, to), to: offStair(to, from) }
      })
    : undefined
  const links: TraversalLink[] | undefined = plan.links?.length
    ? plan.links.map((l): TraversalLink => {
        const cost: TraversalLink["cost"] =
          l.cost?.kind === "flat"
            ? { kind: "flat", feet: l.cost.feet ?? (l.cost.metres !== undefined ? Math.round(l.cost.metres * FEET_PER_METRE * 10) / 10 : 5) }
            : (l.cost ?? { kind: l.kind === "window" || l.kind === "ladder" || l.kind === "rope" || l.kind === "railing" ? "climb" : l.kind === "crawlspace" ? "crawl" : l.kind === "gap" ? "jump" : "distance" })
        const onFail: TraversalLink["onFail"] = l.onFail
          ? {
              ...(l.onFail.stopBefore !== undefined ? { stopBefore: l.onFail.stopBefore } : {}),
              ...(l.onFail.prone !== undefined ? { prone: l.onFail.prone } : {}),
              ...(l.onFail.fallFeet !== undefined
                ? { fallFeet: l.onFail.fallFeet }
                : l.onFail.fallMetres !== undefined
                  ? { fallFeet: Math.round(l.onFail.fallMetres * FEET_PER_METRE) }
                  : {}),
              ...(l.onFail.intoWater !== undefined ? { intoWater: l.onFail.intoWater } : {}),
              ...(l.onFail.harmDice ? { harmDice: l.onFail.harmDice } : {}),
              ...(l.onFail.harmType ? { harmType: l.onFail.harmType } : {}),
              ...(l.onFail.note ? { note: l.onFail.note } : {}),
            }
          : undefined
        return {
          id: l.id,
          label: l.label,
          kind: l.kind,
          from: inFeet(l.from),
          to: inFeet(l.to),
          ...(l.bidirectional !== undefined ? { bidirectional: l.bidirectional } : {}),
          ...(l.height !== undefined ? { height: l.height * FEET_PER_METRE } : {}),
          ...(l.width !== undefined ? { width: l.width * FEET_PER_METRE } : {}),
          ...(l.depth !== undefined ? { depth: l.depth * FEET_PER_METRE } : {}),
          ...(l.clearance !== undefined ? { clearance: l.clearance * FEET_PER_METRE } : {}),
          ...(l.maxSize ? { maxSize: l.maxSize } : {}),
          methods: [...l.methods],
          cost,
          ...(l.actionCost ? { actionCost: l.actionCost } : {}),
          ...(l.requiresAbility ? { requiresAbility: [...l.requiresAbility] } : {}),
          ...(l.requiresItem ? { requiresItem: l.requiresItem } : {}),
          ...(l.check ? { check: l.check } : {}),
          ...(onFail ? { onFail } : {}),
          state: l.state ?? "open",
          ...(l.lockId ? { lockId: l.lockId } : {}),
          ...(l.propId ? { propId: l.propId } : {}),
          ...(l.secretId ? { secretId: l.secretId } : {}),
          ...(l.flag ? { flag: l.flag } : {}),
          ...(l.absentWhenFlag ? { absentWhenFlag: l.absentWhenFlag } : {}),
          ...(l.guardBlockable !== undefined ? { guardBlockable: l.guardBlockable } : {}),
          ...(l.cover ? { cover: l.cover } : {}),
          ...(l.blocksSightWhenClosed !== undefined ? { blocksSightWhenClosed: l.blocksSightWhenClosed } : {}),
          ...(l.animation ? { animation: l.animation } : {}),
          ...(l.source ? { source: l.source } : {}),
          ...(l.note ? { note: l.note } : {}),
        }
      })
    : undefined
  const drops: Drop[] | undefined = plan.drops?.length
    ? plan.drops.map((d) => ({
        shape: solidFromMetres(d.shape),
        feet: Math.round(d.height * FEET_PER_METRE),
        ...(d.water ? { water: true } : {}),
        ...(d.label ? { label: d.label } : {}),
      }))
    : undefined
  return {
    solids: plan.solids.map(solidFromMetres),
    doors: plan.doors.map(([inside, outside]) => [inFeet(inside), inFeet(outside)] as const),
    places: plan.places.map((place) => ({ id: place.id, label: place.label, at: inFeet(place), ...(place.obscured ? { obscured: true as const } : {}) })),
    cast: plan.cast.map((member) => ({ id: member.id, ...(member.name ? { name: member.name } : {}), at: inFeet(member), ...(member.seated ? { seated: true as const } : {}) })),
    party: plan.party.map((slot) => ({ id: slot.id, at: inFeet(slot) })),
    spare: plan.spare.map(inFeet),
    ...(plan.water?.length ? { water: plan.water.map((ring) => ring.map(inFeet)) } : {}),
    ...(plan.waterDepth !== undefined ? { waterDepth: plan.waterDepth * FEET_PER_METRE } : {}),
    ...(hazards ? { hazards } : {}),
    ...(levels ? { levels } : {}),
    ...(connectors ? { connectors } : {}),
    ...(links ? { links } : {}),
    ...(drops ? { drops } : {}),
    ...(plan.where ? { where: plan.where } : {}),
    ...(plan.set ? { set: plan.set } : {}),
    ...(plan.sameAs ? { sameAs: plan.sameAs } : {}),
    ...(plan.vessel
      ? {
          vessel: {
            name: plan.vessel.name,
            outline: plan.vessel.outline.map(inFeet),
            water: plan.vessel.water.map((ring) => ring.map(inFeet)),
            down: { x: plan.vessel.down.x, y: plan.vessel.down.z },
            out: { x: plan.vessel.out.x, y: plan.vessel.out.z },
          },
        }
      : {}),
    // A way round may pass by the named places: they are where the set means people to walk.
    waypoints: plan.places.map(inFeet),
  }
}

type Placeable = { dead?: boolean; id: string; name: string; type?: string; position?: Point; master?: { id: string; summonerId?: string; side?: "party" | "foe" | "none"; summoned?: true; dismissed?: true } }

/** The staged cast member who stands for a character: by id, or by first name where an older staging names its cast so. */
export const stagedFor = (cast: readonly Staged[], character: Pick<Placeable, "id" | "name">): Staged | undefined =>
  cast.find((member) => member.id === character.id) ?? cast.find((member) => member.id === character.name.split(" ")[0].toLowerCase())

/**
 * The characters of an encounter as it opens, each where the floor puts them. An NPC stands where the cast is staged.
 * A hero the staging names keeps their own spot among the party's. Other heroes take the party's free spots in order,
 * then the spare ones, and one more than those hold stands beside the party. An NPC the staging does not hold has no
 * place, and no position.
 *
 * `before` is the encounter just left, when it was on this same set: where it staged each character, and where each
 * stood as it ended. One whom this encounter stages where the last one did, within a space, stays where they stood:
 * the scene goes on. One it stages elsewhere takes the new spot: the story has moved them. The heroes are moved
 * together: when any of them is staged elsewhere, all take their new spots, as a party that waited in line now stands
 * at the table.
 *
 * With `heroesStay` the heroes chose their places for what comes next, and keep them wherever they are staged. One who
 * stood where a foe now comes in takes their staged spot all the same.
 */
export function placeCharacters<T extends Placeable>(characters: readonly T[], floor: EncounterFloor, before?: { staged: ReadonlyMap<string, Point>; standing: ReadonlyMap<string, Point>; heroesStay?: true }): T[] {
  const free = [...floor.party]
  const placed = new Map<string, Point>()
  const heroes = characters.filter((character) => character.type === "pc" && !character.dead)
  const unseated = heroes.filter((hero) => {
    const own = stagedFor(floor.cast, hero)
    const slot = own ? free.findIndex((entry) => entry.id === own.id) : -1
    if (slot < 0) return true
    placed.set(hero.id, free.splice(slot, 1)[0].at)
    return false
  })
  const spots = [...free.map((slot) => slot.at), ...floor.spare]
  for (const hero of unseated) {
    const taken = [...placed.values()]
    const spot = spots.shift() ?? besideOne(floor, taken[0] ?? floor.party[0]?.at ?? { x: 0, y: 0 }, taken)
    placed.set(hero.id, spot)
  }
  for (const npc of characters) {
    if (npc.type === "pc") continue
    const staged = stagedFor(floor.cast, npc)
    if (staged) placed.set(npc.id, staged.at)
  }
  // A creature a spell called, which no staging names, stands beside the one who called it. A familiar temporarily
  // dismissed to its pocket dimension has no spot on the floor until recalled.
  for (const called of characters) {
    if (called.master?.dismissed) continue
    const summonerId = called.master?.summoned ? (called.master.summonerId ?? called.master.id) : undefined
    const by = summonerId ? placed.get(summonerId) : undefined
    if (by && !placed.has(called.id)) placed.set(called.id, besideOne(floor, by, [...placed.values()]))
  }
  // Whether a point is no longer standable on the new floor (for example, a boat deck that is now open river).
  // Raised perches (rooftops, balconies) stand above the ground solid they rest on.
  const invalid = (point: Point) => !standable(floor, point)
  // Whether this encounter stages someone more than a space from where the last one did.
  const foesAt = before?.heroesStay ? characters.flatMap((character) => (character.type === "npc" && sideOf(character as Parameters<typeof sideOf>[0]) === "foe" ? (placed.get(character.id) ?? []) : [])) : []
  const keepsPlace = (id: string) => {
    const stood = before?.heroesStay && heroes.some((hero) => hero.id === id) ? before.standing.get(id) : undefined
    return !!stood && foesAt.every((foe) => between(foe, stood) > COMES_IN)
  }
  const restaged = (id: string) => {
    if (keepsPlace(id)) return false
    const now = placed.get(id)
    const was = before?.staged.get(id)
    return !now || !was || between(now, was) > BASE_REACH
  }
  // A hero whose old staged spot disappeared with a set change (such as a departed boat) is displaced individually,
  // not restaged as a whole-party move (as a party walking from a queue to a table is).
  const displaced = (id: string) => {
    const was = before?.staged.get(id)
    return !!was && invalid(was)
  }
  const partyMoved = !before?.heroesStay && heroes.some((hero) => restaged(hero.id) && !displaced(hero.id))
  // Open (non-obscured) dry named places on the new floor, used when a hero who had boarded a vanished structure
  // (such as the departing tug) needs to land ashore in the open rather than teleporting back to a Turn-1 hiding bush.
  const openShorePlaces = floor.places.filter((place) => !place.obscured && !invalid(place.at))
  const gone = (character: T) => Boolean(character.master?.dismissed || (character.type === "pc" && character.dead))
  // Where one who stays in the scene stood as the last one ended. None for one this encounter puts somewhere.
  const stayedAt = (character: T): Point | undefined => {
    const isPartyBound = character.type === "pc" || Boolean(character.master?.summoned && character.master.side === "party")
    return gone(character) || !placed.has(character.id) || restaged(character.id) || (isPartyBound && partyMoved) ? undefined : before?.standing.get(character.id)
  }
  // Those who stay where they stood are settled first, then those this encounter stages, who leave them room, and last
  // those whose footing is gone, who leave room for everyone.
  const settled = new Map<string, Point>()
  // One still at the spot they are staged at keeps it, whatever it is: a chair is something solid.
  const atMark = (character: T, stood: Point) => between(stood, placed.get(character.id) as Point) < 0.5
  const kept: Point[] = []
  const stays = characters.filter((character) => {
    const stood = stayedAt(character)
    if (stood && (atMark(character, stood) || !invalid(stood))) {
      settled.set(character.id, stood)
      if (!atMark(character, stood)) kept.push(stood)
    }
    return !!stood
  })
  for (const character of characters) {
    const staged = gone(character) || stays.includes(character) ? undefined : placed.get(character.id)
    if (staged) settled.set(character.id, kept.length && !invalid(staged) ? (standSpot({ floor, to: staged, walker: staged, others: kept }) ?? staged) : staged)
  }
  for (const character of stays) {
    if (settled.has(character.id)) continue
    const stood = stayedAt(character) as Point
    const others = [...settled.values()]
    // One who stood on something solid steps off it. One whose floor is gone, as a boat's is once it casts off, comes
    // ashore at the nearest open place.
    const beside = inWater(floor.water, stood) ? undefined : standSpot({ floor, to: stood, walker: stood, others })
    const ashore = () => [...openShorePlaces].sort((a, b) => between(a.at, stood) - between(b.at, stood)).map((place) => standSpot({ floor, to: place.at, walker: stood, others })).find((spot) => spot)
    settled.set(character.id, beside ?? ashore() ?? (placed.get(character.id) as Point))
  }
  return characters.map((character) => {
    const { position: _, ...rest } = character
    const at = settled.get(character.id)
    return (at ? { ...rest, position: { x: at.x, y: at.y, ...(at.z ? { z: at.z } : {}) } } : rest) as T
  })
}

/** Where one character stands, in words: at a named spot, or so many feet from the nearest. None with no position. */
export function spotWords(character: Standing, floor: EncounterFloor): string | undefined {
  const at = placedOf(character)
  const raised = at && (at.at.z ?? 0) >= 5 ? Math.round(at.at.z!) : 0
  const nearest = at && [...floor.places].sort((a, b) => between2D(a.at, at.at) - between2D(b.at, at.at))[0]
  if (!at || !nearest) return raised ? `${raised} feet up` : undefined
  const feet = between2D(nearest.at, at.at)
  if (raised) return feet <= BASE_REACH ? `${raised} feet up, above ${nearest.label}` : `${raised} feet up, ${Math.round(feet)} feet from ${nearest.label}`
  return feet <= BASE_REACH ? `at ${nearest.label}` : `${Math.round(feet)} feet from ${nearest.label}`
}

/**
 * Where everyone stands, in words for the game master: the place, its named spots, and each character with the spot
 * they are at or nearest and how far each of the others is from them, in feet. The dead, the fled, those away for now
 * and those with no position are left out. None when no one has a position.
 */
export function standingWords(
  characters: readonly (Standing & { name: string; dead?: true; fled?: true })[],
  floor: EncounterFloor,
  options?: { hazards?: Partial<HazardRuntimeState>; encounterId?: string; surfaces?: readonly SurfaceRegion[] }
): string | undefined {
  const here = characters.flatMap((character) => {
    const at = character.dead || hasFled(character) ? undefined : placedOf(character)
    return at ? [{ name: character.name, at }] : []
  })
  if (!here.length) return undefined
  const spot = (at: Point) => {
    const raised = (at.z ?? 0) >= 5 ? Math.round(at.z!) : 0
    const nearest = [...floor.places].sort((a, b) => between2D(a.at, at) - between2D(b.at, at))[0]
    if (!nearest) return raised ? `, ${raised} feet up` : ""
    const feet = between2D(nearest.at, at)
    if (raised) return feet <= BASE_REACH ? `, ${raised} feet up, above ${nearest.label}` : `, ${raised} feet up, ${Math.round(feet)} feet from ${nearest.label}`
    return feet <= BASE_REACH ? `, at ${nearest.label}` : `, ${Math.round(feet)} feet from ${nearest.label}`
  }
  const lines = here.map((one) => {
    // Out of sight: something solid stands wholly between the two, so neither sees the other, as the rules read it for an attack.
    const others = here
      .filter((other) => other !== one)
      .map((other) => `${other.name} ${Math.round(distance(one.at, other.at))}${coverBetween(floor.solids, one.at, other.at, [], "space", floor.levels) === "total" ? " (out of sight)" : ""}`)
    return `- ${one.name}${spot(one.at.at)}${others.length ? `: ${others.join(", ")}` : ""}.`
  })
  // One who rode off on a boat is nowhere on this floor (./stowaways).
  const apart = characters.filter((character) => isApart(character, characters)).map((character) => character.name)
  const resolvedSurfaces =
    options?.surfaces ??
    (floor.hazards?.length || options?.hazards?.surfaces?.length
      ? activeSurfaces({
          floor,
          characters: characters as Parameters<typeof activeSurfaces>[0]["characters"],
          state: options?.hazards,
          encounterId: options?.encounterId,
        })
      : [])
  const groundLines = surfacePromptLines(floor, resolvedSurfaces, characters)
  const linkLines = floor.links?.length || floor.connectors?.length ? traversalPromptLines(floor) : []
  return [
    floor.where,
    driftWords(floor),
    floor.places.length ? `Named places: ${floor.places.map((place) => place.label).join(", ")}.` : undefined,
    linkLines.length ? `Traversable openings, passages and routes (use these exact ids when choosing a route):\n${linkLines.join("\n")}` : undefined,
    `Where everyone stands, and how many feet each of the others is from them. One marked out of sight has something solid wholly between the two: neither can see the other, nor shoot or cast at them:\n${lines.join("\n")}`,
    apart.length ? `Gone from here: ${apart.join(" and ")}, as the GM notes tell. Nobody standing here sees, hears or can reach ${apart.length > 1 ? "them" : apart[0]}, and ${apart.length > 1 ? "they see and hear" : `${apart[0]} sees and hears`} nobody here.` : undefined,
    groundLines.length ? `Ground hazards and active surfaces (real floor geometry; do not invent others):\n${groundLines.join("\n")}` : undefined,
  ]
    .filter(Boolean)
    .join("\n")
}
