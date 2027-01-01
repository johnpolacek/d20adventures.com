// How a figure gets past what is in its way with moves of its own: through the air, through water, along a crawlway and
// up a ladder, a rope or a ledge. Each is a way made of parts, one after another (`Passage`), worked out when the move
// begins, so it ends at the same place and moment at any frame rate. Sills and rails are crossings.ts.
//
// The clips are in a figure's moves.glb, beside its models (asset-library/pipeline/travel.ts makes it). A figure
// without one moves as before: a walk lifted in an arc, or a crouch.

import type { Gait } from "./gaits"

/** The figures of the library's own shelf that have a moves.glb. */
export const TRAVELS: ReadonlySet<string> = new Set([
  "thalbern-hand-sculpt", "lyra-scholar", "milos-hi3d", "sister-mira", "garlan-hi3d", "reinhard-jerkin", "silas", "caravan-guard-a",
  "caravan-guard-b", "dmitri-kaftan", "teamster-tunic", "elf-fighter", "aelar", "elf-archer", "wollandora-hi3d-polish", "elaraen",
  "branka-hi3d", "borina", "poppen-hi3d-bright", "dwarf-warden", "halfling-wayfarer", "half-orc-brawler", "half-orc-ranger",
])
/** Those in a robe to the ground, whose legs take the clips made for one. */
export const ROBED: ReadonlySet<string> = new Set(["lyra-scholar", "milos-hi3d", "sister-mira", "wollandora-hi3d-polish", "borina", "dmitri-kaftan"])
/** Whether one of them can swing their legs over a rail: not in a robe, and not where the rail is at their chest. */
export const vaults = (id: string, height: number) => !ROBED.has(id) && height >= 1.5
/** Where the moves of the figure a model belongs to are, if it has any. */
export function travelFile(model: string): string | undefined {
  const at = model.match(/^(.*\/asset-library\/characters\/([a-z0-9-]+)\/)[^/]+\.glb$/)
  return at && TRAVELS.has(at[2]) ? `${at[1]}moves.glb` : undefined
}

/** The ways of moving that take the whole body, arms and all: what was in the hands is put away for them. */
export type Travel = "crawl" | "swim" | "ladder" | "rope"
export const TRAVEL_GAITS: Record<Travel, { clip: string; /** Metres a second on someone 1.8 m tall. */ speed: number }> = {
  crawl: { clip: "Crawl", speed: 0.8 },
  swim: { clip: "Swim", speed: 1 },
  ladder: { clip: "Climb Ladder", speed: 0.6 },
  rope: { clip: "Climb Rope", speed: 0.4 },
}
export const isTravel = (gait: Gait | undefined): gait is Travel => !!gait && gait in TRAVEL_GAITS
/** The clip of someone who keeps afloat where they are. */
export const AFLOAT = "Tread Water"
/** How much of someone treading water is under it, and how much higher a swimmer lies, as shares of their height. */
export const SUNK = 0.76
export const SWIMS_HIGHER = 0.13

/** The parts of the `Jump` clip, in seconds: down and off the ground, in the air, and the landing. */
export const JUMP = { push: 0.35, air: 0.6, land: 0.6 }
/** How far from the edge the hips start and end a climb onto it, in metres (REACH in the pipeline). */
export const REACH = 0.36

export type Spot = { x: number; y: number; z: number }
/** Where someone is at a moment of a passage and what they do there. */
export type Moment = Spot & {
  heading: number | null
  /** Metres a second the gait goes at: up a ladder, so less than nought is down it. */
  going: number
  pace?: Travel
  /** A clip that carries the body, the seconds into it, and where it is held. Without one they walk, swim or climb. */
  clip?: { clip: "Climb Up" | "Jump"; t: number } & Spot
  /** Off the ground, or in the water: no footfalls. */
  aloft?: boolean
}
type Part = { seconds: number; at: (t: number) => Moment }
export type Passage = Part

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (v: number) => clamp01(v) ** 2 * (3 - 2 * clamp01(v))
const flat = (a: Spot, b: Spot) => Math.hypot(b.x - a.x, b.z - a.z)
const headed = (a: Spot, b: Spot) => (flat(a, b) > 0.02 ? Math.atan2(b.x - a.x, b.z - a.z) : null)
const between = (a: Spot, b: Spot, t: number): Spot => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) })

/** The parts one after another as one way. */
export function inTurn(parts: Part[]): Passage {
  const seconds = parts.reduce((n, p) => n + p.seconds, 0)
  return {
    seconds,
    at(t) {
      let left = Math.max(0, t)
      for (const p of parts) {
        if (left < p.seconds) return p.at(left)
        left -= p.seconds
      }
      const last = parts[parts.length - 1]
      return last.at(last.seconds)
    },
  }
}

