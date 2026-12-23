import * as THREE from "three"
import type { PickedTarget } from "./stage"
import { type Pose, standFor, Viewpoints, type Wanted, yawTo } from "./viewpoints"
import { BOARD_CANVAS, BOARD_SIZE, drawVRBoard, hitTestVRBoard, layoutVRBoard, type VRBoardLayout, type VRBoardState } from "./vr-board"

// The stage in a headset (WebXR), a prototype. The player stands where the director's camera would, and is moved only in
// the dark (viewpoints.ts). The scene is drawn straight to the headset: the passes after it (paint, AO, bloom, focus)
// are made for one flat picture, and a headset's chip has no room for them.
//
//   trigger          choose what the pointer is on
//   stick left/right turn a step
//   stick up/down    the next or last of the scene's views
//   B or Y           back to the director
//   A or X           `onAction`, for the host

export interface VRHost {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  // The director's camera. For the length of a frame it stands in for the player's head (see `borrow`).
  camera: THREE.PerspectiveCamera
  wanted: () => Wanted
  views: () => { name: string; label: string; pose: Pose }[]
  pick: (ray: THREE.Raycaster) => PickedTarget | null
  // The name of what was picked, and where to write it.
  label: (target: PickedTarget) => { text: string; at: THREE.Vector3 } | null
  hover: (target: PickedTarget | null) => void
  floor: (x: number, z: number) => number
  counts: () => { calls: number; triangles: number }
  // Materials that write straight to the picture and were made to be graded later.
  effects: THREE.Object3D
  step: (dt: number, raw: number) => void
  ended: () => void
}

export interface VROptions {
  // Pixels drawn, as a share of what the headset asks for on each side.
  scale?: number
  // Frames a second to ask the headset for.
  rate?: number
  // Optional interactive floating board for live gameplay (narration, choices, rolls).
  board?: VRBoardState | null
  onPick?: (target: PickedTarget) => void
  onAction?: () => void
  onBoardAction?: (id: string) => void
  onEnd?: (report: VRReport) => void
}

export interface VRReport {
  seconds: number
  frames: number
  fps: number
  // The rate that 99 of 100 frames beat.
  low: number
  calls: number
  triangles: number
  cuts: number
  eye: [number, number]
}

const TURN = Math.PI / 6
// Eyes never come up lower than this over the ground: a low shot would leave a player looking out of the floor.
const LOWEST = 1.1
const POINT_EVERY = 0.1
const REACH = 40
const UP = new THREE.Vector3(0, 1, 0)

const seenShaders = new WeakSet<THREE.Material>()
/**
 * Shaders of our own write linear light and leave tone and colour to the passes after. Drawn straight to a screen they
 * must do it themselves. Both chunks do nothing when the picture goes to a linear target, so the flat stage is unchanged.
 */
export function finishShaders(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material
    if (!m) return
    for (const mat of Array.isArray(m) ? m : [m]) {
      if (seenShaders.has(mat)) continue
      seenShaders.add(mat)
      if (!(mat instanceof THREE.ShaderMaterial) || mat instanceof THREE.RawShaderMaterial || mat.glslVersion) continue
      const end = mat.fragmentShader.lastIndexOf("}")
      if (end < 0 || mat.fragmentShader.includes("<colorspace_fragment>")) continue
      const tone = mat.fragmentShader.includes("<tonemapping_fragment>") ? "" : "\n#include <tonemapping_fragment>"
      mat.fragmentShader = `${mat.fragmentShader.slice(0, end)}${tone}\n#include <colorspace_fragment>\n}`
      mat.needsUpdate = true
    }
  })
}

// Triangles above which a mesh is cut up, and the size of a piece in metres.
const CUT = { over: 40000, cell: 18 }
/**
 * A modelled place can come as one mesh all round the player, which is drawn whole, twice, wherever they look. Cut into
 * squares of ground it is drawn only where the head is turned. The pieces share the mesh's vertices, and hang from it, so
 * whatever hides or moves the mesh still does.
 */
