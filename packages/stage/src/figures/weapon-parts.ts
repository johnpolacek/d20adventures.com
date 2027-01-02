// The parts of a weapon that move by themselves: a flail's chain, a whip's lash, a crossbow's string and bolt. The rest of
// each is baked (weapon-model.ts).
import * as THREE from "three"
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js"
import type { WeaponId } from "./armory"

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const smooth = THREE.MathUtils.smoothstep

// Where a move is. `land` is 0 for a weapon held ready.
export function strokeOf({ time, land, duration }: { time: number; land: number; duration: number }) {
  const phase = land > 0 ? time / land : 0
  const hit = smooth(phase, 0.57, 1)
  return {
    wind: smooth(phase, 0, 0.57) * (1 - hit),
    follow: smooth(time, land, land + 0.16),
    through: land > 0 ? hit * (1 - smooth(time, land + 0.11, duration)) : 0,
  }
}
type Stroke = ReturnType<typeof strokeOf>

const LASH = { length: 2.3, rings: 34, sides: 5 }
// A braided thong from the end of the handle, laid along a line of points in the world each frame.
export function lash() {
  const { rings, sides } = LASH
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(rings * sides * 3), 3))
  geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(rings * sides * 3), 3))
  const index: number[] = []
  for (let i = 0; i < rings - 1; i++)
    for (let k = 0; k < sides; k++) {
      const [a, b] = [i * sides + k, i * sides + ((k + 1) % sides)]
      index.push(a, b, a + sides, b, b + sides, a + sides)
    }
  geometry.setIndex(index)
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x2b1a10, roughness: 0.72 }))
  mesh.name = "whip:lash"
  // It reaches far past the hand that carries it.
  mesh.frustumCulled = false
  mesh.position.y = 0.135
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

function layLash(mesh: THREE.Mesh, { wind, follow, through }: Stroke, forward: THREE.Quaternion, ground: number) {
  mesh.updateWorldMatrix(true, false)
  const tip = mesh.getWorldPosition(v(0, 0, 0))
  const drop = Math.max(0.05, tip.y - ground - 0.012)
  const turn = (p: THREE.Vector3) => p.applyQuaternion(forward)
  const points = Array.from({ length: LASH.rings }, (_, i) => {
    const s = (i / (LASH.rings - 1)) * LASH.length
    // Hung to the floor, the rest of it lying in a loose coil.
    const lying = Math.max(0, s - drop)
    const a = lying * 4.6
    const r = 0.27 - lying * 0.12 + 0.02 * Math.sin(lying * 11)
    const hung = turn(v(-r * (1 - Math.cos(a)), 0, r * Math.sin(a))).add(v(tip.x, Math.max(ground + 0.012, tip.y - s), tip.z))
    // Thrown back over the shoulder, then out straight with the last of its curl running off the end.
    const back = turn(v(-0.12 * s, 0.34 * s - 0.27 * s * s, -0.72 * s + 0.12 * s * s)).add(tip)
    const curl = (1 - through) * 0.34 * Math.sin((s / LASH.length) * Math.PI)
    const out = turn(v(0.02 * s, curl - 0.02 * s * s, s * (0.35 + 0.63 * through))).add(tip)
    const p = hung.lerp(back, wind).lerp(out, Math.min(1, through * 1.6) * (1 - 0.35 * follow * (1 - through)))
    p.y = Math.max(ground + 0.012, p.y)
    return mesh.worldToLocal(p)
  })
  const position = mesh.geometry.getAttribute("position") as THREE.BufferAttribute
  const normal = mesh.geometry.getAttribute("normal") as THREE.BufferAttribute
  const side = v(0, 0, 0), up = v(0, 0, 0), n = v(0, 0, 0), run = v(0, 0, 0)
  let last = v(1, 0.013, 0.021)
  for (const [i, p] of points.entries()) {
    run.subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize()
    side.copy(last).addScaledVector(run, -last.dot(run)).normalize()
    last = side.clone()
    up.crossVectors(run, side)
    const thick = 0.0095 * (1 - 0.78 * (i / (points.length - 1)))
    for (let k = 0; k < LASH.sides; k++) {
      const a = (k / LASH.sides) * Math.PI * 2
      n.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a))
      const at = i * LASH.sides + k
      normal.setXYZ(at, n.x, n.y, n.z)
      position.setXYZ(at, p.x + n.x * thick, p.y + n.y * thick, p.z + n.z * thick)
    }
  }
  position.needsUpdate = normal.needsUpdate = true
}

