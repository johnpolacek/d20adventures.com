// Local trial. Run pnpm exec tsx lab/stage-art/drake-motion.ts --library for the adventure clips.
// Use --original for the quadruped with eyes and four grounded loops.
// With --wings or no flag the output is a separate wing or head study.
// Mesh2Motion's CC0 dragon GLBs go in asset-library/moves/m2m-dragon (see plans/four-legged-beasts.md).
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises"
import type { Document, Node, NodeIO } from "@gltf-transform/core"
import type { Figure } from "../../asset-library/types"
import { inspectDocumentClips } from "../../asset-library/pipeline/clipcheck"
import { gltfIO } from "../../asset-library/pipeline/gltf"
import { type Quat, qall, qbetween, qinv, qmul, qscale, qunit, qy } from "../../asset-library/pipeline/quat"
import { mul, posed, skinPoint } from "../../asset-library/pipeline/pose"
import { reader } from "../../asset-library/pipeline/retarget"
import { addDrakeEyes } from "./drake-eyes"
import { checkDrakeStance, groundDrake } from "./drake-stance"

const library = "asset-library/moves/m2m-dragon"
const chain = [
  ["Neck", "spine_3"],
  ["Neck1", "spine_4"],
  ["Head", "mouth_upper"],
] as const

function joint(doc: Document, name: string) {
  const node = doc.getRoot().listSkins()[0].listJoints().find((n) => n.getName() === name)
  if (!node) throw new Error(`Missing joint ${name}`)
  return node
}

function world(node: Node | null, read?: ReturnType<typeof reader>, t = 0): Quat {
  if (!node) return [0, 0, 0, 1]
  return qmul(world(node.getParentNode(), read, t), qunit(read ? read(node, "rotation", t) : node.getRotation()))
}

function sample(drake: Document, source: Document, suffix = "") {
  const clip = source.getRoot().listAnimations()[0]
  const read = reader(clip)
  const duration = Math.max(...clip.listSamplers().map((s) => s.getInput()!.getMax([])[0]))
  return { clip, read, ...animation(drake, clip.getName() + suffix, duration) }
}

function animation(drake: Document, name: string, duration: number) {
  const times = Float32Array.from({ length: Math.round(duration * 24) + 1 }, (_, i) => i / 24)
  const buffer = drake.getRoot().listBuffers()[0]
  const input = drake.createAccessor().setType("SCALAR").setArray(times).setBuffer(buffer)
  const motion = drake.createAnimation(name)

  function track(target: Node, keys: Float32Array<ArrayBuffer>) {
    const output = drake.createAccessor().setType("VEC4").setArray(keys).setBuffer(buffer)
    const sampler = drake.createAnimationSampler().setInput(input).setOutput(output)
    motion.addSampler(sampler).addChannel(drake.createAnimationChannel().setTargetNode(target).setTargetPath("rotation").setSampler(sampler))
  }
  return { motion, times, duration, track }
}

function transfer(drake: Document, source: Document) {
  const result = sample(drake, source)
  const { read, times, duration, track } = result
  // Both face +Z. The source muzzle slopes down about 19 degrees more at rest.
  // Keep the breath level and the lift in Roar. Jaw pulls both lips on this mesh.
  const half = (19 * Math.PI) / 360
  const pitch: Quat = [Math.sin(half), 0, 0, Math.cos(half)]
  const chest = world(joint(drake, "Neck").getParentNode())
  const parents = Array.from(times, () => chest)
  for (const [ours, theirs] of chain) {
    const target = joint(drake, ours)
    const from = joint(source, theirs)
    const bind = world(target)
    const inverse = qinv(world(from))
    const keys = new Float32Array(times.length * 4)
    times.forEach((t, i) => {
      // Ease from and back to the drake's stance. Both sources begin mid-sweep.
      const u = Math.max(0, Math.min(1, t / 0.3, (duration - t) / 0.3))
      const delta = qmul(world(from, read, t), inverse)
      const turn = qscale(ours === "Head" ? qmul(delta, pitch) : delta, u * u * (3 - 2 * u))
      // Solve back to local space so each joint inherits its parent's motion only once.
      const aim = qmul(turn, bind)
      keys.set(qunit(qmul(qinv(parents[i]), aim)), i * 4)
      parents[i] = aim
    })
    track(target, keys)
  }
  return result
}

