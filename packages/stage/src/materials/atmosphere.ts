import * as THREE from "three"
import { type bakeFireRadiance, FIRE_BOUNCE } from "./fire-radiance"
import { type GroundUniforms, patchGround } from "./ground"
import type { AtmosphereSpec } from "../room-lighting"
import { createStageCobbleTexture, createStageNoiseTexture, NOISE, NOISE_TEX } from "./noise"

export { NOISE, NOISE_TEX }

// Sky and projected clouds share a clock and direction. Neutral sets use moonlight.
export const CLOUD_DRIFT = "vec2(.006, .002)"
export function sunlit(a: AtmosphereSpec) {
  return a.grade === "warm" && a.sky.moon === 0 && a.sun.intensity > 0 && a.sun.direction[1] > 0
}
export function cloudShadowStrength(a: AtmosphereSpec, outdoors: number) {
  return sunlit(a) ? a.sky.clouds * outdoors : 0
}

// Where a corner of the set was built, for a material that takes its pattern from the world. The bank's meshes are moved
// by exactly `uBank`, and are read as if they had never moved, or their moss would swim as they go by.
export const BAKED = `
uniform vec2 uBank;
vec3 baked(vec3 at) {
  vec2 off = abs(modelMatrix[3].xz - uBank);
  return off.x + off.y < 1e-4 ? at - vec3(uBank.x, 0.0, uBank.y) : at;
}`

// Uniforms every Stage material shares: animation time, wind strength and the sun direction (world space).
// One set per Stage instance, handed to each material factory.
export interface SharedUniforms {
  time: { value: number }
  wind: { value: number }
  sun: { value: THREE.Vector3 }
  cloudShadow: { value: number }
  fireBounce: ReturnType<typeof bakeFireRadiance>
  // Loose earth on the set's ground and at the foot of what stands there (materials/ground.ts). Null: the set asks for none.
  ground: GroundUniforms | null
  // The Asset Library switches the material and screen-space shadows together, mid-shot.
  beforeShadows: { value: boolean }
  beforePost: { value: boolean }
  beforeVfx: { value: boolean }
  beforeAA: { value: boolean }
  beforeMaterials: { value: boolean }
  // How the haze tints toward the sun: warm sunlight by default, set from the atmosphere's `glow` for a moon.
  sunTint: { value: THREE.Vector3 }
  // 1 warms the colour grade of painted figures (as the paint pass does); 0 keeps it neutral for moonlit sets.
  warmth: { value: number }
  // How far the bank has gone by a boat adrift, in metres (bank.ts). What is on it keeps its grain: see `BAKED`.
  bank: { value: THREE.Vector2 }
  // Metres from the camera before the haze begins.
  fogStart: { value: number }
  // Ground-hugging volumetric mist: x = peak density (0 off), y = floor world y, z = scale height (m), w = start (m).
  groundMist: { value: THREE.Vector4 }
  groundMistColor: { value: THREE.Color }
  groundMistWisp: { value: number }
  // The planar water reflection (render/mirror.ts): its texture, the matrix from world space into it, and 1 while drawn.
  reflectMap: { value: THREE.Texture | null }
  reflectMatrix: { value: THREE.Matrix4 }
  mirrorOn: { value: number }
  // Shared tileable 256×256 RGBA procedural noise atlas (R=gradient FBM, G=ridged, B=Worley F1, A=Voronoi edge).
  noiseMap: { value: THREE.DataTexture }
  // Lazily created tileable 256×256 RGBA cobble Voronoi lookup (R=border dist, G=dome, B=stone id).
  cobbleMap: { value: THREE.DataTexture | null }
}
export function ensureCobbleTexture(shared: SharedUniforms): THREE.DataTexture {
  if (!shared.cobbleMap.value) shared.cobbleMap.value = createStageCobbleTexture()
  return shared.cobbleMap.value
}
export function createShared(): SharedUniforms {
  return {
    time: { value: 0 },
    wind: { value: 0.8 },
    sun: { value: new THREE.Vector3(-0.8, 0.55, 0.32).normalize() },
    cloudShadow: { value: 0 },
    fireBounce: null,
    ground: null,
    beforeShadows: { value: false },
    beforePost: { value: false },
    beforeVfx: { value: false },
    beforeAA: { value: false },
    beforeMaterials: { value: false },
    sunTint: { value: new THREE.Vector3(1.45, 1.18, 0.86) },
    warmth: { value: 1 },
    bank: { value: new THREE.Vector2() },
    fogStart: { value: 0 },
    groundMist: { value: new THREE.Vector4(0, 0, 3.5, 6) },
    groundMistColor: { value: new THREE.Color("#5c9cb4") },
    groundMistWisp: { value: 0.65 },
    reflectMap: { value: null },
    reflectMatrix: { value: new THREE.Matrix4() },
    mirrorOn: { value: 0 },
    noiseMap: { value: createStageNoiseTexture() },
    cobbleMap: { value: null },
  }
}

