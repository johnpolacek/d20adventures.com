import type { CastMember } from "../figures/standees"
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
const LIFTS = [
  [0, 0],
  [0.9, 0.4],
  [1.6, 0.75],
  [-0.9, 0.45],
  [-1.8, 0.75],
  [-2.7, 1.0],
]
const ROOM_PAD = 0.35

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
  const seen = ask.seen ?? ((m: CastMember): Seen => ({ x: m.x, z: m.z, y: m.y, height: m.height }))
  const all = figures.map(seen)
  // A camera put at a point, such as over someone's shoulder, was put there for its picture: it moves only for what
  // hides the people in it, not for who stands where in the frame.
  const placed = "position" in which
  const extra = placed ? [] : figures.filter((m) => !own.has(m.id)).map(seen)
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
        if (t <= 0 || t >= 1) return false
        const off = Math.hypot(x + dx * t - m.x, z + dz * t - m.z)
        return (off < 0.4 && y + (look - y) * t < height) || (off < 1.1 && Math.hypot(m.x - x, m.z - z) < 1.8)
      }
      // Those a shot frames together stand as its author grouped them: one in front of another is the picture.
      for (const m of cast) if (m !== f && present(m) && !(own.has(m.id) && own.has(f.id)) && spoils(m, (m.y ?? 0) + m.height)) score += 3
      for (const p of ask.crowd ?? []) if (Math.hypot(p.x - x, p.y + 1.1 - y, p.z - z) >= 1.1 && spoils(p, (p.kind === "child" ? 1.2 : 1.7) * p.s)) score += 0.2
    }
    return score / figures.length
  }
  const lensAt = (position: Position): Lens => ({ position, target: first.target, fov, aspect: ask.aspect })
  // What a camera position costs, or nothing if it will not do at all: on top of someone, or with no elbow room.
  const cost = (position: Position) => {
    const [x, y, z] = position
    if (
      figures.some((f) => {
        const minDist = Math.min(1.5, 0.6 + f.height * 0.5, Math.max(0.75, Math.hypot(first.position[0] - f.x, first.position[2] - f.z) - 0.05))
        return Math.hypot(x - f.x, z - f.z) <= minDist
      }) ||
      !roomAt(sight, x, y, z)
    )
      return undefined
    // Nor inside anyone else's body, below the top of their head: a view of Thalbern on the ground put the lens in the
    // Owlbear standing over him, and the picture was all feathers.
    if (cast.some((m) => present(m) && !own.has(m.id) && y < (m.y ?? 0) + m.height && Math.hypot(x - m.x, z - m.z) <= 0.35 + m.height * 0.15)) return undefined
    const lens = lensAt(position)
    return weigh(viewCost(sight, lens, all), extra.length ? viewCost(sight, lens, extra) : null) + crowding(x, y, z)
  }
  // The same of what is really drawn, when something can say.
  const truly = (position: Position) => {
    const lens = lensAt(position)
    const v = ask.truth?.(lens, all)
    if (!v) return undefined
    return weigh(v, extra.length ? (ask.truth?.(lens, extra) ?? null) : null) + crowding(position[0], position[1], position[2])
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
  type Candidate = { position: Position; moved: boolean; score: number; move: number; lift: number; swing: number }
  let views: Candidate[] = []
  // The least any view has cost so far. With nothing to say what is really drawn, only the best view is used, and one
  // whose move alone costs more than that cannot be it, so what it hides is not worked out.
  let least = Number.POSITIVE_INFINITY
  for (const pass of room ? [1, 0] : [0]) {
    const ceiling = room && pass ? room[4] - ROOM_PAD : max[1]
    for (const [scale, drawn] of SCALES)
      for (const [lift, raised] of LIFTS)
        for (const swing of SWINGS) {
          const a = (swing * Math.PI) / 180
          const raw: Position = [tx + (ox * Math.cos(a) + oz * Math.sin(a)) * scale, ty + oy + lift, tz + (oz * Math.cos(a) - ox * Math.sin(a)) * scale]
          const clamped = room && pass ? pullIntoRoom(target, raw, room) : { position: raw, pulled: 0 }
          const position = settle(raw[1], fit(clamped.position), ceiling)
          if (room && pass && !inRoom(position, room)) continue
          const move = drawn + raised + clamped.pulled * 0.4 + (Math.abs(swing) >= 135 ? 2.5 : Math.abs(swing) / 90)
          if (!ask.truth && move > least) continue
          const view = cost(position)
          if (view === undefined) continue
          least = Math.min(least, view + move)
          views.push({ position, moved: move > 0 || clamped.pulled > 0, score: view + move, move, lift, swing })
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
      const res = probe(v)
      if (res !== "next") {
        done = true
        break
      }
    }
    // When foliage or modelled trees still hide the subject across the first TRIES (the sight grid treats leaves as
    // see-through, so `views` is ordered purely by `move`), explore distinct (lift, swing) angles before giving up.
    if (!done && found && found.real >= FINE) {
      for (const v of views) {
        if (probes >= MAX_TRUTH_TRIES) break
        if (tested.has(v) || testedAngles.has(`${v.lift}:${v.swing}`)) continue
        const res = probe(v)
        if (res !== "next") break
      }
    }
    if (found) best = { ...found.cand, score: found.score }
  }
  return { shot: { ...first, position: best.position }, moved: best.moved, cost: best.score }
}
