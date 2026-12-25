import type { Rand } from "../kit/rng"
import { TAU } from "../kit/geometry"
import { acanthus, balustrade, CARVED, carving, run, slab, straight, type Profile, within as inside } from "./blackthorn-kit"
import { add, lerp, lerp3, mul, type P2, type P3, sub, turned, unit, UP } from "./fair"
import { FIGURES } from "./library-figures"
import type { BuildCtx } from "./types"
import { clamp01, cross, curve, flame, lumps, type Soup, step, tube, type Yard } from "./wyrmhall-kit"

// Books, and what holds them, for the Old Grand Library as Opus 5.6 builds it. Every book on a shelf is its own piece,
// with its own thickness, height, place and lean, cut from one atlas of 127 spines. A far one is two or four triangles,
// its round and its bands in the normal map. A near one has a round back, boards and leaves.
// The room is in grandlibrary.ts. Textures: scripts/stage-textures-library.mjs.

// ── Tones, over the walnut picture ───────────────────────────────────────────
export const EBONY: P3 = [0.102, 0.1, 0.106]
export const NUT: P3 = [0.192, 0.158, 0.136]
export const RUBBED: P3 = [0.52, 0.365, 0.25]
export const DEEP: P3 = [0.06, 0.045, 0.04]
export const GOLD: P3 = [1, 1, 1]
export const OLD_GOLD: P3 = [0.5, 0.45, 0.36]
export const tint = (a: P3, b: P3): P3 => [a[0] * b[0], a[1] * b[1], a[2] * b[2]]
export const whole = (r: Rand, a: number, b: number) => Math.min(b, Math.floor(r(a, b + 1)))

// ── Wood ─────────────────────────────────────────────────────────────────────
// A flat board face `w` by `h` about `o`, facing right x up, its grain along the longer side unless `across` says.
export function face(s: Soup, o: P3, right: P3, up: P3, w: number, h: number, tone: P3 | ((u: number, v: number) => P3), r: Rand, { cells = [1, 1] as P2, across = w > h }: { cells?: P2; across?: boolean } = {}) {
  const [a, b] = [r(0, 3), r(0, 3)]
  const k = r(0.88, 1.1)
  const shade = typeof tone === "function" ? tone : () => tone
  s.sheet(cells[0], cells[1], (u, v) => add(add(o, right, (u - 0.5) * w), up, (v - 0.5) * h), (u, v) => (across ? [a + u * w, b + v * h] : [a + v * h, b + u * w]), (u, v) => mul(shade(u, v), k))
}
// A box of wood in its own frame: `o` is the middle of its foot. The grain runs along its longest side.
export function block(s: Soup, o: P3, right: P3, w: number, h: number, d: number, tone: P3, r: Rand, { skip = "b", top = 1.25 }: { skip?: string; top?: number } = {}) {
  const out = cross(right, UP)
  const c = add(o, UP, h / 2)
  const long = Math.max(w, h, d)
  const put = (n: string, at: P3, a: P3, b: P3, x: number, y: number, k: number) => { if (!skip.includes(n)) face(s, at, a, b, x, y, mul(tone, k), r, { across: long === h ? false : x >= y }) }
  put("f", add(c, out, d / 2), right, UP, w, h, 1)
  put("k", add(c, out, -d / 2), mul(right, -1), UP, w, h, 0.7)
  put("r", add(c, right, w / 2), mul(out, -1), UP, d, h, 0.8)
  put("l", add(c, right, -w / 2), out, UP, d, h, 0.8)
  put("t", add(o, UP, h), right, mul(out, -1), w, d, top)
  put("b", o, right, out, w, d, 0.35)
}

// Turned and bent work, with the walnut's grain along it and not round it.
function along(s: Soup, make: () => void) {
  const from = s.t.length
  make()
  for (let i = from; i < s.t.length; i += 2) { const q = s.t[i]; s.t[i] = s.t[i + 1]; s.t[i + 1] = q }
}
export const lathe = (...a: Parameters<typeof turned>) => along(a[0], () => turned(...a))
export const rod = (...a: Parameters<typeof tube>) => along(a[0], () => tube(...a))

// A carved bracket under `o`, the middle of what it carries, reaching `reach` along `out`: an S of walnut with gilt at its
// edges, a rolled end with a rose on it, and a leaf up its face.
export function corbel(y: Yard, o: P3, right: P3, out: P3, h: number, reach: number, w: number) {
  const s = y.of("libCase")
  const g = y.of("bkGilt")
  const line = curve([[0.03, -h], [0.13, -h * 0.9], [0.17, -h * 0.66], [reach * 0.4, -h * 0.42], [reach * 0.78, -h * 0.34], [reach, -h * 0.16], [reach * 0.97, -0.01]].map(([q, v]) => [q, v, 0] as P3), 15)
  const n = line.length - 1
  const at = (e: number, f: number, up = 0): P3 => { const p = line[Math.round(f * n)]; return add(add(add(o, right, (e * w) / 2), out, p[0]), UP, lerp(p[1], 0, up)) }
  s.sheet(2, n, (u, v) => at(u * 2 - 1, v), (u, v) => [v * h * 2, u * w], (_, v) => mul(EBONY, 0.6 + 0.5 * v))
  // Down its face, one length of carving bent to it.
  const belly = (e: number, v: number): P3 => { const i = Math.round(v * n); const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(n, i + 1)]]; const t = unit([b[0] - a[0], b[1] - a[1], 0]); return add(add(at(e, v), out, t[1] * 0.008), UP, -t[0] * 0.008) }
  const strip = inside(CARVED.strip)
  y.of("bkCarving").sheet(1, n, (u, v) => belly((u * 2 - 1) * 0.8, v), (u, v) => strip(u, v), () => OLD_GOLD)
  for (const e of [-1, 1]) {
    s.sheet(n, 2, (u, v) => at(e, e > 0 ? 1 - u : u, v), (u, v) => [u * reach, v * h], (u, v) => mul(NUT, 0.42 + 0.3 * lumps(u * 4, v * 3, e)))
    tube(g, line.map((_, i) => at(e * 0.96, i / n)), 0.012, OLD_GOLD, { sides: 5, caps: false })
    const c = at(e, 0.86)
    turned(g, add(c, UP, h * 0.1), [[h * 0.13, 0], [h * 0.14, 0.01], [h * 0.11, 0.018], [h * 0.05, 0.014], [h * 0.03, 0.03], [0, 0.034]], OLD_GOLD, { axis: mul(right, e), sides: 14 })
  }
  acanthus(g, add(add(o, UP, -h * 0.98), out, 0.1), out, h * 0.72, w * 0.86, reach * 0.3, OLD_GOLD, [6, 7])
}

// ── One book ─────────────────────────────────────────────────────────────────
const cellOf = (c: number): [number, number, number, number] => [(c % 32) / 32 + 0.0014, 1 - ((c >> 5) + 1) / 4 + 0.003, ((c % 32) + 1) / 32 - 0.0014, 1 - (c >> 5) / 4 - 0.003]
const EDGE = cellOf(127)
const CLOTH: P3[] = [[0.42, 0.1, 0.07], [0.1, 0.16, 0.3], [0.09, 0.2, 0.12], [0.36, 0.22, 0.12], [0.55, 0.43, 0.28], [0.14, 0.09, 0.07]]
// The colour of a spine's leather away from its gilt, near enough for its boards.
const boards = (c: number): P3 => CLOTH[(c * 7 + (c >> 3)) % CLOTH.length]
export type Lod = 0 | 1 | 2
// Half the atlas is brown calf. One book in three is asked for by its colour: blue, teal, green, plum or old vellum.
const BRIGHT = [41, 54, 67, 80, 93, 119, 41, 54, 67, 80, 93, 119, 10, 36, 122, 10, 36, 122, 10, 36, 122, 33, 46, 33, 46, 106, 13, 18, 26, 31, 39, 44, 52, 65, 78, 104]
const spine = (r: Rand) => (r() < 0.3 ? r.pick(BRIGHT) : whole(r, 0, 126))

