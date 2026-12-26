import { figurePoints, type Point3, type Seen } from "./sight"

// The room a cast member's body takes up, for the camera. A person is near enough a post, but a drake three metres tall
// is nine from nose to tail: a camera that took it for a post stood inside its neck, or looked at a hero through its
// ribs. A long figure is measured as it loads (figures/models.ts) into a few boxes along its length. Everyone else is
// one box, as wide as their shoulders. No GPU and no DOM.

// One box in a figure's own frame, as shares of its height: across, up from its feet, and ahead of where it stands, as
// [x0, y0, z0, x1, y1, z1].
export type BodyBox = readonly [number, number, number, number, number, number]
export type Body = readonly BodyBox[]
export interface Bodied {
  x: number
  z: number
  ry: number
  y?: number
  height: number
  body?: Body
  // How far behind its mark it is drawn, in metres (setBack).
  back?: number
}

const PERSON: Body = [[-0.15, 0, -0.1, 0.15, 1, 0.1]]
const SLICES = 10
// A figure no longer or wider than this share of its height, either way from its middle, is a person to the camera.
const LONG = 0.6

// Boxes round a figure's points, given in its own frame with y from its feet, or undefined for one shaped as a person is.
export function measureBody(points: Iterable<Point3>, height: number): Body | undefined {
  const all = [...points]
  let z0 = Number.POSITIVE_INFINITY
  let z1 = Number.NEGATIVE_INFINITY
  let wide = 0
  for (const [x, , z] of all) {
    z0 = Math.min(z0, z)
    z1 = Math.max(z1, z)
    wide = Math.max(wide, Math.abs(x))
  }
  if (!all.length || height <= 0 || Math.max(-z0, z1, wide) <= height * LONG) return undefined
  const step = Math.max((z1 - z0) / SLICES, 1e-6)
  const boxes: ([number, number, number, number, number, number] | undefined)[] = Array.from({ length: SLICES })
  for (const [x, y, z] of all) {
    const i = Math.min(SLICES - 1, Math.floor((z - z0) / step))
    const b = (boxes[i] ??= [x, y, z0 + i * step, x, y, z0 + (i + 1) * step])
    b[0] = Math.min(b[0], x)
    b[1] = Math.min(b[1], y)
    b[3] = Math.max(b[3], x)
    b[4] = Math.max(b[4], y)
  }
  return boxes.filter((b) => b !== undefined).map((b) => b.map((v) => v / height) as unknown as BodyBox)
}

// A point in the figure's own frame, in shares of its height.
function local(m: Bodied, p: Point3): [number, number, number] {
  const dx = p[0] - m.x
  const dz = p[2] - m.z
  const s = Math.sin(m.ry)
  const c = Math.cos(m.ry)
  return [(dx * c - dz * s) / m.height, (p[1] - (m.y ?? 0)) / m.height, (dx * s + dz * c + (m.back ?? 0)) / m.height]
}
function world(m: Bodied, [x, y, z]: Point3): [number, number, number] {
  const s = Math.sin(m.ry)
  const c = Math.cos(m.ry)
  const ahead = z * m.height - (m.back ?? 0)
  return [m.x + x * c * m.height + ahead * s, (m.y ?? 0) + y * m.height, m.z + ahead * c - x * s * m.height]
}

// How far a point is from someone's body, in metres: 0 inside it.
export function bodyGap(m: Bodied, p: Point3): number {
  const q = local(m, p)
  let least = Number.POSITIVE_INFINITY
  for (const b of m.body ?? PERSON) least = Math.min(least, Math.hypot(...[0, 1, 2].map((i) => Math.max(b[i] - q[i], 0, q[i] - b[i + 3]))))
  return least * m.height
}

