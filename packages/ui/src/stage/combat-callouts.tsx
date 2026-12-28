"use client"

// Floating combat callouts projected above affected figures on the 3D stage: damage numbers ("-14 fire",
// "CRIT -22"), heals ("+9"), misses/blocks/saves ("Miss", "Blocked", "Saved"), and framed condition badges
// ("Burning", "Prone", "Poisoned"). Pure presentation of resolved beats from @d20/gm-core.

import { useEffect, useRef } from "react"
import { prefersReducedMotion } from "../motion"
import { cn } from "../utils"

export type CalloutTone =
  | "damage"
  | "fire"
  | "cold"
  | "lightning"
  | "radiant"
  | "necrotic"
  | "poison"
  | "acid"
  | "psychic"
  | "force"
  | "thunder"
  | "heal"
  | "miss"
  | "saved"
  | "condition"
  | "critical"

export interface CombatCalloutItem {
  /** Unique id per popped callout. */
  id: string
  /** Cast member id on stage, passed to `anchor(targetId)`. */
  targetId: string
  /** Crisp short readout: "-14 fire", "+9", "Miss", "Saved", "Burning". */
  text: string
  /** Optional eyebrow/prefix badge, e.g. "CRIT". */
  tag?: string
  tone: CalloutTone
  /** Visual role: large shadowed number, framed condition badge, or tracked status word. */
  kind: "number" | "badge" | "status"
  /** Timestamp (performance.now ms) when queued. */
  createdAt: number
  /** Optional stagger delay (ms) when multiple callouts land on one figure together. */
  delayMs?: number
  /** Total visible lifetime (ms). Defaults to 1550 (1850 for critical/condition). */
  durationMs?: number
}

export type CalloutAnchor = (targetId: string) => { x: number; y: number; visible: boolean } | null

const DAMAGE_TONE: Record<string, CalloutTone> = {
  fire: "fire",
  cold: "cold",
  frost: "cold",
  lightning: "lightning",
  thunder: "thunder",
  radiant: "radiant",
  necrotic: "necrotic",
  shadow: "necrotic",
  poison: "poison",
  acid: "acid",
  psychic: "psychic",
  force: "force",
  arcane: "force",
  nature: "poison",
}

/** Maps a resolved SRD damage type or spell element to a callout colour tone. */
export function calloutToneForDamage(damageType?: string): CalloutTone {
  if (!damageType) return "damage"
  return DAMAGE_TONE[damageType.trim().toLowerCase()] ?? "damage"
}

/** Maps a resolved condition id to a fitting badge tone. */
export function calloutToneForCondition(condition?: string): CalloutTone {
  const id = condition?.trim().toLowerCase() ?? ""
  if (id === "burning" || id === "immolated") return "fire"
  if (id === "frozen" || id === "chilled") return "cold"
  if (id === "poisoned") return "poison"
  if (id === "blessed" || id === "stabilized") return "heal"
  if (id === "frightened" || id === "charmed" || id === "stunned" || id === "paralyzed") return "radiant"
  return "condition"
}

export const CALLOUT_TONE_CLASSES: Record<CalloutTone, { text: string; badge: string }> = {
  damage: { text: "text-[#f8ebe0]", badge: "border-roll-failure/70 text-[#f8ebe0]" },
  fire: { text: "text-[#ffa64d]", badge: "border-[#ff8a33]/80 bg-[#2a1006]/92 text-[#ffd8a8]" },
  cold: { text: "text-[#9fe2ff]", badge: "border-[#7ad8ff]/75 bg-[#0a1d2a]/92 text-[#dff5ff]" },
  lightning: { text: "text-[#d4e6ff]", badge: "border-[#9bc2ff]/75 bg-[#0e1830]/92 text-[#eef5ff]" },
  thunder: { text: "text-[#c8dcff]", badge: "border-[#9ab5ff]/75 bg-[#12172b]/92 text-[#e8efff]" },
  radiant: { text: "text-roll-critical", badge: "border-accent/80 bg-[#261d09]/92 text-accent-soft" },
  necrotic: { text: "text-[#ceb5ff]", badge: "border-[#9f75ff]/75 bg-[#1a0f2c]/92 text-[#ece2ff]" },
  poison: { text: "text-[#a4e870]", badge: "border-[#7ec84e]/75 bg-[#10220b]/92 text-[#e1f7cf]" },
  acid: { text: "text-[#b6f062]", badge: "border-[#92d945]/75 bg-[#152408]/92 text-[#e8facc]" },
  psychic: { text: "text-[#f0b4f8]", badge: "border-[#d882e8]/75 bg-[#240d29]/92 text-[#fbe4ff]" },
  force: { text: "text-[#c4b5fd]", badge: "border-primary-200/75 bg-[#181430]/92 text-primary-50" },
  heal: { text: "text-roll-success", badge: "border-roll-success/75 bg-[#0f2112]/92 text-[#e2f5c8]" },
  miss: { text: "text-soft-foreground", badge: "border-foreground/35 bg-panel/90 text-soft-foreground" },
  saved: { text: "text-roll-success", badge: "border-roll-success/65 bg-[#102014]/92 text-roll-success" },
  condition: { text: "text-accent-soft", badge: "border-accent/70 bg-[#1f160c]/92 text-accent-soft" },
  critical: { text: "text-roll-critical", badge: "border-accent/85 bg-[#291b06]/95 text-accent-soft" },
}