// A balustrade of dark wood, gilt only at the waist of each baluster and along its rail. A near one is turned with a ring
// at every change of its line, its grain and its wear showing.
const BALUSTER: P2[] = [[0.043, 0], [0.043, 0.036], [0.03, 0.046], [0.024, 0.066], [0.034, 0.078], [0.034, 0.092], [0.026, 0.104], [0.046, 0.17], [0.057, 0.245], [0.05, 0.33], [0.03, 0.42], [0.022, 0.52], [0.022, 0.6], [0.036, 0.615], [0.036, 0.632], [0.026, 0.645], [0.042, 0.7], [0.042, 0.74]]
export function rails(y: Yard, a: P3, b: P3, h: number, { every = 0.24, fine = false }: { every?: number; fine?: boolean } = {}) {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (fine ? every : every * 1.1)))
  const k = (h - 0.21) / 0.74
  const wood = y.of("libCase")
  if (!fine) along(wood, () => balustrade(y, a, b, h, { every: every * 1.1, fine, of: "libCase", tone: mul(RUBBED, 0.27), rail: mul(NUT, 0.7), sides: 5 }))
  else {
    const rail = mul(NUT, 0.8)
    for (let i = 0; i < n; i++) lathe(wood, add(lerp3(a, b, (i + 0.5) / n), UP, 0.1), BALUSTER.map(([q, v]): P2 => [q, v * k]), (f) => mul(lerp3(EBONY, RUBBED, 0.1 + 0.5 * lumps(i * 2.3, f * 6) ** 2 + (Math.abs(f - 0.12) < 0.03 || Math.abs(f - 0.83) < 0.03 || f < 0.05 || f > 0.96 ? 0.3 : 0)), 0.55 + 0.5 * f), { sides: 9 })
    const dir = unit(sub(b, a))
    for (const e of [-1, 1]) {
      const out = mul(cross(dir, UP), e)
      const [p, q] = [add(a, out, 0.07), add(b, out, 0.07)]
      run(y, straight(p, q, out), { from: [0.03, 0], strips: [[0.03, 0.055, "plain", rail], [0.01, 0.08], [-0.07, 0.1, "plain", rail]] }, { tint: OLD_GOLD })
      run(y, straight(add(p, UP, h - 0.11), add(q, UP, h - 0.11), out), { from: [-0.07, 0], strips: [[0, 0.004, "plain", rail], [0.012, 0.035, "bead"], [0.035, 0.05, "plain", rail], [0.045, 0.085, "plain", mul(rail, 1.8)], [0.02, 0.11, "plain", rail], [-0.07, 0.11, "plain", rail]] })
    }
  }
  const collar: P2[] = fine ? [[0.026, -0.01], [0.044, 0.002], [0.05, 0.016], [0.044, 0.03], [0.026, 0.042]] : [[0.03, -0.008], [0.052, 0.022], [0.03, 0.052]]
  for (let i = 0; i < n; i++) turned(y.of("bkGilt"), add(lerp3(a, b, (i + 0.5) / n), UP, 0.1 + 0.575 * k), collar.map(([q, v]): P2 => [q, v * k]), [0.86, 0.78, 0.6], { sides: fine ? 10 : 5 })
  if (fine) for (let i = 0; i < n; i++) turned(y.of("bkGilt"), add(lerp3(a, b, (i + 0.5) / n), UP, 0.1 + 0.076 * k), [[0.028, 0], [0.038, 0.007], [0.028, 0.016]], [0.7, 0.62, 0.48], { sides: 9 })
}

// A book standing on `o`, its front lower left corner. `a` runs across the spine and `b` up it, and a x b faces out.
export function tome(s: Soup, o: P3, a: P3, b: P3, t: number, h: number, deep: number, cell: number, tone: P3, lod: Lod, { dark = (): number => 1, top = true, left = false, right = false, twist = 0, far = false }: { dark?: (h: number) => number; top?: boolean; left?: boolean; right?: boolean; twist?: number; far?: boolean } = {}) {
  const out = unit(cross(a, b))
  const [u0, v0, u1, v1] = cellOf(cell)
  const p = (x: number, y: number, z: number): P3 => [o[0] + a[0] * x + b[0] * y + out[0] * z, o[1] + a[1] * x + b[1] * y + out[1] * z, o[2] + a[2] * x + b[2] * y + out[2] * z]
  const shade = (y: number) => mul(tone, dark(y))
  if (lod === 0) {
    const n = unit(add(out, a, twist))
    const [low, high] = [shade(0.02), shade(h)]
    const mid = shade(h * 0.62)
    // Two lengths, so the shade of the shelf above falls on the head only.
    const [m0, m1] = [p(0, h * 0.62, 0), p(t, h * 0.62, 0)]
    const vm = lerp(v0, v1, 0.62)
    const q = (A: P3, B: P3, C: P3, D: P3, va: number, vb: number, c0: P3, c1: P3) => { s.vertex(A, n, [u0, va], c0); s.vertex(B, n, [u1, va], c0); s.vertex(C, n, [u1, vb], c1); s.vertex(A, n, [u0, va], c0); s.vertex(C, n, [u1, vb], c1); s.vertex(D, n, [u0, vb], c1) }
    if (far) q(p(0, 0, 0), p(t, 0, 0), p(t, h, 0), p(0, h, 0), v0, v1, low, high)
    else {
      q(p(0, 0, 0), p(t, 0, 0), m1, m0, v0, vm, low, mid)
      q(m0, m1, p(t, h, 0), p(0, h, 0), vm, v1, mid, high)
    }
  } else {
    // A round back over the joints, standing a little proud of the boards.
    const n = lod === 2 ? 6 : 3
    const bulge = t * 0.2
    const at = (i: number) => { const f = i / n; const w = (f - 0.5) * 2; return { x: f * t, z: bulge * (Math.sqrt(1 - w * w * 0.96) - 0.2), n: unit(add(mul(out, 1), a, w * 0.95)) } }
    const rows = lod === 2 ? [0, 0.02, 0.3, 0.62, 0.985, 1] : [0, 0.62, 1]
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) {
      const [A, B] = [at(i), at(i + 1)]
      const [y0, y1] = [rows[j] * h, rows[j + 1] * h]
      const cap = (y: number) => (lod === 2 && (y === 0 || y === h) ? 0.7 : 1)
      const vtx = (q: typeof A, y: number, i0: number) => s.vertex(p(q.x, y, q.z), q.n, [lerp(u0, u1, i0 / n), lerp(v0, v1, y / h)], mul(shade(y), cap(y)))
      vtx(A, y0, i); vtx(B, y0, i + 1); vtx(B, y1, i + 1); vtx(A, y0, i); vtx(B, y1, i + 1); vtx(A, y1, i)
    }
  }
  const skin = tint(boards(cell), mul(tone, 1.1))
  const [cu, cv] = [(u0 + u1) / 2, lerp(v0, v1, 0.055)]
  const plain = (A: P3, B: P3, C: P3, D: P3, ca: P3, cb: P3) => s.quad(A, B, C, D, [cu, cv], [cu, cv], [cu, cv], [cu, cv], ca, cb, cb, ca)
  const leather = (k: number) => tint([1.5, 1.35, 1.2], mul(tone, k))
  if (left) plain(p(0, 0, -deep), p(0, 0, 0), p(0, h, 0), p(0, h, -deep), leather(0.14), leather(0.5 * dark(h * 0.5)))
  if (right) plain(p(t, 0, 0), p(t, 0, -deep), p(t, h, -deep), p(t, h, 0), leather(0.5 * dark(h * 0.5)), leather(0.14))
  if (!top) return
  // Its leaves, shut between two boards.
  const k = dark(h)
  const inner = lod === 0 ? 0 : Math.min(0.004, t * 0.12)
  const page = (f: number) => mul([0.62, 0.55, 0.43], k * f * 0.42 * (0.4 + 0.6 * tone[1]))
  s.quad(p(inner, h - (lod ? 0.004 : 0), 0), p(t - inner, h - (lod ? 0.004 : 0), 0), p(t - inner, h - (lod ? 0.004 : 0), -deep), p(inner, h - (lod ? 0.004 : 0), -deep), [EDGE[0], EDGE[1]], [EDGE[2], EDGE[1]], [EDGE[2], EDGE[3]], [EDGE[0], EDGE[3]], page(0.95), page(0.95), page(0.3), page(0.3))
  if (lod) for (const x of [0, t - inner]) plain(p(x, h, 0), p(x + inner, h, 0), p(x + inner, h, -deep), p(x, h, -deep), mul(skin, k * 1.4), mul(skin, k * 0.9))
}

