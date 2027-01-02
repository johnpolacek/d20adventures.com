// A sword, a bow, a sling and a dagger put in a rigged figure's hand while it plays a move that uses them (clips.ts IN_HAND).
//
// A generated figure wears its weapons as part of its one mesh: Thalbern's bow is slung on his back and his blades
// are in their sheaths, and none of them can be drawn. So what a move needs is built here and stood in the hand: seated
// on the palm the figure was modelled with (relaxHands), held by the hand's bone, and shown only while the move plays.
// The hand is not closed about it: these hands were modelled open.
//
// A hand modelled round a rod (rig.py, "holds": { "what": "bow", "rod": true } in the brief) holds its weapon as
// Wollandora holds her staff: the weapon goes through the way left in the hand, along the rod's own line and as thick
// as it was, and stays there, shown at all times. To aim it the hand is turned, not the weapon.

import * as THREE from "three"
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js"
import { served } from "../served"
import { RestingGroup } from "../three-kit"
import { rigFor } from "./ik"
import { relaxHands } from "./clips"
import { gltfLoader } from "./gltf"
import { wayThrough } from "./props"
import { woodMaps } from "./staff-wood"

const HERO_SWORD_PATH = "/asset-library/props/arming-sword/lod0.glb"
let heroSwordPromise: Promise<THREE.Object3D | null> | null = null

function loadHeroSword(): Promise<THREE.Object3D | null> {
  if (typeof window === "undefined") return Promise.resolve(null)
  if (!heroSwordPromise) {
    heroSwordPromise = gltfLoader()
      .then((loader) => loader.loadAsync(served(HERO_SWORD_PATH)))
      .then((gltf) => {
        const root = gltf.scene
        root.name = "hero:arming-sword"
        root.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = true
            o.receiveShadow = true
            o.userData.sharedAsset = true
          }
        })
        return root
      })
      .catch(() => null)
  }
  return heroSwordPromise
}

/** A copy of a weapon loaded once for the whole game. Its shape and pictures are the loaded ones, but its materials are its
 *  own: a scene writes its fog and shadows into every material it draws, and one shared by all of them kept each scene in
 *  memory after it closed. */
export function copyOfShared(template: THREE.Object3D) {
  const copy = template.clone(true)
  copy.traverse((o) => {
    if (o instanceof THREE.Mesh) o.material = Array.isArray(o.material) ? o.material.map((m: THREE.Material) => m.clone()) : o.material.clone()
  })
  return copy
}

export function disposeWeaponGroup(g: THREE.Object3D) {
  const maps = new Set<THREE.Texture>()
  g.userData.disposed = true
  g.removeFromParent()
  g.traverse((m) => {
    if (m instanceof THREE.Mesh || m instanceof THREE.Line) {
      const shared = m.userData.sharedAsset
      if (!shared) m.geometry.dispose()
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        if (!shared && mat.map?.isDataTexture) maps.add(mat.map)
        mat.dispose()
      }
    }
  })
  for (const map of maps) map.dispose()
}

const steel = () => new THREE.MeshStandardMaterial({ color: "#d9dce1", metalness: 1, roughness: 0.2 })
const iron = () => new THREE.MeshStandardMaterial({ color: "#8d8b88", metalness: 1, roughness: 0.42 })
const leather = () => new THREE.MeshStandardMaterial({ color: "#2b2019", roughness: 0.78 })
const wood = () => new THREE.MeshStandardMaterial({ color: "#6a4526", roughness: 0.52 })
const horn = () => new THREE.MeshStandardMaterial({ color: "#d8cdb4", roughness: 0.45 })
const cord = () => new THREE.MeshStandardMaterial({ color: "#e4dcc6", roughness: 0.9 })
const feather = () => new THREE.MeshStandardMaterial({ color: "#cfc8b8", roughness: 0.95, side: THREE.DoubleSide })

// Rings of points joined into a skin, each ring going round the same way, and lit as flat faces: steel and shaped
// wood show their edges.
function skin(rings: number[][][]) {
  const [count, around] = [rings.length, rings[0].length]
  const index: number[] = []
  for (let i = 0; i < count - 1; i++)
    for (let k = 0; k < around; k++) {
      const [a, b] = [i * around + k, i * around + ((k + 1) % around)]
      index.push(a, a + around, b, b, a + around, b + around)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute(rings.flat(2), 3))
  g.setIndex(index)
  const faceted = g.toNonIndexed()
  faceted.computeVertexNormals()
  g.dispose()
  return faceted
}

