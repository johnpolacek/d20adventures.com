import assert from "node:assert/strict"
import { test } from "node:test"
import * as THREE from "three"
import { applySocketTransform, buildSocketProxy, disposeSocketObject, listSocketBones, readSocketSnapshot } from "./socket-tuner"

test("listSocketBones sorts common socket bones (RightHand, LeftHand, Spine2, Head) first", () => {
  const root = new THREE.Group()
  const toe = new THREE.Bone()
  toe.name = "mixamorig:LeftToeBase"
  const handR = new THREE.Bone()
  handR.name = "mixamorig:RightHand"
  const head = new THREE.Bone()
  head.name = "mixamorig:Head"
  const handL = new THREE.Bone()
  handL.name = "mixamorig:LeftHand"
  root.add(toe, head, handL, handR)

  const names = listSocketBones(root).map((b) => b.name)
  assert.deepEqual(names, ["mixamorig:RightHand", "mixamorig:LeftHand", "mixamorig:Head", "mixamorig:LeftToeBase"])
})

test("buildSocketProxy, applySocketTransform, and readSocketSnapshot round-trip cleanly", () => {
  const bone = new THREE.Bone()
  bone.name = "mixamorig:RightHand"
  const proxy = buildSocketProxy()
  bone.add(proxy)

  applySocketTransform(proxy, {
    position: [0.0125, 0.045, -0.02],
    rotationDeg: [15, -30, 90],
    scale: [1.1, 1.1, 1.1],
  })

  const snap = readSocketSnapshot(proxy, bone.name)
  assert.equal(snap.bone, "mixamorig:RightHand")
  assert.deepEqual(snap.position, [0.0125, 0.045, -0.02])
  assert.ok(Math.abs(snap.rotationDeg[0] - 15) < 0.05)
  assert.ok(Math.abs(snap.rotationDeg[1] - -30) < 0.05)
  assert.ok(Math.abs(snap.rotationDeg[2] - 90) < 0.05)
  assert.deepEqual(snap.scale, [1.1, 1.1, 1.1])
  assert.equal(snap.quaternion.length, 4)

  disposeSocketObject(proxy)
  assert.equal(bone.children.length, 0)
})
