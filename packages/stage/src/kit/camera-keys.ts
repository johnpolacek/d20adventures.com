import * as THREE from "three"
import { CAMERA_NEAREST, orbitCamera, type OrbitControlsLike, pushCamera } from "./camera"

const MOVE_KEYS: Record<string, readonly [side: number, rise: number, ahead: number]> = {
  KeyW: [0, 0, 1],
  ArrowUp: [0, 0, 1],
  KeyS: [0, 0, -1],
  ArrowDown: [0, 0, -1],
  KeyD: [1, 0, 0],
  ArrowRight: [1, 0, 0],
  KeyA: [-1, 0, 0],
  ArrowLeft: [-1, 0, 0],
  KeyE: [0, 1, 0],
  KeyQ: [0, -1, 0],
}

const ORBIT_KEYS: Record<string, number> = {
  KeyC: 1,
  KeyZ: -1,
}

const DOLLY_KEYS: Record<string, number> = {
  Equal: 1,
  BracketRight: 1,
  Minus: -1,
  BracketLeft: -1,
}

const ARROW_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"])
const HORIZONTAL_ARROW_KEYS = new Set(["ArrowLeft", "ArrowRight"])

export const CAMERA_KEY_CODES: readonly string[] = [
  ...Object.keys(MOVE_KEYS),
  ...Object.keys(ORBIT_KEYS),
  ...Object.keys(DOLLY_KEYS),
]

const ALL_KEYS = new Set(CAMERA_KEY_CODES)

export const CAMERA_KEYS_HINT = "W A S D or arrows to fly · Q E down/up · Z C orbit · [ ] or - = zoom · Shift faster"
export const CAMERA_KEYS_HINT_NO_LR_ARROWS = "W A S D or ↑ ↓ to fly · Q E down/up · Z C orbit · [ ] or - = zoom · Shift faster"

export interface CameraKeysControlsLike extends OrbitControlsLike {
  minDistance?: number
  maxDistance?: number
  dispatchEvent?: (event: { type: "start" }) => void
}

export interface CameraKeyFilter {
  /** Return false to ignore all camera keys (for example while a panel or modal is open). */
  enabled?: () => boolean
  /** Return false to ignore all arrow keys. */
  arrows?: () => boolean
  /** Return false to ignore ← and → (for example while stepping narration paragraphs or animation frames). */
  horizontalArrows?: () => boolean
}

export interface CameraKeyStepOptions {
  /** Allow arrow keys in `held` (default true). */
  arrows?: boolean
  /** Allow ← and → in `held` (default true). */
  horizontalArrows?: boolean
  /** Shift speed multiplier (3× move/dolly, 2× orbit). */
  fast?: boolean
  /** Minimum translation/dolly speed in m/s (default 0.5). */
  minSpeed?: number
  /** Maximum translation/dolly speed in m/s (default 40). */
  maxSpeed?: number
  /** Distance-proportional translation speed factor (default 0.45). */
  distanceFactor?: number
  /** Orbit angular speed in rad/s (default π/2). */
  orbitSpeed?: number
  /** Optional vertical bounds for `controls.target.y` (shifts camera by the same clamped delta). */
  yRange?: readonly [minY: number, maxY: number]
}

export interface TripodKeyHandlers {
  turn: (dx: number, dy: number) => void
  zoom: (factor: number) => void
  viewportHeight?: () => number
}

export interface CameraKeyTrackerOptions extends CameraKeyFilter {
  onStart?: () => void
  minSpeed?: number
  maxSpeed?: number
  distanceFactor?: number
  orbitSpeed?: number
  yRange?: readonly [minY: number, maxY: number]
}

export interface CameraKeyTracker {
  /** Updates the dynamic key filter without re-binding DOM listeners. */
  setFilter: (filter: CameraKeyFilter | null) => void
  /** Clears any currently held keys (e.g. when a scene pauses or switches mode). */
  clear: () => void
  /** Whether a camera key is held down now. */
  readonly held: boolean
  /** Advances a free orbit/fly camera from the currently held keys. Returns true if the camera moved. */
  stepOrbit: (camera: THREE.Camera, controls: CameraKeysControlsLike, dt: number) => boolean
  /** Advances a fixed-point tripod camera from the currently held keys. Returns true if the camera moved. */
  stepTripod: (handlers: TripodKeyHandlers, dt: number) => boolean
  /** Removes window keyboard and blur listeners. */
  dispose: () => void
}

const _delta = new THREE.Vector3()

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  return Boolean(el?.closest?.("input, textarea, select, [contenteditable]"))
}

/**
 * Advances any 3D orbit/fly camera from the currently held keys:
 * - W/S (and ↑/↓): fly forward and backward horizontally
 * - A/D (and ←/→): strafe left and right horizontally
 * - Q/E: move down and up vertically
 * - Z/C: orbit left and right around `controls.target`
 * - [ / ] or - / =: dolly/zoom farther and nearer along the camera's sightline
 * - Shift: speeds up movement and dolly 3×, orbit 2×
 */
