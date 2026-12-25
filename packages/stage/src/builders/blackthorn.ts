import { z } from "zod"
import { TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import {
  acanthus, arc, archWindow, around, arched, balustrade, BLACK, type Canvas, CANVAS, type Carving, carving, CREAM, CRIMSON, chandelier, column, curtain, FILLET, goblet, inlay, jabot, LEAF, medal, OCHRE, PICTURE, pilaster, plate, pooled, PORTORO, posy, type Profile, RUST, run, sconce, sheeted, slab, spandrel, straight, swag, taper, tassel, urn, VERDE, WALNUT, within,
} from "./blackthorn-kit"
import { add, lerp, lerp3, mul, type P2, type P3, turned, unit, UP } from "./fair"
import { type BuildCtx, defineBuilder, num, vec3 } from "./types"
import { held, hold } from "./wild"
import { bottle, cheese, cross, curve, flame, fruit, jug, loaf, lumps, step, tube, Yard } from "./wyrmhall-kit"

// The Blackthorn ballroom as Opus 5.6 builds it: a gilded arcade down both sides, a gallery of guests over it, a painted
// ceiling, and the curtained stage at the far end under three tall windows. Solid parts keep the set's own footprints
// through `as`. Dressed by asset-library/alternatives/blackthorn-ballroom.ts.

const COLUMNS = [6, 2, -2, -6, -10, -14, -18, -22]
const BAYS = [4, 0, -4, -8, -12, -16, -20, -24]
const [SOUTH, NORTH] = [8, -26]
const [SPRING, ARCH, LEDGE, DECK, HIGH, COVE, SKY] = [5.75, 1.62, 7.75, 8.6, 13.4, 13.75, 14.75]
const X: P3 = [1, 0, 0]
const Z: P3 = [0, 0, 1]
const both = [-1, 1] as const
// Three great lamps down the hall and a branch of candles on every pier: stone and silk near them are lit, and the bays
// between fall away into the dark. Laid into the surfaces, since a room may hold ten lamps and this one has two hundred.
const LAMPS = [3, -7, -17]
const underLamps = (zed: number, low: number) => low + (1 - low) * Math.min(1, LAMPS.reduce((t, at) => t + Math.exp(-(((zed - at) / 2.7) ** 2)), 0))
const byCandles = (zed: number, h: number, low: number, at = 3.35, wide = 1.05) => low + (1.75 - low) * Math.min(1, COLUMNS.reduce((t, c) => t + Math.exp(-(((zed - c) / wide) ** 2) - ((h - at) / (h > at ? 1.7 : 1.1)) ** 2), 0))
const yard = (ctx: BuildCtx, make: (y: Yard, r: Rand) => void) => { const y = new Yard(ctx); make(y, ctx.rand); y.pour() }

// ── The floor ────────────────────────────────────────────────────────────────
const bkFloor = defineBuilder(z.object({ dark: z.array(z.tuple([num(-40, 40), num(-40, 40), num(0, 10), num(0, 1)])).max(80).default([]) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const s = y.of("bkFloor")
    const pool = pooled(p.dark)
    const [CREAM, RUST, VERDE, ROSE]: P3[] = [[0.31, 0.245, 0.17], [0.16, 0.05, 0.028], [0.034, 0.046, 0.04], [0.17, 0.09, 0.058]]
    // Dimmer under the aisles and along every wall.
    const shade = (x: number, zed: number) => pool(x, zed) * (0.62 + 0.38 * step(9, 7.9, Math.abs(x))) * (0.7 + 0.3 * step(8, 7, zed)) * (0.55 + 0.45 * step(-21.6, -20.2, zed)) * (0.86 + 0.24 * lumps(x * 0.8, zed * 0.8, 3)) * underLamps(zed, 0.36)
    const lay = (pts: P2[], tone: P3) => inlay(s, pts, 0.004, tone, r, shade, 0.0012)
    slab(y.of("bkFloor"), [-9, -0.1, -21.62], [9, 0, 8.02], (q) => mul([0.08, 0.06, 0.044], shade(q[0], q[2])), { skip: "bnsew" })
    const tile = (cx: number, cz: number, a: number, b: number, tone: P3) => lay([[cx - a, cz - b], [cx + a, cz - b], [cx + a, cz + b], [cx - a, cz + b]], tone)
    const diamond = (cx: number, cz: number, q: number, tone: P3) => lay([[cx - q, cz], [cx, cz - q], [cx + q, cz], [cx, cz + q]], tone)
    const strip = (x0: number, z0: number, x1: number, z1: number, tone: P3, piece = 1) => {
      const long = Math.max(x1 - x0, z1 - z0)
      const n = Math.max(1, Math.round(long / piece))
      for (let i = 0; i < n; i++) x1 - x0 > z1 - z0 ? lay([[lerp(x0, x1, i / n), z0], [lerp(x0, x1, (i + 1) / n), z0], [lerp(x0, x1, (i + 1) / n), z1], [lerp(x0, x1, i / n), z1]], tone) : lay([[x0, lerp(z0, z1, i / n)], [x1, lerp(z0, z1, i / n)], [x1, lerp(z0, z1, (i + 1) / n)], [x0, lerp(z0, z1, (i + 1) / n)]], tone)
    }
    // A great star of eight points in a ring of lozenges.
    const star = (cx: number, cz: number, R: number) => {
      const at = (a: number, q: number): P2 => [cx + Math.cos(a) * q, cz + Math.sin(a) * q]
      for (let i = 0; i < 16; i++) {
        const [a, b, c] = [i, i + 0.5, i + 1].map((k) => (k / 16) * TAU)
        const long = i % 2 === 0
        lay([at(a, 0.1 * R), at(b, 0.3 * R), at(a, (long ? 0.78 : 0.52) * R), at(a - TAU / 32, 0.3 * R)], long ? (i % 4 ? CREAM : RUST) : VERDE)
        lay([at(b, 0.3 * R), at(a, (long ? 0.78 : 0.52) * R), at(b, 0.8 * R), at(c, (long ? 0.52 : 0.78) * R)], PORTORO)
        lay([at(a, 0.8 * R), at(b, 0.8 * R), at(c, 0.8 * R), at(c, 0.86 * R), at(b, 0.86 * R), at(a, 0.86 * R)], CREAM)
        lay([at(a, 0.86 * R), at(b, 0.86 * R), at(b, 0.98 * R), at(a, 0.98 * R)], i % 2 ? RUST : PORTORO)
        lay([at(b, 0.86 * R), at(c, 0.86 * R), at(c, 0.98 * R), at(b, 0.98 * R)], CREAM)
      }
      lay(Array.from({ length: 12 }, (_, i) => at((i / 12) * TAU, 0.1 * R)), RUST)
      // The corners between the ring and its square.
      for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ring: P2[] = Array.from({ length: 7 }, (_, k) => { const a = (k / 6) * (Math.PI / 2); return [cx + i * Math.cos(a) * R, cz + j * Math.sin(a) * R] })
        for (let k = 0; k < 6; k++) lay([ring[k], ring[k + 1], k < 3 ? [cx + i * R, cz + j * R * ((k + 1) / 3)] : [cx + i * R * ((6 - k - 1) / 3), cz + j * R], k < 3 ? [cx + i * R, cz + j * R * (k / 3)] : [cx + i * R * ((6 - k) / 3), cz + j * R]], k % 2 ? VERDE : ROSE)
      }
    }
    // Squares within squares, each turned on the last.
    const keys = (cx: number, cz: number, R: number) => {
      const n = 4
      const q = R / n
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const [mx, mz] = [cx - R + q * (2 * i + 1), cz - R + q * (2 * j + 1)]
        const flip = (i + j) % 2 === 0
        const [a, b, c] = flip ? [RUST, CREAM, PORTORO] : [PORTORO, CREAM, ROSE]
        for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) lay([[mx + u * q, mz + v * q], [mx + u * q, mz], [mx, mz + v * q]], a)
        const e = q * 0.5
        for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) lay(u ? [[mx + u * q, mz], [mx + u * e, mz + e], [mx + u * e, mz - e]] : [[mx, mz + v * q], [mx + e, mz + v * e], [mx - e, mz + v * e]], b)
        for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) lay([[mx + u * e, mz + v * e], [mx + u * e, mz], [mx, mz + v * e]], c)
        diamond(mx, mz, e, flip ? CREAM : RUST)
      }
    }
    for (const cz of BAYS.slice(0, 7)) for (const cx of [-4, 0, 4]) {
      const d = 2
      const [a, b] = [cx - 2, cx + 2]
      strip(a, cz - d, b, cz - d + 0.2, PORTORO)
      strip(a, cz + d - 0.2, b, cz + d, PORTORO)
      strip(a, cz - d + 0.2, a + 0.2, cz + d - 0.2, PORTORO)
      strip(b - 0.2, cz - d + 0.2, b, cz + d - 0.2, PORTORO)
      for (const [x0, z0, x1, z1] of [[a + 0.2, cz - d + 0.2, b - 0.2, cz - d + 0.32], [a + 0.2, cz + d - 0.32, b - 0.2, cz + d - 0.2], [a + 0.2, cz - d + 0.32, a + 0.32, cz + d - 0.32], [b - 0.32, cz - d + 0.32, b - 0.2, cz + d - 0.32]]) strip(x0, z0, x1, z1, CREAM, 0.7)
      if (cx === 0) star(cx, cz, 1.68)
      else keys(cx, cz, 1.68)
    }
    // The door end and the aisles, in squares set cornerwise.
    for (let x = -5.6; x < 6; x += 0.8) for (const zed of [6.4, 7.2]) tile(x, zed + 0.2, 0.4, 0.4, (Math.round(x / 0.8) + Math.round(zed / 0.8)) % 2 ? CREAM : PORTORO)
    for (const side of both) {
      strip(side < 0 ? -6.36 : 6, -21.6, side < 0 ? -6 : 6.36, 8, PORTORO)
      strip(side < 0 ? -9 : 8.76, -21.6, side < 0 ? -8.76 : 9, 8, PORTORO)
      const q = 0.4
      for (let i = 0; i < 3; i++) for (let j = 0; j < 37; j++) {
        const [cx, cz] = [side * (6.76 + i * q * 2), 7.6 - j * q * 2]
        diamond(cx, cz, q, j % 3 === i % 3 ? RUST : CREAM)
        for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) lay([[cx + u * q, cz + v * q], [cx + u * q, cz], [cx, cz + v * q]], (i + j) % 2 ? PORTORO : VERDE)
      }
    }
  })
})

