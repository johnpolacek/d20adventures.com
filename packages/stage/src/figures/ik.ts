// Adapted from Film Camp's standins.ts. Targets and poles are world points. Only rotations
// (and, for a hip drag, hip translation) change. The GLB keeps its hierarchy and bind matrices.
import { Euler, Matrix4, Object3D, Quaternion, Vector3, MathUtils } from "three"
import { DEG, V, type Vec3 } from "../kit/geometry"
import { contain, hang, pointFoot, pointHand, RANGE, strain } from "./limits"

export type Side = "L" | "R"
type Kind = "arm" | "leg"
const DOWN = V(0, -1, 0)
const UP = V(0, 1, 0)
const SWIVELS = [0, ...Array.from({ length: 12 }, (_, i) => [(i + 1) * 15 * DEG, -(i + 1) * 15 * DEG]).flat()]
const q = () => new Quaternion()
const world = (o: Object3D) => o.getWorldQuaternion(q())
const at = (o: Object3D) => o.getWorldPosition(V())
const clamp = MathUtils.clamp
const between = (a: Vector3, b: Vector3) => q().setFromUnitVectors(a, b)
const sign = (s: Side) => (s === "L" ? 1 : -1)
const sides = ["L", "R"] as const
type Turns = [Quaternion, Quaternion, Quaternion]

// The constant change of basis from each GLB bone to a frame in which -Y runs along
// the limb. At bind, parallel transport the frame over the small bend already in the
// elbow or knee. This keeps authored bone roll out of both the bend and the wrist.
export class Chain {
  readonly range
  readonly side: 1 | -1
  private readonly basis: Turns
  private readonly trunk: Quaternion
  private readonly rest: Quaternion[]
  private readonly axis: Vector3
  private readonly shoulder?: Object3D
  private readonly half?: Object3D
  private readonly roll?: Object3D

