// Offline hair flow-field, cavity AO, and hair-mask baker for glTF figures.
//
// Writes two compact VEC4 vertex attributes onto figure meshes:
//   _HAIR_TANGENT = [flowTanX, flowTanY, flowTanZ, hairMask]
//   _HAIR_PROXY   = [proxyNormX, proxyNormY, proxyNormZ, cavityAO]
//
// Both attributes survive gltf-transform weld(), simplify(), carded(), and packMeshopt() across
// lod0/lod1/lod2, adding zero extra triangles and zero extra draw calls.
//
// Attribution: Welded 5-pass proxy normals, 3D curvature ridge eigenvectors, 2D UV Sobel streak
// structure tensor, cavity occlusion, and cranial crown-to-tip polarity director are adapted from
// vibegameengine/mesh-2-hair (MIT License, packages/plugin-mesh2hair/src/mesh2hair/stages/2_flowFieldSolver.ts).

import type { Document, Primitive, Texture } from "@gltf-transform/core"
import sharp from "sharp"
import { GLTF_HAIR_PROXY, GLTF_HAIR_TANGENT } from "../../packages/stage/src/figures/hair"

export interface HairBakeOptions {
  /** Override automatic length detection ("short" restricts to cranium, "long" allows drape over shoulders). */
  style?: "auto" | "short" | "long"
  /** Explicit hair color hint as hex (e.g. "#241b16" or "#d6cab4"); auto-sampled from cranium when omitted. */
  color?: string
  /** Color distance tolerance in sRGB space (default auto-adapted from hair vs skin contrast). */
  tolerance?: number
  /** Force baking even if the rig lacks standard Head/Neck bone names. */
  force?: boolean
}

export interface HairBakeReport {
  style: "short" | "long"
  hairVerts: number
  totalVerts: number
  weldedVerts: number
  seedRgb: [number, number, number]
  skinRgb: [number, number, number]
}

interface PixelSampler {
  width: number
  height: number
  pixels: Uint8Array
  luma: Float32Array
}

interface PrimRef {
  prim: Primitive
  vertCount: number
  triCount: number
  pos: Float32Array
  norm: Float32Array
  uv: Float32Array | null
  indices: Uint32Array
  joints: Uint16Array | null
  weights: Float32Array | null
  sampler: PixelSampler | null
  isFaceCard: boolean
  fallbackRgb: [number, number, number]
  baseOffset: number
}

const SKIP_MAT = /^(eye[s]?|iris|lid[s]?|eyelid[s]?)(?:[._ -]|$)/i

function isEyeOrLidMaterial(name: string): boolean {
  return SKIP_MAT.test(name.trim())
}

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

async function decodeSampler(tex: Texture | null): Promise<PixelSampler | null> {
  const bytes = tex?.getImage()
  if (!bytes || !bytes.byteLength) return null
  const img = sharp(Buffer.from(bytes))
  const meta = await img.metadata()
  const srcW = meta.width ?? 0
  const srcH = meta.height ?? 0
  if (srcW < 4 || srcH < 4) return null
  const scale = Math.min(1, 1024 / Math.max(srcW, srcH))
  const width = Math.max(16, Math.round(srcW * scale))
  const height = Math.max(16, Math.round(srcH * scale))
  const { data } = await img.resize(width, height, { fit: "fill" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const pixels = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
  const luma = new Float32Array(width * height)
  for (let i = 0, p = 0; i < luma.length; i++, p += 4) {
    luma[i] = (0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2]) / 255
  }
  return { width, height, pixels, luma }
}

function sampleRgb(sampler: PixelSampler | null, u: number, v: number, fallback: [number, number, number]): [number, number, number] {
  if (!sampler) return fallback
  const uu = ((u % 1) + 1) % 1
  const vv = ((v % 1) + 1) % 1
  const x = Math.min(sampler.width - 1, Math.max(0, Math.round(uu * (sampler.width - 1))))
  const y = Math.min(sampler.height - 1, Math.max(0, Math.round(vv * (sampler.height - 1))))
  const p = (y * sampler.width + x) * 4
  return [sampler.pixels[p] / 255, sampler.pixels[p + 1] / 255, sampler.pixels[p + 2] / 255]
}

// 3x3 Sobel UV structure tensor minor eigenvector (runs along painted hair strands in texture space).
function sampleUVStreak(sampler: PixelSampler | null, u: number, v: number): { du: number; dv: number; conf: number } | null {
  if (!sampler || sampler.width < 5 || sampler.height < 5 || !Number.isFinite(u) || !Number.isFinite(v)) return null
  const uu = ((u % 1) + 1) % 1
  const vv = ((v % 1) + 1) % 1
  const cx = Math.max(2, Math.min(sampler.width - 3, Math.round(uu * (sampler.width - 1))))
  const cy = Math.max(2, Math.min(sampler.height - 3, Math.round(vv * (sampler.height - 1))))
  const w = sampler.width
  const L = sampler.luma

  let jxx = 0
  let jxy = 0
  let jyy = 0
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx
      const y = cy + dy
      const gx =
        -L[(y - 1) * w + (x - 1)] +
        L[(y - 1) * w + (x + 1)] -
        2 * L[y * w + (x - 1)] +
        2 * L[y * w + (x + 1)] -
        L[(y + 1) * w + (x - 1)] +
        L[(y + 1) * w + (x + 1)]
      const gy =
        -L[(y - 1) * w + (x - 1)] -
        2 * L[(y - 1) * w + x] -
        L[(y - 1) * w + (x + 1)] +
        L[(y + 1) * w + (x - 1)] +
        2 * L[(y + 1) * w + x] +
        L[(y + 1) * w + (x + 1)]
      jxx += gx * gx
      jxy += gx * gy
      jyy += gy * gy
    }
  }
  const trace = jxx + jyy
  if (trace < 1e-5) return null
  const diff = jxx - jyy
  const disc = Math.sqrt(diff * diff + 4 * jxy * jxy)
  const lambda1 = 0.5 * (trace + disc)
  const lambda2 = 0.5 * (trace - disc)
  const coherence = (lambda1 - lambda2) / (trace + 1e-6)
  if (coherence < 0.14) return null
  let ex = jxy
  let ey = lambda2 - jxx
  const len = Math.hypot(ex, ey)
  if (len < 1e-7) return null
  ex /= len
  ey /= len
  // glTF UV v=0 is top of image (same as sharp row 0), so no Y-flip needed.
  return { du: ex, dv: ey, conf: Math.min(1, coherence * 1.3) }
}