export function stepCameraKeys(
  camera: THREE.Camera,
  controls: CameraKeysControlsLike,
  held: ReadonlySet<string>,
  dt: number,
  options: CameraKeyStepOptions = {}
): boolean {
  if (!held.size || dt <= 0) return false
  const allowArrows = options.arrows !== false
  const allowHorizontalArrows = allowArrows && options.horizontalArrows !== false
  const fast = Boolean(options.fast)
  const minSpeed = options.minSpeed ?? 0.5
  const maxSpeed = options.maxSpeed ?? 40
  const distanceFactor = options.distanceFactor ?? 0.45
  const orbitSpeed = options.orbitSpeed ?? Math.PI * 0.5

  let side = 0
  let rise = 0
  let ahead = 0
  let orbit = 0
  let dolly = 0

  for (const code of held) {
    if (ARROW_KEYS.has(code)) {
      if (!allowArrows) continue
      if (HORIZONTAL_ARROW_KEYS.has(code) && !allowHorizontalArrows) continue
    }
    const move = MOVE_KEYS[code]
    if (move) {
      side += move[0]
      rise += move[1]
      ahead += move[2]
      continue
    }
    const o = ORBIT_KEYS[code]
    if (o) {
      orbit += o
      continue
    }
    const d = DOLLY_KEYS[code]
    if (d) dolly += d
  }

  if (!side && !rise && !ahead && !orbit && !dolly) return false

  const px = camera.position.x
  const py = camera.position.y
  const pz = camera.position.z
  const dist = Math.hypot(controls.target.x - px, controls.target.y - py, controls.target.z - pz)
  const pace = Math.min(maxSpeed, Math.max(minSpeed, dist * distanceFactor)) * (fast ? 3 : 1) * dt

  let moved = false
  let updated = false

  if (side || rise || ahead) {
    // Forward is the camera look direction projected onto XZ; when looking straight down, fall back to screen-up.
    let fx = controls.target.x - px
    let fz = controls.target.z - pz
    if (Math.hypot(fx, fz) < 1e-3) {
      fx = -Math.sin(camera.rotation.z)
      fz = -Math.cos(camera.rotation.z)
    }
    const len = Math.hypot(fx, fz) || 1
    fx /= len
    fz /= len

    const mx = (fx * ahead - fz * side) * pace
    const mz = (fz * ahead + fx * side) * pace
    let my = rise * pace
    if (my && options.yRange) {
      const nextY = THREE.MathUtils.clamp(controls.target.y + my, options.yRange[0], options.yRange[1])
      my = nextY - controls.target.y
    }
    if (mx || my || mz) {
      camera.position.set(px + mx, py + my, pz + mz)
      controls.target.set(controls.target.x + mx, controls.target.y + my, controls.target.z + mz)
      moved = true
    }
  }

  if (dolly) {
    const nearest = Math.max(CAMERA_NEAREST, controls.minDistance ?? CAMERA_NEAREST)
    let step = dolly * pace
    if (step < 0 && typeof controls.maxDistance === "number" && Number.isFinite(controls.maxDistance)) {
      const curDist = camera.position.distanceTo(controls.target)
      const room = Math.max(0, controls.maxDistance - curDist)
      step = -Math.min(-step, room)
    }
    if (step !== 0) {
      pushCamera(camera, controls, step, nearest)
      moved = true
      updated = true
    }
  }

  if (orbit) {
    const turn = orbitSpeed * (fast ? 2 : 1) * dt
    orbitCamera(camera, controls, orbit * turn, 0)
    moved = true
    updated = true
  }

  if (moved && !updated) {
    // Keep OrbitControls spherical state synchronized with translated camera/target.
    _delta.subVectors(camera.position, controls.target)
    if (_delta.lengthSq() > 0) controls.update()
  }

  return moved
}

/**
 * Advances a fixed-point tripod camera (painted stages) with the same consistent keys:
 * - A/D (and ←/→) or Z/C: turn left and right
 * - Q/E: tilt down and up
 * - W/S (and ↑/↓) or [ / ] / - / =: zoom out and in
 * - Shift: 2× faster
 */
