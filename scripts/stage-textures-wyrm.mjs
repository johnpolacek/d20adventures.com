// The Opus 5.6 Dragonbone Inn's textures (public/stage/textures/wyrm-*): CC0 Poly Haven woods turned so the grain runs
// up the picture, and drawn bone, knotwork, rug and harvest banner. No lettering on any of them.
//
//   node scripts/stage-textures-wyrm.mjs <folder of Poly Haven maps> [drawn]
//
// `drawn` makes only the bone, the limewash, the coals and the dusk again.
// The folder holds weathered_brown_planks and wood_table_worn, each as _diff.jpg, _nor_gl.jpg and _arm.jpg.
import path from "node:path"
import sharp from "sharp"

const [, , src, only] = process.argv
if (!src) throw new Error("Name the folder of Poly Haven maps")
const OUT = "public/stage/textures"
const save = (img, name, quality = 88) => img.webp({ quality }).toFile(path.join(OUT, `wyrm-${name}.webp`))
let seed = 23
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + ((b - a) * seed) / 2147483647 }
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

// Lumps that repeat every `px` by `py` cells, so a picture made of them tiles.
function lumps(px, py) {
  const g = Array.from({ length: px * py }, () => rnd(0, 1))
  return (u, v) => {
    const [x, y] = [u * px, v * py]
    const [i, j] = [Math.floor(x), Math.floor(y)]
    const [a, b] = [x - i, y - j].map((t) => t * t * (3 - 2 * t))
    const at = (m, n) => g[(((j + n) % py) + py) % py * px + (((i + m) % px) + px) % px]
    return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b
  }
}
const layered = (px, py, n, fall = 0.5) => {
  const all = Array.from({ length: n }, (_, k) => lumps(px << k, py << k))
  const sum = all.reduce((t, _, k) => t + fall ** k, 0)
  return (u, v) => all.reduce((t, f, k) => t + f(u, v) * fall ** k, 0) / sum
}

// A quarter turn clockwise. A normal's own axes turn with the picture.
async function turned(file, normal = false, roll = 0) {
  const { data, info } = await sharp(path.join(src, file)).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const n = info.width
  const out = Buffer.alloc(n * n * 3)
  const shift = Math.round(roll * n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const from = (((y + shift) % n) * n + x) * 3
    const to = (x * n + (n - 1 - y)) * 3
    const [r, g, b] = [data[from], data[from + 1], data[from + 2]]
    if (normal) { out[to] = g; out[to + 1] = 255 - r; out[to + 2] = b }
    else { out[to] = r; out[to + 1] = g; out[to + 2] = b }
  }
  return sharp(out, { raw: { width: n, height: n, channels: 3 } })
}

// The map of slopes for a height field that repeats, green up.
function slopes(h, n, deep) {
  const out = Buffer.alloc(n * n * 3)
  const at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)]
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * deep
    const dy = (at(x, y + 1) - at(x, y - 1)) * deep
    const l = Math.hypot(dx, dy, 1)
    out.set([(dx / l) * 127 + 128, (dy / l) * 127 + 128, (1 / l) * 127 + 128].map(Math.round), (y * n + x) * 3)
  }
  return sharp(out, { raw: { width: n, height: n, channels: 3 } })
}

