import assert from "node:assert/strict"
import test from "node:test"
import { Document } from "@gltf-transform/core"
import sharp from "sharp"
import { IcosahedronGeometry, Vector3 } from "three"
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js"
import { type Part, part } from "./part-gear"

// A ball with a hilt standing out of it, all one skin, in a cloth of one colour.
async function fused() {
  const ball = new IcosahedronGeometry(0.3, 24)
  ball.deleteAttribute("normal")
  ball.deleteAttribute("uv")
  const skin = mergeVertices(ball, 1e-5)
  const at = skin.attributes.position
  const uv = new Float32Array(at.count * 2)
  const normal = new Float32Array(at.count * 3)
  for (let i = 0; i < at.count; i++) {
    const p = new Vector3().fromBufferAttribute(at, i)
    // Each half of it has its own half of the picture.
    uv.set([(p.x / 0.3 + 1) * 0.24 + (p.z > 0 ? 0 : 0.5), (p.y / 0.3 + 1) * 0.48], i * 2)
    normal.set(p.clone().normalize().toArray(), i * 3)
    if (p.z > 0 && Math.hypot(p.x, p.y) < 0.045) at.setXYZ(i, p.x, p.y, p.z + 0.2)
  }
  const doc = new Document()
  const buffer = doc.createBuffer()
  const accessor = (type: "VEC2" | "VEC3" | "SCALAR", array: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
  const png = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#6b4a2a" } }).png().toBuffer()
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", accessor("VEC3", new Float32Array(at.array)))
    .setAttribute("NORMAL", accessor("VEC3", normal))
    .setAttribute("TEXCOORD_0", accessor("VEC2", uv))
    .setIndices(accessor("SCALAR", new Uint32Array(skin.index?.array ?? [])))
    .setMaterial(doc.createMaterial("skin").setBaseColorTexture(doc.createTexture("skin").setImage(png).setMimeType("image/png")))
  doc.createMesh("figure").addPrimitive(prim)
  return { doc, prim }
}
const hilt: Part = { name: "gear-sword-hilt", line: [[0, 0, 0.36, 0.05], [0, 0, 0.5, 0.06]], most: 0.09 }

// How many edges of these corners have one face alone beside them, points told apart by where they are.
function open(prim: Awaited<ReturnType<typeof fused>>["prim"], from: number, to: number) {
  const [at, index] = [prim.getAttribute("POSITION"), prim.getIndices()]
  const key = (i: number) => at?.getElement(index?.getScalar(i) ?? 0, [0, 0, 0]).map((v) => v.toFixed(5)).join()
  const edges = new Map<string, number>()
  for (let i = from; i < to; i += 3) for (let k = 0; k < 3; k++) {
    const edge = [key(i + k), key(i + ((k + 1) % 3))].sort().join("|")
    edges.set(edge, (edges.get(edge) ?? 0) + 1)
  }
  return [...edges.values()].filter((n) => n === 1).length
}

test("a hilt fused to the skin comes away as a run of its own and the body is closed behind it", async () => {
  const { doc, prim } = await fused()
  const cut = await part(doc, [hilt])
  assert.deepEqual(cut?.runs.map((r) => r.name), ["skin", "gear-sword-hilt"])
  const [body, sword] = cut?.runs ?? []
  assert.equal(body.corners + sword.corners, prim.getIndices()?.getCount())
  assert.equal(body.points + sword.points, prim.getAttribute("POSITION")?.getCount())
  assert.ok(sword.corners > 90)
  assert.equal(open(prim, 0, body.corners), 0)
  // None of what stood out is left on the body.
  const at = prim.getAttribute("POSITION")
  for (let i = 0; i < body.corners; i++) assert.ok((at?.getElement(prim.getIndices()?.getScalar(i) ?? 0, [0, 0, 0])[2] ?? 1) < 0.4)
  // A point that faces nowhere blacks out the whole picture in the game.
  const normal = prim.getAttribute("NORMAL")
  for (let i = 0; i < (normal?.getCount() ?? 0); i++) assert.ok(Math.abs(Math.hypot(...(normal?.getElement(i, [0, 0, 0]) ?? [])) - 1) < 1e-3)
  // And it is cut once.
  assert.equal(await part(doc, [hilt]), null)
})

test("a weapon left off for good leaves no run behind", async () => {
  const { doc, prim } = await fused()
  const cut = await part(doc, [{ ...hilt, name: undefined, drop: true }])
  assert.deepEqual(cut?.runs.map((r) => r.name), ["skin"])
  assert.equal(open(prim, 0, prim.getIndices()?.getCount() ?? 0), 0)
})
