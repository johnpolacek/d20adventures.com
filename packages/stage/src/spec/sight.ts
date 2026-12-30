import type * as THREE from "three"
import type { FlatBucket } from "../kit/geometry"
import type { MaterialSpec } from "./set"

// What stands in the camera's way, taken from the set as it was built and not from its footprints: a footprint is where
// no one walks, and a tree's is its trunk, while its roots and a crooked bole reach well past that. Every solid
// triangle is marked into a grid of cells a hand wide, each a column of slices of height, so a sight line is tested
// against what the lens will see. Built once with the set, without a GPU, so `stage:check` sees what the stage does.

export const CELL = 0.25
const SLICE = 0.25
const SLICES = 24
// Lower than this is ground cover and the ground itself.
const FLOOR = 0.3
const TOP = SLICE * SLICES
// Past this many cells the grid keeps to the middle of its ground.
const MAX_CELLS = 1_500_000

// Materials the eye passes through or over: grass and ferns, leaves, mist, light, glass, water, flame. Someone hiding
// in a thicket is seen between its leaves, and a crown is leaves with sky between them: what a bush or a bough really
// hides is for the GPU to say (Stage.drawn).
const THROUGH = new Set<MaterialSpec["type"]>(["decal", "grass", "meadow", "foliage", "mist", "glow", "fire", "orb", "glass", "water", "card"])

export interface Sight {
  x0: number
  z0: number
  w: number
  d: number
  bits: Uint32Array
}
export type Point3 = readonly [number, number, number]
export interface Seen {
  x: number
  z: number
  y?: number
  height: number
  down?: boolean
  // Where to look for them instead, when they are not shaped as a person is (spec/body.ts).
  points?: readonly Point3[]
}
export interface Lens {
  position: Point3
  target: Point3
  fov: number
  aspect: number
}

export interface RoomBox {
  box: readonly number[]
}

// Whether a 3D point lies inside an axis-aligned room box [x0, y0, z0, x1, y1, z1], optionally inset by `pad`.
export function inRoom(p: Point3, box: readonly number[], pad = 0): boolean {
  return p[0] > box[0] + pad && p[1] > box[1] + pad && p[2] > box[2] + pad && p[0] < box[3] - pad && p[1] < box[4] - pad && p[2] < box[5] - pad
}

// The room containing every given spot in XZ (and Y when supplied), or undefined when none encloses them all.
export function roomContaining(rooms: readonly RoomBox[] | undefined, spots: readonly { x: number; z: number; y?: number }[]): readonly number[] | undefined {
  if (!rooms?.length || !spots.length) return undefined
  return rooms.find(({ box: b }) =>
    spots.every((s) => s.x > b[0] && s.z > b[2] && s.x < b[3] && s.z < b[5] && (s.y === undefined || (s.y >= b[1] && s.y < b[4])))
  )?.box
}

export interface ShotSightAudit {
  inSolid: boolean
  outsideRoom: boolean
  hidden: number
  out: number
  cover: number
  ok: boolean
  reasons: string[]
}

// Machine-checks a resolved camera shot against solid geometry and room walls: the camera must stand clear of solids,
// stay inside the enclosing room when all framed figures are in that room, and not look through a wall at them.
export function auditShotSightline(
  sight: Sight,
  lens: Lens,
  figures: readonly Seen[],
  rooms?: readonly RoomBox[],
  maxHidden = 0.2
): ShotSightAudit {
  const inSolid = !roomAt(sight, lens.position[0], lens.position[1], lens.position[2])
  const room = roomContaining(rooms, figures)
  const outsideRoom = !!room && !inRoom(lens.position, room)
  const cost = viewCost(sight, lens, figures)
  const reasons: string[] = []
  if (inSolid) reasons.push("camera inside solid geometry")
  if (outsideRoom) reasons.push("camera outside room wall")
  if (cost.hidden > maxHidden) reasons.push(`wall occlusion (hidden ${cost.hidden.toFixed(2)})`)
  return { inSolid, outsideRoom, ...cost, ok: reasons.length === 0, reasons }
}

