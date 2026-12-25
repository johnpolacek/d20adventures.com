import * as THREE from "three"
import type { CastMember } from "./figures/standees"
import type { PickedTarget } from "./stage"
import { type Pose, standFor, Viewpoints, type Wanted, yawTo } from "./viewpoints"
import { BOARD_CANVAS, BOARD_GRAB, BOARD_SIZE, boardMoves, drawVRBoard, hitTestVRBoard, layoutVRBoard, PLAIN_LOOK, type VRBoardLayout, type VRBoardLook, type VRBoardState } from "./vr-board"
import { VRDice } from "./vr-die"
import { outsideTable, Tabletop } from "./vr-tabletop"
import { WyvernsRest } from "./vr-tavern"

// The stage in a headset (WebXR), a prototype. The player stands where the director's camera would, and is moved only in
// the dark (viewpoints.ts). The scene is drawn straight to the headset: the passes after it (paint, AO, bloom, focus)
// are made for one flat picture, and a headset's chip has no room for them.
//
//   trigger          choose what the pointer is on, or move the panel by its bar or any empty part of it
//   grip             hide or show the panel, or held on the panel, move it. The stick then brings it nearer and sizes it
//   stick left/right turn a step
//   stick up/down    the next or last of the scene's views
//   B or Y           back to the director
//   tabletop         left stick pans, right rotates/zooms, B or Y recenters
//   A or X           `onAction`, for the host

export interface VRHost {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  // The director's camera. For the length of a frame it stands in for the player's head (see `borrow`).
  camera: THREE.PerspectiveCamera
  cast?: () => readonly CastMember[]
  waterLevel?: number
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

export type VRCameraMode = "fixed" | "director" | "tabletop"
export type VRStanding = number | "story" | null

export interface VROptions {
  // Pixels drawn, as a share of what the headset asks for on each side.
  scale?: number
  // Frames a second to ask the headset for.
  rate?: number
  // "director" follows the story's shots with comfort fades, as the flat screen does. A view the player picks, or a walk
  // of their own, holds until the next shot. "fixed" keeps them planted after the opening shot. "tabletop" keeps a
  // miniature map fixed in the room.
  cameraMode?: VRCameraMode
  // Optional interactive floating board for live gameplay (narration, choices, rolls).
  board?: VRBoardState | null
  // The game's own fonts and textures for that board.
  boardLook?: VRBoardLook
  onPick?: (target: PickedTarget) => void
  onAction?: () => void
  onBoardAction?: (id: string) => void
  onCameraModeChange?: (mode: VRCameraMode) => void
  // Which view the player stands in: one of the scene's by its place in the list, the story's, or a spot they walked to.
  onViewChange?: (view: VRStanding) => void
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
const WALK_SPEED = 2.8
const WALK_DEADZONE = 0.18
const AUTO_HIDE_IDLE = 4.2
const WRIST_GLANCE_SEC = 0.38
// Where the panel hangs from the way the scene faces: to the left of it and low, as the story sits on the flat screen,
// so the scene is open ahead. Moved by the player, it stays where they put it from scene to scene.
const panel = { yaw: 0.44, dist: 1.25, drop: 0.36, size: 1 }
// A head turned further than this from the way the scene faced has chosen a new way to face.
const FACING = 1.05
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const POINT_EVERY = 0.08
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
  private readonly dice = new VRDice()
  private sinceDrawn = 0
  private boardState: VRBoardState | null = null
  private boardLayout: VRBoardLayout | null = null
  // Pictures the board draws with, by address: null until one comes, and for good where it cannot.
  private readonly boardPictures = new Map<string, HTMLImageElement | null>()
  private boardHover: string | null = null
  private boardHidden = false
  private boardAlpha = 0
  private boardBaseY = 1.2
  private boardIdle = 0
  private boardPlaced = false
  private boardUrgentKey = ""
  // Dropped away by itself, so it comes back by itself once there is something to read.
  private boardDropped = false
  // Moved by the player at the table, where it otherwise has a place of its own.
  private boardMoved = false
  // The panel in a hand: how far along the ray, and where on the panel it was taken.
  private drag: { hand: THREE.Group; dist: number; x: number; y: number; grip: boolean; began: number; from: THREE.Vector3 } | null = null
  // The way the scene faces in the player's room.
  private facing: number | null = null
  // The life-sized view to go back to from the table.
  private life: VRCameraMode = "director"
  // The shot on when the player took a view or a walk of their own.
  private ownShot = 0
  private cameraMode: VRCameraMode
  private table: Tabletop | null = null
  private tavern: WyvernsRest | null = null
  private seeded = false
  private freeWalked = false
  private directorSnap = false
  private leftHand: THREE.Group | null = null
  private wristGlanceTime = 0
  private readonly pointers: { hand: THREE.Group; line: THREE.Line; side: XRHandedness; off: () => void }[] = []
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
  private standing: VRStanding = "story"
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
    this.cameraMode = o.cameraMode ?? "director"
    if (this.cameraMode !== "tabletop") this.life = this.cameraMode
    this.eye = new THREE.PerspectiveCamera(90, 1, 0.1, host.camera.far)
    this.shade = new THREE.Mesh(
      new THREE.SphereGeometry(0.6, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })
    )
    this.shade.renderOrder = 100000
    this.shade.frustumCulled = false
    this.eye.add(this.shade)
    this.rig.add(this.eye)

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
    this.reticle.renderOrder = 91002
    this.reticle.visible = false
    this.boardMesh.add(this.dice.root, this.reticle)

