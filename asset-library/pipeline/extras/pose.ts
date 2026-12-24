// Hands that hold something, and a seat: laid over the clips of someone whose person.json has "pose".
//   grip   how each hand is closed in every clip: "curl" is how far the four fingers turn at each joint, in degrees, one list for all four or
//          one for each from the first finger, and "thumb" is a turn for each of its joints about [the thumb's side, along the fingers, the back of the hand]
//   arms   {"Idle, Walk": {"Left": {"wrist", "elbow", "fingers", "palm"}}}: where the wrist is and which way the elbow points, in millimetres, as the person
//          stands in the pictures (left, up, ahead), and which way the fingers run and the palm faces. All of it goes with the chest, so it breathes,
//          but with "on": "seat" it is measured as the person sits, from the floor under the seat, and stays: a hand on a thigh
//   seat   {"from": "ual1:Sitting_Idle_Loop", "hips": [up, ahead], "feet": [out, ahead], "toes": degrees out, "knees": out, "lean": degrees}: the clip "Seated",
//          which the game plays for a cast member with "seated". The trunk moves as the library's does, the feet stay flat.
//          "lap": [along the thighs, up], how far the front of a tunic slides out over them ("skirt.lap" says which part of it)
//          "tail" is how much of a coat's skirts goes with the thighs, 0 to 1: moves.ts takes it from the "sit" of what hangs
//   stance {"out": mm, "ahead": 0 to 1}: how far each ankle stands from the middle in Idle and Talk, and how much of one foot's lead over the other is kept.
//          For a long gown, which a wide stance stretches between the feet
import type { Animation, Document, Node } from "@gltf-transform/core"
import { type Quat, qframe, qinv, qmix, qmul, qturn } from "../quat"
import { reader } from "../retarget"

type V = number[]
type Side = "Left" | "Right"
type Arm = { wrist: V; elbow: V; fingers: V; palm: V; on?: "seat" }
export type Pose = {
  grip?: Partial<Record<Side, { curl: V | V[]; thumb?: V[] }>>
  arms?: Record<string, Partial<Record<Side, Arm>>>
  stance?: { out: number; ahead?: number }
  seat?: { from: string; hips: V; feet: V; toes?: number; knees?: number; lean?: number; still?: number; lap?: V; tail?: number }
}

const add = (a: V, b: V, by = 1) => a.map((v, k) => v + b[k] * by)
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V, b: V) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V) => a.map((v) => v / (Math.hypot(...a) || 1))
const about = (axis: V, degrees: number): Quat => {
  const [a, half] = [unit(axis), (degrees * Math.PI) / 360]
  return [a[0] * Math.sin(half), a[1] * Math.sin(half), a[2] * Math.sin(half), Math.cos(half)]
}
// The turn that takes one pair of directions, the first exactly, to another.
const pair = (a: V, b: V, to: V, then: V): Quat => qmul(qframe(to, then), qinv(qframe(a, b)))

// A limb of two bones bent to reach a place, its joint on the side of `hint`: where the joint and the end then are.
function bend(root: V, long: [number, number], want: V, hint: V) {
  const gap = add(want, root, -1)
  const reach = Math.max(Math.abs(long[0] - long[1]) + 1e-4, Math.min((long[0] + long[1]) * 0.998, Math.hypot(...gap)))
  const toward = unit(gap)
  const off = add(hint, root, -1)
  const side = unit(add(off, toward, -dot(off, toward)))
  const along = (long[0] ** 2 - long[1] ** 2 + reach ** 2) / (2 * reach)
  return { joint: add(add(root, toward, along), side, Math.sqrt(Math.max(0, long[0] ** 2 - along ** 2))), end: add(root, toward, reach) }
}

