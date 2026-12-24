import * as THREE from "three"
import { type Pose, yawTo } from "./viewpoints"

// Room distances in metres. The map can move under the rim, but the rim never moves with the player's head.
export const TABLE_WIDTH = 1.6
export const TABLE_DEPTH = 1.24
const HEIGHT = 0.85
const DISTANCE = 1
const UP = new THREE.Vector3(0, 1, 0)
const unit = new THREE.Vector3()

interface Subject {
  x: number
  y?: number
  z: number
  height: number
  down?: boolean
  seated?: boolean | "idle"
}

export function tableFrame(cast: readonly Subject[], pose: Pose, floor: (x: number, z: number) => number) {
  let yaw = yawTo(pose.position, pose.target)
  // View a duel broadside. The opening camera often looks straight down the line of attack.
  if (cast.length === 2) {
    const [right, left] = cast[0].height <= cast[1].height ? cast : [cast[1], cast[0]]
    const dx = right.x - left.x
    const dz = right.z - left.z
    if (Math.hypot(dx, dz) > 0.1) yaw = Math.atan2(-dz, dx)
  }
  return frameAt(cast, yaw, pose.target, floor, 18)
}

// The map that holds everyone, seen from a set side.
function frameAt(cast: readonly Subject[], yaw: number, fallback: Pose["target"], floor: (x: number, z: number) => number, widest: number) {
  const bounds = new THREE.Box3()
  const point = new THREE.Vector3()
  for (const c of cast) bounds.expandByPoint(point.set(c.x, c.y ?? 0, c.z).applyAxisAngle(UP, -yaw))
  const center = cast.length ? bounds.getCenter(point).applyAxisAngle(UP, yaw) : point.fromArray(fallback)
  center.y = floor(center.x, center.z)
  const size = bounds.getSize(new THREE.Vector3())
  const scale = THREE.MathUtils.clamp(Math.max((size.x + 4) / TABLE_WIDTH, (size.z + 4) / TABLE_DEPTH), 11, widest)
  // Cut away roofs and high branches, leaving headroom for the tallest creature.
  const top = Math.max(2.45, ...cast.map(c => (c.y ?? center.y) - center.y + c.height + 0.32))
  return { center, yaw, scale, top }
}

// The XR manager inverts the scaled parent matrix verbatim. Keep the larger eye separation, but put
// view-space distances back in stage metres (lamp falloff, normals, haze and billboards). Converting
// the perspective depth term by the same factor preserves the headset's near/far planes and asymmetric FOV.
export function stageEye(camera: THREE.Camera, scale: number) {
  camera.matrixWorld.scale(unit.setScalar(1 / scale))
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
  camera.projectionMatrix.elements[14] *= scale
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
}

// Stock materials already implement renderer.clippingPlanes. The forest, cards and spell particles
// write gl_Position themselves, often after deformation. Recover their actual view position there.
function clipShader(mat: THREE.ShaderMaterial) {
  const vertex = mat.vertexShader
  const fragment = mat.fragmentShader
  const clipping = mat.clipping
  mat.clipping = true
  mat.vertexShader = `#include <clipping_planes_pars_vertex>
${vertex.slice(0, vertex.lastIndexOf("}"))}
#if NUM_CLIPPING_PLANES > 0
  vClipPosition = -(inverse(projectionMatrix) * gl_Position).xyz;
#endif
}`
  mat.fragmentShader = `#define D20_TABLETOP
#include <clipping_planes_pars_fragment>
${fragment.replace(/void\s+main\s*\([^)]*\)\s*{/, `$&
#if NUM_CLIPPING_PLANES > 0
  for (int i = 0; i < NUM_CLIPPING_PLANES; ++i) {
    if (dot(vClipPosition, clippingPlanes[i].xyz) > clippingPlanes[i].w) discard;
  }
#endif
`)}`
  mat.needsUpdate = true
  return () => {
    mat.vertexShader = vertex
    mat.fragmentShader = fragment
    mat.clipping = clipping
    // Three owns its cached clippingPlanes uniform across consecutive XR sessions.
    mat.needsUpdate = true
  }
}

// Personal objects (including the rim) live outside the cut, in the same stereo pass.
export function outsideTable(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = shader.fragmentShader.replace("#include <clipping_planes_fragment>", "")
}

