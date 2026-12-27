// Original rasterized fire. Motion reference: gokayfem/glsl-studies (MIT),
// vfx_realistic/lib/01_fuel_air_fireball_explosion.glsl (see credit.md and
// THIRD_PARTY_NOTICES.md). The rising centre rolls faster than the outer lip.
import * as THREE from "three"
import { createRand } from "./kit/rng"
import type { TierName } from "./quality"
import type { ParticleSeed } from "./spell-vfx"
import { sharedVfxAtlas } from "./vfx-textures"

export const FIREBALL_RADIUS = 20 * 0.3048

export interface AftermathTierConfig {
  /** Maximum simultaneous lingering aftermath patches kept alive on stage. */
  maxActive: number
  /** Multiplier on base aftermath lifetime. */
  durationScale: number
  /** Multiplier on lingering ember / wisp / mote count (0 skips particle cloud on mobile). */
  emberScale: number
  /** Number of scattered smoldering sub-patches around a major fire impact. */
  patchCount: number
  /** Overall decal/glow intensity multiplier. */
  intensity: number
}

export const AFTERMATH_TIER: Readonly<Record<TierName, AftermathTierConfig>> = {
  mobile: { maxActive: 2, durationScale: 0.55, emberScale: 0, patchCount: 0, intensity: 0.78 },
  balanced: { maxActive: 4, durationScale: 0.8, emberScale: 0.55, patchCount: 2, intensity: 0.92 },
  high: { maxActive: 6, durationScale: 1.0, emberScale: 1.0, patchCount: 4, intensity: 1.0 },
  ultra: { maxActive: 8, durationScale: 1.2, emberScale: 1.35, patchCount: 6, intensity: 1.1 },
}

export function aftermathTierConfig(tier: TierName): AftermathTierConfig {
  return AFTERMATH_TIER[tier] ?? AFTERMATH_TIER.high
}

export interface SmolderPatchSpec {
  offsetX: number
  offsetZ: number
  radius: number
  color: string
  seed: number
}

export interface FireballAftermathLayout {
  patches: SmolderPatchSpec[]
  embers: ParticleSeed[]
}

/** Deterministic layout of smoldering ground fire patches and rising embers for a fire impact aftermath. */
export function fireballAftermathLayout(opts: {
  radius: number
  duration: number
  tier: TierName
  major: boolean
  seed?: number
}): FireballAftermathLayout {
  const cfg = aftermathTierConfig(opts.tier)
  const rand = createRand(Math.floor((opts.seed ?? 1337) * 997) + 17)
  const patches: SmolderPatchSpec[] = []
  const count = opts.major ? cfg.patchCount : Math.min(2, Math.floor(cfg.patchCount / 2))
  for (let i = 0; i < count; i++) {
    const angle = (i / Math.max(1, count)) * Math.PI * 2 + (rand() - 0.5) * 0.65
    const reach = opts.radius * (0.28 + rand() * 0.52)
    patches.push({
      offsetX: Math.cos(angle) * reach,
      offsetZ: Math.sin(angle) * reach,
      radius: opts.radius * (0.14 + rand() * 0.1),
      color: i % 2 === 0 ? "#e84a0c" : "#ff7b24",
      seed: rand() * 40,
    })
  }

  const embers: ParticleSeed[] = []
  const baseEmbers = opts.major ? 46 : 22
  const nEmbers = cfg.emberScale > 0 ? Math.max(6, Math.round(baseEmbers * cfg.emberScale)) : 0
  for (let i = 0; i < nEmbers; i++) {
    const angle = rand() * Math.PI * 2
    const reach = opts.radius * Math.sqrt(rand()) * 0.88
    const ox = Math.cos(angle) * reach
    const oz = Math.sin(angle) * reach
    const roll = rand()
    const birth = rand() * Math.max(0.4, opts.duration * 0.68)
    if (opts.major && roll < 0.36) {
      // Low licking ground flame tongue on smoldering coals.
      embers.push({
        x: ox,
        y: 0.08 + rand() * 0.1,
        z: oz,
        birth,
        vx: (rand() - 0.5) * 0.18,
        vy: 0.58 + rand() * 0.65,
        vz: (rand() - 0.5) * 0.18,
        life: 0.55 + rand() * 0.65,
        size0: 0.22 + rand() * 0.18,
        size1: 0.05,
        kind: 0,
        seed: rand(),
      })
    } else if (roll < 0.86) {
      // Glowing ember rising from the scorched floor.
      embers.push({
        x: ox,
        y: 0.05 + rand() * 0.12,
        z: oz,
        birth,
        vx: (rand() - 0.5) * 0.35,
        vy: 0.55 + rand() * 1.15,
        vz: (rand() - 0.5) * 0.35,
        life: 0.9 + rand() * 1.3,
        size0: 0.018 + rand() * 0.018,
        size1: 0.005,
        spin: 0.025,
        kind: 1,
        seed: rand(),
      })
    } else {
      // Subtle drifting smoke wisp curling off the scorch.
      embers.push({
        x: ox,
        y: 0.1 + rand() * 0.12,
        z: oz,
        birth,
        vx: (rand() - 0.5) * 0.22,
        vy: 0.32 + rand() * 0.45,
        vz: (rand() - 0.5) * 0.22,
        life: 1.2 + rand() * 1.2,
        size0: 0.16 + rand() * 0.14,
        size1: 0.48 + rand() * 0.28,
        kind: 4,
        seed: rand(),
      })
    }
  }
  return { patches, embers }
}

