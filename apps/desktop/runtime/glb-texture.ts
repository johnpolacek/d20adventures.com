// Pure Node glTF 2.0 binary (GLB) texture inspector and lossless image replacer.
// Replaces BaseColor image bytes in place without touching meshes, skeletons, skin weights, or animation clips.

const GLB_MAGIC = 0x46546c67 // "glTF"
const CHUNK_JSON = 0x4e4f534a // "JSON"
const CHUNK_BIN = 0x004e4942 // "BIN\0"

type GltfTexture = {
  source?: number
  extensions?: { EXT_texture_webp?: { source?: number }; [k: string]: unknown }
  [k: string]: unknown
}
type GltfMaterial = {
  pbrMetallicRoughness?: {
    baseColorTexture?: { index: number }
    metallicRoughnessTexture?: { index: number }
  }
}
type GltfImage = {
  bufferView?: number
  mimeType?: string
  name?: string
  [k: string]: unknown
}
type GltfMeshoptBufferView = {
  buffer: number
  byteOffset?: number
  byteLength: number
  byteStride: number
  count: number
  mode: string
  filter?: string
}
type GltfBufferView = {
  buffer: number
  byteOffset?: number
  byteLength: number
  byteStride?: number
  target?: number
  extensions?: { EXT_meshopt_compression?: GltfMeshoptBufferView; [k: string]: unknown }
}
type GltfRoot = {
  buffers?: { byteLength: number; [k: string]: unknown }[]
  bufferViews?: GltfBufferView[]
  images?: GltfImage[]
  textures?: GltfTexture[]
  materials?: GltfMaterial[]
  extensionsUsed?: string[]
  extensionsRequired?: string[]
  [k: string]: unknown
}

function parseGlb(glb: Buffer): { json: GltfRoot; bin: Buffer } {
  if (glb.length < 20 || glb.readUInt32LE(0) !== GLB_MAGIC || glb.readUInt32LE(4) !== 2) {
    throw new Error("Input is not a valid glTF 2.0 binary (GLB).")
  }
  const totalLen = glb.readUInt32LE(8)
  if (totalLen > glb.length) throw new Error("GLB header length exceeds buffer size.")
  let offset = 12
  let json: GltfRoot | null = null
  let bin: Buffer = Buffer.alloc(0)
  while (offset + 8 <= totalLen) {
    const chunkLen = glb.readUInt32LE(offset)
    const chunkType = glb.readUInt32LE(offset + 4)
    const start = offset + 8
    const end = start + chunkLen
    if (end > totalLen) throw new Error("GLB chunk exceeds file bounds.")
    if (chunkType === CHUNK_JSON) {
      json = JSON.parse(glb.subarray(start, end).toString("utf8")) as GltfRoot
    } else if (chunkType === CHUNK_BIN) {
      bin = Buffer.from(glb.subarray(start, end))
    }
    offset = end
  }
  if (!json) throw new Error("GLB is missing its JSON chunk.")
  return { json, bin }
}

function textureImageIndex(tex: GltfTexture | undefined): number | null {
  if (!tex) return null
  const webpSrc = tex.extensions?.EXT_texture_webp?.source
  if (typeof webpSrc === "number") return webpSrc
  return typeof tex.source === "number" ? tex.source : null
}

export type GlbMaterialImages = {
  /** Unique image indices referenced as pbrMetallicRoughness.baseColorTexture. */
  baseColorIndices: number[]
  /** Map from baseColor image index -> matching material's metallicRoughness image index (if any). */
  metallicRoughnessByBase: Record<number, number>
  /** All embedded image indices in the GLB (for downscaling/WebP compression on sculpted lod0/lod1). */
  allImageIndices: number[]
}

