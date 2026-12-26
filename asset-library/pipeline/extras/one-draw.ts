// A figure's pieces made one: its body, hands, gear and cloth share one picture, so the whole person is one draw. Only for the
// lighter levels, lod1 and lod2. lod0 keeps its pieces. moves.ts does it to every figure it packs. For figures already on the shelf:
//   pnpm exec tsx asset-library/pipeline/extras/one-draw.ts <id ...>
// It also writes the new sizes into figure.json and build/README.md. A level that is one piece already is left as it is.
//
// Every piece keeps its picture at the size it had, with its edge carried on round it, so the far, small copies a GPU makes
// of the picture do not mix neighbours. Points, normals and weights are not touched.
import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { readFile, stat, writeFile } from "node:fs/promises"
import { pathToFileURL } from "node:url"
import type { Accessor, Document, Material, Texture } from "@gltf-transform/core"
import { joinPrimitives, prune } from "@gltf-transform/functions"
import sharp from "sharp"
import { gltfIO } from "../gltf"

// Rounds the edge of each piece, in dots of the colour picture.
const RIM = 16
// The slopes are drawn at half the size of the colour, and the shine at a quarter.
const SLOTS = [
  { share: 1, quality: 92, of: (m: Material) => m.getBaseColorTexture() },
  { share: 2, quality: 94, of: (m: Material) => m.getNormalTexture() },
  { share: 4, quality: 92, of: (m: Material) => m.getMetallicRoughnessTexture() },
]
type Piece = { name: string; points: number; corners: number }
type Tile = { material: Material; size: number; x: number; y: number }

// Where squares of these sizes go in the smallest picture that holds them.
export function pack(sizes: number[]) {
  const order = sizes.map((size, i) => ({ size, i })).sort((a, b) => b.size - a.size)
  const total = sizes.reduce((n, s) => n + s, 0)
  let best: { width: number; height: number; at: { x: number; y: number }[] } | undefined
  const edges = new Set([0])
  for (const s of sizes) for (const e of [...edges]) edges.add(e + s)
  for (const width of edges) {
    if (width < order[0].size || width > total) continue
    const put: { x: number; y: number; size: number; i: number }[] = []
    for (const { size, i } of order) {
      const spots = [{ x: 0, y: 0 }, ...put.flatMap((p) => [{ x: p.x + p.size, y: p.y }, { x: p.x, y: p.y + p.size }, { x: 0, y: p.y + p.size }, { x: p.x + p.size, y: 0 }])]
      const spot = spots
        .filter((s) => s.x + size <= width && put.every((p) => s.x + size <= p.x || p.x + p.size <= s.x || s.y + size <= p.y || p.y + p.size <= s.y))
        .sort((a, b) => a.y - b.y || a.x - b.x)[0]
      put.push({ ...spot, size, i })
    }
    const height = Math.max(...put.map((p) => p.y + p.size))
    const longest = Math.max(width, height)
    if (!best || width * height < best.width * best.height || (width * height === best.width * best.height && longest < Math.max(best.width, best.height)))
      best = { width, height, at: put.sort((a, b) => a.i - b.i).map(({ x, y }) => ({ x, y })) }
  }
  if (!best) throw new Error("nothing to pack")
  return best
}

const image = (t: Texture) => {
  const bytes = t.getImage()
  if (!bytes) throw new Error("a picture is empty")
  return bytes
}
const across = async (t: Texture) => {
  const { width, height, hasAlpha } = await sharp(image(t)).metadata()
  if (!width || width !== height || hasAlpha) throw new Error(`a picture is ${width} by ${height}${hasAlpha ? " and see-through" : ""}`)
  return width
}

