// The company in the Dragonbone Inn as Opus 5.6 fills it: every table taken, elbow to elbow, on the last night before the
// Harvest Festival. Everybody is a figure from the shelf (asset-library/characters), dyed, hatted and sat down here.
//
// The shelf's figures know how to stand and walk, not how to sit at a table with a mug. So each patron's few seconds are
// worked out once from the height of their own seat and table (`solve`), kept as a clip, and played by a mixer. Nothing
// is moved by hand each frame but the mugs and the hats, which ride on the bones. Their shadows are baked with the room's.
import type { Stage } from "@d20/stage"
import { loadModel } from "@d20/stage/figures/gltf"
import { grasp } from "@d20/stage/figures/hold"
import { figureFolder } from "@d20/stage/figures/ref"
import { hash01, hashSeed } from "@d20/stage/kit/rng"
import { stageMaterial } from "@d20/stage/materials/atmosphere"
import { served } from "@d20/stage/served"
import * as THREE from "three"
import { clone } from "three/addons/utils/SkeletonUtils.js"
import { disposeObject } from "../hero-props"

type V = THREE.Vector3
type Q = THREE.Quaternion
type Side = "Left" | "Right"
type XZ = [number, number]

export type Act = "sup" | "talk" | "listen" | "chin" | "laugh" | "toast" | "doze" | "back" | "lean" | "stand" | "clap" | "serve"
export type Patron = {
  who: string
  at: XZ
  // What they face, and who they turn their head to now and then.
  to: XZ
  eye?: XZ
  does: Act
  // How high their seat is, or nothing if they stand. How far ahead the table's edge is, and how high its top.
  seat?: number
  edge?: number
  top?: number
  tall?: number
  coat?: string
  legs?: string
  hair?: string
  hat?: { is: Hat; dye: string }
}
// `quiet` is how far the camera is, in metres, before one of the story's own people throws no lamp shadow, or never. Each
// lamp that throws shadows draws every part of them again, and across a crowded room nobody can tell.
export type Company = Patron[] & { quiet?: number }
export type Hat = "cap" | "brim" | "kerchief"

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const deg = THREE.MathUtils.degToRad
const lerp = THREE.MathUtils.lerp
const TAU = Math.PI * 2
const turn = (pitch: number, yaw = 0, roll = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(deg(pitch), deg(yaw), deg(roll), "YXZ"))
// 1 between two moments of the loop, eased in and out over `ease`.
const during = (t: number, from: number, till: number, ease = 0.07) => THREE.MathUtils.smoothstep(t, from - ease, from) * (1 - THREE.MathUtils.smoothstep(t, till, till + ease))
const wave = (t: number, times: number, shift = 0) => Math.sin(TAU * (t * times + shift))
// The turn that lays one pair of lines over another: the first exactly, the second as nearly as it can.
function frame(along: V, beside: V) {
  const x = along.clone().normalize()
  const y = beside.clone().addScaledVector(x, -beside.dot(x)).normalize()
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)))
}
const over = (from: [V, V], to: [V, V]) => frame(...to).multiply(frame(...from).invert())

// ── One figure's skeleton, read as it was modelled ───────────────────────────

const SIDES: Side[] = ["Left", "Right"]
const TRUNK = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head"]
type Grip = { turns: Map<string, Q>; seat: V }
class Puppet {
  readonly bones = new Map<string, THREE.Object3D>()
  readonly at = new Map<string, V>()
  readonly turned = new Map<string, Q>()
  readonly rest = new Map<string, Q>()
  readonly up = new Map<string, string>()
  readonly mug = {} as Record<Side, Grip>
  readonly open = {} as Record<Side, Map<string, Q>>
  readonly hand = {} as Record<Side, [V, V]>
  readonly floor: number
  readonly tall: number
  // The head without its hair: middle, half width and half depth at the brow, brow and crown heights, and the mouth.
  readonly head: { middle: V; half: V; crown: number; mouth: V }
  private readonly hipsTo: THREE.Matrix4

