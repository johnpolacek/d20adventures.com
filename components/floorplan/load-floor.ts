"use server"

import { floorFromMetres } from "@d20/gm-core/sheet/placement"
import { floorPlanFor } from "@d20/stage/plans/index"
import type { FloorHazard, FloorPoint, FloorSolid, FloorView } from "./view"

const round = (value: number) => Math.round(value * 100) / 100
const roundPoint = (point: { x: number; y: number }): FloorPoint => ({ x: round(point.x), y: round(point.y) })
const roundSolid = (solid: { kind: "rect"; x: number; y: number; halfWidth: number; halfDepth: number; turn: number; top?: number } | { kind: "circle"; x: number; y: number; radius: number; top?: number }): FloorSolid => {
  const top = solid.top === undefined ? {} : { top: round(solid.top) }
  return solid.kind === "circle"
    ? { kind: "circle", x: round(solid.x), y: round(solid.y), radius: round(solid.radius), ...top }
    : { kind: "rect", x: round(solid.x), y: round(solid.y), halfWidth: round(solid.halfWidth), halfDepth: round(solid.halfDepth), turn: Math.round(solid.turn * 10000) / 10000, ...top }
}

/** An encounter's floor in feet, as plain data for the plan, or null when the encounter has no floor plan. */
export async function loadFloorView(encounterId: string): Promise<FloorView | null> {
  const plan = await floorPlanFor(encounterId)
  if (!plan) return null
  const floor = floorFromMetres(plan)
  const solids = floor.solids.map(roundSolid)
  const doors: [FloorPoint, FloorPoint][] = floor.doors.map(([inside, outside]) => [roundPoint(inside), roundPoint(outside)])
  const water = floor.water?.length ? floor.water.map((ring) => ring.map(roundPoint)) : undefined
  const hazards: FloorHazard[] | undefined = floor.hazards?.length
    ? floor.hazards.map((hazard) => ({ id: hazard.id, kind: hazard.kind, label: hazard.label, shape: roundSolid(hazard.shape) }))
    : undefined
  return {
    encounterId,
    title: plan.title,
    ...(plan.location ? { location: plan.location } : {}),
    solids,
    places: floor.places.map((place) => ({ id: place.id, label: place.label, at: roundPoint(place.at) })),
    ...(doors.length ? { doors } : {}),
    ...(water ? { water } : {}),
    ...(hazards ? { hazards } : {}),
  }
}
