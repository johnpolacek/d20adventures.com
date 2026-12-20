// Marks laid on the stage's floor (Stage.setGroundMarks): a ring under someone, footsteps along a route, the edge of
// how far a hero can walk. They are flat things in the set, so a wall or a figure hides them as it would a rug. The
// turn ring and the hover halo are drawn the same way. The Tactics Lens lays them (apps/desktop/src/tactics-layer.tsx).

import * as THREE from "three"

/** A point of the floor, in metres. `y` is how high the floor stands there: a deck is above the bank. */
export type GroundPoint = { x: number; z: number; y?: number }
export type GroundMark =
  | { kind: "ring"; at: GroundPoint; radius: number; color: string; opacity?: number; width?: number; dashed?: boolean }
  | { kind: "steps"; path: GroundPoint[]; color: string; /** Metres along the path where the colour changes: the end of a walk, the start of a Dash. */ turnAt?: number; after?: string; opacity?: number }
  | { kind: "edge"; segments: [GroundPoint, GroundPoint][]; color: string; opacity?: number }
  | { kind: "spot"; at: GroundPoint; color: string; radius?: number }

const LIFT = 0.035

function material(color: string, opacity: number) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
}
function flat(mesh: THREE.Mesh, at: GroundPoint) {
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(at.x, (at.y ?? 0) + LIFT, at.z)
  mesh.renderOrder = 3
  return mesh
}

/** The marks as one group of flat shapes, to be added to the stage's world. */
export function buildGroundMarks(marks: readonly GroundMark[]): THREE.Group {
  const group = new THREE.Group()
  group.name = "ground-marks"
  for (const mark of marks) {
    if (mark.kind === "ring") {
      const width = mark.width ?? 0.045
      if (mark.dashed) {
        const dashes = Math.max(12, Math.round(mark.radius * 9))
        for (let i = 0; i < dashes; i++) {
          const start = (i / dashes) * Math.PI * 2
          group.add(flat(new THREE.Mesh(new THREE.RingGeometry(mark.radius - width / 2, mark.radius + width / 2, 6, 1, start, (Math.PI * 2) / dashes / 2), material(mark.color, mark.opacity ?? 0.7)), mark.at))
        }
      } else group.add(flat(new THREE.Mesh(new THREE.RingGeometry(mark.radius - width / 2, mark.radius + width / 2, 64), material(mark.color, mark.opacity ?? 0.8)), mark.at))
    } else if (mark.kind === "spot") {
      group.add(flat(new THREE.Mesh(new THREE.CircleGeometry(mark.radius ?? 0.09, 20), material(mark.color, 0.9)), mark.at))
    } else if (mark.kind === "steps") {
      // A footstep every 40 cm, set a little to each side in turn, as someone walking leaves them.
      let walked = 0
      let carry = 0.3
      for (let i = 1; i < mark.path.length; i++) {
        const a = mark.path[i - 1]
        const b = mark.path[i]
        const length = Math.hypot(b.x - a.x, b.z - a.z)
        if (length < 1e-4) continue
        const ux = (b.x - a.x) / length
        const uz = (b.z - a.z) / length
        for (let d = carry; d < length; d += 0.4) {
          const along = walked + d
          const side = Math.round(along / 0.4) % 2 ? 0.07 : -0.07
          const past = mark.turnAt !== undefined && along > mark.turnAt
          const step = new THREE.Mesh(new THREE.CircleGeometry(0.055, 12), material(past ? (mark.after ?? mark.color) : mark.color, (mark.opacity ?? 0.85) * (past ? 0.7 : 1)))
          flat(step, { x: a.x + ux * d - uz * side, z: a.z + uz * d + ux * side, y: (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * (d / length) })
          step.scale.set(1, 1.6, 1)
          step.rotation.z = Math.atan2(ux, uz)
          group.add(step)
        }
        carry = 0.4 - ((length - carry) % 0.4)
        walked += length
      }
    } else {
      for (const [a, b] of mark.segments) {
        const length = Math.hypot(b.x - a.x, b.z - a.z)
        if (length < 1e-4) continue
        const strip = flat(new THREE.Mesh(new THREE.PlaneGeometry(length, 0.035), material(mark.color, mark.opacity ?? 0.5)), { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: ((a.y ?? 0) + (b.y ?? 0)) / 2 })
        strip.rotation.z = Math.atan2(-(b.z - a.z), b.x - a.x)
        group.add(strip)
      }
    }
  }
  return group
}

/** Frees what a group of marks holds. */
export function disposeGroundMarks(group: THREE.Group) {
  group.traverse((o) => {
    const mesh = o as THREE.Mesh
    mesh.geometry?.dispose()
    ;(mesh.material as THREE.Material | undefined)?.dispose()
  })
}
