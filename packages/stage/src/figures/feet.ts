import { MathUtils, type Object3D, Quaternion, Vector3 } from "three"
import type { Floor } from "../surface"
import { FootLock } from "./foot-lock"
import type { Chain, Rig } from "./ik"

const up = new Vector3(0, 1, 0)

// Turns a bone by a turn of the world.
export const spin = (bone: Object3D, by: Quaternion) => {
  const now = bone.getWorldQuaternion(new Quaternion()).premultiply(by)
  bone.quaternion.copy(bone.parent!.getWorldQuaternion(new Quaternion()).invert().multiply(now)).normalize()
}

// How straight a leg may be drawn to hold a foot, as a share of its length. A knee drawn all the way straight snaps as
// the foot is let go.
const STRAIGHT = 0.985
// The most a heel comes up to hold the ball of the foot behind someone, over what the clip lifts it.
const HEEL = 35 * MathUtils.DEG2RAD

// The share of a move along the ground that a leg has the length for. A clip that draws it straighter keeps that.
function within(from: Vector3, far: number, x: number, z: number) {
  const a = x * x + z * z
  const b = from.x * x + from.z * z
  const c = from.lengthSq() - far * far
  return a > 0 ? MathUtils.clamp((-b + Math.sqrt(Math.max(0, b * b - a * c))) / a, 0, 1) : 1
}

// Moves an ankle a little way, its foot turned by `tip`. The knee stays in the plane the clip bends it in, so it moves
// as smoothly as the ankle does. `Chain.reach` tries the knee round in steps of 15 degrees, and a leg near one of its
// limits snapped from one to the next.
export function shift(leg: Chain, move: Vector3, tip: Quaternion) {
  const at = (bone: Object3D) => bone.getWorldPosition(new Vector3())
  const [hip, knee, ankle] = [at(leg.upper), at(leg.lower), at(leg.end)]
  const foot = leg.end.getWorldQuaternion(new Quaternion()).premultiply(tip)
  const [thigh, shin] = [knee.clone().sub(hip), ankle.clone().sub(knee)]
  const [a, b] = [thigh.length(), shin.length()]
  const axis = thigh.clone().cross(shin)
  const to = ankle.clone().sub(hip).add(move)
  // A straight leg has no plane to bend in, and is only swung.
  if (axis.length() > 1e-3 * a * b) {
    const reach = Math.min(to.length(), a + b)
    const fold = Math.acos(MathUtils.clamp((reach * reach - a * a - b * b) / (2 * a * b), -1, 1))
    spin(leg.lower, new Quaternion().setFromAxisAngle(axis.normalize(), fold - thigh.angleTo(shin)))
  }
  spin(leg.upper, new Quaternion().setFromUnitVectors(at(leg.end).sub(hip).normalize(), to.normalize()))
  leg.end.quaternion.copy(leg.end.parent!.getWorldQuaternion(new Quaternion()).invert().multiply(foot)).normalize()
}

