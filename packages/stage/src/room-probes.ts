import * as THREE from "three"
import { LightProbeGenerator } from "three/addons/lights/LightProbeGenerator.js"
import type { RoomSpec } from "./room-lighting"

// Only opted-in interiors pay for a capture. One probe stays in the light list even
// outside, so entering a room changes uniforms without changing the program.
export class RoomProbes {
  readonly light = new THREE.LightProbe()
  private readonly rooms = new Map<RoomSpec, { sh: THREE.SphericalHarmonics3; env?: THREE.WebGLRenderTarget }>()

  constructor(scene: THREE.Scene) {
    this.light.intensity = 0
    scene.add(this.light)
  }

  async bake(renderer: THREE.WebGLRenderer, scene: THREE.Scene, room: RoomSpec, signal: AbortSignal) {
    const [x, y, z, x1, y1, z1] = room.box
    const cube = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType })
    try {
      const camera = new THREE.CubeCamera(0.05, Math.max(100, Math.hypot(x1 - x, y1 - y, z1 - z)), cube)
      camera.position.set((x + x1) / 2, (y + y1) / 2, (z + z1) / 2)
      camera.update(renderer, scene)
      const probe = await LightProbeGenerator.fromCubeRenderTarget(renderer, cube)
      if (signal.aborted) return
      if (!room.probe?.reflections) {
        this.rooms.set(room, { sh: probe.sh })
        return
      }
      const pmrem = new THREE.PMREMGenerator(renderer)
      try {
        this.rooms.set(room, { sh: probe.sh, env: pmrem.fromCubemap(cube.texture) })
      } finally {
        pmrem.dispose()
      }
    } finally {
      cube.dispose()
    }
  }

  apply(room: RoomSpec | null, scale: number) {
    const baked = room && this.rooms.get(room)
    this.light.intensity = 0
    if (!baked || !room?.probe) return null
    this.light.sh.copy(baked.sh)
    this.light.intensity = room.probe.intensity * scale
    return baked.env?.texture ?? null
  }

  dispose() {
    for (const { env } of this.rooms.values()) env?.dispose()
    this.rooms.clear()
    this.light.removeFromParent()
  }
}