// `box` is the ground the grid covers, as [x0, z0, x1, z1]: where the cast can stand, with room for a camera about them.
// Beyond it nothing is known to be in the way. Open-frame geometry (such as cage bars) records vertex ranges in
// `bucket.skipSightRanges` so a 0.25 m cell does not rasterize them into a solid wall.
export function buildSight(buckets: Iterable<[THREE.Material, FlatBucket]>, materials: Record<string, MaterialSpec>, box: readonly [number, number, number, number]): Sight {
  let [x0, z0] = box
  let w = Math.max(1, Math.ceil((box[2] - x0) / CELL))
  let d = Math.max(1, Math.ceil((box[3] - z0) / CELL))
  if (w * d > MAX_CELLS) {
    const k = Math.sqrt(MAX_CELLS / (w * d))
    const cx = (box[0] + box[2]) / 2
    const cz = (box[1] + box[3]) / 2
    w = Math.floor(w * k)
    d = Math.floor(d * k)
    x0 = cx - (w * CELL) / 2
    z0 = cz - (d * CELL) / 2
  }
  const bits = new Uint32Array(w * d)
  const xN = x0 + w * CELL
  const zN = z0 + d * CELL
  const invCell = 1 / CELL
  const invSlice = 1 / SLICE
  // Points across each triangle closer together than a cell, so none slips between them.
  const step = CELL * 0.7
  const invStep = 1 / step
  for (const [m, bucket] of buckets) {
    const type = materials[m.name]?.type
    if (type && THROUGH.has(type)) continue
    if (!bucket.count) continue
    if (bucket.maxY < FLOOR || bucket.minY > TOP || bucket.maxX < x0 || bucket.minX > xN || bucket.maxZ < z0 || bucket.minZ > zN) continue
    const skips = bucket.skipSightRanges
    const skipLen = skips.length
    let skipIdx = 0
    let globalBase = 0
    for (let ci = 0; ci < bucket.chunks.length; ci++) {
      const chunk = bucket.chunks[ci]
      const p = chunk.pos
      const n = chunk.count
      for (let t = 0; t < n; t += 3) {
        const gt = globalBase + t
        while (skipIdx < skipLen && gt >= skips[skipIdx + 1]) skipIdx += 2
        if (skipIdx < skipLen && gt >= skips[skipIdx]) {
          t = Math.min(n, skips[skipIdx + 1] - globalBase) - 3
          continue
        }
        const a = t * 3
        const b = a + 3
        const c = a + 6
        const ay = p[a + 1]
        const by = p[b + 1]
        const cy = p[c + 1]
        const maxY = ay > by ? (ay > cy ? ay : cy) : by > cy ? by : cy
        if (maxY < FLOOR) continue
        const minY = ay < by ? (ay < cy ? ay : cy) : by < cy ? by : cy
        if (minY > TOP) continue
        const ax = p[a]
        const bx = p[b]
        const cx = p[c]
        const maxX = ax > bx ? (ax > cx ? ax : cx) : bx > cx ? bx : cx
        if (maxX < x0) continue
        const minX = ax < bx ? (ax < cx ? ax : cx) : bx < cx ? bx : cx
        if (minX > xN) continue
        const az = p[a + 2]
        const bz = p[b + 2]
        const cz = p[c + 2]
        const maxZ = az > bz ? (az > cz ? az : cz) : bz > cz ? bz : cz
        if (maxZ < z0) continue
        const minZ = az < bz ? (az < cz ? az : cz) : bz < cz ? bz : cz
        if (minZ > zN) continue
        // Fast path: tiny triangles smaller than one sample step only need their corners marked.
        if (maxX - minX < step && maxY - minY < step && maxZ - minZ < step) {
          if (ay >= FLOOR) {
            const s = (ay * invSlice) | 0
            if (s < SLICES) {
              const i = Math.floor((ax - x0) * invCell)
              const j = Math.floor((az - z0) * invCell)
              if (i >= 0 && j >= 0 && i < w && j < d) bits[j * w + i] |= 1 << s
            }
          }
          if (by >= FLOOR) {
            const s = (by * invSlice) | 0
            if (s < SLICES) {
              const i = Math.floor((bx - x0) * invCell)
              const j = Math.floor((bz - z0) * invCell)
              if (i >= 0 && j >= 0 && i < w && j < d) bits[j * w + i] |= 1 << s
            }
          }
          if (cy >= FLOOR) {
            const s = (cy * invSlice) | 0
            if (s < SLICES) {
              const i = Math.floor((cx - x0) * invCell)
              const j = Math.floor((cz - z0) * invCell)
              if (i >= 0 && j >= 0 && i < w && j < d) bits[j * w + i] |= 1 << s
            }
          }
          continue
        }
        // Rows run from the corner opposite the shortest side out to that side, each as wide as the triangle is there,
        // so a sliver of a tall trunk costs its length and not its length squared.
        const abx = bx - ax, aby = by - ay, abz = bz - az
        const acx = cx - ax, acy = cy - ay, acz = cz - az
        const bcx = cx - bx, bcy = cy - by, bcz = cz - bz
        const ab2 = abx * abx + aby * aby + abz * abz
        const ac2 = acx * acx + acy * acy + acz * acz
        const bc2 = bcx * bcx + bcy * bcy + bcz * bcz
        let o = a
        let e1 = b
        let e2 = c
        let narrow2 = bc2
        let long2 = ab2 > ac2 ? ab2 : ac2
        if (ab2 <= ac2 && ab2 <= bc2) {
          o = c
          e1 = a
          e2 = b
          narrow2 = ab2
          long2 = ac2 > bc2 ? ac2 : bc2
        } else if (ac2 <= ab2 && ac2 <= bc2) {
          o = b
          e1 = a
          e2 = c
          narrow2 = ac2
          long2 = ab2 > bc2 ? ab2 : bc2
        }
        const ox = p[o], oy = p[o + 1], oz = p[o + 2]
        const dpx = p[e1] - ox, dpy = p[e1 + 1] - oy, dpz = p[e1 + 2] - oz
        const dqx = p[e2] - ox, dqy = p[e2 + 1] - oy, dqz = p[e2 + 2] - oz
        const longLen = Math.sqrt(long2)
        const narrowLen = Math.sqrt(narrow2)
        const rows = Math.min(2000, Math.max(1, Math.ceil(longLen * invStep)))
        const invRows = 1 / rows
        for (let u = 0; u <= rows; u++) {
          const f = u * invRows
          const sx = ox + dpx * f
          const sy = oy + dpy * f
          const sz = oz + dpz * f
          const ex = ox + dqx * f
          const ey = oy + dqy * f
          const ez = oz + dqz * f
          if ((sy < FLOOR && ey < FLOOR) || (sy >= TOP && ey >= TOP)) continue
          if ((sx < x0 && ex < x0) || (sx >= xN && ex >= xN) || (sz < z0 && ez < z0) || (sz >= zN && ez >= zN)) continue
          const cols = Math.min(2000, Math.max(1, Math.ceil(narrowLen * f * invStep)))
          const invCols = 1 / cols
          const vx = (ex - sx) * invCols
          const vy = (ey - sy) * invCols
          const vz = (ez - sz) * invCols
          let px = sx
          let py = sy
          let pz = sz
          for (let v = 0; v <= cols; v++) {
            if (py >= FLOOR) {
              const s = (py * invSlice) | 0
              if (s < SLICES) {
                const i = Math.floor((px - x0) * invCell)
                const j = Math.floor((pz - z0) * invCell)
                if (i >= 0 && j >= 0 && i < w && j < d) bits[j * w + i] |= 1 << s
              }
            }
            px += vx
            py += vy
            pz += vz
          }
        }
      }
      globalBase += n
    }
  }
  return { x0, z0, w, d, bits }
}

