// Only a first rig can enroll a figure. A cached build may replay its own
// receipt, but an older figure with no receipt stays on its original weights.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { copyFile, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"
import { gunzipSync, gzipSync } from "node:zlib"
import type { Accessor, Document } from "@gltf-transform/core"
import { Matrix4 } from "three"
import type { Figure } from "../types"
import { gltfIO, readUnpacked } from "./gltf"
import { mul, posed } from "./pose"

interface Brief {
  rig?: string
  stance?: string
  creature?: boolean
  body?: string
  trialOf?: string
  variantOf?: string
  customBuild?: string
}

const receipt = "pilot-shoulders.json"
interface Receipt {
  id: string
  hash?: string
  patch?: string
  result?: { seed: number | null; frames: number }
}

function humanoid(b: Brief) {
  return (
    !(b.creature || b.stance || b.body || b.trialOf || b.variantOf || b.customBuild) && (!b.rig || b.rig === "human")
  )
}

// Called by both makers only when saving a newly purchased rig. Write the
// marker before mends and painting so a resumed build can finish the pass.
export async function enrollShoulders(dir: string, brief: Brief) {
  if (!humanoid(brief)) return
  const existing = [
    receipt,
    "figure.json",
    "pilot-rig.json",
    "rig.json",
    "pilot/rigged.glb",
    "pilot/rigged-all.glb",
    "lod0.glb",
    "lod1.glb",
    "lod2.glb",
  ]
  if (existing.some((file) => existsSync(join(dir, file)))) return
  // Failure to start the optional pass must not discard a paid rig result.
  await writeFile(join(dir, receipt), JSON.stringify({ id: basename(dir) }) + "\n", { flag: "wx" }).catch((error) => {
    console.warn("Could not enroll new rig for SkinTokens:", error)
  })
}

