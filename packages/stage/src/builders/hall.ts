import * as THREE from "three"
import { z } from "zod"
import { arcPts, beam, Frame, G, M4, type Vec2 } from "../kit/geometry"
import { type BuildCtx, defineBuilder, num, size } from "./types"

// A round hall's parts (the Black Market's auction house): a curved wall with arched niches and doors, a gallery that
// follows it, a half-round stage, and a speaker's stone lectern with a gavel.

// Angles are in degrees round the origin: 0 points to +z, 90 to +x. A point at angle a and radius r is (sin a, cos a) * r.
const DEG = Math.PI / 180
const at = (a: number, r: number): Vec2 => [Math.sin(a * DEG) * r, Math.cos(a * DEG) * r]
// Spans of an arc from `from` to `to` degrees, cut out where `gaps` stand ([angle, width in metres]).
function spans(from: number, to: number, r: number, gaps: [number, number][]) {
  const cuts = gaps.map(([a, w]) => [a - w / 2 / r / DEG, a + w / 2 / r / DEG]).sort((p, q) => p[0] - q[0])
  const out: [number, number][] = []
  let a = from
  for (const [g0, g1] of cuts) {
    if (g0 > a) out.push([a, Math.min(g0, to)])
    a = Math.max(a, g1)
  }
  if (a < to) out.push([a, to])
  return out
}
// A ring sector in the XZ plane between radii r0 and r1, from a0 to a1, as a flat outline for `shape` (laid with pitch
// -90, so its second coordinate is -z).
function sector(r0: number, r1: number, a0: number, a1: number, n = 32): Vec2[] {
  const outer: Vec2[] = []
  const inner: Vec2[] = []
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n
    const [x1, z1] = at(a, r1)
    const [x0, z0] = at(a, r0)
    outer.push([x1, -z1])
    inner.push([x0, -z0])
  }
  return [...outer, ...inner.reverse()]
}

// A span of gathered damask follows the balcony. The hem and its piping use the
// same curve, so the metal thread stays on the lowest fold around the whole arc.
function valance(F: Frame, M: BuildCtx["M"], r: number, y: number, start: number, end: number) {
  const cols = 32
  const cloth = new THREE.PlaneGeometry(1, 1, cols, 18)
  const { position, uv } = cloth.attributes
  const hem: THREE.Vector3[] = []
  for (let i = 0; i < position.count; i++) {
    const u = 1 - uv.getX(i)
    const v = 1 - uv.getY(i)
    const sag = 4 * u * (1 - u)
    const pleat = Math.sin(v * 17 + Math.sin(u * 6)) * 0.045
    const [x, z] = at(start + u * (end - start), r - 0.1 - sag * (0.09 + pleat))
    const h = y - 0.05 - v * (0.1 + sag * 0.51)
    position.setXYZ(i, x, h, z)
    if (v === 1) hem.push(new THREE.Vector3(x, h, z))
  }
  cloth.computeVertexNormals()
  F.geo(M.velvet, cloth, M4(), { uv: "keep" })
  cloth.dispose()
  for (let i = 1; i < hem.length; i++) beam(F.b, M.trim, hem[i - 1], hem[i], 0.022, 8)
  const [x, z] = at(start, r - 0.13)
  F.sphere(M.trim, x, y - 0.12, z, 0.092, 0.13, 0.092, 10)
  F.lathe(M.trim, x, y - 0.43, z, [[0, 0], [0.055, 0.02], [0.017, 0.16], [0.04, 0.2], [0.025, 0.25]], 10)
}

