// A weapon hung on a figure that was not modelled with it: a mace through a loop on Reinhard's belt, and a shortsword in
// a sheath at Silas's hip. Each is a piece of its own, carried by the hips, so it can come away in the hand and leave its
// loop or its sheath behind. kits.ts says who wears what and where.
//
// A sheath is built about the blade it is for, so a curved sword gets a curved one. And what a figure was modelled
// holding can be cut loose of its skin here, to hang in a sheath or to be swung as its own.

import * as THREE from "three"
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js"
import type { WeaponId } from "./armory"
import type { Hung, Place } from "./kits"
import { weaponModel } from "./weapon-model"

type Point = [number, number, number]
// A blade cut across: how far up the weapon, and its extent each way there.
export interface Slice {
  y: number
  x: [number, number]
  z: [number, number]
}

const straight = (from: number, to: number, wide: number, thick: number): Slice[] =>
  [0, 0.35, 0.7, 0.88, 1].map((t) => {
    const w = wide * (t < 0.7 ? 1 - 0.15 * (t / 0.7) : 0.85 - 0.7 * ((t - 0.7) / 0.3) ** 1.6)
    return { y: from + (to - from) * t, x: [-w, w], z: [-thick, thick] }
  })
// The stock blades, from the guard to the point (weapons.ts, asset-library/props), in the grip's own space.
const BLADES: Partial<Record<WeaponId, Slice[]>> = {
  longsword: straight(0.1, 0.874, 0.025, 0.004),
  shortsword: straight(0.073, 0.63, 0.025, 0.004),
  rapier: straight(0.135, 0.98, 0.012, 0.005),
}
const dagger = (long: number) => straight(0.065, 0.062 + long, 0.019, 0.005)
// How far up the haft its loop is, for a weapon with no blade to sheathe: just under the head, which rests on it.
const LOOP: Partial<Record<WeaponId, { up: number; round: number }>> = {
  mace: { up: 0.33, round: 0.017 },
  club: { up: 0.17, round: 0.021 },
  handaxe: { up: 0.22, round: 0.017 },
  "light-hammer": { up: 0.2, round: 0.017 },
  warhammer: { up: 0.36, round: 0.017 },
}

const leather = () => new THREE.MeshStandardMaterial({ name: "sheath", color: "#33241a", roughness: 0.74, vertexColors: true })
const metal = () => new THREE.MeshStandardMaterial({ name: "sheath-metal", color: "#8d8b88", metalness: 0.9, roughness: 0.45 })