  constructor(readonly root: THREE.Object3D) {
    root.updateMatrixWorld(true)
    root.traverse((o) => {
      if (!(o as THREE.Bone).isBone || this.bones.has(o.name)) return
      this.bones.set(o.name, o)
      this.at.set(o.name, o.getWorldPosition(v()))
      this.turned.set(o.name, o.getWorldQuaternion(new THREE.Quaternion()))
      this.rest.set(o.name, o.quaternion.clone())
      if (o.parent) this.up.set(o.name, o.parent.name)
    })
    for (const side of SIDES) {
      const p = (n: string) => this.p(side + "Hand" + n)
      this.hand[side] = [p("Middle1").sub(p("")), p("Index1").sub(p("Pinky1"))]
      const hold = (thick: number, share: number): Grip => {
        const g = grasp(root, side === "Left" ? "L" : "R", thick)!
        g.close(share)
        const turns = new Map([...this.bones].filter(([n]) => n.startsWith(side + "Hand") && n !== side + "Hand").map(([n, b]) => [n, b.quaternion.clone()]))
        g.open()
        g.seat.updateWorldMatrix(true, false)
        const made = { turns, seat: g.seat.getWorldPosition(v()).sub(p("")) }
        g.seat.removeFromParent()
        return made
      }
      this.mug[side] = hold(0.036, 1)
      this.open[side] = hold(0.05, 0.42).turns
    }
    this.hipsTo = (this.bones.get("Hips")!.parent as THREE.Object3D).matrixWorld.clone().invert()
    const box = new THREE.Box3()
    const heads: V[] = []
    root.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return
      const [j, w] = [o.geometry.attributes.skinIndex, o.geometry.attributes.skinWeight]
      const head = o.skeleton.bones.findIndex((b) => b.name === "Head")
      const p = v()
      for (let i = 0; i < o.geometry.attributes.position.count; i += 2) {
        o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld)
        box.expandByPoint(p)
        let most = 0
        for (let k = 1; k < 4; k++) if (w.getComponent(i, k) > w.getComponent(i, most)) most = k
        if (j.getComponent(i, most) === head) heads.push(p.clone())
      }
    })
    this.floor = box.min.y
    this.tall = box.max.y - box.min.y
    const sorted = (list: number[], share: number) => list.sort((a, b) => a - b)[Math.floor((list.length - 1) * share)]
    const crown = sorted(heads.map((q) => q.y), 0.995)
    const joint = this.p("Head")
    const [brow, size] = [lerp(joint.y, crown, 0.62), crown - joint.y]
    const band = heads.filter((q) => Math.abs(q.y - brow) < size * 0.12)
    const [x0, x1, z0, z1] = [sorted(band.map((q) => q.x), 0.02), sorted(band.map((q) => q.x), 0.98), sorted(band.map((q) => q.z), 0.02), sorted(band.map((q) => q.z), 0.98)]
    this.head = {
      middle: v((x0 + x1) / 2, brow, (z0 + z1) / 2),
      half: v((x1 - x0) / 2, crown - brow, (z1 - z0) / 2),
      crown,
      mouth: v(joint.x, lerp(joint.y, crown, 0.17), z1).sub(joint),
    }
  }
  p(name: string) {
    return (this.at.get(name) ?? v()).clone()
  }

  // Every bone's turn for one moment. Lengths are the figure's own. `moment` is in metres from the floor under the seat.
  solve(m: Moment, scale: number) {
    const D = new Map<string, Q>()
    const P = new Map<string, V>()
    const size = (q: V) => q.clone().divideScalar(scale)
    const follow = (name: string, parent: string) => {
      const p = P.get(parent)!.clone().add(this.p(name).sub(this.p(parent)).applyQuaternion(D.get(parent)!))
      P.set(name, p)
      return p
    }
    P.set("Hips", size(m.hips))
    P.get("Hips")!.y += this.floor
    D.set("Hips", turn(...m.pelvis))
    const third = new THREE.Quaternion().slerp(turn(...m.spine), 1 / 3)
    for (const [i, name] of ["Spine", "Spine1", "Spine2"].entries()) {
      const parent = TRUNK[i]
      follow(name, parent)
      D.set(name, D.get(parent)!.clone().multiply(third))
    }
    const chest = D.get("Spine2")!
    // The head keeps its own aim however the back is bent, as far as a neck will turn.
    const aim = turn(...m.head)
    const far = chest.angleTo(aim)
    if (far > deg(78)) aim.copy(chest.clone().slerp(aim, deg(78) / far))
    follow("Neck", "Spine2")
    D.set("Neck", chest.clone().slerp(aim, 0.42))
    follow("Head", "Neck")
    D.set("Head", aim)

    for (const side of SIDES) {
      const s = side === "Left" ? 1 : -1
      const hand = m[side]
      follow(side + "Shoulder", "Spine2")
      D.set(side + "Shoulder", chest.clone().multiply(turn(0, 0, s * (hand.lift ?? 0))))
      follow(side + "Arm", side + "Shoulder")
      const tip = over(this.hand[side], [hand.fingers, hand.thumb])
      const target = typeof hand.at === "string" ? this.mouth(D, P, scale, hand.at === "chin" ? [-0.115, 0.015] : [-0.035, 0.035]) : size(hand.at).setY(hand.at.y / scale + this.floor)
      if (hand.from) target.lerpVectors(size(hand.from).setY(hand.from.y / scale + this.floor), target, hand.gone ?? 1)
      if (hand.mug) target.sub(this.mug[side].seat.clone().applyQuaternion(tip))
      this.limb(D, P, [side + "Arm", side + "ForeArm", side + "Hand"], target, hand.elbow.clone(), v(0, 0, 1))
      D.set(side + "Hand", tip)
      follow(side + "UpLeg", "Hips")
      const foot = size(m.feet[side]).setY(this.p(side + "Foot").y + m.feet[side].y / scale)
      this.limb(D, P, [side + "UpLeg", side + "Leg", side + "Foot"], foot, v(s * m.knees, 0.35, 1), v(0, 0, -1), true)
      D.set(side + "Foot", turn(m.feet[side].y > 0.02 ? 12 : 0, s * m.toes))
    }

    const out = new Map<string, Q>()
    for (const [name, d] of D) {
      const parent = this.up.get(name)
      const base = parent && D.has(parent) ? D.get(parent)!.clone().multiply(this.turned.get(parent)!) : this.bones.get(name)!.parent!.getWorldQuaternion(new THREE.Quaternion())
      out.set(name, base.invert().multiply(d.clone().multiply(this.turned.get(name)!)))
    }
    for (const side of SIDES) {
      // Half of the shoulder's turn, and three quarters of the wrist's twist, are shared with the skin between.
      if (this.bones.has(side + "ArmHalf")) out.set(side + "ArmHalf", this.rest.get(side + "Arm")!.clone().slerp(out.get(side + "Arm")!, 0.5))
      if (this.bones.has(side + "ForeArmRoll")) {
        const along = this.p(side + "Hand").sub(this.p(side + "ForeArm")).normalize().applyQuaternion(this.turned.get(side + "ForeArm")!.clone().invert())
        const spin = out.get(side + "Hand")!.clone().multiply(this.rest.get(side + "Hand")!.clone().invert())
        const angle = THREE.MathUtils.euclideanModulo(2 * Math.atan2(v(spin.x, spin.y, spin.z).dot(along), spin.w) + Math.PI, TAU) - Math.PI
        out.set(side + "ForeArmRoll", new THREE.Quaternion().setFromAxisAngle(along, THREE.MathUtils.clamp(angle, -1.9, 1.9) * 0.75))
      }
      for (const [name, q] of m[side].mug ? this.mug[side].turns : this.open[side]) out.set(name, q)
    }
    return { turns: out, hips: P.get("Hips")!.clone().applyMatrix4(this.hipsTo) }
  }
  // Where a mug is drunk from: at the lips, a hand's breadth out.
  private mouth(D: Map<string, Q>, P: Map<string, V>, scale: number, [down, out]: number[]) {
    return P.get("Head")!.clone().add(this.head.mouth.clone().add(v(0, down / scale, out / scale)).applyQuaternion(D.get("Head")!))
  }
  // Two bones to a point. `pole` is the way the joint between them points, `folds` the way the far bone bends at rest.
  private limb(D: Map<string, Q>, P: Map<string, V>, [upper, lower, end]: string[], target: V, pole: V, folds: V, leg = false) {
    const [a, b] = [this.p(lower).sub(this.p(upper)), this.p(end).sub(this.p(lower))]
    const [la, lb] = [a.length(), b.length()]
    const from = P.get(upper)!
    const way = target.clone().sub(from)
    const reach = THREE.MathUtils.clamp(way.length(), Math.abs(la - lb) * 1.05 + 1e-4, (la + lb) * 0.996)
    way.normalize()
    const along = (la * la + reach * reach - lb * lb) / (2 * reach)
    const out = pole.addScaledVector(way, -pole.dot(way)).normalize().multiplyScalar(Math.sqrt(Math.max(0, la * la - along * along)))
    const joint = way.clone().multiplyScalar(along).add(out)
    const [u, l] = [joint.clone().normalize(), way.clone().multiplyScalar(reach).sub(joint).normalize()]
    const hinge = u.clone().cross(l)
    if (hinge.lengthSq() < 1e-5) hinge.copy(out).cross(way)
    if (leg && hinge.lengthSq() < 1e-8) hinge.set(1, 0, 0)
    const bind = a.clone().normalize().cross(folds)
    D.set(upper, over([a, bind], [u, hinge]))
    D.set(lower, over([b, bind], [l, hinge]))
    P.set(lower, from.clone().add(joint))
    P.set(end, from.clone().addScaledVector(way, reach))
  }
}

// ── What people do at an inn ─────────────────────────────────────────────────

type Hand = { at: V | "mouth" | "chin"; from?: V; gone?: number; fingers: V; thumb: V; elbow: V; mug?: boolean; lift?: number }
type Turn = [number, number, number]
type Moment = { hips: V; pelvis: Turn; spine: Turn; head: Turn; Left: Hand; Right: Hand; feet: Record<Side, V>; knees: number; toes: number }
type Place = { seat: number; edge: number; top: number; m: number; looks: [Turn, Turn]; own: (n: number) => number; hips: number; stand: Record<Side, V> }

const LONG: Record<Act, number> = { sup: 13, talk: 9, listen: 12, chin: 14, laugh: 8, toast: 8, doze: 9, back: 13, lean: 12, stand: 12, clap: 5, serve: 9 }
const sign = (s: Side) => (s === "Left" ? 1 : -1)
const between = (a: V, b: V, k: number) => a.clone().lerp(b, k)

