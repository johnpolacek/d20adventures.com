import * as T from "three"
import { disposePropObject } from "../hand-props"
import { rigFor } from "./ik"
import { brass, edge, grain, hide, ivory, parts, sigil, v } from "./gear-parts"
import type { HandGear } from "./fight"

export const armors = {
  "leather-armor": "Leather", "studded-leather-armor": "Studded leather", "chain-shirt": "Chain shirt",
  "chain-mail": "Chain mail", breastplate: "Breastplate",
}
export type Armor = keyof typeof armors
export const cloaks = { "cloak-of-protection": "Protection", "cloak-of-elvenkind": "Elvenkind", "cloak-of-displacement": "Displacement", "cloak-of-invisibility": "Invisibility" }
export const amulets = { "amulet-of-health": "Health", "amulet-of-the-planes": "The planes", "amulet-of-proof-against-detection-and-location": "Proof against detection" }
export const shields = { round: "Round", kite: "Kite", heater: "Heater" }
export type Outfit = {
  armor?: string
  back?: "pack" | "quiver" | "both"
  // "wood" is a plain one, for those who own nothing finer (kits.ts).
  shieldStyle?: keyof typeof shields | "wood"
  cloak?: keyof typeof cloaks
  amulet?: keyof typeof amulets
  enchanted?: Record<string, string>
}

// Measure the clothed body in its bind pose. Sample the front and back separately,
// since a cloak or a rigid quiver can extend much farther back than the rib cage.
function tailor(root: T.Object3D, hip: T.Vector3, shoulders: T.Vector3, width: number, bones: T.Bone[]) {
  const length = shoulders.y - hip.y
  const samples = Array.from({ length: 10 }, () => ({ weights: [0, 0, 0, 0], front: [] as number[], back: [] as number[], side: [] as number[] }))
  const point = v()
  root.traverse(o => {
    if (!(o instanceof T.SkinnedMesh)) return
    const { position, skinIndex, skinWeight } = o.geometry.attributes
    const count = position.count
    const slots = o.skeleton.bones.map((bone: T.Bone) => bones.indexOf(bone))
    for (let i = 0; i < count; i += Math.max(1, Math.floor(count / 22000))) {
      o.getVertexPosition(i, point).applyMatrix4(o.matrixWorld)
      const t = (point.y - hip.y) / length
      const row = samples[Math.round(t * 8)]
      if (!row) continue
      const x = Math.abs(point.x - T.MathUtils.lerp(hip.x, shoulders.x, t))
      const z = point.z - T.MathUtils.lerp(hip.z, shoulders.z, t)
      if (x < width * 0.79 && z > 0 && skinIndex && skinWeight) {
        for (let k = 0; k < 4; k++) {
          const slot = slots[skinIndex.getComponent(i, k)]
          if (slot >= 0) row.weights[slot] += skinWeight.getComponent(i, k)
        }
      }
      if (x < width * 0.68) (z > 0 ? row.front : row.back).push(Math.abs(z))
      if (x < width * 1.08 && Math.abs(z) < width * 0.55) row.side.push(x)
    }
  })
  const quantile = (a: number[], base: number, max: number) =>
    T.MathUtils.clamp(a.sort((x, y) => x - y)[Math.floor(a.length * 0.96)] ?? width * base, width * base, width * max)
  // Average actual skin weights per band. Short torsos can stay hip-bound
  // almost to the sternum while a taller figure bends from the waist.
  const weights = samples.map(({ weights }, i) => {
    const total = weights.reduce((a, b) => a + b)
    return weights.map((w, k) => total ? w / total : Number(k === Math.round(Math.min(i / 8, 1) * (bones.length - 1))))
  })
  const influence = (y: number) => {
    const f = T.MathUtils.clamp((y - hip.y) * 8 / length, 0, 8.99)
    const i = Math.floor(f)
    return weights[i].map((w, k) => T.MathUtils.lerp(w, weights[i + 1][k], f - i))
  }
  const rows = samples.map((s, i) => ({
    front: quantile(s.front, 0.56, 1.36) + 0.028,
    back: quantile(s.back, 0.48, 1.13) + 0.014,
    side: quantile(s.side, 0.79, i > 5 ? 0.98 : 1.08) + 0.014,
  }))
  const profile = (t: number, angle: number, extra = 0) => {
    const f = T.MathUtils.clamp(t * 8, 0, 8.99)
    const i = Math.floor(f)
    const radius = (key: keyof typeof rows[number]) => T.MathUtils.lerp(rows[i][key], rows[i + 1][key], f - i)
    const center = hip.clone().lerp(shoulders, t)
    const sin = Math.sin(angle), cos = Math.cos(angle)
    const square = (x: number) => Math.sign(x) * Math.abs(x) ** 0.83
    const neck = T.MathUtils.smoothstep(t, 0.94, 1.17)
    center.x += square(sin) * (radius("side") * (1 - neck * 0.42) + extra)
    center.z += square(cos) * (radius(cos > 0 ? "front" : "back") * (1 - neck * 0.18) + extra)
    return center
  }
  return { width, length, profile, hip, shoulders, influence }
}
type Fit = ReturnType<typeof tailor>

