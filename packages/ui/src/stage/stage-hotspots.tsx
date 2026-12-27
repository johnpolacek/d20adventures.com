"use client"

// Minimal floating labels for hovered or revealed (`Alt` / HUD toggle) clickable things on the 3D stage.
// Completely hidden when idle so the stage art breathes untouched.

import { ArrowUpRight, Compass, Eye, MessageSquare } from "../pen-icons"
import { useEffect, useRef, useState } from "react"
import { Button } from "../button"
import { cn } from "../utils"
import { layoutStageLabels } from "./stage-hotspots-layout"

export interface StageLabelAnchor {
  x: number
  y: number
  visible: boolean
}

export interface StageLabelItem {
  key: string
  id: string
  kind: "npc" | "prop" | "exit" | "place"
  label: string
  /** Preview of the action clicking this target will pre-fill into the reply box. */
  prompt?: string
  anchor: () => StageLabelAnchor | null
}

function LabelIcon({ kind }: { kind: StageLabelItem["kind"] }) {
  if (kind === "exit") return <ArrowUpRight className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
  if (kind === "npc") return <MessageSquare className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
  if (kind === "place") return <Compass className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
  return <Eye className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
}

function sameCoords(prev: Record<string, StageLabelAnchor>, next: Record<string, StageLabelAnchor>): boolean {
  const prevKeys = Object.keys(prev)
  const nextKeys = Object.keys(next)
  if (prevKeys.length !== nextKeys.length) return false
  for (const key of nextKeys) {
    const a = prev[key]
    const b = next[key]
    if (!a || a.x !== b.x || a.y !== b.y) return false
  }
  return true
}

