// A figure made from a picture is one skin, its weapons and all, so its sword cannot leave the belt when it is drawn, and a
// sword its story gives it no reason to wear cannot be left off. This cuts a weapon loose of the skin along the crease
// where the two meet, and closes the body behind it. The body's own picture, points and weights are kept.
//
//   node --import tsx asset-library/pipeline/part-gear.ts <figure> [--look <folder>]
//
// What to cut is in the figure's gear.json, each part by the line it lies on, in the figure's own units:
//   { "drop": true }             is left off for good
//   { "name": "gear-sword-hilt" } is kept as a run of its own in the mesh, which the stage hides when the weapon is drawn
//                                (packages/stage/src/figures/modelled.ts)
//   "line"                       points down the middle of it, each x, y, z and how far out is surely part of it
//   "most"                       how far from the line any of it can be
//   "flat"                       for a sheath or a blade, the way its flat side faces and how many times wider than thick it is
//   "cloth"                      a place on the body whose cloth should close it, where what is nearest is the wrong one
// It writes every level where it lies and does nothing to a figure already cut. pilot.ts cuts a figure it builds again.
// --look leaves it be and writes each level there for Blender, with its weapons and without.
//
// The crease is found as the cheapest way round the weapon: short, along a fold, and where the picture changes colour. What
// closes the body wears a patch of the cloth beside it.

import { existsSync } from "node:fs"
import { readFile, stat, writeFile } from "node:fs/promises"
import { pathToFileURL } from "node:url"
import type { Accessor, Document, Primitive } from "@gltf-transform/core"
import sharp from "sharp"
import { Line3, Triangle, Vector3 } from "three"
import { gltfIO } from "./gltf"

export interface Part {
  name?: string
  drop?: true
  line: [number, number, number, number][]
  most: number
  cloth?: [number, number, number]
  flat?: [number, number, number, number]
}
type Run = { name: string; points: number; corners: number }
interface Picture {
  data: Buffer
  width: number
  height: number
}

// The skin of a level, its points told apart by where they are and not by their place in the picture.
function surface(prim: Primitive) {
  const at = prim.getAttribute("POSITION") as Accessor
  const index = Array.from(prim.getIndices()?.getArray() ?? [])
  const ids = new Map<string, number>()
  const weld: number[] = []
  const place: Vector3[] = []
  const p = [0, 0, 0]
  for (let i = 0; i < at.getCount(); i++) {
    at.getElement(i, p)
    const key = p.join()
    if (!ids.has(key)) {
      ids.set(key, place.length)
      place.push(new Vector3(...(p as [number, number, number])))
    }
    weld.push(ids.get(key) as number)
  }
  const faces = index.length / 3
  const corner = (f: number, k: number) => weld[index[3 * f + k]]
  const spot = (f: number, k: number) => place[corner(f, k)]
  const middle = (f: number) => new Vector3().add(spot(f, 0)).add(spot(f, 1)).add(spot(f, 2)).divideScalar(3)
  const normal = (f: number) => new Vector3().subVectors(spot(f, 1), spot(f, 0)).cross(new Vector3().subVectors(spot(f, 2), spot(f, 0)))
  return { index, weld, place, faces, corner, spot, middle, normal }
}
type Surface = ReturnType<typeof surface>

const near = new Vector3()
// How far out of a part's line a point is, and how far is surely still the part there.
function out(part: Part, p: Vector3) {
  let best = { far: Infinity, sure: 0 }
  for (let i = 0; i + 1 < part.line.length; i++) {
    const [a, b] = [part.line[i], part.line[i + 1]]
    const line = new Line3(new Vector3(a[0], a[1], a[2]), new Vector3(b[0], b[1], b[2]))
    const t = line.closestPointToPointParameter(p, true)
    line.at(t, near).subVectors(p, near)
    if (part.flat) {
      const [x, y, z, times] = part.flat
      const through = near.x * x + near.y * y + near.z * z
      near.addScaledVector(new Vector3(x, y, z), through * (times - 1))
    }
    const far = near.length()
    if (far < best.far) best = { far, sure: a[3] + (b[3] - a[3]) * t }
  }
  return best
}