// A continuous tailored surface. Duplicating the seam lets the mail pattern wrap without stretching.
function surface(cols: number, rows: number, at: (u: number, t: number) => T.Vector3) {
  const positions: number[] = [], uv: number[] = [], index: number[] = []
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const u = i / cols, t = j / rows
    positions.push(...at(u, t).toArray())
    uv.push(u, t)
    if (j && i) {
      const k = j * (cols + 1) + i
      index.push(k - cols - 2, k - cols - 1, k, k - cols - 2, k, k - 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3))
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function textile(mail: boolean, studs: boolean) {
  if (typeof document === "undefined") return null
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = 256
  const c = canvas.getContext("2d")!
  c.fillStyle = mail ? "#53585d" : "#af9073"
  c.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 9200; i++) {
    c.fillStyle = i % 2 ? "#ffffff16" : "#160d0830"
    c.fillRect(i * 71.31 % 256, (i * 31.77 + i * i * 0.001) % 256, 1.3, 1.7)
  }
  const n = mail ? 8 : 2, step = 256 / n
  for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
    const x = (i + (j % 2) * 0.5) * step, y = j * step
    if (mail) {
      for (const [offset, color] of [[3, "#171e25"], [0, "#aab5bf"], [-2, "#e9e1cf"]] as const) {
        c.beginPath()
        c.ellipse(x, y + offset, 14, 20, j % 2 ? 0.46 : -0.46, 0, 2 * Math.PI)
        c.strokeStyle = color
        c.lineWidth = offset === -2 ? 1.6 : 5
        c.stroke()
      }
    } else if (studs) {
      const gradient = c.createRadialGradient(x - 4, y - 5, 1, x, y, 15)
      gradient.addColorStop(0, "#fff4c2")
      gradient.addColorStop(0.63, "#d7a154")
      gradient.addColorStop(1, "#25160c")
      c.fillStyle = gradient
      c.beginPath()
      c.arc(x, y, 15, 0, 2 * Math.PI)
      c.fill()
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(mail ? 7 : 6, mail ? 3 : 2.5)
  map.anisotropy = 4
  return map
}

function cuirass(fit: Fit, id: Armor, enchanted: boolean) {
  const p = parts("outfit:armor")
  const mail = id === "chain-shirt" || id === "chain-mail", plate = id === "breastplate"
  const start = id === "chain-mail" ? -0.14 : id === "chain-shirt" ? 0.13 : 0.25
  const point = (angle: number, t: number, margin = 0) => {
    const collar = 1.07 - 0.14 * Math.cos(angle) ** 4
    return fit.profile(T.MathUtils.lerp(start, collar, t), angle, margin)
  }
  const trim = (at: number, r: number, color: string) => p.wire(Array.from({ length: 49 }, (_, i) =>
    point((i / 24 - 1) * Math.PI, at, 0.002).toArray()), r, color)
  trim(1, 0.011, edge)
  trim(0.986, 0.005, brass)
  trim(0, 0.01, plate ? brass : edge)
  const belt = id === "chain-mail" ? 0.37 : 0.12
  trim(belt, 0.022, edge)
  trim(belt + 0.031, 0.004, hide)
  const buckle = point(0, belt, 0.023)
  p.box([0.068, 0.047, 0.009], buckle.toArray(), brass)
  p.box([0.046, 0.027, 0.01], buckle.add(v(0, 0, 0.002)).toArray(), edge)
  for (const s of [-1, 1]) {
    if (!mail) p.wire(Array.from({ length: 16 }, (_, i) => point(s * (0.44 + 0.31 * i / 15), i / 15, 0.002).toArray()), 0.004, plate ? brass : edge)
    for (const t of [0.44, 0.68, 0.9]) p.stone(0.009, point(0.95 * s, t, 0.003).toArray(), brass)
  }
  for (const s of [-1, 1]) {
    const shoulder = fit.profile(1, 0.8 * s)
    const over = fit.profile(1, Math.PI * 0.5 * s)
    const behind = fit.profile(1, Math.PI - 0.8 * s)
    const strap = [point(s * 0.74, 0.92, 0.008), shoulder, over, behind, point(s * (Math.PI - 0.72), 0.87)]
    for (const pt of [shoulder, behind, over]) {
      pt.x = fit.shoulders.x + s * fit.width * 0.69
      pt.y += fit.width * (pt === over ? 0.37 : 0.12)
    }
    p.wire(strap.map(pt => pt.toArray()), 0.015, edge)
    p.stone(0.013, strap[0].toArray(), brass)
  }
  if (plate || enchanted) sigil(p, point(0, 0.61, 0.009).toArray(), fit.length * 0.13, enchanted ? "+#6fddff" : brass)
  const group = p.finish()
  const map = plate ? grain() : textile(mail, id === "studded-leather-armor")
  const mat = new T.MeshStandardMaterial({ color: plate ? "#87949e" : mail ? "#89939f" : "#804826",
    roughness: plate ? 0.33 : 0.68, metalness: plate ? 0.8 : mail ? 0.6 : 0.04, side: T.DoubleSide,
    map, bumpMap: map, bumpScale: mail ? 0.002 : 0.0007 })
  group.add(new T.Mesh(surface(48, 24, (u, t) => point((2 * u - 1) * Math.PI, t)), mat))
  return group
}

function mantle(fit: Fit, cloak: keyof typeof cloaks) {
  const color = { "cloak-of-protection": "#732939", "cloak-of-elvenkind": "#204a3b", "cloak-of-displacement": "#453766", "cloak-of-invisibility": "#244560" }[cloak]
  const point = (u: number, t: number) => {
    const x = u * 2 - 1
    const pt = fit.profile(1 - Math.min(t * 3, 0.8), Math.PI - x * 1.22, 0.025)
    pt.x = fit.shoulders.x + fit.width * x * (1.02 + 0.67 * t)
    pt.y = fit.shoulders.y + 0.012 - t * (fit.length + fit.width * 2.95) + 0.05 * x * x
    pt.z = Math.min(pt.z, fit.shoulders.z - fit.width * (0.97 - x * x * 0.45)) - t * 0.16 - 0.021 * Math.cos(x * 18 + t * 1.5)
    return pt
  }
  const p = parts("outfit:cloak")
  const hem = { "cloak-of-protection": brass, "cloak-of-elvenkind": "#9cb570", "cloak-of-displacement": "+#9d78d4", "cloak-of-invisibility": "+#62a3b9" }[cloak]
  for (let i = -2; i <= 2; i++) sigil(p, point(0.5 + i * 0.175, 0.898).add(v(0, 0, -0.006)).toArray(), fit.width * 0.16, hem)
  for (const x of [0.02, 0.98]) p.wire(Array.from({ length: 18 }, (_, i) => point(x, i / 17).toArray()), 0.005, brass)
  p.wire(Array.from({ length: 36 }, (_, i) => point(i / 35, 0.975).toArray()), 0.006, hem)
  const group = p.finish()
  const weave = grain()
  weave.repeat.set(2, 4)
  group.add(new T.Mesh(surface(36, 18, point), new T.MeshStandardMaterial({ color, map: weave, bumpMap: weave, bumpScale: 0.0008, roughness: 0.86, side: T.DoubleSide })))
  return group
}

function baggage(fit: Fit, pack: boolean, both: boolean) {
  const p = parts(pack ? "outfit:pack" : "outfit:quiver")
  if (pack) {
    p.box([0.32, 0.37, 0.16], [0, 0, 0], hide, 0.044)
    p.box([0.33, 0.15, 0.05], [0, 0.105, -0.071], edge, 0.023)
    p.box([0.22, 0.13, 0.05], [0, -0.07, -0.084], "#985932", 0.015)
    p.rod(0.065, 0.41, [0, 0.218, 0], "#747057", Math.PI / 2)
    for (const sign of [-1, 1]) {
      const spiral: [number, number, number][] = []
      for (let i = 0; i <= 44; i++) {
        const r = i * 0.00131
        spiral.push([sign * 0.206, 0.218 + r * Math.cos(i * 0.45), r * Math.sin(i * 0.45)])
      }
      p.wire(spiral, 0.003, "#474330")
    }
    p.box([0.235, 0.052, 0.018], [0, -0.035, -0.11], edge, 0.008)
    p.box([0.028, 0.057, 0.014], [0, -0.057, -0.123], hide)
    p.stone(0.009, [0, -0.07, -0.132], brass)
    for (const y of [-0.124, 0.056]) p.wire([[-0.09, y, -0.115], [0, y - 0.008, -0.12], [0.09, y, -0.115]], 0.002, "#c29564")
    for (const s of [-1, 1]) {
      p.wire([[s * 0.104, 0.16, 0.06], [s * 0.121, 0.21, 0.177], [s * 0.15, 0.17, 0.235], [s * 0.127, -0.092, 0.16], [s * 0.1, -0.145, 0.05]], 0.017, edge)
      p.box([0.029, 0.34, 0.012], [s * 0.106, 0, -0.104], edge)
      p.box([0.043, 0.047, 0.015], [s * 0.106, 0.034, -0.115], brass)
      p.box([0.025, 0.029, 0.015], [s * 0.106, 0.033, -0.118], edge)
      p.box([0.006, 0.023, 0.015], [s * 0.106, 0.037, -0.123], brass)
      p.rod(0.069, 0.028, [s * 0.106, 0.218, 0], edge, Math.PI / 2)
    }
  } else {
    p.rod(0.055, 0.48, [0, 0, 0], hide, 0, 0.075)
    for (const y of [-0.22, 0.208, 0.232]) p.rod(y < 0 ? 0.06 : 0.079, 0.015, [0, y, 0], brass)
    for (let i = 0; i < 8; i++) {
      const x = Math.sin(i * 2.4) * 0.046, z = Math.cos(i * 2.4) * 0.04, y = 0.321 + 0.024 * (i % 3)
      p.rod(0.004, 0.21, [x, y, z], ivory)
      p.stone(0.013, [x, y + 0.044, z], i % 2 ? "#a94c39" : ivory, 3.8)
    }
  }
  const g = p.finish()
  g.position.copy(fit.profile(0.6, Math.PI, pack ? 0.084 : 0.068))
  g.scale.setScalar(T.MathUtils.clamp(fit.width / 0.17, 0.68, 1.15))
  if (!pack) {
    g.position.x -= fit.width * (both ? 1.18 : 0.5)
    g.rotation.z = both ? 0.21 : 0.55
  }
  return g
}

// Build only when a slot changes. Bind the trim and cloth to the body’s spine,
// leaving the source skin, its materials and the character's collision shape untouched.
export function outfit(root: T.Group) {
  const rig = rigFor(root)
  const hips = rig.torso.get("hips"), chest = rig.torso.get("chest"), spine = rig.torso.get("spine")
  const l = rig.limbs.get("armL"), r = rig.limbs.get("armR")
  if (!hips || !chest || !spine || !l || !r) return
  root.updateWorldMatrix(true, true)
  const hip = hips.getWorldPosition(v()), left = l.upper.getWorldPosition(v()), right = r.upper.getWorldPosition(v())
  const width = left.distanceTo(right) * 0.5
  const mid = left.lerp(right, 0.5)
  if (width < 0.04 || mid.y - hip.y < 0.08) return
  const bones = [...new Set([hips, spine, rig.bones.get("Spine1") ?? spine, chest])] as T.Bone[]
  const fit = tailor(root, hip, mid, width, bones)
  const inverses = bones.map(b => b.matrixWorld.clone().invert())
  const skeleton = new T.Skeleton(bones, inverses)
  const layer = new T.Group()
  layer.name = "outfit"
  const back = new T.Group()
  back.name = "outfit:socket"
  chest.attach(back)
  root.add(layer)
  function skin(group: T.Group) {
    const result = new T.Group()
    result.name = group.name
    for (const o of group.children) {
      if (!(o instanceof T.Mesh)) continue
      const g = o.geometry, pos = g.attributes.position
      const indices: number[] = [], weights: number[] = []
      for (let i = 0; i < pos.count; i++) {
        indices.push(0, 1, 2, bones.length - 1)
        weights.push(...fit.influence(pos.getY(i)))
      }
      g.setAttribute("skinIndex", new T.Uint16BufferAttribute(indices, 4))
      g.setAttribute("skinWeight", new T.Float32BufferAttribute(weights, 4))
      const mesh = new T.SkinnedMesh(g, o.material)
      mesh.bind(skeleton, new T.Matrix4())
      mesh.frustumCulled = false
      mesh.receiveShadow = mesh.castShadow = true
      result.add(mesh)
    }
    layer.add(result)
  }
  const clear = () => {
    for (const node of [layer, back]) for (const child of [...node.children]) disposePropObject(child)
  }
  let key = ""
  return {
    equip(gear: HandGear) {
      const { armor, back: bag, cloak, amulet, enchanted } = gear
      const magic = !!(armor && enchanted?.[armor])
      const next = [armor, bag, cloak, amulet, magic].join("/")
      if (key === next) return
      key = next
      clear()
      if (armor && Object.hasOwn(armors, armor)) skin(cuirass(fit, armor as Armor, magic))
      if (cloak) skin(mantle(fit, cloak))
      if (bag === "pack" || bag === "both") back.add(baggage(fit, true, false))
      // Thalbern has a skinned quiver and a dedicated socket for the bow laid beside it.
      if ((bag === "quiver" || bag === "both") && !rig.bones.has("BowStow")) back.add(baggage(fit, false, bag === "both"))
      if (amulet) {
        const p = parts("outfit:amulet")
        const color = amulet === "amulet-of-health" ? "+#f74b57" : amulet === "amulet-of-the-planes" ? "+#6ddaff" : "+#94f68e"
        const pendant = fit.profile(0.76, 0, 0.033)
        for (const s of [-1, 1]) p.wire(Array.from({ length: 12 }, (_, i) => fit.profile(0.76 + i * 0.032, s * i * 0.086, 0.027).toArray()), 0.0035, brass)
        p.ring(0.029, 0.005, pendant.toArray(), brass, 1.28)
        p.stone(0.026, pendant.toArray(), color, 1.3)
        skin(p.finish())
      }
    },
    dispose() {
      clear()
      back.removeFromParent()
      layer.removeFromParent()
      skeleton.dispose()
    },
  }
}