function readVecFloat(acc: ReturnType<Primitive["getAttribute"]>, dims: number): Float32Array {
  if (!acc) return new Float32Array(0)
  const n = acc.getCount()
  const out = new Float32Array(n * dims)
  const tmp = new Array<number>(dims)
  for (let i = 0; i < n; i++) {
    acc.getElement(i, tmp)
    for (let d = 0; d < dims; d++) out[i * dims + d] = tmp[d] ?? 0
  }
  return out
}

function readJoints(acc: ReturnType<Primitive["getAttribute"]>): Uint16Array | null {
  if (!acc) return null
  const n = acc.getCount()
  const out = new Uint16Array(n * 4)
  const tmp = [0, 0, 0, 0]
  for (let i = 0; i < n; i++) {
    acc.getElement(i, tmp)
    out[i * 4] = tmp[0]
    out[i * 4 + 1] = tmp[1]
    out[i * 4 + 2] = tmp[2]
    out[i * 4 + 3] = tmp[3]
  }
  return out
}

function readIndices(prim: Primitive, vertCount: number): Uint32Array {
  const idx = prim.getIndices()
  if (!idx) {
    const out = new Uint32Array(vertCount)
    for (let i = 0; i < vertCount; i++) out[i] = i
    return out
  }
  const n = idx.getCount()
  const out = new Uint32Array(n)
  for (let i = 0; i < n; i++) out[i] = idx.getScalar(i)
  return out
}

function rgbDist(a: [number, number, number], b: [number, number, number]): number {
  const dr = a[0] - b[0]
  const dg = a[1] - b[1]
  const db = a[2] - b[2]
  // Slight red/green perceptual weighting
  return Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11)
}

function lumaOf(c: [number, number, number]): number {
  return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]
}

function satOf(c: [number, number, number]): number {
  const hi = Math.max(c[0], c[1], c[2])
  const lo = Math.min(c[0], c[1], c[2])
  return hi > 1e-4 ? (hi - lo) / hi : 0
}

function isFoliageColor(c: [number, number, number]): boolean {
  const [r, g, b] = c
  const sat = satOf(c)
  // Green ivy / moss leaves
  if (g > r * 0.96 && g > b * 1.15 && g - b > 0.06) return true
  // Saturated orange / yellow autumn leaves
  if (r - b > 0.24 && sat > 0.38 && lumaOf(c) > 0.22) return true
  return false
}

function medianColor(samples: [number, number, number][]): [number, number, number] {
  if (!samples.length) return [0.25, 0.2, 0.16]
  const rs = samples.map((c) => c[0]).sort((a, b) => a - b)
  const gs = samples.map((c) => c[1]).sort((a, b) => a - b)
  const bs = samples.map((c) => c[2]).sort((a, b) => a - b)
  const mid = Math.floor(samples.length / 2)
  return [rs[mid], gs[mid], bs[mid]]
}

/**
 * Copies baked `_HAIR_TANGENT` and `_HAIR_PROXY` attributes from `src` onto a matching-topology
 * document `dst` (for example a companion `.ktx2.glb` carrying pre-encoded Basis textures),
 * matching vertices by quantized position so Meshopt vertex reordering never scrambles attributes.
 */
export function copyHairAttributes(src: Document, dst: Document): number {
  stripHair(dst)
  const srcPrims = src.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
  const dstPrims = dst.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
  if (srcPrims.length !== dstPrims.length) return 0
  const buffer = dst.getRoot().listBuffers()[0] ?? dst.createBuffer()
  let copied = 0
  for (let i = 0; i < srcPrims.length; i++) {
    const sp = srcPrims[i]
    const dp = dstPrims[i]
    const sPosAcc = sp.getAttribute("POSITION")
    const dPosAcc = dp.getAttribute("POSITION")
    const sTanAcc = sp.getAttribute(GLTF_HAIR_TANGENT)
    const sPrxAcc = sp.getAttribute(GLTF_HAIR_PROXY)
    if (!sPosAcc || !dPosAcc || !sTanAcc || !sPrxAcc) continue
    const sPos = readVecFloat(sPosAcc, 3)
    const dPos = readVecFloat(dPosAcc, 3)
    const sTan = readVecFloat(sTanAcc, 4)
    const sPrx = readVecFloat(sPrxAcc, 4)
    const lookup = new Map<string, number>()
    for (let k = 0; k < sPosAcc.getCount(); k++) {
      const key = `${Math.round(sPos[k * 3] * 5000)}_${Math.round(sPos[k * 3 + 1] * 5000)}_${Math.round(sPos[k * 3 + 2] * 5000)}`
      if (!lookup.has(key)) lookup.set(key, k)
    }
    const n = dPosAcc.getCount()
    const dTan = new Float32Array(n * 4)
    const dPrx = new Float32Array(n * 4)
    for (let k = 0; k < n; k++) {
      const key = `${Math.round(dPos[k * 3] * 5000)}_${Math.round(dPos[k * 3 + 1] * 5000)}_${Math.round(dPos[k * 3 + 2] * 5000)}`
      const si = lookup.get(key)
      if (si !== undefined) {
        dTan[k * 4] = sTan[si * 4]
        dTan[k * 4 + 1] = sTan[si * 4 + 1]
        dTan[k * 4 + 2] = sTan[si * 4 + 2]
        dTan[k * 4 + 3] = sTan[si * 4 + 3]
        dPrx[k * 4] = sPrx[si * 4]
        dPrx[k * 4 + 1] = sPrx[si * 4 + 1]
        dPrx[k * 4 + 2] = sPrx[si * 4 + 2]
        dPrx[k * 4 + 3] = sPrx[si * 4 + 3]
      } else {
        dTan[k * 4 + 1] = -1
        dPrx[k * 4 + 2] = 1
      }
    }
    dp.setAttribute(GLTF_HAIR_TANGENT, dst.createAccessor(GLTF_HAIR_TANGENT).setType("VEC4").setArray(dTan).setBuffer(buffer))
    dp.setAttribute(GLTF_HAIR_PROXY, dst.createAccessor(GLTF_HAIR_PROXY).setType("VEC4").setArray(dPrx).setBuffer(buffer))
    copied += 2
  }
  return copied
}

