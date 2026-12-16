import * as THREE from "three"
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js"
import { z } from "zod"
import { beam, Frame, G, M4, TAU } from "../kit/geometry"
import { defineBuilder, num, size } from "./types"

// The Dragonbone Inn's own hearth and the skull over it, built for its two sets (the evening and the dawn) alone: a
// chimney breast of rounded fieldstones in dark mortar, one charred hewn mantel beam, a cauldron on a crane over logs
// on andirons and a bed of coals, a few worn flags before it, and the dragon's skull on a riveted round shield.
//
// Most pieces carry their own colours (an `image` material with `shade`): soot over the fire, char on the beam, grime
// in the skull's hollows. Their uv is surface metres, so a texture keeps its size on every stone.

type Vec3 = [number, number, number]

// Smooth value noise in 3D, from 0 to 1: the lumps of a stone, the hewing of a beam, the stain on a bone.
function hash(x: number, y: number, z: number, s: number) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.19) * 43758.5453
  return h - Math.floor(h)
}
function noise(x: number, y: number, z: number, s = 0) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  const fx = x - ix
  const fy = y - iy
  const fz = z - iz
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const w = fz * fz * (3 - 2 * fz)
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  const c = (dx: number, dy: number, dz: number) => hash(ix + dx, iy + dy, iz + dz, s)
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w)
}
const fbm = (x: number, y: number, z: number, s = 0) => noise(x, y, z, s) * 0.6 + noise(x * 2.3, y * 2.3, z * 2.3, s + 7) * 0.3 + noise(x * 5.1, y * 5.1, z * 5.1, s + 13) * 0.1
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

// Per-vertex colour (a grey value or rgb) from a vertex's position and normal, for an `image` material with `shade`.
function paint(g: THREE.BufferGeometry, fn: (p: THREE.Vector3, n: THREE.Vector3) => number | [number, number, number]) {
  const p = g.attributes.position
  const n = g.attributes.normal
  const out = new Float32Array(p.count * 3)
  const P = new THREE.Vector3()
  const N = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    P.fromBufferAttribute(p, i)
    N.fromBufferAttribute(n, i)
    const c = fn(P, N)
    const [r, gg, b] = typeof c === "number" ? [c, c, c] : c
    out[i * 3] = r
    out[i * 3 + 1] = gg
    out[i * 3 + 2] = b
  }
  g.setAttribute("color", new THREE.BufferAttribute(out, 3))
}

// ── Fieldstones ──────────────────────────────────────────────────────────────

// One rounded fieldstone, a pillow `w` by `h` that stands `d` proud of its face, its back sunk in the mortar. Built
// facing +z, then set by `m`. Smooth shaded: lumps and a domed front, no facets.
function fieldstone(w: number, h: number, d: number, seed: number) {
  const src = new THREE.SphereGeometry(1, 20, 14)
  src.deleteAttribute("uv")
  src.deleteAttribute("normal")
  const g = mergeVertices(src)
  src.dispose()
  const p = g.attributes.position
  const v = new THREE.Vector3()
  const roll = (hash(seed, 1, 2, 3) - 0.5) * 0.5
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    // A pillow, squarer than an egg: the outline pushed toward a rounded oblong, the front domed, the back flat.
    const sx = Math.sign(v.x) * Math.abs(v.x) ** 0.62
    const sy = Math.sign(v.y) * Math.abs(v.y) ** 0.62
    const front = v.z > 0 ? v.z ** 0.8 : v.z * 0.35
    // Lumpy all round, so no two stones share an outline.
    const k = 1 + (fbm(v.x * 1.3 + seed, v.y * 1.3, v.z * 1.3, seed) - 0.5) * 0.36
    const bump = (fbm(v.x * 3.1, v.y * 3.1 + seed, v.z * 3.1, seed + 3) - 0.5) * 0.35
    let x = sx * (w / 2) * k
    let y = sy * (h / 2) * k
    const zz = front * d * (1 + bump)
    const c = Math.cos(roll * 0.3)
    const s = Math.sin(roll * 0.3)
    ;[x, y] = [x * c - y * s, x * s + y * c]
    p.setXYZ(i, x, y, zz)
  }
  g.computeVertexNormals()
  // Surface metres on the stone's face, each stone at its own place on the texture.
  const uv = new Float32Array(p.count * 2)
  const ox = hash(seed, 5, 1, 0) * 7
  const oy = hash(seed, 2, 9, 0) * 7
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) + ox
    uv[i * 2 + 1] = p.getY(i) + oy
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
  return g
}

// ── Logs ─────────────────────────────────────────────────────────────────────

