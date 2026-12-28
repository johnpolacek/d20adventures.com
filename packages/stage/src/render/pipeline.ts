import * as THREE from "three"
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js"
import { FXAAPass } from "three/addons/postprocessing/FXAAPass.js"
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js"
import { OutputPass } from "three/addons/postprocessing/OutputPass.js"
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js"
import { RenderPass } from "three/addons/postprocessing/RenderPass.js"
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js"
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js"
import { TIERS, type TierName } from "../quality"
import type { SetSpec } from "../spec/set"
import { CharacterMask } from "./character-mask"
import type { DepthFirst } from "./depth-first"
import type { GpuPass, GpuTimer } from "./gpu-timer"
import { FocusPass } from "./focus"
import { ImpactPass } from "./impact-pass"
import { LINEAR_COMPOSITE, PaintPass } from "./paint-pass"
import { sharedVfxDepthUniforms } from "../spell-vfx"

export type AAMode = "off" | "fxaa" | "smaa" | "msaa"
export const VFX_DEPTH_LAYER = 30
// Whether a soft card shows and no soft card above it draws it too.
function drawnAlone(obj: THREE.Object3D) {
  for (let up = obj.parent; up; up = up.parent) if (!up.visible || up.layers.isEnabled(VFX_DEPTH_LAYER)) return false
  return true
}

const QUAD_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }"
const VFX_DEPTH_COPY_FS = `uniform sampler2D tDepth; uniform float near, far; varying vec2 vUv;
void main(){
 float z = texture2D(tDepth, vUv).x;
 float lin = 2.0 * near * far / max(0.0001, far + near - (z * 2.0 - 1.0) * (far - near));
 gl_FragColor = vec4(min(lin, 65000.0), 0.0, 0.0, 1.0);
}`

