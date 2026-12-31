// Lyra's hands, finished on the model she already had. hands.py does the work. This hands it the mesh and puts back
// what it made. It starts from the copies in work/, so it can be run again: bash src/run.sh
// It works in the folder it is run from, so another figure on the same rig has its own run.sh that calls this one.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import { gltfIO } from "../../../pipeline/gltf.ts"
import { posed } from "../../../pipeline/pose.ts"

const io = await gltfIO()
const figure = JSON.parse(fs.readFileSync("figure.json"))
for (const lod of [0, 1]) {
  const dir = `work/${lod}/`
  fs.mkdirSync(dir, { recursive: true })
  const doc = await io.read(`work/source-lod${lod}.glb`)
  const root = doc.getRoot()
  const mesh = root.listMeshes()[0]
  assert(!mesh.listPrimitives().some((p) => p.getMaterial().getName() === "hand-card"), "The source already has finished hands")
  const body = mesh.listPrimitives().find((p) => p.getMaterial().getName() === "pbr_material")
  const mat = body.getMaterial()
  const skin = root.listSkins()[0]
  const joints = skin.listJoints()
  const at = posed(null)(0)
  const binds = skin.getInverseBindMatrices()
  for (const key of ["POSITION", "NORMAL", "TEXCOORD_0", "JOINTS_0", "WEIGHTS_0", "_HAIR_TANGENT", "_HAIR_PROXY"]) {
    const from = body.getAttribute(key)
    const wide = from.getElementSize()
    const out = new Float32Array(from.getCount() * wide)
    for (let i = 0; i < from.getCount(); i++) out.set(from.getElement(i, []), i * wide)
    fs.writeFileSync(dir + key, out)
  }
  fs.writeFileSync(dir + "index", Uint32Array.from(body.getIndices().getArray()))
  fs.writeFileSync(dir + "color.img", mat.getBaseColorTexture().getImage())
  fs.writeFileSync(dir + "mr.img", mat.getMetallicRoughnessTexture().getImage())
  fs.writeFileSync(dir + "rig.json", JSON.stringify({ joints: joints.map((j) => j.getName()), world: joints.map((j) => at(j)), binds: joints.map((_, i) => binds.getElement(i, [])) }))
  execFileSync("uv", ["run", "-q", "--with", "numpy", "--with", "scipy", "--with", "pillow", "--with", "xatlas", "python3", `${import.meta.dirname}/hands.py`, String(lod)], { stdio: "inherit" })

  const load = (key, Type) => new Type(Uint8Array.from(fs.readFileSync(dir + "new-" + key)).buffer)
  const buffer = root.listBuffers()[0]
  const attribute = (type, array, normalized = false) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(array).setNormalized(normalized)
  // Joints that sat short of the knuckle, moved out to it, in the skeleton, the bind and every clip.
  for (const { joint, bind, shift, to } of JSON.parse(fs.readFileSync(dir + "new-rig.json"))) {
    binds.setElement(joint, bind)
    joints[joint].setTranslation(to)
    for (const clip of root.listAnimations())
      for (const channel of clip.listChannels()) {
        if (channel.getTargetNode() !== joints[joint] || channel.getTargetPath() !== "translation") continue
        assert(channel.getSampler().getInterpolation() !== "CUBICSPLINE")
        const keys = channel.getSampler().getOutput()
        const own = Float32Array.from({ length: keys.getCount() * 3 }, (_, i) => keys.getElement(Math.floor(i / 3), [])[i % 3] + shift[i % 3])
        channel.getSampler().setOutput(attribute("VEC3", own))
      }
  }
  // The cuffs' lining, on the body's own picture. A copy, as the hands' material starts from the body's.
  if (fs.existsSync(`${dir}new-body-color.webp`)) mat.getBaseColorTexture().setMimeType("image/webp").setImage(new Uint8Array(fs.readFileSync(`${dir}new-body-color.webp`)))
  const texture = (name) => doc.createTexture(name).setMimeType("image/webp").setImage(new Uint8Array(fs.readFileSync(`${dir}new-${name}.webp`)))
  const finish = mat.clone().setName("hand-card").setBaseColorTexture(texture("hand-color")).setNormalTexture(texture("hand-normal")).setMetallicRoughnessTexture(texture("hand-mr"))
  const hand = doc.createPrimitive().setMaterial(finish).setIndices(attribute("SCALAR", load("index", Uint16Array)))
  for (const [key, type, Type, normalized] of [
    ["POSITION", "VEC3", Int16Array, true],
    ["NORMAL", "VEC3", Int16Array, true],
    ["TEXCOORD_0", "VEC2", Uint16Array, true],
    ["JOINTS_0", "VEC4", Uint8Array, false],
    ["WEIGHTS_0", "VEC4", Uint8Array, true],
    ["_HAIR_TANGENT", "VEC4", Int16Array, true],
    ["_HAIR_PROXY", "VEC4", Int16Array, true],
  ])
    hand.setAttribute(key, attribute(type, load(key, Type), normalized))
  mesh.addPrimitive(hand)
  const places = body.getAttribute("POSITION")
  for (const [i, ...to] of JSON.parse(fs.readFileSync(dir + "new-tucked.json"))) places.setElement(i, to)
  const wide = body.getIndices().getArray().constructor
  body.getIndices().setArray(wide.from(load("kept", Uint32Array)))
  const file = `lod${lod}.glb`
  await io.write(file, doc)
  const row = figure.lods[lod]
  row.triangles = mesh.listPrimitives().reduce((n, p) => n + p.getIndices().getCount() / 3, 0)
  row.megabytes = +(fs.statSync(file).size / 1024 ** 2).toFixed(2)
  console.log(row)
}
fs.writeFileSync("figure.json", JSON.stringify(figure, null, 2) + "\n")