// The bases live in encounter space so the regular map clipping planes also trim them.
function miniatureBases() {
  const profile = [
    [0, -0.07, 0x211716], [1, -0.07, 0x211716], [1, 0.02, 0x593322],
    [0.98, 0.04, 0xffcd76], [0.92, 0.06, 0xc5843a], [0.88, 0.06, 0x493325],
    [0.83, 0.057, 0x484039], [0, 0.057, 0x261e1b],
  ]
  const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 40)
  const colors = new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3)
  for (let i = 0; i < colors.count; i++) {
    const c = new THREE.Color(profile[i % profile.length][2])
    colors.setXYZ(i, c.r, c.g, c.b)
  }
  geo.setAttribute("color", colors)
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }), 64)
  mesh.name = "Miniature bases"
  mesh.count = 0
  mesh.frustumCulled = false
  return mesh
}

export class Tabletop {
  readonly base = new THREE.Group()
  readonly pieces = miniatureBases()
  private readonly transform = new THREE.Matrix4()
  readonly anchor = new THREE.Vector3()
  readonly boardPosition = new THREE.Vector3()
  readonly boardYaw: number
  private readonly backdrop = new THREE.Color(0x100e14)
  private readonly offset = new THREE.Vector3()
  private readonly shaders = new Map<THREE.ShaderMaterial, () => void>()
  private readonly planes = Array.from({ length: 6 }, () => new THREE.Plane())
  private readonly frame
  private readonly focus = new THREE.Vector3()
  private readonly depth: number
  private yaw: number
  scale: number

  // Where the map is easing to, for someone who has come on or walked off its edge, until the player moves it themselves.
  private want: { center: THREE.Vector3; scale: number } | null = null
  private handled = false
  private count: number

  constructor(cast: readonly Subject[], pose: Pose, private readonly floor: (x: number, z: number) => number, head: THREE.Vector3, heading: number, waterLevel?: number) {
    this.count = cast.length
    this.frame = tableFrame(cast, pose, floor)
    // The deck is the playable floor. Keep the water directly below it on the plinth.
    const drop = this.frame.center.y - (waterLevel ?? this.frame.center.y)
    this.depth = drop > 0 && drop <= 1.5 ? drop : 0
    this.focus.copy(this.frame.center)
    this.yaw = this.frame.yaw
    // On the river, framing only the people on deck cuts through the hull and gangway.
    // Leave about 20 metres of river in view until the player zooms in.
    this.scale = this.depth ? Math.max(16, this.frame.scale) : this.frame.scale
    this.anchor.set(0, 0, -DISTANCE).applyAxisAngle(UP, heading).add(head).setY(HEIGHT)
    this.boardYaw = heading - 0.98
    this.boardPosition.set(0, 0, -1.3).applyAxisAngle(UP, this.boardYaw).add(head).setY(Math.max(1.45, head.y - 0.06))
    this.base.position.copy(this.anchor)
    this.base.rotation.y = heading
  }

  // Sample the room where the cast stands, even if the player's head is above its ceiling.
  get center() {
    return this.frame.center
  }

  move(x: number, z: number, turn: number, zoom: number, dt: number) {
    if (!x && !z && !turn && !zoom) return
    this.handled = true
    this.want = null
    this.yaw += turn * dt * 1.3
    this.scale = THREE.MathUtils.clamp(this.scale * Math.exp(zoom * dt * 0.8), 6, 24)
    this.offset.set(x, 0, z).applyAxisAngle(UP, this.yaw).multiplyScalar(dt * this.scale * 0.45)
    this.focus.add(this.offset).sub(this.frame.center).clampLength(0, 16).add(this.frame.center)
  }

  /** Keeps everyone on the map: a creature that comes out of the trees must not arrive past the rim, or lose its head. */
  follow(cast: readonly Subject[], dt: number) {
    if (!cast.length) return
    const next = frameAt(cast, this.yaw, this.frame.center.toArray(), this.floor, 24)
    this.frame.top = Math.max(this.frame.top, next.top)
    if (this.handled) return
    const off = cast.some((c) => {
      const p = this.offset.set(c.x, 0, c.z).sub(this.focus).applyAxisAngle(UP, -this.yaw)
      return Math.abs(p.x) > (TABLE_WIDTH * this.scale) / 2 - 1 || Math.abs(p.z) > (TABLE_DEPTH * this.scale) / 2 - 1
    })
    if (off || cast.length !== this.count) this.want = { center: next.center, scale: this.depth ? Math.max(16, next.scale) : next.scale }
    this.count = cast.length
    if (!this.want) return
    const k = 1 - Math.exp(-dt * 2)
    this.frame.center.lerp(this.want.center, k)
    this.focus.copy(this.frame.center)
    this.scale += (this.want.scale - this.scale) * k
    if (this.focus.distanceTo(this.want.center) < 0.02 && Math.abs(this.scale - this.want.scale) < 0.02) this.want = null
  }

