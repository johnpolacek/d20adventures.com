// Anisotropic Kajiya-Kay hair shading + Marschner TT backlight transmission for figures carrying
// offline-baked flow-field attributes (_HAIR_TANGENT, _HAIR_PROXY).
//
// Attribution: Kajiya-Kay dual-lobe specular shift, proxy-normal blending, and Marschner TT rim math
// adapted from vibegameengine/mesh-2-hair (MIT License, packages/plugin-mesh2hair/src/mesh2hair/stages/6_hairShaderMaterial.ts)
// and ported to Three.js WebGL MeshStandardMaterial onBeforeCompile so hair integrates with real Stage lights,
// skinning, shadows, fog, and AgX tone mapping without WebGPU or RGBA32F targets.

import * as THREE from "three"

/** glTF custom attribute names written by asset-library/pipeline/hair.ts (uppercase per glTF spec). */
export const GLTF_HAIR_TANGENT = "_HAIR_TANGENT"
export const GLTF_HAIR_PROXY = "_HAIR_PROXY"

/** Three.js BufferGeometry attribute names created by GLTFLoader (lowercased automatically). */
export const HAIR_TANGENT_ATTR = "_hair_tangent"
export const HAIR_PROXY_ATTR = "_hair_proxy"

export interface HairShaderOptions {
  /** Initial enable state (1 = on, 0 = off for Before/After comparison). */
  enabled?: boolean
  /** Blend factor toward smoothed sculptural proxy normal (0..1, default 0.25). */
  normalTransfer?: number
  /** Overall anisotropic specular strength (0..1.5, default 0.72). */
  anisotropy?: number
  /** Primary Kajiya-Kay specular exponent (default 58). */
  specSharpness?: number
  /** Warm Marschner TT backlight rim strength (default 0.36). */
  rimTransmission?: number
  /** Lock-valley cavity occlusion depth (default 0.56). */
  cavityAO?: number
  /** Procedural micro-fiber streak breakup strength (default 0.72). */
  fiberDetail?: number
  /** Procedural micro-fiber spatial frequency in object space (default 265). */
  fiberFreq?: number
  /** Minimum base PBR roughness on hair so isotropic GGX yields to Kajiya-Kay (default 0.90). */
  roughFloor?: number
  /** Fine strands drawn out along the flow, in place of the coarse fibers (0..1, default 0: none). Set `uHairStrandFreq` too. */
  strands?: number
}

export interface HairUniforms {
  uHairEnable: { value: number }
  uHairNormalTransfer: { value: number }
  uHairAnisotropy: { value: number }
  uHairSpecSharpness: { value: number }
  uHairRimTransmission: { value: number }
  uHairCavityAO: { value: number }
  uHairFiberDetail: { value: number }
  uHairFiberFreq: { value: number }
  uHairRoughFloor: { value: number }
  uHairStrands: { value: number }
  /** Strands to a unit of the model. */
  uHairStrandFreq: { value: number }
}

export function createHairUniforms(opts: HairShaderOptions = {}): HairUniforms {
  return {
    uHairEnable: { value: opts.enabled === false ? 0 : 1 },
    uHairNormalTransfer: { value: opts.normalTransfer ?? 0.25 },
    uHairAnisotropy: { value: opts.anisotropy ?? 0.72 },
    uHairSpecSharpness: { value: opts.specSharpness ?? 58 },
    uHairRimTransmission: { value: opts.rimTransmission ?? 0.36 },
    uHairCavityAO: { value: opts.cavityAO ?? 0.56 },
    uHairFiberDetail: { value: opts.fiberDetail ?? 0.72 },
    uHairFiberFreq: { value: opts.fiberFreq ?? 265 },
    uHairRoughFloor: { value: opts.roughFloor ?? 0.9 },
    uHairStrands: { value: opts.strands ?? 0 },
    uHairStrandFreq: { value: 600 },
  }
}

export function meshHasHairAttributes(mesh: THREE.Mesh): boolean {
  const attrs = mesh.geometry?.attributes
  return Boolean(attrs && attrs[HAIR_TANGENT_ATTR] && attrs[HAIR_PROXY_ATTR])
}

export function hasHairAttributes(root: THREE.Object3D): boolean {
  let found = false
  root.traverse((o) => {
    if (!found && o instanceof THREE.Mesh && meshHasHairAttributes(o)) found = true
  })
  return found
}

type ShaderLike = {
  uniforms: Record<string, { value: unknown }>
  vertexShader: string
  fragmentShader: string
}

const HAIR_VERT_COMMON = `#include <common>
attribute vec4 _hair_tangent;
attribute vec4 _hair_proxy;
varying vec3 vHairTangentView;
varying vec3 vHairProxyView;
varying vec2 vHairMaskCav;
varying vec3 vHairObjPos;
varying vec3 vHairTanObj;`