// ── A shelf of them ──────────────────────────────────────────────────────────
const ONE: P3 = [1, 1, 1]
export interface Shelf { o: P3; right: P3; w: number; h: number; deep: number }
// Fills the opening from left to right: sets that match, odd volumes, gaps with a book fallen across them, and small
// piles laid flat. `o` is the shelf's own front edge at its left end. `eye` is how high a reader's eye is over it, so
// tops nobody sees are left out.
export function shelve(s: Soup, f: Shelf, r: Rand, { lod = 0 as Lod, full = 0.95, thick = 1, above = true, tone = 1, pale = 0, gone = 0, far = false, lit }: { far?: boolean; lod?: Lod; full?: number; thick?: number; above?: boolean; tone?: number; pale?: number; gone?: number; lit?: (x: number) => P3 } = {}) {
  const out = cross(f.right, UP)
  const at = (x: number, y: number, z: number): P3 => add(add(add(f.o, f.right, x), UP, y), out, z)
  // Under the shelf above, and in from the front, it is dark.
  const dark = (y: number) => 1 - 0.62 * step(0.5, 1.02, y / f.h)
  const warm = (): P3 => { const k = r(0.55, 1.2) * tone; const w = r(-0.07, 0.07); const g = lit ? lit(x) : ONE; return [k * (1 + w) * g[0], k * g[1], k * (1 - w * 1.3) * g[2]] }
  let x = r(0.002, 0.012)
  let before = 0
  const lean = (tx: number, th: number, reach: number) => {
    // Falls against what stands on its left.
    const a = Math.min(0.46, reach / th)
    const e1: P3 = add(mul(f.right, Math.cos(a)), UP, Math.sin(a))
    const e2: P3 = add(mul(UP, Math.cos(a)), f.right, -Math.sin(a))
    tome(s, at(x + Math.sin(a) * th, 0, -r(0.004, 0.02)), e1, e2, tx, th, f.deep * 0.8, spine(r), warm(), lod, { dark, far, top: above, right: true, left: true })
    x += Math.sin(a) * th + tx * Math.cos(a) + 0.004
  }
  while (x < f.w - 0.016) {
    if (gone && r() < gone) { x += r(0.1, 0.34); before = 0; continue }
    if (r() > full) {
      const kind = r()
      if (kind < 0.42 && before) { const th = Math.min(f.h * r(0.62, 0.88), 0.36); const tx = r(0.022, 0.045) * thick; const reach = r(0.05, 0.13); if (x + reach + tx + 0.02 < f.w) lean(tx, th, reach); before = 0; continue }
      if (kind < 0.72) {
        // A pile on its side, spines out.
        const long = Math.min(0.32, f.h * 1.05) * r(0.75, 1)
        if (x + long + 0.02 < f.w) {
          let y = 0
          for (let k = whole(r, 2, 5); k && y < f.h * 0.72; k--) { const t = r(0.024, 0.055) * thick; const l = long * r(0.8, 1); tome(s, at(x + l + r(0, long - l), y, -r(0, 0.02)), UP, mul(f.right, -1), t, l, f.deep * 0.85, spine(r), warm(), lod, { far, top: false, dark: () => dark(y), left: false, right: above, twist: r(-0.1, 0.1) }); y += t }
          x += long + 0.008
          before = 0
          continue
        }
      }
      x += r(0.012, 0.09)
      before = 0
      continue
    }
    const set = r() < 0.17
    const count = set ? whole(r, 2, 5) : whole(r, 1, 3)
    const cell = spine(r)
    const tall = Math.min(f.h * 0.965, Math.max(0.15, f.h * r(0.6, 0.97)))
    const t0 = r(0.024, 0.056) * thick
    const own = warm()
    const inset = r(0, 0.03)
    for (let i = 0; i < count; i++) {
      const t = set ? t0 * r(0.92, 1.08) : t0 * r(0.7, 1.35)
      if (x + t > f.w - 0.004) { x = f.w; break }
      const h = set ? tall * r(0.992, 1) : Math.min(f.h * 0.965, tall * r(0.86, 1.1))
      const back = set ? inset + r(0, 0.005) : r(0, 0.04)
      const c = set ? cell : spine(r)
      const k = 1 - back * 7
      // One book in thirty is drawn half out by whoever looked last.
      const pull = r() < 0.03 ? 0.05 : 0
      tome(s, at(x, 0, pull - back), f.right, UP, t - 0.0008, h, f.deep, c, mul(set ? mul(own, r(0.93, 1.05)) : warm(), k * (pale && r() < pale ? 1.25 : 1)), lod, { dark, far, top: above, left: !before || h > before + 0.03 || pull > 0, right: pull > 0 || (lod > 0 && r() < 0.5), twist: r(-0.16, 0.16) })
      before = h
      x += t + (r() < 0.2 ? r(0, 0.004) : 0)
    }
  }
}

// ── Gilt relief ──────────────────────────────────────────────────────────────
// A spray of carved leaf, modelled and not painted: a rose in the middle, and out of it each way a stem that rolls into
// two scrolls with leaves off its back. `o` is its middle, `W` by `H` its field. `lit` is the light at a place along it.
const PLAIN = (u: number, v: number): P2 => [0.2 + u * 0.05, 1 - 0.0625 + (v - 0.5) * 0.06]
export function spray(s: Soup, o: P3, right: P3, up: P3, W: number, H: number, tone: P3, { fine = false, bare = false, lit }: { fine?: boolean; bare?: boolean; lit?: (x: number) => P3 } = {}) {
  const out = cross(right, up)
  const at = ([x, h]: P2, q = 0) => add(add(add(o, right, x), up, h), out, q)
  const hue = (x: number, k: number) => tint(mul(tone, k), lit ? lit(x) : ONE)
  const reach = Math.min(W / 2, H * 2.5)
  const deep = H * 0.2
  // Half round, thick in the middle of its length and drawn out thin at the scroll's eye.
  const stem = (pts: P2[], thick: number) => {
    const n = pts.length - 1
    s.sheet(n, fine ? 4 : 2, (u, v) => {
      const i = Math.min(n, Math.round(u * n))
      const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(n, i + 1)]]
      const d = Math.hypot(b[0] - a[0], b[1] - a[1])
      const across: P2 = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]
      const w = thick * (0.35 + 0.65 * Math.sin(Math.min(1, u * 1.15 + 0.1) * Math.PI) ** 0.7)
      return at([pts[i][0] + across[0] * (v - 0.5) * w, pts[i][1] + across[1] * (v - 0.5) * w], deep * (0.12 + 0.88 * Math.sin(v * Math.PI)) * (0.55 + 0.45 * (w / thick)))
    }, PLAIN, (u, v) => hue(pts[Math.round(u * n)][0], 0.34 + 0.86 * Math.sin(v * Math.PI)))
  }
  const blade = ([x, h]: P2, a: number, long: number, wide: number, e = 1) => {
    const d: P2 = [Math.cos(a), Math.sin(a)]
    s.sheet(2, fine ? 4 : 2, (u, v) => {
      const w = (u - 0.5) * wide * Math.sin(Math.min(1, 0.22 + v * 0.78) * Math.PI) ** 0.75
      const bend = e * long * 0.22 * v * v
      return at([x + d[0] * long * v + d[1] * (w + bend), h + d[1] * long * v - d[0] * (w + bend)], deep * (0.25 + 0.75 * Math.sin(v * 2.4)) * (Math.abs(u - 0.5) < 0.1 ? 1 : 0.35))
    }, PLAIN, (u, v) => hue(x, (Math.abs(u - 0.5) < 0.1 ? 1.15 : 0.5) * (0.6 + 0.5 * v)))
  }
  // From across the hall it is a boss with a leaf each way.
  if (bare) {
    for (const [a, k] of [[0, 1.5], [Math.PI, 1.5], [Math.PI / 2, 0.46], [-Math.PI / 2, 0.46]] as P2[]) blade([0, 0], a, H * k, H * 0.42)
    turned(s, at([0, 0], 0.002), [[H * 0.2, 0], [0, deep * 1.3]], hue(0, 1.1), { axis: out, sides: 6 })
    return
  }
  const steps = fine ? 13 : 8
  for (const e of [-1, 1]) {
    const scroll = (c: number, R: number, from: P2, way: number) => {
      // Comes in along the edge of the scroll and winds to its eye.
      const pts: P2[] = [[e * from[0], from[1]]]
      for (let i = 0; i <= steps; i++) { const f = i / steps; const a = -way * Math.PI * 0.5 + way * f * TAU * 1.2; const q = R * (1 - 0.78 * f); pts.push([e * (c + Math.cos(a) * q), Math.sin(a) * q]) }
      return pts
    }
    const [c1, c2] = [reach * 0.42, reach * 0.8]
    const [r1, r2] = [H * 0.37, Math.min(H * 0.29, reach * 0.18)]
    stem(scroll(c1, r1, [H * 0.12, -H * 0.12], 1), H * 0.23)
    stem(scroll(c2, r2, [c1 + r1 * 0.5, H * 0.3], -1), H * 0.19)
    const leaves: [number, number, number, number][] = [[c1 + r1 * 0.55, H * 0.3, 0.55, 0.34], [c1 - r1 * 0.75, H * 0.2, 2.2, 0.3], [c1 + r1 * 0.5, -H * 0.3, -0.35, 0.36], [c2 + r2 * 0.6, 0, 0.1, 0.42], ...(fine ? ([[c1 - r1 * 0.9, -H * 0.14, -2.3, 0.26], [c2 + r2 * 0.2, -H * 0.26, -0.5, 0.3], [c2 - r2 * 0.4, H * 0.28, 1.9, 0.22], [c1, 0, 1, 0.14]] as [number, number, number, number][]) : [])]
    for (const [x, h, a, long] of leaves) blade([e * x, h], e > 0 ? a : Math.PI - a, H * long, H * 0.27, e)
  }
  for (const [a, k] of [[Math.PI / 2, 0.44], [-Math.PI / 2, 0.4], ...(fine ? [[0.9, 0.34], [Math.PI - 0.9, 0.34]] : [])] as P2[]) blade([0, 0], a, H * k, H * 0.26)
  turned(s, at([0, 0], 0.001), [[H * 0.17, 0], [H * 0.17, deep * 0.7], [H * 0.1, deep], [H * 0.07, deep * 0.6], [0, deep * 1.25]], hue(0, 1.1), { axis: out, sides: fine ? 14 : 8, lobes: fine ? 7 : 0, depth: 0.2 })
}
// A short scrolled block that parts one length of a frieze from the next, with a leaf down its face.
export function truss(y: Yard, o: P3, right: P3, w: number, h: number, q: number, tone: P3, r: Rand, light: P3 = ONE) {
  const out = cross(right, UP)
  block(y.of("libCase"), o, right, w, h, q, tint(mul(EBONY, 0.7), light), r, { skip: "bk" })
  acanthus(y.of("bkGilt"), add(add(o, out, q / 2 + w * 0.16), UP, h * 0.02), out, h * 1.05, w * 1.05, h * 0.16, tint(tone, light), [4, 5])
}

