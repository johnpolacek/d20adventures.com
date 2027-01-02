// The textures of the Valkarr riverside at dawn (packages/stage/src/builders/riverwood.ts), cut from CC0 sources.
// Run: node scripts/stage-textures-riverside.mjs <folder>, where the folder holds
//   Moss002/ and LeafSet012/ as ambientCG packs them at 2K, and cards2/ with Poly Haven's nettle_plant and weed_plant_02
//   rendered from the side and from above with their alpha, 768 px square.
// Writes to public/stage/textures:
//   riverside-moss     a pile of moss, its height in the alpha: the `pile` of an `image` material is cut from it
//   riverside-oak      four sprays of oak, two by two, each held by the foot of its twig at the bottom middle
//   riverside-leaf     eight single leaves, 4 by 2, foot at the bottom
//   riverside-rosette  the ends of four small boughs seen from across a clearing, 2 by 2
//   riverside-blade    four leaves of the plants by the water, side by side
//   riverside-bark     an old oak's bark, deep in the cracks, from wood-oak.webp
//   riverside-lichen   five tassels of beard lichen side by side
//   riverside-ivy      two ivy leaves side by side, tip down
//   riverside-stems    clumps of moss stems from the side, four by four
//   riverside-sprig    four tufts of haircap moss side by side, and four stands of its stalks below them
//   riverside-fallen   eight dead oak leaves, four by two
//   riverside-fern     two fronds of lady fern side by side, foot at the bottom
//   riverside-herb     eight woodland herbs, four by two: five from the side, three from above
import path from "node:path"
import sharp from "sharp"

const [src] = process.argv.slice(2)
const OUT = "public/stage/textures"
let seed = 4417
const r = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a) }
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const mix = (a, b, t) => a + (b - a) * t
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const save = (name, img, o = { quality: 88, alphaQuality: 92 }) => img.webp(o).toFile(path.join(OUT, `${name}.webp`)).then((i) => console.log(name, i.width, i.height, Math.round(i.size / 1024) + " KB"))

// ── Moss ─────────────────────────────────────────────────────────────────────
// Blurred round the edges, so the tile still meets itself.
async function soften(grey, N, s) {
  const pad = Math.ceil(s * 3)
  const big = await sharp(grey, { raw: { width: N, height: N, channels: 1 } }).extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: "repeat" }).raw().toBuffer()
  return sharp(big, { raw: { width: N + 2 * pad, height: N + 2 * pad, channels: 1 } }).blur(s).extract({ left: pad, top: pad, width: N, height: N }).extractChannel(0).raw().toBuffer()
}
async function moss() {
  const N = 2048
  const rgb = await sharp(path.join(src, "Moss002/Moss002_2K-JPG_Color.jpg")).resize(N, N).removeAlpha().raw().toBuffer()
  const lum = Buffer.alloc(N * N)
  for (let i = 0; i < N * N; i++) lum[i] = clamp(rgb[i * 3] * 0.35 + rgb[i * 3 + 1] * 0.6 + rgb[i * 3 + 2] * 0.05, 0, 255)
  const [b2, b9, b60] = [await soften(lum, N, 1.1), await soften(lum, N, 9), await soften(lum, N, 60)]
  // Tufts: each a small dome of stems, with a dark gap where it meets the next.
  const C = 44
  const cell = N / C
  const pts = Array.from({ length: C * C }, () => [r(0.1, 0.9), r(0.1, 0.9), r(0.62, 1), r(0.8, 1.2)])
  const H = new Float32Array(N * N)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const [cx, cy] = [Math.floor(x / cell), Math.floor(y / cell)]
    let [d1, d2, tall] = [9, 9, 1]
    // The photograph's own stems push the tufts about, so none has a clean edge.
    const [wx, wy] = [(b2[y * N + x] - b9[y * N + x]) / 70 + (b9[y * N + x] - b60[y * N + x]) / 60, (b9[y * N + ((x + 40) % N)] - b60[y * N + ((x + 40) % N)]) / 46]
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const q = pts[((cx + i + C) % C) + C * ((cy + j + C) % C)]
      const d = Math.hypot(cx + i + q[0] - x / cell + wx, cy + j + q[1] - y / cell + wy) * q[3]
      if (d < d1) { d2 = d1; d1 = d; tall = q[2] } else if (d < d2) d2 = d
    }
    const i = y * N + x
    const fine = clamp(0.5 + (b2[i] - b9[i]) / 58)
    const mid = clamp(0.5 + (b9[i] - b60[i]) / 46)
    const dome = tall * (1 - 0.5 * d1 * d1) * mix(0.72, 1, ss(0, 0.42, d2 - d1))
    H[i] = clamp(0.72 * fine + 0.38 * dome + 0.12 * mid - 0.14)
  }
  const out = Buffer.alloc(N * N * 4)
  const nor = Buffer.alloc(N * N * 3)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x
    const h = H[i]
    // Evened out from place to place, so no patch of the photograph is seen to come round again.
    const even = mix(1, clamp(92 / (b60[i] + 8), 0.6, 1.7), 0.75)
    // The photograph is a lawn's green. This moss is older, and drinks less light.
    const dull = lum[i] * 1.04
    for (let c = 0; c < 3; c++) out[i * 4 + c] = clamp(mix(rgb[i * 3 + c], dull * [1.02, 0.99, 0.6][c], 0.6) * even * mix(0.3, 1.34, h ** 1.15), 0, 255)
    out[i * 4 + 3] = 24 + clamp(h) * 231
    const at = (a, b) => H[((y + b + N) % N) * N + ((x + a + N) % N)]
    const [dx, dy] = [(at(-2, 0) - at(2, 0)) * 1.5, (at(0, 2) - at(0, -2)) * 1.5]
    const l = Math.hypot(dx, dy, 1)
    nor[i * 3] = (dx / l * 0.5 + 0.5) * 255; nor[i * 3 + 1] = (dy / l * 0.5 + 0.5) * 255; nor[i * 3 + 2] = (1 / l * 0.5 + 0.5) * 255
  }
  await save("riverside-moss", sharp(out, { raw: { width: N, height: N, channels: 4 } }).resize(1536, 1536), { quality: 72, alphaQuality: 70 })
  await save("riverside-moss-normal", sharp(nor, { raw: { width: N, height: N, channels: 3 } }).resize(1024, 1024), { quality: 86 })
}

