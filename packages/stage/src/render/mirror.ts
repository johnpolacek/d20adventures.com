import * as THREE from "three"
import type { GpuTimer } from "./gpu-timer"
import type { SharedUniforms } from "../materials/atmosphere"

// A planar reflection for still water: the scene rendered once more from a camera mirrored in the water plane, into a
// reduced-size linear target that water materials with a `mirror` sample through `shared.reflectMatrix`. An oblique near
// plane cuts away everything below the water, so hulls and pilings do not reflect from underneath. The math follows
// three's Reflector. Shadow maps are reused from the main render, not drawn again.
export class PlanarMirror {
  private target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  private virtual = new THREE.PerspectiveCamera()
  private normal = new THREE.Vector3(0, 1, 0)
  private point: THREE.Vector3
  private scale = 0.5
  private readonly camPos = new THREE.Vector3()
  private readonly view = new THREE.Vector3()
  private readonly look = new THREE.Vector3()
  private readonly targetPos = new THREE.Vector3()
  private readonly rotation = new THREE.Matrix4()
  private readonly plane = new THREE.Plane()
  private readonly clip = new THREE.Vector4()
  private readonly q = new THREE.Vector4()
  private readonly hidden: THREE.Object3D[] = []
  private readonly frustum = new THREE.Frustum()
  private readonly projScreen = new THREE.Matrix4()
  private readonly prevCam = new THREE.Matrix4()
  private readonly prevProj = new THREE.Matrix4()
  private readonly waterBoxes: { obj: THREE.Object3D; box: THREE.Box3 }[] = []
  private boxesBuilt = false
  private throttle = 1
  private stillFrames = 0
  private renderedOnce = false
  private readonly extraSkip = new Set<THREE.Object3D>()
  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private shared: SharedUniforms,
    private water: THREE.Object3D[],
    readonly level: number,
    // Small or soft things the reflection leaves out (grass, reeds, ferns, moss, mist): costly to draw twice, lost in ripples.
    private skip: THREE.Object3D[] = []
  ) {
    this.point = new THREE.Vector3(0, level, 0)
    this.target.texture.generateMipmaps = false
    shared.reflectMap.value = this.target.texture
  }
  /** Registers extra meshes (e.g. dressed far trees, roots, stubs) to omit from reflection passes. */
  addSkip(objects: Iterable<THREE.Object3D>) {
    for (const o of objects) this.extraSkip.add(o)
  }
  /** Updates reflection every N frames when the camera is stationary; moving cameras always render immediately. */
  setThrottle(everyN: number) {
    this.throttle = Math.max(1, Math.floor(everyN))
    this.stillFrames = 0
  }
  // `scale` is the share of the drawing buffer the reflection renders at; 0 turns it off.
  setScale(scale: number, width: number, height: number) {
    this.scale = scale
    this.shared.mirrorOn.value = scale > 0 ? 1 : 0
    this.renderedOnce = false
    if (scale > 0) this.target.setSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)))
  }
  private waterInView(camera: THREE.PerspectiveCamera): boolean {
    if (!this.boxesBuilt) {
      this.boxesBuilt = true
      this.waterBoxes.length = 0
      for (const obj of this.water) {
        obj.updateWorldMatrix(true, false)
        const box = new THREE.Box3().setFromObject(obj)
        this.waterBoxes.push({ obj, box })
      }
    }
    this.projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.projScreen)
    for (const { obj, box } of this.waterBoxes) {
      if (!obj.visible) continue
      if (box.isEmpty() || this.frustum.intersectsBox(box)) return true
    }
    return false
  }
  render(camera: THREE.PerspectiveCamera, timer?: GpuTimer) {
    if (this.scale <= 0) return
    const camPos = this.camPos.setFromMatrixPosition(camera.matrixWorld)
    const view = this.view.subVectors(this.point, camPos)
    // From below the water there is nothing to reflect.
    if (view.dot(this.normal) > 0) {
      this.shared.mirrorOn.value = 0
      this.renderedOnce = false
      return
    }
    // Skip the second scene render completely when no water surface intersects the camera frustum.
    if (!this.waterInView(camera)) {
      this.shared.mirrorOn.value = 0
      this.renderedOnce = false
      return
    }
    this.shared.mirrorOn.value = 1
    if (
      this.throttle > 1 &&
      this.renderedOnce &&
      this.prevCam.equals(camera.matrixWorld) &&
      this.prevProj.equals(camera.projectionMatrix)
    ) {
      this.stillFrames++
      if (this.stillFrames % this.throttle !== 0) return
    } else {
      this.stillFrames = 0
      this.prevCam.copy(camera.matrixWorld)
      this.prevProj.copy(camera.projectionMatrix)
    }
    this.renderedOnce = true
    view.reflect(this.normal).negate().add(this.point)
    const rotation = this.rotation.extractRotation(camera.matrixWorld)
    const look = this.look.set(0, 0, -1).applyMatrix4(rotation).add(camPos)
    const target = this.targetPos.subVectors(this.point, look).reflect(this.normal).negate().add(this.point)
    const v = this.virtual
    v.position.copy(view)
    v.up.set(0, 1, 0).applyMatrix4(rotation).reflect(this.normal)
    v.lookAt(target)
    v.far = camera.far
    v.updateMatrixWorld()
    v.projectionMatrix.copy(camera.projectionMatrix)
    this.shared.reflectMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse)
    // Oblique near plane at the water (Lengyel), so nothing under the surface draws.
    const plane = this.plane.setFromNormalAndCoplanarPoint(this.normal, this.point).applyMatrix4(v.matrixWorldInverse)
    const clip = this.clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    const e = v.projectionMatrix.elements
    const q = this.q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
    clip.multiplyScalar(2 / clip.dot(q))
    e[2] = clip.x
    e[6] = clip.y
    e[10] = clip.z + 1 - 0.003
    e[14] = clip.w
    v.projectionMatrixInverse.copy(v.projectionMatrix).invert()
    const r = this.renderer
    const prevTarget = r.getRenderTarget()
    const prevShadow = r.shadowMap.autoUpdate
    r.shadowMap.autoUpdate = false
    const hidden = this.hidden
    hidden.length = 0
    for (const o of this.water) if (o.visible) hidden.push(o)
    for (const o of this.skip) if (o.visible) hidden.push(o)
    for (const o of this.extraSkip) if (o.visible) hidden.push(o)
    for (const o of hidden) o.visible = false
    timer?.switchTo("mirror")
    r.setRenderTarget(this.target)
    r.clear()
    r.render(this.scene, v)
    for (const o of hidden) o.visible = true
    hidden.length = 0
    r.setRenderTarget(prevTarget)
    r.shadowMap.autoUpdate = prevShadow
    timer?.switchTo()
  }
  dispose() {
    this.target.dispose()
    this.extraSkip.clear()
    this.waterBoxes.length = 0
    this.shared.reflectMap.value = null
    this.shared.mirrorOn.value = 0
  }
}
