import type { Crossing } from "./crossings"
import * as THREE from "three"
import type { GroundDrape } from "../ground-drape"
import { createUnitRingMesh, RING_UV_RADIUS, UNIT_RING_COLORS } from "../ground-marks"
import { type SharedUniforms, stageMaterial } from "../materials/atmosphere"
import type { Voice } from "../effects"
import type { MaskSource } from "../render/character-mask"
import { served } from "../served"
import { emitStageDiagnostic, errorDetails } from "../diagnostics"
import { type Body, bodyPoints } from "../spec/body"
import type { WeaponId } from "./armory"
import type { Pace } from "./gaits"
import type { FigureSpec } from "./models"

// Named characters (PCs and staged NPCs) as world-style standees: a painted card with front and back art, lit through a
// normal map derived from its silhouette, casting and receiving shadows, leaning toward the camera within 60 degrees of
// where the character faces. The character mask keeps most of their detail out of the paint filter.

export interface CastArt {
  front: string
  back?: string
  portrait?: string
}
export interface CastMember {
  id: string
  name: string
  role: string
  height: number
  // The room a long figure takes up, such as a drake, measured when its model loads. None is a person's.
  body?: Body
  // How far behind its mark a long figure is drawn in a fight, in metres, so its head meets its foe (spec/body.ts).
  back?: number
  art: CastArt
  // A rigged 3D figure shown in place of the card while the `figures` flag is on (figures/models.ts).
  figure?: FigureSpec
  x: number
  z: number
  ry: number
  // The staging's initial facing, kept so group views (`relative: "facing"`) and rewinds remember where the cast started.
  homeRy?: number
  walking: boolean
  // How fast they walk, in metres a second, while they do: a figure's steps keep time with it.
  gait?: number
  // How fast they go this moment, as they set off or pull up, and the share of a whole stride they take at it.
  going?: number
  tread?: number
  // The pace the story gives the move, when it is not just a speed: a sneak (gaits.ts).
  pace?: Pace
  walk: number
  stride: number
  // Lying where they fell when the scene opens (a body).
  down?: boolean
  // Standing up on something raised (a roof, a balcony), in metres.
  y?: number
  // The weapon kept in hand outside a fight (the staging's `holds`).
  holds?: WeaponId
  // What they sound like when no person (the staging's `voice`).
  voice?: Voice
  // Holds the standing idle pose completely still (background extras).
  still?: boolean
  seated?: boolean | "idle"
  // Holding a crouched/low posture while actively moving (crawling or squeezing).
  lowMove?: boolean
  // Going over a sill or a rail (crossings.ts), onto a ledge or through the air (travel.ts): the clip, the seconds into
  // it, and where the figure is held.
  crossing?: { clip: Crossing | "Jump"; t: number; x: number; y: number; z: number }
  // In water too deep to stand in, with `y` so far under it as someone treading water is (travel.ts).
  afloat?: boolean
}

const LEAN = THREE.MathUtils.degToRad(60)
const GAIN = 0.6
const RATE = 4.5
const D = THREE.MathUtils.degToRad
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

// Exact squared distance transform (Felzenszwalb & Huttenlocher), used for the alpha "bulge".
function edt(inside: Uint8Array, w: number, h: number) {
  const INF = 1e20
  const n = Math.max(w, h)
  const f = new Float32Array(n)
  const d = new Float32Array(n)
  const v = new Int32Array(n)
  const z = new Float32Array(n + 1)
  const g = new Float32Array(w * h)
  const pass = (len: number) => {
    let k = 0
    v[0] = 0
    z[0] = -INF
    z[1] = INF
    for (let q = 1; q < len; q++) {
      let s: number
      for (;;) {
        s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
        if (s <= z[k]) k--
        else break
      }
      k++
      v[k] = q
      z[k] = s
      z[k + 1] = INF
    }
    k = 0
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++
      d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]
    }
  }
  for (let i = 0; i < w * h; i++) g[i] = inside[i] ? INF : 0
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x]
    pass(h)
    for (let y = 0; y < h; y++) g[y * w + x] = d[y]
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x]
    pass(w)
    for (let x = 0; x < w; x++) g[y * w + x] = d[x]
  }
  return g.map(Math.sqrt)
}
type AlphaMask = { w: number; h: number; inside: Uint8Array }
// A coarse opacity mask of the art (256 px tall), for picking only the painted figure, not its transparent card.
function alphaMask(img: HTMLImageElement): AlphaMask {
  const h = 256
  const w = Math.max(8, Math.round((h * img.width) / img.height))
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  const cx = c.getContext("2d", { willReadFrequently: true })!
  cx.drawImage(img, 0, 0, w, h)
  const px = cx.getImageData(0, 0, w, h).data
  c.width = 0
  c.height = 0
  const inside = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) inside[i] = px[i * 4 + 3] > 127 ? 1 : 0
  return { w, h, inside }
}

