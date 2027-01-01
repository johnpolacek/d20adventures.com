// The ways over a sill or a rail, up onto a ledge and through the air, as files for asset-library/moves on the bone
// names retarget.ts reads. travel.ts puts them on the figures.
//
//   pnpm exec tsx asset-library/pipeline/crossings.ts
//
// `vault` is Ajian Motion's `flight/RailBrace` (github.com/Ajian-Motion/ajian-motion, MIT, motion data only), from its
// push off the ground to its landing. `climb-over` is Mesh2Motion's `climbup-1m-rm` as far as the crouch on top, then a
// drop into the library's `Jump_Land`. In `climb-over-robe` the legs bend less, or a long skirt is carried up over the
// chest.
//
// `climb-up` is the whole of that same climb, and ends standing on top: a ledge, or the head of a ladder. `jump` is a
// crouch and a push, the library's `Jump_Start` in the air and its `Jump_Land`. The stage stretches what is in the air to
// the length of the leap, and the three parts are as long as packages/stage/src/figures/travel.ts says.
//
// In the crossings, what is crossed stands at nought on the way ahead, and the hips carry the body over it. The stage holds the
// figure to the middle of the sill while one plays (packages/stage/src/figures/crossings.ts), so a hand that is put down
// stays where it is. The hips start and end close to the sill, since the tug's windows leave 40 cm on either side.
import { mkdir } from "node:fs/promises"
import { type Animation, Document, type Node } from "@gltf-transform/core"
import { prune } from "@gltf-transform/functions"
import { JUMP } from "../../packages/stage/src/figures/travel"
import { gltfIO } from "./gltf"
import { type Quat, qinv, qmix, qmul, qturn, type Vec } from "./quat"
import { reader } from "./retarget"

const AJIAN = "https://raw.githubusercontent.com/Ajian-Motion/ajian-motion/f2fcfedcf6abe4a17a82ee0635134a606dac328e/Motions/BVH/flight/RailBrace.bvh"
const MOVES = "asset-library/moves"
const FPS = 60
// How far from the sill the hips start and end, in metres.
const REACH = 0.36

// Ajian's bones by the library's names. Its left is at -x facing +z, a glTF figure's right, so a side goes by where the
// bone is.
const TRUNK: Record<string, string> = { hips: "pelvis", spine: "spine_01", chest: "spine_03", neck: "neck_01", head: "Head" }
const LIMB: Record<string, string> = { Shoulder: "clavicle", UpperArm: "upperarm", LowerArm: "lowerarm", Hand: "hand", UpperLeg: "thigh", LowerLeg: "calf", Foot: "foot", Toes: "ball" }
const KNUCKLE: Record<string, string> = { Proximal: "01", Intermediate: "02", Distal: "03" }
const THUMB: Record<string, string> = { Metacarpal: "01", Proximal: "02", Distal: "03" }
function named(bone: string) {
  if (TRUNK[bone]) return TRUNK[bone]
  const side = bone.startsWith("left") ? "r" : "l"
  const part = bone.replace(/^(left|right)/, "")
  if (LIMB[part]) return `${LIMB[part]}_${side}`
  const finger = ["Thumb", "Index", "Middle", "Ring", "Little"].find((f) => part.startsWith(f))
  if (!finger) return bone
  const joint = part.slice(finger.length)
  return `${finger === "Little" ? "pinky" : finger.toLowerCase()}_${finger === "Thumb" ? THUMB[joint] : KNUCKLE[joint]}_${side}`
}
// The hips stand this high in Ajian's skeleton, its soles on the floor.
const AJIAN_HIPS = 0.942

const about = (axis: string, degrees: number): Quat => {
  const half = (degrees * Math.PI) / 360
  const q: Quat = [0, 0, 0, Math.cos(half)]
  q["XYZ".indexOf(axis)] = Math.sin(half)
  return q
}

type Pose = { hips: Vec; turns: Map<string, Quat> }
type Source = { doc: Document; seconds: number; at: (time: number) => Pose }