/** Finds every BaseColor image index in a GLB and pairs it with its material's metallicRoughness image (if present). */
export function inspectGlbBaseColors(glb: Buffer): GlbMaterialImages {
  const { json } = parseGlb(glb)
  const textures = json.textures ?? []
  const baseSet = new Set<number>()
  const mrMap: Record<number, number> = {}
  for (const mat of json.materials ?? []) {
    const pbr = mat.pbrMetallicRoughness
    if (!pbr?.baseColorTexture) continue
    const baseIdx = textureImageIndex(textures[pbr.baseColorTexture.index])
    if (baseIdx === null) continue
    baseSet.add(baseIdx)
    if (pbr.metallicRoughnessTexture) {
      const mrIdx = textureImageIndex(textures[pbr.metallicRoughnessTexture.index])
      if (mrIdx !== null) mrMap[baseIdx] = mrIdx
    }
  }
  const allImageIndices = (json.images ?? []).map((img, i) => (typeof img.bufferView === "number" ? i : -1)).filter((i) => i >= 0)
  return { baseColorIndices: [...baseSet], metallicRoughnessByBase: mrMap, allImageIndices }
}

/** Extracts the raw encoded bytes and mimeType of an image at `imageIndex` inside a GLB. */
export function extractGlbImage(glb: Buffer, imageIndex: number): { bytes: Buffer; mimeType: string } | null {
  const { json, bin } = parseGlb(glb)
  const img = json.images?.[imageIndex]
  if (!img || typeof img.bufferView !== "number") return null
  const view = json.bufferViews?.[img.bufferView]
  if (!view) return null
  const start = view.byteOffset ?? 0
  return {
    bytes: Buffer.from(bin.subarray(start, start + view.byteLength)),
    mimeType: img.mimeType ?? "application/octet-stream",
  }
}

const pad4 = (len: number) => (4 - (len % 4)) % 4

/**
 * Replaces one or more embedded image buffers in a GLB while leaving every mesh, skeleton, skin weight,
 * and animation track completely intact. Appends new bufferViews to the BIN chunk and rewrites the GLB header.
 */