// Normal map from the silhouette alone: distance-to-edge, shaped into a rounded pillow, differentiated.
function bulgeNormals(img: HTMLImageElement) {
  const H = 256
  const W = Math.max(8, Math.round((H * img.width) / img.height))
  const c = document.createElement("canvas")
  c.width = W
  c.height = H
  const cx = c.getContext("2d", { willReadFrequently: true })!
  cx.drawImage(img, 0, 0, W, H)
  const px = cx.getImageData(0, 0, W, H).data
  const inside = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) inside[i] = px[i * 4 + 3] > 127 ? 1 : 0
  const dist = edt(inside, W, H)
  let dmax = 1
  for (const v of dist) if (v > dmax) dmax = v
  const R = dmax * 0.8
  const ht = new Float32Array(W * H)
  for (let i = 0; i < ht.length; i++) {
    const t = Math.min(1, dist[i] / R)
    ht[i] = Math.sqrt(1 - (1 - t) * (1 - t))
  }
  const sm = new Float32Array(ht.length) // 3x3 blur keeps the pillow from stair-stepping
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let s = 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += ht[Math.min(H - 1, Math.max(0, y + dy)) * W + Math.min(W - 1, Math.max(0, x + dx))]
      sm[y * W + x] = s / 9
    }
  const out = cx.createImageData(W, H)
  const k = R * 0.9
  const at = (xx: number, yy: number) => sm[Math.min(H - 1, Math.max(0, yy)) * W + Math.min(W - 1, Math.max(0, xx))]
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const gx = (at(x + 1, y) - at(x - 1, y)) * 0.5
      const gy = (at(x, y + 1) - at(x, y - 1)) * 0.5
      let nx = -gx * k
      let ny = gy * k
      let nz = 1
      const l = Math.hypot(nx, ny, nz)
      nx /= l
      ny /= l
      nz /= l
      const o = (y * W + x) * 4
      out.data[o] = (nx * 0.5 + 0.5) * 255
      out.data[o + 1] = (ny * 0.5 + 0.5) * 255
      out.data[o + 2] = (nz * 0.5 + 0.5) * 255
      out.data[o + 3] = 255
    }
  cx.putImageData(out, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.NoColorSpace
  t.anisotropy = 4
  return t
}

// The grade toward the set palette (see standeeMaterial), on `diffuseColor`. Needs the `uWarmth` uniform.
export const PALETTE_GRADE = /* glsl */ ` { vec3 c = diffuseColor.rgb; float l = dot(c, vec3(.299, .587, .114));
   float hi = smoothstep(.55, .95, l); c = mix(vec3(l), c, .87 - hi * .1); c *= 1.0 - hi * .14; c *= mix(vec3(1.0), vec3(1.025, 1.0, .95), uWarmth);
   c += vec3(.04, .016, -.01) * (1.0 - smoothstep(0.0, .55, l)) * uWarmth; c = mix(c, c * c * (3.0 - 2.0 * c), .18);
   diffuseColor.rgb = c; }`

// `uLow` is how see-through a card is, 0 to 1: a card kept low (hidden) shows stippled, as a figure crouches.
type BackUniforms = { uMapB: THREE.IUniform<THREE.Texture | null>; uBack: THREE.IUniform<number>; uLow: THREE.IUniform<number> }

