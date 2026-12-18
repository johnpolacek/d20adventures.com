// Keep the original Meshopt streams (including vertex order) and texture bytes.
// Only the card gets new weights. glTF shares weights across a mesh's primitives,
// so leave the animated hand/elbow slots on the original node and skin a sibling.
import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer"

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const [, , input, output] = process.argv
const file = readFileSync(input)
const end = 20 + file.readUInt32LE(12)
const g = JSON.parse(file.toString("utf8", 20, end))
const bin = file.subarray(end + 8)
const isFace = (p) => g.materials[p.material].name === "face-card"
const mesh = g.meshes.find((m) => m.primitives.some(isFace))
const face = mesh.primitives.find(isFace)
const node = g.nodes.find((n) => n.mesh === g.meshes.indexOf(mesh))
const skin = g.skins[node.skin]

function decode(id) {
  const a = g.accessors[id]
  const v = g.bufferViews[a.bufferView]
  const ext = v.extensions.EXT_meshopt_compression
  const data = new Uint8Array(v.byteLength)
  MeshoptDecoder.decodeGltfBuffer(
    data,
    ext.count,
    ext.byteStride,
    bin.subarray(ext.byteOffset, ext.byteOffset + ext.byteLength),
    ext.mode,
    ext.filter
  )
  const Type = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType]
  const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type]
  const view = new Type(data.buffer, a.byteOffset ?? 0)
  const stride = (v.byteStride ?? size * Type.BYTES_PER_ELEMENT) / Type.BYTES_PER_ELEMENT
  return Array.from({ length: a.count }, (_, i) => Array.from(view.subarray(i * stride, i * stride + size)))
}

const { POSITION, TEXCOORD_0 } = face.attributes
assert.equal(g.accessors[POSITION].componentType, 5122)
assert(g.accessors[POSITION].normalized)
const head = skin.joints.findIndex((j) => g.nodes[j].name === "Head")
const inverse = decode(skin.inverseBindMatrices)[head]
const scale = 1000 * Math.hypot(...inverse.slice(0, 3))
const xyz = decode(POSITION)
const uv = decode(TEXCOORD_0)
const triangles = decode(face.indices).flat()
if (!output) {
  writeFileSync(1, JSON.stringify({ xyz, uv, triangles, scale }))
  process.exit(0)
}

const { source, targets } = JSON.parse(readFileSync(0, "utf8"))
assert.deepEqual({ xyz, uv, triangles, scale }, source, "Different card in packed copy")
assert(mesh.primitives.length > 1 && !node.matrix && !node.scale && !node.rotation && !node.translation)
for (const t of face.targets ?? []) {
  for (const id of Object.values(t))
    assert(
      decode(id).every((v) => v.every((x) => x === 0)),
      "Would lose an existing face correction"
    )
}
const parent = g.nodes.find((n) => n.children?.includes(g.nodes.indexOf(node)))
parent.children.push(g.nodes.length)
g.nodes.push({ name: "ExpressionCard", skin: node.skin, mesh: g.meshes.length })
mesh.primitives.splice(mesh.primitives.indexOf(face), 1)
g.meshes.push({
  name: "ExpressionCard",
  primitives: [face],
  weights: Object.keys(targets).map(() => 0),
  extras: { targetNames: Object.keys(targets), blinkLimit: 0.92 },
})
const chunks = [bin]
const [actual, fallback] = g.buffers
assert(fallback.extensions.EXT_meshopt_compression.fallback)
actual.byteLength = bin.length
face.targets = Object.values(targets).map((values) => {
  assert.equal(values.length, xyz.length)
  const data = new Int16Array(values.length * 4)
  values.forEach((v, i) => data.set(v, 4 * i))
  const bytes = new Uint8Array(data.buffer)
  const encoded = MeshoptEncoder.encodeGltfBuffer(bytes, values.length, 8, "ATTRIBUTES")
  const decoded = new Uint8Array(bytes.length)
  MeshoptDecoder.decodeGltfBuffer(decoded, values.length, 8, encoded, "ATTRIBUTES")
  assert.deepEqual(decoded, bytes)
  const view = {
    buffer: 1,
    byteOffset: fallback.byteLength,
    byteLength: bytes.length,
    byteStride: 8,
    target: 34962,
    extensions: {
      EXT_meshopt_compression: {
        buffer: 0,
        byteOffset: actual.byteLength,
        byteLength: encoded.length,
        byteStride: 8,
        count: values.length,
        mode: "ATTRIBUTES",
      },
    },
  }
  const padding = Buffer.alloc(-encoded.length & 3)
  chunks.push(encoded, padding)
  actual.byteLength += encoded.length + padding.length
  fallback.byteLength += bytes.length
  const bounds = (fn) => [0, 1, 2].map((k) => fn(...values.map((v) => v[k])))
  const accessor = {
    type: "VEC3",
    componentType: 5122,
    normalized: true,
    count: values.length,
    bufferView: g.bufferViews.push(view) - 1,
    min: bounds(Math.min),
    max: bounds(Math.max),
  }
  return { POSITION: g.accessors.push(accessor) - 1 }
})
const json = Buffer.from(JSON.stringify(g))
const padded = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)])
const size = 28 + padded.length + actual.byteLength
const header = (...words) => Buffer.from(new Uint32Array(words).buffer)
writeFileSync(
  output,
  Buffer.concat([header(0x46546c67, 2, size, padded.length, 0x4e4f534a), padded, header(actual.byteLength, 0x004e4942), ...chunks])
)
console.log(input.split("/").pop(), file.length, "->", size, "(+" + (size - file.length) + ")")