function bvh(text: string): Source {
  const doc = new Document()
  const lines = text.split(/\r?\n/).map((l) => l.trim())
  const joints: { node: Node; channels: string[] }[] = []
  const open: (Node | null)[] = []
  let last: Node | null = null
  let i = 0
  for (; !lines[i].startsWith("Frames:"); i++) {
    const [word, ...rest] = lines[i].split(/\s+/)
    if (word === "ROOT" || word === "JOINT") {
      last = doc.createNode(named(rest[0]))
      open.findLast(Boolean)?.addChild(last)
      joints.push({ node: last, channels: [] })
    } else if (word === "End") last = null
    else if (word === "{") open.push(last)
    else if (word === "}") open.pop()
    else if (word === "OFFSET" && last) last.setTranslation(rest.map((v) => Number(v) / 100) as Vec)
    else if (word === "CHANNELS") joints[joints.length - 1].channels = rest.slice(1)
  }
  joints[0].node.setTranslation([0, AJIAN_HIPS, 0])
  doc.createScene().addChild(joints[0].node)
  const frames = Number(lines[i].split(":")[1])
  const step = Number(lines[i + 1].split(":")[1])
  const rows = lines.slice(i + 2, i + 2 + frames).map((l) => l.split(/\s+/).map(Number))
  const poses = rows.map((row): Pose => {
    let n = 0
    const hips: Vec = [0, 0, 0]
    const turns = new Map<string, Quat>()
    for (const { node, channels } of joints) {
      let turn: Quat = [0, 0, 0, 1]
      for (const channel of channels) {
        const value = row[n++]
        if (channel.endsWith("rotation")) turn = qmul(turn, about(channel[0], value))
        else hips["XYZ".indexOf(channel[0])] = value / 100
      }
      turns.set(node.getName().toLowerCase(), turn)
    }
    return { hips, turns }
  })
  return { doc, seconds: (frames - 1) * step, at: (time) => between(poses, time / step) }
}
function between(poses: Pose[], at: number): Pose {
  const i = Math.min(poses.length - 1, Math.max(0, Math.floor(at)))
  return mix(poses[i], poses[Math.min(poses.length - 1, i + 1)], Math.min(1, Math.max(0, at - i)))
}
const mix = (a: Pose, b: Pose, share: number): Pose => ({
  hips: a.hips.map((v, n) => v + (b.hips[n] - v) * share) as Vec,
  turns: new Map([...a.turns].map(([bone, turn]) => [bone, qmix(turn, b.turns.get(bone) ?? turn, share) as Quat])),
})

// A library's clip, its hips where they are in the world: a clip that travels moves the bone above them.
function clipOf(doc: Document, name?: string): Source {
  const clip = doc.getRoot().listAnimations().find((a) => !name || a.getName() === name) as Animation
  const read = reader(clip)
  const nodes = doc.getRoot().listNodes().filter((n) => !n.getMesh())
  const world = (node: Node, time: number): { turn: Quat; at: Vec } => {
    const up = node.getParentNode()
    const above = up ? world(up, time) : { turn: [0, 0, 0, 1] as Quat, at: [0, 0, 0] as Vec }
    const moved = qturn(above.turn, read(node, "translation", time) as Vec)
    return { turn: qmul(above.turn, read(node, "rotation", time) as Quat), at: above.at.map((v, n) => v + moved[n]) as Vec }
  }
  const pelvis = nodes.find((n) => n.getName() === "pelvis") as Node
  return {
    doc,
    seconds: Math.max(...clip.listSamplers().map((s) => s.getInput()?.getMax([0])[0] ?? 0)),
    at: (time) => ({ hips: world(pelvis, time).at, turns: new Map(nodes.map((n) => [n.getName().toLowerCase(), read(n, "rotation", time) as Quat])) }),
  }
}

const smooth = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
// Left as it is near the sill, where a hand is down, and drawn in beyond that to end `most` from it.
const near = (z: number, free: number, most: number) => {
  const over = Math.abs(z) - free
  return over <= 0 ? z : Math.sign(z) * (free + (most - free) * Math.tanh(over / (most - free)))
}

// The poses as the one clip of a skeleton, with nothing else in the file.
async function save(doc: Document, name: string, seconds: number, at: (time: number) => Pose) {
  const root = doc.getRoot()
  for (const list of [root.listAnimations(), root.listMeshes(), root.listSkins()]) for (const old of list) old.dispose()
  const buffer = root.listBuffers()[0] ?? doc.createBuffer()
  const count = Math.round(seconds * FPS) + 1
  const poses = Array.from({ length: count }, (_, i) => at(Math.min(seconds, i / FPS)))
  const times = doc.createAccessor().setType("SCALAR").setArray(Float32Array.from({ length: count }, (_, i) => i / FPS)).setBuffer(buffer)
  const clip = doc.createAnimation(name)
  const track = (node: Node, path: "rotation" | "translation", values: number[][]) => {
    const output = doc.createAccessor().setType(path === "rotation" ? "VEC4" : "VEC3").setArray(Float32Array.from(values.flat())).setBuffer(buffer)
    const sampler = doc.createAnimationSampler().setInput(times).setOutput(output)
    clip.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(sampler))
  }
  for (const node of root.listNodes()) {
    const bone = node.getName().toLowerCase()
    if (!poses[0].turns.has(bone)) continue
    track(node, "rotation", poses.map((p) => p.turns.get(bone) as Quat))
    if (bone !== "pelvis") continue
    const up = node.getParentNode()
    const rest = { turn: (up?.getWorldRotation() ?? [0, 0, 0, 1]) as Quat, at: (up?.getWorldTranslation() ?? [0, 0, 0]) as Vec }
    track(node, "translation", poses.map((p) => qturn(qinv(rest.turn), p.hips.map((v, n) => v - rest.at[n]) as Vec)))
  }
  await doc.transform(prune({ keepLeaves: true }))
  await (await gltfIO()).write(`${MOVES}/cross/${name}.glb`, doc)
  console.log(name, `${seconds.toFixed(2)} s`)
}

