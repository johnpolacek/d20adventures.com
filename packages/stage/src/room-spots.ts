import * as THREE from "three"
import type { AtmosphereSpec } from "./room-lighting"

type Spots = NonNullable<AtmosphereSpec["spots"]>

// Broad overlapping bands break up a flame's falloff without projecting a hard silhouette.
function cookie(soft: boolean) {
  const size = soft ? 64 : 1
  const pixels = new Uint8Array(size * size * 4).fill(255)
  if (soft) {
    for (let i = 0; i < size * size; i++) {
      const x = (i % size) / size
      const y = Math.floor(i / size) / size
      const wave = Math.sin(16 * x + 4 * Math.sin(6 * y)) * Math.cos(11 * y + 5 * x)
      pixels.fill(Math.round(221 + 34 * wave), i * 4, i * 4 + 3)
    }
  }
  const map = new THREE.DataTexture(pixels, size, size)
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

// Three keys programs by the counts of spots, shadow samplers and projected maps.
// Reserve each capability per slot, even when a room uses only a subset.
export class RoomSpots {
  private readonly lights: THREE.SpotLight[] = []
  private readonly levels: number[] = []
  private readonly caps = new Map<THREE.SpotLight, number>()
  private soft?: THREE.DataTexture
  private white?: THREE.DataTexture

  constructor(scene: THREE.Scene, endpoints: { spots?: Spots }[]) {
    const count = Math.max(0, ...endpoints.map((e) => e.spots?.length ?? 0))
    for (let i = 0; i < count; i++) {
      const light = new THREE.SpotLight(0xffffff, 0)
      light.castShadow = endpoints.some((e) => e.spots?.[i]?.castShadow)
      if (endpoints.some((e) => e.spots?.[i]?.map)) {
        this.soft ??= cookie(true)
        this.white ??= cookie(false)
        light.map = this.white
      }
      light.shadow.camera.near = 0.08
      light.shadow.bias = -0.00015
      light.shadow.normalBias = 0.012
      light.shadow.radius = 6
      this.caps.set(light, 512)
      this.lights.push(light)
      scene.add(light, light.target)
    }
  }

  apply(spots: Spots = [], scale: number, tierSize: number) {
    this.lights.forEach((light, i) => {
      const spec = spots[i]
      light.intensity = this.levels[i] = spec ? spec.intensity * scale : 0
      if (!spec) return
      light.position.set(...spec.at)
      light.target.position.set(...spec.target)
      light.color.set(spec.color)
      light.angle = THREE.MathUtils.degToRad(spec.angle)
      light.distance = spec.distance
      light.penumbra = spec.penumbra
      light.decay = spec.decay
      light.shadow.intensity = spec.castShadow ? spec.shadowIntensity : 0
      if (light.map) light.map = (spec.map ? this.soft : this.white)!
      this.caps.set(light, spec.shadowSize)
      this.resize(light, tierSize, spec.shadowSize)
    })
  }

  /** Each spot at a share of the strength it was set to. */
  waver(share: (light: THREE.SpotLight, i: number) => number) {
    this.lights.forEach((light, i) => { light.intensity = this.levels[i] * share(light, i) })
  }

  sizeFor(light: THREE.Light, tierSize: number) {
    return light instanceof THREE.SpotLight ? Math.min(tierSize, this.caps.get(light) ?? tierSize) : tierSize
  }

  private resize(light: THREE.SpotLight, tierSize: number, cap: number) {
    const size = Math.min(tierSize, cap)
    if (light.shadow.mapSize.x === size) return
    light.shadow.mapSize.setScalar(size)
    light.shadow.map?.dispose()
    light.shadow.map = null
  }

  dispose() {
    this.soft?.dispose()
    this.white?.dispose()
    for (const light of this.lights) {
      light.removeFromParent()
      light.target.removeFromParent()
      light.dispose()
    }
  }
}