function moment(does: Act, t: number, c: Place): Moment {
  const { top, edge: e, m, own } = c
  const seated = c.seat > 0
  // Which hand holds the mug.
  const [cup, idle]: [Side, Side] = own(1) < 0.8 ? ["Right", "Left"] : ["Left", "Right"]
  const [k, i] = [sign(cup), sign(idle)]
  const breath = wave(t, Math.round(LONG[does] / 3.8), own(2))
  const sway = wave(t, 1, own(3))
  // Their eyes go to their company, then away to someone else, then back.
  const away = during(t, 0.55 + 0.1 * own(4), 0.8 + 0.1 * own(4), 0.045)
  const look = c.looks[0].map((a, n) => lerp(a, c.looks[1][n], away)) as Turn
  const lying = (s: Side, out = 0.17, far = 0.17): Hand => ({
    at: v(sign(s) * out * m, top + 0.03, e + far), fingers: v(-sign(s) * 0.55, -0.04, 1), thumb: v(-sign(s), 0.12, 0.1), elbow: v(sign(s) * 0.75, -0.45, -0.35),
  })
  const mug: Hand = { at: v(k * 0.15 * m, top + 0.072, e + 0.16), fingers: v(-k * 0.4, 0, 1), thumb: v(0, 1, 0), elbow: v(k * 0.75, -0.5, -0.3), mug: true }
  const drink = (gone: number): Hand => {
    if (gone < 0.001) return mug
    const tip = 46 * THREE.MathUtils.smoothstep(gone, 0.72, 1)
    return {
      at: "mouth", from: mug.at as V, gone, mug: true, lift: 6 * gone,
      fingers: between(v(-k * 0.4, 0, 1), v(-k * 0.9, 0.05, 0.42), gone), thumb: v(0, Math.cos(deg(tip)), -Math.sin(deg(tip))), elbow: v(k * 0.85, -0.45, 0.1),
    }
  }
  const lean = 13 + 7 * own(5)
  const pose: Moment = {
    hips: v(0.006 * sway, c.hips, seated ? -0.02 : -0.01),
    pelvis: seated ? [-5, 0, 0.8 * sway] : [2, 5 * (own(6) - 0.5), 1.1 * sway],
    spine: [seated ? lean + breath : 3 + breath, look[1] * 0.22, -1.2 * sway],
    head: [look[0] + 1.2 * wave(t, 2, own(7)), look[1], look[2] + 2 * wave(t, 1, own(8))],
    Left: lying("Left"), Right: lying("Right"),
    feet: seated
      ? { Left: v(0.13 * m, 0, 0.36 * m + 0.1 * (own(9) - 0.5)), Right: v(-0.13 * m, 0, 0.36 * m + 0.1 * (own(10) - 0.5)) }
      : { Left: c.stand.Left.clone().add(v(0.01, 0, 0.05 * (own(9) - 0.5))), Right: c.stand.Right.clone().add(v(-0.01, 0, 0.05 * (own(10) - 0.5))) },
    knees: seated ? 0.28 : 0.12,
    toes: 9,
  }
  pose[cup] = mug
  const nod = (n: number, k: number, from = 0, till = 1) => { pose.head[0] += k * Math.max(0, wave(t, n)) * during(t, from, till, 0.04) }

  if (does === "sup") {
    const gone = Math.max(during(t, 0.26, 0.4, 0.09), 0.9 * during(t, 0.88, 0.9, 0.06))
    pose[cup] = drink(gone)
    pose.spine[0] -= 9 * gone
    pose.head = [lerp(pose.head[0], -7, gone), lerp(pose.head[1], look[1] * 0.15, gone), pose.head[2]]
  }
  if (does === "talk") {
    // A hand that comes up off the table and makes the point.
    const up = Math.max(during(t, 0.08, 0.4), during(t, 0.62, 0.74))
    const beat = wave(t, 7) * up
    const flat = pose[idle]
    pose[idle] = {
      at: between(flat.at as V, v(i * (0.2 + 0.05 * wave(t, 3)) * m, top + 0.2 + 0.035 * beat, e + 0.13 + 0.03 * wave(t, 2)), up),
      fingers: between(flat.fingers, v(-i * 0.25, 0.5 + 0.18 * beat, 1), up), thumb: between(flat.thumb, v(i * 0.35, 1, 0.1), up), elbow: v(i * 0.7, -0.7, -0.2),
    }
    pose.spine[0] += 3 * up
    nod(6, 5)
  }
  if (does === "listen") {
    // Arms folded on the board.
    pose[cup] = { ...lying(cup, 0.02, 0.12), at: v(-k * 0.05 * m, top + 0.045, e + 0.12), fingers: v(-k, 0, 0.3), thumb: v(0, 0.2, 1), elbow: v(k * 0.9, -0.2, -0.2) }
    pose[idle] = { ...lying(idle, 0.02, 0.19), at: v(-i * 0.03 * m, top + 0.05, e + 0.19), fingers: v(-i, 0, 0.2), thumb: v(0, 0.2, 1), elbow: v(i * 0.9, -0.2, -0.2) }
    pose.spine[0] += 4
    nod(4, 5, 0.1, 0.45)
  }
  if (does === "chin") {
    // Chin on a fist, the elbow on the table.
    pose.spine = [lean + 11, look[1] * 0.2, i * -5]
    pose.head = [look[0] + 4, look[1] * 0.8, i * -8 + 2 * sway]
    pose[idle] = { at: "chin", fingers: v(-i * 0.35, 0.75, -0.45), thumb: v(-i * 0.2, 0.5, 1), elbow: v(i * 0.35, -1, 0.35) }
  }
  if (does === "laugh") {
    const big = Math.max(during(t, 0.12, 0.42, 0.08), 0.6 * during(t, 0.7, 0.8, 0.08))
    const shake = wave(t, 20) * big
    pose.spine = [lerp(lean, -5, big) + 1.7 * shake, look[1] * 0.25, 2 * sway]
    pose.head = [lerp(look[0], -17, big) + 1.6 * shake, look[1] * lerp(1, 0.6, big), 5 * sway]
    const slap = during(t, 0.2, 0.22, 0.05) + during(t, 0.36, 0.37, 0.05)
    pose[idle] = { ...lying(idle, 0.2, 0.14), at: v(i * 0.2 * m, top + 0.03 + 0.2 * slap, e + 0.12) }
    for (const s of SIDES) pose[s].lift = 4 * big + 2 * shake
  }
  if (does === "toast") {
    // Mug aloft, singing with the bard and swaying with the bench.
    const roll = wave(t, 2)
    pose.pelvis[2] = 3 * roll
    pose.spine = [2 + breath, look[1] * 0.35, 5 * roll]
    pose.head = [-9 + 3 * wave(t, 4), look[1] * 0.8, 6 * roll]
    pose[cup] = { at: v(k * (0.25 - 0.05 * k * roll) * m, c.hips + (0.72 + 0.035 * wave(t, 4)) * m, 0.3 * m), fingers: v(-k * 0.45, 0.15, 1), thumb: v(0.12 * roll, 1, 0.1), elbow: v(k, -0.55, 0.25), mug: true, lift: 13 }
  }
  if (does === "doze") {
    // Gone, his head on his arms.
    pose.pelvis = [6, 0, 0]
    pose.spine = [50 + 1.3 * breath, 0, i * 4]
    pose.head = [63, i * 38, i * 14]
    pose[cup] = { ...lying(cup), at: v(-k * 0.09 * m, top + 0.04, e + 0.24), fingers: v(-k, 0, 0.25), thumb: v(0, 0.2, 1), elbow: v(k, -0.15, 0) }
    pose[idle] = { ...lying(idle), at: v(-i * 0.02 * m, top + 0.05, e + 0.33), fingers: v(-i, 0, 0.2), thumb: v(0, 0.2, 1), elbow: v(i, -0.15, 0) }
  }
  if (does === "back") {
    // On a bench by the wall with no table: the mug on one knee, a hand on the other.
    const gone = during(t, 0.3, 0.42, 0.09)
    const knee = c.seat + 0.13 * m
    const held: Hand = { ...mug, at: v(k * 0.13 * m, knee + 0.072, 0.26 * m), elbow: v(k, -0.4, -0.35) }
    pose.pelvis = [-11, 0, 0]
    pose.spine = [4 + breath - 4 * gone, look[1] * 0.25, -1.5 * sway]
    pose.head = [lerp(pose.head[0], -7, gone), lerp(pose.head[1], look[1] * 0.3, gone), pose.head[2]]
    pose[cup] = gone > 0.001 ? { ...drink(gone), from: held.at as V } : held
    pose[idle] = { at: v(i * 0.15 * m, knee + 0.035, 0.3 * m), fingers: v(-i * 0.15, -0.3, 1), thumb: v(-i, 0.1, 0.1), elbow: v(i, -0.3, -0.4) }
  }
  if (does === "lean" || does === "serve") {
    // At the bar: an elbow on it and the weight on one leg.
    const gone = does === "lean" ? during(t, 0.3, 0.42, 0.08) : 0
    pose.pelvis = [7, i * 9, i * 2.5]
    pose.hips.x += i * 0.03
    pose.spine = [15 + breath - 9 * gone, look[1] * 0.25, i * -4]
    pose.head = [lerp(pose.head[0], -6, gone), lerp(pose.head[1], look[1] * 0.3, gone), pose.head[2]]
    pose[cup] = drink(gone)
    pose[idle] = { ...lying(idle, 0.1, 0.12), at: v(i * 0.08 * m, top + 0.035, e + 0.12), fingers: v(-i, 0, 0.5), elbow: v(i, -0.2, -0.1) }
    if (does === "serve") {
      // Wiping the bar in small rounds.
      const rub = during(t, 0.1, 0.5, 0.06)
      pose.pelvis = [4, 0, 0]
      pose[idle].at = v(i * 0.14 * m + 0.07 * wave(t, 6) * rub, top + 0.035, e + 0.15 + 0.05 * wave(t, 6, 0.25) * rub)
    }
  }
  if (does === "stand" || does === "clap") {
    const gone = does === "stand" ? during(t, 0.3, 0.42, 0.08) : 0
    const chest = 1.08 * m
    pose.pelvis = [1, 0, 1.6 * sway]
    pose.spine = [2 + breath - 5 * gone, look[1] * 0.3, -2.2 * sway]
    pose.head = [lerp(pose.head[0], -8, gone), lerp(pose.head[1], look[1] * 0.4, gone), pose.head[2]]
    const held = v(k * 0.13 * m, chest, 0.27 * m)
    pose[cup] = gone > 0.001 ? { ...drink(gone), from: held } : { ...mug, at: held, elbow: v(k * 0.6, -1, -0.35) }
    pose[idle] = { at: v(i * 0.23 * m, 0.93 * m, 0.1 * m), fingers: v(-i * 0.75, -0.55, 0.5), thumb: v(0, 0.5, 1), elbow: v(i, 0, -0.55) }
    if (does === "clap") {
      const open = 0.045 + 0.075 * (0.5 + 0.5 * wave(t, 8))
      for (const s of SIDES) pose[s] = { at: v(sign(s) * open * m, (1.17 + 0.012 * wave(t, 8)) * m, 0.3 * m), fingers: v(-sign(s) * 0.1, 0.62, 0.8), thumb: v(0, 0.8, -0.6), elbow: v(sign(s) * 0.8, -1, -0.2) }
      pose.spine[2] = 2.5 * wave(t, 2)
    }
  }
  // Too short for the floor: the boots hang.
  return pose
}

