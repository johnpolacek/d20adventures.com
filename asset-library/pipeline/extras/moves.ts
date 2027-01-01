// The rigged levels given their clips from the CC0 libraries, planted on the ground, and packed as every figure's are.
// pnpm exec tsx asset-library/pipeline/extras/moves.ts <raw prefix> <out folder>
import { readFile, stat } from "node:fs/promises"
import { dedup, meshopt, prune, simplifyPrimitive } from "@gltf-transform/functions"
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer"
import type { Document } from "@gltf-transform/core"
import { cut } from "../cut"
import { dodge } from "../dodge"
import { gltfIO, readUnpacked } from "../gltf"
import { type Part, retarget } from "../retarget"
import { plant } from "../../characters/thalbern-opus/build/pose"
import { positionsAt, posed, mul, skinPoint } from "../pose"
import { oneDrawFile } from "./one-draw"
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
// "cut" is the sword cut posed on the figure's own skeleton (../cut.ts), which plants its own feet and takes no pose.
// "dodge" is the sidestep (../dodge.ts), made last, from the stance the figure ends up with.
const LOOPS = ["Idle", "Walk", "Run"]
// Triangles in both hands, by level.
const HANDS = [7000, 2200, 640]
// Triangles in each thing worn, by level.
const GEAR = [3000, 900, 250]
// Triangles in each piece of cloth that hangs free, by level.
const CLOTH = [9000, 3200, 900]

// How tall somebody sits, feet to crown, as the stage measures it: the "height" a staging gives them.
function seated(doc: Document) {
  const clip = doc.getRoot().listAnimations().find((a) => a.getName() === "Seated") ?? null
  const skin = doc.getRoot().listSkins()[0]
  const binds = skin.getInverseBindMatrices()
  const world = posed(clip)(0)
  const skinned = skin.listJoints().map((j, i) => mul(world(j), binds?.getElement(i, []) as Parameters<typeof mul>[1]))
  let [low, high] = [9, -9]
  for (const prim of doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) {
    const at = positionsAt(doc, prim, clip)(0)
    const [j, w] = [prim.getAttribute("JOINTS_0"), prim.getAttribute("WEIGHTS_0")]
    for (let i = 0; i < (j?.getCount() ?? 0); i++) {
      const y = skinPoint(at(i), j?.getElement(i, []) ?? [], w?.getElement(i, []) ?? [], skinned)[1]
      ;[low, high] = [Math.min(low, y), Math.max(high, y)]
    }
  }
  return high - low
}

async function main() {
  const [prefix, folder] = process.argv.slice(2)
  const io = await gltfIO()
  await MeshoptSimplifier.ready
  const { clips = {}, pose, hangs = [], about } = (process.env.PERSON ? JSON.parse(await readFile(process.env.PERSON, "utf8")) : {}) as { clips?: Record<string, string>; pose?: Pose; hangs?: { sit?: number }[]; about?: { motion?: { flame?: { at: number[] } } } }
  if (pose?.seat) pose.seat.tail = hangs.find((h) => h.sit !== undefined)?.sit
  const own = pose?.seat ? { ...clips, Seated: pose.seat.from } : clips
  const libraries = new Map<string, Awaited<ReturnType<typeof io.read>>>()
  for (const [level, most] of HANDS.entries()) {
    const doc = await readUnpacked(io, `${prefix}${level}.glb`)
    const specs = Object.entries({ ...CLIPS, ...own }).sort(([, a], [, b]) => Number(a === "dodge") - Number(b === "dodge"))
    for (const [name, spec] of specs) {
      if (spec === "dodge") {
        if (dodge(doc, name) === null) throw new Error(`${name}: this skeleton takes no dodge`)
        continue
      }
      if (spec === "cut") {
        const library = libraries.get("ual1") ?? (await io.read("asset-library/moves/ual1.glb"))
        libraries.set("ual1", library)
        if (cut(doc, library, name, about?.motion?.flame?.at) === null) throw new Error(`${name}: this skeleton takes no cut`)
        continue
      }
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
    if (level === 0 && pose?.seat) console.log(`sits ${seated(doc).toFixed(3)} m tall, the "height" to give them in a staging with "seated"`)
    const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
    const size = (p: (typeof prims)[number]) => (p.getIndices()?.getCount() ?? 0) / 3
    for (const p of prims) if (p.getMaterial()?.getName().startsWith("gear-") && size(p) > GEAR[level]) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: GEAR[level] / size(p), error: [0.004, 0.01, 0.05][level], lockBorder: false })
    for (const p of prims) if (p.getMaterial()?.getName().startsWith("cloth-") && size(p) > CLOTH[level]) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: CLOTH[level] / size(p), error: [0.004, 0.01, 0.05][level], lockBorder: false })
    const hands = prims.filter((p) => p.getMaterial()?.getName().startsWith("hand-card")), both = hands.reduce((n, p) => n + size(p), 0)
    for (const p of hands) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: most / both, error: level === 2 ? 0.05 : 0.01, lockBorder: false })
    await doc.transform(dedup(), prune({ keepLeaves: true, keepSolidTextures: true }))
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 14, quantizeTexcoord: 12 }))
    const file = `${folder}/lod${level}.glb`
    await io.write(file, doc)
    if (level > 0) await oneDrawFile(file)
    console.log(file, prims.map((p) => `${p.getMaterial()?.getName()} ${size(p)}`).join(", "), ((await stat(file)).size / 1e6).toFixed(2), "MB")
  }
}

void main()