const edgeKey = (a: number, b: number) => (a < b ? a * 1e7 + b : b * 1e7 + a)
function neighbours(s: Surface, among: readonly number[]) {
  const edges = new Map<number, { f: number; a: number; b: number }[]>()
  for (const f of among)
    for (let k = 0; k < 3; k++) {
      const [a, b] = [s.corner(f, k), s.corner(f, (k + 1) % 3)]
      const key = edgeKey(a, b)
      edges.set(key, [...(edges.get(key) ?? []), { f, a, b }])
    }
  return edges
}

const texel = ({ data, width, height }: Picture, u: number, v: number) => {
  const wrap = (n: number) => n - Math.floor(n)
  const i = 3 * (Math.min(height - 1, Math.floor(wrap(v) * height)) * width + Math.min(width - 1, Math.floor(wrap(u) * width)))
  return [data[i], data[i + 1], data[i + 2]]
}
const apart = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
// Two cloths, by their hue more than by their shade: a fold is light and dark, and is one cloth.
const unlike = (a: number[], b: number[]) => {
  const [light, dark] = [a, b].map((c) => (c[0] + c[1] + c[2]) / 3)
  const hue = [0, 1, 2].map((k) => a[k] / (light + 12) - b[k] / (dark + 12))
  return (light - dark) ** 2 + (Math.hypot(hue[0], hue[1], hue[2]) * 120) ** 2
}

// The faces of a part: those surely in it, and as far round them as the cheapest cut.
function within(s: Surface, part: Part, colour: (f: number) => number[]): Set<number> {
  const near: number[] = []
  const sure = new Map<number, "part" | "body">()
  for (let f = 0; f < s.faces; f++) {
    const { far, sure: reach } = out(part, s.middle(f))
    if (far > part.most * 1.5) continue
    near.push(f)
    if (far < reach) sure.set(f, "part")
    else if (far > part.most) sure.set(f, "body")
  }
  if (![...sure.values()].includes("part")) throw new Error(`nothing lies on the line of ${part.name ?? "a part"}`)
  // A flow from the one to the other through the edges between faces, each as wide as it is dear to cut.
  const node = new Map(near.map((f, i) => [f, i + 2]))
  const to: number[] = [], room: number[] = []
  const from: number[][] = Array.from({ length: near.length + 2 }, () => [])
  const pipe = (a: number, b: number, there: number, back: number) => {
    from[a].push(to.length)
    to.push(b)
    room.push(there)
    from[b].push(to.length)
    to.push(a)
    room.push(back)
  }
  const [source, sink] = [0, 1]
  for (const [f, side] of sure) side === "part" ? pipe(source, node.get(f)!, 1e9, 0) : pipe(node.get(f)!, sink, 1e9, 0)
  for (const beside of neighbours(s, near).values()) {
    if (beside.length !== 2) continue
    const [one, two] = beside
    const long = s.place[one.a].distanceTo(s.place[one.b])
    const [n, m] = [s.normal(one.f).normalize(), s.normal(two.f).normalize()]
    // A fold in, where a weapon lies on cloth, and not a ridge.
    const into = new Vector3().subVectors(s.middle(two.f), s.middle(one.f)).dot(n) > 0
    const fold = Math.acos(Math.max(-1, Math.min(1, n.dot(m))))
    const change = apart(colour(one.f), colour(two.f))
    pipe(node.get(one.f)!, node.get(two.f)!, long * (0.03 + Math.exp(-(into ? fold : 0) / 0.25) * Math.exp(-change / 30)), 0)
    room[room.length - 1] = room[room.length - 2]
  }
  const level = new Int32Array(from.length)
  const spread = () => {
    level.fill(-1)
    level[source] = 0
    const line = [source]
    for (const n of line) for (const e of from[n]) if (room[e] > 1e-9 && level[to[e]] < 0) {
      level[to[e]] = level[n] + 1
      line.push(to[e])
    }
    return level[sink] >= 0
  }
  while (spread()) {
    const next = new Int32Array(from.length)
    // Depth first without recursion, since a path can run through thousands of faces.
    for (;;) {
      const path: number[] = []
      let n = source
      while (n !== sink) {
        const e = from[n][next[n]]
        if (e === undefined) {
          if (n === source) break
          const back = path.pop() as number
          n = to[back ^ 1]
          next[n]++
        } else if (room[e] > 1e-9 && level[to[e]] === level[n] + 1) {
          path.push(e)
          n = to[e]
        } else next[n]++
      }
      if (n !== sink) break
      const least = Math.min(...path.map((e) => room[e]))
      for (const e of path) {
        room[e] -= least
        room[e ^ 1] += least
      }
    }
  }
  spread()
  return new Set(near.filter((f) => level[node.get(f)!] >= 0))
}