// ── The arcade ───────────────────────────────────────────────────────────────
const ARCHIVOLT: Profile = { from: [0, 0.02], strips: [[0.03, 0.02], [0.045, 0.05, "bead"], [0.045, 0.13, "plain", OCHRE], [0.075, 0.15, "leaf"], [0.07, 0.24, "laurel"], [0.1, 0.27, "egg"], [0, 0.3]] }
const bkColumn = defineBuilder(z.object({ as: held, height: num(1, 12).default(5.6), sconce: num(-360, 360).optional() }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    column(y, [0, 0, 0], 0.36, p.height, { r })
    // The block the arches spring from.
    slab(y.of("bkCarved"), [-0.4, p.height, -0.4], [0.4, SPRING, 0.4], () => mul(CREAM, 0.7), { skip: "t" })
    if (p.sconce === undefined) return
    const a = (p.sconce * Math.PI) / 180
    const d: P3 = [Math.sin(a), 0, Math.cos(a)]
    sconce(y, ctx, add([0, 2.75, 0], d, 0.35), d, r, { arms: 3, size: 1.15, plate: true, halo: 0.42 })
  })
})
const bkArcade = defineBuilder(z.object({ side: z.union([z.literal(-1), z.literal(1)]) }).strict(), (ctx, { side }) => {
  yard(ctx, (y, r) => {
    const plaster = y.of("bkPlaster")
    const inward: P3 = [-side, 0, 0]
    const outward: P3 = [side, 0, 0]
    const [near, far] = [side * 5.7, side * 6.3]
    const soot = (zed: number, h: number, k = 1): P3 => mul(OCHRE, k * (0.5 + 0.34 * lumps(zed * 0.7, h * 0.7, side * 9) + 0.12 * step(SPRING, LEDGE, h)) * underLamps(zed, 0.42) * (0.8 + 0.5 * step(1.1, 0.2, Math.abs((((zed + 100) % 4) + 4) % 4 - 2))))
    for (const [i, bay] of BAYS.entries()) {
      const [w, R] = i === 7 ? [4, 1.62] : [4, ARCH]
      for (const [x, out, k] of [[near, inward, 1], [far, outward, 0.62]] as const) {
        const right = cross(UP, out)
        const o: P3 = [x, SPRING, bay]
        spandrel(plaster, o, right, UP, w, LEDGE - SPRING, R, (u, h) => soot(bay - side * u * (out === inward ? -1 : 1), SPRING + h, k), R, 24)
        run(y, arc(o, right, UP, out, R, { n: 22 }), k === 1 ? ARCHIVOLT : { from: [0, 0.02], strips: [[0.03, 0.02], [0.04, 0.05, "bead"], [0.05, 0.14, "leaf"], [0, 0.17]] }, { smooth: true, u0: i * 0.7 })
      }
      // Under the arch: a run of coffers between two beads.
      const mid: P3 = [side * 6, SPRING, bay]
      const soffit = arc(mid, Z, UP, X, R, { n: 22 })
      const inner = soffit.map((f) => ({ o: f.o, out: X, up: mul(f.up, -1) }))
      run(y, inner, { from: [-0.3, 0], strips: [[-0.24, 0.012, "bead"], [-0.13, 0.006, "plain", OCHRE], [0.13, 0.006, "guilloche"], [0.24, 0.012, "plain", OCHRE], [0.3, 0, "bead"]] }, { smooth: true })
      // The key of the arch.
      const key = add([near, SPRING + R - 0.06, bay], inward, 0.05)
      acanthus(y.of("bkGilt"), key, inward, 0.46, 0.3, 0.2, LEAF, [8, 9])
      turned(y.of("bkGilt"), add(add(key, UP, 0.02), inward, 0.08), [[0, 0.07], [0.05, 0.06], [0.1, 0.01], [0.08, -0.03]], LEAF, { sides: 14, axis: inward, lobes: 7, depth: 0.3 })
    }
    for (const [i, zed] of COLUMNS.entries()) {
      // A roundel over each column, and a branch of candles' worth of gilt either side.
      const o: P3 = [near, 6.98, zed]
      const right = cross(UP, inward)
      medal(y, i % 2 ? "rose" : "sun", add(o, inward, 0.03), right, UP, 0.41)
      run(y, arc(o, right, UP, inward, 0.4, { to: TAU, n: 26 }), { from: [0, 0], strips: [[0.05, 0.01], [0.06, 0.05, "bead"], [0.04, 0.09, "laurel"], [0, 0.1]] }, { smooth: true })
      acanthus(y.of("bkGilt"), add([near, 6.0, zed], inward, 0.01), inward, 0.52, 0.42, 0.12)
    }
    // The last arch comes down behind the stage, on a shaft against the end wall.
    column(y, [side * 6, 0, NORTH + 0.42], 0.3, 5.6, { r, fine: false, band: false, cap: 0.8 })
    slab(y.of("bkCarved"), [side * 6 - 0.36, 5.6, NORTH + 0.06], [side * 6 + 0.36, SPRING, NORTH + 0.78], () => mul(CREAM, 0.6), { skip: "t" })
    // The great cornice: beads, a frieze of leaves on black, eggs, and a shelf on brackets.
    const [a, b]: [P3, P3] = [[near, LEDGE, SOUTH], [near, LEDGE, NORTH]]
    cornice(y, a, b, inward)
    // The gallery's floor over the aisle.
    slab(y.of("bkWalnut"), [Math.min(side * 5.9, side * 9.1), DECK - 0.12, NORTH], [Math.max(side * 5.9, side * 9.1), DECK, SOUTH], () => mul(WALNUT, 0.7), { skip: "nsew" })
    const rail = side * 5.62
    for (const [i, zed] of COLUMNS.entries()) {
      pedestal(y, [rail, DECK, zed], inward)
      const next = COLUMNS[i + 1] ?? NORTH - 0.2
      balustrade(y, [rail, DECK, zed - 0.22], [rail, DECK, next + (COLUMNS[i + 1] === undefined ? 0 : 0.22)], 0.96, { every: 0.25 })
      // Upper columns, their arches, and a lamp's glow behind.
      column(y, [rail + side * 0.3, DECK, zed], 0.17, 3.3, { r, tone: PORTORO, fine: false, band: false, foot: 1, cap: 0.42 })
    }
    balustrade(y, [rail, DECK, SOUTH], [rail, DECK, COLUMNS[0] + 0.22], 0.96, { every: 0.25 })
    for (const bay of BAYS) {
      const o: P3 = [side * 5.8, DECK + 3.3, bay]
      const right = cross(UP, inward)
      spandrel(plaster, o, right, UP, 4, HIGH - DECK - 3.3, 1.76, (u, h) => mul(soot(bay + u, 9 + h), 0.8), 1.2, 16)
      run(y, arc(o, right, UP, inward, 1.76, { n: 18, rise: 1.2 }), { from: [0, 0], strips: [[0.03, 0.01], [0.04, 0.05, "bead"], [0.05, 0.14, "leaf"], [0, 0.17]] }, { smooth: true })
      // A hanging looped in each arch.
      for (const q of both) jabot(y, add([side * 5.86, DECK + 3.42, bay], right, q * 1.42), right, 0.62, 1.75, q, { tone: mul(CRIMSON, 0.8) })
      swag(y, add([side * 5.86, DECK + 4.0, bay], right, -1.5), add([side * 5.86, DECK + 4.0, bay], right, 1.5), inward, 0.62, { tone: mul(CRIMSON, 0.8), cells: [12, 10] })
      // The gallery's own wall, seen dimly past the guests.
      sheeted(y.of("bkDamask"), [side * 9, 11, bay], cross(UP, inward), UP, 4, 4.8, mul([0.3, 0.17, 0.08], 0.5 * underLamps(bay, 0.4)), { turn: true })
    }
    sheeted(plaster, [side * 7.4, HIGH - 0.02, (SOUTH + NORTH) / 2], X, Z, 3.4, SOUTH - NORTH, mul(OCHRE, 0.35))
    aisleVault(y, side)
  })
})
// Beads, a frieze of leaves on black, eggs, and a shelf on brackets.
function cornice(y: Yard, a: P3, b: P3, out: P3, frieze = true) {
  const along = unit([b[0] - a[0], 0, b[2] - a[2]])
  const L = Math.hypot(b[0] - a[0], b[2] - a[2])
  const right = cross(UP, out)
  run(y, straight(a, b, out), { from: [0, 0], strips: [[0.05, 0], [0.05, 0.035, "bead"], [0.05, 0.11, "plain", OCHRE], [0.08, 0.13], [0.08, 0.17, "leaf"], [0.02, 0.18]] })
  if (frieze) {
    const n = Math.max(1, Math.round(L / 1.9))
    for (let i = 0; i < n; i++) carving(y, "frieze", add(add(a, along, (L * (i + 0.5)) / n), add(mul(UP, 0.37), out, 0.02)), right, UP, L / n, 0.38)
  }
  run(y, straight(add(a, UP, 0.56), add(b, UP, 0.56), out), { from: [0.02, 0], strips: [[0.06, 0.005], [0.07, 0.035, "bead"], [0.11, 0.1, "egg"], [0.31, 0.105, "plain", OCHRE], [0.31, 0.16, "plain", OCHRE], [0.34, 0.17], [0.4, 0.24, "leaf"], [0.41, 0.28], [0.08, 0.29, "plain", PORTORO]] })
  const m = Math.round(L / 0.5)
  const g = y.of("bkGilt")
  for (let i = 0; i < m; i++) {
    const o = add(add(a, along, (L * (i + 0.5)) / m), UP, 0.655)
    // A bracket: a scroll under the shelf, a leaf on its face.
    const p = (q: number, h: number) => add(add(o, out, q), UP, h)
    tube(g, [p(0.08, -0.13), p(0.15, -0.09), p(0.2, -0.03), p(0.27, -0.035), p(0.29, 0), p(0.25, 0.005)], (f) => [0.055, 0.022 + 0.01 * f], mul(LEAF, 0.85), { sides: 5, caps: true, across: along })
  }
}
function pedestal(y: Yard, [x, h, zed]: P3, out: P3) {
  slab(y.of("bkBreccia"), [x - 0.2, h, zed - 0.22], [x + 0.2, h + 0.88, zed + 0.22], (p) => mul(PORTORO, p[1] > h + 0.1 ? 1.1 : 0.7), { skip: "bt" })
  const right = cross(UP, out)
  carving(y, "rose", add([x, h + 0.46, zed], out, 0.206), right, UP, 0.3, 0.42)
  run(y, around(add([x, h + 0.46, zed], out, 0.2), right, UP, 0.31, 0.5), FILLET)
  const top: Profile = { from: [0, 0], strips: [[0.02, 0.01], [0.03, 0.04, "bead"], [0.055, 0.055, "plain", PORTORO], [0.055, 0.12, "plain", PORTORO], [-0.21, 0.13, "plain", PORTORO]] }
  for (const [d, half, reach] of [[X, 0.22, 0.2], [[-1, 0, 0] as P3, 0.22, 0.2], [Z, 0.2, 0.22], [[0, 0, -1] as P3, 0.2, 0.22]] as const) { const e = cross(UP, d); const o = add([x, h + 0.86, zed], d, reach); run(y, straight(add(o, e, -half - 0.05), add(o, e, half + 0.05), d), top) }
}
// Groined vaults over an aisle, gilt along every edge.
function aisleVault(y: Yard, side: number) {
  const s = y.of("bkPlaster")
  const [mid, hx, hz, rise] = [side * 7.65, 1.35, 1.86, 1.55]
  const on = (u: number) => Math.sqrt(Math.max(0, 1 - u * u))
  const g = y.of("bkGilt")
  for (const bay of BAYS) {
    // Four webs, each from its own edge to the middle, so the groins are true lines.
    for (const [ax, sign] of [[0, 1], [0, -1], [1, 1], [1, -1]] as const) {
      const at = (u: number, v: number): P3 => {
        const [i, j] = ax === 0 ? [(u * 2 - 1) * v, sign * v] : [sign * v, (u * 2 - 1) * v]
        // The higher of the two tunnels.
        const h = ax === 0 ? on(i) : on(j)
        return [mid + i * hx, SPRING + rise * h, bay + j * hz]
      }
      const down = (u: number, v: number) => at((ax === 0) === sign > 0 ? u : 1 - u, v)
      s.sheet(12, 6, down, (u, v) => { const p = down(u, v); return [p[0] + p[1], p[2] + p[1]] }, (u, v) => { const p = down(u, v); return mul(OCHRE, (0.3 + 0.2 * lumps(p[0] * 1.3, p[2] * 1.3, side) - 0.12 * step(0.75, 1, Math.abs(u * 2 - 1) * v)) * byCandles(p[2], p[1], 0.5, 5.6, 1.2)) })
    }
    for (const [i, j] of [[1, 1], [1, -1]]) {
      const pts = Array.from({ length: 25 }, (_, k): P3 => { const f = (k / 24) * 2 - 1; const q = Math.sign(f) * (1 - (1 - Math.abs(f)) ** 1.4); return [mid + i * q * hx, SPRING + rise * on(q) - 0.02, bay + j * q * hz] })
      tube(g, pts, [0.035, 0.05], LEAF, { sides: 6, caps: false })
    }
    turned(g, [mid, SPRING + rise + 0.02, bay], [[0.05, -0.2], [0.13, -0.16], [0.2, -0.08], [0.3, -0.05], [0.34, 0]], LEAF, { sides: 20, lobes: 10, depth: 0.25 })
  }
  // The cross arches between bays.
  for (const zed of COLUMNS) {
    const o: P3 = [mid, SPRING, zed]
    run(y, arc(o, X, UP, Z, hx, { n: 18, rise }).map((f) => ({ o: f.o, out: Z, up: mul(f.up, -1) })), { from: [-0.19, -0.03], strips: [[-0.19, 0.05], [-0.14, 0.06, "bead"], [0.14, 0.06, "guilloche"], [0.19, 0.05, "bead"], [0.19, -0.03]] }, { smooth: true })
  }
}

