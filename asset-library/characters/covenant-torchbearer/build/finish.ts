// The rigged levels made ready for moves.ts: the cloth dyed darker, and the mask kept whole at the level the game shows close.
//   PERSON=<person.json> PERSON_WORK=<work> pnpm exec tsx finish.ts      after beside.py
// In person.json, "dye": { "cloth": 0.62, "gloves": 0.8 } is how much of its brightness each keeps. Eyes (keep<level>.png, from
// eyes.py), wood, metal and anything dyed red stay as they are.
import { readFile } from "node:fs/promises"
import { simplifyPrimitive, weldPrimitive } from "@gltf-transform/functions"
import { MeshoptSimplifier } from "meshoptimizer"
import sharp from "sharp"
import { gltfIO, readUnpacked } from "../../../pipeline/gltf"

// moves.ts thins a "gear-" part to 3,000 and 900 triangles, which breaks the rim of the mask and its eye holes.
const MASK = [6000, 4000]
const step = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a)))

async function main() {
  const work = process.env.PERSON_WORK
  const { dye } = JSON.parse(await readFile(process.env.PERSON ?? "", "utf8")) as { dye: { cloth: number; gloves: number } }
  const io = await gltfIO()
  await MeshoptSimplifier.ready
  for (const level of [0, 1, 2]) {
    const doc = await readUnpacked(io, `${work}/raw${level}.glb`)
    for (const material of doc.getRoot().listMaterials()) {
      const name = material.getName()
      const keep = name === "person" || name.startsWith("cloth-") ? dye.cloth : name.startsWith("hand-card") ? dye.gloves : 1
      const texture = material.getBaseColorTexture()
      const image = texture?.getImage()
      if (keep === 1 || !texture || !image) continue
      const { data, info } = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true })
      const saved = name === "person" ? await sharp(`${work}/keep${level}.png`).resize(info.width, info.height).greyscale().raw().toBuffer() : null
      for (let i = 0; i < info.width * info.height; i++) {
        const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]]
        const red = name === "person" ? step((r - (g + b) / 2) / Math.max(r, 14), 0.2, 0.32) : 0
        const by = 1 - (1 - keep) * (1 - Math.max(red, (saved?.[i] ?? 0) / 255))
        for (let c = 0; c < 3; c++) data[i * 3 + c] = Math.round(data[i * 3 + c] * by)
      }
      const png = sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } })
      const webp = texture.getMimeType() === "image/webp"
      texture.setImage(new Uint8Array(await (webp ? png.webp({ quality: 90 }) : texture.getMimeType() === "image/jpeg" ? png.jpeg({ quality: 93 }) : png.png()).toBuffer()))
    }
    if (level < 2)
      for (const p of doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) {
        const material = p.getMaterial()
        if (material?.getName() !== "gear-mask") continue
        weldPrimitive(p)
        simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: (MASK[level] * 3) / (p.getIndices()?.getCount() ?? 1), error: 0.001, lockBorder: false })
        material.setName("worn-mask")
        console.log(`mask at level ${level}:`, (p.getIndices()?.getCount() ?? 0) / 3, "triangles")
      }
    await io.write(`${work}/raw${level}.glb`, doc)
  }
}

void main()
