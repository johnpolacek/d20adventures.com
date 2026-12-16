import type { Document, Primitive } from "@gltf-transform/core"
import { Line3, Vector3 } from "three"

// A capsule in the unposed mesh's POSITION coordinates. Multiple capsules
// can follow a curved outline. Only the outer collar blends into the cloth.
export interface RigidGear {
  bone: string
  from: [number, number, number]
  to: [number, number, number]
  radius: number
  feather?: number
}

// Custom builds can use the same weight writer with a cut or a painted mask.
export function gearBinder(mesh: Primitive) {
  const joints = mesh.getAttribute("JOINTS_0")
  const weights = mesh.getAttribute("WEIGHTS_0")
  if (!joints || !weights || mesh.getAttribute("WEIGHTS_1")) throw new Error("Rigid gear requires a four-weight skin")
  const data = weights.getArray()
  const unit = data instanceof Uint8Array ? 255 : data instanceof Uint16Array ? 65535 : 0
  return (i: number, joint: number, share: number) => {
    const js = joints.getElement(i, [])
    const ws = weights.getElement(i, [])
    const rest = ws.map((weight, k) => {
      const w = weight * (1 - share)
      return [js[k], unit ? Math.round(unit * w) / unit : w]
    }).filter(([j, w]) => j !== joint && w > 0).sort((a, b) => b[1] - a[1]).slice(0, 3)
    while (rest.length < 3) rest.push([0, 0])
    joints.setElement(i, [joint, ...rest.map(([j]) => j)])
    weights.setElement(i, [1 - rest.reduce((s, [, w]) => s + w, 0), ...rest.map(([, w]) => w)])
  }
}

export function bindRigidGear(doc: Document, gear: RigidGear[]) {
  const skins = doc.getRoot().listSkins()
  if (skins.length !== 1) throw new Error("Rigid gear requires a single skin")
  const names = skins[0].listJoints().map(j => j.getName().replace(/^mixamorig:?/i, ""))
  const regions = gear.map(({ bone, from, to, radius, feather = 0 }) => {
    const joint = names.indexOf(bone)
    if (joint < 0 || names.lastIndexOf(bone) !== joint) throw new Error(`Missing or ambiguous gear joint: ${bone}`)
    if (from.length !== 3 || to.length !== 3 || !(radius > 0 && feather >= 0) || ![...from, ...to, radius, feather].every(Number.isFinite)) throw new Error(`Invalid gear region: ${bone}`)
    const line = new Line3(new Vector3(...from), new Vector3(...to))
    return { joint, line, radius, feather, count: 0 }
  })
  const p = new Vector3(), near = new Vector3()
  for (const node of doc.getRoot().listNodes()) {
    if (node.getSkin() !== skins[0]) continue
    for (const mesh of node.getMesh()?.listPrimitives() ?? []) {
      const pos = mesh.getAttribute("POSITION")!
      const bind = gearBinder(mesh)
      for (let i = 0; i < pos.getCount(); i++) {
        p.fromArray(pos.getElement(i, []))
        let joint = -1, share = 0
        for (const region of regions) {
          const { line, radius, feather } = region
          const closest = line.start.equals(line.end) ? line.start : line.closestPointToPoint(p, true, near)
          const distance = p.distanceTo(closest) - radius
          if (distance <= 0) {
            if (share === 1 && joint !== region.joint) throw new Error("Rigid gear overlaps two different joints")
            region.count++
          }
          const w = distance <= 0 ? 1 : feather ? 1 - distance / feather : 0
          if (w > share) {
            share = w
            joint = region.joint
          }
        }
        if (share > 0) bind(i, joint, share)
      }
    }
  }
  for (const [i, region] of regions.entries()) {
    if (!region.count) throw new Error(`Empty rigid gear region ${i} on ${names[region.joint]}`)
  }
}
