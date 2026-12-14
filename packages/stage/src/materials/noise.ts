import * as THREE from "three"

export const STAGE_NOISE_SIZE = 256

// Deterministic 32-bit integer hash for periodic lattice gradients and Voronoi feature points.
function ih(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) >>> 0
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10)
}

const GRAD_N = 16
const GRAD_X = Float32Array.from({ length: GRAD_N }, (_, i) => Math.cos((i / GRAD_N) * Math.PI * 2))
const GRAD_Y = Float32Array.from({ length: GRAD_N }, (_, i) => Math.sin((i / GRAD_N) * Math.PI * 2))

// Precomputed periodic 2D gradient lattice + 1D axis tables for fast N×N evaluation (bit-for-bit identical to grad2Periodic).
interface GradOctave {
  period: number
  gx: Float32Array
  gy: Float32Array
  i0: Int32Array
  i1: Int32Array
  f: Float32Array
  s: Float32Array
}
function makeGradOctave(N: number, period: number, seed: number): GradOctave {
  const size = period * period
  const gx = new Float32Array(size)
  const gy = new Float32Array(size)
  for (let iy = 0; iy < period; iy++) {
    for (let ix = 0; ix < period; ix++) {
      const g = ih(ix, iy, seed) & 15
      const k = iy * period + ix
      gx[k] = GRAD_X[g]
      gy[k] = GRAD_Y[g]
    }
  }
  const i0 = new Int32Array(N)
  const i1 = new Int32Array(N)
  const f = new Float32Array(N)
  const s = new Float32Array(N)
  for (let p = 0; p < N; p++) {
    const x = (p / N) * period
    const x0 = Math.floor(x)
    const fx = x - x0
    const ix0 = ((x0 % period) + period) % period
    i0[p] = ix0
    i1[p] = (ix0 + 1) % period
    f[p] = fx
    s[p] = fade(fx)
  }
  return { period, gx, gy, i0, i1, f, s }
}

function sampleOctave(o: GradOctave, px: number, py: number): number {
  const p = o.period
  const r0 = o.i0[py] * p
  const r1 = o.i1[py] * p
  const c0 = o.i0[px]
  const c1 = o.i1[px]
  const fx = o.f[px]
  const fy = o.f[py]
  const fx1 = fx - 1
  const fy1 = fy - 1
  const k00 = r0 + c0
  const k10 = r0 + c1
  const k01 = r1 + c0
  const k11 = r1 + c1
  const n00 = o.gx[k00] * fx + o.gy[k00] * fy
  const n10 = o.gx[k10] * fx1 + o.gy[k10] * fy
  const n01 = o.gx[k01] * fx + o.gy[k01] * fy1
  const n11 = o.gx[k11] * fx1 + o.gy[k11] * fy1
  const sx = o.s[px]
  const nx0 = n00 + (n10 - n00) * sx
  const nx1 = n01 + (n11 - n01) * sx
  return nx0 + (nx1 - nx0) * o.s[py]
}

let cachedNoiseData: Uint8Array | null = null

/**
 * Generates (and caches once per process) a seamless 256×256 tileable RGBA noise atlas:
 * - R: 4-octave periodic 2D gradient FBM (base period 4 cycles/tile) — smooth isotropic mottling and relief
 * - G: 3-octave periodic 2D ridged multifractal (base period 6 cycles/tile) — mineral veins, bark, water crests
 * - B: periodic 2D Worley F1 (8×8 cells/tile) — dimples, forged iron hammer marks, lichen colonies, pits
 * - A: periodic 2D exact Voronoi border distance (8×8 cells/tile, 0 on crack, 1 in interior) — uniform-width fractures
 */