// ── The side walls ───────────────────────────────────────────────────────────
const DADO = 1.15
const bkAisleWall = defineBuilder(z.object({ side: z.union([z.literal(-1), z.literal(1)]), windows: z.array(num(-40, 40)).max(8), door: num(-40, 40).optional(), art: z.array(z.string()).max(8) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const inward: P3 = [-p.side, 0, 0]
    const right = cross(UP, inward)
    const x = p.side * 9
    const silk = y.of("bkDamask")
    const plaster = y.of("bkPlaster")
    const tone: P3 = [0.36, 0.2, 0.085]
    const lit = (zed: number, h: number) => (0.5 + 0.16 * (lumps(zed * 0.8, h * 0.8, p.side * 3) - 0.5)) * byCandles(zed, h, 0.55)
    const wall = (z0: number, z1: number, h0: number, h1: number) => sheeted(silk, [x, (h0 + h1) / 2, (z0 + z1) / 2], right, UP, z1 - z0, h1 - h0, (u, v) => mul(tone, lit(lerp(z0, z1, u), lerp(h0, h1, v))), { turn: true, cells: [Math.max(2, Math.round((z1 - z0) * 2.5)), 9], shift: [h0, z0] })
    let art = 0
    for (const bay of BAYS) {
      const [a, b] = [bay - 2, bay + 2]
      const door = p.door === bay
      const open = p.windows.includes(bay)
      const o: P3 = [x, 0, bay]
      if (!door) dado(y, [x, 0, a], [x, 0, b], inward)
      if (open || door) {
        const [half, foot, tall] = door ? [1.3, 0, 4.6] : [1, 1.3, 4.6]
        const spring = foot + tall - half
        wall(a, bay - half, door ? 0 : DADO, spring)
        wall(bay + half, b, door ? 0 : DADO, spring)
        if (!door) sheeted(plaster, [x, (DADO + foot) / 2, bay], right, UP, half * 2, foot - DADO, mul(OCHRE, 0.4))
        spandrel(silk, [x, spring, bay], right, UP, 4, 7.4 - spring, half, (u, h) => mul(tone, lit(bay + u, spring + h) * 0.8))
        archWindow(y, add(o, UP, foot), right, half * 2, tall, door ? { deep: 0.4, bars: [2, 6], pane: "bkOpen", sill: false, open: true } : { deep: 0.28, bars: [2, 6] })
        if (door) doors(y, [x, 0, bay], inward, half, spring)
        panel(y, "rinceau", add([x, 6.5, bay], inward, 0.03), right, 1.7, 0.6)
      } else {
        wall(a, b, DADO, SPRING)
        sheeted(plaster, [x, (SPRING + 7.4) / 2, bay], right, UP, 4, 7.4 - SPRING, mul(OCHRE, 0.36))
        const what = p.art[art++] as Canvas | undefined
        if (what) {
          const m = add([x, 1.42, bay], inward, 0.02)
          arched(y.of("bkCanvas"), m, right, UP, 1.84, 4.14, within(CANVAS[what]), [1, 1, 1], 14)
          const R = 0.92
          const q = add(m, UP, 4.14 - R)
          run(y, straight(add(m, right, R), add(add(m, right, R), UP, 4.14 - R), inward, right), PICTURE)
          run(y, straight(add(m, right, -R), add(add(m, right, -R), UP, 4.14 - R), inward, mul(right, -1)), PICTURE)
          run(y, straight(add(m, right, -R - 0.17), add(m, right, R + 0.17), inward, mul(UP, -1)), PICTURE)
          run(y, arc(q, right, UP, inward, R, { n: 20 }), PICTURE, { smooth: true })
          panel(y, "rinceau", add([x, 6.35, bay], inward, 0.03), right, 1.9, 0.72)
        }
        // Tall carved panels either side.
        for (const i of both) {
          const at = (h: number) => add(add([x, h, bay], right, i * 1.44), inward, 0.015)
          for (const [h, what] of [[2.31, i > 0 ? "music" : "trophy"], [4.69, i > 0 ? "trophy" : "music"]] as const) panel(y, what, at(h), right, 0.5, 1.67)
          panel(y, "rose", at(3.5), right, 0.5, 0.5)
        }
      }
    }
    for (const zed of COLUMNS) {
      pilaster(y, [x, 0, zed], right, 0.5, SPRING)
      sconce(y, ctx, add([x, 3.05, zed], inward, 0.16), inward, r, { arms: 3, size: 1, plate: true })
    }
    run(y, straight([x, SPRING - 0.02, SOUTH], [x, SPRING - 0.02, NORTH], inward), { from: [0, 0], strips: [[0.03, 0.01], [0.05, 0.045, "bead"], [0.09, 0.09, "egg"], [0.1, 0.12], [0, 0.13]] })
    // Outside, for whoever looks back from the balcony.
    if (p.door !== undefined) {
      const out = mul(inward, -1)
      const back = cross(UP, out)
      const face = p.side * 9.4
      const stone = y.of("bkPlaster")
      for (const bay of BAYS) {
        const [half, foot, tall] = bay === p.door ? [1.3, 0, 4.6] : [1, 1.3, 4.6]
        const spring = foot + tall - half
        const k = (h: number) => mul([0.6, 0.55, 0.48], 0.5 + 0.3 * step(-3, 5, h))
        for (const i of both) sheeted(stone, add([face, (spring - 7) / 2, bay], back, i * (half + (2 - half) / 2)), back, UP, 2 - half, spring + 7, (_, v) => k(-7 + v * 12))
        sheeted(stone, [face, (foot - 7) / 2, bay], back, UP, half * 2, foot + 7, (_, v) => k(-7 + v * 7))
        spandrel(stone, [face, spring, bay], back, UP, 4, 13.6 - spring, half, () => k(6))
        run(y, arc([face, spring, bay], back, UP, out, half, { n: 14 }), { from: [0, 0], strips: [[0.05, 0.01, "plain", CREAM], [0.07, 0.12, "plain", CREAM], [0.1, 0.15, "bead", CREAM], [0.1, 0.24, "plain", CREAM], [0, 0.26, "plain", CREAM]] }, { smooth: true })
        for (const i of both) run(y, straight(add([face, foot, bay], back, i * half), add([face, spring, bay], back, i * half), out, mul(back, i)), { from: [0, 0], strips: [[0.05, 0.01, "plain", CREAM], [0.07, 0.12, "plain", CREAM], [0.1, 0.24, "plain", CREAM], [0, 0.26, "plain", CREAM]] })
      }
      run(y, straight([face, 6.6, SOUTH], [face, 6.6, NORTH], out), { from: [0, 0], strips: [[0.1, 0.04, "plain", CREAM], [0.12, 0.2, "egg", CREAM], [0.24, 0.24, "plain", CREAM], [0.26, 0.36, "plain", CREAM], [0, 0.4, "plain", CREAM]] })
    }
  })
})
// A carved panel in its own gilt frame.
function panel(y: Yard, what: Carving, o: P3, right: P3, w: number, h: number) {
  carving(y, what, o, right, UP, w, h)
  run(y, around(o, right, UP, w - 0.02, h - 0.02), FILLET)
}
function dado(y: Yard, a: P3, b: P3, out: P3) {
  const right = cross(UP, out)
  const L = Math.hypot(b[0] - a[0], b[2] - a[2])
  const mid = lerp3(a, b, 0.5)
  sheeted(y.of("bkBreccia"), add(add(mid, UP, DADO / 2), out, 0.03), right, UP, L, DADO, (_, v) => mul(PORTORO, 0.6 + 0.6 * v), { cells: [1, 2], shift: [a[2], 0] })
  const p = (f: number, h: number) => add(add(lerp3(a, b, f), UP, h), out, 0.03)
  run(y, straight(p(0, 0), p(1, 0), out), { from: [0.05, 0], strips: [[0.05, 0.12, "plain", PORTORO], [0.03, 0.15, "bead"], [0, 0.19, "leaf"]] })
  run(y, straight(p(0, DADO - 0.12), p(1, DADO - 0.12), out), { from: [0, 0], strips: [[0.02, 0.01], [0.03, 0.04, "bead"], [0.07, 0.09, "egg"], [0.08, 0.13], [-0.03, 0.14]] })
  const n = Math.max(1, Math.round(L / 1.3))
  for (let i = 0; i < n; i++) {
    const c = p((i + 0.5) / n, 0.6)
    run(y, around(c, right, UP, L / n - 0.26, 0.58), FILLET)
    carving(y, "rinceau", add(c, out, 0.006), right, UP, Math.min(1.02, L / n - 0.36), 0.4)
  }
}
// Two leaves thrown open to the night.
function doors(y: Yard, [x, , zed]: P3, inward: P3, half: number, spring: number) {
  for (const i of both) {
    const hinge: P3 = [x - inward[0] * 0.38, 0, zed + i * half]
    const way = unit([-inward[0], 0, i * 0.25])
    const face = cross(way, UP)
    const mid = add(add(hinge, way, half / 2), UP, spring / 2)
    for (const f of both) {
      const out = mul(face, f)
      const right = cross(UP, out)
      run(y, around(add(mid, out, 0.02), right, UP, half - 0.2, spring - 0.2), { from: [0, 0], strips: [[0.02, 0], [0.025, 0.03, "bead"], [0.025, 0.09, "plain", WALNUT], [0, 0.1]] })
      for (let k = 1; k < 5; k++) tube(y.of("bkGilt"), [add(add(mid, right, -half / 2 + 0.1), UP, (k / 5 - 0.5) * (spring - 0.2)), add(add(mid, right, half / 2 - 0.1), UP, (k / 5 - 0.5) * (spring - 0.2))], 0.014, LEAF, { sides: 4, caps: false })
    }
    tube(y.of("bkGilt"), [add(mid, UP, -spring / 2 + 0.1), add(mid, UP, spring / 2 - 0.1)], 0.014, LEAF, { sides: 4, caps: false })
  }
}

