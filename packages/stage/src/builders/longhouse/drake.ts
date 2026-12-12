import * as T from "three"
import { MarchingCubes } from "three/examples/jsm/objects/MarchingCubes.js"
import { z } from "zod"
import { M4, taperedSweepGeometry, type Vec3 } from "../../kit/geometry"
import { defineBuilder, type BuildCtx } from "../types"

// One continuous bone surface, including the insides of the sockets. Local +Z points
// along the snout. The surface is extracted once, then batched like any other prop.
function cranium(material: T.Material) {
  const n = 96,
    span = 1.44,
    step = span / n
  const sculpt = new MarchingCubes(n, material, false, false, 84000)
  sculpt.isolation = 0
  const field = sculpt.field
  field.fill(-1)
  // Union or cut an angled ellipsoid. Only touch the stamp's neighbourhood.
  function stamp(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, pitch = 0, roll = 0, blend = 0.035, cut = false) {
    const sp = Math.sin(pitch),
      cp = Math.cos(pitch),
      sr = Math.sin(roll),
      cr = Math.cos(roll)
    const narrow = Math.min(rx, ry, rz)
    const bound = (r: number) => Math.ceil((r * (1 + 0.065 / narrow)) / step)
    const dx = bound(Math.abs(cr) * rx + Math.abs(sr) * ry)
    const dy = bound(Math.abs(cp) * (Math.abs(sr) * rx + Math.abs(cr) * ry) + Math.abs(sp) * rz)
    const dz = bound(Math.abs(sp) * (Math.abs(sr) * rx + Math.abs(cr) * ry) + Math.abs(cp) * rz)
    const i0 = Math.round(cx / step + n / 2),
      j0 = Math.round(cy / step + n / 2),
      k0 = Math.round((cz - 0.51) / step + n / 2)
    for (let k = Math.max(k0 - dz, 0); k <= Math.min(k0 + dz, n - 1); k++) {
      const z = (k - n / 2) * step + 0.51 - cz
      for (let j = Math.max(j0 - dy, 0); j <= Math.min(j0 + dy, n - 1); j++) {
        const y = (j - n / 2) * step - cy,
          v = y * cp + z * sp,
          w = (z * cp - y * sp) / rz
        for (let i = Math.max(i0 - dx, 0); i <= Math.min(i0 + dx, n - 1); i++) {
          const x = (i - n / 2) * step - cx,
            id = i + n * (j + n * k)
          const a = cut ? -field[id] : field[id]
          const b = (1 - Math.sqrt(((x * cr + v * sr) / rx) ** 2 + ((v * cr - x * sr) / ry) ** 2 + w * w)) * narrow
          const h = Math.max(blend - Math.abs(a - b), 0)
          field[id] = (cut ? -1 : 1) * (Math.max(a, b) + (h * h) / (4 * blend))
        }
      }
    }
  }
  stamp(0, 0.08, 0.235, 0.415, 0.321, 0.318)
  stamp(0, 0.095, 0.57, 0.236, 0.177, 0.43, 0.21, 0, 0.072)
  stamp(0, -0.007, 0.93, 0.186, 0.121, 0.169, 0.29)
  stamp(0, -0.083, 0.688, 0.233, 0.062, 0.42, 0.1)
  // Sockets, temporal windows, lacrimals and the hollow nasal bridge.
  for (const s of [-1, 1]) {
    const put = (x: number, y: number, z: number, a: number, b: number, c: number, tilt = 0, r = 0, k = 0.035, cut = false) =>
      stamp(s * x, y, z, a, b, c, tilt, s * r, k, cut)
    put(0.295, 0.23, 0.282, 0.134, 0.125, 0.293, 0.39, 0.22)
    put(0.34, -0.041, 0.308, 0.104, 0.094, 0.217, 0.25, -0.16)
    put(0.223, -0.038, 0.574, 0.078, 0.091, 0.263, 0.185, 0.15)
    put(0.163, -0.065, 0.83, 0.073, 0.081, 0.224, 0.06)
    put(0.16, 0.158, 0.508, 0.067, 0.076, 0.308, 0.34, -0.25)
    put(0.26, 0.285, 0.146, 0.142, 0.137, 0.165)
    put(0.348, 0.105, 0.402, 0.268, 0.118, 0.168, 0.34, 0.13, 0.026, true)
    put(0.427, 0.072, 0.123, 0.105, 0.055, 0.078, -0.34, 0.16, 0.02, true)
    put(0.224, 0.027, 0.678, 0.167, 0.069, 0.092, 0.48, -0.23, 0.015, true)
    put(0.132, 0.014, 0.974, 0.084, 0.114, 0.082, 0.22, -0.22, 0.017, true)
    put(0.163, 0.146, 0.812, 0.052, 0.11, 0.05, 0.37, 0, 0.011, true)
    put(0.34, -0.058, 0.213, 0.174, 0.045, 0.082, -0.265, 0.16, 0.011, true)
    put(0.23, -0.054, 0.868, 0.11, 0.032, 0.046, 0.27, 0, 0.011, true)
    put(0.364, -0.211, 0.18, 0.105, 0.139, 0.13, -0.18)
    put(0.301, -0.281, 0.347, 0.077, 0.063, 0.241, 0.27, -0.18)
    put(0.199, -0.342, 0.672, 0.046, 0.035, 0.335, 0.1, -0.07)
    put(0.128, -0.362, 0.925, 0.065, 0.033, 0.131, -0.05)
    put(0.272, -0.181, 0.426, 0.229, 0.081, 0.214, 0.08, 0, 0.012, true)
    for (let j = 0; j < 7; j++) put(0.354 - j * 0.033, 0.282 - j * 0.019, 0.206 + j * 0.044, 0.058, 0.052, 0.065, 0.3, 0.15, 0.012)
  }
  stamp(0, -0.331, 0.989, 0.151, 0.047, 0.081, -0.2)
  // Erosion at two scales breaks the symmetry and gives the bone a pitted edge.
  for (let k = 0, i = 0; k < n; k++)
    for (let j = 0; j < n; j++)
      for (let x = 0; x < n; x++, i++) {
        if (Math.abs(field[i]) > 0.04) continue
        field[i] +=
          0.0041 * Math.sin(x * 0.64 + j * 0.48) * Math.cos(j * 0.6 - k * 0.52) +
          0.0022 * Math.sin(x * 1.91 - k * 2.1 + j * 1.37) +
          0.006 * Math.cos(k * 0.43 - x * 0.23) * Math.sin(j * 0.33)
      }
  sculpt.update()
  const count = sculpt.count
  const pos = sculpt.positionArray.slice(0, count * 3)
  const normal = sculpt.normalArray.slice(0, count * 3)
  const colors = new Float32Array(count * 3),
    uv = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    const j = i * 3
    const x = (pos[j] *= span / 2),
      y = (pos[j + 1] *= span / 2),
      z = (pos[j + 2] = 0.51 + (pos[j + 2] * span) / 2)
    uv[2 * i] = (x * 0.58 + z) * 1.15
    uv[2 * i + 1] = (y + z * 0.36 - x * 0.13) * 1.15
    // Cavity pigment follows how quickly the field opens up along the normal.
    const length = Math.hypot(normal[j], normal[j + 1], normal[j + 2]) || 1
    const ix = Math.round((x + (0.065 * normal[j]) / length) / step + n / 2)
    const iy = Math.round((y + (0.065 * normal[j + 1]) / length) / step + n / 2)
    const iz = Math.round((z - 0.51 + (0.065 * normal[j + 2]) / length) / step + n / 2)
    let value = 0.23 + Math.min(0.77, Math.max(0, -field[ix + n * (iy + n * iz)] * 12))
    // Soot settles inside the cavities, leaving a narrow pale rim around them.
    const cavity = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, pitch: number) => {
      const d = Math.hypot((Math.abs(x) - cx) / rx, (y - cy + (z - cz) * pitch) / ry, (z - cz) / rz)
      return 0.023 + 0.977 * T.MathUtils.smoothstep(d, 0.83, 1.23)
    }
    value *= cavity(0.184, 0.105, 0.402, 0.249, 0.124, 0.163, 0.34)
    value *= cavity(0.171, 0.027, 0.678, 0.127, 0.068, 0.103, 0.48)
    value *= cavity(0.138, 0.003, 0.98, 0.098, 0.131, 0.113, 0.22)
    value *= cavity(0.262, -0.058, 0.213, 0.189, 0.047, 0.098, -0.265)
    value *= 0.44 + 0.46 * T.MathUtils.smoothstep(z, 0.1, 0.7)
    colors.set([value, value * 0.88, value * 0.72], j)
  }
  sculpt.geometry.dispose()
  const out = new T.BufferGeometry()
    .setAttribute("position", new T.BufferAttribute(pos, 3))
    .setAttribute("normal", new T.BufferAttribute(normal, 3))
    .setAttribute("color", new T.BufferAttribute(colors, 3))
    .setAttribute("uv", new T.BufferAttribute(uv, 2))
  out.normalizeNormals()
  return out
}

