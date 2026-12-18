import * as T from "three"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js"

// Small fitted parts share one draw per finish. All distances are metres in socket space.
export const brass = "#b88945", hide = "#653d26", edge = "#38231b", ivory = "#ead8a6", iron = "#62717b", ink = "#202333"
export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export type Point = [number, number, number]
// The grain is fixed to the surface, even while the character or camera moves.
// Share the pixels. Each attachment owns the lifetime of its GPU texture.
let pixels: Uint8Array | undefined
export function grain() {
  const n = 128
  if (!pixels) {
    pixels = new Uint8Array(n * n * 4)
    let seed = 7317
    const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296
    const lattice = new Float32Array(16 * 16).map(random)
    const cell = (x: number, y: number) => lattice[(x & 15) + 16 * (y & 15)]
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const a = x >> 3, b = y >> 3
      const band = (j: number) => T.MathUtils.lerp(cell(a, j), cell(a + 1, j), (x & 7) / 8)
      const rough = T.MathUtils.lerp(band(b), band(b + 1), (y & 7) / 8)
      const shade = Math.floor(125 + 61 * rough + 69 * random())
      pixels.set([shade, shade, shade, 255], (y * n + x) * 4)
    }
  }
  const map = new T.DataTexture(pixels, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}
export function parts(name: string) {
  const groups = new Map<string, T.BufferGeometry[]>()
  function add(g: T.BufferGeometry, color: string, at: Point, rotation: Point = [0, 0, 0]) {
    g.rotateX(rotation[0]).rotateY(rotation[1]).rotateZ(rotation[2]).translate(...at)
    if (!groups.has(color)) groups.set(color, [])
    groups.get(color)!.push(g.index ? g.toNonIndexed() : g)
  }
  function box(size: Point, at: Point, color: string, radius = 0.003, rot?: Point) {
    add(new RoundedBoxGeometry(...size, 1, radius), color, at, rot)
  }
  function rod(r: number, h: number, at: Point, color: string, angle = 0, end = r) {
    add(new T.CylinderGeometry(end, r, h, 12), color, at, [0, 0, angle])
  }
  function wire(points: Point[], r: number, color: string) {
    add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => v(...p))), Math.max(8, points.length * 2), r, 5), color, [0, 0, 0])
  }
  function ring(r: number, w: number, at: Point, color: string, sy = 1) {
    add(new T.TorusGeometry(r, w, 6, 24).scale(1, sy, 1), color, at)
  }
  function stone(r: number, at: Point, color: string, sy = 1) {
    add(new T.OctahedronGeometry(r).scale(1, sy, 0.7), color, at)
  }
  function finish() {
    const group = new T.Group()
    group.name = name
    let grainMap: T.DataTexture | undefined
    for (const [key, list] of groups) {
      const lit = key.startsWith("+")
      const color = lit ? key.slice(1) : key
      const metal = color === brass || color === iron
      const material = new T.MeshStandardMaterial({ color, metalness: metal ? 0.78 : 0.07, roughness: metal ? 0.37 : 0.72,
        emissive: lit ? color : 0, emissiveIntensity: lit ? 1.45 : 0, side: T.DoubleSide })
      if (color === "#ad1532") {
        material.roughness = 0.19
        material.emissive.setHex(0x520819)
      } else if (!lit && !name.startsWith("magic:")) {
        grainMap ??= grain()
        material.map = material.bumpMap = grainMap
        material.bumpScale = metal ? 0.0004 : 0.001
      }
      const mesh = new T.Mesh(mergeGeometries(list), material)
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
    }
    return group
  }
  return { add, box, wire, ring, stone, rod, finish }
}

// The two open diamonds and stem are repeated in the trim of enchanted pieces.
export function sigil(p: ReturnType<typeof parts>, at: Point, size: number, color: string) {
  const [x, y, z] = at
  for (const side of [-1, 1]) {
    p.wire([[x, y - size, z], [x + side * size * 0.48, y, z], [x, y + size, z]], size * 0.075, color)
  }
  p.rod(size * 0.07, size * 2.65, at, color)
  p.stone(size * 0.22, [x, y, z], color, 1.4)
}
