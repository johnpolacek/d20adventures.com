// Keep packed streams on the original grid. Only replace sparse hand deltas
// and partition the body's triangles. Never simplify or requantize the rig.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import { gltfIO } from "../../../pipeline/gltf.ts"
import { playedShot } from "../../../pipeline/played-shot.ts"
import { posed } from "../../../pipeline/pose.ts"

const source = "../thalbern-scabbard/"
const io = await gltfIO()
const maps = process.argv[3] !== "shape"
const info = {
  id: "thalbern-hand-polish", name: "Thalbern (hand polish)",
  previous: "thalbern-scabbard", compareLabel: "Hand polish", cast: [],
}
const read = name => JSON.parse(fs.readFileSync(source + name))
const write = (name, json) => fs.writeFileSync(name, JSON.stringify(json, null, 2) + "\n")
const figure = { ...read("figure.json"), ...info }

for (const [lod, row] of figure.lods.entries()) {
  const doc = await io.read(source + row.file)
  const root = doc.getRoot()
  const mesh = root.listMeshes()[0]
  const body = mesh.listPrimitives()[0]
  const mat = body.getMaterial()
  const skin = root.listSkins()[0]
  const joints = skin.listJoints()
  const shoot = root.listAnimations().find(a => a.getName() === "Shoot")
  const file = "work/" + lod
  const save = (key, a) => fs.writeFileSync(file + key, Buffer.from(a.buffer, a.byteOffset, a.byteLength))
  const load = (key, Type) => new Type(Uint8Array.from(fs.readFileSync(file + key)).buffer)
  const stage = playedShot(joints, shoot)
  stage.sample(1.4)
  const handle = stage.bow.children.find(obj => obj.geometry?.type === "LatheGeometry")
  write(file + "grip.json", {
    matrix: stage.bow.matrix.toArray(),
    rings: handle.geometry.parameters.points.map(p => [p.y * 1000, p.x * 1000]),
  })
  stage.dispose()
  write(file + ".json", [
    joints.map(posed(null)(0)), joints.map(posed(shoot)(1.4)),
    joints.map((_, i) => skin.getInverseBindMatrices().getElement(i, [])),
  ])
  for (const key of ["POSITION", "NORMAL", "JOINTS_0", "WEIGHTS_0", "TEXCOORD_0"]) {
    const a = body.getAttribute(key)
    const out = new Float32Array(a.getCount() * a.getElementSize())
    for (let i = 0; i < a.getCount(); i++) out.set(a.getElement(i, []), i * a.getElementSize())
    save(key, out)
  }
  const indices = body.getIndices()
  save("index", Uint32Array.from(indices.getArray()))
  for (const side of [0, 1]) {
    const a = body.listTargets()[side].getAttribute("POSITION")
    assert(a.getNormalized() && a.getArray() instanceof Int16Array)
    save("curl" + side, a.getArray())
  }
  if (!lod && maps) {
    for (const key of ["BaseColor", "Normal", "MetallicRoughness"])
      save(key + ".webp", mat["get" + key + "Texture"]().getImage())
  }
  execFileSync(process.argv[2], ["src/fit.py", String(lod), maps ? "maps" : "shape"], { stdio: "inherit" })
  for (const side of [0, 1]) {
    const ids = load("edit" + side, Uint32Array)
    for (const key of ["POSITION", "NORMAL"]) {
      const a = body.listTargets()[side].getAttribute(key)
      const data = load(key + side, Float32Array)
      for (const [i, id] of ids.entries()) a.setElement(id, data.subarray(3*i, 3*i+3))
    }
  }
  if (!maps) {
    await io.write("work/shape-" + row.file, doc)
    continue
  }
  if (maps) {
    const tex = name => doc.createTexture("hand-" + name).setMimeType("image/webp").setImage(load(name + ".webp", Uint8Array))
    const material = mat.clone().setName("hand-card")
      .setBaseColorTexture(tex("color")).setNormalTexture(tex("normal")).setMetallicRoughnessTexture(tex("mr"))
    const hand = doc.createPrimitive().setMaterial(material)
    const orig = load("original", Uint32Array)
    const faces = load("faces", Uint32Array)
    const cut = load("cut", Uint8Array)
    const uv = load("uv", Float32Array)
    const all = indices.getArray()
    assert.equal(cut.length * 3, all.length)
    let j = 0
    for (let i = 0; i < all.length; i++) if (cut[Math.floor(i / 3)]) assert.equal(orig[faces[j++]], all[i])
    assert.equal(j, faces.length)
    indices.setArray(all.filter((_, i) => !cut[Math.floor(i / 3)]))
    hand.setIndices(indices.clone().setArray(Uint16Array.from(faces)))
    assert(orig.length < 65536)
    function copy(from, to, target) {
      for (const key of from.listSemantics()) {
        const a = from.getAttribute(key)
        const src = a.getArray()
        const size = a.getElementSize()
        const data = new src.constructor(orig.length * size)
        for (const [i, id] of orig.entries()) data.set(src.subarray(size*id, size*(id+1)), size*i)
        const out = a.clone().setArray(data)
        if (key === "TEXCOORD_0") for (let i = 0; i < orig.length; i++) out.setElement(i, uv.subarray(i*2,i*2+2))
        if (target) {
          // Sparse glTF Transform writes decoded values. Integer accessors
          // would truncate normalized curl deltas to zero here.
          if (key !== "COLOR_0") out.setArray(Float32Array.from(data, x => x / 32767)).setNormalized(false)
          out.setSparse(true)
        }
        to.setAttribute(key, out)
      }
    }
    copy(body, hand, false)
    for (const old of body.listTargets()) {
      const target = doc.createPrimitiveTarget()
      copy(old, target, true)
      hand.addTarget(target)
    }
    mesh.addPrimitive(hand)
  }
  await io.write(row.file, doc)
  const decoded = (await io.read(row.file)).getRoot()
  assert.equal(decoded.listAnimations().length, 21)
  assert.equal(decoded.listSkins()[0].listJoints().length, 61)
  const parts = decoded.listMeshes()[0].listPrimitives()
  assert.equal(parts.reduce((sum, p) => sum + p.getIndices().getCount(), 0), row.triangles * 3)
  if (maps) {
    const orig = load("original", Uint32Array)
    const hand = parts.at(-1)
    assert.equal(hand.listTargets().length, 4)
    for (const [i, attr] of [hand, ...hand.listTargets()].entries()) {
      const old = [body, ...body.listTargets()][i]
      for (const key of attr.listSemantics()) {
        if (key === "TEXCOORD_0") continue
        const src = old.getAttribute(key), dst = attr.getAttribute(key)
        for (const [k, j] of orig.entries()) {
          const a = src.getElement(j, []), b = dst.getElement(k, [])
          assert(a.every((x, n) => Math.abs(x - b[n]) < 1e-7), key + " changed after export")
        }
      }
    }
  }
  row.megabytes = +(fs.statSync(row.file).size / 1024**2).toFixed(2)
  console.log(row)
}
if (!maps) process.exit(0)
write("character.json", { ...read("character.json"), ...info, trialOf: info.previous })
write("figure.json", figure)
for (const file of [figure.front, figure.thumb]) fs.copyFileSync(source + file, file)
