// The textures of Opus 5.6's Kordavos quays (public/stage/textures/quay-*): worn sandstone with no joints, for blocks cut one
// by one, and the gilded scrollwork of a merchant galleon.
//
//   node scripts/stage-textures-quay.mjs <folder of 1K Poly Haven maps> [only these: slab carving relief ashlar gilt hessian sky]
//
// The folder holds sandstone_cracks_diff.jpg, sandstone_cracks_nor_gl.jpg, the same two of hessian_230, and sunflowers_puresky.jpg, the tonemapped sky
// (CC0).
// The carving is drawn here.
import path from "node:path"
import sharp from "sharp"

const OUT = "public/stage/textures"
const src = process.argv[2]
if (!src) throw new Error("Name the folder of Poly Haven maps")
const only = process.argv.slice(3)
const want = (name) => !only.length || only.includes(name)
const clamp = (v) => Math.min(255, Math.max(0, Math.round(v)))
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const save = async (name, px, W, H, quality) => { const info = await sharp(px, { raw: { width: W, height: H, channels: 3 } }).webp({ quality }).toFile(`${OUT}/${name}.webp`); console.log(name, W, H, Math.round(info.size / 1000) + " kB") }

// Pale worn stone. Its colour is taken nearly out, so each block carries its own.
if (want("slab")) {
  const N = 1024
  const [c, n] = await Promise.all(["diff", "nor_gl"].map((f) => sharp(path.join(src, `sandstone_cracks_${f}.jpg`)).resize(N, N).removeAlpha().raw().toBuffer()))
  let mean = [0, 0, 0]
  for (let i = 0; i < c.length; i++) mean[i % 3] += c[i] / (N * N)
  const px = Buffer.alloc(c.length)
  for (let i = 0; i < c.length; i += 3) {
    const g = (c[i] * 0.3 + c[i + 1] * 0.55 + c[i + 2] * 0.15) / (mean[0] * 0.3 + mean[1] * 0.55 + mean[2] * 0.15)
    const k = 1 + (g - 1) * 1.5
    for (let q = 0; q < 3; q++) px[i + q] = clamp([196, 184, 166][q] * k * (0.8 + 0.2 * (c[i + q] / mean[q])))
  }
  await save("quay-slab", px, N, N, 84)
  await save("quay-slab-normal", n, N, N, 86)
}

// White on black drawn paths, turned to carved and gilded wood `quay-<name>` with its normal map.
async function gild(name, paths, W, H, ground = [70, 38, 22]) {
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#000"/>${paths.join("")}</svg>`)
  const tone = async (s) => (await sharp(svg).blur(s).greyscale().raw().toBuffer({ resolveWithObject: true })).data
  const [a, b, c] = await Promise.all([tone(1.2), tone(5), tone(11)])
  const high = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) high[i] = (a[i] * 0.2 + b[i] * 0.45 + c[i] * 0.35) / 255
  const at = (x, y) => high[((y + H) % H) * W + ((x + W) % W)]
  const wear = await sharp(path.join(src, "sandstone_cracks_diff.jpg")).resize(W, H, { fit: "cover" }).greyscale().raw().toBuffer()
  const [px, nm] = [Buffer.alloc(W * H * 3), Buffer.alloc(W * H * 3)]
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x
    const h = at(x, y)
    const rub = (wear[i] / 150 - 1) * 0.5
    // Gold where it stands up and is handled, brown paint in the ground, and dirt in the angle between.
    const g = step(0.3, 0.52, h + rub * 0.12)
    const dirt = 1 - 0.55 * step(0.16, 0.3, h) * (1 - step(0.34, 0.5, h))
    const gold = [226, 168, 78]
    for (let k = 0; k < 3; k++) px[i * 3 + k] = clamp((ground[k] + (gold[k] - ground[k]) * g) * (0.72 + 0.4 * h + rub * 0.35) * dirt)
    const [dx, dy] = [(at(x + 1, y) - at(x - 1, y)) * 9, (at(x, y + 1) - at(x, y - 1)) * 9]
    const l = Math.hypot(dx, dy, 1)
    nm[i * 3] = clamp((-dx / l) * 127 + 128); nm[i * 3 + 1] = clamp((dy / l) * 127 + 128); nm[i * 3 + 2] = clamp((1 / l) * 127 + 128)
  }
  await save(`quay-${name}`, px, W, H, 88)
  await save(`quay-${name}-normal`, nm, W, H, 90)
}
const drawn = (paths) => ({
  stroke: (d, w) => paths.push(`<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round"/>`),
  leaf: (x, y, a, long, wide) => { const [c, s] = [Math.cos(a), Math.sin(a)]; const p = (u, v) => `${(x + u * c - v * s).toFixed(1)} ${(y + u * s + v * c).toFixed(1)}`; paths.push(`<path d="M${p(0, -wide * 0.16)}C${p(long * 0.3, -wide * 0.75)} ${p(long * 0.75, -wide * 0.6)} ${p(long, 0)}C${p(long * 0.75, wide * 0.6)} ${p(long * 0.3, wide * 0.75)} ${p(0, wide * 0.16)}Z" fill="#fff"/><path d="M${p(long * 0.12, 0)}L${p(long * 0.82, 0)}" stroke="#666" stroke-width="${(wide * 0.16).toFixed(1)}"/>`) },
})

