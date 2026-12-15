import assert from "node:assert/strict"
import test from "node:test"
import { Document } from "@gltf-transform/core"
import sharp from "sharp"
import { GLTF_HAIR_PROXY, GLTF_HAIR_TANGENT } from "../../packages/stage/src/figures/hair"
import { packMeshopt } from "./gltf"
import { bakeHair, stripHair } from "./hair"

async function makeSyntheticHeadDoc(opts: { withHeadJoint?: boolean; darkHair?: boolean } = {}): Promise<Document> {
  const { withHeadJoint = true, darkHair = true } = opts
  const doc = new Document()
  const buf = doc.createBuffer()

  // Build a simple UV sphere (radius 0.12m, centered at y=1.68) with skin on lower front and hair on upper/back
  const latSteps = 16
  const lonSteps = 24
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const joints: number[] = []
  const weights: number[] = []
  const indices: number[] = []

  for (let iy = 0; iy <= latSteps; iy++) {
    const v = iy / latSteps
    const phi = v * Math.PI
    for (let ix = 0; ix <= lonSteps; ix++) {
      const u = ix / lonSteps
      const theta = u * Math.PI * 2
      const nx = Math.sin(phi) * Math.sin(theta)
      const ny = Math.cos(phi)
      const nz = Math.sin(phi) * Math.cos(theta)
      positions.push(nx * 0.12, 1.68 + ny * 0.14, nz * 0.12)
      normals.push(nx, ny, nz)
      uvs.push(u, v)
      joints.push(0, 0, 0, 0)
      weights.push(1, 0, 0, 0)
    }
  }
  const stride = lonSteps + 1
  for (let iy = 0; iy < latSteps; iy++) {
    for (let ix = 0; ix < lonSteps; ix++) {
      const a = iy * stride + ix
      const b = a + 1
      const c = a + stride
      const d = c + 1
      indices.push(a, c, b, b, c, d)
    }
  }

  // Paint a 64x64 texture: top (v < 0.42) and back (|u - 0.5| < 0.35) are hair; lower front is warm skin
  const W = 64
  const H = 64
  const rgba = Buffer.alloc(W * H * 4)
  const hairRgb = darkHair ? [28, 22, 18] : [210, 198, 172]
  const skinRgb = [196, 150, 132]
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1)
    for (let x = 0; x < W; x++) {
      const u = x / (W - 1)
      const frontFace = v >= 0.35 && v <= 0.85 && (u < 0.22 || u > 0.78)
      const c = frontFace ? skinRgb : hairRgb
      const p = (y * W + x) * 4
      rgba[p] = c[0]
      rgba[p + 1] = c[1]
      rgba[p + 2] = c[2]
      rgba[p + 3] = 255
    }
  }
  const png = await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer()
  const tex = doc.createTexture("base").setImage(new Uint8Array(png)).setMimeType("image/png")
  const mat = doc.createMaterial("pbr_material").setBaseColorTexture(tex)

  const prim = doc
    .createPrimitive()
    .setMaterial(mat)
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(positions)).setBuffer(buf))
    .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(new Float32Array(normals)).setBuffer(buf))
    .setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(uvs)).setBuffer(buf))
    .setAttribute("JOINTS_0", doc.createAccessor().setType("VEC4").setArray(new Uint16Array(joints)).setBuffer(buf))
    .setAttribute("WEIGHTS_0", doc.createAccessor().setType("VEC4").setArray(new Float32Array(weights)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint16Array(indices)).setBuffer(buf))

  const mesh = doc.createMesh("head").addPrimitive(prim)
  const node = doc.createNode("char").setMesh(mesh)
  if (withHeadJoint) {
    const headJoint = doc.createNode("Head")
    const ibm = doc
      .createAccessor()
      .setType("MAT4")
      .setArray(new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]))
      .setBuffer(buf)
    const skin = doc.createSkin("rig").addJoint(headJoint).setInverseBindMatrices(ibm)
    node.setSkin(skin)
  }
  doc.createScene().addChild(node)
  return doc
}

test("bakeHair skips rigs without a Head bone unless forced", async () => {
  const doc = await makeSyntheticHeadDoc({ withHeadJoint: false })
  const res = await bakeHair(doc)
  assert.equal(res, null)
})

test("bakeHair writes unit tangents, masks crown hair without touching front face, and survives packMeshopt", async () => {
  const doc = await makeSyntheticHeadDoc({ withHeadJoint: true, darkHair: true })
  const report = await bakeHair(doc)
  assert.ok(report)
  assert.ok(report.hairVerts > 50, `expected >50 hair verts, got ${report.hairVerts}`)
  assert.ok(report.hairVerts < report.totalVerts, "front face skin should remain unmasked")

  const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0]
  const tanAcc = prim.getAttribute(GLTF_HAIR_TANGENT)
  const prxAcc = prim.getAttribute(GLTF_HAIR_PROXY)
  assert.ok(tanAcc && prxAcc)

  // Every vertex tangent & proxy normal must be finite unit length; mask & cavity in [0, 1]
  const v = [0, 0, 0, 0]
  for (let i = 0; i < tanAcc.getCount(); i++) {
    tanAcc.getElement(i, v)
    const len = Math.hypot(v[0], v[1], v[2])
    assert.ok(Math.abs(len - 1) < 1e-3, `tangent not unit length at ${i}: ${len}`)
    assert.ok(v[3] >= 0 && v[3] <= 1, `mask out of range at ${i}: ${v[3]}`)
    prxAcc.getElement(i, v)
    const pLen = Math.hypot(v[0], v[1], v[2])
    assert.ok(Math.abs(pLen - 1) < 1e-3, `proxy normal not unit length at ${i}: ${pLen}`)
    assert.ok(v[3] >= 0 && v[3] <= 1, `cavity out of range at ${i}: ${v[3]}`)
  }

  // Must survive meshopt compression intact
  await packMeshopt(doc)
  const packedPrim = doc.getRoot().listMeshes()[0].listPrimitives()[0]
  assert.ok(packedPrim.getAttribute(GLTF_HAIR_TANGENT))
  assert.ok(packedPrim.getAttribute(GLTF_HAIR_PROXY))

  // stripHair removes both cleanly
  assert.equal(stripHair(doc), 2)
  assert.equal(packedPrim.getAttribute(GLTF_HAIR_TANGENT), null)
  assert.equal(packedPrim.getAttribute(GLTF_HAIR_PROXY), null)
})