// Crumbs of the body left round a part when it is gone: pieces joined to nothing else and no bigger than it is.
function crumbs(s: Surface, parts: readonly Part[], owner: Int16Array) {
  const near: number[] = []
  for (let f = 0; f < s.faces; f++) if (owner[f] < 0 && parts.some((p) => out(p, s.middle(f)).far < p.most * 2)) near.push(f)
  const up = new Map(near.map((f) => [f, f]))
  const find = (f: number): number => {
    while (up.get(f) !== f) f = up.get(f) as number
    return f
  }
  const edges = neighbours(s, near)
  for (const beside of edges.values()) for (const { f } of beside.slice(1)) up.set(find(f), find(beside[0].f))
  const groups = new Map<number, number[]>()
  for (const f of near) groups.set(find(f), [...(groups.get(find(f)) ?? []), f])
  for (const group of groups.values()) {
    const i = parts.findIndex((p) => group.every((f) => out(p, s.middle(f)).far < p.most))
    if (i >= 0) for (const f of group) owner[f] = i
  }
}

// A lighter level's faces take after the finest one's they lie on.
function like(fine: Surface, owner: Int16Array, parts: readonly Part[], s: Surface) {
  const candidates = parts.map((p) => Array.from({ length: fine.faces }, (_, f) => f).filter((f) => out(p, fine.middle(f)).far < p.most * 1.6).map((f) => ({ t: new Triangle(fine.spot(f, 0), fine.spot(f, 1), fine.spot(f, 2)), at: fine.middle(f), owner: owner[f] })))
  const found = new Int16Array(s.faces).fill(-1)
  const hit = new Vector3()
  for (let f = 0; f < s.faces; f++) {
    const m = s.middle(f)
    const i = parts.findIndex((p) => out(p, m).far < p.most)
    if (i < 0) continue
    const points = [m, ...[0, 1, 2].map((k) => m.clone().lerp(s.spot(f, k), 0.6))]
    const votes = points.filter((p) => {
      let best = Infinity, whose = -1
      for (const c of candidates[i]) {
        if (Math.abs(c.at.y - p.y) > 0.06) continue
        const d = c.t.closestPointToPoint(p, hit).distanceToSquared(p)
        if (d < best) [best, whose] = [d, c.owner]
      }
      return whose === i
    }).length
    if (votes >= 2) found[f] = i
  }
  return found
}

// The holes the cut leaves, each a ring of points with the body on its outside.
function rings(s: Surface, owner: Int16Array) {
  const touching = Array.from({ length: s.faces }, (_, f) => f)
  const next = new Map<number, number[]>()
  for (const beside of neighbours(s, touching).values()) {
    const kept = beside.filter((e) => owner[e.f] < 0)
    if (kept.length !== 1 || beside.length < 2) continue
    // The way round that a face closing it goes.
    const { a, b } = kept[0]
    next.set(b, [...(next.get(b) ?? []), a])
  }
  const found: number[][] = []
  for (const start of next.keys()) {
    while (next.get(start)?.length) {
      const ring = [start]
      const seen = new Map([[start, 0]])
      let at = start
      for (;;) {
        const on = next.get(at)
        if (!on?.length) break
        // The sharpest turn first, where two holes meet at a point.
        const to = on.pop() as number
        const before = seen.get(to)
        if (before !== undefined) {
          const loop = ring.slice(before)
          if (loop.length > 2) found.push(loop)
          for (const p of loop) seen.delete(p)
          ring.length = before
          if (!ring.length) break
          seen.set(to, before)
          ring.push(to)
          at = to
          continue
        }
        seen.set(to, ring.length)
        ring.push(to)
        at = to
      }
      if (!next.get(start)?.length) break
    }
  }
  return found
}