// On foot, or in a way of moving, from one spot to another. `up` says how high the ground is on the way.
function along(a: Spot, b: Spot, speed: number, extra: Partial<Moment> = {}, up?: (share: number) => number): Part {
  const seconds = Math.max(1e-3, flat(a, b) / speed)
  const heading = headed(a, b)
  return { seconds, at: (t) => ({ ...between(a, b, clamp01(t / seconds)), ...(up ? { y: up(clamp01(t / seconds)) } : {}), heading, going: speed, ...extra }) }
}
const still = (at: Spot, seconds: number, heading: number | null, extra: Partial<Moment> = {}): Part => ({ seconds, at: () => ({ ...at, heading, going: 0, ...extra }) })

const WALK = 1.25
// The slowest and the fastest someone climbs, in metres a second. A long way up is taken faster, or a turn waits on it.
const climbing = (metres: number, size: number) => Math.min(1.5, Math.max(0.7, metres / 7)) * Math.sqrt(size)

/**
 * Up from `low` to `high` and over the edge onto it, or down the same way backward. `edge` is where the top begins, and
 * `own` the figure's own `Climb Up` clip, measured on it.
 */
export function ascent(a: Spot, b: Spot, { edge, own, pace = "ladder", size }: { edge: { x: number; z: number }; own: { seconds: number; top: number }; pace?: Travel; size: number }): Passage {
  const down = b.y < a.y
  const [low, high] = down ? [b, a] : [a, b]
  const heading = headed(low, high) ?? 0
  const [ux, uz] = [Math.sin(heading), Math.cos(heading)]
  const reach = REACH
  const foot = { x: edge.x - ux * reach, y: low.y, z: edge.z - uz * reach }
  const over = { x: edge.x + ux * reach, y: high.y, z: edge.z + uz * reach }
  // Where the last climb starts from: as far under the top as the clip has it.
  const hang = { ...foot, y: Math.max(low.y, high.y - own.top) }
  const way = down ? -1 : 1
  const turned = (part: Part): Part => (down ? { seconds: part.seconds, at: (t) => part.at(part.seconds - t) } : part)
  const walk = (from: Spot, to: Spot) => {
    const there = down ? along(to, from, WALK) : along(from, to, WALK)
    return flat(from, to) > 0.08 ? [there] : []
  }
  const rise = hang.y - foot.y
  const speed = climbing(rise, size)
  const up: Part[] = rise > 0.05 ? [turned({ seconds: rise / speed, at: (t) => ({ ...foot, y: foot.y + speed * t, heading, going: speed * way, pace, aloft: true }) })] : []
  const last: Part = turned({
    seconds: own.seconds,
    at(t) {
      const share = t / own.seconds
      // Someone lower than the clip starts from is raised to it as they take hold, and one higher is let down.
      const held = lerp(hang.y, high.y - own.top, smooth(share / 0.3))
      const at = between(hang, over, smooth(share / 0.75))
      return { ...at, heading, going: 0, aloft: share < 0.5, clip: { clip: "Climb Up", t, x: edge.x, y: held, z: edge.z } }
    },
  })
  // Going down they turn their back on the drop first.
  const parts = [...walk(low, foot), ...up, last, ...(down ? [still(over, 0.4, heading)] : []), ...walk(over, high)]
  return inTurn(down ? parts.reverse() : parts)
}

const G = 9.8
/**
 * Through the air from one spot to another, as high as `peak`. `running` takes off without stopping to crouch, `falls`
 * steps off and drops, and `splash` ends it at the water.
 */
export function leap(a: Spot, b: Spot, { peak, running = false, falls = false, splash = false }: { peak?: number; running?: boolean; falls?: boolean; splash?: boolean }): Passage {
  const far = flat(a, b)
  const heading = headed(a, b)
  const over = Math.max(a.y, b.y)
  const top = Math.max(falls ? a.y + 0.1 : Math.max(peak ?? 0, over + Math.min(0.7, Math.max(0.22, far * 0.12))), over + 0.05)
  const [rise, drop] = [Math.sqrt((2 * (top - a.y)) / G), Math.sqrt((2 * (top - b.y)) / G)]
  // No one goes through the air faster than they could have run.
  const stretch = Math.max(1, far / 5.5 / (rise + drop))
  const flight = (rise + drop) * stretch
  const push = running ? 0.17 : JUMP.push
  const clip = (t: number, at: Spot) => ({ clip: { clip: "Jump" as const, t, ...at } })
  const parts: Part[] = [
    { seconds: push, at: (t) => ({ ...a, heading, going: 0, ...clip(JUMP.push - push + t, a) }) },
    {
      seconds: flight,
      at(t) {
        const own = t / stretch
        const y = own < rise ? top - 0.5 * G * (rise - own) ** 2 : top - 0.5 * G * (own - rise) ** 2
        const at = { ...between(a, b, clamp01(t / flight)), y }
        return { ...at, heading, going: 0, aloft: true, ...clip(JUMP.push + JUMP.air * clamp01(t / flight), at) }
      },
    },
  ]
  if (!splash) parts.push({ seconds: JUMP.land, at: (t) => ({ ...b, heading, going: 0, ...clip(JUMP.push + JUMP.air + t, b) }) })
  return inTurn(parts)
}