// A round log from a to c: bark round it, end grain at both ends with rings, a charred rim on a log in the fire.
function log(F: Frame, bark: THREE.Material, end: THREE.Material, a: Vec3, c: Vec3, r: number, seed: number, char = 0) {
  const A = new THREE.Vector3(...a)
  const C = new THREE.Vector3(...c)
  const dir = C.clone().sub(A)
  const len = dir.length()
  const m = new THREE.Matrix4().compose(A.clone().add(C).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()), new THREE.Vector3(1, 1, 1))
  const seg = 14
  const g = new THREE.CylinderGeometry(r, r, len, seg, Math.max(2, Math.round(len / 0.12)), true)
  const p = g.attributes.position
  const v = new THREE.Vector3()
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const ang = Math.atan2(v.z, v.x)
    // Knobbly and a little out of round; the seam's two copies sit at the same angle, so it never opens.
    const k = 1 + (noise(Math.cos(ang) * 1.6 + seed, Math.sin(ang) * 1.6, v.y * 2.2, seed) - 0.5) * 0.22
    p.setXYZ(i, v.x * k, v.y, v.z * k)
    uv.setXY(i, uv.getX(i) * TAU * r + seed, v.y + seed * 0.7)
  }
  g.computeVertexNormals()
  paint(g, (q) => {
    const t = Math.abs(q.y) / (len / 2)
    const base = 0.8 + noise(q.x * 9, q.y * 3, q.z * 9, seed) * 0.35
    return base * (1 - char * (0.45 + 0.4 * t))
  })
  F.geo(bark, g, m, { uv: "keep" })
  g.dispose()
  // The two ends: rings, the sapwood light, the bark a dark band round the edge.
  const disc = new THREE.RingGeometry(0.0005, r * 1.0, seg, 5)
  disc.computeVertexNormals()
  paint(disc, (q) => {
    const rr = Math.hypot(q.x, q.y) / r
    const ring = 0.86 + 0.14 * Math.sin(rr * 26 + seed)
    const rim = rr > 0.86 ? 0.35 : 1
    const heart = 0.8 + 0.2 * Math.min(1, rr * 3)
    return ring * rim * heart * (1 - char * 0.8)
  })
  for (const s of [-1, 1]) {
    const em = m.clone().multiply(M4(0, (s * len) / 2, 0, 0, 1, 1, 1, (-s * Math.PI) / 2))
    F.geo(end, disc, em, { uv: "planar" })
  }
  disc.dispose()
}

// ── The hearth ───────────────────────────────────────────────────────────────