type Shader = THREE.WebGLProgramParametersWithUniforms

// Aerial perspective: exponential height fog whose colour warms toward the sun, so distant towers dissolve into
// sunlit haze, plus an optional ground-hugging volumetric mist layer integrated along the view ray in 3D world space.
// Patched into each Stage material's own shader (never into three's global ShaderChunk), so any other three.js on the
// page keeps stock fog. The fog colour and density come from scene.fog as usual.
const FOG_PARS_VERTEX = "#ifdef USE_FOG\nvarying vec3 vFogView;\n#endif"
const FOG_VERTEX = "#ifdef USE_FOG\nvFogView = mvPosition.xyz;\n#endif"
const FOG_PARS_FRAGMENT = `#ifdef USE_FOG
uniform vec3 fogColor; uniform vec3 uSunDir; uniform vec3 uSunTint; uniform float uFogStart; uniform float uFogTime;
uniform vec4 uGroundMist; uniform vec3 uGroundMistColor; uniform float uGroundMistWisp;
varying vec3 vFogView;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear; uniform float fogFar;
#endif
float fogHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float fogNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
 return mix(mix(fogHash(i), fogHash(i + vec2(1.0, 0.0)), f.x), mix(fogHash(i + vec2(0.0, 1.0)), fogHash(i + vec2(1.0, 1.0)), f.x), f.y); }
#endif`
const FOG_FRAGMENT = `#ifdef USE_FOG
{
 #ifdef FOG_EXP2
 float fd = fogDensity;
 #else
 float fd = 1.0 / max(fogFar, 1.0);
 #endif
 float dist = length(vFogView);
 vec3 dir = vFogView / max(dist, 1e-3);
 vec3 upV = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
 vec3 sunV = (viewMatrix * vec4(uSunDir, 0.0)).xyz;
 float k = 0.0085;
 float ry = dot(dir, upV) * dist * k;
 float optical = fd * exp(-k * max(cameraPosition.y, 0.0)) * max(dist - uFogStart, 0.0) * (abs(ry) > 1e-4 ? (1.0 - exp(-ry)) / ry : 1.0);
 float groundOpt = 0.0;
 if (uGroundMist.x > 0.0) {
  float gmDens = uGroundMist.x;
  float gmLevel = uGroundMist.y;
  float gmH = max(uGroundMist.z, 0.25);
  float gmStart = uGroundMist.w;
  vec3 dirW = dir * mat3(viewMatrix);
  // In the planar water reflection pass the virtual camera sits below the water plane: start integrating where the ray
  // leaves the water so submerged virtual length is never fogged.
  float tEnter = (cameraPosition.y < gmLevel && dirW.y > 1e-4) ? (gmLevel - cameraPosition.y) / dirW.y : 0.0;
  float t0 = max(gmStart * 0.5, tEnter);
  float tNearEnd = min(dist, 85.0);
  if (tNearEnd > t0) {
   float span = tNearEnd - t0;
   float stops[7];
   stops[0] = 0.0; stops[1] = 0.08; stops[2] = 0.19; stops[3] = 0.34; stops[4] = 0.52; stops[5] = 0.74; stops[6] = 1.0;
   for (int i = 0; i < 6; i++) {
    float ta = t0 + span * stops[i];
    float tb = t0 + span * stops[i + 1];
    float seg = tb - ta;
    float tm = 0.5 * (ta + tb);
    float nearFade = smoothstep(gmStart, gmStart + 14.0, tm);
    // Nothing of the mist is left this near the lens, so its noise need not be worked out.
    if (nearFade <= 0.0) continue;
    vec3 pm = cameraPosition + dirW * tm;
    float ya = max(cameraPosition.y + dirW.y * ta - gmLevel, 0.0);
    float yb = max(cameraPosition.y + dirW.y * tb - gmLevel, 0.0);
    float dy = (yb - ya) / gmH;
    float hInt = exp(-ya / gmH) * (abs(dy) > 1e-3 ? (1.0 - exp(-dy)) / dy : 1.0);
    vec2 uv1 = pm.xz * 0.042 + vec2(uFogTime * 0.016, uFogTime * 0.007) + vec2(pm.y * 0.05, -pm.y * 0.04);
    vec2 uv2 = pm.xz * 0.095 - vec2(uFogTime * 0.011, -uFogTime * 0.019) + vec2(-pm.y * 0.09, pm.y * 0.07);
    float n = fogNoise(uv1) * 0.65 + fogNoise(uv2) * 0.35;
    // Billow the mist's top height organically so it never reads as a flat horizontal sheet from above.
    float topBillow = exp(-max(pm.y - gmLevel, 0.0) / (gmH * (0.6 + 0.9 * n)));
    float bank = mix(1.0, smoothstep(0.18, 0.8, n) * 1.65, uGroundMistWisp);
    groundOpt += gmDens * seg * mix(hInt, topBillow, uGroundMistWisp * 0.45) * bank * nearFade;
   }
  }
  if (dist > 85.0) {
   float ta = max(85.0, t0);
   float tailSeg = dist - ta;
   if (tailSeg > 0.0) {
    float ya = max(cameraPosition.y + dirW.y * ta - gmLevel, 0.0);
    float yb = max(cameraPosition.y + dirW.y * dist - gmLevel, 0.0);
    float dy = (yb - ya) / gmH;
    float hInt = exp(-ya / gmH) * (abs(dy) > 1e-3 ? (1.0 - exp(-dy)) / dy : 1.0);
    groundOpt += gmDens * tailSeg * hInt;
   }
  }
 }
 float totalOpt = optical + groundOpt;
 float f = 1.0 - exp(-totalOpt);
 float s = max(dot(dir, sunV), 0.0);
 vec3 haze = mix(fogColor, fogColor * uSunTint, pow(s, 5.0) * .75);
 haze = mix(haze * vec3(1.08, .98, .9), haze, smoothstep(20.0, 220.0, dist));
 if (groundOpt > 0.0) {
  vec3 mistCol = mix(uGroundMistColor, uGroundMistColor * uSunTint, pow(s, 4.0) * .55);
  haze = mix(haze, mistCol, groundOpt / max(totalOpt, 1e-5));
 }
 gl_FragColor.rgb = mix(gl_FragColor.rgb, haze, f);
}
#endif`