// Whether the pieces of a level can be one: each plain, solid and lit alike. An eye or a face that moves is told by its name.
function why(m: Material, first: Material) {
  if (/^(eye|lid|face-card)$/.test(m.getName())) return "has a face that moves"
  const like = (n: Material) => JSON.stringify([n.getBaseColorFactor(), n.getRoughnessFactor(), n.getMetallicFactor(), n.getNormalScale(), n.getEmissiveFactor(), n.getDoubleSided(), n.getOcclusionStrength(), !!n.getOcclusionTexture()])
  if (like(m) !== like(first)) return "is lit in another way"
  if (m.getAlphaMode() !== "OPAQUE" || m.listExtensions().length || m.getEmissiveTexture()) return "is not plain and solid"
  if (SLOTS.some((s) => !s.of(m))) return "lacks a picture"
  const shade = m.getOcclusionTexture()
  if (shade && !Buffer.from(image(shade)).equals(Buffer.from(image(m.getMetallicRoughnessTexture() as Texture)))) return "has shade of its own"
  return null
}

export async function oneDraw(doc: Document): Promise<string | null> {
  const nodes = doc.getRoot().listNodes().filter((n) => n.getMesh())
  const mesh = nodes[0]?.getMesh()
  if (nodes.length !== 1 || !mesh) return `${nodes.length} meshes`
  const prims = mesh.listPrimitives()
  if (prims.length === 1) return "one piece already"
  const materials = [...new Set(prims.map((p) => p.getMaterial()))] as Material[]
  for (const m of materials) {
    const no = m ? why(m, materials[0]) : "has no material"
    if (no) return `${m?.getName()} ${no}`
  }
  // As large as its sharpest picture needs.
  const sizes = await Promise.all(materials.map(async (m) => Math.max(...(await Promise.all(SLOTS.map(async (s) => s.share * (await across(s.of(m) as Texture))))))))
  const { width, height, at } = pack(sizes.map((s) => s + 2 * RIM))
  const tiles: Tile[] = materials.map((material, i) => ({ material, size: sizes[i], x: at[i].x + RIM, y: at[i].y + RIM }))

  const whole = materials[0]
  const drawn = await Promise.all(
    SLOTS.map(async ({ share, quality, of }) => {
      const parts = await Promise.all(
        tiles.map(async (t) => {
          const size = t.size / share, rim = RIM / share
          const flat = await sharp(image(of(t.material) as Texture)).resize(size, size, { kernel: "cubic" }).toColourspace("srgb").raw().toBuffer()
          const input = await sharp(flat, { raw: { width: size, height: size, channels: 3 } }).extend({ top: rim, bottom: rim, left: rim, right: rim, extendWith: "copy" }).raw().toBuffer()
          return { input, raw: { width: size + 2 * rim, height: size + 2 * rim, channels: 3 as const }, left: t.x / share - rim, top: t.y / share - rim }
        })
      )
      const ground = share === 2 ? { r: 128, g: 128, b: 255 } : { r: 128, g: 128, b: 128 }
      return sharp({ create: { width: width / share, height: height / share, channels: 3, background: ground } }).composite(parts).removeAlpha().webp({ quality, smartSubsample: true, effort: 6 }).toBuffer()
    })
  )

  for (const prim of prims) {
    const tile = tiles.find((t) => t.material === prim.getMaterial()) as Tile
    const from = prim.getAttribute("TEXCOORD_0")
    if (!from) return "a piece has no place in its picture"
    const to = new Uint16Array(from.getCount() * 2)
    for (let i = 0; i < from.getCount(); i++) {
      const [u, v] = from.getElement(i, [0, 0])
      const over = RIM / 2 / tile.size // a thing cut out close may reach a dot or two past its picture, which the rim carries on
      if (Math.min(u, v) < -over || Math.max(u, v) > 1 + over) return `${prim.getMaterial()?.getName()} repeats its picture`
      to[2 * i] = Math.round((65535 * (tile.x + u * tile.size)) / width)
      to[2 * i + 1] = Math.round((65535 * (tile.y + v * tile.size)) / height)
    }
    prim.setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setNormalized(true).setArray(to).setBuffer(doc.getRoot().listBuffers()[0]))
  }
  SLOTS.forEach(({ of }, i) => (of(whole) as Texture).setImage(new Uint8Array(drawn[i])).setMimeType("image/webp"))
  if (whole.getOcclusionTexture()) whole.setOcclusionTexture(whole.getMetallicRoughnessTexture())
  const names = prims.map((p) => p.getMaterial()?.getName() ?? "")
  for (const prim of prims) prim.setMaterial(whole)
  whole.setName("person")
  const joined = joinPrimitives(prims)
  // Where each piece lies, for `apart`.
  const pieces: Piece[] = prims.map((p, i) => ({ name: names[i], points: p.getAttribute("POSITION")?.getCount() ?? 0, corners: p.getIndices()?.getCount() ?? 0 }))
  if (joined.getAttribute("POSITION")?.getCount() !== pieces.reduce((n, p) => n + p.points, 0)) throw new Error("the pieces were joined with points added or lost")
  joined.setExtras({ pieces })
  for (const prim of prims) {
    mesh.removePrimitive(prim)
    prim.dispose()
  }
  mesh.addPrimitive(joined)
  await doc.transform(prune({ keepLeaves: true, keepSolidTextures: true, keepAttributes: true }))
  return null
}

