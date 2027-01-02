// Finds where a weapon hangs on a figure (packages/stage/src/figures/kits.ts): beside the belt, as close to the clothes
// as its sheath or its haft can lie without going into them.
//
//   node --import tsx asset-library/pipeline/hang.ts <figure> <L|R> <belt> <ahead> <back> [below] [above] [most]
//
// `belt` is how high it hangs, as a share of the figure's height. `ahead` is how far in front of the hip joint, and
// `back` how many degrees the blade leans to the rear. `below` and `above` are how far the weapon runs each way from
// there, and `most` is how far out cloth may count, which leaves out a cloak. All in the figure's own units. It prints the
// `at` and `points` of a Place.

import { existsSync } from "node:fs"
import { Matrix4, Vector3 } from "three"
import { gltfIO, readUnpacked } from "./gltf"

const [figure, side, ...rest] = process.argv.slice(2)
const [belt, ahead, back, below = 0.5, above = 0.12, most = 9] = rest.map(Number)
const file = `asset-library/characters/${figure}/lod1.glb`
if (!existsSync(file) || (side !== "L" && side !== "R") || !(belt > 0 && belt < 1)) throw new Error("usage: hang.ts <figure> <L|R> <belt 0-1> <ahead> <back degrees> [below] [above] [most]")

async function main() {
  const doc = await readUnpacked(await gltfIO(), file)
  const points: Vector3[] = []
  let hips = new Vector3()
  for (const node of doc.getRoot().listNodes()) {
    if (/Hips$/.test(node.getName())) hips = new Vector3(...node.getWorldTranslation())
    const [mesh, skin] = [node.getMesh(), node.getSkin()]
    if (!mesh || !skin) continue
    const joints = skin.listJoints()
    const inverse = skin.getInverseBindMatrices()
    const binds = joints.map((j, i) => new Matrix4().fromArray(j.getWorldMatrix()).multiply(new Matrix4().fromArray(inverse?.getElement(i, []) ?? new Matrix4().toArray())))
    const arm = joints.map((j) => /Arm|Hand|Shoulder/.test(j.getName()))
    for (const p of mesh.listPrimitives()) {
      if (/^gear-/.test(p.getMaterial()?.getName() ?? "")) continue
      const [position, joint, weight] = ["POSITION", "JOINTS_0", "WEIGHTS_0"].map((n) => p.getAttribute(n))
      if (!position || !joint || !weight) continue
      for (let i = 0; i < position.getCount(); i++) {
        const [v, j, w] = [position.getElement(i, [0, 0, 0]), joint.getElement(i, [0, 0, 0, 0]), weight.getElement(i, [0, 0, 0, 0])]
        if (j.reduce((sum, k, n) => sum + (arm[k] ? w[n] : 0), 0) > 0.4) continue
        const at = new Vector3()
        for (const [n, k] of j.entries()) if (w[n]) at.addScaledVector(new Vector3(...(v as [number, number, number])).applyMatrix4(binds[k]), w[n])
        points.push(at)
      }
    }
  }
  const low = Math.min(...points.map((p) => p.y))
  const tall = Math.max(...points.map((p) => p.y)) - low
  const out = side === "L" ? 1 : -1
  const mouth = { y: low + belt * tall, z: hips.z + ahead }
  const lean = (back * Math.PI) / 180
  // Half of how wide a sheath is, and of how thick.
  const [WIDE, THICK] = [0.03, 0.014]
  const cloth: { t: number; x: number }[] = []
  for (let t = -above; t <= below; t += 0.02) {
    const [y, z] = [mouth.y - Math.cos(lean) * t, mouth.z - Math.sin(lean) * t]
    const near = points.filter((p) => Math.hypot(p.y - y, p.z - z) < WIDE && out * p.x > 0 && out * p.x < most).map((p) => out * p.x)
    if (near.length) cloth.push({ t, x: Math.max(...near) + THICK })
  }
  // The line that clears every point of it and lies nearest to them all.
  let best = { at: 0, slope: 0, off: Infinity }
  for (let slope = -0.35; slope <= 0.5; slope += 0.01) {
    const at = Math.max(...cloth.map((c) => c.x - slope * c.t))
    const off = cloth.reduce((sum, c) => sum + (at + slope * c.t - c.x) ** 2, 0)
    if (off < best.off) best = { at, slope, off }
  }
  const points3 = new Vector3(out * best.slope, -Math.cos(lean), -Math.sin(lean)).normalize()
  const say = (v: number[]) => `[${v.map((n) => Number(n.toFixed(3))).join(", ")}]`
  console.log(`${figure}: { at: ${say([out * best.at, mouth.y, mouth.z])}, points: ${say(points3.toArray())} }  // ${tall.toFixed(2)} tall, cloth ${cloth.map((c) => c.x.toFixed(2)).join(" ")}`)
}

void main()
