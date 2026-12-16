import * as THREE from "three"

const UP = new THREE.Vector3(0, 1, 0)
const BASE_KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE", "KeyZ", "KeyC"]
const ARROW_STRAFE_KEYS = ["ArrowLeft", "ArrowRight"]

export interface OrbitCameraLike {
  position: THREE.Vector3
  matrixWorld: THREE.Matrix4
}

export interface OrbitControlsLike {
  target: THREE.Vector3
  minDistance: number
  maxDistance: number
}

export interface OrbitStepOptions {
  /** Also strafe left/right with ArrowLeft and ArrowRight (keep false when arrows step animation frames). */
  arrows?: boolean
  fast?: boolean
}

const off = new THREE.Vector3()
const right = new THREE.Vector3()

/**
 * Advances a studio viewer's orbit camera from the currently held keys:
 * W/S zoom nearer and farther, A/D orbit around the target, Z/C (and optionally ←/→)
 * strafe directly left and right, Q/E move down and up, and Shift speeds movement up 3×.
 */
export function stepOrbitCamera(
  camera: OrbitCameraLike,
  controls: OrbitControlsLike,
  held: ReadonlySet<string>,
  dt: number,
  options: OrbitStepOptions = {},
): boolean {
  if (!held.size || dt <= 0) return false
  const pace = dt * (options.fast ? 3 : 1)
  const way = (plus: string, minus: string) => (held.has(plus) ? 1 : 0) - (held.has(minus) ? 1 : 0)
  const strafeRight = held.has("KeyC") || (!!options.arrows && held.has("ArrowRight"))
  const strafeLeft = held.has("KeyZ") || (!!options.arrows && held.has("ArrowLeft"))
  const strafe = (strafeRight ? 1 : 0) - (strafeLeft ? 1 : 0)
  const turn = way("KeyD", "KeyA")
  const zoom = way("KeyW", "KeyS")
  const rise = way("KeyE", "KeyQ")
  if (!turn && !zoom && !rise && !strafe) return false

  off.subVectors(camera.position, controls.target)
  if (turn) off.applyAxisAngle(UP, turn * Math.PI * 0.5 * pace)
  const far = THREE.MathUtils.clamp(off.length() * (1 - zoom * 1.2 * pace), controls.minDistance, controls.maxDistance)
  if (off.lengthSq() > 1e-12) off.setLength(far)

  if (strafe) {
    // Horizontal camera-right = normalize(forward × up), where forward = -off.
    const horiz = Math.hypot(off.x, off.z)
    if (horiz > 1e-4) {
      right.set(off.z / horiz, 0, -off.x / horiz)
    } else {
      right.setFromMatrixColumn(camera.matrixWorld, 0).setY(0)
      if (right.lengthSq() > 1e-6) right.normalize()
      else right.set(1, 0, 0)
    }
    const speed = Math.min(4, Math.max(0.4, far * 0.45))
    controls.target.addScaledVector(right, strafe * speed * pace)
  }

  if (rise) {
    controls.target.y = THREE.MathUtils.clamp(controls.target.y + rise * 1.2 * pace, 0, 3)
  }

  camera.position.copy(controls.target).add(off)
  return true
}

export function attachOrbitKeys(
  camera: OrbitCameraLike,
  controls: OrbitControlsLike,
  options: { arrows?: boolean } = {},
) {
  const keys = new Set(options.arrows ? [...BASE_KEYS, ...ARROW_STRAFE_KEYS] : BASE_KEYS)
  const held = new Set<string>()
  let fast = false

  const down = (e: KeyboardEvent) => {
    fast = e.shiftKey
    if (!keys.has(e.code) || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return
    e.preventDefault()
    held.add(e.code)
  }
  const up = (e: KeyboardEvent) => {
    fast = e.shiftKey
    held.delete(e.code)
  }
  const blur = () => {
    fast = false
    held.clear()
  }

  addEventListener("keydown", down)
  addEventListener("keyup", up)
  addEventListener("blur", blur)

  return {
    move: (dt: number) => stepOrbitCamera(camera, controls, held, dt, { arrows: options.arrows, fast }),
    dispose: () => {
      removeEventListener("keydown", down)
      removeEventListener("keyup", up)
      removeEventListener("blur", blur)
    },
  }
}