// A running scroll between two beads, 2 to 1 and closing on itself. Leaves curl out of a wave, a rosette sits in each bight.
if (want("carving")) {
  const [W, H] = [1024, 512]
  const paths = []
  const { stroke, leaf } = drawn(paths)
  for (const y of [24, 488]) { stroke(`M-20 ${y}L${W + 20} ${y}`, 16); for (let x = 16; x <= W; x += 32) paths.push(`<circle cx="${x}" cy="${y + (y < 256 ? 23 : -23)}" r="10" fill="#fff"/>`) }
  // Each round takes the stem in on its left and gives it out on its right, so one stem runs the whole way.
  const MID = 256, R = 128
  for (let k = -1; k <= 4; k++) {
    const [x, way] = [k * 256 + 128, k % 2 === 0 ? 1 : -1]
    for (const from of [Math.PI, 0]) {
      let d = ""
      for (let i = 0; i <= 70; i++) { const f = i / 70; const a = from - way * f * 7.4; const q = R - (R - 26) * f ** 0.82; d += `${i ? "L" : "M"}${(x + Math.cos(a) * q).toFixed(1)} ${(MID + Math.sin(a) * q).toFixed(1)}` }
      stroke(d, 19)
      // Leaves springing off the stem into the round.
      for (const [f, l] of [[0.16, 40], [0.3, 34], [0.46, 26]]) { const a = from - way * f * 7.4; const q = R - (R - 26) * f ** 0.82; leaf(x + Math.cos(a) * q, MID + Math.sin(a) * q, a + Math.PI - way * 0.95, l, 17) }
    }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; leaf(x + Math.cos(a) * 6, MID + Math.sin(a) * 6, a, 30, 20) }
    paths.push(`<circle cx="${x}" cy="${MID}" r="9" fill="#fff"/>`)
    // A palmette fills the corner between two rounds, above and below.
    for (const s of [-1, 1]) for (let i = -3; i <= 3; i++) leaf(k * 256, MID + s * 92, (s * Math.PI) / 2 + i * 0.36, 88 - Math.abs(i) * 5, 25)
  }
  await gild("carving", paths, W, H)
}

// Acanthus that fills a whole panel: stems winding into rounds of every size, thick with leaves. 2 to 1, and it closes on
// itself sideways.
if (want("relief")) {
  const [W, H] = [1024, 512]
  const paths = []
  const { stroke, leaf } = drawn(paths)
  let seed = 90210
  const r = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a) }
  const rounds = []
  const gap = (x, y, q) => Math.min(...rounds.map((c) => Math.hypot(Math.min(Math.abs(c.x - x), W - Math.abs(c.x - x)), c.y - y) - c.q - q), 999)
  for (const [q, tries] of [[176, 300], [124, 900], [84, 1600], [54, 2600], [36, 3000]]) for (let i = 0; i < tries; i++) {
    const [x, y] = [r(0, W), r(q * 0.86, H - q * 0.86)]
    if (gap(x, y, q) > -q * 0.05) rounds.push({ x, y, q, way: rounds.length % 2 ? 1 : -1, a: r(0, 6.28) })
  }
  for (const c of rounds) for (const shift of [-W, 0, W]) {
    const x = c.x + shift
    if (x < -c.q - 60 || x > W + c.q + 60) continue
    if (c.q > 30) {
      const turns = c.q > 100 ? 13.4 : c.q > 70 ? 11.2 : 9
      const round = 5.6 / turns
      const on = (f) => { const a = c.a - c.way * f * turns; const q = c.q * (0.82 - 0.62 * Math.max(0, (f - round) / (1 - round)) ** 0.8); return [x + Math.cos(a) * q, c.y + Math.sin(a) * q, a] }
      for (let k = 0; k < 36; k++) { const d = Array.from({ length: 4 }, (_, i) => on((k + i / 3) / 36)).map(([u, v], i) => `${i ? "L" : "M"}${u.toFixed(1)} ${v.toFixed(1)}`).join(""); stroke(d, c.q * 0.11 * (1 - (k / 36) * 0.45)) }
      const many = Math.round(c.q / 6)
      for (let k = 0; k < many; k++) { const f = k / many; const [u, v, a] = on(f * 0.86); leaf(u, v, a - c.way * 0.9, c.q * (0.34 - 0.2 * f), c.q * 0.15); leaf(u, v, a + Math.PI + c.way * 0.7, c.q * (0.3 - 0.16 * f), c.q * 0.12) }
    }
    const petals = c.q > 60 ? 7 : 5
    for (let i = 0; i < petals; i++) leaf(x, c.y, c.a + (i / petals) * Math.PI * 2, c.q * (c.q > 30 ? 0.2 : 1.1), c.q * (c.q > 30 ? 0.13 : 0.55))
  }
  for (const y of [9, H - 9]) stroke(`M-20 ${y}L${W + 20} ${y}`, 14)
  await gild("relief", paths, W, H, [84, 48, 22])
}

