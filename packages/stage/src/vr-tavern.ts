import * as THREE from "three"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"
import { tankard } from "./builders/tavern"
import { Batch, beam, canvasTexture, Frame, M4, TAU, V } from "./kit/geometry"
import { createRand } from "./kit/rng"
import { served } from "./served"
import { VRParchment } from "./vr-parchment"
import { outsideTable, TABLE_DEPTH, TABLE_WIDTH } from "./vr-tabletop"

// Local metres, with the origin on the oak just under the map. A single batch per finish.
// The room travels with the tracking rig. Furnishings never sample the encounter's lights
// or shadow maps. Bake the lantern, contact shadows and metal highlights into the batch.
const TOP = 0.045
const FRONT = TABLE_DEPTH / 2 + 0.18
const LIGHT = [1.01, -0.47] as const
const PET = [-0.99, -0.08] as const
const CUP = [-1.02, -0.51] as const
const TRAY = [0.37, FRONT] as const
const PAGE = [-0.08, FRONT] as const

function finish(name: string, color: number, map: THREE.Texture | null = null) {
  const mat = new THREE.MeshBasicMaterial({ name, color, map, fog: false, toneMapped: false })
  mat.onBeforeCompile = outsideTable
  return mat
}

function image(file: string) {
  const url = served(`/stage/${file}`)
  const map = typeof document === "undefined" ? new THREE.Texture() : new THREE.TextureLoader().load(url)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function materials(sheet: VRParchment) {
  const wall = (name: string, tint: number) => finish(name, tint, image(`wyverns-rest/${name}.webp`))
  const oak = image("textures/wood-hewn.jpg")
  oak.wrapS = oak.wrapT = THREE.RepeatWrapping
  oak.rotation = Math.PI / 2
  oak.repeat.set(0.48, 0.52)
  const familiar = wall("familiar", 0xe0b59e)
  familiar.alphaTest = 0.5
  familiar.side = THREE.DoubleSide
  return {
    hearth: wall("hearth", 0xece1db),
    shelves: wall("shelves", 0xbca18c),
    leather: wall("leather", 0xecd2ba),
    familiar,
    oak: finish("oak", 0xffffff, oak),
    brass: finish("brass", 0xeeb371),
    pewter: finish("pewter", 0xe5d3bc),
    iron: finish("iron", 0x553023),
    light: finish("amber glass", 0xffffff, canvasTexture(128, 256, c => {
      const glow = c.createRadialGradient(64, 151, 10, 64, 151, 154)
      glow.addColorStop(0, "#fffcdc")
      glow.addColorStop(0.24, "#ffda71")
      glow.addColorStop(0.59, "#fa8824")
      glow.addColorStop(1, "#5b1e0a")
      c.fillStyle = glow
      c.fillRect(0, 0, 128, 256)
      c.fillStyle = "#fffeed"
      c.beginPath()
      c.moveTo(72, 68)
      c.bezierCurveTo(29, 138, 36, 172, 66, 171)
      c.bezierCurveTo(95, 160, 61, 112, 72, 68)
      c.fill()
    })),
    lining: finish("baize", 0xffffff, canvasTexture(768, 592, c => {
      c.fillStyle = "#2c1e22"
      c.fillRect(0, 0, 768, 592)
      const rand = createRand(27)
      c.fillStyle = "#976f5736"
      for (let i = 0; i < 34000; i++) c.fillRect(rand(0, 768), rand(0, 592), 1.8, 1.8)
      c.strokeStyle = "#91623c"
      c.lineWidth = 1.4
      c.strokeRect(12, 12, 744, 568)
      c.strokeRect(15, 15, 738, 562)
    })),
    tray: finish("hide", 0xffffff, trayLining()),
    sheet: finish("parchment", 0xffffff, sheet.texture),
    dice: finish("dice", 0xffffff, diceFaces()),
  }
}
type Finishes = ReturnType<typeof materials>

// Reuse rectangular sections of an elevation on separate planes for the hearth, recessed windows,
// bookcases and the three hinged leaves of the screen. U coordinates run from the left of the art.
function panel(f: Frame, mat: THREE.Material, w: number, h: number, x: number, y: number, z: number, yaw = 0, from = 0, to = 1, pitch = 0) {
  const plane = new THREE.PlaneGeometry(w, h)
  const uv = plane.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setX(i, from + uv.getX(i) * (to - from))
  f.geo(mat, plane, M4(x, y, z, yaw, 1, 1, 1, pitch), { uv: "keep" })
  plane.dispose()
}

function room(f: Frame, m: Finishes, floor: number) {
  const y = floor + 1.5
  const front = -2.15
  const mid = front + 3
  const back = front + 6
  panel(f, m.hearth, 2.16, 3, -1.92, y, front + 0.26, 0, 0, 0.36)
  panel(f, m.hearth, 1.68, 3, 0, y, front + 0.1, 0, 0.36, 0.64)
  panel(f, m.hearth, 2.16, 3, 1.92, y, front, 0, 0.64, 1)
  panel(f, m.shelves, 6, 3, 0, y, back, Math.PI)
  for (const side of [-1, 1]) {
    const yaw = -side * Math.PI / 2
    panel(f, m.shelves, 2.1, 3, side * 3, y, front + 1.05, yaw, 0, 0.35)
    panel(f, m.hearth, 1.95, 3, side * 3, y, front + 3.075, yaw, 0.66, 1)
    panel(f, m.shelves, 1.95, 3, side * 3, y, back - 0.975, yaw, 0.68, 1)
    for (const z of [front + 0.13, front + 2.1, front + 4.05, back - 0.09]) {
      f.box(m.oak, side * 2.945, y, z, 0.15, 3, 0.17)
    }
    f.box(m.oak, side * 0.84, y, front + 0.12, 0.09, 3, 0.32)
  }
  f.box(m.oak, 1.89, floor + 0.605, front + 0.06, 2.02, 0.056, 0.17)
  f.box(m.oak, -1.91, floor + 1.72, front + 0.32, 1.99, 0.095, 0.17)
  for (let i = 0; i < 6; i++) f.box(m.oak, 0, floor + 2.9, front + 0.4 + i, 6, 0.22, 0.17)
  for (const h of [floor - 0.051, floor + 3.05]) f.box(m.oak, 0, h, mid, 6.02, 0.11, 6.02)
}

function screen(f: Frame, m: Finishes) {
  const hinge = 0.265
  const h = 0.325
  const z = -TABLE_DEPTH / 2 - 0.23
  const leaf = (x: number, depth: number, yaw: number, w: number, start: number, end: number) => {
    const frame = new Frame(f.b, f.at(M4(x, 0, depth, yaw)))
    frame.box(m.iron, 0, h / 2, 0, w, h, 0.014)
    panel(frame, m.leather, w, h, 0, h / 2, 0.0075, 0, start, end)
    frame.box(m.brass, 0, h, 0, w, 0.003, 0.016)
  }
  leaf(0, z, 0, 2 * hinge, 0.266, 0.733)
  for (const side of [-1, 1]) {
    const a = 0.49
    leaf(side * (hinge + 0.153 * Math.cos(a)), z + 0.153 * Math.sin(a), -side * a, 0.306, side < 0 ? 0 : 0.733, side < 0 ? 0.266 : 1)
    f.cyl(m.brass, side * hinge, 0, z, 0.011, 0.011, h)
  }
}

function lamp(b: Batch, m: Finishes) {
  const f = new Frame(b, M4(LIGHT[0], 0, LIGHT[1]))
  f.lathe(m.iron, 0, 0, 0, [[0, 0], [0.105, 0], [0.105, 0.016], [0.093, 0.024], [0.089, 0.05], [0, 0.05]], 8)

  f.lathe(m.iron, 0, 0, 0, [[0.095, 0.228], [0.102, 0.246], [0.087, 0.253], [0.073, 0.279],
    [0.055, 0.293], [0.036, 0.3], [0.025, 0.32], [0, 0.32]], 24)
  f.cyl(m.brass, 0, 0.296, 0, 0.048, 0.048, 0.006, 24)
  for (let i = 0; i < 16; i++) {
    const hole = new Frame(b, f.at(M4(0, 0, 0, i * TAU / 16)))
    hole.sphere(m.light, 0, 0.268, 0.079, 0.005, 0.009, 0.004, 6)
  }
  for (const y of [0.022, 0.05, 0.23, 0.248]) f.cyl(m.brass, 0, y, 0, 0.1, 0.1, 0.005, 8)
  f.geo(m.iron, new THREE.TorusGeometry(0.034, 0.005, 6, 24), M4(0, 0.347, 0))
  for (let i = 0; i < 8; i++) {
    const side = new Frame(b, f.at(M4(0, 0, 0, i * TAU / 8)))
    side.box(m.iron, 0, 0.14, 0.082, 0.012, 0.2, 0.012)
    const pane = b.framed(side.at(M4(0, 0, 0, TAU / 16)))
    panel(new Frame(pane, new THREE.Matrix4()), m.light, 0.064, 0.185, 0, 0.14, 0.075)
    for (const y of [0.069, 0.209]) side.sphere(m.brass, 0, y, 0.087, 0.006, 0.006, 0.006, 6)
    for (const d of [-1, 1]) beam(pane, m.iron, [-0.032 * d, 0.05, 0.077], [0.032 * d, 0.23, 0.077], 0.003, 5)
  }
}

const DICE = [
  { faces: 20, r: 0.044, x: -0.061, z: -0.042, yaw: 0.8 },
  { faces: 8, r: 0.043, x: 0.052, z: -0.042, yaw: 1.3 },
  { faces: 4, r: 0.035, x: -0.091, z: 0.047, yaw: 0 },
  { faces: 20, r: 0.032, x: 0.084, z: 0.043, yaw: 2.4 },
  { faces: 8, r: 0.036, x: -0.005, z: 0.035, yaw: 0.15 },
]

function trayLining() {
  return canvasTexture(580, 410, c => {
    const leather = c.createRadialGradient(290, 205, 18, 290, 205, 324)
    leather.addColorStop(0, "#6d311f")
    leather.addColorStop(1, "#2b0e0b")
    c.fillStyle = leather
    c.fillRect(0, 0, 580, 410)
    const rand = createRand(414)
    c.fillStyle = "#deb28c22"
    for (let i = 0; i < 7500; i++) c.fillRect(rand(0, 580), rand(0, 410), 2, 2)
    c.setLineDash([8, 6])
    c.strokeStyle = "#ad7144"
    c.lineWidth = 2
    c.strokeRect(22, 22, 536, 366)
    for (const { x, z, r } of DICE) {
      const u = 290 + x * 2000
      const v = 205 + z * 2000
      const shadow = c.createRadialGradient(u, v, r * 900, u + 11, v + 9, r * 2500)
      shadow.addColorStop(0, "#110506f0")
      shadow.addColorStop(1, "#11050600")
      c.fillStyle = shadow
      c.fillRect(0, 0, 580, 410)
    }
  })
}

// One texture for all the triangular die faces. Number each face in its own upright UV triangle.
function diceFaces() {
  return canvasTexture(640, 512, c => {
    c.textAlign = "center"
    for (let i = 0; i < 20; i++) {
      const x = (i % 5) * 128
      const y = Math.floor(i / 5) * 128
      c.fillStyle = "#df9c69"
      c.fillRect(x, y, 128, 128)
      const dye = c.createLinearGradient(x, y, x + 118, y + 95)
      dye.addColorStop(0, "#9d4ba7")
      dye.addColorStop(1, "#350e42")
      c.fillStyle = dye
      c.beginPath()
      c.moveTo(x + 64, y + 10)
      c.lineTo(x + 6, y + 121)
      c.lineTo(x + 122, y + 121)
      c.fill()
      c.font = "bold 39px Georgia, serif"
      c.fillStyle = "#ffe9bc"
      c.fillText(String(i + 1), x + 64, y + 95)
    }
  })
}

function diceTray(b: Batch, m: Finishes) {
  const f = new Frame(b, M4(TRAY[0], 0, TRAY[1], 0.06))
  f.box(m.iron, 0, 0.006, 0, 0.29, 0.012, 0.205)
  for (const d of [-1, 1]) {
    f.box(m.iron, 0, 0.024, d * 0.102, 0.304, 0.048, 0.008, 0, d * 0.2)
    f.box(m.iron, d * 0.145, 0.024, 0, 0.008, 0.048, 0.215, 0, 0, -d * 0.2)
    for (const s of [-1, 1]) f.sphere(m.brass, d * 0.14, 0.045, s * 0.101, 0.007)
  }
  panel(f, m.tray, 0.29, 0.205, 0, 0.0125, 0, 0, 0, 1, -Math.PI / 2)
  for (const { faces, x, z, r, yaw } of DICE) {
    const g = faces === 20 ? new THREE.IcosahedronGeometry(r) : faces === 8 ? new THREE.OctahedronGeometry(r) : new THREE.TetrahedronGeometry(r)
    const { position, uv } = g.attributes
    const face = V().fromBufferAttribute(position, 0).add(V().fromBufferAttribute(position, 1)).add(V().fromBufferAttribute(position, 2)).normalize()
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(face, V(0, -1, 0)))
    g.computeBoundingBox()
    for (let i = 0; i < position.count / 3; i++) {
      const u = i % 5
      const v = 3 - Math.floor(i / 5)
      uv.setXY(i * 3, (u + 0.5) / 5, (v + 0.96) / 4)
      uv.setXY(i * 3 + 1, (u + 0.03) / 5, (v + 0.04) / 4)
      uv.setXY(i * 3 + 2, (u + 0.97) / 5, (v + 0.04) / 4)
    }
    f.geo(m.dice, g, M4(x, 0.012 - g.boundingBox!.min.y, z, yaw), { uv: "keep" })
    g.dispose()
  }
}

