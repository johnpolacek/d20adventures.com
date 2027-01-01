// Where a set's water is too deep to stand in, for how the cast is drawn there: swimming, or keeping afloat. The floor
// plans find it by the same rule (scripts/stage-water.ts), so the rules and the picture agree: a deck, a gangway or a
// pier over the water is dry, whatever it is made of, and so is a ford.

import type * as THREE from "three"
import type { MaterialSpec } from "./spec/set"
import type { Floor } from "./surface"

// What is drawn over the ground and not stood on.
const NOT_FLOOR = new Set<MaterialSpec["type"]>(["water", "foliage", "mist", "glow", "fire", "orb", "glass", "card"])
// A cell of what covers the water, how far from the middle of the set it is looked for, and how far over the ground a
// surface is still stood on and not a roof, in metres.
const CELL = 0.25
const REACH = 80
const STANDS_BELOW = 2.5
// Water over a bed as near as this is waded.
const DEPTH = 1
const SIDE = (REACH * 2) / CELL

type Tri = readonly [number, number, number, number, number, number, number, number, number]
// Each cell whose middle a triangle that faces up is over, with how high it is there.
function cover([ax, ay, az, bx, by, bz, cx, cy, cz]: Tri, visit: (cell: number, y: number) => void) {
  const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
  if (area > -1e-9) return
  const first = (v: number) => Math.min(SIDE, Math.max(0, Math.ceil((v + REACH) / CELL - 0.5)))
  const [i0, i1, j0, j1] = [first(Math.min(ax, bx, cx)), first(Math.max(ax, bx, cx)), first(Math.min(az, bz, cz)), first(Math.max(az, bz, cz))]
  for (let j = j0; j < j1; j++)
    for (let i = i0; i < i1; i++) {
      const [x, z] = [(i + 0.5) * CELL - REACH, (j + 0.5) * CELL - REACH]
      const u = ((bx - x) * (cz - z) - (cx - x) * (bz - z)) / area
      const v = ((cx - x) * (az - z) - (ax - x) * (cz - z)) / area
      if (u >= 0 && v >= 0 && u + v <= 1) visit(j * SIDE + i, u * ay + v * by + (1 - u - v) * cy)
    }
}
function* triangles(mesh: THREE.Mesh): Generator<Tri> {
  const p = mesh.geometry.attributes.position.array
  const index = mesh.geometry.index?.array
  const n = index ? index.length : p.length / 3
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = index ? [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3] : [i * 3, i * 3 + 3, i * 3 + 6]
    yield [p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2]]
  }
}

/** Made as the set is built: the drawn triangles are let go of once they are on the GPU. */
export class Water {
  // The level in each cell of open water too deep to stand in, and NaN in every other.
  private levels?: Float32Array

  constructor(meshes: readonly THREE.Mesh[], materials: Record<string, MaterialSpec>) {
    const specOf = (m: THREE.Mesh) => materials[(m.material as THREE.Material).name]
    const pools = meshes.filter((m) => specOf(m)?.type === "water")
    if (!pools.length) return
    const levels = new Float32Array(SIDE * SIDE).fill(Number.NaN)
    let lowest = Infinity
    for (const mesh of pools)
      for (const t of triangles(mesh))
        cover(t, (cell, y) => {
          if (!(levels[cell] >= y)) levels[cell] = y
          lowest = Math.min(lowest, y - DEPTH)
        })
    const open = levels.slice()
    for (const mesh of meshes) {
      const spec = specOf(mesh)
      if (!spec || NOT_FLOOR.has(spec.type) || ("floor" in spec && spec.floor === false)) continue
      for (const t of triangles(mesh)) {
        if (Math.max(t[1], t[4], t[7]) < lowest || Math.min(t[1], t[4], t[7]) > STANDS_BELOW) continue
        cover(t, (cell, y) => {
          if (y <= STANDS_BELOW && y > levels[cell] - DEPTH) open[cell] = Number.NaN
        })
      }
    }
    this.levels = open
  }

  /**
   * The level of water too deep to stand in at a point, for someone whose feet would be at `y`, or nothing. With
   * `clear`, in metres, it is as open that far to every side, so one at the brink of a quay keeps their feet on it.
   */
  deep(x: number, z: number, y: number, floor: Floor, clear = 0): number | undefined {
    if (!this.levels) return undefined
    if (clear && [[clear, 0], [-clear, 0], [0, clear], [0, -clear]].some(([dx, dz]) => this.deep(x + dx, z + dz, y, floor) === undefined)) return undefined
    const [i, j] = [Math.floor((x + REACH) / CELL), Math.floor((z + REACH) / CELL)]
    if (i < 0 || j < 0 || i >= SIDE || j >= SIDE) return undefined
    const level = this.levels[j * SIDE + i]
    if (Number.isNaN(level)) return undefined
    const bed = level - DEPTH
    return floor.sample(x, z, bed, Math.max(y, level) + 0.3 - bed, 0) ? undefined : level
  }
}
