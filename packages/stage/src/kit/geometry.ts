import * as THREE from "three"

export const TAU = Math.PI * 2
export const DEG = Math.PI / 180
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export type Vec3 = [number, number, number]
export type Vec2 = [number, number]

export const smooth = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
// Position, yaw, scale, then pitch and roll: the placement every builder uses.
export function M4(x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
  const m = new THREE.Matrix4()
  if (rx === 0 && rz === 0) {
    const e = m.elements
    if (ry === 0) {
      e[0] = sx
      e[5] = sy
      e[10] = sz
    } else {
      // Half-angle matches Quaternion.setFromEuler + Matrix4.compose to the last bit so authored plan fingerprints never drift.
      const half = ry * 0.5
      const yq = Math.sin(half)
      const wq = Math.cos(half)
      const c = 1 - 2 * yq * yq
      const s = 2 * yq * wq
      e[0] = c * sx
      e[2] = -s * sx
      e[5] = sy
      e[8] = s * sz
      e[10] = c * sz
    }
    e[12] = x
    e[13] = y
    e[14] = z
    return m
  }
  _e.set(rx, ry, rz, "YXZ")
  _q.setFromEuler(_e)
  return m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz))
}

// Base geometries are shared while a set builds; every placement bakes a transformed copy into a Batch.
// The cache is emptied after each build, so parameters from an untrusted spec cannot grow it without bound.
const cache = new Map<string, THREE.BufferGeometry>()
export function G(key: string, make: () => THREE.BufferGeometry) {
  let g = cache.get(key)
  if (!g) {
    g = make()
    cache.set(key, g)
  }
  return g
}
export function resetGeometryCache() {
  for (const g of cache.values()) g.dispose()
  cache.clear()
}
export const unitBox = () => G("box", () => new THREE.BoxGeometry(1, 1, 1))

export type UVMode = "planar" | "radial" | "keep"
export interface AddOptions {
  uv?: UVMode
  r?: number
  extra?: ((g: THREE.BufferGeometry, i: number) => number) | null
  flat?: boolean
  skipSight?: boolean
}

export interface FlatChunk {
  pos: Float32Array
  norm: Float32Array
  uv: Float32Array
  color: Float32Array | null
  grain: Float32Array | null
  sway: Float32Array | null
  count: number
  cap: number
}

export interface FlatBucket {
  chunks: FlatChunk[]
  hasColor: boolean
  hasGrain: boolean
  hasSway: boolean
  count: number
  minX: number
  minY: number
  minZ: number
  maxX: number
  maxY: number
  maxZ: number
  skipSightRanges: number[]
}

// Cached non-indexed base data so repeated placements (unitBox, cyl, beam) never re-run toNonIndexed / computeBoundingBox.
interface BaseCacheEntry {
  pos: Float32Array
  norm: Float32Array
  uv: Float32Array | null
  color: Float32Array | null
  count: number
  cx: number
  cy: number
  cz: number
  sx: number
  sy: number
  sz: number
}
const baseCache = new WeakMap<THREE.BufferGeometry, BaseCacheEntry>()
const flatCache = new WeakMap<THREE.BufferGeometry, BaseCacheEntry>()

function getBaseEntry(geo: THREE.BufferGeometry, flat: boolean): BaseCacheEntry {
  const map = flat ? flatCache : baseCache
  let entry = map.get(geo)
  if (entry) return entry
  const g = geo.index ? geo.toNonIndexed() : flat ? geo.clone() : geo
  if (flat) g.computeVertexNormals()
  const posAttr = g.attributes.position
  const normAttr = g.attributes.normal
  const uvAttr = g.attributes.uv
  const colAttr = g.attributes.color
  const pos = posAttr.array instanceof Float32Array ? posAttr.array : new Float32Array(posAttr.array)
  const norm = normAttr.array instanceof Float32Array ? normAttr.array : new Float32Array(normAttr.array)
  const uv = uvAttr ? (uvAttr.array instanceof Float32Array ? uvAttr.array : new Float32Array(uvAttr.array)) : null
  const color = colAttr ? (colAttr.array instanceof Float32Array ? colAttr.array : new Float32Array(colAttr.array)) : null
  const count = posAttr.count
  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i]
    const y = pos[i + 1]
    const z = pos[i + 2]
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
  }
  entry = { pos, norm, uv, color, count, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, cz: (minZ + maxZ) / 2, sx: maxX - minX, sy: maxY - minY, sz: maxZ - minZ }
  if (g !== geo) g.dispose()
  map.set(geo, entry)
  return entry
}

