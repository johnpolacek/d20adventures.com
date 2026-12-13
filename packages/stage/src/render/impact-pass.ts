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
uniform vec2 uTargetUV;
uniform float uColorWash;
uniform vec3 uWashColorA;
uniform vec3 uWashColorB;
uniform float uChroma;
uniform float uFlash;
uniform float uShockwaveProgress;
uniform float uShockwaveStrength;
uniform float uHeatHaze;
uniform float uBubbleDistort;
uniform float uBubbleRadius;
varying vec2 vUv;

void main() {
  // Dormant fast-path: single texture fetch when no optical VFX are active
  float activeSum = uColorWash + uChroma + uFlash + uShockwaveStrength + uHeatHaze + uBubbleDistort;
  if (activeSum <= 0.001) {
    gl_FragColor = texture2D(tDiffuse, vUv);
    return;
  }

  vec2 uv = vUv;
  vec2 toTarget = uv - uTargetUV;
  vec2 toAspect = vec2(toTarget.x * uAspect, toTarget.y);
  float r = length(toAspect);
  vec2 radDir = (r > 0.0005) ? (toTarget / r) : vec2(0.0);

  // 1. Expanding radial optical shockwave ring refraction
  float shockCa = 0.0;
  if (uShockwaveStrength > 0.001) {
    float waveR = uShockwaveProgress * 1.15;
    float bandW = mix(0.04, 0.10, uShockwaveProgress);
    float d = (r - waveR) / max(bandW, 0.01);
    float ring = exp(-d * d);
    float disp = sin(clamp(d, -1.5, 1.5) * 2.1) * ring * uShockwaveStrength * 0.028;
    uv += radDir * disp;
    shockCa = ring * uShockwaveStrength * 0.0085;
  }

  // 2. Localized thermal heat-haze shimmer
  if (uHeatHaze > 0.001) {
    float hazeMask = exp(-r * r * 5.2) * uHeatHaze;
    float w1 = sin(uv.y * 46.0 - uTime * 15.0 + uv.x * 13.0);
    float w2 = cos(uv.x * 38.0 + uTime * 11.0 - uv.y * 17.0);
    uv += vec2(w1 * 0.0065, w2 * 0.0045) * hazeMask;
  }

  // 3. Spherical lens refraction (wards / auras / shields)
  if (uBubbleDistort > 0.001 && r < uBubbleRadius) {
    float normR = r / max(uBubbleRadius, 0.001);
    float rim = normR * normR * (1.0 - normR);
    uv -= radDir * rim * uBubbleDistort * 0.09;
  }

  // Sample scene with optional radial chromatic aberration
  float totalCa = uChroma + shockCa;
  vec3 col;
  if (totalCa > 0.0005) {
    vec2 caOff = radDir * totalCa;
    col.r = texture2D(tDiffuse, clamp(uv + caOff, 0.001, 0.999)).r;
    col.g = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).g;
    col.b = texture2D(tDiffuse, clamp(uv - caOff, 0.001, 0.999)).b;
  } else {
    col = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb;
  }

  // 4. Gentle color wash & brief radial flash
  if (uColorWash > 0.001) {
    vec3 wash = mix(uWashColorA, uWashColorB, smoothstep(0.1, 0.9, vUv.x + vUv.y * 0.35));
    col = mix(col, col * wash * 1.2 + wash * 0.08, clamp(uColorWash, 0.0, 0.35));
  }
  if (uFlash > 0.001) {
    float radialFlash = exp(-r * r * 2.6) * uFlash;
    col += mix(uWashColorB, vec3(1.0), 0.55) * radialFlash * 0.42;
  }

  gl_FragColor = vec4(col, 1.0);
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
  private pulse: ActivePulse | null = null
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
        uTargetUV: { value: new THREE.Vector2(0.5, 0.5) },
        uColorWash: { value: 0 },
        uWashColorA: { value: new THREE.Color("#ff9040") },
        uWashColorB: { value: new THREE.Color("#fff0c0") },
        uChroma: { value: 0 },
        uFlash: { value: 0 },
        uShockwaveProgress: { value: 0 },
        uShockwaveStrength: { value: 0 },
        uHeatHaze: { value: 0 },
        uBubbleDistort: { value: 0 },
        uBubbleRadius: { value: 0.24 },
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
    this.pulse = {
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
    }
    this.enabled = true
  }

  isActive(): boolean {
    return this.pulse !== null && !this.reducedMotion
  }

  reset() {
    this.pulse = null
    this.resetUniforms()
    this.enabled = false
  }

  resetUniforms() {
    const u = this.material.uniforms
    u.uColorWash.value = 0
    u.uChroma.value = 0
    u.uFlash.value = 0
    u.uShockwaveProgress.value = 0
    u.uShockwaveStrength.value = 0
    u.uHeatHaze.value = 0
    u.uBubbleDistort.value = 0
  }

  update(dt: number, camera: THREE.Camera) {
    this.time += dt
    if (!this.pulse || this.reducedMotion) {
      if (this.pulse && this.reducedMotion) this.reset()
      else this.enabled = false
      return
    }
    const p = this.pulse
    p.elapsed += dt
    if (p.elapsed >= p.duration) {
      this.reset()
      return
    }
    const t = p.elapsed / p.duration
    const u = this.material.uniforms
    u.uTime.value = this.time

    // Project world anchor into screen UV; suppress offscreen/behind-camera warps
    _projTmp.copy(p.worldPos).project(camera)
    if (_projTmp.z > 1.0 || Math.abs(_projTmp.x) > 1.6 || Math.abs(_projTmp.y) > 1.6) {
      this.resetUniforms()
      this.enabled = false
      return
    }
    ;(u.uTargetUV.value as THREE.Vector2).set(_projTmp.x * 0.5 + 0.5, _projTmp.y * 0.5 + 0.5)
    ;(u.uWashColorA.value as THREE.Color).copy(p.colorA)
    ;(u.uWashColorB.value as THREE.Color).copy(p.colorB)

    const shockEase = 1 - (1 - t) * (1 - t)
    const fadeOut = (1 - t) * (1 - t)
    const fastFlash = Math.exp(-t * 9.0)
    const smoothBell = Math.sin(Math.PI * t)

    u.uShockwaveProgress.value = shockEase
    u.uShockwaveStrength.value = p.shockwave * fadeOut
    u.uHeatHaze.value = p.heatHaze * smoothBell
    u.uBubbleDistort.value = p.bubble * smoothBell
    u.uBubbleRadius.value = p.bubbleRadius
    u.uFlash.value = p.flash * fastFlash
    u.uChroma.value = p.chroma * fastFlash
    u.uColorWash.value = p.colorWash * fastFlash
    this.enabled = true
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
    this.pulse = null
    this.material.dispose()
    this.fsQuad.dispose()
  }
}