// Stand the lamps proud of the curved wall. The backs of the stock niches
// sit behind the chord between wall segments.
function hoodedLamp(f: Frame, M: BuildCtx["M"], y: number, width: number, height: number) {
  const r = width / 2
  const spring = height - r
  f.shape(M.niche, [...arcPts(0, spring, r, 0, Math.PI, 24), [-r, 0], [r, 0]], 0.014, M4(0, y, 0.03))
  for (let i = -2; i <= 2; i++) {
    const x = i * width / 6
    f.cyl(M.brass, x, y, 0.059, 0.012, 0.012, spring + Math.sqrt(r * r - x * x), 6)
  }
  for (const s of [-1, 1]) {
    f.cyl(M.brass, s * r, y, 0.096, 0.027, 0.027, spring, 10)
    f.box(M.trim, s * (r + 0.05), y + spring, 0.08, 0.23, 0.14, 0.23)
  }
  f.geo(M.brass, G(`lamp-arch-${r}`, () => new THREE.TorusGeometry(r, 0.027, 8, 24, Math.PI)), M4(0, y + spring, 0.096))
  const h = y + height * 0.42
  f.box(M.brass, 0, h - 0.065, 0.18, 0.04, 0.055, 0.36)
  f.lathe(M.brass, 0, h - 0.27, 0.32, [[0, 0], [0.045, 0.07], [0.027, 0.12], [0.17, 0.27], [0.18, 0.3], [0, 0.3]], 12)
  f.lathe(M.brass, 0, h + 0.33, 0.32, [
    [0, 0], [0.247, 0], [0.247, 0.044], [0.21, 0.05], [0.063, 0.204], [0.03, 0.31], [0, 0.33],
  ], 12)
  f.cyl(M.trim, 0, h + 0.374, 0.32, 0.24, 0.223, 0.018, 12)
  f.sphere(M.lamp, 0, h + 0.17, 0.32, 0.08, 0.13, 0.08)
  // A wash on the arch behind the cage, with the brasswork in silhouette.
  f.geo(M.halo, G("hall-halo", () => new THREE.PlaneGeometry(1, 1)), M4(0, h + 0.17, 0.09, 0, 1.62, 1.94, 1), { uv: "keep" })
  for (const s of [-1, 1]) {
    for (const z of [0.23, 0.41]) f.cyl(M.brass, s * 0.125, h, z, 0.02, 0.02, 0.34, 8)
    f.cyl(M.brass, s * 0.047, h, 0.464, 0.008, 0.008, 0.34, 6)
  }
}

