import * as THREE from "three"
import type { MaterialSpec } from "./spec/set"

// What a cast member has underfoot, for how their step sounds there: the forest floor, a dirt road, a gravel path,
// boards, stone, or something soft laid over the floor (a rug, straw).
export type Surface = NonNullable<Extract<MaterialSpec, { type: "image" }>["footstep"]>

const SOFT = /rug|carpet|straw|silk|cloth|hay|fur/i
const GRAVEL = /gravel|pebble|shingle/i
const BARE = /road|trail|path|track|dirt|earth|sand|mud/i

// The surface a material makes to walk on, by its kind and its name in the set. Null for one nobody walks on: mist, a
// glow, glass, water, the bark of a root.
export function surfaceOf(name: string, type: MaterialSpec["type"]): Surface | null {
  if (type === "cloth" || type === "burlap" || SOFT.test(name)) return "soft"
  if (GRAVEL.test(name)) return "gravel"
  if (type === "meadow") return BARE.test(name) ? "earth" : "leaves"
  if (type === "masonry" || type === "rock") return "stone"
  if (type === "wood" || type === "painted") return /bark/i.test(name) ? null : "wood"
  return null
}

type Tri = { ax: number; ay: number; az: number; bx: number; by: number; bz: number; cx: number; cy: number; cz: number; surface: Surface }
// A triangle that covers more cells than this is kept in one list of its own: a set's whole ground is two of them.
const WIDE = 64
// The side of the squares that list is sorted into as it is asked for, in metres. A street of flagstones has over a
// thousand, and every foot of the cast asks several times a frame.
const BLOCK = 8
// How far to each side of a point a foot reaches, in metres.
const SPAN = 0.06
const key = (ix: number, iz: number) => (ix + 4096) * 8192 + (iz + 4096)

/**
 * The set's floors, to ask what is under a point. A ray into the set's merged meshes takes 5 to 17 ms, a dropped frame
 * at every footfall, so the near-level triangles of what can be walked on are sorted once into metre cells.
 */
export class Floor {
  private cells = new Map<number, Tri[]>()
  private wide: Tri[] = []
  private blocks = new Map<number, Tri[]>()
  /** Another floor beside this one, as far from where it was built as `at` says: the bank past a boat adrift (bank.ts). */
  beside?: { floor: Floor; at: { x: number; y: number } }

  constructor(meshes: readonly THREE.Mesh[], materials: Record<string, MaterialSpec>) {
    for (const mesh of meshes) {
      const mat = mesh.material as THREE.Material
      const name = mat.name
      const spec = materials[name]
      const surface = spec?.type === "image" && spec.footstep ? spec.footstep : spec && surfaceOf(name, spec.type)
      if (!surface) continue
      const singleSided = mat.side === THREE.FrontSide
      const p = mesh.geometry.attributes.position
      const arr = p.array as ArrayLike<number>
      const index = mesh.geometry.index?.array
      const n = index ? index.length : p.count
      for (let i = 0; i < n; i += 3) {
        const a = (index ? index[i] : i) * 3
        const b = (index ? index[i + 1] : i + 1) * 3
        const c = (index ? index[i + 2] : i + 2) * 3
        const ax = arr[a], ay = arr[a + 1], az = arr[a + 2]
        const bx = arr[b], by = arr[b + 1], bz = arr[b + 2]
        const cx = arr[c], cy = arr[c + 1], cz = arr[c + 2]
        // Near level only: a wall or a trunk is not stood on. On single-sided meshes, downward faces are undersides.
        const ux = bx - ax, uy = by - ay, uz = bz - az
        const vx = cx - ax, vy = cy - ay, vz = cz - az
        const ny = uz * vx - ux * vz
        if (singleSided && ny <= 0) continue
        const nx = uy * vz - uz * vy
        const nz = ux * vy - uy * vx
        const lenSq = nx * nx + ny * ny + nz * nz
        if (lenSq < 1e-18 || ny * ny < 0.49 * lenSq) continue
        const t: Tri = { ax, ay, az, bx, by, bz, cx, cy, cz, surface }
        const x0 = Math.floor(ax < bx ? (ax < cx ? ax : cx) : bx < cx ? bx : cx)
        const x1 = Math.floor(ax > bx ? (ax > cx ? ax : cx) : bx > cx ? bx : cx)
        const z0 = Math.floor(az < bz ? (az < cz ? az : cz) : bz < cz ? bz : cz)
        const z1 = Math.floor(az > bz ? (az > cz ? az : cz) : bz > cz ? bz : cz)
        if ((x1 - x0 + 1) * (z1 - z0 + 1) > WIDE) {
          this.wide.push(t)
          continue
        }
        for (let ix = x0; ix <= x1; ix++)
          for (let iz = z0; iz <= z1; iz++) {
            const k = key(ix, iz)
            const cell = this.cells.get(k)
            if (cell) cell.push(t)
            else this.cells.set(k, [t])
          }
      }
    }
  }

