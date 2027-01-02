// What a figure was modelled holding or wearing: the curved sword in Astrid's hand and the bow on her back. Such things
// are part of its mesh, so without this a figure given a bow to shoot keeps its own sword too, and one that draws the
// sword at its belt has two. The extras' maker names each one "gear-<name>" (asset-library/pipeline/extras/gear.py): a
// material of its own in lod0, and a run of the one mesh in the lighter levels (one-draw.ts). A figure made as one skin
// has what it can draw cut free of it under the same names (asset-library/pipeline/part-gear.ts).

import * as THREE from "three"
import type { WeaponId } from "./armory"
import type { Own } from "./kits"
import type { Weapon } from "./weapons"

type Side = "L" | "R"
// `cut` is the run without the hilt that stands out of its sheath.
type Run = { index: THREE.BufferAttribute; start: number; whole: THREE.TypedArray; cut?: THREE.TypedArray }
type Shown = "whole" | "cut" | "none"
interface Piece {
  name: string
  // The hand it is fixed to, or null for one worn.
  hand: Side | null
  shown: Shown
  // Never seen, or seen only where it hangs (kits.ts).
  away: boolean
  runs: Run[]
}
export interface Hands {
  L: boolean
  R: boolean
  bow: boolean
  // The weapon drawn, when it is one that can be worn.
  drawn?: WeaponId
}
export interface Modelled {
  // Leaves out what is modelled in these hands, a bow worn on the back when `bow` is the one now held, and the weapon at
  // the belt when it is the one drawn.
  clear: (hands: Hands) => void
}

// The hands a weapon takes up: a bow, held in one and drawn by the other, both.
export const takenBy = (weapon: Pick<Weapon, "what" | "hand"> | null): Hands => {
  const bow = weapon?.what === "bow"
  const drawn = weapon?.what === "sword" ? "longsword" : weapon?.what === "dagger" ? "dagger" : undefined
  return { L: bow || weapon?.hand === "L", R: bow || weapon?.hand === "R", bow, ...(drawn ? { drawn } : {}) }
}

// The weapons a piece at the belt may be, by what it is called. One in a sheath leaves the sheath behind.
const SWORDS: WeaponId[] = ["longsword", "shortsword", "greatsword", "scimitar"]
const WORN: Record<string, { is: readonly WeaponId[]; sheathed?: true }> = {
  sword: { is: SWORDS, sheathed: true },
  sabre: { is: SWORDS, sheathed: true },
  rapier: { is: ["rapier"], sheathed: true },
  knife: { is: ["dagger"], sheathed: true },
  dagger: { is: ["dagger"], sheathed: true },
  // Cut free of a one-skin figure: a hilt whose sheath is the figure's own, and a blade thrust bare through the belt.
  "sword-hilt": { is: SWORDS },
  "dagger-hilt": { is: ["dagger"] },
  mace: { is: ["mace"] },
  club: { is: ["club", "greatclub"] },
  hammer: { is: ["warhammer", "light-hammer"] },
  axe: { is: ["handaxe", "battleaxe", "greataxe"] },
}

const GEAR = "gear-"
const handOf = (bone: string | undefined): Side | null => (bone?.endsWith("LeftHand") ? "L" : bone?.endsWith("RightHand") ? "R" : null)

// Where each named piece of a mesh lies in its index.
export function runsOf(mesh: THREE.SkinnedMesh, material: string) {
  const index = mesh.geometry.index
  if (!index) return []
  const pieces = mesh.geometry.userData.pieces as { name: string; corners: number }[] | undefined
  if (!pieces) return [{ name: material, start: 0, count: index.count }]
  let at = 0
  const runs = pieces.map(({ name, corners }) => ({ name, start: (at += corners) - corners, count: corners }))
  return at === index.count ? runs : []
}

// How much of a sheathed weapon's length is hilt when its guard cannot be told.
const HILT = 0.24
const STEPS = 40

// How far along a sheathed weapon its hilt ends, as a share of its length from the pommel, and a measure of that share
// at each corner of its run. The pommel is the upper end of it, and the guard is the widest place near there.
function hiltOf(mesh: THREE.SkinnedMesh, start: number, count: number) {
  const index = mesh.geometry.index as THREE.BufferAttribute
  const position = mesh.geometry.attributes.position
  const at = Array.from({ length: count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, index.getX(start + i)))
  const middle = at.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(count)
  const farthest = (from: THREE.Vector3) => at.reduce((far, p) => (p.distanceToSquared(from) > far.distanceToSquared(from) ? p : far), at[0])
  const end = farthest(middle)
  const [pommel, tip] = [end, farthest(end)].sort((a, b) => b.y - a.y)
  const axis = tip.clone().sub(pommel)
  const long = axis.length() || 1
  axis.divideScalar(long)
  const [across, out] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3()]
  if (Math.abs(axis.x) > 0.9) across.set(0, 0, 1)
  across.addScaledVector(axis, -across.dot(axis)).normalize()
  out.crossVectors(axis, across)
  const along = at.map((p) => p.clone().sub(pommel).dot(axis) / long)
  const spans = Array.from({ length: STEPS }, () => [Infinity, -Infinity, Infinity, -Infinity])
  for (const [i, p] of at.entries()) {
    const span = spans[Math.max(0, Math.min(STEPS - 1, Math.floor(along[i] * STEPS)))]
    const [x, z] = [p.dot(across), p.dot(out)]
    span[0] = Math.min(span[0], x)
    span[1] = Math.max(span[1], x)
    span[2] = Math.min(span[2], z)
    span[3] = Math.max(span[3], z)
  }
  const wide = spans.map(([a, b, c, d]) => (b < a ? 0 : Math.hypot(b - a, d - c)))
  // Clear of the pommel, which can be as wide, and before the sheath's own widest place.
  const near = wide.slice(Math.ceil(STEPS * 0.1), Math.ceil(STEPS * 0.42))
  const guard = near.indexOf(Math.max(...near)) + Math.ceil(STEPS * 0.1)
  const plain = wide.slice(Math.ceil(STEPS * 0.5)).reduce((a, b) => Math.max(a, b), 0)
  return { along, ends: wide[guard] > plain * 1.15 ? (guard + 1.2) / STEPS : HILT }
}