// A curved wall of radius `radius` round the origin, its inner face toward the centre, from `from` to `to` degrees:
// dressed stone with a plinth and a cornice, arched niches with a lamp in each every `niche` degrees, and doorways
// (`doors`, [angle, width]) that walks pass through.
export const rotunda = defineBuilder(
  z
    .object({
      radius: size(100),
      from: num(-360, 360),
      to: num(-360, 360),
      height: size(40),
      thickness: size(3).default(0.5),
      lanterns: z.boolean().optional(),
      niche: num(0, 180).default(0),
      nicheSize: z.tuple([size(10), size(10)]).default([1.4, 2.6]),
      nicheSill: num(0, 20).default(0.9),
      nicheLevels: z.array(num(0, 40)).max(4).default([]),
      doors: z
        .array(z.tuple([num(-360, 360), size(10)]))
        .max(6)
        .default([]),
      doorHeight: size(10).default(3.2),
      cornice: num(0, 40).optional(),
    })
    .strict(),
  (ctx, p) => {
    const { b, M } = ctx
    const F = new Frame(b, new THREE.Matrix4())
    const r = p.radius
    const T = p.thickness
    const segs = Math.max(8, Math.round((Math.abs(p.to - p.from) * DEG * r) / 0.8))
    // The shell: a thick ring, full height between doors, and over each door a lintel.
    const solid = spans(p.from, p.to, r, p.doors)
    for (const [a0, a1] of solid) {
      const n = Math.max(2, Math.round((segs * (a1 - a0)) / (p.to - p.from)))
      F.shape(M.wall, sector(r, r + T, a0, a1, n), p.height, M4(0, 0, 0, 0, 1, 1, 1, -Math.PI / 2))
      // Footprints along the wall, a short rect per step.
      for (let i = 0; i < n; i++) {
        const a = a0 + ((a1 - a0) * (i + 0.5)) / n
        const len = ((a1 - a0) / n) * DEG * (r + T / 2)
        const [x, zz] = at(a, r + T / 2)
        ctx.footprint(x, zz, len / 2 + 0.02, T / 2 + 0.03, a * DEG, undefined, p.height)
      }
      // Plinth and cornice run round the inner face.
      F.shape(M.trim, sector(r - 0.12, r, a0, a1, n), 0.4, M4(0, 0, 0, 0, 1, 1, 1, -Math.PI / 2))
    }
    for (const [a, w] of p.doors) {
      const da = w / 2 / r / DEG
      F.shape(M.wall, sector(r, r + T, a - da, a + da, 6), p.height - p.doorHeight, M4(0, p.doorHeight, 0, 0, 1, 1, 1, -Math.PI / 2))
      // A moulded arch over the door, its jambs, and anchors a step either side for walks.
      const [x, zz] = at(a, r - 0.02)
      const frame = new Frame(b, M4(x, 0, zz, a * DEG + Math.PI))
      frame.geo(
        M.trim,
        G(`hall-door-${w}`, () => new THREE.TorusGeometry(w / 2 + 0.12, 0.12, 6, 20, Math.PI)),
        M4(0, p.doorHeight - w / 2, 0),
        { uv: "keep" }
      )
      for (const s of [-1, 1]) frame.box(M.trim, s * (w / 2 + 0.12), (p.doorHeight - w / 2) / 2, 0, 0.26, p.doorHeight - w / 2, 0.3)
      const [ix, iz] = at(a, r - 0.8)
      const [ox, oz] = at(a, r + T + 0.8)
      ctx.anchor("door", ix, 0, iz)
      ctx.anchor("door", ox, 0, oz)
    }
    if (p.cornice !== undefined) {
      for (const [a0, a1] of solid) F.shape(M.trim, sector(r - 0.22, r, a0, a1, 24), 0.22, M4(0, p.cornice, 0, 0, 1, 1, 1, -Math.PI / 2))
      for (const [a, w] of p.doors) {
        const da = w / 2 / r / DEG
        F.shape(M.trim, sector(r - 0.22, r, a - da, a + da, 4), 0.22, M4(0, p.cornice, 0, 0, 1, 1, 1, -Math.PI / 2))
      }
    }
    // Arched niches, dark inside, with a pilaster between each and a lamp glowing in the back of each.
    if (p.niche > 0) {
      const [nw, nh] = p.nicheSize
      const levels = p.nicheLevels.length ? p.nicheLevels : [p.nicheSill]
      const n = Math.floor((p.to - p.from) / p.niche)
      for (let i = 0; i <= n; i++) {
        const a = p.from + (p.to - p.from - n * p.niche) / 2 + i * p.niche
        if (p.doors.some(([d, w]) => Math.abs(a - d) * DEG * r < w / 2 + nw / 2 + 0.3)) continue
        // At the ends of the horseshoe, mount the whole arch on the
        // straight return, clear of the joint and the buyer by the exit.
        const end = p.lanterns && (a === p.from || a === p.to)
        const [x, zz] = at(a, r - (end ? 0.14 : 0))
        const f = new Frame(b, M4(x, 0, zz, a * DEG + Math.PI))
        if (end) f.m.multiply(M4((i === 0 ? 1 : -1) * nw, 0, 0))
        for (const y0 of levels) {
          // The niche: a dark round-headed recess, its frame, a sill.
          const arch = [...arcPts(0, nh - nw / 2, nw / 2, 0, Math.PI, 14), [-nw / 2, 0] as Vec2, [nw / 2, 0] as Vec2]
          f.shape(M.niche, arch, 0.02, M4(0, y0, -0.02))
          f.geo(
            M.trim,
            G(`hall-niche-${nw}`, () => new THREE.TorusGeometry(nw / 2 + 0.06, 0.06, 5, 16, Math.PI)),
            M4(0, y0 + nh - nw / 2, 0.02),
            { uv: "keep" }
          )
          for (const s of [-1, 1]) f.box(M.trim, s * (nw / 2 + 0.06), y0 + (nh - nw / 2) / 2, 0.02, 0.12, nh - nw / 2, 0.1)
          f.box(M.trim, 0, y0 - 0.05, 0.08, nw + 0.3, 0.1, 0.24)
          if (p.lanterns) {
            hoodedLamp(f, M, y0, nw, nh)
            continue
          }
          // A lamp on a bracket in the niche: a brass cup and a glowing globe.
          f.cyl(M.brass, 0, y0 + nh * 0.42, 0.12, 0.07, 0.1, 0.06, 10)
          f.sphere(M.lamp, 0, y0 + nh * 0.42 + 0.14, 0.12, 0.09, 0.11, 0.09, 12)
        }
        // A pilaster halfway to the next niche.
        if (i < n) {
          const [px, pz] = at(a + p.niche / 2, r)
          const pf = new Frame(b, M4(px, 0, pz, (a + p.niche / 2) * DEG + Math.PI))
          pf.box(M.trim, 0, p.height / 2, 0.06, 0.5, p.height, 0.14)
        }
      }
    }
  },
  { wall: "stone", trim: "stoneTrim", niche: "dark", lamp: "lamp", brass: "brass", halo: "lamp" }
)

