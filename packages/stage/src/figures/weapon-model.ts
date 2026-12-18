import * as THREE from "three"
import { served } from "../served"
import { gltfLoader } from "./gltf"
import { BAKED_WEAPONS, type BakedWeapon, type WeaponId } from "./armory"
import { disposeWeaponGroup, hafted } from "./weapons"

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
  }[id]
  const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, top - bottom, 12), new THREE.MeshStandardMaterial({ color: 0x57351e }))
  haft.position.y = (top + bottom) / 2
  group.add(haft)
  if (id === "spear" || id === "javelin") {
    group.add(new THREE.Mesh(new THREE.ConeGeometry(0.029, 0.19, 4).translate(0, top + 0.09, 0), iron()))
  } else if (id === "mace") {
    group.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.074, 1).translate(0, top - 0.04, 0), iron()))
  } else if (id !== "flail") {
    const profile = new THREE.Shape()
    if (id === "handaxe" || id === "greataxe") {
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
  group.add(outline)
  if (id === "flail") group.add(linkAndBall())
  void template(id).then(model => {
    if (!model || group.userData.disposed) return
    group.add(model.clone(true))
    disposeWeaponGroup(outline)
    group.userData.baked = true
  })
  return group
}