// Grade toward the set palette: warmed with umber in the shadows (unless the set grades neutral), painted saturation down about 13%, and the brightest painted
// metal eased toward the world's values (highlights lose a little chroma and peak brightness); mid-tones, and with them the
// faces, are left alone. Below 80 degrees off its facing the card shows its front, above 100 its back; in between the colours
// are dissolved with a screen-space dither and the alpha is blended. `cardArt` keeps the art as it was drawn, which a
// painted set shows in place of the graded colour (see Painted.flatFigures).
function standeeMaterial(shared: SharedUniforms, back: BackUniforms) {
  const m = new THREE.MeshStandardMaterial({ color: "#fff", roughness: 0.95, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide, normalScale: new THREE.Vector2(1, 1) })
  return stageMaterial(m, shared, "standee", (s) => {
    Object.assign(s.uniforms, back)
    s.uniforms.uWarmth = shared.warmth
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uMapB; uniform float uBack, uWarmth, uLow;")
      .replace(
        "#include <map_fragment>",
        `#ifdef USE_MAP
 vec4 sampledDiffuseColor = uBack > .999 ? texture2D(uMapB, vMapUv) : texture2D(map, vMapUv);
 if (uBack > .001 && uBack < .999) {
  vec4 b = texture2D(uMapB, vMapUv); float a = mix(sampledDiffuseColor.a, b.a, uBack);
  if (uBack > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) sampledDiffuseColor = b;
  sampledDiffuseColor.a = a;
 }
 diffuseColor *= sampledDiffuseColor;
#endif
 if (uLow > .001 && uLow * .55 > fract(.5 + 52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;
 vec3 cardArt = diffuseColor.rgb;
${PALETTE_GRADE}`
      )
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n normal = normalize(normal + normalize(vViewPosition) * .3 * faceDirection);")
  })
}

interface Standee {
  cast: CastMember
  grp: THREE.Group
  mesh: THREE.Mesh
  mat: THREE.MeshStandardMaterial
  depth: THREE.MeshDepthMaterial
  bu: BackUniforms
  yaw: number | null
  loaded: boolean
  back: number
  // The face the card has settled on: 0 its front, 1 its back, null until it is first seen.
  side: 0 | 1 | null
  // 0 standing, 1 lying on the ground.
  fall: number
  map?: THREE.Texture
  normal?: THREE.Texture
  mapB?: THREE.Texture
  normalB?: THREE.Texture
  aspect: number
  aspectB: number
  mask?: AlphaMask
  maskB?: AlphaMask
}

// A radial falloff for contact shadows, drawn once.
let contactMap: THREE.Texture | null = null
export function contactTexture() {
  if (contactMap) return contactMap
  const c = document.createElement("canvas")
  c.width = c.height = 64
  const cx = c.getContext("2d")!
  const g = cx.createRadialGradient(32, 32, 0, 32, 32, 32)
  // An alpha map reads the green channel, so the falloff is drawn in grey on black. Drawn as white fading by its alpha,
  // the green stayed full to the edge and the shadow was a hard black disc.
  for (let i = 0; i <= 8; i++) {
    const v = Math.round(255 * (1 - i / 8) ** 2)
    g.addColorStop(i / 8, `rgb(${v},${v},${v})`)
  }
  cx.fillStyle = g
  cx.fillRect(0, 0, 64, 64)
  contactMap = new THREE.CanvasTexture(c)
  return contactMap
}

