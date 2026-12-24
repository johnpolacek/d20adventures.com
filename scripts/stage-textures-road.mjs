// The textures of Opus 5.6's Marquis Road and old forest path (public/stage/textures/road-*): fir boughs laid twig by twig,
// whole trees seen from far off, a stony road bed, fair weather clouds, a fortune teller's things, and the moss, silt and
// mist of the oldest wood.
//
//   node scripts/stage-textures-road.mjs <folder of 2K Poly Haven maps> [only these: fir far bed clouds …]
//
// The folder holds fir_diff.jpg and fir_alpha.png (the twigs of fir_tree_01), _diff and _nor_gl of rocky_trail, and the
// tonemapped table_mountain_2_puresky.jpg (CC0). Run stage-textures-wood.mjs first: the far oaks are cut from its boughs.
import path from "node:path"
import sharp from "sharp"
import { clear, leafCards, OUT } from "./leaf-cards.mjs"

const src = process.argv[2]
if (!src) throw new Error("Name the folder of Poly Haven maps")
const { rnd, cut, lay, save, stick } = leafCards(src, 48271)
const only = process.argv.slice(3)
const want = (name) => !only.length || only.includes(name)
const dice = (q) => (a = 0, b = 1) => { q = (q * 16807) % 2147483647; return a + (q / 2147483647) * (b - a) }
const lerp = (a, b, t) => a + (b - a) * t
const hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h) }
const soft = (x, y) => { const [i, j] = [Math.floor(x), Math.floor(y)]; const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t)); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v) }
const fbm = (x, y, n = 6) => { let [a, s] = [0.5, 0]; for (let k = 0; k < n; k++) { s += a * soft(x, y); x = x * 2.03 + 11; y = y * 2.03 + 7; a *= 0.5 } return s }
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const shuffle = (list) => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]] } return list }

// ── Metal, horn and leaf ─────────────────────────────────────────────────────
// A pale mottled skin with no weave, for things turned, cast or grown.
if (want("tarnish")) {
  const N = 512
  const px = Buffer.alloc(N * N * 3)
  const wrap = (x, y, f, s) => { const [a, b] = [(x / N) * Math.PI * 2, (y / N) * Math.PI * 2]; return fbm(Math.cos(a) * f + s + Math.sin(b) * f * 0.7, Math.sin(a) * f + Math.cos(b) * f * 0.7 + s, 5) }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const g = 178 + 84 * (wrap(x, y, 2.4, 11) - 0.5) + 58 * (wrap(x, y, 9, 40) - 0.5); for (let k = 0; k < 3; k++) px[(y * N + x) * 3 + k] = Math.max(0, Math.min(255, g)) }
  const info = await sharp(px, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 84 }).toFile(`${OUT}/road-tarnish.webp`)
  console.log("road-tarnish", N, N, Math.round(info.size / 1000) + " kB")
}

// ── Bark gone to moss ────────────────────────────────────────────────────────
// Old oak bark with moss over most of it: ragged cushions that hang in threads, gold where they stand up, with the bark
// dark in the gaps between. Made from the game's own oak and turf, so it closes on itself.
if (want("mossbark")) {
  const N = 1024
  const [bark, barkN, turf, turfN] = await Promise.all(["wood-oak", "wood-oak-normal", "oath-turf", "oath-turf-normal"].map((f) => sharp(`${OUT}/${f}.webp`).resize(N, N).removeAlpha().raw().toBuffer()))
  // Noise that repeats after `p` cells.
  const cell = (x, y, p, s) => { const [i, j] = [Math.floor(x), Math.floor(y)]; const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t)); const h = (a, b) => hash((((a % p[0]) + p[0]) % p[0]) + s, (((b % p[1]) + p[1]) % p[1]) + s * 1.7); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v) }
  const tiled = (x, y, a, b, s) => cell((x / N) * a, (y / N) * b, [a, b], s)
  const high = new Float32Array(N * N)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const drip = tiled(x + 26 * (tiled(x, y, 9, 9, 51) - 0.5), y, 58, 11, 3)
    high[y * N + x] = 0.36 * tiled(x, y, 5, 4, 11) + 0.26 * tiled(x, y, 13, 9, 23) + 0.24 * drip + 0.14 * tiled(x, y, 120, 60, 37)
  }
  const at = (f, x, y) => f[((y + N) % N) * N + ((x + N) % N)]
  const [px, nm] = [Buffer.alloc(N * N * 3), Buffer.alloc(N * N * 3)]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 3
    const h = at(high, x, y)
    const m = step(0.4, 0.47, h)
    // Under the lip of each cushion the bark is in shade.
    const lip = step(0.4, 0.5, at(high, x - 2, y - 9)) * (1 - m)
    const l = (turf[i] + turf[i + 1]) / 2 / 110
    const thread = 0.66 + 0.7 * tiled(x, y, 210, 34, 71)
    const top = step(0.44, 0.68, h)
    const moss = [lerp(50, 118, top) * l * thread, lerp(58, 116, top) * l * thread, lerp(24, 46, top) * l * thread]
    const k = 0.62 * (1 - 0.62 * lip)
    for (let c = 0; c < 3; c++) px[i + c] = Math.max(0, Math.min(255, lerp(bark[i + c] * k * [0.98, 1, 0.96][c], moss[c], m)))
    const [gx, gy] = [at(high, x + 2, y) - at(high, x - 2, y), at(high, x, y + 2) - at(high, x, y - 2)]
    const swell = 5.5 * step(0.36, 0.46, h)
    const v = [lerp(barkN[i] / 127.5 - 1, (turfN[i] / 127.5 - 1) * 1.1, m) - gx * swell, lerp(barkN[i + 1] / 127.5 - 1, (turfN[i + 1] / 127.5 - 1) * 1.1, m) + gy * swell, 0.8]
    const q = Math.hypot(...v)
    for (let c = 0; c < 3; c++) nm[i + c] = Math.max(0, Math.min(255, 127.5 + (127.5 * v[c]) / q))
  }
  for (const [name, buf, quality] of [["road-mossbark", px, 84], ["road-mossbark-normal", nm, 88]]) { const info = await sharp(buf, { raw: { width: N, height: N, channels: 3 } }).webp({ quality }).toFile(`${OUT}/${name}.webp`); console.log(name, N, N, Math.round(info.size / 1000) + " kB") }
}

// ── Deep moss ────────────────────────────────────────────────────────────────
// A forest floor gone to moss: cushions of every size pressed together, gold on their crowns and dark where they meet, with
// small pale leaves and a few twigs lying in it.
if (want("mossfloor")) {
  const N = 1024
  const roll = dice(5519)
  const [turf, turfN] = await Promise.all(["oath-turf", "oath-turf-normal"].map((f) => sharp(`${OUT}/${f}.webp`).resize(N, N).removeAlpha().raw().toBuffer()))
  const high = new Float32Array(N * N)
  const top = new Float32Array(N * N)
  for (const [many, q0, q1, up] of [[60, 90, 170, 1], [220, 40, 86, 0.62], [900, 14, 38, 0.3]]) for (let i = 0; i < many; i++) {
    const [cx, cy, q, h, sq] = [roll(0, N), roll(0, N), roll(q0, q1), up * roll(0.6, 1), roll(0.7, 1.3)]
    for (let y = Math.floor(cy - q); y < cy + q; y++) for (let x = Math.floor(cx - q * sq); x < cx + q * sq; x++) {
      const d = Math.hypot((x - cx) / sq, y - cy) / q + 0.18 * (soft(x * 0.05 + i, y * 0.05) - 0.5)
      if (d >= 1) continue
      const k = (((y % N) + N) % N) * N + (((x % N) + N) % N)
      const v = h * Math.sqrt(1 - Math.max(0, d) ** 2) * (q / 170) ** 0.4
      if (v > high[k]) { high[k] = v; top[k] = (1 - d * d) * h }
    }
  }
  const px = Buffer.alloc(N * N * 3)
  const nm = Buffer.alloc(N * N * 3)
  const at = (x, y) => high[((y + N) % N) * N + ((x + N) % N)]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 3
    const l = (turf[i] + turf[i + 1]) / 2 / 108
    const t = Math.min(1, top[i / 3] * 1.15)
    const deep = lerp(0.42, 1, step(0.02, 0.42, high[i / 3]))
    for (const [c, a, b] of [[0, 62, 122], [1, 74, 122], [2, 34, 52]]) px[i + c] = Math.max(0, Math.min(255, lerp(a, b, t) * lerp(1, l, 0.95) * deep))
    const v = [(turfN[i] / 127.5 - 1) * 1.1 - (at(x + 2, y) - at(x - 2, y)) * 5, (turfN[i + 1] / 127.5 - 1) * 1.1 + (at(x, y + 2) - at(x, y - 2)) * 5, 0.8]
    const q = Math.hypot(...v)
    for (let c = 0; c < 3; c++) nm[i + c] = Math.max(0, Math.min(255, 127.5 + (127.5 * v[c]) / q))
  }
  // What lies in it, drawn nine times over so it closes at the edges.
  const bits = []
  for (let i = 0; i < 520; i++) { const [x, y, q, a, l] = [roll(0, N), roll(0, N), roll(4, 10), roll(0, 360), roll(0.6, 1)]; bits.push([x, y, `<path d="M0 ${-q} Q${q * 0.62} 0 0 ${q} Q${-q * 0.62} 0 0 ${-q}Z" transform="rotate(${a})" fill="rgb(${[132, 146, 104].map((c) => Math.round(c * l))})"/>`]) }
  for (let i = 0; i < 90; i++) { const [x, y, q, a] = [roll(0, N), roll(0, N), roll(10, 22), roll(0, 360)]; bits.push([x, y, `<path d="M0 ${-q} Q${q * 0.8} ${-q * 0.2} ${q * 0.2} ${q} Q${-q * 0.7} 0 0 ${-q}Z" transform="rotate(${a})" fill="${["#6d5232", "#7d6338", "#54422c", "#8a7440"][i % 4]}"/>`]) }
  for (let i = 0; i < 46; i++) { const [x, y, q, a, b] = [roll(0, N), roll(0, N), roll(24, 70), roll(0, 360), roll(-14, 14)]; bits.push([x, y, `<path d="M${-q} 0 Q0 ${b} ${q} ${-b * 0.4}" transform="rotate(${a})" fill="none" stroke="#3e3222" stroke-width="${roll(2, 4.4)}" stroke-linecap="round"/>`]) }
  const svg = bits.flatMap(([x, y, s]) => [-N, 0, N].flatMap((dx) => [-N, 0, N].filter((dy) => x + dx > -90 && x + dx < N + 90 && y + dy > -90 && y + dy < N + 90).map((dy) => `<g transform="translate(${x + dx} ${y + dy})">${s}</g>`))).join("")
  const laid = await sharp(px, { raw: { width: N, height: N, channels: 3 } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}">${svg}</svg>`) }]).removeAlpha().raw().toBuffer()
  for (const [name, buf, quality] of [["road-mossfloor", laid, 84], ["road-mossfloor-normal", nm, 88]]) { const info = await sharp(buf, { raw: { width: N, height: N, channels: 3 } }).webp({ quality }).toFile(`${OUT}/${name}.webp`); console.log(name, N, N, Math.round(info.size / 1000) + " kB") }
}

