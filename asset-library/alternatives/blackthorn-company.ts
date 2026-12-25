// The guests at House Blackthorn's masquerade, as Opus 5.6 fills it: hooded cloaks, veiled gowns and long robes, every face
// behind a mask, on the floor in knots and couples and leaning along the gallery. All are cut here from cloth and gilt, and
// none is a figure from the shelf, so nobody in the crowd can be taken for one of the story's people.
//
// A dozen bodies are each drawn many times over in their own silks. A body leans, breathes and turns its head in the vertex
// shader, so a hundred guests cost no more than their triangles.
import type { Stage } from "@d20/stage"
import { add, lerp, lerp3, mul, type P2, type P3, sub, turned, unit, UP, Yard as OpenYard } from "@d20/stage/builders/fair"
import type { BuildCtx } from "@d20/stage/builders/types"
import { cross, curve, lumps, step, tube } from "@d20/stage/builders/wyrmhall-kit"
import { createRand, hashSeed, type Rand } from "@d20/stage/kit/rng"
import { stageMaterial } from "@d20/stage/materials/atmosphere"
import { served } from "@d20/stage/served"
import * as THREE from "three"

type XZ = [number, number]
const UPWARD = new THREE.Vector3(0, 1, 0)
export type Body = "cloak" | "cowl" | "gown" | "veil" | "ruff" | "robe" | "cape" | "beak" | "horned" | "plume"
export type Guest = { is: Body; at: XZ; y?: number; to: XZ; dyes: [string, string]; thread?: number; tall?: number; mask?: string; tulle?: [string, number] }

const TAU = Math.PI * 2
const GILT: P3 = [0.85, 0.52, 0.17]
const SKIN: P3 = [0.4, 0.235, 0.155]
const gauss = (x: number, m: number, s: number) => Math.exp(-(((x - m) / s) ** 2))

// ── Cutting the cloth ────────────────────────────────────────────────────────
// Everything about a point but its place goes through the soup's material name: which dye it takes (`a` the outer cloth,
// `b` the inner, `m` the mask, `-` its own colour), how much gilt and how much pattern it carries, and how it moves.
const kinds = { outer: [1, 0, 0], brocade: [0, 1, 0], coat: [0, 1, 0], silk: [0, 1, 0], heavy: [1, 0, 0], mask: [0, 0, 1], beak: [0, 0, 1], gilt: [0, 0, 0], own: [0, 0, 0], hair: [0, 0, 0] } as const
type Kind = keyof typeof kinds
// How much of the pattern a cloth carries all over. Past 1 the shader also sews a border at the hem, and past 2 a yoke over the
// shoulders, each ending at a woven band. Hair is under 0. A mask at 1 has its eyes
// and its gold drawn on.
const WORKED: Record<Kind, number> = { outer: 2, brocade: 1.3, coat: 0.5, heavy: 0.7, silk: 0.05, mask: 1, beak: 0, gilt: 0, own: 0, hair: -1 }
class Tailor {
  readonly parts = new Map<string, THREE.BufferGeometry[]>()
  readonly yard: OpenYard
  // `fine` for a guest close by. `bare` for one across the hall, a hand's breadth high on the screen.
  constructor(readonly r: Rand, readonly fine: boolean, readonly bare = false) {
    const ctx = { rand: r, mat: (name: string) => ({ name }), b: { add: (g: THREE.BufferGeometry, m: { name: string }) => { this.parts.set(m.name, [...(this.parts.get(m.name) ?? []), g.clone()]) } } }
    this.yard = new OpenYard(ctx as unknown as BuildCtx)
  }
  // `soft` cloth goes with the head above and stays with the shoulders below.
  of(kind: Kind, turnsWithHead: boolean | "soft" = false) { return this.yard.of(`${kind}/${turnsWithHead === "soft" ? "soft" : turnsWithHead ? 1 : 0}`) }
  // One geometry with everything a guest's shader reads.
  sewn() {
    this.yard.pour()
    const all = [...this.parts].flatMap(([name, list]) => list.map((g) => ({ g, name })))
    const count = all.reduce((n, { g }) => n + g.attributes.position.count, 0)
    const [p, n, uv, c, k, w] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count * 2), new Float32Array(count * 3), new Float32Array(count * 4), new Float32Array(count * 2)]
    let at = 0
    for (const { g, name } of all) {
      const [kind, head] = name.split("/") as [Kind, string]
      p.set(g.attributes.position.array as Float32Array, at * 3)
      n.set(g.attributes.normal.array as Float32Array, at * 3)
      uv.set(g.attributes.uv.array as Float32Array, at * 2)
      c.set(g.attributes.color.array as Float32Array, at * 3)
      for (let i = 0; i < g.attributes.position.count; i++) {
        const h = p[(at + i) * 3 + 1]
        k.set([...kinds[kind], WORKED[kind]], (at + i) * 4)
        w[(at + i) * 2] = head === "soft" ? step(1.36, 1.54, h) : Number(head)
        w[(at + i) * 2 + 1] = kind === "gilt" ? 1 : 0
      }
      // Hair lies on a head: it takes the light as one round thing, and its strands are drawn on it.
      if (kind === "hair") for (let i = at; i < at + g.attributes.position.count; i++) {
        const q = unit([p[i * 3], Math.max(-0.02, p[i * 3 + 1] - 1.66) * 1.4, p[i * 3 + 2] + 0.03])
        n.set(unit([lerp(n[i * 3], q[0], 0.72), lerp(n[i * 3 + 1], q[1], 0.72), lerp(n[i * 3 + 2], q[2], 0.72)]), i * 3)
      }
      at += g.attributes.position.count
      g.dispose()
    }
    const out = new THREE.BufferGeometry()
    out.setAttribute("position", new THREE.BufferAttribute(p, 3))
    out.setAttribute("normal", new THREE.BufferAttribute(n, 3))
    out.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
    out.setAttribute("color", new THREE.BufferAttribute(c, 3))
    out.setAttribute("kind", new THREE.BufferAttribute(k, 4))
    out.setAttribute("part", new THREE.BufferAttribute(w, 2))
    // A sliver with no slope lights as a black speck.
    for (let i = 0; i < count; i++) if (!(Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) > 0.5)) n.set([0, 0.7, 0.7], i * 3)
    out.computeBoundingSphere()
    return out
  }
}

// Folds hang from where cloth is held and open toward the hem.
const folds = (a: number, open: number, n: number, seed: number) => (Math.sin(a * n + seed) * 0.6 + Math.sin(a * n * 1.73 + seed * 2.1) * 0.28 + Math.sin(a * n * 0.47 + seed) * 0.35) * open

type Round = [number, number, number, number?] // height, half width, half depth, how far forward
const between = (rounds: Round[], h: number): Round => {
  let i = 0
  while (i < rounds.length - 2 && h > rounds[i + 1][0]) i++
  const [a, b] = [rounds[i], rounds[i + 1]]
  const t = step(a[0], b[0], h) * 0.5 + 0.5 * Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0])))
  return [h, lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3] ?? 0, b[3] ?? 0, t)]
}
// A skin round the body between two heights.
function skin(t: Tailor, kind: Kind, rounds: Round[], [h0, h1]: P2, [nu, nv]: P2, { fold = 0, n = 9, seed = 0, tone = (() => [1, 1, 1]) as (a: number, h: number) => P3, from = 0, to = TAU, train = 0, scale = 1, out = 0 }: { fold?: number; n?: number; seed?: number; tone?: (a: number, h: number) => P3; from?: number; to?: number; train?: number; scale?: number; out?: number } = {}) {
  const k = t.fine ? 1 : t.bare ? 0.3 : 0.5
  const [cu, cv] = [Math.max(6, Math.round(nu * k)), Math.max(2, Math.round(nv * k))]
  const open = (h: number) => fold * Math.max(0, (h1 - h) / (h1 - h0)) ** 0.62
  const at = (u: number, v: number): P3 => {
    // Counted from the front, round by the left, so the outside faces out.
    const a = lerp(to, from, u)
    const h = lerp(h0, h1, v)
    const [, w, d, f = 0] = between(rounds, h)
    const q = 1 + folds(a, open(h), n, seed) / Math.max(0.1, w)
    const back = train * Math.max(0, -Math.cos(a)) ** 2 * Math.max(0, 1 - (h - h0) / 0.55) ** 2
    return [Math.sin(a) * (w * scale + out) * q, h, Math.cos(a) * (d * scale + out) * q + f - back]
  }
  t.of(kind).sheet(cu, cv, at, (u, v) => [lerp(from, to, u) * 0.3, lerp(h0, h1, v)], (u, v) => {
    const a = lerp(to, from, u)
    const h = lerp(h0, h1, v)
    // Deep in a fold and near the floor it is dark.
    const lit = 0.7 + Math.min(0.38, Math.max(-0.56, folds(a, open(h), n, seed) * 8.5))
    return mul(tone(a, h), lit * (0.62 + 0.38 * step(0, 0.35, h)))
  })
  return at
}
// A band of gilt along the edge of a skin.
function braid(t: Tailor, line: (f: number) => P3, wide: P3, n: number, tone = GILT) {
  t.of("gilt").sheet(t.fine ? n : Math.ceil(n * (t.bare ? 0.3 : 0.5)), 1, (u, v) => add(line(u), wide, v), (u, v) => [u * 0.9 * (n / 40), v * 0.1], (u) => mul(tone, 0.9 + 0.2 * Math.sin(u * n * 0.9)))
}

const LADY: Round[] = [[0.01, 0.47, 0.45, -0.02], [0.25, 0.4, 0.38, -0.02], [0.6, 0.3, 0.28, -0.01], [0.88, 0.205, 0.185], [1.02, 0.142, 0.112], [1.1, 0.138, 0.108, 0.005], [1.2, 0.158, 0.128, 0.018], [1.27, 0.168, 0.136, 0.022], [1.34, 0.176, 0.112, 0.008], [1.4, 0.172, 0.085, -0.004], [1.44, 0.11, 0.068, -0.006], [1.475, 0.056, 0.055, 0], [1.54, 0.05, 0.05, 0.008]]
const LORD: Round[] = [[0.01, 0.3, 0.28, 0], [0.3, 0.25, 0.225], [0.7, 0.2, 0.17], [0.98, 0.172, 0.135], [1.08, 0.168, 0.13], [1.24, 0.196, 0.142, 0.008], [1.36, 0.216, 0.13, 0.004], [1.44, 0.212, 0.095, -0.004], [1.485, 0.13, 0.078, -0.006], [1.52, 0.066, 0.064, 0], [1.58, 0.058, 0.058, 0.008]]
const MANTLE = (rounds: Round[], hem: number, spread: number): Round[] => { const top = rounds[rounds.length - 2][0]; return [[hem, spread, spread * 0.94, -0.02], [lerp(hem, top, 0.35), spread * 0.82, spread * 0.76, -0.015], [lerp(hem, top, 0.7), spread * 0.66, spread * 0.55, -0.01], [top - 0.13, 0.262, 0.17, -0.004], [top - 0.05, 0.215, 0.13, -0.004], [top + 0.005, 0.11, 0.095, -0.004], [top + 0.05, 0.085, 0.085, 0]] }

