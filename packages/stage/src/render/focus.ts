import * as THREE from "three"
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js"

// Depth of field: whoever the camera looks at stays sharp, and the frame softens behind them, as a real lens does.
// What stands in front of them stays sharp too: a blurred bush, reeds or shoulder in the foreground read as a smear,
// not as a lens (the owner, 2026-11-25). It reads the scene's own depth, so it costs no second scene pass. One gather pass over a spiral of
// taps (after Dennis Gustafsson's single-pass bokeh): a tap counts toward a pixel when its own blur reaches that far,
// so a sharp face does not smear onto the blurred wall behind it.
// It runs on the linear scene before bloom and the paint filter, which then paint over the softened frame.
const FS = `uniform sampler2D tColor, tDepth; uniform vec2 texel; uniform float near, far, focus, band, strength, maxBlur, step; varying vec2 vUv;
float lin(float z){ return 2.0 * near * far / (far + near - (z * 2.0 - 1.0) * (far - near)); }
// Blur in pixels: none nearer than the focus or inside the band past it, then growing with 1 - focus/d, so a wall
// twice as far as the face is half blurred and the sky fully, at any scale of shot.
float coc(float d){ return clamp((1.0 - focus / d - band) * strength, 0.0, 1.0) * maxBlur; }
void main(){
 float cd = lin(texture2D(tDepth, vUv).x);
 float cs = coc(cd);
 vec3 c = texture2D(tColor, vUv).rgb;
 // Foreground blur is off, so coc(d) is monotonic and every tap's effective radius is bounded by cs * 2.0.
 // Sharp foreground/in-focus pixels (and rings beyond cs * 2.0 + 0.5) contribute zero weight and can exit early.
 float limit = min(maxBlur, cs * 2.0 + 0.5);
 if (cs <= 0.01 || limit <= step) { gl_FragColor = vec4(c, 1.0); return; }
 float tot = 1.0;
 float r = step;
 const mat2 ROT = mat2(-0.73736888, 0.67549029, -0.67549029, -0.73736888);
 vec2 dir = vec2(1.0, 0.0);
 for (int i = 0; i < 64; i++) {
  if (r >= limit) break;
  vec2 tc = vUv + dir * texel * r;
  vec3 sc = texture2D(tColor, tc).rgb;
  float sd = lin(texture2D(tDepth, tc).x);
  float ss = coc(sd);
  // Something behind this pixel only blurs into it as far as this pixel is itself blurred.
  if (sd > cd) ss = min(ss, cs * 2.0);
  float m = smoothstep(r - 0.5, r + 0.5, ss);
  c += mix(c / tot, sc, m);
  tot += 1.0;
  r += step / r;
  dir = ROT * dir;
 }
 gl_FragColor = vec4(c / tot, 1.0);
}`

// About this many taps at the widest blur, whatever the size of the frame.
const TAPS = 20
// How wide the blur runs behind a speaker's close-up, as a share of the usual (the owner, 2026-12-27).
const PORTRAIT = 3

export class FocusPass extends Pass {
  private quad: FullScreenQuad
  private mat: THREE.ShaderMaterial
  depth: THREE.Texture | null = null
  // Read the resolved scene colour directly.
  colorSource: THREE.Texture | null = null
  // Metres from the lens to what stays sharp. Eased toward `target` each frame, so a cut to a new subject racks focus.
  focus = 5
  target = 5
  // The widest blur as a share of the frame's height. Half what it was, which read as too soft (the owner, 2026-12-24).
  reach = 0.004
  // A place's own share of that width (the `dofReach` flag).
  private share = 1
  // How far into a speaker's close-up the blur is, 0..1.
  private portrait = 0
  private height = 0
  // How quickly the blur grows away from the focus, at a 35° lens. A narrower lens blurs more, as a long lens does.
  amount = 1.2
  // Share of the focus distance, past it, held sharp.
  band = 0.08
  // Focused past this many metres the blur fades out, as the square of the distance: a wide view of a gate 95 m off
  // keeps the crowd in front of it sharp, where blurring it would read as a model village.
  deep = 10

