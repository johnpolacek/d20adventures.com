// The Opus 5.6 Harvest Square's textures (public/stage/textures/fair-*), made from CC0 Poly Haven maps and drawn patterns.
//
//   node scripts/stage-textures-fair.mjs <folder of 2K Poly Haven maps> [only,these]
//
// The folder holds <asset>-diff.jpg, -nor.jpg, -arm.jpg and -disp.png, and sky-<asset>.jpg (the tonemapped sky).
// A relief map keeps the normal's x and y in red and green and the height in blue, so a surface needs one lookup for both.
import { writeFile } from "node:fs/promises"
import path from "node:path"
import sharp from "sharp"

const [, , src, only] = process.argv
const OUT = "public/stage/textures"
const want = (name) => !only || only.split(",").includes(name)
const file = (name) => path.join(src, name)
const raw = async (name, size, channels = 3) => {
  const s = sharp(file(name)).resize(size, size, { kernel: "lanczos3" })
  const { data } = await (channels === 1 ? s.greyscale().toColourspace("b-w") : s.removeAlpha().toColourspace("srgb")).raw({ depth: "uchar" }).toBuffer({ resolveWithObject: true })
  return data
}
const save = (data, w, h, channels, name, quality = 86) => sharp(Buffer.from(data.buffer ?? data), { raw: { width: w, height: h, channels } }).webp({ quality, alphaQuality: 90, effort: 4, smartSubsample: true }).toFile(`${OUT}/fair-${name}.webp`)
const clamp = (v, a = 0, b = 255) => Math.min(b, Math.max(a, v))
const mix = (a, b, t) => a + (b - a) * t
const step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
let seed = 7
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

// Tiling value noise and its sums, on a wrapped lattice.
function noise(period, s) {
  seed = s
  const g = Float32Array.from({ length: period * period }, rnd)
  return (u, v) => {
    const x = u * period, y = v * period
    const i = Math.floor(x), j = Math.floor(y)
    const f = x - i, h = y - j
    const a = f * f * (3 - 2 * f), b = h * h * (3 - 2 * h)
    const at = (p, q) => g[(((q % period) + period) % period) * period + (((p % period) + period) % period)]
    return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b)
  }
}
function fbm(period, octaves, s) {
  const layers = Array.from({ length: octaves }, (_, k) => noise(period << k, s + k * 31))
  return (u, v) => layers.reduce((sum, n, k) => sum + n(u, v) * 0.5 ** (k + 1), 0) / (1 - 0.5 ** octaves)
}

async function relief(asset, size, name, tone) {
  const [nor, disp] = await Promise.all([raw(`${asset}-nor.jpg`, size), raw(`${asset}-disp.png`, size, 1)])
  let lo = 255, hi = 0
  const hist = new Uint32Array(256)
  for (const v of disp) hist[v]++
  for (let n = 0, v = 0; v < 256; v++) { n += hist[v]; if (n < disp.length * 0.004) lo = v; if (n < disp.length * 0.996) hi = v }
  const out = new Uint8Array(size * size * 3)
  for (let i = 0; i < disp.length; i++) {
    out[i * 3] = nor[i * 3]
    out[i * 3 + 1] = nor[i * 3 + 1]
    out[i * 3 + 2] = clamp(((disp[i] - lo) / Math.max(1, hi - lo)) * 255)
  }
  await save(out, size, size, 3, name, 90)
  if (tone) {
    const col = await raw(`${asset}-diff.jpg`, size)
    const px = [0, 0, 0]
    for (let i = 0; i < disp.length; i++) {
      px[0] = col[i * 3]; px[1] = col[i * 3 + 1]; px[2] = col[i * 3 + 2]
      tone(px, out[i * 3 + 2] / 255, i)
      col[i * 3] = clamp(px[0]); col[i * 3 + 1] = clamp(px[1]); col[i * 3 + 2] = clamp(px[2])
    }
    await save(col, size, size, 3, name.replace("-relief", ""), 86)
  }
  return out
}