// Masonry shaders read the uv attribute as surface metres, so blocks keep a constant
// size whether they cover a 2 m corbel or a 90 m tower.
function computeSurfaceUVInto(
  out: Float32Array,
  uOff: number,
  pos: Float32Array,
  norm: Float32Array,
  pOff: number,
  count: number,
  mode: UVMode,
  r: number,
  orig: Float32Array | null
) {
  const radScale = TAU * r
  if (mode === "radial" && orig) {
    for (let i = 0, p3 = pOff, u2 = uOff, o2 = 0; i < count; i++, p3 += 3, u2 += 2, o2 += 2) {
      const ny = norm[p3 + 1]
      if (ny > 0.72 || ny < -0.72) {
        out[u2] = pos[p3]
        out[u2 + 1] = pos[p3 + 2]
      } else {
        out[u2] = orig[o2] * radScale
        out[u2 + 1] = pos[p3 + 1]
      }
    }
    return
  }
  for (let i = 0, p3 = pOff, u2 = uOff; i < count; i++, p3 += 3, u2 += 2) {
    const x = pos[p3]
    const y = pos[p3 + 1]
    const z = pos[p3 + 2]
    const nx = norm[p3]
    const ny = norm[p3 + 1]
    const nz = norm[p3 + 2]
    if (ny > 0.72 || ny < -0.72) {
      out[u2] = x
      out[u2 + 1] = z
    } else {
      const l = Math.sqrt(nx * nx + nz * nz) || 1
      out[u2] = (x * -nz + z * nx) / l
      out[u2 + 1] = y
    }
  }
}

// Timber shaders run their grain along the long axis of each piece. Before the placement matrix bakes the geometry into
// world space, each vertex records that axis (xyz, world space) and, on round pieces, the girth (w) that turns the wrapped
// uv into metres. Flat faces take the axis that runs longest along the face (its extent times how much of it lies in the
// face), projected into the face, so a curved hull's planks follow the hull to the bow. Round pieces run along their axis.
// A lofted skin that sets `userData.across` gives its own uv.x as metres across the grain, so its boards keep their width
// where the skin curves: a hull's strakes run level below the sheer.
const ROUND = new Set(["CylinderGeometry", "LatheGeometry"])
const ID_E = new THREE.Matrix4().elements
function computeWoodGrainInto(out: Float32Array, oOff: number, orig: THREE.BufferGeometry, base: BaseCacheEntry, matrix: THREE.Matrix4 | null, uvMode: UVMode) {
  const e = matrix ? matrix.elements : ID_E
  const c0x = e[0], c0y = e[1], c0z = e[2]
  const c1x = e[4], c1y = e[5], c1z = e[6]
  const c2x = e[8], c2y = e[9], c2z = e[10]
  const l0 = Math.sqrt(c0x * c0x + c0y * c0y + c0z * c0z)
  const l1 = Math.sqrt(c1x * c1x + c1y * c1y + c1z * c1z)
  const l2 = Math.sqrt(c2x * c2x + c2y * c2y + c2z * c2z)
  const d0x = l0 > 1e-6 ? c0x / l0 : 1, d0y = l0 > 1e-6 ? c0y / l0 : 0, d0z = l0 > 1e-6 ? c0z / l0 : 0
  const d1x = l1 > 1e-6 ? c1x / l1 : 0, d1y = l1 > 1e-6 ? c1y / l1 : 1, d1z = l1 > 1e-6 ? c1z / l1 : 0
  const d2x = l2 > 1e-6 ? c2x / l2 : 0, d2y = l2 > 1e-6 ? c2y / l2 : 0, d2z = l2 > 1e-6 ? c2z / l2 : 1
  const e0 = base.sx * l0
  const e1 = base.sy * l1
  const e2 = base.sz * l2
  const count = base.count
  if (ROUND.has(orig.type)) {
    const girth = uvMode === "radial" ? 1 : Math.PI * (e0 > e2 ? e0 : e2)
    const end = oOff + count * 4
    for (let i = oOff; i < end; i += 4) {
      out[i] = d1x
      out[i + 1] = d1y
      out[i + 2] = d1z
      out[i + 3] = girth
    }
    return
  }
  const across = orig.userData.across === true ? 1 : 0
  const norm = base.norm
  for (let i = 0, p3 = 0, o4 = oOff; i < count; i++, p3 += 3, o4 += 4) {
    const nx = norm[p3]
    const ny = norm[p3 + 1]
    const nz = norm[p3 + 2]
    const s0 = e0 * Math.sqrt(Math.max(0, 1 - nx * nx))
    const s1 = e1 * Math.sqrt(Math.max(0, 1 - ny * ny))
    const s2 = e2 * Math.sqrt(Math.max(0, 1 - nz * nz))
    let k = 0
    let best = s0
    if (s1 > best + 1e-9) {
      best = s1
      k = 1
    }
    if (s2 > best + 1e-9) k = 2
    const nk = k === 0 ? nx : k === 1 ? ny : nz
    const w0 = (k === 0 ? 1 : 0) - nx * nk
    const w1 = (k === 1 ? 1 : 0) - ny * nk
    const w2 = (k === 2 ? 1 : 0) - nz * nk
    let tx = c0x * w0 + c1x * w1 + c2x * w2
    let ty = c0y * w0 + c1y * w1 + c2y * w2
    let tz = c0z * w0 + c1z * w1 + c2z * w2
    const t2 = tx * tx + ty * ty + tz * tz
    if (t2 < 1e-12) {
      tx = k === 0 ? d0x : k === 1 ? d1x : d2x
      ty = k === 0 ? d0y : k === 1 ? d1y : d2y
      tz = k === 0 ? d0z : k === 1 ? d1z : d2z
    } else {
      const inv = 1 / Math.sqrt(t2)
      tx *= inv
      ty *= inv
      tz *= inv
    }
    out[o4] = tx
    out[o4 + 1] = ty
    out[o4 + 2] = tz
    out[o4 + 3] = across
  }
}