export function getStageNoiseData(): Uint8Array {
  if (cachedNoiseData) return cachedNoiseData

  const N = STAGE_NOISE_SIZE
  const count = N * N
  const rRaw = new Float32Array(count)
  const gRaw = new Float32Array(count)
  const out = new Uint8Array(count * 4)

  // Precompute all 7 periodic gradient octaves once (max 32×32 LUT each).
  const fbm0 = makeGradOctave(N, 4, 101)
  const fbm1 = makeGradOctave(N, 8, 202)
  const fbm2 = makeGradOctave(N, 16, 303)
  const fbm3 = makeGradOctave(N, 32, 404)
  const rid0 = makeGradOctave(N, 6, 505)
  const rid1 = makeGradOctave(N, 12, 606)
  const rid2 = makeGradOctave(N, 24, 707)

  // Precompute 8×8 periodic Voronoi cell feature offsets once.
  const V_PERIOD = 8
  const jx = new Float32Array(V_PERIOD * V_PERIOD)
  const jy = new Float32Array(V_PERIOD * V_PERIOD)
  for (let cy = 0; cy < V_PERIOD; cy++) {
    for (let cx = 0; cx < V_PERIOD; cx++) {
      const idx = cy * V_PERIOD + cx
      jx[idx] = 0.08 + 0.84 * (ih(cx, cy, 901) / 4294967296)
      jy[idx] = 0.08 + 0.84 * (ih(cx, cy, 902) / 4294967296)
    }
  }
  const ox = new Float32Array(9)
  const oy = new Float32Array(9)

  let rMin = Infinity
  let rMax = -Infinity
  let gMin = Infinity
  let gMax = -Infinity

  for (let py = 0; py < N; py++) {
    const vy = (py / N) * V_PERIOD
    const cy0 = Math.floor(vy)
    const wy0 = (cy0 + V_PERIOD - 1) & 7
    const wy1 = cy0 & 7
    const wy2 = (cy0 + 1) & 7
    const wys = [wy0, wy1, wy2]
    for (let px = 0; px < N; px++) {
      const idx = py * N + px

      // R: 4-octave periodic gradient FBM (periods 4, 8, 16, 32)
      const fbm =
        0.5333 * sampleOctave(fbm0, px, py) +
        0.2667 * sampleOctave(fbm1, px, py) +
        0.1333 * sampleOctave(fbm2, px, py) +
        0.0667 * sampleOctave(fbm3, px, py)
      rRaw[idx] = fbm
      if (fbm < rMin) rMin = fbm
      if (fbm > rMax) rMax = fbm

      // G: 3-octave periodic ridged multifractal (periods 6, 12, 24)
      const r1 = Math.max(0, 1 - Math.abs(sampleOctave(rid0, px, py) * 1.45))
      const r2 = Math.max(0, 1 - Math.abs(sampleOctave(rid1, px, py) * 1.45))
      const r3 = Math.max(0, 1 - Math.abs(sampleOctave(rid2, px, py) * 1.45))
      const ridged = 0.56 * r1 * r1 + 0.29 * r2 * r2 + 0.15 * r3 * r3
      gRaw[idx] = ridged
      if (ridged < gMin) gMin = ridged
      if (ridged > gMax) gMax = ridged

      // B & A: periodic Worley F1 and exact perpendicular Voronoi border distance (IQ two-pass)
      const vx = (px / N) * V_PERIOD
      const cx0 = Math.floor(vx)
      let d1Sq = 1e9
      let bestX = 0
      let bestY = 0
      let bestK = 0
      let k = 0
      for (let j = 0; j < 3; j++) {
        const wy = wys[j] * V_PERIOD
        const dyOff = cy0 + j - 1 - vy
        for (let i = -1; i <= 1; i++) {
          const wx = (cx0 + i + V_PERIOD) & 7
          const cIdx = wy + wx
          const rx = cx0 + i + jx[cIdx] - vx
          const ry = dyOff + jy[cIdx]
          ox[k] = rx
          oy[k] = ry
          const dSq = rx * rx + ry * ry
          if (dSq < d1Sq) {
            d1Sq = dSq
            bestX = rx
            bestY = ry
            bestK = k
          }
          k++
        }
      }

      let edgeDist = 1e9
      for (let m = 0; m < 9; m++) {
        if (m === bestK) continue
        const rx = ox[m]
        const ry = oy[m]
        const diffX = rx - bestX
        const diffY = ry - bestY
        const diffLenSq = diffX * diffX + diffY * diffY
        if (diffLenSq > 1e-12) {
          const d = (0.5 * ((bestX + rx) * diffX + (bestY + ry) * diffY)) / Math.sqrt(diffLenSq)
          if (d < edgeDist) edgeDist = d
        }
      }

      const f1 = Math.min(1, Math.sqrt(d1Sq) / 0.95)
      const edge = Math.min(1, Math.max(0, edgeDist) / 0.52)
      const o = idx * 4
      out[o + 2] = Math.round(f1 * 255)
      out[o + 3] = Math.round(edge * 255)
    }
  }

  const rSpan = Math.max(1e-6, rMax - rMin)
  const gSpan = Math.max(1e-6, gMax - gMin)
  for (let i = 0; i < count; i++) {
    const o = i * 4
    out[o] = Math.round(((rRaw[i] - rMin) / rSpan) * 255)
    out[o + 1] = Math.round(((gRaw[i] - gMin) / gSpan) * 255)
  }

  cachedNoiseData = out
  return out
}

