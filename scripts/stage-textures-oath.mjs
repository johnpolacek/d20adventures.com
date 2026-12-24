// The Opus 5.6 Standing Stones' granite (public/stage/textures/oath-*), from a scan of a real lichened boulder.
//
//   node scripts/stage-textures-oath.mjs <folder of 2K Poly Haven maps>
//
// The folder holds the _diff.jpg and _nor_gl.jpg maps of mossy_rock, jolcham_oak_bark_01 and leafy_grass (CC0). The snow range comes from stage-mountains.mjs.
import path from "node:path"
import sharp from "sharp"

const src = process.argv[2]
if (!src) throw new Error("Name the folder of Poly Haven maps")
const OUT = "public/stage/textures"
const N = 1536
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const a = await sharp(path.join(src, "mossy_rock_diff.jpg")).resize(N, N).removeAlpha().raw().toBuffer()
// How the scan looks with its cracks smoothed over, to fill them from.
const smooth = await sharp(a, { raw: { width: N, height: N, channels: 3 } }).blur(26).raw().toBuffer()
const crack = new Float32Array(N * N)
const out = Buffer.alloc(N * N * 3)
for (let i = 0; i < N * N; i++) {
  const [r, g, b] = [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]
  // The scan's few deep cracks are lifted, or they would read as pen strokes from across the glade.
  const y0 = 0.3 * r + 0.59 * g + 0.11 * b
  const mean = 0.3 * smooth[i * 3] + 0.59 * smooth[i * 3 + 1] + 0.11 * smooth[i * 3 + 2]
  crack[i] = ss(66, 40, y0)
  const y = y0 + (Math.max(y0, mean * 0.72) - y0) * Math.min(1, crack[i] * 1.2)
  // The scan's lichen is a daylight yellow. By moonlight it is silver, with a breath of green, on cool grey stone.
  const lichen = ss(0.12, 0.34, (Math.min(r, g) - b) / Math.max(20, y))
  const stone = 20 + y * 1.05
  const pale = 44 + y * 1.06
  const k = [[0.98, 1, 1.0], [0.97, 1.01, 0.95]]
  for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.min(255, stone * k[0][c] * (1 - lichen) + pale * k[1][c] * lichen)
}
// Crusts of older lichen over it, pale and round with ragged rims, some grown into one another and some gone dark in the
// middle, so a stone still reads as lichened from twenty metres. They wrap.
{
  let q = 733
  const rn = (a = 0, b = 1) => { q = (q * 16807) % 2147483647; return a + ((b - a) * q) / 2147483647 }
  const over = new Float32Array(N * N)
  const dark = new Float32Array(N * N)
  for (let i = 0; i < 520; i++) {
    const [cx, cy, R] = [rn(0, N), rn(0, N), 9 + 62 * rn() ** 3.2]
    const w = Array.from({ length: 5 }, (_, k) => [k * 2 + 3 + Math.floor(rn(0, 3)), rn(0, 6.28), rn(0.04, 0.13)])
    const [much, ring] = [rn(0.35, 0.95), rn() < 0.4 ? rn(0.3, 0.7) : 0]
    for (let y = Math.floor(cy - R * 1.5); y < cy + R * 1.5; y++) for (let x = Math.floor(cx - R * 1.5); x < cx + R * 1.5; x++) {
      const [dx, dy] = [x - cx, y - cy]
      const a = Math.atan2(dy, dx)
      let k = Math.hypot(dx, dy) / R
      for (const [f, ph, m] of w) k += Math.sin(a * f + ph) * m
      if (k > 1.1) continue
      const at = ((((y % N) + N) % N) * N + (((x % N) + N) % N))
      const grit = 0.6 + (a_(x, y) - 118) / 150
      over[at] = Math.max(over[at], ss(1.05, 0.86, k) * much * Math.min(1.15, Math.max(0.15, grit)) * (1 - ring * ss(0.75, 0.3, k)))
      if (ring) dark[at] = Math.max(dark[at], ss(0.6, 0.2, k) * ring * 0.4)
    }
  }
  for (let i = 0; i < N * N; i++) for (const [c, v] of [[0, 206], [1, 214], [2, 192]]) out[i * 3 + c] = (out[i * 3 + c] * (1 - over[i] * 0.9) + v * over[i] * 0.9) * (1 - dark[i])
}
function a_(x, y) { const k = ((((y % N) + N) % N) * N + (((x % N) + N) % N)) * 3; return 0.3 * a[k] + 0.59 * a[k + 1] + 0.11 * a[k + 2] }
await sharp(out, { raw: { width: N, height: N, channels: 3 } }).linear(1.34, -46).webp({ quality: 84 }).toFile(`${OUT}/oath-granite.webp`)
{
  // The cracks are laid flat in the relief as well, a little past their edges.
  const nor = await sharp(path.join(src, "mossy_rock_nor_gl.jpg")).resize(N, N).removeAlpha().raw().toBuffer()
  const wide = await sharp(Buffer.from(crack.map((v) => v * 255)), { raw: { width: N, height: N, channels: 1 } }).blur(7).raw().toBuffer({ resolveWithObject: true })
  for (let i = 0; i < N * N; i++) { const k = Math.min(1, (wide.data[i * wide.info.channels] / 255) * 2.4) * 0.8; for (const [c, v] of [[0, 128], [1, 128], [2, 255]]) nor[i * 3 + c] += (v - nor[i * 3 + c]) * k }
  await sharp(nor, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 88 }).toFile(`${OUT}/oath-granite-normal.webp`)
}

