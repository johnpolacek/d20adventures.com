import { MathUtils, Object3D, Quaternion, Vector3 } from "three"
import type { Models } from "./models"

const bones = [
  "Spine", "Spine1", "Spine2", "Neck", "Head", "LeftUpLeg", "LeftFoot",
  "RightArm", "RightForeArm", "RightHand", "RightHandMiddle3",
  "LeftArm", "LeftForeArm", "LeftHand", "LeftHandMiddle3",
] as const

function rig(root: Object3D) {
  const joints = {} as Record<typeof bones[number], Object3D>
  for (const name of bones) {
    const joint = root.getObjectByName(name)
    if (!joint) return
    joints[name] = joint
  }
  return joints
}

const point = (o: Object3D) => o.getWorldPosition(new Vector3())
const rotation = (o: Object3D) => o.getWorldQuaternion(new Quaternion())
const v = (x: number, y: number, z: number) => new Vector3(x, y, z)

// A two-person insert on the forest trail. The marks belong to this camera only.
// Restore the animated skeleton before every mixer update, including on a cut.
export function rescuePose(models: Models) {
  const w = models.items.get("wollandora")
  const h = models.items.get("thalbern")
  const carry = w?.carried
  const staff = carry?.prop
  const focus = models.staffFocus("wollandora")
  if (!h?.fall || !w?.body || !staff || !carry || !focus || !models.active("thalbern")) return
  const dr = rig(w.root)
  const hero = rig(h.root)
  if (!dr || !hero) return

  const saved = new Map<Object3D, { position: Vector3; rotation: Quaternion }>()
  function save(o: Object3D) {
    if (!saved.has(o)) saved.set(o, { position: o.position.clone(), rotation: o.quaternion.clone() })
  }
  function rotate(o: Object3D, delta: Quaternion) {
    save(o)
    o.quaternion.copy(rotation(o.parent!).invert().multiply(delta).multiply(rotation(o)))
  }
  function turn(o: Object3D, x: number, y: number, z: number, degrees: number) {
    rotate(o, new Quaternion().setFromAxisAngle(v(x, y, z), MathUtils.degToRad(degrees)))
  }
  function aim(a: Object3D, b: Object3D, goal: Vector3, weight: number) {
    const origin = point(a)
    const delta = new Quaternion().setFromUnitVectors(point(b).sub(origin).normalize(), goal.clone().sub(origin).normalize())
    rotate(a, new Quaternion().slerp(delta, weight))
  }
  // Solve the elbow in the plane of the shoulder, wrist and outward bend direction.
  function reach(a: Object3D, b: Object3D, c: Object3D, goal: Vector3, pole: Vector3, weight: number) {
    if (!weight) return
    const root = point(a)
    const dir = goal.clone().sub(root)
    const upper = root.distanceTo(point(b))
    const lower = point(b).distanceTo(point(c))
    const d = Math.min(upper + lower - 0.002, dir.length())
    if (d <= 0) return
    dir.normalize()
    const x = (upper * upper - lower * lower + d * d) / (2 * d)
    const y = Math.sqrt(Math.max(0, upper * upper - x * x))
    const elbow = root.addScaledVector(dir, x).addScaledVector(pole.addScaledVector(dir, -dir.dot(pole)).normalize(), y)
    aim(a, b, elbow, weight)
    aim(b, c, goal, weight)
  }

  return {
    restore() {
      for (const [o, savedPose] of saved) {
        o.position.copy(savedPose.position)
        o.quaternion.copy(savedPose.rotation)
      }
      saved.clear()
    },
    apply(t: number) {
      save(w.root)
      save(h.root)
      save(staff)
      w.root.position.set(-1.07, w.lift, 0.473)
      w.root.rotation.set(0, Math.atan2(0.07, 0.527), 0)
      h.root.position.set(0, 0.03 + h.lift, 1)
      h.root.rotation.set(0, Math.PI / 2, 0)
      const ease = (a: number, b: number) => MathUtils.smoothstep(t, a, b)
      const lean = ease(0.6, 2.15) * (1 - ease(6.9, 8.95))
      const touch = ease(1, 2.31) * (1 - ease(6.23, 7.57))
      const breath = ease(6.65, 8.13)
      const brace = ease(6.37, 7.5)
      turn(hero.Spine, 0, 0, -1, breath * 22 + 0.45 * Math.sin(4 * t))
      turn(hero.Spine1, 0, 0, -1, breath * 14)
      turn(hero.Neck, 0, 0, -1, breath * 13)
      turn(hero.Head, -1, 0, 0, breath * 22)
      reach(hero.RightArm, hero.RightForeArm, hero.RightHand, v(-0.59, 0.224, 1.422), v(-1, -0.74, 0.4), 0.34 + brace * 0.66)
      reach(hero.LeftArm, hero.LeftForeArm, hero.LeftHand, v(-0.48, 0.274, 0.69), v(-1, -0.88, -0.4), 0.61 + brace * 0.39)
      aim(hero.RightHand, hero.RightHandMiddle3, v(-0.36, 0.195, 1.43), 0.24 + brace * 0.76)
      aim(hero.LeftHand, hero.LeftHandMiddle3, v(-0.33, 0.254, 0.74), 0.5 + brace * 0.5)

      const kneel = w.body?.kneeling ?? 0
      turn(dr.LeftUpLeg, 1, 0, 0, 79 * kneel)
      turn(dr.LeftFoot, 1, 0, 0, 13 * kneel)
      turn(dr.Spine, 1, 0, 0, lean * 15)
      turn(dr.Spine1, 1, 0, 0, lean * 13)
      turn(dr.Spine2, 1, 0, 0, lean * 8)
      turn(dr.Neck, 1, 0, 0, 13 + lean * 7 + 1.2 * Math.sin(3.1 * t))
      turn(dr.Head, 1, 0, 0, 8 + lean * 4)
      const x = -0.82 + 0.019 * Math.sin(t * 5) + 0.066 * Math.sin(t * 4.1)
      const y = 0.468 + 0.019 * Math.sin(t * 6.1)
      reach(dr.LeftArm, dr.LeftForeArm, dr.LeftHand, v(x, y, 0.96), v(0.8, 0.3, -0.4), touch)
      aim(dr.LeftHand, dr.LeftHandMiddle3, v(x - 0.105, 0.383, 1.058), touch)

      // Keep the grip fixed while bringing the end of the staff to the shoulder.
      const press = ease(4.3, 5.85) * (1 - ease(6.4, 7.92))
      reach(dr.RightArm, dr.RightForeArm, dr.RightHand, v(-1.48 + 0.31 * press, 0.98 - 0.13 * lean, 0.78 + 0.27 * press), v(-1, 0, -0.52), ease(0, 1.4))
      carry.update(1)
      const bottom = point(staff)
      const stick = point(focus).sub(bottom).normalize()
      const palm = bottom.clone().addScaledVector(stick, point(dr.RightHand).sub(bottom).dot(stick))
      const goal = v(-1.002, 0.405, 1.107)
      const dir = stick.lerp(palm.clone().sub(goal).normalize(), press).normalize()
      const length = MathUtils.lerp(palm.distanceTo(bottom), palm.distanceTo(goal), press)
      staff.position.copy(staff.parent!.worldToLocal(palm.addScaledVector(dir, -length)))
      staff.quaternion.copy(rotation(staff.parent!).invert().multiply(new Quaternion().setFromUnitVectors(v(0, 1, 0), dir)))
      staff.updateWorldMatrix(true, true)
    },
  }
}
