// Review only. Run from the repo root with pnpm exec tsx lab/stage-art/drake-motion.ts.
// Mesh2Motion's CC0 dragon GLBs go in asset-library/moves/m2m-dragon (see plans/four-legged-beasts.md).
import { mkdir } from "node:fs/promises"
import type { Document, Node } from "@gltf-transform/core"
import { gltfIO } from "../../asset-library/pipeline/gltf"
import { type Quat, qinv, qmul, qscale, qunit } from "../../asset-library/pipeline/quat"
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

function transfer(drake: Document, source: Document) {
  const clip = source.getRoot().listAnimations()[0]
  const read = reader(clip)
  const duration = Math.max(...clip.listSamplers().map((s) => s.getInput()!.getMax([])[0]))
  const times = Float32Array.from({ length: Math.round(duration * 24) + 1 }, (_, i) => i / 24)
  const buffer = drake.getRoot().listBuffers()[0]
  const input = drake.createAccessor().setType("SCALAR").setArray(times).setBuffer(buffer)
  const motion = drake.createAnimation(clip.getName())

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
    const output = drake.createAccessor().setType("VEC4").setArray(keys).setBuffer(buffer)
    const sampler = drake.createAnimationSampler().setInput(input).setOutput(output)
    motion.addSampler(sampler).addChannel(drake.createAnimationChannel().setTargetNode(target).setTargetPath("rotation").setSampler(sampler))
  }
}

async function main() {
  const io = await gltfIO()
  const drake = await io.read("asset-library/characters/forest-drake/lod0.glb")
  for (const name of ["fire-breath", "roar"]) transfer(drake, await io.read(`${library}/${name}.glb`))
  await mkdir(`${library}/review`, { recursive: true })
  await io.write(`${library}/review/forest-drake.glb`, drake)
}
void main()