// Old oak bark with its own moss and lichen, cooled for moonlight.
await sharp(path.join(src, "jolcham_oak_bark_01_diff.jpg")).resize(1024, 1024).modulate({ brightness: 1.5, saturation: 0.62 }).webp({ quality: 84 }).toFile(`${OUT}/oath-bark.webp`)
await sharp(path.join(src, "jolcham_oak_bark_01_nor_gl.jpg")).resize(1024, 1024).webp({ quality: 88 }).toFile(`${OUT}/oath-bark-normal.webp`)

// The ground under the turf: a clovered lawn, its fallen leaves turned to more of the same green.
{
  const g = await sharp(path.join(src, "leafy_grass_diff.jpg")).resize(1024, 1024).removeAlpha().raw().toBuffer()
  for (let i = 0; i < g.length; i += 3) {
    const y = 0.3 * g[i] + 0.59 * g[i + 1] + 0.11 * g[i + 2]
    const dry = ss(-6, 14, g[i] - g[i + 1])
    for (const [c, v] of [[0, y * 0.74], [1, y * 1.06], [2, y * 0.42]]) g[i + c] = g[i + c] * (1 - dry) + v * dry * 0.8
  }
  await sharp(g, { raw: { width: 1024, height: 1024, channels: 3 } }).modulate({ saturation: 0.58 }).webp({ quality: 82 }).toFile(`${OUT}/oath-turf.webp`)
  await sharp(path.join(src, "leafy_grass_nor_gl.jpg")).resize(1024, 1024).webp({ quality: 86 }).toFile(`${OUT}/oath-turf-normal.webp`)
}