// Closes a ring with the least cloth.
function close(ring: readonly number[], place: readonly Vector3[]): [number, number, number][] {
  const n = ring.length
  const at = ring.map((i) => place[i])
  const cost = new Float64Array(n * n)
  const split = new Int32Array(n * n)
  const [u, v] = [new Vector3(), new Vector3()]
  const area = (a: number, b: number, c: number) => {
    u.subVectors(at[b], at[a])
    v.subVectors(at[c], at[a])
    const round = u.length() + v.length() + at[b].distanceTo(at[c])
    return u.cross(v).length() / 2 + round * round * 1e-3
  }
  for (let wide = 2; wide < n; wide++)
    for (let i = 0; i + wide < n; i++) {
      const j = i + wide
      let best = Infinity
      for (let k = i + 1; k < j; k++) {
        const whole = cost[i * n + k] + cost[k * n + j] + area(i, k, j)
        if (whole < best) [best, split[i * n + j]] = [whole, k]
      }
      cost[i * n + j] = best
    }
  const made: [number, number, number][] = []
  const todo: [number, number][] = [[0, n - 1]]
  while (todo.length) {
    const [i, j] = todo.pop() as [number, number]
    if (j - i < 2) continue
    const k = split[i * n + j]
    made.push([ring[i], ring[k], ring[j]])
    todo.push([i, k], [k, j])
  }
  return made
}