// A spread wing has five segments on Mesh2Motion. Compare full reach with a
// small lift on the three segments Hyper3D fitted to each folded wing.
function wings(drake: Document, source: Document, reach: number) {
  const { clip, times, track } = sample(drake, source, reach === 1 ? "" : " (small lift)")
  const frame = posed(clip)
  const span = (a: number[], b: number[]) => b.map((v, i) => v - a[i])
  for (const [side, suffix] of [["Left", "l"], ["Right", "r"]]) {
    const targets = ["", "1", "2"].map((n) => joint(drake, `${side}Wing${n}`))
    const sourceJoints = ["1", "2", "4", "tip"].map((n) => joint(source, `wing_${n}_${suffix}`))
    const parents = Array.from(times, () => world(targets[0].getParentNode()))
    targets.forEach((target, k) => {
      const bind = world(target)
      // The last bone has no end joint. Its length runs along its local +Y.
      const rest = targets[k + 1] ? span(target.getWorldTranslation(), targets[k + 1].getWorldTranslation()) : target.getWorldMatrix().slice(4, 7)
      const keys = new Float32Array(times.length * 4)
      times.forEach((t, i) => {
        const at = frame(t)
        const direction = span(at(sourceJoints[k]).slice(12, 15), at(sourceJoints[k + 1]).slice(12, 15))
        const aim = qmul(qscale(qbetween(rest, direction), reach), bind)
        keys.set(qunit(qmul(qinv(parents[i]), aim)), i * 4)
        parents[i] = aim
      })
      track(target, keys)
    })
  }
}

// The folded wings join the ribs along their upper edges. For this drake,
// find each hanging panel below that seam and let the whole fold turn together.
// The standing poses keep the hips and spine still.
function fitFolds(drake: Document) {
  const root = drake.getRoot()
  const skin = root.listSkins()[0]
  const bones = skin.listJoints()
  const mesh = root.listMeshes()[0].listPrimitives()[0]
  const indices = mesh.getIndices()!.getArray()!
  const joints = mesh.getAttribute("JOINTS_0")!
  const weights = mesh.getAttribute("WEIGHTS_0")!
  const positions = mesh.getAttribute("POSITION")!
  const rest = posed(null)(0)
  const matrices = bones.map((node, i) => mul(rest(node), skin.getInverseBindMatrices()!.getElement(i, [])))
  const points = Array.from({ length: positions.getCount() }, (_, i) => {
    const w: number[] = weights.getElement(i, [0, 0, 0, 0])
    const total = w.reduce((a, b) => a + b)
    return skinPoint(positions.getElement(i, []), joints.getElement(i, []), w.map((v) => v / total), matrices)
  })

  // Cross texture seams without welding the actual mesh.
  const seen = new Map<string, number>()
  const shared = points.map((p, i) => {
    const key = p.map((v) => v.toFixed(4)).join()
    if (!seen.has(key)) seen.set(key, i)
    return seen.get(key)!
  })
  const adjacent = points.map(() => new Set<number>())
  for (let i = 0; i < indices.length; i++) {
    const a = shared[indices[i]]
    const b = shared[indices[i % 3 === 2 ? i - 2 : i + 1]]
    adjacent[a].add(b)
    adjacent[b].add(a)
  }

  const fold = new Set(shared.filter((i) => {
    const [x, y, z] = points[i]
    return Math.abs(x) > 0.74 && y < 0.32 && y > -0.16 && z < 2
  }))
  if (!fold.size) throw new Error("Expected the folded wings of the 3 m dragon trial")
  for (const i of fold) {
    for (const k of adjacent[i]) {
      const [x, y, z] = points[k]
      if (Math.abs(x) > 0.26 && y <= 0.32 && y > -0.24 && z < 2.45 && z > -0.65) fold.add(k)
    }
  }
  // Smooth just the hinge. Pin the hanging edge to keep its thickness.
  let pull: number[] = points.map(([x, y, z], i) => {
    if (fold.has(shared[i])) return 1
    return y > 0.32 && Math.abs(x) > 0.54 && z < 2.38 && z > -0.55 && y < 0.62 ? 0.65 : 0
  })
  for (let pass = 0; pass < 5; pass++) {
    pull = pull.map((weight, i) => {
      if (fold.has(shared[i]) && points[i][1] < 0.17) return 1
      const near = [...adjacent[shared[i]]]
      return near.length ? (weight + near.reduce((sum, k) => sum + pull[k], 0) / near.length) / 2 : weight
    })
  }
  const spine = bones.indexOf(joint(drake, "Spine2"))
  const left = bones.indexOf(joint(drake, "LeftWing"))
  const right = bones.indexOf(joint(drake, "RightWing"))
  points.forEach(([x], i) => {
    if (pull[i] <= 0.001 && !joints.getElement(i, []).some((k) => bones[k].getName().includes("Wing"))) return
    joints.setElement(i, [x > 0 ? left : right, spine, 0, 0])
    weights.setElement(i, [pull[i], 1 - pull[i], 0, 0])
    mesh.getAttribute("WEIGHTS_1")?.setElement(i, [0, 0, 0, 0])
  })
}

