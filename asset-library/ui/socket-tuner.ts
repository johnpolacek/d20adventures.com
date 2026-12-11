// Helpers for the interactive Weapon/Prop Socket Tuner inside FigureRoom (library.tsx).
// Lets you attach a figure's weapon, a proxy grip, or any dropped/picked .glb prop to any skeleton bone,
// nudge it with Three.js TransformControls while scrubbing animations, and copy exact local socket transforms.

import { gltfLoader } from "@d20/stage/figures/gltf"
import * as THREE from "three"

export interface SocketSnapshot {
  bone: string
  position: [number, number, number]
  rotationDeg: [number, number, number]
  rotationRad: [number, number, number]
  quaternion: [number, number, number, number]
  scale: [number, number, number]
}

const PRIORITY_BONES = [
  "RightHand",
  "LeftHand",
  "handR",
  "handL",
  "hand_r",
  "hand_l",
  "Spine2",
  "chest",
  "Head",
  "head",
  "Hips",
  "pelvis",
  "RightForeArm",
  "LeftForeArm",
  "RightUpLeg",
  "LeftUpLeg",
]

const round4 = (n: number) => Math.round(n * 10000) / 10000
const round2 = (n: number) => Math.round(n * 100) / 100

/** Lists skeleton bones with common socket bones (hands, chest, head, hips) sorted first. */
export function listSocketBones(root: THREE.Object3D): THREE.Bone[] {
  const bones: THREE.Bone[] = []
  const seen = new Set<string>()
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone && o.name && !seen.has(o.name)) {
      seen.add(o.name)
      bones.push(o as THREE.Bone)
    }
  })
  const rank = (name: string) => {
    const plain = name.replace(/^mixamorig:?/i, "")
    const idx = PRIORITY_BONES.findIndex((p) => p.toLowerCase() === plain.toLowerCase())
    return idx === -1 ? 999 : idx
  }
  return bones.sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name))
}

/** Builds a lightweight grip + blade-axis proxy mesh so a socket can be tuned before a prop GLB exists. */
export function buildSocketProxy(): THREE.Group {
  const group = new THREE.Group()
  group.name = "socket:proxy"
  // 14 cm grip along +Y, 2.8 cm diameter (arming-sword grip scale).
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.14, 16),
    new THREE.MeshStandardMaterial({ color: "#8a5a34", roughness: 0.7 })
  )
  // Crossguard bar along +X to make roll immediately readable.
  const guard = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.016, 0.022),
    new THREE.MeshStandardMaterial({ color: "#c9a66b", metalness: 0.85, roughness: 0.3 })
  )
  guard.position.y = 0.08
  // Blade pointer along +Y so tip alignment and clipping are easy to judge across swings.
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.036, 0.72, 0.008),
    new THREE.MeshStandardMaterial({ color: "#d7dde6", metalness: 0.9, roughness: 0.25 })
  )
  blade.position.y = 0.45
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.024, 0.08, 4),
    new THREE.MeshStandardMaterial({ color: "#e5ebf2", metalness: 0.9, roughness: 0.25 })
  )
  tip.rotation.y = Math.PI / 4
  tip.position.y = 0.85
  group.add(grip, guard, blade, tip)
  return group
}

/** Reads an object's local transform (relative to its parent bone) in copyable JSON form (XYZ Euler, Three.js default). */
export function readSocketSnapshot(obj: THREE.Object3D, boneName: string): SocketSnapshot {
  const euler = new THREE.Euler().setFromQuaternion(obj.quaternion, "XYZ")
  const deg = (r: number) => round2((r * 180) / Math.PI)
  return {
    bone: boneName,
    position: [round4(obj.position.x), round4(obj.position.y), round4(obj.position.z)],
    rotationDeg: [deg(euler.x), deg(euler.y), deg(euler.z)],
    rotationRad: [round4(euler.x), round4(euler.y), round4(euler.z)],
    quaternion: [round4(obj.quaternion.x), round4(obj.quaternion.y), round4(obj.quaternion.z), round4(obj.quaternion.w)],
    scale: [round4(obj.scale.x), round4(obj.scale.y), round4(obj.scale.z)],
  }
}

/** Applies edited local position (m), Euler XYZ degrees, and uniform/XYZ scale to a socket object. */
export function applySocketTransform(
  obj: THREE.Object3D,
  next: { position?: [number, number, number]; rotationDeg?: [number, number, number]; scale?: [number, number, number] }
) {
  if (next.position) obj.position.set(next.position[0], next.position[1], next.position[2])
  if (next.rotationDeg) {
    const rad = Math.PI / 180
    const euler = new THREE.Euler(next.rotationDeg[0] * rad, next.rotationDeg[1] * rad, next.rotationDeg[2] * rad, "XYZ")
    obj.quaternion.setFromEuler(euler)
  }
  if (next.scale) obj.scale.set(next.scale[0], next.scale[1], next.scale[2])
}

/** Loads a local .glb/.gltf File into a centered wrapper group for interactive socket tuning. */
export async function loadCustomPropFile(file: File): Promise<THREE.Group> {
  const url = URL.createObjectURL(file)
  try {
    const loader = await gltfLoader()
    const gltf = await loader.loadAsync(url)
    const wrapper = new THREE.Group()
    wrapper.name = `socket:custom:${file.name}`
    gltf.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true
        o.receiveShadow = true
        o.frustumCulled = false
      }
    })
    wrapper.add(gltf.scene)
    return wrapper
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function disposeSocketObject(root: THREE.Object3D) {
  root.removeFromParent()
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    o.geometry.dispose()
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose()
      m.dispose()
    }
  })
}