function cup(f: Frame, m: Finishes, x: number, z: number, scale: number) {
  const mug = new Frame(f.b, f.at(M4(x, 0, z, 0, scale, scale, scale)))
  tankard(mug, m, 0, 0, 0, Math.PI)
  mug.cyl(m.iron, 0, 0.112, 0, 0.0401, 0.0401, 0.009, 32)
  const rand = createRand(103)
  for (let i = 0; i < 44; i++) {
    const r = rand(0.002, 0.006)
    const a = rand(0, TAU)
    const radius = rand(0.03, 0.039) - r
    mug.sphere(m.pewter, radius * Math.sin(a), 0.121, radius * Math.cos(a), r, r * 0.55, r, 5)
  }
  const band = new THREE.CylinderGeometry(0.046, 0.048, 0.069, 36, 1, true)
  mug.geo(m.leather, band, M4(0, 0.07, 0, Math.PI), { uv: "keep" })
  for (const y of [0.014, 0.026, 0.117, 0.138]) {
    const r = y < 0.03 ? 0.047 : 0.044
    mug.geo(m.pewter, new THREE.TorusGeometry(r, 0.0025, 6, 32), M4(0, y, 0, 0, 1, 1, 1, Math.PI / 2))
  }
  for (const h of [0.031, 0.109]) mug.cyl(m.brass, 0, h, 0, 0.047, 0.047, 0.002, 24)
}