const GRID = 1024
const SHADE = 0.012
// How far from what is round it a patch may be before smaller ones are tried.
const LIKE = 260
// The cloth beside a hole that would look most at home in it: where in the picture each of its points goes.
function patcher(s: Surface, uv: Accessor, owner: Int16Array, picture: Picture) {
  const places = Array.from({ length: uv.getCount() }, (_, i) => uv.getElement(i, [0, 0]) as [number, number])
  // Which patch of the picture each dot belongs to: faces that share a point there are of one patch.
  const up = places.map((_, i) => i)
  const find = (i: number) => {
    while (up[i] !== i) i = up[i] = up[up[i]]
    return i
  }
  for (let f = 0; f < s.faces; f++) for (const k of [1, 2]) up[find(s.index[3 * f + k])] = find(s.index[3 * f])
  const grid = new Int32Array(GRID * GRID).fill(-1)
  for (let f = 0; f < s.faces; f++) {
    if (owner[f] >= 0) continue
    const [a, b, c] = [0, 1, 2].map((k) => places[s.index[3 * f + k]].map((n) => n * GRID))
    const whole = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if (!whole) continue
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(GRID - 1, Math.max(a[1], b[1], c[1])); y++)
      for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(GRID - 1, Math.max(a[0], b[0], c[0])); x++) {
        const [px, py] = [x + 0.5, y + 0.5]
        const p = ((b[0] - px) * (c[1] - py) - (c[0] - px) * (b[1] - py)) / whole
        const q = ((c[0] - px) * (a[1] - py) - (a[0] - px) * (c[1] - py)) / whole
        if (p >= -0.05 && q >= -0.05 && p + q <= 1.05) grid[y * GRID + x] = find(s.index[3 * f])
      }
  }
  const patchAt = ([u, v]: number[]) => (u < 0 || v < 0 || u >= 1 || v >= 1 ? -2 : grid[Math.floor(v * GRID) * GRID + Math.floor(u * GRID)])

  const coloured = Array.from({ length: s.faces }, (_, f) => f).filter((f) => owner[f] < 0).map((f) => {
    const u = [0, 1, 2].map((k) => places[s.index[3 * f + k]])
    return { f, at: s.middle(f), colour: texel(picture, (u[0][0] + u[1][0] + u[2][0]) / 3, (u[0][1] + u[1][1] + u[2][1]) / 3) }
  })
  const mean = (some: readonly { colour: number[] }[]) => [0, 1, 2].map((k) => some.reduce((sum, c) => sum + c.colour[k], 0) / some.length)

  // Nothing when no cloth covers it, or when what does is not `like` enough to what is round the hole.
  return (points: readonly number[], faces: readonly [number, number, number][], cloth: Part["cloth"], like: number): Map<number, [number, number]> | null => {
    const at = points.map((i) => s.place[i])
    const centre = at.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(at.length)
    const reach = Math.max(...at.map((p) => p.distanceTo(centre)))
    const facing = faces.reduce((sum, [a, b, c]) => sum.add(new Vector3().subVectors(s.place[b], s.place[a]).cross(new Vector3().subVectors(s.place[c], s.place[a]))), new Vector3()).normalize()
    // The colour the body has near each point of the rim, clear of the shade painted in where the weapon lay.
    const around = coloured.filter((c) => c.at.distanceTo(centre) < reach + 0.06)
    const wanted = cloth && mean(coloured.filter((c) => c.at.distanceTo(new Vector3(...cloth)) < 0.04))
    const rim = at.map((p) => {
      if (wanted) return wanted
      const some = around.map((a) => ({ ...a, far: a.at.distanceTo(p) })).sort((a, b) => a.far - b.far)
      const clear = some.filter((a) => a.far > SHADE && a.far < SHADE * 4)
      const use = clear.length > 3 ? clear : some.slice(0, 4)
      return use.length ? mean(use) : null
    })
    // And what each face that closes it should be, by the points of the rim near it.
    const want = faces.map((t) => mean(t.flatMap((i) => (rim[points.indexOf(i)] ? [{ colour: rim[points.indexOf(i)] as number[] }] : []))))
    let best: { cost: number; to: Map<number, [number, number]> } | undefined
    const tried = coloured.filter((c) => c.at.distanceTo(centre) < reach + 0.35).map((c) => c.f)
    const step = Math.max(1, Math.floor(tried.length / 2500))
    for (let t = 0; t < tried.length; t += step) {
      const f = tried[t]
      const [a, b, c] = [0, 1, 2].map((k) => s.spot(f, k))
      const [ua, ub, uc] = [0, 1, 2].map((k) => places[s.index[3 * f + k]])
      const n = s.normal(f)
      const size = n.length()
      if (size < 1e-9) continue
      n.divideScalar(size)
      const home = find(s.index[3 * f])
      // Along and across on this face, and how the picture runs with each.
      const [e, g] = [new Vector3().subVectors(b, a), new Vector3().subVectors(c, a)]
      const along = e.clone().normalize()
      const across = new Vector3().crossVectors(n, along)
      const det = e.dot(along) * g.dot(across) - g.dot(along) * e.dot(across)
      if (!det) continue
      const run = (d: [number, number], h: [number, number]) => [0, 1].map((k) => [(d[k] * g.dot(across) - h[k] * e.dot(across)) / det, (h[k] * e.dot(along) - d[k] * g.dot(along)) / det])
      const by = run([ub[0] - ua[0], ub[1] - ua[1]], [uc[0] - ua[0], uc[1] - ua[1]])
      // The hole's own plane, turned to lie on this face as nearly as it can, and then about it.
      const x = along.clone().addScaledVector(facing, -along.dot(facing))
      if (x.lengthSq() < 1e-6) continue
      x.normalize()
      const y = new Vector3().crossVectors(facing, x)
      const flat = at.map((p) => [new Vector3().subVectors(p, centre).dot(x), new Vector3().subVectors(p, centre).dot(y)])
      for (const turn of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
        const middle = [(ua[0] + ub[0] + uc[0]) / 3, (ua[1] + ub[1] + uc[1]) / 3]
        const to = flat.map(([p, q]): [number, number] => {
          const [r, w] = [p * cos - q * sin, p * sin + q * cos]
          return [middle[0] + by[0][0] * r + by[0][1] * w, middle[1] + by[1][0] * r + by[1][1] * w]
        })
        if (to.some((p) => patchAt(p) !== home)) continue
        const place = new Map(points.map((i, k) => [i, to[k]]))
        const inside = faces.every((t) => {
          const [p, q, r] = t.map((i) => place.get(i) as [number, number])
          return [[1, 1, 1], [1, 1, 0], [0, 1, 1], [1, 0, 1]].every(([i, j, k]) => {
            const w = i + j + k
            return patchAt([(p[0] * i + q[0] * j + r[0] * k) / w, (p[1] * i + q[1] * j + r[1] * k) / w]) === home
          })
        })
        if (!inside) continue
        const edge = rim.reduce((sum, c, k) => sum + (c ? unlike(c, texel(picture, ...to[k])) : 0), 0) / rim.length
        const inner = faces.reduce((sum, t, k) => {
          const [p, q, r] = t.map((i) => place.get(i) as [number, number])
          return sum + unlike(want[k], texel(picture, (p[0] + q[0] + r[0]) / 3, (p[1] + q[1] + r[1]) / 3))
        }, 0) / faces.length
        const cost = edge + inner + (turn ? 10 : 0)
        if (!best || cost < best.cost) best = { cost, to: place }
      }
    }
    return best && best.cost < like ? best.to : null
  }
}

