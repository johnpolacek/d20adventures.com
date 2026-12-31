// Run: pnpm exec tsx --test --test-concurrency=1 asset-library/pipeline/unfuse.test.ts
import assert from "node:assert/strict"
import test from "node:test"
import { Document } from "@gltf-transform/core"
import { unfuse } from "./unfuse"

// A ladder of skin between the body (x 0) and a left arm that hangs straight down at x 1, from the shoulder at y 2 to
// the elbow at y 1. Each rung has the body's point and the arm's, and the last is below the elbow.
function ladder() {
  const doc = new Document()
  const buffer = doc.createBuffer()
  const bone = (name: string, at: [number, number, number]) => doc.createNode(name).setTranslation(at)
  const hips = bone("mixamorig:Hips", [0, 0, 0])
  const joints = [hips]
  for (const [side, x] of [["Left", 1], ["Right", -1]] as const) {
    const [arm, fore] = [bone(`mixamorig:${side}Arm`, [x, 2, 0]), bone(`mixamorig:${side}ForeArm`, [0, -1, 0])]
    hips.addChild(arm.addChild(fore))
    joints.push(arm, fore)
  }
  const heights = [2, 1.9, 1.4, 1.2, 0.8]
  const binds = joints.flatMap((_, i) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...[[0, 0, 0], [-1, -2, 0], [-1, -1, 0], [1, -2, 0], [1, -1, 0]][i], 1])
  const skin = doc.createSkin().setInverseBindMatrices(doc.createAccessor().setType("MAT4").setArray(new Float32Array(binds)).setBuffer(buffer))
  for (const joint of joints) skin.addJoint(joint)
  const of = (type: "VEC3" | "VEC4" | "SCALAR", array: Float32Array<ArrayBuffer> | Uint8Array<ArrayBuffer> | Uint16Array<ArrayBuffer>, whole = false) => doc.createAccessor().setType(type).setArray(array).setNormalized(whole).setBuffer(buffer)
  const prim = doc
    .createPrimitive()
    .setAttribute("POSITION", of("VEC3", new Float32Array(heights.flatMap((y) => [0, y, 0, 1, y, 0]))))
    .setAttribute("NORMAL", of("VEC3", new Float32Array(heights.flatMap(() => [0, 0, 1, 0, 0, 1]))))
    .setAttribute("JOINTS_0", of("VEC4", new Uint8Array(heights.flatMap(() => [0, 1, 0, 0, 0, 1, 0, 0]))))
    // Every point is shared, 200 parts of 255 to its own side.
    .setAttribute("WEIGHTS_0", of("VEC4", new Uint8Array(heights.flatMap(() => [200, 55, 0, 0, 55, 200, 0, 0])), true))
    .setIndices(of("SCALAR", new Uint16Array(heights.slice(1).flatMap((_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]))))
  doc.createNode("body").setMesh(doc.createMesh().addPrimitive(prim)).setSkin(skin)
  doc.createScene().addChild(hips)
  return { doc, prim }
}

const triangles = (prim: ReturnType<typeof ladder>["prim"]) => {
  const list = [...(prim.getIndices()?.getArray() ?? [])]
  return Array.from({ length: list.length / 3 }, (_, f) => list.slice(f * 3, f * 3 + 3))
}

test("below the armpit no triangle joins the arm to the body, and above it the skin is as it was", () => {
  const { doc, prim } = ladder()
  const before = [...(prim.getAttribute("WEIGHTS_0")?.getArray() ?? [])]
  const did = unfuse(doc)
  assert.equal(did.joins.length, 1)
  assert.ok(did.added > 0)
  const weights = prim.getAttribute("WEIGHTS_0")
  const arms = (i: number) => weights?.getElement(i, [])[1] ?? 0
  const joining = triangles(prim).filter((tri) => new Set(tri.map((i) => arms(i) > 0.5)).size > 1)
  assert.ok(joining.length > 0 && joining.length < 8)
  for (const tri of joining) assert.ok(tri.reduce((sum, i) => sum + (prim.getAttribute("POSITION")?.getElement(i, [])[1] ?? 0) / 3, 0) > 1.7)
  // The first two rungs are in the armpit. The rest are all the body's or all the arm's.
  assert.deepEqual([...(weights?.getArray() ?? [])].slice(0, 16), before.slice(0, 16))
  for (let i = 4; i < (weights?.getCount() ?? 0); i++) assert.ok([0, 1].includes(arms(i)), `point ${i}: ${arms(i)}`)
  const bytes = weights?.getArray() ?? []
  for (let i = 0; i < bytes.length; i += 4) assert.equal(bytes[i] + bytes[i + 1] + bytes[i + 2] + bytes[i + 3], 255)
})

test("a second pass finds nothing left to cut", () => {
  const { doc, prim } = ladder()
  unfuse(doc)
  const [index, points] = [triangles(prim), prim.getAttribute("POSITION")?.getCount()]
  const again = unfuse(doc)
  assert.deepEqual([again.points, again.joins, again.added], [0, [], 0])
  assert.deepEqual(triangles(prim), index)
  assert.equal(prim.getAttribute("POSITION")?.getCount(), points)
})