// Contact shading: GTAO at a fraction of the frame, reading the scene's own depth (normals come from the depth, so there
// is no second geometry pass). GTAOPass's stock Poisson denoise re-derives a normal from full-resolution depth for every
// tap, which costs more than the AO itself, so it is replaced by a cheap separable blur of the small AO target.
// Both axes reject taps across depth discontinuities. The last axis also writes sun contacts
// to the spare green channel, or runs alone when the tier has contacts but no ambient occlusion.
const AO_BLUR = `
uniform sampler2D tSrc, tDepth;
uniform vec2 dir;
uniform vec3 sunStep, upStep;
uniform float near, far, contacts;
uniform bool lastAxis, ambient, uBeforeShadows;
varying vec2 vUv;
float depthAt(vec2 uv){
 return near * far / mix(far, near, texture2D(tDepth, uv).x);
}
vec2 tap(vec2 uv, float d, float weight){
 vec2 sampleAO = texture2D(tSrc, uv).rg;
 float w = weight * exp(-abs(-sampleAO.g - d) / max(.025, d * .012));
 return vec2(sampleAO.r, 1.0) * w;
}
// When the sun is behind the camera the ray can miss a sole entirely. Probe a few
// centimetres above upward-facing surfaces for neighbouring geometry at the same depth.
float groundContact(vec3 ray, float distanceUp){
 vec3 q = ray + upStep * distanceUp;
 vec2 uv = q.xy / q.z * .5 + .5;
 float gap = q.z - depthAt(uv);
 return smoothstep(-.025, .015, gap) * (1.0 - smoothstep(.055, .14, gap));
}
// March in homogeneous screen coordinates (clip x, y, w). Reject unrelated foreground silhouettes.
float contactShadow(float d, float up){
 if (contacts <= 0.0 || d >= 36.0) return 0.0;
 vec3 ray = vec3(vUv * 2.0 - 1.0, 1.0) * d;
 float hit = 0.0;
 if (up > .8 && abs(upStep.z) < .85) {
  hit = groundContact(ray, .035) * .65 + groundContact(ray, .08) * .35;
 }
 for (int i = 0; i < 6; i++) {
  ray += sunStep * (.45 + .22 * float(i));
  if (ray.z <= near) break;
  vec2 uv = ray.xy / ray.z * .5 + .5;
  vec2 edge = min(uv, 1.0 - uv);
  float border = min(edge.x, edge.y);
  if (border <= 0.0) break;
  float gap = ray.z - depthAt(uv);
  float blocked = smoothstep(.012, .04, gap) * (1.0 - smoothstep(.09, .19, gap));
  hit = max(hit, blocked * smoothstep(0.0, .015, border) * (1.0 - float(i) * .15));
 }
 return contacts * hit * (1.0 - smoothstep(14.0, 36.0, d));
}
void main(){
 // The original separable five-tap filter, including its full-resolution distance fade.
 if (uBeforeShadows) {
  float v = 1.0;
  if (ambient) {
   v = texture2D(tSrc, vUv).r * .375 + (texture2D(tSrc, vUv + dir).r + texture2D(tSrc, vUv - dir).r) * .25
     + (texture2D(tSrc, vUv + dir * 2.0).r + texture2D(tSrc, vUv - dir * 2.0).r) * .0625;
   if (lastAxis) v = mix(v, 1.0, smoothstep(40.0, 130.0, depthAt(vUv)));
  }
  gl_FragColor = vec4(v, 0.0, 0.0, 1.0);
  return;
 }
 vec4 center = ambient ? texture2D(tSrc, vUv) : vec4(1.0, -depthAt(vUv), 1.0, 0.0);
 float d = -center.g;
 // Cleared GTAO pixels have no geometry (view-space z is negative).
 if (d <= 0.0) { gl_FragColor = lastAxis ? vec4(1.0, 0.0, 0.0, 1.0) : vec4(1.0); return; }
 float ao = 1.0;
 if (ambient) {
  vec2 sum = vec2(center.r, 1.0) * .375;
  sum += tap(vUv + dir, d, .25) + tap(vUv - dir, d, .25);
  sum += tap(vUv + dir * 2.0, d, .0625) + tap(vUv - dir * 2.0, d, .0625);
  ao = sum.x / sum.y;
  if (lastAxis) ao = mix(ao, 1.0, smoothstep(40.0, 130.0, d));
 }
 if (!lastAxis) gl_FragColor = vec4(ao, center.gba);
 else {
  float contact = center.b > 0.0 ? contactShadow(d, center.a) * smoothstep(0.0, .35, center.b) : 0.0;
  gl_FragColor = vec4(ao, contact, 0.0, 1.0);
 }
}`
class ScaledGTAO extends GTAOPass {
  blurRT: THREE.WebGLRenderTarget
  blurMat: THREE.ShaderMaterial
  scale = 0.25
  ambient = false
  sun: THREE.DirectionalLight | null = null
  outdoors = 1
  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    super(scene, camera, 1, 1)
    // Pack the depth and sun-facing term GTAO already has. This saves eight full-size
    // depth reads across the two bilateral passes and rejects contacts on unlit faces.
    this.gtaoMaterial.uniforms.sunView = { value: new THREE.Vector3() }
    this.gtaoMaterial.uniforms.upView = { value: new THREE.Vector3() }
    this.gtaoMaterial.fragmentShader = "uniform vec3 sunView, upView;\n" + this.gtaoMaterial.fragmentShader
    this.gtaoMaterial.defines.FRAGMENT_OUTPUT = "vec4(ao, viewPos.z, dot(viewNormal, sunView), dot(viewNormal, upView))"
    this.blurRT = this.gtaoRenderTarget.clone()
    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        tSrc: { value: null }, tDepth: { value: null }, dir: { value: new THREE.Vector2() },
        near: { value: 0.3 }, far: { value: 2400 }, lastAxis: { value: false }, ambient: { value: false },
        sunStep: { value: new THREE.Vector3() }, upStep: { value: new THREE.Vector3() }, contacts: { value: 0 },
      },
      vertexShader: QUAD_VS,
      fragmentShader: AO_BLUR,
      depthTest: false,
      depthWrite: false,
    })
  }
  setSize(w: number, h: number) {
    if (!this.enabled) {
      super.setSize(1, 1)
      this.blurRT?.setSize(1, 1)
      return
    }
    const k = this.scale ?? 0.25 // the base constructor may size the pass before this class's fields exist
    const sw = Math.max(1, Math.round(w * k))
    const sh = Math.max(1, Math.round(h * k))
    super.setSize(sw, sh)
    this.blurRT?.setSize(sw, sh)
  }
  render(renderer: THREE.WebGLRenderer) {
    const self = this as unknown as { _renderPass: (r: THREE.WebGLRenderer, m: THREE.Material, t: THREE.WebGLRenderTarget | null, c?: number, a?: number) => void; width: number; height: number }
    const u = this.gtaoMaterial.uniforms
    const c = this.camera as THREE.PerspectiveCamera
    const b = this.blurMat.uniforms
    b.tDepth.value = u.tDepth.value
    b.near.value = c.near
    b.far.value = c.far
    b.ambient.value = this.ambient
    const sun = this.sun
    b.contacts.value = sun?.visible && sun.intensity > 0 ? this.outdoors : 0
    if (sun && b.contacts.value > 0) {
      // Six increasing steps totalling 54 cm towards the actual light, independent of the painted sky disc.
      const step = b.sunStep.value as THREE.Vector3
      step.subVectors(sun.position, sun.target.position).transformDirection(c.matrixWorldInverse)
      u.sunView.value.copy(step)
      const p = c.projectionMatrix.elements
      step.set(step.x * p[0], step.y * p[5], -step.z).multiplyScalar(.09)
      const up = u.upView.value.set(0, 1, 0).transformDirection(c.matrixWorldInverse)
      b.upStep.value.set(up.x * p[0], up.y * p[5], -up.z)
    }
    if (this.ambient) {
      u.cameraNear.value = c.near
      u.cameraFar.value = c.far
      u.cameraProjectionMatrix.value.copy(c.projectionMatrix)
      u.cameraProjectionMatrixInverse.value.copy(c.projectionMatrixInverse)
      u.cameraWorldMatrix.value.copy(c.matrixWorld)
      self._renderPass(renderer, this.gtaoMaterial, this.gtaoRenderTarget, 0xffffff, 1.0)
      b.tSrc.value = this.gtaoRenderTarget.texture
      b.dir.value.set(1 / self.width, 0)
      b.lastAxis.value = false
      self._renderPass(renderer, this.blurMat, this.blurRT)
    }
    b.tSrc.value = this.ambient ? this.blurRT.texture : null
    b.dir.value.set(0, 1 / self.height)
    b.lastAxis.value = true
    self._renderPass(renderer, this.blurMat, this.gtaoRenderTarget)
  }
  dispose() {
    super.dispose()
    this.blurRT.dispose()
    this.blurMat.dispose()
  }
}

