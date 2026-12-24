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
import { loadModel } from "@d20/stage/figures/gltf"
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
  // Over the hearth of Opus 5.6's Dragonbone Inn. Its iron cradle stays the builder's.
  wyrmSkull: {
    id: "wyrm-skull",
    roles: { wyrmSkullBone: "wyrmSkullBone", wyrmSkullHorn: "wyrmSkullHorn" },
    defaults: [1.11, 1.18, 1.12],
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

export function disposeObject(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Line)) return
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

// The globe fills half the Wayfinder shot. Sample the stage's original chart at full
// resolution on the spherical shell, keeping the baked material on the wood and brass.
function globeChart(stage: Stage, globe: THREE.Object3D) {
  const panel = stage.world.getObjectByName("static:prop-swap-globe-map")
  if (!(panel instanceof THREE.Mesh) || !panel.material.map) return
  const chart = panel.material.map
  globe.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh) || !(mesh.material instanceof THREE.MeshStandardMaterial)) return
    // Dimensions in globe/parts.json, before placement. Meshopt stores quantized local positions.
    const pos = mesh.geometry.getAttribute("position")
    const shell = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3)
    const v = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)
      v.y -= 1.006
      if (Math.abs(v.length() - 0.278) < 0.0001) shell.setXYZ(i, v.x, v.y, v.z)
    }
    mesh.geometry.setAttribute("chartDirection", shell)
    mesh.material.onBeforeCompile = shader => {
      shader.uniforms.chart = { value: chart }
      shader.vertexShader = "attribute vec3 chartDirection; varying vec3 vChart;\n" +
        shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvChart = chartDirection;")
      shader.fragmentShader = "uniform sampler2D chart; varying vec3 vChart;\n" +
        shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
          if (length(vChart) > .27) {
            vec3 n = normalize(vChart);
            vec2 uvChart = vec2(.5 + atan(n.x, n.z) / 6.2831853, .5 + asin(clamp(n.y, -1., 1.)) / 3.1415927);
            diffuseColor.rgb = texture2D(chart, uvChart).rgb;
          }`)
    }
  })
}

// One soft halo for the cluster of flames. Depth testing keeps the archive light behind the door.
function candleHalo() {
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext("2d")!
  const falloff = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  falloff.addColorStop(0, "white")
  falloff.addColorStop(0.35, "rgba(255,255,255,0.20)")
  falloff.addColorStop(0.68, "rgba(255,255,255,0.035)")
  falloff.addColorStop(1, "rgba(255,255,255,0)")
  ctx.fillStyle = falloff
  ctx.fillRect(0, 0, 64, 64)
  const map = new THREE.CanvasTexture(canvas)
  const material = new THREE.SpriteMaterial({ map, color: 0xffa34e, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })
  return { material, dispose() { material.dispose(); map.dispose() } }
}

// Once the stage is built: load each hero prop's GLB, hide the replaced primitive meshes only
// after the GLB succeeds, and stand scaled copies at every recorded placement.
export async function standProps(stage: Stage, placements: PropPlacement[], { env = 0.55 } = {}) {
  if (!placements.length) return { stop: () => {} }
  const renderer = stage.flags.optimized === false ? undefined : stage.renderer
  const light = renderer && (stage.tier === "balanced" || stage.tier === "mobile")
  const instances: THREE.InstancedMesh[] = []
  const group = new THREE.Group()
  group.name = "hero-props"

  const byType = new Map<string, PropPlacement[]>()
  for (const p of placements) {
    const list = byType.get(p.type) ?? []
    list.push(p)
    byType.set(p.type, list)
  }

  const loadedRoots: THREE.Object3D[] = []
  let halo: ReturnType<typeof candleHalo> | undefined
  let stopped = false

  await Promise.all(
    [...byType.entries()].map(async ([type, list]) => {
      const def = list[0].def
      const base = served(`/asset-library/props/${def.id}/`)
      const url = base + (def.file ?? "lod0.glb")
      try {
        // Preserve the wood grain in the Balanced pier close-up. Keep the smaller mobile download.
        const closeup = def.id === "strongbox" && stage.tier === "balanced"
        const gltf = light && !def.file && def.id !== "globe" && !closeup
          ? await loadModel(base + "lod1.glb", renderer).catch(() => loadModel(url, renderer))
          : await loadModel(url, renderer)
        if (stopped) {
          disposeObject(gltf.scene)
          return
        }
        const template = gltf.scene
        template.updateMatrixWorld(true)
        const box = new THREE.Box3().setFromObject(template)
        const nat = box.getSize(new THREE.Vector3())
        const baseY = box.min.y
        if (def.id === "globe") globeChart(stage, template)

        const parts: THREE.Mesh[] = []
        template.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return
          parts.push(o)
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

        // Meshopt can put a translation and a quantization scale on the child.
        // Compose the same holder * scaled root * child as the original clone.
        const part = parts[0]
        const batch = renderer && list.length > 1 && parts.length === 1 && def.id !== "globe" && !(part instanceof THREE.SkinnedMesh)
        const child = batch ? template.matrixWorld.clone().invert().multiply(part.matrixWorld) : null
        const groups = new Map<number, THREE.Matrix4[]>()
        loadedRoots.push(template)
        for (let i = 0; i < list.length; i++) {
          const p = list[i]
          const sx = nat.x > 1e-4 ? p.width / nat.x : 1
          const sy = nat.y > 1e-4 ? p.height / nat.y : 1
          const sz = nat.z > 1e-4 ? p.depth / nat.z : 1
          const holder = new THREE.Group()
          holder.name = `hero-prop:${type}:${i}`
          holder.position.set(p.position[0], p.position[1], p.position[2])
          holder.quaternion.set(p.quaternion[0], p.quaternion[1], p.quaternion[2], p.quaternion[3])
          if (child) {
            holder.updateMatrix()
            const scale = new THREE.Matrix4().compose(new THREE.Vector3(0, -baseY * sy, 0), template.quaternion, new THREE.Vector3(sx, sy, sz))
            const matrix = holder.matrix.clone().multiply(scale).multiply(child)
            if (!part.geometry.boundingBox) part.geometry.computeBoundingBox()
            const bounds = part.geometry.boundingBox!.clone().applyMatrix4(matrix)
            const room = stage.roomVisibility ? stage.set.rooms.findIndex(({ box: b }) =>
              bounds.min.x >= b[0] && bounds.min.y >= b[1] && bounds.min.z >= b[2] &&
              bounds.max.x <= b[3] && bounds.max.y <= b[4] && bounds.max.z <= b[5]) : -1
            const matrices = groups.get(room) ?? []
            matrices.push(matrix)
            groups.set(room, matrices)
          } else {
            const inst = i === 0 ? template : template.clone(true)
            inst.scale.set(sx, sy, sz)
            inst.position.set(0, -baseY * sy, 0)
            holder.add(inst)
          }
          if (type === "candleStand" || type === "candle-stand-archive") {
            halo ??= candleHalo()
            const glow = new THREE.Sprite(halo.material)
            glow.position.y = p.height - 0.02
            glow.scale.setScalar(0.68)
            holder.add(glow)
          }
          if (holder.children.length) group.add(holder)
        }
        for (const [room, matrices] of groups) {
          const mesh = new THREE.InstancedMesh(part.geometry, part.material, matrices.length)
          mesh.name = `hero-prop:${type}:${room}`
          mesh.userData.room = room < 0 ? "exterior" : room
          matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
          mesh.castShadow = mesh.receiveShadow = true
          stage.roomVisibility?.members.push(mesh)
          group.add(mesh)
          instances.push(mesh)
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
      halo?.dispose()
      for (const mesh of instances) {
        const members = stage.roomVisibility?.members
        if (members?.includes(mesh)) members.splice(members.indexOf(mesh), 1)
        mesh.dispose()
      }
      for (const r of loadedRoots) disposeObject(r)
    },
  }
}