  constructor(
    readonly kind: Kind,
    side: Side,
    readonly base: Object3D,
    readonly upper: Object3D,
    readonly lower: Object3D,
    readonly end: Object3D,
    upright: Quaternion,
    bones: Map<string, Object3D>
  ) {
    this.range = RANGE[kind]
    this.side = sign(side)
    this.trunk = world(base).invert().multiply(upright)
    const d = at(lower).sub(at(upper)).normalize()
    const l = at(end).sub(at(lower)).normalize()
    const first = between(DOWN.clone().applyQuaternion(upright), d).multiply(upright)
    const second = between(d, l).multiply(first)
    const prefix = side === "L" ? "Left" : "Right"
    let last = kind === "leg" ? upright : second
    if (kind === "arm") {
      const [middle, index, pinky] = ["Middle", "Index", "Pinky"].map((f) => bones.get(prefix + "Hand" + f + "1"))
      if (middle && index && pinky) {
        const y = at(end).sub(at(middle)).normalize()
        const x = y
          .clone()
          .cross(at(index).sub(at(pinky)))
          .normalize()
        if (x.lengthSq()) last = q().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)))
      }
      this.shoulder = bones.get(prefix + "Shoulder")
      this.half = bones.get(prefix + "ArmHalf")
      this.roll = bones.get(prefix + "ForeArmRoll")
    }
    this.axis = l.applyQuaternion(world(lower).invert())
    this.rest = [upper.quaternion.clone(), end.quaternion.clone(), this.shoulder?.quaternion.clone() ?? q()]
    this.basis = [world(upper).invert().multiply(first), world(lower).invert().multiply(second), world(end).invert().multiply(last)]
  }

  lift(degrees: number, weight: number) {
    if (!this.shoulder) return
    const chest = this.trunk.clone()
    const motion = q().setFromAxisAngle(V(0, 0, 1), this.side * degrees * DEG)
    this.shoulder.quaternion.slerp(chest.clone().multiply(motion).multiply(chest.invert()).multiply(this.rest[2]), weight)
  }

  frame() {
    return world(this.base).multiply(this.trunk)
  }
  length() {
    return at(this.upper).distanceTo(at(this.lower)) + at(this.lower).distanceTo(at(this.end))
  }
  tip() {
    return world(this.end).multiply(this.basis[2])
  }

  read(): Turns {
    const a = world(this.upper).multiply(this.basis[0])
    const b = world(this.lower).multiply(this.basis[1])
    return [this.frame().invert().multiply(a), a.invert().multiply(b), b.invert().multiply(this.tip())]
  }

  // pilot.ts shares shoulder and forearm twist with these optional skinning bones.
  helpers() {
    this.half?.quaternion.copy(this.rest[0]).slerp(this.upper.quaternion, 0.5)
    if (!this.roll) return
    const delta = this.end.quaternion.clone().multiply(this.rest[1].clone().invert())
    const spin = 2 * Math.atan2(V(delta.x, delta.y, delta.z).dot(this.axis), delta.w)
    const angle = MathUtils.euclideanModulo(spin + Math.PI, 2 * Math.PI) - Math.PI
    this.roll.quaternion.setFromAxisAngle(this.axis, clamp(angle, -110 * DEG, 110 * DEG) * 0.75)
  }

  write(turns: Turns, weight = 1) {
    if (weight < 1) {
      const was = this.read()
      turns = was.map((r, i) => r.slerp(turns[i], weight)) as Turns
    }
    contain(this.range, this.side, ...turns)
    const frame = this.frame()
    for (const [i, bone] of [this.upper, this.lower, this.end].entries()) {
      frame.multiply(turns[i])
      bone.quaternion.copy(world(bone.parent!).invert().multiply(frame).multiply(this.basis[i].clone().invert())).normalize()
    }
    this.helpers()
  }

  // Keep the target fixed while trying poles in order of distance around the swivel circle.
  reach(target: Vector3, pole: Vector3, weight = 1, tip?: Quaternion, fold = this.range.fold, roll?: number) {
    const start = at(this.upper)
    const a = start.distanceTo(at(this.lower)),
      b = at(this.lower).distanceTo(at(this.end))
    if (a * b < 1e-10 || weight <= 0) return
    const inverse = this.frame().invert()
    const dir = target.clone().sub(start).applyQuaternion(inverse)
    const span = (bend: number) => Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(bend * DEG))
    const distance = clamp(dir.length(), span(fold), span(this.range.minFold ?? 1))
    if (dir.lengthSq() < 1e-12) dir.copy(DOWN)
    dir.normalize()
    const off = pole.clone().sub(start).applyQuaternion(inverse)
    off.addScaledVector(dir, -off.dot(dir))
    if (off.lengthSq() < 1e-10) {
      off.set(0, 0, -this.range.bends)
      off.addScaledVector(dir, -off.dot(dir))
      if (off.lengthSq() < 1e-10) off.copy(DOWN)
    }
    const along = (a * a + distance * distance - b * b) / (2 * distance)
    off.setLength(Math.sqrt(Math.max(0, a * a - along * along)))
    const to = dir.clone().multiplyScalar(distance)
    const upper = V()
    let least = Infinity
    for (const angle of SWIVELS) {
      const mid = off.clone().applyAxisAngle(dir, angle).addScaledVector(dir, along)
      const over = strain(this.range, this.side, mid, to.clone().sub(mid))
      if (over < least - 1e-7) {
        upper.copy(mid)
        least = over
      }
      if (least < 1e-7) break
    }
    const first = hang(this.range, this.side, upper)
    if (roll !== undefined) first.multiply(q().setFromAxisAngle(UP, roll * this.side * DEG))
    else {
      // Carry the sleeve twist through a drag, including any previous Shift-drag.
      const [old] = this.read()
      first.multiply(hang(this.range, this.side, DOWN.clone().applyQuaternion(old)).invert().multiply(old))
    }
    const second = between(DOWN, to.clone().sub(upper).normalize().applyQuaternion(first.clone().invert()))
    // When no swivel fits, clamping moves the elbow. Aim from its new position
    // before limiting the fold and wrist, as in the stand-in solver.
    if (least > 1e-7) {
      contain(this.range, this.side, first, second, q())
      const elbow = DOWN.clone().applyQuaternion(first).multiplyScalar(a)
      const remaining = to.sub(elbow).applyQuaternion(first.clone().invert())
      if (remaining.lengthSq() > 1e-12) second.setFromUnitVectors(DOWN, remaining.normalize())
    }
    const end = tip ? first.clone().multiply(second).invert().multiply(inverse).multiply(tip) : this.read()[2]
    this.write([first, second, end], weight)
  }

  point(target: Vector3) {
    const turns = this.read()
    const dir = target.clone().sub(at(this.end)).applyQuaternion(this.frame().multiply(turns[0]).multiply(turns[1]).invert())
    if (dir.lengthSq() < 1e-10) return
    turns[2] = this.kind === "arm" ? pointHand(this.range, this.side, dir, turns[2]) : pointFoot(this.range, this.side, dir, turns[2])
    this.write(turns)
  }
}