export function replaceGlbImages(
  glb: Buffer,
  replacements: Map<number, { bytes: Buffer; mimeType: "image/webp" | "image/png" }>
): Buffer {
  if (!replacements.size) return glb
  const { json, bin } = parseGlb(glb)
  const images = json.images ?? []
  const bufferViews = json.bufferViews ?? []
  const buffers = json.buffers ?? [{ byteLength: bin.length }]
  const textures = json.textures ?? []

  // Collect untouched bufferViews + appended replacement image bytes cleanly (rebuilding the BIN chunk drops orphaned old image bytes so the output GLB stays compact!).
  const replacedViews = new Set<number>()
  for (const [imgIdx] of replacements) {
    const bv = images[imgIdx]?.bufferView
    if (typeof bv === "number") replacedViews.add(bv)
  }

  // Only drop a replaced bufferView if NO other non-replaced image or accessor shares it.
  const sharedViews = new Set<number>()
  for (const acc of (json.accessors as { bufferView?: number; sparse?: { indices?: { bufferView?: number }; values?: { bufferView?: number } } }[] | undefined) ?? []) {
    if (typeof acc.bufferView === "number") sharedViews.add(acc.bufferView)
    if (typeof acc.sparse?.indices?.bufferView === "number") sharedViews.add(acc.sparse.indices.bufferView)
    if (typeof acc.sparse?.values?.bufferView === "number") sharedViews.add(acc.sparse.values.bufferView)
  }
  for (let i = 0; i < images.length; i++) {
    if (!replacements.has(i) && typeof images[i]?.bufferView === "number") sharedViews.add(images[i].bufferView!)
  }

  const chunks: Buffer[] = []
  let binLen = 0
  const appendBytes = (data: Buffer) => {
    const byteOffset = binLen
    chunks.push(data)
    binLen += data.length
    const pad = pad4(data.length)
    if (pad) {
      chunks.push(Buffer.alloc(pad, 0))
      binLen += pad
    }
    return { byteOffset, byteLength: data.length }
  }

  // Repack existing non-dropped bufferViews in order so no stale unreferenced multi-MB image remains.
  // EXT_meshopt_compression views store their compressed payload in extensions.EXT_meshopt_compression (buffer 0)
  // while their top-level buffer/byteOffset/byteLength point into a virtual fallback buffer (buffer 1).
  const nextViews: GltfBufferView[] = bufferViews.map((bv, idx) => {
    if (replacedViews.has(idx) && !sharedViews.has(idx)) {
      return { ...bv, byteOffset: 0, byteLength: 0 }
    }
    const meshopt = bv.extensions?.EXT_meshopt_compression
    if (meshopt) {
      if (meshopt.buffer !== 0) return bv
      const start = meshopt.byteOffset ?? 0
      const slice = bin.subarray(start, start + meshopt.byteLength)
      const { byteOffset, byteLength } = appendBytes(slice)
      return { ...bv, extensions: { ...bv.extensions, EXT_meshopt_compression: { ...meshopt, byteOffset, byteLength } } }
    }
    if (bv.buffer !== 0) return bv
    const start = bv.byteOffset ?? 0
    const slice = bin.subarray(start, start + bv.byteLength)
    const { byteOffset, byteLength } = appendBytes(slice)
    return { ...bv, byteOffset, byteLength }
  })

  let anyWebp = false
  for (const [imgIdx, rep] of replacements) {
    const img = images[imgIdx]
    if (!img) throw new Error(`GLB has no image at index ${imgIdx}.`)
    const { byteOffset, byteLength } = appendBytes(rep.bytes)
    const viewIdx = typeof img.bufferView === "number" && !sharedViews.has(img.bufferView) ? img.bufferView : nextViews.length
    const nextView: GltfBufferView = { buffer: 0, byteOffset, byteLength }
    if (viewIdx === nextViews.length) nextViews.push(nextView)
    else nextViews[viewIdx] = nextView
    img.bufferView = viewIdx
    img.mimeType = rep.mimeType
    if (rep.mimeType === "image/webp") anyWebp = true
    for (const tex of textures) {
      if (textureImageIndex(tex) !== imgIdx) continue
      if (rep.mimeType === "image/webp") {
        tex.extensions = { ...(tex.extensions ?? {}), EXT_texture_webp: { source: imgIdx } }
      } else {
        tex.source = imgIdx
        if (tex.extensions?.EXT_texture_webp) {
          const { EXT_texture_webp: _drop, ...rest } = tex.extensions
          if (Object.keys(rest).length) tex.extensions = rest
          else delete tex.extensions
        }
      }
    }
  }

  if (anyWebp) {
    json.extensionsUsed = [...new Set([...(json.extensionsUsed ?? []), "EXT_texture_webp"])]
  }
  json.bufferViews = nextViews
  buffers[0] = { ...buffers[0], byteLength: binLen }
  json.buffers = buffers

  const rawJson = Buffer.from(JSON.stringify(json), "utf8")
  const jsonPad = pad4(rawJson.length)
  const jsonChunk = jsonPad ? Buffer.concat([rawJson, Buffer.alloc(jsonPad, 0x20)]) : rawJson
  const binChunk = Buffer.concat(chunks)

  const header = Buffer.alloc(12)
  header.writeUInt32LE(GLB_MAGIC, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8)

  const jsonHead = Buffer.alloc(8)
  jsonHead.writeUInt32LE(jsonChunk.length, 0)
  jsonHead.writeUInt32LE(CHUNK_JSON, 4)

  const binHead = Buffer.alloc(8)
  binHead.writeUInt32LE(binChunk.length, 0)
  binHead.writeUInt32LE(CHUNK_BIN, 4)

  return Buffer.concat([header, jsonHead, jsonChunk, binHead, binChunk])
}

/**
 * Losslessly renames animation clips inside a GLB's JSON chunk (e.g. mapping Hyper3D stock animation IDs to
 * game clip names like "Idle", "Walk", "Swing", "Shoot") and returns the updated GLB and final clip names.
 */