const HAIR_VERT_BEGIN_NORMAL = `#include <beginnormal_vertex>
vec3 hairTan = _hair_tangent.xyz;
vec3 hairProxyN = _hair_proxy.xyz;`

const HAIR_VERT_SKIN_NORMAL = `#include <skinnormal_vertex>
#ifdef USE_SKINNING
  hairTan = vec3(skinMatrix * vec4(hairTan, 0.0));
  hairProxyN = vec3(skinMatrix * vec4(hairProxyN, 0.0));
#endif`

const HAIR_VERT_DEFAULT_NORMAL = `#include <defaultnormal_vertex>
vHairTangentView = normalize(normalMatrix * hairTan);
vHairProxyView = normalize(normalMatrix * hairProxyN);
vHairMaskCav = vec2(clamp(_hair_tangent.w, 0.0, 1.0), clamp(_hair_proxy.w, 0.0, 1.0));
vHairObjPos = position;
vHairTanObj = normalize(_hair_tangent.xyz + vec3(0.0, -1e-5, 0.0));`

const HAIR_FRAG_COMMON = `#include <common>
uniform float uHairEnable;
uniform float uHairNormalTransfer;
uniform float uHairAnisotropy;
uniform float uHairSpecSharpness;
uniform float uHairRimTransmission;
uniform float uHairCavityAO;
uniform float uHairFiberDetail;
uniform float uHairFiberFreq;
uniform float uHairRoughFloor;
uniform float uHairStrands;
uniform float uHairStrandFreq;
varying vec3 vHairTangentView;
varying vec3 vHairProxyView;
varying vec2 vHairMaskCav;
varying vec3 vHairObjPos;
varying vec3 vHairTanObj;

float d20HairHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float d20HairNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(d20HairHash(i + vec3(0.0, 0.0, 0.0)), d20HairHash(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(d20HairHash(i + vec3(0.0, 1.0, 0.0)), d20HairHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(d20HairHash(i + vec3(0.0, 0.0, 1.0)), d20HairHash(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(d20HairHash(i + vec3(0.0, 1.0, 1.0)), d20HairHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z
  );
}
float d20KajiyaKay(vec3 T, vec3 V, vec3 L, float exponent) {
  vec3 H = normalize(L + V);
  float dotTH = clamp(dot(T, H), -1.0, 1.0);
  float sinTH = sqrt(max(0.0001, 1.0 - dotTH * dotTH));
  float dirAtten = smoothstep(-1.0, 0.0, dotTH);
  return dirAtten * pow(sinTH, exponent);
}
void d20AccumulateHairLight(
  vec3 L, vec3 LC, vec3 N, vec3 V, vec3 tPrimary, vec3 tSecondary,
  vec3 hairAlb, float specSharpness, float specGain, float aoCav,
  inout vec3 hairSpec, inout vec3 hairRim
) {
  float nDotL = dot(N, L);
  float wrap = clamp((nDotL + 0.45) / 1.45, 0.0, 1.0);
  float s1 = d20KajiyaKay(tPrimary, V, L, max(8.0, specSharpness));
  float s2 = d20KajiyaKay(tSecondary, V, L, max(10.0, specSharpness * 0.42));
  vec3 c1 = mix(vec3(1.0, 0.97, 0.92), hairAlb * 1.4 + vec3(0.14), 0.35);
  // Drawn as strands, the shine is the hair's own colour made bright. White, it lies on the head as a grey patch.
  c1 = mix(c1, hairAlb * 3.4 + vec3(0.03), uHairStrands * 0.85);
  vec3 c2 = hairAlb * 2.2 + vec3(0.05, 0.03, 0.02);
  hairSpec += LC * (c1 * s1 * specGain + c2 * s2 * (specGain * 1.25)) * wrap * aoCav;

  float fres = pow(1.0 - max(0.0, dot(N, V)), 3.0);
  float back = pow(clamp(dot(-L, V) * 0.5 + 0.5, 0.0, 1.0), 2.0);
  vec3 transCol = hairAlb * 1.6 + vec3(0.10, 0.06, 0.03);
  hairRim += LC * transCol * fres * (0.20 + back * 0.80);
}`