// The same stone laid in courses, for walls too far off to cut block by block. 3 m square, 8 courses, each block from its own
// place in the slab and with its own colour, which is what quayside.ts gives the blocks it cuts.
if (want("ashlar")) {
  const [N, M] = [1024, 1024]
  const [c, n] = await Promise.all(["quay-slab", "quay-slab-normal"].map((f) => sharp(`${OUT}/${f}.webp`).removeAlpha().raw().toBuffer()))
  const lin = (v) => (v / 255) ** 2.2
  const out = (v) => clamp(255 * Math.min(1, v) ** (1 / 2.2))
  const TONES = ["#c9b795", "#bba583", "#d3c4a4", "#a99778", "#c4ad86", "#b6a88e", "#d9c8a2"].map((h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16)) * 1.5))
  let seed = 4711
  const r = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a) }
  const blocks = []
  let y = 0
  for (let row = 0; row < 8; row++) {
    const end = row === 7 ? N : Math.round(((row + 1) * N) / 8 + r(-14, 14))
    const cuts = [r(0, 200)]
    while (cuts[cuts.length - 1] < cuts[0] + N - 190) cuts.push(cuts[cuts.length - 1] + r(190, 400))
    if (cuts[cuts.length - 1] > cuts[0] + N - 60) cuts.pop()
    cuts.push(cuts[0] + N)
    for (let i = 0; i + 1 < cuts.length; i++) { const k = r(0.86, 1.08); blocks.push({ x0: Math.round(cuts[i]), x1: Math.round(cuts[i + 1]), y0: Math.round(y), y1: end, tone: TONES[Math.floor(r(0, 6.999))].map((v) => v * k), ox: Math.floor(r(0, N)), oy: Math.floor(r(0, N)), wob: r(0, 9) }) }
    y = end
  }
  const [px, nn] = [Buffer.alloc(N * M * 3), Buffer.alloc(N * M * 3)]
  for (const b of blocks) for (let j = b.y0; j < b.y1; j++) for (let x = b.x0; x < b.x1; x++) {
    const rag = 1.6 * Math.sin(x * 0.09 + b.wob) + 1.6 * Math.sin(j * 0.11 + b.wob * 2)
    const [l, rt, t, d] = [x - b.x0, b.x1 - 1 - x, j - b.y0, b.y1 - 1 - j]
    const near = Math.min(l, rt, t, d) + rag
    const joint = step(1.5, 4.5, near)
    const worn = step(3, 15, near)
    const at = (j * N + (((x % N) + N) % N)) * 3
    const from = ((((j + b.oy) % N) * N) + ((x + b.ox) % N)) * 3
    for (let q = 0; q < 3; q++) px[at + q] = out(lin(c[from + q]) * b.tone[q] * (0.86 + 0.14 * worn) * joint + [0.2, 0.165, 0.12][q] * (1 - joint))
    const tip = (1 - step(2, 9, near)) * 62
    const m = Math.min(l, rt, t, d)
    nn[at] = clamp(n[from] + (m === l ? -tip : m === rt ? tip : 0))
    nn[at + 1] = clamp(n[from + 1] + (m === t ? tip : m === d ? -tip : 0))
    nn[at + 2] = n[from + 2]
  }
  await save("quay-ashlar", px, N, N, 84)
  await save("quay-ashlar-normal", nn, N, N, 84)
}

