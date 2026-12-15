import * as THREE from "three"
import { DEG, V, type Vec3 } from "../kit/geometry"

// How far a body's joints go. A figure posed by dragging stays inside these, so no limb folds the wrong way: an
// elbow or a knee bends one way only, an arm or a leg swings back only so far, and a wrist or an ankle stops where
// a body's would. They are a supple adult's ranges, a little generous, in degrees.
// A limb is three bones: one from its root joint (shoulder, hip), one from its middle joint (elbow, knee), and its
// end (hand, foot). Each bone's turn is read in the space of the bone it hangs from, where a limb at rest hangs
// straight down -y. The ranges are the left side's; the right side is the left mirrored. A limb's roll is measured
// from how it hangs when swung straight there from the middle of its reach (`hang`).

export interface Limb {
  // The middle of where the root joint can point the limb, and how far from there it swings.
  axis: Vec3
  cone: number
  raise?: number
  minFold?: number
  // How far across the body's middle the limb may point, where that is tighter than the cone.
  across?: number
  // How far the limb turns about its own length, inward and outward. A bent limb shows it as the way its lower half
  // points: a forearm swung in to the belly or out to the side.
  roll: [number, number]
  // The side the middle joint bends toward at no roll: an elbow forward (1), a knee back (-1).
  bends: 1 | -1
  // How far the middle joint folds.
  fold: number
  // The end joint: how far it turns about the upright of the bone it hangs from, bends forward and back, and tips to
  // a side. A hand's turn is the forearm's twist, palm back to palm forward; a foot's is toes in to toes out.
  end: { turn: [number, number]; bend: [number, number]; tip: number }
}
export const RANGE: Record<"arm" | "leg", Limb> = {
  arm: {
    axis: [0.5, -0.15, 0.85],
    cone: 125,
    raise: 105,
    minFold: 10,
    across: 50,
    roll: [-110, 80],
    bends: 1,
    fold: 150,
    end: { turn: [-60, 180], bend: [-70, 80], tip: 30 },
  },
  leg: { axis: [0.2, -0.67, 0.74], cone: 80, roll: [-40, 70], bends: -1, fold: 150, end: { turn: [-45, 45], bend: [-30, 90], tip: 25 } },
}

const DOWN = V(0, -1, 0)
const _f = new THREE.Quaternion()
const _t = new THREE.Quaternion()
const _e = new THREE.Euler()

const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI))
// An angle brought inside a range, to whichever end is nearer round the circle.
function inside(a: number, [low, high]: [number, number]) {
  const lo = low * DEG
  const hi = high * DEG
  const mid = (lo + hi) / 2
  const off = wrap(a - mid)
  return mid + THREE.MathUtils.clamp(off, lo - mid, hi - mid)
}
// A vector, or a turn, as its mirror image in the body's middle: the right side read as the left.
const flip = (v: THREE.Vector3) => v.setX(-v.x)
const flipTurn = (q: THREE.Quaternion) => q.set(q.x, -q.y, -q.z, q.w)

// A limb's root bone hung along `dir`, in the left side's space, with no roll: swung there from the middle of its
// reach, the short way. Swung from where it hangs at rest it would spin as it passed straight overhead, where an arm
// often is; swung from here it spins only at the far side of the body, where no limb goes.
function hung(limb: Limb, dir: THREE.Vector3, out: THREE.Quaternion) {
  const axis = V(...limb.axis).normalize()
  return out.setFromUnitVectors(axis, dir).multiply(_t.setFromUnitVectors(DOWN, axis))
}
// The same for either side: the turn that points a limb's root bone along `dir` with no roll.
export function hang(limb: Limb, side: 1 | -1, dir: THREE.Vector3) {
  const d = dir.clone().normalize()
  const q = hung(limb, side < 0 ? flip(d) : d, new THREE.Quaternion())
  return side < 0 ? flipTurn(q) : q
}