// Probe at each ankle, preserving the clip's lift during the swing. Only the
// displayed pose changes. Never feed the previous IK result into the mixer.
//
// A walker's planted foot is also held to the spot it came down on (foot-lock.ts).
export function fitFeet(rig: Rig, floor: Pick<Floor, "stand">) {
  const left = rig.limbs.get("legL"), right = rig.limbs.get("legR")
  if (!left || !right) return
  const feet = [left, right].map((leg: Chain, i) => {
    const toes = rig.bones.get((i ? "Right" : "Left") + "ToeBase")
    return {
      leg, toes, ankle: new Vector3(), normal: new Vector3(), knee: new Vector3(), offset: 0,
      // What holds the foot to its spot, and how it moves the ankle and turns the foot to do it.
      lock: new FootLock(), move: new Vector3(), tip: new Quaternion(),
      bones: [leg.upper, leg.lower, leg.end, ...(toes ? [toes] : [])].map(bone => ({ bone, saved: new Quaternion() })),
    }
  })
  let applied = false
  let lastY: number | undefined
  let pelvis = 0
  const hip = new Vector3()
  const ball = new Vector3()
  const across = new Vector3()

  // How a held foot is moved and tipped. Where the leg is too short to leave the foot flat behind them, the heel comes up
  // about the ball, as it does in life. Past that the foot is let slip.
  const hold = ({ leg, toes, lock, ankle, move, tip }: (typeof feet)[number]) => {
    move.set(0, 0, 0)
    tip.identity()
    if (!lock.x && !lock.z) return
    const from = ankle.clone().sub(leg.upper.getWorldPosition(hip))
    const far = Math.max(leg.length() * STRAIGHT, from.length())
    const fits = () => Math.hypot(from.x + move.x + lock.x, from.y + move.y, from.z + move.z + lock.z) <= far
    if (toes && !fits()) {
      const heel = ankle.clone().sub(toes.getWorldPosition(ball))
      across.set(1, 0, 0).transformDirection(rig.root.matrixWorld)
      let [least, most] = [0, HEEL]
      const raise = (angle: number) => {
        tip.setFromAxisAngle(across, angle)
        move.copy(heel).applyQuaternion(tip).sub(heel)
      }
      raise(most)
      if (fits())
        for (let i = 0; i < 12; i++) {
          raise((least + most) / 2)
          if (fits()) most = (least + most) / 2
          else least = (least + most) / 2
        }
    }
    lock.short(within(from.add(move), far, lock.x, lock.z))
    move.x += lock.x
    move.z += lock.z
  }
  return {
    before() {
      if (!applied) return
      rig.root.position.y -= pelvis
      for (const f of feet) for (const { bone, saved } of f.bones) bone.quaternion.copy(saved)
      applied = false
    },
    // `low` is how far they crouch, 0 standing to 1. Someone standing sinks a share of the way to a lower tread. Bent
    // legs reach it by straightening, so whoever crouches keeps the height the crouch has and sinks only past their reach.
    // `tread` is how low the clips now playing take the ball of each foot, in the figure's own frame, for someone
    // walking. Without it no foot is held.
    update(y: number, dt: number, enabled: boolean, low = 0, tread?: readonly [number, number]) {
      if (!enabled) {
        for (const f of feet) f.lock.reset()
        pelvis = 0
        lastY = undefined
        return
      }
      // Ease the body across tread boundaries. The soles take the full step.
      if (lastY !== undefined && Math.abs(lastY - y) < 0.27) pelvis += lastY - y
      lastY = y
      let lowest = 0
      let short = 0
      const scale = tread ? rig.root.getWorldScale(hip).y : 1
      for (const [i, f] of feet.entries()) {
        f.leg.end.getWorldPosition(f.ankle)
        if (tread) {
          ;(f.toes ?? f.leg.end).getWorldPosition(ball)
          const { x, z } = ball
          rig.root.worldToLocal(ball)
          f.lock.step({ x, z, height: (ball.y - tread[i]) * scale, ahead: ball.z * scale }, dt, (rig.height * scale) / 1.8)
        } else f.lock.release(dt)
        hold(f)
        // The ground is felt where the foot will be.
        f.ankle.add(f.move)
        const hit = floor.stand(f.ankle.x, f.ankle.z, y)
        f.offset = hit ? hit.y - y : 0
        f.normal.copy(hit?.normal ?? up)
        lowest = Math.min(lowest, f.offset)
        if (low <= 0) continue
        f.leg.upper.getWorldPosition(hip)
        const across = Math.hypot(hip.x - f.ankle.x, hip.z - f.ankle.z)
        const reach = Math.sqrt(Math.max(0, f.leg.length() ** 2 - across ** 2))
        short = Math.max(short, hip.y - (f.ankle.y + f.offset) - reach)
      }
      const sink = MathUtils.lerp(lowest * 0.65, Math.max(lowest, -short), MathUtils.clamp(low, 0, 1))
      pelvis = MathUtils.damp(pelvis, sink, 20, dt)
      if (Math.abs(pelvis) < 0.001) pelvis = 0
      if (!pelvis && feet.every(f => !f.lock.x && !f.lock.z && Math.abs(f.offset) < 0.002 && f.normal.y > 0.999)) return
      rig.root.position.y += pelvis
      for (const { leg, toes, lock, move, tip: tipped, ankle, knee, bones, offset, normal } of feet) {
        for (const { bone, saved } of bones) saved.copy(bone.quaternion)
        if (lock.x || lock.z) {
          const flat = toes?.getWorldQuaternion(new Quaternion())
          shift(leg, move, tipped)
          // The toes stay as they lay while the heel comes up.
          if (toes && flat && tipped.w < 1) toes.quaternion.copy(toes.parent!.getWorldQuaternion(new Quaternion()).invert().multiply(flat)).normalize()
        }
        if (Math.abs(offset - pelvis) < 0.002 && normal.y > 0.999) continue
        leg.lower.getWorldPosition(knee)
        // A leading foot clears the upper step, a trailing foot may still
        // be airborne over the lower tread.
        const contact = 1 - MathUtils.smoothstep(ankle.y - y, 0.14, 0.32)
        ankle.y += offset
        const tip = leg.tip().premultiply(new Quaternion().setFromUnitVectors(up, normal))
        leg.reach(ankle, knee, offset > pelvis ? 1 : contact, tip)
      }
      applied = true
    },
  }
}