// A gallery following a curved wall of radius `radius` at height `level`, from `from` to `to` degrees, `depth` deep: a
// deck, a moulded fascia with carved brackets under it, and a balustrade of turned balusters with a handrail.
export const ringGallery = defineBuilder(
  z
    .object({
      radius: size(100),
      from: num(-360, 360),
      to: num(-360, 360),
      level: num(0, 40),
      depth: size(6).default(1.5),
      rail: size(2).default(1.0),
      swags: z.boolean().optional(),
      spacing: size(1).default(0.2),
      brackets: num(0, 30).default(8),
    })
    .strict(),
  (ctx, p) => {
    const { b, M } = ctx
    const F = new Frame(b, new THREE.Matrix4())
    const r1 = p.radius
    const r0 = r1 - p.depth
    const n = Math.max(8, Math.round(((p.to - p.from) * DEG * r1) / 0.6))
    const lay = (y: number) => M4(0, y, 0, 0, 1, 1, 1, -Math.PI / 2)
    F.shape(M.deck, sector(r0, r1, p.from, p.to, n), 0.1, lay(p.level))
    F.shape(M.case, sector(r0 - 0.03, r1, p.from, p.to, n), 0.36, lay(p.level - 0.1))
    F.shape(M.trim, sector(r0 - 0.08, r0 + 0.1, p.from, p.to, n), 0.08, lay(p.level - 0.04))
    F.shape(M.trim, sector(r0 - 0.06, r0 + 0.1, p.from, p.to, n), 0.06, lay(p.level - 0.46))
    if (p.swags) {
      const count = Math.ceil((p.to - p.from) / 15)
      const step = (p.to - p.from) / count
      for (let i = 0; i < count; i++) valance(F, M, r0, p.level, p.from + step * i, p.from + step * (i + 1))
    }
    // The balustrade.
    const rr = r0 + 0.07
    for (let i = 0; i < n; i++) {
      const a0 = p.from + ((p.to - p.from) * i) / n
      const a1 = p.from + ((p.to - p.from) * (i + 1)) / n
      const [x0, z0] = at(a0, rr)
      const [x1, z1] = at(a1, rr)
      beam(b, M.case, [x0, p.level + 0.08, z0], [x1, p.level + 0.08, z1], 0.045, 4)
      beam(b, M.case, [x0, p.level + p.rail, z0], [x1, p.level + p.rail, z1], 0.07, 6)
      beam(b, M.trim, [x0, p.level + p.rail + 0.065, z0], [x1, p.level + p.rail + 0.065, z1], 0.025, 4)
    }
    const baluster: Vec2[] = [
      [0.035, 0],
      [0.035, 0.05],
      [0.02, 0.09],
      [0.045, 0.3],
      [0.05, 0.42],
      [0.022, 0.6],
      [0.03, 0.68],
      [0.035, p.rail - 0.1],
    ]
    const nb = Math.round(((p.to - p.from) * DEG * rr) / p.spacing)
    for (let i = 0; i <= nb; i++) {
      const [x, zz] = at(p.from + ((p.to - p.from) * i) / nb, rr)
      F.lathe(M.case, x, p.level + 0.1, zz, baluster, 8)
    }
    // Carved brackets under the deck at the wall.
    if (p.brackets > 0) {
      const nk = Math.max(1, Math.round((p.to - p.from) / p.brackets))
      for (let i = 0; i <= nk; i++) {
        const a = p.from + ((p.to - p.from) * i) / nk
        const [x, zz] = at(a, r1)
        const f = new Frame(b, M4(x, 0, zz, a * DEG + Math.PI))
        f.shape(
          M.case,
          [
            [0, 0],
            [p.depth * 0.75, 0],
            [p.depth * 0.18, -0.9],
            [0, -0.9],
          ],
          0.16,
          M4(0.08, p.level - 0.1, 0, Math.PI / 2)
        )
      }
    }
  },
  { deck: "oak", case: "oakDark", trim: "gilt" }
)

// A half-round stage against a wall, its straight back on z = 0 and its curved front toward +z: a stone drum with a
// moulded nosing and a carved frieze, a rug on top, and stairs at both ends. Solid to walks.
export const dais = defineBuilder(
  z.object({ radius: size(20), height: size(3).default(0.7), stairs: z.boolean().default(true) }).strict(),
  (ctx, p) => {
    const { b, M } = ctx
    const F = new Frame(b, new THREE.Matrix4())
    const r = p.radius
    const h = p.height
    const lay = (y: number) => M4(0, y, 0, 0, 1, 1, 1, -Math.PI / 2)
    // The front half-disc runs from -90 to 90 degrees round +z.
    const disc = (rad: number): Vec2[] => [[-rad, 0], ...arcPts(0, 0, rad, Math.PI, 0, 40).map(([x, y]) => [x, -y] as Vec2), [rad, 0]]
    F.shape(M.stone, disc(r), h - 0.1, lay(0))
    F.shape(M.trim, disc(r + 0.08), 0.1, lay(h - 0.1))
    F.shape(M.trim, disc(r + 0.06), 0.16, lay(0))
    // A frieze band of darker panels round the drum.
    F.shape(M.frieze, disc(r + 0.015), 0.22, lay(h * 0.45))
    F.shape(M.top, disc(r - 0.25), 0.012, lay(h))
    if (p.stairs)
      for (const s of [-1, 1]) {
        const steps = Math.max(2, Math.round(h / 0.17))
        for (let i = 0; i < steps; i++) {
          const hy = (h * (i + 1)) / steps
          F.box(M.stone, s * (r + 0.2 + (steps - 1 - i) * 0.3), hy / 2, 0.6, 0.32, hy, 1.1)
        }
      }
    ctx.footprint(0, r * 0.45, r, r * 0.45, 0, h)
    ctx.circle(0, 0, r * 0.98, h)
  },
  { stone: "stone", trim: "stoneTrim", frieze: "stoneDark", top: "velvet" }
)

