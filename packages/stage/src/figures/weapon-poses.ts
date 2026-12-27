import { MathUtils, Quaternion, Vector3, type Object3D } from "three"
import type { Rig } from "./ik"
import { twoHanded, WEAPONS, type WeaponId } from "./armory"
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
  const both = !cast && (twoHanded(id) || (pole && id !== "javelin" && !frame.shield) || (blow && land > 0))
  const swing = land > 0
  const { wind, follow, through } = strokeOf(frame)
  const forward = rig.root.getWorldQuaternion(q())
  const size = (r.length() + l.length()) / 1.15
  const local = (p: Vector3) => p.multiplyScalar(size).applyQuaternion(forward)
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
  const center = at(r.upper).lerp(at(l.upper), 0.5)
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
  const mix = weight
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
  reach(r, socket, target, -1)
  if (both && support) {
    const shaft = () => v(0, 1, 0).applyQuaternion(socket.getWorldQuaternion(q()))
    const gap = heavy ? -0.145 : crossbow ? 0.19 : 0.2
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
  } else if (frame.shield && !twoHanded(id)) {
    l.reach(center.clone().add(local(v(0.29, -0.19, 0.43))), center.clone().add(local(v(0.62, -0.55, 0))), weight)
  }
  if (crossbow || aim) level(socket, forward)
  return both
}