// three's PCF filter turns its five taps by a noise tied to the screen pixel, meant for a renderer that averages frames.
// Ours doesn't, so a shadow's edge is dithered in screen space and crawls when the camera moves. Here it takes a fixed
// 3×3 grid of hardware-filtered taps instead, the same in every frame.
const PCF_NOISE = /float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;\s*shadow = \([\s\S]*?\) \* 0\.2;/
const SHADOW_PARS_FRAGMENT = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
  PCF_NOISE,
  `// For a one-texel radius the three linear comparisons on each axis cover four
    // texels with weights [1-f, 1, 1, f]. Pair the neighbours to get the same 3x3
    // filter with four hardware reads. Wider authored kernels still need all nine.
    if (shadowRadius == 1.0) {
      vec2 f = fract(shadowCoord.xy * shadowMapSize - .5);
      vec2 a = 2.0 - f, b = 1.0 + f;
      vec2 lo = shadowCoord.xy + (1.0 / a - 1.0 - f) * texelSize;
      vec2 hi = shadowCoord.xy + (1.0 + f / b - f) * texelSize;
      shadow = a.x * a.y * texture(shadowMap, vec3(lo, shadowCoord.z))
             + b.x * a.y * texture(shadowMap, vec3(hi.x, lo.y, shadowCoord.z))
             + a.x * b.y * texture(shadowMap, vec3(lo.x, hi.y, shadowCoord.z))
             + b.x * b.y * texture(shadowMap, vec3(hi, shadowCoord.z));
    } else {
      shadow = 0.0;
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++)
        shadow += texture(shadowMap, vec3(shadowCoord.xy + vec2(x, y) * radius, shadowCoord.z));
    }
    shadow /= 9.0;`,
)
if (SHADOW_PARS_FRAGMENT === THREE.ShaderChunk.shadowmap_pars_fragment) console.warn("[stage] three's PCF shadow chunk changed: shadows keep their screen noise")

