import * as THREE from "three"

// A set's walls and goods are drawn material by material, not nearest first, so a dear surface is often lit in full and
// then covered by a wall. Laying down the depth of the broad ones first, in a draw or two, leaves little but what shows
// to be lit. The picture is the same: the real surfaces still write their own depth, a hair in front of this one.

const CODE: Record<string, string> = { MeshStandardMaterial: "physical", MeshPhysicalMaterial: "physical", MeshBasicMaterial: "basic", MeshLambertMaterial: "lambert" }
// A surface whose own shader moves its points, or cuts holes, is not where its triangles say it is.
const MOVES = /\b(?:transformed|mvPosition|gl_Position)\b(?:\.\w+)?\s*[-+*/]?=(?!=)/
const CUTS = /\bdiscard\b/

const still = new WeakMap<THREE.Material, boolean>()
function staysPut(m: THREE.Material, renderer: THREE.WebGLRenderer) {
  const known = still.get(m)
  if (known !== undefined) return known
  const ok = asBuilt(m, renderer)
  still.set(m, ok)
  return ok
}
function asBuilt(m: THREE.Material, renderer: THREE.WebGLRenderer) {
  const lib = THREE.ShaderLib[CODE[m.type] as keyof typeof THREE.ShaderLib]
  if (!lib) return false
  // The patches run once on a copy of three's code, before its includes are filled in, so all that shows is theirs.
  const s = { name: m.type, uniforms: THREE.UniformsUtils.clone(lib.uniforms), vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader }
  m.onBeforeCompile(s as unknown as THREE.WebGLProgramParametersWithUniforms, renderer)
  return !MOVES.test(s.vertexShader) && !CUTS.test(s.fragmentShader)
}

const whole = (m: THREE.Material) =>
  m.visible && !m.transparent && m.depthWrite && m.depthTest && m.colorWrite && !m.polygonOffset && !(m.alphaTest > 0) && !m.alphaToCoverage && !m.alphaHash &&
  !m.clippingPlanes?.length && !(m as THREE.MeshStandardMaterial).displacementMap && !(m as THREE.MeshStandardMaterial).wireframe

/**
 * Gives every surface that is as solid as its triangles one of the `plain` finishes, for a drawing whose depth alone is
 * read, and returns what gives them their own back. The set may not be dressed yet, and the dressing can change a
 * finish, so nothing found here is kept. The finishes are the caller's to dispose of.
 */
export function inPlain(root: THREE.Object3D, renderer: THREE.WebGLRenderer, plain: Map<THREE.Side, THREE.Material>) {
  const solid = new Map<THREE.Material, boolean>()
  const was: [THREE.Mesh, THREE.Material][] = []
  root.traverseVisible((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || Array.isArray(mesh.material)) return
    const m = mesh.material
    if (!solid.has(m)) solid.set(m, whole(m) && asBuilt(m, renderer))
    if (!solid.get(m)) return
    if (!plain.has(m.side)) plain.set(m.side, new THREE.MeshBasicMaterial({ name: "plain", side: m.side, fog: false, toneMapped: false }))
    was.push([mesh, m])
    mesh.material = plain.get(m.side)!
  })
  return () => {
    for (const [mesh, m] of was) mesh.material = m
  }
}

// The broadest faces of the whole set, up to this many. A beam's side hides what is behind it, and its bevels hide nothing.
const TRIANGLES = 35_000

type Held = { from: THREE.Mesh; geometry: THREE.BufferGeometry; side: THREE.Side; batch: THREE.BatchedMesh; id: number; at: THREE.Matrix4; shown: boolean }

/** The corners of every triangle, and how much each hides. Null when the geometry has left the CPU. */
function bare(mesh: THREE.Mesh) {
  const { index, attributes: { position } } = mesh.geometry
  if (!position?.array || (index && !index.array)) return null
  const count = Math.floor((index ? index.count : position.count) / 3)
  const corners = new Float32Array(count * 9)
  const worth = new Float32Array(count)
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const [a, b, c] = v
  let area = 0
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) {
      const at = i * 3 + k
      v[k].fromBufferAttribute(position as THREE.BufferAttribute, index ? index.getX(at) : at).toArray(corners, at * 3)
      v[k].applyMatrix4(mesh.matrixWorld)
    }
    const n = c.sub(b).cross(a.sub(b))
    const size = n.length() / 2
    area += size
    // From where anyone stands, a wall hides more than a roof or a floor.
    worth[i] = size ? size * (0.25 + 0.75 * Math.hypot(n.x, n.z) / (size * 2)) : 0
  }
  return { mesh, corners, worth, area }
}