// The faces that close a hole, in groups small enough for the cloth beside it to cover.
function groups(faces: [number, number, number][], place: readonly Vector3[], size: number) {
  const along = faces.map((f) => f.reduce((sum, i) => sum.add(place[i]), new Vector3()).divideScalar(3))
  const low = along.reduce((a, b) => a.clone().min(b)), high = along.reduce((a, b) => a.clone().max(b))
  const axis = high.clone().sub(low)
  const long = axis.length()
  if (long < size || faces.length < 2) return [faces]
  axis.divideScalar(long)
  const made: [number, number, number][][] = Array.from({ length: Math.ceil(long / size) }, () => [])
  for (const [i, f] of faces.entries()) made[Math.min(made.length - 1, Math.floor(along[i].clone().sub(low).dot(axis) / size))].push(f)
  return made.filter((g) => g.length)
}

async function decoded(prim: Primitive): Promise<Picture> {
  const texture = prim.getMaterial()?.getBaseColorTexture()?.getImage()
  if (!texture) throw new Error("the skin has no picture")
  const { data, info } = await sharp(texture).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height }
}

const skinOf = (doc: Document) => {
  const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
  return prims.sort((a, b) => (b.getIndices()?.getCount() ?? 0) - (a.getIndices()?.getCount() ?? 0))[0]
}