// Fills `out` with what `own` holds and `other` over it, moved by `dx`, `dz` to the nearest cell. `laid` is what the last
// call for the same three gave back, and nothing is done while it would lay them the same.
export function layOver(out: Sight, own: Sight, other: Sight, dx: number, dz: number, laid = ""): string {
  const i0 = Math.round((own.x0 - dx - other.x0) / CELL)
  const j0 = Math.round((own.z0 - dz - other.z0) / CELL)
  const key = `${i0},${j0}`
  if (key === laid) return laid
  out.bits.set(own.bits)
  const from = Math.max(0, -i0)
  const to = Math.min(own.w, other.w - i0)
  for (let j = Math.max(0, -j0); j < Math.min(own.d, other.d - j0); j++) {
    const row = j * own.w
    const theirs = (j + j0) * other.w + i0
    for (let i = from; i < to; i++) out.bits[row + i] |= other.bits[theirs + i]
  }
  return key
}

// Whether something solid is at a point.
export function solidAt(s: Sight, x: number, y: number, z: number) {
  if (y < FLOOR) return false
  const k = Math.floor(y / SLICE)
  if (k >= SLICES) return false
  const i = Math.floor((x - s.x0) / CELL)
  const j = Math.floor((z - s.z0) / CELL)
  if (i < 0 || j < 0 || i >= s.w || j >= s.d) return false
  return (s.bits[j * s.w + i] & (1 << k)) !== 0
}