function clipFor(puppet: Puppet, p: Patron, scale: number, seed: number) {
  const m = ((p.tall ?? 1.74) / 1.75)
  const own = (n: number) => hash01(seed + n * 7.13)
  const way = Math.atan2(p.to[0] - p.at[0], p.to[1] - p.at[1])
  const facing = (at: XZ | undefined, down: number, stray: number): Turn => {
    if (!at) return [down, stray, 0]
    const [dx, dz] = [at[0] - p.at[0], at[1] - p.at[1]]
    const yaw = THREE.MathUtils.radToDeg(THREE.MathUtils.euclideanModulo(Math.atan2(dx, dz) - way + Math.PI, TAU) - Math.PI)
    return [down, THREE.MathUtils.clamp(yaw, -72, 72), 0]
  }
  const seat = p.seat ?? 0
  const joint = puppet.p("Hips").y - puppet.p("LeftUpLeg").y
  const leg = puppet.p("LeftUpLeg").y - puppet.p("LeftFoot").y
  const hips = seat ? seat + 0.088 * m + joint * scale : (puppet.p("Hips").y - puppet.floor - 0.014 * leg) * scale
  const stand = Object.fromEntries(SIDES.map((s) => [s, puppet.p(s + "Foot").multiplyScalar(scale).setY(0)])) as Record<Side, V>
  const place: Place = {
    seat, edge: p.edge ?? 0.3, top: p.top ?? (seat ? 0.76 : 1.08), m, own, hips, stand,
    looks: [facing(p.eye, seat ? 5 : 3, 24 * (own(21) - 0.5)), facing(undefined, seat ? 8 : 5, (own(22) < 0.5 ? -1 : 1) * (18 + 30 * own(23)))],
  }
  const long = LONG[p.does]
  const steps = Math.round(long * (p.does === "laugh" || p.does === "clap" ? 14 : 7))
  const times = Array.from({ length: steps + 1 }, (_, i) => (i * long) / steps)
  // A short leg hangs off the seat instead of reaching for the floor.
  const shy = seat ? Math.max(0, seat + 0.088 * m - (leg + puppet.p("LeftFoot").y - puppet.floor) * scale * 0.97) : 0
  const turns = new Map<string, number[]>()
  const places: number[] = []
  let last = new Map<string, Q>()
  for (const at of times) {
    const now = moment(p.does, (at / long) % 1, place)
    if (shy) for (const s of SIDES) now.feet[s].y = shy
    const { turns: q, hips: h } = puppet.solve(now, scale)
    places.push(...h.toArray())
    for (const [name, value] of q) {
      const before = last.get(name)
      const near = before && before.dot(value) < 0 ? new THREE.Quaternion(-value.x, -value.y, -value.z, -value.w) : value.clone()
      q.set(name, near)
      if (!turns.has(name)) turns.set(name, [])
      turns.get(name)!.push(...near.toArray())
    }
    last = q
  }
  const still = (list: number[], n: number) => list.every((x, i) => Math.abs(x - list[i % n]) < 1e-5)
  const tracks: THREE.KeyframeTrack[] = [new THREE.VectorKeyframeTrack("Hips.position", times, places)]
  for (const [name, list] of turns) tracks.push(still(list, 4) ? new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, [0], list.slice(0, 4)) : new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, list))
  return new THREE.AnimationClip(p.does, long, tracks)
}

// ── Cloth, hats and mugs ─────────────────────────────────────────────────────

// The cloth each body can be dyed, as measured off its skin: its share of red, green and blue, how light it is, how far
// a point may stray from that and still be the same cloth, and the darkest and lightest it comes.
const CLOTH: Record<string, { hue: [number, number, number]; luma: number; stray: number; from?: number; to?: number }> = {
  townsman: { hue: [0.26, 0.35, 0.39], luma: 0.1, stray: 0.22 },
  townswoman: { hue: [0.64, 0.22, 0.14], luma: 0.095, stray: 0.125 },
  teamster: { hue: [0.62, 0.29, 0.1], luma: 0.3, stray: 0.085, from: 0.1 },
  "teamster-tunic": { hue: [0.65, 0.29, 0.07], luma: 0.29, stray: 0.08, from: 0.1 },
  merchant: { hue: [0.61, 0.27, 0.13], luma: 0.08, stray: 0.1 },
  "oak-warden": { hue: [0.49, 0.35, 0.15], luma: 0.07, stray: 0.09, to: 0.18 },
  "halfling-wayfarer": { hue: [0.46, 0.38, 0.14], luma: 0.045, stray: 0.11, to: 0.18 },
}

