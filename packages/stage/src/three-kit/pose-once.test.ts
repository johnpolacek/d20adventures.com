/*
 * Adapted from The Lost Storm (https://github.com/marginsystems/the-lost-storm)
 * MIT License — Copyright (c) 2026 The Lost Storm contributors
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import assert from "node:assert/strict"
import { test } from "node:test"
import { Bone, BufferGeometry, Float32BufferAttribute, Group, MeshStandardMaterial, Skeleton, SkinnedMesh, Uint16BufferAttribute } from "three"
import { nextPoseTick, poseOncePerTick } from "./pose-once"
import { threeSource } from "./three-source-support"

function skinnedRig(): { readonly root: Group; readonly mesh: SkinnedMesh; readonly bone: Bone } {
  const geometry: BufferGeometry = new BufferGeometry()
  geometry.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 2, 0, 0, 0, 4, 0], 3))
  geometry.setAttribute("skinIndex", new Uint16BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 4))
  geometry.setAttribute("skinWeight", new Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4))
  const bone: Bone = new Bone()
  const mesh: SkinnedMesh = new SkinnedMesh(geometry, new MeshStandardMaterial())
  const root: Group = new Group()
  root.add(bone, mesh)
  root.updateMatrixWorld(true)
  mesh.bind(new Skeleton([bone]))
  return { root, mesh, bone }
}

void test("a rig held to one pose a tick computes its bone matrices once however often a frame asks, and again on the next tick", (): void => {
  const { root, mesh, bone } = skinnedRig()
  assert.equal(poseOncePerTick(root), 1)
  assert.equal(poseOncePerTick(root), 0)
  const shiftOf = (): number => mesh.skeleton.boneMatrices?.[12] ?? Number.NaN
  nextPoseTick()
  bone.position.x = 3
  root.updateMatrixWorld(true)
  mesh.skeleton.update()
  assert.equal(shiftOf(), 3)
  bone.position.x = 5
  root.updateMatrixWorld(true)
  mesh.skeleton.update()
  assert.equal(shiftOf(), 3)
  nextPoseTick()
  mesh.skeleton.update()
  assert.equal(shiftOf(), 5)
})

void test("three still poses a skeleton once per render call, not once per game frame, which is what a pose tick narrows", (): void => {
  const objects: string = threeSource("renderers", "webgl", "WebGLObjects.js")
  assert.ok(objects.includes("const frame = info.render.frame;"), "WebGLObjects no longer keys its updates by the render call count")
  assert.ok(objects.includes("if ( updateMap.get( skeleton ) !== frame ) {\n\n\t\t\t\tskeleton.update();"), "WebGLObjects no longer poses each skeleton through its own update method once per render call")
})
