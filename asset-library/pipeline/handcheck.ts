// Inspect one unrigged, open hand in mesh coordinates. A guide from the wrist
// to the middle fingertip lets the artist exclude sleeves, belts and weapons.
// Sweep cross sections through the fingers. Report counts for review only.
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { Vector3 } from "three"
import { gltfIO } from "./gltf"

export async function handSections(file: string, wrist: Vector3, tip: Vector3) {
  const doc = await (await gltfIO()).read(file)
  const parts = doc.getRoot().listMeshes().flatMap(m => m.listPrimitives())
  if (parts.length !== 1) throw new Error("Expected a raw single-surface Hi3D model")
  const pos = parts[0].getAttribute("POSITION")
  const index = parts[0].getIndices()
  const axis = tip.clone().sub(wrist)
  const length = axis.length()
  if (!pos || !length) throw new Error("Supply a hand axis on a mesh")
  axis.normalize()
  const welded = new Map<string, number>()
  const reach: number[] = []
  const remap = new Int32Array(pos.getCount()).fill(-1)
  for (let i = 0; i < pos.getCount(); i++) {
    const p = new Vector3().fromArray(pos.getElement(i, [])).sub(wrist).divideScalar(length)
    const t = p.dot(axis)
    if (t < 0.35 || t > 1.22 || p.lengthSq() - t*t > 0.46**2) continue
    const key = p.toArray().join(",")
    if (!welded.has(key)) welded.set(key, reach.push(t) - 1)
    remap[i] = welded.get(key)!
  }
  if (reach.length < 100) throw new Error("Too little surface in the hand guide")
  const faces: number[][] = []
  for (let i = 0; i < (index?.getCount() ?? pos.getCount()); i += 3) {
    const tri = [i, i+1, i+2].map(k => remap[index?.getScalar(k) ?? k])
    if (!tri.includes(-1)) faces.push(tri)
  }
  return Array.from({ length: 9 }, (_, step) => {
    const cut = 0.5 + step * 0.04
    const parent = reach.map((_, i) => i)
    const root = (i: number) => {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]]
      return i
    }
    for (const tri of faces) {
      const above = tri.filter(i => reach[i] > cut)
      for (const i of above.slice(1)) parent[root(i)] = root(above[0])
    }
    const groups = new Map<number, { count: number; end: number }>()
    for (const [i, t] of reach.entries()) {
      if (t <= cut) continue
      const part = root(i)
      const group = groups.get(part) ?? { count: 0, end: 0 }
      group.count++
      group.end = Math.max(t, group.end)
      groups.set(part, group)
    }
    const pieces = [...groups.values()]
    const branches = pieces.filter(g => g.count >= 20 && g.end - cut > 0.06)
    return { percent: Math.round(100 * cut), branches: branches.length, small: pieces.length - branches.length }
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [file, ...coords] = process.argv.slice(2)
  const guide = coords.map(Number)
  if (!file || guide.length !== 6 || !guide.every(Number.isFinite)) throw new Error("handcheck.ts model.glb wristX Y Z tipX Y Z")
  handSections(file, new Vector3().fromArray(guide), new Vector3().fromArray(guide, 3)).then(rows => console.table(rows))
}