// The same triangles with every corner on the hilt brought to one point in the sheath's mouth, which closes it.
function without(run: THREE.TypedArray, along: readonly number[], ends: number) {
  let mouth = -1
  for (const [i, t] of along.entries()) if (t > ends && (mouth < 0 || t < along[mouth])) mouth = i
  if (mouth < 0) return undefined
  const cut = run.slice()
  for (const [i, t] of along.entries()) if (t <= ends) cut[i] = run[mouth]
  return cut
}

// `named` gives the name a mesh's material had in its file. `shadows` are the bodies that cast for several meshes at once
// (shadow-body.ts). `own` is what the figure's kit says of its pieces.
export function modelled(meshes: readonly THREE.Object3D[], named: (mesh: THREE.Mesh) => string, shadows: readonly THREE.SkinnedMesh[] = [], own: Readonly<Record<string, Own>> = {}): Modelled | null {
  const pieces = new Map<string, Piece>()
  const sheathed = new Map<string, { mesh: THREE.SkinnedMesh; start: number; count: number; runs: Run[] }[]>()
  for (const mesh of meshes) {
    if (!(mesh instanceof THREE.SkinnedMesh)) continue
    for (const { name, start, count } of runsOf(mesh, named(mesh))) {
      if (!name.startsWith(GEAR) || !count) continue
      const index = mesh.geometry.index as THREE.BufferAttribute
      // It is fixed to one bone, so any point of it tells which.
      const hand = handOf(mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(index.getX(start))]?.name)
      const worn = WORN[name.slice(GEAR.length)]
      if (!hand && name !== "gear-bow" && !worn && !own[name]) continue
      const piece = pieces.get(name) ?? { name, hand, shown: "whole", away: !!own[name]?.away || !!own[name]?.hangs, runs: [] }
      pieces.set(name, piece)
      const runs: Run[] = []
      const add = (to: THREE.BufferAttribute, from: number) => runs.push({ index: to, start: from, whole: to.array.slice(from, from + count) })
      add(index, start)
      for (const s of shadows) {
        const part = (s.userData.parts as { mesh: THREE.SkinnedMesh; start: number }[] | undefined)?.find((p) => p.mesh === mesh)
        if (part) add(s.geometry.index as THREE.BufferAttribute, part.start + start)
      }
      piece.runs.push(...runs)
      if (!hand && worn?.sheathed && !piece.away) sheathed.set(name, [...(sheathed.get(name) ?? []), { mesh, start, count, runs }])
    }
  }
  if (!pieces.size) return null
  for (const levels of sheathed.values()) {
    const measured = levels.map((l) => ({ ...l, ...hiltOf(l.mesh, l.start, l.count) })).sort((a, b) => b.count - a.count)
    // The guard is told best on the finest level, and is as far along on every other.
    for (const { runs, along } of measured) for (const run of runs) run.cut = without(run.whole, along, measured[0].ends)
  }
  const show = (p: Piece, shown: Shown) => {
    if (shown === p.shown) return
    p.shown = shown
    for (const { index, start, whole, cut } of p.runs) {
      // Every triangle on one point draws nothing.
      if (shown === "whole") index.array.set(whole, start)
      else if (shown === "cut" && cut) index.array.set(cut, start)
      else index.array.fill(whole[0], start, start + whole.length)
      index.addUpdateRange(start, whole.length)
      index.needsUpdate = true
    }
  }
  const clear = (hands: Hands) => {
    // One of two alike stays at the belt.
    let drawn = false
    for (const p of pieces.values()) {
      const worn = WORN[p.name.slice(GEAR.length)]
      if (p.away) show(p, "none")
      else if (p.hand) show(p, hands[p.hand] ? "none" : "whole")
      else if (p.name === "gear-bow") show(p, hands.bow ? "none" : "whole")
      else if (!drawn && hands.drawn && worn?.is.includes(hands.drawn)) {
        drawn = true
        show(p, worn.sheathed ? "cut" : "none")
      } else show(p, "whole")
    }
  }
  clear({ L: false, R: false, bow: false })
  return { clear }
}