const HAIR_FRAG_COLOR = `#include <color_fragment>
float _d20HairMask = vHairMaskCav.x * uHairEnable;
float _d20HairFiber = 0.5;
float _d20HairShift = 0.0;
if (_d20HairMask > 0.01) {
  vec3 _hTObj = normalize(vHairTanObj);
  float _hAlong = dot(vHairObjPos, _hTObj);
  vec3 _hAcross = vHairObjPos - _hTObj * _hAlong;
  vec3 _hP = _hAcross * uHairFiberFreq + _hTObj * (_hAlong * uHairFiberFreq * 0.14);
  float _hN1 = d20HairNoise(_hP);
  float _hN2 = d20HairNoise(_hP * 2.15 + vec3(5.3, 1.7, 9.1));
  _d20HairFiber = _hN1 * 0.62 + _hN2 * 0.38;
  // Strands: noise smeared along the hair's own flow, so it draws out into lines that follow every lock. They go once
  // they are finer than the pixels.
  float _hStrand = 0.0;
  if (uHairStrands > 0.0) {
    vec3 _hQ = vHairObjPos * uHairStrandFreq;
    float _hPixel = max(length(dFdx(_hQ)), length(dFdy(_hQ)));
    float _hNear = uHairStrands * (1.0 - smoothstep(0.5, 1.4, _hPixel));
    if (_hNear > 0.0) {
      float _hSum = 0.0;
      for (int i = -5; i <= 5; i++) _hSum += d20HairNoise(_hQ + _hTObj * (float(i) * 1.2));
      _hStrand = clamp((_hSum / 11.0 - 0.5) * 9.0, -1.0, 1.0) * _hNear;
      _d20HairFiber = mix(_d20HairFiber, 0.5 + _hStrand * 0.5, _hNear);
    }
  }
  _d20HairShift = (_d20HairFiber - 0.5) * 0.40 * uHairFiberDetail;

  float _hCav = vHairMaskCav.y;
  vec3 _hCavTint = mix(vec3(1.0), pow(max(diffuseColor.rgb, vec3(0.02)), vec3(0.32)) * (1.0 - uHairCavityAO * 0.56), _hCav * _d20HairMask);
  diffuseColor.rgb *= _hCavTint;
  diffuseColor.rgb *= mix(1.0, 0.89 + _d20HairFiber * 0.22, _d20HairMask * uHairFiberDetail * 0.72);
  diffuseColor.rgb *= 1.0 + _hStrand * 0.6 * _d20HairMask;
}`

const HAIR_FRAG_ROUGHNESS = `#include <roughnessmap_fragment>
if (_d20HairMask > 0.01) {
  roughnessFactor = mix(roughnessFactor, max(roughnessFactor, uHairRoughFloor), _d20HairMask);
}`

const HAIR_FRAG_NORMAL = `#include <normal_fragment_maps>
if (_d20HairMask > 0.01) {
  vec3 _hPN = normalize(vHairProxyView);
  vec3 _hT = normalize(vHairTangentView - normal * dot(vHairTangentView, normal) + vec3(0.0, -1e-5, 0.0));
  vec3 _hB = normalize(cross(_hT, normal) + vec3(1e-5, 0.0, 0.0));
  float _hGroove = (_d20HairFiber - 0.5) * 0.30 * uHairFiberDetail;
  vec3 _hFN = normalize(normal + _hB * _hGroove);
  vec3 _hBlendN = normalize(mix(_hFN, _hPN, uHairNormalTransfer));
  normal = normalize(mix(normal, _hBlendN, _d20HairMask));
}`

