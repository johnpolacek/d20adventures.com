import * as THREE from "three"

// How long one turn of sending may hold the page, in milliseconds. One big texture can take longer by itself.
const TURN_MS = 6

const sendable = (t: unknown): t is THREE.Texture => {
  const x = t as THREE.Texture & { isVideoTexture?: boolean; isExternalTexture?: boolean }
  if (!x?.isTexture || x.isRenderTargetTexture || x.isVideoTexture || x.isExternalTexture || x.version === 0) return false
  const image = x.image as { complete?: boolean } | null | undefined
  return !!image && image.complete !== false
}

/** Every texture the shown surfaces of a scene wear, their own maps and those their compiled shaders ask for. */
export function texturesOf(scene: THREE.Object3D, renderer: Pick<THREE.WebGLRenderer, "properties">): Set<THREE.Texture> {
  const found = new Set<THREE.Texture>()
  const seen = new Set<THREE.Material>()
  scene.traverseVisible((o) => {
    for (const m of [(o as THREE.Mesh).material ?? []].flat()) {
      if (seen.has(m)) continue
      seen.add(m)
      const { uniforms } = renderer.properties.get(m) as { uniforms?: Record<string, THREE.IUniform | undefined> }
      for (const value of [...Object.values(m), ...Object.values(uniforms ?? {}).map((u) => u?.value)])
        for (const t of Array.isArray(value) ? value : [value]) if (sendable(t)) found.add(t)
    }
  })
  return found
}

// A turn given back to the page. A timer would do, but a hidden window slows those to one a second.
const rest = () =>
  new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      resolve()
    }
    port2.postMessage(0)
  })

/** Sends textures to the GPU a few at a time, so the page can draw in between. */
export async function sendTextures(renderer: Pick<THREE.WebGLRenderer, "initTexture">, textures: Iterable<THREE.Texture>, signal: AbortSignal) {
  let until = performance.now() + TURN_MS
  for (const t of textures) {
    if (performance.now() > until) {
      await rest()
      until = performance.now() + TURN_MS
    }
    if (signal.aborted) return
    renderer.initTexture(t)
  }
}
