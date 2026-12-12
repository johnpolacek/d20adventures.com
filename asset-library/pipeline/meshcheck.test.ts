import assert from "node:assert/strict"
import { test } from "node:test"
import { checkPairwisePenetration, checkSelfIntersection, type MeshData, type Tri, type Vec3 } from "./meshcheck"

// Closed axis-aligned box with outward-facing CCW triangles.
function makeBox(name: string, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, invert = false): MeshData {
  const hx = sx / 2
  const hy = sy / 2
  const hz = sz / 2
  const vertices: Vec3[] = [
    [cx - hx, cy - hy, cz - hz], // 0
    [cx + hx, cy - hy, cz - hz], // 1
    [cx + hx, cy + hy, cz - hz], // 2
    [cx - hx, cy + hy, cz - hz], // 3
    [cx - hx, cy - hy, cz + hz], // 4
    [cx + hx, cy - hy, cz + hz], // 5
    [cx + hx, cy + hy, cz + hz], // 6
    [cx - hx, cy + hy, cz + hz], // 7
  ]
  const raw: Tri[] = [
    [0, 3, 2], [0, 2, 1], // -Z
    [4, 5, 6], [4, 6, 7], // +Z
    [0, 1, 5], [0, 5, 4], // -Y
    [3, 7, 6], [3, 6, 2], // +Y
    [0, 4, 7], [0, 7, 3], // -X
    [1, 2, 6], [1, 6, 5], // +X
  ]
  const triangles: Tri[] = invert ? raw.map(([a, b, c]) => [a, c, b]) : raw
  return { name, vertices, triangles }
}

test("checkSelfIntersection passes on a clean closed box and catches an inside-out/folded surface", () => {
  const clean = makeBox("clean", 0, 0, 0, 1, 1, 1)
  const cleanReport = checkSelfIntersection(clean)
  assert.equal(cleanReport.ok, true)
  assert.equal(cleanReport.foldedVertices, 0)
  assert.equal(cleanReport.sampledVertices, 8)

  // Inverted winding simulates a surface whose outward normal steps straight into its own volume.
  const inverted = makeBox("inverted", 0, 0, 0, 1, 1, 1, true)
  const invertedReport = checkSelfIntersection(inverted)
  assert.equal(invertedReport.ok, false)
  assert.ok(invertedReport.foldedVertices > 0, "expected folded vertices to be flagged")
})

test("checkPairwisePenetration distinguishes separated, overlapping, and allowed-pair meshes", () => {
  const torso = makeBox("torso", 0, 0, 0, 1, 1, 1)
  const separated = makeBox("shield", 2, 0, 0, 0.5, 0.5, 0.5)
  const buried = makeBox("blade", 0, 0, 0, 0.4, 0.4, 0.4)

  const okReport = checkPairwisePenetration([torso, separated])
  assert.equal(okReport.ok, true)
  assert.equal(okReport.findings.length, 0)

  const hitReport = checkPairwisePenetration([torso, buried], { minDepth: 0.01 })
  assert.equal(hitReport.ok, false)
  assert.equal(hitReport.findings.length, 1)
  assert.equal(hitReport.findings[0].source, "blade")
  assert.equal(hitReport.findings[0].target, "torso")
  assert.equal(hitReport.findings[0].penetratingVertices, 8)
  assert.ok(hitReport.findings[0].maxDepth > 0.2)

  // Allowing contact between the pair suppresses the finding.
  const allowedReport = checkPairwisePenetration([torso, buried], {
    allowedPairs: [["blade", "torso"]],
    minDepth: 0.01,
  })
  assert.equal(allowedReport.ok, true)
  assert.equal(allowedReport.findings.length, 0)
})