// A grip bound in a cord under leather: ribbed, a little fuller at its middle, along +y about the origin.
function wrapped(long: number, radius: number) {
  const points: THREE.Vector2[] = []
  for (let i = 0; i <= 44; i++) {
    const u = i / 44
    points.push(new THREE.Vector2(radius * (1 + 0.09 * Math.sin(Math.PI * u)) + 0.0011 * Math.sin(u * Math.PI * 2 * 11), (u - 0.5) * long))
  }
  return new THREE.Mesh(new THREE.LatheGeometry(points, 14), leather())
}

// These share the sword grip. Keep the striking head on the thumb side.
export function hafted(what: "warhammer" | "quarterstaff") {
  const group = new THREE.Group()
  group.name = "weapon:" + what
  const hammer = what === "warhammer"
  const shaft = new THREE.CylinderGeometry(0.016, 0.014, hammer ? 0.64 : 1.58, 14)
  group.add(new THREE.Mesh(shaft.translate(0, hammer ? 0.175 : 0.14, 0), wood()), wrapped(0.23, 0.016))
  const bronze = new THREE.MeshStandardMaterial({ color: "#b79452", metalness: 0.68, roughness: 0.45 })
  for (const y of hammer ? [-0.14, -0.11, 0.12, 0.39, 0.49] : [-0.64, -0.59, 0.87, 0.92]) {
    group.add(new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.018, 14).translate(0, y, 0), bronze))
  }
  if (hammer) {
    const head = new THREE.MeshStandardMaterial({ color: "#8c8990", metalness: 0.65, roughness: 0.4 })
    group.add(new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.075, 0.18).translate(0, 0.443, 0), head))
    for (const side of [-1, 1]) {
      const cap = new THREE.CylinderGeometry(0.061, 0.04, 0.064, 8).rotateX(side * Math.PI / 2)
      group.add(new THREE.Mesh(cap.translate(0, 0.443, side * 0.115), head))
    }
  }
  return group
}

export function roundShield() {
  const group = new THREE.Group()
  group.name = "weapon:shield"
  const rim = new THREE.MeshStandardMaterial({ color: "#b4a582", metalness: 0.63, roughness: 0.46 })
  const plate = new THREE.MeshStandardMaterial({ color: "#4a505a", metalness: 0.55, roughness: 0.56 })
  group.add(new THREE.Mesh(new THREE.CylinderGeometry(0.283, 0.28, 0.028, 32).rotateX(Math.PI / 2), plate))
  group.add(new THREE.Mesh(new THREE.TorusGeometry(0.278, 0.013, 8, 32), rim))
  group.add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 10).scale(1, 1, 0.74), rim))
  group.add(new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.007, 6, 24).translate(0, 0, 0.015), rim))
  return group
}

// A farmhand's shield: boards side by side, cut round, with an iron rim and boss.
export function woodShield() {
  const group = new THREE.Group()
  group.name = "weapon:shield"
  const [across, BOARDS] = [0.275, 7]
  const wide = (across * 2) / BOARDS
  const boards = Array.from({ length: BOARDS }, (_, i) => {
    const [from, to] = [-across + i * wide + 0.0012, -across + (i + 1) * wide - 0.0012]
    const edge = (x: number) => Math.sqrt(Math.max(0, across * across - x * x))
    const xs = Array.from({ length: 9 }, (_, k) => from + ((to - from) * k) / 8)
    const board = new THREE.Shape([...xs.map((x) => new THREE.Vector2(x, edge(x))), ...xs.toReversed().map((x) => new THREE.Vector2(x, -edge(x)))])
    const g = new THREE.ExtrudeGeometry(board, { depth: 0.014, bevelThickness: 0.0016, bevelSize: 0.0012, bevelSegments: 1 }).translate(0, 0, -0.007)
    // The grain runs up each board, and no two show the same piece of it.
    const { position, uv } = g.attributes
    for (let v = 0; v < uv.count; v++) uv.setXY(v, (position.getX(v) - from) * 4 + i * 0.37, position.getY(v) / 0.4 + i * 0.23)
    return g
  })
  const planks = mergeGeometries(boards)
  for (const g of boards) g.dispose()
  const rim = new THREE.MeshStandardMaterial({ color: "#77736d", metalness: 0.8, roughness: 0.5 })
  group.add(new THREE.Mesh(planks, new THREE.MeshStandardMaterial({ ...woodMaps(), roughness: 1, metalness: 0 })))
  const metal = mergeGeometries([
    new THREE.TorusGeometry(across, 0.011, 8, 40).scale(1, 1, 1.1),
    new THREE.SphereGeometry(0.066, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.8).translate(0, 0, 0.007),
    new THREE.CylinderGeometry(0.086, 0.088, 0.005, 24).rotateX(Math.PI / 2).translate(0, 0, 0.009),
  ])
  group.add(new THREE.Mesh(metal, rim))
  return group
}

