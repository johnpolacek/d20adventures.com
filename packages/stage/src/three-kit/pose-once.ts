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

import type { Object3D, Skeleton } from "three"
import { SkinnedMesh } from "three"

let poseTick: number = 0
const posedOnce: WeakSet<Skeleton> = new WeakSet<Skeleton>()

export function nextPoseTick(): void {
  poseTick += 1
}

export function poseOncePerTick(root: Object3D): number {
  let held: number = 0
  root.traverse((object: Object3D): void => {
    if (!(object instanceof SkinnedMesh) || posedOnce.has(object.skeleton)) return
    const skeleton: Skeleton = object.skeleton
    const pose: () => void = skeleton.update.bind(skeleton)
    let posedAt: number = poseTick - 1
    skeleton.update = (): void => {
      if (posedAt === poseTick) return
      posedAt = poseTick
      pose()
    }
    posedOnce.add(skeleton)
    held += 1
  })
  return held
}