// A skin over rings of points, each going round the same way. Its first `dark` rings are black.
function loft(rings: Point[][], dark = 0) {
  const around = rings[0].length
  const index: number[] = []
  for (let i = 0; i < rings.length - 1; i++)
    for (let k = 0; k < around; k++) {
      const [a, b] = [i * around + k, i * around + ((k + 1) % around)]
      index.push(a, a + around, b, b, a + around, b + around)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute(rings.flat(2), 3))
  g.setAttribute("uv", new THREE.Float32BufferAttribute(rings.flatMap((r, i) => r.map((_, k) => [k / around, i / rings.length]).flat()), 2))
  g.setAttribute("color", new THREE.Float32BufferAttribute(rings.flatMap((r, i) => r.flatMap(() => Array(3).fill(i < dark ? 0 : 1))), 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

const AROUND = 14
/** A sheath about a blade, in the weapon's own space: leather, with metal at its mouth and its tip. */
export function sheath(blade: readonly Slice[]) {
  const group = new THREE.Group()
  group.name = "sheath"
  const [first, last] = [blade[0], blade[blade.length - 1]]
  const long = last.y - first.y
  // The blade at any height, between the slices on either side.
  const at = (y: number) => {
    const i = Math.max(0, Math.min(blade.length - 2, blade.findIndex((s) => s.y > y) - 1))
    const [a, b] = y >= last.y ? [blade[blade.length - 2], last] : [blade[i], blade[i + 1]]
    const t = THREE.MathUtils.clamp((y - a.y) / (b.y - a.y || 1), 0, 1)
    const mix = (p: readonly [number, number], q: readonly [number, number]) => [THREE.MathUtils.lerp(p[0], q[0], t), THREE.MathUtils.lerp(p[1], q[1], t)]
    return { x: mix(a.x, b.x), z: mix(a.z, b.z) }
  }
  // Leather stands off the blade, and metal off the leather.
  const ring = (y: number, off: number, share = 1): Point[] => {
    const { x, z } = at(y)
    const [cx, cz] = [(x[0] + x[1]) / 2, (z[0] + z[1]) / 2]
    const [w, d] = [(x[1] - x[0]) / 2 + off, Math.max((z[1] - z[0]) / 2, 0.004) + off]
    return Array.from({ length: AROUND }, (_, k) => {
      const a = (k / AROUND) * Math.PI * 2
      // Between an oval and a lozenge, as leather lies over two edges and a ridge.
      const r = 1 / (Math.abs(Math.cos(a)) ** 1.5 + Math.abs(Math.sin(a)) ** 1.5) ** (1 / 1.5)
      return [cx + Math.cos(a) * r * w * share, y, cz + Math.sin(a) * r * d * share]
    })
  }
  const between = (from: number, to: number, steps: number) => Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps)
  const end = last.y + 0.018
  // Black inside its mouth, which is seen when the blade is out.
  const body = loft([ring(first.y + 0.002, 0.007, 0.05), ring(first.y + 0.002, 0.007, 0.84), ring(first.y, 0.007, 0.86), ...between(first.y, last.y, 16).map((y) => ring(y, 0.007))], 2)
  const bands = [
    [ring(first.y, 0.007, 0.9), ring(first.y - 0.001, 0.0095), ring(first.y + 0.03, 0.0095), ring(first.y + 0.031, 0.006)],
    // The ring a strap goes through.
    [ring(first.y + long * 0.16, 0.006), ring(first.y + long * 0.16 + 0.001, 0.0095), ring(first.y + long * 0.16 + 0.011, 0.0095), ring(first.y + long * 0.16 + 0.012, 0.006)],
    [ring(last.y - long * 0.13, 0.006), ring(last.y - long * 0.13 + 0.001, 0.0095), ring(last.y - 0.01, 0.0095), ring(last.y, 0.009, 0.8), ring(last.y, 0.009, 0.05).map(([x, , z]): Point => [x, end, z])],
  ].map((rings) => loft(rings))
  group.add(new THREE.Mesh(body, leather()), new THREE.Mesh(mergeGeometries(bands), metal()))
  for (const g of bands) g.dispose()
  return group
}

// The loop on a belt that a haft goes through.
function loop({ up, round }: { up: number; round: number }) {
  const group = new THREE.Group()
  group.name = "sheath"
  const tall = 0.034
  const wall = new THREE.LatheGeometry([[round + 0.001, 0], [round + 0.006, 0.001], [round + 0.006, tall - 0.001], [round + 0.001, tall]].map(([x, y]) => new THREE.Vector2(x, y)), 18)
  // And the tab that holds it to the belt, on the side away from the way the weapon faces.
  const tab = new THREE.BoxGeometry(0.026, tall * 0.8, 0.05).translate(0, 0, -round - 0.022)
  const strap = leather()
  strap.vertexColors = false
  const made = mergeGeometries([wall.translate(0, -tall / 2, 0), tab])
  for (const g of [wall, tab]) g.dispose()
  group.add(new THREE.Mesh(made.translate(0, up, 0), strap))
  return group
}

/** What a figure was modelled holding, cut loose of its skin: a rigid mesh in the space of `into`, where it lies at rest. */
export function rigid(mesh: THREE.SkinnedMesh, start: number, count: number, into: THREE.Object3D) {
  const from = mesh.geometry
  const index = from.index as THREE.BufferAttribute
  const bone = from.attributes.skinIndex.getX(index.getX(start))
  const { skeleton, bindMatrix, bindMatrixInverse } = mesh
  into.updateWorldMatrix(true, false)
  const to = into.matrixWorld.clone().invert()
    .multiply(mesh.matrixWorld)
    .multiply(bindMatrixInverse)
    .multiply(skeleton.bones[bone].matrixWorld)
    .multiply(skeleton.boneInverses[bone])
    .multiply(bindMatrix)
  const kept = new Map<number, number>()
  const corners: number[] = []
  for (let i = start; i < start + count; i++) {
    const v = index.getX(i)
    if (!kept.has(v)) kept.set(v, kept.size)
    corners.push(kept.get(v) as number)
  }
  const geometry = new THREE.BufferGeometry()
  for (const name of ["position", "normal", "uv"]) {
    const source = from.attributes[name]
    if (!source) continue
    const size = name === "uv" ? 2 : 3
    const values = new Float32Array(kept.size * size)
    for (const [v, i] of kept) for (let k = 0; k < size; k++) values[i * size + k] = source.getComponent(v, k)
    geometry.setAttribute(name, new THREE.BufferAttribute(values, size))
  }
  geometry.setIndex(corners)
  geometry.applyMatrix4(to)
  if (geometry.attributes.normal) geometry.normalizeNormals()
  const made = new THREE.Mesh(geometry, (mesh.material as THREE.Material).clone())
  made.name = mesh.name
  return made
}

/** The blade of a weapon cut loose of a figure, past its guard, sliced from there to its point. */
export function slices(made: THREE.Mesh, steps = 14): Slice[] {
  const { index, attributes } = made.geometry
  const at = attributes.position
  const corner = (i: number) => (index ? index.getX(i) : i)
  const count = index?.count ?? at.count
  let [low, high] = [Infinity, -Infinity]
  for (let i = 0; i < at.count; i++) [low, high] = [Math.min(low, at.getY(i)), Math.max(high, at.getY(i))]
  // Cut through its triangles, since a light level has few corners and they are seldom abreast.
  const cuts = 40
  const spans = Array.from({ length: cuts }, (_, i) => ({ y: low + ((i + 0.5) / cuts) * (high - low), x: [Infinity, -Infinity] as [number, number], z: [Infinity, -Infinity] as [number, number] }))
  for (let t = 0; t < count; t += 3)
    for (let k = 0; k < 3; k++) {
      const [a, b] = [corner(t + k), corner(t + ((k + 1) % 3))]
      const [from, to] = [at.getY(a), at.getY(b)]
      for (const s of spans) {
        if (from === to || (s.y - from) * (s.y - to) > 0) continue
        const u = (s.y - from) / (to - from)
        const [x, z] = [THREE.MathUtils.lerp(at.getX(a), at.getX(b), u), THREE.MathUtils.lerp(at.getZ(a), at.getZ(b), u)]
        s.x = [Math.min(s.x[0], x), Math.max(s.x[1], x)]
        s.z = [Math.min(s.z[0], z), Math.max(s.z[1], z)]
      }
    }
  const wide = spans.map((s) => Math.max(0, s.x[1] - s.x[0], s.z[1] - s.z[0]))
  // The guard is its widest place, in the half where the grip is.
  const guard = wide.slice(0, cuts / 2).indexOf(Math.max(...wide.slice(0, cuts / 2)))
  const blade = spans.slice(guard + 2).filter((s) => s.x[1] >= s.x[0])
  // A sheath never narrows round a notch: each place is as wide as the blade is anywhere from there to its point, about
  // a middle line that bends only as the whole blade does.
  const smooth = (values: number[]) => values.map((_, i) => {
    const near = values.slice(Math.max(0, i - 3), i + 4)
    return near.reduce((a, b) => a + b, 0) / near.length
  })
  const lines = (["x", "z"] as const).map((k) => {
    const middle = smooth(blade.map((s) => (s[k][0] + s[k][1]) / 2))
    const half = blade.map((s, i) => Math.max(s[k][1] - middle[i], middle[i] - s[k][0]))
    for (let i = half.length - 2; i >= 0; i--) half[i] = Math.max(half[i], half[i + 1])
    return middle.map((m, i): [number, number] => [m - half[i], m + half[i]])
  })
  const all = blade.map((s, i) => ({ y: s.y, x: lines[0][i], z: lines[1][i] }))
  const keep = Math.max(1, Math.floor(all.length / steps))
  return all.filter((_, i) => i % keep === 0 || i === all.length - 1)
}

export interface Worn {
  // Leaves the sheath of the weapon drawn empty. One of two alike stays.
  show: (drawn: WeaponId | undefined) => void
}

/**
 * Hangs what a figure wears on it. Call with the figure at rest, before any clip has moved it. `own` has what was cut
 * loose of it, by the weapon it is.
 */
export function wear(root: THREE.Object3D, hung: readonly Hung[], own: ReadonlyMap<WeaponId, THREE.Mesh>, long?: number): Worn | null {
  if (!hung.length) return null
  root.updateWorldMatrix(true, true)
  const bones = new Map<string, THREE.Object3D>()
  root.traverse((o) => {
    const name = o.name.replace(/^mixamorig:?/i, "")
    if ((o as THREE.Bone).isBone && !bones.has(name)) bones.set(name, o)
  })
  const worn: { weapon: WeaponId; model: THREE.Object3D }[] = []
  for (const { weapon, ...place } of hung) {
    const bone = bones.get(place.bone ?? "Hips")
    if (!bone) continue
    const mine = own.get(weapon)
    const model = mine ? mine.clone() : weaponModel(weapon, long)
    model.visible = true
    const blade = mine ? slices(mine) : weapon === "dagger" ? dagger(long ?? 0.21) : BLADES[weapon]
    const holder = new THREE.Group()
    holder.name = `worn:${weapon}`
    holder.add(model)
    const ring = LOOP[weapon]
    if (blade) holder.add(sheath(blade))
    else if (ring) holder.add(loop(ring))
    stand(holder, place, blade ? blade[0].y : (ring?.up ?? 0))
    holder.applyMatrix4(root.matrixWorld)
    bone.attach(holder)
    worn.push({ weapon, model })
  }
  return {
    show(drawn) {
      let taken = false
      for (const w of worn) {
        const gone: boolean = !taken && w.weapon === drawn
        taken ||= gone
        w.model.visible = !gone
      }
    },
  }
}

// Set down with the point `up` its length at the place, running the way the place says.
function stand(o: THREE.Object3D, { at, points, faces }: Place, up: number) {
  const y = new THREE.Vector3(...points).normalize()
  const z = new THREE.Vector3(...(faces ?? [Math.sign(at[0]) || 1, 0, 0]))
  z.addScaledVector(y, -z.dot(y)).normalize()
  const x = new THREE.Vector3().crossVectors(y, z)
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
  o.position.set(...at).addScaledVector(y, -up)
  o.updateMatrix()
}