export function renameGlbAnimations(glb: Buffer, stockToRole: Record<string, string>): { glb: Buffer; clips: string[] } {
  const { json, bin } = parseGlb(glb)
  const anims = (json.animations as { name?: string }[] | undefined) ?? []
  const entries = Object.entries(stockToRole)
  const clips: string[] = []
  for (const anim of anims) {
    const cur = anim.name ?? ""
    const mapped = stockToRole[cur] ?? entries.find(([stock]) => cur.includes(stock))?.[1]
    if (mapped) anim.name = mapped
    if (anim.name) clips.push(anim.name)
  }
  const rawJson = Buffer.from(JSON.stringify(json), "utf8")
  const jsonPad = pad4(rawJson.length)
  const jsonChunk = jsonPad ? Buffer.concat([rawJson, Buffer.alloc(jsonPad, 0x20)]) : rawJson
  const binPad = pad4(bin.length)
  const binChunk = binPad ? Buffer.concat([bin, Buffer.alloc(binPad, 0)]) : bin

  const header = Buffer.alloc(12)
  header.writeUInt32LE(GLB_MAGIC, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(12 + 8 + jsonChunk.length + (binChunk.length ? 8 + binChunk.length : 0), 8)
  const jsonHead = Buffer.alloc(8)
  jsonHead.writeUInt32LE(jsonChunk.length, 0)
  jsonHead.writeUInt32LE(CHUNK_JSON, 4)
  if (!binChunk.length) return { glb: Buffer.concat([header, jsonHead, jsonChunk]), clips }
  const binHead = Buffer.alloc(8)
  binHead.writeUInt32LE(binChunk.length, 0)
  binHead.writeUInt32LE(CHUNK_BIN, 4)
  return { glb: Buffer.concat([header, jsonHead, jsonChunk, binHead, binChunk]), clips }
}

/** The material name `asset-library/pipeline/pilot.ts` gives a figure's face part (`carded`). */
export const FACE_CARD = "face-card"

/**
 * Hands a figure's face back to its body material. The asset pipeline cuts the front of a face out as a part of
 * its own, coloured from a sharp texture of that figure's face. A variant recolours the body's texture and may
 * project a new face onto it, and the cut-out part would go on showing the base figure's face, hair and skin over
 * both. The part's triangles stay, drawn with the body's material and texture; only the JSON chunk changes.
 */
export function withoutFaceCard(glb: Buffer): Buffer {
  const { json, bin } = parseGlb(glb)
  const materials = (json.materials ?? []) as (GltfMaterial & { name?: string })[]
  const card = materials.findIndex((m) => m.name === FACE_CARD)
  const body = materials.findIndex((m) => m.name !== FACE_CARD)
  if (card < 0 || body < 0) return glb
  for (const mesh of (json.meshes as { primitives?: { material?: number }[] }[] | undefined) ?? [])
    for (const prim of mesh.primitives ?? []) {
      if (typeof prim.material !== "number") continue
      const to = prim.material === card ? body : prim.material
      prim.material = to > card ? to - 1 : to
    }
  materials.splice(card, 1)

  const rawJson = Buffer.from(JSON.stringify(json), "utf8")
  const jsonPad = pad4(rawJson.length)
  const jsonChunk = jsonPad ? Buffer.concat([rawJson, Buffer.alloc(jsonPad, 0x20)]) : rawJson
  const binPad = pad4(bin.length)
  const binChunk = binPad ? Buffer.concat([bin, Buffer.alloc(binPad, 0)]) : bin
  const header = Buffer.alloc(12)
  header.writeUInt32LE(GLB_MAGIC, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8)
  const jsonHead = Buffer.alloc(8)
  jsonHead.writeUInt32LE(jsonChunk.length, 0)
  jsonHead.writeUInt32LE(CHUNK_JSON, 4)
  const binHead = Buffer.alloc(8)
  binHead.writeUInt32LE(binChunk.length, 0)
  binHead.writeUInt32LE(CHUNK_BIN, 4)
  return Buffer.concat([header, jsonHead, jsonChunk, binHead, binChunk])
}