function rim(f: Frame, m: Finishes) {
  // A velvet bed below the deepest map cut. Shallow sets leave some of it showing.
  const w = TABLE_WIDTH
  const d = TABLE_DEPTH
  const bed = TOP - 0.018
  f.box(m.oak, 0, bed / 2, 0, w + 0.066, bed, d + 0.066)
  panel(f, m.lining, w, d, 0, bed + 0.0004, 0, 0, 0, 1, -Math.PI / 2)
  for (const sign of [-1, 1]) {
    const x = sign * (w / 2 + 0.017)
    const z = sign * (d / 2 + 0.017)
    f.geo(m.oak, new RoundedBoxGeometry(w + 0.068, 0.035, 0.034, 1, 0.005), M4(0, TOP - 0.007, z))
    f.geo(m.oak, new RoundedBoxGeometry(0.034, 0.035, d, 1, 0.005), M4(x, TOP - 0.007, 0))
    for (const offset of [0, 0.009]) {
      const y = TOP + 0.011
      const width = offset ? 0.002 : 0.006
      f.box(m.brass, 0, y, z + sign * offset, w + 0.039 + 2 * offset, 0.003, width)
      f.box(m.brass, x + sign * offset, y, 0, width, 0.003, d + 0.034 + 2 * offset - width)
    }
    for (const corner of [-1, 1]) f.sphere(m.brass, x, TOP + 0.012, corner * z, 0.011, 0.005, 0.011)
  }
}