const _nMat = new THREE.Matrix3()
function transformPosNormInto(chunk: FlatChunk, bucket: FlatBucket, pOff: number, base: BaseCacheEntry, matrix: THREE.Matrix4 | null) {
  const srcP = base.pos
  const srcN = base.norm
  const len = srcP.length
  const pos = chunk.pos
  const norm = chunk.norm
  let minX = bucket.minX
  let minY = bucket.minY
  let minZ = bucket.minZ
  let maxX = bucket.maxX
  let maxY = bucket.maxY
  let maxZ = bucket.maxZ
  if (!matrix) {
    pos.set(srcP, pOff)
    norm.set(srcN, pOff)
    for (let i = 0; i < len; i += 3) {
      const x = srcP[i]
      const y = srcP[i + 1]
      const z = srcP[i + 2]
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
      if (z < minZ) minZ = z
      if (z > maxZ) maxZ = z
    }
    bucket.minX = minX
    bucket.minY = minY
    bucket.minZ = minZ
    bucket.maxX = maxX
    bucket.maxY = maxY
    bucket.maxZ = maxZ
    return
  }
  const e = matrix.elements
  const e0 = e[0], e1 = e[1], e2 = e[2]
  const e4 = e[4], e5 = e[5], e6 = e[6]
  const e8 = e[8], e9 = e[9], e10 = e[10]
  const e12 = e[12], e13 = e[13], e14 = e[14]
  if (e1 === 0 && e4 === 0 && e6 === 0 && e9 === 0) {
    // Fast path for upright Y-rotation + scale + translation (the vast majority of placed architecture and props).
    if (e2 === 0 && e8 === 0) {
      const invX = e0 !== 0 ? 1 / e0 : 0
      const invY = e5 !== 0 ? 1 / e5 : 0
      const invZ = e10 !== 0 ? 1 / e10 : 0
      const uniform = Math.abs(e0 - e5) < 1e-6 && Math.abs(e5 - e10) < 1e-6 && e0 > 0
      if (uniform) {
        norm.set(srcN, pOff)
        for (let i = 0, d = pOff; i < len; i += 3, d += 3) {
          const px = e0 * srcP[i] + e12
          const py = e5 * srcP[i + 1] + e13
          const pz = e10 * srcP[i + 2] + e14
          pos[d] = px
          pos[d + 1] = py
          pos[d + 2] = pz
          if (px < minX) minX = px
          if (px > maxX) maxX = px
          if (py < minY) minY = py
          if (py > maxY) maxY = py
          if (pz < minZ) minZ = pz
          if (pz > maxZ) maxZ = pz
        }
      } else {
        for (let i = 0, d = pOff; i < len; i += 3, d += 3) {
          const px = e0 * srcP[i] + e12
          const py = e5 * srcP[i + 1] + e13
          const pz = e10 * srcP[i + 2] + e14
          pos[d] = px
          pos[d + 1] = py
          pos[d + 2] = pz
          if (px < minX) minX = px
          if (px > maxX) maxX = px
          if (py < minY) minY = py
          if (py > maxY) maxY = py
          if (pz < minZ) minZ = pz
          if (pz > maxZ) maxZ = pz
          const rx = srcN[i] * invX
          const ry = srcN[i + 1] * invY
          const rz = srcN[i + 2] * invZ
          const nlSq = rx * rx + ry * ry + rz * rz
          if (nlSq > 1e-24) {
            const inv = 1 / Math.sqrt(nlSq)
            norm[d] = rx * inv
            norm[d + 1] = ry * inv
            norm[d + 2] = rz * inv
          } else {
            norm[d] = 0
            norm[d + 1] = 1
            norm[d + 2] = 0
          }
        }
      }
      bucket.minX = minX
      bucket.minY = minY
      bucket.minZ = minZ
      bucket.maxX = maxX
      bucket.maxY = maxY
      bucket.maxZ = maxZ
      return
    }
    const detXZ = e0 * e10 - e2 * e8
    if (Math.abs(detXZ) > 1e-12 && e5 !== 0) {
      const invD = 1 / detXZ
      const n0 = e10 * invD
      const n2 = -e8 * invD
      const n4 = 1 / e5
      const n6 = -e2 * invD
      const n8 = e0 * invD
      for (let i = 0, d = pOff; i < len; i += 3, d += 3) {
        const x = srcP[i]
        const z = srcP[i + 2]
        const px = e0 * x + e8 * z + e12
        const py = e5 * srcP[i + 1] + e13
        const pz = e2 * x + e10 * z + e14
        pos[d] = px
        pos[d + 1] = py
        pos[d + 2] = pz
        if (px < minX) minX = px
        if (px > maxX) maxX = px
        if (py < minY) minY = py
        if (py > maxY) maxY = py
        if (pz < minZ) minZ = pz
        if (pz > maxZ) maxZ = pz
        const nx = srcN[i]
        const nz = srcN[i + 2]
        const rx = n0 * nx + n6 * nz
        const ry = n4 * srcN[i + 1]
        const rz = n2 * nx + n8 * nz
        const nlSq = rx * rx + ry * ry + rz * rz
        if (nlSq > 1e-24) {
          const inv = 1 / Math.sqrt(nlSq)
          norm[d] = rx * inv
          norm[d + 1] = ry * inv
          norm[d + 2] = rz * inv
        } else {
          norm[d] = 0
          norm[d + 1] = 1
          norm[d + 2] = 0
        }
      }
      bucket.minX = minX
      bucket.minY = minY
      bucket.minZ = minZ
      bucket.maxX = maxX
      bucket.maxY = maxY
      bucket.maxZ = maxZ
      return
    }
  }
  _nMat.getNormalMatrix(matrix)
  const ne = _nMat.elements
  const n0 = ne[0], n1 = ne[1], n2 = ne[2]
  const n3 = ne[3], n4 = ne[4], n5 = ne[5]
  const n6 = ne[6], n7 = ne[7], n8 = ne[8]
  for (let i = 0, d = pOff; i < len; i += 3, d += 3) {
    const x = srcP[i]
    const y = srcP[i + 1]
    const z = srcP[i + 2]
    const px = e0 * x + e4 * y + e8 * z + e12
    const py = e1 * x + e5 * y + e9 * z + e13
    const pz = e2 * x + e6 * y + e10 * z + e14
    pos[d] = px
    pos[d + 1] = py
    pos[d + 2] = pz
    if (px < minX) minX = px
    if (px > maxX) maxX = px
    if (py < minY) minY = py
    if (py > maxY) maxY = py
    if (pz < minZ) minZ = pz
    if (pz > maxZ) maxZ = pz
    const nx = srcN[i]
    const ny = srcN[i + 1]
    const nz = srcN[i + 2]
    const rx = n0 * nx + n3 * ny + n6 * nz
    const ry = n1 * nx + n4 * ny + n7 * nz
    const rz = n2 * nx + n5 * ny + n8 * nz
    const nlSq = rx * rx + ry * ry + rz * rz
    if (nlSq > 1e-24) {
      const inv = 1 / Math.sqrt(nlSq)
      norm[d] = rx * inv
      norm[d + 1] = ry * inv
      norm[d + 2] = rz * inv
    } else {
      norm[d] = 0
      norm[d + 1] = 1
      norm[d + 2] = 0
    }
  }
  bucket.minX = minX
  bucket.minY = minY
  bucket.minZ = minZ
  bucket.maxX = maxX
  bucket.maxY = maxY
  bucket.maxZ = maxZ
}