// An arming sword along +y from the middle of its grip: a wrapped grip, a guard across +x that rises a little to its
// ends, a blade of six faces with a flat down its middle that draws in to a point, and a wheel pommel.
export function sword() {
  const g = new RestingGroup()
  g.name = "weapon:sword"
  g.rest()
  const [long, wide, thick] = [0.78, 0.024, 0.0052]
  const rings: number[][][] = []
  for (let i = 0; i <= 16; i++) {
    const u = i / 16
    // Nearly straight for most of its length, then drawn in to the point. The flat runs out before the point does.
    const w = wide * (u < 0.74 ? 1 - 0.2 * (u / 0.74) : 0.8 * (1 - ((u - 0.74) / 0.26) ** 1.5))
    const t = thick * (1 - 0.6 * u)
    const flat = 0.42 * Math.min(1, Math.max(0, (0.8 - u) / 0.18))
    const y = u * long
    rings.push([
      [w, y, 0],
      [w * flat, y, t],
      [-w * flat, y, t],
      [-w, y, 0],
      [-w * flat, y, -t],
      [w * flat, y, -t],
    ])
  }
  const blade = new THREE.Mesh(skin(rings), steel())
  blade.position.y = 0.092
  const arms = new THREE.CatmullRomCurve3([-0.105, -0.06, 0, 0.06, 0.105].map((x) => new THREE.Vector3(x, 0.09 + 0.9 * x * x, 0)))
  const guard = new THREE.Mesh(new THREE.TubeGeometry(arms, 20, 0.0085, 8), iron())
  guard.scale.z = 1.3
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.024, 0.026), iron())
  block.position.y = 0.09
  const ends = [-0.105, 0.105].map((x) => {
    const end = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 10, 8), iron())
    end.position.set(x, 0.09 + 0.9 * x * x, 0)
    return end
  })
  const grip = wrapped(0.15, 0.0142)
  // A wheel: a disc with its rim cut back, flat to the blade's flat, and the tang's end peened over it.
  const wheel = new THREE.Mesh(
    new THREE.LatheGeometry(
      [0, 0.017, 0.026, 0.026, 0.017, 0].map((r, i) => new THREE.Vector2(r, [-0.009, -0.009, -0.004, 0.004, 0.009, 0.009][i])),
      20
    ),
    iron()
  )
  wheel.rotation.x = Math.PI / 2
  wheel.position.y = -0.1
  const peen = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), iron())
  peen.position.y = -0.128
  const fallback = new THREE.Group()
  fallback.name = "weapon:sword:fallback"
  fallback.add(blade, guard, block, ...ends, grip, wheel, peen)
  g.add(fallback)
  // Upgrade in place to the baked PBR hero sword GLB once loaded; keep procedural fallback offline or in Node tests.
  void loadHeroSword().then((template) => {
    if (!template || g.userData.disposed) return
    const inst = copyOfShared(template)
    inst.visible = !g.userData.replaced
    g.add(inst)
    disposeWeaponGroup(fallback)
    g.rest()
  })
  return { group: g, update: () => {} }
}