async function main() {
  await mkdir(`${MOVES}/cross`, { recursive: true })
  const io = await gltfIO()

  const got = await fetch(AJIAN, { signal: AbortSignal.timeout(60_000) })
  if (!got.ok) throw new Error(`${AJIAN}: ${got.status}`)
  const rail = bvh(await got.text())
  // Its wall stands 62 cm ahead of its own nought. The hands are on it from 1.47 s to 1.97.
  const [off, down, wall] = [1.34, 2.2, 0.62]
  await save(rail.doc, "vault", down - off, (t) => {
    const pose = rail.at(off + t)
    return { ...pose, hips: [pose.hips[0], pose.hips[1], near(pose.hips[2] - wall, 0.3, REACH)] }
  })

  const climb = clipOf(await io.read(`${MOVES}/m2m/climbup-1m-rm.glb`))
  const climbAgain = clipOf(await io.read(`${MOVES}/m2m/climbup-1m-rm.glb`))
  const land = clipOf(await io.read(`${MOVES}/ual1.glb`), "Jump_Land")
  // Up onto it in 0.72 s, slower than the clip's own, a beat on top, and off it.
  const [crouched, up, still, drop, rise] = [0.35, 0.72, 0.1, 0.34, 0.4]
  const top = climb.at(crouched)
  const stood = land.at(land.seconds)
  const LEG = /^(thigh|calf)_/
  const eased = (pose: Pose, share: number): Pose => ({
    hips: pose.hips,
    turns: new Map([...pose.turns].map(([bone, turn]) => [bone, LEG.test(bone) ? (qmix(turn, stood.turns.get(bone) ?? turn, share) as Quat) : turn])),
  })
  const over = (t: number): Pose => {
    if (t <= up + still) {
      const pose = climb.at(Math.min(1, t / up) * crouched)
      return { ...pose, hips: [pose.hips[0], pose.hips[1], near(pose.hips[2] - 0.55, 0.25, REACH)] }
    }
    const since = t - up - still
    const end = land.at(Math.max(0, since - drop))
    const pose = mix(top, end, smooth(0, drop, since))
    const fall = Math.min(1, since / drop)
    const from = near(top.hips[2] - 0.55, 0.25, REACH)
    return { ...pose, hips: [top.hips[0] * (1 - fall), top.hips[1] + (end.hips[1] - top.hips[1]) * fall * fall, from + (REACH - from) * smooth(0, drop, since)] }
  }
  const long = up + still + drop + rise
  const robe = (t: number) => eased(over(t), 0.5 * smooth(0, 0.2, t) * (1 - smooth(up + still, up + still + drop, t)))
  await save(climb.doc, "climb-over", long, over)
  await save(climbAgain.doc, "climb-over-robe", long, robe)

  // All the way up: slowly to the crouch, then up out of it, and a last settling into an easy stand.
  const [rising, settle] = [0.85, 0.3]
  const tall = climb.at(climb.seconds)
  const upright = (t: number): Pose => {
    const since = t - up
    if (since <= 0) return over(t)
    const reach = near(top.hips[2] - 0.55, 0.25, REACH)
    const share = smooth(0, rising, since)
    const own = climb.at(crouched + (climb.seconds - crouched) * share)
    const end: Pose = { hips: [0, 1 + stood.hips[1], 0], turns: stood.turns }
    const pose = mix(own, end, smooth(rising * 0.45, rising + settle, since))
    return { ...pose, hips: [pose.hips[0], pose.hips[1], reach + (REACH - reach) * smooth(0, rising, since)] }
  }
  const upLong = up + rising + settle
  const upRobe = (t: number) => eased(upright(t), 0.5 * smooth(0, 0.2, t) * (1 - smooth(up, up + rising, t)))
  await save(clipOf(await io.read(`${MOVES}/m2m/climbup-1m-rm.glb`)).doc, "climb-up", upLong, upright)
  await save(clipOf(await io.read(`${MOVES}/m2m/climbup-1m-rm.glb`)).doc, "climb-up-robe", upLong, upRobe)

  // A crouch and a push, the air, and a landing that gives at the knees and comes up again.
  const leap = clipOf(await io.read(`${MOVES}/ual1.glb`), "Jump_Start")
  const { push, air, land: landing } = JUMP
  const [dip, kick] = [push - 0.13, 0.13]
  const low = mix(stood, leap.at(0), 0.75)
  const jump = (t: number): Pose => {
    if (t <= dip) return mix(stood, low, smooth(0, dip, t))
    if (t <= push) return mix(low, leap.at(kick), (t - dip) / kick)
    const up = t - push
    if (up <= air) return mix(leap.at(kick + up * 0.8), land.at(0), smooth(air * 0.55, air, up))
    const since = up - air
    const pose = land.at((since / landing) * 0.95)
    return mix(pose, stood, Math.max(0.3 * smooth(0, 0.15, since), smooth(landing * 0.6, landing, since)))
  }
  await save(leap.doc, "jump", push + air + landing, jump)
}
main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
