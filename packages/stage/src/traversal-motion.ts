/**
 * Pure 3D traversal elevation, posture, and pacing math shared by `Stage.stepMoves`
 * and unit tests (no WebGL dependency).
 *
 * Converts engine-resolved traversal legs (`climb`, `vault`, `jump`, `drop`, `swim`,
 * `crawl`, `squeeze`, `fly`, `door`, `walk`) into coherent vertical arcs, waterline
 * immersion, crouch state, and deliberate pacing while preserving exact start/end
 * landing elevations.
 */

export type StageTraversalLeg = {
  method?: string
  animation?: string
  /** Peak clearance elevation in metres (e.g. a window sill, rail top, or jump apex). */
  peakY?: number
}

export type TraversalElevationInput = {
  /** Start elevation in metres. */
  sy: number
  /** End elevation in metres. */
  ey: number
  /** Normalized progress along the leg in [0, 1]. */
  t: number
  /** Cast member height in metres. */
  height: number
  traversal?: StageTraversalLeg
  /** Water surface elevation in metres when swimming/wading (defaults to 0). */
  waterY?: number
}

const clamp01 = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : v)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

function modeOf(traversal?: StageTraversalLeg): string {
  return traversal?.animation ?? traversal?.method ?? "walk"
}

/** Whether the figure should hold a crouched/low posture while traversing this leg. */
export function isLowTraversal(traversal?: StageTraversalLeg): boolean {
  const m = modeOf(traversal)
  return m === "crawl" || m === "squeeze"
}

/** Whether footstep audio should be muted for this leg (airborne or swimming). */
export function isAirborneOrSwimTraversal(traversal?: StageTraversalLeg): boolean {
  const m = modeOf(traversal)
  return m === "fly" || m === "jump" || m === "drop" || m === "swim"
}

/** Speed multiplier giving non-walk traversal legs deliberate physical pacing. */
export function traversalSpeedMultiplier(traversal?: StageTraversalLeg): number {
  switch (modeOf(traversal)) {
    case "crawl":
    case "squeeze":
      return 0.72
    case "climb":
    case "swim":
      return 0.82
    case "vault":
    case "jump":
      return 1.25
    case "drop":
      return 1.65
    case "fly":
      return 1.15
    default:
      return 1
  }
}

/**
 * Computes world Y elevation (metres) at normalized progress `t` in `[0, 1]` along a traversal leg.
 * Always evaluates to `sy` at `t = 0` and `ey` at `t = 1` so transitions never pop.
 */
export function traversalElevation({ sy, ey, t: rawT, height, traversal, waterY = 0 }: TraversalElevationInput): number {
  const t = clamp01(rawT)
  if (t === 0) return sy
  if (t === 1) return ey

  const mode = modeOf(traversal)
  const base = lerp(sy, ey, t)

  if (mode === "drop") {
    // Gravity-like downward acceleration from ledge/balcony to landing elevation.
    return sy + (ey - sy) * (t * t)
  }

  if (mode === "fly") {
    return base
  }

  if (mode === "swim") {
    // Chest-deep immersion in water, blending cleanly from shore/deck entry to exit.
    const immerse = waterY - Math.min(0.85, Math.max(0.35, height * 0.5))
    const dip = Math.sin(Math.PI * t)
    const targetMid = Math.min(base, immerse)
    return lerp(base, targetMid, dip)
  }

  if (mode === "jump" || mode === "vault" || mode === "climb" || traversal?.peakY !== undefined) {
    const vertSpan = Math.abs(ey - sy)
    const maxEnd = Math.max(sy, ey)
    // Vertical climbs (ladders, ropes, walls) without an explicit sill/apex climb steadily without awkward overshoot.
    if (mode === "climb" && traversal?.peakY === undefined && vertSpan >= 0.6) {
      return base
    }
    const defaultLift = mode === "vault" ? 0.8 : mode === "jump" ? 0.55 : mode === "climb" ? 0.65 : 0
    const peak = Math.max(traversal?.peakY ?? Number.NEGATIVE_INFINITY, maxEnd + defaultLift)
    const mid = (sy + ey) * 0.5
    const lift = Math.max(0, peak - mid)
    return base + 4 * t * (1 - t) * lift
  }

  return base
}
