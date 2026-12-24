// A range of mountains drawn from a height field, for a set's far backdrop (`backdrops` in a set or a look). Each column
// of the picture walks out over the land and paints what rises above what it has passed, so ridges stand in front of one
// another, snow lies on ledges and haze gathers in the valleys. Clear above the skyline, and nothing is downloaded.
//
//   node scripts/stage-mountains.mjs oath      public/stage/textures/oath-peaks.webp
import sharp from "sharp"

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const lerp = (a, b, t) => a + (b - a) * t
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]

function noise(seed) {
  let s = seed
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  const p = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]] }
  const perm = new Uint8Array(512)
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255]
  const [gx, gy] = [new Float64Array(256), new Float64Array(256)]
  for (let i = 0; i < 256; i++) { const a = (i / 256) * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a) }
  // Gradient noise, about -0.7 to 0.7.
  return (x, y) => {
    const [xi, yi] = [Math.floor(x), Math.floor(y)]
    const [u, v] = [x - xi, y - yi]
    const [X, Y] = [xi & 255, yi & 255]
    const fu = u * u * u * (u * (u * 6 - 15) + 10)
    const fv = v * v * v * (v * (v * 6 - 15) + 10)
    const g = (i, j, a, b) => { const h = perm[perm[X + i] + Y + j]; return gx[h] * a + gy[h] * b }
    return lerp(lerp(g(0, 0, u, v), g(1, 0, u - 1, v), fu), lerp(g(0, 1, u, v - 1), g(1, 1, u - 1, v - 1), fu), fv)
  }
}

// Each range: where its summits stand (degrees right of the picture's middle, km off, km high, km across), how far the
// light comes round, and its colours by day or night.
const RANGES = {
  // The Old Standing Stones at midnight. The great peak stands down the river to the right of the moon.
  oath: {
    // The picture's middle hangs 34 degrees right of the moon's own side of the sky, and the range lies low under the moon.
    seed: 4177, arc: 120, turn: 34, bottom: -4, top: 36, width: 4096, low: [-60, 18, 0.3],
    peaks: [[33, 9.4, 4.9, 4.6], [20, 10.2, 3.3, 3.6], [45, 10, 3.9, 4.4], [9, 13.5, 0.95, 4], [-3, 15, 0.9, 4], [-18, 15.5, 1.5, 4.4], [-34, 14, 2.2, 4.4], [62, 10, 2, 4], [-52, 12, 1.8, 4], [-70, 11, 1.6, 3.6]],
    sun: [-0.78, 0.5, -0.3], rock: "#1e3149", rockLit: "#5a7692", snow: "#3b5876", snowLit: "#c3d8e8", wood: "#0c1826", woodLit: "#203445", haze: "#2d4a66", air: 8.5, line: 1.5,
  },
}