// ── A pelt of moss, and silt ─────────────────────────────────────────────────
// Feather moss as it hangs on an old trunk, laid like thatch: each strand over the one below, dark at its root and gold at
// its tip, in cushions with the shade between them. And the bed of the old trail: damp silt with small pale stones trodden
// into it. Both close on themselves.
const wrapped = (N, list) => list.flatMap(([x, y, q, s]) => [-N, 0, N].flatMap((dx) => [-N, 0, N].filter((dy) => x + dx > -q && x + dx < N + q && y + dy > -q && y + dy < N + q).map((dy) => `<g transform="translate(${(x + dx).toFixed(1)} ${(y + dy).toFixed(1)})">${s}</g>`))).join("")
const cellular = (N) => { const cell = (x, y, a, b, s) => { const [i, j] = [Math.floor(x), Math.floor(y)]; const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t)); const h = (m, n) => hash((((m % a) + a) % a) + s, (((n % b) + b) % b) + s * 1.7); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v) }; return (x, y, a, b, s) => cell((x / N) * a, (y / N) * b, a, b, s) }
// The slope of a picture's own light and of a height under it, as a normal map.
const bumps = (N, px, high, fine, coarse) => {
  const nm = Buffer.alloc(N * N * 3)
  const l = (x, y) => { const i = (((y + N) % N) * N + ((x + N) % N)) * 3; return (px[i] + px[i + 1] + px[i + 2]) / 765 }
  const h = (x, y) => high[((y + N) % N) * N + ((x + N) % N)]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = [-(l(x + 1, y) - l(x - 1, y)) * fine - (h(x + 2, y) - h(x - 2, y)) * coarse, (l(x, y + 1) - l(x, y - 1)) * fine + (h(x, y + 2) - h(x, y - 2)) * coarse, 1]
    const q = Math.hypot(...v)
    for (let c = 0; c < 3; c++) nm[(y * N + x) * 3 + c] = Math.max(0, Math.min(255, 127.5 + (127.5 * v[c]) / q))
  }
  return nm
}
const keep = async (name, N, px, nm) => { for (const [n, buf, quality] of [[name, px, 86], [`${name}-normal`, nm, 88]]) { const info = await sharp(buf, { raw: { width: N, height: N, channels: 3 } }).webp({ quality }).toFile(`${OUT}/${n}.webp`); console.log(n, N, N, Math.round(info.size / 1000) + " kB") } }
if (want("pelt")) {
  const N = 1024
  const roll = dice(80407)
  const at = cellular(N)
  const cushion = (x, y) => 0.6 * at(x + 40 * (at(x, y, 7, 7, 3) - 0.5), y, 9, 6, 11) + 0.4 * at(x, y, 21, 13, 29)
  const strands = []
  for (let y = 0; y < N; y += 15) for (let x = 0; x < N; x += 19) strands.push([x + roll(-9, 9), y + roll(-7, 7)])
  strands.sort((a, b) => b[1] - a[1])
  const list = strands.map(([x, y]) => {
    const k = step(0.3, 0.72, cushion(((x % N) + N) % N, ((y % N) + N) % N))
    const [L, lean, wide] = [roll(34, 74), roll(-0.42, 0.42), roll(5, 10)]
    const l = lerp(0.52, 1, k) * roll(0.62, 1.12)
    const cool = roll() < 0.2
    const rgb = (a, b, t) => `rgb(${a.map((c, i) => Math.max(0, Math.min(255, Math.round(lerp(c, b[i], t) * l)))).join(" ")})`
    const [root, tip] = [[30, 38, 24], cool ? [134, 152, 118] : [160, 146, 64]]
    let s = ""
    // Its leaves in three lengths, each lighter than the last.
    for (const [t0, t1, tone] of [[0, 0.4, 0.3], [0.34, 0.74, 0.62], [0.68, 1, 1]]) {
      let d = `M${(lean * t0 * L).toFixed(1)} ${(t0 * L).toFixed(1)}L${(lean * t1 * L).toFixed(1)} ${(t1 * L).toFixed(1)}`
      for (let t = t0; t < t1; t += 4.6 / L) for (const e of [-1, 1]) { const w = wide * (1 - 0.66 * t) * roll(0.7, 1.2); d += `M${(lean * t * L).toFixed(1)} ${(t * L).toFixed(1)}l${(e * w).toFixed(1)} ${(w * roll(0.5, 1)).toFixed(1)}` }
      s += `<path d="${d}" fill="none" stroke="${rgb(root, tip, tone)}" stroke-width="${roll(1.8, 2.6).toFixed(1)}" stroke-linecap="round"/>`
    }
    return [x, y, 90, s]
  })
  const { data } = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}"><rect width="${N}" height="${N}" fill="#14190f"/>${wrapped(N, list)}</svg>`), { unlimited: true }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const high = Float32Array.from({ length: N * N }, (_, i) => cushion(i % N, Math.floor(i / N)))
  await keep("road-pelt", N, data, bumps(N, await sharp(data, { raw: { width: N, height: N, channels: 3 } }).blur(1.2).raw().toBuffer(), high, 2.6, 7))
}
if (want("silt")) {
  const N = 1024
  const roll = dice(33391)
  const at = cellular(N)
  const px = Buffer.alloc(N * N * 3)
  const high = new Float32Array(N * N)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const g = 0.4 * at(x, y, 6, 6, 5) + 0.3 * at(x, y, 28, 28, 15) + 0.2 * at(x, y, 130, 130, 25) + 0.1 * at(x, y, 400, 400, 35)
    const l = lerp(66, 150, g)
    high[y * N + x] = g
    for (const [c, q] of [[0, 0.93], [1, 1], [2, 0.99]]) px[(y * N + x) * 3 + c] = l * q
  }
  const stones = Array.from({ length: 5200 }, () => {
    const q = roll() < 0.025 ? roll(10, 19) : roll(1.6, 7)
    const [l, e, a] = [roll(0.5, 0.92), roll(0.62, 0.95), roll(0, 180)]
    const hue = roll() < 0.12 ? [156, 152, 138] : [150, 162, 164]
    const tone = (k) => `rgb(${hue.map((c) => Math.round(Math.min(255, c * l * k))).join(" ")})`
    return [roll(0, N), roll(0, N), 40, `<g transform="rotate(${a.toFixed(0)})"><ellipse cx="${(q * 0.14).toFixed(1)}" cy="${(q * 0.2).toFixed(1)}" rx="${(q * 1.12).toFixed(1)}" ry="${(q * e * 1.12).toFixed(1)}" fill="rgb(36 42 40)" fill-opacity=".35"/><ellipse rx="${q.toFixed(1)}" ry="${(q * e).toFixed(1)}" fill="${tone(0.86)}"/><ellipse cx="${(-q * 0.14).toFixed(1)}" cy="${(-q * 0.14).toFixed(1)}" rx="${(q * 0.72).toFixed(1)}" ry="${(q * e * 0.66).toFixed(1)}" fill="${tone(1)}"/></g>`]
  })
  const moss = Array.from({ length: 1500 }, () => { const q = roll(3, 9); return [roll(0, N), roll(0, N), 14, `<circle r="${q.toFixed(1)}" fill="rgb(${[88, 94, 46].map((c) => Math.round(c * roll(0.6, 1.1))).join(" ")})" fill-opacity=".7"/>`] }).filter(([x, y]) => at(x, y, 8, 8, 61) > 0.56)
  const { data } = await sharp(px, { raw: { width: N, height: N, channels: 3 } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}">${wrapped(N, stones)}${wrapped(N, moss)}</svg>`) }]).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  await keep("road-silt", N, data, bumps(N, await sharp(data, { raw: { width: N, height: N, channels: 3 } }).blur(1.4).raw().toBuffer(), high, 4, 3))
}

