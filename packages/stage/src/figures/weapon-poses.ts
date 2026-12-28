import { MathUtils, Quaternion, Vector3, type Object3D } from "three"
import type { Chain, Rig } from "./ik"
import type { Vec3 } from "../kit/geometry"
import { bothHands, twoHanded, WEAPONS, type WeaponId } from "./armory"
import { strokeOf } from "./weapon-parts"

export interface WeaponFrame {
  id: WeaponId
  clip: string
  time: number
  land: number
  duration: number
  weight: number
  shield: boolean
  // No clip of the figure's own moves its arms for this, so they are posed here.
  posed: boolean
  // How far they are still posed to hold it ready under a clip that does.
  rest: number
  // How much of the way from standing ready to walking with it a weapon for both hands has gone (`carryOf`).
  stride?: number
}

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const q = () => new Quaternion()
const at = (o: Object3D) => o.getWorldPosition(new Vector3())
const smooth = MathUtils.smoothstep

// Which way a weapon that is aimed is turned about its grip: a crossbow's groove up, a hand crossbow's bolt ahead.
function level(socket: Object3D, forward: Quaternion) {
  const model = socket.children.find(c => c.userData.level)
  if (!model) return
  model.updateWorldMatrix(true, false)
  const turned = model.getWorldQuaternion(q())
  const about = v(0, 1, 0).applyQuaternion(turned)
  const ahead = model.userData.level === "ahead"
  const from = v(0, 0, ahead ? -1 : 1).applyQuaternion(turned)
  const to = (ahead ? v(0, 0, 1).applyQuaternion(forward) : v(0, 1, 0)).projectOnPlane(about)
  if (to.lengthSq() < 1e-4) return
  model.rotation.y += Math.atan2(about.dot(from.clone().cross(to)), from.dot(to))
}

// The midpoint of the shoulders, or `from` one of them, which way the figure faces, and how long its arms are against a
// 1.8 m figure's.
function shoulders(rig: Rig, r: Chain, l: Chain, from?: Chain) {
  const forward = rig.root.getWorldQuaternion(q())
  const size = (r.length() + l.length()) / 1.15
  const local = (p: Vector3) => p.multiplyScalar(size).applyQuaternion(forward)
  return { center: from ? at(from.upper) : at(r.upper).lerp(at(l.upper), 0.5), forward, size, local }
}
type Shoulders = ReturnType<typeof shoulders>

// A hand taken to a place with what is seated in it turned to run along `direction`, both in the world. With no `roll`
// of its own the arm keeps the turn its sleeve has in the clip.
function take(arm: Chain, seat: Object3D, goal: Vector3, direction: Vector3, elbow: Vector3, mix: number, aimed = true, roll?: number) {
  const reach = (to: Vector3, tip?: Quaternion) => arm.reach(to, elbow, mix, tip, arm.range.fold, roll)
  reach(goal)
  if (!aimed) return
  // A second solve offsets the wrist by the measured distance from the wrist to the handle.
  for (let i = 0; i < 2; i++) {
    const current = v(0, 1, 0).applyQuaternion(seat.getWorldQuaternion(q()))
    const correction = q().setFromUnitVectors(current, direction)
    const wrist = goal.clone().sub(at(seat).sub(at(arm.end)).applyQuaternion(correction))
    reach(wrist, correction.multiply(arm.tip()))
  }
}

// Which way the right elbow lies.
const ELBOW: Vec3 = [-0.65, -0.5, -0.23]