// The sun's shadow of a thin card leaves the feet ungrounded from most angles. Games set a figure down with a soft patch
// of shade where it stands. It thins as they fall, and their whole length lies on the ground. One draw for the cast.
class Contacts {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  private shade: THREE.InstancedBufferAttribute
  private middle = new THREE.Vector3()
  private laid: { x: number; y: number; z: number; ry: number; w: number; d: number; shade: number }[] = []
  private at = new THREE.Matrix4()
  private size = new THREE.Vector3()
  constructor(most: number) {
    const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    this.shade = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, most)), 1)
    geometry.setAttribute("aShade", this.shade)
    const material = new THREE.MeshBasicMaterial({ color: "#000", alphaMap: contactTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
    material.onBeforeCompile = (s) => {
      s.vertexShader = "attribute float aShade; varying float vShade;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vShade = aShade;")
      s.fragmentShader = "varying float vShade;\n" + s.fragmentShader.replace("#include <alphamap_fragment>", "#include <alphamap_fragment>\n diffuseColor.a *= vShade;")
    }
    material.customProgramCacheKey = () => "contacts"
    this.mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, most))
    this.mesh.name = "contacts"
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.raycast = () => {}
  }
  lay(o: THREE.Object3D, w: number, d: number, shade: number) {
    const { x, y, z } = o.position
    this.laid.push({ x, y, z, ry: o.rotation.y, w, d, shade })
  }
  // Drawn from the middle of them all, which is how far off it counts as among the other clear things.
  settle() {
    const { mesh, middle, laid } = this
    middle.set(0, 0, 0)
    for (const p of laid) middle.add(this.size.set(p.x, p.y, p.z))
    if (laid.length) middle.divideScalar(laid.length)
    mesh.position.copy(middle)
    laid.forEach((p, i) => {
      this.at.makeRotationY(p.ry).scale(this.size.set(p.w, 1, p.d)).setPosition(p.x - middle.x, p.y + 0.01 - middle.y, p.z - middle.z)
      mesh.setMatrixAt(i, this.at)
      this.shade.setX(i, p.shade)
    })
    mesh.count = laid.length
    mesh.visible = laid.length > 0
    mesh.instanceMatrix.needsUpdate = this.shade.needsUpdate = true
    laid.length = 0
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.dispose()
  }
}

// The active turn ring: ornate glowing gold double mandala ring from ground-marks.ts,
// rendered flat on the ground with depthWrite: false and renderOrder: 3.
function turnRing() {
  const ring = createUnitRingMesh({
    role: "active",
    radius: RING_UV_RADIUS,
    color: UNIT_RING_COLORS.active,
    opacity: 0,
    name: "turn-ring",
  })
  ring.rotation.x = -Math.PI / 2
  ring.visible = false
  ring.renderOrder = 3
  return ring
}

const loadImage = (path: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const src = served(path)
    const i = new Image()
    if (/^https?:/.test(src)) i.crossOrigin = "anonymous"
    i.onload = () => resolve(i)
    i.onerror = () => reject(new Error(`Could not load ${src}`))
    i.src = src
  })

export class Standees {
  group = new THREE.Group()
  items = new Map<string, Standee>()
  // Cast members not yet on stage (an entrance the narration has not reached).
  // Where a tripod camera stands, in a painted set: cards then face the camera squarely (see update).
  tripod: THREE.Vector3 | null = null
  offstage = new Set<string>()
  // Cast members shown as a 3D figure instead (figures/models.ts): the card is hidden, its patch of shade stays.
  replaced = new Set<string>()
  // Cast members lying where they fell. The card tips back onto the ground.
  down = new Set<string>()
  // Cast members kept low, as someone hidden is (Stage.setLow): a figure crouches, a card shows stippled.
  low = new Set<string>()
  // Cast members just struck: a flash of colour on the card and a shake, fading over about half a second.
  private hits = new Map<string, { t: number; color: THREE.Color; strength: number }>()
  // Cards held in the light (`spotlit`): what their colours are multiplied by, and those let go, to be put back once.
  private gains = new Map<string, THREE.Color>()
  private released = new Set<string>()
  // Whose turn it is: a ring on the ground about their feet. It fades out and in when the turn passes.
  turn: string | null = null
  // True while TacticsLayer supplies its own active-turn ground ring, so the two never double-draw.
  suppressTurnRing = false
  private ring = turnRing()
  private ringOn = 0
  private ringAt: string | null = null
  private ringT = 0
  private ringLaid = ""
  private loading = new Set<string>()
  private disposed = false

