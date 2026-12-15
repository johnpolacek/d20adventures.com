import * as THREE from "three"
import type { Vec3 } from "./geometry"

// A skin drawn from a field of distances: the surface where the field crosses zero, negative inside, as triangles.
// Surface nets: one point in each grid cell the surface passes through and a quad across each grid edge it cuts.
// Each point is then slid onto the surface itself and takes the field's own slope as its normal, so the skin is as
// smooth as the field however coarse the grid, and shapes that meet in the field meet in the skin with no seam.

export type Field = (x: number, y: number, z: number) => number
export interface Surface {
  positions: Float32Array
  normals: Float32Array
  index: Uint32Array
}

// The corners each of a cell's twelve edges joins, as bits: x, then y, then z.
const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7]

// `mirror` says the field is the same either side of x = 0, so only one side of it is read.
export function surfaceOf(field: Field, min: Vec3, max: Vec3, cell: number, mirror = false): Surface {
  let nx = Math.ceil((max[0] - min[0]) / cell) + 1
  const ny = Math.ceil((max[1] - min[1]) / cell) + 1
  const nz = Math.ceil((max[2] - min[2]) / cell) + 1
  // A mirrored grid keeps a sheet of nodes on x = 0.
  if (mirror && nx % 2 === 0) nx++
  const x0 = mirror ? (-(nx - 1) / 2) * cell : min[0]
  const [, y0, z0] = min
  // The field is read a block of nodes at a time. A block whose middle is well clear of the surface, by more than
  // the block's own reach, lies wholly on one side of it and takes its middle's reading; only the rest is read node
  // by node. A field is a distance or a floor on one, so a reading cannot fall faster than the distance moved.
  const values = new Float32Array(nx * ny * nz)
  const BLOCK = 4
  const clear = BLOCK * cell * 1.5
  const half = (BLOCK - 1) / 2
  for (let k = 0; k < nz; k += BLOCK)
    for (let j = 0; j < ny; j += BLOCK)
      for (let i = mirror ? (nx - 1) / 2 : 0; i < nx; i += BLOCK) {
        const middle = field(x0 + (i + half) * cell, y0 + (j + half) * cell, z0 + (k + half) * cell)
        for (let c = k; c < Math.min(nz, k + BLOCK); c++)
          for (let b = j; b < Math.min(ny, j + BLOCK); b++)
            for (let a = i; a < Math.min(nx, i + BLOCK); a++) {
              const v = Math.abs(middle) > clear ? middle : field(x0 + a * cell, y0 + b * cell, z0 + c * cell)
              values[a + nx * (b + ny * c)] = v
              if (mirror) values[nx - 1 - a + nx * (b + ny * c)] = v
            }
      }

  // A point for each cell the surface crosses, at the middle of where it cuts the cell's edges.
  const cx = nx - 1
  const cy = ny - 1
  const cells = new Int32Array(cx * cy * (nz - 1)).fill(-1)
  const points: number[] = []
  const corner = new Float32Array(8)
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < cy; j++)
      for (let i = 0; i < cx; i++) {
        let inside = 0
        for (let c = 0; c < 8; c++) {
          const v = values[i + (c & 1) + nx * (j + ((c >> 1) & 1) + ny * (k + (c >> 2)))]
          corner[c] = v
          if (v < 0) inside++
        }
        if (inside === 0 || inside === 8) continue
        let x = 0
        let y = 0
        let z = 0
        let cuts = 0
        for (let e = 0; e < 24; e += 2) {
          const a = EDGES[e]
          const b = EDGES[e + 1]
          if (corner[a] < 0 === corner[b] < 0) continue
          const t = corner[a] / (corner[a] - corner[b])
          x += (a & 1) + t * ((b & 1) - (a & 1))
          y += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1))
          z += (a >> 2) + t * ((b >> 2) - (a >> 2))
          cuts++
        }
        cells[i + cx * (j + cy * k)] = points.length / 3
        points.push(x0 + (i + x / cuts) * cell, y0 + (j + y / cuts) * cell, z0 + (k + z / cuts) * cell)
      }

  // A quad across each grid edge the surface cuts, through the four cells round that edge, wound to face outward.
  const quads: number[] = []
  const quad = (a: number, b: number, c: number, d: number, out: boolean) => {
    if (out) quads.push(a, b, c, d)
    else quads.push(d, c, b, a)
  }
  const at = (i: number, j: number, k: number) => cells[i + cx * (j + cy * k)]
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const v = values[i + nx * (j + ny * k)] < 0
        if (i < nx - 1 && j > 0 && k > 0 && j < ny - 1 && k < nz - 1 && v !== values[i + 1 + nx * (j + ny * k)] < 0)
          quad(at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k), v)
        if (j < ny - 1 && i > 0 && k > 0 && i < nx - 1 && k < nz - 1 && v !== values[i + nx * (j + 1 + ny * k)] < 0)
          quad(at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1), v)
        if (k < nz - 1 && i > 0 && j > 0 && i < nx - 1 && j < ny - 1 && v !== values[i + nx * (j + ny * (k + 1))] < 0)
          quad(at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k), v)
      }

  // Each point slides down the field's slope onto the surface, staying within its own cell's reach so the quads keep
  // their shape, and takes the slope there as its normal.
  const count = points.length / 3
  const positions = new Float32Array(points)
  const normals = new Float32Array(count * 3)
  const e = cell * 0.25
  const reach = cell * 0.9
  for (let p = 0; p < count; p++) {
    const sx = positions[p * 3]
    const sy = positions[p * 3 + 1]
    const sz = positions[p * 3 + 2]
    let x = sx
    let y = sy
    let z = sz
    let gx = 0
    let gy = 0
    let gz = 0
    // Two steps down the slope, read one-sidedly, land a point on the surface; the slope it keeps is read both ways.
    for (let pass = 0; pass < 3; pass++) {
      const last = pass === 2
      const here = last ? 0 : field(x, y, z)
      gx = last ? (field(x + e, y, z) - field(x - e, y, z)) / (2 * e) : (field(x + e, y, z) - here) / e
      gy = last ? (field(x, y + e, z) - field(x, y - e, z)) / (2 * e) : (field(x, y + e, z) - here) / e
      gz = last ? (field(x, y, z + e) - field(x, y, z - e)) / (2 * e) : (field(x, y, z + e) - here) / e
      // A mirrored field has no slope across its own middle.
      if (mirror && Math.abs(x) < 1e-9) gx = 0
      const g2 = gx * gx + gy * gy + gz * gz
      if (last || g2 < 1e-12) break
      const step = here / g2
      x -= step * gx
      y -= step * gy
      z -= step * gz
      const far = Math.hypot(x - sx, y - sy, z - sz)
      if (far > reach) {
        x = sx + ((x - sx) * reach) / far
        y = sy + ((y - sy) * reach) / far
        z = sz + ((z - sz) * reach) / far
      }
    }
    const g = Math.hypot(gx, gy, gz) || 1
    positions.set([x, y, z], p * 3)
    normals.set([gx / g, gy / g, gz / g], p * 3)
  }

  // Where a ridge is thinner than the grid, the two cells either side of a grid face slide their points onto the same
  // spot, and the quads between them close to nothing. Those points become one point, and such a quad a triangle.
  const one = Int32Array.from({ length: count }, (_, i) => i)
  const find = (i: number) => {
    while (one[i] !== i) i = one[i] = one[one[i]]
    return i
  }
  const span = (a: number, b: number) =>
    Math.hypot(positions[a * 3] - positions[b * 3], positions[a * 3 + 1] - positions[b * 3 + 1], positions[a * 3 + 2] - positions[b * 3 + 2])
  for (let q = 0; q < quads.length; q += 4)
    for (let e = 0; e < 4; e++) {
      const a = quads[q + e]
      const b = quads[q + ((e + 1) % 4)]
      if (span(a, b) < cell * 0.02) one[find(a)] = find(b)
    }
  // Each quad splits along its shorter diagonal.
  const triangles: number[] = []
  for (let q = 0; q < quads.length; q += 4) {
    const ring: number[] = []
    for (let e = 0; e < 4; e++) {
      const v = find(quads[q + e])
      if (!ring.includes(v)) ring.push(v)
    }
    const [a, b, c, d] = ring
    if (ring.length === 3) triangles.push(a, b, c)
    else if (ring.length === 4 && span(a, c) <= span(b, d)) triangles.push(a, b, c, a, c, d)
    else if (ring.length === 4) triangles.push(a, b, d, b, c, d)
  }
  // Only the points a triangle uses are kept.
  const slot = new Int32Array(count).fill(-1)
  let kept = 0
  const index = Uint32Array.from(triangles, (v) => (slot[v] < 0 ? (slot[v] = kept++) : slot[v]))
  const out: Surface = { positions: new Float32Array(kept * 3), normals: new Float32Array(kept * 3), index }
  for (let v = 0; v < count; v++) {
    if (slot[v] < 0) continue
    out.positions.set(positions.subarray(v * 3, v * 3 + 3), slot[v] * 3)
    out.normals.set(normals.subarray(v * 3, v * 3 + 3), slot[v] * 3)
  }
  return out
}

/** Build a Three.js BufferGeometry directly from an SDF field with computed bounding box and sphere. */
export function surfaceGeometry(field: Field, min: Vec3, max: Vec3, cell: number, mirror = false): THREE.BufferGeometry {
  const s = surfaceOf(field, min, max, cell, mirror)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.BufferAttribute(s.positions, 3))
  geo.setAttribute("normal", new THREE.BufferAttribute(s.normals, 3))
  geo.setIndex(new THREE.BufferAttribute(s.index, 1))
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
  return geo
}