// ── Shag ─────────────────────────────────────────────────────────────────────
// Long moss as it grows on old wood, feathered strand over strand with gold tips. Four side by side, rooted at the foot
// of the picture.
if (want("shag")) {
  const C = 512
  const roll = dice(60913)
  const rgb = (a, b, t, l) => `rgb(${a.map((c, i) => Math.max(0, Math.min(255, Math.round(lerp(c, b[i], t) * l)))).join(" ")})`
  // One strand: a stem with fine leaves either side, shorter toward its tip.
  const frond = (x, y, L, lean, wide, tone, w) => {
    const bend = roll(-0.5, 0.5) * L * 0.4
    const at = (t) => [x + lean * t * L + bend * t * t, y - L * (t - 0.12 * t * t)]
    let d = `M${at(0).map((v) => v.toFixed(1)).join(" ")}`
    for (let k = 1; k <= 6; k++) d += `L${at(k / 6).map((v) => v.toFixed(1)).join(" ")}`
    const n = Math.round(L / 5)
    for (let k = 1; k < n; k++) for (const s of [-1, 1]) {
      const t = k / n
      const [px, py] = at(t)
      const l = wide * (1 - 0.72 * t) * roll(0.7, 1.2)
      d += `M${px.toFixed(1)} ${py.toFixed(1)}l${(s * l * 0.8).toFixed(1)} ${(-l * roll(0.45, 0.95)).toFixed(1)}`
    }
    return `<path d="${d}" fill="none" stroke="${tone}" stroke-width="${w.toFixed(1)}" stroke-linecap="round"/>`
  }
  const cells = []
  for (let c = 0; c < 4; c++) {
    const out = []
    const rows = 9
    for (let j = 0; j < rows; j++) {
      const near = j / (rows - 1)
      const many = 46
      for (let i = 0; i < many; i++) {
        const u = roll(-1, 1)
        const x = C * (0.5 + 0.44 * u)
        const edge = Math.sqrt(Math.max(0.05, 1 - Math.abs(u) ** 3.4)) * (0.72 + 0.5 * soft(x * 0.03 + c * 9, j * 0.7))
        const lift = C * 0.56 * (1 - near) * roll(0.2, 1) * edge
        const L = C * roll(0.14, 0.36) * edge
        const tone = rgb([30, 44, 36], roll() < 0.24 ? [150, 168, 128] : [156, 146, 62], (0.4 + 0.6 * near) * roll(0.45, 1), 1)
        out.push(frond(x, C - 3 - lift, Math.min(L, C - 14 - lift), roll(-0.3, 0.3) + u * 0.14, roll(6, 12), tone, roll(1.7, 2.7)))
      }
    }
    const { data, info } = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${C}" height="${C}">${out.join("")}</svg>`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    cells.push({ input: await sharp(data, { raw: info }).png().toBuffer(), left: c * C, top: 0 })
  }
  // The clear parts carry the growth's own colour, so no pale line shows round it from afar.
  const { data } = await sharp({ create: { width: C * 4, height: C, channels: 4, background: clear } }).composite(cells).raw().toBuffer({ resolveWithObject: true })
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 8) [data[i], data[i + 1], data[i + 2]] = [74, 80, 44]
  const info = await sharp(data, { raw: { width: C * 4, height: C, channels: 4 } }).webp({ quality: 84, exact: true }).toFile(`${OUT}/road-shag.webp`)
  console.log("road-shag", C * 4, C, Math.round(info.size / 1000) + " kB")
}

// ── Sprigs ───────────────────────────────────────────────────────────────────
// Old oak at the ends of its twigs: crooked wood forking and forking again, with small gold green leaves in threes and
// fours and the sky between them. Four, two by two, the right way up.
if (want("sprigs")) {
  const C = 1024
  const from = leafCards(path.join(path.dirname(src), "leaf2k"), 90121)
  const roll = from.rnd
  const broad = await Promise.all([[103, 210, 241, 411], [225, 0, 350, 205], [347, 202, 473, 392], [380, 66, 450, 177]].map((b) => from.cut("shrub_01", b)))
  const wood = await stick(400, 9, "#2f2619")
  const sprig = async (thick) => {
    const [sticks, dark, lit] = [[], [], []]
    const grow = (x, y, a, L, depth) => {
      let [px, py, b] = [x, y, a]
      const n = 4
      for (let k = 0; k < n; k++) {
        b += roll(-24, 24)
        const l = L / n
        const [nx, ny] = [px + Math.sin((b * Math.PI) / 180) * l, py - Math.cos((b * Math.PI) / 180) * l]
        if (nx < 60 || nx > C - 60 || ny < 60 || ny > C - 20) return
        sticks.push([wood, px, py, l * 1.12, b, depth ? 0.9 : 0.75])
        if (depth < 3 && roll() < [1, 0.9, 0.62][depth]) grow(nx, ny, b + (k % 2 ? 1 : -1) * roll(28, 62), L * roll(0.5, 0.72), depth + 1)
        if (depth > 0) for (let i = 0; i < thick * (depth > 1 ? 1.4 : 0.8); i++) {
          const up = roll()
          const leaf = [broad[Math.floor(roll(0, 3.99))], nx + roll(-20, 20), ny + roll(-20, 20), roll(30, 50), b + roll(-95, 95), lerp(0.5, 1.3, up), lerp(0.7, 0.95, up), lerp(4, -22, up)]
          ;(up < 0.45 ? dark : lit).push(leaf)
        }
        ;[px, py] = [nx, ny]
      }
    }
    grow(C * 0.5, C * 0.97, -34, C * 0.62, 0)
    grow(C * 0.5, C * 0.97, 32, C * 0.62, 0)
    grow(C * 0.5, C * 0.97, 0, C * 0.86, 0)
    return lay(C, [sticks, dark, lit], 0, 0.6)
  }
  await save([await sprig(4), await sprig(5), await sprig(3), await sprig(6)], C, 2, "road-sprigs", 82)
}

// ── Clusters of leaf ─────────────────────────────────────────────────────────
// A broad tree's leaf as it stands: small rounded clusters one over another, each light on top and dark beneath, with the
// sky let in between them. Four, two by two, the right way up.
if (want("puffs")) {
  const C = 1024
  const from = leafCards(path.join(path.dirname(src), "leaf2k"), 77713)
  const roll = from.rnd
  const broad = await Promise.all([[103, 210, 241, 411], [225, 0, 350, 205], [347, 202, 473, 392], [380, 66, 450, 177]].map((b) => from.cut("shrub_01", b)))
  const twig = await stick(400, 5, "#3d3022")
  const puff = async (many, wide, tall) => {
    const spots = Array.from({ length: many }, (_, i) => { const a = i * 2.39996 + roll(-0.4, 0.4); const d = Math.sqrt((i + 0.4) / many); return [C * (0.5 + Math.cos(a) * d * wide), C * (0.5 + Math.sin(a) * d * tall), C * roll(0.075, 0.14)] }).sort((a, b) => a[1] - b[1])
    const list = []
    for (const [x, y, q] of spots) {
      const own = []
      const n = Math.round(26 + 2300 * (q / C) ** 1.6)
      for (let i = 0; i < n; i++) {
        const [a, d] = [roll(0, Math.PI * 2), Math.sqrt(roll()) * (roll() < 0.12 ? 1.35 : 1)]
        const [u, v] = [Math.cos(a) * d, Math.sin(a) * d * 0.84]
        // Sun from above and a little to the left.
        const up = Math.max(0, Math.min(1, 0.5 - v * 0.62 - u * 0.16 + roll(-0.13, 0.13)))
        const light = lerp(0.3, 1.24, up ** 1.25) * roll(0.88, 1.12)
        own.push([up, [broad[Math.floor(roll(0, 3.99))], x + u * q, y + v * q, roll(0.036, 0.058) * C, (Math.atan2(u, -v) * 180) / Math.PI + roll(-75, 75), light, lerp(0.8, 1.05, roll()), lerp(24, -10, up)]])
      }
      list.push(own.sort((a, b) => a[0] - b[0] + roll(-0.25, 0.25)).map((o) => o[1]))
    }
    const wood = spots.slice(2).map(([x, y]) => [twig, C * 0.5 + (x - C * 0.5) * 0.2, C * 0.72, Math.hypot((x - C * 0.5) * 0.8, C * 0.72 - y), (Math.atan2((x - C * 0.5) * 0.8, C * 0.72 - y) * 180) / Math.PI, 0.8])
    // Each cluster throws its shade on those behind.
    return lay(C, [wood, ...list], 0, 0.7)
  }
  await save([await puff(13, 0.36, 0.33), await puff(11, 0.36, 0.27), await puff(12, 0.3, 0.36), await puff(10, 0.34, 0.31)], C, 2, "road-puffs", 82)
}

const twigs = await Promise.all([[96, 20, 222, 162], [335, 18, 481, 191], [253, 131, 323, 206], [156, 204, 332, 399], [325, 231, 491, 427]].map((b) => cut("fir", b)))
const small = await cut("fir", [275, 47, 303, 118])

// ── Tiers of fir ─────────────────────────────────────────────────────────────
// A tier as it shows from the ground: boughs that spread to either side and droop, the light along their backs and their
// twigs hanging dark beneath. Four, two by two, the right way up.
if (want("tiers")) {
  const C = 1024
  const wood = await stick(400, 6, "#2e241c")
  const tier = async (many, wide, fall) => {
    const piles = [[]]
    // Farther boughs first, then those that hang nearer and lower.
    for (let row = 0; row < many; row++) {
      const depth = row / (many - 1)
      const own = []
      const n = 5 - (row % 2)
      for (let i = 0; i < n; i++) {
        const s = n > 1 ? (i / (n - 1)) * 2 - 1 : 0
        const side = s + rnd(-0.12, 0.12)
        const [x0, y0] = [C * (0.5 + side * 0.1), C * (0.14 + 0.42 * depth)]
        const [x1, y1] = [C * (0.5 + side * wide * lerp(0.8, 1, depth)), y0 + C * (fall * (0.35 + 0.65 * Math.abs(side)) + 0.1)]
        piles[0].push([wood, x0, y0, Math.hypot(x1 - x0, y1 - y0) * 0.9, (Math.atan2(x1 - x0, y0 - y1) * 180) / Math.PI, 0.7])
        const m = 30
        for (let k = 0; k < m; k++) {
          const f = lerp(0.12, 1.04, k / m)
          const [x, y] = [lerp(x0, x1, f), lerp(y0, y1, f ** 1.35)]
          const lean = side * 62 * (0.5 + 0.5 * f)
          // Along the back of the bough, and hanging from it.
          own.push([0, [twigs[[0, 1, 3, 4][Math.floor(rnd() * 4)]], x + rnd(-0.01, 0.01) * C, y + rnd(0.0, 0.03) * C, rnd(0.085, 0.13) * C, 180 - lean + rnd(-46, 46), lerp(0.42, 0.6, depth) * rnd(0.8, 1.1), 0.9, 30]])
          own.push([1, [twigs[[0, 1, 3, 4][Math.floor(rnd() * 4)]], x + rnd(-0.02, 0.02) * C, y - rnd(0.0, 0.02) * C, rnd(0.07, 0.115) * C, side * 96 + rnd(-52, 52), lerp(0.78, 1.5, f) * rnd(0.86, 1.14), 0.8, rnd(8, 26)]])
        }
      }
      piles.push(own.sort((a, b) => a[0] - b[0] + rnd(-0.5, 0.5)).map((o) => o[1]))
    }
    return lay(C, piles, 0, 0.8)
  }
  await save([await tier(3, 0.34, 0.14), await tier(3, 0.33, 0.19), await tier(3, 0.36, 0.1), await tier(3, 0.3, 0.2)], C, 2, "road-tiers", 82)
}