// Cuts one level. `fine` is the finest, and whose each of its faces is. `same` is this very level with its picture packed
// another way, cut already.
export async function part(doc: Document, parts: readonly Part[], fine?: { s: Surface; owner: Int16Array }, same?: { s: Surface; owner: Int16Array; picture: Picture }) {
  const prim = skinOf(doc)
  if (prim.getExtras().pieces) return null
  const s = surface(prim)
  const uv = prim.getAttribute("TEXCOORD_0") as Accessor
  if (same && same.s.faces !== s.faces) throw new Error("the packed level is not the same mesh. Pack it again with ktx2.ts")
  const seen = same?.picture ?? (await decoded(prim))
  let owner: Int16Array = new Int16Array(s.faces).fill(-1)
  if (same) owner = same.owner.slice()
  else if (fine) owner = like(fine.s, fine.owner, parts, s)
  else {
    const colour = (f: number) => {
      const m = [0, 1, 2].map((k) => uv.getElement(s.index[3 * f + k], [0, 0]))
      return texel(seen, (m[0][0] + m[1][0] + m[2][0]) / 3, (m[0][1] + m[1][1] + m[2][1]) / 3)
    }
    for (const [i, p] of parts.entries()) {
      const taken = within(s, p, colour)
      // The crease goes too with what is left off, since the picture is dark along it.
      if (p.drop) {
        const corners = new Set([...taken].flatMap((f) => [0, 1, 2].map((k) => s.corner(f, k))))
        for (let f = 0; f < s.faces; f++) if ([0, 1, 2].some((k) => corners.has(s.corner(f, k)))) taken.add(f)
      }
      if (p.cloth) {
        // And what is joined to it and coloured like it rather than like the cloth.
        const mean = (some: number[]) => [0, 1, 2].map((k) => some.reduce((sum, f) => sum + colour(f)[k], 0) / some.length)
        const there = new Vector3(...p.cloth)
        const its = mean([...taken])
        const cloths = mean(Array.from({ length: s.faces }, (_, f) => f).filter((f) => s.middle(f).distanceTo(there) < 0.04))
        const stained = Array.from({ length: s.faces }, (_, f) => f).filter((f) => !taken.has(f) && out(p, s.middle(f)).far < p.most && unlike(colour(f), its) < unlike(colour(f), cloths))
        for (let more = true; more; ) {
          const corners = new Set([...taken].flatMap((f) => [0, 1, 2].map((k) => s.corner(f, k))))
          const next = stained.filter((f) => !taken.has(f) && [0, 1, 2].some((k) => corners.has(s.corner(f, k))))
          for (const f of next) taken.add(f)
          more = next.length > 0
        }
      }
      for (const f of taken) owner[f] = i
    }
  }
  if (!same) crumbs(s, parts, owner)

  const patch = patcher(s, uv, owner, seen)
  const made: { faces: [number, number, number][]; to: Map<number, [number, number]> | null }[] = []
  const holes = rings(s, owner)
  for (const ring of holes) {
    // The part that left it is the one it is nearest to.
    const middle = ring.reduce((sum, i) => sum.add(s.place[i]), new Vector3()).divideScalar(ring.length)
    const { cloth } = parts.reduce((a, b) => (out(b, middle).far < out(a, middle).far ? b : a))
    // In one patch if it can be, in several where one does not match, and at the last in whatever covers it.
    const cover = (faces: [number, number, number][], sizes: number[]) => {
      const points = [...new Set(faces.flat())]
      const to = patch(points, faces, cloth, sizes.length ? LIKE * (cloth ? 3 : 1) : Infinity)
      if (to || !sizes.length) return void made.push({ faces, to })
      for (const g of groups(faces, s.place, sizes[0])) cover(g, sizes.slice(1))
    }
    cover(close(ring, s.place), [0.3, 0.16, 0.08, 0.05])
  }

  // How the body now faces along the rim.
  const facing = new Map<number, Vector3>()
  const rim = new Set(made.flatMap((m) => m.faces.flat()))
  const lean = (i: number, n: Vector3) => void (rim.has(i) && facing.set(i, (facing.get(i) ?? new Vector3()).add(n)))
  for (let f = 0; f < s.faces; f++) if (owner[f] < 0) for (let k = 0; k < 3; k++) lean(s.corner(f, k), s.normal(f))
  for (const { faces } of made) for (const t of faces) {
    const n = new Vector3().subVectors(s.place[t[1]], s.place[t[0]]).cross(new Vector3().subVectors(s.place[t[2]], s.place[t[0]]))
    for (const i of t) lean(i, n)
  }

  // Where the faces round a point cancel out it keeps the way it faced before. A point that faces nowhere is no number
  // to the graphics card, and the glow spreads that over the whole picture.
  const faced = (i: number) => {
    const n = facing.get(i)
    return n && n.lengthSq() > 1e-20 ? n.clone().normalize() : undefined
  }

  // Every point over again: the body's, then each part's, so that none is shared across the cut.
  const from: number[] = []
  const change = new Map<number, { uv?: [number, number]; normal?: Vector3 }>()
  const index: number[] = []
  const runs: Run[] = []
  const run = (name: string, fill: () => void) => {
    const [points, corners] = [from.length, index.length]
    fill()
    runs.push({ name, points: from.length - points, corners: index.length - corners })
  }
  const lay = (whose: number) => {
    const kept = new Map<number, number>()
    for (let f = 0; f < s.faces; f++) {
      if (owner[f] !== whose) continue
      for (let k = 0; k < 3; k++) {
        const v = s.index[3 * f + k]
        if (!kept.has(v)) {
          const normal = whose < 0 ? faced(s.weld[v]) : undefined
          if (normal) change.set(from.length, { normal })
          kept.set(v, from.length)
          from.push(v)
        }
        index.push(kept.get(v) as number)
      }
    }
  }
  const any = new Map<number, number>()
  for (let f = s.faces - 1; f >= 0; f--) for (let k = 0; k < 3; k++) if (owner[f] < 0 || !any.has(s.corner(f, k))) any.set(s.corner(f, k), s.index[3 * f + k])
  run(prim.getMaterial()?.getName() ?? "body", () => {
    lay(-1)
    for (const { faces, to } of made) {
      const kept = new Map<number, number>()
      for (const t of faces) for (const i of t) {
        if (!kept.has(i)) {
          const v = any.get(i) as number
          // Where no cloth fits, one dot of what is beside it.
          change.set(from.length, { uv: to?.get(i) ?? (uv.getElement(any.get(t[0]) as number, [0, 0]) as [number, number]), normal: faced(i) })
          if (to) kept.set(i, from.length)
          index.push(from.length)
          from.push(v)
        } else index.push(kept.get(i) as number)
      }
    }
  })
  for (const [i, p] of parts.entries()) if (!p.drop) run(p.name as string, () => lay(i))

  for (const holder of [prim, ...prim.listTargets()]) {
    for (const name of holder.listSemantics()) {
      const a = holder.getAttribute(name) as Accessor
      const size = a.getElementSize()
      const old = a.getArray() as Float32Array
      const now = new (old.constructor as Float32ArrayConstructor)(from.length * size)
      for (const [to, v] of from.entries()) for (let k = 0; k < size; k++) now[to * size + k] = old[v * size + k]
      a.setArray(now)
      if (holder !== prim) continue
      for (const [i, c] of change) {
        if (name === "NORMAL" && c.normal) a.setElement(i, c.normal.toArray())
        if (name === "TEXCOORD_0" && c.uv) a.setElement(i, c.uv)
      }
    }
  }
  prim.getIndices()?.setArray(from.length > 65535 ? new Uint32Array(index) : new Uint16Array(index))
  prim.setExtras({ ...prim.getExtras(), pieces: runs })
  return { s, owner, picture: seen, holes: holes.map((h) => h.length), bare: made.filter((m) => !m.to).reduce((n, m) => n + m.faces.length, 0), filled: made.reduce((n, m) => n + m.faces.length, 0), runs }
}

