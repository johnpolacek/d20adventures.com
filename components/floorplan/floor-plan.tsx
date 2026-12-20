"use client"

// An encounter's floor from above, in feet: north up, x to the right, y down. Solids by height, water, static ground
// hazards, named places, and a token for every character with a position, which slides when the engine moves them.
// With `onPick` a token is a button that picks a character to examine. With `moveMode` the active hero's reachable
// movement zone is shaded, hovering previews the shortest legal path with exact feet, terrain badges, and Opportunity
// Attack warnings, and clicking locks the destination to confirm and dispatch into the active turn. With `aimMode`
// the player can aim area or point spells with true-scale footprints, range clamping, wall line-of-effect checks, and
// friendly-fire warnings.

import {
  buildMoveDestination,
  type FloorCreature,
  type FloorMover,
  type MoveDestination,
  type MovementPreview,
  movementPreview,
  type ReachableArea,
  reachableArea,
} from "@d20/gm-core/sheet/floor-move"
import {
  type AimableSpell,
  aimableSpellsOf,
  buildSpellAimDestination,
  type SpellAimCreature,
  type SpellAimDestination,
  type SpellAimPreview,
  spellAimPreview,
} from "@d20/gm-core/sheet/floor-spell-aim"
import type { HazardRuntimeState } from "@d20/gm-core/sheet/hazards-state"
import { moveBudget } from "@d20/gm-core/sheet/moves"
import type { FloorLevel } from "@d20/gm-core/sheet/space"
import type { TraversalLink } from "@d20/gm-core/sheet/traversal-types"
import { sizeOf, spaceOf } from "@d20/gm-core/sheet/space"
import { type NpcSightline, visionConePolygon } from "@d20/gm-core/sheet/stealth-sightlines"
import type { Aimed } from "@d20/gm-core/sheet/spell-space"
import type { Spell } from "@d20/srd/schema/spells"
import { Button } from "@d20/ui/button"
import { AlertTriangle, Check, Compass, MapPin, Wand2, X } from "@d20/ui/pen-icons"
import { titleCase } from "@d20/ui/utils"
import { memo, useEffect, useId, useMemo, useRef, useState } from "react"
import { pictureAt } from "@/lib/images"
import { cn } from "@/lib/utils"
import { findCurrentActor, isDown } from "@/lib/utils/turn-actors"
import {
  between,
  clientToFloorPoint,
  type FloorHazard,
  type FloorPlace,
  type FloorPoint,
  type FloorSolid,
  type FloorToken,
  type FloorView,
  floorFromView,
  initials,
  isTall,
  reachableFillPaths,
  reachableOutlinePath,
  rectDegrees,
  scaleFeet,
  type ViewBox,
  viewBoxFor,
} from "./view"

const COLORS = {
  frame: "#241f18",
  ground: "#2c261e",
  tall: "#0d0b08",
  tallEdge: "#4a3f30",
  low: "#5e4e3a",
  lowEdge: "#8a7355",
  water: "#183247",
  waterEdge: "#3a6687",
  hazardRubble: "#7c6138",
  hazardIce: "#5b89a6",
  hazardFire: "#b84b27",
  reachFill: "#4f86d4",
  reachDifficult: "#d99b3e",
  reachWater: "#38bdf8",
  reachOutline: "#7fa8d9",
  pathSafe: "#fcd34d",
  pathDanger: "#e39a7c",
  pathClamped: "#d9a441",
  spellFill: "#7067b7",
  spellEdge: "#b3aaf0",
  spellRange: "#9b92d8",
  place: "#d9c9a3",
  outline: "#141009",
  label: "#f0e6cf",
  active: "#fbbf24",
  pc: { fill: "#2c4a72", ring: "#7fa8d9" },
  npc: { fill: "#6e2f2a", ring: "#d98b7f" },
} as const

const DISPLAY_FONT = "var(--font-display), ui-serif, Georgia, serif"
const SANS_FONT = "var(--font-sans), ui-sans-serif, system-ui, sans-serif"
const MONO_FONT = "var(--font-mono), ui-monospace, monospace"

/** Remaining movement speed in feet for a token, using the rules engine when a sheet or stat block is present. */
export function remainingSpeedOf(active: FloorToken | undefined, characters: readonly FloorToken[], override?: number): number {
  if (override !== undefined) return Math.max(0, override)
  if (!active) return 0
  const hasRules = Boolean(active.sheet || active.statBlock)
  if (hasRules) {
    const others = characters.filter((character) => character.id !== active.id)
    return moveBudget(active as FloorMover, others as FloorCreature[])
  }
  return Math.max(0, 30 - Math.max(0, active.movementUsed ?? 0))
}

/** Resolve the list of aimable spells for the active token (explicit override or derived from sheet/statBlock). */
export function resolveAimableSpells(active: FloorToken | undefined, override?: readonly Spell[]): AimableSpell[] {
  if (override?.length) {
    return override.map((spell) => {
      const dummy: SpellAimCreature = { id: active?.id ?? "caster", type: active?.type ?? "pc", position: { x: 0, y: 0 }, sheet: active?.sheet, statBlock: active?.statBlock }
      const sample = spellAimPreview({ solids: [], doors: [] }, dummy, spell, { x: 10, y: 0 }, [])
      return {
        spell,
        areaLabel: sample.areaLabel,
        rangeLabel: sample.maxRange !== undefined ? `${sample.maxRange} ft` : spell.range.kind === "self" ? "Self" : "Sight",
      }
    })
  }
  if (!active) return []
  return aimableSpellsOf(active as SpellAimCreature)
}

const SightlinesLayer = memo(function SightlinesLayer({
  sightlines,
  floor,
}: {
  sightlines?: readonly NpcSightline[]
  floor: ReturnType<typeof floorFromView>
}) {
  if (!sightlines?.length) return null
  return (
    <g aria-hidden="true">
      {sightlines.map((sl) => {
        const poly = visionConePolygon(sl, floor, 16)
        if (poly.length < 3) return null
        const d = `${poly.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(" ")} Z`
        const fill = sl.alertness === "alert" ? "#ef4444" : sl.alertness === "suspicious" ? "#f59e0b" : "#eab308"
        const opacity = sl.alertness === "alert" ? 0.24 : sl.alertness === "suspicious" ? 0.19 : 0.12
        return <path key={sl.npcId} d={d} fill={fill} fillOpacity={opacity} stroke={fill} strokeOpacity={0.4} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
      })}
    </g>
  )
})

const WaterLayer = memo(function WaterLayer({ water }: { water?: readonly (readonly FloorPoint[])[] }) {
  if (!water?.length) return null
  const d = water
    .map((ring) => (ring.length ? `M${ring.map((p) => `${p.x} ${p.y}`).join("L")}Z` : ""))
    .filter(Boolean)
    .join(" ")
  if (!d) return null
  return (
    <g style={{ pointerEvents: "none" }}>
      <path d={d} fill={COLORS.water} fillRule="evenodd" stroke={COLORS.waterEdge} strokeWidth={1.25} vectorEffect="non-scaling-stroke" opacity={0.92} />
    </g>
  )
})