export const HANDLES = [
  "head",
  "chest",
  "hips",
  "handL",
  "handR",
  "elbowL",
  "elbowR",
  "footL",
  "footR",
  "kneeL",
  "kneeR",
  "fingersL",
  "fingersR",
  "toesL",
  "toesR",
] as const
export type Handle = (typeof HANDLES)[number]
const BENDS = {
  hips: [-30, 100, 30, 20],
  spine: [-30, 55, 35, 30],
  chest: [-30, 55, 35, 30],
  neck: [-40, 60, 50, 35],
  head: [-45, 50, 80, 35],
}
type Joint = keyof typeof BENDS

export type Pose = { rotations: Record<string, [number, number, number, number]>; hips: Vec3 }
// Rotations post-multiply the local clip frame, including its procedural pass.
export type ClipPose = { figure: string; clip: string; time: number; rotationDeltas: Pose["rotations"]; hipDelta: Vec3 }

export function poseDelta(base: Pose, pose: Pose) {
  const rotationDeltas: Pose["rotations"] = {}
  for (const [name, value] of Object.entries(pose.rotations)) {
    const delta = q().fromArray(base.rotations[name]).invert().multiply(q().fromArray(value)).normalize()
    if (Math.abs(delta.w) < 1 - 1e-12) rotationDeltas[name] = delta.toArray()
  }
  return {
    rotationDeltas,
    hipDelta: V(...pose.hips)
      .sub(V(...base.hips))
      .toArray(),
  }
}

export function applyPose(base: Pose, patch: Pick<ClipPose, "rotationDeltas" | "hipDelta">): Pose {
  const rotations = { ...base.rotations }
  for (const [name, value] of Object.entries(patch.rotationDeltas)) {
    if (rotations[name]) rotations[name] = q().fromArray(rotations[name]).multiply(q().fromArray(value)).normalize().toArray()
  }
  return {
    rotations,
    hips: V(...base.hips)
      .add(V(...patch.hipDelta))
      .toArray(),
  }
}

export class Rig {
  readonly bones = new Map<string, Object3D>()
  readonly limbs = new Map<string, Chain>()
  readonly torso = new Map<Joint, Object3D>()
  private readonly bind = new Map<Object3D, Quaternion>()
  private readonly joints: Object3D[]
  readonly height: number