// Old bone: fibres running up it, pores in patches, long checks, and the brown that a century of smoke puts in them.
async function bone(n) {
  const [broad, blotch, fibre, fine] = [layered(3, 2, 4), layered(9, 6, 5, 0.6), layered(56, 5, 3, 0.6), layered(150, 14, 2)]
  const h = new Float32Array(n * n)
  const mark = new Float32Array(n * n)
  // Checks: short cracks that follow the fibre and wander.
  for (let k = 0; k < 20; k++) {
    let [x, y] = [rnd(0, n), rnd(0, n)]
    const long = rnd(0.05, 0.3) * n
    const wide = rnd(0.5, 1.4)
    for (let t = 0; t < long; t += 0.7) {
      const f = Math.sin((t / long) * Math.PI) ** 0.6
      x += rnd(-0.55, 0.55) + Math.sin(t * 0.05 + k) * 0.22
      y += 0.7
      const w = Math.ceil(wide * f + 1)
      for (let a = -w; a <= w; a++) for (let b = -1; b <= 1; b++) {
        const q = clamp(1.1 - Math.abs(a) / (wide * f + 0.4))
        const i = ((Math.floor(y + b) % n + n) % n) * n + ((Math.floor(x + a) % n + n) % n)
        mark[i] = Math.max(mark[i], q)
      }
    }
  }
  for (let k = 0; k < 4200; k++) {
    const [x, y] = [rnd(0, n), rnd(0, n)]
    if (blotch(x / n, y / n) < 0.53) continue
    const r = rnd(0.6, 1.7)
    for (let a = -3; a <= 3; a++) for (let b = -5; b <= 5; b++) {
      const q = clamp(1.2 - Math.hypot(a / r, b / (r * 1.4)))
      const i = ((Math.floor(y + b) % n + n) % n) * n + ((Math.floor(x + a) % n + n) % n)
      mark[i] = Math.max(mark[i], q * 0.8)
    }
  }
  const px = Buffer.alloc(n * n * 3)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const [u, v, i] = [x / n, y / n, y * n + x]
    const [B, S, F, f] = [broad(u, v), blotch(u, v), fibre(u, v), fine(u, v)]
    h[i] = S * 0.6 + F * 0.16 + f * 0.07 - mark[i] * 0.6
    const stain = clamp(step(0.44, 0.72, B) * 0.55 + step(0.5, 0.75, S) * 0.35 + step(0.52, 0.8, F) * 0.1)
    const dark = clamp(mark[i] * 0.6)
    const k = 0.91 + 0.12 * f
    const mix = (a, b, c) => ((a * (1 - stain) + b * stain) * k) * (1 - dark) + c * dark
    px.set([mix(222, 158, 46), mix(202, 118, 28), mix(166, 74, 16)].map((c) => Math.round(clamp(c, 0, 255))), i * 3)
  }
  await save(sharp(px, { raw: { width: n, height: n, channels: 3 } }), "bone", 90)
  await save(slopes(h, n, 4), "bone-normal", 92)
}

// One strand of an interlace, drawn over and under itself. `cross` says which passes go over.
const strand = (d, wide, tone, edge) => `<path d="${d}" fill="none" stroke="${edge}" stroke-width="${wide + 9}" stroke-linecap="butt"/><path d="${d}" fill="none" stroke="${tone}" stroke-width="${wide}" stroke-linecap="butt"/><path d="${d}" fill="none" stroke="#00000055" stroke-width="2.5"/>`
// A plait of three along x between y0 and y1, in periods `p` long: each strand is cut into pieces, and the pieces are
// laid in the order that puts each over one and under the next.
function plait(x0, x1, y0, y1, p, wide, tones, edge) {
  const [mid, amp] = [(y0 + y1) / 2, (y1 - y0) / 2 - wide / 2 - 5]
  const at = (s, x) => mid + Math.sin(((x - x0) / p) * Math.PI * 2 + (s * Math.PI * 2) / 3) * amp
  const parts = []
  const cut = p / 12
  for (let s = 0; s < 3; s++)
    for (let x = x0 - p; x < x1 + p; x += cut) {
      let d = ""
      for (let t = -0.12; t <= 1.121; t += 0.155) d += `${d ? "L" : "M"}${(x + t * cut).toFixed(1)} ${at(s, x + t * cut).toFixed(1)}`
      // Height above the board: over at one crossing, under at the next.
      parts.push([Math.sin(((x + cut / 2 - x0) / p) * Math.PI * 4 + (s * Math.PI * 4) / 3 + 1.2), strand(d, wide, tones[s], edge)])
    }
  return parts.sort((a, b) => a[0] - b[0]).map((q) => q[1]).join("")
}

// Paint worn off a board: what the hands and the smoke took shows the wood.
async function worn(svg, w, h, ground, keep) {
  const base = await sharp(ground).resize(w, h, { fit: "cover" }).removeAlpha().raw().toBuffer()
  const paint = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer()
  const [flake, scuff, dirt] = [layered(26, 12, 5, 0.65), layered(60, 3, 3, 0.6), layered(6, 3, 4)]
  const out = Buffer.alloc(w * h * 3)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    const [u, v] = [x / w, y / h]
    const there = (paint[i * 4 + 3] / 255) * step(keep - 0.05, keep + 0.05, flake(u, v) * 0.62 + scuff(u, v) * 0.38)
    const grime = 0.68 + 0.42 * dirt(u, v)
    const grain = (base[i * 3] + base[i * 3 + 1] + base[i * 3 + 2]) / 330
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(clamp((base[i * 3 + c] * (1 - there) + paint[i * 4 + c] * there * (0.55 + 0.45 * grain)) * grime, 0, 255))
  }
  return sharp(out, { raw: { width: w, height: h, channels: 3 } })
}

