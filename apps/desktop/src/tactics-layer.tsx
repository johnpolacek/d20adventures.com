// The Tactics Lens over the stage (@d20/ui/stage/tactics): tags on everyone the hero may know of, the list beside the
// stage, ornate role-distinct floor rings (active turn, ally, enemy, targeted), the hero's reachable perimeter,
// and a movement path spline paired with a compact PathReadout pill. Draws what ./stage-play read from the rules
// (useTactics) and computes no rules itself.

import type { TargetFacts } from "@d20/gm-core/sheet/awareness"
import { type GroundMark, type GroundPoint, type Stage, UNIT_RING_COLORS } from "@d20/stage"
import type { Tactics } from "@d20/ui/adventure/use-tactics"
import { PathReadout, TACTICS_TONE, TacticsRail, TacticsTag } from "@d20/ui/stage/tactics"
import { cn } from "@d20/ui/utils"
import { useEffect, useLayoutEffect, useMemo, useState } from "react"
import { Vector3 } from "three"

// The engine's floor is in feet, the stage's in metres: its x is the stage's x, its y the stage's z.
const METRES = 0.3048
type Anchor = { x: number; y: number }

function samplePathAnchor(path: readonly GroundPoint[], limit?: number): GroundPoint | null {
  if (path.length < 2) return null
  let total = 0
  const lengths: number[] = []
  for (let i = 1; i < path.length; i++) {
    const seg = Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z)
    lengths.push(seg)
    total += seg
  }
  if (total < 1e-4) return path[path.length - 1]
  // Anchor the pill near the midpoint of the path, or right at the walk/dash turn point when dashing.
  const targetDist = limit !== undefined && limit > 0.35 && limit < total - 0.35 ? limit : total * 0.52
  let walked = 0
  for (let i = 0; i < lengths.length; i++) {
    const seg = lengths[i]
    if (walked + seg >= targetDist || i === lengths.length - 1) {
      const f = seg > 1e-5 ? Math.max(0, Math.min(1, (targetDist - walked) / seg)) : 0
      const a = path[i]
      const b = path[i + 1]
      return {
        x: a.x + (b.x - a.x) * f,
        z: a.z + (b.z - a.z) * f,
        y: (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * f,
      }
    }
    walked += seg
  }
  return path[Math.floor(path.length / 2)]
}

