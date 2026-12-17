import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import { gltfIO } from "../../../pipeline/gltf.ts"
import { playedShot } from "../../../pipeline/played-shot.ts"
import { posed } from "../../../pipeline/pose.ts"

const source = "../thalbern-hand-polish/"
const io = await gltfIO()
const info = {
  id: "thalbern-hand-sculpt",
  name: "Thalbern (hand sculpt)",
  previous: "thalbern-scabbard",
  compareLabel: "Hand sculpt",
  cast: ["thalbern"],
}
const read = (name) => JSON.parse(fs.readFileSync(source + name))
const write = (name, json) => fs.writeFileSync(name, JSON.stringify(json, null, 2) + "\n")
const figure = { ...read("figure.json"), ...info }
for (const [lod, row] of figure.lods.entries()) {
  const doc = await io.read(source + row.file)
  const root = doc.getRoot()
  const mesh = root.listMeshes()[0]
  const hand = mesh.listPrimitives().find((p) => p.getMaterial().getName() === "hand-card")
  const mat = hand.getMaterial()
  const skin = root.listSkins()[0]
  const joints = skin.listJoints()
  const shoot = root.listAnimations().find((a) => a.getName() === "Shoot")
  const file = "work/" + lod
  const save = (key, a) => fs.writeFileSync(file + key, Buffer.from(a.buffer, a.byteOffset, a.byteLength))
  const load = (key, Type) => new Type(Uint8Array.from(fs.readFileSync(file + key)).buffer)
  const stage = playedShot(joints, shoot)
  stage.sample(1.4)
  const handle = stage.bow.children.find((obj) => obj.geometry?.type === "LatheGeometry")
  write(file + ".json", {
    matrix: stage.bow.matrix.toArray(),
    rings: handle.geometry.parameters.points.map((p) => [p.y * 1000, p.x * 1000]),
    idle: joints.map(posed(root.listAnimations().find((a) => a.getName() === "Idle"))(0.6)),
    transforms: [
      joints.map(posed(null)(0)),
      joints.map(posed(shoot)(1.4)),
      joints.map((_, i) => skin.getInverseBindMatrices().getElement(i, [])),
    ],
  })
  stage.dispose()
  const maps = ["BaseColor", "Normal", "MetallicRoughness"]
  for (const key of maps) save(key + ".webp", mat["get" + key + "Texture"]().getImage())
  const attrs = [hand, ...hand.listTargets()].flatMap((part, i) => part.listSemantics().map((k) => [i + k, part.getAttribute(k)]))
  for (const [key, attr] of attrs) save(key, attr.getArray())
  // The skin from the cuff to the hand atlas still uses the body map.
  const body = mesh.listPrimitives()[0]
  for (const key of ["POSITION", "NORMAL", "COLOR_0"]) save("body" + key, body.getAttribute(key).getArray())
  save("bodyIndex", Uint32Array.from(body.getIndices().getArray()))
  const index = hand.getIndices()
  save("index", Uint32Array.from(index.getArray()))
  execFileSync(process.argv[2], ["src/sculpt.py", String(lod)], { stdio: "inherit" })
  body.getAttribute("COLOR_0").setArray(load("newBodyColor", Uint8Array))
  body.getAttribute("NORMAL").setArray(load("newBodyNormal", Int16Array))
  for (const [key, attr] of attrs) {
    attr.setArray(load("new" + key, attr.getArray().constructor))
    assert.equal(attr.getCount(), hand.getAttribute("JOINTS_0").getCount())
  }
  for (const key of maps) mat["get" + key + "Texture"]().setImage(load("new" + key + ".webp", Uint8Array))
  const faces = load("newindex", Uint32Array)
  assert(hand.getAttribute("POSITION").getCount() < 65536)
  row.triangles += (faces.length - index.getCount()) / 3
  index.setArray(Uint16Array.from(faces))
  await io.write(row.file, doc)
  row.megabytes = +(fs.statSync(row.file).size / 1024 ** 2).toFixed(2)
  console.log(row)
}
// Keep the release brief independent of the intermediate hand polish trial.
const brief = JSON.parse(fs.readFileSync(`../${info.previous}/character.json`))
write("character.json", { ...brief, ...info })
write("figure.json", figure)
for (const file of [figure.front, figure.thumb]) fs.copyFileSync(source + file, file)