function table(b: Batch, f: Frame, m: Finishes, floor: number) {
  const w = TABLE_WIDTH + 0.86
  const d = TABLE_DEPTH + 0.68
  f.box(m.oak, 0, -0.058, 0, w, 0.11, d)
  // Extra vertices on the lit surface only. The slab below supplies the edge and underside.
  f.geo(m.oak, new THREE.PlaneGeometry(w, d, 96, 76), M4(0, 0, 0, 0, 1, 1, 1, -Math.PI / 2))
  for (const x of [-1, 1]) {
    for (const z of [-0.8, 0.8]) f.box(m.oak, x, floor / 2, z, 0.14, -floor - 0.02, 0.14)
    f.box(m.oak, x, floor + 0.12, 0, 0.19, 0.095, 1.81)
  }
  rim(f, m)
  screen(f, m)
  lamp(b, m)
  cup(f, m, CUP[0], CUP[1], 1.5)
  cup(f, m, -0.52, FRONT, 1.2)
  // A small illustrated standee, angled towards the seat, like the stage's flat figures.
  panel(f, m.familiar, 0.33, 0.22, PET[0], 0.087, PET[1], 0.72, 0, 1, -0.47)
  panel(f, m.sheet, 0.464, 0.265, PAGE[0], 0.002, PAGE[1], -0.04, 0, 1, -Math.PI / 2)
  beam(b, m.brass, [-0.319, 0.008, 0.88], [-0.276, 0.008, 0.724], 0.006)
  beam(b, m.iron, [-0.276, 0.008, 0.724], [-0.272, 0.008, 0.71], 0.006, 6, 0.0005)
  diceTray(b, m)
}