export function TacticsLayer({
  stage,
  tactics,
  castOf,
  portraits,
  up,
  focusId,
  chosenId,
  rail,
  compact,
  dockHeight,
  onChoose,
  onHover,
}: {
  stage: Stage
  tactics: Tactics
  /** The stage's cast member for a character, where they stand on it. */
  castOf: (characterId: string) => string | undefined
  portraits: Record<string, string | undefined>
  /** The lens is up: everyone is tagged, the floor is marked and the list is open. Down, only whoever is looked at wears a tag. */
  up: boolean
  /** Who is looked at, from the stage, the turn order or the list. */
  focusId: string | null
  chosenId: string | null
  /** Whether the list has room: not under a panel or a card. */
  rail: boolean
  compact: boolean
  dockHeight: number
  onChoose: (id: string) => void
  onHover: (id: string | null) => void
}) {
  const { turn, targets, reach } = tactics
  const shown = (id: string) => {
    const cast = castOf(id)
    return cast && stage.isOnStage(cast) ? cast : undefined
  }
  const focus = targets.find((t) => t.id === focusId) ?? targets.find((t) => t.id === chosenId) ?? null
  const activeWalk = focus?.approach && !focus.approach.blocked && focus.approach.path.length > 0 ? focus.approach : null

  // Build the ground path points for the focused target so both floor marks and the floating PathReadout share it.
  const sampledWalk = useMemo<{ path: GroundPoint[]; pillAt: GroundPoint | null } | null>(() => {
    if (!up || !activeWalk) return null
    const cast = shown(turn.heroId)
    if (!cast) return null
    const c = stage.castAt(cast)
    const me: GroundPoint = { x: c.x, z: c.z, y: c.y }
    const path: GroundPoint[] = [me]
    for (const point of activeWalk.path) {
      const from = path[path.length - 1]
      const to = { x: point.x * METRES, z: point.y * METRES }
      // In short steps, so the path climbs a gangway with the floor and does not cut through it.
      const parts = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.4))
      for (let i = 1; i <= parts; i++) {
        const last = path[path.length - 1]
        const next = { x: from.x + ((to.x - from.x) * i) / parts, z: from.z + ((to.z - from.z) * i) / parts }
        path.push({ ...next, y: stage.floorHeight(last, next) })
      }
    }
    const limit = activeWalk.needs !== "move" ? turn.left * METRES : undefined
    return { path, pillAt: samplePathAnchor(path, limit) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, up, activeWalk, turn.heroId, turn.left])

  // ── Marks on the floor, while the lens is up ──
  useEffect(() => {
    if (!up) return
    const stands = (id: string): { at: GroundPoint; radius: number } | undefined => {
      const cast = shown(id)
      if (!cast) return undefined
      const c = stage.castAt(cast)
      const radius = Math.max(0.5, 0.28 + c.height * 0.15)
      return { at: { x: c.x, z: c.z, y: c.y }, radius }
    }
    const me = stands(turn.heroId)
    const marks: GroundMark[] = []

    // Active turn hero: intricate glowing gold double mandala ring.
    if (me) {
      marks.push({
        kind: "ring",
        at: me.at,
        radius: Math.max(0.58, me.radius + 0.06),
        color: UNIT_RING_COLORS.active,
        role: "active",
        opacity: 0.95,
      })
    }

    // Role-distinct rings for allies (subtle gold), enemies (crimson), and the hovered/chosen target (pulsing highlight).
    for (const t of targets) {
      const spot = stands(t.id)
      if (!spot) continue
      const isFocused = t.id === focus?.id
      if (isFocused) {
        marks.push({
          kind: "ring",
          at: spot.at,
          radius: spot.radius + 0.04,
          color: t.foe ? TACTICS_TONE[t.tone].hex : UNIT_RING_COLORS.targeted,
          role: "targeted",
          opacity: 0.98,
        })
      } else if (t.foe) {
        marks.push({
          kind: "ring",
          at: spot.at,
          radius: spot.radius,
          color: UNIT_RING_COLORS.enemy,
          role: "enemy",
          opacity: 0.86,
        })
      } else {
        marks.push({
          kind: "ring",
          at: spot.at,
          radius: spot.radius,
          color: UNIT_RING_COLORS.ally,
          role: "ally",
          opacity: 0.68,
        })
      }
    }

    if (me) {
      const lift = (x: number, y: number): GroundPoint => {
        const at = { x: x * METRES, z: y * METRES }
        return { ...at, y: stage.floorHeight(me.at, at) }
      }
      if (reach?.length) marks.push({ kind: "edge", segments: reach.map((e) => [lift(e.x1, e.y1), lift(e.x2, e.y2)]), color: "#fcd34d", opacity: 0.55 })
      // The walk up to strike, where there is one to make: gold as far as this turn's movement goes, and coral-red past it.
      if (activeWalk && sampledWalk) {
        const limit = turn.left * METRES
        marks.push({
          kind: "steps",
          path: sampledWalk.path,
          color: TACTICS_TONE.move.hex,
          ...(activeWalk.needs === "move" ? {} : { turnAt: limit, after: TACTICS_TONE.far.hex }),
        })
        if (activeWalk.needs !== "move" && turn.left > 0) {
          let gone = 0
          for (let i = 1; i < sampledWalk.path.length; i++) {
            gone += Math.hypot(sampledWalk.path[i].x - sampledWalk.path[i - 1].x, sampledWalk.path[i].z - sampledWalk.path[i - 1].z)
            if (gone >= limit) {
              marks.push({ kind: "spot", at: sampledWalk.path[i], color: TACTICS_TONE.far.hex, radius: 0.1 })
              break
            }
          }
        }
      }
    }
    stage.setGroundMarks(marks)
    return () => stage.setGroundMarks([])
    // `shown` reads the stage, which is told of here by `stage` and `targets`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, up, targets, reach, focus, activeWalk, sampledWalk, turn.heroId, turn.left])

  // ── Where each tag & path readout goes: over its figure's head or path midpoint, each frame ──
  const tagged: readonly TargetFacts[] = up ? targets : focus && focus.id === focusId ? [focus] : []
  const taggedKey = tagged.map((t) => t.id).join("|")
  const pillPoint = sampledWalk?.pillAt ?? null
  const pillKey = pillPoint ? `${pillPoint.x.toFixed(2)},${(pillPoint.y ?? 0).toFixed(2)},${pillPoint.z.toFixed(2)}` : ""
  const [anchors, setAnchors] = useState<Record<string, Anchor>>({})
  const [pillAnchor, setPillAnchor] = useState<Anchor | null>(null)

  useEffect(() => {
    if (!taggedKey && !pillKey) {
      setAnchors((was) => (Object.keys(was).length ? {} : was))
      setPillAnchor((was) => (was ? null : was))
      return
    }
    const ids = taggedKey ? taggedKey.split("|") : []
    const pathVec = pillPoint ? new Vector3(pillPoint.x, (pillPoint.y ?? 0) + 0.24, pillPoint.z) : null
    let frame = 0
    const tick = () => {
      const next: Record<string, Anchor> = {}
      for (const id of ids) {
        const cast = shown(id)
        const p = cast ? stage.project(cast) : null
        if (p?.visible) next[id] = { x: Math.round(p.x), y: Math.round(p.y) }
      }
      setAnchors((was) => {
        const keys = Object.keys(next)
        return keys.length === Object.keys(was).length && keys.every((k) => was[k] && was[k].x === next[k].x && was[k].y === next[k].y) ? was : next
      })
      if (pathVec) {
        const p = stage.projectPoint(pathVec)
        const nextPill = p.visible ? { x: Math.round(p.x), y: Math.round(p.y) } : null
        setPillAnchor((was) => {
          if (!was && !nextPill) return was
          if (was && nextPill && was.x === nextPill.x && was.y === nextPill.y) return was
          return nextPill
        })
      } else {
        setPillAnchor((was) => (was ? null : was))
      }
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, taggedKey, pillKey])

  // The foot of the turn order, which the tags keep clear of.
  const [orderFoot, setOrderFoot] = useState(150)
  useLayoutEffect(() => {
    const el = document.querySelector<HTMLElement>('[data-tour="turns"]')
    if (!el) return
    const measure = () => setOrderFoot(Math.round(el.getBoundingClientRect().bottom))
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    measure()
    return () => observer.disconnect()
  }, [up, compact])

  // Tags kept off each other, and clear of the turn order, the list and the dock.
  const showRail = up && rail
  const tagAt: Record<string, Anchor> = {}
  let pathPillAt: Anchor | null = null
  if (typeof window !== "undefined") {
    const right = window.innerWidth - (showRail ? (compact ? 250 : 350) : 0) - 100
    const ceiling = (x: number) => (Math.abs(x - window.innerWidth / 2) < 300 ? orderFoot + 36 : 44)
    for (const t of [...tagged].sort((a, b) => (anchors[a.id]?.y ?? 0) - (anchors[b.id]?.y ?? 0))) {
      const a = anchors[t.id]
      if (!a) continue
      const x = Math.max(100, Math.min(right, a.x))
      let y = Math.max(ceiling(x), a.y - 10)
      for (let pass = 0; pass < 8; pass++) {
        const hit = Object.values(tagAt).find((p) => Math.abs(p.x - x) < 190 && Math.abs(p.y - y) < 27)
        if (!hit) break
        y = hit.y + 27
      }
      tagAt[t.id] = { x, y: Math.min(window.innerHeight - dockHeight - 8, y) }
    }
    if (pillAnchor && activeWalk) {
      const x = Math.max(120, Math.min(right, pillAnchor.x))
      let y = Math.max(ceiling(x), Math.min(window.innerHeight - dockHeight - 16, pillAnchor.y - 8))
      for (let pass = 0; pass < 6; pass++) {
        const hit = Object.values(tagAt).find((p) => Math.abs(p.x - x) < 190 && Math.abs(p.y - y) < 30)
        if (!hit) break
        y = Math.min(window.innerHeight - dockHeight - 16, hit.y + 30)
      }
      pathPillAt = { x, y }
    }
  }

  return (
    <>
      {/* The picture dims a little under the lens, so the tags read. */}
      {up && <div aria-hidden="true" className="enter-fade pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,#0007)]" />}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {tagged.map(
          (t) =>
            tagAt[t.id] && (
              <div key={t.id} className={cn("enter-fade absolute -translate-x-1/2 -translate-y-full", t.id === focus?.id && "z-10")} style={{ left: tagAt[t.id].x, top: tagAt[t.id].y }}>
                <TacticsTag
                  target={t}
                  strong={t.id === focus?.id}
                  {...(up ? { onChoose: () => onChoose(t.id), onHover: (over: boolean) => onHover(over ? t.id : null) } : {})}
                />
              </div>
            )
        )}
        {up && activeWalk && pathPillAt && (
          <div className="enter-fade absolute z-20 -translate-x-1/2 -translate-y-full" style={{ left: pathPillAt.x, top: pathPillAt.y }}>
            <PathReadout approach={activeWalk} />
          </div>
        )}
      </div>
      {showRail && (
        <div className={cn("enter-right absolute z-panel", compact ? "top-12 right-3" : "top-24 right-10 max-md:right-4")}>
          <TacticsRail
            targets={targets}
            portraits={portraits}
            open={focus?.id ?? null}
            chosen={chosenId}
            onChoose={onChoose}
            onHover={onHover}
            compact={compact}
            // Its rows end above the dock: on a short window the list scrolls.
            maxHeight={Math.max(120, window.innerHeight - dockHeight - (compact ? 48 : 96) - 64)}
          />
        </div>
      )}
    </>
  )
}
