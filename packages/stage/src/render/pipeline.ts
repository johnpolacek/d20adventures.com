import * as THREE from "three"
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js"
import { FXAAPass } from "three/addons/postprocessing/FXAAPass.js"
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js"
import { OutputPass } from "three/addons/postprocessing/OutputPass.js"
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js"
import { RenderPass } from "three/addons/postprocessing/RenderPass.js"
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js"
import { CharacterMask } from "./character-mask"
import { FocusPass } from "./focus"
import { PaintPass } from "./paint-pass"

export type AAMode = "off" | "msaa" | "fxaa"

const QUAD_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }"

// Contact shading: GTAO at a fraction of the frame, reading the scene's own depth (normals come from the depth, so there
// is no second geometry pass). GTAOPass's stock Poisson denoise re-derives a normal from full-resolution depth for every
// tap, which costs more than the AO itself, so it is replaced by a cheap separable blur of the small AO target.
// The pass only produces the AO map; the paint pass multiplies it in.
const AO_BLUR = `uniform sampler2D tSrc, tDepth; uniform vec2 dir; uniform float near, far, doFade; varying vec2 vUv;
float lin(float z){ return 2.0 * near * far / (far + near - (z * 2.0 - 1.0) * (far - near)); }
void main(){
 float v = texture2D(tSrc, vUv).r * .375 + (texture2D(tSrc, vUv + dir).r + texture2D(tSrc, vUv - dir).r) * .25 + (texture2D(tSrc, vUv + dir * 2.0).r + texture2D(tSrc, vUv - dir * 2.0).r) * .0625;
 if (doFade > .5) v = mix(v, 1.0, smoothstep(40.0, 130.0, lin(texture2D(tDepth, vUv).x)));
 gl_FragColor = vec4(v, v, v, 1.0);
}`
class ScaledGTAO extends GTAOPass {
  blurRT: THREE.WebGLRenderTarget
  blurMat: THREE.ShaderMaterial
  scale = 0.25
  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    super(scene, camera, 1, 1)
    this.blurRT = this.gtaoRenderTarget.clone()
    this.blurMat = new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: null }, tDepth: { value: null }, dir: { value: new THREE.Vector2() }, near: { value: 0.3 }, far: { value: 2400 }, doFade: { value: 0 } },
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
    u.cameraNear.value = c.near
    u.cameraFar.value = c.far
    u.cameraProjectionMatrix.value.copy(c.projectionMatrix)
    u.cameraProjectionMatrixInverse.value.copy(c.projectionMatrixInverse)
    u.cameraWorldMatrix.value.copy(c.matrixWorld)
    self._renderPass(renderer, this.gtaoMaterial, this.gtaoRenderTarget, 0xffffff, 1.0)
    const b = this.blurMat.uniforms
    b.tSrc.value = this.gtaoRenderTarget.texture
    b.tDepth.value = u.tDepth.value
    b.near.value = c.near
    b.far.value = c.far
    b.dir.value.set(1 / self.width, 0)
    b.doFade.value = 0
    self._renderPass(renderer, this.blurMat, this.blurRT)
    b.tSrc.value = this.blurRT.texture
    b.dir.value.set(0, 1 / self.height)
    b.doFade.value = 1
    self._renderPass(renderer, this.blurMat, this.gtaoRenderTarget)
  }
  dispose() {
    super.dispose()
    this.blurRT.dispose()
    this.blurMat.dispose()
  }
}

const BLOOM_DIR_X = new THREE.Vector2(1, 0)
const BLOOM_DIR_Y = new THREE.Vector2(0, 1)

// UnrealBloomPass subclass that can read a direct color texture (e.g. resolved msaaTarget) and skip its full-resolution
// additive blend onto readBuffer when PaintPass.FINAL fuses the bloom texture directly before tone mapping.
class FusedBloomPass extends UnrealBloomPass {
  colorSource: THREE.Texture | null = null
  fuseIntoPaint = false
  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget, deltaTime: number, maskActive: boolean) {
    const src = this.colorSource ?? readBuffer.texture
    this.colorSource = null
    if (!this.fuseIntoPaint) {
      if (src === readBuffer.texture) {
        super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive)
      } else {
        const fake = { texture: src } as THREE.WebGLRenderTarget
        super.render(renderer, writeBuffer, fake, deltaTime, maskActive)
      }
      return
    }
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
    renderer.setRenderTarget(self.renderTargetBright)
    renderer.clear()
    self._fsQuad.render(renderer)
    let inputRenderTarget = self.renderTargetBright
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

// The post chain. The scene pass keeps its depth in a texture so the character mask, the depth-aware brush and the AO
// can use it. With MSAA the scene is drawn into a 2x multisampled target (colour and depth are resolved at the end of
// the pass); FocusPass, FusedBloomPass and PaintPass read its resolved texture directly to avoid full-res copy passes.
export class Pipeline {
  composer: EffectComposer
  msaaTarget: THREE.WebGLRenderTarget
  copyQuad: FullScreenQuad
  scenePass: RenderPass
  bloom: FusedBloomPass
  fxaa: FXAAPass
  gtao: ScaledGTAO
  paint: PaintPass
  mask: CharacterMask
  focus: FocusPass
  output = new OutputPass()
  // GTAO wants a depth texture before the first frame hands it the scene's.
  stubDepth = new THREE.DepthTexture(1, 1)
  aa: AAMode = "off"
  aoStrength = 0.55
  private sceneRender: RenderPass["render"]
  private lastSize: [number, number, number] | null = null

