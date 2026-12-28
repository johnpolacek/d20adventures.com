import type { CastMember } from "./figures/standees"
import { bodiesHide, bodyCrosses, bodyGap, bodyPoints, aheadOf, headOf, lensRoom } from "./spec/body"
import { frameShot } from "./spec/resolve"
import type { StagingShot } from "./spec/staging"

// The director: what a moment of a turn means, shot as a film would shoot it. A crit is a low angle and a hard push, a
// death a crane up and away, a threat a slow push into a close-up, a quiet exchange over the shoulder, cutting back and
// forth. No GPU and no DOM, and deterministic: every player at a table sees the same takes.
//
// Two halves. `planTakes` reads a turn's moments in order and decides the grammar: which side of the action the camera
// keeps (the 180 degree rule), and a different framing when the same subject would get the same one twice. `compose`
// turns one plan into a shot on where everyone stands at the moment it is taken, since people walk between paragraphs.

export type Tone = "calm" | "tense" | "hushed" | "loud"
export type Outcome = "hit" | "crit" | "miss" | "fumble"
export type Fate = "revived" | "stable" | "dead"
export type Moment =
  // An encounter opens: the place, with the party in it.
  | { kind: "establish"; party: string[] }
  | { kind: "line"; speaker: string; listener?: string; tone: Tone }
  // The roll that decides an attack, before the blow lands. `ours`: the roller is one of the party, whose roll takes
  // the light when it takes the gold (a foe's does not: that is no joy to watch).
  | { kind: "windup"; actor: string; target?: string; outcome: Outcome; ours?: boolean }
  | { kind: "strike"; actor: string; target: string; outcome: Outcome; ranged?: boolean }
  | { kind: "spell"; actor: string; target?: string; point?: [number, number]; area?: boolean; outcome: Outcome }
  | { kind: "kill"; victim: string; killer?: string }
  // A hero dropped to the ground, dying.
  | { kind: "down"; victim: string }
  | { kind: "deathSave"; hero: string; success: boolean; fate?: Fate }
  | { kind: "check"; actor: string; success: boolean; natural: number; ours?: boolean }
  // A hand in a pocket: while the die falls, then the purse come free, or the hand caught.
  | { kind: "theft"; thief: string; mark: string; part: "try" | "lifted" | "caught" }
  | { kind: "heal"; actor: string; target?: string }
  // `speed` is how fast they walk on, in metres a second: a slow one is a prowl, shot for as long as it walks.
  | { kind: "entrance"; who: string; monster: boolean; from: readonly [number, number]; home: readonly [number, number]; speed?: number }
  | { kind: "exit"; who: string }
  // The story presents someone: who they are, before they do anything.
  | { kind: "introduction"; who: string }
  | { kind: "action"; actor: string; target?: string }

// How a glide eases: `glide` evenly in and out, `snap` fast off the mark and settling (a whip toward a blow), `drift`
// slow and long (an establishing move).
export type Ease = "glide" | "snap" | "drift"
// A move the camera keeps making once it has arrived, over `seconds`, easing out: `push` is the share of the way to
// what it looks at it closes (negative pulls back), `rise` metres it cranes up (or down), `roll` degrees of dutch tilt.
// `delay` holds it that long first, such as for someone to fall before the crane rises off them.
export interface CameraMove {
  push?: number
  rise?: number
  roll?: number
  seconds: number
  delay?: number
}
// A jolt: `shake` and `punch` (a kick of the lens) 0..1, as the next blow lands on someone, or `now`. `slow` is how
// many seconds the figures and effects then play slowed for, as a Critical Hit's blow does.
export interface Impact {
  shake: number
  punch?: number
  on: "land" | "now"
  delay?: number
  slow?: number
}
// The light a roll takes with the gold: the place dims and one warm light finds `on`, with motes rising about them.
// It comes `delay` seconds into the take, as the die lands on the roll's card, and lasts `seconds` or until the next
// take, whichever is sooner.
export interface Limelight {
  on: string
  delay: number
  seconds: number
}
// A roll's die lands 1.25 s after its paragraph opens at the full pace, and sooner at the quick one, where the
// verdict is in by then (roll-result.tsx).
const DIE_LANDS = 1.25
const lit = (on: string): Limelight => ({ on, delay: DIE_LANDS, seconds: 2.4 })
export interface Take {
  shot: StagingShot
  follow: string[]
  cut: boolean
  // Of a glide, in milliseconds.
  duration: number
  ease: Ease
  move?: CameraMove
  impact?: Impact
  light?: Limelight
  // What the take is, for the dev page and the stats.
  label: string
  // The camera holds its ground while those in the shot walk, rather than follow them: a prowl grows in the frame.
  planted?: boolean
  // A close-up of someone speaking: the place behind them blurs well away, on every tier but mobile (stage.ts, aimFocus).
  portrait?: boolean
}
export interface Plan {
  moment: Moment
  // Which side of the line between two people the camera keeps, or of one person's face: 1 or -1.
  side: 1 | -1
  // Another framing of the same idea, when the last take was the same one on the same subject.
  variant: number
  // True when a spoken line switches to a different speaker than the previous moment, so a close-up cuts cleanly
  // instead of drifting off the previous speaker during the new line.
  cut?: boolean
}

// ── Planning ──

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0
  return h
}