// Against a wall, facing +z (the same footprint as the shared `hearth`): the breast of fieldstones to the ceiling, the
// mantel beam with pots and candles on it, the firebox with its fire, crane and cauldron, the flags before it, a stack
// of logs on the `wood` side and fire irons on the other.
export const innHearth = defineBuilder(
  z
    .object({
      width: size(8).default(3),
      depth: size(3).default(0.9),
      height: size(12).default(3.4),
      opening: z.tuple([size(6), size(4)]).default([1.8, 1.3]),
      fire: z.enum(["blaze", "embers", "none"]).default("blaze"),
      wood: z.enum(["left", "right", "none"]).default("right"),
      // The iron crane and the cauldron hung from it over the fire.
      cauldron: z.boolean().default(true),
    })
    .strict(),
  (ctx, p) => {
    const { b, M, rand } = ctx
    const F = new Frame(b, new THREE.Matrix4())
    const { width: w, depth: d, height: H } = p
    const [ow, oh] = p.opening
    const od = d - 0.18
    const beamH = 0.42
    const top = oh + beamH
    // The beam is the shelf: over it the breast steps back to the stack, behind the skull's shield.
    const shelf = top + 0.02
    const sw = w * 0.84
    const sd = d * 0.8
    const lit = p.fire !== "none"
    // Soot over the fire: thickest up the face over the opening, thinning to the sides and with height.
    const soot = (x: number, y: number, zz: number) => {
      const over = Math.exp(-((x / (ow * 0.55)) ** 2)) * (y < oh ? 0.3 * clamp01((y - 0.2) / oh) : Math.exp(-(y - oh) / 1.6))
      const mouth = Math.exp(-((Math.abs(x) - ow / 2) ** 2) / 0.02) * clamp01(y / oh) * (zz > -0.05 ? 1 : 0.4)
      return clamp01(over * 0.75 + mouth * 0.5)
    }

    // The core: dark mortar between and behind the stones.
    const pier = (w - ow) / 2
    for (const s of [-1, 1]) F.box(M.mortar, s * (ow / 2 + pier / 2), top / 2, -d / 2 - 0.02, pier, top, d - 0.04)
    F.box(M.mortar, 0, (shelf + top) / 2, -d / 2 - 0.02, w, shelf - top, d - 0.04)
    F.box(M.mortar, 0, (shelf + H) / 2, -d + sd / 2 - 0.02, sw, H - shelf, sd - 0.04)
    F.box(M.mortar, 0, oh + 0.06, -od / 2 - 0.1, ow, 0.12, od)

    // Courses of fieldstones over one face: u from u0 to u1 along it, y from y0 to y1, `at` the face point for u, and
    // `ry` the way the face looks.
    let seed = rand(0, 100)
    const course = (u0: number, u1: number, y0: number, y1: number, at: (u: number) => [number, number], ry: number) => {
      for (let y = y0; y < y1 - 0.1; ) {
        const h = Math.min(y1 - y, rand(0.22, 0.34))
        for (let u = u0 + rand(-0.18, 0); u < u1; ) {
          const len = rand(0.3, 0.52)
          const a = Math.max(u, u0)
          const c = Math.min(u + len, u1)
          if (c - a > 0.1) {
            const [x, zz] = at((a + c) / 2)
            const g = fieldstone(c - a + 0.01, h + 0.01, rand(0.06, 0.1), (seed += 1.7))
            const m = M4(x, y + h / 2, zz, ry)
            const tone = rand(0.55, 1.05)
            const warm = rand(-0.05, 0.05)
            const wp = new THREE.Vector3()
            paint(g, (q, n) => {
              wp.copy(q).applyMatrix4(m)
              // The rim of each stone in shadow where it turns into the mortar, a little stain on its face.
              const rim = 0.55 + 0.45 * clamp01(n.z * 1.4)
              const stain = 0.85 + fbm(q.x * 4 + seed, q.y * 4, 0, seed) * 0.3
              const k = tone * rim * stain * (1 - soot(wp.x, wp.y, wp.z) * 0.85)
              return [k * (1 + warm), k, k * (1 - warm)]
            })
            F.geo(M.stone, g, m, { uv: "keep" })
            g.dispose()
          }
          u += len + 0.035
        }
        y += h + 0.035
      }
    }
    for (const s of [-1, 1]) {
      course(s < 0 ? -w / 2 : ow / 2, s < 0 ? -ow / 2 : w / 2, 0.06, oh, (u) => [u, 0], 0)
      course(-d, 0, 0.06, shelf, (u) => [s * w * 0.5, u], (s * Math.PI) / 2)
      course(-d, sd - d, shelf, H, (u) => [s * sw * 0.5, u], (s * Math.PI) / 2)
    }
    course(-w / 2, w / 2, top, shelf, (u) => [u, 0], 0)
    course(-sw / 2, sw / 2, shelf, H, (u) => [u, sd - d], 0)
    // The ledge where the breast steps in to the stack: flat stones laid on it.
    for (let x = -w / 2 + 0.2; x < w / 2 - 0.1; x += rand(0.36, 0.5)) {
      const g = fieldstone(rand(0.34, 0.46), (d - sd) * 1.1, 0.04, (seed += 1.3))
      const tone = rand(0.7, 0.95)
      paint(g, (q, n) => (0.6 + 0.4 * clamp01(n.z)) * tone)
      F.geo(M.stone, g, M4(x, shelf, (sd - d) / 2 - 0.02, 0, 1, 1, 1, -Math.PI / 2), { uv: "keep" })
      g.dispose()
    }

    // The firebox: sooty back and cheeks, the smoke shelf, and a bed of ash on its floor.
    F.box(M.firebox, 0, oh / 2, -od - 0.04, ow, oh, 0.08)
    for (const s of [-1, 1]) F.box(M.firebox, s * (ow / 2 - 0.04), oh / 2, -od / 2, 0.08, oh, od, s * 0.08)
    F.box(M.firebox, 0, oh - 0.04, -od / 2, ow, 0.08, od)
    F.box(M.firebox, 0, 0.02, -od / 2, ow, 0.04, od)
    {
      const g = new THREE.SphereGeometry(1, 24, 8, 0, TAU, 0, Math.PI / 2)
      const q = g.attributes.position
      for (let i = 0; i < q.count; i++) {
        const x = q.getX(i)
        const y = q.getY(i)
        const zz = q.getZ(i)
        q.setXYZ(i, x * (ow / 2 - 0.12), y * 0.06 * (0.7 + fbm(x * 3, zz * 3, 0, 4) * 0.6), zz * (od / 2 - 0.06))
      }
      g.computeVertexNormals()
      paint(g, (v) => 0.55 + fbm(v.x * 14, v.z * 14, 0, 9) * 0.5)
      F.geo(M.ash, g, M4(0, 0.03, -od / 2), { uv: "planar" })
      g.dispose()
    }

    // The mantel: one great beam, hewn and checked, charred underneath and black over the fire.
    {
      const L = w + 0.3
      const D = 0.36
      const g = new THREE.BoxGeometry(1, 1, 1, 160, 40, 12)
      const q = g.attributes.position
      const checks = [
        [0.62, -1.05, 0.45, 0.05],
        [0.35, -0.2, 1.1, 0.04],
        [0.78, 0.25, 1.15, 0.045],
        [-0.3, -1.2, -0.55, 0.035],
      ]
      const crack = (x: number, y: number) => {
        let c = 0
        for (const [cy, x0, x1, wd] of checks) {
          if (x < x0 || x > x1) continue
          const t = (x - x0) / (x1 - x0)
          const yy = cy + Math.sin(t * 5 + cy * 9) * 0.03
          c = Math.max(c, Math.exp(-(((y - yy) / wd) ** 2)) * Math.sin(Math.PI * t) ** 0.4)
        }
        return c
      }
      for (let i = 0; i < q.count; i++) {
        const ux = q.getX(i)
        const uy = q.getY(i)
        const uz = q.getZ(i)
        let x = ux * L
        let y = uy * beamH
        let zz = uz * D
        // Rounded arrises, worn by hands and years.
        const ey = Math.abs(uy) > 0.499
        const ez = Math.abs(uz) > 0.499
        const edge = clamp01(1 - (0.5 - Math.abs(uy)) * 14) * clamp01(1 - (0.5 - Math.abs(uz)) * 14)
        y -= Math.sign(uy) * edge * 0.03
        zz -= Math.sign(uz) * edge * 0.03
        // Adze scallops and the beam's own bow.
        const hew = (fbm(x * 1.4, y * 6, zz * 6, 2) - 0.5) * 0.03 + Math.sin(x * 21 + fbm(x, y, zz, 5) * 4) * 0.004
        if (ez && uz > 0) zz += hew - crack(x, uy * 2) * 0.022
        else if (ez) zz -= hew * 0.5
        if (ey && uy > 0) y += hew * 0.6
        else if (ey) y -= hew - crack(x, uz * 2) * 0.018
        x += Math.sign(ux) * (fbm(y * 8, zz * 8, 0, 6) - 0.5) * 0.05 * (Math.abs(ux) > 0.499 ? 1 : 0)
        q.setXYZ(i, x, y, zz)
      }
      g.computeVertexNormals()
      // Grain runs along the beam: uv is (across, along) in metres.
      const uv = g.attributes.uv
      const n = g.attributes.normal
      for (let i = 0; i < q.count; i++) {
        const facesY = Math.abs(n.getY(i)) > 0.7
        uv.setXY(i, (facesY ? q.getZ(i) : q.getY(i)) + 0.3, q.getX(i) * 0.9)
      }
      paint(g, (v, nn) => {
        const under = clamp01(-nn.y)
        const overFire = Math.exp(-((v.x / (ow * 0.55)) ** 2))
        const low = clamp01((0.1 - v.y) / 0.25)
        const char = clamp01(under * 0.8 + overFire * low * 0.75 + (Math.abs(v.x) > L / 2 - 0.02 ? 0.5 : 0))
        const ck = Math.max(crack(v.x, (v.y / beamH) * 2) * clamp01(nn.z), crack(v.x, (v.z / D) * 2) * under)
        const k = (0.85 + fbm(v.x * 3, v.y * 9, v.z * 9, 8) * 0.3) * (1 - char * 0.7) * (1 - ck * 0.75)
        return [k, k * 0.95, k * 0.9]
      })
      F.geo(M.mantel, g, M4(0, oh + beamH / 2, 0.13), { uv: "keep" })
      g.dispose()
    }
    // On the beam: two pots, two candlesticks, a pair of tankards.
    for (const [x, s] of [
      [-1.05, 1],
      [-0.78, 0.8],
    ] as const)
      F.lathe(
        M.pottery,
        x,
        top,
        0.14,
        [
          [0, 0],
          [0.06 * s, 0],
          [0.11 * s, 0.09 * s],
          [0.1 * s, 0.18 * s],
          [0.05 * s, 0.24 * s],
          [0.055 * s, 0.28 * s],
        ],
        16
      )
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 0.12)
      F.lathe(
        M.brass,
        x,
        top,
        0.14,
        [
          [0, 0],
          [0.055, 0],
          [0.055, 0.015],
          [0.016, 0.04],
          [0.013, 0.18],
          [0.032, 0.2],
          [0.032, 0.22],
          [0, 0.22],
        ],
        12
      )
      F.cyl(M.candle, x, top + 0.22, 0.14, 0.016, 0.016, 0.11, 8)
      F.geo(M.flame, G("dbi-flame", () => new THREE.SphereGeometry(1, 8, 6)), M4(x, top + 0.37, 0.14, 0, 0.012, 0.024, 0.012), { uv: "keep" })
    }
    for (const x of [0.78, 0.95])
      F.lathe(
        M.pewter,
        x,
        top,
        0.12,
        [
          [0, 0],
          [0.045, 0],
          [0.048, 0.01],
          [0.043, 0.13],
          [0.046, 0.14],
          [0, 0.14],
        ],
        12
      )

    // The flags before the fire: a few big irregular slabs, worn, with dark joints, sooty nearest the fire.
    {
      const x0 = -w / 2 - 0.08
      const x1 = w / 2 + 0.08
      const z1 = 0.95
      F.box(M.mortar, 0, 0.03, z1 / 2, x1 - x0, 0.06, z1)
      // A jittered lattice: two rows, three slabs behind and two in front.
      const rows = [
        [x0, x0 + (x1 - x0) * 0.34, x0 + (x1 - x0) * 0.68, x1],
        [x0, x0 + (x1 - x0) * 0.52, x1],
      ]
      const zs = [0, 0.48 + rand(-0.05, 0.05), z1]
      let k = 0
      for (const [r, xs] of rows.entries())
        for (let i = 0; i < xs.length - 1; i++) {
          const j = (a: number) => (a === x0 || a === x1 ? 0 : rand(-0.06, 0.06))
          const za = zs[r]
          const zb = zs[r + 1]
          const ja = j(xs[i])
          const jb = j(xs[i + 1])
          // The outline, pulled in for the joint, with a wobble on each edge.
          const raw: [number, number][] = [
            [xs[i] + ja, za],
            [(xs[i] + xs[i + 1]) / 2 + rand(-0.08, 0.08), za + rand(-0.015, 0.015)],
            [xs[i + 1] + jb, za],
            [xs[i + 1] + jb * 0.5 + rand(-0.03, 0.03), (za + zb) / 2],
            [xs[i + 1] - jb, zb],
            [(xs[i] + xs[i + 1]) / 2 + rand(-0.08, 0.08), zb + rand(-0.015, 0.015)],
            [xs[i] - ja, zb],
            [xs[i] + ja * 0.5 + rand(-0.03, 0.03), (za + zb) / 2],
          ]
          const cx = raw.reduce((s, q) => s + q[0], 0) / raw.length
          const cz = raw.reduce((s, q) => s + q[1], 0) / raw.length
          const pts = raw.map(([x, zz]) => {
            const dx = x - cx
            const dz = zz - cz
            const l = Math.hypot(dx, dz)
            return new THREE.Vector2(cx + (dx * (l - 0.026)) / l, -(cz + (dz * (l - 0.026)) / l))
          })
          const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.04, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.014, bevelSegments: 3, curveSegments: 4 })
          g.rotateX(-Math.PI / 2)
          const tilt = rand(-0.012, 0.012)
          g.translate(0, 0.075 + tilt, 0)
          g.computeVertexNormals()
          const uv = new Float32Array(g.attributes.position.count * 2)
          const ox = rand(0, 5)
          const oz = rand(0, 5)
          const q = g.attributes.position
          for (let v = 0; v < q.count; v++) {
            uv[v * 2] = q.getX(v) + ox + q.getY(v) * 0.5
            uv[v * 2 + 1] = q.getZ(v) + oz
          }
          g.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
          const tone = rand(0.55, 1)
          paint(g, (v, n) => {
            const near = Math.exp(-((v.x / (ow * 0.7)) ** 2)) * clamp01(1 - v.z / 0.7)
            const wear = 0.8 + fbm(v.x * 5 + k, v.z * 5, 0, 11) * 0.4
            return tone * wear * (0.55 + 0.45 * clamp01(n.y)) * (1 - near * 0.55)
          })
          F.geo(M.apron, g, M4(), { uv: "keep" })
          g.dispose()
          k++
        }
    }

    // The fire: andirons and a front rail, logs on them with their bark, coals on the ash, and flame.
    const fz = -od / 2
    for (const s of [-1, 1]) {
      const x = s * 0.4
      beam(b, M.iron, [x, 0.12, fz - 0.28], [x, 0.12, fz + 0.3], 0.018, 6)
      beam(b, M.iron, [x, 0.0, fz - 0.26], [x, 0.12, fz - 0.26], 0.014, 5)
      beam(b, M.iron, [x, 0.0, fz + 0.32], [x, 0.46, fz + 0.32], 0.02, 6)
      F.geo(M.iron, G("dbi-knob", () => new THREE.SphereGeometry(1, 10, 8)), M4(x, 0.48, fz + 0.32, 0, 0.034, 0.034, 0.034), { uv: "keep" })
    }
    for (const y of [0.2, 0.34]) beam(b, M.iron, [-0.4, y, fz + 0.32], [0.4, y, fz + 0.32], 0.011, 5)
    for (let i = -3; i <= 3; i++) beam(b, M.iron, [i * 0.1, 0.12, fz + 0.32], [i * 0.1, 0.34, fz + 0.32], 0.008, 4)
    if (lit) {
      ctx.anchor("fire", 0, 0.35, fz)
      const char = p.fire === "blaze" ? 0.55 : 0.75
      log(F, M.bark, M.end, [-0.62, 0.2, fz + 0.05], [0.6, 0.21, fz - 0.06], 0.075, 1.3, char)
      log(F, M.bark, M.end, [-0.56, 0.21, fz - 0.16], [0.52, 0.22, fz - 0.2], 0.07, 2.7, char)
      log(F, M.bark, M.end, [-0.3, 0.33, fz - 0.1], [0.42, 0.3, fz + 0.04], 0.062, 4.1, char)
      // Coals: glowing chunks over the grey ash, darker ones among them, heaped under the logs.
      const chunk = G("dbi-coal", () => new THREE.IcosahedronGeometry(1, 0))
      for (let i = 0; i < 110; i++) {
        const a = rand(0, TAU)
        const r = Math.sqrt(rand(0, 1))
        const x = Math.cos(a) * r * (ow / 2 - 0.16)
        // Heaped toward the front, where the room sees them through the rail.
        const zz = fz + 0.06 + Math.sin(a) * r * (od / 2 - 0.1)
        const s = rand(0.03, 0.065) * (1.2 - r * 0.4)
        const y = 0.06 + (1 - r) * 0.06
        F.geo(i % 4 === 0 ? M.soot : M.ember, chunk, M4(x, y, zz, rand(0, 3), s, s * 0.65, s, rand(0, 1)), { uv: "keep" })
      }
      if (p.fire === "blaze" && M.fire.userData.fire) {
        // Tongues of flame rising between and over the logs.
        const turn = rand(0, TAU)
        for (const [x, s, zz] of [
          [0, 1, 0],
          [-0.3, 0.72, 0.04],
          [0.28, 0.78, -0.04],
          [0.12, 0.55, 0.12],
          [-0.15, 0.6, -0.14],
        ] as const)
          for (let i = 0; i < 3; i++)
            F.geo(
              M.fire,
              G("flame-card", () => new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)),
              M4(x, 0.24, fz + zz, turn + x * 3 + (i * TAU) / 6, 0.55 * s, 0.78 * s, 1),
              { uv: "keep" }
            )
      }
    }
    if (p.cauldron) {
      // The crane: an upright pinned in the left cheek, its arm and brace out over the fire, a hook, and the cauldron.
      const px = -ow / 2 + 0.12
      const ay = oh - 0.2
      const cz = fz + 0.08
      beam(b, M.iron, [px, 0.05, cz], [px, oh - 0.08, cz], 0.022, 6)
      beam(b, M.iron, [px, ay, cz], [0.05, ay, cz], 0.02, 6)
      beam(b, M.iron, [px, ay - 0.34, cz], [-0.25, ay - 0.01, cz], 0.014, 5)
      for (const y of [0.3, ay + 0.06]) F.geo(M.iron, G("dbi-eye", () => new THREE.TorusGeometry(0.035, 0.012, 6, 12)), M4(px, y, cz, 0, 1, 1, 1, Math.PI / 2), { uv: "keep" })
      const cy = 0.6
      const hookTop = ay
      const bailTop = cy + 0.42
      beam(b, M.iron, [0, hookTop, cz], [0, bailTop + 0.06, cz], 0.009, 4)
      F.geo(M.iron, G("dbi-hook", () => new THREE.TorusGeometry(0.03, 0.008, 5, 10, Math.PI * 1.3)), M4(0, bailTop + 0.03, cz, 0, 1, 1, 1, 0, Math.PI * 0.85), { uv: "keep" })
      F.lathe(
        M.pot,
        0,
        cy,
        cz,
        [
          [0, 0],
          [0.1, 0.005],
          [0.17, 0.045],
          [0.215, 0.13],
          [0.21, 0.22],
          [0.17, 0.29],
          [0.18, 0.31],
          [0.165, 0.325],
          [0.15, 0.3],
          [0, 0.29],
        ],
        24
      )
      F.geo(M.pot, G("dbi-lip", () => new THREE.TorusGeometry(0.172, 0.02, 8, 32)), M4(0, cy + 0.318, cz, 0, 1, 1, 1, Math.PI / 2), { uv: "keep" })
      // The bail, from lug to lug over the top.
      F.geo(M.iron, G("dbi-bail", () => new THREE.TorusGeometry(0.19, 0.008, 5, 18, Math.PI)), M4(0, cy + 0.3, cz, 0.3, 1, 0.55, 1), { uv: "keep" })
      for (const s of [-1, 1]) F.box(M.iron, Math.cos(0.3) * s * 0.18, cy + 0.29, -Math.sin(0.3) * s * 0.18 + cz, 0.03, 0.05, 0.03, 0.3)
    }

    if (p.wood !== "none") {
      // Split logs stacked against the breast on one side, ends to the room, bark and rings.
      const s = p.wood === "left" ? -1 : 1
      const x0 = s * (w / 2 + 0.45)
      for (let row = 0; row < 4; row++)
        for (let i = 0; i < 4 - (row >> 1); i++) {
          const x = x0 + (i - (3 - (row >> 1)) / 2) * 0.16 + (row % 2) * 0.04
          log(F, M.bark, M.end, [x, 0.07 + row * 0.135, -0.05], [x + rand(-0.02, 0.02), 0.07 + row * 0.135, 0.55], 0.068, row * 5 + i)
        }
      ctx.footprint(x0, 0.25, 0.38, 0.33, 0, 0.6)
      // Fire irons on the other side.
      const ix = -s * (w / 2 + 0.18)
      for (const [dx, h] of [
        [-0.06, 0.95],
        [0.05, 0.85],
      ])
        beam(b, M.iron, [ix + dx, 0.02, 0.2], [ix + dx * 0.4, h, 0.05], 0.012, 4)
    }
    ctx.footprint(0, -d / 2, w / 2, d / 2, 0, undefined, H)
  },
  { stone: "innStone", mortar: "innMortar", apron: "innFlag", mantel: "innMantel", bark: "innBark", end: "innEnd", ash: "innAsh", ember: "innEmber", firebox: "innSoot", pot: "innIron", flame: "candleFlame" }
)