const HAIR_FRAG_LIGHTS = `#include <lights_fragment_end>
if (_d20HairMask > 0.01) {
  vec3 _hTV = normalize(vHairTangentView - normal * dot(vHairTangentView, normal) + vec3(0.0, -1e-5, 0.0));
  vec3 _hV = normalize(geometryViewDir);
  vec3 _hAlb = max(diffuseColor.rgb, vec3(0.02));
  float _hAlbLuma = dot(_hAlb, vec3(0.2126, 0.7152, 0.0722));
  float _hSpecGain = mix(0.095, 0.20, smoothstep(0.05, 0.55, _hAlbLuma));
  vec3 _hT1 = normalize(_hTV + normal * (-0.12 + _d20HairShift));
  vec3 _hT2 = normalize(_hTV + normal * (0.20 - _d20HairShift * 1.15));
  float _hAoCav = clamp(1.0 - vHairMaskCav.y * uHairCavityAO * 0.65, 0.25, 1.0);
  vec3 _hSpec = vec3(0.0);
  vec3 _hRim = vec3(0.0);

  #if NUM_DIR_LIGHTS > 0
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
    d20AccumulateHairLight(
      directionalLights[i].direction, directionalLights[i].color,
      normal, _hV, _hT1, _hT2, _hAlb, uHairSpecSharpness, _hSpecGain, _hAoCav, _hSpec, _hRim
    );
  }
  #pragma unroll_loop_end
  #endif

  #if NUM_SPOT_LIGHTS > 0
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_SPOT_LIGHTS; i++) {
    {
      vec3 _slVec = spotLights[i].position - geometryPosition;
      float _slDist = length(_slVec);
      vec3 _slDir = _slVec / max(_slDist, 1e-4);
      float _slCos = dot(_slDir, spotLights[i].direction);
      float _slSpot = smoothstep(spotLights[i].coneCos, spotLights[i].penumbraCos, _slCos);
      float _slAtten = getDistanceAttenuation(_slDist, spotLights[i].distance, spotLights[i].decay) * _slSpot;
      if (_slAtten > 0.001) {
        d20AccumulateHairLight(
          _slDir, spotLights[i].color * _slAtten,
          normal, _hV, _hT1, _hT2, _hAlb, uHairSpecSharpness, _hSpecGain, _hAoCav, _hSpec, _hRim
        );
      }
    }
  }
  #pragma unroll_loop_end
  #endif

  #if NUM_POINT_LIGHTS > 0
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
    {
      vec3 _plVec = pointLights[i].position - geometryPosition;
      float _plDist = length(_plVec);
      vec3 _plDir = _plVec / max(_plDist, 1e-4);
      float _plAtten = getDistanceAttenuation(_plDist, pointLights[i].distance, pointLights[i].decay);
      if (_plAtten > 0.001) {
        d20AccumulateHairLight(
          _plDir, pointLights[i].color * _plAtten,
          normal, _hV, _hT1, _hT2, _hAlb, uHairSpecSharpness, _hSpecGain, _hAoCav, _hSpec, _hRim
        );
      }
    }
  }
  #pragma unroll_loop_end
  #endif

  // What a hair reflects has been through it, so it takes its colour. White, it greys the head wherever it turns away.
  vec3 _hThrough = mix(vec3(1.0), min(_hAlb * 2.6, vec3(1.0)), uHairStrands * _d20HairMask);
  reflectedLight.indirectSpecular *= _hThrough;
  reflectedLight.directSpecular *= _hThrough;
  reflectedLight.directSpecular += _hSpec * uHairAnisotropy * _d20HairMask;
  reflectedLight.indirectDiffuse += _hRim * uHairRimTransmission * 0.16 * _d20HairMask;
}`

/** Patches a Three.js MeshStandardMaterial shader in-place with flow-aligned Kajiya-Kay hair shading. */
export function patchHairShader(shader: ShaderLike, uniforms: HairUniforms): void {
  Object.assign(shader.uniforms, uniforms)
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", HAIR_VERT_COMMON)
    .replace("#include <beginnormal_vertex>", HAIR_VERT_BEGIN_NORMAL)
    .replace("#include <skinnormal_vertex>", HAIR_VERT_SKIN_NORMAL)
    .replace("#include <defaultnormal_vertex>", HAIR_VERT_DEFAULT_NORMAL)

  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", HAIR_FRAG_COMMON)
    .replace("#include <color_fragment>", HAIR_FRAG_COLOR)
    .replace("#include <roughnessmap_fragment>", HAIR_FRAG_ROUGHNESS)
    .replace("#include <normal_fragment_maps>", HAIR_FRAG_NORMAL)
    .replace("#include <lights_fragment_end>", HAIR_FRAG_LIGHTS)
}

export interface FigureHairController {
  hasHair: boolean
  uniforms: HairUniforms
  setEnabled: (on: boolean) => void
}

/**
 * Attaches flow-aligned Kajiya-Kay hair shading to every MeshStandardMaterial under `root` whose mesh
 * carries `_hair_tangent` and `_hair_proxy` vertex attributes. Preserves any existing `onBeforeCompile`.
 * `given` is the hair a figure's finish already has (finish.ts).
 */
export function applyFigureHair(root: THREE.Object3D, opts: HairShaderOptions = {}, given?: HairUniforms): FigureHairController {
  const uniforms = given ?? createHairUniforms(opts)
  if (given && opts.enabled !== undefined) given.uHairEnable.value = opts.enabled ? 1 : 0
  const patched = new Set<THREE.Material>()
  let hasHair = false

  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !meshHasHairAttributes(o)) return
    hasHair = true
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    for (const mat of mats) {
      if (!(mat instanceof THREE.MeshStandardMaterial) || patched.has(mat) || mat.userData.hairShaded) continue
      patched.add(mat)
      const prevCompile = mat.onBeforeCompile
      const prevKey = mat.customProgramCacheKey?.bind(mat)
      mat.customProgramCacheKey = () => `${prevKey ? prevKey() : "std"}|d20-hair-v1`
      mat.onBeforeCompile = (shader, renderer) => {
        prevCompile?.call(mat, shader, renderer)
        patchHairShader(shader, uniforms)
      }
      mat.needsUpdate = true
    }
  })

  return {
    hasHair,
    uniforms,
    setEnabled(on: boolean) {
      uniforms.uHairEnable.value = on ? 1 : 0
    },
  }
}
