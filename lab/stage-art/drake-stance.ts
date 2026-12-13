// Grounded loops for the 33-joint Forest Drake. Bake in bind space so the
// library and Stage can play the same GLB without a floor constraint at runtime.
import type { Document, Node } from "@gltf-transform/core"
import { Euler, Quaternion, Vector3 } from "three"
import { mul, posed, skinPoint } from "../../asset-library/pipeline/pose"

const grounded = ["Idle", "Run", "Charge", "Stunned"]
const tau = 2 * Math.PI
const at = (n: Node) => new Vector3().fromArray(n.getWorldTranslation())
const rotation = (n: Node) => new Quaternion().fromArray(n.getWorldRotation())
const turn = (pitch: number, yaw = 0, roll = 0) =>
  new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, "YXZ"))
const orient = (n: Node, aim: Quaternion) =>
  n.setRotation(rotation(n.getParentNode()!).invert().multiply(aim).normalize().toArray())

// Start at touchdown. During stance the ground passes backwards at constant
// speed. Match that speed at both ends of the swing so the paw rolls through.
function stride(t: number, charge: boolean) {
  const stance = charge ? 0.38 : 0.52
  const reach = charge ? 0.39 : 0.34
  const speed = 2 * reach / stance
  if (t <= stance) return { z: reach - speed * t, lift: 0, pitch: 0 }
  const u = (t - stance) / (1 - stance)
  const arc = Math.sin(Math.PI * u) ** 2
  return {
    z: -reach * Math.cos(Math.PI * u) - speed * (1 - stance) * Math.sin(tau * u) / tau,
    lift: (charge ? 0.32 : 0.25) * arc,
    pitch: arc * (0.24 + 0.24 * Math.sin(tau * u)),
  }
}

function leg(bone: (name: string) => Node, front: boolean, left: boolean) {
  const side = left ? "Left" : "Right"
  const upper = bone(side + (front ? "Arm" : "UpLeg"))
  const lower = bone(side + (front ? "ForeArm" : "Leg"))
  const paw = bone(side + (front ? "FrontFoot" : "HindFoot"))
  const ankle = at(paw)
  const thigh = at(lower).sub(at(upper))
  const shin = ankle.clone().sub(at(lower))
  const [a, b] = [thigh.length(), shin.length()]
  const [hip, knee, foot] = [upper, lower, paw].map(rotation)
  // The forelegs bend back at the elbow, the hind legs forward at the knee.
  const pole = new Vector3(left ? 0.24 : -0.24, 0, front ? -1 : 1)
  return (u: number, moving: boolean, charge: boolean) => {
    // Diagonal pairs at a run. Hind pair then fore pair, staggered, in a charge.
    const offset = charge ? (front ? 0.5 : 0) + (left ? 0 : 0.15) : left === front ? 0 : 0.5
    const step = moving ? stride((u + 1 - offset) % 1, charge) : { z: 0, lift: 0, pitch: 0 }
    const target = ankle.clone()
    // In the bind pose the rear soles sit 17.5 mm above the front ones.
    target.y += step.lift - (front ? 0 : 0.0175)
    target.z += step.z + (moving ? (front ? 0.02 : 0.17) : 0)
    const reach = target.sub(at(upper))
    const d = reach.length()
    if (d > a + b) throw new Error(`${paw.getName()} out of reach by ${d - a - b} at ${u}`)
    const along = (a * a - b * b + d * d) / (2 * d)
    const bend = pole.clone().projectOnPlane(reach).setLength(Math.sqrt(a * a - along * along))
    const first = reach.clone().setLength(along).add(bend)
    const aim = (from: Vector3, to: Vector3) => new Quaternion().setFromUnitVectors(from.clone().normalize(), to.normalize())
    orient(upper, aim(thigh, first.clone()).multiply(hip))
    orient(lower, aim(shin, reach.sub(first)).multiply(knee))
    orient(paw, turn(step.pitch).multiply(foot))
  }
}