// The cast members a moment is about, in the order its framing reads them.
export function subjectsOf(m: Moment): string[] {
  switch (m.kind) {
    case "establish":
      return m.party
    case "line":
      return m.listener ? [m.speaker, m.listener] : [m.speaker]
    case "windup":
    case "spell":
    case "action":
      return m.target ? [m.actor, m.target] : [m.actor]
    case "theft":
      return [m.thief, m.mark]
    case "strike":
      return [m.actor, m.target]
    case "kill":
      return [m.victim]
    case "down":
      return [m.victim]
    case "deathSave":
      return [m.hero]
    case "check":
      return [m.actor]
    case "heal":
      return [m.target ?? m.actor]
    case "entrance":
    case "exit":
    case "introduction":
      return [m.who]
  }
}
const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)

// A turn's moments in order, planned as one sequence. `seed` is the same for everyone at the table, such as the turn.
export function planTakes(moments: readonly (Moment | null)[], seed: string): (Plan | null)[] {
  const sides = new Map<string, 1 | -1>()
  let last: { key: string; variant: number } | null = null
  let lastSubject: string | undefined
  return moments.map((m, i) => {
    if (!m) return null
    const ids = subjectsOf(m)
    // Two people keep the side the camera first took of them for the rest of the turn, so a cut back and forth never
    // flips who is on the left. One person alone gets a side of their own, the same for the turn.
    const key = ids.length >= 2 ? pairKey(ids[0], ids[1]) : (ids[0] ?? "")
    let side = sides.get(key)
    if (!side) {
      side = hash(`${seed}:${key}`) & 1 ? 1 : -1
      sides.set(key, side)
    }
    const framing = `${m.kind}:${ids.join(",")}`
    const variant = last?.key === framing ? last.variant + 1 : hash(`${seed}:${i}`) % 2
    const cut = m.kind === "line" && lastSubject !== undefined && lastSubject !== m.speaker ? true : undefined
    last = { key: framing, variant }
    if (ids[0]) lastSubject = ids[0]
    return cut ? { moment: m, side, variant, cut } : { moment: m, side, variant }
  })
}

// ── Composing ──

export interface ComposeContext {
  // Everyone on stage, where they stand now.
  cast: readonly CastMember[]
  // Whether a camera can stand at a point behind someone, looking past them: nothing solid in the way. Without it,
  // anywhere will do.
  clear?: (from: CastMember, at: { x: number; z: number }) => boolean
  // Whether a lens sees a figure of a height at each spot, nothing solid in the way and room for the camera. Without it,
  // any view will do.
  sees?: (lens: { position: [number, number, number]; target: [number, number, number]; fov: number }, height: number, spots: { x: number; z: number }[]) => boolean
}

const DEG = Math.PI / 180
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const fovFor = (half: number, far: number, max = 70) => clamp((2 * Math.atan(half / Math.max(0.5, far))) / DEG, 18, max)
// Someone much taller than a person, to be looked up at: a beast, an ogre, a drake.
const big = (c: Pick<CastMember, "height" | "voice">) => c.height >= 2.3 || c.voice !== undefined

type Subject = Extract<StagingShot, { subject: string }>
// A long figure is looked at some of the way to its head, not over its feet.
const ahead = (c: Pick<CastMember, "height" | "body" | "back">, share: number) => (c.body ? { ahead: aheadOf(c, share) } : {})
// Where to look for someone from the side: the neck of a long figure, or where a person stands.
function aimOf(c: CastMember): { x: number; z: number } {
  const neck = bodyPoints(c)?.[1]
  return neck ? { x: neck[0], z: neck[2] } : c
}
// Whether a camera stands clear of every long figure's body, and none of them hides any of these people from it.
function clearOfBodies(at: [number, number, number], people: readonly CastMember[], cast: readonly CastMember[]) {
  const long = cast.filter((m) => m.body)
  if (!long.length) return true
  if (long.some((m) => bodyGap(m, at) < lensRoom(m))) return false
  return bodiesHide(long, at, people.map((m) => ({ id: m.id, seen: { ...m, points: bodyPoints(m) } }))) < 0.2
}
// The size of shot on one person, scaled by how tall they are. `side` swings it off their face, `low` and `high` put
// the lens below their eyes or above their head.
function on(c: CastMember, size: "extreme" | "close" | "medium" | "wide", side: number, angle = 22, lens?: number): Subject {
  const h = c.height
  const head = headOf(c)
  // A close shot sized for a person shows only the crown of a beast's head. A big one is framed from the shoulders up
  // instead, from a little below, so its face and eyes fill the frame.
  if (big(c) && (size === "extreme" || size === "close")) {
    const look = c.body ? head.up : h * 0.74
    const distance = clamp(h * (size === "extreme" ? 1.15 : 1.45), 2.6, 9)
    return { subject: c.id, distance, angle: side * angle, height: c.body ? head.up * 0.85 : h * 0.6, lookHeight: look, ...ahead(c, 1), fov: fovFor(h * (size === "extreme" ? 0.24 : 0.32), distance) }
  }
  if (size === "extreme") return { subject: c.id, distance: clamp(h * 0.62, 0.9, 3), angle: side * angle * 0.7, height: h * 0.9, lookHeight: h * 0.9, fov: lens ?? 28 }
  if (size === "close") return { subject: c.id, distance: clamp(h * 0.95, 1.3, 4), angle: side * angle, height: h * 0.88, lookHeight: h * 0.86, fov: lens ?? 32 }
  if (size === "medium") return { subject: c.id, distance: clamp(h * 2.1, 2.6, 7), angle: side * angle, height: h * 0.95, lookHeight: h * 0.66, ...ahead(c, 0.6), fov: lens ?? 40 }
  return { subject: c.id, distance: clamp(h * 3.6 + 2, 5, 16), angle: side * angle, height: h * 1.25, lookHeight: h * 0.5, ...ahead(c, 0.3), fov: lens ?? 48 }
}
// A speaker's view, framed for a person. Someone much taller stands farther off and is looked at higher up, so the
// whole of them is in the frame: framed as a person, the owlbear's head went off the top.
export function speakerShot(c: Pick<CastMember, "id" | "height" | "voice" | "body" | "back">, shot: Omit<Subject, "subject">): Subject {
  if (!big(c)) return { subject: c.id, ...shot }
  const h = c.height
  return { ...shot, subject: c.id, distance: clamp(h * 2.2, shot.distance, 12), height: h * 0.55, lookHeight: h * 0.6, ...ahead(c, 0.6), fov: Math.max(shot.fov, 45) }
}
// From below, looking up: a hero's moment, or a monster's size.
const low = (c: CastMember, side: number, near = 1.6): Subject => ({
  subject: c.id,
  // Room for a long neck and the head at the end of it.
  distance: clamp(c.height * near * (c.body ? 1.4 : 1), 1.8, 9),
  angle: side * 28,
  height: clamp(c.height * 0.22, 0.35, 1.2),
  lookHeight: c.height * 0.78,
  ...ahead(c, 0.8),
  fov: big(c) ? 52 : 44,
})
// From above, looking down on them: someone fallen, failing, or lying in the dirt.
const high = (c: CastMember, side: number): Subject => ({
  subject: c.id,
  distance: clamp(c.height * 0.9 + 0.9, 1.8, 5),
  angle: side * 35,
  height: c.height + 2,
  lookHeight: 0.35,
  ...ahead(c, 0.5),
  fov: 42,
})

