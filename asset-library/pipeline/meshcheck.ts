// Deterministic 3-ray parity geometry checks for figure and prop GLBs:
//   1. Self-intersection: catches a surface folded through its own volume on a topologically closed mesh
//      (for example, a recessed eye socket pushed out the back of a skull).
//   2. Pairwise penetration: catches one mesh buried inside another (for example, a cloak or strap
//      passing through a torso), with `allowedPairs` and `minDepth` so intentional contact is spared.
//
// Adapted from img2threejs (forge/stage4_review/self_intersection.py & pairwise_penetration.py, Apache-2.0).
//
//   pnpm assets:mesh thalbern-hi3d        one figure
//   pnpm assets:mesh                      every figure with lod0.glb on disk
//   pnpm assets:mesh --json               machine-readable JSON summary

import { existsSync } from "node:fs"
import { readdir } from "node:fs/promises"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { Document, Node } from "@gltf-transform/core"
import { gltfIO } from "./gltf"
import { local, type Mat, mul } from "./pose"

export type Vec3 = [number, number, number]
export type Tri = [number, number, number]

export interface MeshData {
  name: string
  vertices: Vec3[]
  triangles: Tri[]
  normals?: Vec3[]
}

const GRID_CELLS = 48
const EPSILON_BBOX_FRACTION = 1e-3
const GRAZING_COS_THRESHOLD = 1e-4
const TANGENT_COS_THRESHOLD = 1e-3
const BARYCENTRIC_EDGE_TOLERANCE = 1e-9
const RAY_EPS = 1e-9

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2])
  return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]
}

// Three fixed, mutually non-parallel, non-axis-aligned directions (deterministic across runs).
const RAY_DIRECTIONS: readonly Vec3[] = [
  norm([1.0, 0.37, 0.19]),
  norm([-0.8017837257372732, 0.5345224838248488, 0.2672612419124244]),
  norm([0.2672612419124244, -0.8017837257372732, 0.5345224838248488]),
]

interface Bounds {
  min: Vec3
  max: Vec3
  diag: number
}

function computeBounds(vertices: Vec3[]): Bounds {
  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity
  for (const [x, y, z] of vertices) {
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (z < minZ) minZ = z
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
    if (z > maxZ) maxZ = z
  }
  if (!Number.isFinite(minX)) return { min: [0, 0, 0], max: [0, 0, 0], diag: 0 }
  return { min: [minX, minY, minZ], max: [maxX, maxY, maxZ], diag: Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) }
}

const boxesOverlap = (a: Bounds, b: Bounds) =>
  a.min[0] <= b.max[0] && b.min[0] <= a.max[0] && a.min[1] <= b.max[1] && b.min[1] <= a.max[1] && a.min[2] <= b.max[2] && b.min[2] <= a.max[2]

const pointInBox = (p: Vec3, b: Bounds) =>
  p[0] >= b.min[0] && p[0] <= b.max[0] && p[1] >= b.min[1] && p[1] <= b.max[1] && p[2] >= b.min[2] && p[2] <= b.max[2]

function computeVertexNormals(vertices: Vec3[], triangles: Tri[]): Vec3[] {
  const acc: Vec3[] = vertices.map(() => [0, 0, 0])
  for (const [i0, i1, i2] of triangles) {
    const fn = cross(sub(vertices[i1], vertices[i0]), sub(vertices[i2], vertices[i0]))
    for (const idx of [i0, i1, i2]) {
      acc[idx][0] += fn[0]
      acc[idx][1] += fn[1]
      acc[idx][2] += fn[2]
    }
  }
  return acc.map(norm)
}

type RayParityOutcome = { status: "inside" | "outside"; minExitDist: number } | { status: "undecided" }

// Triangles bucketed by their 2D footprint perpendicular to a fixed ray direction.
class DirectionIndex {
  readonly dir: Vec3
  readonly u: Vec3
  readonly v: Vec3
  readonly minU: number
  readonly minV: number
  readonly spanU: number
  readonly spanV: number
  readonly buckets: number[][]
  readonly faceNormals: Vec3[]
  readonly vertices: Vec3[]
  readonly triangles: Tri[]

