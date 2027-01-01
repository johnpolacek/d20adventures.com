// What a figure was modelled holding or wearing: the curved sword in Astrid's hand and the bow on her back. Such things
// are part of its mesh, so without this a figure given a bow to shoot keeps its own sword too. The extras' maker names
// each one "gear-<name>" (asset-library/pipeline/extras/gear.py): a material of its own in lod0, and a run of the one
// mesh in the lighter levels (one-draw.ts).

import * as THREE from "three"
import type { Weapon } from "./weapons"

type Side = "L" | "R"
type Run = { index: THREE.BufferAttribute; start: number; whole: THREE.TypedArray }
interface Piece {
  name: string
  // The hand it is fixed to, or null for one worn.
  hand: Side | null
  hidden: boolean
  runs: Run[]
}
export interface Modelled {
  // Leaves out what is modelled in these hands, and a bow worn on the back when `bow` is the one now held.
  clear: (hands: { L: boolean; R: boolean; bow: boolean }) => void
}

// The hands a weapon takes up: a bow, held in one and drawn by the other, both.
export const takenBy = (weapon: Pick<Weapon, "what" | "hand"> | null) => {
  const bow = weapon?.what === "bow"
  return { L: bow || weapon?.hand === "L", R: bow || weapon?.hand === "R", bow }
}

const GEAR = "gear-"
const handOf = (bone: string | undefined): Side | null => (bone?.endsWith("LeftHand") ? "L" : bone?.endsWith("RightHand") ? "R" : null)

// Where each named piece of a mesh lies in its index.
function runsOf(mesh: THREE.SkinnedMesh, material: string) {
  const index = mesh.geometry.index
  if (!index) return []
  const pieces = mesh.geometry.userData.pieces as { name: string; corners: number }[] | undefined
  if (!pieces) return [{ name: material, start: 0, count: index.count }]
  let at = 0
  const runs = pieces.map(({ name, corners }) => ({ name, start: (at += corners) - corners, count: corners }))
  return at === index.count ? runs : []
}

// `named` gives the name a mesh's material had in its file. `shadows` are the bodies that cast for several meshes at once
// (shadow-body.ts).
export function modelled(meshes: readonly THREE.Object3D[], named: (mesh: THREE.Mesh) => string, shadows: readonly THREE.SkinnedMesh[] = []): Modelled | null {
  const pieces = new Map<string, Piece>()
  for (const mesh of meshes) {
    if (!(mesh instanceof THREE.SkinnedMesh)) continue
    for (const { name, start, count } of runsOf(mesh, named(mesh))) {
      if (!name.startsWith(GEAR) || !count) continue
      const index = mesh.geometry.index as THREE.BufferAttribute
      // It is fixed to one bone, so any point of it tells which.
      const hand = handOf(mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(index.getX(start))]?.name)
      if (!hand && name !== "gear-bow") continue
      const piece = pieces.get(name) ?? { name, hand, hidden: false, runs: [] }
      pieces.set(name, piece)
      const add = (to: THREE.BufferAttribute, from: number) => piece.runs.push({ index: to, start: from, whole: to.array.slice(from, from + count) })
      add(index, start)
      for (const s of shadows) {
        const part = (s.userData.parts as { mesh: THREE.SkinnedMesh; start: number }[] | undefined)?.find((p) => p.mesh === mesh)
        if (part) add(s.geometry.index as THREE.BufferAttribute, part.start + start)
      }
    }
  }
  if (!pieces.size) return null
  return {
    clear(hands) {
      for (const p of pieces.values()) {
        const hide = p.hand ? hands[p.hand] : hands.bow
        if (hide === p.hidden) continue
        p.hidden = hide
        for (const { index, start, whole } of p.runs) {
          // Every triangle on one point draws nothing.
          if (hide) index.array.fill(whole[0], start, start + whole.length)
          else index.array.set(whole, start)
          index.addUpdateRange(start, whole.length)
          index.needsUpdate = true
        }
      }
    },
  }
}
