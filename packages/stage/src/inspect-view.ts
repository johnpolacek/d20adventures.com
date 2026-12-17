import * as THREE from "three"
import type { ResolvedShot } from "./spec/resolve"

export interface InspectVisibility {
  visible: number
  clear: number
  spread: number
  avgDistance: number
}

// Rough NDC footprint of the centered bottom prompt card on desktop/landscape screens.
function isClearOfPromptCard(ndcX: number, ndcY: number): boolean {
  return !(Math.abs(ndcX) < 0.38 && ndcY < -0.12)
}

/** Measures how many world points sit inside a camera's view, how many clear the prompt card, and how well spread they are. */
export function measureInspectVisibility(camera: THREE.PerspectiveCamera, points: readonly THREE.Vector3[]): InspectVisibility {
  let visible = 0
  let clear = 0
  let distSum = 0
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity

  const v = new THREE.Vector3()
  for (const p of points) {
    v.copy(p).project(camera)
    if (v.z >= 1 || Math.abs(v.x) >= 0.96 || Math.abs(v.y) >= 0.92) continue
    visible++
    if (isClearOfPromptCard(v.x, v.y)) clear++
    distSum += p.distanceTo(camera.position)
    if (v.x < minX) minX = v.x
    if (v.x > maxX) maxX = v.x
    if (v.y < minY) minY = v.y
    if (v.y > maxY) maxY = v.y
  }

  const spread = visible > 1 ? Math.hypot(maxX - minX, maxY - minY) : 0
  return {
    visible,
    clear,
    spread,
    avgDistance: visible > 0 ? distSum / visible : Infinity,
  }
}

function scoreVisibility(m: InspectVisibility): number {
  if (m.visible === 0) return -Infinity
  return m.clear * 100 + m.visible * 25 + Math.min(m.spread, 1.4) * 55 - Math.min(m.avgDistance, 100) * 0.4
}

/**
 * Chooses the best named shot in `shots` to reveal `points` when the current camera leaves them out of view
 * (for example, during a close-up hero turn shot facing away from the room's hotspots).
 * Returns `null` when the current view already frames them well or no named shot sees any point.
 */
export function pickInspectShot(
  shots: Record<string, ResolvedShot>,
  points: readonly THREE.Vector3[],
  currentCamera: THREE.PerspectiveCamera,
  lens: (fov: number) => number,
  options: { preferSwitch?: boolean } = {}
): string | null {
  if (!points.length) return null

  const current = measureInspectVisibility(currentCamera, points)
  const scratch = new THREE.PerspectiveCamera(currentCamera.fov, currentCamera.aspect || 16 / 10, currentCamera.near, currentCamera.far)

  let bestId: string | null = null
  let bestMetrics: InspectVisibility | null = null
  let bestScore = -Infinity

  for (const [id, s] of Object.entries(shots)) {
    scratch.fov = lens(s.fov)
    scratch.position.set(s.position[0], s.position[1], s.position[2])
    scratch.lookAt(s.target[0], s.target[1], s.target[2])
    scratch.updateMatrixWorld()
    scratch.updateProjectionMatrix()

    const metrics = measureInspectVisibility(scratch, points)
    const score = scoreVisibility(metrics)
    if (score > bestScore) {
      bestScore = score
      bestId = id
      bestMetrics = metrics
    }
  }

  if (!bestId || !bestMetrics || bestMetrics.visible === 0) return null
  if (current.clear === 0) return bestId
  if (options.preferSwitch && bestMetrics.clear > current.clear) return bestId
  if (bestMetrics.clear >= current.clear + 2) return bestId
  return null
}