// A dagger along +y from the middle of its grip, as the sword is: a short blade of four faces drawn in to a point from
// its broad base, a small straight guard across +x, a wrapped grip and a round pommel.
export function dagger(long = 0.21) {
  const g = new RestingGroup()
  g.name = "weapon:dagger"
  g.rest()
  const [wide, thick] = [0.019, 0.0048]
  const rings: number[][][] = []
  for (let i = 0; i <= 10; i++) {
    const u = i / 10
    const w = wide * (1 - u ** 1.2) + 0.0008
    const t = thick * (1 - 0.7 * u)
    const y = u * long
    rings.push([
      [w, y, 0],
      [0, y, t],
      [-w, y, 0],
      [0, y, -t],
    ])
  }
  const blade = new THREE.Mesh(skin(rings), steel())
  blade.position.y = 0.062
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.011, 0.016), iron())
  guard.position.y = 0.058
  const grip = wrapped(0.1, 0.0125)
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 12, 8), iron())
  pommel.position.y = -0.062
  g.add(blade, guard, grip, pommel)
  return { group: g, update: () => {} }
}

// A swept, barred silhouette for portrait shots. Keep the outer edge
// dark where it crosses the face, with a few pale breaks in the barbs.
function barredFeather() {
  const geo = new THREE.PlaneGeometry(1, 1, 2, 32)
  const pos = geo.getAttribute("position")
  const colors = []
  const umber = new THREE.Color("#49362a"), buff = new THREE.Color("#b69a73")
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) + 0.5, r = pos.getX(i) + 0.5
    const fringe = i % 15 === 2 ? 0.77 : 1
    const width = Math.pow(Math.sin(Math.PI * t), 0.45) * (1.25 - 0.72 * t)
    pos.setXYZ(i, 0.002 + r * width * 0.011 * fringe, 0.031 + t * 0.092 - r * width * 0.014, 0.001 * r * r)
    const band = Math.sin(t * 21 + 1.8 * r) > 0 ? 0.68 : 0.08
    colors.push(...umber.clone().lerp(buff, band + 0.16 * Math.sin(i * 2.5)).toArray())
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, side: THREE.DoubleSide }))
}