// ── Fir boughs ───────────────────────────────────────────────────────────────
// Two flat fans, a bough seen from the side with its twigs hanging, and the top of a tree, two by two.
if (want("fir")) {
  const C = 1024
  const wood = await stick(400, 7, "#3c2e22")
  const fan = async (open, reach, full) => {
    const [sticks, list] = [[], []]
    const main = (t) => [C / 2 + Math.sin(t * 2.1 + open) * C * 0.02, C * (0.995 - 0.9 * t)]
    for (let i = 0; i < 5; i++) { const [a, b] = [main(i / 5), main((i + 1) / 5)]; sticks.push([wood, a[0], a[1], Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.05, (Math.atan2(b[0] - a[0], a[1] - b[1]) * 180) / Math.PI, 1]) }
    for (let i = 0; i < 11; i++) for (const s of [-1, 1]) {
      const t = 0.05 + ((i + (s > 0 ? 0 : 0.5)) / 11.5) * 0.86
      const [x, y] = main(t)
      const long = C * reach * (1 - 0.86 * t ** 1.2) * (t < 0.12 ? 0.72 : 1) * rnd(0.86, 1.1)
      const a = s * open * rnd(0.9, 1.1)
      sticks.push([wood, x, y, long * 0.9, a, 1])
      const n = Math.max(2, Math.round((long / C) * full))
      for (let k = 0; k <= n; k++) {
        const f = lerp(0.06, 0.92, k / n)
        const rad = ((a - 90) * Math.PI) / 180
        const p = [x + Math.cos(rad) * long * f, y + Math.sin(rad) * long * f]
        for (const turn of k === n ? [0] : [-1, 1]) list.push([twigs[[0, 1, 3, 4][Math.floor(rnd() * 4)]], p[0], p[1], rnd(0.1, 0.15) * C * (1.15 - 0.35 * f), a + turn * rnd(24, 58)])
      }
    }
    for (let k = 0; k < 16; k++) { const [x, y] = main(0.1 + 0.055 * k); list.push([twigs[Math.floor(rnd() * 5)], x, y, rnd(0.1, 0.15) * C, rnd(-38, 38)]) }
    shuffle(list)
    return lay(C, [...sticks, ...list.map((l, i) => { const k = i / list.length; const tip = Math.min(1, Math.hypot(l[1] - C / 2, (l[2] - C) * 0.8) / (C * 0.62)); return [...l, (0.62 + 0.62 * k) * lerp(0.72, 1.32, tip) * rnd(0.86, 1.14), rnd(0.8, 1.02), rnd(-10, 6)] })], 6, 0.6)
  }
  // Seen from the side: the stem runs up the middle of the card, and both sides are the twigs that hang from it.
  const side = async () => {
    const [sticks, list] = [[], []]
    for (let i = 0; i < 6; i++) sticks.push([wood, C / 2, C * (0.995 - 0.16 * i), C * 0.17, 0, 1])
    for (let i = 0; i < 26; i++) for (const s of [-1, 1]) {
      const t = 0.03 + (i / 26) * 0.92
      const long = C * 0.44 * (1 - 0.8 * t ** 1.6) * rnd(0.6, 1.1)
      const a = s * rnd(78, 106)
      const rad = ((a - 90) * Math.PI) / 180
      for (let k = 0; k < 4; k++) list.push([twigs[[0, 1, 4, 3][Math.floor(rnd() * 4)]], C / 2 + Math.cos(rad) * long * (k / 4), C * (0.99 - 0.94 * t) + Math.sin(rad) * long * (k / 4), rnd(0.1, 0.15) * C, a + s * rnd(-26, 26)])
    }
    shuffle(list)
    return lay(C, [...sticks, ...list.map((l, i) => [...l, (0.5 + 0.6 * (i / list.length)) * rnd(0.84, 1.14), rnd(0.8, 1), rnd(-10, 6)])], 5, 0.62)
  }
  const top = async () => {
    const [sticks, list] = [[[wood, C / 2, C * 0.995, C * 0.92, 0, 1]], []]
    for (let i = 0; i < 26; i++) for (const s of [-1, 1]) {
      const t = i / 25
      const long = C * 0.4 * (1 - t) ** 0.8 * rnd(0.8, 1.1) + 20
      const a = s * lerp(98, 40, t ** 1.4)
      const rad = ((a - 90) * Math.PI) / 180
      for (let k = 0; k < Math.max(1, Math.round(long / 95)); k++) list.push([twigs[[0, 1, 4][Math.floor(rnd() * 3)]], C / 2 + Math.cos(rad) * k * 80, C * (0.97 - 0.87 * t) + Math.sin(rad) * k * 80 + k * k * 4, rnd(0.09, 0.13) * C, a + rnd(-22, 22)])
    }
    list.push([small, C / 2, C * 0.12, C * 0.11, 0])
    shuffle(list)
    return lay(C, [...sticks, ...list.map((l, i) => [...l, (0.55 + 0.6 * (i / list.length)) * rnd(0.86, 1.14), rnd(0.8, 1), rnd(-10, 6)])], 5, 0.55)
  }
  await save([await fan(54, 0.45, 13), await fan(46, 0.47, 14), await side(), await top()], C, 2, "road-fir", 82)
}

// ── Trees far off ────────────────────────────────────────────────────────────
// Four columns: two firs, tall as the picture, then two broad oaks over two more.
if (want("far")) {
  const [W, H] = [512, 1024]
  // Tier on tier of slender boughs that hang, the lowest first, with the dark of the tree between one tier and the next.
  const boughs = await Promise.all([[0, 0], [1024, 0]].map(async ([left, top]) => sharp(await sharp(await sharp(`${OUT}/road-fir.webp`).extract({ left, top, width: 1024, height: 1024 }).png().toBuffer()).trim({ background: clear, threshold: 1 }).png().toBuffer()).resize(150, 320, { fit: "fill" }).png().toBuffer()))
  const fir = async (wide, droop, gap, bare) => {
    const list = []
    for (let t = bare, i = 0; t < 0.97; i++, t += gap * lerp(1.15, 0.45, t) * rnd(0.7, 1.35)) {
      const half = W * wide * (1 - t) ** 0.8 * rnd(0.74, 1.12) + 9
      const y = H * (0.965 - 0.935 * t)
      // The dark inside, then the boughs to either side, then those that point this way, short and hanging.
      for (const s of [-1, 1]) list.push([boughs[0], H / 2, y - half * 0.2, half * 0.72, s * 158, 0.42 + 0.2 * t, 0.9, 4, i])
      const n = Math.max(2, Math.round(2 + 4 * (1 - t)))
      for (const s of [-1, 1]) for (let k = 0; k < n; k++) {
        const m = 1 - k / n
        const long = half * lerp(0.5, 1.1, m) * rnd(0.72, 1.2)
        list.push([boughs[Math.floor(rnd() * 2)], H / 2, y - half * rnd(0.02, 0.22) * m, long, s * lerp(168, 96 + droop, m ** 0.6) * rnd(0.95, 1.05), (0.66 + 0.34 * t + 0.4 * m - 0.14 * s) * rnd(0.76, 1.2), rnd(0.8, 1), rnd(-4, 12), i + 0.3 + (1 - m) * 0.6])
      }
      if (t > 0.72) for (let k = 0; k < 2; k++) list.push([boughs[k], H / 2, y + half * 0.3, half * rnd(1, 1.4) + 14, rnd(-16, 16), (0.7 + 0.4 * t) * rnd(0.8, 1.1), rnd(0.8, 1), rnd(-4, 10), i + 0.95])
    }
    list.sort((a, b) => a[8] - b[8])
    const art = await lay(H, [[await stick(400, 7, "#2e2620"), H / 2, H * 0.998, H * 0.93, 0, 1], ...list.map((l) => l.slice(0, 8)), [small, H / 2, H * 0.05, H * 0.045, 0, 1]], 14, 0.66)
    return sharp(art).extract({ left: (H - W) / 2, top: 0, width: W, height: H }).png().toBuffer()
  }
  const clump = await sharp(`${OUT}/wood-boughs.webp`).extract({ left: 1024, top: 1024, width: 1024, height: 1024 }).resize(256, 256).png().toBuffer()
  const oak = async (lobes, squat) => {
    const list = []
    const stems = []
    for (let i = 0; i < lobes.length; i++) {
      const [cx, cy, q] = lobes[i]
      stems.push([await stick(300, 5, "#3a3026"), W / 2, W * 0.86, Math.hypot(cx - 0.5, 0.86 - cy) * W, (Math.atan2(cx - 0.5, 0.86 - cy) * 180) / Math.PI, 1])
      for (let k = 0; k < 58; k++) {
        const [a, d] = [rnd(0, Math.PI * 2), Math.sqrt(rnd())]
        const [x, y] = [cx + Math.cos(a) * d * q, cy + Math.sin(a) * d * q * squat]
        const up = -Math.sin(a) * d
        list.push([clump, x * W, y * W + 22, rnd(40, 66), rnd(0, 360), (0.72 + 0.42 * up - 0.18 * Math.cos(a) * d + 0.2 * (0.5 - y)) * rnd(0.86, 1.12), 0.86, rnd(-8, 8), i + 0.6 * d + rnd(0, 0.5)])
      }
    }
    list.sort((a, b) => a[8] - b[8])
    return lay(W, [[await stick(300, 10, "#3a3026"), W / 2, W * 0.998, W * 0.4, 0, 1], ...stems, ...list.map((l) => l.slice(0, 8))], 8, 0.5)
  }
  const cells = [
    { input: await fir(0.4, 22, 0.056, 0.03), left: 0, top: 0 },
    { input: await fir(0.31, 34, 0.062, 0.1), left: W, top: 0 },
    { input: await oak([[0.5, 0.3, 0.2], [0.28, 0.46, 0.17], [0.72, 0.44, 0.18], [0.42, 0.6, 0.18], [0.62, 0.62, 0.17]], 0.86), left: W * 2, top: 0 },
    { input: await oak([[0.42, 0.24, 0.17], [0.66, 0.34, 0.18], [0.3, 0.44, 0.18], [0.54, 0.52, 0.2], [0.76, 0.56, 0.14]], 0.95), left: W * 3, top: 0 },
    { input: await oak([[0.5, 0.36, 0.22], [0.24, 0.52, 0.15], [0.78, 0.52, 0.15], [0.5, 0.62, 0.22]], 0.78), left: W * 2, top: W },
    { input: await oak([[0.56, 0.22, 0.15], [0.4, 0.38, 0.18], [0.64, 0.46, 0.18], [0.46, 0.62, 0.18]], 1), left: W * 3, top: W },
  ]
  const px = await sharp({ create: { width: W * 4, height: H, channels: 4, background: clear } }).composite(cells).raw().toBuffer()
  for (let i = 0; i < px.length; i += 4) { const k = Math.min(1, px[i + 3] / 200); for (const [c, v] of [[0, 62], [1, 80], [2, 38]]) px[i + c] = v + (px[i + c] - v) * k }
  const info = await sharp(px, { raw: { width: W * 4, height: H, channels: 4 } }).webp({ quality: 84, alphaQuality: 92 }).toFile(`${OUT}/road-far.webp`)
  console.log("road-far", W * 4, H, Math.round(info.size / 1000) + " kB")
}

