// Extracts typed static ground hazards (fire, ice, rubble) from a parsed 3D set spec in metres,
// mirroring the world-transform composition of `buildSetGeometry` so floor plans carry real
// environmental hazards without touching Three.js render geometry or builder PRNG streams.

import * as THREE from "three"
import { DEG, M4 } from "@d20/stage/kit/geometry"
import type { SetHazard } from "@d20/stage/spec/plan"
import type { SetSpec } from "@d20/stage/spec/set"

const round = (n: number) => {
  const r = Math.round(n * 1000) / 1000
  return Object.is(r, -0) ? 0 : r
}

const _v = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()

const toWorld = (frame: THREE.Matrix4, x: number, y: number, z: number) => {
  const p = _v.set(x, y, z).applyMatrix4(frame)
  return { x: p.x, y: p.y, z: p.z }
}

const yawOf = (frame: THREE.Matrix4) => {
  frame.decompose(_v, _q, _s)
  return new THREE.Euler().setFromQuaternion(_q, "YXZ").y
}

type ClusterPoint = { x: number; z: number; r: number; label: string }

function clusterPoints(points: readonly ClusterPoint[], linkRadius: number, minCount: number, maxClusters: number, label: string): { x: number; z: number; r: number; label: string }[] {
  const visited = new Uint8Array(points.length)
  const clusters: { x: number; z: number; r: number; label: string; count: number }[] = []
  for (let i = 0; i < points.length; i++) {
    if (visited[i]) continue
    const queue = [i]
    visited[i] = 1
    const group: ClusterPoint[] = []
    while (queue.length) {
      const cur = queue.shift()!
      const p = points[cur]
      group.push(p)
      for (let j = 0; j < points.length; j++) {
        if (visited[j]) continue
        const q = points[j]
        if (Math.hypot(p.x - q.x, p.z - q.z) <= linkRadius + p.r + q.r) {
          visited[j] = 1
          queue.push(j)
        }
      }
    }
    if (group.length < minCount) continue
    const cx = group.reduce((s, p) => s + p.x, 0) / group.length
    const cz = group.reduce((s, p) => s + p.z, 0) / group.length
    const maxR = Math.min(4.5, Math.max(1.2, ...group.map((p) => Math.hypot(p.x - cx, p.z - cz) + p.r + 0.35)))
    clusters.push({ x: cx, z: cz, r: maxR, label, count: group.length })
  }
  return clusters
    .sort((a, b) => b.count - a.count || a.x - b.x || a.z - b.z)
    .slice(0, maxClusters)
    .map(({ x, z, r, label: l }) => ({ x, z, r, label: l }))
}

function insidePlayable(x: number, z: number, marks: readonly [number, number][], maxDist: number): boolean {
  if (!marks.length) return true
  return marks.some(([mx, mz]) => Math.hypot(x - mx, z - mz) <= maxDist)
}

/**
 * Extract typed `fire`, `ice`, and `rubble` ground hazards from a 3D set spec in metres.
 */
export function extractSetHazards(set: SetSpec): SetHazard[] {
  const rockPoints: ClusterPoint[] = []
  const debrisPoints: ClusterPoint[] = []
  const marks = Object.values(set.marks).map((m) => m.at)
  const usedNames = new Map<string, number>()

  const uniqueId = (base: string): string => {
    const clean = base.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-|-$/g, "") || "hazard"
    const n = (usedNames.get(clean) ?? 0) + 1
    usedNames.set(clean, n)
    return n === 1 ? clean : `${clean}-${n}`
  }