const jobs = {
  // Paving from a scan of old setts. Its height is levelled, every stone is found and numbered, and each stone's own colour is
  // taken out, so the shader can lay the square's browns over it and no two tiles match.
  cobbles: async () => {
    const n = 2048, A = "cobblestone_floor_08"
    const [col, nor, disp] = await Promise.all([raw(`${A}-diff.jpg`, n), raw(`${A}-nor.jpg`, n), raw(`${A}-disp.png`, n, 1)])
    const wrap = (v) => ((v % n) + n) % n
    const blur = (src, r) => {
      let a = Float32Array.from(src)
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 0], [0, 1]]) {
        const b = new Float32Array(n * n)
        for (let q = 0; q < n; q++) {
          const at = (k) => (dx ? q * n + wrap(k) : wrap(k) * n + q)
          let sum = 0
          for (let k = -r; k <= r; k++) sum += a[at(k)]
          for (let k = 0; k < n; k++) { b[at(k)] = sum / (2 * r + 1); sum += a[at(k + r + 1)] - a[at(k - r)] }
        }
        a = b
      }
      return a
    }
    const wide = blur(disp, 110)
    const tall = disp.length ? Float32Array.from(disp, (v, i) => v - wide[i]) : null
    const sorted = Float32Array.from(tall).sort()
    const [lo, hi] = [sorted[Math.floor(n * n * 0.01)], sorted[Math.floor(n * n * 0.985)]]
    const h = Float32Array.from(tall, (v) => clamp((v - lo) / (hi - lo), 0, 1))
    const cut = 0.52
    const calm = blur(h, 3)
    // Every stone, flooded from its crown and grown back out to the middle of the joints.
    const label = new Int32Array(n * n), ox = new Int8Array(n * n), oy = new Int8Array(n * n)
    let count = 0
    const found = []
    for (let i = 0; i < n * n; i++) {
      if (label[i] || calm[i] < cut + 0.07) continue
      const id = ++count, stack = [[i % n, (i / n) | 0]], mine = [i]
      label[i] = id
      while (stack.length) {
        const [x, y] = stack.pop()
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const [X, Y] = [x + dx, y + dy], k = wrap(Y) * n + wrap(X)
          if (label[k] || calm[k] < cut + 0.07) continue
          label[k] = id; ox[k] = Math.floor(X / n); oy[k] = Math.floor(Y / n)
          stack.push([X, Y]); mine.push(k)
        }
      }
      if (mine.length < 1500) for (const k of mine) label[k] = -1
      else found.push(id)
    }
    for (let i = 0; i < n * n; i++) if (label[i] < 0) { label[i] = 0; ox[i] = oy[i] = 0 }
    let edge = []
    for (let i = 0; i < n * n; i++) if (label[i]) edge.push(i)
    while (edge.length) {
      const next = []
      for (const i of edge) {
        const x = i % n, y = (i / n) | 0
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const [X, Y] = [x + dx, y + dy], k = wrap(Y) * n + wrap(X)
          if (label[k]) continue
          label[k] = label[i]; ox[k] = ox[i] + Math.floor(X / n); oy[k] = oy[i] + Math.floor(Y / n)
          next.push(k)
        }
      }
      edge = next
    }
    const nth = new Map(found.map((id, i) => [id, i]))
    const mean = new Float64Array((found.length + 1) * 4)
    const stone = (i) => step(cut - 0.05, cut + 0.07, h[i])
    for (let i = 0; i < n * n; i++) {
      const k = stone(i) > 0.5 ? nth.get(label[i]) : found.length
      for (let q = 0; q < 3; q++) mean[k * 4 + q] += col[i * 3 + q]
      mean[k * 4 + 3]++
    }
    // Low stones come up level with the rest.
    const rise = new Float64Array(found.length), many = new Float64Array(found.length)
    for (let i = 0; i < n * n; i++) if (stone(i) > 0.9) { const k = nth.get(label[i]); rise[k] += h[i]; many[k]++ }
    const out = new Uint8Array(n * n * 3), rel = new Uint8Array(n * n * 3), who = new Uint8Array(n * n * 3)
    for (let i = 0; i < n * n; i++) {
      const own = nth.get(label[i]) * 4, joint = found.length * 4, t = stone(i)
      for (let q = 0; q < 3; q++) {
        const a = col[i * 3 + q] / (mean[own + q] / mean[own + 3]), b = col[i * 3 + q] / (mean[joint + q] / mean[joint + 3])
        out[i * 3 + q] = clamp(118 * mix(b ** 1.15, a ** 1.5, t))
      }
      rel[i * 3] = nor[i * 3]; rel[i * 3 + 1] = nor[i * 3 + 1]
      rel[i * 3 + 2] = clamp(255 * clamp(0.42 + (h[i] - cut) * 0.95 + t * (0.80 - rise[nth.get(label[i])] / many[nth.get(label[i])]) * 0.85, 0, 1))
      who[i * 3] = (nth.get(label[i]) * 97) % 251
      who[i * 3 + 1] = (1 - ox[i]) * 100
      // Pictures are loaded bottom up, so a step down the picture is a step back along the tile.
      who[i * 3 + 2] = (1 + oy[i]) * 100
    }
    console.log("stones", found.length)
    await Promise.all([
      save(rel, n, n, 3, "cobbles-relief", 88),
      save(out, n, n, 3, "cobbles", 84),
      sharp(who, { raw: { width: n, height: n, channels: 3 } }).resize(1024, 1024, { kernel: "nearest" }).webp({ lossless: true }).toFile(`${OUT}/fair-cobbles-ids.webp`),
    ])
  },
  // Two old walls: one flaking to its undercoat, one stained by damp.
  limewash: () => relief("cracked_concrete_wall", 1536, "limewash-relief", () => {}),
  stain: () => sharp(file("concrete_wall_003-diff.jpg")).resize(1024, 1024).webp({ quality: 84 }).toFile(`${OUT}/fair-stain.webp`),
  // Cloth let fall and left to settle, for the folds no drawn line gives: an awning's front, gathered along its rail, and a
  // curtain on rings. The picture holds the whole fold's normal, with how deep it lies in blue. The builders bend their
  // sheets by the coarse one written beside them.
  folds: async () => {
    const settle = ({ W, H, cell, squeeze, ringed, lean, rounds, stiff, s }) => {
      const nx = Math.round(W / cell), ny = Math.round(H / cell) + 1
      const bunch = noise(7, s), fine = noise(31, s + 9)
      // How tightly each stretch of the top is gathered, summed to where it lies along the rail.
      const gap = Array.from({ length: nx }, (_, i) => 1 - squeeze * (0.25 + 1.5 * bunch(i / nx, 0.3) ** 1.5))
      const span = gap.reduce((a, b) => a + b, 0) * cell
      const P = new Float64Array(nx * ny * 3), O = new Float64Array(nx * ny * 3)
      for (let j = 0; j < ny; j++) {
        let x = 0
        for (let i = 0; i < nx; i++) {
          const k = (j * nx + i) * 3
          P[k] = x; P[k + 1] = -j * cell; P[k + 2] = (fine(i / nx, j / ny) - 0.5) * cell * 1.2 + 0.4 * cell * Math.sin((i / nx) * Math.PI * 2 * Math.round(W / (ringed || 0.9)))
          x += gap[i] * cell
        }
      }
      O.set(P)
      const links = []
      const link = (di, dj, k) => { for (let j = 0; j + dj < ny; j++) for (let i = 0; i < nx; i++) { const I = i + di; links.push(j * nx + i, (j + dj) * nx + ((I % nx) + nx) % nx, I >= nx ? 1 : I < 0 ? -1 : 0, Math.hypot(di, dj) * cell, k) } }
      link(1, 0, 1); link(0, 1, 1); link(1, 1, 0.45); link(-1, 1, 0.45); link(2, 0, stiff); link(0, 2, stiff); link(4, 0, stiff * 0.6); link(0, 4, stiff * 0.6)
      const L = Float64Array.from(links)
      const held = (k) => k < nx && (!ringed || (k * cell) % ringed < cell)
      for (let t = 0; t < rounds; t++) {
        const damp = t < rounds * 0.75 ? 0.975 : 0.9
        for (let k = 0; k < nx * ny; k++) {
          if (held(k)) continue
          for (let q = 0; q < 3; q++) {
            const v = (P[k * 3 + q] - O[k * 3 + q]) * damp
            O[k * 3 + q] = P[k * 3 + q]
            P[k * 3 + q] += v + (q === 1 ? -0.0011 : q === 0 ? 0.0011 * lean : 0)
          }
        }
        for (let turn = 0; turn < 14; turn++)
          for (let e = 0; e < L.length; e += 5) {
            const a = L[e] * 3, b = L[e + 1] * 3, wrapped = L[e + 2] * span
            const dx = P[b] + wrapped - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2]
            const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, rest = L[e + 3]
            // Long links only stop the cloth from creasing sharper than canvas can.
            if (rest > cell * 1.6 && d > rest * 0.93) continue
            const wa = held(L[e]) ? 0 : 1, wb = held(L[e + 1]) ? 0 : 1
            if (!(wa + wb)) continue
            const k = ((d - rest) / d / (wa + wb)) * L[e + 4]
            P[a] += dx * k * wa; P[a + 1] += dy * k * wa; P[a + 2] += dz * k * wa
            P[b] -= dx * k * wb; P[b + 1] -= dy * k * wb; P[b + 2] -= dz * k * wb
          }
      }
      return { P, nx, ny, span, H }
    }
    const picture = async (name, { P, nx, ny, span, H }, w, h, reach, NU, NV) => {
      const at = (i, j, q) => { const I = ((i % nx) + nx) % nx, J = clamp(j, 0, ny - 1); return P[(J * nx + I) * 3 + q] + (q ? 0 : ((i - I) / nx) * span) }
      const raws = new Uint8Array(nx * ny * 3)
      let most = 0
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const u = [0, 1, 2].map((q) => at(i + 1, j, q) - at(i - 1, j, q)), v = [0, 1, 2].map((q) => at(i, j - 1, q) - at(i, j + 1, q))
        const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...c) || 1
        const k = (j * nx + i) * 3
        most = Math.max(most, Math.abs(at(i, j, 2)))
        raws[k] = clamp(127.5 + (c[0] / l) * 127.5); raws[k + 1] = clamp(127.5 + (c[1] / l) * 127.5); raws[k + 2] = clamp(127.5 + (at(i, j, 2) / reach) * 127.5)
      }
      await sharp(raws, { raw: { width: nx, height: ny, channels: 3 } }).resize(w, h, { kernel: "cubic", fit: "fill" }).webp({ quality: 92, smartSubsample: true }).toFile(`${OUT}/fair-${name}.webp`)
      const coarse = Buffer.alloc((NU * NV) * 3)
      for (let b = 0; b < NV; b++) for (let a = 0; a < NU; a++) {
        const i = Math.round((a / NU) * nx), j = Math.round((b / (NV - 1)) * (ny - 1))
        const off = [at(i, j, 0) - (i / nx) * span, at(i, j, 1) + (j / (ny - 1)) * H, at(i, j, 2)]
        off.forEach((v, q) => coarse.writeInt8(Math.round(clamp((v / 0.3) * 127, -127, 127)), (b * NU + a) * 3 + q))
      }
      console.log(name, `span ${span.toFixed(2)} deepest ${most.toFixed(3)}`)
      return `export const ${name.toUpperCase()} = { nu: ${NU}, nv: ${NV}, span: ${span.toFixed(3)}, tall: ${H}, data: "${coarse.toString("base64")}" }`
    }
    const front = settle({ W: 6.4, H: 1, cell: 0.025, squeeze: 0.11, ringed: 0, lean: 0.22, rounds: 420, stiff: 0.35, s: 71 })
    const curtain = settle({ W: 4, H: 2.8, cell: 0.035, squeeze: 0.42, ringed: 0.35, lean: 0, rounds: 420, stiff: 0.25, s: 113 })
    const lines = [await picture("valance", front, 1024, 192, 0.16, 128, 13), await picture("curtain", curtain, 1024, 768, 0.2, 96, 14)]
    await writeFile("packages/stage/src/builders/fair-folds.ts", `// Cloth settled by scripts/stage-textures-fair.mjs folds: how far each point of a hanging sheet lies from flat, as signed bytes\n// of 0.3 m, x then y then z, from the rail down. Written by the script.\n${lines.join("\n")}\n`)
  },
  plaster: () => relief("white_rough_plaster", 1024, "plaster-relief", () => {}),
  // The South Gate's masonry, four courses to the tile, and the ground outside it.
  castle: () => relief("large_sandstone_blocks_01", 2048, "castle-relief", () => {}),
  earth: () => relief("dirt_floor", 1024, "earth-relief", () => {}),
  grass: () => sharp(file("leafy_grass-diff.jpg")).resize(1024, 1024).webp({ quality: 84 }).toFile(`${OUT}/fair-grass.webp`),
  brick: () => relief("medieval_red_brick", 1024, "brick-relief", () => {}),
  oak: () => relief("rough_wood", 1024, "oak-relief", () => {}),
  tiles: () => relief("roof_09", 1024, "tiles-relief", () => {}),
  stone: () => relief("medieval_blocks_03", 1024, "stone-relief", () => {}),
  // Canvas over 2 m: folds and creases in red, stains in green, the weave in blue.
  canvas: async () => {
    const n = 1024
    const warpA = fbm(3, 4, 11), warpB = fbm(3, 4, 47), crease = fbm(5, 5, 91), stain = fbm(4, 6, 133), spots = fbm(24, 3, 177), slub = noise(256, 201)
    const out = new Uint8Array(n * n * 3)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = x / n, v = y / n
        const a = warpA(u, v) - 0.5, b = warpB(u, v) - 0.5
        const ridge = 1 - Math.abs(crease(u + a * 0.22, v * 1 + b * 0.22) * 2 - 1)
        const fold = 0.62 * ridge ** 3 + 0.38 * warpA(u + b * 0.1, v)
        const s = stain(u + a * 0.12, v + b * 0.12)
        const mark = 0.75 * s + 0.25 * spots(u, v)
        const weave = 0.5 + 0.25 * Math.sin(u * Math.PI * 2 * 256) * (y % 4 < 2 ? 1 : -1) + 0.35 * (slub(u, v * 0.125) - 0.5) + 0.35 * (slub(u * 0.125, v) - 0.5)
        const i = (y * n + x) * 3
        out[i] = clamp(fold * 255)
        out[i + 1] = clamp(mark * 255)
        out[i + 2] = clamp(weave * 255)
      }
    await save(out, n, n, 3, "canvas", 90)
  },
  // What weather does to plaster, over 3 m: hair cracks in red, where it falls away in green, runs of rain in blue.
  wall: async () => {
    const n = 1024
    const a1 = fbm(4, 5, 311), b1 = fbm(4, 5, 347), fall = fbm(3, 7, 401), bite = fbm(17, 4, 433), run = noise(48, 457), run2 = noise(110, 479), long = fbm(3, 3, 499), where = fbm(3, 3, 521)
    // Cracks part cells of a wrapped, uneven lattice.
    const cells = (k, s) => {
      seed = s
      const pts = Array.from({ length: k * k }, () => [rnd(), rnd()])
      return (u, v) => {
        const x = u * k, y = v * k, i = Math.floor(x), j = Math.floor(y)
        let f1 = 9, f2 = 9
        for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) {
          const [cx, cy] = pts[((((j + q) % k) + k) % k) * k + ((((i + p) % k) + k) % k)]
          const d = Math.hypot(i + p + cx - x, j + q + cy - y)
          if (d < f1) { f2 = f1; f1 = d } else if (d < f2) f2 = d
        }
        return f2 - f1
      }
    }
    const big = cells(4, 557), small = cells(11, 577)
    const out = new Uint8Array(n * n * 3)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = x / n, v = y / n
        const a = a1(u, v) - 0.5, b = b1(u, v) - 0.5
        const [p, q] = [u + a * 0.16, v + b * 0.16]
        const there = step(0.42, 0.62, where(u, v))
        const crack = Math.max((1 - step(0.004, 0.028, big(p, q))) * there, (1 - step(0.004, 0.05, small(p, q))) * step(0.55, 0.72, where(u, v)) * 0.7)
        const gone = 0.8 * fall(u + a * 0.1, v + b * 0.1) + 0.2 * bite(u, v)
        const wet = 0.6 * run(u + a * 0.02, v * 0.0625) + 0.4 * run2(u + a * 0.01, v * (4 / 110))
        const i = (y * n + x) * 3
        out[i] = clamp(crack * 255)
        out[i + 1] = clamp(((gone - 0.2) / 0.6) * 255)
        out[i + 2] = clamp(step(0.38, 0.78, wet * (0.55 + 0.9 * long(u, v))) * 255)
      }
    await save(out, n, n, 3, "wall", 92)
  },
  // Loose straw and chaff over 2 m, drawn strand by strand and wrapped at the edges.
  straw: async () => {
    const n = 2048
    seed = 4242
    const strands = []
    const strand = (x, y, len, a, w) => {
      const bend = (rnd() - 0.5) * len * 0.35
      const dx = Math.cos(a) * len, dy = Math.sin(a) * len
      const mx = x + dx / 2 - Math.sin(a) * bend, my = y + dy / 2 + Math.cos(a) * bend
      const tone = 0.55 + rnd() * 0.45
      const c = [218 * tone, 184 * tone, 116 * tone].map((v) => Math.round(v))
      const d = (ox, oy, k = 0) => `M${(x + ox + k).toFixed(1)} ${(y + oy + k).toFixed(1)}Q${(mx + ox + k).toFixed(1)} ${(my + oy + k).toFixed(1)} ${(x + dx + ox + k).toFixed(1)} ${(y + dy + oy + k).toFixed(1)}`
      for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) {
        if (x + ox < -400 || x + ox > n + 400 || y + oy < -400 || y + oy > n + 400) continue
        strands.push(`<path d="${d(ox, oy, 2.5)}" stroke="#1c120a" stroke-opacity=".5" stroke-width="${w * 1.2}"/><path d="${d(ox, oy)}" stroke="rgb(${c})" stroke-width="${w}"/>`)
      }
    }
    for (let c = 0; c < 46; c++) {
      const cx = rnd() * n, cy = rnd() * n, spread = 60 + rnd() * 240, lean = rnd() * Math.PI
      for (let i = 0, m = 5 + rnd() * 16; i < m; i++) strand(cx + (rnd() - 0.5) * spread * 2, cy + (rnd() - 0.5) * spread * 2, 60 + rnd() * 190, lean + (rnd() - 0.5) * 2.2, 2.2 + rnd() * 3)
    }
    for (let i = 0; i < 900; i++) strand(rnd() * n, rnd() * n, 8 + rnd() * 34, rnd() * Math.PI * 2, 1.6 + rnd() * 2)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" fill="none" stroke-linecap="round">${strands.join("")}</svg>`
    const { data } = await sharp(Buffer.from(svg), { unlimited: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    // Straw colour under the clear parts too, so the mips do not go dark at the edges.
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 8) { data[i] = 168; data[i + 1] = 138; data[i + 2] = 84 }
    await sharp(data, { raw: { width: n, height: n, channels: 4 } }).resize(1024, 1024).webp({ quality: 84, alphaQuality: 90 }).toFile(`${OUT}/fair-straw.webp`)
  },
  // Two painted cloths side by side: a gold sun on blue and a dark tree on orange.
  banners: async () => {
    const [w, h] = [512, 1408]
    seed = 1207
    const blot = (n, c, x0) => Array.from({ length: n }, () => `<ellipse cx="${x0 + rnd() * w}" cy="${rnd() * h}" rx="${20 + rnd() * 90}" ry="${10 + rnd() * 60}" fill="${c}" fill-opacity="${0.02 + rnd() * 0.05}"/>`).join("")
    const rays = Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2, l = i % 2 ? 150 : 196, q = i % 2 ? 0.075 : 0.1
      const at = (t, d) => `${(256 + Math.cos(t) * d).toFixed(1)} ${(470 + Math.sin(t) * d).toFixed(1)}`
      return `<path d="M${at(a - q, 96)}L${at(a, l)}L${at(a + q, 96)}Z"/>`
    }).join("")
    const limbs = [], leaves = []
    const grow = (x, y, a, len, wide, deep) => {
      const [ex, ey] = [x + Math.cos(a) * len, y + Math.sin(a) * len]
      const k = (rnd() - 0.5) * len * 0.3
      limbs.push(`<path d="M${x.toFixed(1)} ${y.toFixed(1)}Q${((x + ex) / 2 + k).toFixed(1)} ${((y + ey) / 2).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}" stroke-width="${wide.toFixed(1)}"/>`)
      if (deep < 4) for (let i = 0; i < 9; i++) leaves.push(`<ellipse cx="${(ex + (rnd() - 0.5) * 62).toFixed(1)}" cy="${(ey + (rnd() - 0.5) * 50).toFixed(1)}" rx="${(8 + rnd() * 8).toFixed(1)}" ry="${(5 + rnd() * 5).toFixed(1)}" transform="rotate(${Math.round(rnd() * 180)} ${ex.toFixed(1)} ${ey.toFixed(1)})"/>`)
      if (!deep) return
      for (const t of deep > 3 ? [-0.75, -0.25, 0.28, 0.78] : [-0.5, 0.46]) grow(ex, ey, a + t + (rnd() - 0.5) * 0.24, len * (0.7 + rnd() * 0.14), wide * 0.6, deep - 1)
    }
    grow(768, 640, -Math.PI / 2, 108, 32, 5)
    const roots = [-120, -62, 58, 116].map((x) => `<path d="M768 610Q${768 + x * 0.25} 655 ${768 + x} 690" stroke-width="17"/>`).join("")
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h}">
      <rect width="${w}" height="${h}" fill="#27456b"/>${blot(60, "#0c1626", 0)}${blot(30, "#8fa9c4", 0)}
      <rect x="26" y="26" width="${w - 52}" height="${h - 52}" fill="none" stroke="#c99a37" stroke-width="13"/>
      <g fill="#d8a53a">${rays}<circle cx="256" cy="470" r="84"/></g><circle cx="256" cy="470" r="70" fill="none" stroke="#7d5516" stroke-width="5"/>
      <g fill="#c99a37"><path d="M60 1010H452V1032H60ZM60 1064H452V1076H60Z"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M${96 + i * 80} 1118l26 40l-26 40l-26 -40Z"/>`).join("")}</g>
      <rect x="${w}" width="${w}" height="${h}" fill="#c2622a"/>${blot(60, "#3a1606", w)}${blot(30, "#f0b070", w)}
      <rect x="${w}" y="1010" width="${w}" height="34" fill="#43502a"/><rect x="${w}" y="1074" width="${w}" height="16" fill="#43502a"/><rect x="${w}" width="26" height="${h}" fill="#43502a"/><rect x="${w * 2 - 26}" width="26" height="${h}" fill="#43502a"/>
      <g fill="none" stroke="#21150d" stroke-linecap="round">${roots}${limbs.join("")}</g><g fill="#21150d">${leaves.join("")}</g></svg>`
    await sharp(Buffer.from(svg)).webp({ quality: 86 }).toFile(`${OUT}/fair-banners.webp`)
  },
  // The sky to 45 degrees up, north over south, each half from west to east and closer drawn toward its middle. The clouds
  // are what three photographs have over their own clear blue, laid on a drawn one, so their torn edges stay whole.
  sky: async () => {
    const n = 2048, h = n / 2
    const stops = [[0, 204, 208, 210], [7, 160, 181, 203], [20, 93, 131, 180], [45, 50, 88, 152]]
    const [A, B, C] = ["sky-kloppenheim_06_puresky.jpg", "sky-kloofendal_48d_partly_cloudy_puresky.jpg", "sky-kloofendal_38d_partly_cloudy_puresky.jpg"]
    // Each layer: the photograph, the bearing in it that comes to the middle, how far its clouds are lowered, how much wider
    // they are drawn, or the other way about if that is below nothing. The last layer of each half is one cloud over the west,
    // where the halves meet. Then their strength, and the part of the half they show in: degrees up from and to, and degrees round.
    const halves = [
      [[C, 292, 17, -1.15, 1, [9, 60], [-90, 62]], [A, 57, 28, 1, 0.9, [9, 26], [-44, -8]], [A, 312, 24, 1, 0.9, [8, 24], [2, 46]], [B, 300, 0, 1, 0.75, [-2, 13], [-90, 90]], [A, 107, 21, 1, 1, [17, 40], [-72, -26]], [A, 147, 25, 1, 1, [9, 40], [-130, -58]]],
      [[A, 57, 21, 0.8, 1, [13, 38], [-24, 24]], [B, 338, 1, 0.9, 1, [-2, 15], [-60, 60]], [C, 300, 10, 1, 0.8, [20, 60], [-60, 90]], [A, -33, 25, -1, 1, [9, 40], [-130, -58]]],
    ]
    const out = new Float32Array(n * n * 3)
    for (const [half, layers] of halves.entries()) {
      const at = half * h
      for (let y = 0; y < h; y++) {
        const el = 45 * (1 - (y + 0.5) / h)
        const k = stops.findIndex(([e]) => e >= el), [a, b] = [stops[k - 1], stops[k]], t = (el - a[0]) / (b[0] - a[0])
        for (let x = 0; x < n; x++) for (let q = 0; q < 3; q++) out[((at + y) * n + x) * 3 + q] = mix(a[q + 1], b[q + 1], t)
      }
      for (const [from, mid, lower, wider, power, up, round] of layers) {
        const { data, info } = await sharp(file(from)).resize(4096, 2048).removeAlpha().raw().toBuffer({ resolveWithObject: true })
        const [w, tall] = [info.width, info.height], px = (x, y, q) => data[((((y % tall) + tall) % tall) * w + (((x % w) + w) % w)) * 3 + q]
        const sample = (az, el, q) => {
          const [fx, fy] = [((((az % 360) + 360) % 360) / 360) * w, ((90 - el) / 180) * tall], [i, j] = [Math.floor(fx), Math.floor(fy)]
          return mix(mix(px(i, j, q), px(i + 1, j, q), fx - i), mix(px(i, j + 1, q), px(i + 1, j + 1, q), fx - i), fy - j)
        }
        // The clear sky of each degree up is the darkest red of its row, within the part that is used.
        const clear = Array.from({ length: 91 }, (_, el) => {
          const row = []
          for (let az = Math.max(-70, round[0]); az <= Math.min(70, round[1]); az += 0.5) row.push([0, 1, 2].map((q) => sample(mid + az / wider, el, q)))
          row.sort((a, b) => a[0] - b[0])
          const few = row.slice(Math.floor(row.length * 0.03), Math.floor(row.length * 0.13) + 1)
          return [0, 1, 2].map((q) => few.reduce((s, c) => s + c[q], 0) / few.length)
        })
        for (let y = 0; y < h; y++) {
          const el = 45 * (1 - (y + 0.5) / h), src = Math.min(88, el / Math.abs(wider) + lower)
          const high = step(up[0], up[0] + (up[1] > 50 ? 17 : 6), el) * (1 - step(up[1] - 6, up[1], el))
          if (high <= 0) continue
          const [e0, e1, et] = [Math.floor(src), Math.floor(src) + 1, src - Math.floor(src)]
          for (let x = 0; x < n; x++) {
            const F = ((x + 0.5) / n) * 2 - 1, az = Math.sign(F) * 90 * (1.5 - Math.sqrt(2.25 - 2 * Math.abs(F)))
            const show = power * high * step(round[0], round[0] + (up[1] > 50 ? 36 : 14), az) * (1 - step(round[1] - (up[1] > 50 ? 36 : 14), round[1], az)) * (round[0] < -90 ? 1 : 1 - step(62, 84, Math.abs(az)))
            if (show <= 0) continue
            const i = ((at + y) * n + x) * 3
            for (let q = 0; q < 3; q++) {
              const base = mix(clear[e0][q], clear[e1][q], et), over = clamp((sample(mid + az / wider, src, q) - base) / (246 - base), 0, 1)
              out[i + q] = mix(out[i + q], [250, 243, 232][q], clamp(over * 1.4 - 0.04, 0, 1) * show)
            }
          }
        }
      }
    }
    await save(Uint8Array.from(out, (v) => clamp(v)), n, n, 3, "sky", 90)
  },
  // Cloth that has been folded away wet: planes that meet in soft creases, large and small. Normal in x and y, height in z.
  crumple: async () => {
    const n = 1024, a = fbm(3, 4, 911), b = fbm(3, 4, 977)
    seed = 4242
    const folds = []
    for (const [count, reach, tall] of [[7, 2, 1], [12, 5, 0.42], [18, 11, 0.17]])
      for (let i = 0; i < count; i++) folds.push([Math.round((rnd() * 2 - 1) * reach) || 1, Math.round((rnd() * 2 - 1) * reach), rnd(), (tall * (0.5 + rnd())) / Math.sqrt(count), 0.35 + rnd() * 0.5])
    const h = new Float32Array(n * n)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const [u, v] = [x / n, y / n], [p, q] = [u + (a(u, v) - 0.5) * 0.34, v + (b(u, v) - 0.5) * 0.34]
      let s = 0
      for (const [i, j, o, k, flat] of folds) { const t = Math.abs((((p * i + q * j + o) % 1) + 1.5) % 1 - 0.5) * 2; s += k * Math.sqrt(t * t + 0.004) * (1 - flat * t) }
      h[y * n + x] = s
    }
    let [lo, hi] = [1e9, -1e9]
    for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
    const out = new Uint8Array(n * n * 3), at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)]
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const [dx, dy] = [(at(x + 1, y) - at(x - 1, y)) * n * 0.045, (at(x, y + 1) - at(x, y - 1)) * n * 0.045], l = Math.hypot(dx, dy, 1), i = (y * n + x) * 3
      out[i] = clamp(127.5 - (dx / l) * 127.5); out[i + 1] = clamp(127.5 + (dy / l) * 127.5); out[i + 2] = clamp(((h[y * n + x] - lo) / (hi - lo)) * 255)
    }
    await save(out, n, n, 3, "crumple", 92)
  },
  // Rough linen: how light each thread is, and which way it faces.
  linen: async () => {
    const n = 1024
    const [col, nor] = await Promise.all([raw("rough_linen-diff.jpg", n), raw("rough_linen-nor.jpg", n)])
    let sum = 0
    for (let i = 0; i < n * n; i++) sum += col[i * 3 + 1]
    const mean = sum / (n * n)
    const out = new Uint8Array(n * n * 3)
    for (let i = 0; i < n * n; i++) { out[i * 3] = nor[i * 3]; out[i * 3 + 1] = nor[i * 3 + 1]; out[i * 3 + 2] = clamp(128 * (col[i * 3 + 1] / mean)) }
    await save(out, n, n, 3, "linen", 90)
  },
}
await Promise.all(Object.entries(jobs).filter(([name]) => want(name)).map(async ([name, make]) => { const t = Date.now(); await make(); console.log(name, `${Date.now() - t} ms`) }))