const NUMBER_SHADOW = "0 2px 6px #000, 0 0 3px #000, 0 0 14px rgba(0,0,0,0.88)"
const CRIT_SHADOW = "0 2px 8px #000, 0 0 3px #000, 0 0 18px rgba(252,211,77,0.48)"

/** Visual presentation of one floating combat callout (also used directly on /ui). */
export function CombatCalloutChip({ item, compact = false }: { item: Pick<CombatCalloutItem, "text" | "tag" | "tone" | "kind">; compact?: boolean }) {
  const tone = CALLOUT_TONE_CLASSES[item.tone]
  if (item.kind === "badge") {
    return (
      <span
        className={cn(
          "stage-grain inline-flex items-center gap-1 rounded-hud border px-2 py-0.5 font-display font-semibold tracking-label uppercase whitespace-nowrap shadow-[0_4px_14px_#000c]",
          compact ? "text-4xs" : "text-3xs",
          tone.badge
        )}
      >
        {item.tag && <span className="text-accent">{item.tag}</span>}
        <span>{item.text}</span>
      </span>
    )
  }

  if (item.kind === "status") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 font-display font-semibold tracking-wide whitespace-nowrap",
          compact ? "text-xs" : "text-sm",
          tone.text
        )}
        style={{ textShadow: NUMBER_SHADOW }}
      >
        {item.text}
      </span>
    )
  }

  const isCrit = item.tone === "critical" || item.tag === "CRIT"
  return (
    <span className="inline-flex flex-col items-center leading-none whitespace-nowrap">
      {item.tag && (
        <span
          className="mb-0.5 font-display text-4xs font-bold tracking-label text-accent uppercase"
          style={{ textShadow: NUMBER_SHADOW }}
        >
          {item.tag}
        </span>
      )}
      <span
        className={cn(
          "font-display font-bold tracking-normal tabular-nums",
          isCrit ? (compact ? "text-lg" : "text-2xl") : compact ? "text-base" : "text-xl",
          tone.text
        )}
        style={{ textShadow: isCrit ? CRIT_SHADOW : NUMBER_SHADOW }}
      >
        {item.text}
      </span>
    </span>
  )
}

export interface CalloutAvoidRect {
  left: number
  right: number
  bottom: number
}

/**
 * Keeps a floating callout (anchored at its bottom-center via `translate(-50%, -100%)`)
 * clear of the top viewport edge and the TurnOrder strip (including the active hero's name)
 * whenever it overlaps that band horizontally.
 */
export function clampCalloutY({
  x,
  y,
  chipHeight,
  chipHalfWidth,
  avoid,
  margin = 12,
  gap = 10,
}: {
  x: number
  y: number
  chipHeight: number
  chipHalfWidth: number
  avoid: CalloutAvoidRect | null
  margin?: number
  gap?: number
}): number {
  let minY = margin + chipHeight
  if (avoid && avoid.bottom > 0) {
    const pad = chipHalfWidth + 12
    if (x >= avoid.left - pad && x <= avoid.right + pad) {
      minY = Math.max(minY, avoid.bottom + gap + chipHeight)
    }
  }
  return Math.max(y, minY)
}

/**
 * Projects active floating combat callouts above their affected figures on the 3D stage.
 * Animates composite-only transform + opacity per frame, stacks simultaneous callouts per figure,
 * keeps callouts clear of the top TurnOrder / active hero name strip, honours prefers-reduced-motion,
 * and invokes `onExpire(id)` when each callout finishes.
 */