// ── A case ───────────────────────────────────────────────────────────────────
const CORNICE: Profile = { from: [0, 0], strips: [[0.012, 0, "plain", EBONY], [0.026, 0.02, "bead"], [0.028, 0.148, "plain", mul(EBONY, 0.85)], [0.066, 0.168, "egg"], [0.072, 0.178, "plain", EBONY], [0.15, 0.188, "plain", mul(EBONY, 0.7)], [0.156, 0.212, "plain", NUT], [0.196, 0.238, "leaf"], [0.202, 0.258, "plain", NUT], [-0.3, 0.26, "plain", EBONY]] }
const FOOT: Profile = { from: [0.03, 0], strips: [[0.03, 0.1, "plain", EBONY], [0.012, 0.13, "plain", NUT], [0.004, 0.145, "plain", EBONY]] }
const STRIP = inside(CARVED.strip)
export interface CaseSpec { L: number; H: number; D: number; lod?: Lod; shelves?: number; bay?: number; carved?: boolean; above?: number; full?: number; ends?: boolean; scrolls?: number; gone?: number; cornice?: boolean; chest?: number; lamps?: P2[]; glow?: number; far?: boolean }
// How much light the lamps by a case lay on it. The game has ten lights to a room and the hall has thirty lamps, so
// the rest is laid in the tone: gold beside a lamp and dark between two.
export const lamplight = (lamps: P2[], base: number, strong = 1) => (x: number, h: number): P3 => {
  let k = 0
  for (const [a, b] of lamps) { const d = ((x - a) / 1.05) ** 2 + ((h - b) / 1.25) ** 2; k += Math.exp(-Math.sqrt(d + 0.12) * 1.25) }
  k *= 3 * strong
  return [base + k * 1.3, base + k * 0.98, base + k * 0.62]
}
// A case in its own frame: x along it, y up from its foot, z out of the wall from 0.
export function shelfCase(y: Yard, c: CaseSpec, r: Rand) {
  const { L, H, D, lod = 0, carved = true, above = 9, full = 0.95, ends = false, scrolls = 0, gone = 0, cornice = true, chest = 0, far = false } = c
  const light = lamplight(c.lamps ?? [], c.lamps?.length ? 0.42 : 1, c.glow ?? 1)
  // The books take more of the room's own light than the wood they stand in.
  const read = lamplight(c.lamps ?? [], c.lamps?.length ? 0.76 : 1, c.glow ?? 1)
  const X: P3 = [1, 0, 0]
  const Z: P3 = [0, 0, 1]
  const wood = y.of("libCase")
  const books = y.of("libBook")
  const carvings = y.of("bkCarving")
  const top = H - (cornice ? 0.26 : 0.03)
  const foot = 0.15 + chest
  const n = c.shelves ?? Math.max(3, Math.round((top - foot) / 0.395))
  // Folios at the foot, small books under the cornice.
  const weights = Array.from({ length: n }, (_, i) => 1.36 - (0.62 * i) / Math.max(1, n - 1) + r(-0.04, 0.04))
  const sum = weights.reduce((a, b) => a + b, 0)
  const lines = [foot]
  weights.forEach((w, i) => lines.push(lines[i] + ((top - foot) * w) / sum))
  const bays = Math.max(1, Math.round(L / (c.bay ?? 1.16)))
  const post = 0.075
  const edge = 0.13
  const inner = L - edge * 2
  const wide = (inner - post * (bays - 1)) / bays
  // The dark at the back, and the two ends.
  face(wood, [0, (foot + top) / 2, 0.02], X, UP, L - 0.05, top - foot, mul(DEEP, 0.6), r)
  if (ends) for (const i of [-1, 1]) {
    face(wood, [(i * L) / 2, H / 2, D / 2], [0, 0, -i], UP, D, H, (_, v) => mul(NUT, 0.5 + 0.4 * v), r)
    if (carved) run(y, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => ({ o: [(i * L) / 2, H * 0.52 + b * H * 0.38, D / 2 - i * a * D * 0.34] as P3, out: [i, 0, 0] as P3, up: unit([0, b, -i * a]) })), { from: [0, 0], strips: [[0.012, 0.004], [0.014, 0.016, "bead"], [0, 0.026]] })
  }
  // Uprights.
  const x0 = -L / 2
  for (let i = 0; i <= bays; i++) {
    const end = i === 0 || i === bays
    const w = end ? edge : post
    const cx = i === 0 ? x0 + edge / 2 : i === bays ? -x0 - edge / 2 : x0 + edge + i * wide + (i - 0.5) * post
    const z = D + (end ? 0.035 : 0.012)
    const worn = (_: number, v: number) => tint(mul(NUT, (0.62 + 0.3 * lumps(cx * 3 + v * 5, v * H * 1.7)) * (0.7 + 0.5 * step(0, 0.3, v) - 0.35 * step(0.86, 1, v))), light(cx, lerp(foot, top, v)))
    face(wood, [cx, (foot + top) / 2, z], X, UP, w, top - foot, worn, r, { cells: [1, 5] })
    for (const e of [-1, 1]) face(wood, [cx + (e * w) / 2, (foot + top) / 2, z / 2 + 0.01], [0, 0, -e], UP, z - 0.02, top - foot, mul(EBONY, 0.62), r)
    if (end && carved) {
      // Lengths of one carving, each its own shape, up the whole of it.
      const m = Math.max(1, Math.round(((top - foot) * 0.9) / (w * 4.6)))
      const tall = ((top - foot) * 0.9) / m
      for (let j = 0; j < m; j++) { const from = foot + (top - foot) * 0.04 + j * tall; carvings.sheet(1, 1, (u, v) => [cx + (u - 0.5) * w * 0.74, from + v * tall, z + 0.007], (u, v) => STRIP(u, j % 2 ? 1 - v : v), () => OLD_GOLD) }
      acanthus(y.of("bkGilt"), [cx, top - 0.17, z - 0.01], Z, 0.16, w * 1.1, 0.05, OLD_GOLD, [5, 5])
    } else if (!end && lod) {
      // A turned colonnette up the face of it, ringed in gilt.
      const tall = top - foot
      const at = (f: number, q: number): P2 => [q, f * tall]
      lathe(wood, [cx, foot, z], [at(0, 0.036), at(0.03, 0.036), at(0.045, 0.026), at(0.1, 0.03), at(0.47, 0.024), at(0.49, 0.034), at(0.51, 0.034), at(0.53, 0.024), at(0.9, 0.021), at(0.93, 0.034), at(1, 0.036)], (f) => tint(mul(NUT, 0.62 + 0.4 * lumps(cx * 3, f * 5)), light(cx, lerp(foot, top, f))), { sides: 10 })
      for (const f of [0.038, 0.5, 0.925]) turned(y.of("bkGilt"), [cx, foot + f * tall - 0.014, z], [[0.026, 0], [0.039, 0.008], [0.039, 0.022], [0.026, 0.03]], tint([0.8, 0.72, 0.56], light(cx, lerp(foot, top, f))), { sides: 10 })
    } else if (!end && c.lamps?.length) run(y, straight([cx - 0.009, foot, z], [cx - 0.009, top, z], Z, X), { from: [0, 0], strips: [[0.008, 0.005], [0.008, 0.013], [0, 0.018]] }, { tint: OLD_GOLD })
  }
  // Boards, lipped, and hollowed in the middle by their load.
  for (let j = 0; j < n; j++) {
    const h = lines[j]
    const tall = lines[j + 1] - h - 0.028
    for (let i = 0; i < bays; i++) {
      const a = x0 + edge + i * (wide + post)
      const mid = a + wide / 2
      const sag = (u: number) => -0.006 * Math.sin(u * Math.PI)
      const t = mul(NUT, r(0.75, 1.2))
      const cells = lod ? 4 : c.lamps?.length ? 2 : 1
      wood.sheet(cells, 1, (u, v) => [a + u * wide, h - 0.028 + v * 0.028 + sag(u), D + 0.004], (u, v) => [a + u * wide, h + v * 0.03], (u, v) => tint(mul(t, lod || c.lamps?.length ? 0.6 + 0.7 * v : 0.42 + 0.4 * v), light(a + u * wide, h)))
      if (above > h) y.of("bkCarved").sheet(1, 1, (u, v) => [a + u * wide, h, D + 0.004 - v * D], (u, v) => [a + u * wide, 0.93 + v * 0.03], (_, v) => mul(t, 0.5 - 0.4 * v))
      if (h > 1.2) wood.sheet(1, 1, (u, v) => [a + u * wide, h - 0.028, 0.02 + v * (D - 0.016)], (u, v) => [a + u * wide, v * D], (_, v) => mul(t, 0.16 + 0.34 * v))
      if (scrolls && r() < scrolls) { pigeonholes(y, [a, h, D - 0.03], wide, tall, D - 0.08, r, lod); continue }
      const b = Math.min(1.35, 0.72 + tall * 1.1) * (far ? 1.25 : 1)
      shelve(books, { o: [a + 0.004, h, D - r(0.02, 0.045)], right: X, w: wide - 0.008, h: tall, deep: D - 0.09 }, r, { lod, far, full: lod ? Math.max(full, 0.968) : full - (r() < 0.08 ? 0.18 : 0), thick: b, above: above > h + tall * 0.75, tone: 0.98, gone, lit: c.lamps?.length ? (x) => read(a + x, h + tall * 0.4) : undefined })
      void mid
    }
  }
  face(wood, [0, top + 0.004, D * 0.5], X, [0, 0, 1], L, D, mul(EBONY, 0.4), r)
  // Cupboards under the books.
  if (chest) {
    const tall = foot - 0.17
    for (let i = 0; i < bays; i++) {
      const mid = x0 + edge + i * (wide + post) + wide / 2
      face(wood, [mid, 0.15 + tall / 2, D + 0.01], X, UP, wide, tall, mul(NUT, 0.7), r)
      run(y, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => ({ o: [mid + a * wide * 0.4, 0.15 + tall / 2 + b * tall * 0.34, D + 0.01] as P3, out: Z, up: unit([a, b, 0]) })), { from: [0, 0], strips: [[0.02, 0.006, "plain", NUT], [0.022, 0.02, "bead"], [0, 0.036, "plain", NUT]] })
      if (carved) carving(y, "rinceau", [mid, 0.15 + tall / 2, D + 0.016], X, UP, wide * 0.62, wide * 0.24, OLD_GOLD)
    }
    run(y, straight([-L / 2, foot - 0.03, D], [L / 2, foot - 0.03, D], Z), { from: [0, 0], strips: [[0.05, 0.01, "plain", NUT], [0.055, 0.03, "leaf"], [0, 0.034, "plain", NUT]] })
  }
  const line = (h: number, p: Profile, stone: P3) => {
    // Mitred at its corners where the ends are seen.
    const z = D + 0.035
    const round: [P3, P3][] = [[[-L / 2, h, 0], [-1, 0, 0]], [[-L / 2, h, z], [-1, 0, 1]], [[L / 2, h, z], [1, 0, 1]], [[L / 2, h, 0], [1, 0, 0]]]
    run(y, ends ? round.map(([o, out]) => ({ o, out, up: UP })) : straight([-L / 2, h, z], [L / 2, h, z], Z), p, { stone })
  }
  line(0, FOOT, [0.62, 0.54, 0.47])
  if (!cornice) return
  line(top, CORNICE, [0.86, 0.75, 0.66])
  // Its frieze is black wood with one spray of gilt over every bay and a scrolled block between two. Near ones are
  // modelled.
  const field = D + 0.064
  for (let i = 0; i <= bays; i++) {
    const cx = i === 0 ? x0 + edge / 2 : i === bays ? -x0 - edge / 2 : x0 + edge + i * wide + (i - 0.5) * post
    // Gold takes how strong the lamp is and leaves its colour to the lamp.
    const lift = (q: number): P3 => { const l = light(q, top); const k = ((l[0] + l[1] + l[2]) / 3) * (0.78 + 0.5 * lumps(q * 0.9, L + D)); return [k * 1.02, k, k * 0.94] }
    if (!far) truss(y, [cx, top + 0.022, field + 0.008], X, 0.074, 0.124, 0.03, [1.1, 1.02, 0.8], r, lift(cx))
    if (i === bays) continue
    const mid = x0 + edge + i * (wide + post) + wide / 2
    if (lod) spray(y.of("bkGilt"), [mid, top + 0.084, field], X, UP, wide * 0.84, 0.112, [1.6, 1.5, 1.2], { fine: true, lit: (q) => lift(mid + q) })
    else spray(y.of("bkGilt"), [mid, top + 0.084, field], X, UP, 0.4, 0.112, [1.3, 1.2, 0.95], { bare: true, lit: () => lift(mid) })
  }
}

