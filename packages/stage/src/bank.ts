// What is ashore in a set whose boat can cast off (`vessel` in spec/set.ts). The scene stays with the boat, whose deck,
// cabin and lamps the fight is about, and the bank goes by: the ground, the trees, the pier and the river's own edges
// are one group that slides past, with their footprints, their floor and what of them hides anyone. The rules do the
// same to the floor they keep (gm-core `sheet/drift.ts`), and say how far.

import * as THREE from "three"
import type { MaterialSpec } from "./spec/set"
import type { BuiltBank } from "./spec/build"
import { layOver, type Sight } from "./spec/sight"
import { Floor } from "./surface"

/** Seconds the bank takes to go by for a round adrift. */
export const GLIDE = 7

// Out from the berth first and then along it, so the bow clears the end of a pier before the tug slides past.
export function glideAt(from: { x: number; z: number }, to: { x: number; z: number }, down: readonly [number, number], share: number) {
  const ease = (t: number) => THREE.MathUtils.smootherstep(t, 0, 1)
  const [dx, dz] = [to.x - from.x, to.z - from.z]
  const along = dx * down[0] + dz * down[1]
  const [ax, az] = [along * down[0], along * down[1]]
  const [out, by] = [ease(Math.min(1, share / 0.7)), ease(Math.max(0, (share - 0.12) / 0.88))]
  return { x: from.x + (dx - ax) * out + ax * by, z: from.z + (dz - az) * out + az * by }
}

export class Bank {
  readonly group = new THREE.Group()
  /** How far it has gone by, in metres, as the materials that take their grain from the world read it too. */
  readonly at = new THREE.Vector2()
  /** What stands in a camera's way now, aboard and ashore. */
  readonly sight: Sight
  readonly meshes: THREE.Mesh[]
  private readonly moored = new THREE.Group()
  private readonly cut = new THREE.Group()
  private readonly floor: Floor
  private laid = ""

  constructor(
    private readonly built: BuiltBank,
    private readonly own: Sight,
    aboard: Floor,
    materials: Record<string, MaterialSpec>,
    uniform: { value: THREE.Vector2 }
  ) {
    this.group.name = "bank"
    // Its parts are baked where they stand, so the group is moved by hand and costs nothing while the boat lies still.
    for (const g of [this.group, this.moored, this.cut]) g.matrixAutoUpdate = false
    const ashore = built.batch.flush(this.group, { keep: true })
    this.floor = new Floor(ashore, materials)
    aboard.beside = { floor: this.floor, at: this.at }
    this.meshes = [...ashore, ...built.moored.flush(this.moored, { keep: true }), ...built.cut.flush(this.cut, { keep: true })]
    for (const extra of built.extras) this.group.add(extra)
    this.group.add(this.moored, this.cut)
    this.cut.visible = false
    this.sight = { ...own, bits: new Uint32Array(own.bits.length) }
    uniform.value = this.at
    this.look()
  }

  get adrift() {
    return this.at.x !== 0 || this.at.y !== 0
  }

  /** Puts the bank `x`, `z` metres from where it was built. */
  moveTo(x: number, z: number) {
    const [dx, dz] = [x - this.at.x, z - this.at.y]
    if (!dx && !dz) return
    this.at.set(x, z)
    this.group.position.set(x, 0, z)
    this.group.updateMatrix()
    this.group.matrixWorldNeedsUpdate = true
    this.moored.visible = !this.adrift
    this.cut.visible = this.adrift
    // The stage's lists hold these same footprints and anchors, so whatever reads them finds them where they are.
    for (const f of this.built.footprints) {
      f.x += dx
      f.z += dz
    }
    for (const a of this.built.anchors) {
      a.x += dx
      a.z += dz
    }
    this.look()
  }

  private look() {
    this.laid = layOver(this.sight, this.own, this.built.sight, this.at.x, this.at.y, this.laid)
  }
}
