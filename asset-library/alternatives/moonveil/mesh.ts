import { taperedSweepGeometry, TAU, V, type Vec3 } from "@d20/stage/kit/geometry"
import * as THREE from "three"

export type Point = [number, number, number, number]
export type Tint = [number, number, number]
export const white: Tint = [1, 1, 1]

// One indexed draw per surface, in world space. The last channel holds wind weight on plants.
export class Surface {
  private pos: number[] = []
  private tex: number[] = []
  private color: number[] = []
  private index: number[] = []
  point(x: number, y: number, z: number, u: number, v: number, [r, g, b]: Tint = white, w = 0) {
    const i = this.pos.length / 3
    this.pos.push(x, y, z)
    this.tex.push(u, v)
    this.color.push(r, g, b, w)
    return i
  }
  triangle(a: number, b: number, c: number) {
    this.index.push(a, b, c)
  }
  quad(a: number, b: number, c: number, d: number) {
    this.index.push(a, b, c, b, d, c)
  }
  append(g: THREE.BufferGeometry, tint: Tint = white) {
    const base = this.pos.length / 3
    const p = g.attributes.position,
      uv = g.attributes.uv
    for (let i = 0; i < p.count; i++) this.point(p.getX(i), p.getY(i), p.getZ(i), uv.getX(i), uv.getY(i), tint)
    if (g.index) for (const i of g.index.array) this.index.push(i + base)
    else for (let i = 0; i < p.count; i++) this.index.push(i + base)
    g.dispose()
  }
  // V follows arc length. Corrugate the rings along the grain, slowly twisting the buttresses.
  limb(path: Point[], sides: number, steps: number, tint: Tint = white, flute = 0, options?: { broken?: boolean; centres?: Vec3[] }) {
    const g = taperedSweepGeometry(
      path.map(([x, y, z, r]) => ({ at: [x, y, z], r })),
      { radialSegments: sides, curveSteps: steps, caps: false }
    )
    const p = g.attributes.position,
      uv = g.attributes.uv
    const repeats = Math.max(1, Math.round(path[0][3] * 2.7))
    const centre = V(),
      v = V()
    for (let a = 0; a < p.count; a += sides + 1) {
      centre.setScalar(0)
      for (let j = 0; j < sides; j++) centre.add(v.fromBufferAttribute(p, a + j))
      centre.divideScalar(sides)
      options?.centres?.push([centre.x, centre.y, centre.z])
      const t = uv.getY(a)
      for (let j = 0; j <= sides; j++) {
        const i = a + j,
          u = uv.getX(i),
          angle = u * TAU + 0.24 * t + 0.4 * Math.sin(t * 0.65)
        const warp = Math.sin(5 * angle) + 0.5 * Math.cos(7 * angle + t) + 0.35 * Math.sin(12 * angle)
        v.fromBufferAttribute(p, i)
          .sub(centre)
          .multiplyScalar(1 + flute * warp)
          .add(centre)
        p.setXYZ(i, v.x, v.y, v.z)
        uv.setXY(i, u * repeats + 0.024 * Math.sin(t * 3 + u * TAU), t / Math.min(3, 1.3 + path[0][3]))
      }
      // Close the end grain over the actual fluted ring, so the split log
      // has neither a hollow centre nor a smooth circular seam.
      if (options?.broken && (a === 0 || a + sides + 1 === p.count)) {
        const middle = this.point(centre.x, centre.y, centre.z, 0, 0, tint, 1)
        for (let j = 0; j <= sides; j++) {
          v.fromBufferAttribute(p, a + j)
          const angle = (TAU * j) / sides
          const i = this.point(v.x, v.y, v.z, Math.cos(angle), Math.sin(angle), tint, 1)
          if (j) this.triangle(middle, i - 1, i)
        }
      }
    }
    this.append(g, tint)
  }
  // Three sections curve each spray back from the tips. The attachment end stays still.
  spray(kind: number, [x, y, z]: Vec3, width: number, height: number, yaw: number, tilt: number, light: number) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const u0 = (kind % 2) * 0.5,
      v0 = kind < 2 ? 0.5 : 0
    for (let j = 0; j <= 3; j++) {
      const a = j / 3 - 0.5
      for (let k = 0; k <= 1; k++) {
        const wind = kind === 1 ? 1 - k : k
        const d = tilt * wind + width * a * a * 0.56
        const g = light * (kind === 2 ? 0.8 + 0.2 * k : 0.5 + wind * 0.5)
        const i = this.point(
          x + c * a * width - s * d,
          y + height * k,
          z + s * a * width + c * d,
          u0 + 0.007 + (a + 0.5) * 0.486,
          v0 + 0.009 + 0.48 * k,
          [g, g, g],
          wind * Math.min(1, Math.abs(height))
        )
        if (j > 0 && k === 1) this.quad(i - 3, i - 1, i - 2, i)
      }
    }
  }
  finish() {
    const g = new THREE.BufferGeometry()
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.tex, 2))
    g.setAttribute("tint", new THREE.Float32BufferAttribute(this.color, 4))
    g.setIndex(this.index)
    g.computeVertexNormals()
    return g
  }
}
