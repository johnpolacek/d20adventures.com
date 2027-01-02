import * as THREE from "three"
import { served } from "../served"
import { gltfLoader } from "./gltf"
import { BAKED_WEAPONS, type BakedWeapon, type WeaponId } from "./armory"
import { crossbowString, isCrossbow, lash } from "./weapon-parts"
import { copyOfShared, dagger, disposeWeaponGroup, hafted, sword } from "./weapons"

// A shortsword is the longsword drawn in to this share of its length.
export const SHORT = 0.72

const library = new Map<string, Promise<THREE.Object3D | null>>()

// Load once, only when a hero actually needs the prop. The same grip origin works at both detail levels.
function template(id: BakedWeapon) {
  if (typeof window === "undefined") return Promise.resolve(null)
  const cached = library.get(id)
  if (cached) return cached
  const pending = gltfLoader().then(loader => loader.loadAsync(served(`/asset-library/props/${id}/lod0.glb`))).then(({ scene }) => {
    scene.traverse(o => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = o.receiveShadow = true
        o.userData.sharedAsset = true
      }
    })
    return scene
  }).catch(() => {
    library.delete(id)
    return null
  })
  library.set(id, pending)
  return pending
}

const iron = () => new THREE.MeshStandardMaterial({ color: 0xada9a3, metalness: 0.78, roughness: 0.32 })
function linkAndBall() {
  const chain = new THREE.Group()
  chain.name = "flail:chain"
  chain.position.y = 0.415
  for (let i = 0; i < 9; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0038, 6, 12), iron())
    link.scale.y = 1.6
    link.position.y = 0.013 + i * 0.028
    link.rotation.y = i * Math.PI / 2
    chain.add(link)
  }
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.061, 1), iron())
  head.position.y = 0.29
  for (let i = 0; i < 8; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.044, 6).translate(0, 0.068, 0), iron())
    spike.rotation.z = Math.PI * i / 4
    head.add(spike)
  }
  chain.add(head)
  return chain
}