// ── Heads ────────────────────────────────────────────────────────────────────
type Face = { crown: number; nose: number; spread?: number }
// A whole face in lacquer: brow, nose, lips and chin. Its eyes and the gold round them are drawn by the cloth's shader, which
// reads where it is on the face from the uv. `o` is the middle of the head, and `spread` how far round the crown runs.
function mask(t: Tailor, o: P3, { crown, nose, spread = 1.15 }: Face) {
  const s = t.of("mask", true)
  const [nu, nv] = t.fine ? [28, 26] : t.bare ? [8, 8] : [12, 12]
  const [rx, ry, rz] = [0.082, 0.122, 0.102]
  const at = (u: number, v: number): P3 => {
    const a = (u - 0.5) * 2.75
    const y = lerp(-0.112, 0.105, v)
    const jaw = y < 0 ? 1 - 0.34 * (y / -0.112) ** 1.8 : 1 - 0.12 * (y / 0.105) ** 2
    const x = Math.sin(a) * rx * jaw
    let z = Math.cos(a) * rz * Math.sqrt(Math.max(0.12, 1 - (y / ry) ** 2 * 0.72))
    const front = Math.max(0, Math.cos(a)) ** 2
    z += front * (nose * gauss(x, 0, 0.0135) * (y > 0.028 ? gauss(y, 0.028, 0.03) * 0.55 : y > -0.03 ? lerp(1, 0.55, (y + 0.03) / 0.058) : gauss(y, -0.03, 0.009)))
    z += front * (0.009 * gauss(y, 0.043, 0.014) * gauss(Math.abs(x), 0.036, 0.03) - 0.012 * gauss(Math.abs(x), 0.036, 0.02) * gauss(y, 0.014, 0.016))
    z += front * (0.008 * gauss(Math.abs(x), 0.045, 0.02) * gauss(y, -0.018, 0.02))
    z += front * (0.0075 * gauss(x, 0, 0.022) * (gauss(y, -0.054, 0.0065) + gauss(y, -0.067, 0.008)) - 0.005 * gauss(y, -0.0605, 0.003) * gauss(x, 0, 0.022) + 0.009 * gauss(y, -0.096, 0.016) * gauss(x, 0, 0.026))
    return [o[0] + x, o[1] + y, o[2] + z + 0.006]
  }
  s.sheet(nu, nv, at, (u, v) => [u * 0.2, v * 0.22], (u) => mul([1, 1, 1], 0.8 + 0.25 * gauss(u, 0.5, 0.14)))
  // Its rim, and the lips.
  const g = t.of("gilt", true)
  tube(g, Array.from({ length: t.fine ? 27 : 9 }, (_, i) => { const a = (i / (t.fine ? 26 : 8)) * Math.PI; return at(0.5 - Math.cos(a) * 0.49, 0.5 + Math.sin(a) * 0.5) }), 0.0035, GILT, { sides: 4, caps: false })
  if (t.fine) t.of("own", true).sheet(8, 3, (u, v) => { const x = (u - 0.5) * 0.044; return [o[0] + x, o[1] - 0.0605 + (v - 0.5) * 0.02 * (1 - (2 * u - 1) ** 2), o[2] + rz * 0.93 + 0.012 - x * x * 7 - Math.abs(v - 0.5) * 0.004] }, (u, v) => [u, v], (_, v) => mul(Math.abs(v - 0.5) < 0.2 ? [0.02, 0.002, 0.003] : [0.075, 0.008, 0.01], 1))
  // A crown of gilt leaves standing on the brow.
  for (let i = 0; i < crown; i++) {
    const f = crown === 1 ? 0 : (i / (crown - 1)) * 2 - 1
    const a = f * spread
    const base: P3 = [o[0] + Math.sin(a) * 0.082, o[1] + 0.088 - Math.abs(f) * 0.012, o[2] + Math.cos(a) * 0.082 + 0.004]
    const tall = 0.085 * (1 - 0.5 * Math.abs(f)) + 0.016
    const d = unit([Math.sin(a), 0, Math.cos(a)])
    const side = unit(cross(UP, d))
    g.sheet(t.fine ? 4 : 2, t.fine ? 6 : 2, (u, v) => add(add(add(base, UP, v * tall), side, (u - 0.5) * 0.034 * Math.sin(Math.min(1, v * 0.85 + 0.2) * Math.PI) ** 0.7 + 0.0001 * u), d, 0.012 * v * v - Math.abs(u - 0.5) * 0.012), (u, v) => [u * 0.03, v * 0.1], (u, v) => mul(GILT, 0.55 + 0.4 * v + (Math.abs(u - 0.5) < 0.1 ? 0.3 : 0)))
    if (t.fine && i % 2 === 0) turned(t.of("own", true), add(base, d, 0.008), [[0, -0.007], [0.006, -0.002], [0.006, 0.003], [0, 0.008]], [0.35, 0.01, 0.015], { sides: 7 })
  }
}
function skull(t: Tailor, o: P3, tone: P3) {
  turned(t.of("own", true), add(o, [0, -0.115, -0.012]), [[0, 0], [0.05, 0.012], [0.074, 0.06], [0.083, 0.12], [0.076, 0.18], [0.045, 0.226], [0, 0.24]], tone, { sides: t.fine ? 16 : 8 })
}
// Locks laid over the skull from the crown. `down` lets them fall past the nape, and otherwise they are swept up into a coil.
function hair(t: Tailor, o: P3, tone: P3, { down = 0, seed = 1 }: { down?: number; seed?: number } = {}) {
  const s = t.of("hair", true)
  const n = t.fine ? 36 : t.bare ? 8 : 13
  const broad = t.bare ? 1.6 : 1
  const lock = (i: number) => 0.8 + 0.4 * Math.abs(Math.sin(i * 12.9 + seed))
  const coil: P3 = add(o, [0, 0.075, -0.125])
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1)
    const a = down ? lerp(Math.PI * 0.4, Math.PI * 1.6, f) : lerp(Math.PI * 0.16, Math.PI * 1.84, f)
    const [sx, cz] = [Math.sin(a), Math.cos(a)]
    const w = Math.sin(i * 7.7 + seed)
    const loose = 1 + 0.06 * w
    const tied = down > 0 && seed % 2 === 1 ? 0.42 : 1
    const on = (h: number, k: number): P3 => { const q = k * loose; const e = Math.sqrt(Math.max(0.02, 1 - (h / 0.135) ** 2)); return [o[0] + sx * 0.093 * e * q, o[1] + h, o[2] - 0.012 + cz * 0.108 * e * q] }
    const pts: P3[] = down
      ? [on(0.131, 1), on(0.1, 1.05), on(0.03, 1.09), on(-0.05, 1.1), add(o, [sx * 0.1 * tied + w * 0.006, -0.12, tied < 1 ? -0.105 + cz * 0.02 : -0.012 + cz * 0.112]), add(o, [sx * 0.125 * tied * 1.3 + w * 0.02, -0.16 - down * 0.5, -0.03 + (tied < 1 ? -0.1 + cz * 0.03 : cz * 0.125)]), add(o, [sx * 0.13 * tied * 1.3 - w * 0.024, -0.17 - down * (0.85 + 0.25 * Math.abs(w)), -0.04 + (tied < 1 ? -0.1 + cz * 0.03 : cz * 0.13)]), add(o, [sx * 0.115 * tied + w * 0.016, -0.19 - down * (1 + 0.3 * Math.abs(w)), -0.03 + (tied < 1 ? -0.1 + cz * 0.02 : cz * 0.12)])]
      : [on(cz > 0 ? 0.075 : -0.075, 1.04), on(cz > 0 ? 0.105 : -0.01, 1.1), lerp3(on(0.09, 1.08), coil, 0.45), coil]
    tube(s, curve(pts, t.fine ? (down ? 13 : 9) : 6), (q) => { const k = down ? 1 - 0.75 * Math.max(0, q - 0.75) * 4 * 0.9 : 1 - 0.4 * q; return [0.0155 * k * broad, 0.0085 * k] }, (q) => mul(tone, lock(i) * (0.85 + 0.2 * Math.sin(q * 7 + i))), { sides: t.fine ? 6 : t.bare ? 3 : 4, caps: false })
  }
  if (down) {
    // A ribbon at the nape, with two loops and two ends.
    if (seed % 2 && !t.bare) {
      const knot = add(o, [0, -0.115, -0.128])
      const silk = t.of("own", true)
      for (const x of [-1, 1]) {
        tube(silk, curve([knot, add(knot, [x * 0.045, 0.024, -0.012]), add(knot, [x * 0.075, 0.004, -0.008]), add(knot, [x * 0.04, -0.018, -0.012]), knot], 12), [0.015, 0.003], [0.16, 0.008, 0.012], { sides: 5, caps: false })
        tube(silk, curve([knot, add(knot, [x * 0.02, -0.06, -0.016]), add(knot, [x * 0.045, -0.14, -0.012])], 8), [0.014, 0.003], [0.13, 0.006, 0.01], { sides: 5, caps: false })
      }
      turned(t.of("gilt", true), knot, [[0, -0.014], [0.016, 0], [0, 0.014]], GILT, { sides: 8, axis: [0, 0, 1] })
    }
    return
  }
  // Three turns of a plait, a jewelled band round it, and two curls let down.
  if (t.bare) return void turned(s, add(coil, [0, 0, 0.01]), [[0.07, 0], [0.074, 0.024], [0.05, 0.062], [0, 0.076]], tone, { sides: 8, axis: [0, 0, -1] })
  for (let k = 0; k < 3; k++) {
    const q = 0.052 - k * 0.016
    tube(s, Array.from({ length: t.fine ? 25 : 10 }, (_, i): P3 => { const a = (i / (t.fine ? 24 : 9)) * TAU; return add(coil, [Math.cos(a) * q, Math.sin(a) * q * 0.95 + k * 0.004, -0.018 - k * 0.022 - Math.sin(a) * 0.012]) }), (f) => 0.021 * (1 + 0.16 * Math.sin(f * 62)), (f, b) => mul(tone, 0.75 + 0.35 * Math.abs(Math.sin(f * 31 + b))), { sides: t.fine ? 7 : 5, caps: false })
  }
  tube(t.of("gilt", true), Array.from({ length: 19 }, (_, i): P3 => { const a = (i / 18) * TAU; return add(coil, [Math.cos(a) * 0.07, Math.sin(a) * 0.066, 0.004 - Math.sin(a) * 0.012]) }), 0.0055, GILT, { sides: 5, caps: false })
  for (const x of [-1, 1]) tube(s, curve(Array.from({ length: 8 }, (_, i): P3 => add(o, [x * (0.087 + 0.012 * Math.cos(i * 1.9)), 0.0 - i * 0.034, -0.02 + 0.014 * Math.sin(i * 1.9)])), t.fine ? 20 : 7), (f) => 0.009 * (1 - f * 0.6), mul(tone, 1.1), { sides: 5, caps: false })
}
// An ostrich plume: it stands, spreads, and falls over at the tip.
const feather = (t: Tailor, o: P3, d: P3, long: number, wide: number, droop: number, tone: P3) => {
  const side = unit(cross(d, [0.2, 0.3, 1]))
  const lean = unit([d[0], 0, d[2] || -0.01])
  const rib = (f: number) => add(add(add(o, d, long * f * (1 - 0.18 * f)), UP, -droop * f ** 3), lean, droop * 0.7 * f * f)
  for (const kind of ["own"] as const) t.of(kind, true).sheet(t.fine ? 4 : 2, t.fine ? 18 : 6, (u, v) => { const x = (u - 0.5) * 2; const w = wide * Math.sin(Math.min(1, 0.1 + v * 0.86) * Math.PI) ** 0.5 * (0.8 + 0.2 * Math.sin(v * 47 + x * 2)); return add(add(rib(v), side, x * w), UP, -Math.abs(x) * w * 0.55) }, (u, v) => [u * 0.1, v * long], (u, v) => mul(tone, (0.4 + 0.65 * Math.abs(Math.sin(v * 47 + Math.abs(u - 0.5) * 9))) * (Math.abs(u - 0.5) < 0.1 ? 1.4 : 1)))
}