export function cutForCulling(root: THREE.Object3D) {
  const large: THREE.Mesh[] = []
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || Array.isArray(m.material)) return
    if (m.userData.cut || m.castShadow || m.geometry.morphAttributes.position) return
    if ((m.geometry.index?.count ?? m.geometry.getAttribute("position")?.count ?? 0) / 3 > CUT.over) large.push(m)
  })
  const p = new THREE.Vector3()
  for (const mesh of large) {
    const from = mesh.geometry
    const at = from.getAttribute("position")
    const index = from.index
    const count = index?.count ?? at.count
    const cells = new Map<string, number[]>()
    mesh.updateWorldMatrix(true, false)
    for (let i = 0; i + 2 < count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k))
      p.set((at.getX(a) + at.getX(b) + at.getX(c)) / 3, (at.getY(a) + at.getY(b) + at.getY(c)) / 3, (at.getZ(a) + at.getZ(b) + at.getZ(c)) / 3).applyMatrix4(mesh.matrixWorld)
      const key = `${Math.floor(p.x / CUT.cell)},${Math.floor(p.z / CUT.cell)}`
      const cell = cells.get(key)
      if (cell) cell.push(a, b, c)
      else cells.set(key, [a, b, c])
    }
    mesh.userData.cut = true
    if (cells.size < 2) continue
    for (const list of cells.values()) {
      const g = new THREE.BufferGeometry()
      for (const [name, attribute] of Object.entries(from.attributes)) g.setAttribute(name, attribute)
      g.setIndex(at.count > 65535 ? new THREE.Uint32BufferAttribute(list, 1) : new THREE.Uint16BufferAttribute(list, 1))
      // The bounds of the piece, not of every vertex it shares. A metre over, for leaves the wind moves.
      const box = new THREE.Box3()
      for (const i of list) box.expandByPoint(p.fromBufferAttribute(at, i))
      g.boundingBox = box
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere())
      g.boundingSphere.radius += 1
      const piece = new THREE.Mesh(g, mesh.material)
      piece.userData = { ...mesh.userData }
      piece.name = `${mesh.name}:cut`
      piece.renderOrder = mesh.renderOrder
      piece.receiveShadow = mesh.receiveShadow
      piece.layers.mask = mesh.layers.mask
      piece.onBeforeRender = mesh.onBeforeRender
      mesh.add(piece)
    }
    from.setDrawRange(0, 0)
  }
}

class Card {
  private readonly canvas = document.createElement("canvas")
  private readonly texture: THREE.CanvasTexture
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  constructor(width: number, w: number, h: number) {
    this.canvas.width = w
    this.canvas.height = h
    this.texture = new THREE.CanvasTexture(this.canvas)
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, (width * h) / w),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })
    )
    this.mesh.renderOrder = 90000
    this.mesh.visible = false
  }
  write(lines: string[], size: number, align: "center" | "left" = "center") {
    const g = this.canvas.getContext("2d")
    if (!g) return
    const { width: w, height: h } = this.canvas
    g.clearRect(0, 0, w, h)
    g.fillStyle = "rgba(14, 10, 6, 0.82)"
    g.beginPath()
    g.roundRect(0, 0, w, h, 18)
    g.fill()
    g.textAlign = align
    g.textBaseline = "middle"
    const row = h / (lines.length + 0.6)
    lines.forEach((line, i) => {
      g.fillStyle = i === 0 ? "#f2c97a" : "#e9dcc3"
      g.font = `${size}px Georgia, serif`
      g.fillText(line, align === "center" ? w / 2 : 26, row * (i + 0.8), w - 40)
    })
    this.texture.needsUpdate = true
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.texture.dispose()
  }
}

export async function vrSupported() {
  try {
    return (await navigator.xr?.isSessionSupported("immersive-vr")) ?? false
  } catch {
    return false
  }
}

