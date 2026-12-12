import * as T from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { Frame, G, M4, TAU, taperedSweep, type Vec3 } from "../../kit/geometry"
import type { BuildCtx } from "../types"

// A work plane facing the room. Everything here goes through the stage's material batches.
export class Joinery extends Frame {
  constructor(
    readonly ctx: BuildCtx,
    m = M4()
  ) {
    super(ctx.b, m)
  }
  get M() {
    return this.ctx.M
  }
  get rand() {
    return this.ctx.rand
  }
  local(x: number, y: number, z: number, yaw = 0, rx = 0, rz = 0) {
    return new Joinery(this.ctx, this.at(M4(x, y, z, yaw, 1, 1, 1, rx, rz)))
  }
  // Studs, holly berries and wax drips project to a few pixels, even in close-up.
  override sphere(mat: T.Material, x: number, y: number, z: number, sx: number, sy = sx, sz = sx, seg = 12) {
    const small = Math.min(sx, sy, sz)
    return super.sphere(mat, x, y, z, sx, sy, sz, Math.min(seg, small < 0.021 ? 5 : small < 0.04 ? 7 : seg))
  }
  // Small local glows replace a full-screen bloom pass. The set owns this
  // material. Its light falls off radially from each flame or lantern.
  halo(x: number, y: number, z: number, size: number) {
    const mat = this.M.aureole
    if (mat instanceof T.MeshBasicMaterial) {
      mat.map = null
      mat.vertexColors = true
    }
    const disk = G("inn-halo", () => {
      const g = new T.PlaneGeometry(1, 1, 8, 8)
      const p = g.attributes.position
      const data = new Float32Array(p.count * 3)
      for (let i = 0; i < p.count; i++) {
        const t = Math.max(0, 1 - 2 * Math.hypot(p.getX(i), p.getY(i)))
        data.fill(t * t * t, 3 * i, 3 * i + 3)
      }
      return g.setAttribute("color", new T.BufferAttribute(data, 3))
    })
    for (const a of [0, Math.PI / 2]) this.geo(mat, disk, M4(x, y, z, a, size, size, 1), { uv: "keep" })
  }
  block(mat: T.Material, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.012, roll = 0) {
    const g = G(`inn:${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 1, r))
    this.geo(mat, g, M4(x, y, z, 0, 1, 1, 1, 0, roll))
  }
  ring(mat: T.Material, x: number, y: number, z: number, r: number, tube: number, rx = 0) {
    this.geo(
      mat,
      G("inn-ring-" + r + "-" + tube, () => new T.TorusGeometry(r, tube, 5, r > 0.25 ? 36 : r < 0.08 ? 12 : 16)),
      M4(x, y, z, 0, 1, 1, 1, rx),
      { uv: "keep" }
    )
  }
  line(mat: T.Material, a: Vec3, b: Vec3, r: number) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b),
      fwd = end.clone().sub(start)
    const m = new T.Matrix4().compose(
      start.lerp(end, 0.5),
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), fwd.clone().normalize()),
      new T.Vector3(r, fwd.length(), r)
    )
    this.geo(
      mat,
      G("inn-rod", () => new T.CylinderGeometry(1, 1, 1, 6)),
      m
    )
  }
  sweep(mat: T.Material, path: Vec3[], r: number, tip = r, steps = 10) {
    taperedSweep(
      this.b,
      mat,
      path.map((at, i) => ({ at, r: r + ((tip - r) * i) / (path.length - 1) })),
      { curveSteps: steps, radialSegments: 5 },
      this.m
    )
  }
  sheet(mat: T.Material, x: number, y: number, z: number, w: number, h: number, ry = 0, rx = 0) {
    this.geo(
      mat,
      G("inn-sheet", () => new T.PlaneGeometry()),
      M4(x, y, z, ry, w, h, 1, rx),
      { uv: "keep" }
    )
  }
  // Two plaited strands alternating over and under. The middle stud pins each crossing.
  braid(x: number, y: number, z: number, w: number, h: number, count: number) {
    for (const s of [-1, 1])
      for (const offset of [-0.082, 0.082]) {
        const pts: Vec3[] = []
        for (let i = 0; i <= count * 12; i++) {
          const a = (i * TAU) / 12
          pts.push([
            x + w * (i / (count * 12) - 0.5),
            y + h * (s * 0.328 * Math.sin(a) + offset * Math.cos(a * 2.0 + 0.224) + offset * 0.68),
            z + s * h * 0.108 * Math.cos(a),
          ])
        }
        this.sweep(this.M.honey, pts, h * 0.051, h * 0.051, count * (h > 0.16 ? 18 : 12))
      }
    for (let i = 0; i < count * 2; i++) this.sphere(this.M.brass, x + w * ((i + 0.5) / (count * 2) - 0.5), y, z, h * 0.116, h * 0.116, h * 0.09, 7)
  }
  candle(x: number, y: number, z: number, h = 0.18, r = 0.038) {
    const { M, rand } = this
    this.lathe(
      M.wax,
      x,
      y,
      z,
      [
        [0, 0],
        [r * 1.25, 0],
        [r * 1.14, 0.01],
        [r, 0.02],
        [r, h - 0.01],
        [r * 0.87, h],
        [r * 0.54, h - 0.012],
        [0, h - 0.014],
      ],
      13
    )
    for (let i = 0; i < 4; i++) {
      const a = i * 1.59 + rand(-0.25, 0.25),
        drop = rand(0.011, h * 0.38)
      this.sphere(M.wax, x + r * Math.sin(a), y + h - drop - 0.005, z + r * Math.cos(a), r * 0.16, drop, r * 0.16, 7)
    }
    this.line(M.soot, [x, y + h - 0.01, z], [x + 0.003, y + h + 0.017, z], 0.003)
    this.sweep(
      M.flame,
      [
        [x, y + h + 0.006, z],
        [x - 0.003, y + h + 0.025, z],
        [x + 0.006, y + h + 0.06, z],
      ],
      0.014,
      0,
      6
    )
    this.halo(x, y + h + 0.033, z, 0.348)
    this.sheet(M.fire, x, y + h + 0.036, z + 0.011, 0.049, 0.119)
  }
  lamp(x: number, y: number, z: number) {
    const { M } = this
    this.lathe(
      M.iron,
      x,
      y,
      z,
      [
        [0, -0.212],
        [0.048, -0.185],
        [0.074, -0.158],
        [0.131, -0.148],
        [0.105, -0.11],
        [0.09, -0.103],
      ],
      8
    )
    this.lathe(
      M.iron,
      x,
      y,
      z,
      [
        [0.13, 0.109],
        [0.132, 0.127],
        [0.065, 0.18],
        [0.048, 0.212],
        [0, 0.212],
      ],
      8
    )
    this.cyl(M.amber, x, y - 0.12, z, 0.091, 0.107, 0.24, 8)
    for (let j = 0; j < 8; j++) {
      const a = (j * TAU) / 8,
        s = Math.sin(a),
        c = Math.cos(a)
      this.line(M.iron, [x + s * 0.095, y - 0.134, z + c * 0.095], [x + s * 0.115, y + 0.13, z + c * 0.115], 0.009)
      this.sphere(M.brass, x + s * 0.122, y + 0.123, z + c * 0.122, 0.01)
    }
    for (const h of [-0.135, -0.088, 0.083, 0.123]) this.ring(M.brass, x, y + h, z, 0.108 + h * 0.053, 0.008, Math.PI / 2)
    this.ring(M.iron, x, y + 0.249, z, 0.053, 0.01)
    this.halo(x, y, z, 1.273)
  }
  ivy(x: number, y: number, z: number, dx: number, dy: number, n: number) {
    const { rand, M } = this
    let last: Vec3 = [x, y, z]
    for (let i = 0; i < n; i++) {
      const u = i / n
      const pt: Vec3 = [x + u * dx + 0.024 * Math.sin(i * 0.97), y + dy * u - 0.033 * Math.sin(i * 0.43), z + rand(-0.02, 0.02)]
      this.line(M.moss, last, pt, 0.004)
      last = pt
      const a = (i % 2 ? 1 : -1) * rand(0.44, 1.77)
      const size = rand(0.68, 1.18) * (1 - 0.35 * u)
      const f = this.local(...pt, rand(-0.6, 0.6), rand(-0.8, 0.05), a)
      const g = G("inn-ivy", () => {
        const geo = new T.BufferGeometry()
        geo.setAttribute(
          "position",
          new T.Float32BufferAttribute(
            [
              0, -0.05, 0.024, -0.034, 0.008, 0, -0.03, -0.041, 0, -0.063, -0.049, 0, -0.032, -0.066, 0, 0, -0.128, 0, 0.032, -0.066, 0, 0.063, -0.049, 0, 0.03,
              -0.041, 0, 0.034, 0.008, 0, 0, 0, 0,
            ],
            3
          )
        )
        geo.setIndex(Array.from({ length: 10 }, (_, i) => [0, i + 1, ((i + 1) % 10) + 1]).flat())
        geo.computeVertexNormals()
        return geo
      })
      f.geo(i % 3 ? M.moss : M.leaf, g, M4(0, 0, 0, 0, size, size, size))
      if (i % 4 === 1) for (let j = 0; j < 4; j++) f.sphere(M.berry, rand(-0.03, 0.03), rand(-0.035, 0.01), 0.039, rand(0.011, 0.018), 0.016, 0.014, 7)
    }
  }
  banner(x: number, top: number, z: number, w: number, h: number, panel: number) {
    const { M } = this
    const rod = top + 0.029
    this.line(M.iron, [x - w * 0.64, rod, z], [x + w * 0.64, rod, z], 0.019)
    for (const s of [-1, 1]) {
      this.sphere(M.brass, x + s * w * 0.64, rod, z, 0.041)
      this.line(M.iron, [x + s * w * 0.55, rod, z], [x + s * w * 0.55, rod, z - 0.17], 0.014)
    }
    const g = new T.PlaneGeometry(w, h, 28, 16),
      p = g.attributes.position,
      uv = g.attributes.uv
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i)
      p.setZ(i, (0.017 + 0.021 * v) * Math.sin(u * 24 + Math.cos(v * 5)) + 0.017 * Math.sin(v * 4 + u * 8))
      p.setY(i, p.getY(i) - Math.sin(u * Math.PI) * (0.036 + 0.112 * (1 - v) ** 3))
      uv.setX(i, (panel + 0.018 + 0.964 * u) / 3)
    }
    g.computeVertexNormals()
    this.geo(M.tapestry, g, M4(x, top - h / 2, z), { uv: "keep" })
    g.dispose()
    for (let i = 0; i <= 4; i++) this.box(M.honey, x + w * (i - 2) * 0.222, top - 0.006, z, 0.039, 0.105, 0.027)
    for (let i = 0; i <= 22; i++) {
      const u = i / 22
      this.cyl(M.honey, x + w * (u - 0.5), top - h - 0.073 - 0.15 * Math.sin(u * Math.PI), z, 0.008, 0.006, 0.085, 5)
    }
  }
}