// One instanced draw. A white kernel, slower rolling pockets and long, fast
// jets all expand from the same point. The last shell carries the thin flame
// front out to the spell boundary. No camera-facing surfaces in the blast.
const vertex = /* glsl */ `
attribute vec4 pocket;
uniform sampler2D atlas;
uniform float age;
uniform float radius;
varying vec3 local, outward;
varying vec4 state;
void main() {
  float seed = fract(float(gl_InstanceID) * .38573);
  bool kernel = pocket.w == 0.;
  bool shell = pocket.w < 0.;
  bool jet = pocket.w > 0. && pocket.w < .5;
  float t = max(0., age - (kernel || shell ? 0. : seed * .075));
  if ((!kernel && t <= 0.) || (shell && t > .48) || (jet && t > .8)) {
    gl_Position = vec4(2.,2.,2.,1.);
    return;
  }
  float front = smoothstep(0., .36, t);
  float swell = 1. - exp(-t * (jet ? 6. : 8.));
  vec3 n = normalize(position);
  vec3 dir = pocket.xyz;
  vec3 p = n + dir * 1.4;
  float warp = texture2D(atlas, p.xy * .37 + p.z * .23 + vec2(seed, -t * .45)).r - .5;
  float size = kernel ? .095 + 1.53 * swell : pocket.w * swell;
  vec3 offset = n * size * (1. + .86 * warp);
  if (jet) offset += dir * dot(n, dir) * swell * (1.18 + .68 * seed);
  vec3 q = dir * swell * (jet ? 1.84 + seed * 1.89 : 1.18 + seed * .54) + offset;
  q.y += t * t * (kernel ? 1.85 : 1.15 + seed) + t * .28;
  if (shell) q = n * radius * front * (1. - .48 * abs(warp));
  vec4 eye = modelViewMatrix * vec4(q,1.);
  local = q;
  outward = n;
  float facing = min(1., abs(dot(mat3(modelViewMatrix) * n, -eye.xyz)) / max(length(eye.xyz), .001));
  state = vec4(facing, seed, shell ? -1. : (kernel ? 0. : (jet ? 2. : 1.)), -eye.z);
  gl_Position = projectionMatrix * eye;
}
`