const mount = M4(0, 0, 0, 0, 1, 1, 1.246, 0.147)

type Knot = [number, number, number, number]
function quill(ctx: BuildCtx, mat: T.Material, path: Knot[], dark = 0.52, ringed = false) {
  const radialSegments = ringed ? 20 : 10,
    curveSteps = ringed ? 112 : 10
  const g = taperedSweepGeometry(
    path.map(([x, y, z, r]) => ({ at: [x, y, z] as Vec3, r })),
    { radialSegments, curveSteps }
  )
  const p = g.attributes.position,
    c = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const row = Math.floor(i / (radialSegments + 1)),
      t = Math.min(1, row / curveSteps)
    const phase = ((i % (radialSegments + 1)) / radialSegments) * 2 * Math.PI
    const edge = Math.pow(0.5 + 0.5 * Math.cos(t * 104 + Math.sin(phase * 3) * 0.45), 3)
    let v = dark + (1 - dark) * Math.sin(Math.PI * t * 0.67)
    if (ringed && row <= curveSteps) {
      const center = row * (radialSegments + 1),
        opp = center + ((i - center + radialSegments / 2) % radialSegments)
      const f = (0.183 * edge + 0.021 * Math.sin(phase * 8 + t * 9)) * (1 - t)
      p.setXYZ(i, p.getX(i) + f * (p.getX(i) - p.getX(opp)), p.getY(i) + f * (p.getY(i) - p.getY(opp)), p.getZ(i) + f * (p.getZ(i) - p.getZ(opp)))
      v *= 0.21 + 0.79 * edge
    }
    if (!ringed) {
      g.attributes.uv.setXY(i, p.getZ(i) * 0.91 + p.getX(i) * 0.493, p.getY(i) * 1.91 + p.getZ(i) * 0.28)
      v *= 0.87 + 0.113 * Math.sin(phase * 5 + 0.3 * t)
    }
    c.set([v, 0.87 * v, 0.68 * v], 3 * i)
  }
  if (ringed) g.computeVertexNormals()
  g.setAttribute("color", new T.BufferAttribute(c, 3))
  ctx.b.add(g, mat, mount, { uv: "keep" })
  g.dispose()
}
export const northernDrake = defineBuilder(z.object({}).strict(), (ctx) => {
  const { M, b, rand } = ctx
  const g = cranium(M.ivory)
  b.add(g, M.ivory, mount, { uv: "keep" })
  g.dispose()
  for (const s of [-1, 1]) {
    quill(
      ctx,
      M.horn,
      [
        [s * 0.29, 0.245, 0.18, 0.165],
        [s * 0.502, 0.311, 0.181, 0.139],
        [s * 0.87, 0.315, 0.169, 0.095],
        [s * 1.218, 0.409, 0.281, 0.077],
        [s * 1.236, 0.532, 0.436, 0.045],
        [s * 1.106, 0.623, 0.484, 0],
      ],
      0.25,
      true
    )
    for (let i = 0; i < 5; i++) {
      const y = 0.197 - i * 0.109,
        l = [0.711, 0.84, 0.715, 0.66, 0.518][i]
      quill(
        ctx,
        M.ivory,
        [
          [s * 0.256, y, 0.214, 0.067],
          [s * 0.401, y + 0.017, 0.121, 0.046],
          [s * l * 0.769, y + 0.128 - i * 0.049, 0.082, 0.037],
          [s * l, y + 0.018 - i * 0.057, 0.029, 0],
        ],
        0.32
      )
    }
    // Arced ridges follow the brow bone into the bridge and frame the orbit.
    quill(
      ctx,
      M.ivory,
      [
        [s * 0.166, 0.153, 0.823, 0.012],
        [s * 0.221, 0.171, 0.633, 0.034],
        [s * 0.343, 0.267, 0.416, 0.044],
        [s * 0.437, 0.306, 0.228, 0.031],
        [s * 0.592, 0.347, 0.112, 0],
      ],
      0.35
    )
    quill(
      ctx,
      M.ivory,
      [
        [s * 0.221, -0.064, 0.702, 0.016],
        [s * 0.282, -0.062, 0.505, 0.035],
        [s * 0.421, -0.014, 0.283, 0.043],
        [s * 0.55, -0.076, 0.132, 0.032],
        [s * 0.66, -0.189, 0.155, 0],
      ],
      0.45
    )
    for (let j = 0; j < 4; j++)
      quill(ctx, M.ivory, [
        [s * (0.246 - 0.031 * j), 0.191 - 0.012 * j, 0.325 + 0.088 * j, 0.048],
        [s * (0.343 - 0.039 * j), 0.329 - 0.035 * j, 0.247 + 0.088 * j, 0.04],
        [s * (0.488 - 0.042 * j), 0.448 - 0.049 * j, 0.142 + 0.086 * j, 0],
      ])
    for (let j = 0; j < 5; j++) {
      const t = j * 0.077
      quill(
        ctx,
        M.ivory,
        [
          [s * (0.239 - t * 0.33), 0.128 - t * 0.231, 0.592 + t, 0.014],
          [s * (0.245 - t * 0.33), 0.199 - t * 0.277, 0.511 + t, 0.026],
          [s * (0.316 - t * 0.32), 0.24 - t * 0.283, 0.429 + t, 0],
        ],
        0.32
      )
    }
    for (let j = 0; j < 11; j++) {
      const z = 0.44 + j * 0.061,
        x = 0.233 - (z - 0.44) * 0.154,
        y = -0.087 - (z - 0.44) * 0.079
      const h = [0.053, 0.119, 0.062, 0.186, 0.052, 0.093, 0.043, 0.067, 0.162, 0.059, 0.078][j] * rand(0.88, 1.08)
      const r = 0.011 + h * 0.138
      quill(
        ctx,
        M.ivory,
        [
          [s * x, y + 0.031, z, r * 0.78],
          [s * x, y - 0.024, z, r],
          [s * (x + 0.004), y - h * 0.61, z + 0.008, r * 0.59],
          [s * (x - 0.017), y - h, z - 0.04, 0],
        ],
        0.37
      )
      if (j < 10) {
        const t = j === 8 ? 0.113 : rand(0.044, 0.078)
        quill(ctx, M.ivory, [
          [s * (x - 0.014), -0.348, z + 0.02, 0.024],
          [s * (x - 0.013), -0.305, z + 0.023, 0.02],
          [s * (x - 0.024), -0.31 + t, z + 0.004, 0],
        ])
      }
    }
    for (let j = 0; j < 3; j++)
      quill(ctx, M.ivory, [
        [s * (0.025 + 0.042 * j), -0.067, 1.048 - 0.006 * j, 0.028],
        [s * (0.028 + 0.046 * j), -0.163, 1.067 - 0.006 * j, 0.02],
        [s * (0.02 + 0.044 * j), -0.227 - 0.013 * j, 1.041 - 0.01 * j, 0],
      ])
  }
  for (let j = 0; j < 5; j++)
    quill(ctx, M.ivory, [
      [0, 0.349 - 0.038 * j, 0.18 + 0.11 * j, 0.084 - 0.007 * j],
      [0, 0.465 - 0.056 * j, 0.122 + 0.108 * j, 0.034],
      [0, 0.55 - 0.068 * j, 0.059 + 0.107 * j, 0],
    ])
})