// Where a limb's root joint may point it: `dir`, in the left side's space, brought inside the limb's reach. A limb
// led out of reach keeps its heading and is raised or lowered to the nearest height it can hold there, so a foot led
// up behind takes the thigh as far back as a hip goes, not round to some other side.
function within(limb: Limb, dir: THREE.Vector3) {
  const d = dir.clone().normalize()
  const axis = V(...limb.axis).normalize()
  const reach = (p: THREE.Vector3) =>
    (!limb.raise || p.angleTo(DOWN) <= limb.raise * DEG) &&
    p.angleTo(axis) <= limb.cone * DEG + 1e-7 &&
    (limb.across === undefined || -p.x <= Math.sin(limb.across * DEG) + 1e-7)
  if (reach(d)) return d
  // A limb led nearly straight up has little heading of its own, and takes the way the middle of its reach heads: a
  // foot led up over the head lifts the leg in front, where a leg lifts.
  const flat = Math.hypot(d.x, d.z)
  const own = THREE.MathUtils.smoothstep(flat, 0.2, 0.55)
  const heading = V(d.x, 0, d.z)
    .multiplyScalar(own / (flat || 1))
    .addScaledVector(V(axis.x, 0, axis.z).normalize(), 1 - own)
    .normalize()
  const raised = (t: number) => DOWN.clone().multiplyScalar(Math.cos(t)).addScaledVector(heading, Math.sin(t))
  const from = d.angleTo(DOWN)
  for (let step = DEG; step <= Math.PI; step += DEG)
    for (const way of [-1, 1]) {
      const t = from + way * step
      if (t < 0 || t > Math.PI || !reach(raised(t))) continue
      // The edge of its reach lies within this last step: halved until it is found.
      let inside = t
      let outside = t - way * DEG
      for (let i = 0; i < 16; i++) {
        const mid = (inside + outside) / 2
        if (reach(raised(mid))) inside = mid
        else outside = mid
      }
      return raised(inside)
    }
  return DOWN.clone()
}

// How far outside a body's range a limb would be, in radians: 0 when a body could hold it. `upper` and `lower` are
// the ways its first two bones would run, in the space the root joint turns in, the upper with no roll of its own.
export function strain(limb: Limb, side: 1 | -1, upper: THREE.Vector3, lower: THREE.Vector3) {
  const d = upper.clone().normalize()
  const l = lower.clone().normalize()
  if (side < 0) {
    flip(d)
    flip(l)
  }
  let over = d.angleTo(within(limb, d))
  l.applyQuaternion(hung(limb, d, _f).invert())
  const fold = Math.acos(THREE.MathUtils.clamp(-l.y, -1, 1))
  over += Math.max(0, fold - limb.fold * DEG, (limb.minFold ?? 0) * DEG - fold)
  const roll = Math.atan2(l.x * limb.bends, l.z * limb.bends)
  // The less a limb is bent, the less it matters which way, and barely bent it does not matter at all.
  return over + (fold > 4 * DEG ? Math.abs(wrap(roll - inside(roll, limb.roll))) * Math.min(1, fold / (20 * DEG)) : 0)
}

// Brings a limb's three joints back inside a body's range, in place. Each is the bone's own turn, in the space of
// the bone it hangs from. Joints already in range are left exactly as they are.
export function contain(limb: Limb, side: 1 | -1, upper: THREE.Quaternion, lower: THREE.Quaternion, end: THREE.Quaternion) {
  if (side < 0) for (const q of [upper, lower, end]) flipTurn(q)

  // The root joint: where it points the limb, and how far the limb is rolled about its own length.
  const d = DOWN.clone().applyQuaternion(upper)
  const twist = hung(limb, d, _f).invert().multiply(upper)
  const rolled = wrap(2 * Math.atan2(twist.y, twist.w))
  const to = within(limb, d)
  const range = limb.roll
  const roll = inside(rolled, range)

  // The middle joint, read with the limb's roll: how far it folds, and which way round the limb it folds to.
  const l = DOWN.clone()
    .applyQuaternion(lower)
    .applyAxisAngle(V(0, 1, 0), rolled)
  const folded = Math.acos(THREE.MathUtils.clamp(-l.y, -1, 1))
  const turned = Math.atan2(l.x * limb.bends, l.z * limb.bends)
  // A limb barely bent points no way round, so its bend is left where it is.
  const turn = folded > 4 * DEG || limb.minFold ? inside(turned, range) : turned
  // A joint bent the wrong way keeps only as much of its fold as lies the way it can bend: bent a little too far
  // round it swings back, and bent right over backward it straightens.
  const fold = THREE.MathUtils.clamp(folded * Math.max(0, Math.cos(wrap(turned - turn))), (limb.minFold ?? 0) * DEG, limb.fold * DEG)

  const moved = to.angleTo(d) > 1e-6 || Math.abs(wrap(roll - rolled)) > 1e-6
  if (moved) hung(limb, to, upper).multiply(_f.setFromAxisAngle(V(0, 1, 0), roll))
  if (moved || Math.abs(fold - folded) > 1e-6 || Math.abs(wrap(turn - turned)) > 1e-6) {
    const way = V(Math.sin(fold) * Math.sin(turn) * limb.bends, -Math.cos(fold), Math.sin(fold) * Math.cos(turn) * limb.bends)
    lower.setFromUnitVectors(DOWN, way.applyAxisAngle(V(0, 1, 0), -roll))
  }

  // The end joint.
  _e.setFromQuaternion(end, "YXZ")
  const x = THREE.MathUtils.clamp(_e.x, limb.end.bend[0] * DEG, limb.end.bend[1] * DEG)
  const y = inside(_e.y, limb.end.turn)
  const z = THREE.MathUtils.clamp(_e.z, -limb.end.tip * DEG, limb.end.tip * DEG)
  if (Math.abs(x - _e.x) > 1e-6 || Math.abs(wrap(y - _e.y)) > 1e-6 || Math.abs(z - _e.z) > 1e-6) end.setFromEuler(_e.set(x, y, z, "YXZ"))

  if (side < 0) for (const q of [upper, lower, end]) flipTurn(q)
}

