// The one-handed sword cut, posed on a figure's own skeleton from the key poses in plans/sword-cut.md.
//
//   pnpm exec tsx asset-library/pipeline/reclip.ts Swing cut thalbern-hand-sculpt
//
// The trunk of each key pose is the library's own Sword_Attack at the moment that suits it. The arms are aimed, and the
// legs are solved to feet placed on the ground: the left foot stays where it is, and the right passes it and comes back.
// The hips carry the step, so the figure moves forward inside its own frame and the stage has nothing to add.
import type { Document, Node } from "@gltf-transform/core"
import { MathUtils, Object3D, Quaternion, type Vector3 } from "three"
import { basis, curve, line, plane, RAD, trailing, V } from "./posing"
import { reader, retarget } from "./retarget"

const FPS = 60
const LONG = 1.25
// When the edge meets the foe, in seconds: figure.json's `lands`.
export const CUT_LANDS = 0.45

// Directions are in the figure's frame: x to its left, y up, z ahead.
// `from` is the second of the library's clip the trunk is taken from. `yaw` turns the chest further, in degrees.
type Trunk = { t: number; from: number; yaw?: number }
const HIPS: Trunk[] = [
  { t: 0, from: 0 },
  { t: 0.22, from: 0.25 },
  { t: 0.39, from: 0.4 },
  { t: 0.5, from: 0.45 },
  { t: 0.62, from: 0.45 },
  { t: 1.05, from: 0 },
  { t: LONG, from: 0 },
]
const CHEST: Trunk[] = [
  { t: 0, from: 0 },
  { t: 0.29, from: 0.25 },
  { t: 0.45, from: 0.4, yaw: -20 },
  { t: 0.55, from: 0.45, yaw: -34 },
  { t: 0.66, from: 0.45, yaw: -30 },
  { t: 1.08, from: 0 },
  { t: LONG, from: 0 },
]
type Aim = { t: number; up?: number[]; fore?: number[]; blade?: number[] }
// The elbow leads and the blade trails behind it, till the forearm throws it round into the blow.
const SWORD: Aim[] = [
  { t: 0 },
  { t: 0.3, up: [-0.72, 0.3, -0.62], fore: [0.2, 0.86, 0.3], blade: [-0.1, 0.45, -0.89] },
  { t: 0.38, up: [-0.8, -0.1, 0.3], fore: [-0.5, 0.65, 0.35], blade: [-0.75, 0.1, -0.65] },
  { t: 0.45, up: [0.1, -0.5, 0.86], fore: [0.4, 0, 0.91], blade: [-0.55, 0.2, 0.81] },
  { t: 0.55, up: [0.35, -0.75, 0.55], fore: [0.97, 0, 0.2], blade: [0.35, -0.05, 0.93] },
  { t: 0.66, up: [0.32, -0.8, 0.5], fore: [0.95, -0.05, 0.25], blade: [0.3, -0.1, 0.94] },
  { t: 1.08 },
  { t: LONG },
]
const OFF: Aim[] = [
  { t: 0 },
  { t: 0.28, up: [0.28, -0.72, 0.64], fore: [-0.3, 0.2, 0.93] },
  { t: 0.45, up: [0.45, -0.88, -0.05], fore: [-0.45, 0.05, 0.9] },
  { t: 0.66, up: [0.45, -0.88, -0.05], fore: [-0.42, 0.08, 0.9] },
  { t: 1.06 },
  { t: LONG },
]
// Whoever has a torch in that hand holds it out from their head instead, and upright.
const TORCH: Aim[] = [
  { t: 0 },
  { t: 0.28, up: [0.72, -0.6, 0.34], fore: [0.3, 0.2, 0.93] },
  { t: 0.45, up: [0.85, -0.5, 0.1], fore: [0.42, 0.25, 0.87] },
  { t: 0.66, up: [0.85, -0.52, 0.1], fore: [0.42, 0.22, 0.88] },
  { t: 1.06 },
  { t: LONG },
]
// How far ahead the hips go, and how far they sink, in the height of the hips.
const AHEAD: [number, number][] = [[0, 0], [0.15, -0.02], [0.43, 0.38], [0.52, 0.42], [0.66, 0.41], [1.02, 0], [LONG, 0]]
const SINK: [number, number][] = [[0, 0], [0.22, 0.02], [0.45, 0.1], [0.55, 0.11], [0.66, 0.1], [0.85, 0.045], [1.05, 0], [LONG, 0]]
// The right foot is off the ground from the first to the second, each way, and passes the left by this much.
const OUT = [0.18, 0.43]
const BACK = [0.68, 1.02]
const PAST = 0.34
const LIFT = 0.1
// It comes down pointing more ahead than it stands ready, in degrees, and nearer the line he cuts along.
const AIMED = 38
const INWARD = 0.07
const LOOK: [number, number][] = [[0, 0], [0.28, 0.8], [0.45, 0.9], [0.66, 0.9], [1.06, 0], [LONG, 0]]
// A forearm rolled further than this wrings its bracer.
const ROLLED = 132 * RAD
// The furthest a wrist bends to hold a torch upright.
const WRIST = 35 * RAD
const SPINE = ["Spine", "Spine1", "Spine2", "Neck", "Head", "LeftShoulder", "RightShoulder"]

