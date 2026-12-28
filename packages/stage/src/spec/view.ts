import type { CastMember } from "../figures/standees"
import { bodiesHide, bodyCrosses, bodyGap, bodyPoints, lensRoom } from "./body"
import { frameShot, type ResolvedShot } from "./resolve"
import { inRoom, type Lens, roomAt, roomContaining, type Seen, type Sight, viewCost } from "./sight"
import type { StagingShot } from "./staging"

// Where a view of the cast is taken from, so that nothing solid hides anyone it is on: a wall or a cabin, a trunk
// between the lens and them, a root filling the picture beside it. The view is swung round what it looks at, drawn in,
// drawn back or raised, and the one that hides least is taken. The authored view is kept when it is clear.
// No GPU and no DOM: `stage:check` asks the same question of every staging.

type Position = [number, number, number]
export interface ViewCost {
  hidden: number
  out: number
  cover: number
}
export interface ViewAsk {
  shot: StagingShot
  // Everyone on stage, where they stand now.
  cast: readonly CastMember[]
  // The shot's own subjects, then whoever else it is to keep in the picture.
  ids: readonly string[]
  sight: Sight
  // The set's camera box, which pulls a camera back inside it, and its rooms.
  box: { min: readonly number[]; max: readonly number[] }
  rooms?: readonly { box: readonly number[] }[]
  aspect: number
  // The lens a shot's own gives on this screen.
  lens?: (fov: number) => number
  crowd?: readonly { x: number; y: number; z: number; kind: string; s: number }[]
  // Whether a cast member is on stage: someone who is not hides no one and is not looked for.
  present?: (m: CastMember) => boolean
  // A cast member as the sight test sees them: someone crouched or fallen is less to hide.
  seen?: (m: CastMember) => Seen
  // What the lens would really see, where something can say: a look may stand models where the set built its own
  // trees, thicker than the set knows. Asked of the few best views only, in order, until one is clear.
  truth?: (lens: Lens, figures: readonly Seen[]) => ViewCost | null
}

// Swinging round, drawing in or back, or rising costs a little, so a view far from the authored one, such as the
// subject's back, has to be worth it: one bystander at the edge of the frame is better than looking at the subject
// from behind.
const SCALES = [
  [1, 0],
  [0.75, 0.2],
  [0.55, 0.5],
  [0.35, 0.8],
  [1.3, 0.35],
]
// Farther back still, to get clear of a long figure such as a drake.
const FAR_SCALES = [
  [1.7, 0.6],
  [2.2, 0.9],
]
const LIFTS = [
  [0, 0],
  [0.9, 0.4],
  [1.6, 0.75],
  [-0.9, 0.45],
  [-1.8, 0.75],
  [-2.7, 1.0],
]
const ROOM_PAD = 0.35
// Where across the middle of the picture, and up it, a long body is looked for.
const COVER_X = [-0.6, -0.3, 0, 0.3, 0.6]
const COVER_Y = [-0.4, 0, 0.4]

// Pulls a candidate camera position inward along the ray from `target` so it stays inside `box` with `pad` wall clearance.
function pullIntoRoom(target: Position, pos: Position, box: readonly number[], pad = ROOM_PAD): { position: Position; pulled: number } {
  const lo = [box[0] + pad, box[1] + pad, box[2] + pad]
  const hi = [box[3] - pad, box[4] - pad, box[5] - pad]
  let t = 1
  for (let i = 0; i < 3; i++) {
    if (lo[i] >= hi[i]) continue
    const d = pos[i] - target[i]
    if (d > 1e-6 && target[i] < hi[i]) t = Math.min(t, (hi[i] - target[i]) / d)
    else if (d < -1e-6 && target[i] > lo[i]) t = Math.min(t, (lo[i] - target[i]) / d)
  }
  t = Math.max(0.05, Math.min(1, t))
  if (t >= 1 - 1e-6) return { position: pos, pulled: 0 }
  return {
    position: [target[0] + (pos[0] - target[0]) * t, target[1] + (pos[1] - target[1]) * t, target[2] + (pos[2] - target[2]) * t],
    pulled: 1 - t,
  }
}
// A view of one person from nearer than this, in metres, is of their face. It may tip this many degrees for free, and
// swing as far as their profile.
const CLOSE = 2.2
const STEEP = 12
const PROFILE = 90
const SWINGS = [0, 30, -30, 60, -60, 90, -90, 135, -135, 180]
// A view this good is taken without looking further.
const FINE = 0.2
// How many views are put to `truth` on the first pass, and how far to keep looking when foliage or modelled trees
// still hide the subject across all of those initial candidates.
const TRIES = 6
const MAX_TRUTH_TRIES = 24