// ── Arms ─────────────────────────────────────────────────────────────────────
// A gloved hand: a palm, four fingers a little bent, a thumb. `d` is the way the fingers run, `up` the back of the hand.
function hand(t: Tailor, o: P3, d: P3, up: P3, tone: P3, side: number, curl = 0.5) {
  const s = t.of("own")
  const across = unit(cross(up, d))
  tube(s, [add(o, d, -0.02), add(o, d, 0.03), add(o, d, 0.075)], (f) => [0.024 + 0.014 * Math.sin(f * Math.PI * 0.8), 0.015], tone, { sides: t.fine ? 9 : 5, across })
  if (!t.fine) return void tube(s, [add(o, d, 0.07), add(add(o, d, 0.12), up, -0.03 * curl)], (f) => [0.03 * (1 - f * 0.4), 0.011], tone, { sides: 5, across })
  for (let i = 0; i < 4; i++) {
    const a = add(add(o, d, 0.07 - Math.abs(i - 1.4) * 0.004), across, (i - 1.5) * 0.0165)
    const long = [0.062, 0.071, 0.067, 0.052][i]
    tube(s, curve([a, add(add(a, d, long * 0.5), up, -0.006 * curl), add(add(a, d, long * (1 - 0.45 * curl)), up, -0.045 * curl)], 6), (f) => 0.0088 - 0.0026 * f, tone, { sides: 6 })
  }
  tube(s, curve([add(add(o, across, side * -0.026), d, 0.005), add(add(add(o, across, side * -0.046), d, 0.035), up, -0.012), add(add(add(o, across, side * -0.04), d, 0.066), up, -0.026)], 6), (f) => 0.0105 - 0.003 * f, tone, { sides: 6 })
}
type Sleeve = { kind: Kind; bell: number; puff: number; under?: boolean }
// Shoulder, elbow, wrist. The sleeve opens toward its cuff, its lower edge hanging, and a glove shows at the end. `under` a
// cloak only the forearm shows, coming out between its edges.
function arm(t: Tailor, side: number, elbow: P3, wrist: P3, finger: P3, { kind, bell, puff, under }: Sleeve, glove: P3, tall: number, up: P3 = UP, curl = 0.5) {
  const shoulder: P3 = under ? [side * 0.12, tall - 0.24, 0.03] : [side * (tall > 1.5 ? 0.176 : 0.146), tall - 0.062, -0.004]
  const bend: P3 = under ? [elbow[0] * 0.72, elbow[1] - 0.02, elbow[2] + 0.02] : elbow
  const pts = curve([...(under ? [] : [add(shoulder, [-side * 0.03, 0.012, 0])]), shoulder, lerp3(shoulder, bend, 0.55), bend, lerp3(bend, wrist, 0.55), lerp3(bend, wrist, 0.93)], t.fine ? 20 : 9)
  const n = pts.length - 1
  const frame = (v: number) => {
    const k = Math.min(n - 1, Math.floor(v * n))
    const p = lerp3(pts[k], pts[k + 1], v * n - k)
    const way = unit(sub(pts[k + 1], pts[k]))
    const x = unit(cross(way, [side * 0.05, -1, 0.02]))
    return { p, x, down: unit(cross(way, x)) }
  }
  const at = (u: number, v: number): P3 => {
    const { p, x, down } = frame(v)
    const a = u * TAU
    const wide = 0.05 + puff * gauss(v, 0.24, 0.15) + bell * step(0.5, 1, v)
    // Gathers at the crook of the arm, and long pleats in what hangs.
    const q = wide * (1 + 0.05 * Math.sin(v * 47 + Math.cos(a) * 3) * gauss(v, 0.52, 0.12) + (puff > 0.03 ? 0.13 * (Math.abs(Math.sin(a * 5 + Math.sin(v * 9))) - 0.55) * gauss(v, 0.22, 0.15) : 0) + 0.09 * (Math.abs(Math.sin(a * 3 + v * 3)) - 0.5) * step(0.1, 0.4, v))
    const low = Math.sin(a)
    const hang = low > 0 ? 1 + bell * 22 * step(0.55, 1, v) * low : 1
    // World down for the part that hangs, whatever way the arm points.
    const drop = Math.max(0, low) * q * (hang - 1)
    return add(add(add(p, x, Math.cos(a) * q), down, low * q), UP, -drop)
  }
  const s = t.of(kind)
  const [cu, cv] = t.fine ? [26, 18] : t.bare ? [6, 5] : [9, 7]
  s.sheet(cu, cv, (u, v) => at(1 - u, v), (u, v) => [u * 0.34, v * 0.6], (u, v) => mul([1, 1, 1], (0.5 + 0.55 * Math.abs(Math.sin((1 - u) * TAU * 3 + v * 3)) * step(0.1, 0.4, v) + (puff > 0.03 ? 0.62 * Math.abs(Math.sin((1 - u) * TAU * 5 + Math.sin(v * 9))) : 0.3) * step(0.5, 0.2, v) + 0.1 * Math.sin(v * 47) * gauss(v, 0.52, 0.12)) * (1 - 0.25 * Math.max(0, Math.sin((1 - u) * TAU)))))
  if (!t.bare) tube(t.of("gilt"), Array.from({ length: t.fine ? 27 : 9 }, (_, i) => at(i / (t.fine ? 26 : 8), 1)), [0.005, 0.0035], GILT, { sides: 4, caps: false })
  if (puff > 0.03 && !t.bare) tube(t.of("gilt"), Array.from({ length: t.fine ? 21 : 7 }, (_, i) => { const p = at(i / (t.fine ? 20 : 6), 0.47); const c = frame(0.47).p; return add(c, sub(p, c), 1.06) }), [0.009, 0.005], GILT, { sides: 4, caps: false })
  // A tight undersleeve of its own colour, buttoned to the wrist.
  tube(t.of("own"), [lerp3(bend, wrist, 0.35), lerp3(bend, wrist, 0.7), wrist], (f) => 0.037 - 0.012 * f, (f) => mul(glove, 0.55 + 0.25 * Math.abs(Math.sin(f * 24))), { sides: t.fine ? 9 : 5 })
  if (!under && t.fine) {
    const way = unit(sub(finger, wrist))
    const x = unit(cross(way, [side * 0.05, -1, 0.02]))
    const y = unit(cross(way, x))
    t.of("own").sheet(30, 2, (u, v) => { const a = (1 - u) * TAU; const q = 0.027 + v * (0.012 + 0.003 * Math.sin(a * 9)); return add(add(add(wrist, way, v * 0.034 - 0.016), x, Math.cos(a) * q), y, Math.sin(a) * q) }, (u, v) => [u, v * 0.1], (u, v) => mul([0.4, 0.33, 0.24], 0.45 + 0.55 * v * Math.abs(Math.sin(u * TAU * 4.5))))
  }
  hand(t, wrist, unit(sub(finger, wrist)), up, glove, side, curl)
}
const cup = (t: Tailor, o: P3) => turned(t.of("gilt"), o, [[0.032, -0.09], [0.028, -0.084], [0.007, -0.075], [0.006, -0.02], [0.012, -0.012], [0.03, 0.012], [0.037, 0.045], [0.034, 0.075], [0.03, 0.075], [0.03, 0.04], [0, 0.036]], (f) => mul(GILT, f > 0.85 ? 0.3 : 1), { sides: t.fine ? 14 : 7 })
function fan(t: Tailor, o: P3, d: P3, up: P3) {
  const side = unit(cross(d, up))
  const n = t.fine ? 26 : 10
  const at = (u: number, v: number): P3 => { const a = (u - 0.5) * 2.3; const q = 0.045 + v * 0.2; return add(add(add(o, up, Math.cos(a) * q), side, Math.sin(a) * q), d, Math.abs(((u * 13) % 1) - 0.5) * 0.018 * v) }
  t.of("brocade").sheet(n, 3, at, (u, v) => [u * 0.5, v * 0.3], (u) => mul([1.2, 1.1, 1], 0.6 + 0.6 * Math.abs(((u * 13) % 1) - 0.5) * 2))
  braid(t, (f) => add(at(f, 1), d, 0.002), mul(up, 0.022), 26)
}

