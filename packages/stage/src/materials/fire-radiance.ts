import * as THREE from "three"
import type { Anchor } from "../builders/types"

type Source = readonly [number, number, number]
// A lamp hung over the ground, and how strongly the ground under it glows.
export interface LampPool { at: Source; gain: number }
const size = 256
const radius = 3.4

// The builder knows where the flame is, even on a rotated or joined set.
// Some older lamps are only marked by their authored ember source.
export function bakeFireRadiance(anchors: readonly Anchor[], embers: readonly Source[] = [], lamps: readonly LampPool[] = []) {
  const pools: { x: number; y: number; z: number; gain: number }[] = anchors
    .filter(a => a.tag === "fire" || a.tag === "hearth-embers")
    .map(({ x, y, z }) => ({ x, y, z, gain: 1 }))
  for (const [x, y, z] of embers) {
    if (!pools.some(p => Math.hypot(p.x - x, p.y - y, p.z - z) < .75)) pools.push({ x, y, z, gain: 1 })
  }
  for (const { at: [x, y, z], gain } of lamps) if (gain > 0) pools.push({ x, y, z, gain })
  if (!pools.length) return null

  const bounds = new THREE.Box3()
  for (const p of pools) bounds.expandByPoint(new THREE.Vector3(p.x, p.y, p.z))
  const { min, max } = bounds
  const span = Math.max(max.x - min.x, max.z - min.z) + 2 * radius
  const step = span / (size - 2)
  const x0 = min.x - radius - step, z0 = min.z - radius - step
  // Four horizontal slices. Bake the vertical falloff too, so a torch on
  // an upper landing doesn't light the floor below it.
  const dy = Math.max(1.25, (max.y - min.y + 2) / 3)
  const y0 = min.y - 1
  const pixels = new Uint8Array(size * size * 4)
  for (const p of pools) {
    const cx = (p.x - x0) / step - .5, cz = (p.z - z0) / step - .5
    const r = radius / step
    for (let z = Math.ceil(cz - r); z <= cz + r; z++) {
      for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
        const d2 = ((x - cx) ** 2 + (z - cz) ** 2) / (r * r)
        if (d2 >= 1) continue
        for (let band = 0; band < 4; band++) {
          const h = (y0 + dy * band - p.y) / 2.6
          const energy = Math.max(0, 1 - d2 - h * h) ** 2
          const i = 4 * (z * size + x) + band
          pixels[i] = Math.min(255, pixels[i] + Math.round(energy * 220 * p.gain))
        }
      }
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat, THREE.UnsignedByteType)
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return {
    tFireBounce: { value: texture },
    uFireOrigin: { value: new THREE.Vector3(x0, y0, z0) },
    uFireScale: { value: new THREE.Vector2(1 / (step * size), 1 / dy) },
  }
}

// Materials (M) compares the bounce with the original lamp lighting.
// Feed indirect diffuse before material AO and fog, never the emissive term.
export const FIRE_BOUNCE = /* glsl */ `
#include <lights_fragment_end>
#ifdef USE_FOG
if (!uBeforeMaterials) {
 vec3 local = cameraPosition + vFogView * mat3(viewMatrix) - uFireOrigin;
 vec2 uvFire = local.xz * uFireScale.x;
 vec4 bands = texture2D(tFireBounce, uvFire);
 vec4 weight = max(vec4(0.0), 1.0 - abs(local.y * uFireScale.y - vec4(0., 1., 2., 3.)));
 float pool = dot(bands, weight);
 if (pool > 0.0) {
  float phase = dot(local.xz, vec2(1.7, .81));
  float flicker = 1.0 + .07 * sin(6.7 * uFogTime + phase) + .04 * cos(11.3 * uFogTime - phase);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.48, .155, .042) * pool * flicker;
 }
}
#endif`