/** Cuts every level of a figure as its gear.json says. With `folder` it writes them there to be looked at. */
export async function partFigure(figure: string, folder?: string) {
  const home = `asset-library/characters/${figure}`
  const parts = JSON.parse(await readFile(`${home}/gear.json`, "utf8")) as Part[]
  const io = await gltfIO()
  let fine: { s: Surface; owner: Int16Array } | undefined
  let record = await readFile(`${home}/figure.json`, "utf8")
  for (const level of ["lod0", "lod1", "lod2"]) {
    const file = `${home}/${level}.glb`
    const doc = await io.read(file)
    const cut = await part(doc, parts, fine)
    if (!cut) return console.log(`${figure} is cut already`)
    fine ??= cut
    console.log(level, cut.runs.map((r) => `${r.name} ${r.corners / 3}`).join(", "), "| holes", cut.holes.join(" "), "| filled", cut.filled, "of which bare", cut.bare)
    if (folder) {
      for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === "EXT_meshopt_compression") e.dispose()
      for (const a of doc.getRoot().listAnimations()) a.dispose()
      await io.write(`${folder}/${figure}-${level}-worn.glb`, doc)
      const index = skinOf(doc).getIndices()
      index?.setArray((index.getArray() as Uint32Array).slice(0, cut.runs[0].corners))
      await io.write(`${folder}/${figure}-${level}-drawn.glb`, doc)
      continue
    }
    await io.write(file, doc)
    const triangles = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices()?.getCount() ?? 0) / 3, 0)
    const megabytes = Math.round(((await stat(file)).size / 1048576) * 100) / 100
    record = record.replace(new RegExp(`("file": "${level}\\.glb",\\s*"triangles": )\\d+(,\\s*"megabytes": )[\\d.]+`), `$1${triangles}$2${megabytes}`)
    const packed = file.replace(/glb$/, "ktx2.glb")
    if (!existsSync(packed)) continue
    const other = await io.read(packed)
    if (await part(other, parts, fine, cut)) await io.write(packed, other)
  }
  if (!folder) await writeFile(`${home}/figure.json`, record)
}

async function main() {
  const args = process.argv.slice(2)
  const look = args.indexOf("--look")
  const folder = look >= 0 ? args.splice(look, 2)[1] : undefined
  const [figure] = args
  if (!figure || !existsSync(`asset-library/characters/${figure}/gear.json`)) throw new Error("usage: part-gear.ts <figure> [--look <folder>], with a gear.json beside the figure")
  await partFigure(figure, folder)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) void main()