// Reuse FXAA's four axial lumas around its resolved centre. Fade out at hard
// silhouettes and clamp the correction to the neighbourhood to avoid halos.
function sharpenFXAA(pass: FXAAPass) {
  pass.uniforms.uSharpen = { value: false }
  pass.material.fragmentShader = pass.material.fragmentShader
    .replace("vec4 ApplyFXAA(", `
      uniform bool uSharpen;
      vec4 resolveDetail(vec4 color, LuminanceData l) {
        if (!uSharpen) return color;
        float y = dot(color.rgb, vec3(.3, .59, .11));
        float detail = y - .25 * (l.n + l.e + l.s + l.w);
        float gain = .32 * smoothstep(.01, .06, l.contrast) * (1.0 - smoothstep(.14, .42, l.contrast));
        float delta = clamp(detail * gain, min(l.lowest - y, 0.0), max(l.highest - y, 0.0));
        return vec4(clamp(color.rgb + delta, 0.0, 1.0), color.a);
      }
      vec4 ApplyFXAA(`)
    .replaceAll("return Sample( tex2D, uv );", "return resolveDetail(Sample( tex2D, uv ), luminance);")
}

const BLOOM_DIR_X = new THREE.Vector2(1, 0)
const BLOOM_DIR_Y = new THREE.Vector2(0, 1)