// ── The dozen bodies ─────────────────────────────────────────────────────────
const NOIR: P3 = [0.018, 0.014, 0.016]
const PALE: P3 = [0.36, 0.295, 0.22]
const RUBY: P3 = [0.13, 0.008, 0.014]
const PLAIN: Sleeve = { kind: "silk", bell: 0.02, puff: 0.02, under: true }
const HANGING: Sleeve = { kind: "outer", bell: 0.045, puff: 0.02 }
// `slim` draws the skirts in, for under a cloak.
const drawn = (rounds: Round[], slim: number) => rounds.map(([h, w, d, f]): Round => { const k = lerp(1, slim, step(1, 0.4, h)); return [h, w * k, d * k, f] })
function lady(t: Tailor, seed: number, { train = 0.16, neck = "gown" as "gown" | "high", slim = 1 } = {}) {
  const fold = 0.072 * slim
  skin(t, "brocade", drawn(LADY, slim), [0.01, 1.04], [84, 14], { fold, n: 11, seed, train })
  braid(t, (f) => { const a = f * TAU; const q = slim * (1 + folds(a, fold, 11, seed) / (0.47 * slim)); return [Math.sin(a) * 0.478 * q, 0.012, Math.cos(a) * 0.458 * q - 0.02 - train * Math.max(0, -Math.cos(a)) ** 2] }, [0, 0.055, 0], 84)
  skin(t, "heavy", LADY, [1.02, neck === "high" ? 1.5 : 1.37], [32, 12], { seed, out: 0.004, tone: (a, h) => mul([1, 1, 1], 0.85 + 0.2 * Math.cos(a) * gauss(h, 1.25, 0.08)) })
  if (neck === "gown") skin(t, "own", LADY, [1.33, 1.56], [28, 10], { tone: () => SKIN })
  // A pointed waist, a laced front and a jewel.
  const g = t.of("gilt")
  tube(g, Array.from({ length: t.fine ? 33 : 13 }, (_, i) => { const a = (i / (t.fine ? 32 : 12)) * TAU; return [Math.sin(a) * 0.15, 1.035 - 0.085 * Math.max(0, Math.cos(a)) ** 6, Math.cos(a) * 0.12 + 0.012 * Math.max(0, Math.cos(a)) ** 6] }), [0.009, 0.006], GILT, { sides: 5, caps: false })
  if (t.fine) for (const x of [-1, 1]) for (const off of [0.018, 0.05]) tube(g, curve([[x * off * 0.5, 1.0, 0.128], [x * off, 1.12, 0.122], [x * off * 1.5, 1.25, 0.166], [x * off * 1.9, 1.34, 0.128]], 12), 0.0032, GILT, { sides: 4, caps: false })
  if (t.fine) for (let i = 0; i < 7; i++) for (const x of [-1, 1]) { const back = (h: number) => -between(LADY, h)[2] + (between(LADY, h)[3] ?? 0) - 0.007; const h = 1.05 + i * 0.04; tube(g, [[x * 0.026, h, back(h)], [-x * 0.026, h + 0.036, back(h + 0.036)]], 0.003, GILT, { sides: 4, caps: false }) }
  tube(g, Array.from({ length: t.fine ? 25 : 9 }, (_, i) => { const a = -1.9 + (i / (t.fine ? 24 : 8)) * 3.8; const h = neck === "high" ? 1.51 : 1.375 - 0.03 * Math.cos(a); const [, w, d, f = 0] = between(LADY, h); return [Math.sin(a) * (w + 0.008), h, Math.cos(a) * (d + 0.008) + f] }), 0.007, GILT, { sides: 5, caps: false })
  if (neck === "gown") for (let i = 0; i < (t.fine ? 13 : 0); i++) { const a = -1.1 + (i / 12) * 2.2; turned(t.of(i % 3 ? "gilt" : "own"), [Math.sin(a) * 0.082, 1.452 - 0.035 * Math.cos(a) ** 3, Math.cos(a) * 0.07 + 0.006], [[0, -0.007], [0.006, 0], [0, 0.007]], i % 3 ? GILT : [0.4, 0.01, 0.02], { sides: 6 }) }
}
function lord(t: Tailor, seed: number, { skirt = 0.042, slim = 1 } = {}) {
  skin(t, "brocade", drawn(LORD, slim), [0.01, 1.05], [70, 12], { fold: skirt, n: 8, seed })
  braid(t, (f) => { const a = f * TAU; const q = slim * (1 + folds(a, skirt, 8, seed) / (0.3 * slim)); return [Math.sin(a) * 0.306 * q, 0.012, Math.cos(a) * 0.286 * q] }, [0, 0.06, 0], 70)
  skin(t, "coat", LORD, [1.03, 1.55], [32, 14], { seed, out: 0.005, tone: (a, h) => mul([1, 1, 1], 0.82 + 0.2 * Math.cos(a) * gauss(h, 1.28, 0.1) - 0.22 * gauss(Math.abs(Math.sin(a)), 1, 0.25) * step(1.45, 1.2, h)) })
  const g = t.of("gilt")
  // A sash, and a row of frogs down the front.
  tube(g, Array.from({ length: t.fine ? 33 : 13 }, (_, i) => { const a = (i / (t.fine ? 32 : 12)) * TAU; return [Math.sin(a) * 0.182, 1.05, Math.cos(a) * 0.145] }), [0.022, 0.007], (f) => mul(GILT, 0.6 + 0.4 * Math.abs(Math.sin(f * 60))), { sides: 6, caps: false, across: UP })
  if (t.fine) for (let i = 0; i < 9; i++) { const h = i < 5 ? 1.11 + i * 0.07 : 0.99 - (i - 5) * 0.17; const [, , d, f = 0] = between(LORD, h); for (const x of [-1, 1]) tube(g, curve([[0, h, d + f + 0.012], [x * 0.03, h + 0.006, d + f + 0.012], [x * 0.07, h - 0.004, d * 0.96 + f + 0.006]], 6), 0.0045, GILT, { sides: 4, caps: false }); turned(g, [0, h, d + f + 0.012], [[0, -0.01], [0.01, 0], [0, 0.01]], GILT, { sides: 7 }) }
  tube(g, Array.from({ length: t.fine ? 25 : 9 }, (_, i) => { const a = (i / (t.fine ? 24 : 8)) * TAU; return [Math.sin(a) * 0.069, 1.548, Math.cos(a) * 0.069 + 0.004] }), 0.007, GILT, { sides: 5, caps: false })
}
// A cloak from the shoulders to the floor, parted in front by `gap` radians, clasped at the neck.
function mantle(t: Tailor, rounds: Round[], seed: number, { gap = 0.55, spread = 0.47, hem = 0.015, fold = 0.078, train = 0.12, kind = "outer" as Kind, yoke = 0.36 } = {}) {
  const cut = MANTLE(rounds, hem, spread)
  const top = cut[cut.length - 1][0]
  const at = skin(t, kind, cut, [hem, top], [110, 18], { fold, n: 10, seed, from: gap, to: TAU - gap, train })
  const n = t.fine ? 24 : 9
  for (const u of [0, 1]) tube(t.of("gilt"), Array.from({ length: n + 1 }, (_, i) => add(at(u, i / n), [0, 0, 0.006])), [0.016, 0.005], (f) => mul(GILT, 0.55 + 0.6 * Math.abs(Math.sin(f * 70))), { sides: 5, caps: false, across: [u ? -1 : 1, 0, 0] })
  braid(t, (f) => at(1 - f, 0), [0, 0.05, 0], 90)
  // A shorter cape of brocade over the shoulders, edged in gilt.
  if (yoke) {
    const low = top - yoke
    const over = cut.map(([h, w, d, f]): Round => { const q = 0.014 + 0.04 * Math.min(1, Math.max(0, (top - h) / yoke)); return [h, w + q, d + q, f] })
    const cape = skin(t, "heavy", over, [low, top - 0.01], [64, 7], { fold: 0.016, n: 7, seed: seed + 2, from: gap * 0.7, to: TAU - gap * 0.7 })
    braid(t, (f) => add(cape(1 - f, 0), [0, -0.012, 0]), [0, 0.034, 0], 64)
  }
  turned(t.of("gilt"), [0, top - 0.06, 0.105], [[0, 0.012], [0.02, 0.009], [0.026, 0], [0.02, -0.005]], GILT, { sides: 12, axis: [0, 0, 1], lobes: 6, depth: 0.25 })
  return at
}
// One length of cloth from the crown of the head to the floor, as a hooded cloak or a long veil hangs: close on the skull,
// drawn in at the neck, over the shoulders, then falling in deep folds that no two are alike. It is open at the face by
// `face`, at the throat by `neck` and at the hem by `part`, each an angle either side of the front.
type Shroud = { kind?: Kind; seed: number; face?: number; neck?: number; part?: number; low?: number; wide?: number; deep?: number; train?: number; peak?: number; slack?: number }
function shroud(t: Tailor, o: P3, { kind = "outer", seed, face = 1.04, neck = 0.32, part = 0.5, low = 0.015, wide = 0.47, deep = 0.06, train = 0.14, peak = 0.05, slack = 1 }: Shroud) {
  const k = o[1]
  const waist = k - 0.3
  const cut: Round[] = [
    [low, wide, wide * 0.93, -0.01], [lerp(low, waist, 0.3), wide * 0.83, wide * 0.76, -0.01], [lerp(low, waist, 0.68), wide * 0.68, wide * 0.55, -0.005],
    [waist, 0.274, 0.19, 0.004], [k - 0.225, 0.24, 0.166, 0.002], [k - 0.172, 0.2, 0.156, -0.004], [k - 0.118, 0.164, 0.154, -0.006], [k - 0.03, 0.136, 0.153, 0], [k + 0.05, 0.127, 0.15, 0.004], [k + 0.105, 0.11, 0.132, 0.004], [k + 0.15, 0.08, 0.098, 0.002], [k + 0.182, 0.045, 0.056, 0], [k + 0.198, 0.003, 0.003, -0.004],
  ]
  const top = cut[cut.length - 1][0]
  const brow = k + 0.114
  const high = (v: number) => (v < 0.44 ? lerp(low, waist, v / 0.44) : lerp(waist, top, 1 - (1 - (v - 0.44) / 0.56) ** 1.55))
  const gap = (h: number) => (h > brow ? 0 : h > k - 0.03 ? face * Math.sqrt(Math.max(0, 1 - ((h - k + 0.03) / 0.146) ** 2)) : h > k - 0.18 ? lerp(neck, face, step(k - 0.18, k - 0.05, h)) : lerp(part, neck, step(low, k - 0.2, h)))
  const ridge = (x: number) => Math.abs(Math.sin(x)) ** 0.85 * 2 - 1
  const hang = (a: number, h: number) => {
    // The folds start behind the crown and run to the floor, so the hood is cloth hung on a head and never a cap.
    const f = Math.min(1, Math.max(0, (k + 0.07 - h) / (k + 0.07 - low)))
    const swing = 0.3 * Math.sin(h * 2.1 + seed) + 0.12 * Math.sin(h * 5.3 + a * 2)
    return (0.64 * ridge(a * 4.5 + seed + swing) * (0.5 + lumps(a * 1.7, seed)) + 0.3 * ridge(a * 8.1 + seed * 2.3 + swing * 1.6) * f) * (0.2 + 0.8 * f ** 0.7) * step(0, 0.08, f) * lerp(step(face, face + 0.5, Math.min(a, TAU - a)), 1, step(k - 0.1, k - 0.3, h))
  }
  // The slack behind the neck lies in loops, one under another.
  const loop = (a: number, h: number) => Math.sin((h - waist) * 66 + 2.4 * (1 + Math.cos(a)) + seed) * gauss(h, k - 0.2, 0.08) * (0.3 + 0.7 * Math.max(0, -Math.cos(a)))
  const at = (u: number, v: number): P3 => {
    const h = high(v)
    const g = gap(h)
    // Counted from the front, round by the left, so the outside faces out.
    const a = lerp(TAU - g, g, u)
    const [, w, d, f = 0] = between(cut, h)
    const q = hang(a, h) * deep + (0.017 * loop(a, h) + 0.005 * Math.sin(a * 9 + seed) * gauss(h, k, 0.1)) * slack
    const back = train * Math.max(0, -Math.cos(a)) ** 2 * Math.max(0, 1 - (h - low) / 0.6) ** 2
    const lip = 0.02 * Math.exp(-Math.min(u, 1 - u) * 24) * step(k - 0.17, k - 0.05, h) * step(top, brow - 0.03, h)
    return [o[0] + Math.sin(a) * (w + q), h, o[2] - 0.02 + Math.cos(a) * (d + q) + f - back - peak * step(k + 0.04, k + 0.19, h) + lip]
  }
  const [nu, nv] = t.fine ? [104, 38] : t.bare ? [20, 11] : [30, 15]
  t.of(kind, "soft").sheet(nu, nv, at, (u, v) => { const h = high(v); return [lerp(0, TAU, u) * 0.3, h] }, (u, v) => {
    const h = high(v)
    const g = gap(h)
    const a = lerp(TAU - g, g, u)
    const lit = Math.min(1.15, Math.max(0.2, 0.74 + 0.5 * hang(a, h) + 0.24 * loop(a, h) * slack))
    return mul([1, 1, 1], lit * (1 - 0.3 * gauss(h, k - 0.165, 0.03)) * (0.6 + 0.4 * step(0, 0.35, h)))
  })
  // A worked border down both edges, round the face, and along the hem.
  const last = (() => { let v = 0.44; while (v < 1 && high(v) < brow - 0.004) v += 0.004; return v })()
  const gold = t.of("gilt", "soft")
  const rows = t.fine ? 40 : 14
  for (const i of [0, 1]) {
    const edge = (q: number, v: number) => { const p = at(i ? 1 - q : q, v * last); const d = unit([p[0], 0, p[2] + 0.05]); return add(p, d, 0.004) }
    gold.sheet(1, rows, (u, v) => edge((i ? 1 - u : u) * 0.026, v), (u, v) => [v * 1.7, u * 0.09], (u, v) => mul(GILT, 0.55 + 0.45 * Math.abs(Math.sin(v * 70 + u * 2))))
    if (t.fine) tube(gold, Array.from({ length: rows + 1 }, (_, j) => edge(0, j / rows)), [0.0065, 0.0045], (f) => mul(GILT, 0.6 + 0.6 * Math.abs(Math.sin(f * 90))), { sides: 4, caps: false })
  }
  const foot = nu
  gold.sheet(foot, 1, (u, v) => { const p = at(u, v * 0.026); return add(p, unit([p[0], 0.1, p[2]]), 0.004) }, (u, v) => [u * 3, v * 0.09], (u) => mul(GILT, 0.6 + 0.35 * Math.sin(u * 160)))
  turned(t.of("gilt"), [0, k - 0.2, o[2] + 0.145], [[0, 0.012], [0.02, 0.009], [0.026, 0], [0.02, -0.005]], GILT, { sides: t.fine ? 12 : 6, axis: [0, 0.3, 1], lobes: 6, depth: 0.25 })
  return cut
}
// A deep collar of black feathers, laid in rows, each over the gap between two below it.
function plumage(t: Tailor, cut: Round[], k: number, o: P3) {
  const s = t.of("own")
  const [rows, n] = t.fine ? [7, 30] : [2, 12]
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    const a = 0.42 + ((i + (j % 2) * 0.5) / n) * (TAU - 0.84) + t.r(-0.03, 0.03)
    const h = lerp(k - 0.3, k - 0.17, j / (rows - 1))
    const [, w, d, f = 0] = between(cut, h)
    const out = unit([Math.sin(a), 0, Math.cos(a)])
    const p: P3 = [o[0] + Math.sin(a) * (w + 0.008), h, o[2] - 0.02 + Math.cos(a) * (d + 0.008) + f]
    const side = unit(cross(UP, out))
    const long = t.r(0.11, 0.21)
    const wide = (t.fine ? 0.0135 : 0.045) * t.r(0.7, 1.25)
    const curl = t.r(-0.05, 0.05)
    const gleam = t.r(0.5, 1.6)
    // It leaves the shoulder level, then falls, its two vanes folded down from the quill.
    const quill = (v: number) => add(add(add(p, out, long * (0.5 * v - 0.12 * v * v)), UP, 0.022 * Math.sin(v * 2.4) - long * 0.72 * v * v), side, curl * v * v)
    s.sheet(2, t.fine ? 4 : 2, (u, v) => { const x = (u - 0.5) * 2; const b = wide * Math.sin(Math.min(1, 0.3 + v * 0.7) * Math.PI) ** 0.6; return add(add(quill(v), side, x * b), UP, -Math.abs(x) * b * 0.4) }, (u, v) => [u * 0.05, v * 0.1], (u, v) => mul([0.03, 0.028, 0.036], gleam * (0.35 + 0.9 * v) * (Math.abs(u - 0.5) < 0.1 ? 1.9 : 0.8)))
  }
}
const HEAD_L: P3 = [0, 1.635, 0.02]
const HEAD_M: P3 = [0, 1.675, 0.02]
const MAKE: Record<Body, (t: Tailor) => void> = {
  // Seen from behind as often as in front: a great hooded cloak to the floor.
  cloak(t) {
    lord(t, 2.1, { slim: 0.84, skirt: 0.03 })
    shroud(t, HEAD_M, { seed: 1.2, wide: 0.5, deep: 0.066, part: 0.42 })
    skull(t, HEAD_M, NOIR)
    mask(t, HEAD_M, { crown: 5, nose: 0.02, spread: 0.5 })
    arm(t, 1, [0.27, 1.14, 0.06], [0.1, 1.09, 0.25], [0.0, 1.07, 0.29], PLAIN, NOIR, 1.52)
    arm(t, -1, [-0.27, 1.14, 0.06], [-0.1, 1.07, 0.26], [-0.0, 1.05, 0.31], PLAIN, NOIR, 1.52)
  },
  // The same cut narrower, for a woman, one hand out with a cup.
  cowl(t) {
    lady(t, 4.4, { train: 0, neck: "high", slim: 0.66 })
    shroud(t, HEAD_L, { seed: 3.7, part: 0.78, neck: 0.36, wide: 0.45, train: 0.3, peak: 0.07 })
    skull(t, HEAD_L, NOIR)
    mask(t, HEAD_L, { crown: 5, nose: 0.016, spread: 0.5 })
    arm(t, 1, [0.25, 1.13, 0.1], [0.17, 1.2, 0.32], [0.12, 1.24, 0.38], PLAIN, NOIR, 1.43, [0, 0.4, -1], 0.8)
    cup(t, [0.135, 1.27, 0.385])
    arm(t, -1, [-0.23, 1.1, 0.05], [-0.09, 1.03, 0.2], [-0.02, 1.0, 0.25], PLAIN, NOIR, 1.43)
  },
  gown(t) {
    lady(t, 0.7, { train: 0.24 })
    skull(t, HEAD_L, [0.02, 0.012, 0.008])
    hair(t, HEAD_L, [0.06, 0.03, 0.017])
    mask(t, HEAD_L, { crown: 7, nose: 0.015 })
    arm(t, 1, [0.24, 1.14, 0.02], [0.12, 1.05, 0.2], [0.03, 1.04, 0.23], { kind: "silk", bell: 0.035, puff: 0.05 }, PALE, 1.43)
    arm(t, -1, [-0.26, 1.16, 0.06], [-0.2, 1.3, 0.27], [-0.17, 1.38, 0.31], { kind: "silk", bell: 0.035, puff: 0.05 }, PALE, 1.43, [0, 0.2, -1])
    fan(t, [-0.165, 1.4, 0.31], [0.1, 0, 1], unit([0.2, 1, 0]))
  },
  // A black mask and a high crown, under a veil that is hung on afterwards (`tulle`).
  veil(t) {
    lady(t, 3.3, { train: 0.2, slim: 0.92 })
    skull(t, HEAD_L, NOIR)
    hair(t, HEAD_L, [0.03, 0.018, 0.013], { seed: 2 })
    mask(t, HEAD_L, { crown: 9, nose: 0.017 })
    arm(t, 1, [0.25, 1.14, 0.04], [0.09, 1.07, 0.22], [0.01, 1.05, 0.24], { kind: "silk", bell: 0.05, puff: 0.02 }, NOIR, 1.43)
    arm(t, -1, [-0.25, 1.14, 0.04], [-0.09, 1.05, 0.23], [-0.01, 1.03, 0.25], { kind: "silk", bell: 0.05, puff: 0.02 }, NOIR, 1.43)
  },
  // A standing collar of wired lace behind the head.
  ruff(t) {
    lady(t, 6.1, { train: 0.2 })
    skull(t, HEAD_L, [0.05, 0.018, 0.008])
    hair(t, HEAD_L, [0.17, 0.055, 0.02], { seed: 4 })
    mask(t, HEAD_L, { crown: 3, nose: 0.015 })
    const at = (u: number, v: number): P3 => { const a = Math.PI + (u - 0.5) * 3.5; const q = 0.095 + v * 0.17; return [Math.sin(a) * q * 1.05, 1.43 + v * 0.22 * (0.45 + 0.55 * Math.max(0, -Math.cos(a))), Math.cos(a) * q * 0.72 - 0.01] }
    const s = t.of("own")
    s.sheet(t.fine ? 46 : 18, t.fine ? 6 : 3, at, (u, v) => [u, v * 0.2], (u, v) => mul([0.85, 0.72, 0.52], 0.5 + 0.5 * Math.abs(Math.sin(u * 40)) * (0.6 + 0.4 * Math.abs(Math.sin(v * 9)))))
    s.sheet(t.fine ? 46 : 18, 2, (u, v) => at(1 - u, v), (u, v) => [u, v * 0.2], (u) => mul([0.7, 0.58, 0.42], 0.4 + 0.5 * Math.abs(Math.sin(u * 40))))
    tube(t.of("gilt"), Array.from({ length: t.fine ? 60 : 20 }, (_, i) => add(at(i / (t.fine ? 59 : 19), 1), UP, 0.012 * Math.abs(Math.sin(i * 1.05)))), 0.005, GILT, { sides: 4, caps: false })
    arm(t, 1, [0.25, 1.13, 0.08], [0.18, 1.18, 0.3], [0.15, 1.21, 0.37], { kind: "heavy", bell: 0.03, puff: 0.065 }, PALE, 1.43, [0, 0.4, -1], 0.8)
    cup(t, [0.16, 1.24, 0.38])
    arm(t, -1, [-0.25, 1.12, -0.02], [-0.21, 0.93, 0.13], [-0.19, 0.86, 0.17], { kind: "heavy", bell: 0.03, puff: 0.065 }, PALE, 1.43)
  },
  robe(t) {
    lord(t, 1.1, { skirt: 0.036 })
    skull(t, HEAD_M, [0.09, 0.075, 0.06])
    hair(t, HEAD_M, [0.24, 0.2, 0.16], { down: 0.24, seed: 3 })
    mask(t, HEAD_M, { crown: 0, nose: 0.022 })
    hat(t, HEAD_M, 0.4)
    arm(t, 1, [0.28, 1.17, 0.05], [0.14, 1.16, 0.27], [0.03, 1.17, 0.31], HANGING, NOIR, 1.52)
    arm(t, -1, [-0.28, 1.17, 0.05], [-0.14, 1.13, 0.27], [-0.03, 1.13, 0.32], HANGING, NOIR, 1.52)
  },
  // A short cape off the shoulders and one arm behind the back.
  cape(t) {
    lord(t, 5.6)
    mantle(t, LORD, 0.4, { gap: 1.25, spread: 0.4, hem: 0.42, fold: 0.06, train: 0, yoke: 0 })
    skull(t, HEAD_M, [0.015, 0.01, 0.008])
    hair(t, HEAD_M, [0.045, 0.027, 0.018], { down: 0.2, seed: 5 })
    mask(t, HEAD_M, { crown: 5, nose: 0.02 })
    arm(t, 1, [0.29, 1.16, 0.08], [0.2, 1.24, 0.31], [0.16, 1.27, 0.38], { kind: "heavy", bell: 0.012, puff: 0.025 }, NOIR, 1.52, [0, 0.4, -1], 0.8)
    cup(t, [0.17, 1.31, 0.385])
    arm(t, -1, [-0.3, 1.15, 0.0], [-0.23, 0.98, 0.14], [-0.19, 0.93, 0.19], { kind: "heavy", bell: 0.012, puff: 0.025 }, NOIR, 1.52)
  },
  // A long-beaked mask under a wide black hat.
  beak(t) {
    lord(t, 3.9, { skirt: 0.03, slim: 0.84 })
    mantle(t, LORD, 7.7, { gap: 0.6, spread: 0.45, yoke: 0.3 })
    skull(t, HEAD_M, NOIR)
    hair(t, HEAD_M, [0.05, 0.04, 0.035], { down: 0.26, seed: 7 })
    const s = t.of("beak", true)
    mask(t, HEAD_M, { crown: 0, nose: 0.004 })
    const o = add(HEAD_M, [0, -0.012, 0.085])
    tube(s, curve([o, add(o, [0, -0.012, 0.09]), add(o, [0, -0.05, 0.17]), add(o, [0, -0.1, 0.215])], t.fine ? 14 : 6), (f) => [0.036 * (1 - f) ** 0.8 + 0.004, 0.042 * (1 - f) ** 0.8 + 0.004], (f) => mul([1, 1, 1], 0.7 + 0.3 * Math.sin(f * 24)), { sides: t.fine ? 12 : 6 })
    for (const f of [0.15, 0.4]) tube(t.of("gilt", true), Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * TAU; const q = 0.04 * (1 - f) ** 0.8 + 0.006; return add(o, [Math.cos(a) * q, -0.03 * f + Math.sin(a) * q * 1.1, 0.19 * f]) }), 0.0035, GILT, { sides: 4, caps: false })
    hat(t, HEAD_M, 1)
    arm(t, 1, [0.27, 1.13, 0.06], [0.09, 1.1, 0.26], [0.0, 1.08, 0.3], PLAIN, NOIR, 1.52)
    arm(t, -1, [-0.27, 1.13, 0.06], [-0.09, 1.08, 0.27], [-0.0, 1.06, 0.32], PLAIN, NOIR, 1.52)
  },
  horned(t) {
    lord(t, 8.3, { slim: 0.84, skirt: 0.03 })
    plumage(t, shroud(t, HEAD_M, { seed: 6.1, part: 0.6, wide: 0.48, face: 1.12, slack: 0.7 }), HEAD_M[1], HEAD_M)
    skull(t, HEAD_M, NOIR)
    mask(t, HEAD_M, { crown: 3, nose: 0.024, spread: 0.5 })
    for (const x of [-1, 1]) {
      const p = add(HEAD_M, [x * 0.055, 0.12, 0.03])
      tube(t.of("own", true), curve([p, add(p, [x * 0.07, 0.07, -0.02]), add(p, [x * 0.13, 0.17, -0.07]), add(p, [x * 0.1, 0.29, -0.06]), add(p, [x * 0.05, 0.37, 0.0])], t.fine ? 20 : 8), (f) => 0.024 * (1 - f * 0.88) * (1 + 0.09 * Math.sin(f * 75)), (f) => mul([0.045, 0.03, 0.024], 0.8 + 0.6 * Math.sin(f * 75)), { sides: t.fine ? 9 : 5 })
      for (const f of [0.03, 0.42]) turned(t.of("gilt", true), add(p, [x * (0.01 + f * 0.27), 0.005 + f * 0.37, -f * 0.14]), [[0.026, -0.007], [0.03, 0], [0.026, 0.007]], GILT, { sides: 10, axis: unit([x * 0.5, 0.8, -0.2]) })
    }
    arm(t, 1, [0.28, 1.15, 0.04], [0.15, 1.17, 0.26], [0.05, 1.19, 0.3], { ...HANGING, under: true }, RUBY, 1.52)
    arm(t, -1, [-0.28, 1.15, 0.04], [-0.15, 1.14, 0.26], [-0.05, 1.15, 0.3], { ...HANGING, under: true }, RUBY, 1.52)
  },
  // Tall plumes over a gilt crown.
  plume(t) {
    lady(t, 9.4, { train: 0, slim: 0.68 })
    skull(t, HEAD_L, [0.08, 0.05, 0.03])
    hair(t, HEAD_L, [0.2, 0.12, 0.06], { down: 0.34, seed: 2 })
    mask(t, HEAD_L, { crown: 9, nose: 0.015 })
    for (let i = 0; i < 7; i++) { const f = i / 3 - 1; feather(t, add(HEAD_L, [f * 0.07, 0.11, 0.02 - Math.abs(f) * 0.03]), unit([f * 0.62, 1, -0.25 + Math.abs(f) * -0.2]), 0.42 - Math.abs(f) * 0.1, 0.036, 0.12, i % 2 ? [0.5, 0.03, 0.035] : [0.035, 0.028, 0.03]) }
    mantle(t, LADY, 4.9, { gap: 1.05, spread: 0.46, hem: 0.02, fold: 0.066, train: 0.5, yoke: 0 })
    arm(t, 1, [0.25, 1.13, 0.04], [0.09, 1.07, 0.22], [0.01, 1.05, 0.24], { kind: "silk", bell: 0.03, puff: 0.055 }, RUBY, 1.43)
    arm(t, -1, [-0.25, 1.13, 0.04], [-0.09, 1.05, 0.23], [-0.01, 1.03, 0.25], { kind: "silk", bell: 0.03, puff: 0.055 }, RUBY, 1.43)
  },
}
// A veil of tulle from the crown of the head to the back of the knee, open over the face. One cut fits everybody who wears one.
function tulle() {
  const [nu, nv, k] = [34, 20, HEAD_L[1]]
  const low = 0.42
  const cut: Round[] = [[low, 0.4, 0.4, -0.1], [0.9, 0.34, 0.31, -0.07], [1.2, 0.285, 0.24, -0.05], [1.36, 0.25, 0.21, -0.045], [1.47, 0.196, 0.196, -0.05], [k - 0.06, 0.16, 0.19, -0.052], [k + 0.05, 0.142, 0.178, -0.046], [k + 0.12, 0.118, 0.148, -0.036], [k + 0.165, 0.078, 0.098, -0.026], [k + 0.19, 0.004, 0.005, -0.02]]
  const top = cut[cut.length - 1][0]
  const brow = k + 0.1
  const gap = (h: number) => (h > brow ? 0 : h > k - 0.06 ? 1.42 * Math.sqrt(Math.max(0, 1 - ((h - k + 0.06) / 0.162) ** 2)) : lerp(1.75, 1.42, step(1.1, k - 0.06, h)))
  const high = (v: number) => (v < 0.4 ? lerp(low, 1.3, v / 0.4) : lerp(1.3, top, 1 - (1 - (v - 0.4) / 0.6) ** 1.5))
  const at = (u: number, v: number): P3 => {
    const h = high(v)
    const g = gap(h)
    const a = lerp(TAU - g, g, u)
    const [, w, d, f = 0] = between(cut, h)
    const loose = Math.min(1, (top - h) / 1.1) ** 0.8
    const q = 0.034 * loose * (Math.sin(a * 13 + 1.1 * Math.sin(h * 3)) * 0.7 + Math.sin(a * 7 + 2) * 0.5)
    return [Math.sin(a) * (w + q), h - 0.05 * Math.cos(a * 2) * step(0.8, low, h), Math.cos(a) * (d + q) + f - 0.12 * Math.max(0, -Math.cos(a)) * step(1.1, low, h)]
  }
  const g = new THREE.BufferGeometry()
  const [pos, uv, part, index]: [number[], number[], number[], number[]] = [[], [], [], []]
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = at(i / nu, j / nv); pos.push(...p); uv.push(i / nu, j / nv); part.push(step(1.3, 1.52, p[1]), 0) }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = j * (nu + 1) + i; index.push(o, o + 1, o + nu + 2, o, o + nu + 2, o + nu + 1) }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute("part", new THREE.Float32BufferAttribute(part, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
// A soft black hat, its brim turned up on one side (`cocked` 0 to 1 is how wide), with a plume laid round it.
function hat(t: Tailor, o: P3, cocked: number) {
  const s = t.of("own", true)
  const felt: P3 = [0.022, 0.018, 0.02]
  const [nu, wide] = [t.fine ? 36 : t.bare ? 9 : 14, 0.17 + cocked * 0.06]
  const h = o[1] + 0.078
  const brim = (a: number, q: number): P3 => [o[0] + Math.sin(a) * q, h + 0.055 * Math.max(0, Math.sin(a - 0.6)) ** 2 * ((q - 0.09) / 0.1) + 0.012 * Math.sin(a * 3) * ((q - 0.09) / 0.1), o[2] - 0.01 + Math.cos(a) * q * 1.04]
  for (const flip of [false, true]) s.sheet(nu, 3, (u, v) => { const a = (flip ? u : 1 - u) * TAU; return add(brim(a, lerp(wide, 0.088, v)), UP, flip ? -0.004 : 0.002) }, (u, v) => [u, v * 0.1], (_, v) => mul(felt, flip ? 0.35 : 0.7 + 0.5 * v))
  turned(s, [o[0], h - 0.004, o[2] - 0.012], [[0.09, 0], [0.098, 0.03], [0.108, 0.07], [0.094, 0.1], [0.05, 0.112], [0, 0.108]], (f, a) => mul(felt, 0.8 + 0.3 * Math.sin(a * 6 + f * 6)), { sides: t.fine ? 22 : 9 })
  tube(t.of("gilt", true), Array.from({ length: t.fine ? 37 : 13 }, (_, i) => add(brim((i / (t.fine ? 36 : 12)) * TAU, wide), UP, 0.001)), 0.004, GILT, { sides: 4, caps: false })
  if (!t.bare) tube(t.of("gilt", true), Array.from({ length: 19 }, (_, i): P3 => { const a = (i / 18) * TAU; return [o[0] + Math.sin(a) * 0.097, h + 0.014, o[2] - 0.012 + Math.cos(a) * 0.097] }), [0.011, 0.004], GILT, { sides: 5, caps: false, across: UP })
  for (let i = 0; i < 3; i++) feather(t, [o[0] - 0.085, h + 0.03, o[2] + 0.05 - i * 0.03], unit([-0.35 - i * 0.12, 0.55 - i * 0.14, -0.8]), 0.32 + i * 0.03, 0.036, 0.14, i === 1 ? [0.55, 0.42, 0.28] : [0.03, 0.024, 0.026])
}

// ── Dyeing and moving ────────────────────────────────────────────────────────
// How everyone moves: a guest leans and breathes, and the head turns to whoever is speaking, and nods.
const SWAYED = `uniform float uClock;
vec3 swayed(vec3 p, vec4 way, float head, bool dir) {
  float t = uClock * way.y + way.x;
  float look = head * (.24 * sin(t * .41) + .16 * sin(t * .93 + 1.)) * way.z;
  float nod = head * .05 * sin(t * .77 + 2.);
  float neck = dir ? 0. : 1.5;
  float c = cos(look), s = sin(look);
  vec3 q = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
  float cn = cos(nod), sn = sin(nod);
  q.yz = vec2(cn * (q.y - neck) - sn * q.z + neck, sn * (q.y - neck) + cn * q.z);
  if (dir) return q;
  float up = clamp(p.y / 1.5, 0., 1.);
  q.x += up * up * .022 * sin(t * .53) * way.z;
  q.z += up * up * .016 * sin(t * .71 + 1.3) * way.z;
  // Hems stir as they shift their feet.
  q.xz += normalize(p.xz + vec2(.001)) * (1. - up) * (1. - up) * .008 * sin(t * 1.3 + atan(p.x, p.z) * 5.);
  return q;
}`
// Nobody the story needs to see past is there: they thin out grain by grain.
const THINNED = "if (vAway > 0. && fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) < vAway) discard;"
function silk(stage: Stage, map: THREE.Texture, normal: THREE.Texture, clock: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ map, normalMap: normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.62, metalness: 0, vertexColors: true, side: THREE.DoubleSide })
  return stageMaterial(m, stage.shared, "bk-guest", (s) => {
    s.uniforms.uClock = clock
    s.vertexShader = `${SWAYED}
attribute vec4 kind; attribute vec2 part; attribute vec4 dyeA; attribute vec4 dyeB; attribute vec4 dyeM; attribute vec4 way;
varying vec4 vKind; varying vec4 vDyeA; varying vec4 vDyeB; varying vec4 vDyeM; varying float vGilt; varying float vAway; varying vec3 vRest; varying vec2 vFace;
${s.vertexShader
  .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n objectNormal = swayed(objectNormal, way, part.x, true);")
  .replace("#include <begin_vertex>", "vec3 transformed = swayed(position, way, part.x, false);\n vFace = uv / vec2(.2, .22); vKind = kind; vDyeA = dyeA; vDyeB = dyeB; vDyeM = dyeM; vGilt = part.y; vAway = way.w; vRest = position;")}`
    s.fragmentShader = `varying vec4 vKind; varying vec4 vDyeA; varying vec4 vDyeB; varying vec4 vDyeM; varying float vGilt; varying float vAway; varying vec3 vRest; varying vec2 vFace;
float gThread, cloth01, hairy, gFace;
${s.fragmentShader
  .replace("#include <map_fragment>", `
 ${THINNED}
 float weave = texture2D(map, vMapUv).r;
 float figure = smoothstep(.42, .62, weave);
 float cloth = vKind.x + vKind.y;
 hairy = step(.5, -vKind.w);
 vec3 dyed = mix(vec3(1.), vDyeA.rgb * vKind.x + vDyeB.rgb * vKind.y + vDyeM.rgb * vKind.z, min(1., cloth + vKind.z));
 // Where a cloth is worked. A border is sewn on: it stops at a woven band, and never fades out.
 float fine = fwidth(vRest.y) + .0015;
 float worked = clamp(vKind.w, 0., 1.);
 float band = 0.;
 if (vKind.w > 1.1) {
  bool cloak = vKind.w > 1.6;
  float hem = cloak ? .27 : .2;
  float under = 1. - smoothstep(hem - fine, hem + fine, vRest.y);
  band = smoothstep(.011 + fine, .011, abs(vRest.y - hem - .008)) + .8 * smoothstep(.004 + fine, .004, abs(vRest.y - hem - .034));
  float rich = step(.42, vDyeA.a);
  float yoke = cloak ? rich * smoothstep(1.3 - fine, 1.3 + fine, vRest.y) * (1. - step(1.475, vRest.y)) : 0.;
  if (cloak) band += rich * smoothstep(.009 + fine, .009, abs(vRest.y - 1.296));
  worked = max(cloak ? 0. : mix(.1, .5, rich), max(under * .85, yoke * .8));
 }
 float thread = (vDyeA.a * vKind.x + vDyeB.a * vKind.y) * worked * figure;
 dyed *= mix(1., mix(.72, 1.18, figure), cloth * worked);
 // Crushed as it hangs: long soft streaks down every fall of cloth. Its pile is dark face on and pale where it turns away.
 float streak = texture2D(map, vMapUv * vec2(.04, .3)).r;
 float turnedAway = 1. - saturate(abs(dot(normalize(vNormal), normalize(vViewPosition))));
 dyed *= mix(1., mix(.95, 1.04, smoothstep(.3, .7, streak)) * mix(.62, 1.5, turnedAway * turnedAway), cloth);
 // Strands, close together down the length of the hair.
 float strand = texture2D(map, vec2(atan(vRest.x, vRest.z + .03) * 2.6, vRest.y * .22)).r;
 dyed *= mix(1., mix(.45, 1.55, smoothstep(.28, .72, strand)), hairy);
 // The lining, for whoever sees inside. Every skin here is cut with its front inward.
 if (gl_FrontFacing && (vKind.x > .5 || (vKind.y > .5 && vKind.w < .1))) { dyed = vec3(.035, .009, .01); thread = 0.; band = 0.; }
 band = min(1., band) * step(.5, cloth);
 thread = max(thread * .8, band * (.65 + .35 * figure));
 dyed = mix(dyed, vec3(.5, .33, .13), thread);
 gFace = 0.;
 if (vKind.z > .5 && vKind.w > .5) {
  // The face, in metres from the middle of the head.
  float y = mix(-.112, .105, vFace.y);
  float x = abs(sin((vFace.x - .5) * 2.75) * .082 * (y < 0. ? 1. - .34 * pow(y / -.112, 1.8) : 1. - .12 * y * y / .011));
  float px = max(fwidth(x) + fwidth(y), .0004) * .7;
  float slope = (x - .036) * .28;
  float eye = length(vec2((x - .036) / .0235, (y - .016 - slope) / .0095));
  // Gold round the eye, over the brow to the temple, down the brow and along the cheekbone.
  float line = abs(eye - 1.42) * .0095 - .0016;
  line = min(line, abs(y - .042 - .95 * max(0., x - .012) + 5.2 * x * x) - .0021 * smoothstep(.078, .05, x));
  line = min(line, abs(y + .04 - 20. * (x - .05) * (x - .05)) - .0017 * smoothstep(.016, .03, x) * smoothstep(.08, .066, x));
  line = min(line, abs(y + .054 - 26. * (x - .056) * (x - .056)) - .0011 * smoothstep(.034, .044, x) * smoothstep(.08, .068, x));
  line = min(line, max(x - .0014, .048 - y));
  line = min(line, (x * 1.6 + abs(y - .07) - .0105) * .6);
  gFace = 1. - smoothstep(-px, px, line);
  // Through the eyes, somebody.
  float open = 1. - smoothstep(1. - px / .0095, 1. + px / .0095, eye);
  float white = 1. - smoothstep(.62, .8, eye);
  float iris = 1. - smoothstep(.0052, .0066, length(vec2(x - .036, y - .017)));
  vec3 look = mix(vec3(.01, .006, .005), vec3(.23, .19, .155), white);
  look = mix(look, vec3(.018, .01, .007), iris);
  dyed = mix(dyed, vec3(.62, .39, .12), gFace);
  dyed = mix(dyed, look, open);
 }
 gThread = thread; cloth01 = min(1., cloth);
 dyed *= mix(1., mix(.42, 1.35, smoothstep(.36, .6, weave)), vGilt * .85);
 diffuseColor.rgb *= dyed;`)
  .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(mix(mix(.76, .66, vKind.y), .26, vKind.z), .38, max(max(vGilt, gFace), gThread * .8)) - hairy * .2;")
  .replace("#include <metalnessmap_fragment>", "float metalnessFactor = max(max(vGilt * .85, gFace * .8), gThread * .6);")
  // The sheen of silk and velvet, along the edge of every fold.
  .replace("#include <lights_fragment_begin>", `#include <lights_fragment_begin>
 { float rim = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.); reflectedLight.indirectDiffuse += (vKind.x + vKind.y) * rim * (diffuseColor.rgb * .8 + vec3(.012, .009, .006)) * 1.2;
  // The three great windows stand behind the stage: an edge turned to them takes the moon.
  vec3 world = normal * mat3(viewMatrix);
  float back = saturate(dot(world, vec3(0., .42, -.907)));
  float edge = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.2);
  reflectedLight.directSpecular += back * edge * vec3(.18, .225, .3) * (.35 + diffuseColor.rgb * 2.); }`)}`
  })
}
// Tulle: next to nothing face on, thicker in its folds and where it turns away, with a worked edge. Lit through as much as on.
function sheer(stage: Stage, map: THREE.Texture, clock: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.8, metalness: 0, side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true })
  return stageMaterial(m, stage.shared, "bk-tulle", (s) => {
    s.uniforms.uClock = clock
    s.vertexShader = `${SWAYED}
attribute vec2 part; attribute vec4 dyeA; attribute vec4 way; varying vec4 vDyeA; varying float vAway; varying vec3 vRest; varying vec2 vEdge;
${s.vertexShader
  .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n objectNormal = swayed(objectNormal, way, part.x, true);")
  .replace("#include <begin_vertex>", "vec3 transformed = swayed(position, way, part.x, false);\n vDyeA = dyeA; vAway = way.w; vRest = position; vEdge = uv;")}`
    s.fragmentShader = `varying vec4 vDyeA; varying float vAway; varying vec3 vRest; varying vec2 vEdge;
${s.fragmentShader
  .replace("#include <map_fragment>", `
 ${THINNED}
 float away = 1. - saturate(abs(dot(normalize(vNormal), normalize(vViewPosition))));
 float lace = smoothstep(.45, .6, texture2D(map, vec2(vEdge.x * 2.4, vRest.y * .8)).r);
 float hem = max(step(vEdge.y, .014), step(.5 - abs(vEdge.x - .5), .008) * step(vRest.y, 1.72));
 diffuseColor.rgb = mix(vDyeA.rgb, vec3(.6, .4, .16), hem * .75);
 diffuseColor.a = max(mix(.2, .82, smoothstep(.1, .95, away)) + lace * .045, hem * .6) * vDyeA.a;`)
  .replace("#include <lights_fragment_begin>", `#include <lights_fragment_begin>
 // Light behind it comes through.
 reflectedLight.indirectDiffuse += diffuseColor.rgb * mix(vec3(.2, .145, .09), vec3(.2, .26, .38), smoothstep(1.2, 1.9, vRest.y) * .5) * (.6 + away);`)}`
  })
}

