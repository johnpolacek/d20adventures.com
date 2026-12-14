import * as THREE from "three"
import type { SetSpec } from "./spec/set"
import type { doorways } from "./spec/walk"

type Rooms = SetSpec["rooms"]
type Portal = { a: number; b: number; openings: THREE.Box3[] }

// Lighting volumes alone don't prove the presence of an opaque wall. Only
// separate rooms across a continuous authored partition. Unknown connections
// stay open, including layouts with custom arches and overlapping floors.
export function roomPortals(rooms: Rooms, objects: SetSpec["objects"], doors: ReturnType<typeof doorways>) {
  const portals: Portal[] = []
  for (const wall of objects) {
    if (wall.type !== "wall" || !wall.at || (wall.yaw ?? 0) % 90 || !Array.isArray(wall.openings)) continue
    const along = (wall.yaw ?? 0) % 180 ? 2 : 0
    const across = 2 - along
    const origin = [wall.at[0], wall.at.length === 3 ? wall.at[1] : 0, wall.at.at(-1)!]
    const middle = origin[across]
    const center = origin[along]
    const half = Number(wall.length) / 2
    const top = origin[1] + Number(wall.height)
    if (!Number.isFinite(half + top)) continue
    for (let a = 0; a < rooms.length; a++) for (let b = 0; b < rooms.length; b++) {
      const left = rooms[a].box, right = rooms[b].box
      if (left[across + 3] > middle || right[across] < middle ||
          middle - left[across + 3] > 0.6 || right[across] - middle > 0.6) continue
      if (!doors.some(pair => pair.some(p => insideXZ(p, left)) && pair.some(p => insideXZ(p, right)))) continue
      // Bound the entire cross-section joining these rooms. Include windows,
      // partially swung leaves and the whole reveal in the visibility test.
      if (Math.min(left[along], right[along]) < center - half || Math.max(left[along+3], right[along+3]) > center + half ||
          origin[1] > 0 || Math.max(left[4], right[4]) > top + 0.11) continue
      const sign = Math.round(Math.cos(((wall.yaw ?? 0) + (along ? 90 : 0)) * Math.PI / 180))
      const openings: THREE.Box3[] = []
      for (const hole of wall.openings) {
        const c = center + sign * hole.at
        const r = hole.width / 2
        const d = Number(wall.thickness ?? 0.3) / 2
        const point = (u: number, y: number, v: number) => along ? new THREE.Vector3(v, y, u) : new THREE.Vector3(u, y, v)
        const y = origin[1] + (hole.sill ?? 0)
        openings.push(new THREE.Box3(point(c-r, y, middle-d), point(c+r, y+hole.height, middle+d)).expandByScalar(0.12))
      }
      portals.push({ a, b, openings })
    }
  }
  return portals
}

function insideXZ(p: { x: number; z: number }, b: number[]) {
  return p.x > b[0] && p.x < b[3] && p.z > b[2] && p.z < b[5]
}

export class RoomVisibility {
  private readonly frustum = new THREE.Frustum()
  private readonly matrix = new THREE.Matrix4()
  private readonly hidden: THREE.Object3D[] = []
  private readonly reachable = new Set<number>()
  readonly members: THREE.Object3D[] = []
  constructor(private rooms: Rooms, private portals: Portal[]) {}

  begin(camera: THREE.PerspectiveCamera) {
    const p = camera.position
    const here = this.rooms.findIndex(({ box }) => insideXZ(p, box) && p.y > Math.max(0, box[1]) && p.y < box[4] - 0.15)
    if (here < 0 || Math.abs(camera.getWorldDirection(direction).y) > 0.72) return
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    this.reachable.clear()
    this.reachable.add(here)
    // The Set iterator also visits rooms appended by the traversal.
    for (const room of this.reachable) for (let i = 0; i < this.rooms.length; i++) {
      if (this.reachable.has(i)) continue
      const edge = this.portals.find(({ a, b }) => (a === room && b === i) || (b === room && a === i))
      if (!edge || edge.openings.some(box => box.containsPoint(p) || this.frustum.intersectsBox(box))) this.reachable.add(i)
    }
    for (const obj of this.members) {
      if (obj.visible && typeof obj.userData.room === "number" && !this.reachable.has(obj.userData.room)) {
        this.hidden.push(obj)
        obj.visible = false
      }
    }
  }
  showForBake(show: boolean) {
    for (const obj of this.hidden) obj.visible = show
  }
  end() {
    this.showForBake(true)
    this.hidden.length = 0
  }
}
const direction = new THREE.Vector3()
