import * as THREE from "three"
import { SHADOW_MOVING_LAYER } from "../three-kit/shadow-cache"
import { depthKey } from "../three-kit/steady-shadows"

type Data = THREE.BufferAttribute | THREE.InterleavedBufferAttribute
type Numbers = THREE.TypedArray

// The attributes a shadow needs. A solid piece casts by its shape alone.
const NEEDS = ["position", "skinIndex", "skinWeight"] as const

const raw = (a: Data) => (a instanceof THREE.InterleavedBufferAttribute ? a.data.array : a.array) as Numbers | null
const alike = (a: Data, b: Data) => a.itemSize === b.itemSize && a.normalized === b.normalized && raw(a)?.constructor === raw(b)?.constructor

function joined(list: Data[], count: number) {
  const size = list[0].itemSize
  // Whole words for each point, as a GPU reads them.
  const wide = size === 3 && (raw(list[0]) as Numbers).BYTES_PER_ELEMENT < 4 ? 4 : size
  const out = new ((raw(list[0]) as Numbers).constructor as new (n: number) => Numbers)(count * wide)
  let at = 0
  for (const a of list) {
    const from = raw(a) as Numbers
    const [step, first] = a instanceof THREE.InterleavedBufferAttribute ? [a.data.stride, a.offset] : [size, 0]
    for (let i = 0; i < a.count; i++, at += wide) for (let k = 0; k < size; k++) out[at + k] = from[first + i * step + k]
  }
  return new THREE.BufferAttribute(out, wide, list[0].normalized)
}

function together(a: THREE.SkinnedMesh, b: THREE.SkinnedMesh) {
  return a.parent === b.parent && a.visible === b.visible && a.skeleton === b.skeleton && a.bindMode === b.bindMode &&
    a.bindMatrix.equals(b.bindMatrix) && a.matrix.equals(b.matrix) && depthKey(a) === depthKey(b) &&
    NEEDS.every((name) => alike(a.geometry.attributes[name], b.geometry.attributes[name]))
}

const castsWhole = (m: THREE.Object3D): m is THREE.SkinnedMesh =>
  m instanceof THREE.SkinnedMesh && m.castShadow && !Array.isArray(m.material) && depthKey(m) !== null && !!m.geometry.index &&
  !m.geometry.morphAttributes.position && m.geometry.drawRange.count === Infinity && NEEDS.every((name) => m.geometry.attributes[name] && raw(m.geometry.attributes[name]))

/**
 * A figure is a body and the things it holds and wears, each with its own picture, so each its own draw. Every lamp that
 * casts shadows would draw them all again. A shadow has no picture: one mesh of the same triangles, on the same
 * skeleton, casts for all of them. Only the shadow pass sees it, and the pieces stop casting.
 */
export function shadowBodies(meshes: readonly THREE.Object3D[]): THREE.SkinnedMesh[] {
  const groups: THREE.SkinnedMesh[][] = []
  for (const mesh of meshes) {
    if (!castsWhole(mesh)) continue
    const group = groups.find(([first]) => together(first, mesh))
    if (group) group.push(mesh)
    else groups.push([mesh])
  }
  return groups.filter((g) => g.length > 1).map((parts) => {
    const [first] = parts
    const geometry = new THREE.BufferGeometry()
    const count = parts.reduce((n, m) => n + m.geometry.attributes.position.count, 0)
    for (const name of NEEDS) geometry.setAttribute(name, joined(parts.map((m) => m.geometry.attributes[name]), count))
    const index = new (count > 65535 ? Uint32Array : Uint16Array)(parts.reduce((n, m) => n + (m.geometry.index as THREE.BufferAttribute).count, 0))
    let at = 0, base = 0
    // Where each piece lies in it, for one that is hidden (modelled.ts).
    const runs: { mesh: THREE.SkinnedMesh; start: number }[] = []
    for (const mesh of parts) {
      const g = mesh.geometry
      runs.push({ mesh, start: at })
      const from = g.index as THREE.BufferAttribute
      for (let i = 0; i < from.count; i++) index[at++] = base + from.getX(i)
      base += g.attributes.position.count
    }
    geometry.setIndex(new THREE.BufferAttribute(index, 1))
    // The first piece's own material, so the shadow is drawn from the side its pieces' were.
    const body = new THREE.SkinnedMesh(geometry, first.material)
    body.name = "shadow-body"
    body.userData.castId = first.userData.castId
    body.userData.parts = runs
    body.bindMode = first.bindMode
    body.bind(first.skeleton, first.bindMatrix)
    body.position.copy(first.position)
    body.quaternion.copy(first.quaternion)
    body.scale.copy(first.scale)
    body.matrixAutoUpdate = first.matrixAutoUpdate
    body.matrix.copy(first.matrix)
    body.visible = first.visible
    body.castShadow = true
    body.layers.set(SHADOW_MOVING_LAYER)
    body.raycast = () => {}
    // As far as its pieces reach in the pose they are in (picking.ts), if every one of them knows.
    body.frustumCulled = parts.every((m) => m.frustumCulled)
    const sphere = new THREE.Sphere()
    body.computeBoundingSphere = () => {
      sphere.makeEmpty()
      for (const m of parts) {
        if (!m.boundingSphere) m.computeBoundingSphere()
        sphere.union(m.boundingSphere as THREE.Sphere)
      }
      body.boundingSphere = sphere
    }
    for (const m of parts) m.castShadow = false
    first.parent?.add(body)
    return body
  })
}
