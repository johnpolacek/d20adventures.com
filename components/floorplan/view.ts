// The floor plan as the site draws it, in the engine's feet, and the pure sums behind the drawing. No React here, so a
// script can check the view box and the rect rotation without a browser.

import type { AwareFloor } from "@d20/gm-core/sheet/awareness"
import type { ConditionEntry } from "@d20/gm-core/sheet/condition-entry"
import { adrift, type Drift, type Vessel } from "@d20/gm-core/sheet/drift"
import type { ReachableArea } from "@d20/gm-core/sheet/floor-move"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import type { FloorLevel, LevelConnector, SetHazardKind } from "@d20/gm-core/sheet/space"
import type { Lighting } from "@d20/gm-core/sheet/sight"
import type { EncounterTraversalRule, TraversalLink } from "@d20/gm-core/sheet/traversal-types"
import type { SpellEffect, TurnEffect } from "@d20/gm-core/sheet/turn-effect"
import type { Size } from "@d20/srd"

export type FloorPoint = { x: number; y: number; z?: number }

/** A solid thing of the floor. `top` is its height in feet: none is a wall to the ceiling. */
export type FloorSolid =
  | { id?: string; kind: "rect"; x: number; y: number; halfWidth: number; halfDepth: number; turn: number; top?: number; illusory?: true; climbable?: boolean }
  | { id?: string; kind: "circle"; x: number; y: number; radius: number; top?: number; illusory?: true; climbable?: boolean }

export type FloorPlace = { id: string; label: string; at: FloorPoint }

export type FloorHazard = { id: string; kind: SetHazardKind; label: string; shape: FloorSolid }

/** What the client needs to draw an encounter's floor: plain data, sent from the server. */
export type FloorView = {
  encounterId: string
  title: string
  location?: string
  solids: FloorSolid[]
  places: FloorPlace[]
  doors?: [FloorPoint, FloorPoint][]
  water?: FloorPoint[][]
  hazards?: FloorHazard[]
  levels?: FloorLevel[]
  connectors?: LevelConnector[]
  links?: TraversalLink[]
  /** The encounter's rules on its ways across, less what is secret, and its light. */
  rules?: EncounterTraversalRule[]
  lighting?: Lighting
  /** A boat lying here that may cast off and drift. */
  vessel?: Vessel
}

/** A character as the plan reads one: a turn character fits it. */
export type FloorToken = {
  id: string
  name: string
  type: string
  image?: string
  position?: FloorPoint
  hitPoints?: number
  healthPercent?: number
  dead?: true
  fled?: true
  initiative?: number
  sheet?: Sheet
  statBlock?: string
  size?: Size
  side?: "party" | "none"
  yielded?: true
  master?: { id: string; side: "party" | "foe" | "none" }
  conditions?: readonly ConditionEntry[]
  turnEffects?: readonly TurnEffect[]
  spellEffects?: readonly SpellEffect[]
  movementUsed?: number
}

export type ViewBox = { x: number; y: number; w: number; h: number }

/** The same floor with its boat as far off as a turn has it. */
export function viewAdrift(view: FloorView, drift: Drift | undefined): FloorView {
  return view.vessel && drift ? adrift({ ...view, doors: view.doors ?? [] }, drift) : view
}

/** Adapt a client `FloorView` to the rules engine's `Floor` geometry. */
export function floorFromView(view: FloorView): AwareFloor {
  return {
    solids: view.solids,
    doors: view.doors ?? [],
    ...(view.water?.length ? { water: view.water } : {}),
    ...(view.hazards?.length ? { hazards: view.hazards } : {}),
    ...(view.levels?.length ? { levels: view.levels } : {}),
    ...(view.connectors?.length ? { connectors: view.connectors } : {}),
    ...(view.links?.length ? { links: view.links } : {}),
    ...(view.rules?.length ? { rules: view.rules } : {}),
    ...(view.lighting ? { lighting: view.lighting } : {}),
    ...(view.vessel ? { vessel: view.vessel } : {}),
    waypoints: view.places.map((place) => place.at),
  }
}

/**
 * Merge reachable grid cells row-by-row into compact SVG path strings so the movement zone draws with zero internal
 * seams and minimal DOM nodes. Splits normal, difficult-terrain, and open-water cells into separate layers.
 */
export function reachableFillPaths(area: ReachableArea): { all: string; difficult: string; water: string } {
  if (!area.cells.length) return { all: "", difficult: "", water: "" }
  const step = area.cellSize
  const half = step / 2
  const round = (n: number) => Math.round(n * 100) / 100 + 0

  const buildRows = (cells: readonly { x: number; y: number }[]): string => {
    if (!cells.length) return ""
    const byRow = new Map<number, number[]>()
    for (const cell of cells) {
      const y = round(cell.y)
      const list = byRow.get(y)
      if (list) list.push(cell.x)
      else byRow.set(y, [cell.x])
    }
    const parts: string[] = []
    const rows = [...byRow.entries()].sort((a, b) => a[0] - b[0])
    for (const [y, xs] of rows) {
      xs.sort((a, b) => a - b)
      const top = round(y - half)
      const h = round(step)
      let start = xs[0]
      let prev = xs[0]
      const emit = (fromX: number, toX: number) => {
        const x0 = round(fromX - half)
        const w = round(toX - fromX + step)
        parts.push(`M${x0} ${top}h${w}v${h}h${round(-w)}Z`)
      }
      for (let i = 1; i < xs.length; i++) {
        if (xs[i] - prev <= step + 0.05) {
          prev = xs[i]
        } else {
          emit(start, prev)
          start = xs[i]
          prev = xs[i]
        }
      }
      emit(start, prev)
    }
    return parts.join("")
  }

  return {
    all: buildRows(area.cells),
    difficult: buildRows(area.cells.filter((cell) => cell.difficult)),
    water: buildRows(area.cells.filter((cell) => cell.water)),
  }
}

