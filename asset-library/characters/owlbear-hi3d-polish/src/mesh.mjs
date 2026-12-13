import { gltfIO } from "../../../pipeline/gltf.ts"
export const io = await gltfIO()
export async function source(l) {
  const doc = await io.read("../owlbear-hi3d/lod" + l + ".glb"),
    root = doc.getRoot(),
    mesh = root.listMeshes()[0],
    p = mesh.listPrimitives()[0],
    mat = p.getMaterial()
  const values = (k) => {
    const a = p.getAttribute(k)
    return Array.from({ length: a.getCount() }, (_, i) => a.getElement(i, []))
  }
  const pos = values("POSITION"),
    uv = values("TEXCOORD_0"),
    norm = values("NORMAL"),
    index = p.getIndices().getArray()
  return { doc, root, mesh, p, mat, pos, uv, norm, index, values }
}
// Visit every texel centre covered by the projected triangles.
export function raster({ index }, coords, size, draw) {
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2],
      [x, y] = coords[a],
      [u, v] = coords[b],
      [s, t] = coords[c]
    const det = (u - x) * (t - y) - (s - x) * (v - y)
    if (Math.abs(det) < 1e-8) continue
    for (let j = Math.max(0, Math.ceil(Math.min(y, v, t))); j <= Math.min(size - 1, Math.max(y, v, t)); j++)
      for (let k = Math.max(0, Math.ceil(Math.min(x, u, s))); k <= Math.min(size - 1, Math.max(x, u, s)); k++) {
        const B = ((k - x) * (t - y) - (j - y) * (s - x)) / det,
          C = ((u - x) * (j - y) - (v - y) * (k - x)) / det
        if (B >= 0 && C >= 0 && B + C <= 1) draw(j * size + k, a, b, c, 1 - B - C, B, C)
      }
  }
}
