// Asset-level invariants for every detail level, including the face UV
// channel. Page captures are a separate check against the actual runtime.
import { gltfIO } from "../../../pipeline/gltf.ts"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
const read = (p) => JSON.parse(readFileSync(p, "utf8"))
const io = await gltfIO(),
  base = read("../thalbern-hi3d/figure.json"),
  meta = read("figure.json")
for (const k of ["height", "clips"]) assert.deepEqual(meta[k], base[k])
assert.equal(meta.height, 1.82)
assert.equal(meta.compareLabel, "Polished")
for (const [l, item] of meta.lods.entries()) {
  const root = (await io.read(item.file)).getRoot()
  const bones = root.listSkins()[0].listJoints()
  assert.equal(bones.length, 59)
  const shot = root.listAnimations().find((c) => c.getName() === "Shoot")
  assert.equal(bones.find((b) => b.getName() === "RightHand").getExtras().d20PosedShot, true)
  assert.equal(meta.motion.lands.Shoot, 1.5)
  const fingers = new Set()
  for (const channel of shot.listChannels()) {
    if (channel.getTargetPath() !== "rotation") continue
    const name = channel.getTargetNode().getName()
    const keys = channel.getSampler().getOutput()
    if (/Hand(Thumb|Index|Middle|Ring|Pinky)[123]$/.test(name)) fingers.add(name)
    const rotation = (i) => keys.getElement(i, [])
    const cosine = (a, b) => Math.abs(a.reduce((sum, v, k) => sum + v * b[k], 0))
    assert.ok(cosine(rotation(0), rotation(keys.getCount() - 1)) > 0.99999, item.file + " Shoot loop " + name)
    if (name.endsWith("ForeArmRoll")) {
      for (let i = 1; i < keys.getCount(); i++)
        assert.ok(cosine(rotation(i - 1), rotation(i)) > 0.98, item.file + " Shoot sleeve flip " + i)
    }
  }
  assert.equal(fingers.size, 30)
  const names = root.listAnimations().map((a) => a.getName())
  assert.deepEqual(names.sort(), meta.clips.slice().sort())
  // A lost specular extension restores a bright reflection over the pupil.
  const face = new Set(["eye", "lid"])
  let count = 0
  for (const p of root.listMeshes().flatMap((m) => m.listPrimitives())) {
    const size = p.getAttribute("POSITION").getCount()
    for (const attr of p.listAttributes()) {
      assert.equal(attr.getCount(), size, item.file + " " + attr.getType())
      assert.ok(attr.getArray().every(Number.isFinite))
    }
    const m = p.getMaterial()
    if (face.delete(m.getName())) {
      assert.ok(p.getAttribute("COLOR_0"), item.file + " lost lid shading")
      assert.ok(m.getBaseColorTexture(), item.file + " missing iris atlas")
      const strength = m.getExtension("KHR_materials_specular")?.getSpecularFactor()
      assert.ok(strength <= (m.getName() === "eye" ? 0.2 : 0.4), item.file + " " + m.getName() + " glare")
    }
    for (const info of [m.getBaseColorTextureInfo(), m.getNormalTextureInfo(), m.getMetallicRoughnessTextureInfo()]) {
      if (info) assert.ok(p.getAttribute("TEXCOORD_" + info.getTexCoord()))
    }
    assert.ok(
      p
        .getAttribute("JOINTS_0")
        .getArray()
        .every((id) => id < bones.length),
    )
    assert.ok(
      p
        .getIndices()
        .getArray()
        .every((id) => id < size),
    )
    count += p.getIndices().getCount() / 3
  }
  assert.equal(face.size, 0, item.file + " missing " + [...face].join(", "))
  assert.equal(count, item.triangles)
  console.log(item.file, count, "triangles,", bones.length, "joints,", names.length, "clips, UV sets and indices OK")
}