const CHUNK_VERTS = 4096
function allocChunk(bucket: FlatBucket, minVerts: number): FlatChunk {
  const cap = Math.max(minVerts, bucket.count ? CHUNK_VERTS : 512)
  const chunk: FlatChunk = {
    pos: new Float32Array(cap * 3),
    norm: new Float32Array(cap * 3),
    uv: new Float32Array(cap * 2),
    color: bucket.hasColor ? new Float32Array(cap * 3) : null,
    grain: bucket.hasGrain ? new Float32Array(cap * 4) : null,
    sway: bucket.hasSway ? new Float32Array(cap) : null,
    count: 0,
    cap,
  }
  bucket.chunks.push(chunk)
  return chunk
}

function createFlatBucket(material: THREE.Material): FlatBucket {
  return {
    chunks: [],
    hasColor: !!material.vertexColors,
    hasGrain: !!material.userData.wood,
    hasSway: !!material.userData.sway,
    count: 0,
    minX: Infinity,
    minY: Infinity,
    minZ: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
    maxZ: -Infinity,
    skipSightRanges: [],
  }
}

function joinChunks(chunks: FlatChunk[], total: number, itemSize: number, pick: (c: FlatChunk) => Float32Array): Float32Array {
  if (chunks.length === 1) return pick(chunks[0]).subarray(0, total * itemSize)
  const out = new Float32Array(total * itemSize)
  let offset = 0
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i]
    const n = c.count * itemSize
    out.set(pick(c).subarray(0, n), offset)
    offset += n
  }
  return out
}

// Anything geometry can be poured into: a Batch, or a Batch seen through an object's frame.
export interface Sink {
  add(geo: THREE.BufferGeometry, material: THREE.Material, matrix?: THREE.Matrix4 | null, opts?: AddOptions): THREE.BufferGeometry | null
}

type Rooms = readonly { box: readonly number[] }[]
export interface Partition {
  cellSize?: number
  rooms?: Rooms
  minVertices?: number
}

// A cell is a routing hint only. Bounds always include the complete transformed piece.
function cellKey(base: BaseCacheEntry, matrix: THREE.Matrix4 | null, { rooms, cellSize }: Partition) {
  const e = matrix?.elements
  const x = e ? e[0] * base.cx + e[4] * base.cy + e[8] * base.cz + e[12] : base.cx
  const z = e ? e[2] * base.cx + e[6] * base.cy + e[10] * base.cz + e[14] : base.cz
  if (rooms?.length) return rooms.findIndex(({ box }) => x >= box[0] && x <= box[3] && z >= box[2] && z <= box[5])
  if (!cellSize) return 0
  return Math.floor(x / cellSize + 0.5) + 65536 * Math.floor(z / cellSize + 0.5)
}

