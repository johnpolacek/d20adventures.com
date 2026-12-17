import assert from "node:assert/strict"
import { test } from "node:test"
import { Document } from "@gltf-transform/core"
import { KHRMaterialsSpecular } from "@gltf-transform/extensions"
import { Matrix4, Vector3 } from "three"
import { checkDetail, inspectDetail } from "./detail"
import { checkBuilder, versionFields } from "./figure-build"
import { elbowTwist, positionsAt } from "./pose"
import { widths } from "./hand-widths"
import { reviewViews } from "./review"

test("rebuilding keeps comparison labels and opt-in custom exporters own their outputs", () => {
  const saved = { previous: "old", compareLabel: "New" }
  assert.deepEqual(versionFields({}, saved), saved)
  assert.deepEqual(versionFields({ previous: "older" }, saved), { ...saved, previous: "older" })
  assert.doesNotThrow(() => checkBuilder("regular", {}))
  assert.throws(() => checkBuilder("custom", { customBuild: "README.md#build" }), /custom\/README.md#build/)
})

test("a pure hinge is distinct from a wound sleeve, even with the body rotated", () => {
  const upper = [1, 0, 0],
    fore = [0, 1, 0]
  const rest = new Matrix4(),
    bend = new Matrix4().makeRotationZ(Math.PI / 2)
  const wound = bend.clone().multiply(new Matrix4().makeRotationX(Math.PI / 3))
  assert.equal(elbowTwist(upper, upper, rest.toArray(), rest.toArray()), null)
  assert.equal(elbowTwist(upper, fore, rest.toArray(), bend.toArray()), 0)
  const body = new Matrix4().makeRotationY(Math.PI / 2)
  const turn = elbowTwist([0, 0, -1], fore, body.toArray(), body.clone().multiply(wound).toArray())
  assert.ok(turn !== null && Math.abs(turn - 60) < 1e-5)
})

test("keep declared clips, authored eye response and UVs at every level", () => {
  const doc = new Document()
  const ext = doc.createExtension(KHRMaterialsSpecular)
  const mat = doc.createMaterial("eye").setExtension("KHR_materials_specular", ext.createSpecular().setSpecularFactor(0.15))
  const prim = doc.createPrimitive().setMaterial(mat)
  doc.createMesh().addPrimitive(prim)
  doc.createAnimation("Idle")
  const full = inspectDetail(doc)
  assert.doesNotThrow(() => checkDetail(full, full, ["Idle"]))
  assert.throws(() => checkDetail(full, full, ["Cast"]), /Missing clip Cast/)
  mat.setExtension("KHR_materials_specular", null)
  assert.throws(() => checkDetail(inspectDetail(doc), full, []), /specular/)
  mat.setBaseColorTexture(doc.createTexture())
  mat.getBaseColorTextureInfo()!.setTexCoord(1)
  assert.throws(() => inspectDetail(doc), /UV set 1/)
  prim.setAttribute("TEXCOORD_1", doc.createAccessor().setType("VEC2"))
  assert.doesNotThrow(() => inspectDetail(doc))
})

test("pose measurements include corrective geometry before skinning, with separate weights per shape", () => {
  const doc = new Document()
  const vertex = (xyz: number[]) => doc.createAccessor().setType("VEC3").setArray(new Float32Array(xyz))
  const prim = doc.createPrimitive().setAttribute("POSITION", vertex([1, 2, 3]))
  prim.addTarget(doc.createPrimitiveTarget().setAttribute("POSITION", vertex([0, 1, 0])))
  prim.addTarget(doc.createPrimitiveTarget().setAttribute("POSITION", vertex([2, 0, 0])))
  const node = doc
    .createNode()
    .setMesh(doc.createMesh().addPrimitive(prim).setWeights([0, 1]))
    .setWeights([0.5, 0])
  assert.deepEqual(positionsAt(doc, prim, null)(0)(0), [1, 2.5, 3])
  const input = doc.createAccessor().setArray(new Float32Array([0, 2]))
  const output = doc.createAccessor().setArray(new Float32Array([0, 1, 1, 0]))
  const sampler = doc.createAnimationSampler().setInput(input).setOutput(output)
  const channel = doc.createAnimationChannel().setTargetNode(node).setTargetPath("weights").setSampler(sampler)
  const clip = doc.createAnimation("Wave").addSampler(sampler).addChannel(channel)
  const linear = positionsAt(doc, prim, clip)
  assert.deepEqual(linear(-1)(0), [3, 2, 3])
  assert.deepEqual(linear(0.5)(0), [2.5, 2.25, 3])
  assert.deepEqual(linear(3)(0), [1, 3, 3])
  sampler.setInterpolation("STEP")
  assert.deepEqual(positionsAt(doc, prim, clip)(1)(0), [3, 2, 3])
  sampler.setInterpolation("CUBICSPLINE")
  output.setArray(new Float32Array([0, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0]))
  assert.deepEqual(positionsAt(doc, prim, clip)(1)(0), [2, 2.75, 3])
})

test("a missing, malformed or renamed corrective track is visible in the report", () => {
  const doc = new Document()
  const mesh = doc
    .createMesh()
    .addPrimitive(doc.createPrimitive().addTarget(doc.createPrimitiveTarget()))
    .setExtras({ targetNames: ["sleeve"] })
  const node = doc.createNode().setMesh(mesh)
  const clip = doc.createAnimation("Wave")
  const input = doc.createAccessor().setArray(new Float32Array([0, 1]))
  const output = doc.createAccessor().setArray(new Float32Array([0, 1]))
  const sampler = doc.createAnimationSampler().setInput(input).setOutput(output)
  const track = doc.createAnimationChannel().setTargetNode(node).setTargetPath("weights").setSampler(sampler)
  clip.addSampler(sampler).addChannel(track)
  const full = inspectDetail(doc)
  mesh.setExtras({ targetNames: ["other"] })
  assert.throws(() => checkDetail(inspectDetail(doc), full, []), /shape targets/)
  output.setArray(new Float32Array([0]))
  assert.throws(() => inspectDetail(doc), /inconsistent shape/)
  clip.removeChannel(track)
  assert.throws(() => checkDetail(inspectDetail(doc), full, []), /shape targets/)
})

test("review uses this actor's cues, samples both sides and rejects an unavailable clip", () => {
  const figure = {
    id: "mage",
    height: 1.6,
    name: "Mage",
    front: "front.webp",
    clips: ["Rest", "Cast"],
    motion: { idle: "Rest", lands: { Cast: 0.65 } },
    rig: { bones: 1, weights: "authored" },
    source: { generator: "test", triangles: 1, made: "2026-12-12", cost: 0 },
    lods: [],
  }
  const views = reviewViews(figure)
  const hands = reviewViews(figure, undefined, true).filter((v) => v.bone?.includes("Hand") && v.clip === "Rest")
  assert.equal(hands.length, 6)
  assert.equal(hands.filter((v) => v.bone?.endsWith("Thumb3") && v.at === 0.6).length, 2)
  assert.equal(hands.filter((v) => v.bone?.endsWith("Ring1") && v.at === 0.6).length, 2)
  assert.equal(reviewViews({ ...figure, clips: ["Rest"] }, undefined, true).filter((v) => v.bone?.includes("Hand")).length, 6)
  assert.equal(views.find((v) => v.name === "eyes")?.clip, "Rest")
  assert.deepEqual(
    views.filter((v) => v.bone === "Spine2").map((v) => +v.at.toFixed(2)),
    [0.35, 0.55, 0.75]
  )
  assert.equal(views.filter((v) => v.bone?.endsWith("Hand")).length, 2)
  assert.equal(reviewViews(figure, "Cast@0.3").find((v) => v.name === "rear")?.at, 0.3)
  for (const move of ["Shoot", "Cast@bad", "Cast@-1", "Cast@"]) assert.throws(() => reviewViews(figure, move), /Invalid move/)
})

test("the hand review joins seams and follows the same section through a pose", () => {
  const p = (x: number, z: number) => ({ rest: new Vector3(x, 0, z), idle: new Vector3(2 * x, 0, z) })
  const result = widths([
    [p(0, 0), p(3, 0)],
    [p(3, 0), p(0, 4)],
    [p(0, 4), p(0, 0)],
    [p(8, 0), p(9, 0)],
  ], new Vector3(1, 0, 0))
  assert.deepEqual(result, [
    { x: 8.5, closed: false, rest: 1, idle: 2 },
    { x: 1, closed: true, rest: 5, idle: 7.2 },
  ])
})

test("finger joints and the complete hand material survive reduction", () => {
  const doc = new Document()
  const skin = doc.createSkin()
  for (const side of ["Left", "Right"]) for (const part of ["Middle1", "Ring1", "Thumb3"]) {
    skin.addJoint(doc.createNode("mixamorig:" + side + "Hand" + part))
  }
  const mat = doc.createMaterial("hand-card")
  const prim = doc.createPrimitive().setMaterial(mat).setAttribute("TEXCOORD_0", doc.createAccessor())
  doc.createMesh().addPrimitive(prim)
  assert.throws(() => inspectDetail(doc), /hand-card/)
  mat.setBaseColorTexture(doc.createTexture()).setNormalTexture(doc.createTexture()).setMetallicRoughnessTexture(doc.createTexture())
  const full = inspectDetail(doc)
  prim.setMaterial(null)
  assert.throws(() => checkDetail(inspectDetail(doc), full, []), /hand-card/)
  prim.setMaterial(mat)
  skin.removeJoint(skin.listJoints()[0])
  assert.throws(() => checkDetail(inspectDetail(doc), full, []), /hand joints/)
})