  constructor(dir: Vec3, vertices: Vec3[], triangles: Tri[]) {
    this.dir = dir
    this.vertices = vertices
    this.triangles = triangles
    const smallest = Math.abs(dir[0]) <= Math.abs(dir[1]) && Math.abs(dir[0]) <= Math.abs(dir[2]) ? 0 : Math.abs(dir[1]) <= Math.abs(dir[2]) ? 1 : 2
    const helper: Vec3 = [0, 0, 0]
    helper[smallest] = 1
    this.u = norm(cross(helper, dir))
    this.v = cross(dir, this.u)

    let minU = Infinity
    let minV = Infinity
    let maxU = -Infinity
    let maxV = -Infinity
    const triBoxes: [number, number, number, number][] = new Array(triangles.length)
    this.faceNormals = new Array(triangles.length)

    for (let t = 0; t < triangles.length; t++) {
      const [i0, i1, i2] = triangles[t]
      const a = vertices[i0]
      const b = vertices[i1]
      const c = vertices[i2]
      this.faceNormals[t] = norm(cross(sub(b, a), sub(c, a)))
      const u0 = dot(a, this.u)
      const u1 = dot(b, this.u)
      const u2 = dot(c, this.u)
      const v0 = dot(a, this.v)
      const v1 = dot(b, this.v)
      const v2 = dot(c, this.v)
      const loU = Math.min(u0, u1, u2)
      const hiU = Math.max(u0, u1, u2)
      const loV = Math.min(v0, v1, v2)
      const hiV = Math.max(v0, v1, v2)
      triBoxes[t] = [loU, hiU, loV, hiV]
      if (loU < minU) minU = loU
      if (hiU > maxU) maxU = hiU
      if (loV < minV) minV = loV
      if (hiV > maxV) maxV = hiV
    }

    this.minU = Number.isFinite(minU) ? minU : 0
    this.minV = Number.isFinite(minV) ? minV : 0
    this.spanU = Math.max(1e-9, maxU - this.minU)
    this.spanV = Math.max(1e-9, maxV - this.minV)
    this.buckets = Array.from({ length: GRID_CELLS * GRID_CELLS }, () => [])

    for (let t = 0; t < triangles.length; t++) {
      const [loU, hiU, loV, hiV] = triBoxes[t]
      const c0 = Math.max(0, Math.min(GRID_CELLS - 1, Math.floor(((loU - this.minU) / this.spanU) * GRID_CELLS)))
      const c1 = Math.max(0, Math.min(GRID_CELLS - 1, Math.floor(((hiU - this.minU) / this.spanU) * GRID_CELLS)))
      const r0 = Math.max(0, Math.min(GRID_CELLS - 1, Math.floor(((loV - this.minV) / this.spanV) * GRID_CELLS)))
      const r1 = Math.max(0, Math.min(GRID_CELLS - 1, Math.floor(((hiV - this.minV) / this.spanV) * GRID_CELLS)))
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.buckets[r * GRID_CELLS + c].push(t)
    }
  }

