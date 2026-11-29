"use client"

// Minimal floating labels for hovered or revealed (`Alt` / HUD toggle) clickable things on the 3D stage.
// Completely hidden when idle so the stage art breathes untouched.

import { ArrowUpRight, Compass, Eye, MessageSquare } from "lucide-react"
import { useEffect, useState } from "react"
import { Button } from "../button"
import { cn } from "../utils"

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
  anchor: () => StageLabelAnchor | null
}

function LabelIcon({ kind }: { kind: StageLabelItem["kind"] }) {
  if (kind === "exit") return <ArrowUpRight className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
  if (kind === "npc") return <MessageSquare className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
  if (kind === "place") return <Compass className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
  return <Eye className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
}

export function StageHotspots({
  items,
  hoveredKey,
  revealed,
  compact = false,
  onSelect,
}: {
  items: readonly StageLabelItem[]
  hoveredKey: string | null
  revealed: boolean
  compact?: boolean
  onSelect: (item: StageLabelItem) => void
}) {
  const active = revealed ? items : hoveredKey ? items.filter((item) => item.key === hoveredKey) : []
  const [coords, setCoords] = useState<Record<string, StageLabelAnchor>>({})

  useEffect(() => {
    if (!active.length) {
      setCoords({})
      return
    }
    let frame = 0
    const tick = () => {
      const next: Record<string, StageLabelAnchor> = {}
      for (const item of active) {
        const pt = item.anchor()
        if (pt && pt.visible) next[item.key] = pt
      }
      setCoords(next)
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [revealed, hoveredKey, items])

  if (!active.length) return null

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {active.map((item) => {
        const pt = coords[item.key]
        if (!pt) return null
        const isHovered = item.key === hoveredKey
        const base = cn(
          "inline-flex items-center gap-1.5 rounded-full border bg-panel/88 font-serif text-foreground shadow-[0_6px_18px_#000b] backdrop-blur-md transition-[border-color,background-color,scale] duration-150",
          compact ? "px-2.5 py-0.5 text-2xs" : "px-3 py-1 text-xs",
          isHovered ? "border-accent/70 text-accent" : "border-accent/35 hover:border-accent/75 hover:bg-panel/95 hover:text-accent"
        )
        const style = {
          left: `${Math.round(pt.x)}px`,
          top: `${Math.round(pt.y)}px`,
          transform: "translate(-50%, -115%)",
        }
        if (!revealed) {
          return (
            <div key={item.key} className="pointer-events-none absolute" style={style}>
              <span className={base}>
                <LabelIcon kind={item.kind} />
                <span>{item.label}</span>
              </span>
            </div>
          )
        }
        return (
          <div key={item.key} className="pointer-events-auto absolute" style={style}>
            <Button variant="plain" type="button" onClick={() => onSelect(item)} className={cn(base, "active:scale-95")}>
              <LabelIcon kind={item.kind} />
              <span>{item.label}</span>
            </Button>
          </div>
        )
      })}
    </div>
  )
}
