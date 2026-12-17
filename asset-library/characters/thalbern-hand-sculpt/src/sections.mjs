// Intersect the rest surface with a plane at 140 mm along the wrist axis.
// Follow the same material points into Idle and compare maximum diameters.
import { gltfIO } from "../../../pipeline/gltf.ts"
import { posed, mul, skinPoint, positionsAt } from "../../../pipeline/pose.ts"
import { Vector3 as V } from "three"
const io = await gltfIO()
for (const dir of ["../thalbern-hand-polish", "."]) {
  const doc = await io.read(dir + "/lod0.glb"),
    root = doc.getRoot(),
    prim = root.listMeshes()[0].listPrimitives().at(-1),
    skin = root.listSkins()[0],
    joints = skin.listJoints(),
    ibm = skin.getInverseBindMatrices(),
    ind = prim.getIndices().getArray()
  function points(clip, t) {
    const read = posed(clip)(t),
      trans = joints.map((j, i) => mul(read(j), ibm.getElement(i, []))),
      point = positionsAt(doc, prim, clip)(t)
    return (i) =>
      new V(
        ...skinPoint(
          point(i),
          prim.getAttribute("JOINTS_0").getElement(i, []),
          prim.getAttribute("WEIGHTS_0").getElement(i, []),
          trans,
        ),
      )
  }
  for (let f of [0, 19]) {
    const at = (i) => new V(...joints[i + f].getWorldMatrix().slice(12, 15)),
      w = at(9),
      y = at(16).sub(w).normalize(),
      z = y
        .clone()
        .cross(at(13).sub(at(22)))
        .normalize(),
      x = z.clone().cross(y)
    const rest = points(null, 0),
      r = Array.from({ length: prim.getAttribute("POSITION").getCount() }, (_, i) => rest(i))
    const local = r.map((p) => {
      let d = p.clone().sub(w).multiplyScalar(1000)
      return new V(d.dot(x), d.dot(y), d.dot(z))
    })

    const idle = points(
      root.listAnimations().find((a) => a.getName() === "Idle"),
      0.6,
    )
    for (const level of [140]) {
      let seen = new Map(),
        adj = new Map(),
        pts = [],
        posedPts = []
      for (let t = 0; t < ind.length; t += 3) {
        let line = []
        for (let k = 0; k < 3; k++) {
          let a = ind[t + k],
            b = ind[t + ((k + 1) % 3)],
            p = local[a],
            q = local[b]
          if (p.y < level === q.y < level || p.length() > 240) continue
          let u = (level - p.y) / (q.y - p.y),
            pt = p.clone().lerp(q, u),
            key = [pt.x.toFixed(3), pt.z.toFixed(3)].join()
          if (!seen.has(key)) {
            seen.set(key, pts.length)
            adj.set(pts.length, [])
            pts.push(pt)
            posedPts.push(idle(a).lerp(idle(b), u).multiplyScalar(1000))
          }
          line.push(seen.get(key))
        }
        if (line.length === 2) {
          let [a, b] = line
          adj.get(a).push(b)
          adj.get(b).push(a)
        }
      }
      const groups = []
      for (let [i] of adj) {
        let group = new Set([i])
        for (let j of group) {
          for (let k of adj.get(j)) group.add(k)
          adj.delete(j)
        }
        const vs = [...group].map((i) => pts[i]),
          mean = vs.reduce((sum, v) => sum + v.x, 0) / vs.length
        function diameter(arr) {
          let d = 0
          for (let a of group) for (let b of group) d = Math.max(d, arr[a].distanceTo(arr[b]))
          return d.toFixed(1)
        }
        groups.push([Math.round(mean), diameter(pts), diameter(posedPts)])
      }
      console.log(
        dir,
        f ? "R" : "L",
        level,
        groups
          .sort((a, b) => b[0] - a[0])
          .map((x) => x.join(":"))
          .join(" "),
      )
    }
  }
}
