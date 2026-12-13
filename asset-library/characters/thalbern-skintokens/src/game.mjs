// Work on the approved figure's packed data. Replace only the two
// compressed body influence streams, keeping every other byte of BIN.
import { gltfIO, readUnpacked } from "../../../pipeline/gltf.ts"
import fs from "node:fs"
import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib"
import assert from "node:assert/strict"
import { MeshoptEncoder } from "meshoptimizer"
import sharp from "sharp"
const io = await gltfIO()
const [command, tag = "base"] = process.argv.slice(2)

const write = (p, data) => fs.writeFileSync(p, JSON.stringify(data, null, 2) + "\n")
const body = (root) => root.listMeshes()[0].listPrimitives()[0]
const unwrap = (data) => {
  const n = data.readUInt32LE(12)
  return [JSON.parse(data.toString("utf8", 20, 20 + n)), data.subarray(28 + n)]
}
function replace(data, arrays) {
  const [j, b] = unwrap(data)
  const views = j.bufferViews
    .flatMap((v) => [v.extensions?.EXT_meshopt_compression || v])
    .filter((v) => v.buffer === 0)
  const replacements = Object.entries(arrays)
    .map(([field, a]) => {
      const accessor = j.accessors[j.meshes[0].primitives[0].attributes[field]]
      const v = j.bufferViews[accessor.bufferView].extensions.EXT_meshopt_compression
      assert.equal(v.mode, "ATTRIBUTES")
      assert(!v.filter && !accessor.byteOffset && a.length === v.byteStride * v.count)
      assert.equal(j.accessors.filter((acc) => acc.bufferView === accessor.bufferView).length, 1)
      const packed = Buffer.from(MeshoptEncoder.encodeGltfBuffer(a, v.count, v.byteStride, v.mode))
      return { v, packed }
    })
    .sort((a, b) => b.v.byteOffset - a.v.byteOffset)
  let binary = b
  const pad = (n) => Math.ceil(n / 4) * 4
  for (const { v, packed } of replacements) {
    const off = v.byteOffset
    const next = off + pad(v.byteLength)
    const offsetDelta = pad(packed.length) - pad(v.byteLength)
    for (const u of views) {
      if (u.byteOffset >= next) u.byteOffset += offsetDelta
      else if (u !== v) assert((u.byteOffset || 0) + u.byteLength <= off)
    }
    binary = Buffer.concat([
      binary.subarray(0, off),
      packed,
      Buffer.alloc(pad(packed.length) - packed.length),
      binary.subarray(next),
    ])
    v.byteLength = packed.length
    j.buffers[0].byteLength += offsetDelta
  }
  const json = Buffer.from(JSON.stringify(j))
  const header = Buffer.from(data.subarray(0, 20)),
    chunk = Buffer.alloc(8)
  header.writeUInt32LE(28 + pad(json.length) + binary.length, 8)
  header.writeUInt32LE(pad(json.length), 12)
  chunk.writeUInt32LE(binary.length)
  chunk.write("BIN\0", 4)
  return Buffer.concat([header, json, Buffer.alloc(pad(json.length) - json.length, 32), chunk, binary])
}
async function unpack(file, dest) {
  const doc = await readUnpacked(io, file)
  const root = doc.getRoot()
  for (const ext of root.listExtensionsUsed())
    if (["EXT_meshopt_compression", "EXT_texture_webp", "KHR_mesh_quantization"].includes(ext.extensionName))
      ext.dispose()
  for (const image of root.listTextures())
    image
      .setImage(await sharp(image.getImage()).png({ compressionLevel: 2 }).toBuffer())
      .setMimeType("image/png")
      .setURI("")
  await io.write(dest, doc)
}
for (let i = 0; i < 3; i++) {
  const lod = "lod" + i + ".glb"
  const file = command === "test" ? "work/test-" + lod : lod
  const base = "work/base/" + lod
  const root = (await io.read(base)).getRoot()
  const p = body(root)
  const skin = root.listSkins()[0]
  const prefix = "work/body" + i
  if (command === "freeze" || command === "restore") {
    // Store only the changed influence data. XOR with the original body so
    // unchanged regions cost almost nothing, and require its exact hash.
    const fields = ["JOINTS_0", "WEIGHTS_0"]
    const base = Buffer.concat(
      fields.map((k) =>
        Buffer.from(
          p.getAttribute(k).getArray().buffer,
          p.getAttribute(k).getArray().byteOffset,
          p.getAttribute(k).getArray().byteLength,
        ),
      ),
    )
    const filename = "src/seed17-lod" + i + ".br"
    const freeze = command === "freeze"
    const path = (k) => prefix + ".17." + k
    const delta = freeze
      ? Buffer.concat(fields.map((k) => fs.readFileSync(path(k))))
      : brotliDecompressSync(fs.readFileSync(filename))
    assert.equal(base.length, delta.length)
    for (let j = 0; j < delta.length; j++) delta[j] ^= base[j]
    if (freeze)
      fs.writeFileSync(filename, brotliCompressSync(delta, { params: { [constants.BROTLI_PARAM_QUALITY]: 7 } }))
    else {
      const cut = p.getAttribute(fields[0]).getArray().byteLength
      fs.writeFileSync(path(fields[0]), delta.subarray(0, cut))
      fs.writeFileSync(path(fields[1]), delta.subarray(cut))
    }
  } else if (command === "extract") {
    const joints = skin.listJoints().map((n, id) => [n.getName(), skin.getInverseBindMatrices().getElement(id, [])])
    write(prefix + ".json", joints)
    const pos = p.getAttribute("POSITION")
    const data = new Float32Array(pos.getCount() * 3)
    for (let a = 0; a < pos.getCount(); a++) data.set(pos.getElement(a, []), a * 3)
    fs.writeFileSync(prefix + ".xyz", data)
    for (const k of ["JOINTS_0", "WEIGHTS_0"]) fs.writeFileSync(prefix + "." + k, p.getAttribute(k).getArray())
    if (!i) await unpack(base, "work/base-edit.glb")
  } else if (command === "patch" || command === "test") {
    const fields = Object.fromEntries(
      ["JOINTS_0", "WEIGHTS_0"].map((k) => [k, fs.readFileSync(prefix + "." + tag + "." + k)]),
    )
    fs.writeFileSync(file, replace(fs.readFileSync(base), fields))
    const trial = (await io.read(file)).getRoot()
    assert.equal(trial.listAnimations().length, 20)
    assert.equal(trial.listSkins()[0].listJoints().length, 59)
    const w = body(trial).getAttribute("WEIGHTS_0").getArray()
    const joints = body(trial).getAttribute("JOINTS_0").getArray()
    assert(joints.every((v) => v < 59))
    for (let row = 0; row < w.length; row += 4) assert.equal(w[row] + w[row + 1] + w[row + 2] + w[row + 3], 65535)
    const attrs = Object.entries(fields).map(([k, b]) => {
      const result = body(trial).getAttribute(k)
      assert.equal(
        Buffer.compare(
          Buffer.from(result.getArray().buffer, result.getArray().byteOffset, result.getArray().byteLength),
          b,
        ),
        0,
      )
      return p.getAttribute(k)
    })
    const compareArrays = (a, b) =>
      assert.equal(
        Buffer.compare(
          Buffer.from(a.buffer, a.byteOffset, a.byteLength),
          Buffer.from(b.buffer, b.byteOffset, b.byteLength),
        ),
        0,
      )
    const acc = trial.listAccessors()
    assert.equal(acc.length, root.listAccessors().length)
    root.listAccessors().forEach((a, j) => {
      if (!attrs.includes(a)) compareArrays(a.getArray(), acc[j].getArray())
    })
    root.listTextures().forEach((t, j) => compareArrays(t.getImage(), trial.listTextures()[j].getImage()))
    const clean = (f) => {
      const [j] = unwrap(fs.readFileSync(f))
      delete j.buffers[0].byteLength
      for (const v of j.bufferViews) {
        const raw = v.extensions?.EXT_meshopt_compression || v
        delete raw.byteOffset
      }
      for (const k of Object.keys(fields))
        delete j.bufferViews[j.accessors[j.meshes[0].primitives[0].attributes[k]].bufferView].extensions
          .EXT_meshopt_compression.byteLength
      return j
    }
    assert.deepEqual(clean(base), clean(file))
    console.log(file, acc.length - 2, "unchanged accessors,", trial.listTextures().length, "unchanged images")
    if (!i) await unpack(file, "work/" + tag + "-edit.glb")
  } else throw Error("expected extract, patch, test, freeze or restore")
}