// ── The road bed ─────────────────────────────────────────────────────────────
if (want("bed")) {
  const C = 1024
  const px = await sharp(path.join(src, "rocky_trail_diff.jpg")).resize(C, C).removeAlpha().raw().toBuffer()
  for (let i = 0; i < C * C; i++) {
    const c = [0, 1, 2].map((k) => px[i * 3 + k] / 255)
    const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
    // The pebbles stand paler than the dust between them, and the cracks fill with it.
    const to = l > 0.4 ? 0.36 + (l - 0.4) * 1.5 : 0.36 + (l - 0.4) * 0.62
    for (const [k, t] of [[0, 1], [1, 0.97], [2, 0.92]]) px[i * 3 + k] = Math.max(0, Math.min(255, (255 * t * to * (l + (c[k] - l) * 0.95)) / Math.max(l, 1e-3)))
  }
  const info = await sharp(px, { raw: { width: C, height: C, channels: 3 } }).sharpen(0.6).webp({ quality: 85 }).toFile(`${OUT}/road-bed.webp`)
  await sharp(path.join(src, "rocky_trail_nor_gl.jpg")).resize(C, C).webp({ quality: 88 }).toFile(`${OUT}/road-bed-normal.webp`)
  console.log("road-bed", C, C, Math.round(info.size / 1000) + " kB")
}

// ── Clouds ───────────────────────────────────────────────────────────────────
// The whole round of the sky from the horizon up to sixty degrees, with its blue taken out.
if (want("clouds")) {
  const [W, H] = [4096, 683]
  const sky = sharp(path.join(src, "table_mountain_2_puresky.jpg"))
  const { width, height } = await sky.metadata()
  const px = await sky.extract({ left: 0, top: Math.round(height / 6), width, height: Math.round(height / 3) }).resize(W, H, { fit: "fill" }).removeAlpha().raw().toBuffer()
  const out = Buffer.alloc(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x
    const [r, g, b] = [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]]
    // Cloud is grey or cream where the sky is blue. The sun's glare is neither, and goes with the sky.
    const warm = (r - b) / 255
    const a = Math.max(0, Math.min(1, (warm + 0.2) / 0.11)) ** 1.2
    const low = Math.min(1, (H - y) / (H * 0.1))
    const high = Math.min(1, y / (H * 0.16))
    const l = (r * 0.3 + g * 0.59 + b * 0.11) / 255
    // Its thin edge lets the light through, so it shines round the shaded middle.
    const v = Math.min(1.04, 0.7 + 0.36 * Math.max(0, Math.min(1, (l - 0.3) / 0.6)) + 0.16 * (1 - a) ** 0.7)
    // White where the sun is full on it, warmer as it turns away.
    const full = Math.max(0, Math.min(1, (v - 0.72) / 0.26))
    out[i * 4] = Math.min(255, 254 * v)
    out[i * 4 + 1] = Math.min(255, lerp(243, 251, full) * v)
    out[i * 4 + 2] = Math.min(255, lerp(222, 236, full) * v)
    out[i * 4 + 3] = 255 * a * low * high
  }
  const info = await sharp(out, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 80, alphaQuality: 88 }).toFile(`${OUT}/road-clouds.webp`)
  console.log("road-clouds", W, H, Math.round(info.size / 1000) + " kB")
}

// ── Canvas ───────────────────────────────────────────────────────────────────
// The game's undyed linen, bleached, so a wagon's cover and bolts of cloth can take their colour from it.
if (want("canvas")) {
  const info = await sharp(`${OUT}/fair-linen.webp`).removeAlpha().greyscale().linear(1.72, 0).webp({ quality: 86 }).toFile(`${OUT}/road-canvas.webp`)
  console.log("road-canvas", info.width, info.height, Math.round(info.size / 1000) + " kB")
}

// ── The crystal ──────────────────────────────────────────────────────────────
// What a ball of glass shows of a dark wood: the whole of it upside down and bent round the rim, and floating inside it a
// brown country seen from very high, wrapped on a globe, with cloud drawn across it.
if (want("crystal")) {
  const N = 1024
  const px = Buffer.alloc(N * N * 3)
  // Height of the country at a point of the globe.
  const relief = (x, y) => fbm(x * 2.5 + 21.3, y * 2.5 + 4.2) + 0.3 * (1 - Math.hypot(x + 0.1, y * 1.05 + 0.06) * 1.75) + 0.07 * fbm(x * 14, y * 14, 5)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const [x, y] = [(i / N) * 2 - 1, (j / N) * 2 - 1]
    const r = Math.min(1, Math.hypot(x, y))
    const bend = 1 + 1.3 * r ** 4
    const [u, v] = [x * bend, y * bend]
    // The wood behind, turned over: dusk above, and a little warm day low down, all out of focus.
    const trunk = step(0.44, 0.62, fbm(u * 3.4 + 3, v * 0.3 + 2, 3)) * 0.8
    const day = step(-0.1, 1.05, v + (fbm(u * 2, v * 2, 3) - 0.5) * 0.7)
    let c = [lerp(20, 92, day), lerp(31, 100, day), lerp(36, 86, day)].map((k) => k * (1 - trunk * 0.7) * (0.75 + 0.5 * fbm(u * 3, v * 3, 3)))
    // The globe it holds: a point of the picture is carried round a sphere a little smaller than the glass.
    const g = r / 0.86
    if (g < 1) {
      const a = r < 1e-4 ? 1 : Math.asin(g) / g
      const [p, q] = [x * a, y * a]
      const h = relief(p, q)
      const land = step(0.566, 0.578, h)
      const e = 0.012
      const slope = (relief(p + e, q + e) - relief(p - e, q - e)) * 7
      const dry = step(0.6, 0.8, h + 0.25 * (fbm(p * 8 + 40, q * 8, 4) - 0.5))
      const wash = step(0.5, 0.566, h) * (1 - land)
      const lit = Math.max(0.2, Math.min(1.7, (0.86 - slope) * (1 - 0.75 * g ** 3)))
      const earth = [lerp(70, 146, dry), lerp(54, 112, dry), lerp(36, 74, dry)].map((k) => k * lit * (0.8 + 0.36 * fbm(p * 22, q * 22, 5)))
      c = c.map((k, m) => lerp(k + [8, 11, 10][m] * wash * lit, earth[m], land * 0.9))
      const cloud = step(0.53, 0.78, fbm(p * 3.2 + 3 * fbm(p * 2, q * 2, 3), q * 5.4 + 60)) * 0.34 * (1 - g ** 4)
      c = c.map((k, m) => lerp(k, [178, 186, 182][m], cloud))
    }
    // The glass itself: darkest just inside the rim, a line of light on it, and the sky lying over its shoulder.
    const rim = step(0.62, 0.95, r) * (1 - step(0.965, 0.998, r))
    c = c.map((k, m) => k * (1 - 0.66 * rim) + [104, 128, 132][m] * step(0.965, 0.995, r) * (0.25 + 0.75 * step(-0.6, 0.9, y)))
    const sheen = Math.max(step(0.03, 0, Math.abs(Math.hypot(x + 0.03, y - 0.06) - 0.9)) * step(0.35, 0.8, -y) * step(0.44, 0.6, soft(x * 7, 3)) * 0.7, step(0.15, 0.02, Math.hypot((x + 0.46) * 0.75 + (y + 0.6) * 0.3, (y + 0.6) * 1.8 - (x + 0.46) * 0.4)) * 0.8, step(0.06, 0.01, Math.hypot((x - 0.28) * 0.6, (y + 0.72) * 2.2)) * 0.5)
    c = c.map((k, m) => k + [188, 206, 204][m] * sheen)
    // Light gathered by the ball falls out at its foot.
    c = c.map((k, m) => k + [150, 172, 176][m] * step(0.4, 0.02, Math.hypot(x * 0.62 - 0.08, (y - 0.83) * 2)) ** 1.4 * 0.85)
    for (let m = 0; m < 3; m++) px[(j * N + i) * 3 + m] = Math.max(0, Math.min(255, c[m]))
  }
  const info = await sharp(px, { raw: { width: N, height: N, channels: 3 } }).blur(0.5).webp({ quality: 90 }).toFile(`${OUT}/road-crystal.webp`)
  console.log("road-crystal", N, N, Math.round(info.size / 1000) + " kB")
}