// Whether the way from one point to another is clear. It stops `short` of the far end, and passes whatever is within
// arm's reach of `about`, the one looked at: a dealer stands with his back in his shelves, and someone leans on a post.
export function clearLine(s: Sight, from: Point3, to: Point3, short = 0.35, about?: { x: number; z: number }) {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const dz = to[2] - from[2]
  const len = Math.hypot(dx, dy, dz)
  const n = Math.ceil((len - short) / (CELL * 0.5))
  // solidAt written out, and the cell looked up before anything else: a view of a whole cast asks this of millions of
  // points, and nearly all of them are in empty air.
  const { x0, z0, w, d, bits } = s
  for (let i = 0; i <= n; i++) {
    const t = (i * CELL * 0.5) / len
    const y = from[1] + dy * t
    if (y < FLOOR || y >= TOP) continue
    const x = from[0] + dx * t
    const z = from[2] + dz * t
    const column = Math.floor((x - x0) / CELL)
    const row = Math.floor((z - z0) / CELL)
    if (column < 0 || row < 0 || column >= w || row >= d) continue
    if ((bits[row * w + column] & (1 << Math.floor(y / SLICE))) === 0) continue
    if (about && Math.hypot(x - about.x, z - about.z) < REACH) continue
    return false
  }
  return true
}
const REACH = 0.5

// Whether a camera stands clear: not in anything solid, nor so near that the lens cuts into it. What merely stands
// close and fills the picture is counted as cover, by what it hides.
export function roomAt(s: Sight, x: number, y: number, z: number, r = 0.25) {
  for (const [dx, dz] of AROUND) if (solidAt(s, x + dx * r, y, z + dz * r)) return false
  return true
}
const AROUND = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [0.7, 0.7],
  [-0.7, 0.7],
  [0.7, -0.7],
  [-0.7, -0.7],
  [0.5, 0],
  [-0.5, 0],
  [0, 0.5],
  [0, -0.5],
]