  // Cast a ray from `origin` along `this.dir`. Returns crossing count + nearest positive hit distance,
  // or `null` when a grazing/edge hit makes parity numerically untrustworthy.
  cast(origin: Vec3): { hits: number; minT: number } | null {
    const pu = dot(origin, this.u)
    const pv = dot(origin, this.v)
    if (pu < this.minU - RAY_EPS || pu > this.minU + this.spanU + RAY_EPS || pv < this.minV - RAY_EPS || pv > this.minV + this.spanV + RAY_EPS) {
      return { hits: 0, minT: Infinity }
    }
    const c = Math.max(0, Math.min(GRID_CELLS - 1, Math.floor(((pu - this.minU) / this.spanU) * GRID_CELLS)))
    const r = Math.max(0, Math.min(GRID_CELLS - 1, Math.floor(((pv - this.minV) / this.spanV) * GRID_CELLS)))
    const candidates = this.buckets[r * GRID_CELLS + c]

    let hits = 0
    let minT = Infinity
    const d = this.dir

    for (let k = 0; k < candidates.length; k++) {
      const tIdx = candidates[k]
      const [i0, i1, i2] = this.triangles[tIdx]
      const v0 = this.vertices[i0]
      const v1 = this.vertices[i1]
      const v2 = this.vertices[i2]
      const e1 = sub(v1, v0)
      const e2 = sub(v2, v0)
      const h = cross(d, e2)
      const det = dot(e1, h)
      const fn = this.faceNormals[tIdx]
      if (Math.abs(det) < RAY_EPS) continue

      const invDet = 1 / det
      const s = sub(origin, v0)
      const u = invDet * dot(s, h)
      if (u < -BARYCENTRIC_EDGE_TOLERANCE || u > 1 + BARYCENTRIC_EDGE_TOLERANCE) continue
      const q = cross(s, e1)
      const v = invDet * dot(d, q)
      if (v < -BARYCENTRIC_EDGE_TOLERANCE || u + v > 1 + BARYCENTRIC_EDGE_TOLERANCE) continue
      const t = invDet * dot(e2, q)
      if (t <= RAY_EPS) continue

      // Hit is in front of origin: reject grazing or edge hits as undecided instead of guessing parity.
      if (Math.abs(dot(d, fn)) < GRAZING_COS_THRESHOLD) return null
      if (u < BARYCENTRIC_EDGE_TOLERANCE || v < BARYCENTRIC_EDGE_TOLERANCE || 1 - u - v < BARYCENTRIC_EDGE_TOLERANCE) return null

      hits++
      if (t < minT) minT = t
    }
    return { hits, minT }
  }
}

function classifyPoint(origin: Vec3, indices: DirectionIndex[], surfaceNormal?: Vec3): RayParityOutcome {
  let insideVotes = 0
  let outsideVotes = 0
  let minExitDist = Infinity
  for (const idx of indices) {
    if (surfaceNormal && Math.abs(dot(idx.dir, surfaceNormal)) < TANGENT_COS_THRESHOLD) continue
    const res = idx.cast(origin)
    if (!res) continue
    if (res.hits % 2 === 1) {
      insideVotes++
      if (res.minT < minExitDist) minExitDist = res.minT
    } else {
      outsideVotes++
    }
  }
  if (insideVotes >= 2) return { status: "inside", minExitDist }
  if (outsideVotes >= 2) return { status: "outside", minExitDist: Infinity }
  return { status: "undecided" }
}

export interface SelfIntersectionReport {
  mesh: string
  ok: boolean
  foldedVertices: number
  undecidedVertices: number
  sampledVertices: number
  totalVertices: number
  stride: number
  samplePositions: Vec3[]
}

export function checkSelfIntersection(mesh: MeshData, opts: { maxSamples?: number } = {}): SelfIntersectionReport {
  const totalVertices = mesh.vertices.length
  const maxSamples = Math.max(1, opts.maxSamples ?? 4000)
  const stride = Math.max(1, Math.ceil(totalVertices / maxSamples))
  const bounds = computeBounds(mesh.vertices)
  if (totalVertices === 0 || mesh.triangles.length === 0 || bounds.diag < 1e-9) {
    return { mesh: mesh.name, ok: true, foldedVertices: 0, undecidedVertices: 0, sampledVertices: 0, totalVertices, stride, samplePositions: [] }
  }

  const normals = mesh.normals ?? computeVertexNormals(mesh.vertices, mesh.triangles)
  const indices = RAY_DIRECTIONS.map((d) => new DirectionIndex(d, mesh.vertices, mesh.triangles))
  const eps = bounds.diag * EPSILON_BBOX_FRACTION

  let sampledVertices = 0
  let foldedVertices = 0
  let undecidedVertices = 0
  const samplePositions: Vec3[] = []

  for (let i = 0; i < totalVertices; i += stride) {
    const v = mesh.vertices[i]
    const n = normals[i]
    if (Math.hypot(n[0], n[1], n[2]) < 1e-6) continue
    sampledVertices++
    const offset: Vec3 = [v[0] + n[0] * eps, v[1] + n[1] * eps, v[2] + n[2] * eps]
    const outcome = classifyPoint(offset, indices, n)
    if (outcome.status === "inside") {
      foldedVertices++
      if (samplePositions.length < 16) samplePositions.push(v)
    } else if (outcome.status === "undecided") {
      undecidedVertices++
    }
  }

  return {
    mesh: mesh.name,
    ok: foldedVertices === 0,
    foldedVertices,
    undecidedVertices,
    sampledVertices,
    totalVertices,
    stride,
    samplePositions,
  }
}

