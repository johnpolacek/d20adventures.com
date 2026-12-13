// Retarget against the true height. The shared pilot leaves near misses unchanged.
import { gltfIO } from "../../../pipeline/gltf.ts"
import fs from "node:fs"
const io = await gltfIO()
const doc = await io.read("../thalbern-rodin/pilot/rigged-all.glb")
const root = doc.getRoot()
const p = root.listMeshes()[0].listPrimitives()[0].getAttribute("POSITION")
const scale = JSON.parse(fs.readFileSync("character.json")).height / (p.getMax([])[1] - p.getMin([])[1])
function grow(a, stride = 3, start = 0) {
  const v = a.getArray().slice()
  for (let i = start; i < v.length; i += stride) for (let j = 0; j < 3; j++) v[i + j] *= scale
  a.setArray(v)
}
grow(p)
for (const n of root.listNodes()) n.setTranslation(n.getTranslation().map((x) => x * scale))
grow(root.listSkins()[0].getInverseBindMatrices(), 16, 12)
for (const a of new Set(
  root.listAnimations().flatMap((c) =>
    c
      .listChannels()
      .filter((t) => t.getTargetPath() === "translation")
      .map((t) => t.getSampler().getOutput()),
  ),
))
  grow(a)
const dir = "work/project/asset-library/characters/thalbern-rodin/pilot"
fs.mkdirSync(dir, { recursive: true })
await io.write(dir + "/rigged-all.glb", doc)
const mat = root.listMeshes()[0].listPrimitives()[0].getMaterial()
for (const [key, t] of [
  ["colour", mat.getBaseColorTexture()],
  ["normal", mat.getNormalTexture()],
  ["surface", mat.getMetallicRoughnessTexture()],
])
  fs.writeFileSync("work/" + key + ".png", t.getImage())