// Under the gavel the two contact patches are much smaller than a room
// shadow texel. Bake their occlusion and warm falloff into the block face.
function soundingBoard() {
  const disc = new THREE.RingGeometry(0, 0.096, 64, 28)
  const { position } = disc.attributes
  const color = []
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const y = position.getY(i)
    const contact = Math.hypot(Math.abs(x) - 0.046, y)
    const shadow = Math.hypot(Math.max(0, Math.abs(x - 0.008) - 0.052), y + 0.02)
    const light = (1 - 0.96 * Math.exp(-((contact / 0.016) ** 2))) * (1 - 0.982 * Math.exp(-((shadow / 0.044) ** 2)))
    color.push(light * 1.8, light * 1.05, light * 0.65)
  }
  disc.setAttribute("color", new THREE.Float32BufferAttribute(color, 3))
  return disc
}

// The auctioneer's working surface. The gavel rests on two points, the turned
// ends on the sounding block and the pommel on the desk.
function fittings(F: Frame, M: BuildCtx["M"], w: number, top: number) {
  const x = w / 2 - 0.2
  const z = -0.08
  F.lathe(M.wood, x, top, z, [
    [0, 0], [0.103, 0], [0.106, 0.005], [0.106, 0.012], [0.098, 0.017], [0.095, 0.03],
    [0.104, 0.037], [0.104, 0.042], [0.098, 0.046], [0.096, 0.0462],
  ], 64)
  // Planar end grain keeps the cut faces from pinching to a point at the lathe axis.
  const face = G("hall-end-grain", () => new THREE.CircleGeometry(1, 64))
  F.geo(M.endGrain, G("hall-board", soundingBoard), M4(x, top + 0.0462, z, 0, 1, 1, 1, -Math.PI / 2), { uv: "keep" })
  F.cyl(M.brass, x, top + 0.018, z, 0.098, 0.097, 0.007, 64)
  const head = new Frame(F.b, M4(x, top + 0.086, z, 0, 1, 1, 1, 0, -Math.PI / 2))
  head.cyl(M.wood, 0, -0.05, 0, 0.032, 0.032, 0.1, 48)
  for (const sign of [-1, 1]) {
    const end = new Frame(F.b, head.at(M4(0, 0, 0, 0, 1, 1, 1, sign > 0 ? 0 : Math.PI)))
    end.lathe(M.wood, 0, 0, 0, [
      [0.031, 0.013], [0.036, 0.018], [0.036, 0.026], [0.032, 0.03], [0.032, 0.037],
      [0.04, 0.041], [0.04, 0.052], [0.038, 0.055], [0.035, 0.055], [0.034, 0.058], [0.033, 0.0582],
    ], 48)
    end.geo(M.wood, face, M4(0, 0.0582, 0, 0, 0.033, 0.033, 1, -Math.PI / 2))
    end.geo(M.brass, G("hall-band", () => new THREE.TorusGeometry(0.028, 0.0016, 8, 64)), M4(0, 0.0582, 0, 0, 1, 1, 1, -Math.PI / 2))
    end.cyl(M.brass, 0, 0.017, 0, 0.0365, 0.0365, 0.01, 48)
    end.cyl(M.brass, 0, 0.044, 0, 0.0402, 0.0402, 0.003, 48)
  }
  const grip = new Frame(F.b, M4(x, top + 0.086, z, -0.79, 1, 1, 1, Math.PI / 2 + 0.214))
  grip.lathe(M.wood, 0, 0, 0, [
    [0.013, 0], [0.014, 0.044], [0.01, 0.052], [0.009, 0.147], [0.016, 0.175],
    [0.013, 0.19], [0.015, 0.268], [0.02, 0.294], [0.018, 0.31], [0, 0.316],
  ], 24)
  for (const y of [0.038, 0.17, 0.183, 0.276]) grip.cyl(M.brass, 0, y, 0, 0.017, 0.017, 0.006, 24)

  // Fine brass stringing in the oak, with a studded apron facing the room.
  for (const side of [-1, 1]) {
    F.box(M.brass, side * (w / 2 + 0.004), top, 0, 0.003, 0.002, 0.632)
    F.box(M.brass, 0, top, side * 0.316, w + 0.01, 0.002, 0.003)
    F.box(M.brass, side * (w / 2 + 0.017), top, 0, 0.006, 0.002, 0.658)
    F.box(M.brass, 0, top, side * 0.33, w + 0.04, 0.002, 0.006)
    F.box(M.brass, 0, top - 0.026, side * 0.37, w + 0.116, 0.006, 0.004)
  }
  for (let i = -11; i <= 11; i++) F.sphere(M.brass, i * w / 22, top - 0.06, 0.371, 0.006, 0.006, 0.004, 8)
  const left = -w / 2 + 0.14
  F.lathe(M.brass, left, top, -0.14, [
    [0, 0], [0.063, 0], [0.065, 0.008], [0.052, 0.015], [0.033, 0.018], [0.021, 0.038],
    [0.012, 0.05], [0.009, 0.18], [0.02, 0.214], [0.042, 0.225], [0.05, 0.242], [0.05, 0.25],
    [0.045, 0.25], [0.035, 0.24], [0, 0.24],
  ], 36)
  for (const y of [0.054, 0.142, 0.192]) F.sphere(M.brass, left, top + y, -0.14, 0.02, 0.013, 0.02)
  F.cyl(M.wax, left, top + 0.239, -0.14, 0.021, 0.018, 0.16, 22)
  F.lathe(M.flame, left, top + 0.399, -0.14, [[0, 0], [0.011, 0.009], [0.009, 0.024], [0, 0.055]], 12)
}