// The broken chain and the back of each paw follow the forearm too far
// through the floor on a deep bend. Fade that influence below the wrist.
function fitPaws(doc: Document) {
  const root = doc.getRoot()
  const mesh = root.listMeshes()[0].listPrimitives()[0]
  const positions = mesh.getAttribute("POSITION")!
  const bones = mesh.getAttribute("JOINTS_0")!
  const weights = mesh.getAttribute("WEIGHTS_0")!
  const skin = root.listSkins()[0]
  const joints = skin.listJoints()
  const bind = joints.map((n, i) => mul(n.getWorldMatrix(), skin.getInverseBindMatrices()!.getElement(i, [])))
  for (let i = 0; i < positions.getCount(); i++) {
    const ids = bones.getElement(i, [])
    const paw = ids.findIndex((id) => joints[id].getName().endsWith("FrontFoot"))
    const arm = ids.findIndex((id) => joints[id].getName().endsWith("ForeArm"))
    if (paw < 0 || arm < 0) continue
    const w = weights.getElement(i, [0, 0, 0, 0])
    if (!w[arm]) continue
    const y = skinPoint(positions.getElement(i, []), ids, w, bind)[1]
    const below = joints[ids[paw]].getWorldTranslation()[1] - y
    const shift = w[arm] * Math.max(0, Math.min(0.82, (below + 0.09) * 4.5))
    if (!shift) continue
    w[arm] -= shift
    w[paw] += shift
    weights.setElement(i, w)
  }
}

export function groundDrake(doc: Document) {
  fitPaws(doc)
  const root = doc.getRoot()
  const joints = root.listSkins()[0].listJoints()
  const bone = (name: string) => {
    const node = joints.find((n) => n.getName() === name)
    if (!node) throw new Error(`Missing ${name} on the quadruped`)
    return node
  }
  const hips = bone("Hips")
  const rest = new Vector3().fromArray(hips.getTranslation())
  const local = joints.map((n) => n.getRotation())
  const legs = [true, false].flatMap((front) => [true, false].map((left) => leg(bone, front, left)))
  // Each joint inherits the parent's motion as well as its own.
  const turns = new Map(joints.map((node) => {
    const parent = rotation(node.getParentNode()!).invert()
    const bind = rotation(node)
    return [node.getName(), (x: number, y = 0, z = 0) =>
      node.setRotation(parent.clone().multiply(turn(x, y, z)).multiply(bind).normalize().toArray())]
  }))
  const tilt = (name: string, x: number, y = 0, z = 0) => turns.get(name)!(x, y, z)
  const pose = (name: string, u: number) => {
    const phase = tau * u
    const wave = Math.sin(phase)
    const beat = Math.cos(2 * phase)
    const charge = name === "Charge"
    const moving = charge || name === "Run"
    if (moving) {
      const drop = charge ? 0.215 + 0.046 * wave : 0.155 - 0.032 * beat
      hips.setTranslation([rest.x, rest.y - drop, rest.z])
      tilt("Spine", charge ? 0.031 + 0.035 * Math.cos(phase) : 0.009 * wave, 0.024 * wave)
      tilt("Neck", (charge ? 0.41 : 0.16) + 0.066 * (charge ? wave : beat), -0.045 * wave)
      tilt("Head", (charge ? -0.23 : -0.11) - 0.05 * (charge ? wave : beat))
    } else if (name === "Stunned") {
      hips.setTranslation([rest.x + 0.09 * wave, rest.y - 0.17 + 0.034 * beat, rest.z])
      tilt("Spine", 0.047 + 0.017 * wave, 0.029 * wave, 0.066 * wave)
      tilt("Neck", 0.6 + 0.13 * Math.cos(phase), -0.19 * wave)
      tilt("Head", -0.18 + 0.09 * beat, -0.15 * wave, 0.22 * Math.cos(phase))
    } else {
      // Look to either side while breathing, keeping all four feet planted.
      const look = Math.sin(phase - 0.42 * Math.sin(2 * phase))
      hips.setTranslation([rest.x, rest.y - 0.041 + 0.01 * beat, rest.z])
      tilt("Spine", 0.006 * beat)
      tilt("Neck", -0.045 * wave, 0.21 * look)
      tilt("Head", 0.047 * Math.sin(2 * phase), 0.19 * look, -0.055 * wave)
    }
    for (let i = 1; i <= 6; i++) {
      tilt("Tail" + i, 0.014 * Math.cos(phase - i * 0.6), (moving ? 0.047 : 0.072) * Math.sin(phase - i * 0.55))
    }
    for (const place of legs) place(u, moving, charge)
  }

  for (const clip of root.listAnimations()) {
    const name = clip.getName()
    if (!grounded.includes(name)) continue
    const channels = clip.listChannels()
    const input = clip.listSamplers()[0].getInput()!
    const duration = input.getMax([])[0]
    // More keys on the short strides keep the feet down between samples.
    const frames = Math.round(duration * (duration < 1 ? 90 : 30))
    const times = Float32Array.from({ length: frames + 1 }, (_, i) => duration * i / frames)
    // These stock clips have a single time grid each and unshared outputs.
    if (input.listParents().length !== channels.length + 1 || channels.some((c) =>
      c.getSampler()!.getInput() !== input || c.getSampler()!.getOutput()!.listParents().length !== 2))
      throw new Error(`Unexpected shared keys in ${name}`)
    input.setArray(times)
    const tracks = channels.map((c) => {
      const node = c.getTargetNode()!
      const output = c.getSampler()!.getOutput()!
      const size = output.getElementSize()
      const values = new Float32Array(times.length * size)
      output.setArray(values)
      return (i: number) => values.set(size === 3 ? node.getTranslation() : node.getRotation(), i * size)
    })
    for (let i = 0; i <= frames; i++) {
      pose(name, (i % frames) / frames)
      for (const write of tracks) write(i)
    }
  }
  hips.setTranslation(rest.toArray())
  joints.forEach((n, i) => n.setRotation(local[i]))
}

