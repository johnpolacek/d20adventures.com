import {
  attachCameraKeys,
  type CameraKeysControlsLike,
  type CameraKeyStepOptions,
  stepCameraKeys,
} from "@d20/stage/kit/camera-keys"
import type * as THREE from "three"

export type OrbitControlsLike = CameraKeysControlsLike

export interface OrbitStepOptions {
  /** Also strafe left/right with ArrowLeft and ArrowRight (keep false when arrows step animation frames). */
  arrows?: boolean
  fast?: boolean
}

const STUDIO_DEFAULTS: Pick<CameraKeyStepOptions, "minSpeed" | "maxSpeed" | "distanceFactor" | "yRange"> = {
  minSpeed: 0.4,
  maxSpeed: 12,
  distanceFactor: 0.45,
  yRange: [0, 6],
}

/**
 * Advances a studio viewer's camera using the same key bindings as the game and 3D stage:
 * W/S (and ↑/↓) fly forward/back, A/D (and optionally ←/→) strafe left/right,
 * Q/E move down/up, Z/C orbit left/right, [ ] or - = zoom/dolly, and Shift speeds movement up 3×.
 */
export function stepOrbitCamera(
  camera: THREE.Camera,
  controls: OrbitControlsLike,
  held: ReadonlySet<string>,
  dt: number,
  options: OrbitStepOptions = {}
): boolean {
  return stepCameraKeys(camera, controls, held, dt, {
    ...STUDIO_DEFAULTS,
    horizontalArrows: Boolean(options.arrows),
    fast: options.fast,
  })
}

export function attachOrbitKeys(
  camera: THREE.Camera,
  controls: OrbitControlsLike,
  options: { arrows?: boolean; enabled?: () => boolean; onStart?: () => void } = {}
) {
  return attachCameraKeys(camera, controls, {
    ...STUDIO_DEFAULTS,
    horizontalArrows: () => Boolean(options.arrows),
    enabled: options.enabled,
    onStart: options.onStart,
  })
}