// Scrolls stacked on a shelf, ends out, some with a tag. Each lies in the hollow of the two under it, so a row is as wide
// as the one below allows and the last few are heaped.
export function pigeonholes(y: Yard, o: P3, w: number, h: number, deep: number, r: Rand, lod: Lod = 0) {
  const s = y.of("libGoods")
  const R = lod ? 0.04 : 0.056
  const across = Math.floor((w - R * 0.1) / (R * 2.02))
  const pitch = w / across
  const rise = Math.sqrt(4 * R * R - (pitch / 2) ** 2)
  let under: boolean[] = []
  for (let row = 0, up = R; up + R * 0.95 < h; row++, up += rise) {
    // Rows by turns touch both ends of the bay and stand half a scroll in from them.
    const n = across - (row % 2)
    const held = (i: number) => !row || (row % 2 ? under[i] && under[i + 1] : (i === 0 || under[i - 1]) && (i === n - 1 || under[i]))
    const now = Array.from({ length: n }, (_, i) => held(i) && (!row || r() > 0.01 + row * 0.02))
    under = now
    for (let i = 0; i < n; i++) {
      if (!now[i]) continue
      const x = pitch * (i + 0.5 + (row % 2) * 0.5)
      const q = R * r(0.93, 1.01)
      const c: P3 = [o[0] + x, o[1] + up - (R - q), o[2] - r(0, 0.06)]
      // An end is all that shows of one: its rim, its windings and the hole down it.
      const tone = mul(lerp3([0.62, 0.43, 0.22], [0.9, 0.7, 0.42], r()), r(0.5, 1))
      turned(s, c, lod ? [[q, -0.09], [q, 0], [q * 0.4, -0.006], [0, -0.03]] : [[q, 0], [0, -0.02]], (f) => mul(tone, lod ? (f < 0.2 ? 0.45 : f < 0.4 ? 1.05 : f < 0.8 ? 0.6 : 0.1) : f < 0.5 ? 1 : 0.1), { axis: [0, 0, 1], sides: lod ? 10 : 7 })
      if (r() < 0.2) { const t = add(c, UP, -q * 0.3); s.quad([t[0] - 0.012, t[1] - 0.05, t[2] + 0.004], [t[0] + 0.012, t[1] - 0.05, t[2] + 0.004], [t[0] + 0.012, t[1], t[2] + 0.004], [t[0] - 0.012, t[1], t[2] + 0.004], [0, 0], [0.02, 0], [0.02, 0.05], [0, 0.05], r.pick([[0.4, 0.05, 0.04], [0.7, 0.6, 0.42], [0.1, 0.18, 0.3]] as P3[])) }
    }
  }
}
export function scroll(s: Soup, a: P3, b: P3, R: number, r: Rand, sides = 10) {
  const tone = mul(lerp3([0.72, 0.56, 0.35], [0.86, 0.74, 0.54], r()), r(0.75, 1.08))
  tube(s, [a, lerp3(a, b, 0.5), b], R, (_, k) => mul(tone, 0.7 + 0.3 * Math.sin(k + 1)), { sides, caps: false })
  const axis = unit(sub(a, b))
  turned(s, a, [[R, 0], [R * 0.78, -0.004], [R * 0.72, 0], [R * 0.5, -0.005], [R * 0.44, 0], [R * 0.2, -0.008], [0, -0.03]], (f) => mul(tone, f > 0.1 && Math.round(f * 6) % 2 ? 0.35 : 0.95), { axis, sides })
  const t = b
  turned(s, t, [[R, 0], [R * 0.4, 0.001], [0, -0.02]], mul(tone, 0.6), { axis: mul(axis, -1), sides })
}

