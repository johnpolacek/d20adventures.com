// Keep the selected SkinTokens version assigned on rebuild, with Polished in its history.
import fs from "node:fs"
import { gltfIO } from "../../../pipeline/gltf.ts"
import assert from "node:assert/strict"
const id = "thalbern-skintokens"
const base = "thalbern-hi3d-polish"
const read = (path) => JSON.parse(fs.readFileSync(path))
const write = (path, obj) => fs.writeFileSync(path, JSON.stringify(obj, null, 2) + "\n")
const name = "Thalbern (SkinTokens joint weights)"
const fields = { id, name, cast: ["thalbern"], party: true, compareLabel: "SkinTokens", previous: base }
const brief = read("work/base/character.json")
const figure = read("work/base/figure.json")
assert.equal(brief.id, base)
delete brief.variantOf
Object.assign(brief, fields, { customBuild: "README.md#rebuild" })
Object.assign(figure, fields)
figure.source.built = "2026-12-13"
figure.rig.weights = "SkinTokens seed 17"
for (const lod of figure.lods) lod.megabytes = +(fs.statSync(lod.file).size / 1024 ** 2).toFixed(2)
const io = await gltfIO()
const root = (await io.read("lod0.glb")).getRoot()
const manifest = read("manifest.json")
assert.equal(root.listAnimations().length, manifest.actions.length)
for (const a of manifest.actions) {
  const clip = root.listAnimations().find((c) => c.getName() === a.id)
  a.durationSeconds = +Math.max(...clip.listSamplers().map((s) => s.getInput().getMax([])[0])).toFixed(4)
  const land = figure.motion.lands[a.id]
  a.contactEvents = land ? [{ id: "land", timeSeconds: land }] : []
}
write("manifest.json", manifest)
for (const file of ["front.webp", "thumb.webp"]) fs.copyFileSync("../" + base + "/" + file, file)
write("character.json", brief)
write("figure.json", figure)
