"use client"

// The floor plan's two entry points on the turn page, in the grid map panel's chrome: FloorPlanButton is the floating
// "Map" button below xl, FloorPlanRailPanel the card docked in the right rail. Both expand to the same fullscreen view
// (`FloorPlanOverlay`, also exported for StagePlay). With `onPick` the plan's tokens are buttons that pick a character
// to examine, and the rail's plan no longer expands on a click of its own: the corner button does. With `onMove` or
// `onStageMove`, a Move toggle shades the active hero's reachable movement zone, previews the path on hover, and
// confirms/dispatches the destination on click. With `onCastSpell` or `onStageSpell`, an Aim Spell toggle aims area or
// point spells on the map with true-scale footprints, range clamping, wall checks, and friendly-fire warnings.

import type { Drift } from "@d20/gm-core/sheet/drift"
import type { MoveDestination } from "@d20/gm-core/sheet/floor-move"
import type { SpellAimDestination } from "@d20/gm-core/sheet/floor-spell-aim"
import type { HazardRuntimeState } from "@d20/gm-core/sheet/hazards-state"
import type { Aimed } from "@d20/gm-core/sheet/spell-space"
import type { Spell } from "@d20/srd/schema/spells"
import { Button } from "@d20/ui/button"
import Parchment from "@d20/ui/graphics/parchment"
import { Compass, Maximize2, Wand2 } from "@d20/ui/pen-icons"
import { Presence } from "@d20/ui/presence"
import { Heading } from "@d20/ui/typography/heading"
import { textShadow } from "@d20/ui/typography/styles"
import { type AnimationEvent, type CSSProperties, type ReactNode, useEffect, useMemo, useState } from "react"
import { createPortal } from "react-dom"
import { cn } from "@/lib/utils"
import { findCurrentActor, isDown } from "@/lib/utils/turn-actors"
import { FloorPlan, remainingSpeedOf, resolveAimableSpells } from "./floor-plan"
import { type FloorToken, type FloorView, viewAdrift } from "./view"

export type PlanProps = {
  floor: FloorView
  /** How far the floor's boat has drifted, on the turn shown. */
  drift?: Drift
  characters: readonly FloorToken[]
  activeId?: string
  title?: string
  pickedId?: string
  onPick?: (id: string) => void
  aside?: ReactNode
  /** Remaining movement speed in feet for the active hero. Derived from sheet/statBlock when omitted. */
  remainingSpeed?: number
  /** Whether combat rules (Opportunity Attacks) apply. Defaults to true. */
  fight?: boolean
  /** Whether the active hero has Disengaged this turn. */
  disengaged?: boolean
  /** Dynamic ground hazards/surfaces for difficult terrain & frozen water. */
  hazards?: Partial<HazardRuntimeState>
  /** Controlled Move mode state. Uncontrolled with a built-in Move toggle button when omitted. */
  moveMode?: boolean
  /** Initial uncontrolled Move mode state when `moveMode` is omitted. */
  defaultMoveMode?: boolean
  onMoveModeChange?: (active: boolean) => void
  /** Dispatches a confirmed move destination into the active turn. */
  onMove?: (destination: MoveDestination) => void
  /** Optional: stages a confirmed move into the active turn prompt so the player can pair it with an action. */
  onStageMove?: (destination: MoveDestination) => void
  /** Controlled Aim Spell mode state. Uncontrolled with a built-in Aim Spell toggle button when omitted. */
  aimMode?: boolean
  /** Initial uncontrolled Aim Spell mode state when `aimMode` is omitted. */
  defaultAimMode?: boolean
  onAimModeChange?: (active: boolean) => void
  /** Explicit spell to aim on the map (otherwise chosen from the Aim Spell bar). */
  aimSpell?: Spell | Aimed | null
  /** Optional explicit aimable spell list; derived from the active hero's sheet when omitted. */
  aimableSpells?: readonly Spell[]
  onAimSpellChange?: (spell: Spell) => void
  /** Dispatches a confirmed aimed spell cast into the active turn. */
  onCastSpell?: (destination: SpellAimDestination) => void
  /** Optional: stages a confirmed aimed spell into the active turn prompt. */
  onStageSpell?: (destination: SpellAimDestination) => void
}

