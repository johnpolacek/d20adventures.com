// The relic on the block in Opus 5.6's auction hall (public/stage/textures/auc-map): an old map of a forest and the river
// through it, in a ringed oval on a blue-green ground, with a sign in each corner. Its skin has dried and cracked like a
// river bed, it was folded once, and every edge of it is brown with hands. There is no writing on it. Drawn here from nothing.
//
//   node scripts/stage-textures-auction.mjs [folder to write to]
import path from "node:path"
import sharp from "sharp"

const out = process.argv[2] ?? "public/stage/textures"
const [W, H] = [1536, 1104]
const lerp = (a, b, t) => a + (b - a) * t
const mix = (a, b, t) => a.map((x, i) => lerp(x, b[i], t))
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295 }
const noise = (x, y, seed = 0) => { const [i, j] = [Math.floor(x), Math.floor(y)]; let [u, v] = [x - i, y - j]; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const at = (a, b) => hash(i + a + seed * 131, j + b + seed * 57); return lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), v) }
const fbm = (x, y, octaves, seed = 0) => { let [a, k, t] = [0, 0.5, 0]; for (let o = 0; o < octaves; o++) { a += noise(x, y, seed + o) * k; t += k; k *= 0.5; x *= 2; y *= 2 } return a / t }
let seed = 7
const r = (a = 0, b = 1) => lerp(a, b, hash(seed++, 91))

// How near a crack, and which plate this is: dried skin in plates of two sizes.
const crackle = (x, y, cell, s) => {
  const [qx, qy] = [(x + 58 * (fbm(x / 90, y / 90, 3, s + 3) - 0.5)) / cell, (y + 58 * (fbm(x / 90 + 9, y / 90, 3, s + 5) - 0.5)) / cell]
  const [i, j] = [Math.floor(qx), Math.floor(qy)]
  let [a, b, id] = [9, 9, 0]
  for (let k = -1; k <= 1; k++) for (let q = -1; q <= 1; q++) { const d = Math.hypot(qx - (i + q + 0.1 + 0.8 * hash(i + q + s * 17, j + k)), qy - (j + k + 0.1 + 0.8 * hash(i + q, j + k + s * 29))); if (d < a) { b = a; a = d; id = hash(i + q + 5, j + k + 11) } else if (d < b) b = d }
  return [(b - a) * cell, id]
}

