import * as THREE from "three"
import type { Shot } from "./effects"
import { weaponOutline } from "./figures/weapon-model"

// What flies through the air: arrows, bolts, sling stones and thrown weapons, all pointing along +Z.
export type Missile = "arrow" | Shot
const MISSILES = Object.keys({
  arrow: 1, stone: 1, knife: 1, handaxe: 1, "light-hammer": 1, javelin: 1, spear: 1, trident: 1, dart: 1, bolt: 1, needle: 1,
} satisfies Record<Missile, 1>) as Missile[]

const finish = (color: string, roughness = 1, metalness = 0, side: THREE.Side = THREE.FrontSide) => new THREE.MeshStandardMaterial({ color, roughness, metalness, side })

function build(kind: Missile) {
  const body = new THREE.Group()
  if (kind === "arrow") {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.8, 6), finish("#6b4a2b", 0.8))
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.09, 6), finish("#9aa0a6", 0.4, 0.6))
    const fletch = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.14), finish("#d8d2c4", 1, 0, THREE.DoubleSide))
    shaft.rotation.x = head.rotation.x = Math.PI / 2
    head.position.z = 0.44
    fletch.position.z = -0.34
    fletch.rotation.y = Math.PI / 2
    body.add(shaft, head, fletch)
  } else if (kind === "stone") {
    // A grey stone the size of a walnut, too quick to see but for a faint streak.
    body.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.03, 1), finish("#8a8478", 0.9)))
  } else if (kind === "bolt" || kind === "needle") {
    // A crossbow's short thick bolt, or a blowgun's needle on its tuft.
    const [long, thick] = kind === "bolt" ? [0.42, 0.011] : [0.13, 0.004]
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(thick, thick, long, 6), finish("#7a5a38", 0.8))
    const head = new THREE.Mesh(new THREE.ConeGeometry(thick * 2.4, thick * 8, 4), finish("#9aa0a6", 0.4, 0.6))
    const tail = new THREE.Mesh(new THREE.ConeGeometry(thick * 3, thick * 9, 5), finish("#d8d2c4", 0.95))
    shaft.rotation.x = head.rotation.x = tail.rotation.x = Math.PI / 2
    head.position.z = long / 2 + thick * 3
    tail.position.z = -long / 2
    body.add(shaft, head, tail)
  } else if (kind === "knife") {
    // A knife turning end over end as it flies: a short bright blade on a dark grip, spun about its width.
    const spin = new THREE.Group()
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.005, 0.17), finish("#c9ccd1", 0.25, 0.9))
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.1, 6), finish("#2b2019", 0.8))
    blade.position.z = 0.06
    grip.rotation.x = Math.PI / 2
    grip.position.z = -0.07
    spin.add(blade, grip)
    spin.name = "spin"
    body.add(spin)
  } else {
    const projectile = weaponOutline(kind)
    projectile.rotation.x = Math.PI / 2
    if (kind === "handaxe" || kind === "light-hammer") projectile.name = "spin"
    body.add(projectile)
  }
  return body
}

/**
 * One of each missile, kept for as long as its scene. They sit in the scene at no size while it loads, so their shaders
 * are made with the rest. Built afresh for each shot, every arrow made its shaders again as it flew, and the picture
 * could stop for up to a second.
 */
export class Missiles {
  readonly group = new THREE.Group()
  private readonly made = new Map<Missile, THREE.Group>()

  constructor() {
    this.group.name = "missiles"
    this.group.scale.setScalar(0)
    for (const kind of MISSILES) {
      const body = build(kind)
      this.made.set(kind, body)
      this.group.add(body)
    }
  }

  /** One to fly. Its shapes and finishes are shared, so whoever takes it frees neither. */
  take(kind: Missile) {
    return this.made.get(kind)!.clone()
  }

  dispose() {
    this.group.removeFromParent()
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      o.material.dispose()
    })
  }
}