// Wrap only the directional light lookup. Leave lights_fragment_begin intact so the
// capsule patch can still expand it, and leave the fill, lamps and emissive term alone.
const STAGE_LIGHTS = `#include <lights_pars_begin>
uniform bool uBeforeShadows, uBeforeMaterials, uBeforeVfx;
float cavityAO = 1.0;
#if NUM_DIR_LIGHTS > 0
uniform float uCloudShadow;
#ifndef STAGE_NOISE
uniform sampler2D tStageNoise;
#endif
void stageDirectionalLight(DirectionalLight source, out IncidentLight light, vec3 n){
 getDirectionalLightInfo(source, light);
 if (uBeforeShadows) return;
 float grazing = 1.0 - saturate(dot(n, light.direction));
 light.color *= 1.0 - .65 * (1.0 - cavityAO) * grazing;
 #ifdef USE_FOG
 if (uCloudShadow > 0.0 && dot(light.direction, mat3(viewMatrix) * uSunDir) > .999) {
  vec3 world = cameraPosition + vFogView * mat3(viewMatrix);
  vec2 projected = world.xz + (90.0 - world.y) * uSunDir.xz / max(.12, uSunDir.y);
  vec2 uv = projected / 90.0 + uFogTime * ${CLOUD_DRIFT};
  float cover = textureLod(tStageNoise, uv * .55, 2.0).r;
  light.color *= 1.0 - .16 * uCloudShadow * smoothstep(.46, .78, cover);
 }
 #endif
}
#define getDirectionalLightInfo(source, light) stageDirectionalLight(source, light, geometryNormal)
#endif`

// Cavity masks are computed with the material colour and also take light out of the
// environment reflection. Keep Three's own map independent and its dotNV in scope.
export const CAVITY_FRAGMENT = `
if (uBeforeShadows) cavityAO = 1.0;
#include <aomap_fragment>
reflectedLight.indirectDiffuse *= cavityAO;
#if defined(USE_ENVMAP) && defined(STANDARD)
{
 float cavityNV = saturate(dot(geometryNormal, geometryViewDir));
 reflectedLight.indirectSpecular *= computeSpecularOcclusion(cavityNV, cavityAO, material.roughness);
}
#endif`

export function patchFog(s: Shader, shared: SharedUniforms) {
  s.fragmentShader = s.fragmentShader.replace("#include <shadowmap_pars_fragment>", SHADOW_PARS_FRAGMENT)
  s.fragmentShader = s.fragmentShader.replace("#include <lights_pars_begin>", STAGE_LIGHTS)
  if (shared.fireBounce && s.fragmentShader.includes("#include <lights_fragment_end>")) {
    Object.assign(s.uniforms, shared.fireBounce)
    s.fragmentShader = `uniform sampler2D tFireBounce;
uniform vec3 uFireOrigin;
uniform vec2 uFireScale;
` + s.fragmentShader.replace("#include <lights_fragment_end>", FIRE_BOUNCE)
  }
  s.uniforms.tStageNoise = shared.noiseMap
  s.uniforms.uCloudShadow = shared.cloudShadow
  s.uniforms.uBeforeShadows = shared.beforeShadows
  s.uniforms.uBeforeVfx = shared.beforeVfx
  s.uniforms.uBeforeMaterials = shared.beforeMaterials
  s.uniforms.uSunDir = shared.sun
  s.uniforms.uSunTint = shared.sunTint
  s.uniforms.uFogStart = shared.fogStart
  s.uniforms.uFogTime = shared.time
  s.uniforms.uGroundMist = shared.groundMist
  s.uniforms.uGroundMistColor = shared.groundMistColor
  s.uniforms.uGroundMistWisp = shared.groundMistWisp
  s.vertexShader = s.vertexShader.replace("#include <fog_pars_vertex>", FOG_PARS_VERTEX).replace("#include <fog_vertex>", FOG_VERTEX)
  s.fragmentShader = s.fragmentShader.replace("#include <fog_pars_fragment>", FOG_PARS_FRAGMENT).replace("#include <fog_fragment>", FOG_FRAGMENT)
}

