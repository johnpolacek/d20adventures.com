import * as THREE from "three"
import type { Element } from "./effects"
import { createShockSprite, paletteOf, type ShockSpriteHandle } from "./spell-vfx"

type Charge = {
  element: Element
  orb: ShockSpriteHandle
  time: number
  released: number | null
}

// The held light survives paragraph cuts. Its release is a one-shot like the spell it accompanies.
// Keep a spent cue until the reader moves on, so a new sentence cannot recharge the staff.
export class StaffLights {
  private readonly charges = new Map<string, Charge>()
  private readonly borrowed: THREE.PointLight[] = []
  active = false

  constructor(private readonly group: THREE.Group) {}

  sync(wanted: ReadonlyMap<string, Element>) {
    for (const [id, charge] of this.charges) {
      if (wanted.get(id) !== charge.element) this.remove(id, charge)
    }
    for (const [id, element] of wanted) {
      if (this.charges.has(id)) continue
      const orb = createShockSprite(paletteOf(element), 1, { seed: 12 })
      orb.mesh.visible = false
      orb.mesh.name = "staff-light:" + id
      this.group.add(orb.mesh)
      this.charges.set(id, { element, orb, time: 0, released: null })
    }
  }

  private remove(id: string, charge: Charge) {
    charge.orb.mesh.removeFromParent()
    charge.orb.dispose()
    this.charges.delete(id)
    this.returnLights()
    if (!this.charges.size) this.active = false
  }

  clearReleased() {
    for (const [id, charge] of this.charges) if (charge.released !== null) this.remove(id, charge)
  }

  release(id: string, element?: Element) {
    const charge = this.charges.get(id)
    if (!charge || charge.element !== element || charge.released !== null) return
    charge.released = 0
    // Freeze the origin at release. The remaining glow keeps following the staff.
    if (charge.orb.mesh.visible) return charge.orb.mesh.position.clone()
  }

  // Give story lights (torches, spells) first choice of the fixed shader slots each frame.
  returnLights() {
    for (const light of this.borrowed) light.intensity = 0
    this.borrowed.length = 0
  }

  update(dt: number, motion: boolean, focus: (id: string) => THREE.Object3D | undefined, lights: readonly THREE.PointLight[]) {
    this.active = false
    for (const [id, c] of this.charges) {
      const mesh = c.orb.mesh
      mesh.visible = false
      if (motion) c.time += dt
      let power = motion ? 1 + 0.09 * Math.sin(c.time * 2.4) : 1
      let flare = 0
      if (c.released !== null) {
        c.released += dt
        if (!motion || c.released >= 0.95) continue
        flare = Math.exp(-6 * c.released)
        power = (1 + 2 * flare) * (1 - THREE.MathUtils.smoothstep(c.released, 0.1, 0.95))
      }
      const eye = focus(id)
      if (!eye) continue
      eye.getWorldPosition(mesh.position)
      mesh.visible = this.active = true
      c.orb.update({ time: motion ? c.time : 0, progress: 0, intensity: 1.25 * power, scale: 0.52 + 0.38 * flare })
      const light = lights.find(l => l.intensity === 0)
      if (!light) continue
      this.borrowed.push(light)
      light.position.copy(mesh.position)
      light.color.set(paletteOf(c.element).light)
      light.distance = 3.6
      light.decay = 1.6
      light.intensity = 1.35 * power
    }
  }
}