const fragment = /* glsl */ `
uniform sampler2D atlas;
uniform float age;
uniform float radius;
varying vec3 local, outward;
varying vec4 state;

// Two oblique projections give a continuous field around the sphere. The
// finer folds move with the hot gas instead of sliding across the silhouette.
float field(vec3 p) {
  return texture2D(atlas, p.xy + p.z * vec2(.47, -.22)).r * .57
       + texture2D(atlas, p.zy + p.x * vec2(-.32, .61)).r * .43;
}
void main() {
  float t = max(0., age);
  float d = length(local);
  float facing = state.x, seed = state.y, kind = state.z;
  bool shell = kind < 0.;
  bool kernel = kind == 0.;
  float depth = smoothstep(.25, 1.75, state.w) * smoothstep(0., .32, vfxSceneDepthDiff());
  if (depth < .005 || d > radius) discard;
  vec3 p = local * (.35 + .19 * exp(-4. * t));
  p.y -= t * (.52 + .38 * exp(-d));
  p += outward * .15 + seed;
  float roll = field(p);
  float fold = field(p * 2.35 + roll * .54 - vec3(0., t * .42, 0.));
  float grain = field(p * 6.6 + fold * .39);
  float f = (roll - .5) * 1.75 + (fold - .5) * 1.1 + (grain - .5) * .56;
  float edge = smoothstep(.03, .65, facing + f * .74);
  float heat = .92 + 1.1 * f - .15 * d - 1.02 * t - .16 * outward.y;
  heat += .25 * exp(-d * .82);
  heat += kernel ? .28 : seed * .13;
  float density = edge * (1. - smoothstep(.46, 1.42, t + seed * .22));
  if (kind > 1.5) density *= smoothstep(-.15, .28, f) * (1. - smoothstep(.23, .8, t));
  if (shell) {
    density = (.024 + .29 * pow(max(1. - facing, .0001), 3.)) * smoothstep(.02, .37, f)
            * smoothstep(0., .09, t) * (1. - smoothstep(.23, .48, t));
    heat = .58 + .32 * f;
  }
  if (age < 0.) { heat = 1.4; density = smoothstep(.0,.36,facing); }
  // Let the immediate flash engulf the target, then open the cloud
  // from the underside so the figure and the fall come back into view.
  density *= 1. - smoothstep(.22, .72, t) * (1. - smoothstep(-.6, 1.1, local.y)) * .91;
  float a = clamp(density * depth, 0., 1.);
  if (a < .003) discard;
  vec3 coal = vec3(.036,.027,.032) * (.85 + .55 * outward.y + .6 * roll);
  vec3 fire = mix(coal, vec3(.68,.021,.002), smoothstep(.13,.46,heat));
  fire = mix(fire, vec3(3.2,.42,.009), smoothstep(.44,.72,heat));
  fire = mix(fire, vec3(6.,2.3,.18), smoothstep(.70,1.03,heat));
  fire = mix(fire, vec3(11.,8.,3.9), smoothstep(1.,1.37,heat));
  gl_FragColor = vec4(fire * a, a * .94);
}
`

export function fireballVolume(detail: number, count: number, depth: Record<string, THREE.IUniform>, fade: string) {
  const geometry = new THREE.InstancedBufferGeometry()
  const sphere = new THREE.IcosahedronGeometry(1, detail)
  geometry.setAttribute("position", sphere.getAttribute("position"))
  // Fibonacci sphere. Alternate compact pockets and jets along the spiral.
  const lobes = [0, 0, 0, 0]
  for (let i = 0; i < count; i++) {
    const y = 1 - 2 * (i + .5) / count
    const r = Math.sqrt(1 - y * y)
    const angle = i * 2.399963
    lobes.push(r * Math.cos(angle), y, r * Math.sin(angle), i % 2 ? .32 : .87 + .23 * Math.sin(i * 17))
  }
  lobes.push(0, 0, 0, -1)
  geometry.setAttribute("pocket", new THREE.InstancedBufferAttribute(new Float32Array(lobes), 4))
  geometry.instanceCount = 1
  const age = { value: -1 }
  const material = new THREE.ShaderMaterial({
    vertexShader: vertex, fragmentShader: fade + fragment,
    uniforms: { ...depth, age, atlas: { value: sharedVfxAtlas().noise }, radius: { value: FIREBALL_RADIUS } },
    transparent: true, depthWrite: false, premultipliedAlpha: true, toneMapped: false,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = "fireball:volume"
  mesh.userData.vfxSoftDepth = true
  mesh.frustumCulled = false
  mesh.renderOrder = 7
  return {
    mesh,
    update(seconds: number) {
      age.value = seconds
      // Draw just the kernel in flight, and retire the outer shell after the flash.
      geometry.instanceCount = seconds < 0 ? 1 : count + (seconds < .48 ? 2 : 1)
      mesh.visible = seconds < 1.42
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