// ── Books that are not on a shelf ────────────────────────────────────────────
// A shut book lying on `o`, its spine toward `yaw`.
export function lying(y: Yard, o: P3, yaw: number, r: Rand, { size = 1, cell = spine(r) }: { size?: number; cell?: number } = {}) {
  const [w, l, t] = [0.2 * size * r(0.88, 1.1), 0.28 * size * r(0.88, 1.12), 0.042 * size * r(0.7, 1.6)]
  const d: P3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const x: P3 = cross(UP, d)
  const s = y.of("libTome")
  const k = r(0.75, 1.15)
  const skin = mul(boards(cell), k * 1.6)
  const p = (a: number, h: number, b: number): P3 => add(add(add(o, x, a), UP, h), d, b)
  const b = 0.0035
  const uv = (a: number, c: number): P2 => [a, c]
  // Two boards, each a slab with its edges.
  for (const h of [0, t - b]) {
    const q = [p(-l / 2, h, w / 2), p(l / 2, h, w / 2), p(l / 2, h, -w / 2), p(-l / 2, h, -w / 2)]
    const up = q.map((v) => add(v, UP, b))
    const c = mul(skin, h ? 1 : 0.6)
    s.quad(up[0], up[1], up[2], up[3], uv(0, 0), uv(l, 0), uv(l, w), uv(0, w), c)
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; s.quad(q[i], q[j], up[j], up[i], uv(0, 0), uv(l, 0), uv(l, b), uv(0, b), mul(c, i ? 0.8 : 1)) }
  }
  // The leaves, a little in from the boards on three sides.
  const g = y.of("libBook")
  const e = 0.006
  const leaf = (A: P3, B: P3) => g.quad(A, B, add(B, UP, t - b * 2), add(A, UP, t - b * 2), [EDGE[0], EDGE[1]], [EDGE[0], EDGE[3]], [EDGE[2], EDGE[3]], [EDGE[2], EDGE[1]], mul([1.05, 1, 0.9], k * 0.9))
  leaf(p(l / 2 - e, b, -w / 2 + e), p(-l / 2 + e, b, -w / 2 + e))
  leaf(p(l / 2 - e, b, w / 2 - e), p(l / 2 - e, b, -w / 2 + e))
  leaf(p(-l / 2 + e, b, -w / 2 + e), p(-l / 2 + e, b, w / 2 - e))
  // The round spine, cut from the atlas and laid along it.
  const [u0, v0, u1, v1] = cellOf(cell)
  g.sheet(6, 1, (u, v) => p((v - 0.5) * l, u * t, w / 2 - 0.002 + Math.sin(u * Math.PI) * t * 0.2), (u, v) => [lerp(u0, u1, u), lerp(v0, v1, v)], () => mul([1, 1, 1], k))
  return t
}
export function pile(y: Yard, o: P3, count: number, r: Rand, { size = 1, yaw = r(0, TAU), loose = 0.35 }: { size?: number; yaw?: number; loose?: number } = {}) {
  let h = 0
  for (let i = 0; i < count; i++) h += lying(y, add(add(o, UP, h), [r(-0.012, 0.012), 0, r(-0.012, 0.012)]), yaw + r(-loose, loose) + (r() < 0.16 ? Math.PI : 0), r, { size: size * lerp(1.12, 0.82, i / Math.max(1, count)) })
  return h
}
// A book open on `o`, the reader on the side `yaw` faces. Its leaves arch up from the gutter.
const SPREAD = (c: number): number[] => [(c % 4) * 512, Math.floor(c / 4) * 384, 512, 384]
const LEAVES = (c: number): number[] => [c * 341, 1152, 341, 448]
const CHART = (c: number): number[] => [c * 682, 1600, 682, 384]
const within = (b: number[]) => (u: number, v: number): P2 => [(b[0] + 3 + u * (b[2] - 6)) / 2048, 1 - (b[1] + 3 + (1 - v) * (b[3] - 6)) / 2048]
export function openBook(y: Yard, o: P3, yaw: number, r: Rand, { size = 1, tilt = 0, cell = whole(r, 0, 11), fine = true, fat = 1 }: { size?: number; tilt?: number; cell?: number; fine?: boolean; fat?: number } = {}) {
  const d: P3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const x: P3 = cross(UP, d)
  // `up` is away from the reader, raised by the desk's slope.
  const up: P3 = add(mul(d, -Math.cos(tilt)), UP, Math.sin(tilt))
  const n: P3 = unit(cross(x, up))
  const [w, h] = [0.5 * size, 0.37 * size]
  const left = r(0.25, 0.75)
  const thick = 0.045 * size * fat
  const p = (a: number, b: number, c: number): P3 => add(add(add(o, x, a), up, b), n, c)
  const high = (u: number) => { const q = (u - 0.5) * 2; const side = q < 0 ? left : 1 - left; const a = Math.abs(q); return 0.008 + thick * (0.35 + 0.9 * side) * (1 - a ** 2.4 * 0.35) * step(0, 0.13, a) ** 0.6 }
  const uv = within(SPREAD(cell))
  y.of("libPage").sheet(fine ? 20 : 12, 2, (u, v) => p((u - 0.5) * w, (v - 0.5) * h, high(u)), uv, (u) => { const a = Math.abs(u - 0.5) * 2; return mul([1, 1, 1], 0.45 + 0.55 * step(0, 0.2, a)) })
  // The leaves' own edges, foot, head and sides.
  const g = y.of("libBook")
  const N = fine ? 12 : 6
  const paper: P3 = [0.95, 0.9, 0.8]
  for (const e of [-1, 1]) for (let i = 0; i < N; i++) {
    const [a, b] = [i / N, (i + 1) / N]
    const [A, B, C, D] = [p((a - 0.5) * w, (e * h) / 2, 0.006), p((b - 0.5) * w, (e * h) / 2, 0.006), p((b - 0.5) * w, (e * h) / 2, high(b)), p((a - 0.5) * w, (e * h) / 2, high(a))]
    const q = e < 0 ? [A, B, C, D] : [B, A, D, C]
    g.quad(q[0], q[1], q[2], q[3], [EDGE[0], EDGE[1]], [EDGE[0], EDGE[3]], [EDGE[2], EDGE[3]], [EDGE[2], EDGE[1]], mul(paper, 0.6))
  }
  for (const e of [-1, 1]) { const [a, b] = [p((e * w) / 2, (-e * h) / 2, 0.006), p((e * w) / 2, (e * h) / 2, 0.006)]; const t = high(e < 0 ? 0 : 1) - 0.006; g.quad(a, b, add(b, n, t), add(a, n, t), [EDGE[0], EDGE[1]], [EDGE[0], EDGE[3]], [EDGE[2], EDGE[3]], [EDGE[2], EDGE[1]], mul(paper, 0.75)) }
  // Its boards, showing all round.
  const s = y.of("libTome")
  const skin = mul(boards(cell * 5 + 2), 1.4)
  const k = 0.012 * size
  const q = [p(-w / 2 - k, -h / 2 - k, 0.005), p(w / 2 + k, -h / 2 - k, 0.005), p(w / 2 + k, h / 2 + k, 0.005), p(-w / 2 - k, h / 2 + k, 0.005)]
  s.quad(q[0], q[1], q[2], q[3], [0, 0], [w, 0], [w, h], [0, h], skin)
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; s.quad(add(q[i], n, -0.005), add(q[j], n, -0.005), q[j], q[i], [0, 0], [w, 0], [w, 0.01], [0, 0.01], mul(skin, 0.7)) }
  // A thick one will not lie shut: three leaves stand up from its gutter and lean over, one after another.
  if (fat > 1) for (const [side, high2, far] of [[-1, 0.075, 0.3], [1, 0.055, 0.36], [1, 0.09, 0.2]]) {
    const at = (f: number): P2 => [side * w * far * f ** 0.8 + side * 0.01, 0.02 + high2 * size * Math.sin(Math.min(1, f * 1.15) * Math.PI * 0.62) + thick * 0.5]
    y.of("libPage").sheet(7, 1, (u, v) => { const [a, c] = at(side > 0 ? u : 1 - u); return p(a, (v - 0.5) * h * 0.97, c) }, (u, v) => uv(side > 0 ? 0.53 + u * 0.43 : 0.04 + u * 0.43, v), (u) => mul([1, 0.97, 0.9], 0.5 + 0.5 * (side > 0 ? u : 1 - u)))
  }
  // A ribbon down the gutter.
  if (fine) tube(y.of("libGoods"), curve([p(0.006, h * 0.5, 0.02), p(0.01, 0, 0.016), p(0.004, -h * 0.5, 0.02), p(0.02, -h * 0.62, 0.004)], 10), [0.005, 0.0012], [0.42, 0.03, 0.03], { sides: 4, across: x, caps: false })
}
// A sheet of paper lying on `o`, never quite flat.
export function paper(y: Yard, o: P3, yaw: number, r: Rand, { kind = "leaf" as "leaf" | "chart", cell = whole(r, 0, kind === "leaf" ? 5 : 2), size = 1, curl = 0.012, lit = 1 }: { kind?: "leaf" | "chart"; cell?: number; size?: number; curl?: number; lit?: number } = {}) {
  const d: P3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const x: P3 = cross(UP, d)
  const [w, h] = kind === "leaf" ? [0.2 * size, 0.27 * size] : [0.72 * size, 0.41 * size]
  const k = r(0, 40)
  const lift = (u: number, v: number) => 0.0025 + curl * (Math.abs(u - 0.5) * 2) ** 3 * (0.5 + lumps(u * 3 + k, v * 3)) + curl * 0.8 * (Math.abs(v - 0.5) * 2) ** 4 * lumps(v * 2, k)
  const n = kind === "leaf" ? 5 : 10
  y.of("libPage").sheet(n, n, (u, v) => add(add(add(o, x, (u - 0.5) * w), d, (0.5 - v) * h), UP, lift(u, v)), within(kind === "leaf" ? LEAVES(cell) : CHART(cell)), () => mul([1, 1, 1], lit))
  if (kind === "chart") for (const e of [-1, 1]) if (r() < 0.7) scroll(y.of("libGoods"), add(add(add(o, x, (e * w) / 2), d, h * 0.5), UP, 0.02), add(add(add(o, x, (e * w) / 2), d, -h * 0.5), UP, 0.02), 0.018, r, 7)
}
export function quill(y: Yard, o: P3, r: Rand) {
  const s = y.of("libGoods")
  turned(s, o, [[0.03, 0], [0.034, 0.01], [0.032, 0.03], [0.014, 0.042], [0.016, 0.052], [0.01, 0.052], [0.009, 0.02], [0, 0.02]], [0.05, 0.06, 0.09], { sides: 12 })
  const a = r(0, TAU)
  const tip = add(add(o, [Math.cos(a), 0, Math.sin(a)], 0.1), UP, 0.25)
  const mid = add(add(o, [Math.cos(a), 0, Math.sin(a)], 0.03), UP, 0.14)
  const line = curve([add(o, UP, 0.03), mid, tip], 8)
  tube(s, line, 0.0016, [0.8, 0.75, 0.62], { sides: 4 })
  const side: P3 = [-Math.sin(a), 0, Math.cos(a)]
  const tone = r.pick([[0.82, 0.78, 0.68], [0.16, 0.13, 0.12], [0.5, 0.36, 0.22]] as P3[])
  for (const e of [-1, 1]) s.sheet(6, 1, (u, v) => { const p = curveAt(line, 0.35 + u * 0.65); return add(p, side, e * v * 0.022 * Math.sin(Math.min(1, u * 1.3 + 0.12) * Math.PI) ** 0.6) }, (u, v) => [u * 0.2, v * 0.03], (u, v) => mul(tone, 0.8 + 0.3 * v))
}
const curveAt = (pts: P3[], f: number): P3 => { const g = clamp01(f) * (pts.length - 1); const i = Math.min(pts.length - 2, Math.floor(g)); return lerp3(pts[i], pts[i + 1], g - i) }

