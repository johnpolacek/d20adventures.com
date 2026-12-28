import * as THREE from "three"
import { z } from "zod"
import { archOutline, beam, cyl, Frame, M4, TAU } from "../kit/geometry"
import { defineBuilder, num, size } from "./types"

// The Iron Forge-Span: an octagonal dwarven basalt fighting platform and arched stone bridge
// suspended over a glowing subterranean molten foundry chasm.

const OCT = 8
const OCT_PHASE = Math.PI / 8

function octCorner(r: number, i: number): [number, number] {
  const a = OCT_PHASE + (i * TAU) / OCT
  return [Math.cos(a) * r, Math.sin(a) * r]
}

export const forgePlatform = defineBuilder(
  z.object({ radius: size(30).default(9.6) }).strict(),
  (ctx, p) => {
    const { b, M } = ctx
    const F = new Frame(b, new THREE.Matrix4())
    const R = p.radius

    // Main octagonal basalt flagstone deck (bottom at -0.6, top flush at y = 0)
    cyl(b, M.arenaFloor, 0, -0.6, 0, R * 0.98, R, 0.6, OCT, { ry: OCT_PHASE })
    // Heavy chamfered ashlar masonry apron & deep stone foundation descending into the chasm
    cyl(b, M.ashlar, 0, -2.6, 0, R * 0.88, R * 0.96, 2.0, OCT, { ry: OCT_PHASE })
    cyl(b, M.basalt, 0, -14.6, 0, R * 0.74, R * 0.86, 12.0, OCT, { ry: OCT_PHASE })

    // 8 radial weathered bronze inlay ribs
    for (let i = 0; i < OCT; i++) {
      const a = OCT_PHASE + (i * TAU) / OCT
      const cx = Math.cos(a) * (R * 0.62)
      const cz = Math.sin(a) * (R * 0.62)
      F.box(M.bronze, cx, 0.014, cz, R * 0.56, 0.028, 0.13, -a)
    }

    // Triple concentric bronze runic rings (flattened beveled inlays flush in the basalt deck)
    const mFlat = new THREE.Matrix4().makeRotationX(Math.PI / 2)
    for (const [rad, tube, y] of [
      [1.35, 0.06, 0.008],
      [2.18, 0.08, 0.01],
      [3.48, 0.11, 0.012],
    ] as const) {
      const g = new THREE.TorusGeometry(rad, tube, 8, 48)
      b.add(g, M.bronze, M4(0, y, 0, 0, 1, 0.28, 1).multiply(mFlat))
      g.dispose()
    }

    // 8 smooth carved bronze rune medallions between mid and outer rings
    for (let i = 0; i < OCT; i++) {
      const a = (i * TAU) / OCT
      cyl(b, M.bronze, Math.cos(a) * 2.83, 0.0, Math.sin(a) * 2.83, 0.36, 0.34, 0.035, 24)
      cyl(b, M.slab, Math.cos(a) * 2.83, 0.018, Math.sin(a) * 2.83, 0.24, 0.24, 0.024, 24)
    }

    // Segmented perimeter stone curbstone masonry & 8 corner bollards + cantilevered corbels
    for (let i = 0; i < OCT; i++) {
      const [x1, z1] = octCorner(R * 0.92, i)
      const [x2, z2] = octCorner(R * 0.92, (i + 1) % OCT)
      const mx = (x1 + x2) / 2
      const mz = (z1 + z2) / 2
      const segLen = Math.hypot(x2 - x1, z2 - z1)
      const yaw = Math.atan2(x2 - x1, z2 - z1)
      const isNorth = mz < -R * 0.72

      // Corner bollard plinth (stepped stone masonry, top at y = 0.64)
      F.box(M.ashlar, x1, 0.27, z1, 0.98, 0.54, 0.98, OCT_PHASE + (i * TAU) / OCT)
      F.box(M.slab, x1, 0.59, z1, 1.12, 0.11, 1.12, OCT_PHASE + (i * TAU) / OCT)
      // Cantilevered stone corbel ribs under each corner
      const ca = OCT_PHASE + (i * TAU) / OCT
      const cf = new Frame(b, M4(x1 * 0.98, -0.4, z1 * 0.98, -ca))
      cf.box(M.ashlar, -0.15, -0.6, 0, 0.92, 1.2, 0.68)
      cf.box(M.basalt, -0.35, -1.8, 0, 0.68, 1.4, 0.58)
      cf.box(M.basalt, -0.55, -3.2, 0, 0.48, 1.6, 0.48)

      if (!isNorth) {
        // Segmented coping stone blocks along the chasm edge
        const blocks = 4
        const bw = (segLen * 0.86) / blocks
        for (let k = 0; k < blocks; k++) {
          const t = (k + 0.5) / blocks - 0.5
          const bx = mx + (x2 - x1) * t * 0.86
          const bz = mz + (z2 - z1) * t * 0.86
          F.box(M.ashlar, bx, 0.17, bz, 0.54, 0.34, bw - 0.05, yaw)
          F.box(M.slab, bx, 0.37, bz, 0.62, 0.09, bw - 0.03, yaw)
        }
        ctx.footprint(mx, mz, 0.35, segLen * 0.46, yaw, undefined, 1.2)
      }
    }

    // Three recessed iron floor grates with rich glowing ember-coal pits underneath
    const grates: [number, number, number, number][] = [
      [-4.8, 0.2, 1.35, 1.95],
      [4.8, -0.2, 1.35, 1.95],
      [0.0, -4.7, 1.85, 1.1],
    ]
    for (const [gx, gz, gw, gd] of grates) {
      // Glowing textured ember-coal bed recessed just below the iron grate
      F.box(M.emberPit, gx, -0.02, gz, gw - 0.06, 0.04, gd - 0.06)
      // Beveled heavy iron frame
      F.box(M.iron, gx, 0.028, gz - gd / 2, gw + 0.16, 0.06, 0.11)
      F.box(M.iron, gx, 0.028, gz + gd / 2, gw + 0.16, 0.06, 0.11)
      F.box(M.iron, gx - gw / 2, 0.028, gz, 0.11, 0.06, gd + 0.12)
      F.box(M.iron, gx + gw / 2, 0.028, gz, 0.11, 0.06, gd + 0.12)
      const nBars = Math.max(4, Math.round(gd / 0.26))
      for (let k = 0; k < nBars; k++) {
        const zOff = ((k + 0.5) / nBars - 0.5) * (gd - 0.18)
        F.box(M.iron, gx, 0.032, gz + zOff, gw - 0.04, 0.04, 0.055)
      }
      for (const sx of [-gw * 0.26, 0, gw * 0.26]) {
        F.box(M.iron, gx + sx, 0.024, gz, 0.05, 0.035, gd - 0.06)
      }
    }
  }
)

