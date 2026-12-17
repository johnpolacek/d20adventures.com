// Optional Hi3D path. Everything here runs offline, including the two inspection steps.
import { createHash } from "node:crypto"
import { readFile, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { compactPrimitive } from "@gltf-transform/functions"
import { MeshoptSimplifier } from "meshoptimizer"
import sharp from "sharp"
import { Vector3 } from "three"
import { gltfIO } from "./gltf"
import { handSections } from "./handcheck"

export const modes = {
  quality: { resolution: "2048quality", faces: 2_000_000, cost: 2.1 },
  master: { resolution: "2048master", faces: 5_000_000, cost: 9.1 },
}
export type HeroMode = keyof typeof modes
export const angles = ["front", "back", "left", "right"] as const
export const fingerPrompt = "Four fingers and one thumb on each hand. Keep the ring finger nearly as thick as the middle finger. One nail on the back of each exposed fingertip, including each thumb."
export function heroPrompt(angle: (typeof angles)[number]) {
  return `One single orthographic full body portrait from the ${angle} of the person. ${angle === "front" ? "Fill the height with a small margin at the head and soles." : "Match the front portrait exactly in pose, scale, head and sole margins, silhouette and costume."} Rotate only the camera. Left and right are the person's own sides. Flat diffuse light, clean plain grey background. Show open empty hands, palms facing forward, wrists straight, thumbs away from the palms, fingers extended and gently spread with visible background in each gap in front and back views. ${fingerPrompt} Keep the cuffs back from the palms. Preserve the finger lengths, nails, pads and knuckles across views.`
}

export async function digest(file: string) {
  return createHash("sha256")
    .update(await readFile(file))
    .digest("hex")
}

export async function references(dir: string, mode: HeroMode, preview = false) {
  if (!Object.hasOwn(modes, mode)) throw new Error("heroHands must be quality or master")
  const hash = createHash("sha256").update(mode)
  const seen = new Set<string>()
  const layers: { input: Buffer; left: number; top: number }[] = []
  let size = ""
  for (const [i, angle] of angles.entries()) {
    const file = `${dir}/apose-${angle}.png`
    const bytes = await readFile(file)
    const { width, height } = await sharp(bytes).metadata()
    if (!width || !height || height < 1536 || width >= height || (size && size !== width + "x" + height))
      throw new Error("Use four matching portrait canvases at least 1536 px tall")
    size = width + "x" + height
    const key = createHash("sha256").update(bytes).digest("hex")
    if (seen.has(key)) throw new Error("Duplicate hero view " + angle)
    seen.add(key)
    hash.update(key)
    if (preview) {
      // Keep the arm span full width. Most hands fall between chest and mid thigh.
      const input = await sharp(bytes)
        .extract({ left: 0, top: Math.floor(height * 0.31), width, height: Math.floor(height * 0.37) })
        .png()
        .toBuffer()
      layers.push({ input, left: (i % 2) * width, top: Math.floor(i / 2) * Math.floor(height * 0.37) })
      if (i === 3)
        await sharp({ create: { width: 2 * width, height: 2 * Math.floor(height * 0.37), channels: 3, background: "#808080" } })
          .composite(layers)
          .webp({ quality: 96 })
          .toFile(dir + "/hand-views.webp")
    }
  }
  return hash.digest("hex")
}

type Guide = { left: number[]; right: number[]; head: number[] }
export function protection(coords: Float32Array, guide: Guide) {
  for (const [row, n] of [
    [guide.left, 6],
    [guide.right, 6],
    [guide.head, 4],
  ] as const)
    if (!Array.isArray(row) || row.length !== n || !row.every(Number.isFinite)) throw new Error("Invalid hand or head guide")
  const head = new Vector3().fromArray(guide.head)
  const radius = guide.head[3]
  if (radius <= 0) throw new Error("Head radius must be positive")
  const axes = [guide.left, guide.right].map((row) => {
    const wrist = new Vector3().fromArray(row)
    const dir = new Vector3().fromArray(row, 3).sub(wrist)
    const length = dir.length()
    if (!length) throw new Error("Zero length hand guide")
    return { wrist, dir: dir.normalize(), length }
  })
  const lock = new Uint8Array(coords.length / 3)
  const p = new Vector3(),
    offset = new Vector3()
  const counts = [0, 0, 0]
  for (let i = 0; i < lock.length; i++) {
    p.fromArray(coords, i * 3)
    if (p.distanceToSquared(head) < radius ** 2) {
      lock[i] = 1
      counts[2]++
    }
    for (let k = 0; k < 2; k++) {
      const { wrist, dir, length } = axes[k]
      offset.subVectors(p, wrist).divideScalar(length)
      const t = offset.dot(dir)
      if (t >= -0.06 && t < 1.16 && offset.lengthSq() - t * t < 0.55 ** 2) {
        if (lock[i]) throw new Error("Overlapping detail guides")
        lock[i] = 1
        counts[k]++
      }
    }
  }
  if (counts.some((n) => n < 100)) throw new Error("Guide missed the surface")
  return { lock, counts }
}

export async function reduceHero(file: string, out: string, guide: Guide, target = 200_000) {
  if (resolve(file) === resolve(out)) throw new Error("Keep the raw source")
  const io = await gltfIO()
  const doc = await io.read(file)
  const parts = doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
  const prim = parts[0]
  const xyz = prim?.getAttribute("POSITION")?.getArray()
  const uv = prim?.getAttribute("TEXCOORD_0")?.getArray()
  if (
    parts.length !== 1 ||
    doc.getRoot().listSkins().length ||
    !prim.getIndices() ||
    !(xyz instanceof Float32Array) ||
    !(uv instanceof Float32Array)
  )
    throw new Error("Expected one indexed, unrigged Hi3D surface with float positions and UVs")
  const { lock, counts } = protection(xyz, guide)
  const src = prim.getIndices()!
  const indices = Uint32Array.from(src.getArray()!)
  await MeshoptSimplifier.ready
  // On a multi-million-face source the protected regions alone can exceed
  // the final budget. Keep an intermediate surface at 3x before locking.
  const simplify = (src: Uint32Array, cap: number, pins: Uint8Array | null) =>
    MeshoptSimplifier.simplifyWithAttributes(src, xyz, 3, uv, 2, [0.1, 0.1], pins, 3 * cap, 0.02, ["PreserveFolds"])
  const [dense, firstError] = indices.length > target * 9 ? simplify(indices, target * 3, null) : [indices, 0]
  const active = new Uint8Array(lock.length)
  for (const v of dense) active[v] = lock[v]
  const [result, error] = simplify(dense, target, active)
  if (result.length > 3 * target * 1.05) throw new Error("Could not reach the triangle budget with the head and hands locked")
  const kept = new Uint8Array(lock.length)
  for (const v of result) kept[v] = 1
  if (active.some((locked, i) => locked && !kept[i])) throw new Error("Lost protected detail")
  src.setArray(result.slice())
  compactPrimitive(prim)
  await io.write(out, doc)
  return {
    before: indices.length / 3,
    intermediate: dense.length / 3,
    after: result.length / 3,
    originalDetail: counts,
    locked: active.reduce((a, b) => a + b, 0),
    firstError,
    error,
  }
}

export async function prepare(dir: string) {
  const raw = dir + "/pilot/model.glb"
  const out = dir + "/pilot/hero.glb"
  const guide: Guide = JSON.parse(await readFile(dir + "/hand-guide.json", "utf8"))
  const report = await reduceHero(raw, out, guide)
  const sections = async (row: number[]) => {
    const start = new Vector3().fromArray(row),
      end = new Vector3().fromArray(row, 3)
    return { before: await handSections(raw, start, end), after: await handSections(out, start, end) }
  }
  const review = {
    ...report,
    left: await sections(guide.left),
    right: await sections(guide.right),
    raw: await digest(raw),
    mesh: await digest(out),
  }
  for (const side of [review.left, review.right]) {
    if (side.before.some((row, i) => row.branches !== side.after[i].branches))
      console.warn("Finger section counts changed during reduction. Inspect the marked hand before rigging.")
  }
  await writeFile(dir + "/pilot/hand-review.json", JSON.stringify(review, null, 2) + "\n")
  return review
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir, step] = process.argv.slice(2)
  if (!dir || !["views", "mesh"].includes(step)) throw new Error("hero-hands.ts <figure folder> views|mesh")
  const run = async () => {
    const { heroHands } = JSON.parse(await readFile(dir + "/character.json", "utf8"))
    if (step === "views")
      console.log(
        "Inspect hand-views.webp and all four full views before using --views=" + (await references(dir, heroHands, true)),
      )
    else {
      const result = await prepare(dir)
      console.table(result.left.after)
      console.table(result.right.after)
      console.log("Inspect both meshes and pilot/hand-review.json before using --mesh=" + result.mesh)
    }
  }
  run().catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
}