// The pieces of a level made one, each its own again with its own name, for a check that looks at the body or the hands alone
// (weaponcheck, legcheck, armcheck). They keep the shared picture. Any other model is left as it is.
export function apart(doc: Document) {
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const pieces = prim.getExtras().pieces as Piece[] | undefined
    const index = prim.getIndices()
    if (!pieces || !index) continue
    const buffer = doc.getRoot().listBuffers()[0]
    let point = 0, corner = 0
    for (const { name, points, corners } of pieces) {
      const first = point
      const own = doc.createPrimitive().setMaterial((prim.getMaterial() as Material).clone().setName(name))
      own.setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(corners).map((_, i) => index.getScalar(corner + i) - first)).setBuffer(buffer))
      for (const semantic of prim.listSemantics()) {
        const all = prim.getAttribute(semantic) as Accessor
        const size = all.getElementSize()
        own.setAttribute(semantic, all.clone().setArray((all.getArray() as Float32Array).slice(first * size, (first + points) * size)))
      }
      mesh.addPrimitive(own)
      point += points
      corner += corners
    }
    mesh.removePrimitive(prim)
  }
  return doc
}

export async function oneDrawFile(file: string) {
  const io = await gltfIO()
  const doc = await io.read(file)
  const no = await oneDraw(doc)
  if (!no) await io.write(file, doc)
  return no
}

async function main() {
  for (const id of process.argv.slice(2)) {
    const folder = `asset-library/characters/${id}`
    const figure = JSON.parse(await readFile(`${folder}/figure.json`, "utf8")) as { lods: { file: string; megabytes: number }[] }
    const about = `${folder}/build/README.md`
    let readme = existsSync(about) ? await readFile(about, "utf8") : ""
    let changed = false
    for (const level of [1, 2]) {
      const file = `${folder}/lod${level}.glb`
      const before = (await stat(file)).size
      const no = await oneDrawFile(file)
      const bytes = await readFile(file)
      console.log(`${id} lod${level}: ${no ?? `one draw, ${(before / 1e3).toFixed(0)} to ${(bytes.length / 1e3).toFixed(0)} KB`}`)
      if (no) continue
      changed = true
      const size = (bytes.length / 1e6).toFixed(2)
      const lod = figure.lods.find((l) => l.file === `lod${level}.glb`)
      if (lod) lod.megabytes = Number(size)
      readme = readme.replace(new RegExp(`(\\| \`lod${level}\\.glb\` \\| [\\d,]+ \\| )[\\d.]+( MB \\| \\d+ \\| \`)[0-9a-f]{64}`), `$1${size}$2${createHash("sha256").update(bytes).digest("hex")}`)
    }
    if (!changed) continue
    await writeFile(`${folder}/figure.json`, `${JSON.stringify(figure, null, 2)}\n`)
    if (readme) await writeFile(about, readme)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) void main()
