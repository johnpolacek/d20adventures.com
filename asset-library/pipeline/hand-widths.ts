// Follow cross sections of the actual skin into Idle. The rig's first
// joints can be several cm past the knuckles. Never size digits from them.
import type { Document } from "@gltf-transform/core"
import { Vector3 } from "three"
import { mul, posed, positionsAt, skinPoint } from "./pose"

type Point = { rest: Vector3; idle: Vector3 }
type Edge = [Point, Point]
const round = (n: number) => Math.round(n * 10) / 10

// Join segments by position across UV and material seams. Report every
// contour, even when a web joins two fingers or the plane misses a tip.
export function widths(edges: Edge[], across: Vector3) {
  const graph = new Map<string, Set<string>>()
  const points = new Map<string, Point>()
  for (const edge of edges) {
    const [a, b] = edge.map((p) => {
      const key = p.rest.toArray().map((x) => Math.round(x * 1000)).join()
      if (!graph.has(key)) graph.set(key, new Set())
      points.set(key, p)
      return key
    })
    if (a !== b) {
      graph.get(a)!.add(b)
      graph.get(b)!.add(a)
    }
  }
  const groups = []
  for (const key of graph.keys()) {
    const group = new Set([key])
    let closed = true
    for (const i of group) {
      const neighbors = graph.get(i)!
      if (neighbors.size !== 2) closed = false
      for (const j of neighbors) group.add(j)
      graph.delete(i)
    }
    const row = Array.from(group, (k) => points.get(k)!)
    const diameter = (pose: keyof Point) => {
      let size = 0
      for (const a of row) for (const b of row) size = Math.max(size, a[pose].distanceToSquared(b[pose]))
      return round(Math.sqrt(size))
    }
    const x = round(row.reduce((sum, p) => sum + p.rest.dot(across), 0) / row.length)
    groups.push({ x, closed, rest: diameter("rest"), idle: diameter("idle") })
  }
  return groups.sort((a, b) => b.x - a.x)
}

export function handWidths(doc: Document, idleName: string, height: number) {
  const root = doc.getRoot()
  const idle = root.listAnimations().find((a) => a.getName() === idleName)
  const skin = root.listSkins()[0]
  const ibm = skin?.getInverseBindMatrices()
  if (!idle || !ibm) return []
  const bones = skin.listJoints()
  const names = bones.map((j) => j.getName().replace(/^mixamorig:?/, ""))
  const bind = posed(null)(0)
  const animated = posed(idle)(0.6)
  const matrices = [bind, animated].map((read) => bones.map((b, i) => mul(read(b), ibm.getElement(i, []))))
  const parts = root.listNodes().filter((n) => n.getSkin() === skin).flatMap((n) => n.getMesh()?.listPrimitives() ?? [])
  const hands = []
  for (const side of ["Left", "Right"]) {
    const hand = side + "Hand"
    const [wrist, index, middle, little] = ["", "Index1", "Middle1", "Pinky1"].map((s) => bones[names.indexOf(hand + s)])
    if (!wrist || !index || !middle || !little) continue
    const at = (b: typeof wrist) => new Vector3().fromArray(bind(b), 12)
    const origin = at(wrist)
    const axis = at(middle).sub(origin).normalize()
    const across = at(index).sub(at(little)).projectOnPlane(axis).normalize()
    // Scale the three reference planes and the sleeve exclusion radius
    // together. They sample different shapes, so keep their actual levels.
    const scale = height / 1.82
    const cuts = [125, 140, 150].map((mm) => ({ mm: round(mm * scale), edges: [] as Edge[] }))
    const active = names.map((n) => n.startsWith(hand))
    for (const part of parts) {
      const jointIds = part.getAttribute("JOINTS_0")
      const influence = part.getAttribute("WEIGHTS_0")
      const idx = part.getIndices()?.getArray()
      if (!jointIds || !influence || !idx) continue
      const rest = positionsAt(doc, part, null)(0), pose = positionsAt(doc, part, idle)(0.6)
      const vertices = new Map<number, Point & { y: number }>()
      const joints: number[] = [], weights: number[] = []
      for (let i = 0; i < jointIds.getCount(); i++) {
        jointIds.getElement(i, joints)
        influence.getElement(i, weights)
        if (!joints.some((j, k) => active[j] && weights[k] > 0)) continue
        const p = new Vector3().fromArray(skinPoint(rest(i), joints, weights, matrices[0])).sub(origin).multiplyScalar(1000)
        if (p.length() > 264 * scale) continue
        const q = new Vector3().fromArray(skinPoint(pose(i), joints, weights, matrices[1])).multiplyScalar(1000)
        vertices.set(i, { rest: p, idle: q, y: p.dot(axis) })
      }
      for (let t = 0; t < idx.length; t += 3) {
        const a = vertices.get(idx[t])
        if (!a) continue
        const b = vertices.get(idx[t + 1]), c = vertices.get(idx[t + 2])
        if (!b || !c) continue
        for (const cut of cuts) {
          const line = []
          for (const [u, v] of [[a, b], [b, c], [c, a]]) {
            if ((u.y < cut.mm) === (v.y < cut.mm)) continue
            const f = (cut.mm - u.y) / (v.y - u.y)
            line.push({ rest: u.rest.clone().lerp(v.rest, f), idle: u.idle.clone().lerp(v.idle, f) })
          }
          if (line.length === 2) cut.edges.push([line[0], line[1]])
        }
      }
    }
    hands.push({ side, cuts: cuts.map(({ mm, edges }) => ({ mm, contours: widths(edges, across) })) })
  }
  return hands
}
