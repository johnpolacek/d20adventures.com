import * as THREE from "three"

// Procedural eye-contact gaze layered over a rigged figure's idle/seated pose: turns the chest, neck and head smoothly
// toward a target's eye height, clamped to anatomical limits. Handles tall-to-short height differences (e.g. a ranger
// looking down at a halfling) and seated characters whose hips stay planted on their chair.

export type GazeTarget = { castId: string } | { x: number; y: number; z: number }

export interface GazeAngles {
  /** Character-space horizontal turn in radians (+left, -right). */
  yaw: number
  /** Character-space vertical pitch in radians (+down, -up). */
  pitch: number
}

const DEG = Math.PI / 180
const X_AXIS = new THREE.Vector3(1, 0, 0)
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const GAZE_RATE = 7.5
const STANDING_MAX_YAW = 45 * DEG
const SEATED_MAX_YAW = 68 * DEG
const MAX_LOOK_UP = -22 * DEG
const MAX_LOOK_DOWN = 26 * DEG
// Beyond this angle off the body's front, fade gaze toward neutral so a figure never twists its neck backward.
const BEHIND_START = 115 * DEG
const BEHIND_END = 145 * DEG

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Approximate world-space eye height for a cast member (standing or seated). */
export function eyeHeight(c: { y?: number; height: number }): number {
  return (c.y ?? 0) + c.height * 0.9
}

/**
 * Pure gaze angle calculation from a looker's head pose to a 3D target point.
 * Returns clamped character-space `(yaw, pitch)` in radians.
 */
export function computeGazeAngles(
  from: { x: number; y: number; z: number; yaw: number },
  to: { x: number; y: number; z: number },
  opts?: { seated?: boolean }
): GazeAngles {
  const dx = to.x - from.x
  const dz = to.z - from.z
  const horiz = Math.hypot(dx, dz)
  if (horiz < 0.08) return { yaw: 0, pitch: 0 }

  const bearing = Math.atan2(dx, dz)
  const relYaw = wrap(bearing - from.yaw)
  const absYaw = Math.abs(relYaw)

  let fade = 1
  if (absYaw >= BEHIND_END) return { yaw: 0, pitch: 0 }
  if (absYaw > BEHIND_START) fade = 1 - (absYaw - BEHIND_START) / (BEHIND_END - BEHIND_START)

  const maxYaw = opts?.seated ? SEATED_MAX_YAW : STANDING_MAX_YAW
  const yaw = clamp(relYaw, -maxYaw, maxYaw) * fade
  // Character-space +x is the figure's left and +z is forward: positive rotation about +x tilts the gaze downward.
  const dy = to.y - from.y
  const rawPitch = Math.atan2(-dy, horiz)
  const pitch = clamp(rawPitch, MAX_LOOK_UP, MAX_LOOK_DOWN) * fade
  return { yaw, pitch }
}

interface GazeBone {
  bone: THREE.Object3D
  rest: THREE.Quaternion
  restInv: THREE.Quaternion
  yawShare: number
  pitchShare: number
  lastDeltaInv: THREE.Quaternion
}

const BONE_PARTS: ReadonlyArray<{
  part: "chest" | "neck" | "head"
  names: readonly string[]
  yaw: number
  seatedYaw: number
  pitch: number
}> = [
  { part: "chest", names: ["chest", "Spine2"], yaw: 0.18, seatedYaw: 0.25, pitch: 0 },
  { part: "neck", names: ["neck", "Neck"], yaw: 0.32, seatedYaw: 0.3, pitch: 0.35 },
  { part: "head", names: ["head", "Head"], yaw: 0.5, seatedYaw: 0.45, pitch: 0.65 },
]

export class GazeRig {
  private readonly bones: GazeBone[]
  private curYaw = 0
  private curPitch = 0
  private applied = false
  private snapNext = false