export const forgePillar = defineBuilder(
  z.object({ height: size(12).default(3.9), radius: size(2).default(0.54) }).strict(),
  (ctx, p) => {
    const { b, M } = ctx
    const F = new Frame(b, new THREE.Matrix4())
    const r = p.radius
    const h = p.height

    // Multi-stepped octagonal basalt plinth
    cyl(b, M.slab, 0, 0, 0, r * 1.5, r * 1.4, 0.3, OCT, { ry: OCT_PHASE })
    cyl(b, M.ashlar, 0, 0.3, 0, r * 1.32, r * 1.2, 0.26, OCT, { ry: OCT_PHASE })
    cyl(b, M.slab, 0, 0.56, 0, r * 1.14, r * 1.08, 0.1, OCT, { ry: OCT_PHASE })
    // Main chamfered octagonal shaft (cool dark mottled basalt)
    const shaftH = h - 1.18
    cyl(b, M.basalt, 0, 0.66, 0, r * 1.0, r * 0.95, shaftH, OCT, { ry: OCT_PHASE })
    // Three hammered iron binding bands with subtle chamfered bronze trim and crisp rivets
    for (const frac of [0.22, 0.52, 0.8]) {
      const y = 0.66 + shaftH * frac
      cyl(b, M.iron, 0, y - 0.085, 0, r * 1.045, r * 1.045, 0.17, OCT, { ry: OCT_PHASE })
      cyl(b, M.bronze, 0, y + 0.085, 0, r * 1.06, r * 1.06, 0.025, OCT, { ry: OCT_PHASE })
      cyl(b, M.bronze, 0, y - 0.105, 0, r * 1.06, r * 1.06, 0.025, OCT, { ry: OCT_PHASE })
      for (let i = 0; i < OCT; i++) {
        const a = (i * TAU) / OCT
        F.sphere(M.iron, Math.cos(a) * (r * 1.02), y, Math.sin(a) * (r * 1.02), 0.022, 0.022, 0.022, 6)
      }
    }
    // Stepped dwarven capital (matching cool stone cap, never flat black)
    cyl(b, M.ashlar, 0, h - 0.52, 0, r * 1.06, r * 1.26, 0.28, OCT, { ry: OCT_PHASE })
    cyl(b, M.slab, 0, h - 0.24, 0, r * 1.32, r * 1.4, 0.24, OCT, { ry: OCT_PHASE })

    ctx.footprint(0, 0, r * 1.3, r * 1.3, 0, undefined, h)
  }
)

