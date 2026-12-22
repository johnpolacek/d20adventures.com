// The raw levels made light: meshes simplified to their share, then packed as every figure's are.
// pnpm exec tsx asset-library/characters/thalbern-opus/build/finish.ts <raw prefix> <out folder>
// Reads <prefix>0.glb, <prefix>1.glb and <prefix>2.glb, writes lod0.glb, lod1.glb and lod2.glb.
import { stat } from "node:fs/promises"
import type { Document, Primitive } from "@gltf-transform/core"
import { dedup, meshopt, prune, simplifyPrimitive } from "@gltf-transform/functions"
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer"
import { gltfIO, readUnpacked } from "../../../pipeline/gltf"

// Triangles to keep in each material, by level. One not named keeps all it has.
const KEEP: Record<string, number>[] = [
  { outfit: 50000, cowl: 5000, skin: 42000, eye: 4000, "hand-card": 13000, gear: 12500 },
  { outfit: 13500, cowl: 2500, skin: 12000, eye: 1400, "hand-card": 5000, gear: 5000, "hair-cap": 4000 },
  { outfit: 4600, skin: 1900, eye: 160, "hand-card": 800, gear: 2400, "hair-cap": 1000 },
]

async function main() {
  const [prefix, folder] = process.argv.slice(2)
  const io = await gltfIO()
  await MeshoptSimplifier.ready
  const count = (doc: Document) =>
    doc
      .getRoot()
      .listMeshes()
      .flatMap((m) => m.listPrimitives())
      .reduce((sum, p) => sum + (p.getIndices()?.getCount() ?? 0) / 3, 0)

  for (const [level, keep] of KEEP.entries()) {
    const doc = await readUnpacked(io, `${prefix}${level}.glb`)
    const size = (p: Primitive) => (p.getIndices()?.getCount() ?? 0) / 3
    const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
    for (const prim of prims) {
      const most = keep[prim.getMaterial()?.getName() ?? ""]
      if (most && size(prim) > most) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: most / size(prim), error: level === 2 ? 0.05 : 0.01, lockBorder: false })
    }
    const parts = prims.map((p) => `${p.getMaterial()?.getName()} ${size(p)}`)
    await doc.transform(dedup(), prune({ keepLeaves: true })) // the bow's socket is an empty node
    // As packMeshopt does, with finer positions: a lash is a tenth of a millimetre wide.
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 16, quantizeTexcoord: 14 }))
    const file = `${folder}/lod${level}.glb`
    await io.write(file, doc)
    console.log(file, count(doc), "triangles", ((await stat(file)).size / 1048576).toFixed(2), "MB:", parts.join(", "))
  }
}

void main()
