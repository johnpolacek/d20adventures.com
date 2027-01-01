// The moves that take a figure past what is in its way, in one small file beside its models: over a sill, up onto a
// ledge, through the air, through water, along a crawlway, and up a ladder or a rope.
//
//   pnpm exec tsx asset-library/pipeline/travel.ts                      every figure in TRAVELS
//   pnpm exec tsx asset-library/pipeline/travel.ts lyra-scholar silas
//
// A figure's models are not touched. Its skeleton is read from its lod1.glb, and `moves.glb` is that skeleton and the
// clips alone, which the stage plays on whichever model it shows (packages/stage/src/figures/travel.ts, where a figure
// new to this is named). Make it again when a figure's skeleton changes. Then `pnpm assets:sync <id>`.
import { existsSync } from "node:fs"
import { readFile, stat, writeFile } from "node:fs/promises"
import type { Accessor, Animation, Document, Node } from "@gltf-transform/core"
import { dedup, prune, resample } from "@gltf-transform/functions"
import { MathUtils, Quaternion, Vector3 } from "three"
import { ROBED, TRAVELS, vaults } from "../../packages/stage/src/figures/travel"
import { gltfIO } from "./gltf"
import { retarget } from "./retarget"

const SHELF = "asset-library/characters"
// A skirt to the shins is carried over the chest by a knee drawn all the way up.

type Recipe = { from: string; part?: [number, number] }
function recipes(id: string, height: number): Record<string, Recipe> {
  return {
    "Climb Over": { from: ROBED.has(id) ? "cross/climb-over-robe" : "cross/climb-over" },
    "Climb Up": { from: ROBED.has(id) ? "cross/climb-up-robe" : "cross/climb-up" },
    // The legs swing out level, which a robe cannot do, and someone small cannot reach over the rail.
    ...(!vaults(id, height) ? {} : { Vault: { from: "cross/vault" } }),
    Jump: { from: "cross/jump" },
    Swim: { from: "m2m/swim-fwd" },
    "Tread Water": { from: "m2m/swim-idle" },
    Crawl: { from: "m2m/crawl" },
    // Two rungs. The file goes up six.
    "Climb Ladder": { from: "m2m/climb-ladder", part: [0, 1.194] },
    "Climb Rope": { from: "m2m/climb-pipe" },
  }
}

// The bones that share the shoulder's turn and the forearm's (pilot.ts), worked out from the arm's and the hand's.
function helpers(doc: Document, clip: Animation) {
  const plain = (n: Node) => n.getName().replace(/^.*:/, "")
  const nodes = new Map((doc.getRoot().listSkins()[0]?.listJoints() ?? []).map((n) => [plain(n), n]))
  const channel = (name: string) => clip.listChannels().find((c) => c.getTargetPath() === "rotation" && c.getTargetNode() === nodes.get(name))
  const rest = (name: string) => new Quaternion().fromArray((nodes.get(name) as Node).getRotation())
  const made = (helper: string, by: string, turn: (now: Quaternion) => Quaternion) => {
    const [node, source] = [nodes.get(helper), channel(by)?.getSampler()]
    const [input, output] = [source?.getInput(), source?.getOutput() as Accessor | undefined]
    if (!node || !input || !output) return
    const values = new Float32Array(output.getCount() * 4)
    for (let i = 0; i < output.getCount(); i++) values.set(turn(new Quaternion().fromArray(output.getElement(i, []))).toArray(), i * 4)
    const track = doc.createAccessor().setType("VEC4").setArray(values).setBuffer(doc.getRoot().listBuffers()[0])
    const sampler = doc.createAnimationSampler().setInput(input).setOutput(track)
    clip.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath("rotation").setSampler(sampler))
  }
  for (const side of ["Left", "Right"]) {
    if (!nodes.has(`${side}Arm`) || !nodes.has(`${side}Hand`)) continue
    made(`${side}ArmHalf`, `${side}Arm`, (now) => rest(`${side}Arm`).slerp(now, 0.5))
    if (!nodes.has(`${side}ForeArmRoll`)) continue
    const axis = new Vector3().fromArray((nodes.get(`${side}Hand`) as Node).getTranslation()).normalize()
    made(`${side}ForeArmRoll`, `${side}Hand`, (now) => {
      const delta = now.multiply(rest(`${side}Hand`).invert())
      const a = 2 * Math.atan2(delta.x * axis.x + delta.y * axis.y + delta.z * axis.z, delta.w)
      const turn = MathUtils.clamp(Math.atan2(Math.sin(a), Math.cos(a)), -110 * MathUtils.DEG2RAD, 110 * MathUtils.DEG2RAD) * 0.75
      return new Quaternion().setFromAxisAngle(axis, turn).multiply(rest(`${side}ForeArmRoll`))
    })
  }
}

async function main() {
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : [...TRAVELS]
  const io = await gltfIO()
  const libraries = new Map<string, Document>()
  for (const id of ids) {
    const dir = `${SHELF}/${id}`
    if (!existsSync(`${dir}/lod1.glb`)) throw new Error(`${dir}/lod1.glb is not on this Mac`)
    const { height } = JSON.parse(await readFile(`${dir}/figure.json`, "utf8")) as { height: number }
    const doc = await io.read(`${dir}/lod1.glb`)
    const root = doc.getRoot()
    for (const old of root.listAnimations()) old.dispose()
    for (const [name, { from, part }] of Object.entries(recipes(id, height))) {
      const library = libraries.get(from) ?? (await io.read(`asset-library/moves/${from}.glb`))
      libraries.set(from, library)
      const long = retarget(doc, [{ library, ...(part ? { from: part[0], to: part[1] } : {}) }], name, ROBED.has(id) && !from.startsWith("cross/") ? { robed: true } : {})
      if (long === null) throw new Error(`${id}: ${from} cannot be played`)
      helpers(doc, root.listAnimations().find((a) => a.getName() === name) as Animation)
    }
    // The skeleton and its clips, and nothing that is drawn.
    for (const list of [root.listSkins(), root.listMeshes(), root.listMaterials(), root.listTextures()]) for (const old of list) old.dispose()
    for (const ext of root.listExtensionsUsed()) if (ext.extensionName !== "EXT_meshopt_compression") ext.dispose()
    await doc.transform(resample({ tolerance: 1e-3 }), dedup(), prune({ keepLeaves: true }))
    // Turns as 16-bit whole numbers, which is a hundredth of a degree.
    for (const clip of root.listAnimations())
      for (const s of clip.listSamplers()) {
        const out = s.getOutput()
        const values = out?.getType() === "VEC4" && out.getComponentType() === 5126 ? out.getArray() : null
        if (out && values) out.setArray(Int16Array.from(values, (v) => Math.round(MathUtils.clamp(v, -1, 1) * 32767))).setNormalized(true)
      }
    const used = new Set(root.listAnimations().flatMap((a) => a.listSamplers().flatMap((t) => [t.getInput(), t.getOutput()])))
    for (const track of root.listAccessors()) if (!used.has(track)) track.dispose()
    await writeFile(`${dir}/moves.glb`, await io.writeBinary(doc))
    console.log(id, `${((await stat(`${dir}/moves.glb`)).size / 1024).toFixed(0)} KB`, root.listAnimations().map((a) => a.getName()).join(", "))
  }
}
main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