type HazardInput =
  | Omit<Extract<SetHazard, { shape: "rect" }>, "id">
  | Omit<Extract<SetHazard, { shape: "circle" }>, "id">

  const emitted: SetHazard[] = []
  const pushHazard = (baseId: string, hazard: HazardInput) => {
    emitted.push({ ...hazard, id: uniqueId(baseId) } as SetHazard)
  }

  function visit(part: Record<string, unknown>, parent: THREE.Matrix4, inherited: Record<string, string>) {
    // A played look's part keeps the set's own part in `as` (a mktBrazier is still a brazier), and the hazard is that
    // one's. The look numbers a part that had no id.
    const own = part.as && typeof part.as === "object" ? (part.as as Record<string, unknown>) : undefined
    const obj = own ? { ...own, id: /^\d+$/.test(String(part.id)) ? undefined : part.id, at: part.at, yaw: part.yaw } : part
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
    const worldYaw = yawOf(frame)
    const matOverrides: Record<string, string> = {
      ...inherited,
      ...(obj.materials && typeof obj.materials === "object" ? (obj.materials as Record<string, string>) : {}),
    }

    // ── Layout recursion: group / row ──
    if (type === "group" && Array.isArray(obj.children)) {
      for (const child of obj.children) {
        if (child && typeof child === "object") visit(child as Record<string, unknown>, frame, matOverrides)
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
        visit(obj.item as Record<string, unknown>, frame.clone().multiply(M4(lx, 0, lz, 0)), matOverrides)
      }
      return
    }

    // ── Fire hazards: hearths, braziers, campfires, ground embers ──
    if (type === "hearth" || type === "innHearth" || type === "greatHearth") {
      const fireMode = typeof obj.fire === "string" ? obj.fire : "blaze"
      if (fireMode !== "none") {
        const opening = Array.isArray(obj.opening) ? obj.opening.map(Number) : [1.8, 1.3]
        const ow = opening[0] ?? 1.8
        // Firebox mouth & hot hearth edge right in front of the flames (z = 0.2 in hearth frame)
        const p = toWorld(frame, 0, 0, 0.2)
        if (insidePlayable(p.x, p.z, marks, 35)) {
          pushHazard(id ?? "hearth", {
            kind: "fire",
            label: fireMode === "embers" ? "hearth embers" : "blazing hearth",
            shape: "rect",
            x: round(p.x),
            z: round(p.z),
            hw: round(ow / 2),
            hd: 0.45,
            ry: round(worldYaw),
          })
        }
      }
      return
    }

    if (type === "brazier") {
      const p = toWorld(frame, 0, 0, 0)
      if (insidePlayable(p.x, p.z, marks, 35)) {
        pushHazard(id ?? "brazier", {
          kind: "fire",
          label: "burning brazier",
          shape: "circle",
          x: round(p.x),
          z: round(p.z),
          r: 1,
        })
      }
      return
    }

    const material = typeof obj.material === "string" ? (matOverrides[obj.material] ?? obj.material) : undefined
    const resolvedMat = material ? set.materials[material] : undefined

    if (
      (type === "sphere" || type === "box" || type === "cylinder") &&
      (material === "ember" || material === "fire" || resolvedMat?.type === "fire")
    ) {
      const p = toWorld(frame, 0, 0, 0)
      if (p.y <= 0.6 && insidePlayable(p.x, p.z, marks, 30)) {
        const radius = typeof obj.radius === "number" ? Math.max(0.6, Math.min(2.5, obj.radius + 0.55)) : 0.7
        pushHazard(id ?? "fire-patch", {
          kind: "fire",
          label: material === "ember" ? "burning fuse embers" : "open fire",
          shape: "circle",
          x: round(p.x),
          z: round(p.z),
          r: round(radius),
        })
      }
      return
    }

    // ── Ice hazards: frost/ice mist patches or icy ground slabs ──
    if (type === "mist") {
      const mistMat = matOverrides.mist ?? "mist"
      if (mistMat === "frost" || mistMat === "ice") {
        const p = toWorld(frame, 0, 0, 0)
        const width = typeof obj.width === "number" ? obj.width : 4
        const layers = typeof obj.layers === "number" ? obj.layers : 3
        const spacing = typeof obj.spacing === "number" ? obj.spacing : 1.4
        const hd = Math.max(0.9, ((layers - 1) * spacing) / 2)
        pushHazard(id ?? "frost-floor", {
          kind: "ice",
          label: "frost-slick stone",
          shape: "rect",
          x: round(p.x),
          z: round(p.z),
          hw: round(width / 2),
          hd: round(hd),
          ry: round(worldYaw),
        })
      }
      return
    }

    if ((type === "box" || type === "groundDisc" || type === "cylinder") && (material === "ice" || material === "frost")) {
      const p = toWorld(frame, 0, 0, 0)
      if (p.y <= 0.5) {
        if (type === "box" && Array.isArray(obj.size)) {
          const [sx, , sz] = obj.size.map(Number)
          pushHazard(id ?? "ice-patch", {
            kind: "ice",
            label: "icy patch",
            shape: "rect",
            x: round(p.x),
            z: round(p.z),
            hw: round(sx / 2),
            hd: round(sz / 2),
            ry: round(worldYaw),
          })
        } else {
          const r = typeof obj.radius === "number" ? obj.radius : 1.5
          pushHazard(id ?? "ice-patch", {
            kind: "ice",
            label: "icy patch",
            shape: "circle",
            x: round(p.x),
            z: round(p.z),
            r: round(r),
          })
        }
      }
      return
    }

    // ── Rubble hazards: fallen stone slabs, boulder scree, and splintered wreckage ──
    if (type === "rock") {
      const p = toWorld(frame, 0, 0, 0)
      const sz = typeof obj.size === "number" ? obj.size : 1.2
      const flat = typeof obj.flat === "number" ? obj.flat : 0.7
      if (!insidePlayable(p.x, p.z, marks, 28)) return
      const isNamedFallen = Boolean(id && (id.includes("fallen") || id.includes("rubble") || id.includes("boulder")))
      if (isNamedFallen || flat <= 0.45) {
        // Loose rubble / fallen stone scree around the rock
        pushHazard(id ?? "rubble", {
          kind: "rubble",
          label: id?.includes("boulder") ? "mossy boulder rubble" : "fallen stone rubble",
          shape: "circle",
          x: round(p.x),
          z: round(p.z),
          r: round(Math.max(1.2, sz * 1.35)),
        })
      } else {
        rockPoints.push({ x: p.x, z: p.z, r: sz * 0.95, label: "stone rubble" })
      }
      return
    }

    // Tilted/toppled planks, crates, barrels, and beams on the floor (e.g., wrecked docks)
    if (type === "box" || type === "cylinder") {
      const roll = typeof obj.roll === "number" ? Math.abs(obj.roll) : 0
      const pitch = typeof obj.pitch === "number" ? Math.abs(obj.pitch) : 0
      if (roll >= 15 || pitch >= 15) {
        const p = toWorld(frame, 0, 0, 0)
        if (p.y <= 1.5 && insidePlayable(p.x, p.z, marks, 25)) {
          const r =
            type === "cylinder"
              ? Math.max(typeof obj.radius === "number" ? obj.radius : 0.4, (typeof obj.height === "number" ? obj.height : 0.8) / 2)
              : Array.isArray(obj.size)
                ? Math.max(Number(obj.size[0]), Number(obj.size[2])) / 2
                : 0.6
          if (r <= 2.5) debrisPoints.push({ x: p.x, z: p.z, r, label: "splintered wreckage" })
        }
      }
    }
  }

  for (const obj of set.objects) {
    visit(obj as Record<string, unknown>, new THREE.Matrix4(), {})
  }

  // Merge tight clusters of loose rocks (3+ rocks within 2.5m) into rubble zones (skipping giant riverbanks > 15 rocks unless near marks)
  if (rockPoints.length <= 25) {
    for (const c of clusterPoints(rockPoints, 2.2, 3, 4, "rocky rubble")) {
      pushHazard("rocky-rubble", {
        kind: "rubble",
        label: c.label,
        shape: "circle",
        x: round(c.x),
        z: round(c.z),
        r: round(c.r),
      })
    }
  }

  // Merge clusters of toppled/splintered debris (3+ pieces within 2.5m) into wreckage rubble zones
  for (const c of clusterPoints(debrisPoints, 2.5, 3, 4, "splintered wreckage")) {
    pushHazard("wreckage", {
      kind: "rubble",
      label: c.label,
      shape: "circle",
      x: round(c.x),
      z: round(c.z),
      r: round(c.r),
    })
  }

  return emitted.sort((a, b) => a.kind.localeCompare(b.kind) || a.x - b.x || a.z - b.z || a.id.localeCompare(b.id))
}