// A longbow standing along +y from its grip, bowed toward +z, its string on -z: limbs of shaped wood that thin to
// horn tips turned a little forward, and a wrapped grip. `draw` pulls the string's middle to a point in the bow's own
// space, with an arrow on it that lies past the grip, or lets it go straight, the arrow gone.
export function bow(length = 1.44, thick = 0.02, portrait = false) {
  const g = new RestingGroup()
  g.name = "weapon:bow"
  g.rest()
  const [half, depth] = [length / 2, length * 0.11]
  // The limbs curve back from the grip, so the tips stand `depth` behind it, and turn forward again at their ends.
  const at = (u: number) => new THREE.Vector3(0, u * half, -depth * u * u + (Math.abs(u) > 0.84 ? (Math.abs(u) - 0.84) ** 2 * depth * 14 : 0))
  const rings: number[][][] = []
  for (let i = 0; i <= 48; i++) {
    const u = -1 + (2 * i) / 48
    const [here, ahead] = [
      at(u),
      at(u + 0.01)
        .sub(at(u - 0.01))
        .normalize(),
    ]
    // Across the limb is the bow's own x. Square to that and to the way the limb runs is its thickness: a flat belly
    // and a rounded back.
    const out = new THREE.Vector3(1, 0, 0).cross(ahead).normalize()
    const [wide, deep] = [0.0165 * (1 - 0.6 * Math.abs(u) ** 1.4), 0.0125 * (1 - 0.55 * Math.abs(u))]
    const ring: number[][] = []
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2
      const p = here
        .clone()
        .addScaledVector(new THREE.Vector3(1, 0, 0), Math.cos(a) * wide)
        .addScaledVector(out, Math.sin(a) * deep * (Math.sin(a) > 0 ? 1 : 0.55))
      ring.push([p.x, p.y, p.z])
    }
    rings.push(ring)
  }
  const limbs = new THREE.Mesh(skin(rings), wood())
  const handle = wrapped(0.13, thick * 0.96)
  const tips = [at(1), at(-1)]
  const nocks = tips.map((tip, i) => {
    const nock = new THREE.Mesh(new THREE.ConeGeometry(0.0085, 0.036, 8), horn())
    nock.position.copy(tip)
    nock.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      at(i ? -1 : 1)
        .sub(at(i ? -0.98 : 0.98))
        .normalize()
    )
    return nock
  })
  // The string as two lengths, from each tip to where it is held, turned and stretched as it is drawn.
  const rest = tips[0].clone().lerp(tips[1], 0.5)
  const lengths = tips.map(() => new THREE.Mesh(new THREE.CylinderGeometry(0.0017, 0.0017, 1, 5), cord()))
  const arrow = new RestingGroup()
  arrow.name = "bow:arrow"
  arrow.rest()
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0036, 0.0036, 0.74, 6), new THREE.MeshStandardMaterial({ color: "#b8935f", roughness: 0.6 }))
  shaft.position.y = 0.37
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.0085, 0.04, 6), steel())
  head.position.y = 0.76
  const vanes = [0, 1, 2].map((k) => {
    if (portrait) {
      const vane = barredFeather()
      vane.rotation.y = -(k * 2 * Math.PI) / 3
      return vane
    }
    const vane = new THREE.Mesh(new THREE.PlaneGeometry(0.022, 0.1), feather())
    vane.position.set(Math.cos((k * 2 * Math.PI) / 3) * 0.013, 0.075, Math.sin((k * 2 * Math.PI) / 3) * 0.013)
    vane.rotation.y = -(k * 2 * Math.PI) / 3
    return vane
  })
  arrow.add(shaft, head, ...vanes)
  arrow.visible = false
  g.add(limbs, handle, ...nocks, ...lengths, arrow)
  const up = new THREE.Vector3(0, 1, 0)
  const lay = (mid: THREE.Vector3) => {
    for (const [i, piece] of lengths.entries()) {
      const run = mid.clone().sub(tips[i])
      piece.position.copy(tips[i]).addScaledVector(run, 0.5)
      piece.scale.y = run.length()
      piece.quaternion.setFromUnitVectors(up, run.normalize())
    }
  }
  lay(rest)
  return {
    group: g,
    // How far behind the grip the string lies at rest.
    behind: -rest.z,
    update: (to: THREE.Vector3 | null, share: number) => {
      const mid = to ? rest.clone().lerp(to, portrait ? Math.max(0, 2 * share - 1) : share) : rest
      lay(mid)
      // An arrow on the string once it is drawn clear of where it rests, lying past the grip on the side of the hand.
      const start = portrait && to ? to : mid
      arrow.visible = !!to && share > 0 && start.distanceTo(rest) > 0.04
      if (!arrow.visible) return
      arrow.position.copy(start)
      const line = (portrait ? new THREE.Vector3(-0.022, 0.055, 0) : new THREE.Vector3(-thick * 1.15, 0.05, 0)).sub(start).normalize()
      arrow.quaternion.setFromUnitVectors(up, line)
      // Let the silhouette leave the portrait over two frames.
      if (portrait) arrow.position.addScaledVector(line, 1.4 * (1 - share))
    },
  }
}

// A sling from where its two cords are held, in the sling's own space: each cord a plaited length of leather that runs
// from the fist to one side of a cupped pouch, and in the pouch a stone. `lay` puts the pouch at a point in the sling's
// own space, its cords taut to it, and shows the stone or not. hold.ts swings the pouch on its cords as the hand moves.
export function sling() {
  const g = new RestingGroup()
  g.name = "weapon:sling"
  g.rest()
  const strap = () => new THREE.MeshStandardMaterial({ color: "#5a3d26", roughness: 0.85 })
  const cords = [0, 1].map(() => new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 1, 5), strap()))
  // The pouch: a shallow cup of leather, wider across the cords than along them.
  const pouch = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 6, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), leather())
  pouch.geometry.scale(1.35, 0.7, 0.9)
  ;(pouch.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide
  const stone = new THREE.Mesh(new THREE.IcosahedronGeometry(0.014, 1), new THREE.MeshStandardMaterial({ color: "#8a8478", roughness: 0.9 }))
  stone.geometry.scale(1, 0.85, 0.95)
  g.add(...cords, pouch, stone)
  const up = new THREE.Vector3(0, 1, 0)
  const run = new THREE.Vector3()
  const side = new THREE.Vector3()
  const end = new THREE.Vector3()
  const lay = (at: THREE.Vector3, loaded: boolean) => {
    // Hung from the fist: the pouch's cup opens toward the hand, its width square to the cords and level as it can be.
    run.copy(at).normalize()
    side.set(0, 0, 1).cross(run)
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
    side.normalize()
    pouch.position.copy(at)
    pouch.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, run.clone().negate(), side.clone().cross(run.clone().negate())))
    stone.position.copy(at).addScaledVector(run, -0.006)
    stone.visible = loaded
    for (const [i, cord] of cords.entries()) {
      end.copy(at).addScaledVector(side, (i ? 1 : -1) * 0.03).addScaledVector(run, -0.004)
      cord.position.copy(end).multiplyScalar(0.5)
      cord.scale.y = end.length()
      cord.quaternion.setFromUnitVectors(up, end.clone().normalize())
    }
  }
  return { group: g, lay }
}

