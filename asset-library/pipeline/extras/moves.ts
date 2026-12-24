// The rigged levels given their clips from the CC0 libraries, planted on the ground, and packed as every figure's are.
// pnpm exec tsx asset-library/pipeline/extras/moves.ts <raw prefix> <out folder>
import { readFile, stat } from "node:fs/promises"
import { dedup, meshopt, prune, simplifyPrimitive } from "@gltf-transform/functions"
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer"
import { gltfIO, readUnpacked } from "../gltf"
import { type Part, retarget } from "../retarget"
import { plant } from "../../characters/thalbern-opus/build/pose"
import { lay, type Pose } from "./pose"

const CLIPS: Record<string, string> = {
  Idle: "ual1:Idle_Loop",
  Walk: "ual1:Walk_Loop",
  Talk: "m2m/idle-talking",
  Run: "ual1:Jog_Fwd_Loop",
  Hit: "ual1:Hit_Chest",
  Fall: "ual1:Death01",
}
// What a cast member needs besides, by the name it is played under in person.json's "clips": "ual1:Sword_Idle", or parts of
// clips one after another, "ual1:Sword_Attack@0-0.44 > ual1:Sword_Attack@1.0-1.53~8", as pipeline/pilot.ts writes them.
const LOOPS = ["Idle", "Walk", "Run"]
// Triangles in both hands, by level.
const HANDS = [7000, 2200, 640]
// Triangles in each thing worn, by level.
const GEAR = [3000, 900, 250]
// Triangles in each piece of cloth that hangs free, by level.
const CLOTH = [9000, 3200, 900]

async function main() {
  const [prefix, folder] = process.argv.slice(2)
  const io = await gltfIO()
  await MeshoptSimplifier.ready
  const { clips = {}, pose } = (process.env.PERSON ? JSON.parse(await readFile(process.env.PERSON, "utf8")) : {}) as { clips?: Record<string, string>; pose?: Pose }
  const own = pose?.seat ? { ...clips, Seated: pose.seat.from } : clips
  const libraries = new Map<string, Awaited<ReturnType<typeof io.read>>>()
  for (const [level, most] of HANDS.entries()) {
    const doc = await readUnpacked(io, `${prefix}${level}.glb`)
    for (const [name, spec] of Object.entries({ ...CLIPS, ...own })) {
      const parts: Part[] = []
      for (const part of spec.split(">")) {
        const [whole, ease] = part.trim().split("~")
        const [from, cut] = whole.split("@")
        const [file, clip] = from.split(":")
        const library = libraries.get(file) ?? (await io.read(`asset-library/moves/${file}.glb`))
        libraries.set(file, library)
        const [start, end] = (cut ?? "").split("-").map(Number)
        parts.push({ library, clip, ...(cut ? { from: start, to: end } : {}), ...(ease ? { ease: Number(ease) } : {}) })
      }
      const long = retarget(doc, parts, name)
      const lifted = name === "Fall" || name === "Seated" ? null : plant(doc, name, name === "Idle" || name === "Talk", LOOPS.includes(name))
      if (pose) lay(doc, name, pose)
      if (level === 0) console.log(name, long === null ? "could not be played" : `${long.toFixed(2)} s`, lifted ? `soles moved by up to ${lifted.map((v) => `${(v * 100).toFixed(1)} cm`).join(", ")}` : "")
    }
    const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
    const size = (p: (typeof prims)[number]) => (p.getIndices()?.getCount() ?? 0) / 3
    for (const p of prims) if (p.getMaterial()?.getName().startsWith("gear-") && size(p) > GEAR[level]) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: GEAR[level] / size(p), error: [0.004, 0.01, 0.05][level], lockBorder: false })
    for (const p of prims) if (p.getMaterial()?.getName().startsWith("cloth-") && size(p) > CLOTH[level]) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: CLOTH[level] / size(p), error: [0.004, 0.01, 0.05][level], lockBorder: false })
    for (const p of prims) if (p.getMaterial()?.getName() === "hand-card") simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: most / size(p), error: level === 2 ? 0.05 : 0.01, lockBorder: false })
    await doc.transform(dedup(), prune({ keepLeaves: true, keepSolidTextures: true }))
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 14, quantizeTexcoord: 12 }))
    const file = `${folder}/lod${level}.glb`
    await io.write(file, doc)
    console.log(file, prims.map((p) => `${p.getMaterial()?.getName()} ${size(p)}`).join(", "), ((await stat(file)).size / 1e6).toFixed(2), "MB")
  }
}

void main()