// Another coat, other breeches and other hair on the same body. Skin, leather, linen and steel keep their colour.
function dress(source: THREE.Material, stage: Stage, p: Patron, { rise, fore }: Body, fade: { value: number }) {
  const m = source.clone() as THREE.MeshStandardMaterial
  const colour = (hex: string | undefined) => {
    const c = new THREE.Color(hex ?? "#000")
    return new THREE.Vector4(c.r, c.g, c.b, hex ? 1 : 0)
  }
  const cloth = CLOTH[p.who]
  const [coat, legs, hair] = [colour(cloth && p.coat), colour(p.legs), colour(p.hair)]
  const kind = { uHue: { value: new THREE.Vector4(...(cloth?.hue ?? [0, 0, 0]), cloth?.stray ?? 0.1) }, uCloth: { value: v(cloth?.luma ?? 0.1, cloth?.from ?? 0.002, cloth?.to ?? 9) } }
  return stageMaterial(m, stage.shared, "wyrm-patron", (shader) => {
    Object.assign(shader.uniforms, { uRise: { value: rise }, uCoat: { value: coat }, uLegs: { value: legs }, uHair: { value: hair }, uAway: fade, uFore: { value: fore }, uShorn: { value: p.who === "townswoman" ? 1 : 0 }, ...kind })
    shader.vertexShader = `uniform vec4 uRise, uFore; attribute float bare; varying float vRise, vFore, vBare;\n${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vRise = dot(uRise.xyz, position) + uRise.w; vFore = dot(uFore.xyz, position) + uFore.w; vBare = bare;")}`
    shader.fragmentShader = `uniform vec4 uCoat, uLegs, uHair, uHue; uniform vec3 uCloth; uniform float uAway, uShorn; varying float vRise, vFore, vBare;\n${shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
 if (uAway > 0. && fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) < uAway) discard;
 {
  vec3 c = diffuseColor.rgb;
  float luma = dot(c, vec3(.213, .715, .072));
  vec3 hue = c / max(c.r + c.g + c.b, .001);
  // A bare forearm under a tan sleeve is close to it, so is judged more narrowly.
  float stray = uHue.w * (1. - .45 * smoothstep(.3, .8, vBare));
  float same = (1. - smoothstep(.62 * stray, stray, distance(hue, uHue.rgb))) * smoothstep(.4 * uCloth.y, uCloth.y, luma) * (1. - smoothstep(.75 * uCloth.z, 1.3 * uCloth.z, luma));
  float coat = same * smoothstep(.155, .19, vRise) * (1. - smoothstep(.835, .86, vRise)) * (1. - smoothstep(.5, .8, vBare) * smoothstep(.77, .8, vRise)) * uCoat.a;
  // Breeches are the greyer cloth under the hem.
  float legs = (1. - smoothstep(.43, .5, hue.r)) * smoothstep(.09, .12, vRise) * (1. - smoothstep(.42, .46, vRise)) * uLegs.a;
  // Skin is warm and pale and keeps some blue. Hair is what else is on a head, but for the whites of the eyes.
  float skin = step(c.b, c.g) * step(c.g, c.r) * smoothstep(.1, .24, c.r) * smoothstep(.34, .5, c.b / max(c.g, .001)) * (1. - smoothstep(.8, .92, c.g / max(c.r, .001)));
  float hair = (1. - skin) * smoothstep(.5, .8, vBare) * smoothstep(.835, .86, vRise) * (1. - smoothstep(.3, .42, luma)) * uHair.a;
  // A woman's chin in shadow is no beard.
  hair *= 1. - uShorn * smoothstep(.4, .5, vFore) * (1. - smoothstep(.945, .96, vRise));
  vec3 dyed = mix(c, .8 * uCoat.rgb * clamp(luma / uCloth.x, .25, 1.7), .92 * coat);
  dyed = mix(dyed, uLegs.rgb * clamp(luma / .05, .3, 2.), .85 * legs * (1. - coat));
  diffuseColor.rgb = mix(dyed, uHair.rgb * (.35 + 3. * min(luma, .3)), .82 * hair);
 }`)}`
  })
}

// A skin drawn over a net of points, both its sides.
function sheet(nu: number, nv: number, at: (u: number, v: number) => [number, number, number], wrap: [number, number] = [3, 2]) {
  const [pos, uv, index]: [number[], number[], number[]] = [[], [], []]
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    pos.push(...at(i / nu, j / nv))
    uv.push((i / nu) * wrap[0], (j / nv) * wrap[1])
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i
    index.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}
const rough = (a: number, b: number) => 0.5 * Math.sin(a * 3 + b * 5.1) + 0.3 * Math.sin(a * 7.3 - b * 3.7) + 0.2 * Math.sin(a * 13.1 + b * 11)
// Each is made for a head one across, one deep and one from brow to crown: up is y, ahead is +z.
const HATS: Record<Hat, () => THREE.BufferGeometry[]> = {
  // A felt cap, worn off the brow and slumped to one side, with its edge turned up.
  cap: () => {
    const tilt = (a: number) => 0.2 * Math.cos(a) - 0.05
    return [
      sheet(40, 16, (u, w) => {
        const a = u * TAU
        const q = Math.sin(w * Math.PI * 0.5)
        const r = 1.1 * Math.sqrt(Math.max(0, 1 - q ** 3.4)) * (1 + 0.1 * Math.sin(w * Math.PI)) + 0.035 * rough(a, w * 3)
        const slump = q ** 3
        return [Math.sin(a) * r + 0.3 * slump, tilt(a) * (1 - q) + 1.16 * q - 0.16 * slump * Math.sin(a) + 0.05 * rough(a + 1, w * 4) * q, Math.cos(a) * r - 0.22 * slump]
      }),
      sheet(40, 6, (u, w) => {
        const [a, b] = [u * TAU, w * TAU]
        const r = 1.115 + 0.035 * Math.cos(b) + 0.012 * rough(a * 2, 1)
        return [Math.sin(a) * r, tilt(a) + 0.1 + 0.13 * Math.sin(b) + 0.03 * Math.sin(a + 0.6), Math.cos(a) * r]
      }),
    ]
  },
  // A traveller's felt hat with a broad, tired brim.
  brim: () => [
    sheet(40, 12, (u, w) => {
      const a = u * TAU
      const q = Math.min(1, w * 1.05)
      const r = lerp(1.15, 0.03, Math.pow(q, 3.6)) * (1 + 0.025 * rough(a, w * 4))
      return [Math.sin(a) * r, -0.02 + 1.46 * Math.sin(q * 1.45) - 0.13 * q * q * (1 + Math.cos(a * 2)) * 0.5, Math.cos(a) * r]
    }),
    sheet(48, 5, (u, w) => {
      const a = u * TAU
      const r = 1.13 + w * (0.82 + 0.06 * rough(a, 2))
      return [Math.sin(a) * r, 0.02 - 0.05 * w + 0.17 * w * w * (0.6 * Math.cos(a * 2 + 0.5) + 0.35 * Math.sin(a * 3)) - 0.16 * w * Math.max(0, Math.cos(a)), Math.cos(a) * r]
    }),
  ],
  // A linen cloth tied over the hair.
  kerchief: () => [
    sheet(36, 14, (u, w) => {
      const a = u * TAU
      const behind = Math.max(0, -Math.cos(a))
      const y = lerp(1.1, 0.26 - 0.85 * behind, w)
      const r = 1.1 * Math.sqrt(Math.max(0.0004, 1 - Math.max(0, y) ** 2 / 1.215)) + 0.02 * rough(a * 2, w * 6)
      return [Math.sin(a) * r, y, Math.cos(a) * r * 1.03 - 0.05 * behind]
    }),
    sheet(8, 8, (u, w) => [(u - 0.5) * (0.75 - 0.55 * w), -0.45 - 0.85 * w, -1.05 - 0.14 * Math.sin(w * 2.4) + 0.06 * Math.cos(u * 9)]),
  ],
}
// A tankard of staves in two iron hoops, brimming. Its middle is where a fist holds it.
function tankard() {
  const [wood, iron, foam] = [new THREE.Color("#6d4a2c"), new THREE.Color("#3a3633"), new THREE.Color("#efe2c4")]
  const paint = (geo: THREE.BufferGeometry, of: (y: number, i: number) => THREE.Color, k: (x: number, z: number) => number = () => 1) => {
    const p = geo.attributes.position
    const c = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) of(p.getY(i), i).clone().multiplyScalar(k(p.getX(i), p.getZ(i))).toArray(c, i * 3)
    geo.setAttribute("color", new THREE.BufferAttribute(c, 3))
    return geo
  }
  const stave = (x: number, z: number) => 0.8 + 0.4 * hash01(Math.floor((Math.atan2(z, x) / TAU + 0.5) * 11) + 3)
  const ring = (y: number, r: number) => paint(new THREE.CylinderGeometry(r + 0.0025, r + 0.0035, 0.011, 22, 1, true).translate(0, y, 0), () => iron)
  const handle = new THREE.TorusGeometry(0.036, 0.0072, 7, 14, Math.PI).rotateZ(-Math.PI / 2).scale(1, 1.15, 1).rotateY(-Math.PI / 2).translate(0, 0.002, 0.036)
  return [
    paint(new THREE.CylinderGeometry(0.036, 0.042, 0.138, 22, 1, true), () => wood, stave),
    paint(new THREE.CylinderGeometry(0.0335, 0.0335, 0.012, 22, 1, true).scale(-1, 1, 1).translate(0, 0.064, 0), () => wood, () => 0.6),
    paint(new THREE.CircleGeometry(0.042, 18).rotateX(Math.PI / 2).translate(0, -0.069, 0), () => wood, () => 0.5),
    paint(new THREE.SphereGeometry(0.0345, 18, 5, 0, TAU, 0, Math.PI / 2).scale(1, 0.32, 1).translate(0, 0.061, 0), () => foam),
    ring(0.047, 0.0365), ring(-0.044, 0.0405), paint(handle, () => wood),
  ]
}

function merged(list: THREE.BufferGeometry[]) {
  const out = new THREE.BufferGeometry()
  const index: number[] = []
  let base = 0
  for (const g of list) {
    const n = g.attributes.position.count
    index.push(...(g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i)).map((i) => i + base))
    base += n
  }
  for (const name of Object.keys(list[0].attributes)) out.setAttribute(name, new THREE.Float32BufferAttribute(list.flatMap((g) => Array.from(g.attributes[name].array)), list[0].attributes[name].itemSize))
  out.setIndex(index)
  for (const g of list) g.dispose()
  return out
}

// ── The room, filled ─────────────────────────────────────────────────────────

type Body = { root: THREE.Object3D; rise: THREE.Vector4; fore: THREE.Vector4 }
// The same person drawn in full and drawn plainly. Only one of the two is seen and moved.
type Drawn = { root: THREE.Object3D; action: THREE.AnimationAction; mixer: THREE.AnimationMixer; head: THREE.Object3D; cup?: THREE.Object3D }
type Sitter = {
  p: Patron; full?: Drawn; plain: Drawn; now: Drawn; phase: number; pace: number
  ball: THREE.Sphere; fade: { value: number }; grip: THREE.Matrix4; fit: THREE.Matrix4; hat?: number; since: number; drawn: boolean; gone: boolean
}

export async function seatCompany(stage: Stage, company: Company, shine: number) {
  const renderer = stage.flags.optimized === false ? undefined : stage.renderer
  const group = new THREE.Group()
  group.name = "wyrm-company"
  // How near the camera is before somebody is drawn in full, in metres.
  const reach = { mobile: 0, balanced: 2.4, high: 4, ultra: 5 }[stage.tier]
  const bodies = new Map<string, Promise<Body>>()
  const body = (who: string, level: number) => {
    const key = `${who}/lod${level}`
    if (!bodies.has(key)) bodies.set(key, loadModel(served(`${figureFolder(who)}/lod${level}.glb`), renderer).then(({ scene }) => {
      scene.updateMatrixWorld(true)
      // How high up the standing body each point is, 0 at the soles and 1 at the crown, read off where it was modelled.
      const rise = new THREE.Vector4(0, 0, 0, 0)
      // And how far forward on the head, 0 at its back and 1 at the tip of the nose.
      const fore = new THREE.Vector4(0, 0, 0, 0)
      const box = new THREE.Box3().setFromObject(scene, true)
      scene.traverse((o) => {
        if (!(o instanceof THREE.SkinnedMesh) || rise.lengthSq()) return
        const e = o.skeleton.bones[0].matrixWorld.clone().multiply(o.skeleton.boneInverses[0]).multiply(o.bindMatrix).elements
        const tall = box.max.y - box.min.y
        rise.set(e[1] / tall, e[5] / tall, e[9] / tall, (e[13] - box.min.y) / tall)
        const at = o.geometry.attributes.position
        let [back, front] = [Infinity, -Infinity]
        for (let i = 0; i < at.count; i++) {
          const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
          if (x * rise.x + y * rise.y + z * rise.z + rise.w < 0.9) continue
          const q = x * e[2] + y * e[6] + z * e[10] + e[14]
          back = Math.min(back, q)
          front = Math.max(front, q)
        }
        fore.set(e[2], e[6], e[10], e[14] - back).divideScalar(front - back)
      })
      scene.traverse((o) => {
        if (!(o instanceof THREE.SkinnedMesh) || o.geometry.attributes.bare) return
        const { skinIndex: at, skinWeight: much, position } = o.geometry.attributes
        const bare = o.skeleton.bones.map((b) => (/^(Neck|Head)|Hand|ForeArm/.test(b.name) ? 1 : 0))
        const c = new Float32Array(position.count)
        for (let i = 0; i < c.length; i++) for (let k = 0; k < 4; k++) c[i] += bare[at.getComponent(i, k)] * much.getComponent(i, k)
        o.geometry.setAttribute("bare", new THREE.BufferAttribute(c, 1))
      })
      return { root: scene, rise, fore }
    }))
    return bodies.get(key)!
  }
  const room = shine > 0 ? await stage.models.lit() : null
  await Promise.all(company.flatMap((p) => (reach ? [body(p.who, 1), body(p.who, 2)] : [body(p.who, 2)])))
  if (stage.scene.userData.disposed) return () => {}
  const puppets = new Map<string, Puppet>()
  const unbind: (() => void)[] = []
  const sitters: Sitter[] = []
  const hats = new Map<Hat, Patron[]>()

  for (const [i, p] of company.entries()) {
    // Measured before anything poses it, once for each body.
    if (!puppets.has(p.who)) puppets.set(p.who, new Puppet(clone((await body(p.who, 2)).root)))
    const puppet = puppets.get(p.who)!
    const seed = hashSeed("wyrm-company", `${p.who}/${p.at.join()}`)
    const tall = p.tall ?? 1.74
    const scale = tall / puppet.tall
    const fade = { value: 0 }
    const ball = new THREE.Sphere(v(p.at[0], p.seat ? 0.72 : 0.95, p.at[1]), p.seat ? 0.92 : 1.1)
    const clip = clipFor(puppet, p, scale, seed % 9973)
    const cup = ["listen", "doze", "clap"].includes(p.does) ? undefined : hash01((seed % 9973) + 7.13) < 0.8 ? "Right" : "Left"
    const draw = async (level: number): Promise<Drawn> => {
      const made = await body(p.who, level)
      const root = clone(made.root)
      root.scale.setScalar(scale)
      root.position.set(p.at[0], -puppet.floor * scale, p.at[1])
      root.rotation.y = Math.atan2(p.to[0] - p.at[0], p.to[1] - p.at[1])
      root.updateMatrixWorld(true)
      const worn = new Map<THREE.Material, THREE.Material>()
      root.traverse((o) => {
        if (!(o instanceof THREE.SkinnedMesh)) return
        const swap = (m: THREE.Material) => {
          if (!worn.has(m)) {
            const mine = dress(m, stage, p, made, fade)
            if (room) {
              unbind.push(stage.models.reflect(mine as never, room, shine))
              // Old steel by candlelight, not a mirror for the nearest lantern.
              mine.metalness = Math.min(mine.metalness, 0.55)
              mine.roughness = Math.max(mine.roughness, 0.7)
              mine.normalScale?.setScalar(0.7)
            }
            worn.set(m, mine)
          }
          return worn.get(m)!
        }
        o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material)
        o.castShadow = o.receiveShadow = true
        o.raycast = () => {}
        // Culled by where they sit and not by the pose they were modelled in.
        o.frustumCulled = true
        o.boundingSphere = ball.clone().applyMatrix4(o.matrixWorld.clone().invert())
        o.boundingBox = new THREE.Box3().setFromCenterAndSize(o.boundingSphere.center, v(1, 1, 1).multiplyScalar(o.boundingSphere.radius * 2))
      })
      const mixer = new THREE.AnimationMixer(root)
      group.add(root)
      return { root, mixer, action: mixer.clipAction(clip).play(), head: root.getObjectByName("Head")!, cup: cup && root.getObjectByName(cup + "Hand") }
    }
    const plain = await draw(2)
    const full = reach ? await draw(1) : undefined
    const from = (name: string) => new THREE.Matrix4().compose(puppet.p(name), puppet.turned.get(name)!, puppet.bones.get(name)!.getWorldScale(v())).invert()
    const grip = new THREE.Matrix4()
    if (cup) {
      const held = puppet.mug[cup]
      const at = puppet.p(cup + "Hand").add(held.seat)
      const axes = new THREE.Matrix4().makeBasis(puppet.hand[cup][0].clone().normalize(), puppet.hand[cup][1].clone().normalize(), v())
      const up = v().setFromMatrixColumn(axes, 1)
      grip.multiplyMatrices(from(cup + "Hand"), new THREE.Matrix4().compose(at, over([v(0, 1, 0), v(0, 0, 1)], [up, puppet.hand[cup][0].clone().negate()]), v(1, 1, 1).divideScalar(scale).multiplyScalar(tall < 1.3 ? 0.85 : 1)))
    }
    const h = puppet.head
    const fit = from("Head").multiply(new THREE.Matrix4().compose(h.middle, new THREE.Quaternion(), h.half.clone().multiply(v(1.03, 1.03, 1.03))))
    if (p.hat) hats.set(p.hat.is, [...(hats.get(p.hat.is) ?? []), p])
    sitters.push({ p, plain, full, now: plain, phase: hash01(seed % 7919) * clip.duration, pace: 0.9 + 0.2 * hash01((seed % 7919) + 5), ball, fade, grip, fit, hat: p.hat && hats.get(p.hat.is)!.length - 1, since: 9, drawn: false, gone: false })
    // Let the page breathe between a few of them.
    if (i % 8 === 7) await new Promise((done) => setTimeout(done))
  }

  const nap = await new THREE.TextureLoader().loadAsync(served("/stage/textures/plaster-lime-normal.jpg"))
  nap.wrapS = nap.wrapT = THREE.RepeatWrapping
  const felt = new THREE.MeshStandardMaterial({ normalMap: nap, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.98, side: THREE.DoubleSide })
  const layer = (geo: THREE.BufferGeometry, material: THREE.Material, count: number, name: string) => {
    const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, count))
    mesh.name = name
    mesh.count = count
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.raycast = () => {}
    group.add(mesh)
    return mesh
  }
  const worn = new Map([...hats].map(([is, list]) => {
    const mesh = layer(merged(HATS[is]()), felt, list.length, `wyrm-${is}`)
    list.forEach((p, i) => mesh.setColorAt(i, new THREE.Color(p.hat!.dye).multiplyScalar(0.9)))
    return [is, mesh]
  }))
  const cups = sitters.filter((s) => s.plain.cup)
  const mugs = layer(merged(tankard()), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }), cups.length, "wyrm-mugs")
  // Something soft under every seat and pair of boots, where the room's lamps throw no shadow.
  const matrix = new THREE.Matrix4()
  const gone = new THREE.Matrix4().makeScale(0, 0, 0)
  const [frustum, view, eye] = [new THREE.Frustum(), new THREE.Matrix4(), v()]
  let clock = 0
  let first = 3
  const hushed = new Set<THREE.Object3D>()
  const holders = new Map<string, THREE.Object3D>()
  let since = 9
  const hush = () => {
    for (const c of stage.cast) {
      if (!holders.get(c.id)?.parent) {
        const holder = stage.scene.getObjectByName(`holder:${c.id}`)
        if (!holder) continue
        holders.set(c.id, holder)
      }
      const far = Math.hypot(c.x - eye.x, c.z - eye.z) > company.quiet!
      holders.get(c.id)!.traverse((o) => {
        if (far && o.castShadow) {
          o.castShadow = false
          hushed.add(o)
        } else if (!far && hushed.delete(o)) o.castShadow = true
      })
    }
  }
  const update = (dt: number) => {
    clock += dt
    since += dt
    const camera = stage.camera
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    eye.copy(camera.position)
    const aim = camera.getWorldDirection(v())
    const cast = stage.cast.filter((c) => stage.isOnStage(c.id))
    if (company.quiet && since > 0.2) {
      since = 0
      hush()
    }
    for (const [n, s] of sitters.entries()) {
      const [x, z] = s.p.at
      // Someone the story has put on this very spot takes it.
      const taken = cast.some((c) => Math.hypot(c.x - x, c.z - z) < 0.42)
      // Whoever sits right under the lens would fill it. The view is cleared of them, as the game clears its own crowd.
      const [px, pz] = [x - eye.x, z - eye.z]
      const ahead = px * aim.x + pz * aim.z
      const beside = Math.abs(px * aim.z - pz * aim.x)
      const blocks = eye.y < 3 && ahead > -0.35 && ahead < 1.25 && beside < 0.42 + 0.35 * Math.max(0, ahead)
      const want = taken || blocks ? 1 : 0
      s.fade.value = first > 0 || !stage.motion ? want : THREE.MathUtils.clamp(s.fade.value + Math.sign(want - s.fade.value) * dt * 4, 0, 1)
      const shown = s.fade.value < 1
      s.since += dt
      const seen = shown && frustum.intersectsSphere(s.ball)
      // Far off, a plainer body and half the frames are enough.
      const off = eye.distanceTo(s.ball.center)
      const far = off > 4.5
      const now = s.full && off < (s.now === s.full ? reach + 0.4 : reach) ? s.full : s.plain
      const swapped = now !== s.now
      s.now = now
      s.plain.root.visible = shown && now === s.plain
      if (s.full) s.full.root.visible = shown && now === s.full
      // A hat and a mug go with whoever wears and holds them.
      const hide = s.fade.value > 0.5
      const turned = hide !== s.gone
      s.gone = hide
      if (first > 0 || turned || (seen && (!far || !s.drawn || swapped || s.since > 1 / 26))) {
        now.action.time = (s.phase + clock * s.pace) % now.action.getClip().duration
        now.mixer.update(0)
        now.root.updateMatrixWorld(true)
        s.since = -0.004 * (n % 3)
        if (s.hat !== undefined) {
          const mesh = worn.get(s.p.hat!.is)!
          mesh.setMatrixAt(s.hat, hide ? gone : matrix.multiplyMatrices(now.head.matrixWorld, s.fit))
          mesh.instanceMatrix.needsUpdate = true
        }
        if (now.cup) {
          mugs.setMatrixAt(cups.indexOf(s), hide ? gone : matrix.multiplyMatrices(now.cup.matrixWorld, s.grip))
          mugs.instanceMatrix.needsUpdate = true
        }
      }
      s.drawn = seen
    }
    first--
  }
  stage.world.add(group)
  stage.scenery = { update }
  update(0)
  return () => {
    stage.scenery = undefined
    for (const o of hushed) o.castShadow = true
    group.removeFromParent()
    for (const off of unbind) off()
    for (const { root, mixer } of sitters.flatMap((s) => (s.full ? [s.full, s.plain] : [s.plain]))) {
      mixer.uncacheRoot(root)
      root.traverse((o) => { if (o instanceof THREE.SkinnedMesh) { o.skeleton.dispose(); for (const m of [o.material].flat()) m.dispose() } })
    }
    for (const mesh of [...worn.values(), mugs]) { mesh.geometry.dispose(); mesh.dispose() }
    ;(mugs.material as THREE.Material).dispose()
    felt.dispose()
    nap.dispose()
    for (const made of bodies.values()) void made.then(({ root }) => disposeObject(root)).catch(() => {})
  }
}

// ── Who is in tonight ────────────────────────────────────────────────────────

const STOOL = 0.46
// Homespun, dyed with what grows about the town: weld, madder, woad, walnut and moss.
const DYE = { rust: "#7c4730", ochre: "#96733a", moss: "#565e3f", walnut: "#5b4330", woad: "#4a5a6b", plum: "#5c3f48", oat: "#9c8c72", slate: "#56565a", brick: "#74402f", sage: "#707762", tan: "#8c6a45", dark: "#3c342c" }
const HAIR = { black: "#1c1613", brown: "#4a3020", chestnut: "#6b3a20", sand: "#a88455", grey: "#8b857c", red: "#8a3f1c" }

export const EVENING: Patron[] = [
  // The long table by the fire. The merchant who laughs at its north side is the story's own.
  { who: "teamster-tunic", at: [-3.4, 1.15], to: [-3.4, 0.4], eye: [-2.8, 1.12], does: "talk", seat: STOOL, edge: 0.325, coat: DYE.brick, legs: DYE.dark, tall: 1.78 },
  { who: "townsman", at: [-2.8, 1.12], to: [-2.75, 0.4], eye: [-3.4, 1.15], does: "laugh", seat: STOOL, edge: 0.295, coat: DYE.moss, hair: HAIR.chestnut },
  // Two have left its near side and stand to hear the bard, so from the door the fire shows between the rest.
  { who: "oak-warden", at: [-3.9, 3.14], to: [-5, 2.3], eye: [-3.95, 2.45], does: "clap" },
  { who: "merchant", at: [-3.62, -2.1], to: [-2.9, -1.7], eye: [-2.82, -2.4], does: "stand", coat: DYE.woad, tall: 1.7, hat: { is: "cap", dye: "#4d2a2c" } },
  { who: "teamster", at: [-3.2, -0.4], to: [-3.2, 0.4], eye: [-2.6, -0.42], does: "sup", seat: STOOL, edge: 0.375, coat: DYE.slate },
  { who: "townswoman", at: [-2.61, -0.41], to: [-2.6, 0.4], eye: [-3.4, 1.15], does: "laugh", seat: STOOL, edge: 0.385, coat: DYE.ochre, hair: HAIR.red, tall: 1.64 },
  { who: "dwarf-warden", at: [-1.05, 0.42], to: [-2.4, 0.4], eye: [-2, -0.42], does: "toast", seat: 0.5, edge: 0.35, tall: 1.4 },
  // The table in the middle, about the old farmer.
  { who: "townswoman", at: [0.06, 1.12], to: [0.8, 1.12], eye: [0.8, 2.62], does: "listen", seat: STOOL, edge: 0.34, coat: DYE.woad, hair: HAIR.chestnut, tall: 1.62 },
  { who: "caravan-guard-b", at: [0.8, 0.46], to: [0.8, 1.5], eye: [0.06, 1.12], does: "talk", seat: STOOL, edge: 0.34, tall: 1.72 },
  { who: "halfling-wayfarer", at: [0.06, 1.84], to: [0.8, 1.84], eye: [0.8, 2.62], does: "toast", seat: 0.56, edge: 0.32, tall: 1.12 },
  { who: "townsman", at: [1.54, 1.99], to: [0.8, 1.99], eye: [1.6, 1.42], does: "laugh", seat: STOOL, edge: 0.34, coat: DYE.rust, legs: DYE.walnut, hair: HAIR.black, hat: { is: "brim", dye: "#5a4a38" } },
  // The table by the west windows, near the bard.
  { who: "teamster-tunic", at: [-2.6, 4.34], to: [-2.6, 3.2], eye: [-1.85, 3.72], does: "sup", seat: STOOL, edge: 0.34, coat: DYE.sage, hair: HAIR.sand, hat: { is: "cap", dye: "#54402c" } },
  { who: "townsman", at: [-3.32, 3.66], to: [-2.6, 3.66], does: "doze", seat: STOOL, edge: 0.34, coat: DYE.plum, hair: HAIR.brown, tall: 1.72 },
  { who: "merchant", at: [-1.88, 3.62], to: [-2.6, 3.62], eye: [-2.6, 4.34], does: "talk", seat: STOOL, edge: 0.34, coat: DYE.moss, tall: 1.72 },
  { who: "caravan-guard-a", at: [-1.9, 3.0], to: [-2.6, 3], eye: [-5, 2.3], does: "sup", seat: STOOL, edge: 0.34, tall: 1.8 },
  // Along the window wall, on a bench, with a table of their own.
  { who: "teamster", at: [-6.62, 2.86], to: [-5.9, 2.9], eye: [-5, 2.3], does: "toast", seat: STOOL, edge: 0.31, coat: DYE.woad, tall: 1.8 },
  { who: "townsman", at: [-6.62, 3.5], to: [-5.9, 3.5], eye: [-5, 2.3], does: "toast", seat: STOOL, edge: 0.31, coat: DYE.oat, legs: DYE.moss, hair: HAIR.sand, hat: { is: "cap", dye: "#6a2f24" } },
  { who: "oak-warden", at: [-6.62, 4.14], to: [-5.9, 4.1], eye: [-5.28, 3.85], does: "sup", seat: STOOL, edge: 0.31, coat: DYE.brick, tall: 1.74 },
  { who: "townswoman", at: [-5.28, 3.18], to: [-5.95, 3.2], eye: [-6.62, 2.86], does: "laugh", seat: STOOL, edge: 0.31, coat: DYE.rust, hair: HAIR.sand, tall: 1.63, hat: { is: "kerchief", dye: "#8d5038" } },
  { who: "teamster-tunic", at: [-5.28, 3.86], to: [-5.95, 3.8], eye: [-6.62, 3.5], does: "talk", seat: STOOL, edge: 0.31, coat: DYE.walnut, hair: HAIR.brown },
  // The settle by the door.
  { who: "halfling-wayfarer", at: [-1.36, 4.63], to: [-1.3, 3], eye: [-0.74, 4.63], does: "back", seat: 0.45, tall: 1.08, coat: DYE.ochre },
  { who: "merchant", at: [-0.72, 4.63], to: [-0.8, 3], eye: [-1.36, 4.63], does: "back", seat: 0.45, coat: DYE.slate, hair: HAIR.brown, tall: 1.76, hat: { is: "brim", dye: "#3f3a34" } },
  // The table between the bar and the fire.
  { who: "townsman", at: [0.31, -0.72], to: [1.3, -0.72], eye: [0.98, -1.42], does: "sup", seat: STOOL, edge: 0.34, coat: DYE.plum, hair: HAIR.brown },
  { who: "teamster", at: [0.98, -1.42], to: [0.98, -0.72], eye: [1.62, -0.02], does: "laugh", seat: STOOL, edge: 0.34, coat: DYE.moss, tall: 1.76 },
  { who: "townswoman", at: [1.64, -1.42], to: [1.64, -0.72], eye: [0.98, -1.42], does: "talk", seat: STOOL, edge: 0.34, coat: DYE.sage, hair: HAIR.chestnut, tall: 1.65 },
  { who: "dwarf-warden", at: [1.62, -0.02], to: [1.62, -0.72], eye: [1.64, -1.42], does: "sup", seat: 0.5, edge: 0.34, tall: 1.36, hair: HAIR.red, hat: { is: "cap", dye: "#3c4a34" } },
  { who: "teamster-tunic", at: [0.98, -0.02], to: [0.98, -0.72], eye: [1.62, -0.02], does: "listen", seat: STOOL, edge: 0.34, coat: DYE.slate, hair: HAIR.sand },
  // The settle by the south window.
  { who: "townsman", at: [2.08, 4.63], to: [2.16, 3], eye: [2.72, 4.63], does: "back", seat: 0.45, coat: DYE.ochre, legs: DYE.dark, hair: HAIR.grey, hat: { is: "cap", dye: "#6b5a3c" } },
  { who: "teamster-tunic", at: [2.72, 4.63], to: [2.64, 3], eye: [2.08, 4.63], does: "back", seat: 0.45, coat: DYE.moss, hair: HAIR.black },
  // At the bar.
  { who: "merchant", at: [-2.2, -2.42], to: [-2.2, -3.4], eye: [-1.45, -2.4], does: "lean", edge: 0.42, tall: 1.75 },
  { who: "teamster", at: [-1.45, -2.4], to: [-1.52, -3.4], eye: [-2.2, -2.42], does: "lean", edge: 0.44, coat: DYE.rust, tall: 1.79 },
  { who: "oak-warden", at: [-2.82, -2.4], to: [-2.7, -3.4], eye: [-2.2, -2.42], does: "lean", edge: 0.44, coat: DYE.walnut, tall: 1.77 },
  { who: "elf-fighter", at: [0.45, -2.42], to: [0.5, -3.4], eye: [0.9, -3.72], does: "lean", edge: 0.42, tall: 1.84 },
  { who: "guard", at: [1.4, -2.42], to: [1.2, -3.4], eye: [2.05, -2.42], does: "lean", edge: 0.42, tall: 1.82 },
  { who: "elf-archer", at: [2.05, -2.42], to: [2, -3.4], eye: [1.4, -2.42], does: "lean", edge: 0.42, tall: 1.76 },
  // Who keeps the mugs full while Bram is with his guests.
  { who: "townswoman", at: [0.95, -3.86], to: [0.9, -2.6], eye: [0.45, -2.42], does: "serve", edge: 0.38, coat: DYE.oat, hair: HAIR.brown, tall: 1.67 },
  // On their feet about the casks, before the bard and at the fire.
  { who: "townswoman", at: [-1.72, -1.2], to: [-1.2, -1.6], eye: [-0.7, -1.15], does: "stand", coat: DYE.brick, hair: HAIR.sand, tall: 1.65 },
  { who: "teamster-tunic", at: [-0.7, -1.12], to: [-1.2, -1.6], eye: [-1.72, -1.2], does: "stand", coat: DYE.moss, hair: HAIR.black, hat: { is: "brim", dye: "#6b563c" } },
  { who: "teamster-tunic", at: [-4.3, 1.6], to: [-5, 2.3], eye: [-3.95, 2.45], does: "clap", coat: DYE.woad, hair: HAIR.brown, tall: 1.77, hat: { is: "brim", dye: "#4a3a2c" } },
  { who: "townswoman", at: [-3.95, 2.45], to: [-5, 2.3], eye: [-4.3, 1.6], does: "clap", coat: DYE.moss, hair: HAIR.chestnut, tall: 1.66 },
  { who: "teamster", at: [2.24, 0.62], to: [1.5, 1.5], eye: [1.62, -0.02], does: "stand", coat: DYE.sage, tall: 1.8 },
  { who: "oak-warden", at: [-4.72, -1.62], to: [-6, -0.8], eye: [-5.6, -0.5], does: "back", seat: STOOL, coat: DYE.slate, tall: 1.73 },
]

// The morning after: a few early risers, the bar all but empty.
export const EARLY: Patron[] = [
  { who: "oak-warden", at: [-3.4, 1.15], to: [-3.4, 0.4], eye: [-2.2, 1.12], does: "sup", seat: STOOL, edge: 0.325 },
  { who: "teamster-tunic", at: [-2.2, 1.12], to: [-2.2, 0.4], eye: [-3.4, 1.15], does: "listen", seat: STOOL, edge: 0.295, coat: DYE.sage },
  { who: "townswoman", at: [0.8, 0.46], to: [0.8, 1.5], eye: [0.06, 1.12], does: "talk", seat: STOOL, edge: 0.34, coat: DYE.woad, tall: 1.64 },
  { who: "townsman", at: [0.06, 1.12], to: [0.8, 1.12], eye: [0.8, 0.46], does: "sup", seat: STOOL, edge: 0.34, coat: DYE.moss },
  { who: "merchant", at: [1.5, -2.42], to: [1.4, -3.4], eye: [0.95, -3.86], does: "lean", edge: 0.42, coat: DYE.woad },
  { who: "townswoman", at: [0.95, -3.86], to: [0.9, -2.6], eye: [1.5, -2.4], does: "serve", edge: 0.38, coat: DYE.oat, tall: 1.67 },
]