// UnrealBloomPass subclass that can read a direct color texture (e.g. the resolved scene) and skip its full-resolution
// additive blend onto readBuffer by adding bloom in the active tone mapping shader.
class FusedBloomPass extends UnrealBloomPass {
  pooled = false
  colorSource: THREE.Texture | null = null
  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget, deltaTime: number, maskActive: boolean) {
    const src = this.colorSource ?? readBuffer.texture
    this.colorSource = null
    const self = this as unknown as {
      _oldClearColor: THREE.Color
      _oldClearAlpha: number
      _fsQuad: FullScreenQuad
      clearColor: THREE.Color
      highPassUniforms: Record<string, THREE.IUniform>
      materialHighPassFilter: THREE.ShaderMaterial
      renderTargetBright: THREE.WebGLRenderTarget
      nMips: number
      separableBlurMaterials: THREE.ShaderMaterial[]
      renderTargetsHorizontal: THREE.WebGLRenderTarget[]
      renderTargetsVertical: THREE.WebGLRenderTarget[]
      compositeMaterial: THREE.ShaderMaterial
      bloomTintColors: THREE.Vector3[]
    }
    renderer.getClearColor(self._oldClearColor)
    self._oldClearAlpha = renderer.getClearAlpha()
    const oldAutoClear = renderer.autoClear
    renderer.autoClear = false
    renderer.setClearColor(self.clearColor, 0)
    if (maskActive) renderer.state.buffers.stencil.setTest(false)
    self.highPassUniforms.tDiffuse.value = src
    self.highPassUniforms.luminosityThreshold.value = this.threshold
    self._fsQuad.material = self.materialHighPassFilter
    // The first horizontal blur consumes bright before vertical 0 is written.
    const bright = this.pooled ? self.renderTargetsVertical[0] : self.renderTargetBright
    renderer.setRenderTarget(bright)
    renderer.clear()
    self._fsQuad.render(renderer)
    let inputRenderTarget = bright
    for (let i = 0; i < self.nMips; i++) {
      self._fsQuad.material = self.separableBlurMaterials[i]
      self.separableBlurMaterials[i].uniforms.colorTexture.value = inputRenderTarget.texture
      self.separableBlurMaterials[i].uniforms.direction.value = BLOOM_DIR_X
      renderer.setRenderTarget(self.renderTargetsHorizontal[i])
      renderer.clear()
      self._fsQuad.render(renderer)
      self.separableBlurMaterials[i].uniforms.colorTexture.value = self.renderTargetsHorizontal[i].texture
      self.separableBlurMaterials[i].uniforms.direction.value = BLOOM_DIR_Y
      renderer.setRenderTarget(self.renderTargetsVertical[i])
      renderer.clear()
      self._fsQuad.render(renderer)
      inputRenderTarget = self.renderTargetsVertical[i]
    }
    self._fsQuad.material = self.compositeMaterial
    self.compositeMaterial.uniforms.bloomStrength.value = this.strength
    self.compositeMaterial.uniforms.bloomRadius.value = this.radius
    self.compositeMaterial.uniforms.bloomTintColors.value = self.bloomTintColors
    renderer.setRenderTarget(self.renderTargetsHorizontal[0])
    renderer.clear()
    self._fsQuad.render(renderer)
    if (maskActive) renderer.state.buffers.stencil.setTest(true)
    renderer.setClearColor(self._oldClearColor, self._oldClearAlpha)
    renderer.autoClear = oldAutoClear
  }
}

// Keep scene depth out of the composer's ping-pong buffers. Output and AA can
// overwrite both before the brush and character mask sample the original depth.
export class Pipeline {
  composer: EffectComposer
  sceneTarget: THREE.WebGLRenderTarget
  vfxDepthTarget: THREE.WebGLRenderTarget
  vfxDepthQuad: FullScreenQuad
  scenePass: RenderPass
  bloom: FusedBloomPass
  private bloomScale = 0.5
  fxaa: FXAAPass
  smaa?: SMAAPass
  beforeAA = false
  gtao: ScaledGTAO
  paint: PaintPass
  mask: CharacterMask
  focus: FocusPass
  impact: ImpactPass
  output = new OutputPass()
  // GTAO wants a depth texture before the first frame hands it the scene's.
  stubDepth = new THREE.DepthTexture(1, 1)
  aa: AAMode = "off"
  aoStrength = 0.55
  vfxSoftDepth = true
  private vfxGroup: THREE.Object3D | null = null
  readonly softSet: (THREE.Mesh | THREE.Points)[] = []
  private readonly softFrustum = new THREE.Frustum()
  private readonly softMatrix = new THREE.Matrix4()
  private warmVfx = false
  private vfxActive: () => boolean = () => false
  private readonly vfxHidden: THREE.Object3D[] = []
  // The soft cards are drawn after the set, unlit, from a scene of their own. Drawn again from the set's, whose lights
  // this pass leaves out, they had three.js look up the shader of every lit surface anew each frame.
  private readonly softScene = new THREE.Scene()
  private restoreShadow?: () => void
  // Set by the stage for a set that asks for it (stage.ts).
  depthFirst: DepthFirst | null = null
  private sceneRender: RenderPass["render"]
  private lastSize: [number, number] | null = null