  private readonly qYaw = new THREE.Quaternion()
  private readonly qPitch = new THREE.Quaternion()
  private readonly qChar = new THREE.Quaternion()
  private readonly qLocal = new THREE.Quaternion()

  constructor(bones: GazeBone[]) {
    this.bones = bones
  }

  /** Restores bone quaternions from the previous frame's gaze delta so non-animated/still bones never drift. */
  before() {
    if (!this.applied) return
    for (const b of this.bones) b.bone.quaternion.multiply(b.lastDeltaInv)
    this.applied = false
  }

  /** Requests an instant snap on the next update (e.g. after a hard camera cut). */
  reset() {
    this.snapNext = true
  }

  /** Smoothly blends toward `target` (or neutral when null) and layers bone rotations post-mixer. */
  after(dt: number, motion: boolean, target: GazeAngles | null, weight: number) {
    const w = clamp(weight, 0, 1)
    const wantYaw = target ? target.yaw * w : 0
    const wantPitch = target ? target.pitch * w : 0
    if (!motion || this.snapNext) {
      this.curYaw = wantYaw
      this.curPitch = wantPitch
      this.snapNext = false
    } else {
      const k = 1 - Math.exp(-dt * GAZE_RATE)
      this.curYaw += (wantYaw - this.curYaw) * k
      this.curPitch += (wantPitch - this.curPitch) * k
    }
    if (Math.abs(this.curYaw) < 1e-4 && Math.abs(this.curPitch) < 1e-4) {
      this.applied = false
      return
    }
    for (const b of this.bones) {
      const y = this.curYaw * b.yawShare
      const p = this.curPitch * b.pitchShare
      this.qYaw.setFromAxisAngle(Y_AXIS, y)
      this.qPitch.setFromAxisAngle(X_AXIS, p)
      this.qChar.copy(this.qYaw).multiply(this.qPitch)
      // Conjugate character-space turn into this bone's bind-pose frame (matches clips.ts postureClip).
      this.qLocal.copy(b.restInv).multiply(this.qChar).multiply(b.rest)
      b.bone.quaternion.multiply(this.qLocal)
      b.lastDeltaInv.copy(this.qLocal).invert()
    }
    this.applied = true
  }
}

/**
 * Inspects a model at bind pose (before animations play) and builds a GazeRig if standard head/neck bones exist.
 * Returns null for rigs without standard humanoid head/neck bones (e.g., quadrupeds or static props).
 */
export function createGazeRig(root: THREE.Object3D, seated = false): GazeRig | null {
  root.updateWorldMatrix(true, true)
  const byName = new Map<string, THREE.Object3D>()
  root.traverse((o) => {
    const normalized = o.name.replace(/^mixamorig:?/i, "")
    if (normalized && !byName.has(normalized)) byName.set(normalized, o)
  })
  const found: Array<{ bone: THREE.Object3D; yaw: number; pitch: number }> = []
  for (const spec of BONE_PARTS) {
    const bone = spec.names.map((n) => byName.get(n)).find((b): b is THREE.Object3D => !!b)
    if (!bone) continue
    found.push({ bone, yaw: seated ? spec.seatedYaw : spec.yaw, pitch: spec.pitch })
  }
  // Require at least head or neck so we never rotate only a torso.
  const hasHeadOrNeck = found.some((f) => f.pitch > 0)
  if (!hasHeadOrNeck) return null
  const totalYaw = found.reduce((sum, f) => sum + f.yaw, 0) || 1
  const totalPitch = found.reduce((sum, f) => sum + f.pitch, 0) || 1
  const bones: GazeBone[] = found.map((f) => {
    const rest = f.bone.getWorldQuaternion(new THREE.Quaternion())
    return {
      bone: f.bone,
      rest,
      restInv: rest.clone().invert(),
      yawShare: f.yaw / totalYaw,
      pitchShare: f.pitch / totalPitch,
      lastDeltaInv: new THREE.Quaternion(),
    }
  })
  return new GazeRig(bones)
}
