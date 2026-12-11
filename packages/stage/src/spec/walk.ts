import type { Footprint } from "../builders/types"

// Whether a ground point is inside a solid footprint (walls, stalls, tables): what the cast walks around and the crowd
// keeps off. Shared by the set build, the crowd, the runtime and `stage:check`, so they agree on what is walkable.
// With `above`, a footprint whose top is lower is passed over: a sight line at that height clears a crate.
export function onFootprint(footprints: readonly Footprint[], x: number, z: number, above = -Infinity) {
  for (let i = 0; i < footprints.length; i++) {
    const f = footprints[i]
    if (f.kind === "circle") {
      const dx = x - f.x
      const dz = z - f.z
      if (dx * dx + dz * dz < f.r * f.r) return true
      continue
    }
    if (f.top !== undefined && f.top < above) continue
    const dx = x - f.x
    const dz = z - f.z
    if (f.ry === 0) {
      if (dx > -f.hw && dx < f.hw && dz > -f.hd && dz < f.hd) return true
      continue
    }
    // Cheap AABB bounding check rejects ~99% of rotated rectangles before calling trig.
    const reach = f.hw + f.hd
    if (dx <= -reach || dx >= reach || dz <= -reach || dz >= reach) continue
    const c = Math.cos(f.ry)
    const s = Math.sin(f.ry)
    if (Math.abs(dx * c - dz * s) < f.hw && Math.abs(dx * s + dz * c) < f.hd) return true
  }
  return false
}

// How far a ground point is from the nearest solid footprint, 0 when on one.
export function footprintGap(footprints: readonly Footprint[], x: number, z: number) {
  let gap = Number.POSITIVE_INFINITY
  for (const f of footprints) {
    if (f.kind === "circle") {
      gap = Math.min(gap, Math.max(0, Math.hypot(x - f.x, z - f.z) - f.r))
      continue
    }
    const dx = x - f.x
    const dz = z - f.z
    const c = Math.cos(f.ry)
    const s = Math.sin(f.ry)
    gap = Math.min(gap, Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - f.hw), Math.max(0, Math.abs(dx * s + dz * c) - f.hd)))
  }
  return gap
}

// How far a standing figure's middle keeps from anything solid, so no body stands in a wall or a rail.
export const BODY = 0.3

// How far someone can walk from `from` toward `to` in a straight line: to the first solid footprint or `budget` metres.
// Cut short by something solid, they stop a body's width back from it, so no one ends a walk standing in a wall or a
// rail. Returns where they would stop, the distance walked, and whether something or the budget cut it short.
export function reachOver(footprints: readonly Footprint[], from: { x: number; z: number }, to: { x: number; z: number }, budget: number) {
  const dx = to.x - from.x
  const dz = to.z - from.z
  const want = Math.hypot(dx, dz)
  const limit = Math.min(want, budget)
  const step = 0.1
  let d = 0
  let blocked = false
  while (d + step <= limit) {
    const t = (d + step) / Math.max(want, 1e-6)
    if (onFootprint(footprints, from.x + dx * t, from.z + dz * t)) {
      blocked = true
      break
    }
    d += step
  }
  if (!blocked && limit - d > 1e-3) {
    if (onFootprint(footprints, from.x + (dx * limit) / Math.max(want, 1e-6), from.z + (dz * limit) / Math.max(want, 1e-6))) blocked = true
    else d = limit
  }
  if (blocked) d = Math.max(0, d - BODY)
  const t = d / Math.max(want, 1e-6)
  return { x: from.x + dx * t, z: from.z + dz * t, distance: d, blocked, short: blocked || want > budget }
}

// Where someone walking to `to` stands: the point itself while no one else is there, else the nearest clear spot around
// it on the walker's side, `gap` metres from everyone, a body's width from anything solid and not through it.
export function standingRoom(footprints: readonly Footprint[], others: readonly Point[], walker: Point, to: Point, gap = 0.8): Point {
  const free = (p: Point) => others.every((c) => Math.hypot(c.x - p.x, c.z - p.z) >= gap - 1e-6) && footprintGap(footprints, p.x, p.z) >= BODY
  if (free(to)) return to
  const inside = footprintGap(footprints, to.x, to.z) < BODY
  for (const r of [gap / 2, gap, gap * 2, gap * 3]) {
    const ring = Array.from({ length: 12 }, (_, i) => ({ x: to.x + Math.sin((i * Math.PI) / 6) * r, z: to.z + Math.cos((i * Math.PI) / 6) * r })).filter(
      (p) => free(p) && (inside || !reachOver(footprints, to, p, r + 0.01).short)
    )
    if (ring.length) return ring.reduce((a, b) => (Math.hypot(a.x - walker.x, a.z - walker.z) <= Math.hypot(b.x - walker.x, b.z - walker.z) ? a : b))
  }
  return to
}

type Point = { x: number; z: number }
// A builder's doorways, from its "door" anchors in pairs: a point just inside and one just outside.
export function doorways(anchors: readonly { tag: string; x: number; z: number }[]): [Point, Point][] {
  const doors = anchors.filter((a) => a.tag === "door")
  const out: [Point, Point][] = []
  for (let i = 0; i + 1 < doors.length; i += 2) out.push([doors[i], doors[i + 1]])
  return out
}

// The way from `from` to `to`: straight when nothing solid is in the way, else through the shortest doorway that clears
// it, in at one side and out at the other. The points to walk through, ending at `to`; null when no doorway helps.
export function routeOver(footprints: readonly Footprint[], doors: readonly [Point, Point][], from: Point, to: Point): Point[] | null {
  const clear = (a: Point, b: Point) => !reachOver(footprints, a, b, Number.POSITIVE_INFINITY).blocked
  if (clear(from, to)) return [to]
  const far = (pts: Point[]) => pts.reduce((n, p, i) => n + Math.hypot(p.x - (i ? pts[i - 1] : from).x, p.z - (i ? pts[i - 1] : from).z), 0)
  let best: Point[] | null = null
  for (const [a, b] of doors)
    for (const [p, q] of [
      [a, b],
      [b, a],
    ]) {
      if (!clear(from, p) || !clear(p, q) || !clear(q, to)) continue
      if (!best || far([p, q, to]) < far(best)) best = [p, q, to]
    }
  return best
}
