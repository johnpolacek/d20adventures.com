// A painted face is cut from the body where its points were seen from the front (paint.py). Points down in the corner
// of an eye or under a lid were not, so the cut left holes there, and the generator's own muddy eye showed through
// them as pale patches on the iris. This gives those points their place on the painting, which is flat on the front of
// the face, so the triangles between them are the face's too.
//
//   node --import tsx asset-library/pipeline/eye-holes.ts <id> [<id> ...]    fixes lod0.glb and lod1.glb where they lie
//
// pilot.ts does the same as it cuts a face, so a figure built again keeps it.

import { existsSync } from "node:fs"
import { pathToFileURL } from "node:url"
import type { Document, Primitive } from "@gltf-transform/core"
import { compactPrimitive, joinPrimitives } from "@gltf-transform/functions"
import { type PaintedEyes, paintedEyes } from "../../packages/stage/src/figures/eye-whites"
import { gltfIO, packMeshopt, readUnpacked } from "./gltf"

const CARD = "face-card"
// How far around an eye is looked at, in half widths of it: the lids and the corners, and none of the nose.
const AROUND = 1.35

type Fit = { from: number[]; to: number[]; by: number[]; depth: number; reach: number; inside: (u: number, v: number) => boolean }

// Where the painting lies on the face around each eye: u and v by x and y, from the points that have them.
function fits(prims: Primitive[], eyes: PaintedEyes): Fit[] {
  return eyes.eyes.map(([cx, cy, ax, ay]) => {
    const wide = Math.hypot(ax, ay)
    const inside = (u: number, v: number) => Math.hypot(u * eyes.aspect - cx, v - cy) < wide * AROUND
    const near: number[][] = []
    for (const prim of prims) {
      const place = prim.getAttribute("POSITION")!
      const second = prim.getAttribute("TEXCOORD_1")
      if (!second) continue
      for (let i = 0; i < place.getCount(); i++) {
        const [u, v] = second.getElement(i, [0, 0])
        if (u > 0.001 && inside(u, v)) near.push([...place.getElement(i, [0, 0, 0]), u, v])
      }
    }
    if (near.length < 20) throw new Error(`only ${near.length} painted points around an eye`)
    const [x, y, z, u, v] = [0, 1, 2, 3, 4].map((k) => near.reduce((sum, p) => sum + p[k], 0) / near.length)
    const over = (a: number, am: number, b: number, bm: number) => near.reduce((sum, p) => sum + (p[a] - am) * (p[b] - bm), 0)
    const [xx, xy, yy] = [over(0, x, 0, x), over(0, x, 1, y), over(1, y, 1, y)]
    const det = xx * yy - xy * xy
    const line = (k: number, mean: number) => {
      const [a, b] = [over(0, x, k, mean), over(1, y, k, mean)]
      return [(a * yy - b * xy) / det, (b * xx - a * xy) / det]
    }
    const by = [...line(3, u), ...line(4, v)]
    const off = Math.max(...near.map((p) => Math.hypot(u + by[0] * (p[0] - x) + by[1] * (p[1] - y) - p[3], v + by[2] * (p[0] - x) + by[3] * (p[1] - y) - p[4])))
    if (off > wide * 0.1) throw new Error(`the painting is not flat on the face: a point is ${(off / wide).toFixed(2)} of an eye off`)
    return { from: [x, y], to: [u, v], by, depth: z, reach: wide / Math.hypot(by[2], by[3]), inside }
  })
}

// Gives the points around the eyes that have no place on the painting theirs.
export function placeEyes(prims: Primitive[], eyes: PaintedEyes) {
  const found = fits(prims, eyes)
  for (const prim of prims) {
    const place = prim.getAttribute("POSITION")!
    const second = prim.getAttribute("TEXCOORD_1")
    if (!second) continue
    for (let i = 0; i < place.getCount(); i++) {
      if (second.getElement(i, [0, 0])[0] > 0.001) continue
      const [x, y, z] = place.getElement(i, [0, 0, 0])
      for (const { from, to, by, depth, reach, inside } of found) {
        const u = to[0] + by[0] * (x - from[0]) + by[1] * (y - from[1])
        const v = to[1] + by[2] * (x - from[0]) + by[3] * (y - from[1])
        if (!inside(u, v) || Math.abs(z - depth) > reach) continue
        second.setElement(i, [u, v])
        break
      }
    }
  }
}

// A model whose face is cut out already: the triangles around the eyes go over to the face. Returns how many.
export function closeEyes(doc: Document, eyes: PaintedEyes): number {
  let moved = 0
  for (const mesh of doc.getRoot().listMeshes()) {
    const card = mesh.listPrimitives().find((p) => p.getMaterial()?.getName() === CARD)
    if (!card) continue
    // Hands and gear are parts of their own, and nowhere near.
    const body = mesh
      .listPrimitives()
      .filter((p) => p !== card && p.getIndices())
      .sort((a, b) => b.getIndices()!.getCount() - a.getIndices()!.getCount())[0]
    const had = body.getAttribute("TEXCOORD_1")
    const second = had ?? doc.createAccessor().setType("VEC2").setBuffer(body.getAttribute("POSITION")!.getBuffer()).setArray(new Float32Array(body.getAttribute("POSITION")!.getCount() * 2))
    body.setAttribute("TEXCOORD_1", second)
    placeEyes([card, body], eyes)
    const index = body.getIndices()!
    const go: number[] = []
    const stay: number[] = []
    for (let i = 0; i < index.getCount(); i += 3) {
      const three = [0, 1, 2].map((k) => index.getScalar(i + k))
      ;(three.every((p) => second.getElement(p, [0, 0])[0] > 0.001) ? go : stay).push(...three)
    }
    if (go.length) {
      const indices = (of: number[]) => doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(of)).setBuffer(index.getBuffer())
      const patch = body.clone().setMaterial(card.getMaterial()).setIndices(indices(go))
      compactPrimitive(patch)
      body.setIndices(indices(stay))
      const one = joinPrimitives([card, patch])
      mesh.removePrimitive(card)
      card.dispose()
      patch.dispose()
      mesh.addPrimitive(one)
      moved += go.length / 3
    }
    if (!had) body.setAttribute("TEXCOORD_1", null)
    compactPrimitive(body)
  }
  for (const a of doc.getRoot().listAccessors()) if (a.listParents().every((p) => p.propertyType === "Root")) a.dispose()
  return moved
}

async function main(ids: string[]) {
  const io = await gltfIO()
  for (const id of ids) {
    const eyes = paintedEyes(id)
    if (!eyes || eyes.material) throw new Error(`${id} has no eyes painted on its face (eye-whites.ts)`)
    for (const lod of ["lod0", "lod1"]) {
      const file = new URL(`../characters/${id}/${lod}.glb`, import.meta.url).pathname
      if (!existsSync(file)) throw new Error(`${file} is not on this Mac: fetch the figure first`)
      const doc = await readUnpacked(io, file)
      const moved = closeEyes(doc, eyes)
      if (moved) {
        await packMeshopt(doc)
        await io.write(file, doc)
      }
      console.log(`${id} ${lod}: ${moved} triangles given to the face`)
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2)).catch((err) => {
    console.error(String(err instanceof Error ? err.message : err))
    process.exit(1)
  })
