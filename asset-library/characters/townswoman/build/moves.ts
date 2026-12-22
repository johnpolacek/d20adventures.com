// The rigged levels given their clips from the CC0 libraries, planted on the ground, and packed as every figure's are.
// pnpm exec tsx asset-library/characters/townswoman/build/moves.ts <raw prefix> <out folder>
import { stat } from "node:fs/promises"
import { dedup, meshopt, prune, simplifyPrimitive } from "@gltf-transform/functions"
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer"
import { gltfIO, readUnpacked } from "../../../pipeline/gltf"
import { retarget } from "../../../pipeline/retarget"
import { plant } from "../../thalbern-opus/build/pose"

const CLIPS: Record<string, string> = {
  Idle: "ual1:Idle_Loop",
  Walk: "ual1:Walk_Loop",
  Talk: "m2m/idle-talking",
  Run: "ual1:Jog_Fwd_Loop",
  Hit: "ual1:Hit_Chest",
  Fall: "ual1:Death01",
}
const LOOPS = ["Idle", "Walk", "Run"]
// Triangles in both hands, by level.
const HANDS = [7000, 2200, 640]

async function main() {
  const [prefix, folder] = process.argv.slice(2)
  const io = await gltfIO()
  await MeshoptSimplifier.ready
  const libraries = new Map<string, Awaited<ReturnType<typeof io.read>>>()
  for (const [level, most] of HANDS.entries()) {
    const doc = await readUnpacked(io, `${prefix}${level}.glb`)
    for (const [name, spec] of Object.entries(CLIPS)) {
      const [file, clip] = spec.split(":")
      const library = libraries.get(file) ?? (await io.read(`asset-library/moves/${file}.glb`))
      libraries.set(file, library)
      const long = retarget(doc, [{ library, clip }], name)
      const lifted = name === "Fall" ? null : plant(doc, name, name === "Idle" || name === "Talk", LOOPS.includes(name))
      if (level === 0) console.log(name, long === null ? "could not be played" : `${long.toFixed(2)} s`, lifted ? `soles moved by up to ${lifted.map((v) => `${(v * 100).toFixed(1)} cm`).join(", ")}` : "")
    }
    const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
    const size = (p: (typeof prims)[number]) => (p.getIndices()?.getCount() ?? 0) / 3
    for (const p of prims) if (p.getMaterial()?.getName() === "hand-card") simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: most / size(p), error: level === 2 ? 0.05 : 0.01, lockBorder: false })
    await doc.transform(dedup(), prune({ keepLeaves: true, keepSolidTextures: true }))
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 14, quantizeTexcoord: 12 }))
    const file = `${folder}/lod${level}.glb`
    await io.write(file, doc)
    console.log(file, prims.map((p) => `${p.getMaterial()?.getName()} ${size(p)}`).join(", "), ((await stat(file)).size / 1e6).toFixed(2), "MB")
  }
}

void main()