export function stepTripodKeys(
  handlers: TripodKeyHandlers,
  held: ReadonlySet<string>,
  dt: number,
  options: Pick<CameraKeyStepOptions, "arrows" | "horizontalArrows" | "fast"> = {}
): boolean {
  if (!held.size || dt <= 0) return false
  const allowArrows = options.arrows !== false
  const allowHorizontalArrows = allowArrows && options.horizontalArrows !== false
  const fast = Boolean(options.fast)

  let turnX = 0
  let turnY = 0
  let zoom = 0

  for (const code of held) {
    if (ARROW_KEYS.has(code)) {
      if (!allowArrows) continue
      if (HORIZONTAL_ARROW_KEYS.has(code) && !allowHorizontalArrows) continue
    }
    if (code === "KeyD" || code === "ArrowRight" || code === "KeyC") turnX += 1
    else if (code === "KeyA" || code === "ArrowLeft" || code === "KeyZ") turnX -= 1
    else if (code === "KeyE") turnY += 1
    else if (code === "KeyQ") turnY -= 1
    else if (code === "KeyW" || code === "ArrowUp" || code === "Equal" || code === "BracketRight") zoom += 1
    else if (code === "KeyS" || code === "ArrowDown" || code === "Minus" || code === "BracketLeft") zoom -= 1
  }

  if (!turnX && !turnY && !zoom) return false
  const speed = (fast ? 2 : 1) * dt
  if (turnX || turnY) {
    const px = (handlers.viewportHeight?.() || 600) * 0.45 * speed
    // Positive dx drags the image right (turning view left); positive dy tilts view up.
    handlers.turn(-turnX * px, turnY * px)
  }
  if (zoom) {
    handlers.zoom(Math.exp(-zoom * 0.8 * speed))
  }
  return true
}

/**
 * Tracks held camera keys on `window` and exposes frame-stepped orbit and tripod movers.
 * Respects editable targets, modifier chords, `defaultPrevented`, and dynamic filters.
 */
export function createCameraKeyTracker(options: CameraKeyTrackerOptions = {}): CameraKeyTracker {
  const held = new Set<string>()
  let fast = false
  let filter: CameraKeyFilter = {
    enabled: options.enabled,
    arrows: options.arrows,
    horizontalArrows: options.horizontalArrows,
  }

  const allowsCode = (code: string): boolean => {
    if (!ALL_KEYS.has(code)) return false
    if (filter.enabled && !filter.enabled()) return false
    if (ARROW_KEYS.has(code)) {
      if (filter.arrows && !filter.arrows()) return false
      if (HORIZONTAL_ARROW_KEYS.has(code) && filter.horizontalArrows && !filter.horizontalArrows()) return false
    }
    return true
  }

  const down = (e: KeyboardEvent) => {
    fast = e.shiftKey
    if (!ALL_KEYS.has(e.code)) return
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isEditableTarget(e.target)) return
    if (!allowsCode(e.code)) return
    e.preventDefault()
    if (!held.size) options.onStart?.()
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

  if (typeof window !== "undefined") {
    window.addEventListener("keydown", down)
    window.addEventListener("keyup", up)
    window.addEventListener("blur", blur)
  }

  const activeFilterState = () => {
    if (filter.enabled && !filter.enabled()) {
      held.clear()
      return null
    }
    const arrows = filter.arrows ? filter.arrows() : true
    const horizontalArrows = filter.horizontalArrows ? filter.horizontalArrows() : true
    return { arrows, horizontalArrows }
  }

  return {
    setFilter(next) {
      filter = next ?? {}
      if (filter.enabled && !filter.enabled()) held.clear()
    },
    clear() {
      fast = false
      held.clear()
    },
    get held() {
      return held.size > 0
    },
    stepOrbit(camera, controls, dt) {
      if (!held.size) return false
      const state = activeFilterState()
      if (!state) return false
      return stepCameraKeys(camera, controls, held, dt, {
        arrows: state.arrows,
        horizontalArrows: state.horizontalArrows,
        fast,
        minSpeed: options.minSpeed,
        maxSpeed: options.maxSpeed,
        distanceFactor: options.distanceFactor,
        orbitSpeed: options.orbitSpeed,
        yRange: options.yRange,
      })
    },
    stepTripod(handlers, dt) {
      if (!held.size) return false
      const state = activeFilterState()
      if (!state) return false
      return stepTripodKeys(handlers, held, dt, {
        arrows: state.arrows,
        horizontalArrows: state.horizontalArrows,
        fast,
      })
    },
    dispose() {
      held.clear()
      if (typeof window !== "undefined") {
        window.removeEventListener("keydown", down)
        window.removeEventListener("keyup", up)
        window.removeEventListener("blur", blur)
      }
    },
  }
}

/**
 * Convenience binder for standalone OrbitControls viewers (figures, props, effects, studio previews).
 * Returns `{ move(dt), setFilter, clear, dispose }`.
 */
export function attachCameraKeys(
  camera: THREE.Camera,
  controls: CameraKeysControlsLike,
  options: CameraKeyTrackerOptions = {}
) {
  const tracker = createCameraKeyTracker({
    ...options,
    onStart: () => {
      controls.dispatchEvent?.({ type: "start" })
      options.onStart?.()
    },
  })
  return {
    move: (dt: number) => tracker.stepOrbit(camera, controls, dt),
    setFilter: tracker.setFilter,
    clear: tracker.clear,
    dispose: tracker.dispose,
  }
}