// Coalesce sparse outdoor cells after sight rasterization. A few fence slats
// aren't worth another draw. Append the chunks without copying their arrays.
function combine(a: FlatBucket, b: FlatBucket) {
  a.chunks.push(...b.chunks)
  a.count += b.count
  a.minX = Math.min(a.minX, b.minX)
  a.minY = Math.min(a.minY, b.minY)
  a.minZ = Math.min(a.minZ, b.minZ)
  a.maxX = Math.max(a.maxX, b.maxX)
  a.maxY = Math.max(a.maxY, b.maxY)
  a.maxZ = Math.max(a.maxZ, b.maxZ)
}

export class Batch implements Sink {
  readonly cells = new Map<THREE.Material, Map<number, FlatBucket>>()
  vertices = 0
  constructor(private keepPieces = false, private partition?: Partition) {}

  *entries(minVertices = 0): Generator<[THREE.Material, FlatBucket]> {
    for (const [material, cells] of this.cells) {
      let small: FlatBucket | undefined
      for (const bucket of cells.values()) {
        if (bucket.count >= minVertices) yield [material, bucket]
        else if (!small) small = bucket
        else combine(small, bucket)
      }
      if (small) yield [material, small]
    }
  }
  add(geo: THREE.BufferGeometry, material: THREE.Material, matrix: THREE.Matrix4 | null = null, { uv = "planar", r = 1, extra = null, flat = false, skipSight = false }: AddOptions = {}) {
    const base = getBaseEntry(geo, flat)
    const count = base.count
    let cells = this.cells.get(material)
    if (!cells) this.cells.set(material, (cells = new Map()))
    const key = this.partition && !material.transparent && !material.userData.mirror ? cellKey(base, matrix, this.partition) : 0
    let bucket = cells.get(key)
    if (!bucket) {
      bucket = createFlatBucket(material)
      cells.set(key, bucket)
    }
    let chunk = bucket.chunks.length ? bucket.chunks[bucket.chunks.length - 1] : null
    if (!chunk || chunk.count + count > chunk.cap) chunk = allocChunk(bucket, count)
    const start = chunk.count
    const globalStart = bucket.count
    const pOff = start * 3
    const uOff = start * 2

    if (chunk.grain) computeWoodGrainInto(chunk.grain, start * 4, geo, base, matrix, uv)
    transformPosNormInto(chunk, bucket, pOff, base, matrix)

    if (uv === "planar" || uv === "radial") {
      computeSurfaceUVInto(chunk.uv, uOff, chunk.pos, chunk.norm, pOff, count, uv, r, uv === "radial" ? base.uv : null)
    } else if (base.uv) {
      chunk.uv.set(base.uv, uOff)
    } else {
      chunk.uv.fill(0, uOff, uOff + count * 2)
    }

    // A material shaded by its vertices (`shade` on an image: the mossy foot of a tree) keeps each piece's colours, and
    // a piece that brings none is white, so every piece of the material has the attribute and they merge.
    if (chunk.color) {
      if (base.color) chunk.color.set(base.color, pOff)
      else chunk.color.fill(1, pOff, pOff + count * 3)
    }

    if (chunk.sway) {
      if (extra) {
        const stub = {
          attributes: {
            position: new THREE.BufferAttribute(chunk.pos.subarray(pOff, pOff + count * 3), 3),
            normal: new THREE.BufferAttribute(chunk.norm.subarray(pOff, pOff + count * 3), 3),
            uv: new THREE.BufferAttribute(chunk.uv.subarray(uOff, uOff + count * 2), 2),
          },
        } as unknown as THREE.BufferGeometry
        for (let i = 0; i < count; i++) chunk.sway[start + i] = extra(stub, i)
      } else {
        chunk.sway.fill(0, start, start + count)
      }
    }

    if (skipSight) bucket.skipSightRanges.push(globalStart, globalStart + count)
    chunk.count = start + count
    bucket.count = globalStart + count
    this.vertices += count

    if (!this.keepPieces) return null
    const g = new THREE.BufferGeometry()
    g.setAttribute("position", new THREE.BufferAttribute(chunk.pos.slice(pOff, pOff + count * 3), 3))
    return g
  }
  // Seen through a frame: every placement is premultiplied by it (an object's position and yaw in the set).
  framed(frame: THREE.Matrix4): Sink {
    const tmp = new THREE.Matrix4()
    return {
      add: (geo, material, matrix = null, opts) => this.add(geo, material, matrix ? tmp.multiplyMatrices(frame, matrix) : frame, opts),
    }
  }
  // `keep` leaves each mesh's corners on the CPU until `letGo`, for what reads the set once it is dressed.
  flush(parent: THREE.Object3D, { cast = true, receive = true, keep = false } = {}) {
    const meshes: THREE.Mesh[] = []
    for (const [material, bucket] of this.entries(this.partition?.minVertices)) {
      const count = bucket.count
      if (!count) continue
      const chunks = bucket.chunks
      const merged = new THREE.BufferGeometry()
      merged.setAttribute("position", new THREE.BufferAttribute(joinChunks(chunks, count, 3, (c) => c.pos), 3))
      merged.setAttribute("normal", new THREE.BufferAttribute(joinChunks(chunks, count, 3, (c) => c.norm), 3))
      merged.setAttribute("uv", new THREE.BufferAttribute(joinChunks(chunks, count, 2, (c) => c.uv), 2))
      if (bucket.hasColor) merged.setAttribute("color", new THREE.BufferAttribute(joinChunks(chunks, count, 3, (c) => c.color!), 3))
      if (bucket.hasGrain) merged.setAttribute("grain", new THREE.BufferAttribute(joinChunks(chunks, count, 4, (c) => c.grain!), 4))
      if (bucket.hasSway) merged.setAttribute("sway", new THREE.BufferAttribute(joinChunks(chunks, count, 1, (c) => c.sway!), 1))
      merged.boundingBox = new THREE.Box3(new THREE.Vector3(bucket.minX, bucket.minY, bucket.minZ), new THREE.Vector3(bucket.maxX, bucket.maxY, bucket.maxZ))
      const hx = (bucket.maxX - bucket.minX) * 0.5
      const hy = (bucket.maxY - bucket.minY) * 0.5
      const hz = (bucket.maxZ - bucket.minZ) * 0.5
      merged.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(bucket.minX + hx, bucket.minY + hy, bucket.minZ + hz),
        Math.sqrt(hx * hx + hy * hy + hz * hz)
      )
      // The CPU copy is not needed once the GPU has it: nothing raycasts or rebuilds the statics.
      for (const a of Object.values(merged.attributes)) (a as THREE.BufferAttribute).onUpload(dropArray)
      if (keep) kept.set(merged.attributes.position as THREE.BufferAttribute, false)
      const m = new THREE.Mesh(merged, material)
      m.castShadow = cast && !material.userData.noShadow
      m.receiveShadow = receive
      m.matrixAutoUpdate = false
      m.name = `static:${material.name}`
      const rooms = this.partition?.rooms
      if (rooms) {
        const room = rooms.findIndex(({ box: b }) => bucket.minX >= b[0] && bucket.minY >= b[1] && bucket.minZ >= b[2] &&
          bucket.maxX <= b[3] && bucket.maxY <= b[4] && bucket.maxZ <= b[5])
        m.userData.room = room < 0 ? "exterior" : room
      }
      parent.add(m)
      meshes.push(m)
    }
    this.cells.clear()
    return meshes
  }
}
// Corners still wanted on the CPU, and whether the GPU has them. A camera check can draw a set, and so upload it, long
// before it is dressed.
const kept = new WeakMap<THREE.BufferAttribute, boolean>()
function dropArray(this: THREE.BufferAttribute) {
  if (kept.has(this)) kept.set(this, true)
  else (this as unknown as { array: null }).array = null
}
/** Nothing more will read this mesh's corners, so they leave the CPU as soon as the GPU has them. */
export function letGo(mesh: THREE.Mesh) {
  const corners = mesh.geometry.attributes.position as THREE.BufferAttribute
  const sent = kept.get(corners)
  kept.delete(corners)
  if (sent) dropArray.call(corners)
}