export class StageVR {
  // The floor the player stands on. The headset moves `eye` within it, and nothing else does.
  private readonly rig = new THREE.Group()
  private readonly eye: THREE.PerspectiveCamera
  private readonly shade: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>
  private readonly plate = new Card(0.9, 512, 112)
  private readonly wrist = new Card(0.24, 512, 384)
  private readonly boardCanvas = document.createElement("canvas")
  private readonly boardTexture: THREE.CanvasTexture
  private readonly boardMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  private readonly reticle: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>
  private boardState: VRBoardState | null = null
  private boardLayout: VRBoardLayout | null = null
  private boardHover: string | null = null
  private boardHidden = false
  private boardPlaced = false
  private readonly pointers: { hand: THREE.Group; line: THREE.Line; off: () => void }[] = []
  private readonly viewpoints = new Viewpoints()
  private readonly ray = new THREE.Raycaster()
  private readonly head = new THREE.Vector3()
  private readonly look = new THREE.Quaternion()
  private readonly v = new THREE.Vector3()
  private readonly q = new THREE.Quaternion()
  private session: XRSession | null = null
  private target: THREE.WebGLRenderTarget | null = null
  private last = 0
  private view: number | null = null
  private jump = false
  private pressed = new Set<string>()
  private sincePoint = 0
  private plateLeft = 0
  private times: number[] = []
  private began = 0
  private peak = { calls: 0, triangles: 0 }
  private sinceCard = 0
  private cardFrames = 0
  private eyeSize: [number, number] = [0, 0]

  constructor(
    private readonly host: VRHost,
    private readonly o: VROptions = {}
  ) {
    this.eye = new THREE.PerspectiveCamera(90, 1, 0.1, host.camera.far)
    this.shade = new THREE.Mesh(
      new THREE.SphereGeometry(0.6, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })
    )
    this.shade.renderOrder = 100000
    this.shade.frustumCulled = false
    this.eye.add(this.shade)
    this.rig.add(this.eye)
    this.ray.far = REACH

