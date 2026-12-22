// The Opus 5.6 forest's textures (public/stage/textures/wild-*), made from the modelled trees' own pictures
// (public/stage/trees/textures, MIT, EZ-Tree) so a near trunk and the wood behind it are one wood.
//
//   node scripts/stage-textures-wild.mjs <folder of 2K Poly Haven maps>
//
// The folder holds the colour and OpenGL normal maps of forest_leaves_03 and forrest_ground_01 (CC0), as <name>-1.jpg and <name>-2.jpg.
import path from "node:path"
import sharp from "sharp"

const [FROM, OUT] = ["public/stage/trees/textures", "public/stage/textures"]
const N = 1024
const src = process.argv[2]
if (!src) throw new Error("Name the folder of Poly Haven maps")

// Bark with its broad stains taken out, so a tall trunk shows no repeat, and most of its colour, so moss and moonlight tint it.
async function bark(name, colour, deep) {
  const src = sharp(`${FROM}/${name}-bark-color.jpg`).resize(N, N, { fit: "fill" }).removeAlpha()
  const a = await src.clone().raw().toBuffer()
  // Laid out three by three before it is blurred, so the edges still meet.
  const row = await sharp({ create: { width: N * 3, height: N, channels: 3, background: "#000" } }).composite([0, 1, 2].map((i) => ({ input: a, raw: { width: N, height: N, channels: 3 }, left: i * N, top: 0 }))).raw().toBuffer()
  const nine = await sharp({ create: { width: N * 3, height: N * 3, channels: 3, background: "#000" } }).composite([0, 1, 2].map((i) => ({ input: row, raw: { width: N * 3, height: N, channels: 3 }, left: 0, top: i * N }))).raw().toBuffer()
  const wide = await sharp(nine, { raw: { width: N * 3, height: N * 3, channels: 3 } }).blur(70).extract({ left: N, top: N, width: N, height: N }).raw().toBuffer()
  const out = Buffer.alloc(N * N * 3)
  for (let i = 0; i < N * N; i++) {
    const at = (b, c) => b[i * 3 + c]
    const luma = (b) => 0.3 * at(b, 0) + 0.59 * at(b, 1) + 0.11 * at(b, 2)
    const k = Math.min(2.2, luma(a) / Math.max(20, luma(wide)))
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.min(255, 176 * k ** deep * (0.65 + (0.35 * at(a, c)) / Math.max(1, luma(a))) * colour[c])
  }
  await sharp(out, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 84 }).toFile(`${OUT}/wild-bark-${name}.webp`)
  await sharp(`${FROM}/${name}-bark-normal.jpg`).resize(N, N, { fit: "fill" }).webp({ quality: 90 }).toFile(`${OUT}/wild-bark-${name}-normal.webp`)
}

// Four sprays in one picture: oak, ash, pine and bare twigs. Clear pixels keep a leaf's own green, so small mips have no pale rim.
let seed = 23
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + ((b - a) * seed) / 2147483647 }
function twigs(n) {
  const lines = []
  const grow = (x, y, a, l, t) => {
    if (t < 1.1) return
    let [px, py] = [x, y]
    for (let i = 0; i < 4; i++) {
      a += rnd(-0.22, 0.22)
      const [qx, qy] = [px + (Math.cos(a) * l) / 4, py + (Math.sin(a) * l) / 4]
      lines.push(`<path d="M${px} ${py}L${qx} ${qy}" stroke-width="${t * (1 - i * 0.1)}"/>`)
      if (i > 0) grow(qx, qy, a + (i % 2 ? 1 : -1) * rnd(0.4, 0.9), l * rnd(0.42, 0.62), t * 0.52)
      ;[px, py] = [qx, qy]
    }
    grow(px, py, a + rnd(-0.3, 0.3), l * 0.6, t * 0.6)
  }
  grow(n / 2, n, -Math.PI / 2, n * 0.62, 13)
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}"><g stroke="#8b8878" stroke-linecap="round" fill="none">${lines.join("")}</g></svg>`)
}
async function sprays() {
  const h = N / 2
  const cell = async (input, light) => sharp(input).trim().resize(h - 12, h - 12, { fit: "contain", position: "bottom", background: { r: 0, g: 0, b: 0, alpha: 0 } }).modulate({ saturation: 0.55, brightness: light }).png().toBuffer()
  const cells = await Promise.all([cell(`${FROM}/oak-leaves.png`, 0.95), cell(`${FROM}/ash-leaves.png`, 1), cell(`${FROM}/pine-leaves.png`, 0.95), cell(twigs(h), 1)])
  const px = await sharp({ create: { width: N, height: N, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(cells.map((input, i) => ({ input, left: (i % 2) * h + 6, top: (i >> 1) * h + 6 }))).raw().toBuffer()
  const fill = [[84, 104, 60], [84, 104, 60], [76, 98, 62], [126, 124, 110]]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4
    // The photograph's white ground shows through a leaf's thin edge.
    const k = Math.min(1, px[i + 3] / 235) ** 3
    const f = fill[(y >= h ? 2 : 0) + (x >= h ? 1 : 0)]
    for (let c = 0; c < 3; c++) px[i + c] = f[c] + (px[i + c] - f[c]) * k
  }
  await sharp(px, { raw: { width: N, height: N, channels: 4 } }).webp({ quality: 88, alphaQuality: 92 }).toFile(`${OUT}/wild-sprays.webp`)
}
await bark("oak", [1, 0.98, 0.92], 1.35)
await bark("pine", [1, 0.96, 0.92], 0.75)
await bark("aspen", [1, 1, 1], 1)
await sprays()
// The floor: a litter of dark leaves, and moss with twigs in it. Photographed by day, so both lose colour and the moss its glare.
for (const [from, to, look] of [["forest_leaves_03", "leaves", { brightness: 1.15, saturation: 0.75 }], ["forrest_ground_01", "moss", { brightness: 0.82, saturation: 0.75 }]]) {
  await sharp(path.join(src, `${from}-1.jpg`)).resize(N, N).modulate(look).webp({ quality: 84 }).toFile(`${OUT}/wild-floor-${to}.webp`)
  await sharp(path.join(src, `${from}-2.jpg`)).resize(N, N).webp({ quality: 88 }).toFile(`${OUT}/wild-floor-${to}-normal.webp`)
}