// ── The two ends ─────────────────────────────────────────────────────────────
const bkNorth = defineBuilder(z.object({}).strict(), (ctx) => {
  yard(ctx, (y, r) => {
    const s = y.of("bkPlaster")
    const wide = 5.7
    // Behind the stage, and up to the gallery.
    sheeted(y.of("bkDamask"), [0, 4, NORTH + 0.02], X, UP, 18, 8, mul(CRIMSON, 0.5), { turn: true })
    const front = NORTH + 1.7
    cornice(y, [-wide, LEDGE, front], [wide, LEDGE, front], Z)
    slab(y.of("bkWalnut"), [-wide, DECK - 0.12, NORTH], [wide, DECK, front], () => mul(WALNUT, 0.7), { skip: "nsew" })
    // Coffers under the gallery.
    sheeted(s, [0, LEDGE - 0.01, (NORTH + front) / 2], X, Z, wide * 2, front - NORTH, mul(OCHRE, 0.4))
    for (let i = 0; i < 7; i++) carving(y, "rose", [-4.8 + i * 1.6, LEDGE - 0.03, (NORTH + front) / 2], X, Z, 1.1, 1.1)
    const posts = [-5.5, -3.6, -1.35, 1.35, 3.6, 5.5]
    for (const x of posts) pedestal(y, [x, DECK, front + 0.06], Z)
    for (let i = 0; i + 1 < posts.length; i++) balustrade(y, [posts[i] + 0.2, DECK, front + 0.06], [posts[i + 1] - 0.2, DECK, front + 0.06], 0.96, { every: 0.25 })
    // Three tall windows with the moon behind them, and three small ones over.
    const wall = (x0: number, x1: number, h0: number, h1: number) => sheeted(s, [(x0 + x1) / 2, (h0 + h1) / 2, NORTH], X, UP, x1 - x0, h1 - h0, (u, v) => mul(OCHRE, 0.42 + 0.25 * lumps(lerp(x0, x1, u) * 0.8, lerp(h0, h1, v) * 0.8, 5)), { cells: [2, 3] })
    const holes: [number, number, number][] = [[-3.5, 1.9, 3.7], [0, 2.3, 4.3], [3.5, 1.9, 3.7]]
    let from = -9
    for (const [x, w, h] of holes) {
      const [a, b] = [x - w / 2, x + w / 2]
      wall(from, a, DECK, HIGH)
      const spring = DECK + 0.15 + h - w / 2
      spandrel(s, [x, spring, NORTH], X, UP, w, HIGH - spring, w / 2, () => mul(OCHRE, 0.55))
      archWindow(y, [x, DECK + 0.15, NORTH], X, w, h, { bars: [2, 6], deep: 0.3, pane: "bkMoonHigh", view: x < 0 ? [0, 0.44] : x > 0 ? [0.98, 0.72] : [0.36, 0.9] })
      from = b
    }
    wall(from, 9, DECK, HIGH)
    for (const x of [-5.25, -1.85, 1.85, 5.25]) pilaster(y, [x, DECK, NORTH], X, 0.42, HIGH - DECK - 0.05, { foot: 0.6 })
    for (const x of [-1.85, 1.85]) sconce(y, ctx, [x, 10.7, NORTH + 0.14], Z, r, { arms: 3 })
    // The end walls of the two aisles.
    for (const side of both) {
      const x = side * 7.65
      dado(y, [x - 1.35, 0, NORTH + 0.03], [x + 1.35, 0, NORTH + 0.03], Z)
      for (const i of both) { carving(y, i > 0 ? "trophy" : "music", [x + i * 0.75, 2.85, NORTH + 0.05], X, UP, 0.9, 3); carving(y, "rose", [x + i * 0.75, 4.95, NORTH + 0.05], X, UP, 0.9, 0.9) }
      run(y, straight([x - 1.35, SPRING, NORTH + 0.03], [x + 1.35, SPRING, NORTH + 0.03], Z), { from: [0, 0], strips: [[0.05, 0.045, "bead"], [0.09, 0.09, "egg"], [0, 0.13]] })
      sheeted(s, [x, 6.6, NORTH + 0.02], X, UP, 2.7, 1.8, mul(OCHRE, 0.35))
    }
  })
})
const bkSouth = defineBuilder(z.object({}).strict(), (ctx) => {
  yard(ctx, (y, r) => {
    const back: P3 = [0, 0, -1]
    const right = cross(UP, back)
    const silk = y.of("bkDamask")
    const tone: P3 = [0.5, 0.29, 0.1]
    const flat = (x0: number, x1: number, h0: number, h1: number, k = 0.75) => sheeted(silk, [(x0 + x1) / 2, (h0 + h1) / 2, SOUTH], right, UP, x1 - x0, h1 - h0, mul(tone, k), { turn: true, cells: [2, 3], shift: [h0, x0] })
    for (const side of both) {
      const [a, b] = [side * 1.7, side * 9]
      flat(Math.min(a, b), Math.max(a, b), DADO, LEDGE)
      dado(y, [Math.min(a, b), 0, SOUTH], [Math.max(a, b), 0, SOUTH], back)
      for (const x of [2.55, 4.2, 5.7]) pilaster(y, [side * x, 0, SOUTH], right, 0.46, SPRING)
      for (const x of [3.38, 4.95]) carving(y, x > 4 ? "trophy" : "music", [side * x, 3.45, SOUTH - 0.02], right, UP, 0.92, 4.2)
      sconce(y, ctx, [side * 2.55, 3.05, SOUTH - 0.16], back, r)
      // The doors, folded back into the hall beyond.
      const hinge: P3 = [side * 1.62, 0, SOUTH + 0.42]
      const way = unit([side * -0.22, 0, 1])
      const face = mul(cross(way, UP), side)
      const e = cross(UP, face)
      slab(y.of("bkWalnut"), [side * 1.62 - 0.03, 0, SOUTH + 0.4], [side * 1.62 + 0.03, 4.7, SOUTH + 1.9], () => mul(WALNUT, 0.6), { skip: "b" })
      for (const h of [1.1, 3.2]) carving(y, h > 2 ? "urn" : "rose", add(add(add(hinge, way, 0.78), UP, h), face, 0.05), e, UP, 0.95, h > 2 ? 2.2 : 0.95)
    }
    flat(-1.7, 1.7, 4.8, LEDGE)
    // The doorcase.
    const jamb: Profile = { from: [0, 0], strips: [[0.05, 0.01], [0.06, 0.05, "bead"], [0.06, 0.2, "laurel"], [0.1, 0.24, "egg"], [0.1, 0.3, "plain", PORTORO], [0, 0.32]] }
    for (const side of both) run(y, straight([side * 1.7, 0, SOUTH], [side * 1.7, 4.8, SOUTH], back, [side, 0, 0]), jamb)
    run(y, straight([-2, 4.8, SOUTH], [2, 4.8, SOUTH], back), jamb)
    carving(y, "rinceau", [0, 5.55, SOUTH - 0.05], right, UP, 2.6, 0.8)
    run(y, straight([-2.1, 6, SOUTH], [2.1, 6, SOUTH], back), { from: [0, 0], strips: [[0.06, 0.04, "bead"], [0.14, 0.12, "egg"], [0.24, 0.15], [0.28, 0.24, "leaf"], [0, 0.26]] })
    carving(y, "sun", [0, 6.95, SOUTH - 0.05], right, UP, 1.1, 1.1)
    cornice(y, [5.7, LEDGE, SOUTH], [-5.7, LEDGE, SOUTH], back)
    flat(-9, 9, DECK, HIGH, 0.6)
    plate(y.of("bkCanvas"), [0, 11, SOUTH - 0.04], right, UP, 4.6, 3.7, within(CANVAS.harbour), [0.9, 0.9, 0.9])
    run(y, around([0, 11, SOUTH - 0.02], right, UP, 4.6, 3.7), PICTURE)
    for (const x of [-4.2, 4.2]) { plate(y.of("bkCanvas"), [x, 11, SOUTH - 0.04], right, UP, 2, 2.4, within(CANVAS[x < 0 ? "sun" : "court"]), [0.9, 0.9, 0.9]); run(y, around([x, 11, SOUTH - 0.02], right, UP, 2, 2.4), PICTURE) }
    for (const x of [-5.5, -2.75, 2.75, 5.5]) pilaster(y, [x, DECK, SOUTH], right, 0.42, HIGH - DECK - 0.05, { foot: 0.6 })
    // The hall beyond the doors, by one lamp.
    slab(y.of("bkFloor"), [-1.8, -0.08, SOUTH], [1.8, 0, SOUTH + 2.2], () => mul(PORTORO, 0.6), { skip: "bnsew" })
    sheeted(silk, [0, 2.5, SOUTH + 2.05], right, UP, 3.6, 5, (u, v) => mul([0.4, 0.2, 0.06], 0.18 + 0.5 * Math.exp(-(((u - 0.5) * 3) ** 2 + ((v - 0.5) * 3) ** 2))), { turn: true, cells: [6, 8] })
    for (const side of both) sheeted(silk, [side * 1.78, 2.5, SOUTH + 1.2], side < 0 ? [0, 0, -1] : Z, UP, 2.2, 5, mul([0.3, 0.15, 0.05], 0.25), { turn: true })
    sheeted(y.of("bkPlaster"), [0, 4.95, SOUTH + 1.2], X, Z, 3.6, 2.2, mul(OCHRE, 0.12))
  })
})

// ── Overhead ─────────────────────────────────────────────────────────────────
const bkCeiling = defineBuilder(z.object({}).strict(), (ctx) => {
  yard(ctx, (y) => {
    const s = y.of("bkPlaster")
    const [hx, zs, zn] = [5.8, SOUTH, NORTH]
    const reach = 1.15
    const inset = (v: number) => reach * (1 - Math.cos((v * Math.PI) / 2))
    const rise = (v: number) => COVE + (SKY - COVE) * Math.sin((v * Math.PI) / 2)
    const blue: P3 = [0.1, 0.13, 0.17]
    const tone = (u: number, v: number, L: number): P3 => mul(lerp3(OCHRE, blue, 0.55), 0.4 + 0.25 * lumps(u * L, v * 3, 7) + 0.1 * v)
    // The high cornice, right round, and the cove that bends to the ceiling from it.
    const ring: [P3, P3, P3][] = [[[-hx, HIGH, zs], [-hx, HIGH, zn], X], [[hx, HIGH, zn], [hx, HIGH, zs], [-1, 0, 0]], [[-hx, HIGH, zn], [hx, HIGH, zn], Z], [[hx, HIGH, zs], [-hx, HIGH, zs], [0, 0, -1]]]
    for (const [a, b, out] of ring) {
      run(y, straight(a, b, out), { from: [0, 0], strips: [[0.04, 0.01], [0.05, 0.05, "bead"], [0.05, 0.13, "vine"], [0.1, 0.19, "egg"], [0.26, 0.2, "plain", OCHRE], [0.26, 0.25, "plain", OCHRE], [0.32, 0.33, "leaf"], [0.33, 0.36], [0, 0.37]] })
      const L = Math.hypot(b[0] - a[0], b[2] - a[2])
      const along = unit([b[0] - a[0], 0, b[2] - a[2]])
      const at = (u: number, v: number): P3 => { const q = inset(v); return add(add([a[0], rise(v), a[2]], along, q + (L - 2 * q) * u), out, q) }
      const flip = cross(along, UP)
      const right = flip[0] * out[0] + flip[2] * out[2] > 0
      s.sheet(Math.round(L), 7, (u, v) => at(right ? u : 1 - u, v), (u, v) => [u * L, v * 1.6], (u, v) => tone(u, v, L))
      const n = Math.round(L / 4)
      for (let i = 0; i <= n; i++) {
        const f = (reach + 0.1 + ((L - 2 * reach - 0.2) * i) / n) / L
        const rib = Array.from({ length: 9 }, (_, k) => { const p = at(f, k / 8); const c = Math.cos(((k / 8) * Math.PI) / 2); const m = Math.sin(((k / 8) * Math.PI) / 2); return { o: p, out: along, up: unit(add(mul(out, c), UP, -m)) } })
        run(y, rib, { from: [-0.12, 0], strips: [[-0.11, 0.04], [-0.07, 0.05, "bead"], [0.07, 0.05, "laurel"], [0.11, 0.05, "bead"], [0.12, 0]] }, { smooth: true })
      }
      // A gilded branch between each two ribs, bent to the cove.
      const box = within([1163, 0, 885, 335])
      const g = y.of("bkCarving")
      for (let i = 0; i < n; i++) {
        const [f0, f1] = [(i + 0.2) / n, (i + 0.8) / n]
        g.sheet(6, 5, (u, v) => { const p = at(lerp(f0, f1, right ? u : 1 - u), 0.18 + v * 0.62); return add(add(p, out, 0.02), UP, -0.02) }, (u, v) => box(u, v), () => mul(LEAF, 0.9))
      }
    }
    // The painted ceiling: the sky in the middle, and a round heaven at either end.
    const [x1, z1, z0] = [hx - reach, zs - reach, zn + reach]
    const down = X
    sheeted(s, [0, SKY, (z0 + z1) / 2], down, Z, x1 * 2, z1 - z0, mul(lerp3(OCHRE, blue, 0.4), 0.42), { cells: [4, 10] })
    const panel = (cz: number, w: number, d: number) => { run(y, around([0, SKY, cz], [-1, 0, 0], Z, w, d).map((f) => ({ ...f, out: mul(UP, -1) })), { from: [0, 0], strips: [[0.05, 0.01], [0.09, 0.06, "bead"], [0.13, 0.2, "laurel"], [0.16, 0.27, "egg"], [0.1, 0.34, "leaf"], [0, 0.4]] }) }
    plate(y.of("bkCeiling"), [0, SKY - 0.02, -9], X, Z, 8.2, 11, (u, v) => [1 - u, v], [1, 1, 1])
    panel(-9, 8.2, 11)
    for (const [cz, what] of [[2, "sun"], [-20, "court"]] as const) {
      const [rx, rz] = [3.6, 4.1]
      const uv = within(CANVAS[what], 26)
      y.of("bkCanvas").sheet(40, 6, (u, v) => { const a = u * TAU; return [Math.cos(a) * rx * v, SKY - 0.02, cz + Math.sin(a) * rz * v] }, (u, v) => { const a = u * TAU; return uv(0.5 - Math.cos(a) * v * 0.49, 0.5 + Math.sin(a) * v * 0.49) }, () => [1.05, 1.05, 1.05])
      run(y, Array.from({ length: 49 }, (_, i) => { const a = (i / 48) * TAU; return { o: [Math.cos(a) * rx, SKY, cz + Math.sin(a) * rz] as P3, out: [0, -1, 0] as P3, up: unit([Math.cos(a) / rx, 0, Math.sin(a) / rz]) } }), { from: [0, 0], strips: [[0.05, 0.01], [0.09, 0.06, "bead"], [0.13, 0.2, "laurel"], [0.16, 0.27, "egg"], [0, 0.36]] }, { smooth: true })
      for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) carving(y, "sun", [i * 3.75, SKY - 0.03, cz + j * 3.7], X, Z, 1.15, 1.15)
    }
    for (const [cz, d] of [[-3.05, 0.5], [-14.95, 0.5]]) for (let i = -2; i <= 2; i++) carving(y, "frieze", [i * 1.7, SKY - 0.03, cz], X, Z, 1.7, d * 0.9)
  })
})
const bkChandelier = defineBuilder(z.object({ as: held, ring: num(1, 14), top: num(1, 16), radius: num(0.3, 4).default(1.7), count: z.number().int().min(4).max(24).default(16) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => chandelier(y, ctx, [0, p.ring, 0], p.top - p.ring, p.radius, r, { count: p.count }))
})

