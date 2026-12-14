import * as THREE from "three"

// Meshopt keeps neighbouring triangles together. Bound short runs of the existing
// index buffer, without reordering it or skinning the whole figure on pointer move.
const RUN = 3 * 48

export function prepareFigurePicking(mesh: THREE.SkinnedMesh, cull = false) {
  const { geometry, skeleton } = mesh
  const { position, skinWeight, skinIndex } = geometry.attributes
  const index = geometry.index
  if (!index || !skinWeight || !skinIndex || Array.isArray(mesh.material)) return

  const point = new THREE.Vector3()
  const whole = new Map<number, THREE.Box3>()
  const runs: { start: number; end: number; bounds: [number, THREE.Box3][] }[] = []
  let error = 0
  for (let start = 0; start < index.count; start += RUN) {
    const end = Math.min(start + RUN, index.count)
    const bounds = new Map<number, THREE.Box3>()
    for (let i = start; i < end; i++) {
      const v = index.getX(i)
      point.fromBufferAttribute(position, v).applyMatrix4(mesh.bindMatrix)
      let total = 0
      for (let j = 0; j < 4; j++) {
        const w = skinWeight.getComponent(v, j)
        if (!w) continue
        if (w < 0) return
        total += w
        const bone = skinIndex.getComponent(v, j)
        if (!bounds.has(bone)) bounds.set(bone, new THREE.Box3())
        bounds.get(bone)!.expandByPoint(point)
      }
      if (!total) return
      error = Math.max(error, Math.abs(total - 1))
    }
    for (const [bone, range] of bounds) {
      if (!whole.has(bone)) whole.set(bone, new THREE.Box3())
      whole.get(bone)!.union(range)
    }
    runs.push({ start, end, bounds: [...bounds] })
  }

  const matrices = skeleton.bones.map(() => new THREE.Matrix4())
  const inverse = new THREE.Matrix4()
  const local = new THREE.Ray()
  const boundRay = new THREE.Ray()
  const box = new THREE.Box3()
  const part = new THREE.Box3()
  const figure = [...whole]
  const enclose = (bounds: [number, THREE.Box3][]) => {
    box.makeEmpty()
    for (const [bone, range] of bounds) box.union(part.copy(range).applyMatrix4(matrices[bone]))
    // A positive weighted average lies inside the union's box. The actual
    // sum can differ from one by a byte step on compressed figures.
    box.expandByScalar(1e-6 + error * Math.max(box.min.length(), box.max.length()))
    return box
  }
  const touches = (bounds: [number, THREE.Box3][]) => boundRay.intersectsBox(enclose(bounds))
  const pose = () => matrices.forEach((m, i) => m.multiplyMatrices(skeleton.bones[i].matrixWorld, skeleton.boneInverses[i]))

  // Three asks lazily, after updating world matrices. Reuse the picker's
  // conservative posed bounds instead of culling by a stale bind pose.
  if (cull && !mesh.morphTargetInfluences?.length) {
    const sphere = new THREE.Sphere()
    mesh.frustumCulled = true
    mesh.computeBoundingSphere = () => {
      pose()
      mesh.boundingSphere = enclose(figure).applyMatrix4(mesh.bindMatrixInverse).getBoundingSphere(sphere)
    }
  }
  // Skin only vertices in runs the ray crosses, once per pick even at shared edges.
  const vertices: THREE.Vector3[] = []
  const seen = new Uint32Array(position.count)
  let tick = 0
  const vertex = (i: number) => {
    const v = index.getX(i)
    if (seen[v] !== tick) {
      seen[v] = tick
      mesh.getVertexPosition(v, (vertices[v] ??= new THREE.Vector3()))
    }
    return vertices[v]
  }
  // Stage needs only the figure, point and distance. Leave cards (UV alpha
  // tests) and shapes changed by active morph targets to Three.
  const exact = mesh.raycast
  mesh.raycast = (caster, hits) => {
    const { material, morphTargetInfluences } = mesh
    const { start, count } = geometry.drawRange
    if (morphTargetInfluences?.some(Boolean) || Array.isArray(material) || start !== 0 || count < index.count) {
      exact.call(mesh, caster, hits)
      return
    }
    local.copy(caster.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert())
    // Three blends the bone positions before applying bindMatrixInverse. Test
    // bounds in that space, including any rounding in quantised skin weights.
    boundRay.copy(local).applyMatrix4(inverse.copy(mesh.bindMatrixInverse).invert())
    pose()
    const back = material.side === THREE.BackSide
    const cull = material.side !== THREE.DoubleSide
    if (!touches(figure)) return
    tick++
    for (const run of runs) {
      if (!touches(run.bounds)) continue
      for (let i = run.start; i < run.end; i += 3) {
        const a = vertex(i), b = vertex(i + 1), c = vertex(i + 2)
        if (!local.intersectTriangle(back ? c : a, b, back ? a : c, cull, point)) continue
        point.applyMatrix4(mesh.matrixWorld)
        const distance = point.distanceTo(caster.ray.origin)
        if (distance >= caster.near && distance <= caster.far) hits.push({ object: mesh, distance, point: point.clone() })
      }
    }
  }
}
