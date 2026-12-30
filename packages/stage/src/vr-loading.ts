import * as THREE from "three"
import { discardRenderer } from "./render/discard"

/**
 * Calm, 72fps VR Loading Sanctuary that keeps an active WebXR session alive while the next 3D stage downloads and
 * builds. Instead of kicking the player out of VR on a scene transition, the headset stays in a softly lit obsidian
 * dome with floating golden embers and a live travel progress card, then hands the live XRSession straight to the
 * new Stage.
 */
export class VRLoadingSanctuary {
  readonly renderer: THREE.WebGLRenderer
  readonly session: XRSession
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(90, 1, 0.1, 40)
  private readonly rig = new THREE.Group()
  private readonly canvas = document.createElement("canvas")
  private readonly texture: THREE.CanvasTexture
  private readonly card: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  private readonly embers: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>
  private readonly dome: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>
  private title: string
  private status: string
  private placed = false
  private _ended = false
  private _disposed = false
  private lent = false
  private handedOn = false
  private freed = false
  private t = 0
  private last = 0
  private onEnded?: () => void

  constructor(renderer: THREE.WebGLRenderer, session: XRSession, title = "Next Scene", status = "Loading…", onEnded?: () => void) {
    this.renderer = renderer
    this.session = session
    this.title = title
    this.status = status
    this.onEnded = onEnded

    this.scene.background = new THREE.Color(0x090705)
    this.rig.add(this.camera)
    this.scene.add(this.rig)

    // Subtle dark-gold ambient dome so the player has gentle spatial grounding
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(18, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0x110c07, side: THREE.BackSide, depthWrite: false, fog: false })
    )
    this.scene.add(this.dome)

    // Soft floating golden embers drifting around the player
    const count = 90
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (i % 7) * 0.37
      const r = 3.2 + (i % 11) * 0.65
      const y = 0.3 + ((i * 19) % 100) * 0.045
      positions[i * 3] = Math.cos(a) * r
      positions[i * 3 + 1] = y
      positions[i * 3 + 2] = Math.sin(a) * r
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3))
    this.embers = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xf2c97a, size: 0.055, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false })
    )
    this.scene.add(this.embers)

    // Floating travel progress card
    this.canvas.width = 768
    this.canvas.height = 256
    this.texture = new THREE.CanvasTexture(this.canvas)
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.card = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 1.18 * (256 / 768)),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
    )
    this.card.renderOrder = 100
    this.rig.add(this.card)

    this.drawCard()
    this.session.addEventListener("end", this.handleEnd, { once: true })
    this.last = performance.now()
    this.renderer.setAnimationLoop(this.frame)
  }

  get active() {
    return !this._ended && !this._disposed
  }

  /** Lends the renderer to a stage being built. The session stays here, and so does the renderer, until `handOn`. */
  lend(): THREE.WebGLRenderer {
    this.lent = true
    return this.renderer
  }

  /** The stage it was lent to was called off or could not be built. The next one can borrow it, if the player is still here. */
  giveBack() {
    this.lent = false
    if (this._disposed && !this.handedOn) this.free()
  }

  /** Passes the live session on with the renderer to the stage that borrowed it, and takes the waiting room down. */
  handOn(): XRSession {
    this.handedOn = true
    this.clear()
    return this.session
  }

  setTitle(title: string) {
    if (this.title === title) return
    this.title = title
    this.drawCard()
  }

  setStatus(status: string) {
    if (this.status === status) return
    this.status = status
    this.drawCard()
  }

  private drawCard() {
    const g = this.canvas.getContext("2d")
    if (!g) return
    const { width: w, height: h } = this.canvas
    g.clearRect(0, 0, w, h)
    g.fillStyle = "rgba(14, 10, 6, 0.90)"
    g.beginPath()
    g.roundRect(6, 6, w - 12, h - 12, 22)
    g.fill()
    g.strokeStyle = "rgba(242, 201, 122, 0.50)"
    g.lineWidth = 3
    g.stroke()

    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillStyle = "#c9a96e"
    g.font = "600 18px system-ui, -apple-system, sans-serif"
    g.fillText("TRAVELING TO NEXT SCENE", w / 2, 56)

    g.fillStyle = "#f2c97a"
    g.font = "600 34px Georgia, serif"
    g.fillText(this.title, w / 2, 122, w - 64)

    g.fillStyle = "#e9dcc3"
    g.font = "22px system-ui, -apple-system, sans-serif"
    g.fillText(this.status, w / 2, 186, w - 64)
    this.texture.needsUpdate = true
  }

  private frame = (now: number, frame?: XRFrame) => {
    if (this._disposed || this._ended) return
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000))
    this.last = now
    this.t += dt

    const space = this.renderer.xr.getReferenceSpace()
    const pose = frame && space ? frame.getViewerPose(space) : null
    if (pose && !this.placed) {
      const { position: p, orientation: r } = pose.transform
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w))
      const yaw = Math.atan2(-f.x, -f.z)
      this.card.position.set(p.x - Math.sin(yaw) * 1.85, Math.max(1.0, p.y - 0.08), p.z - Math.cos(yaw) * 1.85)
      this.card.rotation.set(0, yaw, 0)
      this.placed = true
    }

    this.embers.rotation.y = this.t * 0.05
    this.embers.position.y = Math.sin(this.t * 0.6) * 0.12

    const target = this.renderer.getRenderTarget()
    this.renderer.setRenderTarget(target)
    this.renderer.xr.enabled = true
    try {
      this.renderer.render(this.scene, this.camera)
    } finally {
      this.renderer.xr.enabled = false
    }
  }

  private handleEnd = () => {
    this._ended = true
    this.renderer.setAnimationLoop(null)
    this.onEnded?.()
    this.dispose()
  }

  /** Lets the player out of the headset and frees the renderer, unless a stage is still being built with it. */
  dispose() {
    if (this._disposed) return
    const over = this._ended
    this.clear()
    // The session lets go of the renderer as it ends, so that comes first.
    if (over) this.free()
    else void this.session.end().catch(() => {}).then(() => this.free())
  }

  private free() {
    if (this.lent || this.freed) return
    this.freed = true
    discardRenderer(this.renderer)
  }

  private clear() {
    if (this._disposed) return
    this._disposed = true
    this.session.removeEventListener("end", this.handleEnd)
    this.renderer.setAnimationLoop(null)
    this.dome.geometry.dispose()
    this.dome.material.dispose()
    this.embers.geometry.dispose()
    this.embers.material.dispose()
    this.card.geometry.dispose()
    this.card.material.dispose()
    this.texture.dispose()
  }
}
