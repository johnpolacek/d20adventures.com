import { Object3D, Quaternion, Vector3 } from "three"
import { DEG, V, type Vec3 } from "../kit/geometry"
import { DRAW, shooting } from "./clips"
import { type Rig, type Side } from "./ik"

// A clip supplies timing, the figure supplies lengths. Offsets are in metres for a
// 1.8 m figure, relative to the head joint, mirrored for a right-handed bow.
export interface ShotTargets {
  anchor: Vec3
  extension: number
  bowPole: Vec3
  drawPole: Vec3
  maxFold: number
  travel: number
  restCant: number
  bowRoll: number
  drawRoll: number
  lift: number
  follow: Vec3
  fingerYaw: number
}
export const SHOT: ShotTargets = {
  anchor: [-0.13, -0.027, 0.055],
  extension: 0.975,
  bowPole: [1, -0.55, 0],
  drawPole: [-1, -0.45, -0.85],
  maxFold: 130,
  travel: 0.29,
  restCant: 16,
  bowRoll: -25,
  drawRoll: -36,
  lift: 8,
  follow: [-0.07, -0.035, -0.065],
  fingerYaw: 28,
}

export function shotPhase(time: number, release?: number) {
  if (release === undefined) {
    const { raise, draw, after } = shooting(time)
    return { raise, after, draw: time < DRAW[2] ? draw : 1 }
  }
  const smooth = (lo: number, hi: number) => {
    const t = Math.max(0, Math.min(1, (time - lo) / (hi - lo)))
    return t * t * (3 - 2 * t)
  }
  return { raise: smooth(0.12, 0.63), draw: smooth(0.47, release - 0.38), after: smooth(release, release + 0.14) }
}

export function poseShot(rig: Rig, side: Side, phase: ReturnType<typeof shotPhase>, weight: number, pull?: Vector3, overrides?: Partial<ShotTargets>) {
  const bow = rig.limbs.get("arm" + side)
  const draw = rig.limbs.get(side === "L" ? "armR" : "armL")
  const head = rig.torso.get("head")
  if (!head || !bow || !draw || weight <= 0) return false
  const spec = { ...SHOT, ...overrides }
  const facing = rig.root.getWorldQuaternion(new Quaternion())
  const scale = (rig.height * rig.root.getWorldScale(V()).y) / 1.8
  const offset = ([x, y, z]: Vec3) =>
    V(x * bow.side, y, z)
      .multiplyScalar(scale)
      .applyQuaternion(facing)
  const at = (bone: Object3D) => bone.getWorldPosition(V())
  const anchor = at(head).add(offset(spec.anchor))
  const forward = offset([0, 0, 1]).normalize()
  const mix = phase.raise * weight
  const contact = pull?.clone().sub(at(draw.end)).applyQuaternion(draw.tip().invert())
  bow.lift(spec.lift, mix)
  draw.lift(spec.lift, mix)
  const start = at(bow.upper)
  // Allow for the grip sitting inside the palm and the arrow above the grip.
  const target = anchor.clone().add(offset([0.05, -0.05, 0]))
  const gap = target.clone().sub(start)
  const along = gap.dot(forward)
  const span = bow.length() * spec.extension
  target.addScaledVector(forward, Math.sqrt(Math.max(0, span * span - gap.lengthSq() + along * along)) - along)
  const palm = facing.clone().multiply(new Quaternion().setFromAxisAngle(V(1, 0, 0), -90 * DEG))
  bow.reach(target, start.add(offset(spec.bowPole)), mix, palm, bow.range.fold, spec.bowRoll)
  // Keep the low end clear of the leg while the hand is still down.
  if (phase.raise < 1) {
    const turns = bow.read()
    turns[2].multiply(new Quaternion().setFromAxisAngle(V(0, -1, 0), spec.restCant * DEG * bow.side * (1 - phase.raise) * weight))
    bow.write(turns)
  }
  // Place the contact point, not the wrist. The hook varies with each hand's proportions.
  const fingers = facing
    .clone()
    .multiply(new Quaternion().setFromAxisAngle(V(0, 1, 0), bow.side * phase.draw * spec.fingerYaw * DEG))
    .multiply(new Quaternion().setFromAxisAngle(V(1, 0, 0), -94 * DEG))
  const hook = contact ? contact.applyQuaternion(fingers) : offset([0, 0, 0.075])
  const wrist = anchor
    .clone()
    .sub(hook)
    .addScaledVector(forward, spec.travel * scale * (1 - phase.draw))
  wrist.addScaledVector(offset(spec.follow), phase.after)
  draw.reach(wrist, at(draw.upper).add(offset(spec.drawPole)), mix, fingers, spec.maxFold, spec.drawRoll)
  return true
}
