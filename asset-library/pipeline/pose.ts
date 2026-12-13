// A skinned figure posed at a moment of a clip, for the checks that measure it (armcheck.ts, legcheck.ts).

import type { Animation, Document, Node, Primitive } from "@gltf-transform/core"
import { Matrix4, Vector3 } from "three"
import { reader } from "./retarget"

export type Mat = number[]

// Column-major 4x4 matrices, as glTF keeps them.
export const mul = (a: Mat, b: Mat): Mat => {
  const out = new Array(16).fill(0)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]
  return out
}
export const local = (t: number[], [x, y, z, w]: number[], s: number[]): Mat => [
  (1 - 2 * (y * y + z * z)) * s[0],
  2 * (x * y + w * z) * s[0],
  2 * (x * z - w * y) * s[0],
  0,
  2 * (x * y - w * z) * s[1],
  (1 - 2 * (x * x + z * z)) * s[1],
  2 * (y * z + w * x) * s[1],
  0,
  2 * (x * z + w * y) * s[2],
  2 * (y * z - w * x) * s[2],
  (1 - 2 * (x * x + y * y)) * s[2],
  0,
  t[0],
  t[1],
  t[2],
  1,
]
export const angle = (a: number[], b: number[]) =>
  (Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b) || 1)))) * 180) / Math.PI

// A wrist can land in the right place while the sleeve winds up. Compare
// the bend axis pulled back into bind space by each segment's skin matrix.
// A straight arm has no stable bend plane.
export function elbowTwist(upper: number[], fore: number[], upperSkin: Mat, foreSkin: Mat) {
  const axis = new Vector3().fromArray(upper).normalize().cross(new Vector3().fromArray(fore).normalize())
  if (axis.lengthSq() < 1e-6) return null
  const rest = (skin: Mat) => axis.clone().transformDirection(new Matrix4().fromArray(skin).invert())
  return (rest(upperSkin).angleTo(rest(foreSkin)) * 180) / Math.PI
}

// glTF adds corrective shape deltas before applying the bones. Sample the
// weights once per frame, then use the same surface for edge and pinch tests.
export function positionsAt(doc: Document, prim: Primitive, clip: Animation | null) {
  const base = prim.getAttribute("POSITION")
  if (!base) throw new Error("Missing vertex positions")
  const original = (i: number) => base.getElement(i, [0, 0, 0])
  const deltas = prim.listTargets().map((t) => t.getAttribute("POSITION"))
  if (!deltas.some(Boolean)) return () => original

  const node = doc.getRoot().listNodes().find((n) => n.getMesh()?.listPrimitives().includes(prim))
  const defaults = node?.getWeights().length ? node.getWeights() : node?.getMesh()?.getWeights() ?? []
  const sampler = clip?.listChannels().find((c) => c.getTargetPath() === "weights" && c.getTargetNode() === node)?.getSampler()
  const times = Array.from(sampler?.getInput()?.getArray() ?? [])
  const output = sampler?.getOutput()
  const mode = sampler?.getInterpolation()
  const cubic = mode === "CUBICSPLINE"
  if (sampler && (!times.length || output?.getCount() !== times.length * deltas.length * (cubic ? 3 : 1))) {
    throw new Error(`Invalid shape weights in ${clip?.getName()}`)
  }
  return (time: number) => {
    const next = times.findIndex((t) => t > time)
    const a = next < 0 ? times.length - 1 : Math.max(0, next - 1)
    const active = deltas.flatMap((delta, k) => {
      if (!delta) return []
      let weight = defaults[k] ?? 0
      if (output) {
        const value = (key: number, tangent = 0) => output.getScalar((cubic ? key * 3 + 1 + tangent : key) * deltas.length + k)
        weight = value(a)
        if (next > 0 && mode !== "STEP") {
          const dt = times[next] - times[a]
          const t = (time - times[a]) / dt
          if (cubic) {
            const s = t * t * (3 - 2 * t)
            weight += s * (value(next) - weight) + dt * t * (1 - t) * ((1 - t) * value(a, 1) - t * value(next, -1))
          } else weight += t * (value(next) - weight)
        }
      }
      return weight ? [{ delta, weight }] : []
    })
    if (!active.length) return original
    return (i: number) => {
      const point = original(i)
      for (const { delta, weight } of active) {
        const d = delta.getElement(i, [0, 0, 0])
        for (let k = 0; k < 3; k++) point[k] += weight * d[k]
      }
      return point
    }
  }
}

// Every node's place in the world at a time of a clip, its parents' above it. With no clip, the figure at rest.
export function posed(clip: Animation | null) {
  const read = clip ? reader(clip) : null
  return (time: number) => {
    const memo = new Map<Node, Mat>()
    const world = (node: Node): Mat => {
      const had = memo.get(node)
      if (had) return had
      const up = node.getParentNode()
      const own = read ? local(read(node, "translation", time), read(node, "rotation", time), node.getScale()) : local(node.getTranslation(), node.getRotation(), node.getScale())
      const now = up ? mul(world(up), own) : own
      memo.set(node, now)
      return now
    }
    return world
  }
}

// A point of the mesh moved by its bones: `skinned` is each joint's world matrix times its inverse bind.
export function skinPoint(p: number[], j: number[], w: number[], skinned: Mat[]) {
  const out = [0, 0, 0]
  for (let k = 0; k < 4; k++) {
    if (!w[k]) continue
    const m = skinned[j[k]]
    for (let r = 0; r < 3; r++) out[r] += w[k] * (m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r])
  }
  return out
}