const atmospherePatched = new WeakSet<THREE.Material>()

function isLitStageMaterial(material: THREE.Material): boolean {
  return (
    material instanceof THREE.MeshStandardMaterial ||
    material instanceof THREE.MeshPhysicalMaterial ||
    material instanceof THREE.MeshLambertMaterial ||
    material instanceof THREE.MeshPhongMaterial ||
    material instanceof THREE.MeshToonMaterial
  )
}

// Every material in a Stage scene goes through here: its own patch first (which may append after a fog include),
// then the scoped atmosphere. The cache key must name the patch, since three otherwise keys on the callback's source.
export function stageMaterial<T extends THREE.Material>(m: T, shared: SharedUniforms, key: string, patch?: (s: Shader) => void): T {
  atmospherePatched.add(m)
  m.onBeforeCompile = (s) => {
    patch?.(s)
    if (shared.ground && m.userData.ground) patchGround(s, shared.ground, m.userData.ground)
    // Keep the same program on both sides. Three derives sheenColor from sheen on upload.
    if (m instanceof THREE.MeshPhysicalMaterial) {
      s.fragmentShader = s.fragmentShader.replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
 if (uBeforeMaterials) material.clearcoat = 0.0;
#endif
#ifdef USE_SHEEN
 if (uBeforeMaterials) material.sheenColor = vec3(0.0);
#endif`)
    }
    patchFog(s, shared)
  }
  m.customProgramCacheKey = () => `stage:${key}${shared.fireBounce ? "|fire" : ""}${shared.ground && m.userData.ground ? `|${m.userData.ground}` : ""}`
  return m
}

// Patches any unpatched lit material (for example dressed GLB props or modelled trees) with the stage's height fog,
// volumetric ground mist and fixed 3×3 PCF shadow filter, preserving any existing onBeforeCompile / cache key.
export function patchStageAtmosphereMaterial(material: THREE.Material, shared: SharedUniforms): boolean {
  if (atmospherePatched.has(material) || !isLitStageMaterial(material)) return false
  if ("fog" in material && (material as { fog?: boolean }).fog === false) return false
  atmospherePatched.add(material)
  const prevCompile = material.onBeforeCompile
  const hasCustomKey = material.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey
  const prevKey = hasCustomKey ? material.customProgramCacheKey.bind(material) : null
  const prevSource = hasCustomKey || prevCompile === THREE.Material.prototype.onBeforeCompile ? "" : prevCompile.toString()
  material.onBeforeCompile = (s, r) => {
    prevCompile.call(material, s, r)
    patchFog(s, shared)
  }
  material.customProgramCacheKey = () => `${prevKey ? prevKey() : prevSource}|atmo${shared.fireBounce ? "|fire" : ""}`
  material.needsUpdate = true
  return true
}

export function patchStageAtmosphere(root: THREE.Object3D, shared: SharedUniforms): number {
  let count = 0
  root.traverse((obj) => {
    const mat = (obj as THREE.Mesh).material
    if (!mat) return
    if (Array.isArray(mat)) {
      for (const m of mat) if (patchStageAtmosphereMaterial(m, shared)) count++
    } else if (patchStageAtmosphereMaterial(mat, shared)) {
      count++
    }
  })
  return count
}

// NOISE and NOISE_TEX live in ./noise.ts and are re-exported above.

// Damped-spring gust response: a peaked sin(phase/2)^8 gust expanded into four damped harmonics so foliage and grass
// lean into passing gusts and recoil on release instead of oscillating symmetrically.
// Adapted from gokayfem/glsl-studies (common/wind.glsl, MIT).
export const WIND_GUST = /* glsl */ `
float wHarm(float ph, float n){
 float r = n / 3.35, re = 1.0 - r * r, lo = .48 * r;
 return (re * cos(n * ph) + lo * sin(n * ph)) / (re * re + lo * lo);
}
vec2 wGust(float ph){
 float g = .5 - .5 * cos(ph); g *= g; g *= g;
 float bend = (35.0 - 56.0 * wHarm(ph, 1.0) + 28.0 * wHarm(ph, 2.0) - 8.0 * wHarm(ph, 3.0) + wHarm(ph, 4.0)) / 128.0;
 return vec2(bend, g);
}
`
