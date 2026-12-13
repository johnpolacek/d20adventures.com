// Relax only creases where the checker's outward probe crosses another feather or digit.
// Move UV duplicates together and keep the original shading normals.
import { checkSelfIntersection, extractDocumentMeshes } from "../../../pipeline/meshcheck.ts"
export function clearance(doc, p) {
  const [surface] = extractDocumentMeshes(doc)
  const { vertices, triangles } = surface
  const pos = p.getAttribute("POSITION")
  const rings = new Map()
  for (const v of vertices) if (!rings.has(v.join())) rings.set(v.join(), { points: [], near: new Set() })
  const groups = vertices.map((v, i) => {
    const g = rings.get(v.join())
    g.points.push(i)
    return g
  })
  for (const t of triangles) for (const a of t) for (const b of t) if (a !== b) groups[a].near.add(groups[b])
  for (let pass = 0; pass < 15; pass++) {
    const report = checkSelfIntersection(surface)
    console.log("Creases", report.foldedVertices)
    if (report.ok) return
    const flagged = new Set(report.samplePositions.map((v) => groups[vertices.indexOf(v)]))
    const edits = new Map()
    for (const g of flagged) {
      for (const h of [g, ...g.near]) {
        const point = vertices[h.points[0]]
        const strength = h === g ? 0.56 : 0.18
        const delta = point.map((x, k) => [...h.near].reduce((s, n) => s + vertices[n.points[0]][k] - x, 0) / h.near.size)
        const step = Math.min(strength, 0.003 / Math.hypot(...delta))
        if (!edits.has(h) || h === g)
          edits.set(
            h,
            point.map((x, k) => x + delta[k] * step),
          )
      }
    }
    for (const [g, v] of edits)
      for (const i of g.points) {
        pos.setElement(i, v)
        vertices[i] = pos.getElement(i, [])
      }
  }
}