// A crossbow's string, drawn to the nut with a bolt before it, or loosed. In the model's own space the bolt flies along
// +y with the groove on +z (props/<id>/parts.json). Both halves of the string are one mesh and so are both vanes, since a
// hall with six guards holds six of these at once.
export const CROSSBOWS = {
  "hand-crossbow": { half: 0.127, tips: 0.039, nut: -0.032, groove: 0.0195, front: 0.125, bolt: 0.0032 },
  "light-crossbow": { half: 0.296, tips: 0.261, nut: 0.107, groove: 0.0262, front: 0.38, bolt: 0.0042 },
  "heavy-crossbow": { half: 0.376, tips: 0.311, nut: 0.117, groove: 0.0335, front: 0.46, bolt: 0.005 },
} as const
export const isCrossbow = (id: WeaponId): id is keyof typeof CROSSBOWS => Object.hasOwn(CROSSBOWS, id)
export function crossbowString(id: keyof typeof CROSSBOWS) {
  const { half, tips, nut, groove, front, bolt } = CROSSBOWS[id]
  const group = new THREE.Group()
  group.name = "crossbow:string"
  const cord = new THREE.MeshStandardMaterial({ color: 0xd9ccb0, roughness: 0.9 })
  const strung = (middle: THREE.Vector3, name: string) => {
    const part = new THREE.Group()
    part.name = name
    const halves = [-half, half].map((x) => {
      const end = v(x, tips, 0)
      const run = middle.clone().sub(end)
      const at = end.clone().addScaledVector(run, 0.5)
      const turn = new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), run.clone().normalize())
      return new THREE.CylinderGeometry(bolt * 0.42, bolt * 0.42, run.length(), 6).applyQuaternion(turn).translate(at.x, at.y, at.z)
    })
    part.add(new THREE.Mesh(mergeGeometries(halves), cord))
    return part
  }
  const drawn = strung(v(0, nut, groove), "drawn")
  const long = front - nut
  const wood = new THREE.MeshStandardMaterial({ color: 0x9a7446, roughness: 0.65 })
  drawn.add(new THREE.Mesh(new THREE.CylinderGeometry(bolt, bolt, long, 8).translate(0, nut + long / 2, groove + bolt * 0.4), wood))
  drawn.add(new THREE.Mesh(new THREE.ConeGeometry(bolt * 2.1, bolt * 9, 4).translate(0, front + bolt * 4, groove + bolt * 0.4), new THREE.MeshStandardMaterial({ color: 0xada9a3, metalness: 0.78, roughness: 0.32 })))
  const vane = new THREE.MeshStandardMaterial({ color: 0xcfc3a8, roughness: 0.95, side: THREE.DoubleSide })
  const vanes = [-0.62, 0.62].map((a) => new THREE.PlaneGeometry(bolt * 4.4, bolt * 13).translate(bolt * 2.6, 0, 0).rotateY(-Math.PI / 2 + a).translate(0, nut + bolt * 11, groove + bolt * 0.4))
  drawn.add(new THREE.Mesh(mergeGeometries(vanes), vane))
  const loosed = strung(v(0, tips, groove), "loosed")
  loosed.visible = false
  group.add(drawn, loosed)
  return group
}

// Moves them for this frame, whoever's animation has the arm. `forward` is the way the figure faces and `ground` the
// height it stands at.
export function moveParts(socket: THREE.Object3D, frame: { time: number; land: number; duration: number }, forward: THREE.Quaternion, ground: number) {
  const chain = socket.getObjectByName("flail:chain")
  const thong = socket.getObjectByName("whip:lash")
  const string = socket.getObjectByName("crossbow:string")
  if (!chain && !thong && !string) return
  const stroke = strokeOf(frame)
  if (chain) {
    const { wind, through, follow } = stroke
    const trail = v(-0.18, -1, 0.06).lerp(v(-0.38, 0.22, -1), wind).lerp(v(0.12, 0.48 - follow * 1.4, 1), through).normalize().applyQuaternion(forward)
    const held = chain.parent!.getWorldQuaternion(new THREE.Quaternion()).invert()
    chain.quaternion.copy(held).multiply(new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), trail))
  }
  if (thong) layLash(thong as THREE.Mesh, stroke, forward, ground)
  if (string) {
    const spanned = !frame.land || frame.time < frame.land
    for (const part of string.children) part.visible = (part.name === "drawn") === spanned
  }
}
