import * as THREE from "three"
import { DEG, V } from "./geometry"

/** Full-frame 35mm sensor long side in millimetres. */
export const FULL_FRAME_MM = 36

/** Closest distance (metres) `pushCamera` allows between camera and target before pushing the target ahead. */
export const CAMERA_NEAREST = 0.3

/**
 * Vertical FOV in degrees for a 36mm full-frame focal length `lensMm` at viewport `aspect` (width / height).
 * The frame's long side spans 36 mm so horizontal and portrait viewports frame consistently.
 */
export function lensFov(lensMm: number, aspect: number): number {
  const safeAspect = aspect > 0 ? aspect : 1
  const long = 2 * Math.atan((FULL_FRAME_MM * 0.5) / lensMm)
  return (safeAspect >= 1 ? 2 * Math.atan(Math.tan(long / 2) / safeAspect) : long) / DEG
}

/** Inverse of `lensFov`: returns the 36mm full-frame focal length in mm for a vertical FOV in degrees and aspect ratio. */
export function fovToLens(fovDeg: number, aspect: number): number {
  const safeAspect = aspect > 0 ? aspect : 1
  const halfTan = Math.tan((fovDeg * DEG) / 2)
  return (FULL_FRAME_MM * 0.5) / (safeAspect >= 1 ? halfTan * safeAspect : halfTan)
}

export interface OrbitControlsLike {
  target: THREE.Vector3
  minPolarAngle: number
  maxPolarAngle: number
  update: () => void
}

/**
 * Pushes the camera along its line of sight by `metres` (positive = forward, negative = back).
 * Keeps `controls.target` fixed until the camera comes within `nearest` metres, then pushes the target ahead
 * so the camera glides straight through without flipping past its target.
 */
export function pushCamera(
  camera: THREE.Camera,
  controls: OrbitControlsLike | null,
  metres: number,
  nearest = CAMERA_NEAREST
): void {
  const ahead = camera.getWorldDirection(V())
  camera.position.addScaledVector(ahead, metres)
  if (controls) {
    const gap = controls.target.clone().sub(camera.position).dot(ahead)
    if (gap < nearest) controls.target.addScaledVector(ahead, nearest - gap)
    controls.update()
  }
}

/**
 * Orbits the camera around `controls.target` by `rightRad` (azimuth) and `upRad` (elevation),
 * respecting `controls.minPolarAngle` and `controls.maxPolarAngle`.
 */
export function orbitCamera(
  camera: THREE.Camera,
  controls: OrbitControlsLike | null,
  rightRad: number,
  upRad: number
): void {
  if (!controls) return
  const { target, minPolarAngle, maxPolarAngle } = controls
  const arm = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target))
  arm.theta += rightRad
  arm.phi = THREE.MathUtils.clamp(arm.phi - upRad, minPolarAngle, maxPolarAngle)
  arm.makeSafe()
  camera.position.setFromSpherical(arm).add(target)
  controls.update()
}
