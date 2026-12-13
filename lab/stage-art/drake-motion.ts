// Review only. Run from the repo root with pnpm exec tsx lab/stage-art/drake-motion.ts.
// Mesh2Motion's CC0 dragon GLBs go in asset-library/moves/m2m-dragon (see plans/four-legged-beasts.md).
import { mkdir } from "node:fs/promises"
import type { Document, Node } from "@gltf-transform/core"
import { gltfIO } from "../../asset-library/pipeline/gltf"
import { type Quat, qbetween, qinv, qmul, qscale, qunit } from "../../asset-library/pipeline/quat"
import { mul, posed, skinPoint } from "../../asset-library/pipeline/pose"
import { reader } from "../../asset-library/pipeline/retarget"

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
  const times = Float32Array.from({ length: Math.round(duration * 24) + 1 }, (_, i) => i / 24)
  const buffer = drake.getRoot().listBuffers()[0]
  const input = drake.createAccessor().setType("SCALAR").setArray(times).setBuffer(buffer)
  const motion = drake.createAnimation(clip.getName() + suffix)

  function track(target: Node, keys: Float32Array<ArrayBuffer>) {
    const output = drake.createAccessor().setType("VEC4").setArray(keys).setBuffer(buffer)
    const sampler = drake.createAnimationSampler().setInput(input).setOutput(output)
    motion.addSampler(sampler).addChannel(drake.createAnimationChannel().setTargetNode(target).setTargetPath("rotation").setSampler(sampler))
  }
  return { clip, read, times, duration, track }
}

function transfer(drake: Document, source: Document) {
  const { read, times, duration, track } = sample(drake, source)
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

// The folded wings join the ribs along their upper edges. For this LOD only,
// find each hanging panel below that seam and let the whole fold turn together.
// This is a pose study. The reweighted copy never plays a body clip.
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

async function main() {
  const io = await gltfIO()
  await mkdir(`${library}/review`, { recursive: true })
  if (process.argv.includes("--wings")) {
    const dragon = await io.read("asset-library/characters/forest-drake-dragon/lod0.glb")
    const flap = await io.read(`${library}/fly-flap.glb`)
    wings(dragon, flap, 0.2)
    wings(dragon, flap, 1)
    wings(dragon, await io.read(`${library}/fly-glide.glb`), 1)
    await io.write(`${library}/review/wings.glb`, dragon)
    const folded = await io.read("asset-library/characters/forest-drake-dragon/lod0.glb")
    lift(folded, flap)
    await io.write(`${library}/review/lift.glb`, folded)
    return
  }
  const drake = await io.read("asset-library/characters/forest-drake/lod0.glb")
  for (const name of ["fire-breath", "roar"]) transfer(drake, await io.read(`${library}/${name}.glb`))
  await io.write(`${library}/review/forest-drake.glb`, drake)
}
void main()