const f = (n) => n.toFixed(1)
const line = (pts, w, more = "") => `<polyline points="${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(" ")}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`
const ring = (x, y, a, b, w, more = "") => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="none" stroke="#fff" stroke-width="${w}" ${more}/>`
const [CX, CY, RX, RY] = [768, 552, 540, 356]
// What is ruled round the outside of it, which shows pale on the painted ground.
function frame() {
  let s = ""
  const box = (d, w) => `<rect x="${d}" y="${d}" width="${W - d * 2}" height="${H - d * 2}" fill="none" stroke="#fff" stroke-width="${w}"/>`
  s += box(58, 5) + box(68, 1.6) + box(112, 1.6) + box(120, 3.4) + box(130, 1.2)
  // A plait of lozenges between the rules.
  const run = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0); const n = Math.round(L / 44); const [dx, dy] = [(x1 - x0) / n, (y1 - y0) / n]; for (let i = 0; i < n; i++) { const [cx, cy] = [x0 + dx * (i + 0.5), y0 + dy * (i + 0.5)]; const [ax, ay, bx, by] = [dx / 2, dy / 2, (-dy / 44) * 17, (dx / 44) * 17]; s += line([[cx - ax, cy - ay], [cx + bx, cy + by], [cx + ax, cy + ay], [cx - bx, cy - by], [cx - ax, cy - ay]], 1.8) + `<circle cx="${f(cx)}" cy="${f(cy)}" r="3.4" fill="#fff"/>` } }
  run(68, 90, W - 68, 90); run(68, H - 90, W - 68, H - 90); run(90, 112, 90, H - 112); run(W - 90, 112, W - 90, H - 112)
  s += ring(CX, CY, RX + 62, RY + 62, 4) + ring(CX, CY, RX + 54, RY + 54, 1.4) + ring(CX, CY, RX + 14, RY + 14, 1.4) + ring(CX, CY, RX + 6, RY + 6, 4.4)
  for (let i = 0; i < 180; i++) { const a = (i / 180) * Math.PI * 2; const [q0, q1] = [i % 5 ? 32 : 18, 52]; s += line([[CX + Math.cos(a) * (RX + q0), CY + Math.sin(a) * (RY + q0)], [CX + Math.cos(a) * (RX + q1), CY + Math.sin(a) * (RY + q1)]], i % 5 ? 1.4 : 3) }
  // A sign in each corner: sun, moon, oak and serpent.
  for (const [k, [x, y]] of [[222, 226], [W - 222, 226], [222, H - 226], [W - 222, H - 226]].entries()) {
    s += ring(x, y, 80, 80, 3.6) + ring(x, y, 72, 72, 1.3) + ring(x, y, 48, 48, 1.3)
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; s += line([[x + Math.cos(a) * 52, y + Math.sin(a) * 52], [x + Math.cos(a + 0.13) * 68, y + Math.sin(a + 0.13) * 68]], 1.6) }
    if (k === 0) { s += ring(x, y, 17, 17, 3); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; s += line([[x + Math.cos(a) * 22, y + Math.sin(a) * 22], [x + Math.cos(a) * (i % 2 ? 32 : 42), y + Math.sin(a) * (i % 2 ? 32 : 42)]], 3) } }
    if (k === 1) s += `<path d="M ${x + 10} ${y - 34} A 36 36 0 1 0 ${x + 10} ${y + 34} A 27 27 0 1 1 ${x + 10} ${y - 34}" fill="#fff"/>`
    if (k === 2) { s += line([[x, y + 38], [x, y - 6]], 5); for (const [e, h, L] of [[-1, 8, 26], [1, 8, 26], [-1, -4, 22], [1, -4, 22], [-1, -14, 12], [1, -14, 12]]) s += line([[x, y + h + 6], [x + e * L * 0.6, y + h - 8], [x + e * L, y + h - 18]], 3) + `<circle cx="${x + e * L}" cy="${y + h - 20}" r="7" fill="#fff"/>`; s += `<circle cx="${x}" cy="${y - 28}" r="9" fill="#fff"/>` }
    if (k === 3) s += line(Array.from({ length: 60 }, (_, i) => { const t = i / 59; const a = t * Math.PI * 4.6; const q = lerp(38, 5, t); return [x + Math.cos(a) * q, y + Math.sin(a) * q] }), 5) + `<circle cx="${x + 39}" cy="${y}" r="6" fill="#fff"/>`
  }
  return s
}
// The country itself, in brown ink.
function country() {
  let s = ""
  const inside = (x, y, k = 0.93) => ((x - CX) / (RX * k)) ** 2 + ((y - CY) / (RY * k)) ** 2 < 1
  const wander = (pts, n, amp) => { const p = []; for (let i = 0; i + 1 < pts.length; i++) for (let j = 0; j < n; j++) { const t = j / n; p.push([lerp(pts[i][0], pts[i + 1][0], t) + amp * (fbm(i * 3 + t * 5, 2, 3, 40) - 0.5), lerp(pts[i][1], pts[i + 1][1], t) + amp * (fbm(i * 3 + t * 5, 8, 3, 44) - 0.5)]) } return p.filter(([x, y]) => inside(x, y, 0.985)) }
  // A coast down the left with the sea ruled in behind it, and one long river to it out of the hills.
  const coast = wander([[470, 210], [520, 300], [430, 380], [470, 470], [390, 560], [450, 650], [420, 760], [500, 880]], 30, 90)
  s += line(coast, 5); for (const k of [1, 2, 3]) s += line(coast.map(([x, y]) => [x - 13 * k, y + 2 * k]), 2.4 - k * 0.5, k > 1 ? 'stroke-dasharray="26 9"' : "")
  const river = wander([[455, 600], [560, 590], [640, 660], [760, 620], [850, 520], [960, 500], [1040, 400], [1150, 370]], 26, 80)
  s += line(river, 6) + line(wander([[850, 522], [880, 640], [980, 720], [1040, 820]], 26, 70), 3.6) + line(wander([[640, 660], [650, 780], [720, 880]], 24, 60), 3)
  const hill = (x, y, h) => { s += line([[x - h * 0.8, y], [x - h * 0.2, y - h * 0.85], [x, y - h], [x + h * 0.3, y - h * 0.6], [x + h * 0.85, y]], 3.4); for (let i = 1; i < 5; i++) s += line([[x + h * 0.06 * i + 2, y - h + h * 0.2 * i], [x + h * (0.1 + 0.12 * i), y - h * 0.1 * (5 - i) * 0.6]], 1.6) }
  for (const [x0, y0, x1, y1, n] of [[1010, 330, 1240, 470, 11], [980, 270, 1130, 330, 6], [560, 300, 760, 260, 6]]) for (let i = 0; i < n; i++) { const t = i / (n - 1); hill(lerp(x0, x1, t) + r(-22, 22), lerp(y0, y1, t) + r(-26, 26), r(30, 52)) }
  // The forest, thick about one clearing with nothing in it but a ring.
  const HEART = [900, 690]
  for (let i = 0; i < 230; i++) { const [a, q] = [r(0, 6.283), 70 + 190 * Math.sqrt(r())]; const [x, y] = [HEART[0] + Math.cos(a) * q * 1.35, HEART[1] + Math.sin(a) * q * 0.72]; if (!inside(x, y, 0.94)) continue; const h = r(8, 13); s += line([[x, y + h], [x, y]], 2) + `<circle cx="${f(x)}" cy="${f(y - 4)}" r="${f(h * 0.72)}" fill="none" stroke="#fff" stroke-width="2.2"/>` }
  s += ring(HEART[0], HEART[1], 26, 18, 4) + ring(HEART[0], HEART[1], 40, 28, 1.8) + `<circle cx="${HEART[0]}" cy="${HEART[1]}" r="6" fill="#fff"/>`
  s += line(wander([[470, 470], [600, 480], [700, 540], [790, 700], [860, 690]], 26, 60), 3, 'stroke-dasharray="4 13"')
  // A wind rose, out at sea.
  const [wx, wy] = [345, 455]; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; const q = i % 4 ? (i % 2 ? 22 : 34) : 58; s += line([[wx, wy], [wx + Math.cos(a) * q, wy + Math.sin(a) * q]], i % 4 ? 1.4 : 3.2) } s += ring(wx, wy, 18, 18, 2)
  return s
}
const mask = async (body) => (await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#000"/>${body}</svg>`)).greyscale().raw().toBuffer())