// ── The stage ────────────────────────────────────────────────────────────────
const bkDais = defineBuilder(z.object({ as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y) => {
    const [w, h, front] = [6.5, 0.9, 2.2]
    sheeted(y.of("bkBreccia"), [0, h / 2, front], X, UP, w * 2, h, (_, v) => mul(PORTORO, 0.6 + 0.5 * v), { cells: [4, 2] })
    run(y, straight([-w, 0, front], [w, 0, front], Z), { from: [0.05, 0], strips: [[0.05, 0.09, "plain", PORTORO], [0.02, 0.13, "bead"], [0, 0.15]] })
    run(y, straight([-w, h - 0.13, front], [w, h - 0.13, front], Z), { from: [0, 0], strips: [[0.02, 0.01], [0.03, 0.035, "bead"], [0.07, 0.1, "egg"], [0.09, 0.115], [0.09, 0.145], [0.02, 0.15]] })
    for (let i = 0; i < 8; i++) {
      const x = -w + (i + 0.5) * ((w * 2) / 8)
      if (Math.abs(x) < 2) continue
      run(y, around([x, 0.45, front], X, UP, 1.32, 0.46), FILLET)
      carving(y, "rinceau", [x, 0.45, front + 0.008], X, UP, 1.06, 0.37)
    }
    // Boards round the edge and a deep carpet over the rest.
    slab(y.of("bkWalnut"), [-w, h - 0.02, -front], [w, h + 0.004, front], () => mul(WALNUT, 1.1), { skip: "bnsew" })
    slab(y.of("bkRug"), [-6.2, h, -1.6], [6.2, h + 0.022, 1.95], (q) => mul(CRIMSON, 0.6 + 0.4 * step(-1.6, 0.4, q[2])), { skip: "b" })
    for (const zed of [1.8, -1.45]) run(y, straight([-6.1, h + 0.026, zed - 0.05], [6.1, h + 0.026, zed - 0.05], UP, Z), { from: [0, 0], strips: [[0.001, 0.1, "guilloche"]] }, { tint: mul(LEAF, 0.7) })
    for (const side of both) run(y, straight([side * 6.1, h + 0.026, -1.45], [side * 6.1, h + 0.026, 1.8], UP, [-side, 0, 0]), { from: [0, 0], strips: [[0.001, 0.1, "guilloche"]] }, { tint: mul(LEAF, 0.7) })
  })
})
const bkStep = defineBuilder(z.object({ as: held, width: num(0.5, 8), height: num(0.05, 1), depth: num(0.1, 2) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y) => {
    const [w, h, d] = [p.width / 2, p.height, p.depth / 2]
    slab(y.of("bkBreccia"), [-w, 0, -d], [w, h, d], (q) => mul(PORTORO, q[2] > 0 ? 1.1 : 0.6), { skip: "b" })
    run(y, straight([-w, h - 0.06, d], [w, h - 0.06, d], Z), { from: [0, 0], strips: [[0.02, 0.01], [0.03, 0.04, "bead"], [0.03, 0.062], [0, 0.064]] })
    for (const i of both) run(y, straight([i * w, h - 0.06, -d], [i * w, h - 0.06, d], [i, 0, 0]), { from: [0, 0], strips: [[0.02, 0.01], [0.03, 0.04, "bead"], [0.03, 0.062], [0, 0.064]] })
    // The carpet comes down over it, held by a rod.
    const c = Math.min(1.25, w - 0.2)
    const rug = y.of("bkRug")
    rug.sheet(6, 8, (u, v) => { const f = v * (p.depth + h); const over = f > h; return [(u - 0.5) * 2 * c, over ? h + 0.016 : f, over ? d + 0.045 - (f - h) : d + 0.045] }, (u, v) => [u * c * 2, v * (p.depth + h)], (u, v) => mul(CRIMSON, (v * (p.depth + h) > h ? 1 : 0.6) * (Math.abs(u - 0.5) > 0.42 ? 0.4 : 1)))
    for (const i of both) run(y, straight([i * c, h + 0.018, d], [i * c, h + 0.018, -d], UP, [-i, 0, 0]), { from: [0, 0], strips: [[0.001, 0.08, "guilloche"]] }, { tint: mul(LEAF, 0.7) })
    tube(y.of("bkGilt"), [[-c - 0.08, 0.03, d + 0.05], [c + 0.08, 0.03, d + 0.05]], 0.012, LEAF, { sides: 8 })
    for (const i of both) turned(y.of("bkGilt"), [i * (c + 0.08), 0.03, d + 0.05], [[0, 0.03], [0.022, 0.015], [0.022, -0.015], [0, -0.03]], LEAF, { sides: 10, axis: X })
  })
})
const bkBackdrop = defineBuilder(z.object({ as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    // Black velvet the width of the room, the house's crimson over it in the middle, and the banners.
    curtain(y, [0, 7.3, 0], X, 16.6, 7.3, { folds: 36, deep: 0.17, tone: [0.13, 0.012, 0.014], r, cells: 6 })
    const flag = (x: number, w: number, h: number, half: 0 | 1, zed: number) => {
      const box = [half * 512, 0, 512, 1024].map((v) => v / 1024)
      const top = 7.05
      const s = y.of("bkBanner")
      const ripple = (u: number, v: number) => Math.sin(u * 7 + x) * 0.05 * (1 - v) + Math.sin(u * 13 + v * 3) * 0.018 * (1 - v)
      const low = (u: number) => (Math.abs(u - 0.5) * 2) * 0.32
      s.sheet(18, 14, (u, v) => [x + (u - 0.5) * w, top - h + low(u) * (1 - v) + v * h, zed + ripple(u, v)], (u, v) => [box[0] + 0.004 + u * (box[2] - 0.008), 0.004 + v * 0.992], (u, v) => mul([1, 1, 1], 0.75 + 0.25 * Math.sin(u * 7 + x + 1.2) * (1 - v * 0.6)))
      y.of("bkGilt").sheet(18, 1, (u, v) => [x + (u - 0.5) * w, top - h + low(u) - 0.12 + v * 0.13, zed + ripple(u, 0) + 0.004], (u, v) => [(u * w) / 0.9, 1 - 7 / 8 + (0.02 + v * 0.96) / 8], (_, v) => mul(LEAF, 0.5 + 0.5 * v))
      tube(y.of("bkGilt"), [[x - w / 2 - 0.15, top + 0.02, zed], [x + w / 2 + 0.15, top + 0.02, zed]], 0.035, LEAF, { sides: 10 })
      for (const i of both) { urnTip(y, [x + i * (w / 2 + 0.15), top + 0.02, zed], [i, 0, 0]); tassel(y, [x + i * (w / 2 + 0.08), top, zed + 0.05], 0.8) }
      tassel(y, [x, top - h - 0.06, zed + ripple(0.5, 0)], 0.35)
    }
    for (const x of [-3.6, 3.6]) flag(x, 2, 5.2, 0, 0.32)
    flag(0, 2.3, 5.6, 1, 0.42)
    // A carved pelmet across the front, with looped velvet under it.
    const [front, h] = [3.45, 7.72]
    const wide = 5.55
    slab(y.of("bkWalnut"), [-wide, h - 0.62, front - 0.24], [wide, h, front], () => mul(WALNUT, 0.6), { skip: "" })
    for (let i = 0; i < 6; i++) carving(y, "frieze", [-wide + (i + 0.5) * ((wide * 2) / 6), h - 0.31, front + 0.012], X, UP, (wide * 2) / 6, 0.42)
    run(y, straight([-wide, h - 0.1, front], [wide, h - 0.1, front], Z), { from: [0, 0], strips: [[0.03, 0.01], [0.04, 0.05, "bead"], [0.1, 0.13, "egg"], [0.14, 0.2, "leaf"], [0, 0.22]] })
    run(y, straight([-wide, h - 0.64, front], [wide, h - 0.64, front], Z), { from: [0, 0], strips: [[0.05, 0.01], [0.06, 0.07, "laurel"], [0.03, 0.1, "bead"], [0, 0.11]] })
    const loops = 5
    const L = (wide * 2) / loops
    for (let i = 0; i < loops; i++) swag(y, [-wide + i * L + 0.08, h - 0.6, front - 0.06], [-wide + (i + 1) * L - 0.08, h - 0.6, front - 0.06], Z, 1.05, { tone: mul(CRIMSON, 0.78), cells: [20, 18] })
    for (let i = 0; i <= loops; i++) {
      const x = -wide + i * L
      jabot(y, [x, h - 0.58, front - 0.02], X, 0.55, i === 0 || i === loops ? 2.4 : 1.35, i < loops / 2 ? 1 : -1, { tone: mul(CRIMSON, 0.66) })
      tassel(y, [x, h - 0.6, front + 0.12], 0.55)
    }
    // The house's arms over the middle.
    const m: P3 = [0, h - 0.1, front + 0.1]
    medal(y, "sun", add(m, Z, 0.06), X, UP, 0.78)
    run(y, arc(m, X, UP, Z, 0.75, { to: TAU, n: 36 }), { from: [0, -0.02], strips: [[0.1, 0], [0.13, 0.06, "bead"], [0.11, 0.18, "laurel"], [0, 0.22]] }, { smooth: true })
    // Two scrolls climb the shelf to it, each a leafed stem with its ends rolled up.
    for (const i of both) {
      const on = (q: number, up: number, off = 0.02): P3 => [m[0] + i * q, h + 0.1 + up, front + off]
      const roll = (cx: number, cy: number, R: number, from: number, turns: number, n = 14): P3[] => Array.from({ length: n }, (_, k) => { const f = k / (n - 1); const a = from + f * turns * TAU; return on(cx + Math.cos(a) * R * (0.28 + 0.72 * f), cy + Math.sin(a) * R * (0.28 + 0.72 * f)) })
      const stem = curve([...roll(1.32, 0.42, 0.24, 0.6, -1.2), on(1.75, 0.2), on(2.3, 0.13), on(2.85, 0.2), ...roll(3.05, 0.3, 0.17, 0.4, 1.25).reverse()], 64)
      tube(y.of("bkGilt"), stem, (f) => [0.05 * (0.45 + Math.sin(f * Math.PI)), 0.035 * (0.45 + Math.sin(f * Math.PI))], LEAF, { sides: 7 })
      for (const [q, up, lean, tall] of [[1.72, 0.2, 0.9, 0.4], [2.02, 0.15, 0.6, 0.34], [2.4, 0.13, -0.5, 0.34], [2.7, 0.15, -0.8, 0.28]] as const) acanthus(y.of("bkGilt"), on(q, up, 0.03), unit([i * lean * 0.3, 0.2, 1]), tall, 0.24, 0.1)
    }
  })
})
const urnTip = (y: Yard, o: P3, axis: P3) => turned(y.of("bkGilt"), o, [[0.02, 0], [0.07, 0.03], [0.075, 0.08], [0.03, 0.12], [0.045, 0.16], [0, 0.24]], LEAF, { sides: 10, axis })
const bkCage = defineBuilder(z.object({ as: held, width: num(0.5, 8), depth: num(0.5, 8), height: num(0.5, 8) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const g = y.of("bkIron")
    const [w, d, h] = [p.width / 2 - 0.05, p.depth / 2 - 0.05, p.height]
    const edge: [P3, P3][] = [[[-w, 0, d], [w, 0, d]], [[w, 0, d], [w, 0, -d]], [[w, 0, -d], [-w, 0, -d]], [[-w, 0, -d], [-w, 0, d]]]
    slab(y.of("bkWalnut"), [-w - 0.08, 0, -d - 0.08], [w + 0.08, 0.16, d + 0.08], () => mul(WALNUT, 0.7), { skip: "b" })
    for (const [a, b] of edge) {
      const L = Math.hypot(b[0] - a[0], b[2] - a[2])
      const n = Math.round(L / 0.29)
      const out = unit(cross(unit([b[0] - a[0], 0, b[2] - a[2]]), UP))
      for (let i = 0; i <= n; i++) {
        const q = lerp3(a, b, i / n)
        const post = i === 0 || i === n
        tube(g, Array.from({ length: 9 }, (_, k) => add(q, UP, 0.16 + (k / 8) * (h - 0.45))), post ? 0.038 : 0.018, [1, 1, 1], { sides: post ? 8 : 6, caps: false })
        if (!post) for (const k of [0.35, 0.7]) turned(g, add(q, UP, h * k), [[0.018, -0.05], [0.036, -0.015], [0.036, 0.015], [0.018, 0.05]], [1.5, 1.2, 0.7], { sides: 8 })
        // Bars bend in to the crown.
        tube(g, curve([add(q, UP, h - 0.3), add(mul(q, 0.93), UP, h - 0.12), add(mul(q, 0.62), UP, h + 0.3), add(mul(q, 0.12), UP, h + 0.52)], 9), post ? 0.032 : 0.015, [1, 1, 1], { sides: 5, caps: false })
      }
      for (const k of [0.16, 0.5, 0.86]) run(y, straight(add(a, UP, h * k), add(b, UP, h * k), out), { from: [-0.03, 0], strips: [[0.03, 0], [0.04, 0.03, "bead"], [0.03, 0.09, "vine"], [-0.03, 0.09]] }, { tint: mul(LEAF, 0.8) })
      run(y, straight(add(a, out, 0.08), add(b, out, 0.08), out), { from: [0, 0.02], strips: [[0.03, 0.05, "bead"], [0.02, 0.14, "laurel"], [0, 0.16]] })
    }
    turned(y.of("bkGilt"), [0, h + 0.46, 0], [[0.24, 0], [0.26, 0.05], [0.12, 0.1], [0.1, 0.18], [0.18, 0.28], [0.12, 0.38], [0.03, 0.44], [0, 0.6]], LEAF, { sides: 18, lobes: 9, depth: 0.12 })
    for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) urnTip(y, [i * w, h - 0.28, j * d], UP)
    // Deep straw.
    const straw = y.of("wyrmDry")
    for (let i = 0; i < 900; i++) {
      const [x, zed, a] = [r(-w, w) * 0.97, r(-d, d) * 0.96, r(0, TAU)]
      const L = r(0.14, 0.34)
      const lift = 0.17 + 0.1 * lumps(x * 2, zed * 2) + r(0, 0.05)
      const [cx, cz] = [Math.cos(a), Math.sin(a)]
      const q: P3 = [x, lift, zed]
      const e = add(q, [cx, r(-0.12, 0.2), cz], L)
      straw.tri(q, add(q, [-cz, 0.4, cx], 0.012), e, [0, 0], [0.02, 0], [0, 0.1], mul([0.72, 0.5, 0.2], r(0.45, 1.2)))
    }
  })
})
// `only` makes one part of it, for a curtain the story draws: its rail, its cloth, or the cords that tie it back.
const bkCurtain = defineBuilder(z.object({ as: held, only: z.enum(["rail", "cloth", "ties"]).optional(), width: num(0.3, 24), height: num(0.3, 12), gather: num(0, 1), folds: num(2, 80).default(12), deep: num(0.01, 0.5).default(0.1), tone: z.enum(["crimson", "black", "gold"]).default("crimson"), rail: z.enum(["pelmet", "rod", "none"]).default("pelmet"), tie: num(0.1, 0.9).default(0.4) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const tone = { crimson: CRIMSON, black: BLACK, gold: [0.2, 0.105, 0.026] as P3 }[p.tone]
    if (p.only !== "rail") curtain(y, [0, p.height, 0], X, p.width, p.height - 0.02, { gather: p.gather, tie: p.tie, folds: p.folds, deep: p.deep, tone, of: p.tone === "gold" ? "bkSatin" : "bkVelvet", r, cells: 7, ...(p.only ? { cloth: p.only === "cloth", bound: p.only === "ties" } : {}), slack: p.tone === "gold" ? 0.12 : 0 })
    if (p.only === "cloth" || p.only === "ties") return
    const w = p.width / 2 + 0.12
    if (p.rail === "rod") {
      tube(y.of("bkGilt"), [[-w - 0.12, p.height + 0.03, 0], [w + 0.12, p.height + 0.03, 0]], 0.045, LEAF, { sides: 12 })
      for (const i of both) { urnTip(y, [i * (w + 0.12), p.height + 0.03, 0], [i, 0, 0]); tassel(y, [i * w, p.height, 0.08], 0.7) }
      for (let i = 0; i <= Math.round(p.width / 0.24); i++) { const x = -p.width / 2 + i * 0.24; tube(y.of("bkGilt"), Array.from({ length: 11 }, (_, k): P3 => [x, p.height + 0.03 + Math.cos((k / 10) * TAU) * 0.075, Math.sin((k / 10) * TAU) * 0.075]), 0.009, LEAF, { sides: 4, caps: false }) }
      const n = Math.max(2, Math.round(p.width / 1.7))
      for (let i = 0; i < n; i++) swag(y, [-w + ((i * 2 * w) / n), p.height, 0.1], [-w + (((i + 1) * 2 * w) / n), p.height, 0.1], Z, 0.72, { tone: mul(CRIMSON, 0.72), cells: [16, 13] })
    }
    if (p.rail === "pelmet") {
      const h = p.height
      slab(y.of("bkGilt"), [-w, h, -0.1], [w, h + 0.05, 0.14], () => mul(LEAF, 0.6))
      run(y, straight([-w, h - 0.02, 0.14], [w, h - 0.02, 0.14], Z), { from: [0, 0], strips: [[0.03, 0.01], [0.04, 0.05, "bead"], [0.05, 0.19, "vine"], [0.09, 0.25, "egg"], [0, 0.27]] })
      for (const i of both) run(y, straight([i * w, h - 0.02, -0.12], [i * w, h - 0.02, 0.14], [i, 0, 0]), { from: [0, 0], strips: [[0.03, 0.01], [0.04, 0.05, "bead"], [0.05, 0.19, "vine"], [0.09, 0.25, "egg"], [0, 0.27]] })
      swag(y, [-w + 0.05, h, 0.12], [0, h + 0.02, 0.12], Z, 0.6, { tone: mul(tone, 1.15) })
      swag(y, [0, h + 0.02, 0.14], [w - 0.05, h, 0.14], Z, 0.6, { tone: mul(tone, 1.15) })
      for (const i of both) jabot(y, [i * (w - 0.1), h, 0.14], X, 0.5, 1.7, -i, { tone })
      jabot(y, [0, h, 0.18], X, 0.34, 0.9, 1, { tone })
      carving(y, "sun", [0, h + 0.2, 0.24], X, UP, 0.52, 0.52)
      for (const i of both) acanthus(y.of("bkGilt"), [i * 0.3, h + 0.16, 0.16], unit([i, 0, 0.4]), 0.36, 0.24, 0.16)
    }
  })
})