// Use Fly Flap's elevation and timing for a restrained lift around the
// length of the fold. No spreading of the fingers or translation of the body.
function lift(drake: Document, source: Document) {
  fitFolds(drake)
  const { clip, times, track } = sample(drake, source, " (folded wings)")
  const frame = posed(clip)
  for (const [side, sign, suffix] of [["Left", 1, "l"], ["Right", -1, "r"]] as const) {
    const wing = joint(drake, `${side}Wing`)
    const from = joint(source, `wing_1_${suffix}`)
    const tip = joint(source, `wing_tip_${suffix}`)
    const parent = world(wing.getParentNode())
    const bind = world(wing)
    const keys = new Float32Array(times.length * 4)
    times.forEach((t, i) => {
      const at = frame(t)
      const a = at(from)
      const b = at(tip)
      const angle = Math.atan2(b[13] - a[13], Math.abs(b[12] - a[12]))
      const half = sign * Math.max(0, (angle + 1.25) * 0.33) / 2
      const turn: Quat = [0, 0, Math.sin(half), Math.cos(half)]
      keys.set(qunit(qmul(qinv(parent), qmul(turn, bind))), i * 4)
    })
    track(wing, keys)
  }
}

// These are loops in the local Asset Library. Keep every gesture in place and
// return to the same stance before the next one starts.
type Gesture = (u: number) => number
const wave = (cycles: number, u: number) => Math.sin(2 * Math.PI * cycles * u)
const pulse = (u: number, peak: number, width: number) =>
  Math.abs(u - peak) >= width ? 0 : (1 + Math.cos(Math.PI * (u - peak) / width)) / 2

function gesture(drake: Document, name: string, timing: number | Document) {
  const { motion, times, track } = typeof timing === "number" ? animation(drake, name, timing) : transfer(drake, timing)
  motion.setName(name)

  // Turns in degrees about the standing drake's axes, inherited by children.
  function turn(bone: string, pitch: Gesture, yaw: Gesture = () => 0, roll: Gesture = () => 0) {
    const target = joint(drake, bone)
    const parent = qinv(world(target.getParentNode()))
    const bind = world(target)
    const keys = new Float32Array(times.length * 4)
    times.forEach((_, i) => {
      const u = i / (times.length - 1)
      const half = Math.PI / 360
      const x = pitch(u) * half
      const z = roll(u) * half
      const rotation = qall(qy(yaw(u) * 2 * half), [Math.sin(x), 0, 0, Math.cos(x)], [0, 0, Math.sin(z), Math.cos(z)])
      keys.set(qunit(qall(parent, rotation, bind)), i * 4)
    })
    track(target, keys)
  }

  function body(open: Gesture, sway: number, beats: number) {
    for (const [side, sign] of [["Left", 1], ["Right", -1]] as const) {
      turn(`${side}Wing`, () => 0, undefined, (u) => sign * open(u))
    }
    // A wave travels down the tail. Fade its ends so a loop never snaps.
    for (let k = 1; k <= 6; k++) {
      turn(`Tail${k}`, (u) => -1.1 * pulse(u, 0.5, 0.5), (u) =>
        sway * (0.45 + k / 6) * Math.sin(Math.PI * u) ** 2 * wave(beats, u - k * 0.055))
    }
  }
  return { turn, body }
}