// ── The dark of the old wood ─────────────────────────────────────────────────
// Half the round of it, out past the last tree that is drawn: trunk behind trunk going down into black green, and the low sun
// breaking through in a few places as soft round lights. It joins itself at its ends.
// What both woods are drawn from, on a strip that closes on itself.
const strip = (W, H, rnd) => {
  const seam = (draw) => (x, w, ...more) => [draw(x, w, ...more), x + w > W ? draw(x - W, w, ...more) : "", x - w < 0 ? draw(x + W, w, ...more) : ""].join("")
  const art = (body, blur) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${body}</svg>`)).blur(blur).png().toBuffer()
  const leaf = seam((x, q, y, tone) => `<ellipse cx="${x}" cy="${y}" rx="${q}" ry="${q * 0.6}" fill="${tone}"/>`)
  const mass = (n, y0, y1, q0, q1, tones) => Array.from({ length: n }, () => leaf(rnd(0, W), rnd(q0, q1), H * rnd(y0, y1), tones[Math.floor(rnd() * tones.length)])).join("")
  // Noise that comes round again after W.
  const ring = (x, f, y) => { const a = (x / W) * Math.PI * 2; return fbm(Math.cos(a) * f + 9.3, Math.sin(a) * f + y, 5) }
  return { seam, art, leaf, mass, ring }
}
if (want("gloom")) {
  const [W, H] = [4096, 1024]
  const rnd = dice(90217)
  const { seam, art, mass, ring } = strip(W, H, rnd)
  const wrap = (x) => ((x % W) + W) % W
  const gaps = Array.from({ length: 22 }, (_, i) => [((i + rnd(0.1, 0.9)) / 22) * W, H * rnd(0.26, 0.64), rnd(50, 130), rnd(0.5, 1)])
  // The day stands open behind the fortune teller's shoulder.
  gaps.push([2650, H * 0.36, 120, 1.2], [2790, H * 0.5, 90, 1], [2920, H * 0.32, 130, 1.25], [3040, H * 0.52, 90, 1.1])
  const near = (x, y) => { let k = 0; for (const [a, b, q, s] of gaps) { const d = Math.abs(x - a); k = Math.max(k, s * Math.exp(-((Math.min(d, W - d) / q) ** 2) - ((y - b) / (q * 1.7)) ** 2)) } return k }
  const base = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = y / H
    const n = ring(x, 9, t * 5)
    const m = ring(x, 30, t * 16 + 40)
    const glow = near(x, y) * step(0.36, 0.66, m * 0.6 + n * 0.4)
    const g = (0.5 + 0.9 * n) * (0.62 + 0.6 * m)
    const low = step(0.62, 0.9, t)
    const c = [lerp(27, 17, low) * g + 225 * glow, lerp(37, 24, low) * g + 192 * glow, lerp(30, 17, low) * g + 112 * glow]
    for (let k = 0; k < 3; k++) base[(y * W + x) * 3 + k] = Math.min(255, c[k])
  }
  const bole = seam((x, w, tone, foot) => `<path d="M${x - w * 0.42} -10 L${x - w * 0.5} ${foot * 0.7} Q${x - w * 0.56} ${foot * 0.94} ${x - w * 0.95} ${foot} H${x + w * 0.95} Q${x + w * 0.56} ${foot * 0.94} ${x + w * 0.5} ${foot * 0.7} L${x + w * 0.42} -10 Z" fill="${tone}"/><path d="M${x - w * 0.42} -10 L${x - w * 0.5} ${foot * 0.8} L${x - w * 0.36} ${foot * 0.8} L${x - w * 0.3} -10 Z" fill="#6a5238" opacity="0.3"/>`)
  const boles = (n, w0, w1, tones, foot) => Array.from({ length: n }, (_, i) => bole(((i + rnd(0.05, 0.95)) / n) * W, rnd(w0, w1), tones[Math.floor(rnd() * tones.length)], H * rnd(foot, foot + 0.05))).join("")
  // Lights the leaves let through: whole discs, a few large and pale among many small.
  const disc = seam((x, q, y, o, tone) => `<ellipse cx="${x}" cy="${y}" rx="${q}" ry="${q * 0.86}" fill="${tone}" opacity="${o * 0.9}"/>`)
  const discs = (n, q0, q1, spread) => Array.from({ length: n }, () => { const [a, b, q] = gaps[Math.floor(rnd() * gaps.length)]; const s = rnd(0, Math.PI * 2); const d = Math.sqrt(rnd()) * q * spread; return disc(wrap(a + Math.cos(s) * d), rnd(q0, q1), b + Math.sin(s) * d * 1.9, rnd(0.3, 1) ** 1.4, ["#ffd27c", "#f4c468", "#ffe4a8", "#d8bc70", "#f0a850"][Math.floor(rnd() * 5)]) }).join("")
  const layers = [
    await art(boles(70, 10, 24, ["#2a2a20", "#33302a", "#24281e"], 0.72), 3.2),
    await art(discs(1500, 2, 7, 1.7), 2.2),
    await art(mass(5200, -0.05, 0.3, 4, 17, ["#141b17", "#1b2420", "#0f1512", "#252f28", "#303b31"]) + mass(2600, 0.6, 0.82, 4, 15, ["#121815", "#1a221d", "#0e1310", "#202b24", "#2a352c"]), 3),
    await art(boles(26, 34, 84, ["#1c1712", "#211a14", "#17140f"], 0.8), 2.6),
    await art(discs(420, 3, 9, 2), 2.6),
    await art(mass(4200, 0.72, 1.02, 6, 22, ["#0c120a", "#10180d", "#152013", "#0a0f08", "#1b2817"]), 3.6),
  ]
  const info = await sharp(base, { raw: { width: W, height: H, channels: 3 } }).blur(5).composite(layers.map((input) => ({ input }))).removeAlpha().raw().toBuffer({ resolveWithObject: true }).then(({ data }) => {
    // Everything out there has a grain: bark up the trunks, leaf across the leaf.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const l = data[(y * W + x) * 3] / 255; const g = 1 + (1 - Math.min(1, l * 2)) * 1.1 * (0.6 * soft((x / 5) % 819, y / 70) + 0.4 * soft((x / 14) % 292, y / 19 + 40) - 0.5); for (let k = 0; k < 3; k++) data[(y * W + x) * 3 + k] = Math.max(0, Math.min(255, data[(y * W + x) * 3 + k] * g)) }
    return sharp(data, { raw: { width: W, height: H, channels: 3 } }).blur(1.2).webp({ quality: 84 }).toFile(`${OUT}/road-gloom.webp`)
  })
  console.log("road-gloom", W, H, Math.round(info.size / 1000) + " kB")
}

// ── An old wood in blue mist ─────────────────────────────────────────────────
// Crooked trunks one behind another, each rank paler and bluer than the last, with cold light standing between them and a
// roof of olive leaf the day comes through.
if (want("mist")) {
  const [W, H] = [4096, 1024]
  const rnd = dice(40961)
  const { seam, art, mass, ring } = strip(W, H, rnd)
  const base = Buffer.alloc(W * H * 3)
  const ground = 0.74
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = y / H
    const [n, m] = [ring(x, 7, 3), ring(x, 34, t * 3 + 40)]
    // The mist is brightest near the ground, in tall slits, and dies up into the leaf.
    const slit = step(0.46, 0.62, 0.55 * ring(x, 46, t * 0.9 + 70) + 0.45 * n)
    const lit = (0.4 + 0.42 * slit) * lerp(step(0.02, 0.6, t), 1.5, step(0.5, ground, t)) * (0.84 + 0.32 * m)
    const roof = step(0.5, 0.1, t) * step(0.42, 0.7, ring(x, 20, t * 9 + 20) * 0.55 + m * 0.45)
    const floor = step(ground - 0.02, ground + 0.16, t)
    // Over it all the day comes through the leaf, pale and gold.
    const day = step(0.42, 0.02, t)
    const c = [lerp(20 + 100 * lit + 90 * roof + 150 * day, 34 + 18 * n, floor), lerp(34 + 122 * lit + 88 * roof + 146 * day, 46 + 22 * n, floor), lerp(38 + 116 * lit + 40 * roof + 88 * day, 40 + 12 * n, floor)]
    for (let k = 0; k < 3; k++) base[(y * W + x) * 3 + k] = Math.min(255, c[k])
  }
  // A crooked old trunk that flares into roots and parts into a few bent limbs.
  const oak = seam((x, w, tone, foot, tall, bend) => {
    const [f, top] = [foot, foot - tall]
    const m = x + bend * w
    const limb = (a, l, g) => { const [x1, y1] = [m + a * l * 0.5, top - l * 0.34]; return `<path d="M${m - g} ${top + g * 1.4} Q${m + a * l * 0.1} ${top - l * 0.2} ${x1} ${y1} T${m + a * l} ${top - l * 0.9}" fill="none" stroke="${tone}" stroke-width="${g}" stroke-linecap="round"/><path d="M${x1} ${y1} q${a * l * 0.3} ${l * 0.06} ${a * l * 0.42} ${-l * 0.26} t${a * l * 0.3} ${-l * 0.02}" fill="none" stroke="${tone}" stroke-width="${g * 0.46}" stroke-linecap="round"/>` }
    return `<path d="M${m - w * 0.62} ${top} Q${m - w * 0.36} ${top + tall * 0.3} ${x - w * 0.46} ${f - tall * 0.34} Q${x - w * 0.6} ${f - tall * 0.06} ${x - w * 1.1} ${f + 3} H${x + w * 1.1} Q${x + w * 0.62} ${f - tall * 0.08} ${x + w * 0.44} ${f - tall * 0.34} Q${m + w * 0.4} ${top + tall * 0.3} ${m + w * 0.62} ${top} Z" fill="${tone}"/>${limb(-1, tall * 0.8, w * 0.5)}${limb(1, tall * 0.7, w * 0.46)}${limb(-0.3, tall * 0.9, w * 0.4)}${limb(0.36, tall, w * 0.42)}`
  })
  const oaks = (n, w0, w1, tones, foot, t0, t1) => Array.from({ length: n }, (_, i) => oak(((i + rnd(0.05, 0.95)) / n) * W, rnd(w0, w1), tones[Math.floor(rnd() * tones.length)], H * rnd(foot, foot + 0.016), H * rnd(t0, t1), rnd(-0.6, 0.6))).join("")
  const layers = [
    await art(oaks(190, 5, 12, ["#446468", "#4c6c72", "#3a5a60"], ground - 0.01, 0.3, 0.42), 4),
    await art(mass(2600, 0.02, 0.36, 4, 15, ["#5c7a62", "#7c8a56", "#4a675c", "#a8a058", "#c8bc6c"]), 2.6),
    await art(oaks(110, 10, 22, ["#29454a", "#304d52", "#243e43"], ground + 0.01, 0.32, 0.46), 3.2),
    await art(mass(5200, -0.04, 0.33, 4, 12, ["#2c4038", "#4c5a38", "#7c7c3c", "#24362f", "#b0a24c", "#988c44"]), 2.4),
    await art(oaks(40, 26, 46, ["#1c3338", "#213a3f", "#172c31"], ground + 0.03, 0.36, 0.52), 2.6),
    await art(mass(4200, -0.05, 0.22, 4, 14, ["#16241f", "#203022", "#343d22", "#565628"]) + mass(2600, ground + 0.06, 1.02, 6, 20, ["#1c2a24", "#223026", "#18241f", "#2c3826"]), 2.6),
  ]
  const { data } = await sharp(base, { raw: { width: W, height: H, channels: 3 } }).blur(4).composite(layers.map((input) => ({ input }))).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  // Bark runs up the trunks and the mist has a drift to it.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const g = 0.9 + 0.2 * (0.6 * soft((x / 4) % 1024, y / 46) + 0.4 * soft((x / 11) % 372, y / 15 + 40)); for (let k = 0; k < 3; k++) data[(y * W + x) * 3 + k] = Math.max(0, Math.min(255, data[(y * W + x) * 3 + k] * g)) }
  const info = await sharp(data, { raw: { width: W, height: H, channels: 3 } }).blur(1).webp({ quality: 84 }).toFile(`${OUT}/road-mist.webp`)
  console.log("road-mist", W, H, Math.round(info.size / 1000) + " kB")
}

// ── Borina's carpet ──────────────────────────────────────────────────────────
// Knotted in indigo, rust and cream: a lattice of flowers with a star at its heart, a great border of rosettes between
// guards of running leaf, and forty years of the road worn into it.
if (want("carpet")) {
  const [W, H] = [1536, 1210]
  const [ink, rust, cream, gold, sky, green] = ["#1c2740", "#8e3a24", "#d8c39a", "#b07c38", "#4d6a86", "#48573a"]
  const petals = (x, y, q, n, a, b, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn})">${Array.from({ length: n }, (_, i) => `<path d="M0 0 C${q * 0.5} ${-q * 0.34} ${q * 0.42} ${-q * 0.92} 0 ${-q} C${-q * 0.42} ${-q * 0.92} ${-q * 0.5} ${-q * 0.34} 0 0Z" transform="rotate(${(360 / n) * i})" fill="${i % 2 ? a : b}" stroke="${ink}" stroke-width="2"/>`).join("")}<circle r="${q * 0.26}" fill="${gold}" stroke="${ink}" stroke-width="2"/><circle r="${q * 0.1}" fill="${cream}"/></g>`
  const spray = (x, y, turn, s, tone) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><path d="M0 0 Q9 -22 0 -46" fill="none" stroke="${tone}" stroke-width="3.4"/>${[[-12, 1], [-24, -1], [-34, 1]].map(([h, k]) => `<path d="M2 ${h} q${k * 15} -3 ${k * 18} -15 q${-k * 15} 0 ${-k * 18} 15Z" fill="${tone}"/>`).join("")}</g>`
  const [P, Q] = [96, 96]
  const field = Array.from({ length: 17 }, (_, i) => Array.from({ length: 14 }, (_, j) => {
    const [x, y] = [(i - 0.5) * P + (j % 2 ? P / 2 : 0), (j - 0.5) * Q * 0.92]
    const kind = (i * 2 + j * 3) % 4
    return `<path d="M${x} ${y - Q * 0.62} L${x + P * 0.5} ${y} L${x} ${y + Q * 0.62} L${x - P * 0.5} ${y}Z" fill="none" stroke="${kind === 1 ? gold : sky}" stroke-width="4"/>${petals(x, y, kind === 0 ? 27 : 21, kind === 2 ? 6 : 8, [rust, cream, sky, gold][kind], [cream, rust, cream, rust][kind], 22)}${spray(x, y - Q * 0.5, 34, 0.6, green)}${spray(x, y - Q * 0.5, -34, 0.6, gold)}`
  }).join("")).join("")
  const star = (q, n, dip, fill, edge) => `<path d="${Array.from({ length: n * 2 }, (_, i) => { const [a, r] = [(i / (n * 2)) * Math.PI * 2, i % 2 ? q * dip : q]; return `${i ? "L" : "M"}${Math.cos(a) * r * 1.24} ${Math.sin(a) * r}` }).join("")}Z" fill="${fill}" stroke="${edge}" stroke-width="6" stroke-linejoin="round"/>`
  const heart = `<g transform="translate(${W / 2} ${H / 2})">${star(268, 16, 0.86, rust, cream)}${star(240, 16, 0.88, ink, gold)}${star(206, 12, 0.8, rust, cream)}${Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return petals(Math.cos(a) * 186, Math.sin(a) * 150, 25, 8, cream, sky, i * 30) }).join("")}${star(116, 8, 0.72, sky, cream)}${star(84, 8, 0.72, cream, ink)}${petals(0, 0, 62, 12, rust, gold)}</g>`
  // A border: `d` in from the edge and `w` wide, with something set along it at every `gap`.
  const band = (d, w, fill, gap, put) => {
    const parts = [`<path fill-rule="evenodd" d="M${d} ${d}H${W - d}V${H - d}H${d}Z M${d + w} ${d + w}V${H - d - w}H${W - d - w}V${d + w}Z" fill="${fill}"/>`]
    const m = d + w / 2
    const [nx, ny] = [Math.round((W - 2 * m) / gap), Math.round((H - 2 * m) / gap)]
    for (let i = 0; i <= nx; i++) for (const y of [m, H - m]) parts.push(put(lerp(m, W - m, i / nx), y, i, y === m ? 0 : 180))
    for (let i = 1; i < ny; i++) for (const x of [m, W - m]) parts.push(put(x, lerp(m, H - m, i / ny), i, x === m ? 270 : 90))
    return parts.join("")
  }
  const line = (d, tone, w = 5) => `<rect x="${d}" y="${d}" width="${W - 2 * d}" height="${H - 2 * d}" fill="none" stroke="${tone}" stroke-width="${w}"/>`
  const borders = band(0, 34, ink, 26, (x, y, i) => `<rect x="${x - 6}" y="${y - 6}" width="12" height="12" transform="rotate(45 ${x} ${y})" fill="${i % 2 ? rust : cream}"/>`)
    + band(34, 44, cream, 42, (x, y, i, a) => `<g transform="rotate(${a} ${x} ${y})">${spray(x - 14, y + 6, 74, 0.72, i % 2 ? rust : ink)}<circle cx="${x}" cy="${y}" r="6" fill="${gold}" stroke="${ink}" stroke-width="2"/></g>`)
    + band(78, 118, rust, 104, (x, y, i, a) => `${petals(x, y, 43, 8, i % 2 ? cream : sky, i % 2 ? ink : cream, 22)}<g transform="rotate(${a} ${x} ${y})">${spray(x + 52, y + 32, 0, 1.24, i % 2 ? gold : cream)}</g>`)
    + band(196, 40, ink, 42, (x, y, i, a) => `<g transform="rotate(${a} ${x} ${y})">${spray(x - 14, y + 6, 74, 0.7, i % 2 ? gold : cream)}<circle cx="${x}" cy="${y}" r="5" fill="${rust}"/></g>`)
    + [34, 78, 196, 236].map((d) => line(d, d === 78 ? ink : gold)).join("")
  const drawn = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${ink}"/>${field}${heart}${borders}</svg>`)).removeAlpha().raw().toBuffer()
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3
    // Every knot has its own dye, rows run a little lighter or darker, and it is trodden thin in places.
    const knot = 0.8 + 0.34 * hash(Math.floor(x / 2.6), Math.floor(y / 2.6)) + 0.04 * Math.sin(y * 1.6)
    const row = 0.88 + 0.24 * soft(3, y / 7)
    const bare = step(0.46, 0.74, fbm(x / 210 + 5, y / 210, 5)) * 0.56
    const dirt = 0.72 + 0.4 * fbm(x / 90, y / 90 + 30, 4)
    for (let k = 0; k < 3; k++) drawn[i + k] = Math.max(0, Math.min(255, lerp(drawn[i + k], [150, 128, 98][k], bare) * knot * row * dirt))
  }
  // Its pile stands in rows of knots, trodden flat in places, and each colour is clipped a little higher or lower.
  const high = Buffer.alloc(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 3; const l = (drawn[i] * 0.4 + drawn[i + 1] * 0.4 + drawn[i + 2] * 0.2) / 255; high[y * W + x] = Math.max(0, Math.min(255, 110 + 15 * Math.sin(y * 1.05) * Math.sin(x * 1.2) + 40 * (hash(Math.floor(x / 3), Math.floor(y / 3)) - 0.5) + 60 * (l - 0.3) + 60 * (fbm(x / 60, y / 60, 4) - 0.5))) }
  const bumps = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const at = (a, b) => high[((b + H) % H) * W + ((a + W) % W)] / 255
    const n = [(at(x - 1, y) - at(x + 1, y)) * 1.3, (at(x, y + 1) - at(x, y - 1)) * 1.3, 1]
    const l = Math.hypot(...n)
    for (let k = 0; k < 3; k++) bumps[(y * W + x) * 3 + k] = Math.round((n[k] / l) * 127.5 + 127.5)
  }
  await sharp(bumps, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 88 }).toFile(`${OUT}/road-carpet-normal.webp`)
  const info = await sharp(drawn, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 87 }).toFile(`${OUT}/road-carpet.webp`)
  console.log("road-carpet", W, H, Math.round(info.size / 1000) + " kB")
}

