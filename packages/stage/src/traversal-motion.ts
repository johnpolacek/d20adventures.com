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

/** Whether they leave the ground on this leg, and so neither gather speed nor pull up on it. */
export function isLeap(traversal?: StageTraversalLeg): boolean {
  const m = modeOf(traversal)
  return m === "jump" || m === "vault" || m === "drop"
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

// ── How a walk sets off, turns, bends and pulls up ──
// All of it is worked out from the time since the leg began, never from the frame before, so a walk ends in the same
// place at the same moment at any frame rate.

const TAU = Math.PI * 2
/** An angle brought within half a turn of nought. */
export const wrapAngle = (a: number) => a - TAU * Math.round(a / TAU)
const smooth01 = (v: number) => {
  const t = clamp01(v)
  return t * t * (3 - 2 * t)
}

/** Seconds to come up to full speed from standing, and to come to rest from it. */
export const SET_OFF = 0.22
export const PULL_UP = 0.28

/** Metres a second for someone given no speed: a walk for a few steps, and a brisk stride for a way of some length. */
export const WALK_PACE = 1.2
export const BRISK_PACE = 1.75
/** The pace for a way of so many metres: a walk to 1.6, a brisk stride from 2.8, and eased from one to the other between. */
export const travelPace = (metres: number) => lerp(WALK_PACE, BRISK_PACE, smooth01((metres - 1.6) / 1.2))

export type StridePlan = {
  /** How far the leg goes, and how long it takes. */
  dist: number
  seconds: number
  /** The speed it ends at, for the next leg to carry on from. */
  leave: number
  /** How far along it they are, and how fast they go, at a time since it began. */
  at(t: number): { dist: number; speed: number }
}

/**
 * A leg of `dist` metres at `cruise` metres a second: up to speed from `enter`, along, and down to `leave`. One too
 * short to reach its speed turns from the first to the last part way. It takes at most half of SET_OFF and PULL_UP
 * longer than it would at its full speed throughout.
 */
export function stridePlan(dist: number, cruise: number, enter = 0, leave = 0): StridePlan {
  const parts: { from: number; to: number; dist: number; seconds: number }[] = []
  const part = (from: number, to: number, d: number) => {
    if (d > 1e-9 && from + to > 1e-9) parts.push({ from, to, dist: d, seconds: (2 * d) / (from + to) })
  }
  const up = cruise / SET_OFF
  const down = cruise / PULL_UP
  const rise = Math.abs(cruise * cruise - enter * enter) / (2 * up)
  const fall = Math.abs(cruise * cruise - leave * leave) / (2 * down)
  if (dist > 0) {
    if (rise + fall <= dist) {
      part(enter, cruise, rise)
      part(cruise, cruise, dist - rise - fall)
      part(cruise, leave, fall)
    } else {
      const peak = Math.sqrt((2 * up * down * dist + down * enter * enter + up * leave * leave) / (up + down))
      // No room to slow down, or to speed up, gently: one even change over what there is.
      if (enter >= cruise || peak <= enter) part(enter, leave, dist)
      else if (peak <= leave) part(enter, Math.sqrt(enter * enter + 2 * up * dist), dist)
      else {
        part(enter, peak, (peak * peak - enter * enter) / (2 * up))
        part(peak, leave, (peak * peak - leave * leave) / (2 * down))
      }
    }
  }
  const seconds = parts.reduce((n, p) => n + p.seconds, 0)
  const last = parts.at(-1)?.to ?? leave
  return {
    dist: Math.max(0, dist),
    seconds,
    leave: last,
    at(t) {
      let left = Math.max(0, t)
      let done = 0
      for (const p of parts) {
        if (left < p.seconds) {
          const gain = (p.to - p.from) / p.seconds
          return { dist: done + p.from * left + 0.5 * gain * left * left, speed: p.from + gain * left }
        }
        left -= p.seconds
        done += p.dist
      }
      return { dist: Math.max(0, dist), speed: last }
    },
  }
}

/** A leg of `dist` metres gone in so many seconds at one speed, for a way whose clip sets the time. */
export function evenPlan(dist: number, seconds: number, leave = 0): StridePlan {
  const speed = dist / seconds
  return { dist, seconds, leave, at: (t) => ({ dist: speed * Math.min(seconds, Math.max(0, t)), speed }) }
}

type Ground = { x: number; z: number }

/** The way someone faces going from one point to another, or null for points in the same place. */
export const headingOf = (a: Ground, b: Ground) => (Math.hypot(b.x - a.x, b.z - a.z) > 0.02 ? Math.atan2(b.x - a.x, b.z - a.z) : null)

/** How much of their speed someone keeps through a turn of `angle` radians: all of it in a bend, less as they double back. */
export const cornerSpeed = (angle: number) => 1 - 0.7 * smooth01((Math.abs(angle) - Math.PI / 3) / ((Math.PI * 2) / 3))

/** Seconds someone standing turns before their first step, so they do not set off backwards: none to a quarter turn, which they step into, and 0.18 from three eighths. */
export const turnHold = (off: number) => 0.18 * clamp01((Math.abs(off) - Math.PI / 2) / (Math.PI / 4))

// The furthest from a corner a bend begins, in metres.
const BEND = 0.45

/**
 * How far before a corner a walk leaves its line, to meet the next one as far past it. Nought keeps the corner: for a
 * way that is nearly straight, one that doubles back, and one with no room, as `clear` tells of points on the bend.
 */
export function bendAt(from: Ground, corner: Ground, next: Ground, clear: (p: Ground) => boolean = () => true): number {
  const into = headingOf(from, corner)
  const out = headingOf(corner, next)
  if (into === null || out === null) return 0
  const turn = Math.abs(wrapAngle(out - into))
  if (turn < 0.12 || turn > 2.6) return 0
  let r = Math.min(BEND, 0.4 * Math.hypot(corner.x - from.x, corner.z - from.z), 0.4 * Math.hypot(next.x - corner.x, next.z - corner.z))
  for (; r >= 0.08; r /= 2) {
    const a = { x: corner.x - Math.sin(into) * r, z: corner.z - Math.cos(into) * r }
    const b = { x: corner.x + Math.sin(out) * r, z: corner.z + Math.cos(out) * r }
    if ([0.2, 0.35, 0.5, 0.65, 0.8].every((u) => clear(onBend(a, corner, b, u)))) return r
  }
  return 0
}
const onBend = (a: Ground, c: Ground, b: Ground, u: number): Ground => ({
  x: (1 - u) * (1 - u) * a.x + 2 * u * (1 - u) * c.x + u * u * b.x,
  z: (1 - u) * (1 - u) * a.z + 2 * u * (1 - u) * c.z + u * u * b.z,
})

export type LegPath = {
  /** Metres along the ground. */
  length: number
  /** The place `d` metres along it, and the way they face there. A leg with no length has no way of its own. */
  at(d: number): { x: number; z: number; heading: number | null }
}

/** A leg along the ground: straight, or round the bend of a corner it began short of and then straight. */
export function legPath(from: Ground, to: Ground, corner?: Ground): LegPath {
  const r = corner ? Math.hypot(corner.x - from.x, corner.z - from.z) : 0
  const on = corner ? Math.hypot(to.x - corner.x, to.z - corner.z) : 0
  if (!corner || r < 1e-3 || on <= r) {
    const length = Math.hypot(to.x - from.x, to.z - from.z)
    const heading = headingOf(from, to)
    return { length, at: (d) => ({ x: lerp(from.x, to.x, length ? clamp01(d / length) : 1), z: lerp(from.z, to.z, length ? clamp01(d / length) : 1), heading }) }
  }
  const joins = { x: lerp(corner.x, to.x, r / on), z: lerp(corner.z, to.z, r / on) }
  const N = 16
  const along = [0]
  for (let i = 1, was = from as Ground; i <= N; i++) {
    const p = onBend(from, corner, joins, i / N)
    along.push(along[i - 1] + Math.hypot(p.x - was.x, p.z - was.z))
    was = p
  }
  const round = along[N]
  const heading = headingOf(corner, to)
  return {
    length: round + on - r,
    at(d) {
      if (d >= round) {
        const t = clamp01((d - round) / Math.max(on - r, 1e-6))
        return { x: lerp(joins.x, to.x, t), z: lerp(joins.z, to.z, t), heading }
      }
      const want = Math.max(0, d)
      let i = 1
      while (i < N && along[i] < want) i++
      const u = (i - 1 + (want - along[i - 1]) / Math.max(along[i] - along[i - 1], 1e-9)) / N
      const dx = (1 - u) * (corner.x - from.x) + u * (joins.x - corner.x)
      const dz = (1 - u) * (corner.z - from.z) + u * (joins.z - corner.z)
      return { ...onBend(from, corner, joins, u), heading: Math.atan2(dx, dz) }
    },
  }
}

/** A heading eased toward another by the shorter way round, the same at any frame rate. */
export const turnToward = (from: number, to: number, dt: number, rate = 14) => from + wrapAngle(to - from) * (1 - Math.exp(-dt * rate))

// The fastest a body turns, in radians a second.
const SPIN = 7.5
/**
 * A body turned toward a heading with weight: it gathers into the turn, never passes `SPIN`, and settles without
 * swinging past. `quick` is higher for someone walking, who faces where they go.
 */
export function swingToward(at: { yaw: number; spin: number }, to: number, dt: number, quick = 8): { yaw: number; spin: number } {
  const off = wrapAngle(at.yaw - to)
  const most = (2 * SPIN) / quick
  const near = Math.min(most, Math.max(-most, off))
  const fade = Math.exp(-quick * dt)
  const pull = (at.spin + quick * near) * dt
  const left = (near + pull) * fade
  return { yaw: at.yaw - near + left, spin: (at.spin - quick * pull) * fade }
}

const DEGREE = Math.PI / 180
/** The furthest a body leans ahead as it goes, and to the side in a turn, in radians. */
export const MOST_PITCH = 4.5 * DEGREE
export const MOST_BANK = 5.5 * DEGREE
// Lean ahead for each metre a second they go and each they gain in a second, and to the side for each metre a second
// times radian a second of turn.
const PITCH_GOING = 0.9 * DEGREE
const PITCH_GAIN = 0.25 * DEGREE
const BANK = 1.2 * DEGREE

/** How a body leans: `pitch` ahead and `roll` about the way it faces, in radians, and how fast it went when that was worked out. */
export type Lean = { pitch: number; roll: number; going: number }
export const UPRIGHT: Readonly<Lean> = { pitch: 0, roll: 0, going: 0 }

/**
 * The weight of someone on the move: they lean ahead with their speed, more as they gather it, and into a turn by how
 * fast they go and turn (`spin`, as `swingToward` gives it). It eases, and comes to exactly nought once they stand.
 */
export function locomotionLean(was: Readonly<Lean>, { going, spin }: { going: number; spin: number }, dt: number): Lean {
  if (dt <= 0) return { ...was }
  const moving = going > 0.05
  const within = (v: number, most: number) => Math.min(most, Math.max(-most, v))
  const pitch = moving ? Math.max(0, within(going * PITCH_GOING + ((going - was.going) / dt) * PITCH_GAIN, MOST_PITCH)) : 0
  // Turning left, they tip to their left, which is a roll the other way about the way they face.
  const roll = moving ? within(-spin * going * BANK, MOST_BANK) : 0
  const ease = (from: number, to: number) => {
    const next = to + (from - to) * Math.exp(-9 * dt)
    return !moving && Math.abs(next) < 1e-3 ? 0 : next
  }
  return { pitch: ease(was.pitch, pitch), roll: ease(was.roll, roll), going }
}

export type Follow = {
  /** Seconds after the first of them that this one sets off. */
  delay: number
  /** How fast they go, as a share of the pace they were given. */
  tempo: number
}

// The same share of one for the same words, every time.
function shareOf(words: string) {
  let h = 2166136261
  for (let i = 0; i < words.length; i++) h = Math.imul(h ^ words.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

/**
 * How each of a party that moves together sets off: the first at once and at the pace given, the rest 0.18 to 0.45
 * seconds after, one behind another, each at a pace within a twentieth of it. Settled by who they are, so everyone
 * watching sees the same walk.
 */
export function partyFollow(ids: readonly string[]): Follow[] {
  const room = 0.27 / Math.max(1, ids.length - 1)
  return ids.map((id, i) => (i ? { delay: 0.18 + room * (i - 1 + shareOf(`${id}:delay`)), tempo: 0.95 + 0.1 * shareOf(`${id}:tempo`) } : { delay: 0, tempo: 1 }))
}