// ── Furniture ────────────────────────────────────────────────────────────────
const bkTorchere = defineBuilder(z.object({ as: held, height: num(0.5, 3).default(1.75) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const g = y.of("bkGilt")
    const H = p.height
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5
      const d: P3 = [Math.cos(a), 0, Math.sin(a)]
      const at = (q: number, h: number) => add([0, h, 0], d, q)
      tube(g, curve([at(0.03, 0.42), at(0.13, 0.36), at(0.1, 0.18), at(0.24, 0.1), at(0.27, 0.03), at(0.22, 0.025)], 16), (f) => [0.034 - 0.012 * f, 0.024], LEAF, { sides: 7, across: unit(cross(UP, d)) })
      acanthus(g, at(0.06, 0.2), d, 0.24, 0.13, 0.1, LEAF, [6, 7])
    }
    turned(g, [0, 0.34, 0], [[0.03, 0], [0.07, 0.04], [0.05, 0.1], [0.028, 0.14], [0.03, 0.4], [0.055, 0.44], [0.06, 0.5], [0.03, 0.55], [0.024, 0.8], [0.032, 0.95], [0.08, 1.02], [0.095, 1.1], [0.04, 1.16], [0.03, 1.22], [0.07, H - 0.36], [0.1, H - 0.33]].map(([q, h]) => [q, (h * (H - 0.33)) / (H - 0.33)] as P2), (f, a) => mul(LEAF, 0.6 + 0.4 * Math.abs(Math.sin(a * TAU * 3 + f * 9))), { sides: 14 })
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU
      const d: P3 = [Math.cos(a), 0, Math.sin(a)]
      const at = (q: number, h: number) => add([0, H + h, 0], d, q)
      tube(g, curve([at(0.04, -0.1), at(0.13, -0.17), at(0.25, -0.12), at(0.27, 0)], 9), (f) => 0.014 - 0.004 * f, LEAF, { sides: 5, caps: false })
      taper(y, ctx, at(0.27, 0), r, { halo: 0.36 })
    }
    turned(g, [0, H - 0.05, 0], [[0.03, 0], [0.05, 0.05], [0.025, 0.1], [0.035, 0.22]], LEAF, { sides: 10 })
    taper(y, ctx, [0, H + 0.18, 0], r, { high: 0.2, halo: 0.4 })
  })
})
const SILVER: P3 = [1, 1, 1]
const bkBanquet = defineBuilder(z.object({ as: held, length: num(0.5, 6), width: num(0.4, 2), height: num(0.4, 1.2), lay: z.enum(["wine", "feast"]).default("feast") }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const [w, d, h] = [p.length / 2, p.width / 2, p.height]
    // One cloth: flat on the board and falling in folds to the floor, ivory over a gold underskirt.
    const fall = (tone: P3, of: string, reach: number, low: number, fold: number, seed: number) => {
      const s = y.of(of)
      const round = 2 * (w + d) * 2
      const at = (t: number): [P2, P2] => { let q = t * round; for (const [x0, z0, dx, dz, L, nx, nz] of [[-w, d, 1, 0, w * 2, 0, 1], [w, d, 0, -1, d * 2, 1, 0], [w, -d, -1, 0, w * 2, 0, -1], [-w, -d, 0, 1, d * 2, -1, 0]]) { if (q <= L + 1e-6) return [[x0 + dx * q, z0 + dz * q], [nx, nz]]; q -= L } return [[-w, d], [-1, 0]] }
      const n = Math.round(round / 0.055)
      s.sheet(n, 7, (u, v) => {
        const [[x, zed], [nx, nz]] = at(u)
        const k = 1 - v
        const a = u * round * 7.5 + seed + lumps(u * 30, seed) * 3
        // Corners hang out past the board, in a point.
        const corner = Math.exp(-(Math.min(...[[-w, -d], [w, -d], [w, d], [-w, d]].map(([a2, b2]) => Math.hypot(a2 - x, b2 - zed))) ** 2) / 0.02)
        const out = reach + k * (0.05 + corner * 0.09) + Math.sin(a) * fold * k ** 0.6
        return [x + nx * out + Math.sign(x) * corner * k * 0.04, lerp(low, h, v), zed + nz * out + Math.sign(zed) * corner * k * 0.04]
      }, (u, v) => (of === "bkDamask" ? [v * h, u * round] : [u * round, v * h]), (u, v) => mul(tone, 0.5 + 0.5 * v + 0.26 * Math.sin(u * round * 7.5 + seed + lumps(u * 30, seed) * 3 + 0.9) * (1 - v * 0.7)))
    }
    fall(mul([0.6, 0.34, 0.1], 1), "bkDamask", 0.012, 0.012, 0.03, 0)
    fall([0.78, 0.7, 0.56], "bkDamask", 0.024, h * 0.52, 0.026, 3)
    slab(y.of("bkDamask"), [-w - 0.02, h - 0.02, -d - 0.02], [w + 0.02, h + 0.004, d + 0.02], () => [0.86, 0.77, 0.62], { skip: "b" })
    const top = h + 0.005
    const set = (x: number, zed: number): P3 => [x, top, zed]
    const feast = p.lay === "feast"
    // Down the middle: a tree of candles, a stand of fruit, flowers.
    const n = Math.max(2, Math.round(p.length / 1.05))
    for (let i = 0; i < n; i++) {
      const x = -w + ((i + 0.5) / n) * p.length
      const kind = (i + (feast ? 0 : 1)) % 3
      if (kind === 0) {
        turned(y.of("bkGilt"), set(x, 0), [[0.12, 0], [0.11, 0.02], [0.05, 0.04], [0.03, 0.12], [0.05, 0.16], [0.028, 0.22], [0.024, 0.42], [0.05, 0.46], [0.02, 0.5], [0.02, 0.6]], LEAF, { sides: 14 })
        for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + 0.4; const q = (e: number, f: number): P3 => [x + Math.cos(a) * e, top + f, Math.sin(a) * e]; tube(y.of("bkGilt"), curve([q(0.02, 0.4), q(0.1, 0.34), q(0.19, 0.4), q(0.2, 0.47)], 8), 0.009, LEAF, { sides: 5, caps: false }); taper(y, ctx, q(0.2, 0.47), r, { halo: 0.32 }) }
        taper(y, ctx, [x, top + 0.6, 0], r, { halo: 0.34 })
      } else if (kind === 1) {
        for (const [q, at, high] of [[0.24, 0.12, 0.12], [0.15, 0.36, 0.24]]) turned(y.of("bkGilt"), set(x, 0), [[0.09, at - high], [0.03, at - high + 0.02], [0.022, at - 0.02], [q, at], [q * 1.03, at + 0.02], [q * 0.94, at + 0.012], [0, at + 0.006]], LEAF, { sides: 20 })
        for (let k = 0; k < 26; k++) { const [a, q, tier] = [r(0, TAU), Math.sqrt(r()) * 0.19, k > 17]; fruit(y, [x + Math.cos(a) * q * (tier ? 0.55 : 1), top + (tier ? 0.37 : 0.13) + (0.19 - q) * 0.35, Math.sin(a) * q * (tier ? 0.55 : 1)], r, r(0.026, 0.038)) }
        grapes(y, [x + 0.2, top + 0.13, 0.08], r)
        grapes(y, [x - 0.17, top + 0.13, -0.12], r)
      } else {
        urn(y, set(x, 0), 0.1, 0.24)
        posy(y, [x, top + 0.3, 0], 0.17, r, 56)
      }
    }
    // Along both edges: cups, bottles and plates of what is being eaten, close as they will go.
    for (const side of both) for (let i = 0; i < Math.round(p.length / 0.19); i++) {
      const x = -w + 0.12 + i * 0.19 + r(-0.03, 0.03)
      if (x > w - 0.08) continue
      const zed = side * (d - r(0.1, 0.24))
      const q = r()
      if (q < (feast ? 0.4 : 0.55)) goblet(y, set(x, zed), r(0.95, 1.2), r() < 0.8, r() < 0.45)
      else if (q < (feast ? 0.5 : 0.85)) bottle(y, set(x, zed), r, r(0.9, 1.15))
      else if (q < 0.58) jug(y, set(x, zed), r, 0.9)
      else {
        turned(y.of(r() < 0.5 ? "bkGilt" : "wyrmPewter"), set(x, zed), [[0.05, 0], [0.1, 0.014], [0.098, 0.018], [0, 0.01]], SILVER, { sides: 18 })
        const o: P3 = [x, top + 0.012, zed]
        const what = r()
        if (what < 0.3) loaf(y, o, r, 0.045)
        else if (what < 0.5) cheese(y, o, r, 0.06)
        else if (what < 0.75) for (let k = 0; k < 7; k++) fruit(y, [o[0] + Math.cos(k) * 0.045 * (k ? 1 : 0), o[1] + (k > 4 ? 0.035 : 0), o[2] + Math.sin(k) * 0.045 * (k ? 1 : 0)], r, 0.022)
        else pie(y, o, r)
      }
    }
  })
})
const grapes = (y: Yard, o: P3, r: Rand) => { for (let i = 0; i < 26; i++) { const f = i / 26; const a = r(0, TAU); const q = 0.042 * (1 - f) * r(0.5, 1); turned(y.of("wyrmGlaze"), add(o, [Math.cos(a) * q, -f * 0.13, Math.sin(a) * q]), [[0, -0.013], [0.011, -0.006], [0.013, 0.002], [0.008, 0.011], [0, 0.013]], [0.13, 0.03, 0.12], { sides: 6 }) } }
const pie = (y: Yard, o: P3, r: Rand) => turned(y.of("wyrmGoods"), o, [[0.062, 0], [0.07, 0.045], [0.078, 0.05], [0.07, 0.062], [0.04, 0.075], [0.012, 0.08], [0.01, 0.095], [0, 0.096]], (f, a) => mul([1.1, 0.6, 0.22], (0.7 + 0.4 * f) * (0.8 + 0.25 * Math.abs(Math.sin(a * TAU * 8))) * r(0.95, 1.05)), { sides: 24 })
const bkJewels = defineBuilder(z.object({ as: held, length: num(0.5, 6), width: num(0.4, 2), height: num(0.4, 1.3) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const [w, d, h] = [p.length / 2, p.width / 2, p.height]
    // An ebony cabinet on carved legs, a bed of black velvet, and a glass lid framed in gilt.
    slab(y.of("bkWalnut"), [-w, h - 0.26, -d], [w, h, d], () => mul(BLACK, 3), { skip: "b" })
    for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 1], [0, -1]]) {
      const o: P3 = [i * (w - 0.07), 0, j * (d - 0.07)]
      const v = unit([i || 0.001, 0, j])
      tube(y.of("bkGilt"), curve([add([o[0], h - 0.24, o[2]], v, 0), add([o[0], h - 0.36, o[2]], v, 0.06), add([o[0], 0.3, o[2]], v, -0.02), add([o[0], 0.05, o[2]], v, 0.05), add([o[0], 0.02, o[2]], v, 0.02)], 14), (f) => 0.045 - 0.022 * f, LEAF, { sides: 8 })
      acanthus(y.of("bkGilt"), add([o[0], h - 0.42, o[2]], v, 0.03), v, 0.24, 0.12, 0.05, LEAF, [6, 7])
    }
    for (const [out, L, at] of [[Z, w, d], [[0, 0, -1] as P3, w, d], [X, d, w], [[-1, 0, 0] as P3, d, w]] as const) {
      const right = cross(UP, out)
      const o = add([0, h - 0.13, 0], out, at)
      carving(y, "frieze", add(o, out, 0.006), right, UP, L * 1.86, 0.2)
      run(y, straight(add(add(o, UP, -0.13), right, -L), add(add(o, UP, -0.13), right, L), out), { from: [0, 0], strips: [[0.02, 0.005], [0.02, 0.035, "bead"], [0, 0.04]] })
      run(y, straight(add(add(o, UP, 0.09), right, -L), add(add(o, UP, 0.09), right, L), out), { from: [0, 0], strips: [[0.02, 0.005], [0.04, 0.035, "egg"], [0.04, 0.045], [-0.02, 0.05]] })
      // The glass and its rails.
      const g = add([0, h + 0.17, 0], out, at - 0.03)
      sheeted(y.of("bkGlass"), g, right, UP, L * 2 - 0.06, 0.3, [1, 1, 1])
      tube(y.of("bkGilt"), [add(add(g, UP, 0.15), right, -L + 0.03), add(add(g, UP, 0.15), right, L - 0.03)], 0.012, LEAF, { sides: 6 })
      for (const i of [-1, 1]) tube(y.of("bkGilt"), [add(add(g, UP, -0.15), right, i * (L - 0.03)), add(add(g, UP, 0.15), right, i * (L - 0.03))], 0.012, LEAF, { sides: 6 })
    }
    sheeted(y.of("bkGlass"), [0, h + 0.32, 0], X, [0, 0, -1], w * 2 - 0.06, d * 2 - 0.06, [1, 1, 1])
    slab(y.of("bkVelvet"), [-w + 0.03, h, -d + 0.03], [w - 0.03, h + 0.03, d - 0.03], () => mul(BLACK, 1.6), { skip: "b" })
    const bed = h + 0.03
    const gems: P3[] = [[0.9, 0.05, 0.06], [0.05, 0.6, 0.25], [0.1, 0.2, 0.95], [0.95, 0.5, 0.08], [0.6, 0.1, 0.7]]
    const gem = (o: P3, q: number) => turned(y.of("bkGem"), o, [[0, 0], [q * 0.6, q * 0.15], [q, q * 0.55], [q * 0.62, q * 0.9], [0, q * 0.92]], r.pick(gems), { sides: 8 })
    // Three great stones on stands, torcs, a golden sickle, seals, and loose gems between.
    for (const x of [-w * 0.62, 0, w * 0.62]) {
      turned(y.of("bkGilt"), [x, bed, -d * 0.35], [[0.07, 0], [0.065, 0.015], [0.02, 0.03], [0.018, 0.08], [0.05, 0.11], [0.045, 0.115]], LEAF, { sides: 14 })
      gem([x, bed + 0.1, -d * 0.35], 0.062)
    }
    for (const [x, zed, q] of [[-w * 0.3, 0.1, 0.09], [w * 0.32, 0.05, 0.1], [w * 0.78, 0.16, 0.07]]) {
      const pts = Array.from({ length: 23 }, (_, i): P3 => { const a = 0.45 + (i / 22) * (TAU - 0.9); return [x + Math.sin(a) * q, bed + 0.02 + 0.004 * Math.cos(a * 20), zed + Math.cos(a) * q] })
      tube(y.of("bkGilt"), pts, (f) => 0.012 + 0.003 * Math.sin(f * 90), LEAF, { sides: 7 })
      for (const e of [pts[0], pts[22]]) turned(y.of("bkGilt"), add(e, UP, -0.016), [[0, 0], [0.018, 0.008], [0.02, 0.018], [0.014, 0.032], [0, 0.036]], LEAF, { sides: 9 })
    }
    tube(y.of("bkGilt"), curve([[-w * 0.86, bed + 0.02, 0.26], [-w * 0.72, bed + 0.02, 0.22], [-w * 0.62, bed + 0.02, 0.08], [-w * 0.7, bed + 0.02, -0.04], [-w * 0.84, bed + 0.02, -0.08]], 18), (f) => (f < 0.3 ? 0.014 : [0.022 * (1 - f) + 0.003, 0.005] as P2), LEAF, { sides: 7 })
    for (let i = 0; i < 9; i++) turned(y.of("bkGilt"), [r(-w, w) * 0.85, bed, r(0.15, 0.38)], [[0.022, 0], [0.022, 0.014], [0.012, 0.02], [0.008, 0.045], [0.014, 0.055], [0, 0.066]], LEAF, { sides: 9 })
    for (let i = 0; i < 34; i++) gem([r(-w, w) * 0.88, bed, r(-d, d) * 0.8], r(0.012, 0.028))
  })
})
const bkSeat = defineBuilder(z.object({ as: held, stand: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const g = y.of("bkGilt")
    const v = y.of("bkVelvet")
    for (const [i, j] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) tube(g, curve(j > 0 ? [[i * 0.22, 0.43, 0.2], [i * 0.25, 0.32, 0.23], [i * 0.21, 0.12, 0.21], [i * 0.24, 0.02, 0.25]] : [[i * 0.2, 1.02, -0.3], [i * 0.21, 0.7, -0.24], [i * 0.2, 0.42, -0.21], [i * 0.21, 0.02, -0.28]], 12), (f) => 0.026 - (j > 0 ? 0.009 * f : 0.002), LEAF, { sides: 7 })
    v.sheet(10, 10, (u, q) => { const [x, zed] = [(u - 0.5) * 0.48, (0.5 - q) * 0.46]; return [x, 0.44 + 0.055 * Math.max(0, (1 - (2 * u - 1) ** 4) * (1 - (2 * q - 1) ** 4)), zed] }, (u, q) => [u * 0.48, q * 0.46], () => CRIMSON)
    for (const [out, L] of [[Z, 0.235], [[0, 0, -1] as P3, 0.235], [X, 0.225], [[-1, 0, 0] as P3, 0.225]] as const) { const right = cross(UP, out); const o = add([0, 0.38, 0], out, out[0] ? 0.235 : 0.225); run(y, straight(add(o, right, -L), add(o, right, L), out), { from: [0, 0], strips: [[0.015, 0.01], [0.012, 0.05, "leaf"], [0.01, 0.07, "bead"], [0, 0.075]] }) }
    v.sheet(8, 10, (u, q) => { const [x, h] = [(u - 0.5) * 0.36, 0.56 + q * 0.42]; return [x, h, -0.225 - q * 0.06 + 0.035 * (1 - (2 * u - 1) ** 4) * (1 - (2 * q - 1) ** 4)] }, (u, q) => [u * 0.4, q * 0.45], () => CRIMSON)
    sheeted(v, [0, 0.77, -0.27], [-1, 0, 0], UP, 0.36, 0.42, mul(CRIMSON, 0.6))
    tube(g, curve([[-0.2, 1, -0.29], [-0.12, 1.08, -0.3], [0, 1.13, -0.31], [0.12, 1.08, -0.3], [0.2, 1, -0.29]], 16), 0.026, LEAF, { sides: 7 })
    acanthus(g, [0, 1.0, -0.275], Z, 0.17, 0.16, 0.04)
    if (!p.stand) return
    // A music stand with its sheets.
    const [x, zed] = [0.1, 0.78]
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; tube(g, curve([[x, 0.4, zed], [x + Math.cos(a) * 0.1, 0.14, zed + Math.sin(a) * 0.1], [x + Math.cos(a) * 0.24, 0.02, zed + Math.sin(a) * 0.24]], 8), 0.012, LEAF, { sides: 5 }) }
    tube(g, [[x, 0.3, zed], [x, 1.02, zed]], 0.014, LEAF, { sides: 7 })
    const up = unit([0, 0.86, 0.5])
    slab(y.of("wyrmGoods"), [x - 0.001, 1.02, zed], [x, 1.03, zed + 0.001], () => SILVER)
    for (const i of both) sheeted(y.of("wyrmGoods"), add([x + i * 0.12, 1.12, zed + 0.03], UP, r(0, 0.01)), [-1, 0, 0], up, 0.22, 0.3, (_, q) => mul([1.1, 0.95, 0.7], Math.sin(q * 60) > 0.75 ? 0.35 : 1), { cells: [1, 24] })
    run(y, straight([x + 0.25, 1, zed - 0.02], [x - 0.25, 1, zed - 0.02], [0, 0, -1]), { from: [-0.03, 0], strips: [[0.03, 0], [0.03, 0.03, "bead"], [-0.03, 0.03]] })
  })
})