// Cumulus over the river, from Poly Haven's sunflowers_puresky (CC0), drawn twice the size it stands in the photograph. Its
// tops are brought up into the sun, its bellies stay grey and the gaps go bluer. Laid out as harvest-fair-surfaces.ts reads a
// sky: 45 degrees up, north over south, each half from west to east.
if (want("sky")) {
  const [W, H] = [8192, 4096]
  const top = 900, tall = 1200
  const whole = await sharp(path.join(src, "sunflowers_puresky.jpg"), { limitInputPixels: false }).resize(W, H).removeAlpha().png({ compressionLevel: 1 }).toBuffer()
  const data = await sharp(whole).extract({ left: 0, top, width: W, height: tall }).raw().toBuffer()
  const deg = W / 360
  const at = (az, el, q) => {
    const x = (((az % 360) + 360) % 360) * deg, y = Math.min(tall - 2, Math.max(0, (90 - el) * deg - top))
    const [i, j] = [Math.floor(x), Math.floor(y)], [u, v] = [x - i, y - j]
    const g = (a, b) => data[(b * W + (a % W)) * 3 + q]
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v
  }
  const N = 2048, half = N / 2
  const stops = [[0, 234, 220, 194], [7, 210, 212, 206], [20, 138, 178, 200], [45, 78, 126, 170]]
  const px = Buffer.alloc(N * N * 3)
  for (const [k, mid] of [127, 52].entries()) for (let y = 0; y < half; y++) {
    const el = 45 * (1 - (y + 0.5) / half)
    const s = Math.min(2, stops.findIndex(([e]) => e > el) - 1), [a, b] = [stops[s], stops[s + 1]], t = (el - a[0]) / (b[0] - a[0])
    for (let x = 0; x < N; x++) {
      const F = ((x + 0.5) / N) * 2 - 1, az = Math.sign(F) * 90 * (1.5 - Math.sqrt(2.25 - 2 * Math.abs(F)))
      // Plain sky where the halves meet, and a warm haze along the horizon.
      const show = (1 - step(60, 76, Math.abs(az))) * (0.35 + 0.65 * step(0, 9, el))
      const p = [0, 1, 2].map((q) => at(mid + az / 2, el / 2, q))
      const lum = (p[0] * 0.3 + p[1] * 0.5 + p[2] * 0.2) / 255
      const cloud = 1 - step(0.05, 0.19, (p[2] - p[0]) / Math.max(1, p[2]))
      const lit = step(0.44, 0.86, lum)
      for (let q = 0; q < 3; q++) {
        const clear = a[q + 1] + (b[q + 1] - a[q + 1]) * t
        const body = [116, 126, 142][q] + ([255, 252, 240][q] - [116, 126, 142][q]) * lit
        const open = p[q] * [0.66, 0.89, 1][q]
        px[(((k * half + y) * N) + x) * 3 + q] = clamp(clear + (open + (body - open) * cloud - clear) * show)
      }
    }
  }
  await save("quay-sky", px, N, N, 90)
}

// Sacking for bales and sacks, from Poly Haven's hessian_230 (CC0), its colour evened out so each lot can carry its own.
if (want("hessian")) {
  const N = 512
  const [c, n] = await Promise.all(["diff", "nor_gl"].map((f) => sharp(path.join(src, `hessian_230_${f}.jpg`)).resize(N, N).removeAlpha().raw().toBuffer()))
  let mean = 0
  for (let i = 1; i < c.length; i += 3) mean += c[i] / (N * N)
  const px = Buffer.alloc(c.length)
  for (let i = 0; i < c.length; i += 3) for (let q = 0; q < 3; q++) px[i + q] = clamp([172, 158, 134][q] * (1 + (c[i + 1] / mean - 1) * 2.1))
  await save("quay-hessian", px, N, N, 84)
  await save("quay-hessian-normal", n, N, N, 84)
}

// Old gold leaf over carved wood: softly dented, browned in broad patches, rubbed to the red ground here and there.
if (want("gilt")) {
  const N = 512
  const [c, n] = await Promise.all(["diff", "nor_gl"].map((f) => sharp(path.join(src, `sandstone_cracks_${f}.jpg`)).resize(N, N).removeAlpha().blur(f === "diff" ? 0.6 : 1.6).raw().toBuffer()))
  const px = Buffer.alloc(c.length)
  const [soft, broad] = await Promise.all([5, 14].map((q) => sharp(c, { raw: { width: N, height: N, channels: 3 } }).blur(q).normalise().raw().toBuffer()))
  for (let i = 0; i < c.length; i += 3) {
    const f = c[i + 1] / 165
    const age = 1 - step(0.2, 0.75, soft[i + 1] / 255 * 0.55 + broad[i + 1] / 255 * 0.45)
    const rub = 1 - step(0.8, 0.94, f)
    for (let q = 0; q < 3; q++) { const leaf = [238, 180, 84][q] + ([172, 112, 46][q] - [238, 180, 84][q]) * age * 0.4; px[i + q] = clamp(leaf * (0.9 + 0.12 * f) * (1 - rub * 0.8) + [104, 52, 28][q] * rub * 0.8) }
  }
  await save("quay-gilt", px, N, N, 88)
  await save("quay-gilt-normal", n, N, N, 88)
}