// Thin night cloud on clear, drawn out along the wind, for a backdrop behind the range. It wraps.
{
  const [W, H] = [2048, 640]
  const p = Array.from({ length: 512 }, () => 0)
  const base = Array.from({ length: 256 }, (_, i) => i)
  let q = 577
  const rn = () => (q = (q * 16807) % 2147483647) / 2147483647
  for (let i = 255; i > 0; i--) { const j = Math.floor(rn() * (i + 1)); [base[i], base[j]] = [base[j], base[i]] }
  for (let i = 0; i < 512; i++) p[i] = base[i & 255]
  // Value noise that repeats every `m` cells across.
  const vn = (x, y, m) => {
    const [i, j] = [Math.floor(x), Math.floor(y)]
    const [u, v] = [ss(0, 1, x - i), ss(0, 1, y - j)]
    const h = (a, b) => p[p[(((a % m) + m) % m) & 255] + (b & 255)] / 255
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v
  }
  const fbm = (x, y, m) => { let [s, a] = [0, 0.5]; for (let o = 0; o < 6; o++) { s += a * vn(x, y + o * 17, m); x *= 2; y *= 2.15; m *= 2; a *= 0.52 } return s }
  const out = Buffer.alloc(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = [(x / W) * 14, (y / H) * 9]
    const bend = fbm(u, v * 0.7 + 40, 14) * 2.2
    const body = ss(0.5, 0.76, fbm(u + bend, v + bend * 0.9, 14))
    const strand = ss(0.3, 0.72, fbm(u * 2 + bend * 2.4, v * 5 + bend * 3, 28))
    const edge = ss(0, 0.18, y / H) * ss(1, 0.82, y / H)
    const a = body * (0.35 + 0.65 * strand) * edge
    const k = (y * W + x) * 4
    const lit = 0.72 + 0.5 * strand
    out[k] = 104 * lit; out[k + 1] = 128 * lit; out[k + 2] = 160 * lit; out[k + 3] = 150 * a
  }
  await sharp(out, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 80, alphaQuality: 80 }).toFile(`${OUT}/oath-clouds.webp`)
}