export function CombatCallouts({
  items,
  anchor,
  onExpire,
  compact = false,
}: {
  items: readonly CombatCalloutItem[]
  anchor: CalloutAnchor
  onExpire: (id: string) => void
  compact?: boolean
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const avoidRef = useRef<CalloutAvoidRect | null>(null)
  const nodes = useRef(new Map<string, HTMLDivElement>())
  const sizes = useRef(new Map<string, { w: number; h: number }>())
  const itemsRef = useRef(items)
  itemsRef.current = items
  const anchorRef = useRef(anchor)
  anchorRef.current = anchor
  const expireRef = useRef(onExpire)
  expireRef.current = onExpire
  const expired = useRef(new Set<string>())
  const activeKey = items.map((item) => item.id).join("|")

  // Measure the top TurnOrder strip (portraits + active hero name + conditions) outside the rAF loop
  // so callouts never overlap it and never trigger per-frame layout reads.
  useEffect(() => {
    if (!activeKey || typeof document === "undefined") {
      avoidRef.current = null
      return
    }
    const measure = () => {
      const root = containerRef.current
      const turns = document.querySelector<HTMLElement>('[data-tour="turns"]')
      if (root && turns) {
        const cr = root.getBoundingClientRect()
        const tr = turns.getBoundingClientRect()
        avoidRef.current = tr.height > 0 ? { left: tr.left - cr.left, right: tr.right - cr.left, bottom: tr.bottom - cr.top } : null
      } else {
        avoidRef.current = null
      }
      for (const [id, el] of nodes.current) {
        const w = el.offsetWidth
        const h = el.offsetHeight
        if (w > 0 && h > 0) sizes.current.set(id, { w, h })
      }
    }
    measure()
    const turns = document.querySelector<HTMLElement>('[data-tour="turns"]')
    const observer = typeof ResizeObserver !== "undefined" && turns ? new ResizeObserver(measure) : null
    if (observer && turns) observer.observe(turns)
    window.addEventListener("resize", measure)
    return () => {
      observer?.disconnect()
      window.removeEventListener("resize", measure)
    }
  }, [activeKey, compact])

  useEffect(() => {
    if (!activeKey) return
    const reduced = prefersReducedMotion()
    let raf = 0
    const tick = () => {
      const now = performance.now()
      const list = itemsRef.current
      // Group active callouts per target so concurrent damage + condition badges stack cleanly with zero overlap.
      const stackByTarget = new Map<string, number>()
      const prevYByTarget = new Map<string, number>()
      let anyPending = false
      const avoid = avoidRef.current
      const stepPx = compact ? 22 : 28
      const fallbackH = compact ? 26 : 36
      const fallbackHalfW = compact ? 48 : 64

      for (let i = 0; i < list.length; i++) {
        const item = list[i]
        const el = nodes.current.get(item.id)
        const delay = item.delayMs ?? 0
        const duration = item.durationMs ?? (item.kind === "badge" || item.tone === "critical" ? 1850 : 1550)
        const elapsed = now - item.createdAt - delay
        if (elapsed >= duration) {
          if (el) el.style.opacity = "0"
          if (!expired.current.has(item.id)) {
            expired.current.add(item.id)
            expireRef.current(item.id)
          }
          continue
        }
        anyPending = true
        if (!el) continue
        if (elapsed < 0) {
          el.style.opacity = "0"
          continue
        }
        const p = anchorRef.current(item.targetId)
        if (!p || !p.visible) {
          el.style.opacity = "0"
          continue
        }

        const slot = stackByTarget.get(item.targetId) ?? 0
        stackByTarget.set(item.targetId, slot + 1)

        const u = Math.max(0, Math.min(1, elapsed / duration))
        const fadeIn = Math.min(1, u / 0.12)
        const fadeOut = u < 0.72 ? 1 : Math.max(0, 1 - (u - 0.72) / 0.28)
        const opacity = fadeIn * fadeOut

        const risePx = reduced ? 0 : (item.kind === "badge" ? 20 : 38) * (1 - (1 - u) * (1 - u))
        let scale = 1
        if (!reduced) {
          if (u < 0.1) {
            const k = u / 0.1
            scale = 0.76 + (item.tone === "critical" ? 0.42 : 0.32) * k
          } else if (u < 0.22) {
            const k = (u - 0.1) / 0.12
            scale = (item.tone === "critical" ? 1.18 : 1.08) - (item.tone === "critical" ? 0.18 : 0.08) * k
          }
        }

        const measured = sizes.current.get(item.id)
        const chipHeight = measured?.h ?? fallbackH
        const chipHalfWidth = measured ? measured.w / 2 : fallbackHalfW
        // Stack subsequent callouts slightly lower (condition badges sit crisply beneath the primary number),
        // and clamp below the top TurnOrder / active hero name strip without collapsing stacked items.
        const rawY = p.y - (compact ? 14 : 20) + slot * stepPx - risePx
        let baseY = clampCalloutY({ x: p.x, y: rawY, chipHeight, chipHalfWidth, avoid })
        const prevY = prevYByTarget.get(item.targetId)
        if (prevY !== undefined) baseY = Math.max(baseY, prevY + Math.max(stepPx, chipHeight + 4))
        prevYByTarget.set(item.targetId, baseY)

        el.style.opacity = opacity.toFixed(3)
        el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${baseY.toFixed(1)}px, 0) translate(-50%, -100%) scale(${scale.toFixed(3)})`
      }

      if (anyPending) raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [activeKey, compact])

  // Prune expired id memory once removed from props.
  useEffect(() => {
    const live = new Set(items.map((item) => item.id))
    for (const id of expired.current) if (!live.has(id)) expired.current.delete(id)
    for (const id of sizes.current.keys()) if (!live.has(id)) sizes.current.delete(id)
  }, [items])

  if (!items.length) return null

  return (
    <div ref={containerRef} aria-live="polite" aria-atomic="false" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {items.map((item) => (
        <div
          key={item.id}
          ref={(el) => {
            if (el) nodes.current.set(item.id, el)
            else nodes.current.delete(item.id)
          }}
          className="absolute top-0 left-0 will-change-transform"
          style={{ opacity: 0 }}
        >
          <CombatCalloutChip item={item} compact={compact} />
        </div>
      ))}
    </div>
  )
}
