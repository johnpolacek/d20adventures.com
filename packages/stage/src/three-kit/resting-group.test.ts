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
import { Bone, Scene, Vector3 } from "three"
import { RestingGroup } from "./resting-group"
import { threeSource } from "./three-source-support"

function rig(): { readonly scene: Scene; readonly root: RestingGroup; readonly hand: Bone } {
  const scene: Scene = new Scene()
  const root: RestingGroup = new RestingGroup()
  const arm: Bone = new Bone()
  const hand: Bone = new Bone()
  arm.position.set(0, 1, 0)
  hand.position.set(0.5, 0, 0)
  arm.add(hand)
  root.add(arm)
  scene.add(root)
  scene.updateMatrixWorld()
  return { scene, root, hand }
}

function placeOf(hand: Bone): Vector3 {
  return new Vector3().setFromMatrixPosition(hand.matrixWorld)
}

void test("a group that is awake updates its whole tree with the scene, like every other group", (): void => {
  const { scene, root, hand } = rig()
  root.position.set(4, 0, 2)
  scene.updateMatrixWorld()
  assert.deepEqual(placeOf(hand).toArray(), [4.5, 1, 2])
  assert.equal(root.resting, false)
})

void test("a resting group that is hidden, and everything under it, is skipped by the scene update", (): void => {
  const { scene, root, hand } = rig()
  root.visible = false
  root.rest()
  root.position.set(4, 0, 2)
  hand.position.set(9, 9, 9)
  scene.updateMatrixWorld()
  scene.updateMatrixWorld(true)
  assert.deepEqual(placeOf(hand).toArray(), [0.5, 1, 0])
  assert.equal(root.resting, true)
})

void test("waking brings the whole tree up to date at once, before the next scene update", (): void => {
  const { root, hand } = rig()
  root.rest()
  root.position.set(4, 0, 2)
  hand.position.set(1, 0, 0)
  root.wake()
  assert.deepEqual(placeOf(hand).toArray(), [5, 1, 2])
  assert.equal(root.resting, false)
})

void test("a place read from a resting tree is still right, because the read updates the chain it needs", (): void => {
  const { root, hand } = rig()
  root.rest()
  root.position.set(4, 0, 2)
  assert.deepEqual(hand.getWorldPosition(new Vector3()).toArray(), [4.5, 1, 2])
})

void test("waking a group that was never resting does nothing", (): void => {
  const { root, hand } = rig()
  hand.position.set(7, 0, 0)
  root.wake()
  assert.deepEqual(placeOf(hand).toArray(), [0.5, 1, 0])
})

void test("a resting group that something has made visible again updates like any other, so it is never drawn from stale matrices", (): void => {
  const { scene, root, hand } = rig()
  root.visible = false
  root.rest()
  root.position.set(4, 0, 2)
  scene.updateMatrixWorld()
  assert.deepEqual(placeOf(hand).toArray(), [0.5, 1, 0])
  root.visible = true
  scene.updateMatrixWorld()
  assert.deepEqual(placeOf(hand).toArray(), [4.5, 1, 2])
  assert.equal(root.resting, true)
})

void test("three still updates the scene through each child's own updateMatrixWorld, which is what a resting group replaces", (): void => {
  const object: string = threeSource("core", "Object3D.js")
  const renderer: string = threeSource("renderers", "WebGLRenderer.js")
  const start: number = object.indexOf("\tupdateMatrixWorld( force ) {")
  const update: string = start < 0 ? "" : object.slice(start, object.indexOf("\n\t}\n", start))
  assert.ok(update.includes("child.updateMatrixWorld( force );"), "Object3D.updateMatrixWorld no longer calls each child's own method")
  assert.ok(renderer.includes("if ( scene.matrixWorldAutoUpdate === true ) scene.updateMatrixWorld();"), "the renderer no longer updates the scene through updateMatrixWorld")
})