export const forgeAnvil = defineBuilder(z.object({}).strict(), (ctx) => {
  const { b, M } = ctx
  const F = new Frame(b, new THREE.Matrix4())
  // Chiseled two-tier stone masonry pedestal
  F.box(M.ashlar, 0, 0.2, 0, 1.42, 0.4, 0.92)
  F.box(M.slab, 0, 0.45, 0, 1.28, 0.12, 0.8)
  // Forged steel anvil: stepped feet, narrow waist, broad specular face, square heel & tapered horn
  F.box(M.iron, 0, 0.58, 0, 0.96, 0.14, 0.54)
  F.box(M.iron, 0, 0.76, 0, 0.58, 0.24, 0.34)
  F.box(M.steel, -0.06, 0.96, 0, 0.98, 0.18, 0.44)
  F.box(M.steel, -0.64, 0.99, 0, 0.22, 0.12, 0.34)
  const horn = new THREE.ConeGeometry(0.17, 0.58, 12)
  b.add(horn, M.steel, M4(0.68, 0.96, 0, 0, 1, 1, 1, 0, -Math.PI / 2))
  horn.dispose()
  ctx.footprint(0, 0, 0.72, 0.48, 0, undefined, 1.1)
})

export const forgeBridge = defineBuilder(
  z.object({ length: size(40).default(16), width: size(16).default(5.4) }).strict(),
  (ctx, p) => {
    const { b, M } = ctx
    const F = new Frame(b, new THREE.Matrix4())
    const L = p.length
    const W = p.width

    // Bridge road deck extending along -z from z = 0 to z = -L
    F.box(M.arenaFloor, 0, -0.25, -L / 2, W, 0.5, L)
    // Heavy side parapet walls with carved coping stones & crenellated piers
    for (const s of [-1, 1]) {
      const px = s * (W / 2 + 0.34)
      F.box(M.ashlar, px, 0.34, -L / 2, 0.68, 0.88, L)
      F.box(M.slab, px, 0.82, -L / 2, 0.78, 0.12, L)
      for (let z = -1.4; z > -L + 1; z -= 2.3) {
        F.box(M.ashlar, px, 1.06, z, 0.72, 0.36, 1.05)
        F.box(M.slab, px, 1.28, z, 0.8, 0.08, 1.12)
      }
      ctx.footprint(px, -L / 2, 0.42, L / 2, 0, undefined, 1.3)
    }

    // Deep arched stone masonry piers spanning the glowing chasm beneath the bridge
    for (const s of [-1, 1]) {
      F.box(M.basalt, s * (W / 2 - 0.1), -5.0, -2.0, 0.9, 10.0, 3.0)
      F.box(M.basalt, s * (W / 2 - 0.1), -5.0, -L + 2.0, 0.9, 10.0, 3.0)
    }
    F.box(M.ashlar, 0, -1.6, -L / 2, W + 0.5, 2.2, L - 5.0)

    // Monumental dwarven portal arch with grounded stone-course piers, carved moldings & deep recessed vaulted hall
    const gz = -L
    for (const s of [-1, 1]) {
      F.box(M.slab, s * (W / 2 + 1.15), -1.2, gz, 2.3, 17.6, 2.6)
      F.box(M.ashlar, s * (W / 2 + 1.15), 7.65, gz, 2.7, 0.5, 2.95)
      F.box(M.ashlar, s * (W / 2 + 1.15), 0.45, gz, 2.6, 0.9, 2.9)
      F.box(M.ashlar, s * (W / 2 + 1.15), 4.0, gz, 2.55, 0.35, 2.85)
      F.box(M.slab, s * (W / 2 + 5.8), -1.2, gz - 0.4, 2.0, 17.6, 2.2)
      F.box(M.ashlar, s * (W / 2 + 5.8), 7.65, gz - 0.4, 2.4, 0.5, 2.6)
      F.box(M.slab, s * (W / 2 + 3.5), 6.5, gz - 0.4, 3.2, 2.0, 2.2)
      F.box(M.ashlar, s * (W / 2 + 3.5), 7.65, gz - 0.4, 3.6, 0.45, 2.5)
    }
    F.box(M.slab, 0, 6.75, gz, W + 4.9, 1.9, 2.6)
    F.box(M.ashlar, 0, 7.85, gz, W + 5.6, 0.48, 3.0)
    F.box(M.ashlar, 0, 5.75, gz, W + 3.2, 0.28, 2.8)
    // Recessed vaulted dwarven hall beyond the portal (enclosed colonnade chamber lit by warm braziers)
    F.box(M.arenaFloor, 0, -0.25, gz - 6.5, W + 5.0, 0.5, 13.0)
    F.box(M.basalt, 0, 7.6, gz - 6.5, W + 6.0, 0.8, 13.0)
    F.box(M.basalt, 0, 3.6, gz - 12.6, W + 6.0, 8.0, 1.0)
    for (const s of [-1, 1]) {
      F.box(M.slab, s * (W / 2 + 1.2), 3.7, gz - 5.5, 1.6, 7.4, 1.6)
      F.box(M.ashlar, s * (W / 2 + 1.2), 7.4, gz - 5.5, 1.9, 0.4, 1.9)
      F.box(M.slab, s * (W / 2 + 1.2), 3.7, gz - 10.5, 1.6, 7.4, 1.6)
    }
    F.box(M.slab, 0, 6.9, gz - 5.5, W + 4.0, 1.1, 1.7)
    F.box(M.slab, 0, 6.9, gz - 10.5, W + 4.0, 1.1, 1.7)
    ctx.footprint(0, gz - 0.5, W / 2 + 1.5, 1.2, 0, undefined, 7.5)
  }
)

