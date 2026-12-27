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

// A roof is gone at this share of itself and whole again as near to all of it. It takes FADE seconds to get there.
export const ROOF_GONE = 0.02
const FADE = 0.35
const RATE = Math.log(1 / ROOF_GONE) / FADE
// Once open, the camera may sink this far below the rafters, look this much flatter and stray this far past the walls
// before the roof returns, so it never flickers at the edge.
const SINK = 0.25
const STRAY = 0.5
const [STEEP, FLAT] = [0.2, 0.12]

type Point = Readonly<{ x: number; y: number; z: number }>
type Room = Rooms[number]

function overRoom(p: { x: number; z: number }, { box }: Room, by = 0) {
  return p.x > box[0] - by && p.x < box[3] + by && p.z > box[2] - by && p.z < box[5] + by
}

/**
 * Whether the camera looks down into a room past its rafters. A camera under them needs nothing taken away: whatever it
 * looks at is below the roof too, and in a view from eye level the rafters belong in the picture.
 */
export function looksInto(room: Room, camera: Point, at: Point, open = false) {
  if (!room.cutaway || !overRoom(at, room, open ? STRAY : 0) || camera.y < room.cutaway.above - (open ? SINK : 0)) return false
  const far = Math.hypot(camera.x - at.x, camera.y - at.y, camera.z - at.z)
  return camera.y - at.y > far * (open ? FLAT : STEEP)
}

/** Whether a sight line comes down through a room's roof on its way to something in the room beside it. */
function passesOver(room: Room, camera: Point, at: Point) {
  if (!room.cutaway || camera.y <= room.cutaway.above || at.y >= room.cutaway.above) return false
  const t = (camera.y - room.cutaway.above) / (camera.y - at.y)
  return overRoom({ x: camera.x + (at.x - camera.x) * t, z: camera.z + (at.z - camera.z) * t }, room, STRAY)
}

// The same finish, thinned by a screen pattern to the share its roof has left. It keeps its depth and its light, so
// beams do not sort against boards on the way out. The set's other parts wear the finish this was copied from, which
// is never touched: three's own copy drops the shader patches and clones the rest, so both are handed over here.
function thinned(from: THREE.Material, left: THREE.IUniform<number>) {
  const { userData } = from
  from.userData = {}
  const copy = from.clone()
  from.userData = userData
  copy.userData = { ...userData }
  if (copy instanceof THREE.ShaderMaterial) copy.uniforms = { ...(from as THREE.ShaderMaterial).uniforms }
  copy.onBeforeCompile = (s, renderer) => {
    from.onBeforeCompile(s, renderer)
    s.uniforms.uRoofLeft = left
    s.fragmentShader = `uniform float uRoofLeft;\n${s.fragmentShader.replace(/void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/, (main) => `${main}
 if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) >= uRoofLeft) discard;`)}`
  }
  copy.customProgramCacheKey = () => `${from.customProgramCacheKey()}|roof`
  return copy
}

interface RoofPart {
  mesh: THREE.Mesh
  // The finish it was built in, while it wears the thinned copy.
  finish: THREE.Material | null
  // Its layers, while it is hidden: a pointer's ray goes by them and takes no notice of `visible`.
  layers: number | null
}
interface Roof {
  room: number
  parts: RoofPart[]
  left: THREE.IUniform<number>
  open: boolean
  thinned: Map<THREE.Material, THREE.Material>
}

/**
 * Takes a room's roof away while the camera looks down into the room (a room's `cutaway` in spec/set.ts). Half gone, its
 * meshes wear thinned copies of their finishes. Gone, they are not drawn at all. Whole, they are as they were built.
 * `RoomVisibility` hides what stands behind a wall for one draw. This lasts from frame to frame, so whoever needs the
 * whole set asks for it with `showForBake`.
 */
export class RoofCutaway {
  private readonly roofs: Roof[]
  private into: number | null = null
  private shown = 0
  private landing = true

