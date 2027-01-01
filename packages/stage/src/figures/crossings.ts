// A figure going over something low, a window's sill or a rail, with a clip of its own in place of a walk lifted over it
// in an arc. A vault swings the legs out to the side and takes about a metre, so it is for a rail, a table or a barricade
// with nothing beside it. They climb through a window, in a fight too. The clips are baked by
// asset-library/pipeline/crossings.ts. In each, what is crossed is at nought on the way ahead and the hips carry the body
// over, so the figure is held to the middle of the way while it plays and its hands stay where they are put down.

export type Crossing = "Vault" | "Climb Over"

// How high what each clip crosses stands, as a share of the figure's height, and when, as shares of the clip, the body
// has its weight on it and when it has let go: the figure is raised or lowered to the real height between the two.
const CLIPS: Record<Crossing, { top: number; on: [number, number]; off: [number, number] }> = {
  Vault: { top: 0.627, on: [0, 0.16], off: [0.72, 1] },
  "Climb Over": { top: 0.577, on: [0, 0.3], off: [0.53, 0.75] },
}
export const CROSSINGS = Object.keys(CLIPS) as Crossing[]

// The longest way the clips cover, in metres, and how high a thing may stand, as shares of the figure's height.
const FAR = 1.5
const LOW = 0.3
const HIGH = 0.85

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
  if (over < height * LOW || over > height * HIGH || Math.abs(ey - sy) > height * 0.35) return null
  return open && (fighting || method === "vault") ? "Vault" : "Climb Over"
}

const smooth = ([from, to]: [number, number], v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/** How high the figure's own ground is held, in metres, a share of the way through its clip. */
export function crossingHeight(clip: Crossing, share: number, { sy, ey, top }: { sy: number; ey: number; top: number }, height: number) {
  const { top: own, on, off } = CLIPS[clip]
  const held = sy + (top - own * height - sy) * smooth(on, share)
  return held + (ey - held) * smooth(off, share)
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