// Common placements. Cylinders and lathes take their base height, boxes their centre.
export function box(b: Sink, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, rx = 0, rz = 0) {
  return b.add(unitBox(), mat, M4(x, y, z, ry, w, h, d, rx, rz))
}
export interface CylOptions {
  open?: boolean
  arc?: number
  start?: number
  ry?: number
  uv?: UVMode
}
export function cyl(b: Sink, mat: THREE.Material, x: number, y0: number, z: number, rBot: number, rTop: number, h: number, seg = 24, opts: CylOptions = {}) {
  const geo = G(
    `cyl${seg}-${rBot}-${rTop}-${opts.open ? 1 : 0}-${opts.arc || TAU}-${opts.start || 0}`,
    () => new THREE.CylinderGeometry(rTop, rBot, 1, seg, 1, !!opts.open, opts.start || 0, opts.arc || TAU)
  )
  return b.add(geo, mat, M4(x, y0 + h / 2, z, opts.ry || 0, 1, h, 1), { uv: opts.uv || "radial", r: Math.max(rBot, rTop), flat: seg <= 12 })
}
export interface LatheOptions {
  start?: number
  arc?: number
  ry?: number
  sx?: number
  sz?: number
  uv?: UVMode
}
export function lathe(b: Sink, mat: THREE.Material, x: number, y0: number, z: number, profile: Vec2[], seg = 32, opts: LatheOptions = {}) {
  const geo = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
    opts.start || 0,
    opts.arc || TAU
  )
  const r = Math.max(...profile.map((p) => p[0]))
  return b.add(geo, mat, M4(x, y0, z, opts.ry || 0, opts.sx || 1, 1, opts.sz || opts.sx || 1), { uv: opts.uv || "radial", r })
}
export function beam(b: Sink, mat: THREE.Material, a: Vec3 | THREE.Vector3, c: Vec3 | THREE.Vector3, r: number, seg = 6, r2 = r) {
  const A = Array.isArray(a) ? V(...a) : a
  const C = Array.isArray(c) ? V(...c) : c
  const dir = C.clone().sub(A)
  const len = dir.length()
  const m = new THREE.Matrix4().compose(A.clone().add(C).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()), V(1, len, 1))
  return b.add(
    G(`beam${seg}-${r}-${r2}`, () => new THREE.CylinderGeometry(r2, r, 1, seg, 1)),
    mat,
    m,
    { uv: "keep" }
  )
}
export function shape(b: Sink, mat: THREE.Material, pts: Vec2[], depth: number, matrix: THREE.Matrix4 | null, bevel = 0, holes: Vec2[][] = []) {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p)))
  for (const h of holes) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(...p))))
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 24 })
  const out = b.add(geo, mat, matrix)
  geo.dispose()
  return out
}