// Whether anyone but `skip` stands across the line from a camera at `at` to `to`: between the two, and within their
// own width and a little of it.
function inTheWay(at: { x: number; z: number }, to: { x: number; z: number }, skip: string[], cast: readonly CastMember[]) {
  const lx = to.x - at.x
  const lz = to.z - at.z
  const len = Math.hypot(lx, lz)
  if (len < 0.01) return false
  return cast.some((c) => {
    if (skip.includes(c.id)) return false
    if (c.body) return bodyCrosses(c, [at.x, 1.4, at.z], [to.x, 1.2, to.z], 0.3)
    const t = ((c.x - at.x) * lx + (c.z - at.z) * lz) / (len * len)
    if (t <= 0.05 || t >= 0.95) return false
    const off = Math.abs((c.x - at.x) * lz - (c.z - at.z) * lx) / len
    return off < 0.35 + c.height * 0.12
  })
}
// Over `from`'s shoulder toward `to`, framed on `to`'s upper body. Null when something solid stands behind `from`, or
// `from` is too tall to see past.
function overShoulder(from: CastMember, to: CastMember, side: number, ctx: ComposeContext, tight = true): StagingShot | null {
  const aim = aimOf(to)
  const d = Math.hypot(aim.x - from.x, aim.z - from.z)
  if (d < 0.4 || d > 16 || from.height > 2.2) return null
  const dx = (aim.x - from.x) / d
  const dz = (aim.z - from.z) / d
  const back = tight ? 1.25 : 2.2
  const off = tight ? 0.55 : 0.85
  const at = { x: from.x - dx * back - dz * off * side, z: from.z - dz * back + dx * off * side }
  if (ctx.clear && !ctx.clear(from, at)) return null
  // Someone else standing across the look fills the frame instead: Silas a step in front of Reinhard.
  if (inTheWay(at, aim, [from.id, to.id], ctx.cast)) return null
  const fy = from.y ?? 0
  const ty = to.y ?? 0
  const far = d + back
  // Close enough that `to` fills the frame from the chest up; a big one is framed whole.
  const half = big(to) ? to.height * 0.62 : tight ? to.height * 0.42 : to.height * 0.7
  const look = big(to) ? to.height * 0.6 : to.height * 0.82
  const shot: { position: [number, number, number]; target: [number, number, number]; fov: number } = {
    position: [at.x, fy + from.height * 1.02, at.z],
    target: [aim.x, ty + look, aim.z],
    fov: fovFor(half, far),
  }
  if (!clearOfBodies(shot.position, [to], ctx.cast)) return null
  if (ctx.sees && !ctx.sees(shot, to.height, [to])) return null
  return shot
}
// Low behind the thief's shoulder, on the purse at their mark's hip, with both of them in the picture. Either side, then
// farther back, takes the first spot that sees it. Null where none does.
function purse(thief: CastMember, mark: CastMember, side: number, ctx: ComposeContext): StagingShot | null {
  const d = apart(thief, mark)
  if (d < 0.3 || d > 4) return null
  const dx = (mark.x - thief.x) / d
  const dz = (mark.z - thief.z) / d
  const hip = (mark.y ?? 0) + mark.height * 0.56
  for (const [back, off] of [[1, 1.1], [0.5, 1.7], [1.7, 1.2]])
    for (const s of [side, -side]) {
      const at = { x: thief.x - dx * back - dz * off * s, z: thief.z - dz * back + dx * off * s }
      if (ctx.clear && !ctx.clear(thief, at)) continue
      if (inTheWay(at, mark, [thief.id, mark.id], ctx.cast)) continue
      const target: [number, number, number] = [thief.x + dx * d * 0.7, hip, thief.z + dz * d * 0.7]
      const far = Math.hypot(target[0] - at.x, target[2] - at.z)
      const shot = { position: [at.x, (thief.y ?? 0) + Math.min(1.5, thief.height * 0.9 + 0.25), at.z] as [number, number, number], target, fov: fovFor(mark.height * 0.42, far, 56) }
      if (ctx.sees && !ctx.sees(shot, mark.height, [mark])) continue
      return shot
    }
  return null
}
// The thief's face at their own eye level, from beside the two of them and a little to their mark's side, so the hand that
// has them comes in from the edge. Null where neither side sees it.
function seized(thief: CastMember, mark: CastMember, side: number, ctx: ComposeContext): StagingShot | null {
  const d = apart(thief, mark)
  if (d < 0.3 || d > 4) return null
  const dx = (mark.x - thief.x) / d
  const dz = (mark.z - thief.z) / d
  const back = thief.height * 0.9 + 0.55
  for (const s of [side, -side]) {
    const at = { x: thief.x + dx * 0.55 - dz * back * s, z: thief.z + dz * 0.55 + dx * back * s }
    if (ctx.clear && !ctx.clear(thief, at)) continue
    if (inTheWay(at, thief, [thief.id, mark.id], ctx.cast)) continue
    const y = thief.y ?? 0
    const shot = {
      position: [at.x, y + thief.height * 0.95, at.z] as [number, number, number],
      target: [thief.x + dx * Math.min(0.25, d / 3), y + thief.height * 0.82, thief.z + dz * Math.min(0.25, d / 3)] as [number, number, number],
      fov: fovFor(thief.height * 0.42, back, 50),
    }
    if (ctx.sees && !ctx.sees(shot, thief.height, [thief])) continue
    return shot
  }
  return null
}
// Side on to two people, both in the picture: the line between them runs across the frame.
// Indoors the wide spot can be through a wall: the other side, then nearer with a wider lens, takes the first spot
// with nothing solid between it and either of them.
function profile(a: CastMember, b: CastMember, side: number, ctx?: ComposeContext, spell = false): StagingShot {
  if (a.body || b.body) return besideBeast(a, b, side, ctx, spell)
  const d = Math.hypot(b.x - a.x, b.z - a.z)
  const mx = (a.x + b.x) / 2
  const mz = (a.z + b.z) / 2
  const my = ((a.y ?? 0) + (b.y ?? 0)) / 2
  const dx = d > 0.01 ? (b.x - a.x) / d : 1
  const dz = d > 0.01 ? (b.z - a.z) / d : 0
  const tall = Math.max(a.height, b.height)
  // No farther off than a set's camera can usually stand: a lens that has to be wider is wider.
  const off = Math.min(7.5, Math.max(3.2, d * 0.85 + 2.2 + tall * 0.4))
  // A spell needs room for the circle at the feet and the seal above the head.
  const half = Math.max((d / 2 + 1 + tall * 0.2) / 1.6, spell ? tall / 2 + 0.68 : 0)
  const shot = (s: number, o: number): { position: [number, number, number]; target: [number, number, number]; fov: number } => ({
    position: [mx - dz * o * s, my + (spell ? 1.75 : 1.45), mz + dx * o * s],
    target: [mx, my + Math.min(1.2, tall * 0.55) + (spell ? 0.35 : 0), mz],
    fov: fovFor(half, o, spell ? 88 : 70),
  })
  const clear = ctx?.clear
  const sees = ctx?.sees
  if (!clear && !sees) return shot(side, off)
  const tries = [off, off * 0.7, off * 0.5, Math.min(off, 1.8)].flatMap((o) => [[side, o], [-side, o]] as const)
  for (const [s, o] of tries) {
    const cand = shot(s, o)
    const at = { x: cand.position[0], z: cand.position[2] }
    if (clear && !(clear(a, at) && clear(b, at))) continue
    if (sees && !sees(cand, tall, [a, b])) continue
    return cand
  }
  // In a tight cabin clearView pulls the lens inside. Start with the near lens
  // so the move still fits the spell and both figures.
  return shot(side, spell ? Math.min(off, 1.8) : off)
}