function tabletopLight(x: number, z: number) {
  const pool = ([cx, cz]: readonly number[], rx: number, rz = rx) => Math.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2))
  const lantern = pool(LIGHT, 0.26)
  const fire = pool(CUP, 0.48, 0.7)
  const rim = Math.max(Math.abs(x) - TABLE_WIDTH / 2, Math.abs(z) - TABLE_DEPTH / 2)
  const shade = (1 - 0.79 * Math.exp(-Math.max(0, rim - 0.025) * 24))
    * (1 - 0.96 * (pool(CUP, 0.1) + pool(PET, 0.146, 0.085) + pool(LIGHT, 0.13) + pool([-0.52, FRONT], 0.098)))
    * (1 - 0.9 * pool(TRAY, 0.17, 0.12))
  return new THREE.Color(0.84 + 6 * lantern + 1.9 * fire, 0.35 + 2.1 * lantern + 0.68 * fire, 0.19 + 0.64 * lantern + 0.2 * fire).multiplyScalar(shade)
}

function shade(mesh: THREE.Mesh, m: Finishes) {
  const mat = mesh.material as THREE.MeshBasicMaterial
  if (mat.map && mat !== m.oak && mat !== m.dice) return
  const { position, normal } = mesh.geometry.attributes
  const colors = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3)
  const c = new THREE.Color()
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    const nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i)
    if (mat === m.oak && Math.abs(y) < 0.001 && ny > 0.99) {
      c.copy(tabletopLight(x, z))
    } else if (mat === m.oak) {
      c.setRGB(0.44, 0.204, 0.109).multiplyScalar(0.75 + ny * 0.31)
    } else if (mat === m.pewter) {
      const band = Math.pow(Math.abs(nx), 18) + Math.pow(Math.max(0, nz - 0.24 * nx), 40)
      const reflection = 0.09 + 0.29 * Math.max(ny, 0) + 0.65 * band + 0.07 * Math.cos(nx * 18)
      c.setRGB(reflection, reflection * 0.82, reflection * 0.72)
    } else {
      // Long, warm reflections down the turned pewter and brass.
      const spec = Math.pow(Math.max(0, -nx * 0.7 + nz * 0.714), 28) + Math.pow(Math.max(0, nx * 0.95 + nz * 0.31), 44)
      const light = 0.35 + 0.52 * Math.max(0, ny - nx * 0.52) + spec * 1.4
      c.setRGB(light, 0.84 * light, 0.76 * light)
    }
    colors.setXYZ(i, c.r, c.g, c.b)
  }
  mesh.geometry.setAttribute("color", colors)
  mat.vertexColors = true
}

export class WyvernsRest {
  readonly root = new THREE.Group()
  readonly sheet = new VRParchment()
  private readonly meshes

  constructor(height: number) {
    this.root.name = "Wyvern’s Rest"
    this.root.position.y = -TOP
    // One unshadowed key across the miniatures. Parent both ends to the table so the
    // fire stays on the left as the player rotates the map. No changes to the stage's sun.
    const fire = new THREE.DirectionalLight(0xffcd90, 3.1)
    fire.position.set(-1, 1.2, -0.8)
    this.root.add(fire, fire.target, new THREE.HemisphereLight(0xffdaab, 0x9e5932, 1.7))
    const m = materials(this.sheet)
    const batch = new Batch()
    const f = new Frame(batch, new THREE.Matrix4())
    room(f, m, TOP - height)
    table(batch, f, m, TOP - height)
    this.meshes = batch.flush(this.root, { cast: false, receive: false })
    for (const mesh of this.meshes) shade(mesh, m)
  }

  dispose() {
    this.root.removeFromParent()
    for (const mesh of this.meshes) {
      mesh.geometry.dispose()
      const mat = mesh.material as THREE.MeshBasicMaterial
      mat.map?.dispose()
      mat.dispose()
    }
  }
}