// ── Oak ──────────────────────────────────────────────────────────────────────
// The eight leaves of the sheet, each turned to stand on its stalk, and cut out with a little room.
async function leaves() {
  const dir = path.join(src, "LeafSet012/LeafSet012_2K-PNG_")
  const a = await sharp(`${dir}Opacity.png`).extractChannel(0).raw().toBuffer({ resolveWithObject: true })
  const full = await sharp(`${dir}Color.png`).joinChannel(a.data, { raw: { width: a.info.width, height: a.info.height, channels: 1 } }).png().toBuffer()
  const W = a.info.width
  const k = W / 700
  const box = [[62, 30, 236, 116], [412, 30, 232, 116], [56, 196, 232, 130], [402, 196, 230, 130], [36, 374, 282, 138], [386, 374, 284, 138], [54, 544, 234, 126], [412, 554, 232, 128]]
  return Promise.all(box.map(async ([x, y, w, h]) => {
    const cut = await sharp(full).extract({ left: Math.round(x * k), top: Math.round(y * k), width: Math.round(w * k), height: Math.round(h * k) }).png().toBuffer()
    return sharp(await sharp(cut).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 4 }).png().toBuffer()).rotate(90).png().toBuffer()
  }))
}
// A dead leaf gone back to green: its veins and blemishes stay, and its brown becomes the green it had.
async function green(leaf, tone) {
  const { data, info } = await sharp(leaf).raw().toBuffer({ resolveWithObject: true })
  for (let i = 0; i < data.length; i += 4) {
    const l = (data[i] * 0.5 + data[i + 1] * 0.4 + data[i + 2] * 0.1) / 168
    const q = clamp(l, 0.3, 1.5) ** 1.15
    for (let c = 0; c < 3; c++) data[i + c] = clamp(tone[c] * q, 0, 255)
  }
  return sharp(data, { raw: info }).png().toBuffer()
}
async function put(leaf, x, y, long, turn, light) {
  // The stalk is at the bottom middle of the cut leaf, and lands on x, y.
  const m = await sharp(leaf).metadata()
  const h = Math.max(8, Math.round(long))
  const w = Math.max(6, Math.round((m.width / m.height) * long))
  const P = Math.ceil(Math.hypot(w, h)) + 4
  const square = await sharp({ create: { width: 2 * P, height: 2 * P, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await sharp(leaf).resize(w, h, { fit: "fill" }).modulate({ brightness: light }).png().toBuffer(), left: P - Math.round(w / 2), top: P - h }]).png().toBuffer()
  const spun = await sharp(square).rotate(turn, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer({ resolveWithObject: true })
  return { input: spun.data, left: Math.round(x - spun.info.width / 2), top: Math.round(y - spun.info.height / 2) }
}
// `far` is the same wood from across a clearing: fewer leaves, each twice the size, on a smaller sheet.
async function oak(cut, far = false) {
  const N = 2048
  const Q = N / 2
  const tones = [[74, 104, 44], [88, 116, 48], [62, 92, 46], [104, 124, 52], [70, 98, 40], [96, 110, 44]]
  const dyed = []
  for (const t of tones) for (const l of [0, 2, 3, 4, 5]) dyed.push(await green(cut[l], t))
  const cells = []
  for (let q = 0; q < 4; q++) {
    // A twig that turns a little at every bud, throws side twigs, and ends, as they all do, in a cluster.
    const wood = []
    const on = []
    const grow = (x, y, a, long, wide, depth) => {
      const n = Math.max(3, Math.round(long / 62))
      let [px, py, pa] = [x, y, a]
      for (let i = 0; i < n; i++) {
        pa += r(-13, 13) - (pa - a) * 0.25
        const [nx, ny] = [px + Math.sin((pa * Math.PI) / 180) * (long / n), py - Math.cos((pa * Math.PI) / 180) * (long / n)]
        const w = wide * mix(1, 0.45, i / n)
        wood.push(`<path d="M${px} ${py}L${nx} ${ny}" stroke="rgb(${Math.round(mix(74, 92, r()))},${Math.round(mix(62, 76, r()))},52)" stroke-width="${w}" stroke-linecap="round"/>`)
        if (depth < (far ? 1 : 2) && i > 0 && i < n && r() < (depth ? 0.5 : 0.92)) grow(nx, ny, pa + (i % 2 ? 1 : -1) * r(34, 62), long * mix(0.56, 0.32, i / n) * r(0.8, 1.15), w * 0.62, depth + 1)
        else if (i > 0 && r() < (far ? 0.25 : 0.5)) on.push([nx, ny, pa + (i % 2 ? 1 : -1) * r(40, 75), r(0.66, 0.95)])
        ;[px, py] = [nx, ny]
      }
      const m = Math.round(far ? r(3, 4.4) : r(4, 6.4))
      for (let i = 0; i < m; i++) on.push([px, py, pa + (i - (m - 1) / 2) * (far ? r(42, 62) : r(30, 44)) + r(-9, 9), r(0.72, 1.08)])
    }
    grow(Q / 2, Q - 6, r(-6, 6), Q * 0.66, 11, 0)
    const L = far ? 250 : 148
    // Nothing leaves its own quarter of the sheet.
    const inside = on.filter(([x, y, a, k]) => { const t = (a * Math.PI) / 180; const [ex, ey] = [x + Math.sin(t) * L * k, y - Math.cos(t) * L * k]; return [x, ex].every((v) => v > 30 && v < Q - 30) && [y, ey].every((v) => v > 30 && v < Q - 8) }).sort(() => r(-1, 1))
    const clip = (c) => c.left >= 0 && c.top >= 0
    const back = []
    const front = []
    for (const [i, [x, y, a, k]] of inside.entries()) (i % 5 < 2 ? back : front).push(await put(dyed[Math.floor(r(0, dyed.length))], x, y, L * k, a, i % 5 < 2 ? r(0.5, 0.68) : r(0.84, 1.18)))
    const pad = 220
    const shift = (list) => list.map((c) => ({ ...c, left: c.left + pad, top: c.top + pad })).filter(clip)
    const twigs = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${Q + 2 * pad}" height="${Q + 2 * pad}"><g transform="translate(${pad} ${pad})" fill="none">${wood.join("")}</g></svg>`)
    const sheet = await sharp({ create: { width: Q + 2 * pad, height: Q + 2 * pad, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([...shift(back), { input: twigs, left: 0, top: 0 }, ...shift(front)]).png().toBuffer()
    cells.push({ input: await sharp(sheet).extract({ left: pad, top: pad, width: Q, height: Q }).png().toBuffer(), left: (q % 2) * Q, top: (q >> 1) * Q })
  }
  const whole = await sharp({ create: { width: N, height: N, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(cells).png().toBuffer()
  await bleed(far ? "riverside-oak-far" : "riverside-oak", far ? await sharp(whole).resize(768, 768).png().toBuffer() : whole, [66, 88, 44])
}
// What lies under the clear parts is the plant's own colour, so a far leaf has no dark or pale rim.
async function bleed(name, png, tone) {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true })
  for (let i = 0; i < data.length; i += 4) { const a = data[i + 3] / 255; if (a < 0.98) for (let c = 0; c < 3; c++) data[i + c] = a < 0.02 ? tone[c] : mix(tone[c], data[i + c], ss(0, 0.7, a)) }
  await save(name, sharp(data, { raw: info }), { quality: 86, alphaQuality: 90, exact: true })
}
async function fallen(cut) {
  const [W, H] = [1024, 512]
  const c = []
  for (const [i, l] of cut.entries()) {
    const leaf = await sharp(l).resize(232, 246, { fit: "inside" }).modulate({ saturation: 0.42 }).linear(1.25, -26).png().toBuffer({ resolveWithObject: true })
    c.push({ input: leaf.data, left: (i % 4) * 256 + Math.round((256 - leaf.info.width) / 2), top: (i >> 2) * 256 + 252 - leaf.info.height })
  }
  await bleed("riverside-fallen", await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(c).png().toBuffer(), [120, 78, 44])
}

// ── Fern ─────────────────────────────────────────────────────────────────────
// Lady fern: leaflets cut again into lobes, shortening to the tip and a little to the foot.
async function fern() {
  const [W, H] = [512, 1536]
  const cells = []
  for (let q = 0; q < 2; q++) {
    const body = []
    const mid = (t) => [W / 2 + Math.sin(t * 3.1 + q) * 9 * t, H - 8 - t * (H - 30)]
    const rows = 22
    for (const s of [-1, 1]) for (let i = 0; i < rows; i++) {
      const t = 0.1 + 0.89 * ((i + (s > 0 ? 0.4 : 0)) / rows) ** 0.93
      const long = W * 0.485 * ss(0.03, 0.3, t) ** 0.6 * (1 - ((t - 0.3) / 0.72) ** 2 * (t > 0.3 ? 1 : 0)) * r(0.93, 1.04) + 7
      const a = mix(82, 40, t) * (Math.PI / 180) * s
      const [x, y] = mid(t)
      const n = Math.max(3, Math.round(long / 12))
      const at = (k) => { const b = a * (1 - 0.16 * k); return [x + Math.sin(b) * long * k, y - Math.cos(b) * long * k] }
      const lit = mix(0.78, 1.12, r())
      for (const side of [-1, 1]) for (let j = 0; j < n; j++) {
        const k = (j + 0.5) / n
        const [px, py] = at(k)
        const L = long * 0.128 * (1 - k ** 1.7 * 0.82) + 2.4
        const b = a * (1 - 0.16 * k) + side * 0.98
        const [ex, ey] = [px + Math.sin(b) * L, py - Math.cos(b) * L]
        const w = L * 0.44 + 1.5
        const [nx, ny] = [Math.cos(b) * w, Math.sin(b) * w]
        const g = lit * (side * s > 0 ? 1.08 : 0.86) * mix(0.72, 1.06, k) * r(0.92, 1.08)
        body.push(`<path d="M${px} ${py}Q${px + nx + (ex - px) * 0.45} ${py + ny + (ey - py) * 0.45} ${ex} ${ey}Q${px - nx + (ex - px) * 0.45} ${py - ny + (ey - py) * 0.45} ${px} ${py}Z" fill="rgb(${Math.round(108 * g)},${Math.round(138 * g)},${Math.round(84 * g)})"/>`)
      }
      const [tx, ty] = at(1)
      body.push(`<path d="M${x} ${y}L${tx} ${ty}" stroke="rgb(92,116,66)" stroke-width="2.2"/>`)
    }
    const line = Array.from({ length: 40 }, (_, i) => mid(i / 39).join(" ")).join("L")
    body.push(`<path d="M${line}" stroke="rgb(112,112,70)" stroke-width="6.5" fill="none" stroke-linecap="round"/>`)
    cells.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${body.join("")}</svg>`), left: q * W, top: 0 })
  }
  await bleed("riverside-fern", await sharp({ create: { width: 2 * W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(cells).png().toBuffer(), [64, 96, 58])
}

// ── Herbs ────────────────────────────────────────────────────────────────────
async function herb() {
  const c = []
  const names = ["nettle_plant_medium_a_LOD0-side", "nettle_plant_medium_b_LOD0-side", "nettle_plant_tall_a_LOD0-side", "nettle_plant_tall_b_LOD0-side", "weed_plant_02_c_LOD0-side", "nettle_plant_tall_a_LOD0-top", "nettle_plant_medium_b_LOD0-top", "weed_plant_02_d_LOD0-top"]
  for (const [i, n] of names.entries()) {
    const cut = await sharp(path.join(src, "cards2", `${n}.png`)).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 6 }).png().toBuffer()
    const at = await sharp(cut).resize(i === 2 || i === 3 ? 236 : 248, 500, { fit: i < 4 ? "fill" : "inside" }).png().toBuffer({ resolveWithObject: true })
    const up = i < 5 ? 508 - at.info.height : Math.round((512 - at.info.height) / 2)
    c.push({ input: at.data, left: (i % 4) * 256 + Math.round((256 - at.info.width) / 2), top: (i >> 2) * 512 + up })
  }
  await bleed("riverside-herb", await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(c).png().toBuffer(), [58, 78, 40])
}

// ── Single leaves, and a twig's end of them ─────────────────────────────────
const LEAF = [[70, 100, 50], [82, 114, 54], [58, 88, 50], [94, 118, 58], [64, 96, 48], [84, 104, 52]]
async function leaf(cut) {
  const c = []
  for (const [i, l] of [0, 2, 3, 4, 5, 2, 4, 0].entries()) {
    const one = await sharp(await green(cut[l], LEAF[i % LEAF.length])).resize(226, 248, { fit: "inside" }).png().toBuffer({ resolveWithObject: true })
    c.push({ input: one.data, left: (i % 4) * 256 + Math.round((256 - one.info.width) / 2), top: (i >> 2) * 256 + 254 - one.info.height })
  }
  await bleed("riverside-leaf", await sharp({ create: { width: 1024, height: 512, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(c).png().toBuffer(), [70, 92, 46])
}
// The end of a small bough from across a clearing: three or four twigs, each with a few leaves that stand clear of each
// other, so that sky still shows through once it is a few pixels wide. Those behind are in shade.
async function rosette(cut) {
  const Q = 512
  const cells = []
  const dyed = []
  for (const t of LEAF) for (const l of [0, 2, 3, 4, 5]) dyed.push(await green(cut[l], t))
  for (let q = 0; q < 4; q++) {
    const on = []
    const wood = []
    const a0 = r(0, 360)
    for (let i = 0; i < 5; i++) {
      const way = ((a0 + i * 72 + r(-20, 20)) * Math.PI) / 180
      const [x, y] = [Q + Math.sin(way) * r(74, 128), Q - Math.cos(way) * r(74, 128)]
      wood.push(`<path d="M${Q} ${Q}L${x} ${y}" stroke="rgb(70,62,50)" stroke-width="9" stroke-linecap="round"/>`)
      const b0 = r(0, 360)
      const many = i % 2 ? 4 : 5
      for (let j = 0; j < many; j++) {
        const a = b0 + (j / many) * 360 + r(-16, 16)
        on.push([await put(dyed[Math.floor(r(0, dyed.length))], x, y, r(88, 124), a, j % 2 ? r(0.5, 0.7) : r(1, 1.34)), j % 2])
      }
    }
    on.sort((p, s) => s[1] - p[1])
    const twigs = { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${2 * Q}" height="${2 * Q}">${wood.join("")}</svg>`), left: 0, top: 0 }
    const sheet = await sharp({ create: { width: 2 * Q, height: 2 * Q, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([twigs, ...on.map(([c]) => c)]).png().toBuffer()
    cells.push({ input: await sharp(sheet).extract({ left: Q / 2, top: Q / 2, width: Q, height: Q }).png().toBuffer(), left: (q % 2) * Q, top: (q >> 1) * Q })
  }
  const whole = await sharp({ create: { width: 2 * Q, height: 2 * Q, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(cells).png().toBuffer()
  await bleed("riverside-rosette", await sharp(whole).resize(512, 512).png().toBuffer(), [56, 76, 40])
}
// Four leaves of the plants by the water, foot at the bottom: two toothed like a nettle's, a broad one and a narrow one.
async function blade() {
  const body = []
  const kinds = [[58, 0.34, 15, [66, 98, 54]], [66, 0.3, 13, [76, 106, 56]], [84, 0.42, 9, [70, 104, 60]], [40, 0.36, 18, [82, 108, 62]]]
  for (const [q, [wide, belly, teeth, g]] of kinds.entries()) {
    const x0 = q * 256 + 128
    const half = (t) => wide * (t < belly ? Math.sin((t / belly) * Math.PI * 0.5) ** 0.7 : Math.cos(((t - belly) / (1 - belly)) * Math.PI * 0.5) ** 0.9)
    const y = (t) => 236 - t * 226
    const side = (s) => Array.from({ length: teeth * 2 + 1 }, (_, i) => { const t = i / (teeth * 2); return `${(x0 + s * (half(t) + (i % 2 && t < 0.95 ? 6 : 0))).toFixed(1)} ${(y(t) - (i % 2 ? 5 : 0)).toFixed(1)}` })
    const d = `M${side(-1).join("L")}L${side(1).reverse().join("L")}Z`
    const veins = Array.from({ length: 6 }, (_, i) => [-1, 1].map((s) => { const t = 0.08 + i * 0.14; const e = Math.min(0.97, t + 0.17); return `<path d="M${x0} ${y(t)}Q${x0 + s * half(e) * 0.5} ${y(t + 0.05)} ${x0 + s * half(e) * 0.92} ${y(e)}" stroke="rgb(${g.map((v) => Math.round(v * 0.66)).join(",")})" stroke-width="3" fill="none"/><path d="M${x0} ${y(t) - 5}Q${x0 + s * half(e) * 0.5} ${y(t + 0.05) - 5} ${x0 + s * half(e) * 0.92} ${y(e) - 5}" stroke="rgb(${g.map((v) => Math.round(v * 1.3)).join(",")})" stroke-width="3.5" fill="none"/>` }).join("")).join("")
    body.push(`<path d="M${x0} 255L${x0} 220" stroke="rgb(96,112,66)" stroke-width="7"/><clipPath id="b${q}"><path d="${d}"/></clipPath><path d="${d}" fill="rgb(${g.join(",")})"/><g clip-path="url(#b${q})"><rect x="${x0}" y="0" width="128" height="256" fill="#000" fill-opacity="0.13"/>${veins}<path d="M${x0} 236L${x0} 14" stroke="rgb(138,158,104)" stroke-width="5"/></g>`)
  }
  await bleed("riverside-blade", await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="256">${body.join("")}</svg>`)).png().toBuffer(), [70, 100, 56])
}
// ── Bark ─────────────────────────────────────────────────────────────────────
// The plates of an old oak: long ridges that part and run together, with deep cracks between, over the photograph's own.
async function bark() {
  const N = 1024
  // The clean part of the photograph, there and back across the tile. The rest of it is spotted with lichen.
  const W = Math.round((N / 2) / 0.6)
  const all = await sharp(`${OUT}/wood-oak.webp`).resize(W, N, { fit: "fill" }).removeAlpha().raw().toBuffer()
  const rgb = Buffer.alloc(N * N * 3)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = y * W + Math.min(W - 1, Math.round(W * 0.31) + (x < N / 2 ? x : N - 1 - x)); for (let c = 0; c < 3; c++) rgb[(y * N + x) * 3 + c] = all[q * 3 + c] }
  const lum = Buffer.alloc(N * N)
  for (let i = 0; i < N * N; i++) lum[i] = clamp(rgb[i * 3] * 0.4 + rgb[i * 3 + 1] * 0.45 + rgb[i * 3 + 2] * 0.15, 0, 255)
  const [b1, b7, b50] = [await soften(lum, N, 0.9), await soften(lum, N, 7), await soften(lum, N, 50)]
  // Furrows run the length of the trunk. Each wanders, closes up and opens again, and where two meet they are one for a way.
  const M = 21
  const turns = (y, q) => q.reduce((s, [k, a, f]) => s + a * Math.sin((2 * Math.PI * k * y) / N + f), 0)
  const line = Array.from({ length: M }, (_, i) => ({ x: ((i + r(0.15, 0.85)) / M) * N, go: [[1, r(8, 24), r(0, 7)], [2, r(5, 16), r(0, 7)], [3, r(3, 10), r(0, 7)], [7, r(1, 4), r(0, 7)]], open: [[1, r(0.1, 0.4), r(0, 7)], [3, r(0.1, 0.4), r(0, 7)], [5, r(0.05, 0.25), r(0, 7)]], wide: r(9, 17) }))
  let row = []
  const H = new Float32Array(N * N)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x
    // The photograph's own cracks push the drawn ones about, so their edges are as ragged as its plates.
    const rag = (b7[i] - b50[i]) * 0.16 + (b1[i] - b7[i]) * 0.2
    if (x === 0) row = line.map((l) => ({ x: l.x + turns(y, l.go), k: clamp(0.72 + turns(y, l.open), 0.12, 1), w: l.wide }))
    let ridge = 1
    for (const l of row) { const d = Math.abs((((x + rag - l.x) % N) + 1.5 * N) % N - N / 2); if (d < 30) ridge = Math.min(ridge, mix(1 - 0.88 * l.k, 1, ss(1, l.w * (0.6 + 0.6 * l.k), d))) }
    const tall = 1
    const plate = clamp(0.5 + (b1[i] - b7[i]) / 50 + (b7[i] - b50[i]) / 240)
    H[i] = clamp(ridge * tall * (0.66 + 0.34 * clamp(plate, 0.15, 0.85)) + 0.06 * plate)
  }
  const out = Buffer.alloc(N * N * 3)
  const nor = Buffer.alloc(N * N * 3)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x
    const h = H[i]
    const even = clamp((lum[i] / (mix(b7[i], b50[i], 0.3) + 6)) * 104, 48, 146)
    const k = mix(0.5, 1.08, ss(0.14, 0.72, h))
    for (let c = 0; c < 3; c++) out[i * 3 + c] = clamp(mix(rgb[i * 3 + c] * (104 / (b50[i] + 6)), even * [1.04, 0.99, 0.87][c], 0.86) * k, 0, 255)
    const at = (a, b) => H[((y + b + N) % N) * N + ((x + a + N) % N)]
    const [dx, dy] = [(at(-1, 0) - at(1, 0) + at(-3, 0) - at(3, 0)) * 1.5, (at(0, 1) - at(0, -1) + at(0, 3) - at(0, -3)) * 1.5]
    const l = Math.hypot(dx, dy, 1)
    nor[i * 3] = (dx / l * 0.5 + 0.5) * 255; nor[i * 3 + 1] = (dy / l * 0.5 + 0.5) * 255; nor[i * 3 + 2] = (1 / l * 0.5 + 0.5) * 255
  }
  await save("riverside-bark", sharp(out, { raw: { width: N, height: N, channels: 3 } }), { quality: 84 })
  await save("riverside-bark-normal", sharp(nor, { raw: { width: N, height: N, channels: 3 } }), { quality: 86 })
}
// ── Lichen ───────────────────────────────────────────────────────────────────
// Old man's beard, five tassels side by side: two or three strands, each a thread with fine hairs all down it that
// shorten to a point, and no two of a length.
async function lichen() {
  const [W, H] = [1280, 1024]
  const line = []
  const mark = (x0, y0, x1, y1, w, g) => line.push(`<path d="M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}" stroke="rgb(${Math.round(154 * g)},${Math.round(166 * g)},${Math.round(146 * g)})" stroke-width="${w.toFixed(1)}" stroke-linecap="round"/>`)
  for (let q = 0; q < 5; q++) {
    const many = q % 2 ? 3 : 4
    for (let i = 0; i < many; i++) {
      const long = H * (i === 0 ? r(0.84, 0.97) : r(0.4, 0.76))
      const [mid, wide] = [q * 256 + 128 + [0, -1, 1, r(-0.5, 0.5)][i] * r(34, 52) + r(-8, 8), r(44, 60)]
      const [a, b] = [r(0, 7), r(6, 15)]
      const at = (y) => clamp(mid + Math.sin(y / 130 + a) * b * (y / H) * 2 + Math.sin(y / 41 + a) * 4, q * 256 + 14, q * 256 + 242)
      for (let y = 0; y < long; y += 19) {
        const f = y / long
        mark(at(y), y, at(y + 21), y + 21, mix(8, 4, f), r(0.66, 0.95))
        const L = wide * (0.25 + 0.75 * ss(0, 0.2, f)) * (1 - f) ** 0.55 * (0.72 + 0.28 * Math.sin(y / 23 + a * 3))
        for (const s of [-1, 1]) { const k = L * r(0.6, 1.2); mark(at(y), y, clamp(at(y) + s * k * r(0.5, 0.85), q * 256 + 6, q * 256 + 250), y + k * r(0.55, 1.05), r(4.4, 6), r(0.62, 1.36)) }
      }
    }
  }
  await bleed("riverside-lichen", await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" fill="none">${line.join("")}</svg>`)).resize(640, 512).png().toBuffer(), [140, 148, 118])
}

// ── Ivy, and sprigs of moss ──────────────────────────────────────────────────
// Two ivy leaves, tip down, with pale veins.
async function ivy() {
  const one = (q) => {
    const g = q ? [84, 106, 76] : [64, 92, 64]
    const x0 = q * 256
    const P = [[128, 22], [168, 10], [196, 40], [246, 66], [206, 108], [214, 150], [168, 158], [128, 250], [88, 158], [42, 150], [50, 108], [10, 66], [60, 40], [88, 10]].map(([x, y]) => [x0 + x, y])
    const body = `M${P[0]}` + P.slice(1).concat([P[0]]).map((b, i) => { const a = P[i]; const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const [cx, cy] = [x0 + 128, 100]; const k = i % 2 ? -0.06 : 0.1; return `Q${mx + (mx - cx) * k} ${my + (my - cy) * k} ${b[0]} ${b[1]}` }).join("") + "Z"
    const veins = [[128, 244], [240, 68], [16, 68], [206, 146], [50, 146], [180, 18], [76, 18]].map(([x, y], i) => `<path d="M${x0 + 128} 34Q${x0 + (128 + x) / 2} ${(34 + y) / 2 + 8} ${x0 + x} ${y}" stroke="rgb(146,166,118)" stroke-opacity="0.75" stroke-width="${i < 3 ? 4.5 : 3}" fill="none"/>`).join("")
    const mottle = Array.from({ length: 60 }, () => { const k = r(0.75, 1.3); return `<circle cx="${x0 + r(20, 236)}" cy="${r(14, 236)}" r="${r(6, 24)}" fill="rgb(${g.map((v) => Math.round(v * k)).join(",")})" fill-opacity="0.4"/>` }).join("")
    return `<clipPath id="c${q}"><path d="${body}"/></clipPath><path d="${body}" fill="rgb(${g.join(",")})"/><g clip-path="url(#c${q})">${mottle}${veins}</g>`
  }
  await bleed("riverside-ivy", await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="256">${one(0)}${one(1)}</svg>`)).png().toBuffer(), [56, 84, 50])
}
// Haircap moss: upright stems, each a narrow bottle brush, yellower at the tip. Four tufts side by side, and under them
// four stands of its stalks, each stalk with a brown capsule that nods.
// Moss stems from the side, four clumps by four: thin, bent, dark at the foot and lit at the tip. The bottom four also
// hold up their stalks.
async function stems() {
  const body = []
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const [x0, foot] = [i * 256, (4 - j) * 128]
    const blade = (x, h, lean, w, k, dry) => {
      const at = (t) => [clamp(x + lean * t ** 1.7, x0 + 4, x0 + 252), foot - h * (t - 0.12 * Math.abs(lean / h) * t * t)]
      for (let q = 0; q < 7; q++) {
        const [t0, t1] = [q / 7, (q + 1) / 7]
        const [[ax, ay], [bx, by]] = [at(t0), at(t1)]
        const [u0, u1] = [w * (1 - t0 ** 2 * 0.82), w * (1 - t1 ** 2 * 0.82)]
        const t = (t0 + t1) / 2
        const tone = (dry ? [mix(70, 168, t), mix(58, 140, t), mix(26, 74, t)] : [mix(30, 132, t ** 1.2), mix(40, 150, t ** 1.2), mix(14, 62, t ** 1.2)]).map((v) => Math.round(v * k))
        body.push(`<path d="M${(ax - u0).toFixed(1)} ${(ay + 0.6).toFixed(1)}L${(ax + u0).toFixed(1)} ${(ay + 0.6).toFixed(1)}L${(bx + u1).toFixed(1)} ${by.toFixed(1)}L${(bx - u1).toFixed(1)} ${by.toFixed(1)}Z" fill="rgb(${tone.join(",")})"/>`)
      }
    }
    for (let q = 0; q < 46; q++) { const f = q / 46; blade(x0 + r(10, 246), mix(104, 42, f) * r(0.82, 1.1), r(-34, 34), r(2.4, 3.9), mix(0.62, 1.16, f) * r(0.82, 1.2), r() < 0.08) }
    if (j === 0) for (let q = 0; q < 5; q++) {
      const x = x0 + 34 + q * 46 + r(-14, 14)
      const [h, go, k] = [r(88, 116), r(-16, 16), r(0.85, 1.2)]
      body.push(`<path d="M${x} ${foot}Q${x + go * 0.2} ${foot - h * 0.6} ${x + go} ${foot - h}" stroke="rgb(${Math.round(146 * k)},${Math.round(112 * k)},${Math.round(62 * k)})" stroke-width="3.4" fill="none"/><path d="M${x + go} ${foot - h + 8}L${x + go + Math.sign(go) * 3} ${foot - h - 5}" stroke="rgb(${Math.round(186 * k)},${Math.round(140 * k)},${Math.round(88 * k)})" stroke-width="8" stroke-linecap="round"/>`)
    }
  }
  await bleed("riverside-stems", await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512">${body.join("")}</svg>`)).png().toBuffer(), [66, 78, 28])
}
async function sprig() {
  const body = []
  for (let q = 0; q < 4; q++) {
    for (let i = 0; i < 17; i++) {
      const x = q * 256 + 128 + r(-74, 74)
      const lean = (x - q * 256 - 128) * 0.5 + r(-16, 16)
      const h = r(110, 232) * (1 - Math.abs(x - q * 256 - 128) / 190)
      const k = r(0.72, 1.16)
      for (let j = 0; j < 15; j++) {
        const t = (j + 0.5) / 15
        const [px, py] = [x + lean * t * t, 256 - h * t]
        const L = 19 * (1 - 0.45 * t)
        const tone = [mix(50, 112, t), mix(68, 134, t), mix(30, 62, t)].map((v) => Math.round(v * k))
        for (const s of [-1, 1]) body.push(`<path d="M${px} ${py}L${px + s * L * 0.62} ${py - L}" stroke="rgb(${tone.join(",")})" stroke-width="4.6" stroke-linecap="round"/>`)
      }
    }
    for (let i = 0; i < 6; i++) {
      const x = q * 256 + 128 + (i - 2.5) * 30 + r(-10, 10)
      const [h, go, k] = [r(120, 226), r(-22, 22), r(0.8, 1.2)]
      const [tx, ty] = [x + go, 512 - h]
      const nod = go < 0 ? -1 : 1
      body.push(`<path d="M${x} 512Q${x + go * 0.2} ${512 - h * 0.6} ${tx} ${ty}" stroke="rgb(${Math.round(112 * k)},${Math.round(92 * k)},${Math.round(54 * k)})" stroke-width="3.4" fill="none"/><path d="M${tx} ${ty + 2}L${tx + nod * 9} ${ty - 20}" stroke="rgb(${Math.round(150 * k)},${Math.round(122 * k)},${Math.round(76 * k)})" stroke-width="8.5" stroke-linecap="round"/>`)
    }
  }
  await bleed("riverside-sprig", await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512">${body.join("")}</svg>`)).png().toBuffer(), [92, 96, 46])
}

const cut = await leaves()
await ivy()
await sprig()
await bark()
await lichen()
await stems()
await leaf(cut)
await rosette(cut)
await blade()
await moss()
await oak(cut)
await fallen(cut)
await fern()
await herb()