export async function gatherGuests(stage: Stage, guests: Guest[], shine: number, flights: (Flight | null)[] = []) {
  const group = new THREE.Group()
  group.name = "blackthorn-guests"
  const loader = new THREE.TextureLoader()
  const [map, normal, room] = await Promise.all([loader.loadAsync(served("/stage/textures/bk-damask.webp")), loader.loadAsync(served("/stage/textures/bk-damask-normal.webp")), shine > 0 ? stage.models.lit() : null])
  map.colorSpace = THREE.SRGBColorSpace
  for (const t of [map, normal]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3.6, 3.6); t.rotation = Math.PI / 2; t.anisotropy = 4 }
  if (stage.scene.userData.disposed) return Object.assign(() => {}, { update: (_: number) => {}, scatter: (_: boolean, __: boolean) => {} })
  const clock = { value: 0 }
  const cloth = silk(stage, map, normal, clock)
  const unbind = room ? stage.models.reflect(cloth as never, room, shine) : null
  // How far off a guest is still drawn whole, through a plain lens, and how many may be at once.
  const [reach, most] = { mobile: [0, 0], balanced: [4.5, 14], high: [7, 24], ultra: [10, 80] }[stage.tier]
  const bodies = [...new Set(guests.map((g) => g.is))]
  type Rack = { mesh: THREE.InstancedMesh; dyeA: THREE.InstancedBufferAttribute; dyeB: THREE.InstancedBufferAttribute; dyeM: THREE.InstancedBufferAttribute; way: THREE.InstancedBufferAttribute }
  // Past this many metres, through the same lens, a guest is drawn at their plainest.
  const plainest = 12.5
  const rack = (is: Body, how: "near" | "far" | "plain", count: number): Rack => {
    const t = new Tailor(createRand(hashSeed(`blackthorn-guest-${is}`)), how === "near", how === "plain")
    MAKE[is](t)
    const g = t.sewn()
    const attr = () => new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4)
    const [dyeA, dyeB, dyeM, way] = [attr(), attr(), attr(), attr()]
    g.setAttribute("dyeA", dyeA); g.setAttribute("dyeB", dyeB); g.setAttribute("dyeM", dyeM); g.setAttribute("way", way)
    const mesh = new THREE.InstancedMesh(g, cloth, count)
    mesh.name = `blackthorn-${is}-${how}`
    // The plain bodies below throw the shadows and stand in the floor.
    mesh.receiveShadow = true
    mesh.userData.noMirror = true
    mesh.frustumCulled = false
    mesh.raycast = () => {}
    mesh.count = 0
    group.add(mesh)
    return { mesh, dyeA, dyeB, dyeM, way }
  }
  const racks = new Map<Body, { near: Rack | null; far: Rack; plain: Rack }>()
  const all: Rack[] = []
  for (const is of bodies) {
    const count = guests.filter((g) => g.is === is).length
    const three = { near: reach ? rack(is, "near", count) : null, far: rack(is, "far", count), plain: rack(is, "plain", count) }
    racks.set(is, three)
    all.push(...(three.near ? [three.near] : []), three.far, three.plain)
    await new Promise((done) => setTimeout(done))
  }
  const net = tulle()
  const veiled = guests.filter((g) => g.tulle).length
  const [dyeV, wayV] = [0, 1].map(() => new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, veiled) * 4), 4))
  net.setAttribute("dyeA", dyeV); net.setAttribute("way", wayV)
  const film = sheer(stage, map, clock)
  const veils = new THREE.InstancedMesh(net, film, Math.max(1, veiled))
  veils.name = "blackthorn-veils"
  veils.userData.noMirror = true
  veils.frustumCulled = false
  veils.raycast = () => {}
  veils.renderOrder = 2
  group.add(veils)
  // One plain body throws every guest's shadow, and is never seen itself.
  const shape = new THREE.LatheGeometry([[0.38, 0], [0.27, 0.6], [0.2, 1.1], [0.21, 1.4], [0.08, 1.5], [0.11, 1.66], [0.05, 1.8], [0, 1.81]].map(([x, h]) => new THREE.Vector2(x, h)), 9)
  const plain = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), guests.length)
  plain.name = "blackthorn-shadows"
  plain.castShadow = true
  plain.userData.noMirror = true
  // Another, in each one's colour, is all a polished floor can hold of them. It is drawn only from under the floor, which is
  // where the mirror looks from. The story's own people stand in the floor the same way.
  const gloss = new THREE.InstancedMesh(shape, new THREE.MeshStandardMaterial({ roughness: 0.8 }), guests.length + stage.cast.length)
  gloss.name = "blackthorn-gloss"
  gloss.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((guests.length + stage.cast.length) * 3).fill(1), 3)
  let [shades, stood] = [0, 0]
  plain.onBeforeShadow = () => void (plain.count = shades)
  plain.onBeforeRender = () => void (plain.count = 0)
  gloss.onBeforeRender = (_r, _s, camera) => void (gloss.count = camera.position.y < 0 ? stood : 0)
  // The dark a skirt or a boot stands in, soft at its edge. One lamp throws true shadows and the rest of the hall has these.
  const pad = new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2)
  const round = new Uint8Array(64 * 64 * 4)
  for (let i = 0; i < 64 * 64; i++) { const q = Math.hypot((i % 64) - 31.5, Math.floor(i / 64) - 31.5) / 32; const k = Math.max(0, 1 - q); round.set([0, 0, 0, Math.round(255 * Math.min(0.72, k * k * 2.1))], i * 4) }
  const soot = new THREE.DataTexture(round, 64, 64)
  soot.magFilter = soot.minFilter = THREE.LinearFilter
  soot.needsUpdate = true
  const feet = new THREE.InstancedMesh(pad, new THREE.MeshBasicMaterial({ map: soot, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), guests.length + stage.cast.length)
  feet.name = "blackthorn-feet"
  feet.userData.noMirror = true
  feet.renderOrder = 1
  let trod = 0
  for (const one of [plain, gloss, feet]) { one.frustumCulled = false; one.raycast = () => {}; group.add(one) }
  for (const c of stage.cast) { const holder = stage.scene.getObjectByName(`holder:${c.id}`); if (holder) holder.userData.noMirror = true }
  const [spot, dress] = [new THREE.Matrix4(), new THREE.Color("#3a2c22")]
  const r = createRand(hashSeed("blackthorn-guests"))
  const colour = (hex: string, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k] }
  const people = guests.map((g, i) => {
    const tall = g.tall ?? r(0.95, 1.05)
    const y = g.y ?? 0
    const yaw = Math.atan2(g.to[0] - g.at[0], g.to[1] - g.at[1])
    const size = new THREE.Vector3(tall * r(0.97, 1.04), tall, tall * r(0.97, 1.04))
    const m = new THREE.Matrix4().compose(new THREE.Vector3(g.at[0], y, g.at[1]), new THREE.Quaternion().setFromAxisAngle(UPWARD, yaw), size)
    return { g, m, yaw, size, at: [g.at[0], g.at[1]] as XZ, run: flights[i] ?? null, ball: new THREE.Sphere(new THREE.Vector3(g.at[0], y + 0.95, g.at[1]), 1.35), below: new THREE.Sphere(new THREE.Vector3(g.at[0], -y - 0.95, g.at[1]), 1.35), away: 0, off: 0, a: [...colour(g.dyes[0]), (g.thread ?? 0.4) * 0.75], b: [...colour(g.dyes[1]), (g.thread ?? 0.4) * 0.42], mask: [...colour(g.mask ?? "#17120f"), 1], net: g.tulle ? [...colour(g.tulle[0]), g.tulle[1]] : null, way: [r(0, 50), r(0.7, 1.3), r(0.7, 1.4)] }
  })
  const [frustum, view, aim, eye] = [new THREE.Frustum(), new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3()]
  let first = 3
  // The crowd breaking: how far it has got, from 0 to 1, and how far it is to get.
  let [broke, breaking] = [0, 0]
  const [here, turn] = [new THREE.Vector3(), new THREE.Quaternion()]
  const rout = () => {
    for (const p of people) {
      if (!p.run) continue
      const [[x, z], { to, late, look }] = [p.g.at, p.run]
      const k = THREE.MathUtils.smoothstep(broke, late, late + 0.62)
      p.at[0] = lerp(x, to[0], k)
      p.at[1] = lerp(z, to[1], k)
      const going = Math.atan2(to[0] - x, to[1] - z)
      const veer = (a: number, b: number, q: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * q
      const yaw = veer(veer(p.yaw, going, THREE.MathUtils.smoothstep(k, 0, 0.12)), look, THREE.MathUtils.smoothstep(k, 0.86, 1))
      const step = k > 0 && k < 1 ? Math.abs(Math.sin(broke * 34 + late * 60)) * 0.035 : 0
      p.m.compose(here.set(p.at[0], step, p.at[1]), turn.setFromAxisAngle(UPWARD, yaw), p.size)
      p.ball.center.set(p.at[0], 0.95, p.at[1])
      p.below.center.set(p.at[0], -0.95, p.at[1])
    }
  }
  const scatter = (past: boolean, animate: boolean) => {
    breaking = past ? 1 : 0
    if (past && animate && stage.motion) return
    broke = breaking
    rout()
  }
  const update = (dt: number) => {
    clock.value += dt
    if (broke !== breaking) { broke = dt ? Math.min(breaking, broke + dt / 3.2) : breaking; rout() }
    const camera = stage.camera
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    camera.getWorldDirection(aim)
    eye.copy(camera.position)
    const cast = stage.cast.filter((c) => stage.isOnStage(c.id))
    for (const one of all) one.mesh.count = 0
    shades = stood = trod = 0
    const lens = (stage.camera as THREE.PerspectiveCamera).fov ?? 50
    const zoom = 0.466 / Math.tan((lens * Math.PI) / 360)
    const whole = reach * zoom
    for (const p of people) p.off = eye.distanceTo(p.ball.center)
    people.sort((a, b) => a.off - b.off)
    let left = most
    const hung: (typeof people)[number][] = []
    for (const p of people) {
      const [x, z] = p.at
      const floor = p.g.y ?? 0
      let want = 0
      if (floor < 1) {
        // Someone the story has put on this very spot takes it.
        if (cast.some((c) => Math.hypot(c.x - x, c.z - z) < 0.72)) want = 1
        // Nobody stands in front of the lens, or between it and somebody of the story who is close by.
        const [px, pz] = [x - eye.x, z - eye.z]
        const ahead = px * aim.x + pz * aim.z
        const flat = Math.hypot(aim.x, aim.z) || 1
        const beside = Math.abs(px * aim.z - pz * aim.x) / flat
        if (eye.y < 3.2 && ahead > -0.5 && ahead < 1.5 && beside < 0.55 + 0.4 * Math.max(0, ahead)) want = 1
        const mine = Math.hypot(px, pz)
        if (!want && eye.y < 3.2) for (const c of cast) {
          const [cx, cz] = [c.x - eye.x, c.z - eye.z]
          const away = Math.hypot(cx, cz)
          if (away > 7.5 || mine > away - 0.2 || cx * aim.x + cz * aim.z < 0) continue
          if (Math.abs(px * cz - pz * cx) / away < 0.62) { want = 1; break }
        }
      }
      p.away = first > 0 || !stage.motion ? want : THREE.MathUtils.clamp(p.away + Math.sign(want - p.away) * dt * 4, 0, 1)
      if (p.away >= 1) continue
      // Out of sight a guest still throws a shadow, and may still stand in the floor.
      plain.setMatrixAt(shades++, p.m)
      if (floor < 1 && frustum.intersectsSphere(p.below)) { gloss.instanceColor!.set(p.a.slice(0, 3), stood * 3); gloss.setMatrixAt(stood++, p.m) }
      const seen = frustum.intersectsSphere(p.ball)
      if (!seen) continue
      const { near, far, plain: least } = racks.get(p.g.is)!
      const to = near && p.off < whole && left-- > 0 ? near : p.off < plainest * zoom ? far : least
      const i = to.mesh.count++
      to.mesh.setMatrixAt(i, p.m)
      to.dyeA.set(p.a, i * 4)
      to.dyeB.set(p.b, i * 4)
      to.dyeM.set(p.mask, i * 4)
      to.way.set([...p.way, p.away], i * 4)
      if (p.net) hung.push(p)
      if (floor < 1) feet.setMatrixAt(trod++, spot.makeScale(1 - p.away, 1, 1 - p.away).setPosition(x, 0.008, z))
    }
    // Sheer cloth is drawn from the back of the hall forward.
    veils.count = hung.length
    for (const [i, p] of hung.reverse().entries()) { veils.setMatrixAt(i, p.m); dyeV.set(p.net!, i * 4); wayV.set([...p.way, p.away], i * 4) }
    veils.instanceMatrix.needsUpdate = dyeV.needsUpdate = wayV.needsUpdate = true
    for (const one of all) { one.mesh.instanceMatrix.needsUpdate = one.dyeA.needsUpdate = one.dyeB.needsUpdate = one.dyeM.needsUpdate = one.way.needsUpdate = true }
    for (const c of cast) { const k = c.height / 1.81; dress.toArray(gloss.instanceColor!.array, stood * 3); gloss.setMatrixAt(stood++, spot.makeScale(Math.min(1, k) * 0.8, k, Math.min(1, k) * 0.8).setPosition(c.x, c.y ?? 0, c.z)); feet.setMatrixAt(trod++, spot.makeScale(0.72, 1, 0.72).setPosition(c.x, (c.y ?? 0) + 0.01, c.z)) }
    feet.count = trod
    plain.instanceMatrix.needsUpdate = feet.instanceMatrix.needsUpdate = gloss.instanceMatrix.needsUpdate = gloss.instanceColor!.needsUpdate = true
    first--
  }
  stage.world.add(group)
  update(0)
  return Object.assign(() => {
    group.removeFromParent()
    unbind?.()
    for (const one of all) { one.mesh.geometry.dispose(); one.mesh.dispose() }
    shape.dispose()
    net.dispose()
    veils.dispose()
    film.dispose()
    pad.dispose()
    soot.dispose()
    for (const one of [plain, gloss, feet]) { ;(one.material as THREE.Material).dispose(); one.dispose() }
    cloth.dispose()
    map.dispose()
    normal.dispose()
  }, { update, scatter })
}

