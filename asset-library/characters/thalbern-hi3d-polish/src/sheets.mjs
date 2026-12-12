// Only crop, scale, and label canvas captures. Keep each original alongside.
import sharp from "sharp"
import { existsSync } from "node:fs"
const tile = (name, width, height) =>
  sharp("proof/" + name + ".webp").resize(width, height, { fit: "cover", position: "centre" })
async function sheet(file, names, labels, width, height, columns) {
  const rows = Math.ceil(names.length / columns)
  const gap = 3,
    band = 54
  const canvas = {
    width: columns * (width + gap) - gap,
    height: rows * (height + gap + band) - gap,
    channels: 3,
    background: "#42392f",
  }
  const layers = []
  for (const [i, name] of names.entries()) {
    const left = (i % columns) * (width + gap),
      top = Math.floor(i / columns) * (height + gap + band)
    const label = Buffer.from(
      `<svg width="${width}" height="${band}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#211d1a"/><text x="${width / 2}" y="35" text-anchor="middle" font-family="Helvetica, sans-serif" font-size="18" fill="#f1dec4" letter-spacing="2">${labels[i]}</text></svg>`,
    )
    layers.push(
      { input: label, left, top },
      { input: await tile(name, width, height).png().toBuffer(), left, top: top + band },
    )
  }
  await sharp({ create: canvas })
    .composite(layers)
    .webp({ quality: 96 })
    .toFile("proof/" + file + ".webp")
}
const labels = ["IN GAME", "POLISHED"]
for (const [name, shot, width, height] of [
  ["portrait-pair", "face", 829, 1090],
  ["figure-pair", "front", 697, 1214],
  ["costume", "gear", 852, 944],
]) {
  await sheet(name, ["before-" + shot, "after-" + shot], labels, width, height, 2)
}
await sheet(
  "turnaround",
  ["front", "profile", "back"].map((n) => "after-" + n),
  ["FRONT", "PROFILE", "BACK"],
  549,
  1010,
  3,
)
await sheet(
  "expressions",
  ["after-portrait", "after-side", "after-left"],
  ["THREE-QUARTER", "PROFILE", "REVERSE"],
  710,
  844,
  3,
)
await sheet(
  "lods",
  [0, 1, 2].map((n) => "after-detail" + n),
  ["LOD 0", "LOD 1", "LOD 2"],
  553,
  677,
  3,
)
await sheet(
  "eyes",
  ["after-eyes-front", "after-eyes-left", "after-eyes-lower", "after-eyes-blink"],
  ["FRONT", "THREE-QUARTER", "LOWERING", "CLOSED"],
  850,
  322,
  2,
)
if (["front", "left"].every((angle) => existsSync("proof/previous-eyes-" + angle + ".webp"))) {
  await sheet(
    "eye-revision",
    ["previous-eyes-front", "after-eyes-front", "previous-eyes-left", "after-eyes-left"],
    ["FIRST POLISH", "REVISED", "FIRST POLISH", "REVISED"],
    850,
    334,
    2,
  )
}
await sheet(
  "shoot",
  ["shot-54", "shot-100", "shot-140", "shot-153", "shot-160", "shot-195"].map((n) => "after-" + n),
  ["0.54 s", "1.00 s", "1.40 s", "1.53 s", "1.60 s", "1.95 s"],
  690,
  515,
  3,
)
if (["140", "high"].every((name) => existsSync("proof/previous-shot-" + name + ".webp"))) {
  await sheet(
    "shoot-revision",
    ["previous-shot-140", "after-shot-140", "previous-shot-high", "after-shot-high"],
    ["PREVIOUS", "REVISED", "PREVIOUS", "REVISED"],
    862,
    604,
    2,
  )
}
const clips = ["Idle", "Walk", "Shoot", "Swing"]
await sheet(
  "movement",
  [0, 1, 2].flatMap((i) => clips.map((c) => "after-" + c + i)),
  [0, 1, 2].flatMap((i) => clips.map((c) => "LOD " + i + "  /  " + c.toUpperCase())),
  455,
  592,
  4,
)
await tile("after-front", 600, 800).webp({ quality: 91 }).toFile("thumb.webp")

const jointViews = ["low", "back", "knuckles"]
if (jointViews.every((n) => existsSync("proof/earlier-" + n + ".webp"))) {
  await sheet(
    "arm-revision",
    jointViews.flatMap((n) => ["earlier-" + n, "after-shot-" + n]),
    jointViews.flatMap(() => ["PREVIOUS POLISH", "REVISED"]),
    810,
    540,
    2,
  )
}
await sheet(
  "hands",
  ["knuckles", "thumb", "draw", "open"].map((n) => "after-shot-" + n),
  ["FRONT", "SIDE", "CLOSED", "OPEN"],
  762,
  498,
  2,
)

await sheet(
  "shoot-lods",
  [0, 1, 2].map((i) => "after-shot-detail" + i),
  ["LOD 0", "LOD 1", "LOD 2"],
  640,
  470,
  3,
)

const sleeveViews = ["rear", "upper", "side"]
if (sleeveViews.every((n) => existsSync("proof/previous-sleeve-" + n + ".webp"))) {
  await sheet(
    "sleeve-revision",
    sleeveViews.flatMap((n) => ["previous-sleeve-" + n, "after-sleeve-" + n]),
    sleeveViews.flatMap(() => ["PREVIOUS POLISH", "REVISED"]),
    820,
    650,
    2,
  )
}
await sheet(
  "sleeve-lods",
  [0, 1, 2].map((i) => "after-sleeve-lod" + i),
  ["LOD 0", "LOD 1", "LOD 2"],
  515,
  414,
  3,
)