/** The corners of the faces worth at least this much. */
function broad({ corners, worth }: { corners: Float32Array; worth: Float32Array }, least: number) {
  const out = new Float32Array(worth.reduce((n, w) => n + (w > least ? 9 : 0), 0))
  let at = 0
  for (let i = 0; i < worth.length; i++) {
    if (!(worth[i] > least)) continue
    out.set(corners.subarray(i * 9, i * 9 + 9), at)
    at += 9
  }
  return out
}

export class DepthFirst {
  private readonly scene = new THREE.Scene()
  private readonly held: Held[] = []
  private root: THREE.Object3D | null = null

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly most = TRIANGLES) {
    this.scene.matrixWorldAutoUpdate = false
  }

  get size() {
    return this.held.length
  }

  /** Orders the set's plain surfaces and copies their broad faces, once: their own points leave the CPU when they are first drawn. */
  hold(root: THREE.Object3D) {
    if (this.root) return
    this.root = root
    root.updateMatrixWorld()
    const found: NonNullable<ReturnType<typeof bare>>[] = []
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || (mesh as unknown as THREE.BatchedMesh).isBatchedMesh) return
      if (Array.isArray(mesh.material) || mesh.geometry.morphAttributes.position || !whole(mesh.material) || !staysPut(mesh.material, this.renderer)) return
      const { start, count } = mesh.geometry.drawRange
      // A mirrored mesh shows its other side, which one draw for many cannot tell apart.
      if (start !== 0 || count !== Infinity || mesh.matrixWorld.determinant() <= 0) return
      const b = bare(mesh)
      if (b?.worth.length) found.push(b)
    })
    // Drawn after the people, small things before large, so a wall or a floor is lit only where nothing stands before it.
    found.sort((a, b) => a.area - b.area)
    for (const [i, { mesh }] of found.entries()) if (mesh.renderOrder === 0) mesh.renderOrder = (i + 1) / found.length
    const all = new Float32Array(found.reduce((n, f) => n + f.worth.length, 0))
    found.reduce((at, f) => (all.set(f.worth, at), at + f.worth.length), 0)
    all.sort()
    const least = all.length > this.most ? all[all.length - this.most - 1] : 0
    const sides = new Map<THREE.Side, { mesh: THREE.Mesh; corners: Float32Array }[]>()
    for (const f of found) {
      const corners = broad(f, least)
      if (!corners.length) continue
      const { side } = f.mesh.material as THREE.Material
      sides.set(side, [...(sides.get(side) ?? []), { mesh: f.mesh, corners }])
    }
    for (const [side, list] of sides) {
      const material = new THREE.MeshBasicMaterial({ name: "depth-first", side, colorWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 32 })
      const batch = new THREE.BatchedMesh(list.length, list.reduce((n, f) => n + f.corners.length / 3, 0), 0, material)
      batch.name = "depth-first"
      batch.sortObjects = batch.frustumCulled = false
      for (const { mesh, corners } of list) {
        const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(corners, 3))
        const id = batch.addInstance(batch.addGeometry(geometry))
        batch.setMatrixAt(id, mesh.matrixWorld)
        this.held.push({ from: mesh, geometry: mesh.geometry, side, batch, id, at: mesh.matrixWorld.clone(), shown: true })
      }
      this.scene.add(batch)
    }
  }

  /** Into the target now bound, whose depth is clear. */
  render(camera: THREE.Camera) {
    for (const h of this.held) {
      const { from, batch, id, at } = h
      const shown = this.shows(h, camera)
      if (shown !== h.shown) batch.setVisibleAt(id, (h.shown = shown))
      if (!shown) continue
      from.updateWorldMatrix(true, false)
      if (!at.equals(from.matrixWorld)) batch.setMatrixAt(id, at.copy(from.matrixWorld))
    }
    this.renderer.render(this.scene, camera)
  }

  dispose() {
    for (const batch of this.scene.children as THREE.BatchedMesh[]) {
      batch.dispose()
      ;(batch.material as THREE.Material).dispose()
    }
    this.scene.clear()
    this.held.length = 0
  }

  private shows({ from, geometry, side }: Held, camera: THREE.Camera) {
    const m = from.material
    if (Array.isArray(m) || from.geometry !== geometry || m.side !== side || !from.layers.test(camera.layers) || !whole(m) || !staysPut(m, this.renderer)) return false
    let top: THREE.Object3D = from
    for (; top.visible && top !== this.root && top.parent; top = top.parent);
    return top === this.root && top.visible
  }
}
