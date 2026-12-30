"use server"

import { floorFromMetres } from "@d20/gm-core/sheet/placement"
import { lightings } from "@d20/gm-core/sheet/sight"
import { playersWays } from "@d20/gm-core/sheet/traversal"
import { resolveFloorPlan } from "@/lib/gm-server/floor-plan"
import type { FloorHazard, FloorPoint, FloorSolid, FloorView } from "./view"

const round = (value: number) => Math.round(value * 100) / 100
const roundPoint = (point: { x: number; y: number; z?: number }): FloorPoint => ({
  x: round(point.x),
  y: round(point.y),
  ...(point.z !== undefined && Math.abs(point.z) > 0.01 ? { z: round(point.z) } : {}),
})
const roundSolid = (
  solid:
    | { id?: string; kind: "rect"; x: number; y: number; halfWidth: number; halfDepth: number; turn: number; top?: number; illusory?: true; climbable?: boolean }
    | { id?: string; kind: "circle"; x: number; y: number; radius: number; top?: number; illusory?: true; climbable?: boolean }
): FloorSolid => {
  const extras = {
    ...(solid.id ? { id: solid.id } : {}),
    ...(solid.top === undefined ? {} : { top: round(solid.top) }),
    ...(solid.illusory ? { illusory: true as const } : {}),
    ...(solid.climbable !== undefined ? { climbable: solid.climbable } : {}),
  }
  return solid.kind === "circle"
    ? { kind: "circle", x: round(solid.x), y: round(solid.y), radius: round(solid.radius), ...extras }
    : { kind: "rect", x: round(solid.x), y: round(solid.y), halfWidth: round(solid.halfWidth), halfDepth: round(solid.halfDepth), turn: Math.round(solid.turn * 10000) / 10000, ...extras }
}

/** An encounter's floor in feet, as plain data for the plan, or null when the encounter has no floor plan. */
export async function loadFloorView(encounterId: string): Promise<FloorView | null> {
  const plan = await resolveFloorPlan(encounterId)
  if (!plan) return null
  const floor = floorFromMetres(plan)
  const solids = floor.solids.map(roundSolid)
  const doors: [FloorPoint, FloorPoint][] = floor.doors.map(([inside, outside]) => [roundPoint(inside), roundPoint(outside)])
  const water = floor.water?.length ? floor.water.map((ring) => ring.map(roundPoint)) : undefined
  const hazards: FloorHazard[] | undefined = floor.hazards?.length
    ? floor.hazards.map((hazard) => ({ id: hazard.id, kind: hazard.kind, label: hazard.label, shape: roundSolid(hazard.shape) }))
    : undefined
  const levels = floor.levels?.length
    ? floor.levels.map((l) => ({ id: l.id, label: l.label, z: round(l.z), polygon: l.polygon.map(roundPoint), ...(l.dropEdge ? { dropEdge: true as const } : {}) }))
    : undefined
  const connectors = floor.connectors?.length
    ? floor.connectors.map((c) => ({ id: c.id, kind: c.kind, from: roundPoint(c.from), to: roundPoint(c.to) }))
    : undefined
  // Only send player-visible traversal links (never leak secret/hidden passages into client floor views).
  const ways = playersWays(floor, plan.rules)
  const links = ways.links.map((l) => ({ ...l, from: roundPoint(l.from), to: roundPoint(l.to) }))
  // A boat that may cast off, so the page can put the bank where the turn has it (`adrift`).
  const vessel = floor.vessel && { ...floor.vessel, outline: floor.vessel.outline.map(roundPoint), water: floor.vessel.water.map((ring) => ring.map(roundPoint)) }
  const lighting = lightings.find((light) => light === plan.lighting)
  return {
    encounterId,
    title: plan.title,
    ...(plan.location ? { location: plan.location } : {}),
    solids,
    places: floor.places.map((place) => ({ id: place.id, label: place.label, at: roundPoint(place.at) })),
    ...(doors.length ? { doors } : {}),
    ...(water ? { water } : {}),
    ...(hazards ? { hazards } : {}),
    ...(levels ? { levels } : {}),
    ...(connectors ? { connectors } : {}),
    ...(links.length ? { links } : {}),
    ...(ways.rules.length ? { rules: ways.rules } : {}),
    ...(lighting ? { lighting } : {}),
    ...(vessel ? { vessel } : {}),
  }
}
