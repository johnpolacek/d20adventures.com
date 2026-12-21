import * as THREE from "three"
import { createRand, hashSeed } from "../kit/rng"
import { NOISE_TEX } from "../materials/noise"
import { createParticleCloud, paletteOf, type ParticleCloudHandle, type ParticleSeed } from "../spell-vfx"
import type { CastMember } from "./standees"

// The same program stays warm on every skin, including distant meshes and held gear.
// The surface pass runs after the painted set's lighting, before fog and tone mapping.
// Frost reference: gokayfem/glsl-studies (MIT), materials/lib/09_frost.glsl,
// https://github.com/gokayfem/glsl-studies/blob/main/credit.md#shader-materials-lib-09-frost
// and THIRD_PARTY_NOTICES.md. Original masks use the Stage noise atlas.
const bits = { burning: 1, frozen: 2, blessed: 4, poisoned: 8, invisible: 16, petrified: 32, stunned: 64 }
export type FigureCondition = keyof typeof bits

const surface = /* glsl */ `
if (uConditions != 0) {
  float t = uConditionTime;
  vec3 p = (cameraPosition - vViewPosition * mat3(viewMatrix) - uFeet.xyz) / uFeet.w;
  vec2 uv = p.xy + vec2(.71, -.31) * p.z;
  float edge = 1.0 - saturate(dot(normal, geometryViewDir));
  float rim = edge * edge;
  vec3 col = gl_FragColor.rgb;
  if ((uConditions & ${bits.petrified}) != 0) {
    vec4 rock = sNoise(uv * 2.7);
    float grey = dot(col, vec3(.21, .72, .07));
    col = vec3(.96, .89, .77) * (.075 + grey) * (.65 + .75 * rock.g + .2 * rock.a);
  }
  if ((uConditions & ${bits.frozen}) != 0) {
    vec4 ice = sNoise(uv * 1.25);
    float cracks = (1.0 - smoothstep(.015, .09, ice.a)) * ice.g;
    col = col * vec3(.39, .85, 1.18) + vec3(.055, .25, .47) * (.35 + ice.r)
        + vec3(.52, .87, 1.0) * (.66 * rim + .52 * cracks);
  }
  if ((uConditions & ${bits.poisoned}) != 0) {
    float mist = smoothstep(.28, .76, sNoise(uv * 1.4 - vec2(.04, .11) * t).r);
    col = col * vec3(.80, 1.04, .69) + vec3(.19, .54, .025) * (.07 + mist * (.16 + rim));
  }
  if ((uConditions & ${bits.burning}) != 0) {
    float heat = sNoise(uv * vec2(2.7, 1.2) - vec2(.06, .65) * t).r;
    float fire = smoothstep(.34, .78, heat + .17 * edge - .24 * p.y);
    col += vec3(1.4, .12 + .43 * fire, .012) * (.05 + fire * fire + .24 * rim);
  }
  if ((uConditions & ${bits.blessed}) != 0) {
    float wave = .5 + .5 * cos(8.0 * p.y - t * 2.3);
    col += vec3(1.0, .63, .13) * (.045 + rim * (.5 + wave) + .095 * wave * wave);
  }
  if ((uConditions & ${bits.stunned}) != 0) {
    col += vec3(.85, .47, 1.0) * smoothstep(.72, .95, p.y) * (.1 + rim);
  }
  if ((uConditions & ${bits.invisible}) != 0) {
    // The card's screen-door fade keeps depth and picking intact, even through overlapping skins.
    float veil = sNoise(uv * 1.3 - vec2(0.0, t * .13)).r;
    float grain = fract(.5 + 52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    if (grain > .08 + .21 * veil + .48 * rim) discard;
    col = mix(col, vec3(.31, .66, .94), .32) + vec3(.36, .7, 1.0) * rim;
  }
  gl_FragColor.rgb = col;
}`

const elements = { burning: "fire", blessed: "radiant", poisoned: "nature", stunned: "arcane" } as const
type CloudKind = keyof typeof elements