// ── Candles ──────────────────────────────────────────────────────────────────
// A stub in its own spilt wax.
export function stub(y: Yard, ctx: BuildCtx, o: P3, r: Rand, { high = 0.12, thick = 0.02, dish = true, halo = 0.4, size = 0.06, lit = true }: { high?: number; thick?: number; dish?: boolean; halo?: number; size?: number; lit?: boolean } = {}) {
  const tall = high * r(0.55, 1.15)
  if (dish) turned(y.of("bkGilt"), o, [[0.045, 0], [0.066, 0.006], [0.072, 0.016], [0.062, 0.01], [0.03, 0.007], [0.026, 0.024], [0.022, 0.025]], OLD_GOLD, { sides: 14 })
  const k = r(0, 30)
  const w = y.of("wyrmWax")
  w.sheet(12, 7, (u, v) => { const a = -u * TAU; const drip = 1 + 0.16 * (lumps(Math.cos(a) * 2 + k, v * 5, Math.sin(a) * 2) - 0.4) + 0.5 * (1 - step(0, 0.16, v)); const q = v >= 1 ? thick * 0.4 : thick * drip; return [o[0] + Math.cos(a) * q, o[1] + 0.012 + Math.min(1, v * 1.08) * tall - (v >= 1 ? 0.006 : 0), o[2] + Math.sin(a) * q] }, (u, v) => [u, v * tall * 4], (_, v) => lerp3([0.62, 0.46, 0.28], [1.75, 1.3, 0.78], v ** 1.6))
  if (lit) flame(ctx, add(o, UP, tall + 0.012), size, halo)
  return tall
}

// ── Carved figures ───────────────────────────────────────────────────────────
const cache = new Map<string, { p: Int16Array; f: Uint16Array; a: Uint8Array; n: Int8Array; t: Uint16Array }>()
const bytes = (text: string) => { const b = atob(text); const out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out.buffer }
function figure(name: keyof typeof FIGURES) {
  let g = cache.get(name)
  if (g) return g
  const raw = FIGURES[name]
  const [p, f, a] = [new Int16Array(bytes(raw.points)), new Uint16Array(bytes(raw.faces)), new Uint8Array(bytes(raw.open))]
  g = { p, f, a, n: new Int8Array(bytes(raw.normals)), t: new Uint16Array(bytes(raw.at)) }
  cache.set(name, g)
  return g
}
// A statue `tall` high standing on `o`, looking toward `yaw`, in its scan's own maps, gilded or not.
export function statue(y: Yard, name: keyof typeof FIGURES, o: P3, tall: number, yaw: number, tone: P3 = [1, 1, 1], of = name === "bust" ? "libHead" : "libFigure") {
  const s = y.of(of)
  const { p, f, a, n, t } = figure(name)
  const [c, q] = [Math.cos(yaw), Math.sin(yaw)]
  const k = tall / 16000
  for (const i of f) {
    const [x, h, z] = [p[i * 3] * k, p[i * 3 + 1] * k, p[i * 3 + 2] * k]
    const m = unit([n[i * 3] * c + n[i * 3 + 2] * q, n[i * 3 + 1], -n[i * 3] * q + n[i * 3 + 2] * c])
    // The folds hold the dark, and what looks up holds the light.
    const lit = step(0.3, 0.95, a[i] / 255) * (0.55 + 0.45 * step(-0.6, 0.7, m[1]))
    s.vertex([o[0] + x * c + z * q, o[1] + h, o[2] - x * q + z * c], m, [t[i * 2] / 65535, t[i * 2 + 1] / 65535], tint(tone, lerp3([0.24, 0.2, 0.18], [1.25, 1.2, 1.12], lit)))
  }
}

