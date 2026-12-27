import * as THREE from "three"
import type { SharedUniforms } from "./materials/atmosphere"
import { fire } from "./materials/surfaces"

/** Where something a figure carries burns, such as the cup of a torch: a point in one bone's own frame, in the model's metres. */
export interface FlameSpec {
  bone: string
  at: [number, number, number]
  // How tall the flame stands, in metres.
  height?: number
}
export type Burning = { id: string; root: THREE.Object3D; flame: FlameSpec; out: boolean }

type Held = { spec: FlameSpec; cards: THREE.Group; phase: number; lit: number }

// Fire that goes where a hand takes it. It burns straight up however the torch is held, and dies when its bearer falls.
export class HeldFlames {
  readonly group = new THREE.Group()
  private readonly held = new Map<string, Held>()
  private readonly card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
  private readonly body: THREE.Material
  private readonly glow: THREE.Material
  private readonly borrowed: THREE.PointLight[] = []
  private time = 0

  constructor(shared: SharedUniforms) {
    this.group.name = "held-flames"
    this.body = fire({ shared }, "held-flame", "#ff7a26", 1.15)
    this.glow = fire({ shared }, "held-flame-glow", "#ff8a3c", 0.3, "halo")
  }

  /** Gives the lights back at the start of a frame, so the story has first choice of them. */
  returnLights() {
    for (const light of this.borrowed) light.intensity = 0
    this.borrowed.length = 0
  }

  update(dt: number, motion: boolean, burning: Iterable<Burning>, lights: readonly THREE.PointLight[]) {
    if (motion) this.time += dt
    const seen = new Set<string>()
    for (const { id, root, flame, out } of burning) {
      const bone = root.getObjectByName(flame.bone)
      if (!bone) continue
      seen.add(id)
      let h = this.held.get(id)
      if (h?.spec !== flame) {
        if (h) h.cards.removeFromParent()
        h = { spec: flame, cards: this.cards(), phase: this.held.size * 2.4, lit: out ? 0 : 1 }
        this.held.set(id, h)
      }
      h.lit = motion ? THREE.MathUtils.clamp(h.lit + (out ? -dt / 0.7 : dt / 0.4), 0, 1) : out ? 0 : 1
      h.cards.visible = h.lit > 0
      if (!h.lit) continue
      const tall = (flame.height ?? 0.34) * (0.3 + 0.7 * h.lit)
      h.cards.scale.set(tall * 0.62, tall, tall * 0.62)
      bone.updateWorldMatrix(true, false)
      bone.localToWorld(h.cards.position.set(...flame.at))
      const light = lights.find((l) => l.intensity === 0)
      if (!light) continue
      this.borrowed.push(light)
      const t = this.time + h.phase
      // From over the tip, so it lights the room and does not bleach the face and shoulder beside it.
      light.position.copy(h.cards.position)
      light.position.y += tall * 1.25
      light.color.set("#ffa850")
      light.distance = 7
      light.decay = 1.7
      light.intensity = 3.6 * h.lit * (0.9 + 0.1 * Math.sin(t * 11) * Math.sin(t * 6.3 + 1))
    }
    for (const [id, h] of this.held)
      if (!seen.has(id)) {
        h.cards.removeFromParent()
        this.held.delete(id)
      }
  }

  private cards() {
    const g = new THREE.Group()
    for (let i = 0; i < 6; i++) {
      const glow = i > 2
      const m = new THREE.Mesh(this.card, glow ? this.glow : this.body)
      m.rotation.y = 0.4 + (i * Math.PI) / 3
      // The glow stands wider and taller than the fire, about its middle.
      if (glow) m.scale.set(4.2, 2.6, 1)
      if (glow) m.position.y = -0.85
      g.add(m)
    }
    this.group.add(g)
    return g
  }

  dispose() {
    this.group.removeFromParent()
    this.group.clear()
    this.held.clear()
    this.card.dispose()
    this.body.dispose()
    this.glow.dispose()
  }
}
