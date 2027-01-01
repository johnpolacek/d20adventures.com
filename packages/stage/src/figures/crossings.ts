// A figure going over something low, a window's sill or a rail, with a clip of its own in place of a walk lifted over it
// in an arc. A vault swings the legs out to the side and takes about a metre, so it is for a rail, a table or a barricade
// with nothing beside it. They climb through a window, in a fight too. The clips are baked by
// asset-library/pipeline/crossings.ts. In each, what is crossed is at nought on the way ahead and the hips carry the body
// over, so the figure is held to the middle of the way while it plays and its hands stay where they are put down.

export type Crossing = "Vault" | "Climb Over" | "Climb Up"

// When each clip has the body's weight on what it crosses and when it has let go, as shares of the clip: the figure is
// raised or lowered to the real height between the two. `by` is the bone that rests on it, `at` that share.
export const CLIPS: Record<Crossing, { on: [number, number]; off: [number, number]; by: "hand" | "foot"; at: number }> = {
  Vault: { on: [0, 0.16], off: [0.72, 1], by: "hand", at: 0.4 },
  "Climb Over": { on: [0, 0.3], off: [0.53, 0.75], by: "foot", at: 0.49 },
  // Ends standing on top, so it is never let down again (travel.ts, `ascent`).
  "Climb Up": { on: [0, 0.3], off: [1, 1], by: "foot", at: 0.99 },
}
export const CROSSINGS = Object.keys(CLIPS) as Crossing[]

// The longest way the clips cover, in metres, and how high a thing may stand, as shares of the figure's height. Someone
// short hops up to a sill as high as they are and climbs from there.
const FAR = 1.5
// How far the clips start and end from what they cross on someone as tall as Thalbern (REACH in the pipeline).
const REACH = 0.36
const LOW = 0.3
const HIGH = { Vault: 0.85, "Climb Over": 1 }

export type CrossedLeg = {
  /** The ground at each end, and the top of what is crossed, in metres. */
  sy: number
  ey: number
  top?: number
  /** How far the leg goes over the ground, in metres. */
  far: number
  method?: string
  /** Nothing solid stands to either side above what is crossed, where a vault swings the legs. */
  open?: boolean
}

/** The clip that takes someone over a leg, or null for one they cross as before: a ladder, a wall, a long leap. */
export function crossingOf({ sy, ey, top, far, method, open }: CrossedLeg, height: number, fighting: boolean): Crossing | null {
  if ((method !== "climb" && method !== "vault") || top === undefined || far > FAR || far < 0.3) return null
  const over = top - sy
  const clip = open && (fighting || method === "vault") && over <= height * HIGH.Vault ? "Vault" : "Climb Over"
  return over < height * LOW || over > height * HIGH[clip] || Math.abs(ey - sy) > height * 0.35 ? null : clip
}

const smooth = ([from, to]: [number, number], v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/** A figure's own clip, measured on it: how high it has what it crosses, and how far from that its hips start, in metres. */
export type CrossingShape = { seconds: number; top: number; reach: number }

/**
 * Where the figure's own ground is held a share of the way through its clip, in metres: how high, and how far ahead of
 * the middle of the way. Someone small takes smaller steps than the clip was made for, so they start further back, clear
 * of the wall, and come down further on.
 */
export function crossingAt(clip: Crossing, share: number, { sy, ey, top }: { sy: number; ey: number; top: number }, own: { top: number; reach: number }) {
  const { on, off } = CLIPS[clip]
  const [up, down] = [smooth(on, share), smooth(off, share)]
  const held = sy + (top - own.top - sy) * up
  return { y: held + (ey - held) * down, ahead: Math.max(0, REACH - own.reach) * (up + down - 1) }
}

type Solid = (x: number, y: number, z: number) => boolean
type Spot = { x: number; z: number }

/** The top of what stands between two spots, in metres, from the set itself, for a way the rules give no height for. */
export function topBetween(surface: (x: number, z: number) => number | undefined, from: Spot, to: Spot, floor: number): number | undefined {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.05)
  let top = floor + 0.2
  for (let i = 1; i < steps; i++) top = Math.max(top, surface(from.x + ((to.x - from.x) * i) / steps, from.z + ((to.z - from.z) * i) / steps) ?? top)
  return top > floor + 0.2 ? top : undefined
}

/** Whether the legs have room to swing out to both sides above what is crossed: none through a window, all along a rail. */
export function openBeside(solid: Solid, from: Spot, to: Spot, top: number): boolean {
  const far = Math.hypot(to.x - from.x, to.z - from.z) || 1
  const [ax, az] = [(to.x - from.x) / far, (to.z - from.z) / far]
  const [mx, mz] = [(from.x + to.x) / 2, (from.z + to.z) / 2]
  for (const along of [-0.2, 0, 0.2])
    for (const side of [-0.7, -0.5, -0.35, 0.35, 0.5, 0.7])
      for (const up of [0.25, 0.5]) if (solid(mx + ax * along + az * side, top + up, mz + az * along - ax * side)) return false
  return true
}