// Lightweight silhouettes for the first frame, offline play and missiles in flight.
export function weaponOutline(id: BakedWeapon) {
  const group = new THREE.Group()
  const [bottom, top] = {
    spear: [-0.79, 0.82], javelin: [-0.64, 0.58], handaxe: [-0.16, 0.41], greataxe: [-0.32, 0.87],
    mace: [-0.15, 0.49], flail: [-0.14, 0.42], greatsword: [-0.28, 0.22], scimitar: [-0.12, 0.09], sickle: [-0.12, 0.09],
    rapier: [-0.13, 0.05], battleaxe: [-0.19, 0.58], "light-hammer": [-0.13, 0.31], "war-pick": [-0.17, 0.5], morningstar: [-0.17, 0.5],
    club: [-0.13, 0.5], greatclub: [-0.35, 0.92], maul: [-0.32, 0.85], glaive: [-0.7, 0.85], halberd: [-0.7, 0.88],
    pike: [-1, 1.6], lance: [-0.7, 1.7], trident: [-0.78, 0.72], whip: [-0.13, 0.135], dart: [-0.13, 0.08], blowgun: [-0.17, 0.95],
    "hand-crossbow": [-0.1, 0.12], "light-crossbow": [-0.32, 0.36], "heavy-crossbow": [-0.38, 0.42],
  }[id]
  const thick = id === "dart" ? 0.35 : 1
  const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.016 * thick, 0.014 * thick, top - bottom, 12), new THREE.MeshStandardMaterial({ color: 0x57351e }))
  haft.position.y = (top + bottom) / 2
  group.add(haft)
  const across = id === "maul" ? 0.26 : id === "light-hammer" ? 0.14 : id === "war-pick" ? 0.25 : 0
  if (id === "spear" || id === "javelin" || id === "pike" || id === "lance" || id === "glaive") {
    group.add(new THREE.Mesh(new THREE.ConeGeometry(0.029, 0.19, 4).translate(0, top + 0.09, 0), iron()))
  } else if (id === "dart") {
    group.add(new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.07, 4).translate(0, top + 0.035, 0), iron()))
    group.add(new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.08, 5).translate(0, bottom + 0.03, 0), new THREE.MeshStandardMaterial({ color: 0xcfc3a8, roughness: 0.95 })))
  } else if (id === "trident") {
    for (const x of [-0.07, 0, 0.07]) group.add(new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.25, 4).translate(x, top + 0.13, 0), iron()))
    group.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.02).translate(0, top, 0), iron()))
  } else if (across) {
    const deep = id === "maul" ? 0.1 : 0.034
    group.add(new THREE.Mesh(new THREE.BoxGeometry(across, deep, deep).translate(0, top - deep / 2, 0), iron()))
  } else if (id === "whip" || id === "blowgun" || id === "club" || id === "greatclub" || isCrossbow(id)) {
    // The haft is most of it.
  } else if (id === "rapier") {
    group.add(new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.88, 4).translate(0, top + 0.44, 0), iron()))
  } else if (id === "mace" || id === "morningstar") {
    group.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.074, 1).translate(0, top - 0.04, 0), iron()))
  } else if (id !== "flail") {
    const profile = new THREE.Shape()
    if (id === "handaxe" || id === "greataxe" || id === "battleaxe" || id === "halberd") {
      profile.moveTo(-0.04, 0)
      profile.lineTo(0.16, 0.035)
      profile.quadraticCurveTo(0.21, -0.08, 0.14, -0.16)
      profile.lineTo(-0.04, -0.055)
    } else {
      const curved = id !== "greatsword"
      const reach = id === "sickle" ? 0.35 : curved ? 0.7 : 0.89
      profile.moveTo(-0.025, 0)
      profile.quadraticCurveTo(-0.035, reach * 0.87, curved ? 0.17 : 0, reach)
      profile.quadraticCurveTo(0.025, reach * 0.8, 0.025, 0)
      group.add(new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.022, 0.026).translate(0, top, 0), iron()))
    }
    const edge = new THREE.Mesh(new THREE.ExtrudeGeometry(profile, { depth: 0.012, bevelEnabled: false }), iron())
    edge.position.set(0, top, -0.006)
    group.add(edge)
    if (id === "greataxe") {
      const other = edge.clone()
      other.scale.x = -1
      group.add(other)
    }
  }
  return group
}

export function gripModel(weapon: WeaponId) {
  if (weapon === "quarterstaff" || weapon === "warhammer") return hafted(weapon)
  const id = BAKED_WEAPONS.find(key => key === weapon)
  if (!id) return
  const group = new THREE.Group()
  group.name = "weapon:" + id
  const outline = weaponOutline(id)
  // What is fixed to the weapon, turned with it when it is aimed (weapon-poses.ts).
  const body = new THREE.Group()
  body.add(outline)
  group.add(body)
  if (id === "flail") body.add(linkAndBall())
  if (id === "whip") body.add(lash())
  if (isCrossbow(id)) {
    body.add(crossbowString(id))
    group.userData.level = id === "hand-crossbow" ? "ahead" : "up"
    if (id === "hand-crossbow") {
      // Its handle is in the fist, so the bow lies across the top of it.
      body.rotation.x = -Math.PI / 2
      body.position.set(0, 0.065, -0.081)
    }
  }
  void template(id).then(model => {
    if (!model || group.userData.disposed) return
    body.add(copyOfShared(model))
    disposeWeaponGroup(outline)
    group.userData.baked = true
  })
  return group
}

/** Any weapon as it lies in the hand, for one that hangs at a belt: its grip's middle at the origin, its head along +y. */
export function weaponModel(weapon: WeaponId, long?: number): THREE.Object3D {
  const made = gripModel(weapon)
  if (made) return made
  if (weapon === "dagger") return dagger(long).group
  const { group } = sword()
  if (weapon === "shortsword") group.scale.y *= SHORT
  return group
}