export interface Weapon {
  what: "sword" | "bow" | "sling" | "dagger"
  hand: "L" | "R"
  group: THREE.Group
  // Through a hand made round a rod, and kept there: it is never hidden, and it is aimed by turning the hand.
  held: boolean
  // For a bow: the string drawn toward the other hand by `share`, 0 to 1.
  draw: (share: number) => void
  dispose: () => void
}

// What the skeleton says the figure holds, when it is a bow through a hand made round a rod: "bow:L:1.44:rod".
export function heldBow(root: THREE.Object3D) {
  let text = ""
  root.traverse((o) => {
    if (typeof o.userData.holds === "string") text = o.userData.holds
  })
  const [what, hand, length, how] = text.split(":")
  const way = wayThrough(root)
  return what === "bow" && how === "rod" && way && (hand === "L" || hand === "R") ? { hand: hand as "L" | "R", length: Number(length) || 1.44, way } : null
}

// The weapon seated in a figure's hand, hidden. Call with the figure at rest, before any clip has moved it. Nothing
// when the figure has no such hand. `grip` is the way through a hand made round a rod (heldBow): the weapon goes
// through it and is kept shown.
export function weaponIn(root: THREE.Object3D, what: "sword" | "bow", hand: "L" | "R", grip?: { way: { at: THREE.Vector3; runs: THREE.Vector3; wide: number }; length: number }): Weapon | null {
  const palm = relaxHands(root).palm[hand]
  const other = relaxHands(root).palm[hand === "L" ? "R" : "L"]
  const bone = root.getObjectByName(`hand${hand}`)
  const otherBone = root.getObjectByName(`hand${hand === "L" ? "R" : "L"}`)
  if ((!palm && !grip) || !bone) return null
  root.updateMatrixWorld(true)
  const wrist = root.worldToLocal(bone.getWorldPosition(new THREE.Vector3()))
  // Toward the thumb: `along` crossed with `normal` points to a right hand's thumb and away from a left's.
  // Where it is held: halfway along the hand, against the palm. Or through a hand made round a rod, on the rod's line.
  // A sword's blade comes out of the hand on the thumb's side, its edge toward the knuckles. A bow's limbs run the
  // same way through the hand, bowed out toward the fingers' side, its string toward the wrist. Through a rod's hand
  // a bow is bowed out ahead of the figure, its string toward it.
  const thumb = palm ? new THREE.Vector3().crossVectors(palm.along, palm.normal).multiplyScalar(hand === "R" ? 1 : -1) : new THREE.Vector3(0, 1, 0)
  const seat = grip
    ? grip.way.at.clone()
    : wrist
        .clone()
        .addScaledVector(palm!.along, palm!.length * 0.5)
        .addScaledVector(palm!.normal, 0.025)
  const made = what === "sword" ? sword() : grip ? bow(grip.length, grip.way.wide * 0.58) : bow()
  const g = made.group
  const y = (grip ? grip.way.runs.clone() : thumb).normalize()
  const z = (grip ? new THREE.Vector3(0, 0, 1) : what === "bow" ? palm!.along.clone() : palm!.normal.clone()).addScaledVector(y, grip ? -y.z : 0).normalize()
  const x = new THREE.Vector3().crossVectors(y, z).normalize()
  z.crossVectors(x, y).normalize()
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
  g.position.copy(seat)
  g.traverse((m) => {
    if (m instanceof THREE.Mesh) m.castShadow = m.receiveShadow = true
  })
  root.add(g)
  root.updateMatrixWorld(true)
  bone.attach(g)
  g.visible = !!grip
  // The other hand's palm, where the string is drawn to, carried by its own bone.
  const pull = other && otherBone ? root.worldToLocal(otherBone.getWorldPosition(new THREE.Vector3())).addScaledVector(other.along, other.length * 0.45) : null
  const pullOnBone = pull && otherBone ? otherBone.worldToLocal(root.localToWorld(pull.clone())) : null
  const there = new THREE.Vector3()
  return {
    what,
    hand,
    group: g,
    held: !!grip,
    draw: (share) => {
      if (what !== "bow") return
      if (!pullOnBone || !otherBone || share <= 0) return (made.update as (to: THREE.Vector3 | null, s: number) => void)(null, 0)
      otherBone.updateWorldMatrix(true, false)
      there.copy(pullOnBone).applyMatrix4(otherBone.matrixWorld)
      g.updateWorldMatrix(true, false)
      ;(made.update as (to: THREE.Vector3 | null, s: number) => void)(g.worldToLocal(there), share)
    },
    dispose: () => disposeWeaponGroup(g),
  }
}