// The same of a long figure and whoever it is fighting: its head and shoulders and them, from whichever side its body
// does not hide them. Straight across the two first, then swung round, then farther back.
function besideBeast(a: CastMember, b: CastMember, side: number, ctx?: ComposeContext, spell = false): StagingShot {
  const from = aimOf(a)
  const to = aimOf(b)
  const d = Math.hypot(to.x - from.x, to.z - from.z)
  const across = d > 0.3 ? Math.atan2(to.x - from.x, to.z - from.z) : a.ry
  const tall = Math.max(a.height, b.height)
  const y = ((a.y ?? 0) + (b.y ?? 0)) / 2
  const half = Math.max((d / 2 + 1.4) / 1.6, tall * 0.62) + (spell ? 0.3 : 0)
  const off = clamp(half * 2.4, 5, 9)
  const target: [number, number, number] = [(from.x + to.x) / 2, y + tall * 0.45, (from.z + to.z) / 2]
  const tries = [1, 1.35, 0.8].flatMap((k) =>
    [90, 65, 115, 40, 140, 20, 160].flatMap((deg) =>
      [side, -side].map((s) => {
        const r = across + deg * s * DEG
        return { position: [target[0] + Math.sin(r) * off * k, y + 1.7, target[2] + Math.cos(r) * off * k] as [number, number, number], target, fov: fovFor(half, off * k, 60) }
      })
    )
  )
  const open = tries.filter((lens) => clearOfBodies(lens.position, [a, b], ctx?.cast ?? [a, b]))
  // Anyone else so near the lens would take the picture from the two it is on.
  const near = (lens: (typeof tries)[number]) => (ctx?.cast ?? []).some((c) => c.id !== a.id && c.id !== b.id && Math.hypot(c.x - lens.position[0], c.z - lens.position[2]) < off * 0.6)
  open.sort((p, q) => Number(near(p)) - Number(near(q)))
  return open.find((lens) => !ctx?.sees || ctx.sees(lens, Math.min(a.height, b.height), [from, to])) ?? open[0] ?? tries[0]
}

