/**
 * Optical impact post-processing pass for spell blasts, heat haze, and arcane/shield lensing.
 *
 * Adapted from majidmanzarpour/threejs-game-skills (`ImpactPostPass.ts`, MIT License),
 * tuned for D20 Adventures' illustrated fantasy aesthetic:
 * - Expanding radial optical shockwave refraction + subtle chromatic fringe
 * - Localized thermal heat-haze shimmer (fire bursts / flames)
 * - Spherical lens refraction (arcane / radiant auras & wards)
 * - Subtle radial flash & color wash
 *
 * Zero-cost when idle: `update()` sets `this.enabled = false` whenever no pulse is active
 * (or when `reducedMotion` is on), so EffectComposer skips the pass completely.
 */

import * as THREE from "three"
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js"

const IMPACT_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

const IMPACT_FS = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uTime;
uniform float uAspect;
struct Pulse {
  vec2 target;
  vec3 colorA, colorB;
  float wash, chroma, flash, progress, shock, heat, bubble, radius;
};
uniform Pulse pulses[3];
uniform int uCount;
varying vec2 vUv;

void main() {
  if (uCount == 0) {
    gl_FragColor = texture2D(tDiffuse, vUv);
    return;
  }
  vec2 uv = vUv;
  vec2 caOff = vec2(0.0);
  vec3 gain = vec3(1.0), extra = vec3(0.0);
  for (int i = 0; i < 3; ++i) {
    if (i >= uCount) break;
    Pulse p = pulses[i];
    vec2 toTarget = vUv - p.target;
    vec2 toAspect = vec2(toTarget.x * uAspect, toTarget.y);
    float r = length(toAspect);
    vec2 radDir = (r > 0.0005) ? (toTarget / r) : vec2(0.0);

    // 1. Expanding radial optical shockwave ring refraction
    float shockCa = 0.0;
    if (p.shock > 0.001) {
      float waveR = p.progress * 1.15;
      float bandW = mix(0.04, 0.10, p.progress);
      float d = (r - waveR) / max(bandW, 0.01);
      float ring = exp(-d * d);
      float disp = sin(clamp(d, -1.5, 1.5) * 2.1) * ring * p.shock * 0.028;
      uv += radDir * disp;
      shockCa = ring * p.shock * 0.0085;
    }

    // 2. Localized thermal heat-haze shimmer
    if (p.heat > 0.001) {
      float hazeMask = exp(-r * r * 5.2) * p.heat;
      float w1 = sin(uv.y * 46.0 - uTime * 15.0 + uv.x * 13.0);
      float w2 = cos(uv.x * 38.0 + uTime * 11.0 - uv.y * 17.0);
      uv += vec2(w1 * 0.0065, w2 * 0.0045) * hazeMask;
    }

    // 3. Spherical lens refraction (wards / auras / shields)
    if (p.bubble > 0.001 && r < p.radius) {
      float normR = r / max(p.radius, 0.001);
      float rim = normR * normR * (1.0 - normR);
      uv -= radDir * rim * p.bubble * 0.09;
    }

    caOff += radDir * (p.chroma + shockCa);
    if (p.wash > 0.001) {
      vec3 wash = mix(p.colorA, p.colorB, smoothstep(0.1, 0.9, vUv.x + vUv.y * 0.35));
      float w = clamp(p.wash, 0.0, 0.35);
      gain *= mix(vec3(1.0), wash * 1.2, w);
      extra += wash * (0.08 * w);
    }
    extra += mix(p.colorB, vec3(1.0), 0.55) * exp(-r * r * 2.6) * p.flash * 0.42;
  }

  // Combine offsets before sampling, even when all three rings overlap.
  vec3 col;
  if (length(caOff) > 0.0005) {
    col.r = texture2D(tDiffuse, clamp(uv + caOff, 0.001, 0.999)).r;
    col.g = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).g;
    col.b = texture2D(tDiffuse, clamp(uv - caOff, 0.001, 0.999)).b;
  } else {
    col = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb;
  }

  gl_FragColor = vec4(col * gain + extra, 1.0);
}
`

export interface OpticalImpactPulse {
  worldPos: THREE.Vector3
  duration?: number
  shockwave?: number
  heatHaze?: number
  bubble?: number
  bubbleRadius?: number
  flash?: number
  chroma?: number
  colorWash?: number
  colorA?: THREE.ColorRepresentation
  colorB?: THREE.ColorRepresentation
}

interface ActivePulse {
  elapsed: number
  duration: number
  worldPos: THREE.Vector3
  shockwave: number
  heatHaze: number
  bubble: number
  bubbleRadius: number
  flash: number
  chroma: number
  colorWash: number
  colorA: THREE.Color
  colorB: THREE.Color
}

const _projTmp = new THREE.Vector3()

export class ImpactPass extends Pass {
  readonly material: THREE.ShaderMaterial
  private readonly fsQuad: FullScreenQuad
  beforeVfx = false
  private readonly active: ActivePulse[] = []
  private readonly slots = Array.from({ length: 3 }, () => ({
    target: new THREE.Vector2(), colorA: new THREE.Color(), colorB: new THREE.Color(),
    wash: 0, chroma: 0, flash: 0, progress: 0, shock: 0, heat: 0, bubble: 0, radius: 0,
  }))
  private time = 0
  reducedMotion = false

  constructor(aspect = 16 / 9) {
    super()
    this.enabled = false
    this.needsSwap = true
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uAspect: { value: aspect },
        uCount: { value: 0 },
        pulses: { value: this.slots },
      },
      vertexShader: IMPACT_VS,
      fragmentShader: IMPACT_FS,
      depthTest: false,
      depthWrite: false,
    })
    this.fsQuad = new FullScreenQuad(this.material)
  }

  trigger(opts: OpticalImpactPulse) {
    if (this.reducedMotion) return
    const duration = Math.max(0.12, opts.duration ?? 0.55)
    if (this.beforeVfx) this.active.length = 0
    else if (this.active.length === this.slots.length) this.active.shift()
    this.active.push({
      elapsed: 0,
      duration,
      worldPos: opts.worldPos.clone(),
      shockwave: opts.shockwave ?? 0,
      heatHaze: opts.heatHaze ?? 0,
      bubble: opts.bubble ?? 0,
      bubbleRadius: opts.bubbleRadius ?? 0.24,
      flash: opts.flash ?? 0,
      chroma: opts.chroma ?? 0,
      colorWash: opts.colorWash ?? 0,
      colorA: new THREE.Color(opts.colorA ?? "#ff9040"),
      colorB: new THREE.Color(opts.colorB ?? "#fff0c0"),
    })
    this.enabled = true
  }

  isActive(): boolean {
    return this.active.length > 0 && !this.reducedMotion
  }

  reset() {
    this.active.length = 0
    this.time = 0
    this.material.uniforms.uCount.value = 0
    this.enabled = false
  }

  update(dt: number, camera: THREE.Camera) {
    if (this.reducedMotion) return this.reset()
    if (!this.active.length) return
    if (this.beforeVfx && this.active.length > 1) this.active.splice(0, this.active.length - 1)
    this.time += dt
    this.material.uniforms.uTime.value = this.time
    let count = 0
    for (let i = 0; i < this.active.length; i++) {
      const p = this.active[i]
      p.elapsed += dt
      if (p.elapsed >= p.duration) {
        this.active.splice(i--, 1)
        continue
      }
      const v = _projTmp.copy(p.worldPos).project(camera)
      if (Math.abs(v.z) > 1 || Math.abs(v.x) > 1.6 || Math.abs(v.y) > 1.6) continue
      const slot = this.slots[count++]
      slot.target.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5)
      slot.colorA.copy(p.colorA)
      slot.colorB.copy(p.colorB)
      const t = p.elapsed / p.duration
      const fade = (1 - t) ** 2
      const flash = Math.exp(-t * 9)
      const bell = Math.sin(Math.PI * t)
      slot.progress = 1 - fade
      slot.shock = p.shockwave * fade
      slot.heat = p.heatHaze * bell
      slot.bubble = p.bubble * bell
      slot.radius = p.bubbleRadius
      slot.flash = p.flash * flash
      slot.chroma = p.chroma * flash
      slot.wash = p.colorWash * flash
    }
    this.material.uniforms.uCount.value = count
    this.enabled = count > 0
  }

  setSize(w: number, h: number) {
    if (h > 0) this.material.uniforms.uAspect.value = w / h
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    this.material.uniforms.tDiffuse.value = readBuffer.texture
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer)
    this.fsQuad.render(renderer)
  }

  dispose() {
    this.reset()
    this.material.dispose()
    this.fsQuad.dispose()
  }
}