export interface SweepStation {
  at: Vec3
  /** Circular cross-section radius (used when rx/rz are omitted). */
  r?: number
  /** Cross-section half-width along the transported normal axis. */
  rx?: number
  /** Cross-section half-width along the transported binormal axis. */
  rz?: number
}

export interface TaperedSweepOptions {
  /** Radial divisions around each ring (default 10). */
  radialSegments?: number
  /** When > 0, resamples stations smoothly along a CatmullRom spline with this many segments. */
  curveSteps?: number
  /** Cap open ends whose radius is > 0 (default true). */
  caps?: boolean
}

/**
 * Build a curved, variably-tapered tube along a 3D spine using parallel-transport (Bishop) frames.
 * Unlike Three.js Frenet frames (`ExtrudeGeometry` / `TubeGeometry`), parallel transport never
 * flips 180° at inflection points on S-curves, making it safe for horns, branches, tails, roots,
 * vines, and tapered blades.
 */
export function taperedSweepGeometry(stations: SweepStation[], opts: TaperedSweepOptions = {}): THREE.BufferGeometry {
  if (stations.length < 2) throw new Error("taperedSweepGeometry requires at least 2 stations")
  const radial = Math.max(3, Math.round(opts.radialSegments ?? 10))
  const caps = opts.caps ?? true

  type Sample = { pos: THREE.Vector3; rx: number; rz: number }
  const raw: Sample[] = stations.map((s) => {
    const r = s.r ?? 0.05
    return { pos: V(...s.at), rx: Math.max(0, s.rx ?? r), rz: Math.max(0, s.rz ?? r) }
  })

  let samples: Sample[] = raw
  const steps = Math.max(0, Math.round(opts.curveSteps ?? 0))
  if (steps > 0 && raw.length >= 2) {
    const curve = new THREE.CatmullRomCurve3(
      raw.map((s) => s.pos),
      false,
      "centripetal"
    )
    samples = []
    for (let i = 0; i <= steps; i++) {
      const u = i / steps
      const f = u * (raw.length - 1)
      const i0 = Math.min(raw.length - 2, Math.floor(f))
      const a = f - i0
      samples.push({
        pos: curve.getPoint(u),
        rx: raw[i0].rx + (raw[i0 + 1].rx - raw[i0].rx) * a,
        rz: raw[i0].rz + (raw[i0 + 1].rz - raw[i0].rz) * a,
      })
    }
  }

  const n = samples.length
  const tangents: THREE.Vector3[] = []
  for (let i = 0; i < n; i++) {
    const prev = samples[Math.max(0, i - 1)].pos
    const next = samples[Math.min(n - 1, i + 1)].pos
    const t = next.clone().sub(prev)
    if (t.lengthSq() < 1e-12) {
      t.copy(tangents[i - 1] ?? V(0, 1, 0))
    } else {
      t.normalize()
    }
    tangents.push(t)
  }

  // Initial normal perpendicular to T[0], chosen deterministically from the least-aligned world axis.
  const t0 = tangents[0]
  const ref = Math.abs(t0.x) <= Math.abs(t0.y) && Math.abs(t0.x) <= Math.abs(t0.z) ? V(1, 0, 0) : Math.abs(t0.y) <= Math.abs(t0.z) ? V(0, 1, 0) : V(0, 0, 1)
  const normals: THREE.Vector3[] = [ref.clone().addScaledVector(t0, -ref.dot(t0)).normalize()]
  const binormals: THREE.Vector3[] = [t0.clone().cross(normals[0]).normalize()]

  const q = new THREE.Quaternion()
  for (let i = 1; i < n; i++) {
    q.setFromUnitVectors(tangents[i - 1], tangents[i])
    const ni = normals[i - 1].clone().applyQuaternion(q)
    ni.addScaledVector(tangents[i], -ni.dot(tangents[i]))
    if (ni.lengthSq() < 1e-12) ni.copy(normals[i - 1])
    else ni.normalize()
    normals.push(ni)
    binormals.push(tangents[i].clone().cross(ni).normalize())
  }

  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const ringStride = radial + 1
  let arcLen = 0

  for (let i = 0; i < n; i++) {
    if (i > 0) arcLen += samples[i].pos.distanceTo(samples[i - 1].pos)
    const { pos, rx, rz } = samples[i]
    const ni = normals[i]
    const bi = binormals[i]
    for (let j = 0; j <= radial; j++) {
      const theta = (j / radial) * TAU
      const ct = Math.cos(theta)
      const st = Math.sin(theta)
      positions.push(pos.x + ni.x * rx * ct + bi.x * rz * st, pos.y + ni.y * rx * ct + bi.y * rz * st, pos.z + ni.z * rx * ct + bi.z * rz * st)
      uvs.push(j / radial, arcLen)
    }
  }

  for (let i = 0; i < n - 1; i++) {
    const row0 = i * ringStride
    const row1 = (i + 1) * ringStride
    for (let j = 0; j < radial; j++) {
      const a = row0 + j
      const b = row0 + j + 1
      const c = row1 + j
      const d = row1 + j + 1
      indices.push(a, b, c, b, d, c)
    }
  }

  if (caps) {
    const first = samples[0]
    if (first.rx > 1e-6 || first.rz > 1e-6) {
      const centerIdx = positions.length / 3
      positions.push(first.pos.x, first.pos.y, first.pos.z)
      uvs.push(0.5, 0)
      for (let j = 0; j < radial; j++) indices.push(centerIdx, j + 1, j)
    }
    const last = samples[n - 1]
    if (last.rx > 1e-6 || last.rz > 1e-6) {
      const centerIdx = positions.length / 3
      const base = (n - 1) * ringStride
      positions.push(last.pos.x, last.pos.y, last.pos.z)
      uvs.push(0.5, arcLen)
      for (let j = 0; j < radial; j++) indices.push(centerIdx, base + j, base + j + 1)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export function taperedSweep(b: Sink, mat: THREE.Material, stations: SweepStation[], opts: TaperedSweepOptions = {}, matrix: THREE.Matrix4 | null = null) {
  const geo = taperedSweepGeometry(stations, opts)
  const out = b.add(geo, mat, matrix, { uv: "keep" })
  geo.dispose()
  return out
}
// Points on a round arch in the XY plane.
export function arcPts(cx: number, cy: number, r: number, a0: number, a1: number, n: number): Vec2[] {
  const out: Vec2[] = []
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  return out
}
// Outline of an arched opening, origin at the sill centre.
export function archOutline(w: number, h: number, pointed = false, n = 14): Vec2[] {
  const r = w / 2
  const pts: Vec2[] = [
    [-r, 0],
    [r, 0],
  ]
  if (!pointed) pts.push(...arcPts(0, h - r, r, 0, Math.PI, n))
  else {
    const R = w * 0.8
    const sp = h - Math.sqrt(R * R - (R - r) ** 2)
    const a = Math.acos((R - r) / R)
    pts.push(...arcPts(r - R, sp, R, 0, a, n / 2), ...arcPts(R - r, sp, R, Math.PI - a, Math.PI, n / 2).slice(1))
  }
  return pts
}

// A local coordinate frame for compound objects: windows on a curved wall, a statue in its niche.
export class Frame {
  constructor(
    public b: Sink,
    public m: THREE.Matrix4
  ) {}
  at(local: THREE.Matrix4) {
    return this.m.clone().multiply(local)
  }
  box(mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, rx = 0, rz = 0) {
    return this.b.add(unitBox(), mat, this.at(M4(x, y, z, ry, w, h, d, rx, rz)))
  }
  geo(mat: THREE.Material, geo: THREE.BufferGeometry, local: THREE.Matrix4, opts?: AddOptions) {
    return this.b.add(geo, mat, this.at(local), opts)
  }
  shape(mat: THREE.Material, pts: Vec2[], depth: number, local: THREE.Matrix4, bevel = 0, holes: Vec2[][] = []) {
    return shape(this.b, mat, pts, depth, this.at(local), bevel, holes)
  }
  sphere(mat: THREE.Material, x: number, y: number, z: number, sx: number, sy = sx, sz = sx, seg = 12) {
    return this.b.add(
      G(`sph${seg}`, () => new THREE.SphereGeometry(1, seg, Math.ceil(seg * 0.7))),
      mat,
      this.at(M4(x, y, z, 0, sx, sy, sz)),
      { uv: "keep" }
    )
  }
  cyl(mat: THREE.Material, x: number, y0: number, z: number, rb: number, rt: number, h: number, seg = 16, rx = 0, rz = 0) {
    return this.b.add(
      G(`fcyl${seg}-${rb}-${rt}`, () => new THREE.CylinderGeometry(rt, rb, 1, seg)),
      mat,
      this.at(M4(x, y0 + h / 2, z, 0, 1, h, 1, rx, rz)),
      { uv: "keep" }
    )
  }
  lathe(mat: THREE.Material, x: number, y0: number, z: number, profile: Vec2[], seg = 20, sx = 1, sz = sx) {
    const geo = new THREE.LatheGeometry(
      profile.map(([r, y]) => new THREE.Vector2(r, y)),
      seg
    )
    const out = this.b.add(geo, mat, this.at(M4(x, y0, z, 0, sx, 1, sz)), { uv: "keep" })
    geo.dispose()
    return out
  }
}

export function canvasTexture(w: number, h: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true, readFrequently = false) {
  // Node's set audit needs the same texture metadata without painting any pixels.
  const c = typeof document === "undefined" ? undefined : document.createElement("canvas")
  if (c) {
    c.width = w
    c.height = h
    paint(c.getContext("2d", readFrequently ? { willReadFrequently: true } : undefined)!, w, h)
  }
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
