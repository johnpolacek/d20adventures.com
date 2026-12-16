// Sample the same post-mixer pass as Stage, without a renderer or a second copy of the mesh.
import type { Animation, Node } from "@gltf-transform/core"
import { Bone, Group } from "three"
import { wield } from "@d20/stage/figures/hold"
import { reader } from "./retarget"

export function playedShot(joints: Node[], clip: Animation) {
  const root = new Group()
  const bones = new Map<Node, Bone>()
  function add(node: Node): Bone {
    const found = bones.get(node)
    if (found) return found
    const bone = new Bone()
    bones.set(node, bone)
    bone.name = node.getName()
    bone.userData = node.getExtras()
    bone.position.fromArray(node.getTranslation())
    bone.quaternion.fromArray(node.getRotation())
    bone.scale.fromArray(node.getScale())
    const parent = node.getParentNode()
    const above = parent ? add(parent) : root
    above.add(bone)
    return bone
  }
  joints.forEach(add)
  const armed = wield(root)
  armed.show("Shoot")
  const read = reader(clip)
  const sample = (time: number) => {
    armed.before()
    for (const [node, bone] of bones) {
      bone.position.fromArray(read(node, "translation", time))
      bone.quaternion.fromArray(read(node, "rotation", time))
    }
    armed.after("Shoot", time, 1)
    root.updateMatrixWorld(true)
    return (node: Node) => bones.get(node)!.matrixWorld.toArray()
  }
  return { sample, bow: armed.weapons.get("bow")?.group, dispose: armed.dispose }
}