function chainedCase(F: Frame, M: BuildCtx["M"], top: number) {
  const tube = new Frame(F.b, M4(-0.05, top + 0.019, 0.275, 0, 1, 1, 1, 0, Math.PI / 2))
  tube.cyl(M.tube, 0, -0.248, 0, 0.016, 0.016, 0.496, 32)
  for (const s of [-1, 1]) {
    for (const y of [0.16, 0.181, 0.224]) tube.cyl(M.caps, 0, s * y - 0.005, 0, 0.018, 0.018, 0.01, 32)
    tube.cyl(M.caps, 0, s * 0.25 - 0.019, 0, 0.019, 0.019, 0.038, 32)
  }
  F.geo(M.brass, G("hall-eye", () => new THREE.TorusGeometry(0.011, 0.003, 8, 18)), M4(-0.26, top + 0.019, 0.302, Math.PI / 2))
  F.sphere(M.brass, -0.46, top, 0.276, 0.016)
  const link = G("hall-link", () => new THREE.TorusGeometry(0.008, 0.0018, 6, 14).scale(1.45, 1, 1))
  for (let i = 0; i <= 14; i++) {
    const t = i / 14
    F.geo(M.steel, link, M4(-0.46 + 0.2 * t, top + 0.01 + 0.009 * t ** 8, 0.276 + 0.033 * t + 0.05 * Math.sin(t * Math.PI), -Math.atan(0.26 + 0.785 * Math.cos(t * Math.PI)), 1, 1, 1, i % 2 ? 1.45 : 0.25))
  }
}