  constructor(readonly root: Object3D) {
    root.updateWorldMatrix(true, true)
    const up = world(root)
    root.traverse((o) => {
      const name = o.name.replace(/^mixamorig:?/i, "")
      if (name && !this.bones.has(name)) this.bones.set(name, o)
    })
    const get = (a: string, b: string) => this.bones.get(a) ?? this.bones.get(b)
    const joints = new Set<Object3D>()
    for (const name of Object.keys(BENDS) as Joint[]) {
      const bone = get(name, name === "chest" ? "Spine2" : name[0].toUpperCase() + name.slice(1))
      if (!bone?.parent) continue
      this.torso.set(name, bone)
      joints.add(bone)
      for (const o of [bone, bone.parent!]) this.bind.set(o, world(o).invert().multiply(up))
    }
    for (const s of sides) {
      const long = s === "L" ? "Left" : "Right"
      for (const kind of ["arm", "leg"] as const) {
        const arm = kind === "arm"
        const a = get((arm ? "upperarm" : "thigh") + s, long + (arm ? "Arm" : "UpLeg"))
        const b = get((arm ? "forearm" : "shin") + s, long + (arm ? "ForeArm" : "Leg"))
        const c = get((arm ? "hand" : "foot") + s, long + (arm ? "Hand" : "Foot"))
        const base = this.torso.get(arm ? "chest" : "hips") ?? a?.parent
        if (!a || !b || !c || !base) continue
        const chain = new Chain(kind, s, base, a, b, c, up, this.bones)
        this.limbs.set(kind + s, chain)
        for (const o of [a, b, c, this.bones.get(long + "Shoulder"), this.bones.get(long + "ArmHalf"), this.bones.get(long + "ForeArmRoll")]) if (o) joints.add(o)
      }
    }
    this.joints = [...joints]
    this.height = ((this.limbs.get("legL")?.length() ?? 0.85) * 2.12) / root.getWorldScale(V()).y
  }

  get complete() {
    return this.limbs.size === 4 && this.torso.size === 5
  }
  snapshot(): Pose {
    return { rotations: Object.fromEntries(this.joints.map((o) => [o.name, o.quaternion.toArray()])), hips: this.torso.get("hips")?.position.toArray() ?? [0, 0, 0] }
  }
  restore(pose: Pose | ClipPose) {
    if ("rotationDeltas" in pose) pose = applyPose(this.snapshot(), pose)
    for (const o of this.joints) if (pose.rotations[o.name]) o.quaternion.fromArray(pose.rotations[o.name])
    this.torso.get("hips")?.position.fromArray(pose.hips)
  }

  private size() {
    return this.height * this.root.getWorldScale(V()).y
  }
  private chain(h: Handle) {
    return this.limbs.get((/^(foot|knee|toes)/.test(h) ? "leg" : "arm") + h.slice(-1))!
  }
  private frame(o: Object3D) {
    return world(o).multiply(this.bind.get(o)!)
  }
  position(h: Handle) {
    const bone = this.torso.get(h as Joint)
    if (bone) return at(bone).addScaledVector(UP.clone().applyQuaternion(this.frame(bone)), this.size() * (h === "head" ? 0.06 : h === "chest" ? 0.035 : 0))
    const c = this.chain(h)
    if (/^(elbow|knee)/.test(h)) return at(c.lower)
    const p = at(c.end)
    if (/^(fingers|toes)/.test(h)) p.addScaledVector((c.kind === "arm" ? DOWN.clone() : V(0, 0, 1)).applyQuaternion(c.tip()), this.size() * 0.085)
    return p
  }

  sweep(h: Handle) {
    if (!h.startsWith("knee")) return null
    const c = this.chain(h)
    return { centre: at(c.upper), radius: at(c.upper).distanceTo(at(c.lower)) }
  }

  private bend(name: Joint, desired: Quaternion) {
    const b = this.torso.get(name)!
    const local = this.frame(b.parent!).invert().multiply(desired)
    const e = new Euler().setFromQuaternion(local, name === "hips" || name === "head" ? "YXZ" : "XYZ")
    const [lo, hi, yaw, tip] = BENDS[name]
    e.set(clamp(e.x, lo * DEG, hi * DEG), clamp(e.y, -yaw * DEG, yaw * DEG), clamp(e.z, -tip * DEG, tip * DEG))
    b.quaternion.copy(this.bind.get(b.parent!)!).multiply(q().setFromEuler(e)).multiply(this.bind.get(b)!.clone().invert())
  }