const [pale, ink] = [await mask(frame()), await mask(country())]
const px = Buffer.alloc(W * H * 3)
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x
  const oval = Math.hypot((x - CX) / RX, (y - CY) / RY)
  const edge = Math.min(x, y, W - x, H - y)
  const broad = fbm(x / 210, y / 210, 4, 1)
  const fine = fbm(x / 7, y / 7, 3, 9)
  const fibre = noise(x / 34, y / 2.2, 21) * 0.5 + noise(x / 2.4, y / 40, 22) * 0.5
  let c = mix([128, 101, 82], [190, 162, 138], step(0.3, 0.68, broad))
  c = c.map((v) => v * (0.86 + 0.16 * fine + 0.08 * fibre))
  // The painted ground, rubbed through to the skin wherever hands have been.
  const paint = step(1.016, 1.028, oval) * step(56, 62, edge) * (oval > 1.103 || oval < 1.035 ? 1 : 0.34)
  const worn = step(0.40, 0.60, fbm(x / 60, y / 60, 4, 31) * 0.6 + fbm(x / 14, y / 14, 3, 35) * 0.4)
  c = mix(c, mix([17, 25, 36], [46, 58, 72], fbm(x / 120, y / 90, 4, 37)), paint * lerp(0.97, 0.36, worn * 0.7))
  // Ruled in dark ink over the skin, and in pale over the paint.
  const drawn = (pale[i] / 255) * lerp(1, 0.25, step(0.52, 0.72, fbm(x / 40, y / 40, 3, 51)))
  c = mix(c, paint > 0.5 ? [160, 140, 116] : [24, 18, 15], drawn * 0.94)
  c = mix(c, [24, 17, 14], (ink[i] / 255) * lerp(0.96, 0.4, step(0.45, 0.7, fbm(x / 55, y / 55, 3, 61))))
  // Dried and cracked: deep in the middle, hair fine at the edge.
  const deep = lerp(0.35, 1, step(1.05, 0.9, oval)) * lerp(0.35, 1, step(0.33, 0.6, fbm(x / 170, y / 170, 3, 71)))
  const heavy = lerp(0.45, 2.1, step(0.3, 0.68, fbm(x / 64, y / 64, 3, 73)))
  const [d1, id] = crackle(x + 46 * (fbm(x / 150, y / 150, 2, 75) - 0.5), y, lerp(46, 84, step(0.35, 0.65, fbm(x / 260, y / 260, 2, 79)) > 0.5 ? 1 : 0), 1)
  const [d2] = crackle(x, y, 23, 2)
  c = c.map((v) => v * lerp(1, lerp(0.86, 1.1, id), deep))
  c = mix(c, [15, 12, 11], step(3.4 * deep * heavy + 0.4, 0.4, d1) * lerp(0.55, 1, deep))
  c = mix(c, [40, 31, 25], step(1.5, 0.2, d2) * 0.55 * deep * step(0.42, 0.6, fbm(x / 80, y / 80, 3, 77)))
  if (d1 < 7 * deep && fbm(x / 13, y / 13, 2, 83) > 0.68) c = mix(c, [58, 45, 34], 0.7)
  // Stains, soot and the brown of its edges.
  c = mix(c, [50, 36, 25], step(0.56, 0.78, fbm(x / 95, y / 95, 4, 91)) * 0.6)
  // Somebody once held a lamp under it.
  c = mix(c, [24, 18, 14], step(1, 0.1, Math.hypot((x - 740) / 330, (y - 250) / 230) + 0.7 * (fbm(x / 80, y / 80, 4, 93) - 0.5)) * 0.5)
  c = mix(c, [40, 27, 17], step(74, 4, edge + 80 * (fbm(x / 60, y / 60, 4, 95) - 0.5)) * 0.62)
  c = mix(c, [16, 11, 8], step(16, 1, edge + 30 * (fbm(x / 34, y / 34, 3, 98) - 0.5)) * 0.7)
  // Folded once down the middle and once across, long ago.
  const [fx, fy] = [Math.abs(x - CX + 3 * (noise(y / 60, 3, 99) - 0.5)), Math.abs(y - CY + 3 * (noise(x / 60, 5, 97) - 0.5))]
  c = c.map((v) => v * (1 - 0.62 * step(5, 0.5, fx)) * (1 - 0.3 * step(46, 0, fx) * (x < CX ? 1 : 0.3)) * (1 + 0.14 * step(14, 5, fx) * step(3, 6, fx)) * (1 - 0.34 * step(3, 0.4, fy)))
  for (let k = 0; k < 3; k++) px[i * 3 + k] = Math.min(255, Math.max(0, Math.round(c[k])))
}
const info = await sharp(px, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 86 }).toFile(path.join(out, "auc-map.webp"))
console.log("auc-map", `${info.width}x${info.height}`, info.size)
