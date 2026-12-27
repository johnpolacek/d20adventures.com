// Extracts elevated walkable levels (galleries, balconies, lofts) and vertical connectors (stairs, ladders, ramps)
// from a parsed 3D set spec in metres, mirroring `buildSetGeometry` transforms without touching Three.js geometry.

import * as THREE from "three"
import { DEG, M4 } from "@d20/stage/kit/geometry"
import type { FloorLevel, LevelConnector, Point } from "@d20/stage/spec/plan"
import type { SetSpec } from "@d20/stage/spec/set"

const round = (n: number) => {
  const r = Math.round(n * 1000) / 1000
  return Object.is(r, -0) ? 0 : r
}

const _v = new THREE.Vector3()
const toWorld = (frame: THREE.Matrix4, x: number, y: number, z: number) => {
  const p = _v.set(x, y, z).applyMatrix4(frame)
  return { x: p.x, y: p.y, z: p.z }
}

export function extractSetLevels(set: SetSpec): { levels: FloorLevel[]; connectors: LevelConnector[] } {
  const levels: FloorLevel[] = []
  const connectors: LevelConnector[] = []
  const usedNames = new Map<string, number>()

  const uniqueId = (base: string): string => {
    const clean = base.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-|-$/g, "") || "level"
    const n = (usedNames.get(clean) ?? 0) + 1
    usedNames.set(clean, n)
    return n === 1 ? clean : `${clean}-${n}`
  }

  function visit(obj: Record<string, unknown>, parent: THREE.Matrix4) {
    const type = typeof obj.type === "string" ? obj.type : ""
    const id = typeof obj.id === "string" ? obj.id : undefined
    const atRaw = Array.isArray(obj.at) ? obj.at : undefined
    const at: [number, number, number] =
      atRaw && atRaw.length === 3
        ? [Number(atRaw[0]), Number(atRaw[1]), Number(atRaw[2])]
        : atRaw && atRaw.length === 2
          ? [Number(atRaw[0]), 0, Number(atRaw[1])]
          : [0, 0, 0]
    const yaw = typeof obj.yaw === "number" ? obj.yaw : 0
    const frame = parent.clone().multiply(M4(at[0], at[1], at[2], yaw * DEG))

    if (type === "group" && Array.isArray(obj.children)) {
      for (const child of obj.children) {
        if (child && typeof child === "object") visit(child as Record<string, unknown>, frame)
      }
      return
    }
    if (type === "row" && obj.item && typeof obj.item === "object") {
      const count = typeof obj.count === "number" ? obj.count : 0
      const from = Array.isArray(obj.from) ? obj.from.map(Number) : [0, 0]
      const to = Array.isArray(obj.to) ? obj.to.map(Number) : [0, 0]
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0.5 : i / (count - 1)
        const lx = from[0] + (to[0] - from[0]) * t
        const lz = from[1] + (to[1] - from[1]) * t
        visit(obj.item as Record<string, unknown>, frame.clone().multiply(M4(lx, 0, lz, 0)), )
      }
      return
    }

    // Replacement builders (e.g. Opus 5.6 `aucGallery`, `woodHeld`) keep the original walkable part under `as`.
    if (obj.as && typeof obj.as === "object") {
      visit({ ...(obj.as as Record<string, unknown>), ...(id ? { id } : {}) }, frame)
      return
    }

    // Rectangular elevated gallery / balcony / loft (local x in [-L/2, L/2], z in [0, depth], y = level)
    if (type === "gallery" || type === "libDeck") {
      const length = typeof obj.length === "number" ? obj.length : 4
      const depth = typeof obj.depth === "number" ? obj.depth : type === "libDeck" ? 2.2 : 1.5
      const localLevel = typeof obj.level === "number" ? obj.level : 0
      const origin = toWorld(frame, 0, localLevel, 0)
      if (origin.y >= 1.0) {
        const hl = length / 2
        const corners: [number, number][] = [
          [-hl, 0],
          [hl, 0],
          [hl, depth],
          [-hl, depth],
        ]
        const polygon: Point[] = corners.map(([lx, lz]) => {
          const w = toWorld(frame, lx, localLevel, lz)
          return { x: round(w.x), z: round(w.z) }
        })
        levels.push({
          id: uniqueId(id ?? "gallery"),
          label: id ? id.replace(/[-_]+/g, " ") : "upper gallery",
          elevation: round(origin.y),
          polygon,
          dropEdge: true,
        })
      }
      return
    }

    // Curved ringGallery (sector from `from` to `to` deg between r0=radius-depth and r1=radius)
    if (type === "ringGallery") {
      const radius = typeof obj.radius === "number" ? obj.radius : 8
      const depth = typeof obj.depth === "number" ? obj.depth : 1.5
      const fromDeg = typeof obj.from === "number" ? obj.from : 0
      const toDeg = typeof obj.to === "number" ? obj.to : 180
      const localLevel = typeof obj.level === "number" ? obj.level : 0
      const origin = toWorld(frame, 0, localLevel, 0)
      if (origin.y >= 1.0 && radius > depth) {
        const r0 = radius - depth
        const r1 = radius
        const steps = 6
        const outer: Point[] = []
        const inner: Point[] = []
        for (let i = 0; i <= steps; i++) {
          const a = (fromDeg + ((toDeg - fromDeg) * i) / steps) * DEG
          const w1 = toWorld(frame, Math.cos(a) * r1, localLevel, Math.sin(a) * r1)
          outer.push({ x: round(w1.x), z: round(w1.z) })
          const w0 = toWorld(frame, Math.cos(a) * r0, localLevel, Math.sin(a) * r0)
          inner.push({ x: round(w0.x), z: round(w0.z) })
        }
        levels.push({
          id: uniqueId(id ?? "ring-gallery"),
          label: id ? id.replace(/[-_]+/g, " ") : "curved gallery",
          elevation: round(origin.y),
          polygon: [...outer, ...inner.reverse()],
          dropEdge: true,
        })
      }
      return
    }

    // Stairs connector (local (0, 0, 0) to (0, rise, -run))
    if (type === "stairs") {
      const rise = typeof obj.rise === "number" ? obj.rise : 3.4
      const run = typeof obj.run === "number" ? obj.run : 4.8
      const start = toWorld(frame, 0, 0, 0)
      const end = toWorld(frame, 0, rise, -run)
      connectors.push({
        id: uniqueId(id ?? "stairs"),
        kind: "stairs",
        from: { x: round(start.x), z: round(start.z), y: round(start.y) },
        to: { x: round(end.x), z: round(end.z), y: round(end.y) },
      })
      return
    }
  }

  for (const obj of set.objects) {
    visit(obj as Record<string, unknown>, new THREE.Matrix4())
  }

  return {
    levels: levels.sort((a, b) => a.elevation - b.elevation || a.id.localeCompare(b.id)),
    connectors: connectors.sort((a, b) => a.id.localeCompare(b.id)),
  }
}