/** Down onto the ground, along it, and up again at the end. */
export function crawl(a: Spot, b: Spot, size: number, up?: (share: number) => number): Passage {
  const heading = headed(a, b)
  const speed = 0.85 * size
  return inTurn([still(a, 0.55, heading, { pace: "crawl" }), along(a, b, speed, { pace: "crawl" }, up), still(b, 0.25, heading)])
}

export type Waters = {
  /** The level of the water someone would have to swim in at a point, or nothing where they can stand. */
  wet: (x: number, z: number) => number | undefined
  /** How high the ground is at a point, for someone who comes to it from a height. */
  ground: (x: number, z: number, from: number) => number
}
/**
 * From one spot to another with water on the way: on foot to the edge, in, across, and out over the far edge, whichever
 * of those there are. Nothing when none of it is deep enough to swim.
 */
export function swim(a: Spot, b: Spot, { wet, ground }: Waters, { height, own }: { height: number; own: { seconds: number; top: number } }): Passage | null {
  const far = flat(a, b)
  const size = height / 1.8
  const steps = Math.max(1, Math.ceil(far / 0.1))
  const spots = Array.from({ length: steps + 1 }, (_, i) => {
    const { x, z } = between(a, b, i / steps)
    return { x, z, level: wet(x, z) }
  })
  // They swim from the first of the water to the last of it, past the posts and under the piers between.
  const first = spots.findIndex((s) => s.level !== undefined)
  if (first < 0) return null
  const last = spots.findLastIndex((s) => s.level !== undefined)
  for (let i = first; i < last; i++) spots[i].level ??= spots[i - 1].level
  const parts: Part[] = []
  let y = a.y
  for (let i = 0; i < spots.length; ) {
    let j = i
    while (j + 1 < spots.length && (spots[j + 1].level === undefined) === (spots[i].level === undefined)) j++
    const [from, to] = [spots[i], spots[j]]
    const level = from.level
    if (level === undefined) {
      const heights = spots.slice(i, j + 1).map((s) => (y = ground(s.x, s.z, y)))
      const on = (share: number) => {
        const at = share * (heights.length - 1)
        return lerp(heights[Math.floor(at)], heights[Math.ceil(at)], at % 1)
      }
      if (j > i) parts.push(along({ ...from, y: heights[0] }, { ...to, y }, WALK, {}, on))
      // Off an edge that stands over the water, and down into it.
      const next = spots[j + 1]
      if (next?.level !== undefined && y - next.level > 0.3) {
        let k = j + 1
        while (k + 1 < spots.length && spots[k + 1].level !== undefined && flat({ ...to, y }, { ...spots[k], y }) < 0.9) k++
        parts.push(leap({ x: to.x, y, z: to.z }, { x: spots[k].x, y: next.level - SUNK * height, z: spots[k].z }, { falls: true, running: true, splash: true }))
        spots[j + 1] = { ...spots[k], level: next.level }
        spots.splice(j + 2, k - j - 1)
      }
    } else {
      const deep = level - SUNK * height
      const shore = spots[j + 1]
      const bank = shore && ground(shore.x, shore.z, level + 1.2)
      const climbs = shore && bank !== undefined && bank - level > 0.3
      const heading = headed(a, b) ?? 0
      // They come up to an edge they have to climb, no nearer than the climb begins.
      const end = climbs ? { x: shore.x - Math.sin(heading) * REACH, z: shore.z - Math.cos(heading) * REACH } : to
      parts.push(along({ ...from, y: deep }, { ...end, y: deep }, 0.95 * size, { pace: "swim", aloft: true }))
      if (climbs) {
        const out = { x: shore.x + Math.sin(heading) * REACH, y: bank, z: shore.z + Math.cos(heading) * REACH }
        parts.push(ascent({ ...end, y: deep }, out, { edge: shore, own, size }))
        // What is left of the way is walked from where the climb ends.
        while (spots.length > j + 2 && flat({ ...spots[j + 1], y: 0 }, { ...shore, y: 0 }) < REACH) spots.splice(j + 1, 1)
        y = bank
      } else if (shore) y = ground(shore.x, shore.z, level)
    }
    i = j + 1
  }
  return inTurn(parts)
}