/**
 * Strips any previously baked hair attributes from a document (e.g. when `hair: false` is set).
 */
export function stripHair(doc: Document): number {
  let removed = 0
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      for (const name of [GLTF_HAIR_TANGENT, GLTF_HAIR_PROXY]) {
        const acc = prim.getAttribute(name)
        if (!acc) continue
        prim.setAttribute(name, null)
        if (acc.listParents().length <= 1) acc.dispose()
        removed++
      }
    }
  }
  return removed
}

/**
 * Computes hair mask, crown-to-tip flow tangents, smoothed proxy normals, and lock-valley cavity AO,
 * baking `_HAIR_TANGENT` and `_HAIR_PROXY` VEC4 attributes into `doc` across all mesh primitives.
 * Returns null if the figure has no humanoid head rig (unless `opts.force`) or no hair region is found.
 */
export async function bakeHair(doc: Document, opts: HairBakeOptions = {}): Promise<HairBakeReport | null> {
  const root = doc.getRoot()
  const skin = root.listSkins()[0]
  const joints = skin ? skin.listJoints() : []
  const headJointSet = new Set<number>()
  const upperJointSet = new Set<number>()
  joints.forEach((j, idx) => {
    const n = j.getName()
    if (/(^|[:._ -])(head|neck)\b/i.test(n)) headJointSet.add(idx)
    if (/(^|[:._ -])(head|neck|spine2|chest|shoulder|clavicle|upperchest)\b/i.test(n)) upperJointSet.add(idx)
  })
  if (!headJointSet.size && !opts.force) return null

  const samplerCache = new Map<Texture, PixelSampler | null>()
  const prims: PrimRef[] = []
  let totalVerts = 0

  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const posAcc = prim.getAttribute("POSITION")
      const normAcc = prim.getAttribute("NORMAL")
      if (!posAcc || !normAcc) continue
      const vertCount = posAcc.getCount()
      if (vertCount === 0) continue

      const mat = prim.getMaterial()
      const matName = mat?.getName() ?? ""
      if (isEyeOrLidMaterial(matName)) continue
      const tex = mat?.getBaseColorTexture() ?? null
      const uvSet = mat?.getBaseColorTextureInfo()?.getTexCoord() ?? 0
      const uvAcc = prim.getAttribute(`TEXCOORD_${uvSet}`) ?? prim.getAttribute("TEXCOORD_0")
      let sampler: PixelSampler | null = null
      if (tex) {
        if (!samplerCache.has(tex)) samplerCache.set(tex, await decodeSampler(tex))
        sampler = samplerCache.get(tex) ?? null
      }
      const f = mat?.getBaseColorFactor() ?? [0.5, 0.5, 0.5, 1]
      const indices = readIndices(prim, vertCount)
      prims.push({
        prim,
        vertCount,
        triCount: Math.floor(indices.length / 3),
        pos: readVecFloat(posAcc, 3),
        norm: readVecFloat(normAcc, 3),
        uv: uvAcc ? readVecFloat(uvAcc, 2) : null,
        indices,
        joints: readJoints(prim.getAttribute("JOINTS_0")),
        weights: prim.getAttribute("WEIGHTS_0") ? readVecFloat(prim.getAttribute("WEIGHTS_0"), 4) : null,
        sampler,
        isFaceCard: (mat?.getName() ?? "").toLowerCase() === "face-card",
        fallbackRgb: [f[0], f[1], f[2]],
        baseOffset: totalVerts,
      })
      totalVerts += vertCount
    }
  }
  if (!prims.length || totalVerts === 0) return null

  const jointWeight = (p: PrimRef, i: number, set: Set<number>): number => {
    if (!set.size || !p.joints || !p.weights) return 1
    let sum = 0
    for (let k = 0; k < 4; k++) {
      if (set.has(p.joints[i * 4 + k])) sum += p.weights[i * 4 + k]
    }
    return sum
  }

  // 1. Measure overall head bounds and face-card anchor bounds in bind-pose space
  let headMinX = Infinity, headMaxX = -Infinity
  let headMinY = Infinity, headMaxY = -Infinity
  let headMinZ = Infinity, headMaxZ = -Infinity
  let fMinX = Infinity, fMaxX = -Infinity
  let fMinY = Infinity, fMaxY = -Infinity
  let fMinZ = Infinity, fMaxZ = -Infinity
  let hasFaceCard = false

  for (const p of prims) {
    for (let i = 0; i < p.vertCount; i++) {
      const x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2]
      if (p.isFaceCard) {
        hasFaceCard = true
        if (x < fMinX) fMinX = x; if (x > fMaxX) fMaxX = x
        if (y < fMinY) fMinY = y; if (y > fMaxY) fMaxY = y
        if (z < fMinZ) fMinZ = z; if (z > fMaxZ) fMaxZ = z
      }
      if (jointWeight(p, i, headJointSet) > 0.45) {
        if (x < headMinX) headMinX = x; if (x > headMaxX) headMaxX = x
        if (y < headMinY) headMinY = y; if (y > headMaxY) headMaxY = y
        if (z < headMinZ) headMinZ = z; if (z > headMaxZ) headMaxZ = z
      }
    }
  }

  if (!Number.isFinite(headMaxY)) {
    for (const p of prims) {
      for (let i = 0; i < p.vertCount; i++) {
        const x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2]
        if (x < headMinX) headMinX = x; if (x > headMaxX) headMaxX = x
        if (y < headMinY) headMinY = y; if (y > headMaxY) headMaxY = y
        if (z < headMinZ) headMinZ = z; if (z > headMaxZ) headMaxZ = z
      }
    }
  }
  const headH = Math.max(0.12, headMaxY - headMinY)
  if (!hasFaceCard) {
    const hCx = (headMinX + headMaxX) * 0.5
    const hW = Math.max(0.1, headMaxX - headMinX)
    fMinX = hCx - hW * 0.36
    fMaxX = hCx + hW * 0.36
    fMinY = headMaxY - headH * 0.72
    fMaxY = headMaxY - headH * 0.22
    fMinZ = headMaxZ - hW * 0.45
    fMaxZ = headMaxZ
  }

  const faceCx = (fMinX + fMaxX) * 0.5
  const faceCy = (fMinY + fMaxY) * 0.5
  const faceCz = (fMinZ + fMaxZ) * 0.5
  const faceW = Math.max(0.08, fMaxX - fMinX)
  const faceH = Math.max(0.1, fMaxY - fMinY)
  const headTopY = Math.max(headMaxY, fMaxY + faceH * 0.25)

  // 2. Sample skin reference color from central face + crown hair color from upper cranium
  const skinSamples: [number, number, number][] = []
  const crownSamples: [number, number, number][] = []
  const rgbPerVert = new Float32Array(totalVerts * 3)
  const upperRegion = new Uint8Array(totalVerts)

  for (const p of prims) {
    for (let i = 0; i < p.vertCount; i++) {
      const gIdx = p.baseOffset + i
      const x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2]
      const nx = p.norm[i * 3], ny = p.norm[i * 3 + 1], nz = p.norm[i * 3 + 2]
      const inUpper =
        jointWeight(p, i, upperJointSet) > 0.25 &&
        y > fMinY - faceH * 2.4 &&
        y <= headTopY + 0.03 &&
        Math.abs(x - faceCx) < faceW * 2.25 &&
        z > faceCz - faceW * 2.5 &&
        z < fMaxZ + faceW * 0.55

      if (!inUpper) continue
      upperRegion[gIdx] = 1

      const rgb = p.uv ? sampleRgb(p.sampler, p.uv[i * 2], p.uv[i * 2 + 1], p.fallbackRgb) : p.fallbackRgb
      rgbPerVert[gIdx * 3] = rgb[0]
      rgbPerVert[gIdx * 3 + 1] = rgb[1]
      rgbPerVert[gIdx * 3 + 2] = rgb[2]

      // Central nose/cheek/forehead skin sample (high +Z normal, inside center face ellipse)
      if (
        nz > 0.45 &&
        Math.abs(x - faceCx) < faceW * 0.26 &&
        y > faceCy - faceH * 0.14 &&
        y < faceCy + faceH * 0.28 &&
        z > faceCz + faceW * 0.08 &&
        !isFoliageColor(rgb)
      ) {
        skinSamples.push(rgb)
      }

      // Whole-cranium hair seed sample: forehead hairline, temples, and back of head (down to chin level)
      // so a circlet or wreath around the top rim never outvotes the actual hair on the temples and occiput.
      const headW = jointWeight(p, i, headJointSet)
      const onCrownOrOcciput =
        (y > fMaxY - faceH * 0.02 && ny > -0.35 && Math.abs(x - faceCx) < faceW * 0.95) ||
        (z < faceCz - faceW * 0.12 && y > fMinY - faceH * 0.1 && Math.abs(x - faceCx) < faceW * 1.05) ||
        (Math.abs(x - faceCx) > faceW * 0.44 && Math.abs(x - faceCx) < faceW * 1.05 && y > faceCy - faceH * 0.1 && y < fMaxY + faceH * 0.2 && z < faceCz + faceW * 0.25)
      if (headW > 0.45 && onCrownOrOcciput && !isFoliageColor(rgb)) {
        crownSamples.push(rgb)
      }
    }
  }

  const skinRgb = medianColor(skinSamples)
  const explicitSeed = opts.color ? hexToRgb(opts.color) : null

  // Exclude skin-like outliers from crown samples when hair color contrasts with skin
  let seedRgb: [number, number, number]
  if (explicitSeed) {
    seedRgb = explicitSeed
  } else {
    const filteredCrown = crownSamples.filter((c) => {
      // Reject clear pinkish skin tones if plenty of non-skin crown vertices exist
      const pinkSkin = c[0] - c[1] > 0.085 && c[1] - c[2] < 0.14 && rgbDist(c, skinRgb) < 0.12
      return !pinkSkin
    })
    const pool = filteredCrown.length >= 40 ? filteredCrown : crownSamples
    if (pool.length < 16) return null

    // 5x5x5 RGB histogram mode finds the dominant contiguous hair color cleanly even when a wreath or headband is present.
    const bins = new Map<string, [number, number, number][]>()
    for (const c of pool) {
      const key = `${Math.min(4, Math.floor(c[0] * 5))}_${Math.min(4, Math.floor(c[1] * 5))}_${Math.min(4, Math.floor(c[2] * 5))}`
      let list = bins.get(key)
      if (!list) {
        list = []
        bins.set(key, list)
      }
      list.push(c)
    }
    let bestBin: [number, number, number][] = pool
    let bestLen = 0
    for (const list of bins.values()) {
      if (list.length > bestLen) {
        bestLen = list.length
        bestBin = list
      }
    }
    seedRgb = medianColor(bestBin.length >= 24 ? bestBin : pool)
  }

  const seedLuma = lumaOf(seedRgb)
  const hairSkinSep = rgbDist(seedRgb, skinRgb)
  const baseTol = seedLuma > 0.45 ? 0.24 : 0.15
  const tol = opts.tolerance ?? Math.max(baseTol, Math.min(0.28, hairSkinSep * 0.68 + 0.08))

  // 3. Weld upper-body vertices across all primitives (including face-card) so bangs/hairline connect seamlessly
  const weldMap = new Map<string, number>()
  const rawToWeld = new Int32Array(totalVerts).fill(-1)
  const wPos: number[] = []
  const wNorm: number[] = []
  const wRgbSum: number[] = []
  const wHeadSum: number[] = []
  const wUpperSum: number[] = []
  const wCount: number[] = []
  const wFaceCard: number[] = []

  for (const p of prims) {
    for (let i = 0; i < p.vertCount; i++) {
      const gIdx = p.baseOffset + i
      if (!upperRegion[gIdx]) continue
      const x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2]
      const key = `${Math.round(x * 5000)}_${Math.round(y * 5000)}_${Math.round(z * 5000)}`
      const hw = jointWeight(p, i, headJointSet)
      const uw = jointWeight(p, i, upperJointSet)
      let w = weldMap.get(key)
      if (w === undefined) {
        w = wCount.length
        weldMap.set(key, w)
        wPos.push(x, y, z)
        wNorm.push(p.norm[i * 3], p.norm[i * 3 + 1], p.norm[i * 3 + 2])
        wRgbSum.push(rgbPerVert[gIdx * 3], rgbPerVert[gIdx * 3 + 1], rgbPerVert[gIdx * 3 + 2])
        wHeadSum.push(hw)
        wUpperSum.push(uw)
        wCount.push(1)
        wFaceCard.push(p.isFaceCard ? 1 : 0)
      } else {
        wNorm[w * 3] += p.norm[i * 3]
        wNorm[w * 3 + 1] += p.norm[i * 3 + 1]
        wNorm[w * 3 + 2] += p.norm[i * 3 + 2]
        wRgbSum[w * 3] += rgbPerVert[gIdx * 3]
        wRgbSum[w * 3 + 1] += rgbPerVert[gIdx * 3 + 1]
        wRgbSum[w * 3 + 2] += rgbPerVert[gIdx * 3 + 2]
        wHeadSum[w] += hw
        wUpperSum[w] += uw
        wCount[w]++
        if (p.isFaceCard) wFaceCard[w] = 1
      }
      rawToWeld[gIdx] = w
    }
  }

  const W = wCount.length
  if (W < 24) return null

  const wRgb: [number, number, number][] = new Array(W)
  for (let w = 0; w < W; w++) {
    const c = wCount[w]
    const nLen = Math.hypot(wNorm[w * 3], wNorm[w * 3 + 1], wNorm[w * 3 + 2]) || 1
    wNorm[w * 3] /= nLen
    wNorm[w * 3 + 1] /= nLen
    wNorm[w * 3 + 2] /= nLen
    wRgb[w] = [wRgbSum[w * 3] / c, wRgbSum[w * 3 + 1] / c, wRgbSum[w * 3 + 2] / c]
    wHeadSum[w] /= c
    wUpperSum[w] /= c
  }

  // Build 1-ring welded adjacency + accumulate 2D UV Sobel streak tangents projected to 3D
  const neighbors: number[][] = Array.from({ length: W }, () => [])
  const link = (a: number, b: number) => {
    if (a === b || a < 0 || b < 0) return
    const la = neighbors[a]
    if (la.length < 18 && !la.includes(b)) la.push(b)
    const lb = neighbors[b]
    if (lb.length < 18 && !lb.includes(a)) lb.push(a)
  }

  const uvFlowSum = new Float32Array(W * 3)
  const uvFlowWgt = new Float32Array(W)

  for (const p of prims) {
    for (let t = 0; t < p.triCount; t++) {
      const i0 = p.indices[t * 3]
      const i1 = p.indices[t * 3 + 1]
      const i2 = p.indices[t * 3 + 2]
      const w0 = rawToWeld[p.baseOffset + i0]
      const w1 = rawToWeld[p.baseOffset + i1]
      const w2 = rawToWeld[p.baseOffset + i2]
      if (w0 < 0 || w1 < 0 || w2 < 0) continue
      link(w0, w1)
      link(w1, w2)
      link(w2, w0)

      if (p.uv && p.sampler) {
        const u0 = p.uv[i0 * 2], v0 = p.uv[i0 * 2 + 1]
        const u1 = p.uv[i1 * 2], v1 = p.uv[i1 * 2 + 1]
        const u2 = p.uv[i2 * 2], v2 = p.uv[i2 * 2 + 1]
        const du1 = u1 - u0, dv1 = v1 - v0
        const du2 = u2 - u0, dv2 = v2 - v0
        const det = du1 * dv2 - du2 * dv1
        if (Math.abs(det) > 1e-10) {
          const streak = sampleUVStreak(p.sampler, (u0 + u1 + u2) / 3, (v0 + v1 + v2) / 3)
          if (streak) {
            const invDet = 1 / det
            const e1x = p.pos[i1 * 3] - p.pos[i0 * 3]
            const e1y = p.pos[i1 * 3 + 1] - p.pos[i0 * 3 + 1]
            const e1z = p.pos[i1 * 3 + 2] - p.pos[i0 * 3 + 2]
            const e2x = p.pos[i2 * 3] - p.pos[i0 * 3]
            const e2y = p.pos[i2 * 3 + 1] - p.pos[i0 * 3 + 1]
            const e2z = p.pos[i2 * 3 + 2] - p.pos[i0 * 3 + 2]
            const dPduX = (e1x * dv2 - e2x * dv1) * invDet
            const dPduY = (e1y * dv2 - e2y * dv1) * invDet
            const dPduZ = (e1z * dv2 - e2z * dv1) * invDet
            const dPdvX = (-e1x * du2 + e2x * du1) * invDet
            const dPdvY = (-e1y * du2 + e2y * du1) * invDet
            const dPdvZ = (-e1z * du2 + e2z * du1) * invDet
            let fx = dPduX * streak.du + dPdvX * streak.dv
            let fy = dPduY * streak.du + dPdvY * streak.dv
            let fz = dPduZ * streak.du + dPdvZ * streak.dv
            const fl = Math.hypot(fx, fy, fz)
            if (fl > 1e-6) {
              fx /= fl; fy /= fl; fz /= fl
              if (fy > 0.25) { fx = -fx; fy = -fy; fz = -fz }
              for (const ww of [w0, w1, w2]) {
                uvFlowSum[ww * 3] += fx * streak.conf
                uvFlowSum[ww * 3 + 1] += fy * streak.conf
                uvFlowSum[ww * 3 + 2] += fz * streak.conf
                uvFlowWgt[ww] += streak.conf
              }
            }
          }
        }
      }
    }
  }

  // 4. Score hair color eligibility and run connected geodesic flood-fill from crown seeds
  const eligible = new Uint8Array(W)
  const seeds: number[] = []
  const seedIsDark = seedLuma < 0.28
  const seedIsPale = seedLuma > 0.45

  for (let w = 0; w < W; w++) {
    const px = wPos[w * 3], py = wPos[w * 3 + 1], pz = wPos[w * 3 + 2]
    const rgb = wRgb[w]
    if (isFoliageColor(rgb)) continue

    // Protect central facial features (eyes, nose, lips, cheeks, chin) while letting forehead hairline & side locks pass
    const dxNorm = (px - faceCx) / (faceW * 0.48)
    const dyNorm = (py - (faceCy - faceH * 0.04)) / (faceH * 0.50)
    const insideCenterFace =
      pz > faceCz + faceW * 0.02 &&
      dxNorm * dxNorm + dyNorm * dyNorm < 0.88 &&
      py < fMaxY - faceH * 0.06
    if (insideCenterFace) continue

    const dHair = rgbDist(rgb, seedRgb)
    const dSkin = rgbDist(rgb, skinRgb)
    const luma = lumaOf(rgb)
    const sat = satOf(rgb)

    let match = false
    if (seedIsDark) {
      // Dark hair: require dark luminance, exclude greenish scarves below mid-face, and beat skin contrast
      const greenCloth = rgb[1] > rgb[0] * 1.02 && py < faceCy
      match = !greenCloth && luma < Math.max(0.24, seedLuma + 0.14) && dHair < tol && dHair < dSkin * 0.85
    } else if (seedIsPale) {
      // Pale / blonde / silver hair: high luma, low-to-moderate saturation, distinguish from warm pink skin & ears
      const nearFaceOrEar = py > fMinY - faceH * 0.35 && py < fMaxY + faceH * 0.15 && pz > faceCz - faceW * 0.45
      const pinkSkin = rgb[0] - rgb[1] > 0.075 && rgb[1] - rgb[2] < 0.14 && nearFaceOrEar
      const earTone = Math.abs(px - faceCx) > faceW * 0.48 && py > fMinY + faceH * 0.25 && py < fMaxY - faceH * 0.04 && rgb[0] - rgb[1] > 0.052 && pz > faceCz - faceW * 0.45
      match = !pinkSkin && !earTone && luma > Math.max(0.32, seedLuma - 0.34) && sat < 0.38 && dHair < tol
    } else {
      // Brown / auburn / grey hair
      const pinkSkin = dSkin < 0.09 && py < fMaxY && pz > faceCz - faceW * 0.2
      match = !pinkSkin && dHair < tol && (hairSkinSep < 0.12 || dHair < dSkin * 0.92)
    }

    if (!match) continue
    eligible[w] = 1

    // Crown seed: upper cranium, temples, or occiput weighted to Head bone
    const isCrown = wHeadSum[w] > 0.45 && (py > fMaxY - faceH * 0.06 || (pz < faceCz - faceW * 0.1 && py > faceCy - faceH * 0.1))
    if (isCrown) seeds.push(w)
  }

  if (seeds.length < 12) return null

  // First BFS without neck cutoff to auto-detect whether hair drapes long past the chin/shoulders
  const visitedAll = new Uint8Array(W)
  const queue: number[] = []
  for (const s of seeds) {
    if (!visitedAll[s]) {
      visitedAll[s] = 1
      queue.push(s)
    }
  }
  let belowChinCount = 0
  let headIdx = 0
  while (headIdx < queue.length) {
    const u = queue[headIdx++]
    if (wPos[u * 3 + 1] < fMinY - faceH * 0.28) belowChinCount++
    for (const v of neighbors[u]) {
      if (visitedAll[v] || !eligible[v]) continue
      // Don't cross from head hair into facial beard under the front jaw
      const vy = wPos[v * 3 + 1]
      const vz = wPos[v * 3 + 2]
      const vx = wPos[v * 3]
      const frontChin = vy < faceCy - faceH * 0.12 && vz > faceCz + faceW * 0.06 && Math.abs(vx - faceCx) < faceW * 0.48
      if (frontChin) continue
      visitedAll[v] = 1
      queue.push(v)
    }
  }

  const longThreshold = Math.max(20, Math.min(120, Math.round(W * 0.03)))
  const style: "short" | "long" =
    opts.style === "short" || opts.style === "long"
      ? opts.style
      : belowChinCount >= longThreshold
        ? "long"
        : "short"

  // Final mask respecting resolved style (short hair stays strictly on Head/Neck cranium above collar/jaw)
  let maskArr = new Float32Array(W)
  for (let w = 0; w < W; w++) {
    if (!visitedAll[w]) continue
    const py = wPos[w * 3 + 1], pz = wPos[w * 3 + 2]
    if (style === "short") {
      const aboveJaw = py > faceCy - faceH * 0.18
      const backHead = pz < faceCz - faceW * 0.12 && py > fMinY + faceH * 0.04
      if (wHeadSum[w] > 0.45 && (aboveJaw || backHead)) maskArr[w] = 1
    } else {
      maskArr[w] = 1
    }
  }

  // Smooth hair boundary softly (2 Laplacian passes + slight re-sharpen)
  let maskTmp = new Float32Array(W)
  for (let pass = 0; pass < 2; pass++) {
    for (let w = 0; w < W; w++) {
      const nb = neighbors[w]
      let sum = maskArr[w] * 1.5
      for (let k = 0; k < nb.length; k++) sum += maskArr[nb[k]]
      maskTmp[w] = sum / (1.5 + nb.length)
    }
    const swap = maskArr; maskArr = maskTmp; maskTmp = swap
  }
  let maskedWelded = 0
  for (let w = 0; w < W; w++) {
    const m = maskArr[w]
    const v = m < 0.24 ? 0 : Math.min(1, (m - 0.24) / 0.56)
    maskArr[w] = v
    if (v > 0.01) maskedWelded++
  }
  if (maskedWelded < 16) return null

  // 5. Smoothed Proxy Normals (5 Laplacian passes, adapted from mesh-2-hair 2_flowFieldSolver.ts)
  let proxyNorm = Float32Array.from(wNorm)
  let normTmp = new Float32Array(W * 3)
  for (let pass = 0; pass < 5; pass++) {
    for (let w = 0; w < W; w++) {
      let sx = proxyNorm[w * 3] * 1.5
      let sy = proxyNorm[w * 3 + 1] * 1.5
      let sz = proxyNorm[w * 3 + 2] * 1.5
      const nb = neighbors[w]
      for (let k = 0; k < nb.length; k++) {
        const j = nb[k]
        sx += proxyNorm[j * 3]
        sy += proxyNorm[j * 3 + 1]
        sz += proxyNorm[j * 3 + 2]
      }
      const len = Math.hypot(sx, sy, sz) || 1
      normTmp[w * 3] = sx / len
      normTmp[w * 3 + 1] = sy / len
      normTmp[w * 3 + 2] = sz / len
    }
    const swap = proxyNorm; proxyNorm = normTmp; normTmp = swap
  }

  // 6. Cavity Occlusion + 3D Curvature Ridge + 2D UV Sobel + Cranial Polarity Flow Field
  const cavity = new Float32Array(W)
  let flow = new Float32Array(W * 3)
  const crownX = faceCx
  const crownY = headTopY - faceH * 0.14
  const crownZ = faceCz - faceW * 0.22

  for (let w = 0; w < W; w++) {
    const px = wPos[w * 3], py = wPos[w * 3 + 1], pz = wPos[w * 3 + 2]
    const pnx = proxyNorm[w * 3], pny = proxyNorm[w * 3 + 1], pnz = proxyNorm[w * 3 + 2]
    const nb = neighbors[w]

    if (nb.length > 0) {
      let ax = 0, ay = 0, az = 0, avgEdge = 0
      for (let k = 0; k < nb.length; k++) {
        const j = nb[k]
        const dx = wPos[j * 3] - px, dy = wPos[j * 3 + 1] - py, dz = wPos[j * 3 + 2] - pz
        ax += dx; ay += dy; az += dz
        avgEdge += Math.hypot(dx, dy, dz)
      }
      ax /= nb.length; ay /= nb.length; az /= nb.length
      avgEdge = Math.max(1e-4, avgEdge / nb.length)
      const recess = (ax * pnx + ay * pny + az * pnz) / avgEdge
      cavity[w] = Math.max(0, Math.min(1, recess * 2.2))
    }

    // Cranial polarity director
    let gx: number, gy: number, gz: number
    if (py > crownY - faceH * 0.35) {
      const dx = px - crownX, dy = py - crownY, dz = pz - crownZ
      const dLen = Math.hypot(dx, dy, dz) || 1
      gx = (dx / dLen) * 0.65
      gy = (dy / dLen) * 0.35 - 0.8
      gz = (dz / dLen) * 0.65
    } else {
      gx = 0
      gy = -0.98
      gz = pz >= faceCz ? 0.08 : -0.06
    }
    const gDotN = gx * pnx + gy * pny + gz * pnz
    gx -= gDotN * pnx; gy -= gDotN * pny; gz -= gDotN * pnz
    const gLen = Math.hypot(gx, gy, gz)
    if (gLen > 1e-5) { gx /= gLen; gy /= gLen; gz /= gLen } else { gx = 0; gy = -1; gz = 0 }

    // 3D Principal curvature ridge eigenvector (minimum normal variation = along sculpted locks)
    let ux = 0, uy = 1, uz = 0
    if (Math.abs(pny) > 0.92) { ux = 1; uy = 0; uz = 0 }
    let t1x = uy * pnz - uz * pny, t1y = uz * pnx - ux * pnz, t1z = ux * pny - uy * pnx
    const t1L = Math.hypot(t1x, t1y, t1z) || 1
    t1x /= t1L; t1y /= t1L; t1z /= t1L
    const t2x = pny * t1z - pnz * t1y, t2y = pnz * t1x - pnx * t1z, t2z = pnx * t1y - pny * t1x

    let cxx = 0, cxy = 0, cyy = 0
    const rnx = wNorm[w * 3], rny = wNorm[w * 3 + 1], rnz = wNorm[w * 3 + 2]
    for (let k = 0; k < nb.length; k++) {
      const j = nb[k]
      const dnx = wNorm[j * 3] - rnx, dny = wNorm[j * 3 + 1] - rny, dnz = wNorm[j * 3 + 2] - rnz
      const a = dnx * t1x + dny * t1y + dnz * t1z
      const b = dnx * t2x + dny * t2y + dnz * t2z
      cxx += a * a; cxy += a * b; cyy += b * b
    }
    let rx = gx, ry = gy, rz = gz, ridgeW = 0
    const cTrace = cxx + cyy
    if (cTrace > 1e-4) {
      const cDiff = cxx - cyy
      const cDisc = Math.sqrt(cDiff * cDiff + 4 * cxy * cxy)
      const lam1 = 0.5 * (cTrace + cDisc)
      const lam2 = 0.5 * (cTrace - cDisc)
      const aniso = (lam1 - lam2) / (cTrace + 1e-6)
      if (aniso > 0.12) {
        let ex = cxy, ey = lam2 - cxx
        const el = Math.hypot(ex, ey)
        if (el > 1e-6) {
          ex /= el; ey /= el
          rx = t1x * ex + t2x * ey
          ry = t1y * ex + t2y * ey
          rz = t1z * ex + t2z * ey
          if (rx * gx + ry * gy + rz * gz < 0) { rx = -rx; ry = -ry; rz = -rz }
          ridgeW = Math.min(0.65, aniso * 0.85)
        }
      }
    }

    let fx = gx * (1 - ridgeW) + rx * ridgeW
    let fy = gy * (1 - ridgeW) + ry * ridgeW
    let fz = gz * (1 - ridgeW) + rz * ridgeW

    if (uvFlowWgt[w] > 0.05) {
      let sx = uvFlowSum[w * 3], sy = uvFlowSum[w * 3 + 1], sz = uvFlowSum[w * 3 + 2]
      const sDotN = sx * pnx + sy * pny + sz * pnz
      sx -= sDotN * pnx; sy -= sDotN * pny; sz -= sDotN * pnz
      const sL = Math.hypot(sx, sy, sz)
      if (sL > 1e-5) {
        sx /= sL; sy /= sL; sz /= sL
        if (sx * gx + sy * gy + sz * gz < 0) { sx = -sx; sy = -sy; sz = -sz }
        const uvW = 0.42
        fx = fx * (1 - uvW) + sx * uvW
        fy = fy * (1 - uvW) + sy * uvW
        fz = fz * (1 - uvW) + sz * uvW
      }
    }
    const fl = Math.hypot(fx, fy, fz) || 1
    flow[w * 3] = fx / fl; flow[w * 3 + 1] = fy / fl; flow[w * 3 + 2] = fz / fl
  }

  // 4 Laplacian smoothing passes on flow tangent
  let flowTmp = new Float32Array(W * 3)
  for (let pass = 0; pass < 4; pass++) {
    for (let w = 0; w < W; w++) {
      let sx = flow[w * 3] * 1.5, sy = flow[w * 3 + 1] * 1.5, sz = flow[w * 3 + 2] * 1.5
      const nb = neighbors[w]
      for (let k = 0; k < nb.length; k++) {
        const j = nb[k]
        sx += flow[j * 3]; sy += flow[j * 3 + 1]; sz += flow[j * 3 + 2]
      }
      const pnx = proxyNorm[w * 3], pny = proxyNorm[w * 3 + 1], pnz = proxyNorm[w * 3 + 2]
      const d = sx * pnx + sy * pny + sz * pnz
      sx -= d * pnx; sy -= d * pny; sz -= d * pnz
      const l = Math.hypot(sx, sy, sz) || 1
      flowTmp[w * 3] = sx / l; flowTmp[w * 3 + 1] = sy / l; flowTmp[w * 3 + 2] = sz / l
    }
    const swap = flow; flow = flowTmp; flowTmp = swap
  }

  // 7. Write _HAIR_TANGENT and _HAIR_PROXY VEC4 attributes onto every primitive
  stripHair(doc)
  const buffer = root.listBuffers()[0] ?? doc.createBuffer()
  let hairVerts = 0

  for (const p of prims) {
    const tanArr = new Float32Array(p.vertCount * 4)
    const prxArr = new Float32Array(p.vertCount * 4)
    for (let i = 0; i < p.vertCount; i++) {
      const w = rawToWeld[p.baseOffset + i]
      if (w >= 0 && maskArr[w] > 0.001) {
        tanArr[i * 4] = flow[w * 3]
        tanArr[i * 4 + 1] = flow[w * 3 + 1]
        tanArr[i * 4 + 2] = flow[w * 3 + 2]
        tanArr[i * 4 + 3] = maskArr[w]
        prxArr[i * 4] = proxyNorm[w * 3]
        prxArr[i * 4 + 1] = proxyNorm[w * 3 + 1]
        prxArr[i * 4 + 2] = proxyNorm[w * 3 + 2]
        prxArr[i * 4 + 3] = cavity[w]
        hairVerts++
      } else {
        tanArr[i * 4] = 0
        tanArr[i * 4 + 1] = -1
        tanArr[i * 4 + 2] = 0
        tanArr[i * 4 + 3] = 0
        prxArr[i * 4] = p.norm[i * 3]
        prxArr[i * 4 + 1] = p.norm[i * 3 + 1]
        prxArr[i * 4 + 2] = p.norm[i * 3 + 2]
        prxArr[i * 4 + 3] = 0
      }
    }
    const tanAcc = doc.createAccessor(GLTF_HAIR_TANGENT).setType("VEC4").setArray(tanArr).setBuffer(buffer)
    const prxAcc = doc.createAccessor(GLTF_HAIR_PROXY).setType("VEC4").setArray(prxArr).setBuffer(buffer)
    p.prim.setAttribute(GLTF_HAIR_TANGENT, tanAcc)
    p.prim.setAttribute(GLTF_HAIR_PROXY, prxAcc)
  }

  return {
    style,
    hairVerts,
    totalVerts,
    weldedVerts: W,
    seedRgb: [Math.round(seedRgb[0] * 255), Math.round(seedRgb[1] * 255), Math.round(seedRgb[2] * 255)],
    skinRgb: [Math.round(skinRgb[0] * 255), Math.round(skinRgb[1] * 255), Math.round(skinRgb[2] * 255)],
  }
}
