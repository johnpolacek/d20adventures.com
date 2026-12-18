import { MathUtils, Quaternion, Vector3, type Object3D } from "three"
import type { Rig } from "./ik"
import { WEAPONS, type WeaponId } from "./armory"

export interface WeaponFrame {
  id: WeaponId
  clip: string
  time: number
  land: number
  duration: number
  weight: number
  shield: boolean
  keyed: boolean
}

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const q = () => new Quaternion()
const at = (o: Object3D) => o.getWorldPosition(new Vector3())
const smooth = MathUtils.smoothstep

// Targets are relative to the shoulder midpoint. Move the wrist and forearm together so
// the grip stays in the palm, including on a dwarf or a halfling. Angles follow the haft.
export function poseWeapon(rig: Rig, socket: Object3D, support: Object3D | undefined, frame: WeaponFrame) {
  const { id, time, land, duration, weight, clip, keyed } = frame
  const r = rig.limbs.get("armR"), l = rig.limbs.get("armL")
  if (!r || !l || weight <= 0) return false
  const family = WEAPONS[id]
  const cast = clip === "Throw"
  const pole = family === "thrust" || family === "staff"
  const heavy = family === "heavy"
  const both = !cast && (heavy || (pole && id !== "javelin" && !frame.shield))
  const swing = land > 0
  const phase = swing ? time / land : 0
  const wind = smooth(phase, 0, 0.57) * (1 - smooth(phase, 0.57, 1))
  const hit = smooth(phase, 0.57, 1)
  const follow = smooth(time, land, land + 0.16)
  const through = swing ? hit * (1 - smooth(time, land + 0.11, duration)) : 0
  const forward = rig.root.getWorldQuaternion(q())
  const size = (r.length() + l.length()) / 1.15
  const local = (p: Vector3) => p.multiplyScalar(size).applyQuaternion(forward)
  const idle = v(heavy ? -0.13 : -0.31, heavy ? -0.27 : -0.36, heavy ? 0.43 : 0.33)
  const axis = heavy ? v(-0.42, 0.8, 0.48) : pole ? v(0.73, 0.48, 0.54) : v(-0.24, 0.75, 0.65)
  if (pole) idle.set(-0.24, -0.32, 0.37)
  if (family === "stab") axis.set(0.35, 0.4, 0.86)
  if (family === "flail" || family === "sling") idle.set(-0.41, -0.28, 0.35)
  let back = v(-0.4, 0.24, 0.13), strike = v(-0.12, -0.09, 0.55)
  let wound = v(-0.18, 0.64, -0.75), end = v(0.18, 0.12, 1)
  if (cast || family === "sling") {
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
  if (!keyed && swing && rig.complete) {
    // Shift weight onto the front foot as the weapon comes through. Keep both feet planted.
    const shift = v(0.025 * (through - wind), -0.035 * wind - (heavy ? 0.084 : 0.045) * through, 0.09 * through - 0.04 * wind)
    rig.drag("hips", rig.position("hips").add(local(shift.multiplyScalar(weight))))
    rig.turn("chest", (wind * (pole ? 19 : 38) - through * 42) * weight, (through * 26 - wind * 10) * weight)
    rig.turn("head", (through - wind) * 24 * weight, -through * 13 * weight)
  }
  const center = at(r.upper).lerp(at(l.upper), 0.5)
  const point = idle.addScaledVector(back.sub(idle.clone()), wind)
  point.lerp(strike, through)
  if (family === "chop" || heavy || family === "flail") end.y -= (heavy ? 0.32 : 0.6) * follow
  const direction = axis.clone().lerp(wound, wind).lerp(end, through).normalize().applyQuaternion(forward)
  const target = center.clone().add(local(point))
  // Preserve authored cuts, stabs and throws. For a missing clip the targets above supply the full stroke.
  const nativeGrip = keyed && swing && (!cast || id === "dagger")
  const mix = nativeGrip ? weight * (1 - smooth(time, 0, 0.18) * (1 - smooth(time, duration - 0.24, duration))) : weight
  const reach = (arm: typeof r, seat: Object3D, goal: Vector3, sign: number) => {
    const elbow = center.clone().add(local(v(sign * 0.65, -0.5, -0.23)))
    arm.reach(goal, elbow, mix)
    if (family === "sling") return
    // A second solve offsets the wrist by the measured distance from the wrist to the handle.
    for (let i = 0; i < 2; i++) {
      const current = v(0, 1, 0).applyQuaternion(seat.getWorldQuaternion(q()))
      const correction = q().setFromUnitVectors(current, direction)
      const wrist = goal.clone().sub(at(seat).sub(at(arm.end)).applyQuaternion(correction))
      arm.reach(wrist, elbow, mix, correction.multiply(arm.tip()))
    }
  }
  if (mix > 0) reach(r, socket, target, -1)
  if (both && support) {
    const shaft = () => v(0, 1, 0).applyQuaternion(socket.getWorldQuaternion(q()))
    const gap = heavy ? -0.145 : 0.2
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
  } else if (frame.shield) {
    l.reach(center.clone().add(local(v(0.29, -0.19, 0.43))), center.clone().add(local(v(0.62, -0.55, 0))), weight)
  }
  if (family === "flail") {
    const chain = socket.getObjectByName("flail:chain")
    if (chain) {
      const trail = v(-0.18, -1, 0.06).lerp(v(-0.38, 0.22, -1), wind)
        .lerp(v(0.12, 0.48 - follow * 1.4, 1), through).normalize().applyQuaternion(forward)
      chain.quaternion.copy(chain.parent!.getWorldQuaternion(q()).invert()).multiply(q().setFromUnitVectors(v(0, 1, 0), trail))
    }
  }
  return both
}
