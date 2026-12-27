import type * as THREE from "three"
import type { FlatBucket } from "./kit/geometry"
import type { GroundSpec, MaterialSpec } from "./spec/set"

// Where things meet the ground, measured from the triangles the set is built of. A map seen from above holds, for each
// spot of ground, how far the nearest thing stands (`near`) and how far the nearest wall does (`wall`): dirt banks
// against a wall, and a chair leg only darkens the board it stands on. It reads one level floor. A hillside has none.

// How far the map can tell distance, in metres.
export const GROUND_REACH = 1.6
// Things are cut this high over the ground, clear of the joints and rugs that lie on it.
const CUT = 0.12
// Taller or longer than this, a cut face is a wall and dirt gathers at it.
const WALL = { top: 1, run: 0.6 }
// Each soiled material is a shader more to build, so only the walls with the longest foot are, this many metres or over.
const FEET = { run: 4, most: 8 }
const LOOSE = new Set<MaterialSpec["type"]>(["grass", "foliage", "mist", "card", "glow", "fire", "decal", "water", "orb"])

export interface GroundEdges {
  box: [number, number, number, number]
  width: number
  height: number
  // Two bytes a cell, near and wall, 255 at GROUND_REACH or beyond.
  data: Uint8Array
  // The materials whose walls stand on the ground, to be soiled at the foot.
  feet: Set<string>
  /** Metres to the nearest thing and the nearest wall. */
  at(x: number, z: number): { near: number; wall: number }
}

export function groundEdges(
  entries: Iterable<[THREE.Material, FlatBucket]>,
  materials: Record<string, MaterialSpec>,
  ground: GroundSpec,
  maxSize = 2048
): GroundEdges | null {
  const [x0, z0, x1, z1] = ground.box
  const cell = Math.max(0.05, (x1 - x0) / maxSize, (z1 - z0) / maxSize)
  const width = Math.ceil((x1 - x0) / cell)
  const height = Math.ceil((z1 - z0) / cell)
  const near = new Float32Array(width * height).fill(Infinity)
  const wall = new Float32Array(width * height).fill(Infinity)
  const run = new Map<string, number>()
  const cut = ground.level + CUT
  const own = new Set(ground.materials)
  const hit = [0, 0, 0, 0]

  const mark = (ax: number, az: number, bx: number, bz: number, tall: boolean) => {
    const dx = bx - ax, dz = bz - az
    const len2 = dx * dx + dz * dz
    const c0 = Math.max(0, Math.floor((Math.min(ax, bx) - x0) / cell) - 1), c1 = Math.min(width - 1, Math.floor((Math.max(ax, bx) - x0) / cell) + 1)
    const r0 = Math.max(0, Math.floor((Math.min(az, bz) - z0) / cell) - 1), r1 = Math.min(height - 1, Math.floor((Math.max(az, bz) - z0) / cell) + 1)
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const px = x0 + (c + 0.5) * cell - ax, pz = z0 + (r + 0.5) * cell - az
        const t = len2 ? Math.min(1, Math.max(0, (px * dx + pz * dz) / len2)) : 0
        const d = Math.hypot(px - t * dx, pz - t * dz) / cell
        if (d > 1.5) continue
        const i = r * width + c
        if (d < near[i]) near[i] = d
        if (tall && d < wall[i]) wall[i] = d
      }
    }
  }

  for (const [material, bucket] of entries) {
    const spec = materials[material.name]
    if (!spec || LOOSE.has(spec.type) || own.has(material.name) || material.transparent) continue
    if (bucket.minY > cut || bucket.maxY < cut) continue
    for (const { pos: p, count } of bucket.chunks) {
      for (let o = 0; o < count * 3; o += 9) {
        const ya = p[o + 1] - cut, yb = p[o + 4] - cut, yc = p[o + 7] - cut
        if (ya > 0 === yb > 0 && yb > 0 === yc > 0) continue
        let n = 0
        for (let e = 0; e < 3; e++) {
          const i = o + e * 3, j = o + ((e + 1) % 3) * 3
          const yi = p[i + 1] - cut, yj = p[j + 1] - cut
          if (yi > 0 === yj > 0) continue
          const t = yi / (yi - yj)
          hit[n++] = p[i] + (p[j] - p[i]) * t
          hit[n++] = p[i + 2] + (p[j + 2] - p[i + 2]) * t
        }
        const [ax, az, bx, bz] = hit
        if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1 || Math.max(az, bz) < z0 || Math.min(az, bz) > z1) continue
        const length = Math.hypot(bx - ax, bz - az)
        const tall = Math.max(ya, yb, yc) + CUT >= WALL.top || length >= WALL.run
        run.set(material.name, (run.get(material.name) ?? 0) + (tall ? length : 0))
        mark(ax, az, bx, bz, tall)
      }
    }
  }
  if (!run.size) return null
  spread(near, width, height)
  spread(wall, width, height)
  const data = new Uint8Array(width * height * 2)
  const scale = (255 * cell) / GROUND_REACH
  for (let i = 0; i < near.length; i++) {
    data[i * 2] = Math.min(255, near[i] * scale)
    data[i * 2 + 1] = Math.min(255, wall[i] * scale)
  }
  return {
    box: ground.box,
    width,
    height,
    data,
    feet: new Set([...run].filter(([name, length]) => length >= FEET.run && !ground.clean.includes(name)).sort((a, b) => b[1] - a[1]).slice(0, FEET.most).map(([name]) => name)),
    at(x, z) {
      const c = Math.floor((x - x0) / cell), r = Math.floor((z - z0) / cell)
      if (c < 0 || r < 0 || c >= width || r >= height) return { near: GROUND_REACH, wall: GROUND_REACH }
      const i = 2 * (r * width + c)
      return { near: (data[i] / 255) * GROUND_REACH, wall: (data[i + 1] / 255) * GROUND_REACH }
    },
  }
}

// Each cell takes the least distance through its neighbours, once down the map and once back up. Up to 4% long on a
// slant, which nobody can see in dirt.
function spread(d: Float32Array, w: number, h: number) {
  const S = Math.SQRT2
  for (let r = 0; r < h; r++) {
    for (let c = 0, i = r * w; c < w; c++, i++) {
      let v = d[i]
      if (c > 0) v = Math.min(v, d[i - 1] + 1)
      if (r > 0) {
        v = Math.min(v, d[i - w] + 1)
        if (c > 0) v = Math.min(v, d[i - w - 1] + S)
        if (c < w - 1) v = Math.min(v, d[i - w + 1] + S)
      }
      d[i] = v
    }
  }
  for (let r = h - 1; r >= 0; r--) {
    for (let c = w - 1, i = r * w + c; c >= 0; c--, i--) {
      let v = d[i]
      if (c < w - 1) v = Math.min(v, d[i + 1] + 1)
      if (r < h - 1) {
        v = Math.min(v, d[i + w] + 1)
        if (c > 0) v = Math.min(v, d[i + w - 1] + S)
        if (c < w - 1) v = Math.min(v, d[i + w + 1] + S)
      }
      d[i] = v
    }
  }
}