function useTacticalModes(
  props: Pick<
    PlanProps,
    | "characters"
    | "activeId"
    | "remainingSpeed"
    | "moveMode"
    | "defaultMoveMode"
    | "onMoveModeChange"
    | "onMove"
    | "onStageMove"
    | "aimMode"
    | "defaultAimMode"
    | "onAimModeChange"
    | "aimSpell"
    | "aimableSpells"
    | "onCastSpell"
    | "onStageSpell"
  >
) {
  const [localMove, setLocalMove] = useState(Boolean(props.moveMode ?? props.defaultMoveMode) && !props.aimMode && !props.defaultAimMode)
  const [localAim, setLocalAim] = useState(Boolean(props.aimMode ?? props.defaultAimMode))
  const moveControlled = props.moveMode !== undefined
  const aimControlled = props.aimMode !== undefined

  const active = props.activeId ?? findCurrentActor(props.characters as (FloorToken & { initiative?: number })[])?.id
  const activeToken = props.characters.find((character) => character.id === active && Boolean(character.position) && !character.fled)
  const speed = remainingSpeedOf(activeToken, props.characters, props.remainingSpeed)
  const availableSpells = useMemo(() => resolveAimableSpells(activeToken, props.aimableSpells), [activeToken, props.aimableSpells])

  const canMove = Boolean((props.onMove || props.onStageMove) && activeToken && !isDown(activeToken) && speed > 0)
  const canAim = Boolean((props.onCastSpell || props.onStageSpell) && activeToken && !isDown(activeToken) && (props.aimSpell || availableSpells.length > 0))

  const aimMode = canAim && (aimControlled ? Boolean(props.aimMode) : localAim)
  const moveMode = !aimMode && canMove && (moveControlled ? Boolean(props.moveMode) : localMove)

  const setMoveMode = (next: boolean) => {
    if (!moveControlled) setLocalMove(next)
    if (next) {
      if (!aimControlled) setLocalAim(false)
      props.onAimModeChange?.(false)
    }
    props.onMoveModeChange?.(next)
  }

  const setAimMode = (next: boolean) => {
    if (!aimControlled) setLocalAim(next)
    if (next) {
      if (!moveControlled) setLocalMove(false)
      props.onMoveModeChange?.(false)
    }
    props.onAimModeChange?.(next)
  }

  return { canMove, canAim, speed: Math.round(speed), spellCount: availableSpells.length, moveMode, aimMode, setMoveMode, setAimMode }
}

