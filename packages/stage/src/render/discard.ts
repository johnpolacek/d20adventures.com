import type * as THREE from "three"
import { releaseTranscoder } from "../figures/gltf"

/** Frees a renderer for good, its canvas and its graphics context with it. */
export function discardRenderer(renderer: THREE.WebGLRenderer) {
  releaseTranscoder(renderer)
  const canvas = renderer.domElement
  renderer.dispose()
  renderer.forceContextLoss()
  canvas.width = 0
  canvas.height = 0
  canvas.remove()
}