// ── A lantern's pane ─────────────────────────────────────────────────────────
// Scraped horn lit from behind: hot round the flame, brown at the edges, streaked by its grain and smoked at the top.
if (want("pane")) {
  const N = 256
  const px = Buffer.alloc(N * N * 3)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const [u, v] = [x / N, y / N]
    const near = Math.exp(-(((u - 0.5) / 0.2) ** 2) - ((v - 0.56) / 0.2) ** 2)
    const wide = Math.exp(-(((u - 0.5) / 0.46) ** 2) - ((v - 0.55) / 0.4) ** 2)
    const grain = 0.78 + 0.36 * fbm(u * 26, v * 3 + 9, 4) + 0.12 * (fbm(u * 5, v * 6, 4) - 0.5)
    const edge = step(0, 0.09, Math.min(u, 1 - u)) * step(0, 0.07, Math.min(v, 1 - v))
    const soot = 1 - 0.75 * step(0.34, 0.02, v)
    const k = grain * lerp(0.35, 1, edge) * soot
    const c = [lerp(60, 232, wide) + 40 * near, lerp(20, 128, wide) + 105 * near, lerp(5, 34, wide) + 90 * near]
    for (let m = 0; m < 3; m++) px[(y * N + x) * 3 + m] = Math.max(0, Math.min(255, c[m] * k))
  }
  const info = await sharp(px, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 90 }).toFile(`${OUT}/road-pane.webp`)
  console.log("road-pane", N, N, Math.round(info.size / 1000) + " kB")
}