// `className`, `style` and `onAnimationEnd` go to the overlay itself, so a Presence around it can animate it in and out.
export function FloorPlanOverlay({
  floor: berthed,
  drift,
  characters,
  activeId,
  title,
  pickedId,
  onPick,
  aside,
  remainingSpeed,
  fight,
  disengaged,
  hazards,
  moveMode: moveModeProp,
  defaultMoveMode,
  onMoveModeChange,
  onMove,
  onStageMove,
  aimMode: aimModeProp,
  defaultAimMode,
  onAimModeChange,
  aimSpell,
  aimableSpells,
  onAimSpellChange,
  onCastSpell,
  onStageSpell,
  onClose,
  portal = true,
  className,
  style,
  onAnimationEnd,
}: PlanProps & { onClose: () => void; portal?: boolean; className?: string; style?: CSSProperties; onAnimationEnd?: (event: AnimationEvent<HTMLElement>) => void }) {
  const floor = useMemo(() => viewAdrift(berthed, drift), [berthed, drift])
  const { canMove, canAim, speed, moveMode, aimMode, setMoveMode, setAimMode } = useTacticalModes({
    characters,
    activeId,
    remainingSpeed,
    moveMode: moveModeProp,
    defaultMoveMode,
    onMoveModeChange,
    onMove,
    onStageMove,
    aimMode: aimModeProp,
    defaultAimMode,
    onAimModeChange,
    aimSpell,
    aimableSpells,
    onCastSpell,
    onStageSpell,
  })

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  const handleMove = onMove
    ? (destination: MoveDestination) => {
        onMove(destination)
        onClose()
      }
    : undefined

  const handleStageMove = onStageMove
    ? (destination: MoveDestination) => {
        onStageMove(destination)
        onClose()
      }
    : undefined

  const handleCastSpell = onCastSpell
    ? (destination: SpellAimDestination) => {
        onCastSpell(destination)
        onClose()
      }
    : undefined

  const handleStageSpell = onStageSpell
    ? (destination: SpellAimDestination) => {
        onStageSpell(destination)
        onClose()
      }
    : undefined

  // Portalled to <body> at z-gate (above StageHud's z-screen) for non-stage callers; inline at z-alert inside StageHud
  // so it stays above all stage HUD chrome and below RotatePrompt's z-gate.
  const overlay = (
    <div className={cn("fixed inset-0 flex flex-col bg-black/95", portal ? "z-gate" : "z-alert", className)} style={style} onAnimationEnd={onAnimationEnd}>
      <header className="relative flex flex-none items-center justify-center px-5 py-5">
        <div className="pointer-events-none absolute left-0 right-0 top-1/2 h-[1px] -translate-y-1/2 bg-[url('/images/app/art/texture-line.png')] bg-blend-lighten opacity-50" />
        {(canMove || canAim) && (
          <div className="absolute left-4 top-1/2 flex -translate-y-1/2 items-center gap-2 sm:left-10">
            {canMove && (
              <Button
                variant="plain"
                type="button"
                onClick={() => setMoveMode(!moveMode)}
                aria-pressed={moveMode}
                className={cn(
                  "inline-flex items-center gap-2 rounded-sm border px-3 py-1.5 font-sans text-xs font-medium tracking-wide transition-colors",
                  moveMode
                    ? "border-action-400 bg-action-600/35 text-action-100"
                    : "border-zinc-600 bg-black text-zinc-200 hover:border-accent-500 hover:text-accent-200"
                )}
              >
                <Compass className="h-3.5 w-3.5" />
                <span>{moveMode ? "Move On" : "Move"}</span>
                <span className="font-mono text-4xs opacity-85">{speed} ft</span>
              </Button>
            )}
            {canAim && (
              <Button
                variant="plain"
                type="button"
                onClick={() => setAimMode(!aimMode)}
                aria-pressed={aimMode}
                className={cn(
                  "inline-flex items-center gap-2 rounded-sm border px-3 py-1.5 font-sans text-xs font-medium tracking-wide transition-colors",
                  aimMode
                    ? "border-primary-400 bg-primary-600/35 text-white"
                    : "border-zinc-600 bg-black text-zinc-200 hover:border-primary-400 hover:text-primary-200"
                )}
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>{aimMode ? "Aiming Spell" : "Aim Spell"}</span>
              </Button>
            )}
          </div>
        )}
        <Heading variant="h4" as="h2" className="relative z-[11] rounded-sm border border-white/20 bg-gradient-to-t from-accent-950 via-accent-950 to-accent-800 px-6 py-1.5 text-center contrast-[1.2] saturate-[.4] ring-4 ring-black sm:px-8 sm:py-2 sm:ring-8">
          <Parchment />
          <span style={textShadow}>{title || floor.location || floor.title}</span>
        </Heading>
        <Button
          variant="plain"
          type="button"
          onClick={onClose}
          className="absolute right-4 top-1/2 inline-flex -translate-y-1/2 items-center gap-3 rounded-full border border-zinc-600 bg-black px-3 py-2 font-display text-lg text-zinc-200 transition-[color,border-color,scale] duration-150 ease-snap hover:border-accent-500 hover:text-accent-200 active:scale-95 sm:right-10 sm:px-5"
          aria-label="Close map"
        >
          <span className="hidden sm:inline">Close Map</span>
          <span aria-hidden>✕</span>
        </Button>
      </header>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 pb-4">
        <FloorPlan
          floor={floor}
          characters={characters}
          activeId={activeId}
          pickedId={pickedId}
          onPick={onPick}
          moveMode={moveMode}
          remainingSpeed={remainingSpeed}
          fight={fight}
          disengaged={disengaged}
          hazards={hazards}
          onMove={handleMove}
          onStageMove={handleStageMove}
          aimMode={aimMode}
          aimSpell={aimSpell}
          aimableSpells={aimableSpells}
          onAimSpellChange={onAimSpellChange}
          onCastSpell={handleCastSpell}
          onStageSpell={handleStageSpell}
          fit
          className="max-h-full"
        />
        {aside}
      </div>
    </div>
  )
  return portal ? createPortal(overlay, document.body) : overlay
}