// One instanced draw per active plume. Stagger births so even the first still frame reads.
function plume(kind: CloudKind, cast: CastMember) {
  const rand = createRand(hashSeed(cast.id, kind))
  const h = cast.height
  const seeds: ParticleSeed[] = []
  const count = { burning: 48, blessed: 18, poisoned: 20, stunned: 6 }[kind]
  for (let i = 0; i < count; i++) {
    const seed = i / count
    const base = { x: 0, z: 0, vx: 0, vz: 0, seed, birth: -rand(0, 2), rot: 0, spin: 0 }
    if (kind === "burning") {
      const ember = i % 3 === 0
      seeds.push({
        ...base, kind: ember ? 1 : 0, y: rand(0.12, 0.75) * h, vy: rand(0.35, 0.64) * h,
        life: ember ? 0.9 : rand(0.38, 0.62), swirlR: rand(0.085, 0.17) * h, swirlW: 0.6,
        size0: (ember ? 0.006 : rand(0.064, 0.13)) * h, size1: (ember ? 0.002 : 0.04) * h,
        rot: rand(-0.3, 0.3), spin: ember ? 0.026 : rand(-0.5, 0.5),
      })
    } else if (kind === "poisoned") {
      const puff = i % 2 === 0
      seeds.push({
        ...base, kind: puff ? 4 : 3, y: rand(0.36, 0.78) * h, vy: 0.14 * h, life: rand(1.4, 2.3),
        swirlR: 0.145 * h, swirlW: -0.85, size0: (puff ? 0.065 : 0.022) * h, size1: (puff ? 0.125 : 0.009) * h,
      })
    } else {
      const stun = kind === "stunned"
      seeds.push({
        ...base, kind: 2, y: (stun ? 1.025 : rand(0.02, 0.56)) * h, vy: stun ? 0 : 0.23 * h,
        life: stun ? Math.PI : rand(1.7, 2.6), swirlR: (stun ? 0.125 : 0.18) * h, swirlW: stun ? 2 : 0.78,
        size0: 0.038 * h, size1: (stun ? 0.038 : 0.019) * h, spin: 0.5,
        // Offset the lifetime phase without bunching the stars on one side of the orbit.
        birth: stun ? -seed * Math.PI : base.birth, seed: stun ? 0 : seed,
      })
    }
  }
  return createParticleCloud(seeds, paletteOf(elements[kind]), {
    loop: true, drag: 0, curl: 0, useFireRamp: kind === "burning", emissive: kind === "burning" ? 1.3 : 2.6, puffOpacity: 0.66,
  })
}

export class FigureConditions {
  private mask = { value: 0 }
  private time = { value: 0 }
  private feet = { value: new THREE.Vector4() }
  private anchor = new THREE.Vector3()
  private clouds = new Map<CloudKind, ParticleCloudHandle>()

  constructor(private cast: CastMember, private group: THREE.Group) {}

  patch(s: THREE.WebGLProgramParametersWithUniforms) {
    s.uniforms.uConditions = this.mask
    s.uniforms.uConditionTime = this.time
    s.uniforms.uFeet = this.feet
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${NOISE_TEX}
uniform int uConditions;
uniform float uConditionTime;
uniform vec4 uFeet;`)
      .replace("#include <opaque_fragment>", `#include <opaque_fragment>\n${surface}`)
  }

  get invisible() { return !!(this.mask.value & bits.invisible) }
  set(conditions: readonly FigureCondition[]) {
    const next = conditions.reduce((mask, key) => mask | bits[key], 0)
    if (next === this.mask.value) return
    this.mask.value = next
    for (const kind of Object.keys(elements) as CloudKind[]) {
      const cloud = this.clouds.get(kind)
      if (next & bits[kind]) {
        if (cloud) continue
        const made = plume(kind, this.cast)
        this.clouds.set(kind, made)
        this.group.add(made.mesh)
      } else if (cloud) {
        cloud.mesh.removeFromParent()
        cloud.dispose()
        this.clouds.delete(kind)
      }
    }
  }

  update(dt: number, visible: boolean, crouch: number) {
    if (!this.mask.value) return
    const { x, y = 0, z, height } = this.cast
    this.time.value += dt
    this.feet.value.set(x, y, z, height)
    this.anchor.set(x, y - crouch * height * 0.18, z)
    for (const cloud of this.clouds.values()) {
      cloud.mesh.visible = visible
      if (visible) cloud.update(this.time.value, { anchor: this.anchor, alpha: this.mask.value & bits.invisible ? 0.32 : 1 })
    }
  }
}
