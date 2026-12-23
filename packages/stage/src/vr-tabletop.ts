import * as THREE from "three"
import { type Pose, yawTo } from "./viewpoints"

// Room distances in metres. The map can move under the rim, but the rim never moves with the player's head.
const WIDTH = 1.6
const DEPTH = 1.24
const HEIGHT = 0.85
const DISTANCE = 1.06
const UP = new THREE.Vector3(0, 1, 0)
const unit = new THREE.Vector3()

interface Subject {
  x: number
  y?: number
  z: number
  height: number
}

export function tableFrame(cast: readonly Subject[], pose: Pose, floor: (x: number, z: number) => number) {
  const yaw = yawTo(pose.position, pose.target)
  const bounds = new THREE.Box3()
  const point = new THREE.Vector3()
  for (const c of cast) bounds.expandByPoint(point.set(c.x, c.y ?? 0, c.z).applyAxisAngle(UP, -yaw))
  const center = cast.length ? bounds.getCenter(point).applyAxisAngle(UP, yaw) : point.fromArray(pose.target)
  center.y = floor(center.x, center.z)
  const size = bounds.getSize(new THREE.Vector3())
  const scale = THREE.MathUtils.clamp(Math.max((size.x + 4) / WIDTH, (size.z + 4) / DEPTH), 12, 18)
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
  mat.fragmentShader = `#include <clipping_planes_pars_fragment>\n${fragment.replace(/void\s+main\s*\([^)]*\)\s*{/, `$&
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

// A stepped dark wood base with a fine brass inlay. One draw, in tracking space like the hands.
function plinth() {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ fog: false, toneMapped: false }), 11)
  const m = new THREE.Matrix4()
  let i = 0
  function box(w: number, h: number, d: number, x: number, y: number, z: number, color: number) {
    mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, z))
    mesh.setColorAt(i++, new THREE.Color(color))
  }
  box(WIDTH + 0.052, 0.065, DEPTH + 0.052, 0, -0.05, 0, 0x291e1b)
  box(WIDTH + 0.056, 0.004, DEPTH + 0.056, 0, -0.066, 0, 0xa37340)
  box(WIDTH + 0.032, 0.017, DEPTH + 0.032, 0, -0.091, 0, 0x171213)
  for (const side of [-1, 1]) {
    const x = side * (WIDTH / 2 + 0.016)
    const z = side * (DEPTH / 2 + 0.016)
    box(WIDTH + 0.064, 0.026, 0.032, 0, -0.006, z, 0x51382a)
    box(0.032, 0.026, DEPTH, x, -0.006, 0, 0x51382a)
    box(WIDTH + 0.036, 0.002, 0.004, 0, 0.008, z, 0xd0a263)
    box(0.004, 0.002, DEPTH + 0.028, x, 0.008, 0, 0xd0a263)
  }
  return mesh
}

// Personal objects (including the rim) live outside the cut, in the same stereo pass.
export function outsideTable(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = shader.fragmentShader.replace("#include <clipping_planes_fragment>", "")
}

export class Tabletop {
  readonly base = plinth()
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

  constructor(cast: readonly Subject[], pose: Pose, floor: (x: number, z: number) => number, head: THREE.Vector3, heading: number, waterLevel?: number) {
    this.frame = tableFrame(cast, pose, floor)
    // The deck is the playable floor. Keep the water directly below it on the plinth.
    const drop = this.frame.center.y - (waterLevel ?? this.frame.center.y)
    this.depth = drop > 0 && drop <= 1.5 ? drop : 0
    this.focus.copy(this.frame.center)
    this.yaw = this.frame.yaw
    this.scale = this.frame.scale
    this.anchor.set(0, 0, -DISTANCE).applyAxisAngle(UP, heading).add(head).setY(HEIGHT)
    this.boardYaw = heading - 0.98
    this.boardPosition.set(0, 0, -1.6).applyAxisAngle(UP, this.boardYaw).add(head).setY(Math.max(1.45, head.y - 0.06))
    this.base.material.onBeforeCompile = outsideTable
    this.base.position.copy(this.anchor)
    this.base.rotation.y = heading
  }

  // Sample the room where the cast stands, even if the player's head is above its ceiling.
  get center() {
    return this.frame.center
  }

  move(x: number, z: number, turn: number, zoom: number, dt: number) {
    if (!x && !z && !turn && !zoom) return
    this.yaw += turn * dt * 1.3
    this.scale = THREE.MathUtils.clamp(this.scale * Math.exp(zoom * dt * 0.8), 6, 24)
    this.offset.set(x, 0, z).applyAxisAngle(UP, this.yaw).multiplyScalar(dt * this.scale * 0.45)
    this.focus.add(this.offset).sub(this.frame.center).clampLength(0, 16).add(this.frame.center)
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
    cut(0, 1, 0, 0, WIDTH * this.scale / 2)
    cut(1, -1, 0, 0, WIDTH * this.scale / 2)
    cut(2, 0, 0, 1, DEPTH * this.scale / 2)
    cut(3, 0, 0, -1, DEPTH * this.scale / 2)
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
    const { xr, clippingPlanes } = renderer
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
      if (fog instanceof THREE.FogExp2) fog.density *= 0.35
      renderer.render(scene, eye)
    } finally {
      if (fog instanceof THREE.FogExp2) fog.density = density
      scene.background = background
      renderer.clippingPlanes = clippingPlanes
      xr.cameraAutoUpdate = auto
    }
  }

  dispose() {
    this.base.removeFromParent()
    this.base.geometry.dispose()
    this.base.material.dispose()
    this.base.dispose()
    for (const restore of this.shaders.values()) restore()
    this.shaders.clear()
  }
}