  private planted(move: () => void) {
    const feet = sides.map((s) => {
      const leg = this.limbs.get("leg" + s)!
      return { leg, foot: at(leg.end), knee: at(leg.lower), toes: leg.tip() }
    })
    move()
    for (const { leg, foot, knee, toes } of feet) leg.reach(foot, knee, 1, toes)
  }

  drag(h: Handle, target: Vector3) {
    if (h === "hips") {
      const hips = this.torso.get(h)!
      // Stop at full extension of either leg instead of dragging the feet along.
      const delta = target.clone().sub(at(hips))
      for (const side of sides) {
        const leg = this.limbs.get("leg" + side)!
        const legUp = at(leg.upper).sub(at(leg.end))
        const span = leg.length()
        if (legUp.clone().add(delta).length() <= span) continue
        // Intersect the drag segment with the sphere around the planted ankle.
        const length = delta.length()
        const along = legUp.dot(delta.normalize())
        delta.multiplyScalar(Math.min(length, Math.sqrt(Math.max(0, along * along + span * span - legUp.lengthSq())) - along))
      }
      this.planted(() => hips.position.copy(hips.parent!.worldToLocal(at(hips).add(delta))))
    } else if (h === "head" || h === "chest") {
      const chain: Joint[] = h === "head" ? ["spine", "chest", "neck", "head"] : ["spine", "chest"]
      for (let i = 0; i < 12 && this.position(h).distanceTo(target) > 0.002; i++) {
        for (const name of chain) {
          const bone = this.torso.get(name)!
          const p = at(bone)
          const step = between(this.position(h).sub(p).normalize(), target.clone().sub(p).normalize())
          this.bend(name, q().slerp(step, 0.4).multiply(this.frame(bone)))
        }
      }
    } else {
      const c = this.chain(h)
      if (/^(fingers|toes)/.test(h)) c.point(target)
      else if (h.startsWith("knee")) {
        const dir = target.clone().sub(at(c.upper)).normalize().applyQuaternion(c.frame().invert())
        const turns = c.read()
        const tip = c.tip()
        const ankle = at(c.end)
        turns[0] = hang(c.range, c.side, dir)
        c.write(turns)
        const fore = ankle.sub(at(c.lower)).normalize().applyQuaternion(c.frame().multiply(turns[0]).invert())
        turns[1] = between(DOWN, fore)
        turns[2] = c.frame().multiply(turns[0]).multiply(turns[1]).invert().multiply(tip)
        c.write(turns)
      } else if (h.startsWith("elbow")) c.reach(at(c.end), target, 1, c.tip())
      else c.reach(target, at(c.lower), 1, c.tip())
    }
  }

  turn(h: Handle, dx: number, dy: number) {
    const rotate = (x: number, y: number, z = 0) => q().setFromEuler(new Euler(x * DEG, y * DEG, z * DEG))
    if (h === "hips" || h === "head" || h === "chest") {
      const now = this.frame(this.torso.get(h)!)
      if (h === "hips") this.planted(() => this.bend(h, now.multiply(rotate(dy * 0.4, 0, -dx * 0.3))))
      else this.bend(h, now.multiply(rotate(dy * 0.4, dx * 0.5)))
    } else {
      const c = this.chain(h)
      const turns = c.read()
      if (/^(elbow|knee)/.test(h)) turns[0].multiply(rotate(0, dx * 0.6))
      else turns[2].multiply(rotate(dy * 0.6, dx * 0.8))
      c.write(turns)
    }
  }
}

const rigs = new WeakMap<Object3D, Rig>()
// Call once at load, before any animation action or prop has posed the bones.
export function rigFor(root: Object3D) {
  let rig = rigs.get(root)
  if (!rig) {
    rig = new Rig(root)
    rigs.set(root, rig)
  }
  return rig
}