// The points of a figure a view should show, as the camera sees them: head, chest and both shoulders. Someone behind a
// table or knee deep in ferns is in plain view. Someone lying down is a low shape as long as they are tall.
export function figurePoints(c: Seen, from: Point3): Point3[] {
  const y = c.y ?? 0
  const dx = c.x - from[0]
  const dz = c.z - from[2]
  const len = Math.hypot(dx, dz) || 1
  const rx = -dz / len
  const rz = dx / len
  if (c.points && !c.down) return [...c.points]
  if (c.down) {
    const half = c.height * 0.4
    return [
      [c.x, y + FLOOR + 0.1, c.z],
      [c.x + rx * half, y + FLOOR + 0.1, c.z + rz * half],
      [c.x - rx * half, y + FLOOR + 0.1, c.z - rz * half],
    ]
  }
  const half = c.height * 0.17
  const at = (side: number, up: number): Point3 => [c.x + rx * half * side, y + Math.max(FLOOR + 0.05, c.height * up), c.z + rz * half * side]
  return [at(0, 0.92), at(0, 0.7), at(1, 0.72), at(-1, 0.72)]
}

// What a view costs its figures. `hidden` is the share of them behind something solid, and `out` the share outside the
// picture, each with the worst-off figure counted beside the average, so one of two wholly lost is not half a fault.
// `cover` is the share of the middle of the picture filled by something nearer than they are, such as a trunk beside
// the lens.
export function viewCost(s: Sight, lens: Lens, figures: readonly Seen[]) {
  const [px, py, pz] = lens.position
  let fx = lens.target[0] - px
  let fy = lens.target[1] - py
  let fz = lens.target[2] - pz
  const fl = Math.hypot(fx, fy, fz) || 1
  fx /= fl
  fy /= fl
  fz /= fl
  // Right and up of a level camera.
  let rx = -fz
  let rz = fx
  const rl = Math.hypot(rx, rz) || 1
  rx /= rl
  rz /= rl
  const ux = -rz * fy
  const uy = rz * fx - rx * fz
  const uz = rx * fy
  const tanY = Math.tan((lens.fov * Math.PI) / 360)
  const tanX = tanY * lens.aspect
  const hid = { worst: 0, sum: 0 }
  const off = { worst: 0, sum: 0 }
  let far = 0
  for (const c of figures) {
    const points = figurePoints(c, lens.position)
    let lost = 0
    let outside = 0
    for (const p of points) {
      const vx = p[0] - px
      const vy = p[1] - py
      const vz = p[2] - pz
      const depth = vx * fx + vy * fy + vz * fz
      if (depth < 0.3 || Math.abs((vx * rx + vz * rz) / (depth * tanX)) > 0.94 || Math.abs((vx * ux + vy * uy + vz * uz) / (depth * tanY)) > 0.94) outside++
      if (!clearLine(s, lens.position, p, 0.35, c)) lost++
    }
    hid.worst = Math.max(hid.worst, lost / points.length)
    hid.sum += lost / points.length
    off.worst = Math.max(off.worst, outside / points.length)
    off.sum += outside / points.length
    far = Math.max(far, Math.hypot(c.x - px, c.z - pz))
  }
  const n = Math.max(1, figures.length)
  // Lines through the middle of the picture, as far as the farthest figure.
  let filled = 0
  let lines = 0
  const reach = figures.length ? far : fl
  for (const a of [-0.7, -0.45, -0.2, 0, 0.2, 0.45, 0.7])
    for (const b of [-0.5, -0.2, 0.1, 0.4]) {
      lines++
      const dx = fx + rx * a * tanX + ux * b * tanY
      const dy = fy + uy * b * tanY
      const dz = fz + rz * a * tanX + uz * b * tanY
      const k = reach / Math.max(Math.hypot(dx, dz), 1e-6)
      if (!clearLine(s, lens.position, [px + dx * k, py + dy * k, pz + dz * k], 0)) filled++
    }
  return { hidden: (hid.worst + hid.sum / n) / 2, out: (off.worst + off.sum / n) / 2, cover: filled / lines }
}
