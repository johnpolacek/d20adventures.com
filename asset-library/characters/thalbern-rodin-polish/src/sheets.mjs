// Only crop, scale, and label canvas captures. Keep each original alongside.
import sharp from "sharp"
import fs from "node:fs"
import { createHash } from "node:crypto"
import assert from "node:assert/strict"

// The baseline can be kept across local revisions. Reject a comparison
// if any of its three models has been replaced since it was captured.
const ids = new Set(["thalbern-rodin", "thalbern-rodin-polish", "thalbern-hi3d-polish"])
for (const run of ["baseline", "matched"]) {
  const { models, shots } = JSON.parse(fs.readFileSync("proof/" + run + "/review.json"))
  for (const model of models) {
    assert.ok(ids.delete(model.id))
    assert.equal(model.levels.length, 3)
    for (const [i, level] of model.levels.entries()) {
      const bytes = fs.readFileSync("../" + model.id + "/" + level.file)
      assert.equal(createHash("sha256").update(bytes).digest("hex"), level.sha256, model.id + " needs new captures")
      const frames = shots.filter((s) => s.column === model.id + "/lod" + i)
      assert.equal(frames.length, 14)
      assert.ok(frames.some((s) => s.name === "pose" && s.clip === "Shoot" && s.at === 1.4))
    }
  }
}
assert.equal(ids.size, 0)
const tile = (name, width, height) =>
  sharp("proof/" + name + (name.endsWith(".jpg") ? "" : ".webp")).resize(width, height, {
    fit: "cover",
    position: "centre",
  })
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
const original = "baseline/thalbern-rodin/lod0/"
const candidate = "matched/thalbern-rodin-polish/lod0/"
const current = "baseline/thalbern-hi3d-polish/lod0/"
const labels = ["RODIN  /  ORIGINAL", "RODIN  /  POLISHED", "HI3D  /  IN GAME"]
for (const [name, w, h] of [
  ["portrait", 720, 768],
  ["front", 604, 1010],
  ["eyes", 772, 464],
  ["profile", 704, 730],
  ["pose", 780, 936],
]) {
  await sheet(
    name,
    [original, candidate, current].map((path) => path + name),
    labels,
    w,
    h,
    3,
  )
}
const studio = (names) => names.split(" ").map((n) => "studio/" + n)
await sheet("turnaround", studio("front side back left"), ["FRONT", "SIDE", "BACK", "SIDE"], 510, 1008, 4)
await sheet(
  "details",
  studio("portrait three-quarter costume shoulder"),
  ["PORTRAIT", "SCAR", "LEATHER", "BACK"],
  812,
  813,
  2,
)
await sheet("levels", studio("face0 face1 face2"), ["LOD 0", "LOD 1", "LOD 2"], 702, 776, 3)
await sheet("pose-checks", studio("form bend palm fingers"), ["SHOOT", "ELBOW", "RIGHT", "LEFT"], 900, 680, 2)
const clips = ["Idle", "Walk", "Shoot", "Swing"]
await sheet(
  "movement",
  [0, 1, 2].flatMap((l) => clips.map((c) => "studio/" + c + l)),
  [0, 1, 2].flatMap((l) => clips.map((c) => c.toUpperCase() + "  /  LOD " + l)),
  478,
  689,
  4,
)
await sharp("proof/studio/card.webp").resize(600, 800, { fit: "cover" }).webp({ quality: 88 }).toFile("thumb.webp")

await sheet("forest", ["stage/rodin.jpg", "stage/current.jpg"], labels.slice(1), 785, 870, 2)