// ── Who has come ─────────────────────────────────────────────────────────────
// Deep dyes that hold by candlelight. The house's own black and gold runs through all of them.
const DYE = { black: "#141012", ink: "#0f1730", navy: "#18285a", ivory: "#b7a585", cream: "#a08a62", gold: "#8a5a17", amber: "#7d4a12", ember: "#7a270b", crimson: "#6a0a0f", wine: "#430814", plum: "#331230", forest: "#10291f", teal: "#0f3540", ash: "#4e4844", slate: "#2b3038" }
type Dye = keyof typeof DYE
const DRESSED: [Dye, Dye, number, string][] = [["black", "wine", 0.9, "#120e0d"], ["ink", "black", 0.9, "#c9b48c"], ["navy", "ink", 0.7, "#14162a"], ["ivory", "crimson", 0.5, "#120e0d"], ["black", "gold", 0.8, "#5a0d12"], ["amber", "black", 0.6, "#a8741e"], ["ember", "black", 0.6, "#120e0d"], ["crimson", "black", 0.8, "#d8ccb4"], ["wine", "crimson", 0.7, "#5a0d12"], ["black", "crimson", 0.9, "#a8741e"], ["plum", "black", 0.7, "#2a1026"], ["forest", "black", 0.7, "#120e0d"], ["black", "ink", 0.8, "#8a5a1c"], ["teal", "ink", 0.6, "#0f2a2c"], ["ivory", "wine", 0.6, "#120e0d"], ["crimson", "wine", 0.7, "#8a8078"], ["black", "ivory", 0.8, "#120e0d"], ["gold", "black", 0.7, "#c9b48c"], ["black", "wine", 0.8, "#3a0a0e"], ["navy", "black", 0.8, "#120e0d"]]
const DARK = [0, 1, 7, 8, 9, 10, 12]
// The veils they wear, and how thick. A pale one is thinner.
const TULLE: [string, number][] = [["#d8c6a4", 0.8], ["#d8c6a4", 0.8], ["#c98a2c", 0.85], ["#b3380e", 0.9], ["#0c090b", 1], ["#6d0a12", 0.95]]
const LADIES: Body[] = ["gown", "veil", "ruff", "veil", "plume", "cowl", "veil", "cowl"]
const LORDS: Body[] = ["cloak", "robe", "cloak", "cape", "beak", "horned"]
// Who is watching the stage, rather than each other.
export type Mood = "ball" | "song" | "speech"
// What nobody may stand on: tables, columns, stands and the ways through.
type Bar = [number, number, number]
export function guestList(mood: Mood, keep: Bar[]): Guest[] {
  const r = createRand(hashSeed(`blackthorn-ball-${mood}`))
  const out: Guest[] = []
  const free = (x: number, z: number, gap = 0.62) => Math.abs(x) < 8.35 && z > -20.1 && z < 7.2 && !keep.some(([a, b, q]) => Math.hypot(a - x, b - z) < q) && !out.some((g) => !g.y && Math.hypot(g.at[0] - x, g.at[1] - z) < gap)
  let last = -1
  const stand = (at: XZ, to: XZ, { lady = r() < 0.5, y, gap, dark }: { lady?: boolean; y?: number; gap?: number; dark?: boolean } = {}) => {
    if (y === undefined && !free(at[0], at[1], gap)) return false
    let k = Math.floor(r(0, DRESSED.length))
    if (k === last) k = (k + 5) % DRESSED.length
    last = k
    const [a, b, thread, mask] = dark ? DRESSED[DARK[k % DARK.length]] : DRESSED[k]
    const is = r.pick(lady ? LADIES : LORDS)
    const net = is === "veil" || (is === "gown" && k % 3) ? (a === "ivory" ? TULLE[0] : a === "black" && k % 2 ? TULLE[4] : TULLE[k % TULLE.length]) : undefined
    out.push({ is, tulle: net, at, to, y, dyes: [DYE[a], DYE[b]], thread, mask, tall: lady ? r(0.94, 1.02) : r(0.98, 1.07) })
    return true
  }
  // The bard sings from the floor, with the hall drawn up all round him. A speech is made from the stage.
  const bard: XZ = [0.4, -12.4]
  const stage: XZ = mood === "song" ? bard : [0.3, -21]
  // Couples turning on the great stars, and strolling between them.
  const couples: XZ[] = mood === "ball" ? [[-0.2, -8], [2.3, -9.6], [-2.5, -10.3], [1.1, -12.2], [3.4, -12.6], [-3.4, -14.4], [0.4, -15.2], [2.8, -16.2], [2.1, -6.9], [-3.3, -7], [-0.9, -6.6], [-3.2, -2.6], [2.9, 0.3], [-3, 0.1], [0.3, -10.3], [-1.6, -16.8], [1.3, -18], [-3.6, -12.2], [-1.9, -3.1], [1.6, -4.7], [-1.5, -5.2]] : []
  for (const [x, z] of couples) { const a = r(0, TAU); const [c, s] = [Math.cos(a) * 0.3, Math.sin(a) * 0.3]; stand([x + c, z + s], [x - c, z - s], { lady: true, gap: 0.5 }); stand([x - c, z - s], [x + c, z + s], { lady: false, gap: 0.5 }) }
  // Rings round the song, most of them in thrall to it.
  if (mood === "song") for (let row = 0; row < 6; row++) {
    const q = 2.15 + row * 0.98
    const n = Math.round((q * TAU) / 0.92)
    for (let i = 0; i < n; i++) {
      const a = ((i + (row % 2) * 0.5) / n) * TAU
      const at: XZ = [bard[0] + Math.sin(a) * q * 1.08 + r(-0.17, 0.17), bard[1] + Math.cos(a) * q + r(-0.17, 0.17)]
      const whisper = r() < 0.16
      if (Math.abs(at[0]) < 5.45) stand(at, whisper ? [at[0] + (r() < 0.5 ? -1 : 1), at[1] + r(-0.1, 0.9)] : [bard[0] + r(-0.5, 0.5), bard[1] + r(-0.5, 0.5)], { gap: 0.74 })
    }
  }
  // An arc before the stage, five deep, all facing it.
  if (mood === "speech") for (let row = 0; row < 5; row++) for (let i = 0; i < 14; i++) {
    const a = lerp(0.16, 0.84, (i + (row % 2) * 0.5) / 13.5) * Math.PI
    const q = 4.6 + row * 1.12
    const at: XZ = [stage[0] + Math.cos(a) * q * 1.12 + r(-0.16, 0.16), stage[1] + Math.sin(a) * q + r(-0.16, 0.16)]
    if (Math.abs(at[0]) < 5.45) { const turned = r(); const side = r() < 0.5 ? -1 : 1; stand(at, turned < 0.4 ? [at[0] + side, at[1] + r(-0.2, 1.1)] : [stage[0] + r(-1.4, 1.4), stage[1]], { gap: 0.72 }) }
  }
  // Knots of three to five, down both sides and under the arches.
  const knots: [number, number, number][] = [[-4.4, 1.6, 4], [4.5, 2.9, 4], [-4.6, -5.6, 5], [5, -3.4, 3], [4.4, -8.2, 5], [-4.6, -8.8, 4], [-4.9, -12, 4], [4.9, -10.4, 4], [5, -14.6, 4], [-5, -16.6, 4], [7.5, 2.4, 4], [7.6, -2.1, 4], [7.7, -5.4, 3], [7.4, -11.8, 5], [-7.4, -9.9, 4], [-7.4, -12.6, 4], [-7.5, -15.2, 3], [7.5, -14.4, 3], [-7.4, 5.9, 3], [7.4, 5.9, 3], [-3.6, 5.4, 3], [3.9, 5.7, 3], [-7.3, -18.6, 3], [2.4, -5.9, 3], [-2.4, -5.8, 3]]
  for (const [x, z, n] of knots) { const turn = r(0, TAU); const q = 0.42 + n * 0.075; for (let i = 0; i < n; i++) { const a = turn + (i / n) * TAU + r(-0.22, 0.22); const at: XZ = [x + Math.cos(a) * q * r(0.92, 1.15), z + Math.sin(a) * q * r(0.92, 1.15)]; const away = mood !== "ball" && r() < 0.55; const door = !away && r() < 0.34; stand(at, away ? [stage[0] + r(-1, 1), stage[1]] : door ? [r(-1.5, 1.5), 7] : [x + r(-0.12, 0.12), z + r(-0.12, 0.12)]) } }
  // Those who have found something to lean near: the tables, the jewels and the columns.
  for (const [x, z, a, b] of [[-6.62, 3.9, -7.5, 3.6], [-6.6, 2.4, -7.5, 2.6], [-6.62, -0.4, -7.5, -0.6], [-6.6, -1.9, -7.5, -1.8], [-6.62, -6.1, -7.5, -6.3], [-6.62, -7.1, -7.5, -7], [5.3, 0.6, 0, -1], [-5.25, 0.5, 0, -1], [5.3, -7.2, 0, -8], [-5.25, -11, 0, -11]] as const) stand([x, z], [a, b])
  // And along the gallery rail, looking down.
  for (const side of [-1, 1]) for (let z = 5; z > -22; z -= r(0.75, 2.1)) { if (COLUMN_AT.some((c) => Math.abs(c - z) < 0.42)) continue; stand([side * 6.22, z], [side * r(-1, 3), z - r(-2, 5)], { y: 8.6 }) }
  for (let x = -5; x < 5.1; x += r(0.7, 1.4)) if (![-5.5, -3.6, -1.35, 1.35, 3.6, 5.5].some((p) => Math.abs(p - x) < 0.36)) stand([x, -24.72], [x * 0.6 + r(-1, 1), -10], { y: 8.6, dark: true })
  return out
}
// Where a crowd goes when it breaks: away from the blade, down the hall and under the arches, each by a way with no column
// or table in it. Some look back.
export interface Flight { to: XZ; late: number; look: number }
export function flight(guests: Guest[], from: XZ, keep: Bar[], solid: Bar[]): (Flight | null)[] {
  const r = createRand(hashSeed("blackthorn-flight"))
  const took: XZ[] = []
  const near = (x: number, z: number, bars: Bar[], k = 1) => bars.some(([a, b, q]) => Math.hypot(a - x, b - z) < q * k)
  return guests.map((g) => {
    if (g.y) return null
    const [x, z] = g.at
    const away = Math.atan2(x - from[0], z - from[1])
    for (let i = 0; i < 160; i++) {
      const a = away + r(-1, 1) * Math.min(Math.PI, 0.5 + i * 0.03)
      const q = r(2.4, 5.6) * (1 - i * 0.004)
      const to: XZ = [x + Math.sin(a) * q, z + Math.cos(a) * q]
      if (Math.abs(to[0]) > 8.3 || to[1] > 7.1 || to[1] < -20 || near(to[0], to[1], keep) || took.some(([c, d]) => Math.hypot(c - to[0], d - to[1]) < 0.6)) continue
      if ([0.2, 0.4, 0.6, 0.8].some((t) => near(lerp(x, to[0], t), lerp(z, to[1], t), solid, 0.72))) continue
      took.push(to)
      const off = Math.atan2(to[0] - x, to[1] - z)
      return { to, late: Math.min(0.36, Math.hypot(x - from[0], z - from[1]) / 60 + r(0, 0.08)), look: r() < 0.45 ? Math.atan2(from[0] - to[0], from[1] - to[1]) + r(-0.4, 0.4) : off + r(-0.6, 0.6) }
    }
    took.push(g.at)
    return null
  })
}
const COLUMN_AT = [6, 2, -2, -6, -10, -14, -18, -22]
