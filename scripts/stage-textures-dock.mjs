// The deck of the Star of Faelendar at Opus 5.6's Kordavos docks (public/stage/textures/dock-deck*): six planks side by side,
// sea-green paint worn to raw orange wood, for boards laid one by one (dockDeck in packages/stage/src/builders/dockside.ts).
//
//   node scripts/stage-textures-dock.mjs <folder with blue_painted_planks_diff_2k.jpg and _nor_gl_2k.jpg from Poly Haven>
import path from "node:path"
import sharp from "sharp"

const src = process.argv[2]
if (!src) throw new Error("Name the folder of Poly Haven maps")
const clamp = (v) => Math.min(255, Math.max(0, Math.round(v)))
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
// Where each plank lies in the picture, in thousandths and a tenth of its height, clear of the joints.
const ROWS = [[122, 302], [306, 488], [492, 670], [684, 848], [866, 1030]]
const [W, H] = [250, 1500]
const N = 6
const strips = async (file) => {
  const all = Buffer.alloc(W * N * H * 3)
  for (let n = 0; n < N; n++) {
    const [a, b] = ROWS[n % 5].map((v) => Math.round((v / 1100) * 2048))
    // Turned so the grain runs up the picture. The sixth is the first again the other way about.
    let part = sharp(path.join(src, file)).extract({ left: 0, top: a, width: 2048, height: b - a }).removeAlpha()
    part = sharp(await part.toBuffer()).rotate(90).resize(W, H, { fit: "fill" })
    if (n === 5) part = sharp(await part.toBuffer()).flop()
    const px = await part.raw().toBuffer()
    for (let y = 0; y < H; y++) px.copy(all, (y * N + n) * W * 3, y * W * 3, (y + 1) * W * 3)
  }
  return all
}
const c = await strips("blue_painted_planks_diff_2k.jpg")
const wear = await sharp(path.join(src, "blue_painted_planks_diff_2k.jpg")).resize(W * N, H, { fit: "fill" }).greyscale().blur(26).raw().toBuffer()
for (let i = 0; i < c.length; i += 3) {
  const [r, g, b] = [c[i], c[i + 1], c[i + 2]]
  const lum = (r * 0.3 + g * 0.55 + b * 0.15) / 92
  // Paint is bluer than it is red. What is not paint is bare wood, and in the hollows it is wet.
  const bare = step(-10, 9, r - b + (wear[i / 3] - 88) * 0.12)
  const k = 0.35 + 0.65 * lum ** 1.25
  const [p, q] = [[70, 104, 101], [158, 98, 52]]
  for (let j = 0; j < 3; j++) c[i + j] = clamp((p[j] + (q[j] - p[j]) * bare) * k)
}
const save = async (name, px, quality) => { const info = await sharp(px, { raw: { width: W * N, height: H, channels: 3 } }).webp({ quality }).toFile(`public/stage/textures/${name}.webp`); console.log(name, W * N, H, Math.round(info.size / 1000) + " kB") }
await save("dock-deck", c, 84)
// The picture was turned a quarter, so its slopes are too.
const nm = await strips("blue_painted_planks_nor_gl_2k.jpg")
for (let y = 0; y < H; y++) for (let x = 0; x < W * N; x++) {
  const i = (y * W * N + x) * 3
  const [dx, dy] = [nm[i], nm[i + 1]]
  const back = Math.floor(x / W) === 5 ? -1 : 1
  nm[i] = clamp(128 + (dy - 128) * back)
  nm[i + 1] = clamp(255 - dx)
}
await save("dock-deck-normal", nm, 86)