  constructor(private readonly rooms: Rooms, roofs: readonly { room: number; meshes: readonly THREE.Mesh[] }[]) {
    this.roofs = roofs.map(({ room, meshes }) => ({
      room,
      parts: meshes.map((mesh) => ({ mesh, finish: null, layers: null })),
      left: { value: 1 },
      open: false,
      thinned: new Map(),
    }))
  }

  /** The room the camera looks down into, whose light the picture keeps. */
  get room(): Room | null {
    return this.into === null ? null : this.rooms[this.into]
  }

  /** How high the room at this spot is walled, if its roof comes away. Its walls stand on the edge of it. */
  lid(p: { x: number; z: number }) {
    return this.rooms.find((room) => room.cutaway && overRoom(p, room, STRAY))?.box[4]
  }

  /** How much of a room's roof is left, 1 when it is whole. */
  left(room: number) {
    return this.roofs.find((r) => r.room === room)?.left.value ?? 1
  }

  /** The camera has cut to another view, so the roof is as that view has it from its first frame. */
  cut() {
    this.landing = true
  }

  /** `subjects` are what the camera is on: where it aims, and whoever its shot frames. */
  update(camera: Point, subjects: readonly Point[], dt: number, motion: boolean) {
    const open = (i: number) => this.into === i || this.roofs.some((r) => r.room === i && r.open)
    const rooms = subjects.map((p) => this.rooms.findIndex((room, i) => looksInto(room, camera, p, open(i))))
    const first = rooms.findIndex((i) => i >= 0)
    this.into = first < 0 ? null : rooms[first]
    const now = this.landing || !motion
    this.landing = false
    for (const roof of this.roofs) {
      roof.open = first >= 0 && (rooms.includes(roof.room) || passesOver(this.rooms[roof.room], camera, subjects[first]))
      const to = roof.open ? 0 : 1
      if (roof.left.value === to) continue
      const next = now ? to : THREE.MathUtils.damp(roof.left.value, to, RATE, dt)
      roof.left.value = Math.abs(next - to) <= ROOF_GONE ? to : next
      this.wear(roof)
    }
  }

  /** Shows every roof whole for a shadow bake, a mirror or a depth read, and then as it was. Calls may nest. */
  showForBake(show: boolean) {
    const was = this.shown > 0
    this.shown = Math.max(0, this.shown + (show ? 1 : -1))
    if (was !== this.shown > 0) for (const roof of this.roofs) this.wear(roof)
  }

  /** Drops the thinned finishes when those they copy have been patched anew. Call it with the roofs shown whole. */
  refresh() {
    for (const { thinned } of this.roofs) {
      for (const copy of thinned.values()) copy.dispose()
      thinned.clear()
    }
  }

  /** Hands over each roof in its thinned finishes, to compile them before the camera first rises. */
  warm(compile: (mesh: THREE.Mesh) => void) {
    for (const roof of this.roofs)
      for (const { mesh, finish } of roof.parts) {
        const { material } = mesh
        mesh.material = this.thin(roof, finish ?? (material as THREE.Material))
        compile(mesh)
        mesh.material = material
      }
  }

  dispose() {
    this.showForBake(true)
    this.refresh()
    this.roofs.length = 0
    this.into = null
  }

  private thin(roof: Roof, finish: THREE.Material) {
    const copy = roof.thinned.get(finish) ?? thinned(finish, roof.left)
    roof.thinned.set(finish, copy)
    return copy
  }

  private wear(roof: Roof) {
    const left = this.shown ? 1 : roof.left.value
    for (const part of roof.parts) {
      const { mesh } = part
      if (left > 0 && left < 1) {
        part.finish ??= mesh.material as THREE.Material
        mesh.material = this.thin(roof, part.finish)
      } else if (part.finish) {
        mesh.material = part.finish
        part.finish = null
      }
      // A mesh someone else has hidden, as a look does with what it replaces, is left to them.
      if (left === 0 && mesh.visible) {
        part.layers = mesh.layers.mask
        mesh.layers.disableAll()
        mesh.visible = false
      } else if (left > 0 && part.layers !== null) {
        mesh.layers.mask = part.layers
        mesh.visible = true
        part.layers = null
      }
    }
  }
}