  private contacts: Contacts
  constructor(
    cast: CastMember[],
    private shared: SharedUniforms,
    private maxAnisotropy: number,
    private drape?: GroundDrape
  ) {
    this.group.name = "standees"
    for (const c of cast) this.make(c)
    this.contacts = new Contacts(cast.length)
    this.group.add(this.ring, this.contacts.mesh)
  }
  lay(id: string, down: boolean, instant = false) {
    if (down) this.down.add(id)
    else this.down.delete(id)
    const s = this.items.get(id)
    if (s && instant) {
      s.fall = down ? 1 : 0
      s.yaw = null
      s.side = null
    }
  }
  // Low, or up, at once.
  settleLow(id: string) {
    const s = this.items.get(id)
    if (s) s.bu.uLow.value = this.low.has(id) ? 1 : 0
  }
  hit(id: string, color: string, strength = 1) {
    if (this.items.has(id)) this.hits.set(id, { t: 0, color: new THREE.Color(color), strength: THREE.MathUtils.clamp(strength, 0, 1.5) })
  }
  // Held in the light while the place about them dims (Stage.limelight): the card's colours are multiplied by `gain`,
  // whose parts may pass 1, so it shows as bright as it was, or warmer. Null lets it go.
  spotlit(id: string, gain: THREE.Color | null) {
    if (!this.items.has(id)) return
    if (gain) {
      this.gains.set(id, gain)
      this.released.delete(id)
    } else if (this.gains.delete(id)) this.released.add(id)
  }
  // A reversible change of costume keeps the same cast id, back, shadow,
  // mask and place in the scene. The owner releases the spare at undress.
  async alternateFront(id: string, path: string) {
    const s = this.items.get(id)
    if (!s?.loaded || this.replaced.has(id)) return
    const front = await loadImage(path).catch(() => null)
    if (!front || this.disposed) return
    const original = { map: s.map, normal: s.normal, mask: s.mask, aspect: s.aspect }
    const alternate = { map: this.texFor(front), normal: bulgeNormals(front), mask: alphaMask(front), aspect: front.width / front.height }
    const select = (on: boolean) => {
      Object.assign(s, on ? alternate : original)
      s.mat.map = s.map ?? null
      s.depth.map = s.map ?? null
      s.mat.normalMap = s.normal ?? null
    }
    return { select, dispose() {
      select(false)
      alternate.map.dispose()
      alternate.normal.dispose()
    } }
  }

