import * as THREE from "three"

export function useDistantSkin(depth: number, height: number, projectionY: number, far: boolean) {
  // Projected fraction of frame height. A long lens still gets the close model.
  return depth > (far ? 16 : 20) && height * projectionY < 2 * depth * (far ? 0.105 : 0.08)
}

// Quantized versions can have different bind matrices. Keep each skin's
// inverse binds, but drive both with the original animated bone objects.
export function bindDistanceSkin(root: THREE.Group, low: THREE.Group) {
  const near: THREE.SkinnedMesh[] = [], far: THREE.SkinnedMesh[] = []
  const bones = new Map<string, THREE.Bone>()
  root.traverse(o => {
    if (o instanceof THREE.SkinnedMesh) near.push(o)
    if (o instanceof THREE.Bone) bones.set(o.name, o)
  })
  low.traverse(o => { if (o instanceof THREE.SkinnedMesh) far.push(o) })
  if (!near.length || !far.length || far.some(m => m.skeleton.bones.some(b => !bones.has(b.name)))) return null
  for (const mesh of far) {
    mesh.skeleton.bones = mesh.skeleton.bones.map(b => bones.get(b.name)!)
    root.attach(mesh)
    mesh.visible = false
  }
  return { near, far, distant: false }
}
