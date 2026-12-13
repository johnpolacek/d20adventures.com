// Asset-level invariants for every detail level, including the face UV
// channel. Page captures are a separate check against the actual runtime.
import { mul, posed, skinPoint } from "../../../pipeline/pose.ts"
import { Matrix4, Vector3 } from "three"
import { gltfIO } from "../../../pipeline/gltf.ts"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
const read = (p) => JSON.parse(readFileSync(p, "utf8"))
const io = await gltfIO(),
  base = read("../thalbern-hi3d/figure.json"),
  meta = read("figure.json")
for (const k of ["height", "clips", "cast", "party"]) assert.deepEqual(meta[k], base[k])
assert.equal(meta.height, 1.82)
assert.equal(meta.previous, base.id)
assert.equal(meta.compareLabel, "Polished")
for (const item of meta.lods) {
  const root = (await io.read(item.file)).getRoot()
  const bones = root.listSkins()[0].listJoints()
  assert.equal(bones.length, 59)
  const shot = root.listAnimations().find((c) => c.getName() === "Shoot")
  assert.equal(bones.find((b) => b.getName() === "RightHand").getExtras().d20PosedShot, true)
  assert.equal(meta.motion.lands.Shoot, 1.5)
  const mesh = root.listMeshes()[0]
  assert.deepEqual(mesh.getWeights(), [0, 0, 0, 0])
  assert.deepEqual(mesh.getExtras().targetNames, ["Curl.L", "Curl.R", "Open.R", "Elbow.R"])
  const keyed = root.listAnimations().flatMap((a) => a.listChannels().filter((c) => c.getTargetPath() === "weights"))
  assert.equal(keyed.length, 1)
  assert.ok(shot.listChannels().includes(keyed[0]))
  assert.equal(keyed[0].getTargetNode().getMesh(), mesh)
  const sampler = keyed[0].getSampler()
  const values = sampler.getOutput().getArray()
  assert.equal(values.length, 4 * sampler.getInput().getCount())
  const shapeAt = (i) => Array.from(values.slice(4 * i, 4 * i + 4))
  assert.deepEqual(shapeAt(42), [1, 1, 0, 1])
  assert.deepEqual(shapeAt(48), [1, 0, 1, 1])
  assert.deepEqual(shapeAt(0), [1, 0, 1, 0])
  assert.deepEqual(shapeAt(0), shapeAt(values.length / 4 - 1))
  for (let i = 1; i < values.length / 4; i++) {
    assert.ok(Math.abs(shapeAt(i)[3] - shapeAt(i - 1)[3]) < 0.17, item.file + " elbow pop at sample " + i)
  }
  checkSleeve(root.listSkins()[0], mesh.listPrimitives()[0], shot, item.file)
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
    const body = p === mesh.listPrimitives()[0]
    assert.equal(p.listTargets().length, 4)
    if (body) assert.equal(p.getAttribute("COLOR_0").getType(), "VEC4")
    for (const target of p.listTargets()) {
      if (body) {
        const tint = target.getAttribute("COLOR_0")
        assert.equal(tint.getType(), "VEC4")
        assert.equal(tint.getCount(), size)
        const rgba = tint.getArray()
        assert.equal(
          rgba.some((v) => v < 0),
          target.getName() === "Elbow.R",
        )
        assert.ok(
          rgba.every((v, i) => (i % 4 === 3 ? v === 0 : v > -1 && v <= 0)),
          item.file + " invalid elbow shade",
        )
      }
      for (const field of ["POSITION", "NORMAL"]) {
        const delta = target.getAttribute(field)
        assert.equal(delta.getCount(), size)
        const a = delta.getArray()
        assert.ok(a.every(Number.isFinite))
        assert.equal(
          a.some((x) => x !== 0),
          body,
        )
        if (field === "POSITION")
          assert.ok(
            a.every((x) => Math.abs(x) < (target.getName() === "Elbow.R" ? 0.13 : 0.06)),
            item.file + " excess correction " + target.getName(),
          )
      }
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

// Measure the exported cloth along the outside of the bend. Linear
// skinning alone loses most of the elbow's depth in this pose.
function checkSleeve(skin, body, shot, file) {
  const at = posed(shot)(1.4)
  const bones = skin.listJoints()
  const matrices = bones.map((b, i) => mul(at(b), skin.getInverseBindMatrices().getElement(i, [])))
  const index = (name) => bones.findIndex((b) => b.getName() === name)
  const joint = (name) => new Vector3().fromArray(at(bones[index(name)]), 12)
  const elbow = joint("RightForeArm")
  const upper = joint("RightArm").sub(elbow).normalize()
  const lower = joint("RightHand").sub(elbow).normalize()
  const back = upper.clone().add(lower).normalize().negate()
  // Compare the bend axis in each segment's bind space. A large
  // difference here winds the weave even if the hand follows its path.
  const hinge = upper.clone().cross(lower).normalize()
  const axis = (name) => hinge.clone().transformDirection(new Matrix4().fromArray(matrices[index(name)]).invert())
  const twist = (axis("RightArm").angleTo(axis("RightForeArm")) * 180) / Math.PI
  assert.ok(twist < 65, file + " excessive right elbow twist " + twist)
  const delta = body
    .listTargets()
    .find((t) => t.getName() === "Elbow.R")
    .getAttribute("POSITION")
  let depth = -Infinity
  for (let i = 0; i < delta.getCount(); i++) {
    const d = delta.getElement(i, [])
    if (!d.some((x) => Math.abs(x) > 1e-5)) continue
    const get = (name) => body.getAttribute(name).getElement(i, [])
    const p = get("POSITION").map((v, k) => v + d[k])
    const world = skinPoint(p, get("JOINTS_0"), get("WEIGHTS_0"), matrices)
    depth = Math.max(depth, new Vector3(...world).sub(elbow).dot(back))
  }
  console.log(file, "elbow twist", Math.round(twist), "degrees, outer sleeve depth", Math.round(depth * 1000), "mm")
  assert.ok(depth > 0.035 && depth < 0.055, file + " collapsed or inflated elbow")
}