export function lay(doc: Document, name: string, pose: Pose) {
  const clip = doc
    .getRoot()
    .listAnimations()
    .find((a) => a.getName() === name)
  const joints = doc.getRoot().listSkins()[0]?.listJoints() ?? []
  if (!clip) return
  const find = (bone: string) => joints.find((j) => j.getName() === bone) as Node
  const rest = new Map(joints.map((j) => [j, j.getWorldTranslation() as V]))
  const at = (bone: string) => rest.get(find(bone)) as V
  const times = Array.from(longest(clip).getInput()?.getArray() ?? [])
  const arms = Object.entries(pose.arms ?? {}).find(([clips]) => clips.split(",").some((c) => c.trim() === name))?.[1] ?? {}
  const read = reader(clip)
  const seat = name === "Seated" ? pose.seat : undefined
  const stance = name === "Idle" || name === "Talk" ? pose.stance : undefined
  const turns = new Map<Node, Float32Array<ArrayBuffer>>()
  const places = seat ? new Float32Array(times.length * 3) : null
  const slid = new Map<Node, V>()
  const keep = (bone: Node, i: number, q: Quat) => {
    if (!turns.has(bone)) turns.set(bone, new Float32Array(times.length * 4))
    turns.get(bone)?.set(q, i * 4)
  }
  for (const [i, time] of times.entries()) {
    // Every bone rests unturned (rig.py), so its turn in the world is also how far it has gone from its rest.
    const own = new Map<Node, Quat>()
    const world = (node: Node | null): { q: Quat; p: V } => {
      if (!node || !rest.has(node)) return { q: [0, 0, 0, 1], p: [0, 0, 0] }
      const up = world(node.getParentNode())
      const step = seat && node.getName() === "Hips" ? [0, seat.hips[0] / 1000, seat.hips[1] / 1000] : (read(node, "translation", time) as V)
      return { q: qmul(up.q, own.get(node) ?? (read(node, "rotation", time) as Quat)), p: add(up.p, qturn(up.q, step)) }
    }
    const turnTo = (node: Node, q: Quat) => {
      const local = qmul(qinv(world(node.getParentNode()).q), q)
      own.set(node, local)
      keep(node, i, local)
    }
    if (seat) {
      const first = read(find("Hips"), "rotation", 0) as Quat
      turnTo(find("Hips"), qmul(about([1, 0, 0], seat.lean ?? 0), qmix([0, 0, 0, 1], qmul(read(find("Hips"), "rotation", time) as Quat, qinv(first)), seat.still ?? 1)))
      places?.set([0, seat.hips[0] / 1000, seat.hips[1] / 1000], i * 3)
      for (const [side, sx] of [["Left", 1], ["Right", -1]] as const) {
        const [thigh, shin, foot, toe] = ["UpLeg", "Leg", "Foot", "ToeBase"].map((b) => find(side + b))
        const [a, b, c] = [thigh, shin, foot].map((n) => rest.get(n) as V)
        const from = world(thigh).p
        const want = [(sx * seat.feet[0]) / 1000, c[1], seat.feet[1] / 1000]
        const knee = [(sx * (seat.knees ?? seat.feet[0])) / 1000, from[1] + 0.4, want[2] + 0.2]
        const { joint, end } = bend(from, [Math.hypot(...add(b, a, -1)), Math.hypot(...add(c, b, -1))], want, knee)
        const out = unit(cross(add(joint, from, -1), add(end, joint, -1)))
        // Standing, the knee would bend about the line across the body, to the left.
        turnTo(thigh, pair(add(b, a, -1), [1, 0, 0], add(joint, from, -1), out))
        turnTo(shin, pair(add(c, b, -1), [1, 0, 0], add(end, joint, -1), out))
        turnTo(foot, about([0, 1, 0], sx * (seat.toes ?? 0)))
        turnTo(toe, world(foot).q)
        const lap = joints.find((j) => j.getName() === `${side}Lap`)
        const tail = joints.find((j) => j.getName() === `${side}Tail`)
        if (tail) turnTo(tail, qmix(world(find("Hips")).q, world(thigh).q, seat.tail ?? 0.2))
        if (lap && seat.lap) slid.set(lap, [0, -seat.lap[0] / 1000, seat.lap[1] / 1000])
      }
    }
    if (stance) {
      const feet = (["Left", "Right"] as const).map((side) => ({ side, was: ["UpLeg", "Leg", "Foot", "ToeBase"].map((b) => world(find(side + b))) }))
      const mid = feet[0].was[2].p.map((v, k) => (v + feet[1].was[2].p[k]) / 2)
      for (const { side, was } of feet) {
        const [thigh, shin, foot, toe] = ["UpLeg", "Leg", "Foot", "ToeBase"].map((b) => find(side + b))
        const [a, b, c] = [thigh, shin, foot].map((n) => rest.get(n) as V)
        const at = was[2].p
        const want = [mid[0] + ((side === "Left" ? 1 : -1) * stance.out) / 1000, at[1], mid[2] + (at[2] - mid[2]) * (stance.ahead ?? 1)]
        const { joint, end } = bend(was[0].p, [Math.hypot(...add(b, a, -1)), Math.hypot(...add(c, b, -1))], want, add(add(was[1].p, add(want, at, -1), 0.5), [0, 0, 0.12]))
        const out = unit(cross(add(joint, was[0].p, -1), add(end, joint, -1)))
        turnTo(thigh, pair(add(b, a, -1), [1, 0, 0], add(joint, was[0].p, -1), out))
        turnTo(shin, pair(add(c, b, -1), [1, 0, 0], add(end, joint, -1), out))
        turnTo(foot, was[2].q)
        turnTo(toe, was[3].q)
      }
    }
    const chest = world(find("Spine2"))
    for (const [side, arm] of Object.entries(arms) as [Side, Arm][]) {
      const go = (v: V) => (arm.on === "seat" ? v : qturn(chest.q, v))
      const place = (mm: V) => (arm.on === "seat" ? mm.map((v) => v / 1000) : add(chest.p, go(add(mm.map((v) => v / 1000), at("Spine2"), -1))))
      const [upper, fore, hand] = ["Arm", "ForeArm", "Hand"].map((b) => find(side + b))
      const [a, b, c] = [upper, fore, hand].map((n) => rest.get(n) as V)
      const from = world(upper).p
      const { joint, end } = bend(from, [Math.hypot(...add(b, a, -1)), Math.hypot(...add(c, b, -1))], place(arm.wrist), place(arm.elbow))
      // An arm at rest would bend its hand ahead.
      const line = unit(add(c, a, -1))
      const [was, now] = [cross(line, [0, 0, 1]), cross(add(joint, from, -1), add(end, joint, -1))]
      turnTo(upper, pair(add(b, a, -1), was, add(joint, from, -1), now))
      const straight = pair(add(c, b, -1), was, add(end, joint, -1), now)
      // The hand by its fingers and its palm, and the forearm turned two thirds of the way round with it, as its two bones do.
      const back = unit(cross([0, 0, 1], line)).map((v) => (side === "Left" ? v : -v))
      const held = pair(line, back, go(unit(arm.fingers)), go(unit(arm.palm).map((v) => -v)))
      const along = unit(add(end, joint, -1))
      const spin = qmul(held, qinv(straight))
      const twist = 2 * Math.atan2(dot(spin, along), spin[3])
      const round = Math.atan2(Math.sin(twist), Math.cos(twist))
      turnTo(fore, qmul(about(along, ((round * 180) / Math.PI) * 0.62), straight))
      turnTo(hand, held)
    }
    for (const [side, grip] of Object.entries(pose.grip ?? {}) as [Side, { curl: V | V[]; thumb?: V[] }][]) {
      const line = unit(add(at(`${side}Hand`), at(`${side}Arm`), -1))
      const s = side === "Left" ? 1 : -1
      const back = unit(cross([0, 0, 1], line)).map((v) => v * s)
      for (const [n, finger] of ["Index", "Middle", "Ring", "Pinky"].entries()) {
        const curl = (Array.isArray(grip.curl[0]) ? grip.curl[n] : grip.curl) as V
        for (const [k, degrees] of curl.entries()) {
          const node = find(`${side}Hand${finger}${k + 1}`)
          const q = about(cross(line, back), -degrees)
          own.set(node, q)
          keep(node, i, q)
        }
      }
      for (const [k, [x, y, z]] of (grip.thumb ?? []).entries()) {
        const node = find(`${side}HandThumb${k + 1}`)
        const [much, axis] = [Math.hypot(x, y, z), add(add([0, 0, x], line, y * s), back, z)]
        // Written for the left hand. The right is its mirror, so what turns it about the thumb's side turns the other way.
        const q = about(side === "Left" ? axis : add(add([0, 0, -x], line, -y * s), back, -z), much)
        own.set(node, q)
        keep(node, i, q)
      }
    }
  }
  const buffer = doc.getRoot().listBuffers()[0]
  const input = longest(clip).getInput()
  const write = (node: Node, path: "rotation" | "translation", values: Float32Array<ArrayBuffer>, type: "VEC4" | "VEC3") => {
    const had = clip.listChannels().find((c) => c.getTargetNode() === node && c.getTargetPath() === path)
    const output = doc.createAccessor().setType(type).setArray(values).setBuffer(buffer)
    const sampler = doc.createAnimationSampler().setInput(input).setOutput(output).setInterpolation("LINEAR")
    clip.addSampler(sampler)
    if (had) had.setSampler(sampler)
    else clip.addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(sampler))
  }
  for (const [node, values] of turns) {
    // A turn and its opposite are the same: neighbours are kept on one side.
    for (let i = 4; i < values.length; i += 4) if (values[i] * values[i - 4] + values[i + 1] * values[i - 3] + values[i + 2] * values[i - 2] + values[i + 3] * values[i - 1] < 0) for (let k = 0; k < 4; k++) values[i + k] *= -1
    write(node, "rotation", values, "VEC4")
  }
  if (places) write(find("Hips"), "translation", places, "VEC3")
  for (const [node, way] of slid) write(node, "translation", Float32Array.from(times.flatMap(() => way)), "VEC3")
}

const longest = (clip: Animation) => clip.listSamplers().reduce((a, b) => ((b.getInput()?.getCount() ?? 0) > (a.getInput()?.getCount() ?? 0) ? b : a))