  // Full mip chain, trilinear, and the GPU's best anisotropy: the card is often minified and viewed at a slant.
  private texFor(img: HTMLImageElement) {
    const map = new THREE.Texture(img)
    map.colorSpace = THREE.SRGBColorSpace
    map.generateMipmaps = true
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.magFilter = THREE.LinearFilter
    map.anisotropy = this.maxAnisotropy
    map.needsUpdate = true
    return map
  }
  private make(cast: CastMember) {
    const grp = new THREE.Group()
    const geo = new THREE.PlaneGeometry(1, 1)
    geo.translate(0, 0.5, 0)
    const bu: BackUniforms = { uMapB: { value: null }, uBack: { value: 0 }, uLow: { value: 0 } }
    const mat = standeeMaterial(this.shared, bu)
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.customDepthMaterial = depth
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.name = `standee:${cast.id}`
    mesh.userData.castId = cast.id
    grp.add(mesh)
    this.group.add(grp)
    const s: Standee = { cast, grp, mesh, mat, depth, bu, yaw: null, loaded: false, back: 0, side: null, fall: cast.down ? 1 : 0, aspect: 0.4, aspectB: 0.4 }
    if (cast.down) this.down.add(cast.id)
    this.items.set(cast.id, s)
  }
  // Resolves when every requested standee's front has loaded; cast members in `skip` (e.g. those shown as 3D figures)
  // defer fetching and CPU normal-map baking unless `loadIds` or a later `load()` asks for them.
  async load(signal?: AbortSignal, skip?: ReadonlySet<string>) {
    if (this.disposed || signal?.aborted) return
    const list = [...this.items.values()].filter((s) => !s.loaded && !this.loading.has(s.cast.id) && !skip?.has(s.cast.id))
    await this.loadList(list, signal)
  }
  /** Lazily loads specific standees by cast id (e.g. fallback when a 3D figure GLB fails to load). */
  async loadIds(ids: Iterable<string>, signal?: AbortSignal) {
    if (this.disposed || signal?.aborted) return
    const list: Standee[] = []
    for (const id of ids) {
      const s = this.items.get(id)
      if (s && !s.loaded && !this.loading.has(id)) list.push(s)
    }
    await this.loadList(list, signal)
  }
  private async loadList(list: Standee[], signal?: AbortSignal) {
    if (!list.length) return
    await Promise.all(
      list.map(async (s) => {
        this.loading.add(s.cast.id)
        try {
          const [front, back] = await Promise.all([
            loadImage(s.cast.art.front).catch((err) => {
              console.warn(`[stage] standee failed for ${s.cast.id}`, err)
              const details = errorDetails(err)
              emitStageDiagnostic({
                category: "missing_asset",
                code: "MISSING_TEXTURE",
                severity: "warning",
                source: "stage.standees",
                message: `Standee art failed for ${s.cast.id}: ${details.message}`,
                assetPath: s.cast.art.front,
                recoverable: true,
                context: { castId: s.cast.id },
              })
              return null
            }),
            s.cast.art.back ? loadImage(s.cast.art.back).catch(() => null) : Promise.resolve(null),
          ])
          if (!front || this.disposed || signal?.aborted) return
          s.map = this.texFor(front)
          s.normal = bulgeNormals(front)
          s.mask = alphaMask(front)
          s.mat.map = s.map
          s.mat.normalMap = s.normal
          s.depth.map = s.map
          s.mat.needsUpdate = s.depth.needsUpdate = true
          s.aspect = front.width / front.height
          s.mesh.scale.set(s.cast.height * s.aspect, s.cast.height, 1)
          if (back) {
            s.mapB = this.texFor(back)
            s.normalB = bulgeNormals(back)
            s.maskB = alphaMask(back)
            s.aspectB = back.width / back.height
            s.bu.uMapB.value = s.mapB
          }
          s.mesh.visible = !this.replaced.has(s.cast.id)
          s.loaded = true
        } finally {
          this.loading.delete(s.cast.id)
        }
      })
    )
  }
  setAlphaToCoverage(on: boolean) {
    for (const s of this.items.values()) {
      s.mat.alphaToCoverage = on
      s.mat.needsUpdate = true
    }
  }
  // The named characters the paint filter should leave crisp, alpha-tested by whichever view shows.
  maskSources(): MaskSource[] {
    return [...this.items.values()].map((s) => ({ src: s.mesh, map: () => (s.loaded ? (s.map ?? null) : null), mapB: () => s.mapB ?? null, mix: () => s.back }))
  }
  // Yaw toward the camera, but only part of the way and never more than 60 degrees from where the figure is facing; damped
  // so the card swings rather than snaps. With a back view the card shows its front or its back, leaning toward the
  // camera from that side, and dissolves from one to the other as the camera passes its edge (see `side` below). Without a
  // back view the card turns about to show its front once the camera is behind the figure.
  update(dt: number, camera: THREE.Camera) {
    const k = 1 - Math.exp(-dt * RATE)
    for (const s of this.items.values()) {
      const c = s.cast
      // A figure's stride grows and shrinks with its speed. A card's, and that of one stopped short, eases in and out.
      if (c.walking && c.tread !== undefined) c.walk += THREE.MathUtils.clamp(c.tread - c.walk, -dt * 9, dt * 9)
      else c.walk += ((c.walking ? 1 : 0) - c.walk) * Math.min(1, dt * 6)
      // The blend approaches zero forever. A settled walk must release the legs to posture clips.
      if (!c.walking && c.walk < 0.001) c.walk = 0
      if (c.walking) c.stride += dt * 5.6
      const toCam = Math.atan2(camera.position.x - c.x, camera.position.z - c.z)
      const off = wrap(toCam - c.ry)
      // From a tripod, which face shows goes by where the tripod stands, so the camera's sway cannot flip it.
      const a = this.tripod ? Math.abs(wrap(Math.atan2(this.tripod.x - c.x, this.tripod.z - c.z) - c.ry)) : Math.abs(off)
      let target: number
      if (s.mapB) {
        const sg = off < 0 ? -1 : 1
        const front = THREE.MathUtils.clamp(off * GAIN, -LEAN, LEAN)
        const back = sg * Math.PI + THREE.MathUtils.clamp(wrap(off - sg * Math.PI) * GAIN, -LEAN, LEAN)
        // Which face shows is settled, not blended by the angle: past 100 degrees off its facing the card turns its
        // back, and it comes round again under 80. Between the two it keeps the face it had. A camera that stands to
        // one side of someone, as a painted set's tripod can for a whole scene, sees one clean picture and never a
        // card held half way through its dissolve. The change itself takes a quarter of a second.
        if (s.side === null) s.side = a > D(90) ? 1 : 0
        else if (a > D(100)) s.side = 1
        else if (a < D(80)) s.side = 0
        // A tripod's camera never walks round the card, so the card faces it squarely: a picture leaning away from a
        // camera that cannot move reads as a slanted board.
        target = this.tripod ? toCam : c.ry + (s.side ? back : front)
        s.back = s.yaw === null ? s.side : s.back + THREE.MathUtils.clamp(s.side - s.back, -dt * 4, dt * 4)
      } else {
        const flip = a > 2.1
        const rest = c.ry + (flip ? Math.PI : 0)
        target = this.tripod ? toCam : rest + THREE.MathUtils.clamp(wrap(toCam - rest) * GAIN, -LEAN, LEAN)
        s.back = 0
      }
      // Someone down lies on their back, head away from the way they faced, whatever the camera does.
      if (this.down.has(c.id)) {
        target = c.ry
        s.back = 0
      }
      // From a tripod the card is turned at once: put in a new place, it does not swing round to the camera.
      s.yaw = s.yaw === null || this.tripod ? target : s.yaw + wrap(target - s.yaw) * k
      s.grp.position.set(c.x, c.y ?? 0, c.z)
      s.grp.rotation.y = s.yaw
      s.grp.visible = !this.offstage.has(c.id)
      s.mesh.visible = s.loaded && !this.replaced.has(c.id)
      s.fall += ((this.down.has(c.id) ? 1 : 0) - s.fall) * Math.min(1, dt * 3.5)
      // Just above the ground, so the fallen card does not fight the floor for depth.
      s.mesh.position.y = Math.abs(Math.cos(c.stride)) * 0.035 * c.walk + s.fall * 0.03
      s.mesh.rotation.z = Math.sin(c.stride) * 0.035 * c.walk
      s.mesh.rotation.x = -s.fall * (Math.PI / 2 - 0.04)
      const r = 0.2 + c.height * 0.1
      // Under a figure it is darker: a model's feet stand in the grass, and at night a faint one left them floating.
      if (s.grp.visible && (s.loaded || this.replaced.has(c.id)) && s.fall < 0.95) this.contacts.lay(s.grp, r * 2.2, r * 1.6, (this.replaced.has(c.id) ? 0.7 : 0.42) * (1 - s.fall))
      const hit = this.hits.get(c.id)
      const gain = this.gains.get(c.id)
      if (hit || gain || this.released.has(c.id)) {
        if (hit) hit.t += dt
        // The art keeps its detail: tinted toward the colour, with only a faint glow, which a night scene would
        // otherwise turn into a flat silhouette.
        const k = hit ? Math.max(0, 1 - hit.t / 0.45) * hit.strength : 0
        s.mat.color.setRGB(1, 1, 1)
        s.mat.emissive.setRGB(0, 0, 0)
        if (hit) {
          s.mat.color.lerp(hit.color, Math.min(0.7, 0.6 * k))
          s.mat.emissive.copy(hit.color).multiplyScalar(0.035 * k)
        }
        if (gain) s.mat.color.multiply(gain)
        if (hit && k <= 0) this.hits.delete(c.id)
        this.released.delete(c.id)
      }
      // The card is as wide as the art it shows; the shadow caster and the relief follow whichever view dominates.
      s.bu.uBack.value = s.back
      s.bu.uLow.value += ((this.low.has(c.id) ? 1 : 0) - s.bu.uLow.value) * Math.min(1, dt * 4)
      if (s.loaded) s.mesh.scale.x = c.height * (s.mapB ? THREE.MathUtils.lerp(s.aspect, s.aspectB, s.back) : s.aspect)
      const showB = !!s.mapB && s.back > 0.5
      const nm = (showB ? s.normalB : s.normal) ?? null
      if (s.mat.normalMap !== nm) s.mat.normalMap = nm
      s.depth.map = (showB ? s.mapB : s.map) ?? null
    }
    this.contacts.settle()
    this.updateRing(dt)
  }
  // The ring fades off the last actor before it shows on the next, so it never jumps across the ground.
  private updateRing(dt: number) {
    const want = !this.suppressTurnRing && this.turn && this.items.has(this.turn) && !this.offstage.has(this.turn) ? this.turn : null
    if (this.ringAt !== want) {
      this.ringOn = Math.max(0, this.ringOn - dt * 6)
      if (this.ringOn === 0) this.ringAt = want
    } else this.ringOn = Math.min(1, this.ringOn + dt * 4)
    const s = this.ringAt ? this.items.get(this.ringAt) : undefined
    this.ring.visible = !!s && this.ringOn > 0
    if (!s) return
    this.ringT += dt
    const c = s.cast
    const r = Math.max(0.56, 0.32 + c.height * 0.16)
    this.ring.position.set(c.x, (c.y ?? 0) + 0.03, c.z)
    if (this.drape) {
      const laid = `${c.x},${c.y ?? 0},${c.z},${r}`
      if (laid !== this.ringLaid) this.drape.lay(this.ring, c, r)
      this.ringLaid = laid
      this.ring.material.uniforms.uHalf.value = r * (0.94 + 0.06 * this.ringOn)
    } else this.ring.scale.setScalar(r * (0.94 + 0.06 * this.ringOn))
    this.ring.material.uniforms.uTime.value = this.ringT
    this.ring.material.uniforms.uOn.value = this.ringOn * 0.92
  }
  // Whether a hit at this uv on a cast member's card lands on the painted figure (for picking).
  opaqueAt(id: string, uv: { x: number; y: number }) {
    const s = this.items.get(id)
    const m = s && (s.back > 0.5 && s.maskB ? s.maskB : s.mask)
    if (!m) return true
    const x = Math.min(m.w - 1, Math.max(0, Math.floor(uv.x * m.w)))
    const y = Math.min(m.h - 1, Math.max(0, Math.floor((1 - uv.y) * m.h)))
    return m.inside[y * m.w + x] === 1
  }
  // World-space point just above the head, where a speech bubble anchors.
  head(id: string, out = new THREE.Vector3()) {
    const s = this.items.get(id)
    if (!s) return null
    const long = bodyPoints(s.cast)?.[0]
    if (long) return out.set(long[0], long[1] + s.cast.height * 0.2, long[2])
    return out.set(s.cast.x, s.cast.height * 1.04, s.cast.z)
  }
  reset() {
    for (const s of this.items.values()) {
      s.yaw = null
      s.side = null
    }
  }
  dispose() {
    this.disposed = true
    this.contacts.dispose()
    for (const s of this.items.values()) {
      s.mesh.geometry.dispose()
      s.mat.dispose()
      s.depth.dispose()
      for (const t of [s.map, s.normal, s.mapB, s.normalB]) {
        if (!t) continue
        if (t instanceof THREE.CanvasTexture && t.image instanceof HTMLCanvasElement) {
          t.image.width = 0
          t.image.height = 0
        }
        t.dispose()
      }
    }
    this.ring.geometry.dispose()
    this.ring.material.dispose()
    this.items.clear()
  }
}