// A hand turned so its fingers point along `dir`, in the forearm's space, from how it is turned now. A wrist bends
// far forward and back and little to a side, so fingers led off to a side turn the forearm over to follow, as little
// as gets them there.
export function pointHand(limb: Limb, side: 1 | -1, dir: THREE.Vector3, now: THREE.Quaternion) {
  const u = dir.clone().normalize()
  const q = now.clone()
  if (side < 0) {
    flip(u)
    flipTurn(q)
  }
  const { turn, bend, tip } = limb.end
  const from = _e.setFromQuaternion(q, "YXZ").y
  const across = Math.hypot(u.x, u.z)
  const round = Math.atan2(u.x, u.z)
  // The turns worth trying: as it is, bent straight forward or straight back, and tipped as far as a wrist tips.
  const turns = [from, round, round - Math.PI]
  if (across > Math.sin(tip * DEG))
    for (const s of [1, -1]) {
      const off = Math.asin((s * Math.sin(tip * DEG)) / across)
      turns.push(round - off, round - Math.PI + off)
    }
  let best = q
  let least = Infinity
  for (const t of turns) {
    const y = inside(from + wrap(t - from), turn)
    // The fingers' line with that turn taken off, then the bend and the tip that reach it.
    const x1 = u.x * Math.cos(y) - u.z * Math.sin(y)
    const z1 = u.x * Math.sin(y) + u.z * Math.cos(y)
    const z = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(x1, -1, 1)), -tip * DEG, tip * DEG)
    const x = THREE.MathUtils.clamp(Math.atan2(-z1, -u.y), bend[0] * DEG, bend[1] * DEG)
    const made = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, "YXZ"))
    const miss = DOWN.clone().applyQuaternion(made).angleTo(u) + 0.03 * Math.abs(y - from)
    if (miss < least) {
      least = miss
      best = made
    }
  }
  return side < 0 ? flipTurn(best) : best
}

// A foot turned so its toes point along `dir`, in the shin's space, keeping how it is tipped to a side now. `drop` is
// how far below the foot's own line its toes lie, in radians.
export function pointFoot(limb: Limb, side: 1 | -1, dir: THREE.Vector3, now: THREE.Quaternion, drop = 0) {
  const u = dir.clone().normalize()
  const q = now.clone()
  if (side < 0) {
    flip(u)
    flipTurn(q)
  }
  const { turn, bend, tip } = limb.end
  const z = THREE.MathUtils.clamp(_e.setFromQuaternion(q, "YXZ").z, -tip * DEG, tip * DEG)
  const x = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(-u.y, -1, 1)) - drop, bend[0] * DEG, bend[1] * DEG)
  const y = inside(Math.atan2(u.x, u.z), turn)
  q.setFromEuler(_e.set(x, y, z, "YXZ"))
  return side < 0 ? flipTurn(q) : q
}