// The weapon in the right hand, and the left on its haft `gap` metres along from it, when there is a `gap`.
function hold(r: Chain, l: Chain, socket: Object3D, support: Object3D, target: Vector3, direction: Vector3, body: Shoulders, mix: number, gap?: number, aimed = true, elbow = v(...ELBOW), roll?: number) {
  const { center, size, local } = body
  const reach = (arm: Chain, seat: Object3D, goal: Vector3, sign: number) =>
    take(arm, seat, goal, direction, center.clone().add(local(sign < 0 ? elbow.clone() : v(-ELBOW[0], ELBOW[1], ELBOW[2]))), mix, aimed, sign < 0 ? roll : undefined)
  reach(r, socket, target, -1)
  if (gap === undefined) return
  const shaft = () => v(0, 1, 0).applyQuaternion(socket.getWorldQuaternion(q()))
  const second = at(socket).addScaledVector(shaft(), gap * Math.min(size, 1))
  reach(l, support, second, 1)
  // At the limit of wrist rotation the fingertips can fall short. Leave the wrist
  // within its limits and correct the remaining error at the elbow.
  for (let i = 0; mix === 1 && i < 3; i++) {
    const delta = second.clone().sub(at(support))
    if (delta.lengthSq() < 0.000016) break
    l.reach(at(l.end).add(delta), center.clone().add(local(v(0.62, -0.48, -0.18))), 1, l.tip())
  }
  // A wide chest or short forearm can put the requested second grip out of
  // reach. Bring the whole weapon toward that palm, never stretch the arm.
  for (let i = 0; mix === 1 && i < 4; i++) {
    const miss = at(support).sub(second)
    if (miss.lengthSq() < 0.000064) break
    reach(r, socket, at(socket).addScaledVector(miss, 0.72), -1)
    second.copy(at(socket)).addScaledVector(shaft(), gap * Math.min(size, 1))
    reach(l, support, second, 1)
  }
}
const gapOf = (id: WeaponId) => (WEAPONS[id] === "heavy" ? -0.145 : WEAPONS[id] === "crossbow" ? 0.19 : 0.2)

// How far the left foot is ahead of the right, -1 to 1: where a stride is, read off the legs, so it follows any gait
// and any blend of them, and is nothing for someone stood still.
export function strideOf(rig: Rig) {
  const l = rig.limbs.get("legL"), r = rig.limbs.get("legR")
  if (!l || !r) return 0
  const ahead = at(l.end).sub(at(r.end)).dot(v(0, 0, 1).applyQuaternion(rig.root.getWorldQuaternion(q())))
  return MathUtils.clamp(ahead / (0.8 * l.length() || 1), -1, 1)
}

// How deeply the knees are bent, 0 standing to 1 crouched/sneaking, read off the legs so arm carriage lifts clear of
// bent knees and tucks the free hand naturally during a sneak without extra state from the mixer.
export function crouchOf(rig: Rig) {
  const l = rig.limbs.get("legL"), r = rig.limbs.get("legR")
  if (!l || !r) return 0
  const ext = (leg: Chain) => at(leg.upper).distanceTo(at(leg.end)) / Math.max(leg.length(), 1e-4)
  const ratio = 0.5 * (ext(l) + ext(r))
  return smooth(0.9 - ratio, 0.04, 0.18)
}

// Where a hand carries what is in it as its bearer walks, and which way that runs: low and clear of the legs. They are
// measured as poseWeapon's are for both hands, and from its own shoulder for one, so an arm goes with the chest as it
// turns in a run and its elbow is easy. Each was picked over a whole walk and run of the game's own figures, for how far the weapon keeps
// from thighs and trunk and how nearly a wrist can hold it so.
export const CARRIED = {
  // Down by the hip, a little back, the point low and out to the side.
  hand: { point: [-0.21, -0.45, -0.04], axis: [-0.45, -0.28, 0.85], elbow: [-0.5, -0.25, -0.6], roll: 30 },
  // A long haft in one hand, level along the way they go.
  trail: { point: [-0.21, -0.45, 0.02], axis: [-0.12, 0.12, 0.98], elbow: [-0.5, -0.25, -0.6], roll: 30 },
  // A handle in an upright fist, tipped ahead so its bolt points at the ground.
  aim: { point: [-0.19, -0.42, 0.06], axis: [-0.12, 0.9, 0.45], elbow: [-0.5, -0.25, -0.6], roll: 30 },
  // Both hands at the belt, the head out ahead of the right shoulder.
  heavy: { point: [-0.13, -0.3, 0.42], axis: [-0.55, 0.7, 0.46] },
  // Slantwise before the body, the near end out behind the right hip.
  haft: { point: [-0.26, -0.36, 0.33], axis: [0.73, 0.48, 0.54] },
  // As it is held ready.
  crossbow: { point: [-0.17, -0.33, 0.24], axis: [0.42, -0.12, 0.9] },
  // Tilted ahead, its lower end out behind the left leg.
  bow: { point: [0.21, -0.44, 0.08], axis: [-0.15, 0.65, 0.75], elbow: [0.5, -0.25, -0.6], roll: -30 },
} satisfies Record<string, { point: Vec3; axis: Vec3; elbow?: Vec3; roll?: number }>

