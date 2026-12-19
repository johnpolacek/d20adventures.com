import type { Document } from "@gltf-transform/core"
import { MathUtils, Vector3 } from "three"

const { smoothstep } = MathUtils

// Poppen's original Hyper3D bind mesh, in metres. Follow the collar up to
// the jaw and draw the throat back under the chin without moving his face.
function shape(point: Vector3) {
  const { x, y, z } = point
  const side = Math.abs(x - 0.004)
  const neck = smoothstep(y, 0.212, 0.27) * (1 - smoothstep(y, 0.294, 0.327))
  const taper = neck * smoothstep(z, -0.094, -0.051) * (1 - smoothstep(side, 0.055, 0.092))
  const throat = smoothstep(y, 0.216, 0.27) * (1 - smoothstep(y, 0.286, 0.313))
  const tuck = throat * smoothstep(z, -0.035, 0.034) * (1 - smoothstep(side, 0.008, 0.039))
  point.x -= (x - 0.004) * 0.3 * taper
  point.z -= 0.012 * tuck

  // Ease the tight crease where the shirt meets the skin.
  const seam = smoothstep(y, 0.24, 0.265) * (1 - smoothstep(y, 0.316, 0.33))
  const soften = seam * smoothstep(z, -0.048, -0.018) * (1 - smoothstep(side, 0.048, 0.06)) * (1 - smoothstep(z, 0.045, 0.058))
  return { point, soften, moved: !!(taper || tuck || soften), normal: new Vector3(), neighbors: new Set<Vector3>() }
}

// Work on the single original skin before the face is split off. Vertices
// duplicated for UV seams must share the same displacement and normal.
export function shapeNeck(doc: Document) {
  const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0]
  const positions = prim.getAttribute("POSITION")!
  const normals = prim.getAttribute("NORMAL")!
  const indices = prim.getIndices()
  const places = new Map<string, ReturnType<typeof shape>>()
  const vertices = Array.from({ length: positions.getCount() }, (_, i) => {
    const p = positions.getElement(i, [0, 0, 0])
    const key = p.join()
    if (!places.has(key)) places.set(key, shape(new Vector3().fromArray(p)))
    return places.get(key)!
  })
  const at = (i: number) => vertices[indices ? indices.getScalar(i) : i]
  const faces = []
  for (let i = 0; i < (indices?.getCount() ?? vertices.length); i += 3) {
    const face = [at(i), at(i + 1), at(i + 2)]
    if (!face.some(v => v.moved)) continue
    faces.push(face)
    for (const v of face) for (const other of face) if (v !== other && v.soften) v.neighbors.add(other.point)
  }
  const seam = [...places.values()].filter(v => v.neighbors.size)
  for (let pass = 0; pass < 3; pass++) {
    const means = seam.map(({ neighbors }) => {
      const mean = new Vector3()
      for (const p of neighbors) mean.add(p)
      return mean.divideScalar(neighbors.size)
    })
    seam.forEach((v, i) => v.point.lerp(means[i], v.soften * 0.5))
  }
  for (const [a, b, c] of faces) {
    const normal = b.point.clone().sub(a.point).cross(c.point.clone().sub(a.point))
    for (const v of [a, b, c]) v.normal.add(normal)
  }
  vertices.forEach(({ point, normal, moved }, i) => {
    if (!moved) return
    positions.setElement(i, point.toArray())
    if (normal.lengthSq()) normals.setElement(i, normal.normalize().toArray())
  })
}