function cragRock(rand: () => number, detail = 2): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail)
  const pos = g.attributes.position
  const key = new Map<string, number>()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const k = `${Math.round(x * 100)},${Math.round(y * 100)},${Math.round(z * 100)}`
    let s = key.get(k)
    if (s === undefined) {
      s = 0.72 + rand() * 0.56
      key.set(k, s)
    }
    pos.setXYZ(i, x * s, y * s, z * s)
  }
  g.computeVertexNormals()
  return g
}

export const forgeCavern = defineBuilder(
  z.object({ depth: num(3, 24).default(4.2) }).strict(),
  (ctx) => {
    const { b, M } = ctx
    const F = new Frame(b, new THREE.Matrix4())

    // Massive 3D vaulted stone arch spanning the center-right molten chasm & anchoring the hanging chain
    const vaultArch = (() => {
      const outer = archOutline(14.5, 17.0, false)
      const inner = archOutline(10.6, 13.4, false)
      const shape = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, y)))
      shape.holes.push(new THREE.Path(inner.map(([x, y]) => new THREE.Vector2(x, y))))
      return new THREE.ExtrudeGeometry(shape, { depth: 2.4, bevelEnabled: false, curveSegments: 24 })
    })()
    b.add(vaultArch, M.basalt, M4(8.8, -3.5, -16.8, -0.22))
    vaultArch.dispose()

    // Single hero 3D hanging iron chain & cast-iron counterweight sphere anchored to the vaulted arch
    const [cx, cz, cy] = [6.8, -11.8, 5.6]
    beam(b, M.iron, [cx, 13.8, cz], [cx, cy, cz], 0.08, 6)
    for (let y = cy + 0.55; y < 13.5; y += 0.52) {
      F.box(M.iron, cx, y, cz, 0.26, 0.32, 0.1, (y * 2.1) % TAU)
    }
    F.sphere(M.iron, cx, cy - 0.68, cz, 0.86, 0.86, 0.86, 16)
    cyl(b, M.bronze, cx, cy - 0.76, cz, 0.92, 0.92, 0.14, 18)

    // Smooth curved 12-segment catenary chain draped from the arch rib to the hanging weight
    const nSeg = 12
    const x0 = 2.6
    const y0 = 11.8
    const z0 = -15.6
    const x1 = cx
    const y1 = 8.4
    const z1 = cz
    for (let i = 0; i < nSeg; i++) {
      const t0 = i / nSeg
      const t1 = (i + 1) / nSeg
      const sag0 = -2.2 * Math.sin(Math.PI * t0)
      const sag1 = -2.2 * Math.sin(Math.PI * t1)
      const p0: [number, number, number] = [x0 + (x1 - x0) * t0, y0 + (y1 - y0) * t0 + sag0, z0 + (z1 - z0) * t0]
      const p1: [number, number, number] = [x0 + (x1 - x0) * t1, y0 + (y1 - y0) * t1 + sag1, z0 + (z1 - z0) * t1]
      beam(b, M.iron, p0, p1, 0.065, 6)
      F.box(M.iron, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2, 0.22, 0.22, 0.1, i * 1.1)
    }
  }
)

export const FORGESPAN = {
  forgePlatform,
  forgePillar,
  forgeAnvil,
  forgeBridge,
  forgeCavern,
}