// ── A ladder on its rail ─────────────────────────────────────────────────────
// Stands in a case's frame at `x`, leaning on a brass rail `high` up.
export function ladder(y: Yard, x: number, high: number, z: number, r: Rand, { wide = 0.42, lean = 0.62 }: { wide?: number; lean?: number } = {}) {
  const s = y.of("libCase")
  const foot: P3 = [x, 0, z + lean]
  const head: P3 = [x, high + 0.25, z + 0.02 - (lean * 0.25) / high]
  const way = unit(sub(head, foot))
  const front = unit(cross([1, 0, 0], way))
  const L = Math.hypot(head[1], head[2] - foot[2])
  for (const e of [-1, 1]) {
    const a = add(foot, [1, 0, 0], (e * wide) / 2)
    rod(s, [add(a, way, 0.05), add(a, way, L * 0.5), add(a, way, L)], [0.034, 0.017], (f) => mul(RUBBED, 0.62 + 0.4 * lumps(f * 9, e)), { sides: 6, across: front })
    turned(y.of("bkGilt"), add(a, [1, 0, 0], -0.018), [[0, 0], [0.045, 0], [0.05, 0.01], [0.05, 0.026], [0.045, 0.036], [0, 0.036]], OLD_GOLD, { axis: [1, 0, 0], sides: 14 })
  }
  for (let d = 0.3; d < L - 0.1; d += 0.29) { const c = add(foot, way, d); face(s, add(c, UP, 0.012), [1, 0, 0], [0, 0, -1], wide - 0.03, 0.085, mul(RUBBED, r(0.85, 1.15)), r); face(s, add(c, [0, 0, 1], 0.0425), [1, 0, 0], UP, wide - 0.03, 0.026, mul(RUBBED, 0.7), r) }
}
// ── A chained desk ───────────────────────────────────────────────────────────
// A sloping board along a case's front, from `x0` to `x1` in its frame, over a carved chest of folios. Books lie open on
// it, chained to a rail as the oldest are, beside a candle.
export function ledge(y: Yard, ctx: BuildCtx, x0: number, x1: number, z: number, r: Rand, lamps: P2[] = []) {
  const s = y.of("libCase")
  const g = y.of("bkGilt")
  const X: P3 = [1, 0, 0]
  const [h0, h1, reach] = [0.9, 1.1, 0.4]
  const light = lamplight(lamps, lamps.length ? 0.75 : 1, 0.7)
  const up = unit([0, h1 - h0, -reach])
  const n = unit(cross(X, up))
  const long = Math.hypot(h1 - h0, reach)
  const mid: P3 = [(x0 + x1) / 2, (h0 + h1) / 2, z + reach / 2]
  const w = x1 - x0
  const cells: P2 = [Math.max(2, Math.round(w / 0.4)), 2]
  face(s, mid, X, up, w, long, (u, v) => tint(mul(RUBBED, 0.6 + 0.5 * lumps(u * w * 3, v * 3, x0)), light(x0 + u * w, 1.2)), r, { cells })
  face(s, add(mid, n, -0.035), [-1, 0, 0], up, w, long, mul(NUT, 0.3), r)
  face(s, [mid[0], h0 - 0.017, z + reach], X, UP, w, 0.036, (u) => tint(mul(RUBBED, 0.9), light(x0 + u * w, 1.2)), r, { cells: [cells[0], 1] })
  for (const [x, e] of [[x0, -1], [x1, 1]] as P2[]) face(s, [x, (h0 + h1) / 2 - 0.02, z + reach / 2], [0, 0, -e], unit([0, h1 - h0, -reach * 0]), reach, 0.05, NUT, r)
  block(s, add([mid[0], h0, z + reach - 0.035], n, 0.004), X, w, 0.03, 0.022, RUBBED, r)
  // It stands on a carved chest with the great folios in it, too heavy for a shelf.
  const Z: P3 = [0, 0, 1]
  const front = z + reach - 0.06
  const m = Math.max(1, Math.round(w / 0.92))
  const post = 0.13
  const open = (w - post) / m
  const hue = (x: number, k: number, tone = NUT) => tint(mul(tone, k), light(x, 0.6))
  face(s, [mid[0], 0.42, z + 0.05], X, UP, w - 0.04, 0.72, DEEP, r)
  face(s, [mid[0], 0.15, z + 0.2], X, [0, 0, -1], w - 0.04, 0.32, mul(NUT, 0.3), r)
  for (const e of [-1, 1]) {
    const x = e > 0 ? x1 : x0
    face(s, [x, 0.46, (z + front) / 2], [0, 0, -e], UP, front - z, 0.92, (_, v) => hue(x, 0.35 + 0.35 * v), r)
    carving(y, "strip", [x + e * 0.004, 0.5, (z + front) / 2], [0, 0, -e], UP, 0.16, 0.56, OLD_GOLD)
  }
  for (let i = 0; i <= m; i++) {
    const x = x0 + post / 2 + i * open
    face(s, [x, 0.44, front + 0.012], X, UP, post, 0.88, (_, v) => hue(x, 0.3 + 0.25 * v, EBONY), r, { cells: [1, 3] })
    for (const e of [-1, 1]) face(s, [x + (e * post) / 2, 0.44, front - 0.13], [0, 0, -e], UP, 0.28, 0.88, mul(NUT, 0.24), r)
    // A turned post stands before each, on a block, with a leaf over it.
    lathe(s, [x, 0.15, front + 0.035], [[0.052, 0], [0.052, 0.05], [0.03, 0.065], [0.034, 0.09], [0.05, 0.16], [0.052, 0.21], [0.036, 0.3], [0.026, 0.4], [0.026, 0.44], [0.044, 0.47], [0.044, 0.52]], (f) => hue(x, 0.8 + 0.5 * f, RUBBED), { sides: 12 })
    for (const h of [0.225, 0.565]) turned(g, [x, h, front + 0.035], [[0.03, 0], [0.047, 0.008], [0.047, 0.02], [0.03, 0.03]], OLD_GOLD, { sides: 12 })
    acanthus(g, [x, 0.67, front + 0.012], Z, 0.17, post * 1.1, 0.07, OLD_GOLD, [6, 7])
    if (i === m) continue
    const c = x + open / 2
    if (m > 2 && i === 1) {
      // The middle of a long one is shut, with the sun on its door.
      face(s, [c, 0.415, front - 0.02], X, UP, open - post, 0.53, hue(c, 0.55), r)
      run(y, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => ({ o: [c + a * (open - post) * 0.42, 0.415 + b * 0.21, front - 0.02] as P3, out: Z, up: unit([a, b, 0]) })), { from: [0, 0], strips: [[0.022, 0.006, "plain", NUT], [0.026, 0.022, "bead"], [0.012, 0.036, "plain", NUT], [0, 0.044, "plain", EBONY]] }, { tint: OLD_GOLD, stone: [1.7, 1.6, 1.5] })
      carving(y, "sun", [c, 0.415, front - 0.012], X, UP, 0.36, 0.36, OLD_GOLD)
      face(s, [c, 0.76, front], X, UP, open - post, 0.17, hue(c, 0.5), r)
      carving(y, "rinceau", [c, 0.765, front + 0.006], X, UP, (open - post) * 0.86, 0.12, OLD_GOLD)
      continue
    }
    shelve(y.of("libBook"), { o: [x + post / 2 + 0.004, 0.155, front - 0.025], right: X, w: open - post - 0.008, h: 0.52, deep: 0.26 }, r, { lod: 1, full: 0.97, thick: 1.5, above: false, tone: 0.95, lit: (q) => light(x + q, 0.6) })
    face(s, [c, 0.76, front], X, UP, open - post, 0.17, hue(c, 0.5), r)
    carving(y, "rinceau", [c, 0.765, front + 0.006], X, UP, (open - post) * 0.86, 0.12, OLD_GOLD)
  }
  const around = (h: number, p: Profile) => run(y, [{ o: [x0, h, z], out: [-1, 0, 0], up: UP }, { o: [x0, h, front + 0.012], out: unit([-1, 0, 1]), up: UP }, { o: [x1, h, front + 0.012], out: unit([1, 0, 1]), up: UP }, { o: [x1, h, z], out: X, up: UP }], p, { tint: OLD_GOLD, stone: [1.7, 1.6, 1.5] })
  around(0, { from: [0.035, 0], strips: [[0.035, 0.09, "plain", EBONY], [0.03, 0.105, "bead"], [0.008, 0.135, "plain", NUT], [0, 0.15, "plain", NUT]] })
  around(0.845, { from: [0, 0], strips: [[0.012, 0.004], [0.02, 0.022, "leaf"], [0.034, 0.045, "plain", NUT]] })
  // The rail the chains run on.
  const rail = h1 + 0.03
  rod(s, [[x0 + 0.03, rail, z + 0.05], [x1 - 0.03, rail, z + 0.05]], 0.011, RUBBED, { sides: 6 })
  const tilt = Math.atan2(h1 - h0, reach)
  const at = (x: number, f: number) => add(add([x, h0, z + reach] as P3, up, long * f), n, 0.004)
  // No two on one desk are open at the same picture.
  let page = whole(r, 0, 11)
  for (let x = x0 + 0.38; x < x1 - 0.36; x += r(0.66, 0.78)) {
    const kind = r()
    if (kind < 0.82 || x < x0 + 0.5) openBook(y, at(x, 0.52), r(-0.05, 0.05), r, { size: r(1, 1.18), tilt, fine: true, fat: r(1.3, 2.1), cell: page = (page + 5) % 12 })
    else pile(y, add(at(x, 0.5), n, 0.002), 1, r, { size: 1.1, yaw: r(-0.2, 0.2) })
    const foot = add(at(x + r(-0.16, 0.16), 0.93), n, 0.02)
    const head: P3 = [foot[0] + r(-0.1, 0.1), rail, z + 0.05]
    const low = lerp3(foot, head, 0.5)
    tube(g, curve([foot, [low[0] + 0.03, low[1] - 0.02, low[2] + 0.03], head], 8), (f) => 0.0045 + 0.002 * Math.sin(f * 60), mul(OLD_GOLD, 0.35), { sides: 4, caps: false })
  }
  stub(y, ctx, at(x1 - 0.14, 0.86), r, { high: 0.13, halo: 0.42 })
}
export { slab }