    // Clip only the model, never the player's UI or the comfort fade.
    for (const mesh of [this.plate.mesh, this.wrist.mesh, this.shade, this.boardMesh, this.reticle]) mesh.material.onBeforeCompile = outsideTable
    if (this.o.board) this.setBoard(this.o.board)
    void this.loadBoardFonts()
  }

  /** Updates the floating gameplay board shown in front of the player. */
  setBoard(state: VRBoardState | null) {
    this.boardState = state
    this.tavern?.sheet.write(state?.sheet)
    this.layBoard()
    const urgentKey = state?.urgent ? `${state.title}|${state.eyebrow ?? ""}|${state.badge ?? ""}` : ""
    if (state?.urgent && urgentKey !== this.boardUrgentKey) {
      this.boardUrgentKey = urgentKey
      const wasHidden = this.boardHidden
      this.wakeBoard(true)
      if (wasHidden) this.pulse("any", 0.3, 35)
    } else if (state && !state.idle && this.boardHidden && this.boardDropped) this.wakeBoard(false)
    if (!state || this.boardHidden) {
      this.boardHover = null
      this.reticle.visible = false
    } else {
      this.redrawBoard()
    }
  }

  /** Changes of scale, like cuts, happen in the dark. */
  setCameraMode(mode: VRCameraMode) {
    if (this.cameraMode === mode) return
    this.cameraMode = mode
    if (mode !== "tabletop") this.life = mode
    if (mode !== "fixed" || this.table) {
      this.freeWalked = false
      this.view = null
      this.jump = true
    }
    this.o.onCameraModeChange?.(mode)
  }

  /** Jumps to a specific named viewpoint by index. */
  jumpToView(index: number) {
    if (this.cameraMode === "tabletop") this.setCameraMode(this.life)
    const views = this.host.views()
    if (!views.length) return
    this.ownShot = this.host.wanted().shot
    this.view = ((index % views.length) + views.length) % views.length
    this.freeWalked = false
    this.jump = true
  }

  /** Jumps once to the director's current shot (even in fixed camera mode). */
  snapToDirector() {
    if (this.cameraMode === "tabletop") this.setCameraMode(this.life)
    this.view = null
    this.freeWalked = false
    this.directorSnap = true
    this.jump = true
  }

  private pulse(hand: "left" | "right" | "any", intensity: number, durationMs: number) {
    for (const source of this.session?.inputSources ?? []) {
      if (hand !== "any" && source.handedness !== hand) continue
      const pad = source.gamepad as (Gamepad & { hapticActuators?: { pulse?: (v: number, d: number) => Promise<boolean> }[] }) | undefined
      void pad?.hapticActuators?.[0]?.pulse?.(intensity, durationMs)?.catch(() => {})
    }
  }

  private wakeBoard(recenter: boolean) {
    if (!this.boardState) return
    const wasHidden = this.boardHidden
    this.boardHidden = this.boardDropped = false
    this.boardIdle = 0
    this.wristGlanceTime = 0
    if ((wasHidden || recenter) && this.boardPlaced) this.placeBoard()
    this.redrawBoard()
    if (wasHidden) this.pulse("right", 0.32, 24)
  }

  private hideBoard(dropped = false) {
    if (this.boardHidden) return
    this.boardHidden = true
    this.boardDropped = dropped
    this.drag = null
    this.boardHover = null
    this.reticle.visible = false
    this.pulse("right", 0.22, 18)
  }

  private redrawBoard() {
    if (!this.boardState || !this.boardLayout) return
    const g = this.boardCanvas.getContext("2d")
    if (!g) return
    drawVRBoard(g, this.boardState, this.boardLayout, this.boardHover, this.o.boardLook, (url) => this.boardPicture(url), performance.now())
    this.boardTexture.needsUpdate = true
  }

  // Lays the board out by its real letter widths, so the lines break where the drawing ends them.
  private layBoard() {
    const g = this.boardCanvas.getContext("2d")
    const look = this.o.boardLook ?? PLAIN_LOOK
    this.boardLayout =
      this.boardState &&
      layoutVRBoard(
        this.boardState,
        g
          ? (text, face, size) => {
              g.font = `${face === "sans" ? 500 : 400} ${size}px ${look[face]}`
              return g.measureText(text).width
            }
          : undefined
      )
  }

  // A canvas does not ask for a web font as a page does, so the board asks, and is drawn again when they are here.
  private async loadBoardFonts() {
    const look = this.o.boardLook
    if (!look) return
    await Promise.allSettled([`30px ${look.display}`, `30px ${look.serif}`, `20px ${look.sans}`, `500 24px ${look.sans}`].map((font) => document.fonts.load(font)))
    this.layBoard()
    this.redrawBoard()
  }

  private boardPicture(url: string | undefined) {
    if (!url) return null
    const known = this.boardPictures.get(url)
    if (known !== undefined) return known
    this.boardPictures.set(url, null)
    const image = new Image()
    // The headset may only be shown a picture its host lets the page read. The page may hold a copy asked for without
    // that leave, so this asks under a name of its own.
    const far = new URL(url, location.href).origin !== location.origin
    if (far) image.crossOrigin = "anonymous"
    image.onload = () => {
      this.boardPictures.set(url, image)
      this.redrawBoard()
    }
    image.src = far ? `${url}${url.includes("?") ? "&" : "?"}vr` : url
    return null
  }

  private placeBoard() {
    if (this.drag) return
    this.boardMesh.scale.setScalar(panel.size)
    if (this.table) {
      if (this.boardMoved && this.boardPlaced) return
      // To the right of the map, facing the player. Anchor it to the table even when a wrist glance wakes it.
      this.boardBaseY = this.table.boardPosition.y
      this.boardMesh.position.copy(this.table.boardPosition)
      this.boardMesh.rotation.set(0, this.table.boardYaw, 0)
      this.boardPlaced = true
      return
    }
    this.facing = this.front()
    const yaw = this.facing + panel.yaw
    this.boardBaseY = Math.max(0.5, this.head.y - panel.drop)
    this.boardMesh.position.set(this.head.x - Math.sin(yaw) * panel.dist, this.boardBaseY, this.head.z - Math.cos(yaw) * panel.dist)
    this.turnBoard()
    this.boardPlaced = true
  }

  // Square on to the player's eyes, wherever it hangs.
  private turnBoard() {
    const to = this.v.copy(this.boardMesh.position).sub(this.head)
    this.boardMesh.rotation.set(Math.atan2(to.y, Math.hypot(to.x, to.z)), Math.atan2(-to.x, -to.z), 0)
  }

  // The way the scene faces. A glance aside, as at the panel, does not change it, or every cut would turn the player
  // round a little further.
  private front() {
    const heading = this.heading()
    return this.facing !== null && Math.abs(wrap(heading - this.facing)) < FACING ? this.facing : heading
  }

  private takeBoard(hand: THREE.Group, hit: THREE.Intersection, grip: boolean) {
    const at = this.boardMesh.worldToLocal(hit.point.clone())
    this.drag = { hand, dist: hit.distance / this.rig.scale.x, x: at.x, y: at.y, grip, began: performance.now(), from: this.boardMesh.position.clone() }
    this.boardHover = BOARD_GRAB
    this.redrawBoard()
    this.pulse("any", 0.3, 20)
  }

  private dragBoard(dt: number) {
    const d = this.drag
    if (!d) return
    const side = this.pointers.find((p) => p.hand === d.hand)?.side
    const axes = [...(this.session?.inputSources ?? [])].find((s) => s.handedness === side)?.gamepad?.axes
    const x = axes?.[2] ?? 0
    const y = axes?.[3] ?? 0
    if (Math.abs(y) > WALK_DEADZONE) d.dist = THREE.MathUtils.clamp(d.dist * Math.exp(-y * dt * 1.4), 0.45, 3)
    if (Math.abs(x) > WALK_DEADZONE) panel.size = THREE.MathUtils.clamp(panel.size * Math.exp(x * dt * 1.2), 0.6, 2)
    this.boardMesh.scale.setScalar(panel.size)
    // The part of the panel that was taken stays under the pointer.
    const p = this.boardMesh.position
    p.set(0, 0, -d.dist).applyMatrix4(d.hand.matrix)
    this.turnBoard()
    p.sub(this.v.set(d.x, d.y, 0).multiplyScalar(panel.size).applyQuaternion(this.boardMesh.quaternion))
    p.y = THREE.MathUtils.clamp(p.y, 0.3, 2.6)
    this.turnBoard()
    this.boardBaseY = p.y
    this.boardIdle = 0
  }

  private dropBoard(hand: THREE.Object3D, grip: boolean) {
    const d = this.drag
    if (!d || d.hand !== hand || d.grip !== grip) return
    this.drag = null
    this.boardHover = null
    this.redrawBoard()
    const p = this.boardMesh.position
    // A quick squeeze that moved nothing hides the panel, as one off it does.
    if (grip && performance.now() - d.began < 250 && p.distanceTo(d.from) < 0.06) {
      p.copy(d.from)
      this.boardBaseY = p.y
      return this.hideBoard()
    }
    if (this.table) {
      this.boardMoved = true
      return
    }
    const to = p.clone().sub(this.head)
    panel.yaw = wrap(Math.atan2(-to.x, -to.z) - this.front())
    panel.dist = Math.max(0.3, Math.hypot(to.x, to.z))
    panel.drop = -to.y
  }

  get tableCenter() {
    return this.table?.center
  }

  /** True while the headset is waiting on a frame, so the stage draws to it and not to the page. */
  get drawing() {
    return this.target !== null
  }

  /** Call from a click, or pass an already-live XRSession during a seamless scene transition. */
  async enter(existingSession?: XRSession) {
    if (!existingSession && !navigator.xr) throw new Error("This browser has no WebXR. Open the page in the headset’s browser over https.")
    const { renderer, scene } = this.host
    const session = existingSession ?? (await navigator.xr!.requestSession("immersive-vr", { requiredFeatures: ["local-floor"], optionalFeatures: ["layers"] }))
    this.session = session
    session.addEventListener("end", this.end, { once: true })
    // Register before the XR manager receives its first inputsourceschange. A resumed session
    // already has controllers and will not send another connection event for them.
    for (const i of [0, 1]) this.pointer(i, existingSession?.inputSources[i])
    if (!existingSession) {
      renderer.xr.setReferenceSpaceType("local-floor")
      renderer.xr.setFramebufferScaleFactor(this.o.scale ?? 1)
      await renderer.xr.setSession(session)
      renderer.xr.setFoveation(1)
      const rate = this.o.rate ?? 72
      if (session.supportedFrameRates?.includes(rate)) await session.updateTargetFrameRate?.(rate).catch(() => {})
    }
    scene.add(this.rig, this.plate.mesh)
    this.began = this.last = performance.now()
    renderer.setAnimationLoop(this.frame)
  }

  /** Detaches from the scene while keeping the XRSession alive for a seamless VR Loading Sanctuary handoff. */
  detach(): XRSession | null {
    const session = this.session
    if (!session) return null
    session.removeEventListener("end", this.end)
    this.host.renderer.setAnimationLoop(null)
    this.session = null
    this.target = null
    this.leftHand = null
    this.host.hover(null)
    this.cleanupMeshes()
    return session
  }

  leave() {
    void this.session?.end().catch(() => {})
  }

  private pointer(i: number, existing?: XRInputSource) {
    const hand = this.host.renderer.xr.getController(i)
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]),
      new THREE.LineBasicMaterial({ color: 0xf2c97a, transparent: true, opacity: 0.55, toneMapped: false, fog: false })
    )
    line.material.onBeforeCompile = outsideTable
    line.scale.z = 3
    line.visible = false
    hand.add(line)
    const connected = (e: { data: XRInputSource }) => {
      const own = this.pointers.find((p) => p.hand === hand)
      if (own) own.side = e.data.handedness
      if (e.data.handedness === "left") {
        this.leftHand = hand
        this.wrist.mesh.position.set(0, 0.09, 0.02)
        this.wrist.mesh.rotation.x = -0.7
        hand.add(this.wrist.mesh)
        this.wrist.mesh.visible = true
      } else line.visible = true
    }
    const disconnected = () => {
      if (this.leftHand === hand) this.leftHand = null
      if (this.drag?.hand === hand) this.drag = null
      line.visible = false
    }
    const select = () => this.choose(hand)
    const selectEnd = () => this.dropBoard(hand, false)
    const squeeze = () => {
      if (!this.boardState || this.drag) return
      const board = this.aimBoard(hand)
      if (board) this.takeBoard(hand, board.hit, true)
      else if (this.boardHidden) this.wakeBoard(true)
      else this.hideBoard()
    }
    const squeezeEnd = () => this.dropBoard(hand, true)
    hand.addEventListener("selectend", selectEnd)
    hand.addEventListener("squeezestart", squeeze)
    hand.addEventListener("squeezeend", squeezeEnd)
    hand.addEventListener("connected", connected)
    hand.addEventListener("disconnected", disconnected)
    hand.addEventListener("selectstart", select)
    this.rig.add(hand)
    this.pointers.push({
      hand,
      line,
      side: "none",
      off: () => {
        hand.removeEventListener("selectend", selectEnd)
        hand.removeEventListener("squeezestart", squeeze)
        hand.removeEventListener("squeezeend", squeezeEnd)
        hand.removeEventListener("connected", connected)
        hand.removeEventListener("disconnected", disconnected)
        hand.removeEventListener("selectstart", select)
        hand.removeFromParent()
        line.removeFromParent()
        line.geometry.dispose()
        ;(line.material as THREE.Material).dispose()
      },
    })
    if (existing) connected({ data: existing })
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
    this.buttons(dt)
    this.dragBoard(dt)
    // As on the flat screen, a view of the player's own gives way to the story's next shot.
    if (this.cameraMode === "director" && (this.view !== null || this.freeWalked) && this.host.wanted().shot !== this.ownShot) {
      this.view = null
      this.freeWalked = false
    }
    const standing = this.view ?? (this.cameraMode === "director" && !this.freeWalked ? "story" : null)
    if (standing !== this.standing) {
      this.standing = standing
      this.o.onViewChange?.(standing)
    }
    const views = this.view === null ? null : this.host.views()
    const own = views && views[this.view! % views.length]
    const switching = (this.cameraMode === "tabletop") !== !!this.table
    const followDirector = !this.seeded || this.directorSnap || (this.cameraMode === "director" && !this.freeWalked)
    if (switching || own || followDirector || (this.table && this.jump)) {
      const want: Wanted = own ? { ...own.pose, shot: -1 - this.view! } : this.host.wanted()
      const at = this.viewpoints.update(dt, want, this.jump || switching)
      if (at) {
        this.jump = false
        this.stand(at)
        this.seeded = true
        this.directorSnap = false
      }
    } else {
      // Still let any in-progress fade finish cleanly back to clear.
      this.jump = false
      const at = this.viewpoints.update(dt, null, false)
      if (at) this.stand(at)
    }
    if (this.table && this.host.cast) {
      this.table.follow(this.host.cast(), dt)
      this.table.placePieces(this.host.cast())
    }
    this.table?.apply(this.rig)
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
    // Words stay up while there are any to read, as they do on the flat screen.
    if (this.boardState?.idle && !this.boardHidden) {
      this.boardIdle += dt
      if (this.boardIdle >= AUTO_HIDE_IDLE && this.boardHover === null) this.hideBoard(true)
    } else this.boardIdle = 0

    // Left-wrist glance ("smartwatch" check): raising and looking at your left wrist wakes a hidden board.
    if (this.boardState && this.boardHidden && this.leftHand) {
      const toWrist = this.v.copy(this.leftHand.position).sub(this.head)
      const dist = toWrist.length()
      if (dist > 0.12 && dist < 0.68 && this.leftHand.position.y > this.head.y - 0.36) {
        toWrist.divideScalar(dist)
        const gaze = new THREE.Vector3(0, 0, -1).applyQuaternion(this.look)
        if (gaze.dot(toWrist) > 0.78) {
          this.wristGlanceTime += dt
          if (this.wristGlanceTime >= WRIST_GLANCE_SEC) this.wakeBoard(true)
        } else {
          this.wristGlanceTime = 0
        }
      } else {
        this.wristGlanceTime = 0
      }
    } else {
      this.wristGlanceTime = 0
    }

    // Smooth fade + gentle downward drop when hiding, smooth rise when waking.
    const targetAlpha = this.boardState && !this.boardHidden ? 1 : 0
    this.boardAlpha += (targetAlpha - this.boardAlpha) * Math.min(1, dt * 11)
    if (Math.abs(targetAlpha - this.boardAlpha) < 0.005) this.boardAlpha = targetAlpha
    this.boardMesh.visible = this.boardAlpha > 0.01
    this.boardMesh.material.opacity = this.boardAlpha
    const now = performance.now()
    const roll = this.boardState?.roll
    this.dice.update(roll, this.boardLayout?.roll?.dice, this.boardAlpha, Boolean(roll?.action) && this.boardHover === roll?.action, now)
    this.sinceDrawn += dt
    if (this.boardMesh.visible && this.boardState && this.sinceDrawn > 1 / 30 && boardMoves(this.boardState, now)) {
      this.sinceDrawn = 0
      this.redrawBoard()
    }
    if (this.boardPlaced) {
      this.boardMesh.position.y = this.boardBaseY - (1 - this.boardAlpha) * 0.22
    }
    if (this.plateLeft > 0) {
      this.plateLeft -= dt
      this.plate.mesh.visible = this.plateLeft > 0
      if (this.table) {
        this.plate.mesh.visible &&= this.table.overMap(this.plate.mesh.position)
        this.plate.mesh.scale.setScalar(this.table.scale * 0.36)
        this.plate.mesh.lookAt(this.where())
      } else this.plate.mesh.quaternion.setFromAxisAngle(UP, yawTo(this.where().toArray(), this.plate.mesh.position.toArray()))
    }
    this.report(dt)
  }

  private where() {
    return this.v.copy(this.head).multiply(this.rig.scale).applyQuaternion(this.rig.quaternion).add(this.rig.position)
  }

  // The player's own head is put where the shot is, and turned to it, wherever in their room they are. The horizon stays
  // level: up and down is theirs to look.
  private stand(pose: Pose) {
    if (this.table || this.cameraMode === "tabletop") {
      this.table?.dispose()
      this.table = null
      this.rig.scale.setScalar(1)
      this.eye.near = 0.1
      this.plateLeft = 0
      this.plate.mesh.visible = false
      this.plate.mesh.scale.setScalar(1)
      this.boardPlaced = this.boardMoved = false
      this.host.hover(null)
      if (this.cameraMode === "tabletop") {
        this.table = new Tabletop(this.host.cast?.() ?? [], pose, this.host.floor, this.head, this.heading(), this.host.waterLevel)
        // Recenter the room and map together without rebuilding all of the furniture.
        this.tavern ??= new WyvernsRest(this.table.anchor.y)
        this.tavern.sheet.write(this.boardState?.sheet)
        this.table.base.add(this.tavern.root)
        this.rig.add(this.table.base)
        this.host.scene.add(this.table.pieces)
        this.table.prepare(this.host.scene)
        this.eye.near = 0.035
        return
      }
      this.tavern?.dispose()
      this.tavern = null
    }
    const [x, y, z] = standFor(pose)
    const height = Math.max(y, this.host.floor(x, z) + LOWEST)
    this.facing = this.front()
    this.turnTo(yawTo([x, y, z], pose.target) - this.facing, new THREE.Vector3(x, height, z))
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

  private buttons(dt: number) {
    const now = new Set<string>()
    let moveX = 0
    let moveY = 0
    let turn = 0
    let zoom = 0
    for (const source of this.session?.inputSources ?? []) {
      const pad = source.gamepad
      if (!pad) continue
      const x = pad.axes[2] ?? 0
      const y = pad.axes[3] ?? 0
      // The stick of the hand that holds the panel moves the panel (see `dragBoard`).
      if (this.drag && this.pointers.find((p) => p.hand === this.drag?.hand)?.side === source.handedness) continue
      if (source.handedness === "left") {
        if (Math.abs(x) > WALK_DEADZONE) moveX = x
        if (Math.abs(y) > WALK_DEADZONE) moveY = y
      } else if (this.table || this.cameraMode === "tabletop") {
        if (Math.abs(x) > WALK_DEADZONE) turn = x
        if (Math.abs(y) > WALK_DEADZONE) zoom = y
      } else {
        if (Math.abs(x) > 0.7 && Math.abs(x) > Math.abs(y)) now.add(x > 0 ? "right" : "left")
        if (Math.abs(y) > 0.7 && Math.abs(y) > Math.abs(x)) now.add(y < 0 ? "next" : "prev")
      }
      if (pad.buttons[4]?.pressed) now.add("action")
      if (pad.buttons[5]?.pressed) now.add("director")
    }
    if (this.table) this.table.move(moveX, moveY, turn, zoom, dt)
    else if (this.cameraMode !== "tabletop" && (moveX !== 0 || moveY !== 0)) this.walk(moveX, moveY, dt)
    const hit = (k: string) => now.has(k) && !this.pressed.has(k)
    if (hit("left") || hit("right")) this.turnTo(this.rig.rotation.y + (hit("left") ? TURN : -TURN), this.where().clone())
    const count = hit("next") || hit("prev") ? this.host.views().length : 0
    if (count) {
      this.ownShot = this.host.wanted().shot
      this.view = this.view === null ? (hit("next") ? 0 : count - 1) : (this.view + (hit("next") ? 1 : count - 1)) % count
      this.freeWalked = false
      this.jump = true
    }
    if (hit("director")) {
      if (this.cameraMode === "tabletop") this.jump = true
      else this.snapToDirector()
    }
    if (hit("action")) {
      if (this.boardState && this.boardHidden) {
        this.wakeBoard(true)
      } else if (this.boardState?.primaryId && this.o.onBoardAction) {
        this.boardIdle = 0
        this.o.onBoardAction(this.boardState.primaryId)
      } else {
        this.view = null
        this.o.onAction?.()
      }
    }
    this.pressed = now
  }

  // Smooth ground-plane movement along the player's current look direction, following the set's floor elevation.
  private walk(sx: number, sy: number, dt: number) {
    const yaw = this.rig.rotation.y + this.heading()
    const fwdX = -Math.sin(yaw)
    const fwdZ = -Math.cos(yaw)
    const rightX = Math.cos(yaw)
    const rightZ = -Math.sin(yaw)
    const step = WALK_SPEED * dt
    const dx = (rightX * sx + fwdX * -sy) * step
    const dz = (rightZ * sx + fwdZ * -sy) * step
    this.rig.position.x += dx
    this.rig.position.z += dz
    const worldHead = this.where()
    const groundY = this.host.floor(worldHead.x, worldHead.z)
    const minRigY = groundY + LOWEST - this.head.y
    if (Number.isFinite(groundY)) {
      // Gently follow floor elevation so slopes/stairs feel grounded without sudden pops.
      const targetRigY = Math.max(groundY, minRigY)
      this.rig.position.y += (targetRigY - this.rig.position.y) * Math.min(1, dt * 8)
    }
    this.freeWalked = true
    this.ownShot = this.host.wanted().shot
    this.view = null
  }

  private setRay(hand: THREE.Object3D) {
    this.ray.near = 0
    this.ray.far = REACH * this.rig.scale.x
    hand.updateWorldMatrix(true, false)
    this.ray.ray.origin.setFromMatrixPosition(hand.matrixWorld)
    this.ray.ray.direction.set(0, 0, -1).applyQuaternion(hand.getWorldQuaternion(this.q))
  }

  private aimBoard(hand: THREE.Object3D): { id: string | null; hit: THREE.Intersection } | null {
    if (!this.boardMesh.visible || this.boardAlpha < 0.5 || !this.boardLayout) return null
    this.setRay(hand)
    const [hit] = this.ray.intersectObject(this.boardMesh, false)
    if (!hit || !hit.uv) return null
    return { id: hitTestVRBoard(this.boardLayout, hit.uv.x, hit.uv.y), hit }
  }

  private updatePointer(pointer: { hand: THREE.Group; line: THREE.Line }) {
    if (this.drag) {
      pointer.line.scale.z = this.drag.hand === pointer.hand ? this.drag.dist : 3
      this.reticle.visible = false
      return
    }
    const board = this.aimBoard(pointer.hand)
    if (board) {
      this.boardIdle = 0
      pointer.line.scale.z = board.hit.distance / this.rig.scale.x
      const local = this.boardMesh.worldToLocal(this.v.copy(board.hit.point))
      this.reticle.position.set(local.x, local.y, 0.004)
      this.reticle.visible = true
      if (board.id !== this.boardHover) {
        if (board.id) this.pulse("right", 0.16, 14)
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
    if (this.table && !this.table.limit(this.ray)) return null
    return this.host.pick(this.ray)
  }

  private choose(hand: THREE.Group) {
    if (this.drag) return
    const board = this.aimBoard(hand)
    if (board) {
      this.boardIdle = 0
      if (board.id && board.id !== BOARD_GRAB) {
        this.pulse("right", 0.42, 26)
        this.o.onBoardAction?.(board.id)
      } else this.takeBoard(hand, board.hit, false)
      return
    }
    const target = this.aim(hand)
    if (target) {
      this.pulse("right", 0.35, 22)
      const label = this.host.label(target)
      if (label) {
        this.plate.write([label.text], 54)
        this.plate.mesh.position.copy(label.at)
        this.plate.mesh.visible = true
        this.plateLeft = 3
      }
      this.o.onPick?.(target)
      if (this.boardState && this.boardHidden) this.wakeBoard(true)
      return
    }
    // Pulling trigger in open space wakes the menu if it was hidden.
    if (this.boardState && this.boardHidden) this.wakeBoard(true)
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
    const mode = this.cameraMode === "fixed" ? "Stay Put" : "Director"
    const at = this.table ? "Tabletop" : this.freeWalked ? "Free" : this.view === null ? mode : (views[this.view % views.length]?.label ?? "")
    this.wrist.write(
      [
        `${Math.round(fps)} fps · ${at}`,
        `${c.calls} draws, ${(c.triangles / 1e6).toFixed(2)}M tris`,
        this.table ? "L-Stick: Pan" : "L-Stick: Walk around",
        this.table ? "R-Stick: Rotate / Zoom" : "R-Stick: Turn / Views",
        this.boardState ? (this.boardHidden ? "Trigger / Grip: Open menu" : "Grip: Hide, or hold to move") : "A or X: Next moment",
        this.table ? "B or Y: Recenter table" : "B or Y: Jump to director",
      ],
      34,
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
      if (this.table) {
        this.table.prepare(effects)
        this.table.draw(renderer, scene, this.eye)
      } else renderer.render(scene, this.eye)
    } finally {
      renderer.xr.enabled = false
    }
  }

  private cleanupMeshes() {
    this.tavern?.dispose()
    this.tavern = null
    this.table?.dispose()
    this.table = null
    for (const p of this.pointers) p.off()
    this.pointers.length = 0
    this.plate.dispose()
    this.wrist.dispose()
    this.boardMesh.removeFromParent()
    this.boardMesh.geometry.dispose()
    this.boardMesh.material.dispose()
    this.boardTexture.dispose()
    this.dice.dispose()
    this.reticle.removeFromParent()
    this.reticle.geometry.dispose()
    this.reticle.material.dispose()
    this.rig.removeFromParent()
    this.shade.geometry.dispose()
    this.shade.material.dispose()
  }

  private end = () => {
    const { renderer } = this.host
    renderer.setAnimationLoop(null)
    this.session = null
    this.target = null
    this.leftHand = null
    this.host.hover(null)
    this.cleanupMeshes()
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