// The wrist behind a shield, before the breastbone, and the hand left free beside a bow, easy by the hip.
export const SHIELD: { point: Vec3; elbow: Vec3; roll?: number } = { point: [-0.05, -0.25, 0.37], elbow: [0.46, -0.5, -0.23], roll: 0 }
export const FREE: { point: Vec3; elbow: Vec3; roll?: number } = { point: [-0.11, -0.5, 0.05], elbow: [-0.5, -0.25, -0.6], roll: 0 }
// While crouched/sneaking, keep the bow clear of the bent knee and angled outward away from the face,
// and tuck the free hand ready near the belt/ribs.
export const BOW_CROUCH: { point: Vec3; axis: Vec3; elbow: Vec3; roll: number } = {
  point: [0.25, -0.27, 0.2],
  axis: [0.22, 0.44, 0.87],
  elbow: [0.52, -0.22, -0.42],
  roll: -25,
}
export const FREE_CROUCH: { point: Vec3; elbow: Vec3; roll: number } = {
  point: [-0.17, -0.27, 0.21],
  elbow: [-0.48, -0.18, -0.44],
  roll: 0,
}

// A hand gives a little with the stride, the right one ahead with the left foot as an arm swings, and the point nods
// against it.
function carryOf(how: keyof typeof CARRIED, sway: number) {
  const { point, axis, elbow = ELBOW, roll }: { point: Vec3; axis: Vec3; elbow?: Vec3; roll?: number } = CARRIED[how]
  const give = how === "bow" ? -1 : how === "heavy" || how === "haft" || how === "crossbow" ? 0.4 : 1
  return {
    point: v(point[0], point[1] + 0.012 * Math.abs(sway * give), point[2] + 0.05 * sway * give),
    axis: v(...axis).normalize().add(v(0, -0.07 * sway * give, 0)).normalize(),
    elbow: v(...elbow),
    roll,
  }
}
function carriage(id: WeaponId, both: boolean): keyof typeof CARRIED {
  const family = WEAPONS[id]
  if (family === "heavy" || family === "crossbow" || family === "aim" || family === "bow") return family
  if (both) return "haft"
  return family === "thrust" || family === "staff" ? "trail" : "hand"
}

// Taken `weight` of the way from where the clip has the arms to where `solve` puts them, solved in full, so the easing
// is even and never leaves one hand off the haft at the end of it.
function eased(arms: Chain[], weight: number, solve: () => void) {
  const bones = arms.flatMap((a) => [a.upper, a.lower, a.end])
  const was = bones.map((b) => b.quaternion.clone())
  solve()
  if (weight >= 1) return
  for (const [i, b] of bones.entries()) b.quaternion.copy(was[i].slerp(b.quaternion, weight))
  for (const a of arms) a.helpers()
}

// A readied weapon carried through a stride. A clip of walking swings both arms as if they were empty.
export function poseCarry(rig: Rig, socket: Object3D, support: Object3D | undefined, id: WeaponId, weight: number, shield: boolean) {
  const r = rig.limbs.get("armR"), l = rig.limbs.get("armL")
  if (!r || !l || weight <= 0) return false
  const both = bothHands(id, shield) && !!support
  const crouch = crouchOf(rig)
  const { point, axis, elbow, roll } = carryOf(carriage(id, both), strideOf(rig))
  if (crouch > 0) {
    point.y += 0.15 * crouch
    point.z += 0.08 * crouch
  }
  eased(both ? [r, l] : [r], weight, () => {
    const body = shoulders(rig, r, l, both ? undefined : r)
    hold(r, l, socket, support ?? socket, body.center.clone().add(body.local(point)), axis.applyQuaternion(body.forward), body, 1, both ? gapOf(id) : undefined, WEAPONS[id] !== "sling", elbow, roll)
  })
  if (WEAPONS[id] === "crossbow" || WEAPONS[id] === "aim") level(socket, rig.root.getWorldQuaternion(q()))
  return both
}

// A shield kept across the body through a stride.
export function poseShield(rig: Rig, weight: number) {
  const r = rig.limbs.get("armR"), l = rig.limbs.get("armL")
  if (!r || !l || weight <= 0) return
  const sway = strideOf(rig)
  eased([l], weight, () => {
    const { center, local } = shoulders(rig, r, l, l)
    l.reach(center.clone().add(local(v(...SHIELD.point).add(v(0, 0.01 * Math.abs(sway), -0.03 * sway)))), center.clone().add(local(v(...SHIELD.elbow))), 1, undefined, l.range.fold, SHIELD.roll)
  })
}