export interface PairPenetrationFinding {
  source: string
  target: string
  penetratingVertices: number
  undecidedVertices: number
  sampledVertices: number
  totalVertices: number
  stride: number
  maxDepth: number
}

export interface PairwisePenetrationReport {
  ok: boolean
  pairsChecked: number
  findings: PairPenetrationFinding[]
}

export function checkPairwisePenetration(
  meshes: MeshData[],
  opts: { allowedPairs?: readonly [string, string][]; minDepth?: number; maxSamples?: number } = {}
): PairwisePenetrationReport {
  const minDepth = opts.minDepth ?? 0.005
  const maxSamples = Math.max(1, opts.maxSamples ?? 2000)
  const allowed = new Set<string>()
  for (const [a, b] of opts.allowedPairs ?? []) {
    allowed.add(`${a}\0${b}`)
    allowed.add(`${b}\0${a}`)
  }

  const bounds = meshes.map((m) => computeBounds(m.vertices))
  const indexCache = new Map<number, DirectionIndex[]>()
  const getIndices = (i: number) => {
    let cached = indexCache.get(i)
    if (!cached) {
      cached = RAY_DIRECTIONS.map((d) => new DirectionIndex(d, meshes[i].vertices, meshes[i].triangles))
      indexCache.set(i, cached)
    }
    return cached
  }

  let pairsChecked = 0
  const findings: PairPenetrationFinding[] = []

  for (let a = 0; a < meshes.length; a++) {
    for (let b = 0; b < meshes.length; b++) {
      if (a === b) continue
      const meshA = meshes[a]
      const meshB = meshes[b]
      if (allowed.has(`${meshA.name}\0${meshB.name}`)) continue
      if (meshA.vertices.length === 0 || meshB.triangles.length === 0) continue
      if (!boxesOverlap(bounds[a], bounds[b])) continue

      pairsChecked++
      const stride = Math.max(1, Math.ceil(meshA.vertices.length / maxSamples))
      const targetIdx = getIndices(b)
      let sampledVertices = 0
      let penetratingVertices = 0
      let undecidedVertices = 0
      let maxDepth = 0

      for (let i = 0; i < meshA.vertices.length; i += stride) {
        const v = meshA.vertices[i]
        sampledVertices++
        if (!pointInBox(v, bounds[b])) continue
        const outcome = classifyPoint(v, targetIdx)
        if (outcome.status === "inside") {
          const depth = Number.isFinite(outcome.minExitDist) ? outcome.minExitDist : 0
          if (depth >= minDepth) {
            penetratingVertices++
            if (depth > maxDepth) maxDepth = depth
          }
        } else if (outcome.status === "undecided") {
          undecidedVertices++
        }
      }

      if (penetratingVertices > 0) {
        findings.push({
          source: meshA.name,
          target: meshB.name,
          penetratingVertices,
          undecidedVertices,
          sampledVertices,
          totalVertices: meshA.vertices.length,
          stride,
          maxDepth,
        })
      }
    }
  }

  return { ok: findings.length === 0, pairsChecked, findings }
}

const xformPt = (m: Mat, p: Vec3): Vec3 => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
]

function nodeWorldMatrix(node: Node): Mat {
  const up = node.getParentNode()
  const own = local(node.getTranslation(), node.getRotation(), node.getScale())
  return up ? mul(nodeWorldMatrix(up), own) : own
}