  constructor(
    public renderer: THREE.WebGLRenderer,
    public scene: THREE.Scene,
    public camera: THREE.PerspectiveCamera,
    beforeShadows = { value: false },
    private readonly beforePost = { value: false },
    private readonly post: SetSpec["atmosphere"]["post"] = {},
    private readonly pooled = true,
    readonly timer?: GpuTimer
  ) {
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }))
    // Pass integer drawing-buffer pixels to every pass, even at fractional DPR.
    this.composer.setPixelRatio(1)
    this.sceneTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1) })
    this.vfxDepthTarget = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, format: pooled ? THREE.RedFormat : THREE.RGBAFormat, depthBuffer: false,
    })
    this.vfxDepthQuad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: { tDepth: { value: null }, near: { value: 0.3 }, far: { value: 1000 } },
        vertexShader: QUAD_VS,
        fragmentShader: VFX_DEPTH_COPY_FS,
        depthTest: false,
        depthWrite: false,
      })
    )
    this.softScene.matrixWorldAutoUpdate = false
    this.mask = new CharacterMask(pooled)
    this.paint = new PaintPass(beforeShadows, beforePost, post, pooled)
    this.gtao = new ScaledGTAO(scene, camera)
    this.gtao.blurMat.uniforms.uBeforeShadows = beforeShadows
    this.scenePass = new RenderPass(scene, camera)
    this.sceneRender = this.scenePass.render.bind(this.scenePass)
    this.scenePass.render = (r, wb, rb, ...rest) => {
      const hidden = this.vfxHidden
      hidden.length = 0
      // Only inspect registered cards and plumes, never traverse the whole set.
      if (this.vfxSoftDepth && !this.impact.beforeVfx && this.softSet.length) {
        camera.updateMatrixWorld()
        this.softFrustum.setFromProjectionMatrix(this.softMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
        for (const obj of this.softSet) {
          if (!obj.visible || !obj.geometry.drawRange.count || !camera.layers.test(obj.layers)) continue
          if (obj.frustumCulled && !this.softFrustum.intersectsObject(obj)) continue
          obj.visible = false
          hidden.push(obj)
        }
      }
      if (this.vfxSoftDepth && this.vfxGroup && (this.warmVfx || this.vfxActive())) {
        this.vfxGroup.traverseVisible((obj) => {
          if (obj.visible && obj.userData.vfxSoftDepth) {
            obj.visible = false
            hidden.push(obj)
          }
        })
      }
      const renderSoftVfx = (target: THREE.WebGLRenderTarget) => {
        if (hidden.length === 0) {
          if (this.vfxDepthTarget.width > 1 || this.vfxDepthTarget.height > 1) this.vfxDepthTarget.setSize(1, 1)
          sharedVfxDepthUniforms().uVfxHasDepth.value = 0
          return
        }
        const previousDepth = sharedVfxDepthUniforms().tVfxDepth.value
        timer?.switchTo("softVfx")
        // No composer colour exists yet. Reuse its first writer until the
        // soft layer is drawn. Fused wide shots need only a single R16F channel.
        const scratch = pooled && wb === this.composer.renderTarget1 && wb.width === target.width && wb.height === target.height
          ? wb : this.vfxDepthTarget
        if (scratch !== this.vfxDepthTarget) this.vfxDepthTarget.setSize(1, 1)
        const opaqueDepth = target.depthTexture
        if (opaqueDepth) {
          scratch.setSize(target.width, target.height)
          const du = (this.vfxDepthQuad.material as THREE.ShaderMaterial).uniforms
          du.tDepth.value = opaqueDepth
          du.near.value = this.camera.near
          du.far.value = this.camera.far
          // Binding scratch resolves sceneTarget and avoids any WebGL depth feedback loop.
          r.setRenderTarget(scratch)
          this.vfxDepthQuad.render(r)
          const vfxU = sharedVfxDepthUniforms()
          vfxU.tVfxDepth.value = scratch.texture
          vfxU.uVfxRes.value.set(target.width, target.height)
          vfxU.uVfxNear.value = this.camera.near
          vfxU.uVfxFar.value = this.camera.far
          vfxU.uVfxHasDepth.value = 1
        }
        for (let i = 0; i < hidden.length; i++) {
          hidden[i].visible = true
          hidden[i].layers.enable(VFX_DEPTH_LAYER)
        }
        const prevAutoClear = r.autoClear
        const prevMask = this.camera.layers.mask
        const { softScene } = this
        softScene.fog = this.scene.fog
        softScene.environment = this.scene.environment
        softScene.environmentIntensity = this.scene.environmentIntensity
        softScene.environmentRotation.copy(this.scene.environmentRotation)
        // Not its children: they keep their own parents, and the set's pass has just placed them.
        softScene.children = hidden.filter(drawnAlone)
        r.autoClear = false
        this.camera.layers.set(VFX_DEPTH_LAYER)
        r.setRenderTarget(target)
        r.render(softScene, this.camera)
        softScene.children = []
        for (const obj of hidden) obj.layers.disable(VFX_DEPTH_LAYER)
        this.camera.layers.mask = prevMask
        r.autoClear = prevAutoClear
        sharedVfxDepthUniforms().uVfxHasDepth.value = 0
        sharedVfxDepthUniforms().tVfxDepth.value = previousDepth
        hidden.length = 0
      }

      const target = this.sceneTarget
      const [w, h] = this.lastSize ?? [rb.width, rb.height]
      if (target.width !== w || target.height !== h) target.setSize(w, h)
      timer?.switchTo("scene")
      // A plain colour behind the set is laid by clearing the target, which would take this depth with it.
      const first = this.depthFirst?.size && !(this.scene.background instanceof THREE.Color) ? this.depthFirst : null
      if (first) {
        const autoClear = r.autoClear
        r.autoClear = false
        r.setRenderTarget(target)
        r.clear()
        first.render(this.camera)
        r.autoClear = autoClear
        this.scenePass.clear = false
      }
      this.sceneRender(r, wb, target, ...rest)
      this.scenePass.clear = true
      renderSoftVfx(target)
      timer?.switchTo()
      // Read the resolved colour directly until focus writes into the composer.
      const focus = this.focus.willRun()
      this.focus.colorSource = focus ? target.texture : null
      this.bloom.colorSource = focus ? null : target.texture
      this.paint.colorSource = !focus && this.paint.inlineToneMap ? target.texture : null
      const depth = target.depthTexture
      this.mask.depth = depth
      this.paint.depth = depth
      this.focus.depth = depth
      this.gtao.gtaoMaterial.uniforms.tDepth.value = depth
    }
    this.composer.addPass(this.scenePass)
    // On at the high and ultra tiers (quality.ts), or as the `dof` flag says.
    this.focus = new FocusPass(camera)
    this.focus.enabled = false
    this.composer.addPass(this.focus)
    this.bloom = new FusedBloomPass(new THREE.Vector2(2, 2), 0.18, 0.5, 1.1)
    this.bloom.pooled = pooled
    this.bloom.enabled = false
    const origBloomSetSize = this.bloom.setSize.bind(this.bloom)
    this.bloom.setSize = (w: number, h: number) => {
      if (this.bloom.enabled) origBloomSetSize(Math.max(2, Math.round(w * this.bloomScale)), Math.max(2, Math.round(h * this.bloomScale)))
      else origBloomSetSize(2, 2)
    }
    this.gtao.setGBuffer(this.stubDepth)
    this.gtao.needsSwap = false
    this.gtao.updateGtaoMaterial({ radius: 0.4, distanceExponent: 1.4, thickness: 0.9, scale: 1, samples: 10, distanceFallOff: 1 })
    this.composer.addPass(this.gtao)
    this.composer.addPass(this.bloom)
    // With a brush, OutputPass supplies display colour to the painterly passes. Use the
    // same linear composite there, without a full-size intermediate or a second AO multiply.
    Object.assign(this.output.uniforms, this.paint.composite)
    this.output.material.fragmentShader = this.output.material.fragmentShader
      .replace("void main()", `${LINEAR_COMPOSITE}\nvoid main()`)
      .replace("gl_FragColor = texture2D( tDiffuse, vUv );", "$&\n gl_FragColor.rgb = compositeLinear(gl_FragColor.rgb, vUv);")
    const output = this.output.render.bind(this.output)
    this.output.render = (renderer, wb, rb, ...rest) =>
      output(renderer, wb, this.focus.enabled && this.focus.needsSwap ? rb : this.sceneTarget, ...rest)
    this.composer.addPass(this.output)
    this.fxaa = new FXAAPass()
    sharpenFXAA(this.fxaa)
    this.fxaa.enabled = false
    this.composer.addPass(this.paint)
    this.impact = new ImpactPass()
    this.composer.addPass(this.impact)
    this.paint.composite.tAO.value = this.gtao.gtaoRenderTarget.texture
    this.paint.attachMask(this.mask, camera)
    this.setAO(false)
    if (timer) {
      const shadow = renderer.shadowMap
      const render = shadow.render
      shadow.render = function (lights, scene, camera) {
        const pass = timer.active
        if (lights.length && (pass === "scene" || pass === "softVfx")) {
          timer.switchTo("shadow")
          try { render.call(this, lights, scene, camera) } finally { timer.switchTo(pass) }
        } else render.call(this, lights, scene, camera)
      }
      this.restoreShadow = () => { shadow.render = render }
      this.profile(this.focus, "focus")
      this.profile(this.gtao, "gtao")
      this.profile(this.bloom, "bloom")
      this.profile(this.output, "output")
      this.profile(this.fxaa, "aa")
      this.profile(this.paint, "paint")
      this.profile(this.impact, "impact")
    }
  }
  private profile(pass: { render: RenderPass["render"] }, name: GpuPass) {
    const draw = pass.render.bind(pass)
    const timer = this.timer!
    pass.render = (...args) => {
      if (pass !== this.focus || this.focus.willRun()) timer.post(name)
      draw(...args)
    }
  }
  // Count resident pipeline attachments only. WebGL targets allocate lazily.
  targetMiB() {
    const aa = this.smaa as unknown as { _edgesRT: THREE.WebGLRenderTarget; _weightsRT: THREE.WebGLRenderTarget } | undefined
    const targets = [
      this.sceneTarget, this.vfxDepthTarget, this.composer.renderTarget1, this.composer.renderTarget2,
      this.gtao.gtaoRenderTarget, this.gtao.blurRT, this.bloom.renderTargetBright,
      ...this.bloom.renderTargetsHorizontal, ...this.bloom.renderTargetsVertical,
      ...this.paint.targets, this.mask.rt, this.mask.rtB, aa?._edgesRT, aa?._weightsRT,
    ]
    let bytes = 0
    for (const rt of targets) {
      if (!rt || !this.renderer.properties.has(rt)) continue
      const props = this.renderer.properties.get(rt) as { __webglFramebuffer?: unknown }
      if (!props.__webglFramebuffer) continue
      const channels = rt.texture.format === THREE.RedFormat ? 1 : rt.texture.format === THREE.RGFormat ? 2 : 4
      const color = channels * (rt.texture.type === THREE.HalfFloatType ? 2 : 1)
      bytes += rt.width * rt.height * (color + (rt.depthBuffer ? 4 : 0)) * (1 + rt.samples)
    }
    return bytes / 1048576
  }
  attachVfx(group: THREE.Object3D, isActive: () => boolean) {
    this.warmVfx = !!group.getObjectByName("spell-vfx-warmup")?.visible
    this.vfxGroup = group
    this.vfxActive = isActive
  }
  setAA(mode: AAMode, before = false) {
    const aa = before && mode === "smaa" ? "fxaa" : mode
    if (this.aa === aa && this.beforeAA === before) return
    this.aa = aa
    this.beforeAA = before
    const samples = aa === "msaa" ? (before ? 2 : 4) : 0
    if (this.sceneTarget.samples !== samples) {
      // A sample count change needs new attachments even at the same DPR.
      this.sceneTarget.dispose()
      this.sceneTarget.samples = samples
    }
    this.composer.removePass(this.fxaa)
    this.fxaa.enabled = aa === "fxaa"
    if (this.smaa) {
      this.composer.removePass(this.smaa)
      this.smaa.dispose()
      this.smaa = undefined
    }
    if (aa === "smaa") {
      this.smaa = new SMAAPass()
      // Three r187 reads only .rg from the edge detector, all four weights.
      const edges = (this.smaa as unknown as { _edgesRT: THREE.WebGLRenderTarget })._edgesRT
      if (this.pooled) edges.texture.format = THREE.RGFormat
      if (this.timer) this.profile(this.smaa, "aa")
      this.composer.insertPass(this.smaa, this.composer.passes.indexOf(this.paint))
    } else if (this.fxaa.enabled) {
      this.composer.insertPass(this.fxaa, this.composer.passes.indexOf(before ? this.impact : this.paint))
    }
  }
  // Called when the tier, flags or live comparison change. UnrealBloomPass halves
  // the input again, so the first blur is 1/8, 3/16 or 1/4 of the drawing buffer.
  setTierBloom(tier: TierName, override?: boolean) {
    const before = this.beforePost.value
    const on = before
      ? tier !== "balanced" && (override ?? tier === "ultra")
      : (override ?? TIERS[tier].bloom)
    this.bloom.strength = before ? 0.18 : (this.post?.bloomStrength ?? 0.18)
    this.bloom.threshold = before ? 1.1 : (this.post?.bloomThreshold ?? 1.1)
    const scale = before || tier === "ultra" ? 0.5 : tier === "high" ? 0.375 : 0.25
    this.setBloom(on && this.bloom.strength > 0, scale)
  }
  setBloom(on: boolean, scale = 0.5) {
    if (this.bloom.enabled === on && scale === this.bloomScale) return
    this.bloomScale = scale
    this.bloom.enabled = on
    if (on && this.lastSize) this.bloom.setSize(...this.lastSize)
    else if (!on) this.bloom.setSize(2, 2)
  }
  setAO(on: boolean, sun: THREE.DirectionalLight | null = null) {
    this.gtao.ambient = on
    this.gtao.sun = sun
    this.gtao.enabled = on || !!sun
    this.paint.composite.aoStrength.value = this.gtao.enabled ? this.aoStrength : 0
    if (this.gtao.enabled && this.lastSize) this.gtao.setSize(...this.lastSize)
    else if (!this.gtao.enabled) this.gtao.setSize(1, 1)
  }
  setSize(w: number, h: number, pixelRatio: number) {
    this.lastSize = [Math.max(1, Math.floor(w * pixelRatio)), Math.max(1, Math.floor(h * pixelRatio))]
    this.composer.setSize(...this.lastSize)
  }
  render() {
    // Screen AA needs display colour for its neighbourhood reads. Otherwise
    // keep the one-pass bloom + AgX + grade path when the brush is off.
    const prePaintAA = !this.beforeAA && (this.aa === "fxaa" || this.aa === "smaa")
    const fuseOutput = !prePaintAA && this.paint.strength <= 0.01 && this.renderer.toneMapping === THREE.AgXToneMapping
    this.fxaa.uniforms.uSharpen.value = this.fxaa.enabled && this.paint.strength <= 0.01 && !this.beforePost.value
    this.output.enabled = !fuseOutput
    this.paint.inlineToneMap = fuseOutput
    this.paint.daylight = this.gtao.outdoors
    this.paint.composite.uBloom.value = this.bloom.enabled ? 1 : 0
    this.paint.composite.tBloom.value = this.bloom.enabled ? this.bloom.renderTargetsHorizontal[0].texture : null
    // Compile depth copying and the dormant optical pass with the zero-area spell meshes.
    // Otherwise the first pulse compiles two full-screen shaders mid-cast.
    const impact = this.impact.enabled
    if (this.warmVfx) this.impact.enabled = true
    if (this.pooled && this.lastSize) {
      // Each frame starts from sceneTarget. Fix the first writer so a single
      // offscreen pass never alternates physical buffers across frames.
      const c = this.composer
      c.writeBuffer = c.renderTarget1
      c.readBuffer = c.renderTarget2
      const writes = Number(this.focus.willRun()) + Number(!fuseOutput) + Number(this.fxaa.enabled || !!this.smaa)
        + Number(this.impact.enabled) + Number(!c.renderToScreen)
      const [w, h] = this.lastSize
      c.writeBuffer.setSize(writes ? w : 1, writes ? h : 1)
      c.readBuffer.setSize(writes > 1 ? w : 1, writes > 1 ? h : 1)
    }
    this.composer.render()
    this.impact.enabled = impact
    this.warmVfx = false
  }
  dispose() {
    this.restoreShadow?.()
    this.depthFirst?.dispose()
    this.timer?.dispose()
    this.composer.dispose()
    this.sceneTarget.dispose()
    this.vfxDepthTarget.dispose()
    this.vfxDepthQuad.material.dispose()
    this.vfxDepthQuad.dispose()
    this.bloom.dispose()
    this.fxaa.dispose()
    this.smaa?.dispose()
    this.gtao.dispose()
    this.paint.dispose()
    this.mask.dispose()
    this.focus.dispose()
    this.impact.dispose()
    // The composer frees only its own targets and copy pass, and the GTAO pass does not own the depth it is given.
    this.output.dispose()
    this.stubDepth.dispose()
  }
}
