// Hero hard-surface props stood in a stage in place of their primitive Three.js builders.
//
// Follows the same non-destructive pattern as trees.ts:
//   1. Before createStage(), markBuiltProps(set) records every placement of a registered builder
//      (e.g. "strongbox") with its world transform and requested dimensions, and points its material
//      slots at private `prop-swap-<type>-<role>` copies so the set's footprints, sight lines and
//      stage checks remain untouched.
//   2. Once the stage is built, standProps(stage, placements) loads each prop's baked PBR GLB via
//      served('/asset-library/props/<id>/lod0.glb'), hides the primitive meshes only after the GLB
//      loads, and places scaled copies at the exact transforms.

import type { Stage } from "@d20/stage"
import { gltfLoader } from "@d20/stage/figures/gltf"
import { served } from "@d20/stage/served"
import * as THREE from "three"

export interface HeroPropDef {
  id: string
  // Material roles the Three.js builder reads (role -> default material name in the set).
  roles: Record<string, string>
  // Builder's default [width, height, depth] in metres when a set object omits them.
  defaults: [number, number, number]
  // Optional dimension resolver for builders using non-box params (e.g. barrel's r/h).
  dimensions?: (o: ObjLike) => [number, number, number]
  file?: string
  set?: string
  matches?: (o: ObjLike) => boolean
  variant?: (o: ObjLike) => string
}

export const HERO_PROPS: Record<string, HeroPropDef> = {
  globe: {
    id: "globe",
    set: "realm-of-myr/old-grand-library",
    roles: { wood: "oakDark", map: "globeMap", trim: "brass" },
    defaults: [0.672, 1.318, 0.672],
    matches: (o) => o.radius === 0.28,
  },
  candleStand: {
    id: "candle-stand",
    set: "realm-of-myr/old-grand-library",
    // Leave the glowing flames on the builder. Both crowns match its wick coordinates.
    roles: { iron: "iron", wax: "candle" },
    defaults: [0.4, 1.92, 0.4],
    matches: (o) => (o.candles === 5 && o.height === 1.7) || (o.candles === 3 && o.height === 1.5),
    variant: (o) => o.candles === 3 ? "candle-stand-archive" : "candle-stand",
    dimensions: (o) => [0.4, (o.height ?? 1.7) + 0.22, 0.4],
  },
  strongbox: {
    id: "strongbox",
    roles: { wood: "crate", inner: "crateDark", iron: "iron" },
    defaults: [1.35, 0.85, 0.92],
  },
  barrel: {
    id: "barrel",
    roles: { barrel: "barrel", iron: "iron" },
    defaults: [0.76, 1.0, 0.76],
    dimensions: (o) => {
      const diameter = typeof o.r === "number" ? o.r * 2 : 0.76
      const height = typeof o.h === "number" ? o.h : 1.0
      return [diameter, height, diameter]
    },
  },
}

const PREFIX = "prop-swap-"
const DEG = Math.PI / 180

interface ObjLike {
  type?: string
  id?: string
  at?: number[]
  yaw?: number
  width?: number
  height?: number
  depth?: number
  radius?: number
  candles?: number
  r?: number
  h?: number
  materials?: Record<string, string>
  children?: ObjLike[]
}

interface SetLike {
  id?: string
  settingId?: string
  objects: ObjLike[]
  materials?: Record<string, object>
}

export interface PropPlacement {
  type: string
  def: HeroPropDef
  position: [number, number, number]
  quaternion: [number, number, number, number]
  width: number
  height: number
  depth: number
}