// A bow carried through a stride: low in the left hand and tilted ahead, its lower end out behind the leg, and the right
// hand easy by the hip (or tucked higher and ready while crouched/sneaking so neither hand hangs down to the knees).
export function poseBow(rig: Rig, socket: Object3D, weight: number) {
  const r = rig.limbs.get("armR"), l = rig.limbs.get("armL")
  if (!r || !l || weight <= 0) return
  const sway = strideOf(rig)
  const crouch = crouchOf(rig)
  eased([l, r], weight, () => {
    const { center, forward, local } = shoulders(rig, r, l, l)
    const { point, axis, elbow, roll } = carryOf("bow", sway)
    let useRoll = roll
    if (crouch > 0) {
      point.lerp(v(...BOW_CROUCH.point).add(v(0, 0.008 * Math.abs(sway), -0.025 * sway)), crouch)
      axis.lerp(v(...BOW_CROUCH.axis).normalize(), crouch).normalize()
      elbow.lerp(v(...BOW_CROUCH.elbow), crouch)
      useRoll = MathUtils.lerp(roll ?? 0, BOW_CROUCH.roll, crouch)
    }
    take(l, socket, center.clone().add(local(point)), axis.applyQuaternion(forward), center.clone().add(local(elbow)), 1, true, useRoll)
    const free = at(r.upper)
    const freePt = v(...FREE.point).add(v(0, 0, 0.09 * sway))
    const freeElb = v(...FREE.elbow)
    if (crouch > 0) {
      freePt.lerp(v(...FREE_CROUCH.point).add(v(0, 0, 0.03 * sway)), crouch)
      freeElb.lerp(v(...FREE_CROUCH.elbow), crouch)
    }
    r.reach(free.clone().add(local(freePt)), free.add(local(freeElb)), 1, undefined, r.range.fold, FREE.roll)
  })
}