  constructor(private camera: THREE.PerspectiveCamera) {
    super()
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        texel: { value: new THREE.Vector2() },
        near: { value: 0.3 },
        far: { value: 2400 },
        focus: { value: 5 },
        band: { value: this.band },
        strength: { value: 1 },
        maxBlur: { value: 8 },
        step: { value: 1 },
      },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: FS,
      depthTest: false,
      depthWrite: false,
    })
    this.quad = new FullScreenQuad(this.mat)
  }

  // Ease the focus toward its target: about a third of a second to settle. `dt` 0 snaps.
  settle(dt: number) {
    this.focus = dt > 0 ? this.focus + (this.target - this.focus) * (1 - Math.exp(-dt * 8)) : this.target
  }

  // The blur for this frame: `share` is the place's own (0 for none), and a close-up of a speaker eases to PORTRAIT and
  // back in about a third of a second. `dt` 0 snaps.
  frame(share: number, portrait: boolean, dt: number) {
    const to = portrait ? 1 : 0
    this.portrait = dt > 0 ? this.portrait + (to - this.portrait) * (1 - Math.exp(-dt * 8)) : to
    if (Math.abs(to - this.portrait) < 0.01) this.portrait = to
    this.enabled = share > 0 || this.portrait > 0
    const now = THREE.MathUtils.lerp(share, Math.max(share, PORTRAIT), this.portrait)
    if (now !== this.share) this.setShare(now)
  }

  setSize(w: number, h: number) {
    this.mat.uniforms.texel.value.set(1 / w, 1 / h)
    this.height = h
    this.widest()
  }

  setShare(share: number) {
    this.share = share
    this.widest()
  }

  private widest() {
    const u = this.mat.uniforms
    const max = Math.max(1, this.height * this.reach * this.share)
    u.maxBlur.value = max
    // The spiral's radius grows so r² gains 2·step a tap: about TAPS taps to reach the widest blur. A wider blur takes
    // up to twice as many, or its rings stand apart and every edge shows double.
    u.step.value = Math.max(0.5, (max * max) / (2 * TAPS * THREE.MathUtils.clamp(this.share, 1, 2)))
  }

  private strengthNow() {
    const focus = Math.max(this.focus, this.camera.near * 2)
    const far = Math.min(1, (this.deep / Math.max(focus, 0.01)) ** 2)
    return { focus, strength: this.amount * far * THREE.MathUtils.clamp(35 / this.camera.getEffectiveFOV(), 0.5, 2.5) }
  }

  willRun(): boolean {
    if (!this.enabled) return false
    const u = this.mat.uniforms
    const { strength } = this.strengthNow()
    const maxBlur = u.maxBlur.value as number
    const maxPossibleCoc = Math.min(1, Math.max(0, (1 - this.band) * strength)) * maxBlur
    return maxPossibleCoc > 0.01 && Math.min(maxBlur, maxPossibleCoc * 2 + 0.5) > (u.step.value as number)
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const u = this.mat.uniforms
    const { focus, strength } = this.strengthNow()
    const maxBlur = u.maxBlur.value as number
    const maxPossibleCoc = Math.min(1, Math.max(0, (1 - this.band) * strength)) * maxBlur
    const src = this.colorSource
    this.colorSource = null
    if (!src && !this.renderToScreen && (maxPossibleCoc <= 0.01 || Math.min(maxBlur, maxPossibleCoc * 2 + 0.5) <= (u.step.value as number))) {
      this.needsSwap = false
      return
    }
    this.needsSwap = true
    u.tColor.value = src ?? readBuffer.texture
    u.tDepth.value = this.depth
    u.near.value = this.camera.near
    u.far.value = this.camera.far
    u.focus.value = focus
    u.band.value = this.band
    u.strength.value = strength
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer)
    this.quad.render(renderer)
  }

  dispose() {
    this.mat.dispose()
    this.quad.dispose()
  }
}