// How far apart two people are, to the neck of a long one.
const apart = (a: CastMember, b: CastMember) => Math.hypot(aimOf(b).x - aimOf(a).x, aimOf(b).z - aimOf(a).z)
// Two people, one acting on the other: over the actor's shoulder, or past the one acted on at the actor coming at
// them (the way to see a monster's blow), or side on. Each in turn, as the set allows; the variant swaps the first two.
function twoShot(actor: CastMember, target: CastMember, side: number, variant: number, ctx: ComposeContext, tight: boolean): StagingShot {
  const forward = () => overShoulder(actor, target, side, ctx, tight)
  const reverse = () => overShoulder(target, actor, -side, ctx, false)
  const [first, second] = variant % 2 === 0 ? [forward, reverse] : [reverse, forward]
  return first() ?? second() ?? (apart(actor, target) < 7 ? profile(actor, target, side, ctx) : (on(target, "medium", side) as StagingShot))
}

// An entrance walked for at least this many seconds is a prowl, shot as one long move.
const PROWL_SECONDS = 6

export function compose(plan: Plan, ctx: ComposeContext): Take | null {
  const byId = new Map(ctx.cast.map((c) => [c.id, c]))
  const get = (id: string | undefined) => (id ? byId.get(id) : undefined)
  const { moment: m, side: s, variant: v } = plan
  const take = (shot: StagingShot, label: string, more: Partial<Take> = {}): Take => ({ shot, follow: [], cut: false, duration: 1800, ease: "glide", label, ...more })
  switch (m.kind) {
    case "establish": {
      const party = m.party.filter((id) => byId.has(id))
      if (!party.length) return null
      // A party split across the set, as in the Shipment (Lyra aboard, Poppen and Thalbern hidden on the bank), has no
      // behind to stand at: the view from behind them all lands in the reeds. The scene's own opening view stands.
      const spread = Math.max(...party.flatMap((a) => party.map((b) => apart(byId.get(a)!, byId.get(b)!))))
      if (spread > 8) return null
      // Behind the party and above, looking past them at where they face, circling slowly round for as long as it holds.
      // Indoors that spot is often through a wall or up in the beams: seven metres back from a table in the Dragonbone
      // Inn is out in the street. Then the other side, then nearer and lower with a wider lens, takes the first spot
      // that sees the whole party, as a side-on two shot does (profile). Where none does, as with the party's backs to the
      // inn's stairs, there is no behind to stand at either, and the scene's own opening view stands.
      const wide = (side: number, k: number): StagingShot => ({
        subjects: party,
        offset: [side * 2.4 * k, 3.4 * k, -6.5 * k],
        target: [0, 1.2, 5 * k],
        relative: "facing",
        fov: k === 1 ? 52 : Math.min(70, (2 * Math.atan(Math.tan(26 * DEG) / k)) / DEG),
        orbit: side * -2.2,
        sweep: 45,
      })
      const sees = ctx.sees
      const people = party.map((id) => byId.get(id)!)
      const seen = (shot: StagingShot) => {
        if (!sees) return true
        const { position, target, fov } = frameShot(shot, ctx.cast as CastMember[])
        return people.every((c) => sees({ position, target, fov }, c.height, [{ x: c.x, z: c.z }]))
      }
      const tries = sees ? [1, 0.75, 0.55, 0.4].flatMap((k) => [wide(s, k), wide(-s, k)]) : [wide(s, 1)]
      const found = tries.find(seen)
      if (!found) return null
      return take(found, "establishing", {
        duration: 4800,
        ease: "glide",
        move: { push: 0.1, rise: -0.4, seconds: 9 },
      })
    }
    case "line": {
      const speaker = get(m.speaker)
      if (!speaker) return null
      const listener = get(m.listener)
      if (m.tone === "hushed")
        return take(on(speaker, "extreme", s), "hushed close-up", {
          portrait: true,
          ...(plan.cut ? { cut: true } : {}),
          duration: 2400,
          ease: "drift",
          move: { push: 0.2, seconds: 8 },
        })
      if (m.tone === "loud")
        return take(big(speaker) ? low(speaker, s, 1.3) : on(speaker, "close", s, 18, 36), "shout", {
          portrait: true,
          cut: true,
          move: { push: 0.08, seconds: 1.2 },
          impact: { shake: 0.35, punch: 0.25, on: "now", delay: 0.15 },
        })
      if (m.tone === "tense")
        // A slow push into a close-up, from a touch below the eyes, and a tilt that grows as the line goes on.
        return take({ ...on(speaker, "close", s, 16), height: speaker.height * 0.78 }, "tense close-up", {
          portrait: true,
          ...(plan.cut ? { cut: true } : {}),
          duration: 2600,
          ease: "drift",
          move: { push: 0.28, roll: s * 3.5, seconds: 7 },
        })
      // A quiet exchange: over the listener's shoulder onto the speaker, cutting to the reverse as the other answers.
      const reverse = listener && overShoulder(listener, speaker, s * (listener.id < speaker.id ? 1 : -1), ctx)
      if (reverse) return take(reverse, "over the shoulder", { duration: 1400, move: { push: 0.04, seconds: 6 } })
      return take(on(speaker, v % 2 ? "close" : "medium", s), "speaker", { portrait: v % 2 === 1, duration: 1600, move: { push: 0.05, seconds: 6 } })
    }
    case "windup": {
      const actor = get(m.actor)
      if (!actor) return null
      // A crit or a fumble is decided on the die: the camera already knows.
      if (m.outcome === "crit") return take(low(actor, s, 1.3), "crit windup", { cut: true, move: { push: 0.32, roll: s * 5, seconds: 2.6 }, ...(m.ours ? { light: lit(actor.id) } : {}) })
      if (m.outcome === "fumble") return take(high(actor, s), "fumble windup", { duration: 1400, move: { push: -0.08, roll: -s * 4, seconds: 4 } })
      const target = get(m.target)
      const ots = target && overShoulder(actor, target, s, ctx, false)
      if (ots && v % 2 === 0) return take(ots, "windup over the shoulder", { duration: 1300, move: { push: 0.06, seconds: 3 } })
      return take(on(actor, "medium", s), "windup", { duration: 1300, move: { push: 0.07, seconds: 3 } })
    }
    case "strike": {
      const actor = get(m.actor)
      const target = get(m.target)
      if (!actor || !target) return null
      const follow = [actor.id, target.id]
      if (m.outcome === "crit") {
        // Cut in tight on the one struck, from low, and take the blow with them.
        // Not followed: following asks the view to keep the attacker in it too, which swings it off the face.
        return take(big(target) ? low(target, -s, 1.1) : on(target, "close", -s, 30, 36), "critical hit", {
          cut: true,
          move: { push: 0.3, roll: -s * 6, seconds: 1.8 },
          // The blow hangs for a beat as it lands.
          impact: { shake: 1, punch: 0.8, on: "land", slow: 0.7 },
        })
      }
      if (m.outcome === "miss" || m.outcome === "fumble")
        // Side on, so the dodge reads across the frame, when they stand close enough to share it.
        return take(apart(actor, target) < 7 ? profile(actor, target, s, ctx) : twoShot(actor, target, s, 1, ctx, false), m.outcome === "fumble" ? "fumble" : "miss", {
          duration: 1100,
          ease: "snap",
          follow,
          move: { push: -0.05, roll: m.outcome === "fumble" ? s * 4 : 0, seconds: 3 },
        })
      const shot = twoShot(actor, target, s, v, ctx, !m.ranged)
      return take(shot, "strike", { duration: 900, ease: "snap", follow, move: { push: 0.06, seconds: 2 }, impact: { shake: 0.5, punch: 0.3, on: "land" } })
    }
    case "spell": {
      const actor = get(m.actor)
      if (!actor) return null
      const target = get(m.target)
      const hard = m.outcome === "crit"
      if (m.point) {
        // A mark has no cast id to follow or pathfind from. Check both ends of the shot.
        const [x, z] = m.point
        const dx = x - actor.x
        const dz = z - actor.z
        const d = Math.hypot(dx, dz)
        const mx = actor.x + dx / 2
        const mz = actor.z + dz / 2
        const bearing = Math.atan2(dz, dx)
        const distance = Math.max(1.8, d * 0.7 + 0.78)
        const angles = [0, 0.42, -0.42, 0.86, -0.86].flatMap((a) => [s, -s].map((side) => bearing + a + side * Math.PI / 2))
        const shots = [distance, distance * 1.3, distance * 0.8].flatMap((r) => angles.map((a) => ({
          position: [mx + r * Math.cos(a), (actor.y ?? 0) + 1.85, mz + r * Math.sin(a)] as [number, number, number],
          target: [mx, (actor.y ?? 0) + actor.height * 0.51, mz] as [number, number, number],
          fov: fovFor(Math.max(1.23, d * 0.36 + 0.7), r),
        })))
        let fallback: (typeof shots)[number] | undefined
        const shot = shots.find((lens) => {
          const at = { x: lens.position[0], z: lens.position[2] }
          if (inTheWay(at, actor, [actor.id], ctx.cast) || inTheWay(at, { x, z }, [actor.id], ctx.cast)) return false
          if (!ctx.sees) return !ctx.clear || ctx.clear(actor, at)
          if (!ctx.sees(lens, actor.height, [actor])) return false
          // A solid prop can itself hide the lower part of the mark.
          fallback ??= lens
          return ctx.sees(lens, actor.height, [{ x, z }])
        })
        return take(shot ?? fallback ?? shots[0], "spell at a place", { duration: 950, move: { push: 0.04, seconds: 3 } })
      }
      if (m.area || !target)
        // From low and wide on the caster, circling as the power gathers.
        return take({ ...low(actor, s, 2.4), orbit: s * 6, sweep: 26 }, "spell", {
          duration: 1500,
          move: { push: 0.1, rise: 0.3, seconds: 5 },
          impact: { shake: hard ? 0.8 : 0.45, punch: hard ? 0.5 : 0.2, on: "land" },
        })
      return take(apart(actor, target) < 7 ? profile(actor, target, s, ctx, true) : twoShot(actor, target, s, v, ctx, false), "spell across", {
        duration: 1000,
        ease: "snap",
        follow: [actor.id, target.id],
        move: { push: 0.05, seconds: 3 },
        impact: m.outcome === "miss" ? undefined : { shake: hard ? 0.9 : 0.4, punch: hard ? 0.6 : 0.2, on: "land" },
      })
    }
    case "kill": {
      const victim = get(m.victim)
      if (!victim) return null
      // Eye to eye with them as the blow lands, then the camera lifts away as they fall, and holds.
      return take(on(victim, "medium", s, 30), "death", {
        cut: true,
        move: { push: -0.15, rise: 2.2, seconds: 8, delay: 1.3 },
        impact: { shake: 0.7, punch: 0.4, on: "land" },
      })
    }
    case "down": {
      const victim = get(m.victim)
      if (!victim) return null
      return take(high(victim, s), "down", { duration: 1600, move: { push: 0.12, roll: s * 4, seconds: 6, delay: 1.2 }, impact: { shake: 0.5, punch: 0.3, on: "land" } })
    }
    case "deathSave": {
      const hero = get(m.hero)
      if (!hero) return null
      if (m.fate === "dead") return take(high(hero, s), "death save lost", { duration: 2200, ease: "drift", move: { push: -0.4, rise: 3.5, seconds: 9, delay: 1 } })
      // A 20 on the die: up at 1 Hit Point, and the light is theirs.
      if (m.fate === "revived") return take(low(hero, s, 1.4), "back from the brink", { cut: true, move: { push: 0.15, seconds: 3 }, impact: { shake: 0.3, punch: 0.35, on: "now", delay: DIE_LANDS }, light: lit(hero.id) })
      // Straight down on them, turning slowly, closing in: the dice decide.
      return take({ ...high(hero, s), height: hero.height + 2.6, distance: 1.4, orbit: s * 7, sweep: 40 }, "death save", {
        duration: 2000,
        ease: "drift",
        move: { push: m.success ? 0.06 : 0.14, seconds: 6 },
      })
    }
    case "check": {
      const actor = get(m.actor)
      if (!actor) return null
      // A 20 that succeeds takes the gold on its card (roll-view.ts `isGolden`), and the camera's jolt comes with it as
      // the die lands. One of the party's takes the light too. A 20 that still fails is a check failed.
      if (m.natural === 20 && m.success)
        return take(low(actor, s), "natural 20", { cut: true, move: { push: 0.14, seconds: 3 }, impact: { shake: 0.2, punch: 0.35, on: "now", delay: DIE_LANDS }, ...(m.ours ? { light: lit(actor.id) } : {}) })
      if (m.natural === 1) return take(high(actor, s), "natural 1", { duration: 1400, move: { push: -0.1, roll: s * 4, seconds: 4 } })
      return take(on(actor, v % 2 ? "close" : "medium", s), m.success ? "check" : "check failed", { duration: 1500, move: { push: m.success ? 0.07 : -0.05, seconds: 4 } })
    }
    case "theft": {
      const thief = get(m.thief)
      const mark = get(m.mark)
      if (!thief || !mark) return null
      if (m.part === "try") {
        // Close on the hand and the purse, creeping in, for as long as the die falls. It never says how the die lands.
        return take(purse(thief, mark, s, ctx) ?? profile(thief, mark, s, ctx), "hand in a pocket", { duration: 1300, move: { push: 0.16, seconds: 5 } })
      }
      // Caught: a hard cut to the thief's face, with the hand of the one robbed out for them. Few figures can look angry,
      // so the shot is on the one who has something to be sorry for.
      if (m.part === "caught") return take(seized(thief, mark, s, ctx) ?? on(thief, "medium", s), "caught", { cut: true, move: { push: 0.1, seconds: 1.4 }, impact: { shake: 0.15, punch: 0.3, on: "now", delay: 0.1 } })
      // Away with it: the thief in front with the purse, and their mark behind, none the wiser.
      return take(profile(thief, mark, s, ctx), "purse lifted", { duration: 1500, ease: "drift", move: { push: 0.08, seconds: 5 } })
    }
    case "heal": {
      const who = get(m.target) ?? get(m.actor)
      if (!who) return null
      return take(on(who, "medium", s, 26), "heal", { duration: 2000, ease: "drift", move: { push: 0.06, rise: 0.35, seconds: 6 } })
    }
    case "entrance": {
      const who = get(m.who)
      const [fx, fz] = m.from
      const [hx, hz] = m.home
      const d = Math.hypot(hx - fx, hz - fz) || 1
      // How long they walk on for. A beast that takes its time is a prowl.
      const walk = m.speed ? d / m.speed : 0
      if (m.monster && who && walk >= PROWL_SECONDS) {
        // Low on the ground just past where it will stop, looking back up the way it comes. The camera holds its ground
        // and only drifts in, so the beast walks out of the dark and grows step by step until it looms over the lens.
        // No tilt and no jolt: the weight is the pace. The line it walks is turned a little either way until a trunk
        // stands neither in the way nor where the camera would be.
        const ux = (hx - fx) / d
        const uz = (hz - fz) / d
        const back = 2 + who.height * 1.4
        const target: [number, number, number] = [hx, who.height * 0.52, hz]
        const seconds = Math.min(24, walk + 2)
        const at = (deg: number): [number, number, number] => {
          const r = deg * s * DEG
          return [hx + (ux * Math.cos(r) - uz * Math.sin(r)) * back, 0.4, hz + (ux * Math.sin(r) + uz * Math.cos(r)) * back]
        }
        const spots = [
          { x: hx, z: hz },
          { x: fx, z: fz },
        ]
        const turns = [0, 8, -8, 16, -16, 24, -24, 32, -32]
        const position = at(turns.find((t) => !ctx.sees || ctx.sees({ position: at(t), target, fov: 40 }, who.height, spots)) ?? 0)
        return take({ position, target, fov: 40, orbit: s, sweep: 14 }, "monster prowls in", {
          cut: true,
          ease: "drift",
          planted: true,
          move: { push: 0.2, rise: 0, seconds },
        })
      }
      if (m.monster && who) {
        // From low, on the ground where they will stop, looking back the way they come: they fill the frame on arrival.
        const k = (2.4 + who.height * 0.8) / d
        return take({ position: [hx + (hx - fx) * k, 0.45, hz + (hz - fz) * k], target: [(fx + hx * 2) / 3, who.height * 0.7, (fz + hz * 2) / 3], fov: 56 }, "monster entrance", {
          cut: true,
          move: { push: 0.12, roll: s * 3, seconds: 6 },
          impact: { shake: 0.4, punch: 0.15, on: "now", delay: 2.4 },
        })
      }
      // Facing the way they come: from beyond their place, looking back at where they enter.
      const k = 3.6 / d
      return take({ position: [hx + (hx - fx) * k, 1.75, hz + (hz - fz) * k], target: [(fx + hx) / 2, 1.3, (fz + hz) / 2], fov: 50 }, "entrance", {
        duration: 1800,
        move: { push: 0.06, seconds: 6 },
      })
    }
    case "exit": {
      const who = get(m.who)
      if (!who) return null
      return take(on(who, "wide", s, 40), "exit", { duration: 1400, follow: [who.id], move: { push: -0.12, seconds: 5 } })
    }
    case "introduction": {
      const who = get(m.who)
      if (!who) return null
      // Cut to them from the waist up, off to one side, then circle round toward their face and close in as the words
      // are read. Someone they are face to face with would fill the picture, so then it stops short of their face or
      // circles the other way: the first view with nobody nearer the lens in it, from where it opens to where it ends,
      // else the first that sees them.
      const portrait = (side: number, k: number, angle: number, end: number): Subject => ({
        ...on(who, "medium", side, angle),
        ...(big(who) ? {} : { distance: clamp(who.height * 1.55, 1.7, 3.4) * k, height: who.height * 0.84, lookHeight: who.height * 0.74 }),
        orbit: (side * (end - angle)) / 6,
        sweep: Math.abs(end - angle),
      })
      const lensOf = (shot: StagingShot) => {
        const { position, target, fov } = frameShot(shot, ctx.cast as CastMember[])
        return { position, target, fov }
      }
      const seen = (shot: Subject) => {
        const lens = lensOf(shot)
        if (inTheWay({ x: lens.position[0], z: lens.position[2] }, who, [who.id], ctx.cast)) return false
        return !ctx.sees || ctx.sees(lens, who.height, [who])
      }
      const push = 0.26
      const alone = (shot: Subject) =>
        [shot, { ...shot, angle: shot.angle + Math.sign(shot.orbit ?? 0) * (shot.sweep ?? 0), distance: shot.distance * (1 - push) }].every((view) => {
          const { position, fov } = lensOf(view)
          const [dx, dz] = [who.x - position[0], who.z - position[2]]
          const far = Math.hypot(dx, dz)
          // Half the picture's width at one metre, on a screen 1.6 times as wide as it is high, and half a person more.
          const wide = Math.tan((fov * DEG) / 2) * 1.6
          return !ctx.cast.some((c) => {
            if (c.id === who.id) return false
            const [ox, oz] = [c.x - position[0], c.z - position[2]]
            const depth = (ox * dx + oz * dz) / far
            return depth > 0 && depth < far && Math.abs(ox * dz - oz * dx) / far < depth * wide + 0.35
          })
        })
      const tries = [1, 0.8, 0.65].flatMap((k) => [[36, 4], [62, 36], [36, 62]].flatMap(([from, to]) => [portrait(s, k, from, to), portrait(-s, k, from, to)]))
      const open = tries.filter(seen)
      return take(open.find(alone) ?? open[0] ?? tries[0], "introduction", { cut: true, move: { push, seconds: 7 } })
    }
    case "action": {
      const actor = get(m.actor)
      if (!actor) return null
      const target = get(m.target)
      if (target) {
        return take(twoShot(actor, target, s, v, ctx, false), "two-shot", { duration: 1600, follow: [actor.id, target.id], move: { push: 0.05, seconds: 5 } })
      }
      return take(on(actor, v % 2 ? "close" : "medium", s), "on them", { duration: 1600, move: { push: 0.05, seconds: 5 } })
    }
  }
}

// How a glide eases, 0..1 to 0..1.
export function eased(ease: Ease, t: number) {
  if (ease === "snap") return 1 - (1 - t) ** 4
  if (ease === "drift") return t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2
  return t * t * (3 - 2 * t)
}