// Targets are relative to the shoulder midpoint. Move the wrist and forearm together so
// the grip stays in the palm, including on a dwarf or a halfling. Angles follow the haft.
export function poseWeapon(rig: Rig, socket: Object3D, support: Object3D | undefined, frame: WeaponFrame) {
  const { id, time, land, duration, weight, clip } = frame
  const r = rig.limbs.get("armR"), l = rig.limbs.get("armL")
  if (!r || !l || weight <= 0) return false
  const family = WEAPONS[id]
  const cast = clip === "Throw"
  const pole = family === "thrust" || family === "staff"
  const heavy = family === "heavy"
  const crossbow = family === "crossbow", aim = family === "aim", blow = family === "blow"
  const both = !cast && (bothHands(id, frame.shield) || (blow && land > 0))
  const swing = land > 0
  const { wind, follow, through } = strokeOf(frame)
  const { forward, size, local } = shoulders(rig, r, l)
  const idle = v(heavy ? -0.13 : -0.31, heavy ? -0.27 : -0.36, heavy ? 0.43 : 0.33)
  const axis = heavy ? v(-0.42, 0.8, 0.48) : pole ? v(0.73, 0.48, 0.54) : v(-0.24, 0.75, 0.65)
  if (pole) idle.set(-0.24, -0.32, 0.37)
  if (family === "stab" || family === "dart") axis.set(0.35, 0.4, 0.86)
  if (family === "flail" || family === "sling") idle.set(-0.41, -0.28, 0.35)
  if (family === "lash") {
    idle.set(-0.33, -0.33, 0.3)
    axis.set(-0.1, 0.12, 1)
  }
  let back = v(-0.4, 0.24, 0.13), strike = v(-0.12, -0.09, 0.55)
  let wound = v(-0.18, 0.64, -0.75), end = v(0.18, 0.12, 1)
  if (family === "lash") {
    back = v(-0.4, 0.22, -0.1)
    wound = v(-0.22, 0.7, -0.68)
    strike = v(-0.12, 0.04, 0.54)
    end = v(0.04, 0.04, 1)
  } else if (cast || family === "sling") {
    back = v(-0.41, 0.18, -0.19)
    strike = v(-0.2, 0.06, 0.53)
    wound = pole ? v(0.1, 0, 1) : v(-0.25, 0.77, -0.53)
    end = v(0, 0.08, 1)
  } else if (family === "thrust" || family === "stab") {
    back = both ? v(-0.12, -0.21, 0.305) : v(-0.31, -0.25, 0.24)
    strike = both ? v(-0.07, -0.17, 0.38) : v(-0.11, -0.17, 0.55)
    wound = v(0.95, 0.3, 0.38)
    end = v(0.11, -0.04, 1)
  } else if (heavy) {
    back = v(-0.18, 0.25, 0.28)
    wound = v(-0.48, 0.54, -0.61)
    strike = v(0.035, -0.135, 0.44)
  } else if (family === "staff") {
    back = v(-0.32, -0.04, 0.29)
    wound = v(0.92, 0.29, 0.07)
    end = v(0.34 + follow * 0.55, -0.1, 0.84 - follow * 0.45)
    strike = v(-0.06 + 0.1 * follow, -0.17, 0.365)
  } else if (family === "cut" || family === "hook") {
    back = v(-0.51, -0.07, 0.21)
    wound = v(-0.9, 0.46, 0.25)
    end = v(0.36 + follow * 0.55, -0.12, 1 - follow * 0.55)
    strike = v(0.04 + 0.1 * follow, -0.21, 0.46)
  }
  if (swing && rig.complete && !crossbow && !aim && !blow) {
    // Shift weight onto the front foot as the weapon comes through. Keep both feet planted.
    const shift = v(0.025 * (through - wind), -0.035 * wind - (heavy ? 0.084 : 0.045) * through, 0.09 * through - 0.04 * wind)
    rig.drag("hips", rig.position("hips").add(local(shift.multiplyScalar(weight))))
    rig.turn("chest", (wind * (pole ? 19 : 38) - through * 42) * weight, (through * 26 - wind * 10) * weight)
    rig.turn("head", (through - wind) * 24 * weight, -through * 13 * weight)
  }
  if (both && frame.stride) {
    const carried = carryOf(carriage(id, true), strideOf(rig))
    idle.lerp(carried.point, frame.stride)
    axis.lerp(carried.axis, frame.stride)
  }
  // Again, since a blow has shifted the body under them.
  const body = shoulders(rig, r, l)
  const center = body.center
  const point = idle.clone().lerp(back, wind).lerp(strike, through)
  if (family === "chop" || heavy || family === "flail") end.y -= (heavy ? 0.32 : 0.6) * follow
  const direction = axis.clone().lerp(wound, wind).lerp(end, through)
  if (crossbow || aim || blow) {
    // Raised, held on the mark, kicked back as it looses, and lowered.
    const up = swing ? smooth(time, 0, land * 0.6) * (1 - smooth(time, land + 0.3, duration)) : 0
    const kick = swing && !blow ? smooth(time, land, land + 0.05) * (1 - smooth(time, land + 0.05, land + 0.3)) : 0
    if (aim) {
      // A handle in an upright fist, the bow level over it.
      point.set(-0.27, -0.3, 0.31).lerp(v(-0.13, -0.015, 0.53 - 0.04 * kick), up)
      direction.set(-0.12, 0.95, 0.2).lerp(v(0, 1, -0.22 * kick), up)
    } else if (crossbow) {
      point.set(-0.17, -0.33, 0.24).lerp(v(-0.15, -0.045, 0.27 - 0.03 * kick), up)
      direction.set(0.42, -0.12, 0.9).lerp(v(0.05, 0.02 + 0.09 * kick, 1), up)
    } else {
      point.set(-0.28, -0.3, 0.33)
      direction.set(0.5, 0.5, 0.7).lerp(v(0.03, 0.05, 1), up)
    }
    direction.normalize()
    if (blow && up) {
      // The mouthpiece to the lips, the hand a pipe's end ahead of them.
      const lips = rig.position("head").add(local(v(0, 0.045, 0.115)))
      const seat = lips.addScaledVector(direction.clone().applyQuaternion(forward), 0.175).sub(center).applyQuaternion(forward.clone().invert()).divideScalar(size)
      point.lerp(seat, up)
    }
  }
  direction.normalize().applyQuaternion(forward)
  const target = center.clone().add(local(point))
  hold(r, l, socket, support ?? socket, target, direction, body, weight, both && support ? gapOf(id) : undefined, family !== "sling")
  if (frame.shield && !both && !twoHanded(id)) {
    l.reach(center.clone().add(local(v(0.29, -0.19, 0.43))), center.clone().add(local(v(0.62, -0.55, 0))), weight)
  }
  if (crossbow || aim) level(socket, forward)
  return both
}