// What a view's faults weigh. Someone hidden weighs most. Being outside the picture counts only for those the shot
// was asked to keep in it: its own subjects are framed as their shot frames them.
// Something at the edge of the picture is framing, so cover counts once it takes a quarter of the middle.
// Someone kept in the picture may be cut by its edge, as a near shoulder is: they count once most of them is outside.
const weigh = (v: ViewCost, kept: ViewCost | null) => v.hidden * 24 + (kept ? Math.max(0, kept.out - 0.5) * 12 : 0) + v.cover * 0.2 + Math.max(0, v.cover - 0.25) * 6

export function clearView(ask: ViewAsk): { shot: ResolvedShot; moved: boolean; cost: number } {
  const { shot: which, cast, sight } = ask
  const first = frameShot(which, cast as CastMember[])
  const present = ask.present ?? (() => true)
  const figures = [...new Set(ask.ids)].map((id) => cast.find((m) => m.id === id)).filter((m): m is CastMember => !!m && present(m))
  if (!figures.length || !sight.bits.length) return { shot: first, moved: false, cost: 0 }
  const c = "subject" in which ? cast.find((m) => m.id === which.subject) : undefined
  const own = new Set("subject" in which ? [which.subject] : "subjects" in which ? which.subjects : [])
  const seen = ask.seen ?? ((m: CastMember): Seen => ({ x: m.x, z: m.z, y: m.y, height: m.height, down: m.down, points: bodyPoints(m) }))
  const all = figures.map(seen)
  // Those far longer than they are tall. One of them hides people as a wall does, and the lens keeps out of its flanks.
  const long = cast.filter((m) => m.body && present(m) && !seen(m).down)
  const named = figures.map((m, i) => ({ id: m.id, seen: all[i] }))
  // A camera put at a point, such as over someone's shoulder, was put there for its picture: it moves only for what
  // hides the people in it, not for who stands where in the frame.
  const placed = "position" in which
  const extra = placed ? (long.length ? all : []) : figures.filter((m) => !own.has(m.id)).map(seen)
  // Whoever the shot is not on, who would stand in front of those it is.
  const others = placed ? cast.filter((m) => !m.body && present(m) && !seen(m).down && !figures.includes(m)) : []
  const fov = ask.lens ? ask.lens(first.fov) : first.fov
  const { min, max } = ask.box
  const fit = (p: Position): Position => [0, 1, 2].map((i) => Math.min(max[i], Math.max(min[i], p[i]))) as Position
  // A camera asked higher than the box or room ceiling allows comes down as far as it must, up to a metre and a
  // quarter: an establishing view of the Dragonbone Inn's party, asked 3.4 m up, found no room under the beams and
  // stood in the loft over the backroom. A view asked within the box keeps its height.
  const settle = (askedY: number, p: Position, ceiling = max[1]): Position => {
    const cap = Math.min(max[1], ceiling)
    if (askedY <= cap) return p
    const startY = Math.min(p[1], cap)
    for (let y = startY; y >= Math.max(min[1], cap - 1.25); y -= 0.125) if (roomAt(sight, p[0], y, p[2])) return [p[0], y, p[2]]
    return [p[0], startY, p[2]]
  }
  // A rise clears someone in the way from afar, but near a face it looks down on the top of their head: Branka's
  // close-ups in the Dragonbone Inn, with Bram stood where the lens would go. So a view of a face pays for each degree
  // it is steeper than was asked, and for each it goes round behind them.
  const near = !!c && !c.body && Math.hypot(first.position[0] - first.target[0], first.position[2] - first.target[2]) < CLOSE
  const pitch = (p: Position) => (Math.atan2(p[1] - first.target[1], Math.hypot(p[0] - first.target[0], p[2] - first.target[2])) * 180) / Math.PI
  const round = (p: Position) => (c ? Math.abs(((((Math.atan2(p[0] - c.x, p[2] - c.z) - c.ry) * 180) / Math.PI + 900) % 360) - 180) : 0)
  const faceless = (p: Position) =>
    near ? Math.max(0, Math.abs(pitch(p) - pitch(first.position)) - STEEP) * 0.3 + Math.max(0, round(p) - Math.max(PROFILE, round(first.position))) * 0.2 : 0
  // How badly people spoil a view of someone: anyone in the sight line (a shorter person in front is looked over), or
  // close enough beside the lens to fill the frame. Cast count for much more than the crowd, which the renderer fades.
  const crowding = (x: number, y: number, z: number) => {
    if (placed) return 0
    let score = 0
    for (const f of figures) {
      const look = (f.y ?? 0) + (f === c && "subject" in which ? which.lookHeight : f.height * 0.65)
      const dx = f.x - x
      const dz = f.z - z
      const len2 = dx * dx + dz * dz
      const spoils = (m: { x: number; z: number }, height: number) => {
        const t = ((m.x - x) * dx + (m.z - z) * dz) / len2
        if (t <= 0 || t >= 1) return 0
        const off = Math.hypot(x + dx * t - m.x, z + dz * t - m.z)
        // Right in front of a face, someone spoils the whole picture.
        if (off < 0.4 && y + (look - y) * t < height) return near ? 3 : 1
        return off < 1.1 && Math.hypot(m.x - x, m.z - z) < 1.8 ? 1 : 0
      }
      // Those a shot frames together stand as its author grouped them: one in front of another is the picture.
      for (const m of cast) if (m !== f && present(m) && !(own.has(m.id) && own.has(f.id))) score += 3 * spoils(m, (m.y ?? 0) + m.height)
      for (const p of ask.crowd ?? []) if (Math.hypot(p.x - x, p.y + 1.1 - y, p.z - z) >= 1.1) score += 0.2 * spoils(p, (p.kind === "child" ? 1.2 : 1.7) * p.s)
    }
    return score / figures.length
  }
  // What the cast's own bodies cost a view: people hidden behind someone, and the middle of the picture filled by a long
  // figure the shot is not on.
  const bodies = (position: Position) => {
    let score = others.length ? bodiesHide(others, position, named) * 12 : 0
    if (!long.length) return score
    score += bodiesHide(long, position, named) * 24
    const strangers = long.filter((m) => !figures.includes(m))
    if (strangers.length) {
      const [px, py, pz] = position
      const fwd = [first.target[0] - px, first.target[1] - py, first.target[2] - pz]
      const reach = Math.hypot(...fwd) || 1
      const flat = Math.hypot(fwd[0], fwd[2]) || 1
      const tanY = Math.tan((fov * Math.PI) / 360) * reach
      let filled = 0
      for (const a of COVER_X)
        for (const b of COVER_Y) {
          const side = a * tanY * ask.aspect
          const to: Position = [first.target[0] - (fwd[2] / flat) * side, first.target[1] + b * tanY, first.target[2] + (fwd[0] / flat) * side]
          if (strangers.some((m) => bodyCrosses(m, position, to))) filled++
        }
      score += Math.max(0, filled / (COVER_X.length * COVER_Y.length) - 0.2) * 12
    }
    return score
  }
  const lensAt = (position: Position): Lens => ({ position, target: first.target, fov, aspect: ask.aspect })
  // What a camera position costs, or nothing if it will not do at all: on top of someone, or with no elbow room.
  const cost = (position: Position) => {
    const [x, y, z] = position
    if (
      figures.some((f) => {
        if (f.body) return false
        const minDist = Math.min(1.5, 0.6 + f.height * 0.5, Math.max(0.75, Math.hypot(first.position[0] - f.x, first.position[2] - f.z) - 0.05))
        return Math.hypot(x - f.x, z - f.z) <= minDist
      }) ||
      !roomAt(sight, x, y, z)
    )
      return undefined
    // Nor inside anyone else's body, below the top of their head: a view of Thalbern on the ground put the lens in the
    // Owlbear standing over him, and the picture was all feathers.
    if (long.some((m) => bodyGap(m, position) < lensRoom(m))) return undefined
    if (cast.some((m) => present(m) && !m.body && !own.has(m.id) && y < (m.y ?? 0) + m.height && Math.hypot(x - m.x, z - m.z) <= 0.35 + m.height * 0.15)) return undefined
    const lens = lensAt(position)
    return weigh(viewCost(sight, lens, all), extra.length ? viewCost(sight, lens, extra) : null) + crowding(x, y, z) + bodies(position)
  }
  // The same of what is really drawn, when something can say.
  const truly = (position: Position) => {
    const lens = lensAt(position)
    const v = ask.truth?.(lens, all)
    if (!v) return undefined
    return weigh(v, extra.length ? (ask.truth?.(lens, extra) ?? null) : null) + crowding(position[0], position[1], position[2]) + bodies(position)
  }
  const [tx, ty, tz] = first.target
  const ox = first.position[0] - tx
  const oy = first.position[1] - ty
  const oz = first.position[2] - tz
  // Someone in a room is framed from inside it if any spot there will do. A camera out on deck, looking in through
  // the door, is tried only when nowhere in the room can see them.
  const room = roomContaining(ask.rooms, figures)
  // The authored view is nearly always clear, and is asked for often: it is tried alone first (provided it stays inside
  // the subjects' room when all framed figures are indoors).
  const asIs = settle(first.position[1], fit([...first.position] as Position), room ? room[4] - ROOM_PAD : max[1])
  const plain = cost(asIs)
  let asIsReal: number | undefined
  if (plain !== undefined && plain < FINE && (!room || inRoom(asIs, room))) {
    asIsReal = truly(asIs)
    if (asIsReal === undefined || asIsReal < FINE) return { shot: { ...first, position: asIs }, moved: false, cost: asIsReal ?? plain }
  }
  const target: Position = [tx, ty, tz]
  type Candidate = { position: Position; moved: boolean; score: number; move: number; tipped: number; lift: number; swing: number }
  let views: Candidate[] = []
  // The least any view has cost so far. With nothing to say what is really drawn, only the best view is used, and one
  // whose move alone costs more than that cannot be it, so what it hides is not worked out.
  let least = Number.POSITIVE_INFINITY
  for (const pass of room ? [1, 0] : [0]) {
    const ceiling = room && pass ? room[4] - ROOM_PAD : max[1]
    for (const [scale, drawn] of long.length ? [...SCALES, ...FAR_SCALES] : SCALES)
      for (const [lift, raised] of LIFTS)
        for (const swing of SWINGS) {
          const a = (swing * Math.PI) / 180
          const raw: Position = [tx + (ox * Math.cos(a) + oz * Math.sin(a)) * scale, ty + oy + lift, tz + (oz * Math.cos(a) - ox * Math.sin(a)) * scale]
          const clamped = room && pass ? pullIntoRoom(target, raw, room) : { position: raw, pulled: 0 }
          const position = settle(raw[1], fit(clamped.position), ceiling)
          if (room && pass && !inRoom(position, room)) continue
          const tipped = faceless(position)
          const move = drawn + raised + clamped.pulled * 0.4 + (Math.abs(swing) >= 135 ? 2.5 : Math.abs(swing) / 90) + tipped
          if (!ask.truth && move > least) continue
          const view = cost(position)
          if (view === undefined) continue
          least = Math.min(least, view + move)
          views.push({ position, moved: move > 0 || clamped.pulled > 0, score: view + move, move, tipped, lift, swing })
        }
    if (views.length) break
  }
  if (!views.length) return { shot: first, moved: false, cost: plain ?? Number.POSITIVE_INFINITY }
  // Stable, so of two views as good the one tried first is kept.
  views = views.map((v, i) => ({ v, i })).sort((p, q) => p.v.score - q.v.score || p.i - q.i).map(({ v }) => v)
  let best = views[0]
  if (ask.truth) {
    const samePos = (a: Position, b: Position) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6 && Math.abs(a[2] - b[2]) < 1e-6
    let found: { cand: Candidate; score: number; real: number } | undefined
    const tested = new Set<Candidate>()
    const testedAngles = new Set<string>()
    // Two rises that end at the same ceiling or floor are one view.
    const again = (v: Candidate) => [...tested].some((t) => samePos(t.position, v.position))
    let probes = 0
    const probe = (v: Candidate) => {
      tested.add(v)
      testedAngles.add(`${v.lift}:${v.swing}`)
      // Reuse the GPU probe already taken for `asIs` instead of reading the exact same point twice.
      const reuse = asIsReal !== undefined && samePos(v.position, asIs)
      const real = reuse ? asIsReal : truly(v.position)
      if (!reuse) probes++
      if (real === undefined) return "stop" as const
      const score = real + v.move
      if (!found || score < found.score - 1e-9) found = { cand: v, score, real }
      return real < FINE ? ("clear" as const) : ("next" as const)
    }
    let done = false
    for (const v of views) {
      if (probes >= TRIES) break
      if (again(v)) continue
      const res = probe(v)
      if (res !== "next") {
        done = true
        break
      }
    }
    // When foliage or modelled trees still hide the subject across the first TRIES (the sight grid treats leaves as
    // see-through, so `views` is ordered purely by `move`), explore distinct (lift, swing) angles before giving up.
    // A rise is then as good a way out as any: looking down on a face beats not seeing it.
    if (!done && found && found.real >= FINE) {
      const plainly = [...views].sort((p, q) => p.score - p.tipped - (q.score - q.tipped))
      for (const v of plainly) {
        if (probes >= MAX_TRUTH_TRIES) break
        if (again(v) || testedAngles.has(`${v.lift}:${v.swing}`)) continue
        const res = probe(v)
        if (res !== "next") break
      }
    }
    if (found) best = { ...found.cand, score: found.score }
  }
  return { shot: { ...first, position: best.position }, moved: best.moved, cost: best.score - best.tipped }
}