const turns = (keys: { t: number; q: Quaternion }[]) => {
  const own = keys.map((k) => ({ t: k.t, q: k.q.clone() }))
  for (let i = 1; i < own.length; i++) if (own[i].q.dot(own[i - 1].q) < 0) own[i].q.set(-own[i].q.x, -own[i].q.y, -own[i].q.z, -own[i].q.w)
  const c = curve(own.map((k) => ({ t: k.t, v: k.q.toArray() })))
  return (t: number) => new Quaternion().fromArray(c(t)).normalize()
}

/** Puts the cut on the figure as its clip `name`, which must not be there already. `torch`: where the
 * flame of one in its left hand is, in the hand's own frame.
 * Null when it has no such skeleton. */
export function cut(doc: Document, library: Document, name: string, torch?: readonly number[]): number | null {
  const skin = doc.getRoot().listSkins()[0]
  if (!skin) return null
  if (retarget(doc, [{ library, clip: "Sword_Attack", from: 0, to: 0.6 }], name) === null) return null
  const clip = doc.getRoot().listAnimations().find((a) => a.getName() === name)
  if (!clip) return null
  const read = reader(clip)

  // The skeleton as three's own objects, with every node above it.
  const nodes = new Map<Object3D, Node>()
  const made = new Map<Node, Object3D>()
  const make = (node: Node): Object3D => {
    const had = made.get(node)
    if (had) return had
    const o = new Object3D()
    o.position.fromArray(node.getTranslation())
    o.quaternion.fromArray(node.getRotation())
    o.scale.fromArray(node.getScale())
    made.set(node, o)
    nodes.set(o, node)
    const up = node.getParentNode()
    if (up) make(up).add(o)
    return o
  }
  const bones = new Map(skin.listJoints().map((j) => [j.getName().replace(/^mixamorig:?|^.*:/, ""), make(j)]))
  const bone = (n: string) => {
    const b = bones.get(n)
    if (!b) throw new Error(`no ${n} to pose a cut on`)
    return b
  }
  let root = bone("Hips")
  while (root.parent) root = root.parent
  const at = (n: string) => bone(n).getWorldPosition(V())
  const world = (n: string) => bone(n).getWorldQuaternion(new Quaternion())
  const setWorld = (n: string, q: Quaternion) => {
    const b = bone(n)
    b.quaternion.copy((b.parent as Object3D).getWorldQuaternion(new Quaternion()).invert().multiply(q)).normalize()
    b.updateMatrixWorld(true)
  }
  const spin = (n: string, q: Quaternion) => setWorld(n, world(n).premultiply(q))
  const between = (a: Vector3, b: Vector3) => new Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize())
  const put = (t: number) => {
    for (const [o, node] of nodes) {
      o.position.fromArray(read(node, "translation", t))
      o.quaternion.fromArray(read(node, "rotation", t))
    }
    root.updateMatrixWorld(true)
  }
  // How each bone lies at rest, for the two that only share a twist.
  root.updateMatrixWorld(true)
  const lowest = () => Math.min(at("LeftToeBase").y, at("RightToeBase").y)
  const ground = lowest()
  const headRest = world("Head").invert()
  const rest = new Map([...bones].map(([n, b]) => [n, b.quaternion.clone()]))
  // The way a blade runs out of the fist: across the knuckles, square to the hand (weaponcheck.ts holds it so).
  const along = at("RightHandMiddle1").sub(at("RightHand")).normalize()
  const across = at("RightHandIndex1").sub(at("RightHandPinky1"))
  const blade = across.addScaledVector(along, -across.dot(along)).normalize().applyQuaternion(world("RightHand").invert())

  // The trunk at each of its keys, read off the library's clip.
  const trunk = (keys: Trunk[], names: string[]) =>
    new Map(
      names.map((n) => [
        n,
        turns(
          keys.map(({ t, from, yaw }) => {
            put(from)
            if (n === "Spine1" && yaw) spin("Spine1", new Quaternion().setFromAxisAngle(V([0, 1, 0]), yaw * RAD))
            return { t, q: bone(n).quaternion.clone() }
          })
        ),
      ])
    )
  const hips = trunk(HIPS, ["Hips"])
  const spine = trunk(CHEST, SPINE)

  // How it stands ready: where it starts from and comes back to.
  put(0)
  // The clip scaled to this figure can stand it a little in or over the ground, so its toes are put where they rest.
  const hipsUp = bone("Hips").parent as Object3D
  bone("Hips").position.copy(hipsUp.worldToLocal(at("Hips").add(V([0, ground - lowest(), 0]))))
  root.updateMatrixWorld(true)
  const ready = new Map([...bones].map(([n, b]) => [n, { q: b.quaternion.clone(), p: b.position.clone() }]))
  const trail = trailing(bones, root)
  const stood = at("Hips")
  const high = stood.y - ground
  const way = (a: string, b: string) => at(b).sub(at(a)).normalize()
  const readyAim = { up: way("RightArm", "RightForeArm"), fore: way("RightForeArm", "RightHand"), blade: blade.clone().applyQuaternion(world("RightHand")) }
  // Which way a knee stands off the line from hip to ankle, and how its thigh and shin lie in that plane.
  const bend = (side: string) => {
    const [thigh, shin, line] = [way(`${side}UpLeg`, `${side}Leg`), way(`${side}Leg`, `${side}Foot`), way(`${side}UpLeg`, `${side}Foot`)]
    const pole = thigh.clone().addScaledVector(line, -thigh.dot(line)).normalize()
    return { pole, thigh: plane(thigh, pole).invert().multiply(world(`${side}UpLeg`)), shin: plane(shin, pole).invert().multiply(world(`${side}Leg`)) }
  }
  const foot = (side: string) => ({ ankle: at(`${side}Foot`), turn: world(`${side}Foot`), toe: at(`${side}ToeBase`), ...bend(side) })
  const feet = { Left: foot("Left"), Right: foot("Right") }
  // An elbow is a hinge: how it lies in the upper arm is the ready pose's, and is kept.
  const upNow = readyAim.up.clone()
  const inv = world("RightArm").invert()
  const elbow = {
    up: upNow.clone().applyQuaternion(inv),
    hinge: upNow.clone().cross(readyAim.fore).normalize().applyQuaternion(inv),
    bend: upNow.angleTo(readyAim.fore),
    fore: bone("RightForeArm").quaternion.clone(),
  }
  const aim = (a: number[] | undefined, still: Vector3) => (a ? V(a).normalize() : still.clone())
  const [ahead, sink, look] = [line(AHEAD), line(SINK), line(LOOK)]
  const step = feet.Left.toe.z + PAST - feet.Right.toe.z
  const swing = (t: number, [a, b]: number[]) => MathUtils.smootherstep(t, a, b)
  const air = (t: number, [a, b]: number[]) => (t > a && t < b ? Math.sin((Math.PI * (t - a)) / (b - a)) ** 2 : 0)

  // The body at a time, before its arms and legs.
  const trunkAt = (t: number) => {
    for (const [n, r] of ready) {
      bone(n).quaternion.copy(r.q)
      bone(n).position.copy(r.p)
    }
    for (const [n, q] of [...hips, ...spine]) bone(n).quaternion.copy(q(t))
    const body = stood.clone().add(V([0, -sink(t) * high, ahead(t) * high]))
    const above = bone("Hips").parent as Object3D
    above.updateWorldMatrix(true, false)
    bone("Hips").position.copy(above.worldToLocal(body))
    root.updateMatrixWorld(true)
  }
  // Each arm is posed at its keys and carried between them joint by joint, so no elbow or wrist bends past its keys and
  // the hand goes round on the arc of the arm.
  const hold = (key: Aim) => {
    trunkAt(key.t)
    if (!key.up) return
    const [u, f, want] = [aim(key.up, readyAim.up), aim(key.fore, readyAim.fore), aim(key.blade, readyAim.blade)]
    setWorld("RightArm", basis(u, u.clone().cross(f).normalize()).multiply(basis(elbow.up, elbow.hinge).invert()))
    bone("RightForeArm").quaternion.copy(new Quaternion().setFromAxisAngle(elbow.hinge, u.angleTo(f) - elbow.bend).multiply(elbow.fore))
    root.updateMatrixWorld(true)
    // The hand is set whole: the blade where it is asked, the knuckles as near the forearm's line as the grip lets them.
    const arm = way("RightForeArm", "RightHand")
    const knuckles = arm.clone().addScaledVector(want, -arm.dot(want)).normalize()
    spin("RightHand", between(blade.clone().applyQuaternion(world("RightHand")), want))
    const now = way("RightHand", "RightHandMiddle1")
    now.addScaledVector(want, -now.dot(want)).normalize()
    spin("RightHand", new Quaternion().setFromAxisAngle(want, Math.atan2(now.clone().cross(knuckles).dot(want), now.dot(knuckles))))
  }
  const own = (n: string) => bone(n).quaternion.clone()
  const wristAxis = bone("RightHand").position.clone().normalize()
  const rolling = (a: number) => new Quaternion().setFromAxisAngle(wristAxis, a)
  let rolled = 0
  const held = SWORD.map((key) => {
    hold(key)
    // Read on from the key before, so a roll past half a turn is not taken for one the other way.
    rolled += Math.atan2(Math.sin(twist("Right") - rolled), Math.cos(twist("Right") - rolled))
    const bend = way("RightArm", "RightForeArm").angleTo(way("RightForeArm", "RightHand"))
    return { t: key.t, arm: own("RightArm"), bend, roll: MathUtils.clamp(rolled, -ROLLED, ROLLED), bent: rolling(-rolled).multiply(own("RightHand")) }
  })
  const sword = { arm: turns(held.map((k) => ({ t: k.t, q: k.arm }))), bend: line(held.map((k) => [k.t, k.bend])), roll: line(held.map((k) => [k.t, k.roll])), bent: turns(held.map((k) => ({ t: k.t, q: k.bent }))) }
  const flung = (torch ? TORCH : OFF).map((key) => {
    trunkAt(key.t)
    if (key.up) {
      spin("LeftArm", between(way("LeftArm", "LeftForeArm"), aim(key.up, V())))
      spin("LeftForeArm", between(way("LeftForeArm", "LeftHand"), aim(key.fore, V())))
      if (torch) upright(torch)
    }
    return { t: key.t, arm: own("LeftArm"), fore: own("LeftForeArm"), hand: own("LeftHand") }
  })
  const off = { hand: turns(flung.map((k) => ({ t: k.t, q: k.hand }))), arm: turns(flung.map((k) => ({ t: k.t, q: k.arm }))), fore: turns(flung.map((k) => ({ t: k.t, q: k.fore }))) }

  const count = Math.round(LONG * FPS) + 1
  const times = new Float32Array(count)
  const tracks = new Map([...bones.keys()].filter((n) => !/^Lid/.test(n)).map((n) => [n, new Float32Array(count * 4)]))
  const places = new Float32Array(count * 3)
  const last = new Map<string, Quaternion>()

  for (let i = 0; i < count; i++) {
    const t = Math.min(i / FPS, LONG)
    times[i] = t
    trunkAt(t)
    const face = V([0, 0, 1]).applyQuaternion(world("Head").multiply(headRest))
    spin("Head", new Quaternion().slerp(between(face, V([0, -0.05, 1])), look(t)))
    bone("RightArm").quaternion.copy(sword.arm(t))
    bone("RightForeArm").quaternion.copy(new Quaternion().setFromAxisAngle(elbow.hinge, sword.bend(t) - elbow.bend).multiply(elbow.fore))
    bone("RightHand").quaternion.copy(rolling(sword.roll(t)).multiply(sword.bent(t)))
    bone("LeftArm").quaternion.copy(off.arm(t))
    bone("LeftForeArm").quaternion.copy(off.fore(t))
    if (torch) bone("LeftHand").quaternion.copy(off.hand(t))
    root.updateMatrixWorld(true)

    // The left foot stays, and its heel comes up as the hips go over it. The right is carried past it and back.
    const gone = swing(t, OUT) - swing(t, BACK)
    const up = air(t, OUT) + air(t, BACK) * 0.7
    const heel = MathUtils.clamp(ahead(t) / 0.42, 0, 1) * 32 * RAD
    const toeOff = (air(t, OUT) * (t < 0.3 ? 1 : 0.4)) * 25 * RAD
    leg("Left", V(), heel)
    leg("Right", V([gone * INWARD, up * LIFT, gone * step]), toeOff, gone * AIMED * RAD)
    trail()
    for (const side of ["Left", "Right"]) helpers(side)

    for (const [n, out] of tracks) {
      const q = bone(n).quaternion.clone()
      const before = last.get(n)
      if (before && before.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w)
      last.set(n, q)
      q.toArray(out, i * 4)
    }
    bone("Hips").position.toArray(places, i * 3)
  }

  // The hand rolled about the forearm till its torch is as near upright as that takes it, then bent the rest of the way.
  function upright(torch: readonly number[]) {
    const points = () => V(torch).normalize().applyQuaternion(world("LeftHand"))
    const arm = way("LeftForeArm", "LeftHand")
    const flat = (v: Vector3) => v.addScaledVector(arm, -v.dot(arm)).normalize()
    const [now, up] = [flat(points()), flat(V([0, 1, 0]))]
    spin("LeftHand", new Quaternion().setFromAxisAngle(arm, Math.atan2(now.clone().cross(up).dot(arm), now.dot(up))))
    const rest = between(points(), V([0.1, 1, 0.1]))
    const angle = 2 * Math.acos(Math.min(1, Math.abs(rest.w)))
    spin("LeftHand", new Quaternion().slerp(rest, Math.min(1, WRIST / Math.max(angle, 1e-6))))
  }
  function twist(side: string) {
    const delta = bone(`${side}Hand`).quaternion.clone().multiply((rest.get(`${side}Hand`) as Quaternion).clone().invert())
    const axis = bone(`${side}Hand`).position.clone().normalize()
    const a = 2 * Math.atan2(V([delta.x, delta.y, delta.z]).dot(axis), delta.w)
    return Math.atan2(Math.sin(a), Math.cos(a))
  }
  // The bones that share the shoulder's turn and the forearm's (pilot.ts).
  function helpers(side: string) {
    bones.get(`${side}ArmHalf`)?.quaternion.copy(rest.get(`${side}Arm`) as Quaternion).slerp(bone(`${side}Arm`).quaternion, 0.5)
    const roll = bones.get(`${side}ForeArmRoll`)
    if (roll) roll.quaternion.setFromAxisAngle(bone(`${side}Hand`).position.clone().normalize(), MathUtils.clamp(twist(side), -110 * RAD, 110 * RAD) * 0.75).multiply(rest.get(`${side}ForeArmRoll`) as Quaternion)
  }
  // A leg bent to where its foot is wanted, the knee over the toes. The foot tips about its ball by `tip`.
  function leg(side: "Left" | "Right", move: Vector3, tip: number, aimed = 0) {
    const f = feet[side]
    const yaw = new Quaternion().setFromAxisAngle(V([0, 1, 0]), aimed)
    const across = f.toe.clone().sub(f.ankle).setY(0).normalize().applyQuaternion(yaw)
    across.set(across.z, 0, -across.x)
    const by = new Quaternion().setFromAxisAngle(across, tip).multiply(yaw)
    const to = f.ankle.clone().sub(f.toe).applyQuaternion(by).add(f.toe).add(move)
    const [hip, knee, ankle] = [at(`${side}UpLeg`), at(`${side}Leg`), at(`${side}Foot`)]
    const [a, b] = [hip.distanceTo(knee), knee.distanceTo(ankle)]
    const line = to.clone().sub(hip)
    const far = Math.min(line.length(), (a + b) * 0.992)
    line.normalize()
    const pole = f.pole.clone().applyQuaternion(yaw)
    pole.addScaledVector(line, -pole.dot(line)).normalize()
    const down = (a * a + far * far - b * b) / (2 * far)
    const bent = hip.clone().addScaledVector(line, down).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - down * down)))
    setWorld(`${side}UpLeg`, plane(bent.clone().sub(hip).normalize(), pole).multiply(f.thigh))
    setWorld(`${side}Leg`, plane(hip.clone().addScaledVector(line, far).sub(bent).normalize(), pole).multiply(f.shin))
    setWorld(`${side}Foot`, f.turn.clone().premultiply(by))
    // The toes stay flat while the heel is up.
    if (tip) spin(`${side}ToeBase`, new Quaternion().setFromAxisAngle(across, -tip * (move.y > 0.02 ? 0.3 : 1)))
  }

  for (const channel of clip.listChannels()) channel.dispose()
  const old = clip.listSamplers()
  for (const sampler of old) {
    const parts = [sampler.getInput(), sampler.getOutput()]
    sampler.dispose()
    for (const part of parts) if (part && !part.isDisposed() && part.listParents().filter((p) => p !== doc.getRoot()).length === 0) part.dispose()
  }
  const buffer = doc.getRoot().listBuffers()[0]
  const input = doc.createAccessor().setType("SCALAR").setArray(times).setBuffer(buffer)
  const add = (b: Object3D, path: "rotation" | "translation", values: Float32Array<ArrayBuffer>) => {
    const output = doc.createAccessor().setType(path === "rotation" ? "VEC4" : "VEC3").setArray(values).setBuffer(buffer)
    const sampler = doc.createAnimationSampler().setInput(input).setOutput(output).setInterpolation("LINEAR")
    clip.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(nodes.get(b) as Node).setTargetPath(path).setSampler(sampler))
  }
  for (const [n, values] of tracks) add(bone(n), "rotation", values)
  add(bone("Hips"), "translation", places)
  return LONG
}