// The public move API takes a figure-local wrist and pole direction.
export function reachArm(root: THREE.Object3D, side: "L" | "R", wrist: THREE.Vector3, pole: THREE.Vector3, weight: number) {
  const arm = rigFor(root).limbs.get("arm" + side)
  if (!arm || weight <= 0) return
  const hint = arm.upper.getWorldPosition(new THREE.Vector3()).add(pole.clone().applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())))
  arm.reach(root.localToWorld(wrist.clone()), hint, weight)
}

// A weapon turned in the world, whatever its hand is doing: upright, with its front (+z) the way `ahead` points, level.
export function standUpright(w: Weapon, ahead: THREE.Vector3) {
  const parent = w.group.parent
  if (!parent) return
  const z = ahead.clone().setY(0).normalize()
  if (z.lengthSq() < 1e-6) return
  const y = new THREE.Vector3(0, 1, 0)
  const x = new THREE.Vector3().crossVectors(y, z)
  const world = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
  parent.updateWorldMatrix(true, false)
  w.group.quaternion.copy(parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world))
  w.group.updateWorldMatrix(false, true)
}

// A weapon turned in the world so that its length (+y) runs the way `dir` points, its flat kept as level as that allows.
export function pointAlong(w: Weapon, dir: THREE.Vector3) {
  const parent = w.group.parent
  if (!parent) return
  const y = dir.clone().normalize()
  const x = new THREE.Vector3(0, 1, 0).cross(y)
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0)
  x.normalize()
  const z = new THREE.Vector3().crossVectors(x, y)
  const world = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
  parent.updateWorldMatrix(true, false)
  w.group.quaternion.copy(parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world))
  w.group.updateWorldMatrix(false, true)
}

// A weapon held through a rod's hand, aimed by turning the hand that holds it until the weapon is turned as `world` says.
export function turnHandTo(w: Weapon, world: THREE.Quaternion) {
  const hand = w.group.parent
  const above = hand?.parent
  if (!hand || !above) return
  hand.updateWorldMatrix(true, true)
  const now = w.group.getWorldQuaternion(new THREE.Quaternion())
  const turn = world.clone().multiply(now.invert())
  const want = turn.multiply(hand.getWorldQuaternion(new THREE.Quaternion()))
  hand.quaternion.copy(above.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(want))
  hand.updateWorldMatrix(false, true)
}

// How a bow held through a rod's hand is aimed: broadside on, its front the way `ahead` points, and leaning to one side
// no more than `cant` radians, as near as that allows to the way the hand has it now (`now`, the bow's turn in the
// world). The hand turns by the least that brings it there, so a hand made round a staff's line bends no more than it
// must at the wrist.
export function bowAim(now: THREE.Quaternion, ahead: THREE.Vector3, cant = THREE.MathUtils.degToRad(30)) {
  const z = ahead.clone().setY(0).normalize()
  const up = new THREE.Vector3(0, 1, 0)
  const y = new THREE.Vector3(0, 1, 0).applyQuaternion(now)
  y.addScaledVector(z, -y.dot(z))
  if (y.lengthSq() < 1e-6) y.copy(up)
  y.normalize()
  if (y.y < 0) y.negate()
  if (up.angleTo(y) > cant) {
    const side = y.clone().addScaledVector(up, -y.dot(up)).normalize()
    y.copy(up).multiplyScalar(Math.cos(cant)).addScaledVector(side, Math.sin(cant))
  }
  const x = new THREE.Vector3().crossVectors(y, z).normalize()
  z.crossVectors(x, y)
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
}
