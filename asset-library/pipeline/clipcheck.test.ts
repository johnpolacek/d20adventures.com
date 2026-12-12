import assert from "node:assert/strict"
import { test } from "node:test"
import { Document } from "@gltf-transform/core"
import { inspectDocumentClips } from "./clipcheck"

function buildRigDoc(opts: {
  extraUnskinnedMesh?: boolean
  silentClip?: boolean
  brokenLoop?: boolean
  jointScale?: boolean
  noClips?: boolean
} = {}): Document {
  const doc = new Document()
  const buf = doc.createBuffer()

  const hips = doc.createNode("Hips").setTranslation([0, 1, 0])
  const spine = doc.createNode("Spine").setTranslation([0, 0.5, 0])
  hips.addChild(spine)

  const ibm = doc.createAccessor().setType("MAT4").setArray(
    new Float32Array([
      1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -1, 0, 1,
      1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -1.5, 0, 1,
    ])
  ).setBuffer(buf)
  const skin = doc.createSkin("rig").addJoint(hips).addJoint(spine).setInverseBindMatrices(ibm)

  // Two vertices at y=0 and y=1.8 (height = 1.8m), weighted to spine (joint 1).
  const pos = doc.createAccessor().setType("VEC3").setArray(new Float32Array([0, 0, 0, 0, 1.8, 0, 0.2, 1.8, 0])).setBuffer(buf)
  const jointsAttr = doc.createAccessor().setType("VEC4").setArray(new Uint16Array([0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0])).setBuffer(buf)
  const weightsAttr = doc.createAccessor().setType("VEC4").setArray(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0])).setBuffer(buf)

  const prim = doc.createPrimitive().setAttribute("POSITION", pos).setAttribute("JOINTS_0", jointsAttr).setAttribute("WEIGHTS_0", weightsAttr)
  const bodyMesh = doc.createMesh("body").addPrimitive(prim)
  doc.createNode("body").setMesh(bodyMesh).setSkin(skin)

  if (opts.extraUnskinnedMesh) {
    const hatPrim = doc.createPrimitive().setAttribute("POSITION", pos)
    const hatMesh = doc.createMesh("hat").addPrimitive(hatPrim)
    doc.createNode("hat").setMesh(hatMesh)
  }

  if (!opts.noClips) {
    const anim = doc.createAnimation("Idle")
    const times = doc.createAccessor().setType("SCALAR").setArray(new Float32Array([0, 0.5, 1.0])).setBuffer(buf)
    // 20-degree sway around Z at mid-clip; returns to identity unless brokenLoop is set.
    const halfRad = (10 * Math.PI) / 180
    const endQuat = opts.brokenLoop ? [0, 0, Math.sin(halfRad), Math.cos(halfRad)] : [0, 0, 0, 1]
    const midQuat = opts.silentClip ? [0, 0, 0, 1] : [0, 0, Math.sin(halfRad), Math.cos(halfRad)]
    const rots = doc
      .createAccessor()
      .setType("VEC4")
      .setArray(new Float32Array([0, 0, 0, 1, ...midQuat, ...endQuat]))
      .setBuffer(buf)
    const sampler = doc.createAnimationSampler().setInput(times).setOutput(rots)
    const channel = doc.createAnimationChannel().setTargetNode(spine).setTargetPath("rotation").setSampler(sampler)
    anim.addSampler(sampler).addChannel(channel)

    if (opts.jointScale) {
      const scales = doc
        .createAccessor()
        .setType("VEC3")
        .setArray(new Float32Array([1, 1, 1, 1.15, 1, 1, 1, 1, 1]))
        .setBuffer(buf)
      const sSampler = doc.createAnimationSampler().setInput(times).setOutput(scales)
      const sChan = doc.createAnimationChannel().setTargetNode(spine).setTargetPath("scale").setSampler(sSampler)
      anim.addSampler(sSampler).addChannel(sChan)
    }
  }

  return doc
}

test("inspectDocumentClips passes a clean animated looping rig", () => {
  const report = inspectDocumentClips("clean", buildRigDoc())
  assert.equal(report.ok, true)
  assert.equal(report.gates.skinnedMeshes.status, "pass")
  assert.equal(report.gates.clipMotion.status, "pass")
  assert.equal(report.gates.loopSeams.status, "pass")
  assert.equal(report.gates.jointScale.status, "pass")
})

test("inspectDocumentClips catches unskinned meshes, silent clips, broken loop seams, and undeclared joint scale", () => {
  const unskinned = inspectDocumentClips("unskinned", buildRigDoc({ extraUnskinnedMesh: true }))
  assert.equal(unskinned.ok, false)
  assert.equal(unskinned.gates.skinnedMeshes.status, "fail")
  assert.deepEqual(unskinned.gates.skinnedMeshes.measured.unskinned, ["hat"])

  const silent = inspectDocumentClips("silent", buildRigDoc({ silentClip: true }))
  assert.equal(silent.ok, false)
  assert.equal(silent.gates.clipMotion.status, "fail")

  const popped = inspectDocumentClips("popped", buildRigDoc({ brokenLoop: true }))
  assert.equal(popped.ok, false)
  assert.equal(popped.gates.loopSeams.status, "fail")
  assert.ok(popped.gates.loopSeams.measured.clips.Idle.poseReturnDeg > 15)

  const scaled = inspectDocumentClips("scaled", buildRigDoc({ jointScale: true }))
  assert.equal(scaled.ok, false)
  assert.equal(scaled.gates.jointScale.status, "fail")

  const scaledAllowed = inspectDocumentClips("scaled-ok", buildRigDoc({ jointScale: true }), { allowJointScale: true })
  assert.equal(scaledAllowed.ok, true)
  assert.equal(scaledAllowed.gates.jointScale.status, "pass")
  assert.ok((scaledAllowed.gates.jointScale.warnings?.length ?? 0) > 0)
})

test("inspectDocumentClips reports unevaluated rather than silently passing when clips are absent", () => {
  const empty = inspectDocumentClips("no-clips", buildRigDoc({ noClips: true }))
  assert.equal(empty.ok, false)
  assert.equal(empty.gates.skinnedMeshes.status, "pass")
  assert.equal(empty.gates.clipMotion.status, "unevaluated")
  assert.equal(empty.gates.loopSeams.status, "unevaluated")
  assert.equal(empty.gates.jointScale.status, "unevaluated")
})
