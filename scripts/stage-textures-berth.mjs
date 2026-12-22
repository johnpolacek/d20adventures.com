// The Opus 5.6 river pier's textures (public/stage/textures/berth-*): CC0 Poly Haven maps and drawn willow leaves.
//
//   node scripts/stage-textures-berth.mjs <folder of 2K Poly Haven maps>
//
// The folder holds moss_wood-diff.jpg and moss_wood-nor.jpg.
import path from "node:path"
import sharp from "sharp"

const [, , src] = process.argv
if (!src) throw new Error("Name the folder of Poly Haven maps")
const OUT = "public/stage/textures"
let seed = 11
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + ((b - a) * seed) / 2147483647 }

// Hanging willow withies: three clumps side by side, each a third of the picture, thinning to single strands at the foot.
function willow(w, h) {
  const leaves = []
  const stems = []
  for (let clump = 0; clump < 3; clump++) {
    const mid = (w * (clump + 0.5)) / 3
    const strands = 6
    for (let s = 0; s < strands; s++) {
      const x0 = mid + rnd(-0.1, 0.1) * w
      const reach = h * (s === 0 ? 0.97 : rnd(0.45, 0.95))
      const [amp, phase, drift] = [rnd(4, 13), rnd(0, 6), rnd(-22, 22)]
      const at = (y) => x0 + Math.sin((y / h) * 7 + phase) * amp + (drift * y) / h
      // Strands leave the bough at different heights, so no curtain has a level top.
      const from = s === 0 ? 0 : rnd(0, 0.16) * h
      let d = `M${at(from)} ${from}`
      for (let y = from + 40; y <= reach; y += 40) d += `L${at(y).toFixed(1)} ${y}`
      stems.push(`<path d="${d}" fill="none" stroke="#6d6a3a" stroke-width="${rnd(2.2, 3.6).toFixed(1)}"/>`)
      const depth = rnd(0.55, 1)
      for (let y = from + rnd(4, 20), k = 0; y < reach; y += rnd(9, 15), k++) {
        const side = k % 2 ? 1 : -1
        const long = rnd(38, 62) * (1 - 0.35 * (y / reach))
        const wide = long * rnd(0.11, 0.16)
        const turn = side * rnd(14, 44)
        const g = depth * rnd(0.78, 1.1)
        const old = rnd() < 0.07
        const [r, gg, b] = old ? [150, 128, 58] : [104, 132, 72]
        const tone = (q) => `rgb(${Math.round(r * g * q)},${Math.round(gg * g * q)},${Math.round(b * g * q)})`
        // Each blade is folded down its rib, one half lighter.
        leaves.push([depth, `<g transform="translate(${at(y).toFixed(1)} ${y.toFixed(1)}) rotate(${(-turn).toFixed(1)})"><path d="M0 0Q${wide} ${long * 0.35} 0 ${long}Z" fill="${tone(1.15)}"/><path d="M0 0Q${-wide} ${long * 0.35} 0 ${long}Z" fill="${tone(0.8)}"/></g>`])
      }
    }
  }
  leaves.sort((a, b) => a[0] - b[0])
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${stems.join("")}${leaves.map((l) => l[1]).join("")}</svg>`
}

// Transparent pixels keep a leaf's green, so the smaller mips have no dark fringe.
async function bled(svg, w, h) {
  const { data } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  for (let i = 0; i < w * h; i++) if (data[i * 4 + 3] < 8) data.set([74, 94, 50], i * 4)
  return sharp(data, { raw: { width: w, height: h, channels: 4 } })
}

// Blackthorn pennant: a bare thorn tree in dull gold on black, no lettering.
function pennant(w, h) {
  const limbs = []
  const grow = (x, y, a, l, t) => {
    const [x1, y1] = [x + Math.cos(a) * l, y + Math.sin(a) * l]
    limbs.push(`<path d="M${x} ${y}L${x1} ${y1}" stroke-width="${t}"/>`)
    if (t < 2.2) return
    limbs.push(`<path d="M${(x + x1) / 2} ${(y + y1) / 2}l${Math.cos(a + 1.2) * 11} ${Math.sin(a + 1.2) * 11}" stroke-width="2.4"/>`)
    for (const k of [-1, 1]) grow(x1, y1, a + k * rnd(0.32, 0.62), l * rnd(0.66, 0.82), t * 0.66)
  }
  grow(w * 0.36, h * 0.86, -Math.PI / 2, h * 0.21, 17)
  for (const k of [-1, 0.35, 1]) grow(w * 0.36, h * 0.86, Math.PI / 2 + k, h * 0.05, 3.4)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#15130f"/><rect x="9" y="9" width="${w - 18}" height="${h - 18}" fill="none" stroke="#8a6a2c" stroke-width="7"/><g stroke="#b08a3c" stroke-linecap="round" fill="none">${limbs.join("")}</g></svg>`
}

// A horn pane with a candle somewhere behind it: smoky at the edges, seamed, hot low down.
function pane(n) {
  const px = Buffer.alloc(n * n * 3)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const [u, v] = [x / n, y / n]
    const hot = Math.exp(-((u - 0.55) ** 2 * 5 + (v - 0.62) ** 2 * 6))
    const mottle = 0.5 + 0.5 * Math.sin(u * 23 + Math.sin(v * 17) * 2) * Math.sin(v * 19 + Math.sin(u * 13) * 2)
    const k = 0.24 + 0.76 * hot - 0.12 * mottle - 0.18 * Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) ** 2 * 4
    px.set([255 * Math.min(1, k * 1.25), 205 * Math.min(1, k ** 1.35 * 1.2 + 0.03), 96 * Math.min(1, k ** 2.2 * 1.1 + 0.02)].map((q) => Math.max(0, Math.round(q))), (y * n + x) * 3)
  }
  return sharp(px, { raw: { width: n, height: n, channels: 3 } })
}

await Promise.all([
  pane(256).webp({ quality: 90 }).toFile(`${OUT}/berth-pane.webp`),
  // The oak twig the modelled trees wear (public/stage/trees), so the near oaks match the wood behind them.
  sharp("public/stage/trees/textures/oak-leaves.png").resize(1024, 1024, { fit: "inside" }).modulate({ brightness: 0.5, saturation: 0.8 }).webp({ quality: 88, alphaQuality: 92 }).toFile(`${OUT}/berth-spray.webp`),
  bled(willow(1536, 2048), 1536, 2048).then((s) => s.webp({ quality: 86, alphaQuality: 90, effort: 5 }).toFile(`${OUT}/berth-willow.webp`)),
  sharp(Buffer.from(pennant(768, 384))).webp({ quality: 90 }).toFile(`${OUT}/berth-pennant.webp`),
  // The moss is photographed lime green by day. Pulled toward olive, so the boards below it still read.
  sharp(path.join(src, "forest_ground_04-diff.jpg")).resize(1024, 1024).webp({ quality: 84 }).toFile(`${OUT}/berth-floor.webp`),
  sharp(path.join(src, "forest_ground_04-nor.jpg")).resize(1024, 1024).webp({ quality: 90 }).toFile(`${OUT}/berth-floor-normal.webp`),
  sharp(path.join(src, "moss_wood-diff.jpg")).resize(1024, 1024).modulate({ saturation: 0.5, brightness: 0.8 }).webp({ quality: 84 }).toFile(`${OUT}/berth-moss.webp`),
  sharp(path.join(src, "moss_wood-nor.jpg")).resize(1024, 1024).webp({ quality: 90 }).toFile(`${OUT}/berth-moss-normal.webp`),
])