/** Floating "Map" button: the entry point below xl. */
export function FloorPlanButton(props: PlanProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="plain" onClick={() => setOpen(true)} className="inline-flex items-center rounded-md bg-[#3d3115] px-3 py-1 text-sm text-action-50 ring-4 ring-[#5f4e24] transition-colors duration-150 hover:text-white">
        <svg viewBox="0 0 24 24" className="mr-1 h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" />
          <path d="M9 4v14M15 6v14" />
        </svg>
        Map
      </Button>
      <Presence show={open} motion="fade" asChild>
        <FloorPlanOverlay {...props} onClose={() => setOpen(false)} />
      </Presence>
    </>
  )
}

/** Right-rail card: the desktop entry point, docked with the chat. */
export function FloorPlanRailPanel({ className, ...props }: PlanProps & { className?: string }) {
  const [open, setOpen] = useState(false)
  const { canMove, canAim, speed, moveMode, aimMode, setMoveMode, setAimMode } = useTacticalModes(props)
  const interactiveCanvas = Boolean(props.onPick || moveMode || aimMode)
  return (
    <>
      <div className={cn("overflow-hidden rounded-xl bg-black/40 ring ring-primary-700", className)}>
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <Heading variant="h5" as="h3" className="truncate">{props.title || props.floor.location || props.floor.title}</Heading>
          <div className="flex shrink-0 items-center gap-1.5">
            {canMove && (
              <Button
                variant="plain"
                type="button"
                onClick={() => setMoveMode(!moveMode)}
                aria-pressed={moveMode}
                className={cn(
                  "inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 font-sans text-4xs font-medium tracking-wide transition-colors",
                  moveMode
                    ? "border-action-400 bg-action-600/35 text-action-100"
                    : "border-white/20 bg-white/5 text-zinc-200 hover:border-accent-400/60 hover:text-accent-200"
                )}
              >
                <Compass className="h-3 w-3" />
                <span>Move</span>
                <span className="font-mono opacity-80">{speed}ft</span>
              </Button>
            )}
            {canAim && (
              <Button
                variant="plain"
                type="button"
                onClick={() => setAimMode(!aimMode)}
                aria-pressed={aimMode}
                className={cn(
                  "inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 font-sans text-4xs font-medium tracking-wide transition-colors",
                  aimMode
                    ? "border-primary-400 bg-primary-600/35 text-white"
                    : "border-white/20 bg-white/5 text-zinc-200 hover:border-primary-400/60 hover:text-primary-200"
                )}
              >
                <Wand2 className="h-3 w-3" />
                <span>Spell</span>
              </Button>
            )}
            <Button variant="plain" type="button" onClick={() => setOpen(true)} className="rounded p-1 text-zinc-300 transition-[color,background-color,scale] duration-150 ease-snap hover:bg-white/10 hover:text-accent-200 active:scale-90" aria-label="Expand map">
              <Maximize2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
        {interactiveCanvas ? (
          <FloorPlan
            floor={props.floor}
            characters={props.characters}
            activeId={props.activeId}
            pickedId={props.pickedId}
            onPick={props.onPick}
            moveMode={moveMode}
            remainingSpeed={props.remainingSpeed}
            fight={props.fight}
            disengaged={props.disengaged}
            hazards={props.hazards}
            onMove={props.onMove}
            onStageMove={props.onStageMove}
            aimMode={aimMode}
            aimSpell={props.aimSpell}
            aimableSpells={props.aimableSpells}
            onAimSpellChange={props.onAimSpellChange}
            onCastSpell={props.onCastSpell}
            onStageSpell={props.onStageSpell}
          />
        ) : (
          <Button variant="plain" type="button" onClick={() => setOpen(true)} className="group block w-full cursor-zoom-in transition-opacity duration-100 active:opacity-80" aria-label="Expand encounter map">
            <FloorPlan floor={props.floor} characters={props.characters} activeId={props.activeId} className="transition-[filter] duration-150 group-hover:brightness-110" />
          </Button>
        )}
      </div>
      <Presence show={open} motion="fade" asChild>
        <FloorPlanOverlay
          {...props}
          moveMode={moveMode}
          onMoveModeChange={setMoveMode}
          aimMode={aimMode}
          onAimModeChange={setAimMode}
          onClose={() => setOpen(false)}
        />
      </Presence>
    </>
  )
}