// ── Out on the balcony ───────────────────────────────────────────────────────
const bkBalcony = defineBuilder(z.object({ as: held, length: num(1, 20), depth: num(0.5, 8) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    // The set's gallery runs along x with its open side toward +z.
    const [w, d] = [p.length / 2, p.depth]
    const s = y.of("bkMarble")
    slab(s, [-w, -0.3, 0], [w, -0.002, d + 0.1], () => [0.05, 0.05, 0.05], { skip: "bnsew" })
    for (let i = -7; i < 7; i++) for (let j = 0; j < 7; j++) { const [x, zed] = [(i + 0.5) * (w / 7), (j + 0.5) * (d / 7)]; const [a, b] = [w / 14, d / 14]; inlay(s, [[x - a, zed - b], [x + a, zed - b], [x + a, zed + b], [x - a, zed + b]], 0.004, (i + j) % 2 ? [0.55, 0.52, 0.46] : [0.13, 0.13, 0.13], r, () => 1) }
    const STONE: P3 = [0.62, 0.6, 0.55]
    const rail = (a: P3, b: P3) => balustrade(y, a, b, 1.05, { every: 0.26, tone: [0.7, 0.62, 0.5], rail: STONE })
    rail([-w, 0, d], [w, 0, d])
    for (const i of both) rail([i * w, 0, 0.1], [i * w, 0, d])
    for (const x of [-w, 0, w]) {
      pedestal(y, [x, 0, d], Z)
      if (x) { urn(y, [x, 1, d], 0.22, 0.46, [0.7, 0.66, 0.58], "bkCarved"); posy(y, [x, 1.5, d], 0.26, r, 80, [[0.35, 0.03, 0.05], [0.5, 0.5, 0.56], [0.2, 0.02, 0.06]]) }
    }
    run(y, straight([-w - 0.1, -0.32, d + 0.1], [w + 0.1, -0.32, d + 0.1], Z), { from: [0, 0], strips: [[0.04, 0.04, "plain", STONE], [0.06, 0.14, "egg", STONE], [0.12, 0.18, "plain", STONE], [0.12, 0.31, "plain", STONE], [0, 0.32, "plain", STONE]] })
    // Great brackets hold it to the wall.
    for (const x of [-w + 0.4, 0, w - 0.4]) tube(y.of("bkCarved"), curve([[x, -2.4, 0.1], [x, -1.6, 0.5], [x, -0.9, 1.4], [x, -0.5, d - 0.3]], 14), (f) => [0.24, 0.3 - 0.12 * f], mul(STONE, 0.8), { sides: 8, across: X })
  })
})