// ── Borina's cards ───────────────────────────────────────────────────────────
// Four by two, painted on old card: the sun, the moon, the tower, the star, the wolf, the crown, a blank and the back.
if (want("cards")) {
  const [W, H] = [256, 444]
  const ink = "#3a2417"
  const ray = (n, r0, r1, w, fill) => Array.from({ length: n }, (_, i) => `<path d="M0 ${-r0} L${w} ${-r0} L0 ${-(i % 2 ? r1 : r1 * 0.78)} L${-w} ${-r0} Z" transform="rotate(${(360 / n) * i})" fill="${fill}" stroke="${ink}" stroke-width="1.5"/>`).join("")
  const star = (x, y, q, fill = "#d9b45a") => `<g transform="translate(${x} ${y}) scale(${q})">${ray(8, 3, 16, 4, fill)}<circle r="4.5" fill="${fill}" stroke="${ink}"/></g>`
  const hills = `<path d="M22 330 Q70 288 118 318 T234 300 V398 H22 Z" fill="#56683c" stroke="${ink}" stroke-width="2.5"/><path d="M22 362 Q90 330 150 356 T234 344 V398 H22 Z" fill="#3e4f30" stroke="${ink}" stroke-width="2.5"/>`
  const face = [
    `<rect x="22" y="22" width="212" height="376" fill="#7d9fae"/><g transform="translate(128 158)">${ray(18, 48, 100, 11, "#d99a2e")}<circle r="50" fill="#e6b84a" stroke="${ink}" stroke-width="3"/><path d="M-20 -8h12M8 -8h12M-16 16Q0 30 16 16M0 -6V8" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/></g>${hills}`,
    `<rect x="22" y="22" width="212" height="376" fill="#22304e"/>${[[58, 70], [196, 62], [76, 250], [204, 236], [180, 122], [52, 160]].map(([x, y]) => star(x, y, 0.62, "#e8dcae")).join("")}<path d="M150 74a78 78 0 1 0 14 142a62 62 0 1 1 -14 -142Z" fill="#dcd4b4" stroke="${ink}" stroke-width="3"/><circle cx="118" cy="138" r="4" fill="${ink}"/><path d="M104 172q12 8 22 0" stroke="${ink}" fill="none" stroke-width="3"/>${hills}`,
    `<rect x="22" y="22" width="212" height="376" fill="#5b4a56"/><path d="M196 34 L150 104 L172 108 L126 176 L190 100 L168 96 Z" fill="#e8c250" stroke="${ink}" stroke-width="2.5"/><path d="M84 372 L92 150 H164 L172 372 Z" fill="#b7a789" stroke="${ink}" stroke-width="3"/><path d="M82 150 V120 H98 V132 H114 V120 H142 V132 H158 V120 H174 V150 Z" fill="#b7a789" stroke="${ink}" stroke-width="3"/><path d="M118 196 q10 -18 20 0 v24 h-20Z M116 268 q12 -20 24 0 v28 h-24Z" fill="${ink}"/><path d="M92 122 q-10 -40 14 -62 q0 26 16 30 q-2 -26 18 -44 q-4 36 14 48 q8 14 -2 28Z" fill="#c4502a" stroke="${ink}" stroke-width="2.5"/>${hills}`,
    `<rect x="22" y="22" width="212" height="376" fill="#2f5560"/>${star(128, 140, 4.6)}${[[62, 74], [196, 78], [54, 206], [202, 214], [92, 256], [168, 260]].map(([x, y]) => star(x, y, 0.95, "#e8dcae")).join("")}<path d="M22 340 q28 -16 53 0 t53 0 t53 0 t53 0 V398 H22 Z" fill="#7fa0a0" stroke="${ink}" stroke-width="2.5"/>`,
    `<rect x="22" y="22" width="212" height="376" fill="#8e5a34"/><circle cx="128" cy="140" r="74" fill="#d8b06a" stroke="${ink}" stroke-width="3"/><path d="M70 330 L84 218 Q72 176 86 118 L104 152 H140 L170 116 Q178 160 168 190 L206 214 L172 232 Q160 262 176 330 Z" fill="#2a2422" stroke="${ink}" stroke-width="3"/><path d="M134 176 l16 6 l-14 6Z" fill="#e6b84a"/>${hills}`,
    `<rect x="22" y="22" width="212" height="376" fill="#6d2a26"/><path d="M60 246 L48 134 L92 184 L128 104 L164 184 L208 134 L196 246 Z" fill="#dba93c" stroke="${ink}" stroke-width="4"/><rect x="60" y="246" width="136" height="26" fill="#c08c2c" stroke="${ink}" stroke-width="4"/>${[[48, 128], [128, 96], [208, 128]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="#b8c8d0" stroke="${ink}" stroke-width="3"/>`).join("")}${hills}`,
    "",
    `<rect x="14" y="14" width="228" height="416" fill="#4a1f22"/>${Array.from({ length: 77 }, (_, i) => star(38 + (i % 7) * 30, 38 + Math.floor(i / 7) * 37, 0.7, "#b8924a")).join("")}<rect x="22" y="22" width="212" height="400" fill="none" stroke="#b8924a" stroke-width="4"/>`,
  ]
  const cell = (i) => `<g transform="translate(${(i % 4) * W} ${Math.floor(i / 4) * H})"><rect width="${W}" height="${H}" fill="#d9c69c"/>${face[i]}${i < 6 ? `<rect x="22" y="22" width="212" height="376" fill="none" stroke="${ink}" stroke-width="5"/><rect x="15" y="15" width="226" height="414" fill="none" stroke="#9a7430" stroke-width="2.5"/>${Array.from({ length: 5 }, (_, k) => `<path d="M${72 + k * 28} 406v16" stroke="${ink}" stroke-width="3.5"/>`).join("")}` : ""}</g>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 4}" height="${H * 2}"><defs><filter id="age" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="4" seed="7"/><feColorMatrix values="0 0 0 0 0.3  0 0 0 0 0.2  0 0 0 0 0.1  0.9 0.5 0 0 -0.42"/></filter><filter id="grit" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="0.6" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 0.2  0 0 0 0 0.13  0 0 0 0 0.08  0 1.4 0 0 -0.62"/></filter></defs>${face.map((_, i) => cell(i)).join("")}<rect width="100%" height="100%" filter="url(#age)"/><rect width="100%" height="100%" filter="url(#grit)"/></svg>`
  const info = await sharp(Buffer.from(svg)).webp({ quality: 86 }).toFile(`${OUT}/road-cards.webp`)
  console.log("road-cards", W * 4, H * 2, Math.round(info.size / 1000) + " kB")
}