// A speaker's stone lectern facing +z (the speaker stands at -z): a carved block with a sloped top, a gavel resting on
// its sounding block, a candlestick, and `lot` laid on top: an open map, a map case, a dagger on a cushion, or nothing.
export const lectern = defineBuilder(
  z
    .object({
      width: size(3).default(1.1),
      height: size(2).default(1.08),
      fitted: z.boolean().optional(),
      lot: z.enum(["none", "map", "case", "dagger"]).default("none"),
    })
    .strict(),
  (ctx, p) => {
    const { b, M } = ctx
    const F = new Frame(b, new THREE.Matrix4())
    const w = p.width
    const h = p.height
    const d = 0.62
    F.box(M.stone, 0, 0.06, 0, w + 0.14, 0.12, d + 0.14)
    F.box(M.stone, 0, h / 2, 0, w, h - 0.1, d)
    F.box(M.trim, 0, h - 0.06, 0, w + 0.12, 0.1, d + 0.12)
    // Carved panels on the front face.
    for (const s of [-1, 1]) F.box(M.trim, (s * w) / 4, h * 0.48, d / 2 + 0.012, w * 0.36, h * 0.56, 0.025)
    F.box(M.frieze, 0, h * 0.48, d / 2 + 0.026, w * 0.22, h * 0.3, 0.012)
    const top = h - 0.01
    if (p.fitted) fittings(F, M, w, top)
    else {
      // The sounding block and the gavel lying across it.
      F.cyl(M.wood, w / 2 - 0.2, top, -0.08, 0.09, 0.1, 0.05, 18)
      F.cyl(M.wood, w / 2 - 0.2, top + 0.085 - 0.055, -0.08, 0.035, 0.035, 0.11, 12, 0, Math.PI / 2)
      beam(b, M.wood, [w / 2 - 0.2, top + 0.09, -0.08], [w / 2 - 0.42, top + 0.04, 0.12], 0.014, 6)
      // A brass candlestick with a lit candle.
      F.cyl(M.brass, -w / 2 + 0.14, top, -0.14, 0.06, 0.04, 0.02, 12)
      F.cyl(M.brass, -w / 2 + 0.14, top + 0.02, -0.14, 0.015, 0.015, 0.22, 6)
      F.cyl(M.brass, -w / 2 + 0.14, top + 0.24, -0.14, 0.035, 0.025, 0.02, 12)
      F.cyl(M.wax, -w / 2 + 0.14, top + 0.26, -0.14, 0.02, 0.018, 0.14, 8)
      F.sphere(M.flame, -w / 2 + 0.14, top + 0.42, -0.14, 0.012, 0.03, 0.012, 6)
    }
    if (p.lot === "map") {
      if (p.fitted) chainedCase(F, M, top)
      // The relic: a weathered map laid open, its corners curling.
      F.geo(
        M.map,
        G("hall-map", () => new THREE.PlaneGeometry(0.62, 0.44, 8, 4)),
        M4(-0.05, top + 0.004, 0.02, 0, 1, 1, 1, -Math.PI / 2),
        { uv: "keep" }
      )
      for (const s of [-1, 1]) F.cyl(M.paper, -0.05 + s * 0.31, top + 0.016 - 0.22, 0.02, 0.016, 0.016, 0.44, p.fitted ? 32 : 8, Math.PI / 2, 0)
    }
    if (p.lot === "case") {
      // The map's leather case, brass-capped.
      F.cyl(M.leather, -0.05, top + 0.06 - 0.28, 0.02, 0.055, 0.055, 0.56, 14, 0, Math.PI / 2)
      for (const s of [-1, 1]) F.cyl(M.brass, -0.05 + s * 0.28, top + 0.06 - 0.015, 0.02, 0.06, 0.06, 0.03, 14, 0, Math.PI / 2)
    }
    if (p.lot === "dagger") {
      // A jewelled dagger on a velvet cushion.
      F.box(M.cushion, -0.05, top + 0.04, 0.02, 0.42, 0.08, 0.3)
      F.box(M.steel, -0.02, top + 0.085, 0.02, 0.26, 0.008, 0.035)
      F.box(M.gold, -0.17, top + 0.09, 0.02, 0.025, 0.02, 0.12)
      F.box(M.gold, -0.24, top + 0.09, 0.02, 0.11, 0.02, 0.03)
      F.sphere(M.gem, -0.3, top + 0.095, 0.02, 0.018, 0.018, 0.018, 8)
    }
    ctx.footprint(0, 0, w / 2 + 0.07, d / 2 + 0.07, 0, h)
  },
  {
    stone: "stone",
    trim: "stoneTrim",
    frieze: "stoneDark",
    wood: "oakDark",
    endGrain: "oakDark",
    brass: "brass",
    wax: "candle",
    flame: "candleFlame",
    map: "relicMap",
    paper: "paper",
    leather: "leatherRed",
    tube: "leatherRed",
    caps: "brass",
    cushion: "velvet",
    steel: "steel",
    gold: "gilt",
    gem: "ruby",
  }
)

// A way through rows of seats for walks: two doorway anchors, at the aisle's near end and at `to` from it. Nothing is drawn. A walk that
// cannot go straight goes in at one end and out at the other.
export const aisle = defineBuilder(z.object({ to: z.tuple([num(-200, 200), num(-200, 200)]) }).strict(), (ctx, p) => {
  ctx.anchor("door", 0, 0, 0)
  ctx.anchor("door", p.to[0], 0, p.to[1])
})