  constructor(
    public renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    public camera: THREE.PerspectiveCamera
  ) {
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1) }))
    this.msaaTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2, depthTexture: new THREE.DepthTexture(1, 1) })
    this.copyQuad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: { tSrc: { value: null } },
        vertexShader: QUAD_VS,
        fragmentShader: "uniform sampler2D tSrc; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tSrc, vUv); }",
        depthTest: false,
        depthWrite: false,
      })
    )
    this.mask = new CharacterMask()
    this.paint = new PaintPass()
    this.gtao = new ScaledGTAO(scene, camera)
    this.scenePass = new RenderPass(scene, camera)
    this.sceneRender = this.scenePass.render.bind(this.scenePass)
    this.scenePass.render = (r, wb, rb, ...rest) => {
      let depth: THREE.Texture | null
      if (this.aa === "msaa") {
        if (this.msaaTarget.width !== rb.width || this.msaaTarget.height !== rb.height) this.msaaTarget.setSize(rb.width, rb.height)
        this.sceneRender(r, wb, this.msaaTarget, ...rest)
        if (this.focus.willRun()) {
          // FocusPass reads msaaTarget's resolved texture directly and writes to writeBuffer, avoiding a full-res copy pass.
          this.focus.colorSource = this.msaaTarget.texture
          this.bloom.colorSource = null
          this.paint.colorSource = null
        } else if (this.paint.inlineToneMap) {
          // Wide shot with fused bloom+output: both FusedBloomPass and PaintPass read msaaTarget directly — zero copyQuad pass.
          this.focus.colorSource = null
          this.bloom.colorSource = this.msaaTarget.texture
          this.paint.colorSource = this.msaaTarget.texture
        } else {
          this.focus.colorSource = null
          this.bloom.colorSource = null
          this.paint.colorSource = null
          ;(this.copyQuad.material as THREE.ShaderMaterial).uniforms.tSrc.value = this.msaaTarget.texture
          r.setRenderTarget(rb)
          this.copyQuad.render(r)
        }
        depth = this.msaaTarget.depthTexture
      } else {
        this.focus.colorSource = null
        this.bloom.colorSource = null
        this.paint.colorSource = null
        this.sceneRender(r, wb, rb, ...rest)
        depth = rb.depthTexture
      }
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
    this.bloom.enabled = false
    const origBloomSetSize = this.bloom.setSize.bind(this.bloom)
    this.bloom.setSize = (w: number, h: number) => {
      if (this.bloom.enabled) origBloomSetSize(Math.max(2, Math.round(w * 0.5)), Math.max(2, Math.round(h * 0.5)))
      else origBloomSetSize(2, 2)
    }
    this.composer.addPass(this.bloom)
    this.composer.addPass(this.output)
    this.gtao.setGBuffer(this.stubDepth)
    this.gtao.needsSwap = false
    this.gtao.updateGtaoMaterial({ radius: 0.4, distanceExponent: 1.4, thickness: 0.9, scale: 1, samples: 10, distanceFallOff: 1 })
    this.composer.addPass(this.gtao)
    this.composer.addPass(this.paint)
    this.fxaa = new FXAAPass()
    this.fxaa.enabled = false
    this.composer.addPass(this.fxaa)
    this.paint.ao = this.gtao.gtaoRenderTarget.texture
    this.paint.attachMask(this.mask, camera)
    this.setAO(false)
  }
  setAA(mode: AAMode) {
    this.aa = mode
    this.fxaa.enabled = mode === "fxaa"
    if (mode !== "msaa") this.msaaTarget.setSize(1, 1)
  }
  setBloom(on: boolean) {
    if (this.bloom.enabled === on) return
    this.bloom.enabled = on
    if (on && this.lastSize) this.bloom.setSize(this.lastSize[0] * this.lastSize[2], this.lastSize[1] * this.lastSize[2])
    else if (!on) this.bloom.setSize(2, 2)
  }
  setAO(on: boolean) {
    this.gtao.enabled = on
    this.paint.aoStrength = on ? this.aoStrength : 0
    if (on && this.lastSize) this.gtao.setSize(this.lastSize[0] * this.lastSize[2], this.lastSize[1] * this.lastSize[2])
    else if (!on) this.gtao.setSize(1, 1)
  }
  setSize(w: number, h: number, pixelRatio: number) {
    this.lastSize = [w, h, pixelRatio]
    this.composer.setPixelRatio(pixelRatio)
    this.composer.setSize(w, h)
  }
  render() {
    // When the painterly Kuwahara pass is off, fuse bloom addition + AgX tone mapping + sRGB OETF directly into
    // PaintPass.FINAL to eliminate both UnrealBloomPass's full-res blend and OutputPass on ultra (MSAA) and high (FXAA).
    const fuseOutput = this.paint.strength <= 0.01 && this.renderer.toneMapping === THREE.AgXToneMapping
    this.output.enabled = !fuseOutput
    this.paint.inlineToneMap = fuseOutput
    this.bloom.fuseIntoPaint = fuseOutput
    this.paint.bloomTex = fuseOutput && this.bloom.enabled ? this.bloom.renderTargetsHorizontal[0].texture : null
    this.composer.render()
  }
  dispose() {
    this.composer.dispose()
    this.msaaTarget.dispose()
    this.copyQuad.material.dispose()
    this.copyQuad.dispose()
    this.bloom.dispose()
    this.fxaa.dispose()
    this.gtao.dispose()
    this.paint.dispose()
    this.mask.dispose()
    this.focus.dispose()
    // The composer frees only its own targets and copy pass, and the GTAO pass does not own the depth it is given.
    this.output.dispose()
    this.stubDepth.dispose()
  }
}