function inputs(doc: Document) {
  const root = doc.getRoot()
  const skins = root.listSkins()
  const skin = skins[0]
  const ibm = skin?.getInverseBindMatrices()
  if (skins.length !== 1 || !ibm || !root.listAnimations().length)
    throw new Error("Expected one bound, animated skeleton")
  const bones = skin.listJoints()
  const names = bones.map((b) => b.getName().split(":").pop()!)
  if (
    new Set(names).size !== names.length ||
    ![
      "Hips",
      "Spine1",
      "Spine2",
      "LeftArm",
      "LeftShoulder",
      "LeftForeArm",
      "RightArm",
      "RightShoulder",
      "RightForeArm",
    ].every((n) => names.includes(n))
  )
    throw new Error("Unsupported humanoid joint names")
  const parents = bones.map((b) => {
    let p = b.getParentNode()
    while (p && !bones.includes(p)) p = p.getParentNode()
    return p ? bones.indexOf(p) : -1
  })
  const bind = bones.map((_, i) => ibm.getElement(i, []))
  const meshes = new Set(
    root
      .listNodes()
      .filter((n) => n.getSkin() === skin)
      .map((n) => n.getMesh()),
  )
  const parts = [...meshes].flatMap((m) => m?.listPrimitives() ?? [])
  const rows: { start: number; j: Accessor; w: Accessor }[] = []
  const vertices = new Float32Array(12 * parts.reduce((n, p) => n + (p.getAttribute("POSITION")?.getCount() ?? 0), 0))
  const faces: number[] = []
  let start = 0
  for (const prim of parts) {
    const p = prim.getAttribute("POSITION"),
      j = prim.getAttribute("JOINTS_0"),
      w = prim.getAttribute("WEIGHTS_0")
    if (prim.getMode() !== 4 || !p || !j || !w || !(w.getArray() instanceof Float32Array) || prim.listTargets().length)
      throw new Error("Unsupported mesh layout for shoulder scoring")
    if (rows.some((r) => r.j === j || r.w === w)) throw new Error("Shared skin attributes")
    // Three.js normalizes the first four influences. Keep vertices with
    // additional active weights intact, including the source's second set.
    const extra = prim.getAttribute("WEIGHTS_1")
    rows.push({ start, j, w })
    for (let i = 0; i < p.getCount(); i++) {
      const k = (start + i) * 12
      vertices.set(p.getElement(i, []), k)
      vertices.set(j.getElement(i, []), k + 3)
      const weights = w.getElement(i, [])
      const total = weights.reduce((a, b) => a + b, 0)
      vertices.set(
        weights.map((v) => v / (total || 1)),
        k + 7,
      )
      vertices[k + 11] = extra?.getElement(i, []).some((v) => v > 0) ? 1 : 0
    }
    const index = prim.getIndices()
    for (let i = 0; i < (index?.getCount() ?? p.getCount()); i++) faces.push(start + (index?.getScalar(i) ?? i))
    start += p.getCount()
  }
  if (!faces.length || faces.length % 3) throw new Error("Missing triangle surface")
  // Compare in bind space even if the armature has a scaled parent.
  const toMesh = new Matrix4().fromArray(mul(bones[0].getWorldMatrix(), bind[0])).invert().toArray()
  const frames: number[] = []
  const clips = root.listAnimations().map((clip) => {
    const at = posed(clip)
    const end = Math.max(...clip.listSamplers().map((s) => s.getInput()?.getMax([])[0] ?? 0))
    if (!Number.isFinite(end) || end <= 0) throw new Error("Clip has no measurable duration")
    for (let i = 0; i <= 10; i++) {
      const world = at((end * i) / 10)
      bones.forEach((bone, k) => frames.push(...mul(toMesh, mul(world(bone), bind[k]))))
    }
    return clip.getName()
  })
  const files = {
    "rig.json": JSON.stringify({ names, parents, bind, clips }),
    "vertices.f32": vertices,
    "triangles.u32": new Uint32Array(faces),
    "poses.f32": new Float32Array(frames),
  }
  const hash = createHash("sha256").update("shoulders-v1")
  for (const data of Object.values(files)) hash.update(data)
  return { files, hash: hash.digest("hex"), rows, names, vertices }
}

function runLocal(folder: string) {
  if (process.platform !== "darwin" || process.arch !== "arm64") throw new Error("Local SkinTokens needs Apple silicon")
  execFileSync(
    "uv",
    [
      "run",
      "--quiet",
      "--no-project",
      "--python",
      "3.12",
      "--with",
      "mlx==0.32.5",
      "--with",
      "numpy==2.5.5",
      "--with",
      "scipy==1.18.1",
      "python",
      "-B",
      "asset-library/pipeline/skintokens/shoulders.py",
      folder,
    ],
    { stdio: "inherit" },
  )
}