// Whether the straight line between two points passes through someone's body, or within `pad` metres of it.
export function bodyCrosses(m: Bodied, from: Point3, to: Point3, pad = 0): boolean {
  const a = local(m, from)
  const b = local(m, to)
  const k = pad / m.height
  return (m.body ?? PERSON).some((box) => {
    let lo = 0
    let hi = 1
    for (let i = 0; i < 3; i++) {
      const d = b[i] - a[i]
      const min = box[i] - k
      const max = box[i + 3] + k
      if (Math.abs(d) < 1e-9) {
        if (a[i] < min || a[i] > max) return false
        continue
      }
      const t0 = (min - a[i]) / d
      const t1 = (max - a[i]) / d
      lo = Math.max(lo, Math.min(t0, t1))
      hi = Math.min(hi, Math.max(t0, t1))
      if (lo > hi) return false
    }
    return true
  })
}

// The front box of a long figure, which is its head.
const headBox = (body: Body) => body.reduce((a, b) => (b[5] > a[5] ? b : a))

// A long figure's head: in metres ahead of where it stands and up from its feet. A person's is over their feet.
export function headOf(m: Pick<Bodied, "height" | "body" | "back">): { ahead: number; up: number } {
  if (!m.body) return { ahead: 0, up: m.height * 0.9 }
  const head = headBox(m.body)
  return { ahead: aheadOf(m, 1), up: ((head[1] + head[4]) / 2) * m.height }
}

// How far ahead of where a figure stands a part of it is, in metres: `share` 1 its head, 0 its middle.
export function aheadOf(m: Pick<Bodied, "height" | "body" | "back">, share: number): number {
  if (!m.body) return 0
  const head = headBox(m.body)
  return ((head[2] + head[5]) / 2) * m.height * share - (m.back ?? 0)
}

// Where a view should see someone: a long figure is seen by its head, its neck and its middle, wherever they are.
export function bodyPoints(m: Bodied): Point3[] | undefined {
  if (!m.body) return undefined
  const head = headBox(m.body)
  const z = (head[2] + head[5]) / 2
  const up = (head[1] + head[4]) / 2
  return [world(m, [0, up, z]), world(m, [0, (up + 0.6) / 2, z * 0.6]), world(m, [0, 0.55, 0])]
}

// How far ahead of its mark a long figure's snout comes in a fight, in metres. A foe fights it from a step and a half.
const SNOUT = 1.1
// How far back a long figure is drawn in a fight, in metres, so that its head meets whoever it fights and not its belly:
// the rules measure from its mark, which is the middle of it. It backs into nothing it was not in already. `solid` says
// whether something stands at a point, and `ground` whether a foot can.
export function setBack(m: Bodied, solid: (p: Point3) => boolean, ground: (p: Point3) => boolean = () => true): number {
  if (!m.body) return 0
  const full = Math.max(0, headBox(m.body)[5] * m.height - SNOUT)
  const caught = (back: number) => {
    const at = { ...m, back }
    let n = 0
    for (const b of m.body!)
      for (const x of [b[0], b[3]]) {
        const z = (b[2] + b[5]) / 2
        if (solid(world(at, [x, (b[1] + b[4]) / 2, z]))) n++
        if (b[1] < 0.1 && !ground(world(at, [x, 0, z]))) n++
      }
    return n
  }
  const least = caught(0)
  for (let back = full; back > 0.25; back -= 0.25) if (caught(back) <= least) return back
  return 0
}

// The least room a lens keeps from anyone's body, in metres. A great flank beside the lens fills the picture, so it
// keeps farther from a long figure.
export const lensRoom = (m: Pick<Bodied, "body">) => (m.body ? 1 : 0.3)

// The share of the figures' points hidden behind someone else's body, the worst-off figure counted beside the average,
// as `viewCost` counts what is solid. `own` hides no one of itself.
export function bodiesHide(cast: readonly (Bodied & { id: string })[], from: Point3, figures: readonly { id: string; seen: Seen }[]): number {
  let worst = 0
  let sum = 0
  for (const f of figures) {
    const points = figurePoints(f.seen, from)
    const lost = points.filter((p) => cast.some((m) => m.id !== f.id && bodyCrosses(m, from, p))).length / points.length
    worst = Math.max(worst, lost)
    sum += lost
  }
  return figures.length ? (worst + sum / figures.length) / 2 : 0
}