/** Convert merged reachable perimeter edges into a single SVG path string. */
export function reachableOutlinePath(area: ReachableArea): string {
  if (!area.outline.length) return ""
  return area.outline.map((e) => `M${e.x1} ${e.y1}L${e.x2} ${e.y2}`).join("")
}

/** Convert a pointer's client coordinates into floor feet inside the SVG's `viewBox`. */
export function clientToFloorPoint(svg: SVGSVGElement, view: ViewBox, clientX: number, clientY: number): FloorPoint | null {
  const ctm = svg.getScreenCTM()
  if (ctm) {
    const pt = svg.createSVGPoint()
    pt.x = clientX
    pt.y = clientY
    const mapped = pt.matrixTransform(ctm.inverse())
    if (Number.isFinite(mapped.x) && Number.isFinite(mapped.y)) {
      return { x: mapped.x, y: mapped.y }
    }
  }
  const rect = svg.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  const scale = Math.min(rect.width / view.w, rect.height / view.h)
  const drawnW = view.w * scale
  const drawnH = view.h * scale
  const offsetX = (rect.width - drawnW) / 2
  const offsetY = (rect.height - drawnH) / 2
  const x = view.x + (clientX - rect.left - offsetX) / scale
  const y = view.y + (clientY - rect.top - offsetY) / scale
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null
}

/** Feet of floor kept round the tokens and the named places. */
export const VIEW_PAD = 15
/** The narrowest view, so a lone token does not fill the panel. */
export const VIEW_MIN_WIDTH = 50
export const VIEW_ASPECT = 16 / 9
/** Anything this tall or taller reads as a wall. */
export const TALL_FEET = 6

export const isTall = (solid: FloorSolid): boolean => solid.top === undefined || solid.top >= TALL_FEET

/** A named place this near a token is kept in view. Farther ones, such as a trail's far end, would shrink the action. */
export const VIEW_PLACE_REACH = 40

/**
 * The view that fits the tokens and the named places near them, with padding, widened to 16:9 about its centre. With
 * no tokens it fits every named place.
 */
export function viewBoxFor(tokens: readonly FloorPoint[], places: readonly FloorPoint[]): ViewBox {
  const near = tokens.length ? places.filter((place) => tokens.some((token) => between(token, place) <= VIEW_PLACE_REACH)) : places
  const points = [...tokens, ...near]
  if (!points.length) return { x: -VIEW_MIN_WIDTH / 2, y: -VIEW_MIN_WIDTH / VIEW_ASPECT / 2, w: VIEW_MIN_WIDTH, h: VIEW_MIN_WIDTH / VIEW_ASPECT }
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const minX = Math.min(...xs) - VIEW_PAD
  const maxX = Math.max(...xs) + VIEW_PAD
  const minY = Math.min(...ys) - VIEW_PAD
  const maxY = Math.max(...ys) + VIEW_PAD
  let w = Math.max(maxX - minX, VIEW_MIN_WIDTH)
  let h = maxY - minY
  if (w / h < VIEW_ASPECT) w = h * VIEW_ASPECT
  else h = w / VIEW_ASPECT
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  return { x: cx - w / 2, y: cy - h / 2, w, h }
}

/** Whether any of a solid could fall inside the view, by its bounding circle. */
export function solidInView(solid: FloorSolid, view: ViewBox): boolean {
  const reach = solid.kind === "circle" ? solid.radius : Math.hypot(solid.halfWidth, solid.halfDepth)
  return solid.x + reach > view.x && solid.x - reach < view.x + view.w && solid.y + reach > view.y && solid.y - reach < view.y + view.h
}

/**
 * The SVG rotation, in degrees, that draws a rect as the engine reads it. The engine's point-in-rect test is
 * |dx·cos − dy·sin| < halfWidth and |dx·sin + dy·cos| < halfDepth, which rotates the offset by +turn into the rect's own
 * frame, so the rect's own frame is drawn rotated by −turn.
 */
export const rectDegrees = (turn: number): number => (-turn * 180) / Math.PI

/** The engine's test, for checking the drawing against it. */
export function insideRect(solid: Extract<FloorSolid, { kind: "rect" }>, point: FloorPoint): boolean {
  const dx = point.x - solid.x
  const dy = point.y - solid.y
  const cos = Math.cos(solid.turn)
  const sin = Math.sin(solid.turn)
  return Math.abs(dx * cos - dy * sin) < solid.halfWidth && Math.abs(dx * sin + dy * cos) < solid.halfDepth
}

/** Where a point of a rect's own frame lands once drawn: what SVG's translate then rotate does. */
export function drawnRectPoint(solid: Extract<FloorSolid, { kind: "rect" }>, local: FloorPoint): FloorPoint {
  const angle = (rectDegrees(solid.turn) * Math.PI) / 180
  return { x: solid.x + local.x * Math.cos(angle) - local.y * Math.sin(angle), y: solid.y + local.x * Math.sin(angle) + local.y * Math.cos(angle) }
}

const SCALE_STEPS = [5, 10, 20, 25, 50, 100, 200, 500]

/** A round length of feet for the scale bar, about a fifth of the view or less. */
export function scaleFeet(viewWidth: number): number {
  return SCALE_STEPS.filter((step) => step <= viewWidth * 0.22).pop() ?? SCALE_STEPS[0]
}

export const between = (a: FloorPoint, b: FloorPoint): number => Math.hypot(b.x - a.x, b.y - a.y)

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return "?"
  return parts
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("")
}