/**
 * Wraps the shared cached tileable noise buffer in a Three.js DataTexture with repeat wrapping and mipmaps.
 * Safe to call in Node tests (no DOM required) and safe for each Stage instance to dispose independently.
 */
export function createStageNoiseTexture(): THREE.DataTexture {
  const tex = new THREE.DataTexture(getStageNoiseData(), STAGE_NOISE_SIZE, STAGE_NOISE_SIZE, THREE.RGBAFormat)
  tex.colorSpace = THREE.NoColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

export const STAGE_COBBLE_SIZE = 256
export const STAGE_COBBLE_PERIOD = 12
let cachedCobbleData: Uint8Array | null = null

/**
 * Generates (and caches once per process) a seamless 256×256 tileable RGBA cobble-stone map (12×12 stones/tile):
 * - R: soft-min rounded Voronoi border distance / 0.65 (exact match to MCOBBLE's `-log(acc)/16`)
 * - G: tilted dome height / 1.4 (`1 - 0.6*|c1|^2 + 0.5*dot(c1, tilt)`)
 * - B: per-stone random id in [0, 1]
 * - A: 255
 */
export function getStageCobbleData(): Uint8Array {
  if (cachedCobbleData) return cachedCobbleData
  const N = STAGE_COBBLE_SIZE
  const P = STAGE_COBBLE_PERIOD
  const out = new Uint8Array(N * N * 4)
  const jx = new Float32Array(P * P)
  const jy = new Float32Array(P * P)
  const tx = new Float32Array(P * P)
  const ty = new Float32Array(P * P)
  const ids = new Float32Array(P * P)
  for (let cy = 0; cy < P; cy++) {
    for (let cx = 0; cx < P; cx++) {
      const idx = cy * P + cx
      jx[idx] = 0.12 + 0.76 * (ih(cx, cy, 1201) / 4294967296)
      jy[idx] = 0.12 + 0.76 * (ih(cx, cy, 1202) / 4294967296)
      tx[idx] = ih(cx, cy, 1203) / 4294967296 - 0.5
      ty[idx] = ih(cx, cy, 1204) / 4294967296 - 0.5
      ids[idx] = ih(cx, cy, 1205) / 4294967296
    }
  }
  const ox = new Float32Array(9)
  const oy = new Float32Array(9)
  const nxTab = new Int32Array(N)
  const fxTab = new Float32Array(N)
  const wxTab = new Int32Array(N * 3)
  for (let p = 0; p < N; p++) {
    const q = (p / N) * P
    const n = Math.floor(q)
    nxTab[p] = n
    fxTab[p] = q - n
    wxTab[p * 3] = (n + P - 1) % P
    wxTab[p * 3 + 1] = n % P
    wxTab[p * 3 + 2] = (n + 1) % P
  }
  const modP = new Int32Array(P + 6)
  for (let i = 0; i < P + 6; i++) modP[i] = ((i - 3 + P * 4) % P)
  for (let py = 0; py < N; py++) {
    const ny = nxTab[py]
    const fy = fxTab[py]
    const wy0 = wxTab[py * 3] * P
    const wy1 = wxTab[py * 3 + 1] * P
    const wy2 = wxTab[py * 3 + 2] * P
    for (let px = 0; px < N; px++) {
      const nx = nxTab[px]
      const fx = fxTab[px]
      const wx0 = wxTab[px * 3]
      const wx1 = wxTab[px * 3 + 1]
      const wx2 = wxTab[px * 3 + 2]
      let dBest = 1e9
      let c1x = 0
      let c1y = 0
      let bkx = 0
      let bky = 0
      let k = 0
      for (let j = -1; j <= 1; j++) {
        const wy = j === -1 ? wy0 : j === 0 ? wy1 : wy2
        const jFy = j - fy
        for (let i = -1; i <= 1; i++) {
          const wx = i === -1 ? wx0 : i === 0 ? wx1 : wx2
          const cIdx = wy + wx
          const rx = i + jx[cIdx] - fx
          const ry = jFy + jy[cIdx]
          ox[k] = rx
          oy[k] = ry
          const d2 = rx * rx + ry * ry
          if (d2 < dBest) {
            dBest = d2
            c1x = rx
            c1y = ry
            bkx = i
            bky = j
          }
          k++
        }
      }
      let acc = 0
      if (bkx === 0 && bky === 0) {
        for (let m = 0; m < 9; m++) {
          if (m === 4) continue
          const dx = ox[m] - c1x
          const dy = oy[m] - c1y
          const dd = dx * dx + dy * dy
          if (dd > 1e-5) {
            const arg = (-8.0 * ((c1x + ox[m]) * dx + (c1y + oy[m]) * dy)) / Math.sqrt(dd)
            if (arg > -22) acc += Math.exp(arg)
          }
        }
      } else {
        for (let j = -1; j <= 1; j++) {
          const wy = modP[ny + bky + j + 3] * P
          const jFy = bky + j - fy
          for (let i = -1; i <= 1; i++) {
            if (i === 0 && j === 0) continue
            const wx = modP[nx + bkx + i + 3]
            const cIdx = wy + wx
            const rx = bkx + i + jx[cIdx] - fx
            const ry = jFy + jy[cIdx]
            const dx = rx - c1x
            const dy = ry - c1y
            const dd = dx * dx + dy * dy
            if (dd > 1e-5) {
              const arg = (-8.0 * ((c1x + rx) * dx + (c1y + ry) * dy)) / Math.sqrt(dd)
              if (arg > -22) acc += Math.exp(arg)
            }
          }
        }
      }
      const bIdx = modP[ny + bky + 3] * P + modP[nx + bkx + 3]
      const edgeRaw = Math.max(0, -Math.log(Math.max(acc, 1e-9)) / 16.0)
      const dome = 1.0 - 0.6 * (c1x * c1x + c1y * c1y) + (c1x * tx[bIdx] + c1y * ty[bIdx]) * 0.5
      const o = (py * N + px) * 4
      out[o] = Math.min(255, Math.max(0, Math.round((edgeRaw / 0.65) * 255)))
      out[o + 1] = Math.min(255, Math.max(0, Math.round((dome / 1.4) * 255)))
      out[o + 2] = Math.min(255, Math.max(0, Math.round(ids[bIdx] * 255)))
      out[o + 3] = 255
    }
  }
  cachedCobbleData = out
  return out
}

export function createStageCobbleTexture(): THREE.DataTexture {
  const tex = new THREE.DataTexture(getStageCobbleData(), STAGE_COBBLE_SIZE, STAGE_COBBLE_SIZE, THREE.RGBAFormat)
  tex.colorSpace = THREE.NoColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

// Pure GLSL noise library (no texture uniforms required — safe for sky, VFX, and standalone shaders).
// Hash without Sine (David Hoskins, MIT) with C2-continuous quintic interpolation so normal perturbation
// across lattice borders never shows grid creases, plus rotated-octave FBM, ridged FBM, and domain warp.
export const NOISE = /* glsl */ `
float mhash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 mhash2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float mnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
 return mix(mix(mhash(i), mhash(i + vec2(1, 0)), f.x), mix(mhash(i + vec2(0, 1)), mhash(i + vec2(1, 1)), f.x), f.y); }
float mfbm(vec2 p){ float s = 0.0, a = .5; const mat2 rot = mat2(1.6, 1.2, -1.2, 1.6);
 for (int i = 0; i < 4; i++){ s += a * mnoise(p); p = rot * p + vec2(1.7, 9.2); a *= .5; } return s; }
float mridge(vec2 p){ float s = 0.0, a = .55; const mat2 rot = mat2(1.6, 1.2, -1.2, 1.6);
 for (int i = 0; i < 3; i++){ float n = 1.0 - abs(mnoise(p) * 2.0 - 1.0); s += a * n * n; p = rot * p + vec2(3.1, 7.4); a *= .5; } return s; }
float mwarp(vec2 p){ vec2 q = vec2(mfbm(p), mfbm(p + vec2(5.2, 1.3))); return mfbm(p + (q - .5) * 1.4); }
`

// Hardware-filtered tileable noise atlas helpers for stageMaterial shaders (bound via shared.noiseMap -> tStageNoise).
// Channels: .r = smooth gradient FBM (4/tile), .g = ridged multifractal (6/tile), .b = Worley F1 (8/tile), .a = Voronoi edge (8/tile).
export const NOISE_TEX = /* glsl */ `
#define STAGE_NOISE
uniform sampler2D tStageNoise;
vec4 sNoise(vec2 p){ return texture(tStageNoise, p); }
vec4 sNoiseDual(vec2 p){
 const mat2 r = mat2(.8, .6, -.6, .8);
 return texture(tStageNoise, p) * .65 + texture(tStageNoise, r * p * 2.13 + vec2(.37, .71)) * .35;
}
vec4 sNoiseTri(vec3 p, vec3 w, float s){
 return texture(tStageNoise, p.yz * s) * w.x + texture(tStageNoise, p.xz * s) * w.y + texture(tStageNoise, p.xy * s) * w.z;
}
float sWarp(vec2 p){
 vec2 q = texture(tStageNoise, p).rg - .5;
 return texture(tStageNoise, p + q * .26).r;
}
`