    this.boardCanvas.width = BOARD_CANVAS.width
    this.boardCanvas.height = BOARD_CANVAS.height
    this.boardTexture = new THREE.CanvasTexture(this.boardCanvas)
    this.boardTexture.colorSpace = THREE.SRGBColorSpace
    this.boardMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(BOARD_SIZE.width, BOARD_SIZE.height),
      new THREE.MeshBasicMaterial({ map: this.boardTexture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })
    )
    this.boardMesh.rotation.order = "YXZ"
    this.boardMesh.renderOrder = 91000
    this.boardMesh.visible = false
    this.rig.add(this.boardMesh)

    this.reticle = new THREE.Mesh(
      new THREE.CircleGeometry(0.012, 16),
      new THREE.MeshBasicMaterial({ color: 0xf2c97a, depthTest: false, depthWrite: false, toneMapped: false, fog: false })
    )
    this.reticle.renderOrder = 91001
    this.reticle.visible = false
    this.boardMesh.add(this.reticle)

    if (this.o.board) this.setBoard(this.o.board)
  }

  /** Updates the floating gameplay board shown in front of the player. */
  setBoard(state: VRBoardState | null) {
    this.boardState = state
    this.boardLayout = state ? layoutVRBoard(state) : null
    if (state?.urgent && this.boardHidden) {
      this.boardHidden = false
      if (this.boardPlaced) this.placeBoard()
    }
    this.boardMesh.visible = Boolean(state && !this.boardHidden)
    if (!this.boardMesh.visible) {
      this.boardHover = null
      this.reticle.visible = false
    } else {
      this.redrawBoard()
    }
  }

  private redrawBoard() {
    if (!this.boardState || !this.boardLayout) return
    const g = this.boardCanvas.getContext("2d")
    if (!g) return
    drawVRBoard(g, this.boardState, this.boardLayout, this.boardHover)
    this.boardTexture.needsUpdate = true
  }

  private placeBoard() {
    const yaw = this.heading()
    const dist = 1.72
    this.boardMesh.position.set(this.head.x - Math.sin(yaw) * dist, Math.max(0.85, this.head.y - 0.32), this.head.z - Math.cos(yaw) * dist)
    this.boardMesh.rotation.set(-0.14, yaw, 0)
    this.boardPlaced = true
  }

  /** True while the headset is waiting on a frame, so the stage draws to it and not to the page. */
  get drawing() {
    return this.target !== null
  }

  /** Call from a click: browsers open a headset only for one. */
  async enter() {
    if (!navigator.xr) throw new Error("This browser has no WebXR. Open the page in the headset’s browser over https.")
    const { renderer, scene } = this.host
    const session = await navigator.xr.requestSession("immersive-vr", { requiredFeatures: ["local-floor"], optionalFeatures: ["layers"] })
    this.session = session
    session.addEventListener("end", this.end, { once: true })
    renderer.xr.setReferenceSpaceType("local-floor")
    renderer.xr.setFramebufferScaleFactor(this.o.scale ?? 1)
    await renderer.xr.setSession(session)
    renderer.xr.setFoveation(1)
    const rate = this.o.rate ?? 72
    if (session.supportedFrameRates?.includes(rate)) await session.updateTargetFrameRate?.(rate).catch(() => {})
    scene.add(this.rig, this.plate.mesh)
    for (const i of [0, 1]) this.pointer(i)
    this.began = this.last = performance.now()
    renderer.setAnimationLoop(this.frame)
  }

  leave() {
    void this.session?.end().catch(() => {})
  }

  private pointer(i: number) {
    const hand = this.host.renderer.xr.getController(i)
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]),
      new THREE.LineBasicMaterial({ color: 0xf2c97a, transparent: true, opacity: 0.55, toneMapped: false, fog: false })
    )
    line.scale.z = 3
    line.visible = false
    hand.add(line)
    const connected = (e: { data: XRInputSource }) => {
      if (e.data.handedness === "left") {
        this.wrist.mesh.position.set(0, 0.09, 0.02)
        this.wrist.mesh.rotation.x = -0.7
        hand.add(this.wrist.mesh)
        this.wrist.mesh.visible = true
      } else line.visible = true
    }
    const disconnected = () => {
      line.visible = false
    }
    const select = () => this.choose(hand)
    hand.addEventListener("connected", connected)
    hand.addEventListener("disconnected", disconnected)
    hand.addEventListener("selectstart", select)
    this.rig.add(hand)
    this.pointers.push({
      hand,
      line,
      off: () => {
        hand.removeEventListener("connected", connected)
        hand.removeEventListener("disconnected", disconnected)
        hand.removeEventListener("selectstart", select)
        hand.removeFromParent()
        line.removeFromParent()
        line.geometry.dispose()
        ;(line.material as THREE.Material).dispose()
      },
    })
  }

  private frame = (now: number, frame?: XRFrame) => {
    const { renderer } = this.host
    const raw = Math.max(0, (now - this.last) / 1000)
    this.last = now
    const space = renderer.xr.getReferenceSpace()
    const pose = frame && space ? frame.getViewerPose(space) : null
    if (!pose) return
    const { position: p, orientation: r } = pose.transform
    this.head.set(p.x, p.y, p.z)
    this.look.set(r.x, r.y, r.z, r.w)
    this.target = renderer.getRenderTarget()
    if (this.target) this.eyeSize = [Math.round(this.target.width / 2), this.target.height]
    // The first frames build shaders. They are not what play feels like.
    if (now - this.began > 3000 && raw > 0) this.times.push(raw)
    try {
      this.host.step(Math.min(raw, 0.05), raw)
    } finally {
      this.target = null
    }
  }

  /** Moves the player if it is time to. Runs once the director's camera has had its say, and before anything reads it. */
  update(dt: number) {
    this.buttons()
    const views = this.host.views()
    const own = this.view === null ? null : views[this.view % views.length]
    const want: Wanted = own ? { ...own.pose, shot: -1 - this.view! } : this.host.wanted()
    const at = this.viewpoints.update(dt, want, this.jump)
    this.jump = false
    if (at) this.stand(at)
    if (this.boardState && !this.boardPlaced) this.placeBoard()
    this.rig.updateMatrixWorld(true)
    const dark = this.viewpoints.dark
    this.shade.visible = dark > 0.001
    this.shade.material.opacity = dark

    this.sincePoint += dt
    if (this.sincePoint >= POINT_EVERY) {
      this.sincePoint = 0
      const right = this.pointers.find((h) => h.line.visible)
      if (right) this.updatePointer(right)
    }
    if (this.plateLeft > 0) {
      this.plateLeft -= dt
      this.plate.mesh.visible = this.plateLeft > 0
      this.plate.mesh.quaternion.setFromAxisAngle(UP, yawTo(this.where().toArray(), this.plate.mesh.position.toArray()))
    }
    this.report(dt)
  }

  private where() {
    return this.v.copy(this.head).applyQuaternion(this.rig.quaternion).add(this.rig.position)
  }

  // The player's own head is put where the shot is, and turned to it, wherever in their room they are. The horizon stays
  // level: up and down is theirs to look.
  private stand(pose: Pose) {
    const [x, y, z] = standFor(pose)
    const height = Math.max(y, this.host.floor(x, z) + LOWEST)
    this.turnTo(yawTo([x, y, z], pose.target) - this.heading(), new THREE.Vector3(x, height, z))
    if (this.boardState) this.placeBoard()
  }

  private heading() {
    const f = this.v.set(0, 0, -1).applyQuaternion(this.look)
    return Math.atan2(-f.x, -f.z)
  }

  private turnTo(yaw: number, head: THREE.Vector3) {
    this.rig.rotation.set(0, yaw, 0)
    this.rig.position.copy(head).sub(this.v.copy(this.head).applyQuaternion(this.rig.quaternion))
  }

  private buttons() {
    const now = new Set<string>()
    for (const source of this.session?.inputSources ?? []) {
      const pad = source.gamepad
      if (!pad) continue
      const x = pad.axes[2] ?? 0
      const y = pad.axes[3] ?? 0
      if (Math.abs(x) > 0.7 && Math.abs(x) > Math.abs(y)) now.add(x > 0 ? "right" : "left")
      if (Math.abs(y) > 0.7 && Math.abs(y) > Math.abs(x)) now.add(y < 0 ? "next" : "prev")
      if (pad.buttons[1]?.pressed) now.add("grip")
      if (pad.buttons[4]?.pressed) now.add("action")
      if (pad.buttons[5]?.pressed) now.add("director")
    }
    const hit = (k: string) => now.has(k) && !this.pressed.has(k)
    if (hit("left") || hit("right")) this.turnTo(this.rig.rotation.y + (hit("left") ? TURN : -TURN), this.where().clone())
    const count = this.host.views().length
    if (count && (hit("next") || hit("prev"))) {
      this.view = this.view === null ? (hit("next") ? 0 : count - 1) : (this.view + (hit("next") ? 1 : count - 1)) % count
      this.jump = true
    }
    if (hit("director")) {
      this.view = null
      this.jump = true
    }
    if (hit("grip") && this.boardState) {
      this.boardHidden = !this.boardHidden
      this.boardMesh.visible = !this.boardHidden
      if (!this.boardHidden) {
        this.placeBoard()
        this.redrawBoard()
      } else {
        this.boardHover = null
        this.reticle.visible = false
      }
    }
    if (hit("action")) {
      if (this.boardState?.primaryId && this.o.onBoardAction) {
        this.o.onBoardAction(this.boardState.primaryId)
      } else {
        this.view = null
        this.o.onAction?.()
      }
    }
    this.pressed = now
  }

  private setRay(hand: THREE.Object3D) {
    hand.updateWorldMatrix(true, false)
    this.ray.ray.origin.setFromMatrixPosition(hand.matrixWorld)
    this.ray.ray.direction.set(0, 0, -1).applyQuaternion(hand.getWorldQuaternion(this.q))
  }

  private aimBoard(hand: THREE.Object3D): { id: string | null; hit: THREE.Intersection } | null {
    if (!this.boardMesh.visible || !this.boardLayout) return null
    this.setRay(hand)
    const [hit] = this.ray.intersectObject(this.boardMesh, false)
    if (!hit || !hit.uv) return null
    return { id: hitTestVRBoard(this.boardLayout, hit.uv.x, hit.uv.y), hit }
  }

  private updatePointer(pointer: { hand: THREE.Group; line: THREE.Line }) {
    const board = this.aimBoard(pointer.hand)
    if (board) {
      pointer.line.scale.z = board.hit.distance
      const local = this.boardMesh.worldToLocal(this.v.copy(board.hit.point))
      this.reticle.position.set(local.x, local.y, 0.004)
      this.reticle.visible = true
      if (board.id !== this.boardHover) {
        this.boardHover = board.id
        this.redrawBoard()
      }
      this.host.hover(null)
      return
    }
    pointer.line.scale.z = 3
    this.reticle.visible = false
    if (this.boardHover !== null) {
      this.boardHover = null
      this.redrawBoard()
    }
    this.host.hover(this.aim(pointer.hand))
  }

  private aim(hand: THREE.Object3D) {
    this.setRay(hand)
    return this.host.pick(this.ray)
  }

  private choose(hand: THREE.Object3D) {
    const board = this.aimBoard(hand)
    if (board) {
      if (board.id) this.o.onBoardAction?.(board.id)
      return
    }
    const target = this.aim(hand)
    if (!target) return
    const label = this.host.label(target)
    if (label) {
      this.plate.write([label.text], 54)
      this.plate.mesh.position.copy(label.at)
      this.plate.mesh.visible = true
      this.plateLeft = 3
    }
    this.o.onPick?.(target)
  }

  // On the left wrist, once a second.
  private report(dt: number) {
    const c = this.host.counts()
    this.peak.calls = Math.max(this.peak.calls, c.calls)
    this.peak.triangles = Math.max(this.peak.triangles, c.triangles)
    this.sinceCard += dt
    this.cardFrames++
    if (this.sinceCard < 1) return
    const fps = this.times.length ? this.cardFrames / this.times.slice(-this.cardFrames).reduce((a, b) => a + b, 0) : 0
    this.sinceCard = this.cardFrames = 0
    const views = this.host.views()
    const at = this.view === null ? "Director" : (views[this.view % views.length]?.label ?? "")
    this.wrist.write(
      [
        `${Math.round(fps)} fps`,
        `${c.calls} draws, ${(c.triangles / 1e6).toFixed(2)}M triangles`,
        `View: ${at}`,
        "Stick: turn, change view",
        this.boardState ? "Grip: show or hide panel" : "A or X: next moment",
        "B or Y: the director",
      ],
      36,
      "left"
    )
  }

  /** Lends the stage's camera to the player's head, so what is culled, lit and heard is what they see. */
  borrow() {
    const c = this.host.camera
    const was = { p: c.position.clone(), q: c.quaternion.clone(), fov: c.fov, aspect: c.aspect, zoom: c.zoom, view: c.view }
    c.position.copy(this.where())
    c.quaternion.copy(this.rig.quaternion).multiply(this.look)
    // Wider than either eye, for both of them and for a head that turns before the next frame.
    c.fov = 115
    c.aspect = 1.1
    c.zoom = 1
    c.view = null
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    return () => {
      c.position.copy(was.p)
      c.quaternion.copy(was.q)
      c.fov = was.fov
      c.aspect = was.aspect
      c.zoom = was.zoom
      c.view = was.view
      c.updateProjectionMatrix()
      c.updateMatrixWorld()
    }
  }

  /** The scene, to the headset. `xr.enabled` is on for this alone, so the stage's own depth reads keep their cameras. */
  draw() {
    const { renderer, scene, effects } = this.host
    finishShaders(effects)
    renderer.setRenderTarget(this.target)
    renderer.xr.enabled = true
    try {
      renderer.render(scene, this.eye)
    } finally {
      renderer.xr.enabled = false
    }
  }

  private end = () => {
    const { renderer } = this.host
    renderer.setAnimationLoop(null)
    this.session = null
    this.target = null
    this.host.hover(null)
    for (const p of this.pointers) p.off()
    this.pointers.length = 0
    this.plate.dispose()
    this.wrist.dispose()
    this.boardMesh.removeFromParent()
    this.boardMesh.geometry.dispose()
    this.boardMesh.material.dispose()
    this.boardTexture.dispose()
    this.reticle.removeFromParent()
    this.reticle.geometry.dispose()
    this.reticle.material.dispose()
    this.rig.removeFromParent()
    this.shade.geometry.dispose()
    this.shade.material.dispose()
    const seconds = this.times.reduce((a, b) => a + b, 0)
    const slow = [...this.times].sort((a, b) => b - a)[Math.floor(this.times.length / 100)] ?? 0
    this.host.ended()
    this.o.onEnd?.({
      seconds: Math.round(seconds),
      frames: this.times.length,
      fps: seconds ? Math.round(this.times.length / seconds) : 0,
      low: slow ? Math.round(1 / slow) : 0,
      ...this.peak,
      cuts: this.viewpoints.cuts,
      eye: this.eyeSize,
    })
  }
}
