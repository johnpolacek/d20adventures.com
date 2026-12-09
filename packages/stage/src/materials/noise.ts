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

// Seamless periodic 2D gradient noise over u, v in [0, 1) with integer `period` cells per tile.
function grad2Periodic(u: number, v: number, period: number, seed: number): number {
  const x = u * period
  const y = v * period
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const ix0 = ((x0 % period) + period) % period
  const iy0 = ((y0 % period) + period) % period
  const ix1 = (ix0 + 1) % period
  const iy1 = (iy0 + 1) % period

  const g00 = ih(ix0, iy0, seed) & 15
  const g10 = ih(ix1, iy0, seed) & 15
  const g01 = ih(ix0, iy1, seed) & 15
  const g11 = ih(ix1, iy1, seed) & 15

  const n00 = GRAD_X[g00] * fx + GRAD_Y[g00] * fy
  const n10 = GRAD_X[g10] * (fx - 1) + GRAD_Y[g10] * fy
  const n01 = GRAD_X[g01] * fx + GRAD_Y[g01] * (fy - 1)
  const n11 = GRAD_X[g11] * (fx - 1) + GRAD_Y[g11] * (fy - 1)

  const sx = fade(fx)
  const sy = fade(fy)
  const nx0 = n00 + (n10 - n00) * sx
  const nx1 = n01 + (n11 - n01) * sx
  return nx0 + (nx1 - nx0) * sy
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

  let rMin = Infinity
  let rMax = -Infinity
  let gMin = Infinity
  let gMax = -Infinity

  for (let py = 0; py < N; py++) {
    const v = py / N
    const vy = v * V_PERIOD
    const cy0 = Math.floor(vy)
    for (let px = 0; px < N; px++) {
      const u = px / N
      const idx = py * N + px

      // R: 4-octave periodic gradient FBM (periods 4, 8, 16, 32)
      const fbm =
        0.5333 * grad2Periodic(u, v, 4, 101) +
        0.2667 * grad2Periodic(u, v, 8, 202) +
        0.1333 * grad2Periodic(u, v, 16, 303) +
        0.0667 * grad2Periodic(u, v, 32, 404)
      rRaw[idx] = fbm
      if (fbm < rMin) rMin = fbm
      if (fbm > rMax) rMax = fbm

      // G: 3-octave periodic ridged multifractal (periods 6, 12, 24)
      const r1 = Math.max(0, 1 - Math.abs(grad2Periodic(u, v, 6, 505) * 1.45))
      const r2 = Math.max(0, 1 - Math.abs(grad2Periodic(u, v, 12, 606) * 1.45))
      const r3 = Math.max(0, 1 - Math.abs(grad2Periodic(u, v, 24, 707) * 1.45))
      const ridged = 0.56 * r1 * r1 + 0.29 * r2 * r2 + 0.15 * r3 * r3
      gRaw[idx] = ridged
      if (ridged < gMin) gMin = ridged
      if (ridged > gMax) gMax = ridged

      // B & A: periodic Worley F1 and exact perpendicular Voronoi border distance (IQ two-pass)
      const vx = u * V_PERIOD
      const cx0 = Math.floor(vx)
      let d1Sq = 1e9
      let bestX = 0
      let bestY = 0
      let bestDx = 0
      let bestDy = 0

      for (let dy = -1; dy <= 1; dy++) {
        const wy = (((cy0 + dy) % V_PERIOD) + V_PERIOD) % V_PERIOD
        for (let dx = -1; dx <= 1; dx++) {
          const wx = (((cx0 + dx) % V_PERIOD) + V_PERIOD) % V_PERIOD
          const cIdx = wy * V_PERIOD + wx
          const rx = cx0 + dx + jx[cIdx] - vx
          const ry = cy0 + dy + jy[cIdx] - vy
          const dSq = rx * rx + ry * ry
          if (dSq < d1Sq) {
            d1Sq = dSq
            bestX = rx
            bestY = ry
            bestDx = dx
            bestDy = dy
          }
        }
      }

      let edgeDist = 1e9
      for (let dy = -1; dy <= 1; dy++) {
        const wy = (((cy0 + dy) % V_PERIOD) + V_PERIOD) % V_PERIOD
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === bestDx && dy === bestDy) continue
          const wx = (((cx0 + dx) % V_PERIOD) + V_PERIOD) % V_PERIOD
          const cIdx = wy * V_PERIOD + wx
          const rx = cx0 + dx + jx[cIdx] - vx
          const ry = cy0 + dy + jy[cIdx] - vy
          const diffX = rx - bestX
          const diffY = ry - bestY
          const diffLen = Math.hypot(diffX, diffY)
          if (diffLen > 1e-6) {
            const midX = 0.5 * (bestX + rx)
            const midY = 0.5 * (bestY + ry)
            const d = (midX * diffX + midY * diffY) / diffLen
            if (d < edgeDist) edgeDist = d
          }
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