// Test the packed result at keys and between them. Measure the skin of each
// sole, since the ankle pivots sit at different heights above the ground.
export function checkDrakeStance(doc: Document, file: string) {
  const root = doc.getRoot()
  const skin = root.listSkins()[0]
  const joints = skin.listJoints()
  const mesh = root.listMeshes()[0].listPrimitives()[0]
  const positions = mesh.getAttribute("POSITION")!
  const bones = mesh.getAttribute("JOINTS_0")!
  const weights = mesh.getAttribute("WEIGHTS_0")!
  const matrices = (world: (n: Node) => number[]) =>
    joints.map((n, i) => mul(world(n), skin.getInverseBindMatrices()!.getElement(i, [])))
  const bind = matrices(posed(null)(0))
  const points = Array.from({ length: positions.getCount() }, (_, i) => {
    const p = positions.getElement(i, [])
    const ids = bones.getElement(i, [])
    const w = weights.getElement(i, [0, 0, 0, 0])
    return { y: skinPoint(p, ids, w, bind)[1], p, ids, w }
  })
  const floor = Math.min(...points.map((p) => p.y))
  const feet = joints.filter((n) => n.getName().endsWith("Foot"))
  const soles = feet.map((foot) => {
    const id = joints.indexOf(foot)
    const toe = joints.findIndex((n) => n.getParentNode() === foot)
    return points.filter(({ y, ids, w }) => y < floor + 0.12 && ids.some((k, i) => (k === id || k === toe) && w[i] > 0.5))
  })
  if (feet.length !== 4 || soles.some((s) => !s.length)) throw new Error(`Missing paws in ${file}`)
  for (const name of grounded) {
    const clip = root.listAnimations().find((a) => a.getName() === name)!
    const pose = posed(clip)
    const times = clip.listSamplers()[0].getInput()!.getArray()!
    const still = name === "Idle" || name === "Stunned"
    let worst = 0
    for (let i = 0; i < times.length * 2 - 1; i++) {
      const t = (times[Math.floor(i / 2)] + times[Math.ceil(i / 2)]) / 2
      const world = pose(t)
      const transforms = matrices(world)
      const gaps = soles.map((sole) => Math.min(...sole.map(({ p, ids, w }) => skinPoint(p, ids, w, transforms)[1])) - floor)
      const contact = still ? Math.max(...gaps) : Math.min(...gaps)
      worst = Math.max(worst, contact, -Math.min(...gaps))
      if (worst > 0.01 || feet.some((foot) => world(foot)[12] * foot.getWorldTranslation()[0] <= 0))
        throw new Error(`${file} ${name} lost its stance at ${t}s, paw heights ${gaps.join(", ")}`)
    }
    console.log(file, name, `worst floor error ${(1000 * worst).toFixed(1)} mm`)
  }
}