const HazardsLayer = memo(function HazardsLayer({ hazards }: { hazards?: readonly FloorHazard[] }) {
  if (!hazards?.length) return null
  return (
    <g style={{ pointerEvents: "none" }}>
      {hazards.map((hazard) => {
        const fill = hazard.kind === "fire" ? COLORS.hazardFire : hazard.kind === "ice" ? COLORS.hazardIce : COLORS.hazardRubble
        const solid = hazard.shape
        const paint = { fill, fillOpacity: 0.28, stroke: fill, strokeOpacity: 0.65, strokeWidth: 1, strokeDasharray: hazard.kind === "rubble" ? "3 2" : undefined, vectorEffect: "non-scaling-stroke" as const }
        return solid.kind === "circle" ? (
          <circle key={hazard.id} cx={solid.x} cy={solid.y} r={solid.radius} {...paint} />
        ) : (
          <rect
            key={hazard.id}
            x={-solid.halfWidth}
            y={-solid.halfDepth}
            width={solid.halfWidth * 2}
            height={solid.halfDepth * 2}
            transform={`translate(${solid.x} ${solid.y}) rotate(${rectDegrees(solid.turn)})`}
            {...paint}
          />
        )
      })}
    </g>
  )
})

// Subtle elevated floor outlines (balconies, galleries, roofs, upper decks).
const LevelsLayer = memo(function LevelsLayer({ levels }: { levels?: readonly FloorLevel[] }) {
  if (!levels?.length) return null
  return (
    <g style={{ pointerEvents: "none" }}>
      {levels.map((lvl) => (
        <polygon
          key={lvl.id}
          points={lvl.polygon.map((p) => `${p.x},${p.y}`).join(" ")}
          fill="#4a3f30"
          fillOpacity={0.18}
          stroke="#c8b38c"
          strokeOpacity={0.45}
          strokeWidth={1.25}
          strokeDasharray={lvl.dropEdge ? "4 3" : undefined}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </g>
  )
})

// Architectural markers for visible TraversalLinks (doors, open windows, stairs, ladders, ropes, crawlspaces, gaps).
const LinksLayer = memo(function LinksLayer({ links }: { links?: readonly TraversalLink[] }) {
  if (!links?.length) return null
  return (
    <g style={{ pointerEvents: "none" }}>
      {links.map((link) => {
        if (link.state === "hidden" || link.state === "removed") return null
        const stroke =
          link.state === "locked" || link.state === "barred" || link.state === "blocked"
            ? "#e39a7c"
            : link.kind === "window"
              ? "#fcd34d"
              : link.kind === "stairs" || link.kind === "ramp" || link.kind === "ladder" || link.kind === "rope"
                ? "#93c5fd"
                : link.kind === "crawlspace" || link.kind === "gap"
                  ? "#c4b5fd"
                  : "#d9c9a3"
        const dash = link.kind === "window" || link.kind === "crawlspace" || link.kind === "gap" ? "3 2" : link.kind === "ladder" || link.kind === "rope" ? "2 2" : undefined
        return (
          <line
            key={link.id}
            x1={link.from.x}
            y1={link.from.y}
            x2={link.to.x}
            y2={link.to.y}
            stroke={stroke}
            strokeOpacity={link.state === "open" || link.state === "broken" ? 0.78 : 0.45}
            strokeWidth={link.kind === "door" || link.kind === "window" ? 2.2 : 1.75}
            strokeDasharray={dash}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        )
      })}
    </g>
  )
})

// The static layer: hundreds of solids, drawn once per floor and never again when a token moves.
const SolidsLayer = memo(function SolidsLayer({ solids }: { solids: readonly FloorSolid[] }) {
  const ordered = [...solids.filter((solid) => !isTall(solid)), ...solids.filter(isTall)]
  return (
    <g style={{ pointerEvents: "none" }}>
      {ordered.map((solid, index) => {
        const tall = isTall(solid)
        const paint = { fill: tall ? COLORS.tall : COLORS.low, stroke: tall ? COLORS.tallEdge : COLORS.lowEdge, strokeWidth: 1, vectorEffect: "non-scaling-stroke" as const }
        return solid.kind === "circle" ? (
          <circle key={index} cx={solid.x} cy={solid.y} r={solid.radius} {...paint} />
        ) : (
          <rect
            key={index}
            x={-solid.halfWidth}
            y={-solid.halfDepth}
            width={solid.halfWidth * 2}
            height={solid.halfDepth * 2}
            transform={`translate(${solid.x} ${solid.y}) rotate(${rectDegrees(solid.turn)})`}
            {...paint}
          />
        )
      })}
    </g>
  )
})

// Shaded reachable movement zone for the active hero's remaining Speed.
const ReachableLayer = memo(function ReachableLayer({ area }: { area: ReachableArea }) {
  const fills = useMemo(() => reachableFillPaths(area), [area])
  const outline = useMemo(() => reachableOutlinePath(area), [area])
  if (!fills.all) return null
  return (
    <g style={{ pointerEvents: "none" }}>
      <path d={fills.all} fill={COLORS.reachFill} fillOpacity={0.2} />
      {fills.difficult && <path d={fills.difficult} fill={COLORS.reachDifficult} fillOpacity={0.22} />}
      {fills.water && <path d={fills.water} fill={COLORS.reachWater} fillOpacity={0.22} />}
      {outline && <path d={outline} fill="none" stroke={COLORS.reachOutline} strokeOpacity={0.82} strokeWidth={1.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
    </g>
  )
})

// Live hover or locked-click dashed movement path, threat rings, and inline feet tag.
function MovePreviewLayer({
  preview,
  moverSize,
  locked,
  unit,
  view,
}: {
  preview: MovementPreview
  moverSize: ReturnType<typeof sizeOf>
  locked: boolean
  unit: number
  view: ViewBox
}) {
  const hasThreat = preview.opportunityAttackers.length > 0
  const stroke = hasThreat ? COLORS.pathDanger : preview.clamped ? COLORS.pathClamped : COLORS.pathSafe
  const points = preview.path.map((point) => `${point.x},${point.y}`).join(" ")
  const end = preview.endpoint
  const labelText = preview.blocked && !preview.clamped ? "Blocked" : `${preview.feet} / ${Math.round(preview.remainingSpeed)} ft`
  const moverExtra = Math.max(0, spaceOf(moverSize) - 5) / 2

  // Keep the inline SVG distance readout inside the visible viewBox.
  const padX = Math.max(26 * unit, 6)
  const padY = Math.max(16 * unit, 4)
  const tagX = Math.max(view.x + padX, Math.min(view.x + view.w - padX, end.x))
  const preferAbove = end.y - 16 * unit > view.y + padY
  const tagY = preferAbove ? end.y - 14 * unit : Math.min(view.y + view.h - padY, end.y + 20 * unit)

  return (
    <g style={{ pointerEvents: "none" }}>
      {/* Reach rings of enemies who would trigger an Opportunity Attack along this path */}
      {preview.opportunityAttackers.map((threat) => {
        const threatRadius = threat.reach + moverExtra + Math.max(0, spaceOf(threat.size) - 5) / 2
        return (
          <g key={threat.id}>
            <circle
              cx={threat.at.x}
              cy={threat.at.y}
              r={threatRadius}
              fill={COLORS.pathDanger}
              fillOpacity={0.11}
              stroke={COLORS.pathDanger}
              strokeOpacity={0.78}
              strokeWidth={1.5}
              strokeDasharray="5 4"
              vectorEffect="non-scaling-stroke"
            />
            <polygon
              points={`${threat.leaveAt.x},${threat.leaveAt.y - 5.5 * unit} ${threat.leaveAt.x + 5.5 * unit},${threat.leaveAt.y} ${threat.leaveAt.x},${threat.leaveAt.y + 5.5 * unit} ${threat.leaveAt.x - 5.5 * unit},${threat.leaveAt.y}`}
              fill={COLORS.pathDanger}
              stroke={COLORS.outline}
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        )
      })}

      {/* Faint dotted continuation when destination is beyond remaining Speed */}
      {preview.clamped && between(end, preview.destination) > 0.5 && (
        <line
          x1={end.x}
          y1={end.y}
          x2={preview.destination.x}
          y2={preview.destination.y}
          stroke={COLORS.label}
          strokeOpacity={0.35}
          strokeWidth={1.5}
          strokeDasharray="3 5"
          vectorEffect="non-scaling-stroke"
        />
      )}

      {/* Dashed legal movement path around walls and doorways */}
      {preview.path.length >= 2 && (
        <>
          <polyline
            points={points}
            fill="none"
            stroke={COLORS.outline}
            strokeOpacity={0.75}
            strokeWidth={4.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          <polyline
            points={points}
            fill="none"
            stroke={stroke}
            strokeWidth={2.5}
            strokeDasharray="7 5"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}

      {/* Intermediate corner turn dots */}
      {preview.path.slice(1, -1).map((waypoint, index) => (
        <circle key={index} cx={waypoint.x} cy={waypoint.y} r={2.4 * unit} fill={stroke} stroke={COLORS.outline} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      ))}

      {/* Endpoint destination marker */}
      {(!preview.blocked || preview.clamped) && preview.cost > 0.25 && (
        <g transform={`translate(${end.x} ${end.y})`}>
          {locked && <circle r={11 * unit} fill="none" stroke={stroke} strokeOpacity={0.5} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
          <circle r={6.5 * unit} fill={stroke} fillOpacity={locked ? 0.35 : 0.22} stroke={stroke} strokeWidth={2} vectorEffect="non-scaling-stroke" />
          <circle r={2.4 * unit} fill={stroke} />
        </g>
      )}

      {/* Inline feet label beside the destination */}
      <text
        x={tagX}
        y={tagY}
        textAnchor="middle"
        fontSize={11 * unit}
        fontWeight={700}
        fontFamily={MONO_FONT}
        fill={stroke}
        stroke={COLORS.outline}
        strokeWidth={3.5 * unit}
        strokeLinejoin="round"
        paintOrder="stroke"
      >
        {labelText}
      </text>
    </g>
  )
}

// True-scale spell footprint, max-range circle, line-of-effect ray, wall-block X, and inline readout tag.
function SpellAimLayer({
  preview,
  locked,
  unit,
  view,
}: {
  preview: SpellAimPreview
  locked: boolean
  unit: number
  view: ViewBox
}) {
  const isDanger = preview.blocked || preview.friendlyFire
  const fill = isDanger ? COLORS.pathDanger : COLORS.spellFill
  const fillOpacity = preview.blocked ? 0.14 : locked ? 0.3 : 0.23
  const stroke = isDanger ? COLORS.pathDanger : preview.foes.length > 0 ? COLORS.pathSafe : COLORS.spellEdge
  const dashed = preview.blocked ? "6 4" : locked ? undefined : "6 4"

  const anchor = preview.selfOrigin ? preview.toward : preview.origin
  const allyCount = preview.allies.length + (preview.includesCaster && preview.friendlyFire ? 1 : 0)
  const tagText = preview.blocked
    ? "Blocked by wall"
    : preview.friendlyFire
      ? `${preview.foes.length} ${preview.foes.length === 1 ? "foe" : "foes"} · ${allyCount} ${allyCount === 1 ? "ally" : "allies"}!`
      : preview.foes.length > 0
        ? `${preview.foes.length} ${preview.foes.length === 1 ? "foe" : "foes"}`
        : preview.clampedToRange && preview.maxRange !== undefined
          ? `${preview.maxRange} ft max`
          : `${Math.round(preview.distance)} ft`

  const padX = Math.max(38 * unit, 8)
  const padY = Math.max(16 * unit, 4)
  const tagX = Math.max(view.x + padX, Math.min(view.x + view.w - padX, anchor.x))
  const preferAbove = anchor.y - 16 * unit > view.y + padY
  const tagY = preferAbove ? anchor.y - 14 * unit : Math.min(view.y + view.h - padY, anchor.y + 20 * unit)

  return (
    <g style={{ pointerEvents: "none" }}>
      {/* Max range circle centered on caster for ranged/point spells */}
      {!preview.selfOrigin && preview.maxRange !== undefined && preview.maxRange > 0 && (
        <circle
          cx={preview.casterAt.x}
          cy={preview.casterAt.y}
          r={preview.maxRange}
          fill="none"
          stroke={COLORS.spellRange}
          strokeOpacity={0.45}
          strokeWidth={1.5}
          strokeDasharray="6 6"
          vectorEffect="non-scaling-stroke"
        />
      )}

      {/* Line-of-effect ray from caster to origin */}
      {!preview.selfOrigin && between(preview.casterAt, preview.origin) > 0.25 && (
        <>
          <line
            x1={preview.casterAt.x}
            y1={preview.casterAt.y}
            x2={preview.blocked && preview.blockedAt ? preview.blockedAt.x : preview.origin.x}
            y2={preview.blocked && preview.blockedAt ? preview.blockedAt.y : preview.origin.y}
            stroke={preview.blocked ? COLORS.pathDanger : COLORS.spellRange}
            strokeOpacity={preview.blocked ? 0.8 : 0.55}
            strokeWidth={1.75}
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />
          {preview.clampedToRange && between(preview.origin, preview.aimPoint) > 0.5 && (
            <line
              x1={preview.origin.x}
              y1={preview.origin.y}
              x2={preview.aimPoint.x}
              y2={preview.aimPoint.y}
              stroke={COLORS.label}
              strokeOpacity={0.3}
              strokeWidth={1.25}
              strokeDasharray="2 5"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </>
      )}

      {/* True-scale spell footprint */}
      {preview.footprint.kind === "circle" && (
        <circle
          cx={preview.footprint.center.x}
          cy={preview.footprint.center.y}
          r={preview.footprint.radius}
          fill={fill}
          fillOpacity={fillOpacity}
          stroke={stroke}
          strokeWidth={locked ? 2.5 : 2}
          strokeDasharray={dashed}
          vectorEffect="non-scaling-stroke"
        />
      )}
      {preview.footprint.kind === "rect" && (
        <rect
          x={preview.footprint.center.x - preview.footprint.halfWidth}
          y={preview.footprint.center.y - preview.footprint.halfDepth}
          width={preview.footprint.halfWidth * 2}
          height={preview.footprint.halfDepth * 2}
          fill={fill}
          fillOpacity={fillOpacity}
          stroke={stroke}
          strokeWidth={locked ? 2.5 : 2}
          strokeDasharray={dashed}
          vectorEffect="non-scaling-stroke"
        />
      )}
      {preview.footprint.kind === "polygon" && (
        <polygon
          points={preview.footprint.points.map((p) => `${p.x},${p.y}`).join(" ")}
          fill={fill}
          fillOpacity={fillOpacity}
          stroke={stroke}
          strokeWidth={locked ? 2.5 : 2}
          strokeLinejoin="round"
          strokeDasharray={dashed}
          vectorEffect="non-scaling-stroke"
        />
      )}
      {preview.footprint.kind === "point" && (
        <g transform={`translate(${preview.footprint.at.x} ${preview.footprint.at.y})`}>
          {locked && <circle r={11 * unit} fill="none" stroke={stroke} strokeOpacity={0.55} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
          <circle r={6.5 * unit} fill={fill} fillOpacity={0.3} stroke={stroke} strokeWidth={2} vectorEffect="non-scaling-stroke" />
          <line x1={-9 * unit} y1={0} x2={9 * unit} y2={0} stroke={stroke} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          <line x1={0} y1={-9 * unit} x2={0} y2={9 * unit} stroke={stroke} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        </g>
      )}

      {/* Origin pin for ranged area spells */}
      {!preview.selfOrigin && preview.footprint.kind !== "point" && (
        <circle cx={preview.origin.x} cy={preview.origin.y} r={2.8 * unit} fill={stroke} stroke={COLORS.outline} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      )}

      {/* Wall-block impact X marker */}
      {preview.blocked && preview.blockedAt && (
        <g transform={`translate(${preview.blockedAt.x} ${preview.blockedAt.y})`}>
          <line x1={-6 * unit} y1={-6 * unit} x2={6 * unit} y2={6 * unit} stroke={COLORS.pathDanger} strokeWidth={2.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <line x1={6 * unit} y1={-6 * unit} x2={-6 * unit} y2={6 * unit} stroke={COLORS.pathDanger} strokeWidth={2.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </g>
      )}

      {/* Inline status tag */}
      <text
        x={tagX}
        y={tagY}
        textAnchor="middle"
        fontSize={11 * unit}
        fontWeight={700}
        fontFamily={MONO_FONT}
        fill={stroke}
        stroke={COLORS.outline}
        strokeWidth={3.5 * unit}
        strokeLinejoin="round"
        paintOrder="stroke"
      >
        {tagText}
      </text>
    </g>
  )
}

// A place's name as the plan shows it: its leading article dropped, and cut short where it runs long.
const placeName = (label: string) => {
  const name = titleCase(label.replace(/^the\s+/i, ""))
  return name.length > 22 ? `${name.slice(0, 21).trimEnd()}…` : name
}

// The named places, each a dot with its name above. A name is left out where it would lie over a token or over a
// name already drawn, nearest the middle of the view first: in a crowded saloon the tokens matter more.
function PlacesLayer({ places, unit, view, taken }: { places: readonly FloorPlace[]; unit: number; view: ViewBox; taken: readonly { x: number; y: number }[] }) {
  const size = 10 * unit
  const centre = { x: view.x + view.w / 2, y: view.y + view.h / 2 }
  type Box = { x0: number; x1: number; y0: number; y1: number }
  const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
  // A token with the distance written under it.
  const boxes: Box[] = taken.map((at) => ({ x0: at.x - 16 * unit, x1: at.x + 16 * unit, y0: at.y - 14 * unit, y1: at.y + 26 * unit }))
  const named = new Set<string>()
  for (const place of [...places].sort((a, b) => between(a.at, centre) - between(b.at, centre))) {
    const half = (placeName(place.label).length * 6.2 * unit) / 2
    const box: Box = { x0: place.at.x - half, x1: place.at.x + half, y0: place.at.y - 15 * unit, y1: place.at.y - 1 * unit }
    if (box.x0 < view.x || box.x1 > view.x + view.w || box.y0 < view.y || boxes.some((other) => overlaps(box, other))) continue
    boxes.push(box)
    named.add(place.id)
  }
  return (
    <g style={{ pointerEvents: "none" }}>
      {places.map((place) => (
        <g key={place.id}>
          <circle cx={place.at.x} cy={place.at.y} r={1.6 * unit} fill={COLORS.place} opacity={0.7} />
          {named.has(place.id) && (
            <text
              x={place.at.x}
              y={place.at.y - 3.5 * unit}
              textAnchor="middle"
              fontSize={size}
              fontFamily={DISPLAY_FONT}
              fill={COLORS.place}
              stroke={COLORS.outline}
              strokeWidth={3 * unit}
              strokeLinejoin="round"
              paintOrder="stroke"
              opacity={0.85}
            >
              {placeName(place.label)}
            </text>
          )}
        </g>
      ))}
    </g>
  )
}

function ScaleBar({ view, unit }: { view: ViewBox; unit: number }) {
  const feet = scaleFeet(view.w)
  const x = view.x + 12 * unit
  const y = view.y + view.h - 12 * unit
  const tick = 4 * unit
  const steps = feet >= 20 ? 4 : feet / 5
  return (
    <g style={{ pointerEvents: "none" }}>
      <rect x={x} y={y - tick / 2} width={feet} height={tick} fill={COLORS.outline} opacity={0.6} />
      {Array.from({ length: steps }, (_, index) => (
        <rect key={index} x={x + (feet / steps) * index} y={y - tick / 4} width={feet / steps} height={tick / 2} fill={index % 2 ? COLORS.outline : COLORS.label} />
      ))}
      <text x={x} y={y - tick} fontSize={10 * unit} fontFamily={SANS_FONT} fontWeight={600} fill={COLORS.label} stroke={COLORS.outline} strokeWidth={3 * unit} paintOrder="stroke">
        {feet} ft
      </text>
    </g>
  )
}

function Token({
  token,
  at,
  active,
  picked,
  threatening,
  spellCatch,
  feet,
  unit,
  clipId,
  onPick,
  nonInteractive,
}: {
  token: FloorToken
  at: { x: number; y: number }
  active: boolean
  picked: boolean
  threatening?: boolean
  spellCatch?: "foe" | "ally"
  feet?: number
  unit: number
  clipId: string
  onPick?: (id: string) => void
  nonInteractive?: boolean
}) {
  const r = Math.max(2.5, 10 * unit)
  const colors = token.type === "pc" ? COLORS.pc : COLORS.npc
  const image = token.image ? pictureAt(token.image, 64) : undefined
  const down = isDown(token)
  const pick =
    onPick && !nonInteractive
      ? {
          role: "button",
          tabIndex: 0,
          "aria-label": `Examine ${token.name}`,
          "aria-pressed": picked,
          onClick: (event: React.MouseEvent) => {
            event.stopPropagation()
            onPick(token.id)
          },
          onKeyDown: (event: React.KeyboardEvent) => {
            if (event.key !== "Enter" && event.key !== " ") return
            event.preventDefault()
            onPick(token.id)
          },
        }
      : {}
  const ringStroke =
    spellCatch === "ally" || threatening
      ? COLORS.pathDanger
      : spellCatch === "foe"
        ? COLORS.pathSafe
        : active
          ? COLORS.active
          : colors.ring
  return (
    <g
      className={cn("enter-fade", onPick && !nonInteractive && "cursor-pointer outline-none [&:focus-visible>circle:last-of-type]:stroke-white")}
      style={{
        transform: `translate(${at.x}px, ${at.y}px)`,
        transition: "transform 700ms ease-in-out, opacity 300ms",
        ...(nonInteractive ? { pointerEvents: "none" } : {}),
      }}
      opacity={down ? 0.4 : 1}
      {...pick}
    >
      <title>{token.name}</title>
      {/* The one examined wears a fine second ring, outside the turn's. */}
      {picked && <circle r={r + 7 * unit} fill="none" stroke={COLORS.label} strokeWidth={1} strokeDasharray={`${2 * unit} ${2 * unit}`} vectorEffect="non-scaling-stroke" />}
      {spellCatch === "foe" && <circle r={r + 6 * unit} fill={COLORS.pathSafe} fillOpacity={0.18} stroke={COLORS.pathSafe} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />}
      {spellCatch === "ally" && (
        <circle r={r + 6 * unit} fill={COLORS.pathDanger} fillOpacity={0.22} stroke={COLORS.pathDanger} strokeWidth={2.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      )}
      {threatening && !spellCatch && <circle r={r + 5 * unit} fill="none" stroke={COLORS.pathDanger} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />}
      {active && <circle r={r + 4 * unit} fill="none" stroke={COLORS.active} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />}
      <circle r={r} fill={colors.fill} />
      {image ? (
        <>
          <clipPath id={clipId}>
            <circle r={r} />
          </clipPath>
          <image href={image} x={-r} y={-r} width={r * 2} height={r * 2} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clipId})`} />
        </>
      ) : (
        <text textAnchor="middle" dominantBaseline="central" fontSize={r * 0.8} fontWeight={700} fontFamily={SANS_FONT} fill={COLORS.label} style={{ userSelect: "none" }}>
          {initials(token.name)}
        </text>
      )}
      <circle r={r} fill="none" stroke={ringStroke} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      {feet !== undefined && (
        <text
          y={r + 11 * unit}
          textAnchor="middle"
          fontSize={10 * unit}
          fontWeight={600}
          fontFamily={SANS_FONT}
          fill={COLORS.label}
          stroke={COLORS.outline}
          strokeWidth={3 * unit}
          strokeLinejoin="round"
          paintOrder="stroke"
        >
          {feet} ft
        </text>
      )}
    </g>
  )
}

// The CSS size the plan is drawn at, so labels and tokens keep a readable size in pixels at any zoom.
function useDrawnSize(ref: React.RefObject<SVGSVGElement | null>) {
  const [size, setSize] = useState({ w: 360, h: 202.5 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) setSize({ w: rect.width, h: rect.height })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])
  return size
}

export function FloorPlan({
  floor,
  characters,
  activeId,
  pickedId,
  onPick,
  fit = false,
  className,
  moveMode = false,
  remainingSpeed,
  fight = true,
  disengaged = false,
  hazards,
  sightlines,
  onMove,
  onStageMove,
  aimMode = false,
  aimSpell,
  aimableSpells,
  onAimSpellChange,
  onCastSpell,
  onStageSpell,
}: {
  floor: FloorView
  characters: readonly FloorToken[]
  /** The character whose turn it is. Absent, it is worked out from the characters' initiative and turn state. */
  activeId?: string
  /** The character being examined, ringed. */
  pickedId?: string
  /** Makes each token a button that picks its character. */
  onPick?: (id: string) => void
  /** Fill the parent's height as well as its width, as the expanded view does. */
  fit?: boolean
  className?: string
  /** When true, shades the active hero's reachable zone and previews/confirms movement on hover & click. */
  moveMode?: boolean
  /** Override for the active hero's remaining movement speed in feet. */
  remainingSpeed?: number
  /** Whether combat rules (Opportunity Attacks) apply. Defaults to true. */
  fight?: boolean
  /** Whether the active hero has Disengaged this turn. */
  disengaged?: boolean
  /** Dynamic ground hazards/surfaces for difficult terrain & frozen water. */
  hazards?: Partial<HazardRuntimeState>
  /** Non-combat NPC sightlines & vision cones (./stealth-sightlines). */
  sightlines?: readonly NpcSightline[]
  /** Dispatches a confirmed move destination into the active turn. */
  onMove?: (destination: MoveDestination) => void
  /** Optional: stages a confirmed move into the active turn's prompt so the player can pair it with an action. */
  onStageMove?: (destination: MoveDestination) => void
  /** When true, aims an area or point spell on the floor plan with true-scale footprint and friendly-fire warnings. */
  aimMode?: boolean
  /** Explicitly selected spell to aim; falls back to the first spell in `aimableSpells` / hero's known aimable spells. */
  aimSpell?: Spell | Aimed | null
  /** Optional explicit spell list for the Aim Spell picker; derived from the active hero's sheet when omitted. */
  aimableSpells?: readonly Spell[]
  /** Controlled callback when the player picks a different spell from the Aim Spell bar. */
  onAimSpellChange?: (spell: Spell) => void
  /** Dispatches a confirmed aimed spell cast into the active turn. */
  onCastSpell?: (destination: SpellAimDestination) => void
  /** Optional: stages a confirmed aimed spell into the active turn's prompt. */
  onStageSpell?: (destination: SpellAimDestination) => void
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "")
  const svgRef = useRef<SVGSVGElement>(null)
  const drawn = useDrawnSize(svgRef)

  const tokens = useMemo(
    () => characters.filter((character): character is FloorToken & { position: { x: number; y: number } } => Boolean(character.position) && !character.fled),
    [characters]
  )
  const active = activeId ?? findCurrentActor(characters as (FloorToken & { initiative?: number })[])?.id
  const activeToken = tokens.find((token) => token.id === active)

  const pointsKey = tokens.map((token) => `${token.id}:${token.position.x},${token.position.y}`).join(";")
  const view = useMemo(
    () =>
      viewBoxFor(
        tokens.map((token) => token.position),
        floor.places.map((place) => place.at)
      ),
    [pointsKey, floor.places]
  )
  // Feet per CSS pixel, as preserveAspectRatio "meet" draws the view.
  const unit = Math.max(view.w / drawn.w, view.h / drawn.h)

  const engineFloor = useMemo(() => floorFromView(floor), [floor])
  const effectiveSpeed = useMemo(() => remainingSpeedOf(activeToken, characters, remainingSpeed), [activeToken, characters, remainingSpeed])
  const availableSpells = useMemo(() => resolveAimableSpells(activeToken, aimableSpells), [activeToken, aimableSpells])
  const [selectedSpellId, setSelectedSpellId] = useState<string | null>(null)

  const activeSpell: Spell | Aimed | null = useMemo(() => {
    if (aimSpell) return aimSpell
    if (!availableSpells.length) return null
    return availableSpells.find((entry) => entry.spell.id === selectedSpellId)?.spell ?? availableSpells[0].spell
  }, [aimSpell, availableSpells, selectedSpellId])

  const aimActive = Boolean(aimMode && activeToken && !isDown(activeToken) && activeSpell)
  const moveActive = Boolean(!aimActive && moveMode && activeToken && !isDown(activeToken) && effectiveSpeed > 0)
  const canvasInteractive = moveActive || aimActive

  const [hoverPoint, setHoverPoint] = useState<FloorPoint | null>(null)
  const [pendingPoint, setPendingPoint] = useState<FloorPoint | null>(null)
  const [pendingAimPoint, setPendingAimPoint] = useState<FloorPoint | null>(null)

  const activePosKey = activeToken ? `${activeToken.id}:${activeToken.position.x},${activeToken.position.y}` : ""
  const activeSpellKey = activeSpell ? ("id" in activeSpell ? activeSpell.id : activeSpell.name) : ""
  useEffect(() => {
    setHoverPoint(null)
    setPendingPoint(null)
    setPendingAimPoint(null)
  }, [moveActive, aimActive, activePosKey, activeSpellKey, floor.encounterId])

  // Escape cancels a pending move or spell-aim confirmation first, before a parent fullscreen overlay closes.
  useEffect(() => {
    if (!pendingPoint && !pendingAimPoint) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      event.preventDefault()
      setPendingPoint(null)
      setPendingAimPoint(null)
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [pendingPoint, pendingAimPoint])

  const moveOpts = useMemo(
    () => ({ fight, disengaged, ...(hazards ? { hazards } : {}), encounterId: floor.encounterId }),
    [fight, disengaged, hazards, floor.encounterId]
  )

  const area = useMemo(() => {
    if (!moveActive || !activeToken) return null
    return reachableArea(engineFloor, activeToken as FloorMover, effectiveSpeed, tokens as FloorCreature[], moveOpts)
  }, [moveActive, engineFloor, activeToken, effectiveSpeed, tokens, moveOpts])

  const previewPoint = pendingPoint ?? hoverPoint
  const preview = useMemo(() => {
    if (!moveActive || !activeToken || !previewPoint) return null
    return movementPreview(engineFloor, activeToken as FloorMover, previewPoint, effectiveSpeed, tokens as FloorCreature[], moveOpts)
  }, [moveActive, engineFloor, activeToken, previewPoint, effectiveSpeed, tokens, moveOpts])

  const pendingDestination = useMemo(() => {
    if (!pendingPoint || !preview || preview.cost <= 0.25) return null
    return buildMoveDestination(preview, floor.places)
  }, [pendingPoint, preview, floor.places])

  const aimTargetPoint = pendingAimPoint ?? hoverPoint
  const spellPreview = useMemo(() => {
    if (!aimActive || !activeToken || !activeSpell || !aimTargetPoint) return null
    return spellAimPreview(engineFloor, activeToken as SpellAimCreature, activeSpell, aimTargetPoint, tokens as SpellAimCreature[])
  }, [aimActive, engineFloor, activeToken, activeSpell, aimTargetPoint, tokens])

  const pendingSpellDestination = useMemo(() => {
    if (!pendingAimPoint || !spellPreview || spellPreview.blocked) return null
    return buildSpellAimDestination(spellPreview, floor.places)
  }, [pendingAimPoint, spellPreview, floor.places])

  const threatIds = useMemo(() => new Set(preview?.opportunityAttackers.map((t) => t.id) ?? []), [preview])
  const spellCatches = useMemo(() => {
    const map = new Map<string, "foe" | "ally">()
    if (!spellPreview || spellPreview.blocked) return map
    for (const foe of spellPreview.foes) map.set(foe.id, "foe")
    for (const ally of spellPreview.allies) map.set(ally.id, "ally")
    if (spellPreview.includesCaster && spellPreview.friendlyFire && activeToken) {
      map.set(activeToken.id, "ally")
    }
    return map
  }, [spellPreview, activeToken])

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!canvasInteractive || !svgRef.current) return
    const pt = clientToFloorPoint(svgRef.current, view, event.clientX, event.clientY)
    if (pt) setHoverPoint(pt)
  }

  const handlePointerLeave = () => {
    if (canvasInteractive) setHoverPoint(null)
  }

  const handleSvgClick = (event: React.MouseEvent<SVGSVGElement>) => {
    if (!canvasInteractive || !activeToken || !svgRef.current) return
    const pt = clientToFloorPoint(svgRef.current, view, event.clientX, event.clientY)
    if (!pt) return
    if (aimActive && activeSpell) {
      const check = spellAimPreview(engineFloor, activeToken as SpellAimCreature, activeSpell, pt, tokens as SpellAimCreature[])
      if (!check.blocked) {
        setPendingAimPoint(check.selfOrigin ? check.toward : check.origin)
      } else {
        setPendingAimPoint(null)
      }
      return
    }
    if (moveActive) {
      const check = movementPreview(engineFloor, activeToken as FloorMover, pt, effectiveSpeed, tokens as FloorCreature[], moveOpts)
      if (check.cost > 0.25 && (!check.blocked || check.clamped)) {
        setPendingPoint(check.endpoint)
      } else {
        setPendingPoint(null)
      }
    }
  }

  const confirmMove = (mode: "dispatch" | "stage") => {
    if (!pendingDestination) return
    const chosen = pendingDestination
    setPendingPoint(null)
    setHoverPoint(null)
    if (mode === "stage" && onStageMove) onStageMove(chosen)
    else onMove?.(chosen)
  }

  const confirmSpell = (mode: "dispatch" | "stage") => {
    if (!pendingSpellDestination) return
    const chosen = pendingSpellDestination
    setPendingAimPoint(null)
    setHoverPoint(null)
    if (mode === "stage" && onStageSpell) onStageSpell(chosen)
    else onCastSpell?.(chosen)
  }

  const pickSpell = (spell: Spell) => {
    setSelectedSpellId(spell.id)
    setPendingAimPoint(null)
    onAimSpellChange?.(spell)
  }

  const speedLabel = Math.round(effectiveSpeed)
  const activeSpellName = activeSpell?.name ?? "Spell"
  const activeSpellInfo = availableSpells.find((entry) => activeSpell && "id" in activeSpell && entry.spell.id === activeSpell.id)

  return (
    <div className={cn("flex flex-col", fit ? "h-full w-full min-h-0" : "w-full", className)}>
      <div className={cn("relative", fit ? "flex min-h-0 flex-1 items-center justify-center" : "aspect-[16/9] w-full")}>
        <svg
          ref={svgRef}
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
          preserveAspectRatio="xMidYMid meet"
          className={cn("block h-full w-full select-none", canvasInteractive && "cursor-crosshair")}
          role="img"
          aria-label={
            aimActive
              ? `${floor.location || floor.title} — Aim ${activeSpellName}`
              : moveActive
                ? `${floor.location || floor.title} — Move mode (${speedLabel} ft remaining)`
                : floor.location || floor.title
          }
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onClick={handleSvgClick}
        >
          <clipPath id={`${uid}-view`}>
            <rect x={view.x} y={view.y} width={view.w} height={view.h} />
          </clipPath>
          <g clipPath={`url(#${uid}-view)`}>
            <rect x={view.x} y={view.y} width={view.w} height={view.h} fill={COLORS.ground} />
            <WaterLayer water={floor.water} />
            <LevelsLayer levels={floor.levels} />
            <HazardsLayer hazards={floor.hazards} />
            <SightlinesLayer sightlines={sightlines} floor={engineFloor} />
            {area && <ReachableLayer area={area} />}
            <SolidsLayer solids={floor.solids} />
            <LinksLayer links={floor.links} />
            <PlacesLayer places={floor.places} unit={unit} view={view} taken={tokens.map((token) => token.position)} />
            {preview && activeToken && <MovePreviewLayer preview={preview} moverSize={sizeOf(activeToken as FloorMover)} locked={Boolean(pendingPoint)} unit={unit} view={view} />}
            {spellPreview && <SpellAimLayer preview={spellPreview} locked={Boolean(pendingAimPoint)} unit={unit} view={view} />}
            {/* A stable order: moving a node in the DOM would cut its slide short. */}
            {tokens.map((token) => (
              <Token
                key={token.id}
                token={token}
                at={token.position}
                active={token.id === active}
                picked={token.id === pickedId}
                threatening={threatIds.has(token.id)}
                spellCatch={spellCatches.get(token.id)}
                onPick={onPick}
                nonInteractive={canvasInteractive}
                feet={activeToken && token.id !== active ? Math.round(between(activeToken.position, token.position)) : undefined}
                unit={unit}
                clipId={`${uid}-${token.id.replace(/[^a-zA-Z0-9_-]/g, "")}`}
              />
            ))}
            <ScaleBar view={view} unit={unit} />
          </g>
          <rect x={view.x} y={view.y} width={view.w} height={view.h} fill="none" stroke={COLORS.frame} strokeWidth={2} vectorEffect="non-scaling-stroke" />
        </svg>
      </div>

      {/* Interactive Aim Spell HUD bar */}
      {aimMode && (
        <div className="flex flex-col border-t border-white/15 bg-black/90 font-sans text-xs text-zinc-200" role="status" aria-live="polite">
          {!aimSpell && availableSpells.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-white/10 px-3 py-1.5">
              {availableSpells.map((entry) => {
                const selected = activeSpell && "id" in activeSpell && activeSpell.id === entry.spell.id
                return (
                  <Button
                    key={entry.spell.id}
                    variant="plain"
                    type="button"
                    aria-pressed={Boolean(selected)}
                    onClick={() => pickSpell(entry.spell)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-4xs font-medium transition-colors",
                      selected
                        ? "border-primary-400 bg-primary-600/35 text-white"
                        : "border-white/15 bg-white/5 text-zinc-300 hover:border-primary-400/60 hover:text-white"
                    )}
                  >
                    <span>{entry.spell.name}</span>
                    <span className="font-mono opacity-75">{entry.areaLabel}</span>
                  </Button>
                )
              })}
            </div>
          )}
          <div className="flex min-h-[44px] flex-wrap items-center justify-between gap-2 px-3 py-2">
            {!aimActive ? (
              <span className="text-zinc-400">No area or point spells available to aim.</span>
            ) : pendingSpellDestination && spellPreview ? (
              <>
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-primary-200">
                    <Wand2 className="h-3.5 w-3.5 shrink-0" />
                    {spellPreview.spellName}
                  </span>
                  <span className="font-mono text-4xs text-zinc-400">
                    {spellPreview.areaLabel}
                    {spellPreview.maxRange !== undefined ? ` · ${Math.round(spellPreview.distance)} / ${spellPreview.maxRange} ft` : ""}
                  </span>
                  {spellPreview.foes.length > 0 && (
                    <span className="rounded-sm border border-accent-400/40 bg-accent-500/15 px-1.5 py-0.5 text-4xs font-medium text-accent-200">
                      {spellPreview.foes.length} {spellPreview.foes.length === 1 ? "foe" : "foes"}: {spellPreview.foes.map((f) => f.name).join(", ")}
                    </span>
                  )}
                  {spellPreview.friendlyFire && (
                    <span className="inline-flex items-center gap-1 rounded-sm border border-[#e39a7c]/50 bg-[#e39a7c]/15 px-1.5 py-0.5 text-4xs font-medium text-[#e39a7c]">
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      Friendly fire:{" "}
                      {[...spellPreview.allies.map((a) => a.name), ...(spellPreview.includesCaster ? [activeToken?.name ?? "Caster"] : [])].join(", ")}
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {onCastSpell && (
                    <Button size="sm" variant="primary" type="button" onClick={() => confirmSpell("dispatch")} className="h-7 rounded-sm px-2.5 text-xs">
                      <Check className="mr-1 h-3.5 w-3.5" />
                      {spellPreview.friendlyFire ? "Cast (Friendly Fire)" : `Cast ${spellPreview.spellName}`}
                    </Button>
                  )}
                  {onStageSpell && (
                    <Button size="sm" variant="outline" type="button" onClick={() => confirmSpell("stage")} className="h-7 rounded-sm px-2.5 text-xs">
                      Add to Turn
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="plain"
                    type="button"
                    onClick={() => setPendingAimPoint(null)}
                    className="inline-flex h-7 items-center rounded-sm border border-white/15 px-2 text-xs text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
                    aria-label="Cancel spell aim"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </>
            ) : spellPreview ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn("inline-flex items-center gap-1 font-mono text-xs font-semibold", spellPreview.blocked || spellPreview.friendlyFire ? "text-[#e39a7c]" : "text-primary-200")}>
                  <Wand2 className="h-3.5 w-3.5 shrink-0" />
                  {spellPreview.spellName}
                </span>
                <span className="font-mono text-4xs text-zinc-400">
                  {spellPreview.areaLabel}
                  {spellPreview.maxRange !== undefined ? ` · ${Math.round(spellPreview.distance)} / ${spellPreview.maxRange} ft` : ""}
                </span>
                {spellPreview.blocked ? (
                  <span className="inline-flex items-center gap-1 rounded-sm border border-[#e39a7c]/50 bg-[#e39a7c]/15 px-1.5 py-0.5 text-4xs font-medium text-[#e39a7c]">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    {spellPreview.blockedReason ?? "Blocked by wall"}
                  </span>
                ) : (
                  <>
                    {spellPreview.clampedToRange && (
                      <span className="rounded-sm border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-4xs text-amber-200">
                        Clamped to max range
                      </span>
                    )}
                    <span
                      className={cn(
                        "rounded-sm border px-1.5 py-0.5 text-4xs font-medium",
                        spellPreview.foes.length > 0
                          ? "border-accent-400/40 bg-accent-500/15 text-accent-200"
                          : "border-white/15 bg-white/5 text-zinc-400"
                      )}
                    >
                      {spellPreview.foes.length} {spellPreview.foes.length === 1 ? "foe" : "foes"}
                    </span>
                    {spellPreview.friendlyFire && (
                      <span className="inline-flex items-center gap-1 rounded-sm border border-[#e39a7c]/50 bg-[#e39a7c]/15 px-1.5 py-0.5 text-4xs font-medium text-[#e39a7c]">
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        Friendly fire:{" "}
                        {[...spellPreview.allies.map((a) => a.name), ...(spellPreview.includesCaster ? [activeToken?.name ?? "Caster"] : [])].join(", ")}
                      </span>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-zinc-300">
                <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-primary-200">
                  <Wand2 className="h-3.5 w-3.5 shrink-0" />
                  {activeSpellName}
                </span>
                {activeSpellInfo && (
                  <span className="font-mono text-4xs text-zinc-400">
                    {activeSpellInfo.areaLabel} · {activeSpellInfo.rangeLabel}
                  </span>
                )}
                <span>Hover to aim · click to confirm point</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Interactive Move HUD bar: hover preview telemetry & click-to-confirm controls */}
      {!aimMode && moveMode && (
        <div
          className="flex min-h-[44px] flex-wrap items-center justify-between gap-2 border-t border-white/15 bg-black/90 px-3 py-2 font-sans text-xs text-zinc-200"
          role="status"
          aria-live="polite"
        >
          {!moveActive ? (
            <span className="text-zinc-400">No movement remaining for the active hero.</span>
          ) : pendingDestination && preview ? (
            <>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-accent-300">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  {preview.feet} / {speedLabel} ft
                </span>
                <span className="truncate text-zinc-200">{pendingDestination.target.label}</span>
                {preview.climbing && (
                  <span className="rounded-sm border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-4xs uppercase tracking-wide text-amber-200">
                    Climb
                  </span>
                )}
                {preview.squeezing && (
                  <span className="rounded-sm border border-purple-400/40 bg-purple-500/15 px-1.5 py-0.5 text-4xs uppercase tracking-wide text-purple-200">
                    Squeezing
                  </span>
                )}
                {preview.jumping && (
                  <span className="rounded-sm border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 text-4xs uppercase tracking-wide text-sky-200">
                    Jump
                  </span>
                )}
                {preview.needsDash && (
                  <span className="rounded-sm border border-amber-400/50 bg-amber-500/20 px-1.5 py-0.5 text-4xs uppercase tracking-wide text-amber-200">
                    Needs Dash
                  </span>
                )}
                {preview.difficultTerrain && (
                  <span className="rounded-sm border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-4xs uppercase tracking-wide text-amber-200">
                    Difficult Terrain
                  </span>
                )}
                {preview.swimmingExtraCost ? (
                  <span className="rounded-sm border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 text-4xs uppercase tracking-wide text-sky-200">
                    Swimming (2×)
                  </span>
                ) : preview.swimming ? (
                  <span className="rounded-sm border border-sky-400/35 bg-sky-500/10 px-1.5 py-0.5 text-4xs uppercase tracking-wide text-sky-200">
                    Swimming
                  </span>
                ) : null}
                {preview.opportunityAttackers.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-sm border border-[#e39a7c]/50 bg-[#e39a7c]/15 px-1.5 py-0.5 text-4xs font-medium text-[#e39a7c]">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    Opportunity Attack: {preview.opportunityAttackers.map((t) => t.name).join(", ")}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {onMove && (
                  <Button
                    size="sm"
                    variant="primary"
                    type="button"
                    onClick={() => confirmMove("dispatch")}
                    className="h-7 rounded-sm px-2.5 text-xs"
                  >
                    <Check className="mr-1 h-3.5 w-3.5" />
                    {preview.opportunityAttackers.length > 0 ? "Move (OA Risk)" : "Confirm Move"}
                  </Button>
                )}
                {onStageMove && (
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={() => confirmMove("stage")}
                    className="h-7 rounded-sm px-2.5 text-xs"
                  >
                    Add to Turn
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="plain"
                  type="button"
                  onClick={() => setPendingPoint(null)}
                  className="inline-flex h-7 items-center rounded-sm border border-white/15 px-2 text-xs text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
                  aria-label="Cancel move selection"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            </>
          ) : preview ? (
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1 font-mono text-xs font-semibold",
                  preview.opportunityAttackers.length > 0
                    ? "text-[#e39a7c]"
                    : preview.blocked && !preview.clamped
                      ? "text-zinc-400"
                      : preview.clamped
                        ? "text-amber-300"
                        : "text-accent-300"
                )}
              >
                <Compass className="h-3.5 w-3.5 shrink-0" />
                {preview.blocked && !preview.clamped ? "Blocked" : `${preview.feet} / ${speedLabel} ft`}
              </span>
              {preview.clamped && (
                <span className="rounded-sm border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-4xs text-amber-200">
                  {preview.fullCost !== undefined ? `Clamped (${Math.round(preview.fullCost)} ft away)` : "Clamped at obstacle"}
                </span>
              )}
              {preview.difficultTerrain && (
                <span className="rounded-sm border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-4xs uppercase tracking-wide text-amber-200">
                  Difficult Terrain
                </span>
              )}
              {preview.swimmingExtraCost ? (
                <span className="rounded-sm border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 text-4xs uppercase tracking-wide text-sky-200">
                  Swimming (2×)
                </span>
              ) : preview.swimming ? (
                <span className="rounded-sm border border-sky-400/35 bg-sky-500/10 px-1.5 py-0.5 text-4xs uppercase tracking-wide text-sky-200">
                  Swimming
                </span>
              ) : null}
              {preview.opportunityAttackers.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-sm border border-[#e39a7c]/50 bg-[#e39a7c]/15 px-1.5 py-0.5 text-4xs font-medium text-[#e39a7c]">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  Opportunity Attack: {preview.opportunityAttackers.map((t) => t.name).join(", ")}
                </span>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-zinc-300">
              <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-action-200">
                <Compass className="h-3.5 w-3.5 shrink-0" />
                {speedLabel} ft
              </span>
              <span>Hover to preview path · click to pick a move destination</span>
              {area?.hasDifficultTerrain && (
                <span className="rounded-sm border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-4xs text-amber-200/90">
                  Difficult Terrain nearby
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