export function extractDocumentMeshes(doc: Document): MeshData[] {
  const out: MeshData[] = []
  let unnamed = 0
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh) continue
    const world = nodeWorldMatrix(node)
    const vertices: Vec3[] = []
    const triangles: Tri[] = []
    for (const prim of mesh.listPrimitives()) {
      // glTF mode 4 = TRIANGLES
      if (prim.getMode() !== 4) continue
      const pos = prim.getAttribute("POSITION")
      if (!pos) continue
      const base = vertices.length
      for (let i = 0; i < pos.getCount(); i++) {
        vertices.push(xformPt(world, pos.getElement(i, [0, 0, 0]) as Vec3))
      }
      const idx = prim.getIndices()
      if (idx) {
        for (let i = 0; i + 2 < idx.getCount(); i += 3) {
          triangles.push([base + idx.getScalar(i), base + idx.getScalar(i + 1), base + idx.getScalar(i + 2)])
        }
      } else {
        for (let i = 0; i + 2 < pos.getCount(); i += 3) {
          triangles.push([base + i, base + i + 1, base + i + 2])
        }
      }
    }
    if (triangles.length > 0) {
      out.push({ name: mesh.getName() || node.getName() || `mesh-${++unnamed}`, vertices, triangles })
    }
  }
  return out
}

export interface GlbMeshReport {
  id: string
  ok: boolean
  selfIntersection: SelfIntersectionReport[]
  pairwise: PairwisePenetrationReport
}

export async function inspectGlbMeshes(
  id: string,
  glbPath: string,
  opts: { allowedPairs?: readonly [string, string][]; minDepth?: number; maxSamples?: number } = {}
): Promise<GlbMeshReport> {
  const io = await gltfIO()
  const doc = await io.read(glbPath)
  const meshes = extractDocumentMeshes(doc)
  const selfIntersection = meshes.map((m) => checkSelfIntersection(m, { maxSamples: opts.maxSamples }))
  const pairwise = checkPairwisePenetration(meshes, opts)
  return {
    id,
    ok: selfIntersection.every((r) => r.ok) && pairwise.ok,
    selfIntersection,
    pairwise,
  }
}

async function main() {
  const argv = process.argv.slice(2)
  const asJson = argv.includes("--json")
  const targets = argv.filter((a) => !a.startsWith("--"))
  const dir = "asset-library/characters"
  const ids = targets.length
    ? targets
    : (await readdir(dir)).filter((name) => existsSync(`${dir}/${name}/lod0.glb`)).sort()

  const reports: GlbMeshReport[] = []
  for (const id of ids) {
    const file = existsSync(id) ? id : `${dir}/${id}/lod0.glb`
    if (!existsSync(file)) {
      console.error(`missing GLB: ${file}`)
      process.exitCode = 1
      continue
    }
    const r = await inspectGlbMeshes(id, file)
    reports.push(r)
    if (!asJson) {
      const folded = r.selfIntersection.reduce((s, m) => s + m.foldedVertices, 0)
      const pairs = r.pairwise.findings.length
      const flag = r.ok ? "ok" : "FAIL"
      console.log(`${id.padEnd(24)} ${flag.padEnd(5)} meshes=${r.selfIntersection.length} folded=${folded} pairs=${pairs}`)
      for (const m of r.selfIntersection) {
        if (!m.ok) console.log(`  self-intersection ${m.mesh}: ${m.foldedVertices}/${m.sampledVertices} folded (stride ${m.stride}, undecided ${m.undecidedVertices})`)
      }
      for (const f of r.pairwise.findings) {
        console.log(`  penetration ${f.source} -> ${f.target}: ${f.penetratingVertices}/${f.sampledVertices} verts (max ${(f.maxDepth * 1000).toFixed(1)} mm)`)
      }
    }
  }
  if (asJson) console.log(JSON.stringify(reports, null, 2))
  if (reports.some((r) => !r.ok)) process.exitCode = 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