// Four tufts in a row: two of deep turf, one gone to seed, one of clover and herb. Clear pixels keep a blade's green.
let seed = 91
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + ((b - a) * seed) / 2147483647 }
const G = 512
const TONES = [["#263322", "#74906a"], ["#212f1f", "#5d7d58"], ["#2a3622", "#90a67a"], ["#242f20", "#9aa67e"], ["#1c2a1b", "#4c6c49"]]
const defs = TONES.map(([a, b], i) => `<linearGradient id="g${i}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}" stop-opacity="1"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join("")
const blade = (x, tall, lean, w, tone) => {
  const [tx, ty] = [x + lean, G - tall]
  const [mx, my] = [x + lean * rnd(-0.1, 0.3), G - tall * rnd(0.55, 0.8)]
  return `<path fill="url(#g${tone})" d="M${x - w} ${G}Q${mx - w * 0.8} ${my} ${tx} ${ty}Q${mx + w * 0.8} ${my} ${x + w} ${G}Z"/>`
}
function tuft(kind) {
  const parts = []
  const n = kind === 2 ? 34 : 64
  for (let i = 0; i < n; i++) {
    const x = G / 2 + (rnd() + rnd() - 1) * G * 0.4
    const out = (x - G / 2) / (G / 2)
    const tall = kind === 2 ? rnd(200, 470) : (1 - out * out * 0.5) * rnd(150, kind ? 380 : 440)
    parts.push([tall, blade(x, tall, out * rnd(10, 130) + rnd(-120, 120), kind === 2 ? rnd(2.2, 4.4) : rnd(3, 6.4), Math.floor(rnd(0, kind === 2 ? 4.99 : 4.2)) % 5)])
  }
  if (kind === 2) for (let i = 0; i < 9; i++) {
    const [x, tall, lean] = [G / 2 + rnd(-130, 130), rnd(380, 495), rnd(-70, 70)]
    let s = blade(x, tall, lean, 1.8, 3)
    for (let k = 0; k < 26; k++) { const t = k / 26; s += `<ellipse cx="${x + lean * (0.74 + 0.26 * t) + rnd(-13, 13) * (1 - t)}" cy="${G - tall * (0.74 + 0.27 * t)}" rx="1.7" ry="4.6" fill="#8f9678"/>` }
    parts.push([tall, s])
  }
  if (kind === 3) for (let i = 0; i < 46; i++) {
    const [x, y, r] = [G / 2 + rnd(-190, 190), G - rnd(50, 210), rnd(11, 19)]
    let s = `<path d="M${x} ${G}Q${x + rnd(-20, 20)} ${(y + G) / 2} ${x} ${y}" stroke="#34462c" stroke-width="2.4" fill="none"/>`
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + rnd(0, 1); s += `<ellipse cx="${x + Math.cos(a) * r * 0.8}" cy="${y + Math.sin(a) * r * 0.55}" rx="${r * 0.72}" ry="${r * 0.52}" fill="${["#4d6d46", "#5d7d50", "#435f3d"][k]}"/>` }
    parts.push([G - y, s])
  }
  // The tall ones stand behind.
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${G}" height="${G}"><defs>${defs}</defs>${parts.sort((a, b) => b[0] - a[0]).map((q) => q[1]).join("")}</svg>`)
}
const cells = [0, 1, 2, 3].map(tuft)
const px = await sharp({ create: { width: G * 4, height: G, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(cells.map((input, i) => ({ input, left: i * G, top: 0 }))).raw().toBuffer()
for (let i = 0; i < px.length; i += 4) if (px[i + 3] < 255) { const k = px[i + 3] / 255; for (const [c, v] of [[0, 72], [1, 94], [2, 62]]) px[i + c] = v + (px[i + c] - v) * k }
await sharp(px, { raw: { width: G * 4, height: G, channels: 4 } }).webp({ quality: 88, alphaQuality: 92 }).toFile(`${OUT}/oath-grass.webp`)

// Oak leaf at the size it is seen. A scanned spray, laid many times smaller, makes a bough of fine leaves (the first cell
// of a picture laid out like wild-sprays) and four round clumps for the crowns of whole oaks. Backs are dark, fronts light.
{
  const spray = await sharp(`${OUT}/wild-sprays.webp`).metadata()
  const half = spray.width / 2
  const oak = await sharp(`${OUT}/wild-sprays.webp`).extract({ left: 0, top: 0, width: half, height: half }).png().toBuffer()
  const clear = { r: 0, g: 0, b: 0, alpha: 0 }
  // One small spray, its stem at the middle of its own square, turned `a` degrees.
  const small = async (long, a, light, sat) => {
    const one = await sharp(oak).resize(Math.round(long), Math.round(long)).modulate({ brightness: light, saturation: sat }).png().toBuffer()
    const L = Math.round(long)
    return sharp({ create: { width: L * 2, height: L * 2, channels: 4, background: clear } }).composite([{ input: one, left: Math.round(L / 2), top: 0 }]).png().toBuffer().then((b) => sharp(b).rotate(a, { background: clear }).png().toBuffer({ resolveWithObject: true }))
  }
  const lay = async (C, list) => {
    const parts = []
    for (const [x, y, long, a, light] of list) {
      const { data, info } = await small(long, a, light, 0.62)
      const [l, t] = [Math.round(x - info.width / 2), Math.round(y - info.height / 2)]
      const [cl, ct] = [Math.max(0, -l), Math.max(0, -t)]
      const [w, h] = [Math.min(info.width - cl, C - Math.max(0, l)), Math.min(info.height - ct, C - Math.max(0, t))]
      if (w < 2 || h < 2) continue
      parts.push({ input: await sharp(data).extract({ left: cl, top: ct, width: w, height: h }).png().toBuffer(), left: Math.max(0, l), top: Math.max(0, t) })
    }
    return sharp({ create: { width: C, height: C, channels: 4, background: clear } }).composite(parts).png().toBuffer()
  }
  // Clear pixels keep a leaf's green, or every edge is ringed with black.
  const save = async (img, w, h, file) => {
    const px = await img.ensureAlpha().raw().toBuffer()
    for (let i = 0; i < px.length; i += 4) if (px[i + 3] < 255) { const k = px[i + 3] / 255; for (const [c, v] of [[0, 78], [1, 92], [2, 66]]) px[i + c] = v + (px[i + c] - v) * k }
    await sharp(px, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 86, alphaQuality: 92 }).toFile(file)
  }
  const C = 512
  const clump = () => {
    const list = []
    for (let i = 0; i < 62; i++) {
      const k = i / 61
      const [a, q] = [rnd(0, 360), Math.sqrt(rnd()) * lay_(k)]
      const rad = ((a - 90) * Math.PI) / 180
      const [x, y] = [C / 2 + Math.cos(rad) * q * C * 0.36, C / 2 + Math.sin(rad) * q * C * 0.32]
      // Leaves at the top of the clump catch the light.
      const up = 1 - (y - C * 0.12) / (C * 0.76)
      list.push([x, y, rnd(92, 138), a + rnd(-50, 50), (0.42 + 0.62 * k) * (0.72 + 0.62 * up)])
    }
    return lay(C, list)
  }
  function lay_(k) { return 1 - 0.35 * k }
  const cells = [await clump(), await clump(), await clump(), await clump()]
  await save(sharp({ create: { width: C * 2, height: C * 2, channels: 4, background: clear } }).composite(cells.map((input, i) => ({ input, left: (i % 2) * C, top: Math.floor(i / 2) * C }))), C * 2, C * 2, `${OUT}/oath-crown.webp`)
  const bough = async (many) => {
    const list = []
    for (let i = 0; i < many; i++) {
      const t = 0.12 + 0.8 * (i / (many - 1))
      const side = i % 2 ? 1 : -1
      const y = half * (1 - t * 0.82)
      list.push([half / 2 + rnd(-0.03, 0.03) * half + side * half * 0.1 * rnd(0, 1.6) * (1.1 - t), y, half * rnd(0.27, 0.4) * (1.15 - t * 0.35), side * rnd(18, 82) * (1.2 - t) + rnd(-12, 12), rnd(0.62, 1.18)])
    }
    return lay(half, list)
  }
  const [b1, b2] = [await bough(17), await bough(13)]
  const low = await sharp(`${OUT}/wild-sprays.webp`).extract({ left: 0, top: half, width: half * 2, height: half }).png().toBuffer()
  await save(sharp({ create: { width: half * 2, height: half * 2, channels: 4, background: clear } }).composite([{ input: b1, left: 0, top: 0 }, { input: b2, left: half, top: 0 }, { input: low, left: 0, top: half }]), half * 2, half * 2, `${OUT}/oath-sprays.webp`)
}

// The full moon with its seas, among fine stars, for a backdrop 110 degrees across, from 6 to 42 degrees up. The moon
// stands at its middle, 17.4 degrees up, and is drawn a little tall because the picture hangs on a cylinder.
{
  const M = 1024
  const R = M * 0.21
  const seas = [[-0.42, 0.42, 0.3], [-0.12, 0.5, 0.2], [0.22, 0.34, 0.2], [0.36, 0.1, 0.23], [0.62, 0.3, 0.12], [-0.55, 0.05, 0.36], [-0.3, -0.32, 0.17], [-0.05, 0.22, 0.12], [0.55, -0.12, 0.15], [-0.5, -0.4, 0.13]]
  const p = Array.from({ length: 256 }, () => rnd())
  const vn = (x, y) => { const [i, j] = [Math.floor(x), Math.floor(y)]; const [u, v] = [ss(0, 1, x - i), ss(0, 1, y - j)]; const h = (a, b) => p[(((a * 57 + b * 113) % 256) + 256) % 256]; return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v }
  const fbm = (x, y) => { let [s, a] = [0, 0.5]; for (let o = 0; o < 6; o++) { s += a * vn(x, y); x = x * 2.1 + 7; y = y * 2.1 + 3; a *= 0.52 } return s }
  const pits = Array.from({ length: 90 }, () => { const [a, q] = [rnd(0, 6.28), Math.sqrt(rnd()) * 0.94]; return [Math.cos(a) * q, Math.sin(a) * q, 0.008 + 0.04 * rnd() ** 4] })
  const rays = [[-0.12, -0.7, 0.62], [-0.32, 0.12, 0.26]]
  const o = Buffer.alloc(M * M * 4)
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const [x, y] = [(i + 0.5 - M / 2) / R, (M / 2 - j - 0.5) / R]
    const d = Math.hypot(x, y)
    if (d > 1.03) { const k = (j * M + i) * 4; o[k] = 214; o[k + 1] = 226; o[k + 2] = 238; continue }
    const z = Math.sqrt(Math.max(0, 1 - Math.min(1, d) ** 2))
    const warp = (fbm(x * 3 + 5, y * 3) - 0.5) * 0.5
    let dark = 0
    for (const [a, b, r] of seas) dark = Math.max(dark, ss(r * 1.25, r * 0.55, Math.hypot(x - a, y - b) + warp * 0.4))
    let g = 0.93 - 0.44 * dark * (0.75 + 0.5 * fbm(x * 6, y * 6 + 9)) + (fbm(x * 9 + 3, y * 9) - 0.5) * 0.2
    for (const [a, b, r] of pits) { const q = Math.hypot(x - a, y - b) / r; if (q < 1.5) g += q < 0.85 ? -0.07 : 0.1 * ss(1.5, 1, q) }
    for (const [a, b, r] of rays) { const [q, t] = [Math.hypot(x - a, y - b), Math.atan2(y - b, x - a)]; g += 0.16 * ss(r, 0.02, q) * (0.35 + 0.65 * ss(0.35, 0.8, vn(t * 6 + 40, 3))) }
    g *= 0.72 + 0.28 * z ** 0.5
    const k = (j * M + i) * 4
    const c = Math.min(1, Math.max(0, g))
    o[k] = 246 * c; o[k + 1] = 249 * c; o[k + 2] = 250 * c; o[k + 3] = 255 * ss(1.01, 0.985, d)
  }
  const tan = (deg) => Math.tan((deg * Math.PI) / 180)
  const W = 4096
  const per = W / ((110 * Math.PI) / 180)
  const H = Math.round((tan(42) - tan(6)) * per)
  const stars = async (W, H, many, file, moon = []) => {
  const night = Buffer.alloc(W * H * 4)
  for (let i = 0; i < W * H; i++) { night[i * 4] = 205; night[i * 4 + 1] = 220; night[i * 4 + 2] = 240 }
  for (let i = 0; i < many; i++) {
    const [x, y, m] = [Math.floor(rnd(2, W - 2)), Math.floor(rnd(2, H - 2)), rnd() ** 5]
    const a = (60 + 195 * m) * ss(0, 0.45, 1 - y / H)
    night[(y * W + x) * 4 + 3] = Math.max(night[(y * W + x) * 4 + 3], a)
    if (m > 0.2) for (const [u, v, k] of [[1, 0, 0.55], [-1, 0, 0.55], [0, 1, 0.55], [0, -1, 0.55], [1, 1, 0.25], [-1, 1, 0.25], [1, -1, 0.25], [-1, -1, 0.25]]) { const q = ((y + v) * W + x + u) * 4 + 3; night[q] = Math.max(night[q], a * k * Math.min(1, m * 1.6)) }
  }
    await sharp(night, { raw: { width: W, height: H, channels: 4 } }).composite(moon).webp({ quality: 88, alphaQuality: 90 }).toFile(`${OUT}/${file}.webp`)
  }
  // The moon is 3.5 degrees across, a storybook moon, as in the painting.
  const half = ((3.5 / 0.42) * Math.PI) / 180 * per
  const [mw, mh] = [Math.round(half / Math.cos(0.3037)), Math.round(half / Math.cos(0.3037) ** 2)]
  const disc = await sharp(o, { raw: { width: M, height: M, channels: 4 } }).resize(mw, mh, { fit: "fill" }).png().toBuffer()
  const up = Math.round((tan(42) - tan(17.4)) * per)
  await stars(W, H, 2600, "oath-moon", [{ input: disc, left: Math.round((W - mw) / 2), top: Math.round(up - mh / 2) }])
  // The rest of the sky's stars, for the other 252 degrees, up to 56.
  await stars(W, Math.round(((tan(56) - tan(6)) * W) / ((252 * Math.PI) / 180)), 2600, "oath-stars")
  console.log("moon", W, H, mw, mh)
}