function adventure(drake: Document, roar: Document, breath: Document) {
  fitFolds(drake)
  // The Beast Escapes. The motion from Fire_Breath aims the poison sweep.
  gesture(drake, "Roar", roar).body((u) => 33 * pulse(u, 0.34, 0.32) + 21 * pulse(u, 0.68, 0.24), 8, 1.5)
  gesture(drake, "Poison Breath", breath).body((u) => 18 * pulse(u, 0.42, 0.42) + 8 * pulse(u, 0.76, 0.22), 6, 1)

  // Lift the left foreleg, unfurl the claw, rake inward and plant it again.
  const rend = gesture(drake, "Rend", 2)
  const wind = (u: number) => pulse(u, 0.26, 0.20)
  const rake = (u: number) => pulse(u, 0.47, 0.21)
  const reach = (u: number) => pulse(u, 0.4, 0.35)
  rend.turn("LeftArm", (u) => -66 * reach(u), (u) => 26 * wind(u) - 16 * rake(u), (u) => 18 * reach(u))
  rend.turn("LeftForeArm", (u) => 30 * wind(u) - 14 * rake(u))
  rend.turn("LeftFrontFoot", (u) => -37 * wind(u) + 60 * rake(u))
  rend.turn("Neck", (u) => -12 * wind(u) + 24 * rake(u), (u) => -11 * reach(u))
  rend.turn("Head", (u) => 8 * wind(u) - 6 * rake(u), (u) => 21 * wind(u) - 14 * rake(u))
  rend.body((u) => 26 * reach(u), 11, 1)

  const trapped = gesture(drake, "Netted", 3.25)
  const down = (u: number) => pulse(u, 0.5, 0.5)
  const struggle = (u: number) => wave(4, u) * down(u)
  trapped.turn("Neck", (u) => 38 * down(u) + 9 * struggle(u), (u) => 17 * struggle(u))
  trapped.turn("Neck1", (u) => 14 * down(u), (u) => 8 * struggle(u))
  trapped.turn("Head", (u) => -24 * down(u), (u) => 12 * struggle(u), (u) => 21 * struggle(u))
  trapped.body((u) => 13 * down(u) + 11 * struggle(u), 12, 3)

  // At half health it slows and looks for a way up to the warehouse roofs.
  const roofs = gesture(drake, "Eye the Roofs", 4.5)
  const look = (u: number) => pulse(u, 0.61, 0.38)
  roofs.turn("Neck", (u) => 18 * pulse(u, 0.14, 0.14) - 12 * look(u), (u) => -23 * look(u))
  roofs.turn("Head", (u) => -35 * look(u), (u) => -28 * look(u) + 16 * pulse(u, 0.76, 0.14), (u) => 10 * look(u))
  roofs.body((u) => 29 * pulse(u, 0.72, 0.23), 5, 1)

  // The Speech. Behind the curtain the animal is calm and well fed.
  const calm = gesture(drake, "Caged Idle", 2.5)
  calm.turn("Neck", (u) => 5 * wave(2, u), (u) => 9 * wave(1, u))
  calm.turn("Head", (u) => -3 * wave(2, u), (u) => 13 * wave(1, u), (u) => 5 * pulse(u, 0.65, 0.23))
  calm.body((u) => 3 * (1 - Math.cos(4 * Math.PI * u)), 4, 1)
}

const trial = "asset-library/characters/forest-drake-dragon"

// Preserve the unanimated pilot exports for the earlier wing comparisons and
// repeat builds. A fresh pilot run with no clips supplies a new clean copy.
async function bareRig(io: NodeIO, file: string) {
  const original = `${trial}/pilot/bare-${file}`
  const current = `${trial}/${file}`
  const doc = await io.read(current)
  if (doc.getRoot().listAnimations().length) return io.read(original)
  await copyFile(current, original)
  return doc
}

