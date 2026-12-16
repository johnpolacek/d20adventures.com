import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { Document } from "@gltf-transform/core"
import { gltfIO } from "./gltf"
import { thin } from "./pilot"
import { inheritBrief } from "./variant"
import { bindRigidGear, type RigidGear } from "./rigid-gear"

const quiver: RigidGear = { bone: "Spine2", from: [0, 0, 0], to: [0, 2, 0], radius: 0.25, feather: 0.5 }

function figure() {
  const doc = new Document()
  const scene = doc.createScene()
  const hips = doc.createNode("Hips")
  const chest = doc.createNode("mixamorig:Spine2")
  hips.addChild(chest)
  scene.addChild(hips)
  const skin = doc.createSkin().addJoint(hips).addJoint(chest)
  // Both joints are at the origin in the bind pose.
  const bind = new Float32Array([...hips.getWorldMatrix(), ...chest.getWorldMatrix()])
  skin.setInverseBindMatrices(doc.createAccessor().setType("MAT4").setArray(bind))
  const pos = doc.createAccessor().setType("VEC3").setArray(new Float32Array([0, 0, 0, 0, 1, 0, 0.5, 1, 0, 0, 3, 0]))
  const joints = doc.createAccessor().setType("VEC4").setArray(new Uint8Array(16))
  const weights = doc.createAccessor().setType("VEC4").setNormalized(true).setArray(new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0]))
  const prim = doc.createPrimitive().setAttribute("POSITION", pos).setAttribute("JOINTS_0", joints).setAttribute("WEIGHTS_0", weights)
  prim.setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint16Array([0, 1, 2, 1, 3, 2])))
  scene.addChild(doc.createNode().setSkin(skin).setMesh(doc.createMesh().addPrimitive(prim)))
  const buffer = doc.createBuffer()
  for (const a of doc.getRoot().listAccessors()) a.setBuffer(buffer)
  return { doc, joints, weights }
}

test("pin the whole case to one joint, blend the seam once and leave the rest alone", () => {
  const { doc, joints, weights } = figure()
  bindRigidGear(doc, [quiver, quiver])
  assert.deepEqual(Array.from(joints.getArray()!), [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0])
  assert.deepEqual(Array.from(weights.getArray()!), [255, 0, 0, 0, 255, 0, 0, 0, 127, 128, 0, 0, 255, 0, 0, 0])
})

test("stale regions and conflicting rigid attachments fail the build", () => {
  assert.throws(() => bindRigidGear(figure().doc, [{ ...quiver, bone: "Missing" }]), /joint/)
  assert.throws(() => bindRigidGear(figure().doc, [{ ...quiver, from: [5, 5, 5], to: [5, 5, 5] }]), /Empty/)
  assert.throws(() => bindRigidGear(figure().doc, [quiver, { ...quiver, bone: "Hips" }]), /overlaps/)
})

test("variants inherit the same attachments unless the artist overrides them", () => {
  const base = { rigidGear: [quiver] }
  assert.deepEqual(inheritBrief({}, base), base)
  assert.deepEqual(inheritBrief({ rigidGear: [] }, base), { rigidGear: [] })
})

test("the pilot keeps the case rigid at every packed level of detail", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "rigid-gear-"))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const io = await gltfIO()
  const lods = await thin(undefined, dir, figure().doc, { gear: [quiver] })
  assert.equal(lods.length, 3)
  for (const { file } of lods) {
    const root = (await io.read(join(dir, file))).getRoot()
    const mesh = root.listMeshes()[0].listPrimitives()[0]
    const joints = mesh.getAttribute("JOINTS_0")!
    const weights = mesh.getAttribute("WEIGHTS_0")!
    let pinned = 0
    for (let i = 0; i < joints.getCount(); i++) {
      if (joints.getElement(i, [])[0] === 1 && weights.getElement(i, [])[0] === 1) pinned++
    }
    assert.equal(pinned, 2, file)
  }
})
