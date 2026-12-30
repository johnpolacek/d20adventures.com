// Lays a ring over whatever it lies on. The boards of an old dock stand centimetres apart, and a flat ring just over the
// one underfoot goes in under the next.

import * as THREE from "three"
import type { GroundPoint } from "./ground-marks"
import type { Floor } from "./surface"

// How far over and under the feet the ground may stand and still be laid on: boards, flagstones and a step, not a crate.
const REACH = 0.22
const MOST = 60000

export class GroundDrape {
  // The height of the floor at each point of a grid fixed to the world, so a ring that moves with its bearer samples
  // only the ground it comes onto. Null where there is none in reach.
  private known = new Map<number, number | null>()
  constructor(private floor: Pick<Floor, "sample">) {}

  /** The ground has moved, so what was known of it is not. */
  forget() {
    this.known.clear()
  }

  private height(ix: number, iz: number, step: number, y: number) {
    const band = Math.round(y / 0.1)
    const key = (((ix + 8192) * 16384 + iz + 8192) * 2048 + band + 1024) * 2 + (step > 0.05 ? 1 : 0)
    let h = this.known.get(key)
    if (h === undefined) {
      if (this.known.size > MOST) this.known.clear()
      h = this.floor.sample(ix * step, iz * step, band * 0.1, REACH, REACH)?.y ?? null
      this.known.set(key, h)
    }
    return h
  }

  /**
   * Shapes a mesh that lies flat (turned -90 degrees about x) at `at` to the ground within `size` metres of it. Each
   * corner stands as high as the highest ground about it, so no board's edge comes through between two of them.
   */
  lay(mesh: THREE.Mesh, at: GroundPoint, size: number) {
    const step = size > 1 ? 0.1 : 0.05
    const n = Math.ceil((2 * size) / step) + 2
    if (mesh.geometry.userData.across !== n) {
      mesh.geometry.dispose()
      mesh.geometry = grid(n)
    }
    const y = at.y ?? 0
    const [x0, z0] = [Math.floor((at.x - size) / step), Math.floor((at.z - size) / step)]
    const wide = n + 2
    const raw = new Float32Array(wide * wide)
    for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) raw[j * wide + i] = this.height(x0 + i - 1, z0 + j - 1, step, y) ?? -Infinity
    const position = mesh.geometry.attributes.position as THREE.BufferAttribute
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        let top = -Infinity
        for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) top = Math.max(top, raw[(j + b) * wide + i + a])
        position.setXYZ(j * n + i, (x0 + i) * step - at.x, at.z - (z0 + j) * step, top === -Infinity ? 0 : top - y)
      }
    position.needsUpdate = true
    mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), size * 1.5 + REACH)
  }
}

function grid(n: number) {
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * n * 3), 3).setUsage(THREE.DynamicDrawUsage))
  const index: number[] = []
  for (let j = 0; j + 1 < n; j++)
    for (let i = 0; i + 1 < n; i++) {
      const a = j * n + i
      index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1)
    }
  g.setIndex(index)
  g.userData.across = n
  return g
}