// Keep the untouched stock clips and weights for repeat builds.
async function fitOriginal() {
  const dir = "asset-library/characters/forest-drake"
  const io = await gltfIO()
  const path = `${dir}/figure.json`
  const figure: Figure = JSON.parse(await readFile(path, "utf8"))
  const files = new Map<string, Uint8Array>()
  for (const level of figure.lods) {
    const file = `${dir}/${level.file}`
    const clean = `${dir}/pilot/original-${level.file}`
    const current = await io.read(file)
    const fitted = current.getRoot().listMaterials().some((m) => m.getName() === "Drake eyes")
    if (!fitted) await copyFile(file, clean)
    const drake = fitted ? await io.read(clean) : current
    groundDrake(drake)
    level.triangles = await addDrakeEyes(drake)
    const bytes = await io.writeBinary(drake)
    const result = await io.readBinary(bytes)
    checkDrakeStance(result, level.file)
    const saved = result.getRoot()
    if (saved.listAnimations().map((a) => a.getName()).sort().join() !== [...figure.clips].sort().join()) throw new Error(`Clip mismatch in ${file}`)
    level.megabytes = Math.round(bytes.length / 1048576 * 100) / 100
    figure.rig.bones = saved.listSkins()[0].listJoints().length
    files.set(file, bytes)
  }
  figure.faceFrame = { lift: 0.035, forward: 0.36, distance: 1.65 }
  figure.source.built = new Date().toISOString().slice(0, 10)
  for (const [file, bytes] of files) await writeFile(file, bytes)
  await writeFile(path, JSON.stringify(figure, null, 2) + "\n")
}

async function buildLibraryClips() {
  const io = await gltfIO()
  const roar = await io.read(`${library}/roar.glb`)
  const breath = await io.read(`${library}/fire-breath.glb`)
  const path = `${trial}/figure.json`
  const figure: Figure = JSON.parse(await readFile(path, "utf8"))
  const files = new Map<string, Uint8Array>()
  for (const level of figure.lods) {
    const drake = await bareRig(io, level.file)
    adventure(drake, roar, breath)
    level.triangles = await addDrakeEyes(drake)
    const bytes = await io.writeBinary(drake)
    const saved = await io.readBinary(bytes)
    const report = inspectDocumentClips(level.file, saved)
    if (!report.ok) throw new Error(JSON.stringify(report.gates))
    const clips = saved.getRoot().listAnimations().map((a) => a.getName())
    if (files.size && clips.join() !== figure.clips.join()) throw new Error(`Clip mismatch in ${level.file}`)
    figure.clips = clips
    level.megabytes = Math.round(bytes.length / 1048576 * 100) / 100
    files.set(level.file, bytes)
    console.log(level.file, figure.clips.join(", "))
  }
  for (const [file, bytes] of files) await writeFile(`${trial}/${file}`, bytes)
  await writeFile(path, JSON.stringify(figure, null, 2) + "\n")
}

async function main() {
  if (process.argv.includes("--original") || process.argv.includes("--eyes")) return fitOriginal()
  if (process.argv.includes("--library")) return buildLibraryClips()
  const io = await gltfIO()
  await mkdir(`${library}/review`, { recursive: true })
  if (process.argv.includes("--wings")) {
    const dragon = await bareRig(io, "lod0.glb")
    const flap = await io.read(`${library}/fly-flap.glb`)
    wings(dragon, flap, 0.2)
    wings(dragon, flap, 1)
    wings(dragon, await io.read(`${library}/fly-glide.glb`), 1)
    await io.write(`${library}/review/wings.glb`, dragon)
    const folded = await bareRig(io, "lod0.glb")
    lift(folded, flap)
    await io.write(`${library}/review/lift.glb`, folded)
    return
  }
  const drake = await io.read("asset-library/characters/forest-drake/lod0.glb")
  for (const name of ["fire-breath", "roar"]) transfer(drake, await io.read(`${library}/${name}.glb`))
  await io.write(`${library}/review/forest-drake.glb`, drake)
}
void main()
