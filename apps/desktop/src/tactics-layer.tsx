// The Tactics Lens over the stage (@d20/ui/stage/tactics): tags on everyone the hero may know of, the list beside the
// stage, and the marks on the floor. Those are a ring under each foe in the colour of its answer, the edge of the
// ground the hero's movement still reaches, and footsteps along the walk up to whoever is looked at or chosen. It
// draws what ./stage-play read from the rules (useTactics) and works nothing out.

import type { TargetFacts } from "@d20/gm-core/sheet/awareness"
import type { GroundMark, GroundPoint, Stage } from "@d20/stage"
import type { Tactics } from "@d20/ui/adventure/use-tactics"
import { TACTICS_TONE, TacticsRail, TacticsTag } from "@d20/ui/stage/tactics"
import { cn } from "@d20/ui/utils"
import { useEffect, useLayoutEffect, useState } from "react"

// The engine's floor is in feet, the stage's in metres: its x is the stage's x, its y the stage's z.
const METRES = 0.3048
type Anchor = { x: number; y: number }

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

  // ── Marks on the floor, while the lens is up ──
  useEffect(() => {
    if (!up) return
    const stands = (id: string): GroundPoint | undefined => {
      const cast = shown(id)
      if (!cast) return undefined
      const c = stage.castAt(cast)
      return { x: c.x, z: c.z, y: c.y }
    }
    const me = stands(turn.heroId)
    const marks: GroundMark[] = []
    for (const t of targets) {
      const at = t.foe ? stands(t.id) : undefined
      if (at) marks.push({ kind: "ring", at, radius: 0.52, color: TACTICS_TONE[t.tone].hex, opacity: t.id === focus?.id ? 0.95 : 0.55, width: 0.05 })
    }
    if (me) {
      const lift = (x: number, y: number): GroundPoint => {
        const at = { x: x * METRES, z: y * METRES }
        return { ...at, y: stage.floorHeight(me, at) }
      }
      if (reach?.length) marks.push({ kind: "edge", segments: reach.map((e) => [lift(e.x1, e.y1), lift(e.x2, e.y2)]), color: "#fcd34d", opacity: 0.55 })
      // The walk up to strike, where there is one to make: gold as far as this turn's movement goes, and red past it.
      const walk = focus?.approach
      if (walk && !walk.blocked && walk.path.length) {
        const path: GroundPoint[] = [me]
        for (const point of walk.path) {
          const from = path[path.length - 1]
          const to = { x: point.x * METRES, z: point.y * METRES }
          // In short steps, so the footsteps climb a gangway with the floor and do not cut through it.
          const parts = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.4))
          for (let i = 1; i <= parts; i++) {
            const last = path[path.length - 1]
            const next = { x: from.x + ((to.x - from.x) * i) / parts, z: from.z + ((to.z - from.z) * i) / parts }
            path.push({ ...next, y: stage.floorHeight(last, next) })
          }
        }
        const limit = turn.left * METRES
        marks.push({ kind: "steps", path, color: TACTICS_TONE.move.hex, ...(walk.needs === "move" ? {} : { turnAt: limit, after: TACTICS_TONE.far.hex }) })
        if (walk.needs !== "move" && turn.left > 0) {
          let gone = 0
          for (let i = 1; i < path.length; i++) {
            gone += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z)
            if (gone >= limit) {
              marks.push({ kind: "spot", at: path[i], color: TACTICS_TONE.far.hex, radius: 0.1 })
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
  }, [stage, up, targets, reach, focus, turn.heroId, turn.left])

  // ── Where each tag goes: over its figure's head, each frame ──
  const tagged: readonly TargetFacts[] = up ? targets : focus && focus.id === focusId ? [focus] : []
  const taggedKey = tagged.map((t) => t.id).join("|")
  const [anchors, setAnchors] = useState<Record<string, Anchor>>({})
  useEffect(() => {
    if (!taggedKey) {
      setAnchors((was) => (Object.keys(was).length ? {} : was))
      return
    }
    const ids = taggedKey.split("|")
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
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, taggedKey])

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