  /** What is under a point whose feet are at `y`: the highest floor from just over the feet to a little below them. Bare earth where there is none. */
  at(x: number, z: number, y = 0): Surface {
    return this.sample(x, z, y, 0.35, 1.2)?.surface ?? "earth"
  }

  // Sample the path even when skipping animation. A jump straight to the
  // destination can miss a whole flight or choose the floor above a tunnel.
  follow(x: number, z: number, y: number, tx: number, tz: number) {
    const steps = Math.max(1, Math.ceil(Math.hypot(tx - x, tz - z) / 0.12))
    for (let i = 1; i <= steps; i++) {
      const hit = this.stand(x + (tx - x) * i / steps, z + (tz - z) * i / steps, y)
      if (hit) y = hit.y
    }
    return y
  }

  // What someone stands on at a point. A foot spans the gap between two boards, so where the floor on both sides of the
  // point is higher, they stand on the lower of the two. A stair has only one higher side, and is not raised.
  stand(x: number, z: number, y: number) {
    let best = this.sample(x, z, y)
    for (const [dx, dz] of [[SPAN, 0], [0, SPAN]]) {
      const a = this.sample(x + dx, z + dz, y)
      const b = a && this.sample(x - dx, z - dz, y)
      if (!a || !b) continue
      const low = a.y < b.y ? a : b
      if (!best || low.y > best.y + 0.005) best = low
    }
    return best
  }

  // The wide triangles over the square a point is in, in the order they were built.
  private wideAt(x: number, z: number) {
    const ix = Math.floor(x / BLOCK)
    const iz = Math.floor(z / BLOCK)
    const k = key(ix, iz)
    let near = this.blocks.get(k)
    if (!near) {
      const x0 = ix * BLOCK
      const z0 = iz * BLOCK
      near = this.wide.filter(
        (t) =>
          Math.max(t.ax, t.bx, t.cx) >= x0 && Math.min(t.ax, t.bx, t.cx) <= x0 + BLOCK &&
          Math.max(t.az, t.bz, t.cz) >= z0 && Math.min(t.az, t.bz, t.cz) <= z0 + BLOCK
      )
      this.blocks.set(k, near)
    }
    return near
  }

  sample(x: number, z: number, y: number, up = 0.26, down = 0.26): { surface: Surface; y: number; normal: THREE.Vector3 } | null {
    let best: Tri | undefined
    let top = -Infinity
    const look = (list: readonly Tri[] | undefined) => {
      if (!list) return
      for (const t of list) {
        const d = (t.bz - t.cz) * (t.ax - t.cx) + (t.cx - t.bx) * (t.az - t.cz)
        if (Math.abs(d) < 1e-12) continue
        const u = ((t.bz - t.cz) * (x - t.cx) + (t.cx - t.bx) * (z - t.cz)) / d
        const v = ((t.cz - t.az) * (x - t.cx) + (t.ax - t.cx) * (z - t.cz)) / d
        if (u < 0 || v < 0 || u + v > 1) continue
        const h = u * t.ay + v * t.by + (1 - u - v) * t.cy
        if (h > y + up || h < y - down || h < top) continue
        top = h
        best = t
      }
    }
    look(this.cells.get(key(Math.floor(x), Math.floor(z))))
    look(this.wideAt(x, z))
    const past = this.beside
    const other = past?.floor.sample(x - past.at.x, z - past.at.y, y, up, down)
    if (other && other.y >= top) return other
    if (!best) return null
    const t: Tri = best
    const a = new THREE.Vector3(t.bx - t.ax, t.by - t.ay, t.bz - t.az)
    const normal = a.cross(new THREE.Vector3(t.cx - t.ax, t.cy - t.ay, t.cz - t.az)).normalize()
    if (normal.y < 0) normal.negate()
    return { surface: t.surface, y: top, normal }
  }
}