const [, , which, out, wide] = process.argv
const R = RANGES[which]
if (!R || !out) throw new Error(`Usage: node scripts/stage-mountains.mjs <${Object.keys(RANGES).join("|")}> <file.webp>`)
// A width after the file name draws a quick small one.
if (wide) R.width = +wide
const n = noise(R.seed)
const D = Math.PI / 180
const peaks = R.peaks.map(([a, d, h, w]) => [Math.sin(a * D) * d, -Math.cos(a * D) * d, h, w])
const rise = (x, z) => {
  let e = 0
  for (const [px, pz, h, w] of peaks) { const q = Math.hypot(x - px, z - pz) / w; e = Math.max(e, h * Math.exp(-(q ** 1.25) * 1.15)) + Math.min(e, h * Math.exp(-(q ** 1.25) * 1.15)) * 0.3 }
  // Where the moon hangs the range is kept down (`low`: from, to, how much).
  if (R.low) { const at = Math.atan2(x, -z) / D; e *= lerp(R.low[2], 1, Math.max(ss(R.low[1] - 5, R.low[1] + 9, at), ss(R.low[0], R.low[0] - 10, at))) }
  return e * ss(2.4, 7.2, Math.hypot(x, z) + n(x * 0.6, z * 0.6 + 30) * 1.6)
}
// The land itself is raised and worn: the peaks lift it a little at a time while its own streams cut it down, which leaves
// the long branching spurs and gullies that noise alone never makes (the FastScape scheme, Braun and Willett 2013).
const CELL = 0.03
const [GX, GZ] = [Math.round(34 / CELL), Math.round(23 / CELL)]
const [ox, oz] = [-17, -21]
const land = (() => {
  const M = GX * GZ
  let q = R.seed
  const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647
  const lift = new Float32Array(M), h = new Float32Array(M), to = new Int32Array(M), far = new Float32Array(M), area = new Float32Array(M), order = new Int32Array(M), soft = new Float32Array(M)
  let most = 0
  for (let k = 0; k < M; k++) {
    const [x, z] = [ox + (k % GX) * CELL, oz + Math.floor(k / GX) * CELL]
    lift[k] = rise(x + n(x * 0.5 + 3, z * 0.5) * 1.1, z + n(x * 0.5, z * 0.5 + 9) * 1.1) * (0.55 + 1.3 * (n(x * 0.55 + 40, z * 0.55) + 0.36))
    most = Math.max(most, lift[k])
    // A rumpled plain to begin with, so no two streams run side by side, in rock that is harder here and softer there.
    h[k] = (n(x * 0.9 + 70, z * 0.9) + n(x * 2.1, z * 2.1 + 70) * 0.5 + 0.8) * 0.16 + rnd() * 0.004
    soft[k] = 0.55 * Math.exp((n(x * 1.3 + 20, z * 1.3) + n(x * 4, z * 4 + 20) * 0.6) * 2.2)
  }
  const near = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].map(([i, j]) => [i, j, Math.hypot(i, j) * CELL])
  const steep = R.steep ?? 1.3
  const kids = new Int32Array(M), next = new Int32Array(M)
  for (let step = 0; step < 110; step++) {
    kids.fill(-1)
    for (let k = 0; k < M; k++) {
      const [i, j] = [k % GX, Math.floor(k / GX)]
      to[k] = k
      let best = 0
      if (i > 0 && j > 0 && i < GX - 1 && j < GZ - 1) for (const [a, b, d] of near) { const o = k + a + b * GX; const s = ((h[k] - h[o]) / d) * (0.86 + 0.28 * rnd()); if (s > best) { best = s; to[k] = o; far[k] = d } }
      if (to[k] !== k) { next[k] = kids[to[k]]; kids[to[k]] = k }
    }
    // Downstream first.
    let [top, m] = [0, 0]
    const stack = []
    for (let k = 0; k < M; k++) if (to[k] === k) { stack.push(k); while (stack.length) { const c = stack.pop(); order[m++] = c; for (let d = kids[c]; d >= 0; d = next[d]) stack.push(d) } }
    area.fill(CELL * CELL)
    for (top = m - 1; top >= 0; top--) { const k = order[top]; if (to[k] !== k) area[to[k]] += area[k] }
    for (top = 0; top < m; top++) {
      const k = order[top]
      const up = (lift[k] / most) * (R.lift ?? 0.17)
      if (to[k] === k) { h[k] += up * 0.35; continue }
      const F = ((soft[k] * Math.sqrt(area[k])) / far[k]) * 0.16
      h[k] = Math.min((h[k] + up + F * h[to[k]]) / (1 + F), h[to[k]] + steep * far[k])
    }
  }
  let tall = 0
  for (let k = 0; k < M; k++) tall = Math.max(tall, h[k])
  const want = Math.max(...R.peaks.map((p) => p[2]))
  console.log("raised", tall.toFixed(2), "km, wanted", want)
  for (let k = 0; k < M; k++) h[k] *= want / tall
  return h
})()
const cubic = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
// Height in km, with `oct` layers of finer rock over the worn land.
function high(x, z, oct) {
  const [u, v] = [(x + n(x * 5, z * 5) * 0.05 - ox) / CELL, (z + n(x * 5 + 9, z * 5) * 0.05 - oz) / CELL]
  const [i, j] = [Math.floor(u), Math.floor(v)]
  if (i < 1 || j < 1 || i > GX - 3 || j > GZ - 3) return 0
  const row = (b) => { const k = (j + b) * GX + i; return cubic(land[k - 1], land[k], land[k + 1], land[k + 2], u - i) }
  let h = Math.max(0, cubic(row(-1), row(0), row(1), row(2), v - j))
  if (h < 0.01) return h
  let [amp, f] = [0.13 * Math.min(1, h), 2.6]
  for (let o = 0; o < oct - 2; o++) { h += (0.5 - Math.abs(n(x * f + o * 7.3, z * f - o * 3.1))) * amp; amp *= 0.56; f *= 2.13 }
  return h
}
const K = 1.5
const [W, H] = [Math.round(R.width * K), Math.round(((R.width * (R.top - R.bottom)) / R.arc) * K)]
const px = Buffer.alloc(W * H * 4)
const c = Object.fromEntries(["rock", "rockLit", "snow", "snowLit", "wood", "woodLit", "haze"].map((k) => [k, hex(R[k])]))
const L = (() => { const l = Math.hypot(...R.sun); return R.sun.map((v) => v / l) })()
const rowOf = (el) => ((el - R.bottom) / (R.top - R.bottom)) * H
for (let i = 0; i < W; i++) {
  const a = (((i + 0.5) / W - 0.5) * R.arc + (R.turn ?? 0)) * D
  const [sx, sz] = [Math.sin(a), -Math.cos(a)]
  let seen = 0
  const ground = (d) => {
    const [x, z] = [sx * d, sz * d]
    const h = high(x, z, 7)
    // The lower slopes carry firs, which nick the skyline.
    const firs = 1 - ss(R.line * 0.42, R.line * 0.72, h + n(x * 2.2, z * 2.2) * 0.25)
    const spike = firs > 0.02 ? Math.max(0, n(x * 34, z * 34) * 0.6 + n(x * 71, z * 71) * 0.7) * 0.05 * firs : 0
    return [x, z, h, firs, spike]
  }
  const colour = (d, [x, z, h0, firs, spike]) => {
    const e = d * 0.0022
    const near = high(x, z, 9)
    const nx = -(high(x + e, z, 9) - near) / e, nz = -(high(x, z + e, 9) - near) / e
    const l = 1 / Math.hypot(nx, 1, nz)
    // Broad light from the mountain's own mass, sharpened by its near relief.
    const E = 0.1
    const bx = -(high(x + E, z, 4) - high(x - E, z, 4)) / (2 * E), bz = -(high(x, z + E, 4) - high(x, z - E, 4)) / (2 * E)
    const bl = 1 / Math.hypot(bx, 1, bz)
    const lit = Math.max(0, (nx * L[0] + L[1] + nz * L[2]) * l) * ss(-0.12, 0.4, (bx * L[0] + L[1] + bz * L[2]) * bl)
    // Snow holds on what is not too steep and thins toward the trees.
    // The mountain's mass decides where it lies, in fields and chutes, and the beds of the rock break its edge into ledges.
    const lie = h0 + x * 0.22 + n(x * 1.4, z * 1.4) * 0.3
    const beds = n(lie * 8, x * 1.6 + z * 1.6) * 0.16 + n(lie * 27, x * 5 + z * 5) * 0.07
    const ledge = ss(0.43, 0.53, bl * 0.72 + l * 0.28 + beds + n(x * 7, z * 7) * 0.08)
    const cold = ss(R.line * 0.6, R.line * 1.15, h0 + n(x * 3.4 + 5, z * 3.4) * 0.4)
    const snow = clamp(ledge * cold)
    const grain = 0.82 + 0.36 * (n(x * 48, z * 48) + 0.5)
    let col = mix(mix(c.rock, c.rockLit, clamp(lit * 1.25) * grain), mix(c.snow, c.snowLit, ss(0.05, 0.62, lit)), snow)
    if (firs > 0) col = mix(col, mix(c.wood, c.woodLit, clamp(lit * 0.9 + spike * 9) * (0.5 + 0.6 * grain)), clamp(firs * 1.15))
    // Air: the farther and the lower, the bluer.
    return mix(col, c.haze, clamp(1 - Math.exp(-(Math.max(0, d - 3) / R.air) * (0.5 + 1.7 * Math.exp(-h0 * 1.7)))))
  }
  let last = 2.2
  for (let d = 2.2; d < 24; last = d, d *= 1.004) {
    const far = ground(d)
    const over = rowOf(Math.atan2(far[2] + far[4], d) / D)
    if (over <= seen) continue
    // A steep face fills many rows in one stride, so it is walked again in as many small ones.
    const parts = Math.min(60, Math.max(1, Math.ceil(Math.min(H, over) - seen)))
    for (let q = 1; q <= parts; q++) {
      const at = lerp(last, d, q / parts)
      const here = q === parts ? far : ground(at)
      const to = Math.min(H, Math.floor(rowOf(Math.atan2(here[2] + here[4], at) / D)))
      if (to <= seen) continue
      const col = colour(at, here)
      for (let y = seen; y < to; y++) {
        const k = ((H - 1 - y) * W + i) * 4
        const low = 1 - ss(0, 6, (y / H) * (R.top - R.bottom) + R.bottom)
        const f = mix(col, c.haze, low * 0.7)
        px[k] = f[0]; px[k + 1] = f[1]; px[k + 2] = f[2]; px[k + 3] = 255
      }
      seen = to
    }
  }
}
// Clear pixels keep the colour of the ridge below them, so no edge is ringed with black.
for (let i = 0; i < W; i++) { let last = c.haze; for (let y = H - 1; y >= 0; y--) { const k = (y * W + i) * 4; if (px[k + 3]) last = [px[k], px[k + 1], px[k + 2]]; else [px[k], px[k + 1], px[k + 2]] = last } }
const w = R.width, h = Math.round(H / K)
await sharp(px, { raw: { width: W, height: H, channels: 4 } }).resize(w, h, { kernel: "lanczos3" }).webp({ quality: 86, alphaQuality: 90 }).toFile(out)
console.log(out, w, h)