// The band of knotwork that runs round the room under the beams, a metre and a half to the picture.
async function frieze(w, h) {
  const p = w / 4
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#4a1d14"/>
<rect y="0" width="${w}" height="26" fill="#a8782c"/><rect y="${h - 26}" width="${w}" height="26" fill="#a8782c"/><rect y="26" width="${w}" height="7" fill="#1d120c"/><rect y="${h - 33}" width="${w}" height="7" fill="#1d120c"/>
${plait(0, w, 34, h - 34, p, 26, ["#c79a45", "#7f8a4a", "#d3b784"], "#1f100a")}</svg>`
  const oak = await sharp("public/stage/textures/wood-hewn.jpg").rotate(90).extract({ left: 0, top: 200, width: 1536, height: Math.round((1536 * h) / w) }).modulate({ brightness: 0.75 }).toBuffer()
  await save(await worn(svg, w, h, oak, 0.43), "frieze")
}

// Cloth: every other thread catches the light, and the pile is worn along the middle where people walk.
async function woven(svg, w, h, name, thread, wear) {
  const paint = await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer()
  const [nap, dirt] = [layered(70, 90, 3, 0.6), layered(5, 7, 4)]
  const out = Buffer.alloc(w * h * 3)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3
    const [u, v] = [x / w, y / h]
    const weave = 0.86 + 0.14 * Math.sin((x / thread) * Math.PI) * Math.sin((y / thread) * Math.PI + (Math.floor(x / thread) % 2) * Math.PI)
    const bald = wear * step(0.45, 0.75, dirt(u, v)) * Math.exp(-(((u - 0.5) / 0.32) ** 2))
    const k = weave * (0.7 + 0.5 * nap(u, v)) * (0.72 + 0.4 * dirt(v, u))
    const ground = [118, 98, 72]
    for (let c = 0; c < 3; c++) out[i + c] = Math.round(clamp((paint[i + c] * (1 - bald) + ground[c] * bald) * k, 0, 255))
  }
  await save(sharp(out, { raw: { width: w, height: h, channels: 3 } }), name)
}
const rug = (w, h) => {
  const lozenge = (x, y, r, tone) => `<path d="M${x} ${y - r}L${x + r * 0.72} ${y}L${x} ${y + r}L${x - r * 0.72} ${y}Z" fill="${tone}"/>`
  // Ribs, curled in pairs about a spine: the beast the house is named for.
  const ribs = Array.from({ length: 9 }, (_, k) => {
    const y = h * 0.2 + (k * h * 0.6) / 8
    const r = w * (0.11 + 0.13 * Math.sin(((k + 1) / 10) * Math.PI))
    return [-1, 1].map((s) => `<path d="M${w / 2 + s * 14} ${y}C${w / 2 + s * r} ${y - 50} ${w / 2 + s * r * 1.35} ${y + 20} ${w / 2 + s * r * 0.95} ${y + 74}" fill="none" stroke="#d8c49a" stroke-width="15" stroke-linecap="round"/>`).join("") + lozenge(w / 2, y, 21, "#d8c49a")
  }).join("")
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#25160f"/><rect x="26" y="26" width="${w - 52}" height="${h - 52}" fill="#8d5a22"/><rect x="38" y="38" width="${w - 76}" height="${h - 76}" fill="#3f4a2c"/>
<g>${plait(40, w - 40, 44, 128, 168, 15, ["#c79a45", "#c79a45", "#d8c49a"], "#232a18")}</g><g transform="translate(0 ${h - 172})">${plait(40, w - 40, 44, 128, 168, 15, ["#c79a45", "#c79a45", "#d8c49a"], "#232a18")}</g>
<rect x="38" y="134" width="${w - 76}" height="${h - 268}" fill="#8d5a22"/><rect x="50" y="146" width="${w - 100}" height="${h - 292}" fill="#6e2016"/>
${Array.from({ length: 14 }, (_, k) => lozenge(96, h * 0.13 + (k * h * 0.74) / 13, 30, k % 2 ? "#c79a45" : "#3f4a2c") + lozenge(w - 96, h * 0.13 + (k * h * 0.74) / 13, 30, k % 2 ? "#c79a45" : "#3f4a2c")).join("")}${ribs}</svg>`
}
// The harvest banner: a bound sheaf on moss green, a knotwork hem.
const banner = (w, h) => {
  let ears = ""
  for (let k = 0; k < 17; k++) {
    const a = ((k - 8) / 8) * 0.62
    const [x0, y0] = [w / 2 + a * 60, h * 0.56]
    const [x1, y1] = [w / 2 + Math.sin(a) * h * 0.27, y0 - Math.cos(a) * h * 0.27]
    ears += `<path d="M${w / 2 - a * 150} ${h * 0.72}Q${x0} ${y0} ${x1} ${y1}" fill="none" stroke="#c08f36" stroke-width="7"/>`
    for (let q = 0; q < 6; q++) for (const s of [-1, 1]) {
      const f = 1 - q * 0.052
      const [ex, ey] = [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f]
      ears += `<ellipse cx="${ex}" cy="${ey}" rx="5" ry="13" fill="${q % 2 ? "#dbb35a" : "#c99c42"}" transform="rotate(${(a * 180) / Math.PI + s * 26} ${ex} ${ey}) translate(${s * 7} 0)"/>`
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#39452a"/><rect x="0" width="26" height="${h}" fill="#a8782c"/><rect x="${w - 26}" width="26" height="${h}" fill="#a8782c"/><rect x="26" width="8" height="${h}" fill="#5e1d14"/><rect x="${w - 34}" width="8" height="${h}" fill="#5e1d14"/>
<circle cx="${w / 2}" cy="${h * 0.5}" r="${w * 0.38}" fill="#6e2016"/><circle cx="${w / 2}" cy="${h * 0.5}" r="${w * 0.38}" fill="none" stroke="#c79a45" stroke-width="12"/>${ears}<rect x="${w / 2 - 46}" y="${h * 0.575}" width="92" height="26" rx="10" fill="#7f3b1c" stroke="#d8c49a" stroke-width="4"/>
<rect y="${h * 0.83}" width="${w}" height="${h * 0.17}" fill="#5e1d14"/>${plait(0, w, h * 0.84, h * 0.94, w / 3, 17, ["#c79a45", "#8c9654", "#d8c49a"], "#2a0f0a")}<rect y="${h * 0.955}" width="${w}" height="14" fill="#a8782c"/></svg>`
}

// Limewash: two coats over daub. The top coat has let go in sheets, damp has climbed it and smoke has settled on it,
// with the inns' own lime plaster (plaster-lime.jpg) for its fine grain.
async function limewash(n) {
  const grit = await sharp(path.join(OUT, "plaster-lime.jpg")).resize(n, n).greyscale().raw().toBuffer()
  const mean = grit.reduce((t, c) => t + c, 0) / grit.length
  const [cloud, sheet, rag, stain, damp, pit, run] = [layered(3, 3, 4), layered(5, 4, 6, 0.58), layered(24, 22, 4, 0.6), layered(4, 5, 5, 0.6), layered(7, 6, 5, 0.62), layered(80, 80, 2), layered(34, 3, 4, 0.6)]
  const h = new Float32Array(n * n)
  const crack = new Float32Array(n * n)
  // Hair cracks that wander and fork.
  const split = (x, y, a, long, wide) => {
    for (let t = 0; t < long; t++) {
      a += rnd(-0.22, 0.22)
      x += Math.cos(a)
      y += Math.sin(a)
      const w = wide * (1 - t / long)
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        const k = ((Math.floor(y + j) % n + n) % n) * n + ((Math.floor(x + i) % n + n) % n)
        crack[k] = Math.max(crack[k], clamp(1.15 - Math.hypot(i, j) / (w + 0.35)))
      }
      if (t > 30 && rnd() < 0.006) split(x, y, a + (rnd() < 0.5 ? 0.9 : -0.9), (long - t) * 0.6, w * 0.8)
    }
  }
  for (let k = 0; k < 13; k++) split(rnd(0, n), rnd(0, n), rnd(0, 6.3), rnd(0.1, 0.36) * n, rnd(0.9, 1.7))
  const px = Buffer.alloc(n * n * 3)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const [u, v, i] = [x / n, y / n, y * n + x]
    const g = (grit[i] - mean) / 255
    const lost = sheet(u, v) + (rag(u, v) - 0.5) * 0.16
    const [top, under] = [step(0.585, 0.6, lost), step(0.68, 0.695, lost)]
    const lip = step(0.555, 0.588, lost) * (1 - top)
    const [c, d, w] = [cloud(u, v), step(0.46, 0.74, damp(u, v)), step(0.5, 0.78, stain(u, v))]
    // Bone lime, then the older tan coat, then brown daub.
    const mix = (p, q, t) => p.map((e, j) => e + (q[j] - e) * t)
    let t = mix([206, 192, 168], [178, 160, 132], step(0.35, 0.7, c))
    t = mix(t, [140, 120, 94], top)
    t = mix(t, [90, 74, 58], under)
    t = mix(t, [104, 88, 68], d * 0.62)
    t = mix(t, [64, 52, 42], w * 0.55 * (0.6 + 0.8 * run(u, v)))
    t = mix(t, [214, 200, 176], lip * 0.35)
    const edge = step(0.6, 0.625, lost) * (1 - step(0.625, 0.65, lost))
    const k = (1 + g * 0.95 + (pit(u, v) - 0.5) * 0.12) * (1 - edge * 0.22) * (1 - crack[i] * 0.55)
    px.set(t.map((e) => Math.round(clamp(e * k, 0, 255))), i * 3)
    h[i] = g * 1.5 + c * 1.4 - top * 1.25 - under * 1.5 + (rag(u, v) - 0.5) * (0.5 + top * 1.4) - crack[i] * 0.8
  }
  await save(sharp(px, { raw: { width: n, height: n, channels: 3 } }), "limewash", 86)
  await save(slopes(h, n, 1.5), "limewash-normal", 88)
}
// Charcoal alight: whole faces burn orange, yellow at the heart, between black crust and grey ash.
async function coal(n) {
  const cell = 7
  const seeds = Array.from({ length: cell * cell }, () => [rnd(0.1, 0.9), rnd(0.1, 0.9)])
  const [ash, rough] = [layered(5, 5, 4), layered(20, 20, 3)]
  const px = Buffer.alloc(n * n * 3)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const [u, v] = [x / n, y / n]
    const [fx, fy] = [u * cell + (rough(u, v) - 0.5) * 0.7, v * cell + (rough(v, u) - 0.5) * 0.7]
    let [one, two] = [9, 9]
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const [cx, cy] = [Math.floor(fx) + i, Math.floor(fy) + j]
      const [sx, sy] = seeds[((cy % cell) + cell) % cell * cell + ((cx % cell) + cell) % cell]
      const d = Math.hypot(cx + sx - fx, cy + sy - fy)
      if (d < one) [one, two] = [d, one]
      else if (d < two) two = d
    }
    const gap = two - one
    const live = step(0.47, 0.56, ash(u, v) + (rough(u, v) - 0.5) * 0.16)
    const hot = live * (0.55 + 0.45 * step(0.02, 0.3, gap))
    const core = live * step(0.56, 0.72, ash(u, v)) * step(0.06, 0.3, gap)
    const grey = step(0.5, 0.78, ash(v, u)) * step(0.1, 0.4, gap)
    const base = [16 + grey * 58, 12 + grey * 52, 11 + grey * 48]
    px.set([base[0] + hot * 232, base[1] + hot * 82 + core * 70, base[2] + core * 14].map((c) => Math.round(clamp(c, 0, 255))), (y * n + x) * 3)
  }
  await save(sharp(px, { raw: { width: n, height: n, channels: 3 } }), "coal", 90)
}
// Dusk past the street windows: the last ember of the harvest sun behind the roofs over the way, and rain on the panes.
async function dusk(n) {
  const roofs = `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#131c3a"/><stop offset=".34" stop-color="#27305a"/><stop offset=".52" stop-color="#5a4362"/><stop offset=".64" stop-color="#7d4a4a"/><stop offset=".72" stop-color="#9c6044"/><stop offset="1" stop-color="#5a3a34"/></linearGradient></defs><rect width="${n}" height="${n}" fill="url(#g)"/>
<path d="M0 ${n * 0.74}L${n * 0.13} ${n * 0.6}L${n * 0.27} ${n * 0.76}L${n * 0.33} ${n * 0.76}L${n * 0.33} ${n * 0.66}L${n * 0.37} ${n * 0.66}L${n * 0.37} ${n * 0.71}L${n * 0.52} ${n * 0.55}L${n * 0.68} ${n * 0.75}L${n * 0.86} ${n * 0.64}L${n} ${n * 0.74}L${n} ${n}L0 ${n}Z" fill="#12121c"/>${[[0.47, 0.8], [0.55, 0.8], [0.12, 0.86], [0.84, 0.84]].map(([x, y]) => `<rect x="${x * n}" y="${y * n}" width="${n * 0.036}" height="${n * 0.056}" fill="#e09a48"/>`).join("")}</svg>`
  const { data } = await sharp(Buffer.from(roofs)).blur(n * 0.012).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const out = Buffer.from(data)
  const [cloud, haze] = [layered(3, 7, 5), layered(40, 40, 2)]
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (0.7 + 0.6 * cloud(x / n, y / n)) * (0.92 + 0.16 * haze(x / n, y / n)); for (let c = 0; c < 3; c++) out[(y * n + x) * 3 + c] = Math.round(clamp(data[(y * n + x) * 3 + c] * k, 0, 255)) }
  // Drops, and the tracks of those that ran. Each shows the sky upside down, so its foot is the bright side.
  const drop = (x, y, r, f) => { for (let j = -Math.ceil(r * 1.5); j <= r * 1.5; j++) for (let i = -Math.ceil(r); i <= r; i++) { const q = 1 - Math.hypot(i / r, j / (r * 1.4)); if (q <= 0) continue; const k = (((Math.floor(y + j) % n) + n) % n * n + (((Math.floor(x + i) % n) + n) % n)) * 3; const e = 1 + f * Math.min(1, q * 2.5) * (j / r > 0.1 ? 0.8 : -0.42); for (let c = 0; c < 3; c++) out[k + c] = Math.round(clamp(out[k + c] * e + (j / r > 0.1 ? 9 * f : 0), 0, 255)) } }
  for (let k = 0; k < 900; k++) drop(rnd(0, n), rnd(0, n), rnd(1, 2.6), rnd(0.5, 1))
  for (let k = 0; k < 34; k++) { let [x, y] = [rnd(0, n), rnd(0, n * 0.7)]; const long = rnd(0.06, 0.3) * n; for (let t = 0; t < long; t += 2) { x += rnd(-0.5, 0.5); drop(x, y + t, 1.3, 0.35) } drop(x, y + long, rnd(2.4, 3.8), 1) }
  await save(sharp(out, { raw: { width: n, height: n, channels: 3 } }), "dusk", 88)
}
await limewash(1536)
await dusk(768)
await coal(384)
await bone(1024)
if (only === "drawn") process.exit()

// Thirteen boards to the picture. Its first joint is rolled to the edge, so board k is the strip k/13 to (k+1)/13.
const JOINT = 23.2 / 600
await save((await turned("weathered_brown_planks_diff.jpg", false, JOINT)).resize(1536, 1536), "planks")
await save((await turned("weathered_brown_planks_nor_gl.jpg", true, JOINT)).resize(1536, 1536), "planks-normal", 90)
await save((await turned("weathered_brown_planks_arm.jpg", false, JOINT)).resize(1024, 1024), "planks-arm")
await save((await turned("wood_table_worn_diff.jpg")).resize(1024, 1024), "board")
await save((await turned("wood_table_worn_nor_gl.jpg", true)).resize(1024, 1024), "board-normal", 90)
await save((await turned("wood_table_worn_arm.jpg")).resize(1024, 1024), "board-arm")
await frieze(2048, 320)
await woven(rug(1024, 1536), 1024, 1536, "rug", 3.2, 0.75)
await woven(banner(768, 1152), 768, 1152, "banner", 2.6, 0)
