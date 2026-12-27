import * as THREE from "three"
import { DIE_LENS, DIE_LIGHTS, DIE_TILTED, type DieTone, dieGeometry, dieTexture, idleDie, restOn, throwDie, type Tumble, tumbleDie } from "./die"
import { BOARD_CANVAS, BOARD_SIZE, type Rect, type VRBoardRoll } from "./vr-board"
import { outsideTable } from "./vr-tabletop"

// The d20s of the roll on the panel. They are real dice, standing out from it. They carry their own light, painted on
// each face as it turns, since the scene's would leave them dark in a cellar and gold at sunset.

const MOST = 2
// How far a die reaches in its square on the page's card, which the lens there sets.
const REACH = 1 / (DIE_LENS.distance * Math.tan(THREE.MathUtils.degToRad(DIE_LENS.fov / 2)))
const light = ({ color, intensity }: { color: number; intensity: number }) => new THREE.Color(color).multiplyScalar(intensity / Math.PI)
const SKY = light(DIE_LIGHTS.sky)
const GROUND = light({ color: DIE_LIGHTS.sky.ground, intensity: DIE_LIGHTS.sky.intensity })
const LAMPS = [DIE_LIGHTS.sun, DIE_LIGHTS.fill].map((l) => ({ color: light(l), from: new THREE.Vector3(...l.from).normalize() }))
const n = new THREE.Vector3()
const c = new THREE.Color()
const lamp = new THREE.Color()

class Die {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  /** How far its colour is taken out, for the die set aside. */
  readonly grey = { value: 0 }
  private readonly shades: THREE.BufferAttribute
  private tumble: Tumble | null = null
  private began = 0
  private lies = 0
  constructor() {
    const geo = dieGeometry(true)
    this.shades = new THREE.BufferAttribute(new Float32Array(geo.getAttribute("position").count * 3), 3)
    geo.setAttribute("color", this.shades)
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }))
    this.mesh.material.onBeforeCompile = (shader) => {
      outsideTable(shader)
      shader.uniforms.grey = this.grey
      shader.fragmentShader = `uniform float grey;\n${shader.fragmentShader}`.replace(
        "#include <opaque_fragment>",
        "outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722))), grey);\n#include <opaque_fragment>"
      )
    }
    this.mesh.renderOrder = 91001
    this.mesh.quaternion.copy(DIE_TILTED)
  }
  /** Turns the die for this moment and returns its height. `face` is the one rolled, or 0 for a die still to roll. */
  turn(face: number, roll: VRBoardRoll, thrown: boolean, now: number) {
    const q = this.mesh.quaternion
    if (!face) {
      this.lies = 0
      this.tumble = null
      return idleDie(q, now / 1000)
    }
    if (thrown || (this.lies !== face && roll.phase === "rolling")) {
      this.tumble = throwDie(q, restOn(this.mesh.geometry, face - 1))
      this.began = roll.since
    }
    this.lies = face
    const t = roll.phase === "rolling" ? Math.min(1, Math.max(0, now - this.began) / (roll.seconds * 1000)) : 1
    if (this.tumble && t < 1) return tumbleDie(q, this.tumble, t)
    q.copy(restOn(this.mesh.geometry, face - 1))
    return 0
  }
  shade(bright: number, gold: boolean) {
    // Each corner of a face is lit alike. Those of a bevel take the light of the faces beside it, so an edge shades round.
    const normals = this.mesh.geometry.getAttribute("normal")
    for (let i = 0; i < normals.count; i++) {
      n.fromBufferAttribute(normals, i).applyQuaternion(this.mesh.quaternion)
      c.lerpColors(GROUND, SKY, n.y * 0.5 + 0.5)
      for (const l of LAMPS) c.add(lamp.copy(l.color).multiplyScalar(Math.max(0, n.dot(l.from))))
      // The gold glows a little of itself.
      if (gold) c.addScalar(0.22)
      c.multiplyScalar(bright)
      this.shades.setXYZ(i, c.r, c.g, c.b)
    }
    this.shades.needsUpdate = true
  }
}

export class VRDice {
  readonly root = new THREE.Group()
  private readonly dice = Array.from({ length: MOST }, () => new Die())
  private readonly maps = new Map<DieTone, THREE.Texture>()
  private thrown = ""

  constructor() {
    for (const { mesh } of this.dice) this.root.add(mesh)
    this.root.visible = false
  }

  update(roll: VRBoardRoll | undefined, places: Rect[] | undefined, alpha: number, lit: boolean, now: number) {
    this.root.visible = Boolean(roll && places) && alpha > 0.01
    if (!roll || !places) {
      this.thrown = ""
      return
    }
    const made = roll.phase !== "waiting"
    const thrown = made && roll.key !== this.thrown
    this.thrown = made ? roll.key : ""
    this.dice.forEach((die, i) => {
      const at = places[i]
      const { mesh } = die
      mesh.visible = Boolean(at)
      if (!at) return
      const m = BOARD_SIZE.width / BOARD_CANVAS.width
      const landed = made && roll.phase !== "rolling"
      const dropped = landed && places.length > 1 && i !== roll.kept
      const gold = landed && roll.golden && !dropped
      const lift = die.turn(made ? (roll.dice[i] ?? 0) : 0, roll, thrown, now)
      // It lands a little large and settles, as on the page.
      const since = (now - roll.since) / 340
      const pop = roll.phase === "landed" && !dropped && since < 1 ? 1 + 0.16 * (1 - since) ** 3 : 1
      const size = (at.w / 2) * m * REACH * pop * (lit && !made ? 1.06 : 1)
      mesh.scale.setScalar(size)
      mesh.position.set((at.x + at.w / 2) * m - BOARD_SIZE.width / 2, BOARD_SIZE.height / 2 - (at.y + at.h / 2) * m + lift * size, size)
      const tone: DieTone = gold ? "gold" : landed && roll.charred && !dropped ? "char" : "base"
      let map = this.maps.get(tone)
      if (!map) this.maps.set(tone, (map = dieTexture(tone)))
      if (mesh.material.map !== map) {
        mesh.material.needsUpdate = !mesh.material.map
        mesh.material.map = map
      }
      die.grey.value = dropped ? 1 : 0
      mesh.material.opacity = alpha * (dropped ? 0.35 : 1)
      die.shade(lit && !made ? 1.2 : 1, Boolean(gold))
    })
  }

  dispose() {
    this.root.removeFromParent()
    for (const { mesh } of this.dice) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    for (const map of this.maps.values()) map.dispose()
  }
}