// ── The Dragonbone ───────────────────────────────────────────────────────────

// A tube along a smooth curve through `pts`, from radius r0 to r1, with `ridges` rings round it (a horn's growth).
function hornTube(pts: THREE.Vector3[], r0: number, r1: number, seg: number, radial: number, ridges = 0) {
  const curve = new THREE.CatmullRomCurve3(pts)
  const g = new THREE.TubeGeometry(curve, seg, 1, radial, false)
  const pos = g.attributes.position
  const v = new THREE.Vector3()
  const c = new THREE.Vector3()
  const ring = new Float32Array(pos.count)
  for (let i = 0; i <= seg; i++) {
    const t = i / seg
    curve.getPointAt(t, c)
    const rg = ridges ? Math.sin(t * ridges * Math.PI) ** 2 * (1 - t) : 0
    const r = (r0 + (r1 - r0) * t ** 0.8) * (1 + rg * 0.12)
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c)
      pos.setXYZ(k, v.x, v.y, v.z)
      ring[k] = rg
    }
  }
  g.computeVertexNormals()
  return { g, ring }
}

// A closed loft through cross sections along z: each a rounded oblong (superellipse) `w` by `h` (half sizes) centred at
// (x, y). `flat` squares off its underside (a jaw's tooth row).
type Section = { z: number; x?: number; y: number; w: number; h: number; flat?: number }
function loft(secs: Section[], radial = 24, bump = 0, seed = 0) {
  const pos: number[] = []
  const idx: number[] = []
  for (const s of secs)
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * TAU
      const c = Math.cos(a)
      const sn = Math.sin(a)
      const e = sn < 0 && s.flat ? 0.45 : 0.75
      let x = Math.sign(c) * Math.abs(c) ** e * s.w + (s.x ?? 0)
      let y = Math.sign(sn) * Math.abs(sn) ** e * s.h + s.y
      if (bump) {
        const n = (fbm(x * 9 + seed, y * 9, s.z * 9, seed) - 0.5) * bump
        x += c * n
        y += sn * n
      }
      pos.push(x, y, s.z)
    }
  for (let i = 0; i < secs.length - 1; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j
      const b2 = i * radial + ((j + 1) % radial)
      const c = a + radial
      const d = b2 + radial
      idx.push(a, c, b2, b2, c, d)
    }
  // Caps: a centre point at each end.
  for (const [end, ring] of [
    [0, 0],
    [secs.length - 1, (secs.length - 1) * radial],
  ] as const) {
    const s = secs[end]
    const ci = pos.length / 3
    pos.push(s.x ?? 0, s.y, s.z + (end ? 0.004 : -0.004))
    for (let j = 0; j < radial; j++) {
      const a = ring + j
      const b2 = ring + ((j + 1) % radial)
      if (end) idx.push(ci, a, b2)
      else idx.push(ci, b2, a)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// A dragon's skull mounted on a round iron-rimmed shield, facing +z from a wall at its origin: a long ridged horn swept
// up and back from each side of the crown and curling forward, heavy brows over open sockets, the nasal openings and
// the windows in the snout, cheekbones, a separate lower jaw hanging open, and ragged teeth. Old bone, grimy in its
// hollows.
export const dragonSkull = defineBuilder(
  z.object({ length: size(4).default(1.3), jaw: num(0, 40).default(16) }).strict(),
  (ctx, p) => {
    const { M, rand } = ctx
    const F = new Frame(ctx.b, new THREE.Matrix4())
    const L = p.length
    const S = M4(0, 0, 0, 0, L, L, L)
    // Hollows (in skull units): sockets, nostrils and the windows of the snout. Bone near them darkens with grime.
    const holes: [number, number, number, number][] = []
    const grime = (q: THREE.Vector3) => {
      let k = 0
      for (const [x, y, zz, r] of holes) {
        const dd = Math.hypot(q.x / L - x, q.y / L - y, q.z / L - zz) - r
        k = Math.max(k, clamp01(1 - dd / 0.07))
      }
      return k
    }
    const bone = (g: THREE.BufferGeometry, mat: THREE.Material, base = 1, under = 0.35) => {
      g.applyMatrix4(S)
      paint(g, (q, n) => {
        const stain = 0.78 + fbm(q.x * 7, q.y * 7, q.z * 7, 21) * 0.38
        const shade = 1 - clamp01(-n.y) * under
        const k = base * stain * shade * (1 - grime(q) * 0.6)
        return [k, k * 0.95, k * 0.84]
      })
      F.geo(mat, g, M4(), { uv: "planar" })
      g.dispose()
    }

    // The shield: a solid round board of upright oak planks, each its own shade, inside an iron rim with rivets.
    const R = 0.5
    const planks = 6
    for (let i = 0; i < planks; i++) {
      const x0 = -R + (i * 2 * R) / planks + 0.004
      const x1 = -R + ((i + 1) * 2 * R) / planks - 0.004
      const pts: THREE.Vector2[] = []
      for (let k = 0; k <= 8; k++) {
        const x = x0 + ((x1 - x0) * k) / 8
        pts.push(new THREE.Vector2(x * L, Math.sqrt(Math.max(0, R * R - x * x)) * L))
      }
      for (let k = 8; k >= 0; k--) {
        const x = x0 + ((x1 - x0) * k) / 8
        pts.push(new THREE.Vector2(x * L, -Math.sqrt(Math.max(0, R * R - x * x)) * L))
      }
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.05 * L, bevelEnabled: true, bevelSize: 0.004 * L, bevelThickness: 0.004 * L, bevelSegments: 1 })
      g.translate(0, 0.04 * L, 0)
      g.computeVertexNormals()
      const uv = new Float32Array(g.attributes.position.count * 2)
      const off = rand(0, 3)
      for (let v = 0; v < uv.length / 2; v++) {
        uv[v * 2] = g.attributes.position.getX(v) + off
        uv[v * 2 + 1] = g.attributes.position.getY(v) + off * 1.7
      }
      g.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
      const tone = rand(0.7, 1.05)
      paint(g, (q) => tone * (0.8 + fbm(q.x * 6, q.y * 2, i, 41) * 0.35) * (1 - clamp01((Math.hypot(q.x, q.y - 0.04 * L) / (R * L) - 0.8) * 3) * 0.4))
      F.geo(M.plaque, g, M4(), { uv: "keep" })
      g.dispose()
    }
    F.geo(M.rim, G("dbi-rim", () => new THREE.TorusGeometry(1, 0.05, 8, 48)), M4(0, 0.04 * L, 0.05 * L, 0, R * L, R * L, R * L * 0.8), { uv: "keep" })
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU
      F.sphere(M.rim, Math.cos(a) * (R - 0.03) * L, (0.04 + Math.sin(a) * (R - 0.03)) * L, 0.062 * L, 0.011 * L, 0.011 * L, 0.007 * L, 8)
    }

    // Hollows first, so the bone round them takes their grime.
    for (const s of [-1, 1]) {
      holes.push([s * 0.15, 0.075, 0.37, 0.055])
      holes.push([s * 0.105, 0.0, 0.58, 0.035])
      holes.push([s * 0.035, 0.03, 0.9, 0.022])
    }
    // Cranium and snout in one: broad behind the eyes, narrowing to a blunt muzzle, flat along the tooth row.
    const skull: Section[] = [
      { z: 0.07, y: 0.07, w: 0.1, h: 0.09 },
      { z: 0.12, y: 0.07, w: 0.18, h: 0.15 },
      { z: 0.22, y: 0.065, w: 0.22, h: 0.165, flat: 1 },
      { z: 0.32, y: 0.05, w: 0.2, h: 0.13, flat: 1 },
      { z: 0.44, y: 0.025, w: 0.155, h: 0.1, flat: 1 },
      { z: 0.58, y: 0.005, w: 0.125, h: 0.08, flat: 1 },
      { z: 0.72, y: -0.005, w: 0.11, h: 0.07, flat: 1 },
      { z: 0.85, y: -0.01, w: 0.095, h: 0.065, flat: 1 },
      { z: 0.94, y: -0.012, w: 0.075, h: 0.055, flat: 1 },
      { z: 0.99, y: -0.02, w: 0.04, h: 0.035, flat: 1 },
    ]
    bone(loft(skull, 32, 0.032, 3), M.bone)
    // The open hollows: dark ovals sunk into the bone, ragged with grime round them.
    for (const [x, y, zz, r] of holes) {
      const s = Math.sign(x)
      F.geo(M.void, G("dbi-hole", () => new THREE.SphereGeometry(1, 14, 10)), M4(x * L, y * L, zz * L, s * 0.5, r * 1.1 * L, r * L, r * 1.5 * L, -0.2), { uv: "keep" })
    }
    for (const s of [-1, 1]) {
      // A heavy brow over each socket and a cheekbone under it, and a ridge down the snout to the nostril.
      const brow = hornTube([new THREE.Vector3(s * 0.07, 0.15, 0.24), new THREE.Vector3(s * 0.15, 0.15, 0.33), new THREE.Vector3(s * 0.19, 0.12, 0.43), new THREE.Vector3(s * 0.15, 0.08, 0.5)], 0.045, 0.022, 14, 10).g
      bone(brow, M.bone, 1.05, 0.6)
      const cheek = hornTube([new THREE.Vector3(s * 0.21, 0.0, 0.14), new THREE.Vector3(s * 0.23, -0.02, 0.3), new THREE.Vector3(s * 0.17, -0.02, 0.48)], 0.04, 0.025, 12, 10).g
      bone(cheek, M.bone, 1, 0.6)
      const ridge = hornTube([new THREE.Vector3(s * 0.06, 0.07, 0.48), new THREE.Vector3(s * 0.05, 0.055, 0.7), new THREE.Vector3(s * 0.04, 0.045, 0.86)], 0.018, 0.012, 12, 8).g
      bone(ridge, M.bone, 1.05)
      // The horn: from behind the brow up and back, then out, its tip curling forward; ringed along its length.
      const horn = hornTube(
        [
          new THREE.Vector3(s * 0.12, 0.13, 0.16),
          new THREE.Vector3(s * 0.26, 0.24, 0.1),
          new THREE.Vector3(s * 0.4, 0.37, 0.08),
          new THREE.Vector3(s * 0.52, 0.5, 0.11),
          new THREE.Vector3(s * 0.57, 0.56, 0.2),
          new THREE.Vector3(s * 0.54, 0.58, 0.3),
        ],
        0.075,
        0.006,
        48,
        12,
        16
      )
      horn.g.applyMatrix4(S)
      paint(horn.g, (q) => {
        const t = clamp01(Math.hypot(q.x / L - s * 0.12, q.y / L - 0.13) / 0.75)
        const k = (0.62 + t * 0.4) * (0.85 + fbm(q.x * 6, q.y * 6, q.z * 6, 31) * 0.3)
        return [k, k * 0.93, k * 0.8]
      })
      // Grooves between the rings darker.
      const col = horn.g.attributes.color
      for (let v = 0; v < col.count; v++) {
        const k = 0.7 + horn.ring[v] * 0.45
        col.setXYZ(v, col.getX(v) * k, col.getY(v) * k, col.getZ(v) * k)
      }
      F.geo(M.horn, horn.g, M4(), { uv: "planar" })
      horn.g.dispose()
      // A spur back from the jaw's corner.
      bone(hornTube([new THREE.Vector3(s * 0.2, -0.07, 0.16), new THREE.Vector3(s * 0.27, -0.12, 0.08), new THREE.Vector3(s * 0.3, -0.19, 0.03)], 0.035, 0.004, 10, 8).g, M.horn, 0.85)
    }
    // Knobs down the crown.
    for (let i = 0; i < 4; i++) bone(hornTube([new THREE.Vector3(0, 0.2 - i * 0.02, 0.26 - i * 0.06), new THREE.Vector3(0, 0.26 - i * 0.03, 0.22 - i * 0.07)], 0.025, 0.004, 4, 6).g, M.horn, 0.9)

    // Teeth: ragged, leaning, some broken or gone, the fangs longest; yellowed toward the root.
    const tooth = (x: number, y: number, zz: number, len: number, down: boolean, rx: number) => {
      const g = new THREE.ConeGeometry(1, 1, 7, 3)
      g.translate(0, down ? -0.5 : 0.5, 0)
      const q = g.attributes.position
      // Each its own hook and girth, some blunt where they broke.
      const hook = rand(0.1, 0.7)
      const blunt = rand() < 0.25 ? rand(0.25, 0.5) : 0
      for (let i = 0; i < q.count; i++) {
        const t = down ? -q.getY(i) : q.getY(i)
        const r = 1 + blunt * t * 2
        q.setX(i, q.getX(i) * r + t * t * hook)
        q.setZ(i, q.getZ(i) * r * rand(0.95, 1.05))
      }
      g.computeVertexNormals()
      const girth = 0.012 * (0.7 + len * 7) * rand(0.75, 1.3)
      g.applyMatrix4(M4(x, y, zz, rand(-0.6, 0.6), girth, len * (blunt ? 0.7 : 1), girth * rand(0.8, 1.1), rx + rand(-0.35, 0.35), rand(-0.3, 0.3)))
      bone(g, M.tooth, 0.95, 0.1)
    }
    for (let i = 0; i < 10; i++) {
      const t = i / 9
      const zz = 0.34 + t * 0.6
      const half = 0.165 - t * 0.085
      for (const s of [-1, 1]) {
        if (rand() < 0.12) continue
        const fang = i === 2 || (i === 6 && s > 0)
        tooth(s * half + rand(-0.01, 0.01), -0.06 + t * 0.03, zz + rand(-0.015, 0.015), fang ? rand(0.085, 0.11) : rand(0.022, 0.07), true, 0)
      }
    }
    // The lower jaw, hinged under the cranium and hanging open: its own bone, with its own teeth.
    {
      const ja = (p.jaw * Math.PI) / 180
      const jaw: Section[] = [
        { z: 0.14, y: -0.1, w: 0.17, h: 0.05 },
        { z: 0.26, y: -0.1, w: 0.17, h: 0.055 },
        { z: 0.45, y: -0.095, w: 0.13, h: 0.04 },
        { z: 0.65, y: -0.09, w: 0.1, h: 0.035 },
        { z: 0.82, y: -0.085, w: 0.075, h: 0.03 },
        { z: 0.9, y: -0.085, w: 0.04, h: 0.022 },
      ]
      const g = loft(jaw, 24, 0.024, 9)
      const hinge = new THREE.Matrix4().makeTranslation(0, -0.1, 0.18).multiply(new THREE.Matrix4().makeRotationX(ja)).multiply(new THREE.Matrix4().makeTranslation(0, 0.1, -0.18))
      g.applyMatrix4(hinge)
      bone(g, M.bone, 0.9, 0.5)
      for (let i = 0; i < 9; i++) {
        const t = i / 8
        const zz = 0.32 + t * 0.5
        const half = 0.14 - t * 0.075
        for (const s of [-1, 1]) {
          if (rand() < 0.15) continue
          const v = new THREE.Vector3(s * half, -0.07, zz).applyMatrix4(hinge)
          tooth(v.x, v.y, v.z, rand(0.02, 0.055) * (i === 1 ? 1.7 : 1), false, ja)
        }
      }
    }
  },
  { bone: "innBone", horn: "innBone", tooth: "innBone", plaque: "innShield", rim: "iron" }
)