function upholsteredBack(F: Frame, M: BuildCtx["M"], width: number, height: number) {
  const half = width / 2 - 0.04
  // Keep the bevel below the top of the chair, including at the central crest.
  const top = height - 0.088
  const crown = (u: number) => top - 0.039 + 0.103 * Math.sqrt(Math.max(0, 1 - u * u))
  const rail: Vec2[] = [[-half, 0.5]]
  for (let i = -9; i <= 9; i++) rail.push([half * i / 9, crown(i / 9)])
  rail.push([half, 0.5])
  F.shape(M.frame, rail, 0.055, M4(0, 0, -0.266), 0.009)

  // Pull both faces in at each button and roll the velvet over the frame.
  const pad = G(`hall-pad-${width}-${height}`, () => {
    const cloth = new THREE.PlaneGeometry(1, 1, 24, 18)
    const { position, uv } = cloth.attributes
    const color = []
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i) * 2 - 1
      const v = uv.getY(i)
      const x = u * (half - 0.024)
      const y = 0.5 + (crown(u) - 0.53) * v
      const puff = ((1 - u * u) * 4 * v * (1 - v)) ** 0.35
      const col = x / (half * 0.33)
      const j = Math.round(col)
      const row = 3 * (y - 0.57) / (top - 0.56) - (j % 2 ? 0.5 : 0)
      const dist = Math.hypot(col - j, (row - Math.round(row)) * 1.32)
      const tuft = Math.exp(-12 * dist * dist)
      const shade = (0.5 + puff * 0.75) * (1 - 0.56 * tuft)
      color.push(shade, shade, shade)
      position.setXYZ(i, x, y, 0.026 + puff * (0.059 - 0.033 * tuft))
    }
    cloth.setAttribute("color", new THREE.Float32BufferAttribute(color, 3))
    cloth.computeVertexNormals()
    return cloth
  })
  for (const side of [-1, 1]) {
    const face = new Frame(F.b, M4(0, 0, -0.238, side === 1 ? 0 : Math.PI))
    face.geo(M.velvet, pad, M4(), { uv: "keep" })
    for (let j = -2; j <= 2; j++) {
      for (let row = 0; row < 3; row++) {
        const y = 0.57 + (row + (j % 2 ? 0.5 : 0)) * (top - 0.56) / 3
        face.sphere(M.trim, j * half * 0.33, y, 0.059, 0.011, 0.011, 0.009, 8)
      }
    }
  }
  for (const side of [-1, 1]) {
    const x = side * half
    F.lathe(M.frame, x, 0.46, -0.227, [[0.027, 0], [0.022, 0.25], [0.032, 0.29], [0.024, top - 0.46], [0, top - 0.42]], 8)
    F.sphere(M.trim, x, top, -0.227, 0.028, 0.046, 0.028, 8)
  }
}

// A theatre chair facing +z: a carved dark frame on turned legs, a velvet seat and a tall velvet back panel with a
// moulded top rail, and padded arms.
export const theatreChair = defineBuilder(
  z.object({ width: size(2).default(0.6), back: size(2).default(1.0), upholstered: z.boolean().optional() }).strict(),
  (ctx, p) => {
    const { M } = ctx
    const F = new Frame(ctx.b, new THREE.Matrix4())
    const w = p.width
    const d = 0.52
    const seatH = 0.46
    for (const [x, zz] of [
      [-w / 2 + 0.04, d / 2 - 0.04],
      [w / 2 - 0.04, d / 2 - 0.04],
      [-w / 2 + 0.04, -d / 2 + 0.04],
      [w / 2 - 0.04, -d / 2 + 0.04],
    ])
      F.lathe(
        M.frame,
        x,
        0,
        zz,
        [
          [0.018, 0],
          [0.026, 0.05],
          [0.018, 0.16],
          [0.026, 0.26],
          [0.022, seatH - 0.06],
          [0, seatH - 0.06],
        ],
        8
      )
    F.box(M.frame, 0, seatH - 0.07, 0, w, 0.06, d)
    F.box(M.velvet, 0, seatH - 0.01, 0.02, w - 0.06, 0.08, d - 0.06)
    if (p.upholstered) upholsteredBack(F, M, w, p.back)
    else {
      // The back: two posts, a velvet panel, a carved crest.
      for (const s of [-1, 1]) F.box(M.frame, s * (w / 2 - 0.035), (seatH + p.back) / 2, -d / 2 + 0.03, 0.05, p.back - seatH + 0.02, 0.05, 0, -0.08)
      F.box(M.velvet, 0, (seatH + 0.06 + p.back - 0.07) / 2, -d / 2 + 0.05, w - 0.1, p.back - seatH - 0.12, 0.06, 0, -0.08)
      F.box(M.frame, 0, p.back - 0.03, -d / 2 + 0.01, w - 0.02, 0.07, 0.06, 0, -0.08)
      F.sphere(M.trim, 0, p.back + 0.02, -d / 2 + 0.01, 0.05, 0.04, 0.025, 8)
    }
    // Arms.
    for (const s of [-1, 1]) {
      F.box(M.frame, s * (w / 2 - 0.03), seatH + 0.12, 0.02, 0.05, 0.24, 0.05)
      F.box(M.velvet, s * (w / 2 - 0.03), seatH + 0.25, -0.03, 0.07, 0.04, d - 0.08)
    }
    ctx.footprint(0, 0, w / 2, d / 2, 0, p.back)
  },
  { frame: "oakDark", velvet: "velvet", trim: "gilt" }
)