// Before createStage: isolate any registered hero-prop builder onto private material slots and
// record its exact world placement and target dimensions.
export function markBuiltProps(set: SetLike): PropPlacement[] {
  const placements: PropPlacement[] = []
  const mats = set.materials as Record<string, object> | undefined
  if (!mats) return placements

  const walk = (objs: ObjLike[], parent: THREE.Matrix4, inherited: Record<string, string>) => {
    for (const o of objs) {
      if (!o || typeof o !== "object") continue
      const at = o.at ? (o.at.length === 2 ? [o.at[0], 0, o.at[1]] : o.at) : [0, 0, 0]
      const local = new THREE.Matrix4()
        .makeTranslation(at[0] ?? 0, at[1] ?? 0, at[2] ?? 0)
        .multiply(new THREE.Matrix4().makeRotationY((o.yaw ?? 0) * DEG))
      const frame = parent.clone().multiply(local)
      const mergedMats = { ...inherited, ...(o.materials ?? {}) }

      const def = o.type ? HERO_PROPS[o.type] : undefined
      if (def && o.type && (!def.set || def.set === `${set.settingId}/${set.id}`) && (!def.matches || def.matches(o))) {
        // A missing archive GLB must leave only its own fallback meshes visible.
        const id = def.variant?.(o) ?? def.id
        const type = id === def.id ? o.type : id
        const pos = new THREE.Vector3()
        const quat = new THREE.Quaternion()
        const scale = new THREE.Vector3()
        frame.decompose(pos, quat, scale)

        const own: Record<string, string> = {}
        for (const [role, fallback] of Object.entries(def.roles)) {
          const resolved = mergedMats[role] ?? fallback
          if (!mats[resolved]) continue
          const swapped = `${PREFIX}${type}-${role}`
          if (!mats[swapped]) mats[swapped] = { ...mats[resolved] }
          own[role] = swapped
        }
        o.materials = { ...o.materials, ...own }

        const [width, height, depth] = def.dimensions
          ? def.dimensions(o)
          : [
              typeof o.width === "number" ? o.width : def.defaults[0],
              typeof o.height === "number" ? o.height : def.defaults[1],
              typeof o.depth === "number" ? o.depth : def.defaults[2],
            ]
        placements.push({
          type,
          def: id === def.id ? def : { ...def, id },
          position: [pos.x, pos.y, pos.z],
          quaternion: [quat.x, quat.y, quat.z, quat.w],
          width,
          height,
          depth,
        })
      }

      if (Array.isArray(o.children)) walk(o.children, frame, mergedMats)
    }
  }

  walk(set.objects ?? [], new THREE.Matrix4(), {})
  return placements
}

function disposeObject(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    geometries.add(o.geometry)
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m) continue
      materials.add(m)
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) textures.add(v)
    }
  })
  for (const g of geometries) g.dispose()
  for (const t of textures) {
    const img = t.image as { close?: () => void } | null | undefined
    if (img && typeof img.close === "function") img.close()
    t.dispose()
  }
  for (const m of materials) m.dispose()
}

// Once the stage is built: load each hero prop's GLB, hide the replaced primitive meshes only
// after the GLB succeeds, and stand scaled copies at every recorded placement.
export async function standProps(stage: Stage, placements: PropPlacement[], { env = 0.55 } = {}) {
  if (!placements.length) return { stop: () => {} }
  const loader = await gltfLoader()
  const group = new THREE.Group()
  group.name = "hero-props"

  const byType = new Map<string, PropPlacement[]>()
  for (const p of placements) {
    const list = byType.get(p.type) ?? []
    list.push(p)
    byType.set(p.type, list)
  }

  const loadedRoots: THREE.Object3D[] = []
  let stopped = false

  await Promise.all(
    [...byType.entries()].map(async ([type, list]) => {
      const def = list[0].def
      const url = served(`/asset-library/props/${def.id}/${def.file ?? "lod0.glb"}`)
      try {
        const gltf = await loader.loadAsync(url)
        if (stopped) {
          disposeObject(gltf.scene)
          return
        }
        const template = gltf.scene
        template.updateMatrixWorld(true)
        const box = new THREE.Box3().setFromObject(template)
        const nat = box.getSize(new THREE.Vector3())
        const baseY = box.min.y

        template.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return
          o.castShadow = true
          o.receiveShadow = true
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            if (m instanceof THREE.MeshStandardMaterial) {
              m.envMapIntensity = env
            }
          }
        })

        // Hide the replaced primitive meshes only now that the GLB is ready.
        stage.world.traverse((m) => {
          if (m.name.startsWith(`static:${PREFIX}${type}-`)) m.visible = false
        })

        for (let i = 0; i < list.length; i++) {
          const p = list[i]
          const inst = i === 0 ? template : template.clone(true)
          const sx = nat.x > 1e-4 ? p.width / nat.x : 1
          const sy = nat.y > 1e-4 ? p.height / nat.y : 1
          const sz = nat.z > 1e-4 ? p.depth / nat.z : 1
          const holder = new THREE.Group()
          holder.name = `hero-prop:${type}:${i}`
          holder.position.set(p.position[0], p.position[1], p.position[2])
          holder.quaternion.set(p.quaternion[0], p.quaternion[1], p.quaternion[2], p.quaternion[3])
          inst.scale.set(sx, sy, sz)
          inst.position.set(0, -baseY * sy, 0)
          holder.add(inst)
          group.add(holder)
          if (i === 0) loadedRoots.push(template)
        }
      } catch (err) {
        console.warn(`[hero-props] failed to load ${url}, keeping built ${type}:`, err)
      }
    })
  )

  if (!stopped && group.children.length) stage.world.add(group)

  return {
    stop() {
      stopped = true
      group.removeFromParent()
      for (const r of loadedRoots) disposeObject(r)
    },
  }
}