export function StageHotspots({
  items,
  hoveredKey,
  hoverDetail,
  revealed,
  compact = false,
  dockHeight = 0,
  onSelect,
}: {
  items: readonly StageLabelItem[]
  hoveredKey: string | null
  /** A few words after the name of the one hovered on the stage: how far the walk there is. */
  hoverDetail?: string
  revealed: boolean
  compact?: boolean
  dockHeight?: number
  onSelect: (item: StageLabelItem) => void
}) {
  const active = revealed ? items : hoveredKey ? items.filter((item) => item.key === hoveredKey) : []
  const rootRef = useRef<HTMLDivElement>(null)
  const [coords, setCoords] = useState<Record<string, StageLabelAnchor>>({})
  const [pillHovered, setPillHovered] = useState<string | null>(null)

  useEffect(() => {
    if (!revealed) {
      setPillHovered(null)
      return
    }
    setPillHovered((prev) => (prev && items.some((item) => item.key === prev) ? prev : null))
  }, [revealed, items])

  useEffect(() => {
    if (!active.length) {
      setCoords((prev) => (Object.keys(prev).length ? {} : prev))
      return
    }
    let frame = 0
    const tick = () => {
      const raw: Array<{ key: string; x: number; y: number }> = []
      for (const item of active) {
        const pt = item.anchor()
        if (pt && pt.visible) {
          raw.push({ key: item.key, x: Math.round(pt.x), y: Math.round(pt.y) })
        }
      }
      const next: Record<string, StageLabelAnchor> = {}
      if (revealed && raw.length > 0) {
        const w = rootRef.current?.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 1280)
        const h = rootRef.current?.clientHeight || (typeof window !== "undefined" ? window.innerHeight : 800)
        const laid = layoutStageLabels(raw, { width: w, height: h, compact, dockHeight })
        for (const r of raw) {
          const p = laid[r.key] ?? r
          next[r.key] = { x: p.x, y: p.y, visible: true }
        }
      } else {
        for (const r of raw) {
          next[r.key] = { x: r.x, y: r.y, visible: true }
        }
      }
      setCoords((prev) => (sameCoords(prev, next) ? prev : next))
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [revealed, hoveredKey, items, compact, dockHeight])

  if (!active.length) return null

  const visibleItems = active.filter((item) => Boolean(coords[item.key]))
  const offscreenItems = revealed ? active.filter((item) => !coords[item.key]) : []

  const pillClasses = (isHovered: boolean, showPrompt: boolean) =>
    cn(
      "inline-flex flex-col items-start rounded-hud border bg-panel/95 font-serif text-foreground/95 shadow-[0_0_0_2px_#1c1410b3,0_4px_14px_#0009] transition-[border-color,background-color,scale] duration-150",
      showPrompt && "max-w-[240px] gap-0.5 text-left",
      compact ? (showPrompt ? "px-2.5 py-1.5 text-2xs" : "px-2.5 py-0.5 text-2xs") : showPrompt ? "px-3 py-1.5 text-xs" : "px-3 py-1 text-xs",
      isHovered ? "border-accent/70" : "border-brass/45 hover:border-accent/70"
    )

  const pillContent = (item: StageLabelItem, showPrompt: boolean) => (
    <>
      <span className="inline-flex items-center gap-1.5">
        <LabelIcon kind={item.kind} />
        <span>{item.label}</span>
        {hoverDetail && item.key === hoveredKey && <span className={cn("font-mono whitespace-nowrap tabular-nums text-accent-soft", compact ? "text-4xs" : "text-3xs")}>{hoverDetail}</span>}
      </span>
      {showPrompt && <span className={cn("whitespace-normal font-sans leading-snug text-muted-foreground", compact ? "text-4xs" : "text-3xs")}>{item.prompt}</span>}
    </>
  )

  return (
    <div ref={rootRef} className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {visibleItems.map((item) => {
        const pt = coords[item.key]
        if (!pt) return null
        const isHovered = item.key === hoveredKey || item.key === pillHovered
        const showPrompt = Boolean(item.prompt && (!revealed || isHovered))
        const base = pillClasses(isHovered, showPrompt)
        const style = {
          left: `${Math.round(pt.x)}px`,
          top: `${Math.round(pt.y)}px`,
          transform: "translate(-50%, -115%)",
        }
        const content = pillContent(item, showPrompt)
        if (!revealed) {
          return (
            <div key={item.key} className="pointer-events-none absolute" style={style}>
              <span className={base}>{content}</span>
            </div>
          )
        }
        return (
          <div
            key={item.key}
            className={cn("pointer-events-auto absolute", isHovered && "z-10")}
            style={style}
            onPointerEnter={() => setPillHovered(item.key)}
            onPointerLeave={() => setPillHovered((k) => (k === item.key ? null : k))}
          >
            <Button variant="plain" type="button" onClick={() => onSelect(item)} className={cn(base, "active:scale-95")}>
              {content}
            </Button>
          </div>
        )
      })}
      {offscreenItems.length > 0 && (
        <div style={dockHeight ? { bottom: dockHeight + 8 } : undefined}
          className={cn(
            "pointer-events-none absolute flex flex-col items-end gap-1.5 overflow-y-auto",
            compact ? "top-12 right-4 max-h-[calc(100vh-112px)]" : "top-[78px] right-10 max-h-[calc(100vh-220px)]"
          )}
        >
          <span className="font-sans text-4xs font-medium tracking-label text-accent/85 uppercase [text-shadow:0_1px_6px_#000]">
            {visibleItems.length > 0 ? "Out of view" : "Around you"}
          </span>
          {offscreenItems.map((item) => {
            const isHovered = item.key === hoveredKey || item.key === pillHovered
            const showPrompt = Boolean(item.prompt && isHovered)
            return (
              <div
                key={item.key}
                className="pointer-events-auto"
                onPointerEnter={() => setPillHovered(item.key)}
                onPointerLeave={() => setPillHovered((k) => (k === item.key ? null : k))}
              >
                <Button variant="plain" type="button" onClick={() => onSelect(item)} className={cn(pillClasses(isHovered, showPrompt), "active:scale-95")}>
                  {pillContent(item, showPrompt)}
                </Button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