async function score(data: ReturnType<typeof inputs>, run: (dir: string) => void | Promise<void>) {
  const folder = await mkdtemp(join(tmpdir(), "d20-shoulders-"))
  try {
    for (const [file, contents] of Object.entries(data.files)) await writeFile(join(folder, file), contents)
    await run(folder)
    const result = JSON.parse(await readFile(join(folder, "result.json"), "utf8")) as Receipt["result"]
    const patch = await readFile(join(folder, "patch.f32"))
    if (!result || (result.seed === null) !== (patch.length === 0)) throw new Error("Incomplete SkinTokens result")
    return { hash: data.hash, result, patch: gzipSync(patch).toString("base64") }
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

// A cached delta is valid only for this exact mesh, skeleton, bind, input
// weights and sampled clips. No scene, texture or clip is imported from ML.
function apply(data: ReturnType<typeof inputs>, encoded: string) {
  const buffer = gunzipSync(Buffer.from(encoded, "base64"), { maxOutputLength: data.vertices.byteLength })
  if (!buffer.length || buffer.length % 36) throw new Error("Invalid shoulder patch")
  const values = new Float32Array(buffer.buffer, buffer.byteOffset, buffer.length / 4)
  for (let k = 0; k < values.length; k += 9) {
    const i = values[k]
    const part = data.rows.find((r) => i >= r.start && i < r.start + r.w.getCount())
    if (!part || data.vertices[i * 12 + 11] || !Number.isInteger(i) || (k > 0 && i <= values[k - 9]))
      throw new Error("Invalid vertex")
    const j = Array.from(values.subarray(k + 1, k + 5)),
      w = Array.from(values.subarray(k + 5, k + 9))
    const at = i - part.start
    const old = part.j.getElement(at, []).filter((_, n) => data.vertices[i * 12 + 7 + n] > 0)
    const valid = ["Left", "Right"].some((side) => {
      const arm = [side + "Shoulder", side + "Arm", side + "ArmHalf"]
      return (
        old.some((n) => arm.includes(data.names[n])) &&
        [...old, ...j].every((n) => Number.isInteger(n) && [...arm, "Spine1", "Spine2"].includes(data.names[n]))
      )
    })
    if (!valid || !w.every((x) => x >= 0 && x <= 1) || Math.abs(w.reduce((a, b) => a + b, 0) - 1) > 1e-5)
      throw new Error("Unsafe shoulder weights")
    part.j.setElement(at, j)
    part.w.setElement(at, w)
  }
  return values.length / 9
}

export async function fitShoulders(
  dir: string,
  brief: Brief,
  run: (folder: string) => void | Promise<void> = runLocal,
) {
  const file = join(dir, receipt)
  if (!humanoid(brief) || !existsSync(file)) return
  try {
    const saved: Receipt = JSON.parse(await readFile(file, "utf8"))
    if (saved.id !== basename(dir)) return
    // Discard this separate document on any failure. The original on disk
    // is also the source for the comparison version.
    const doc = await readUnpacked(await gltfIO(), join(dir, "lod0.glb"))
    const data = inputs(doc)
    const cached = saved.hash === data.hash
    const chosen = cached ? saved : { id: saved.id, ...(await score(data, run)) }
    const changed = chosen.result?.seed != null ? apply(data, chosen.patch!) : 0
    if (!cached) {
      await writeFile(file + ".tmp", JSON.stringify(chosen, null, 2) + "\n")
      await rename(file + ".tmp", file)
    }
    if (!changed) {
      console.log("SkinTokens kept the original shoulders")
      return
    }
    console.log(`SkinTokens seed ${chosen.result!.seed}, ${changed} shoulder vertices${cached ? " (cached)" : ""}`)
    return doc
  } catch (error) {
    console.warn("Keeping the original shoulders. SkinTokens failed:", error)
    return
  }
}

// A local trial is omitted by assets:sync. Never overwrite an existing id.
export async function saveOriginal(
  dir: string,
  figure: Figure,
  originalWeights: string,
  thin: (folder: string) => Promise<Figure["lods"]>,
) {
  const target = dir + "-original-shoulders"
  if (existsSync(target)) return
  const staging = await mkdtemp(join(dir, "shoulder-comparison-"))
  try {
    const id = basename(target)
    const name = figure.name + " (Original shoulders)"
    const lods = await thin(staging)
    await copyFile(join(dir, "front.webp"), join(staging, "front.webp"))
    const base = { id, name, cast: [], party: false, compareLabel: "Original shoulders" }
    const trial = {
      ...figure,
      ...base,
      thumb: undefined,
      previous: undefined,
      lods,
      rig: { ...figure.rig, weights: originalWeights },
    }
    await writeFile(
      join(staging, "character.json"),
      JSON.stringify({ ...base, trialOf: figure.id, customBuild: "../../README.md" }, null, 2) + "\n",
    )
    await writeFile(join(staging, "figure.json"), JSON.stringify(trial, null, 2) + "\n")
    await rename(staging, target)
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}