  placePieces(cast: readonly Subject[]) {
    const mesh = this.pieces
    mesh.count = 0
    for (const c of cast) {
      if (mesh.count === mesh.instanceMatrix.count) break
      if (c.down || c.seated) continue
      const radius = c.height * 0.35
      mesh.setMatrixAt(mesh.count++, this.transform.makeScale(radius, 1, radius).setPosition(c.x, c.y ?? 0, c.z))
    }
    mesh.instanceMatrix.needsUpdate = true
  }

  apply(rig: THREE.Group) {
    rig.scale.setScalar(this.scale)
    rig.rotation.y = this.yaw - this.base.rotation.y
    rig.position.copy(this.anchor).applyQuaternion(rig.quaternion).multiplyScalar(-this.scale).add(this.focus)
    rig.position.y -= this.depth
    const cut = (i: number, x: number, y: number, z: number, distance: number) => {
      const plane = this.planes[i]
      plane.normal.set(x, y, z).applyAxisAngle(UP, this.yaw)
      plane.constant = distance - plane.normal.dot(this.focus)
    }
    cut(0, 1, 0, 0, TABLE_WIDTH * this.scale / 2)
    cut(1, -1, 0, 0, TABLE_WIDTH * this.scale / 2)
    cut(2, 0, 0, 1, TABLE_DEPTH * this.scale / 2)
    cut(3, 0, 0, -1, TABLE_DEPTH * this.scale / 2)
    cut(4, 0, 1, 0, this.depth + 0.017 * this.scale)
    cut(5, 0, -1, 0, this.frame.top)
  }

  // A name may sit above the upper cut, but must follow its owner out of sight at the rim.
  overMap(p: THREE.Vector3) {
    for (let i = 0; i < 4; i++) if (this.planes[i].distanceToPoint(p) < 0) return false
    return true
  }

  // Restrict actual intersections, including those with the large invisible hotspot cylinders.
  limit(ray: THREE.Raycaster) {
    for (const plane of this.planes) {
      const d = plane.distanceToPoint(ray.ray.origin)
      const speed = plane.normal.dot(ray.ray.direction)
      if (speed > 0) ray.near = Math.max(ray.near, -d / speed)
      else if (speed < 0) ray.far = Math.min(ray.far, -d / speed)
      else if (d < 0) return false
    }
    return ray.near <= ray.far
  }

  prepare(root: THREE.Object3D) {
    root.traverse(o => {
      const material = (o as THREE.Mesh).material
      if (!material) return
      for (const m of Array.isArray(material) ? material : [material]) {
        if (!(m instanceof THREE.ShaderMaterial) || m instanceof THREE.RawShaderMaterial || m.clipping) continue
        const restore = clipShader(m)
        // Short-lived spells can disappear well before the headset leaves the table.
        const release = () => {
          m.removeEventListener("dispose", release)
          this.shaders.delete(m)
          restore()
        }
        this.shaders.set(m, release)
        m.addEventListener("dispose", release)
      }
    })
  }

  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera) {
    const { xr, clippingPlanes, toneMappingExposure } = renderer
    const { background, fog } = scene
    const density = fog instanceof THREE.FogExp2 ? fog.density : 0
    const auto = xr.cameraAutoUpdate
    try {
      xr.cameraAutoUpdate = false
      xr.updateCamera(eye)
      const camera = xr.getCamera()
      stageEye(camera, this.scale)
      for (const view of camera.cameras) stageEye(view, this.scale)
      renderer.clippingPlanes = this.planes
      scene.background = this.backdrop
      renderer.toneMappingExposure *= 1.35
      if (fog instanceof THREE.FogExp2) fog.density *= 0.35
      renderer.render(scene, eye)
    } finally {
      if (fog instanceof THREE.FogExp2) fog.density = density
      scene.background = background
      renderer.toneMappingExposure = toneMappingExposure
      renderer.clippingPlanes = clippingPlanes
      xr.cameraAutoUpdate = auto
    }
  }

  dispose() {
    this.pieces.removeFromParent()
    this.pieces.geometry.dispose()
    this.pieces.material.dispose()
    this.pieces.dispose()
    this.base.removeFromParent()
    for (const restore of this.shaders.values()) restore()
    this.shaders.clear()
  }
}