// ── Light through the high windows ───────────────────────────────────────────
const bkShafts = defineBuilder(z.object({ from: z.array(z.tuple([vec3, num(0.1, 6)])).max(12), way: vec3, long: num(1, 60) }).strict(), (ctx, p) => {
  yard(ctx, (y) => {
    const s = y.of("bkShaft")
    const way = unit(p.way as P3)
    for (const [o, w] of p.from) for (const [i, k] of [[0, 1], [1, 0.7]] as const) {
      const side = i ? unit(cross(way, [1, 0, 0])) : unit(cross(way, UP))
      const [a, b] = [add(o as P3, side, -w / 2), add(o as P3, side, w / 2)]
      s.sheet(1, 6, (u, v) => add(lerp3(add(a, side, -v * w * 0.35), add(b, side, v * w * 0.35), u), way, v * p.long), (u, v) => [u, 1 - v], (_, v) => mul([1, 1, 1], k * (1 - v)))
    }
  })
})
// A round temple in the garden, its lamp lit: columns, a ringed frieze and a leaded dome.
const bkTemple = defineBuilder(z.object({ radius: num(1, 8).default(3), height: num(3, 16).default(8) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const [R, H] = [p.radius, p.height]
    const pale: P3 = [0.5, 0.52, 0.56]
    turned(y.of("bkMarble"), [0, 0, 0], [[R * 1.45, 0], [R * 1.45, 0.25], [R * 1.3, 0.25], [R * 1.3, 0.5], [R * 1.15, 0.5], [R * 1.15, 0.75], [0, 0.75]], pale, { sides: 32 })
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; column(y, [Math.cos(a) * R, 0.75, Math.sin(a) * R], 0.24, H * 0.58, { r, tone: pale, fine: false, band: false, foot: 0.3, cap: 0.5 }) }
    const top = 0.75 + H * 0.58
    turned(y.of("bkCarved"), [0, top, 0], [[R * 0.84, 0], [R * 1.12, 0], [R * 1.12, 0.3], [R * 1.16, 0.34], [R * 1.16, 0.7], [R * 1.3, 0.82], [R * 1.32, 0.98], [R * 1.05, 1.02]], mul(pale, 1.1), { sides: 40 })
    turned(y.of("bkLeaf"), [0, top + 1, 0], [[R * 1.02, 0], [R * 0.98, R * 0.3], [R * 0.8, R * 0.62], [R * 0.5, R * 0.86], [R * 0.16, R * 0.98], [R * 0.14, R * 1.2], [0.05, R * 1.3], [0, R * 1.7]], (f, a) => mul([0.12, 0.17, 0.17], 0.75 + 0.35 * Math.abs(Math.sin(a * TAU * 8)) ** 6), { sides: 48 })
    turned(y.of("wyrmFlame"), [0, 0.75 + H * 0.33, 0], [[0, -0.16], [0.14, 0], [0, 0.22]], [1, 1, 1], { sides: 10 })
    flame(ctx, [0, 0.75 + H * 0.33, 0], 0.3, 3.4)
  })
})
// A tall clipped tree and a hedge, for the garden under the balcony.
const bkTopiary = defineBuilder(z.object({ height: num(0.5, 18), radius: num(0.2, 4), shape: z.enum(["cone", "ball", "hedge"]).default("cone"), length: num(0.5, 40).default(4) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const s = y.of("bkLeaf")
    const tone = (h: number, k: number): P3 => mul([0.05, 0.085, 0.05], (0.35 + 0.8 * h) * (0.6 + 0.8 * k))
    const k = r(0, 30)
    if (p.shape === "hedge") { const rough = (a: number, b: number) => (lumps(a * 3 + k, b * 3) - 0.5) * 0.24; s.sheet(Math.round(p.length * 4), 8, (u, v) => { const a = v * Math.PI; return [(u - 0.5) * p.length, Math.sin(a) ** 0.35 * p.height + rough(u * p.length, v * 5), -Math.cos(a) * p.radius * 1.1 + rough(u * p.length + 9, v * 5)] }, (u, v) => [u * p.length, v * 2], (u, v) => tone(Math.sin(v * Math.PI), lumps(u * p.length * 5, v * 14, k))); return }
    s.sheet(26, 22, (u, v) => { const a = -u * TAU; const q = p.shape === "ball" ? Math.sin(v * Math.PI) * p.radius : p.radius * (1 - v) ** 0.85 * step(0, 0.06, v); const n = 1 + (lumps(Math.cos(a) * 3 + k, v * p.height * 1.6, Math.sin(a) * 3) - 0.5) * 0.4; return [Math.cos(a) * q * n, 0.2 + (p.shape === "ball" ? 0.5 - Math.cos(v * Math.PI) * 0.5 : v) * p.height, Math.sin(a) * q * n] }, (u, v) => [u * 3, v * p.height], (u, v) => tone(v, lumps(u * 40, v * p.height * 6, k)))
  })
})
// A picture on a wall, for any room of the house.
const bkPicture = defineBuilder(z.object({ canvas: z.string(), width: num(0.2, 8), height: num(0.2, 8) }).strict(), (ctx, p) => {
  yard(ctx, (y) => {
    const what = CANVAS[p.canvas as Canvas]
    if (!what) return
    plate(y.of("bkCanvas"), [0, 0, 0.02], X, UP, p.width, p.height, within(what), [1, 1, 1])
    run(y, around([0, 0, 0], X, UP, p.width, p.height), PICTURE)
  })
})

export const BLACKTHORN = { bkFloor, bkColumn, bkArcade, bkAisleWall, bkNorth, bkSouth, bkCeiling, bkChandelier, bkDais, bkStep, bkBackdrop, bkCage, bkCurtain, bkTorchere, bkBanquet, bkJewels, bkSeat, bkBalcony, bkShafts, bkTemple, bkTopiary, bkPicture }
