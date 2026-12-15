"use client"

// Interactive 3D studio room for reviewing headless-Blender hero props (asset-library/props/<id>/).
// Supports switching LOD0 / LOD1, comparing live against the current Three.js stage builder
// (toggle or side-by-side), switching Studio vs Cabin Warm lighting, wireframe inspection,
// turntable, PNG capture, and reading every measured check from report.json.

import { createRand, hashSeed } from "@d20/stage/kit/rng"
import { createShared } from "@d20/stage/materials/atmosphere"
import { createMaterialLibrary } from "@d20/stage/materials/library"
import { served } from "@d20/stage/served"
import { SETS } from "@d20/stage/sets"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import type { SetSpec } from "@d20/stage/spec/set"
import { useCallback, useEffect, useRef, useState } from "react"
import { useToneMapping } from "./tone-mapping"
import * as THREE from "three"
import { OrbitControls } from "three/addons/controls/OrbitControls.js"
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js"
import { gltfLoader } from "@d20/stage/figures/gltf"
import type { Prop } from "../types"

type Params = Record<string, string | undefined>
type ViewMode = "glb" | "builder" | "split"
type LightMode = "studio" | "warm"
type SheetMode = "3d" | "preview" | "albedo" | "orm" | "normal"

const ORBIT_KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE"]
const PANEL = "up-lib-panel"
const pill = (on: boolean) => `up-lib-pill${on ? " is-on" : ""}`
const count = (n: number) => n.toLocaleString("en-US")

function discard(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    o.geometry.dispose()
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose()
      m.dispose()
    }
  })
}

async function loadBuilderMesh(builder: string, setKey: string): Promise<{ root: THREE.Group; tris: number; drawCalls: number; dispose: () => void } | null> {
  const loadSet = SETS[setKey as keyof typeof SETS]
  if (!loadSet) return null
  const rawSet = parseSet(await loadSet())
  const shared = createShared()
  const rand = createRand(hashSeed(rawSet.seed ?? 1))
  const library = createMaterialLibrary(rawSet.materials, shared, rand)
  await library.ready
  const synthetic: SetSpec = {
    ...rawSet,
    objects: [{ type: builder, at: [0, 0, 0] }],
  }
  const built = buildSetGeometry(synthetic, library)
  const root = new THREE.Group()
  const meshes = built.batch.flush(root)
  for (const ex of built.extras) root.add(ex)
  let tris = 0
  for (const m of meshes) {
    const geo = m.geometry
    tris += geo.index ? geo.index.count / 3 : (geo.attributes.position?.count ?? 0) / 3
  }
  const box = new THREE.Box3().setFromObject(root)
  root.position.y = -box.min.y
  return {
    root,
    tris: Math.round(tris),
    drawCalls: meshes.length,
    dispose: () => {
      for (const m of meshes) m.geometry.dispose()
      library.dispose()
    },
  }
}

interface RoomState {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  keyLight: THREE.DirectionalLight
  rimLight: THREE.DirectionalLight
  hemiLight: THREE.HemisphereLight
  floor: THREE.Mesh
  stage: THREE.Group
  glbRoot: THREE.Object3D | null
  builderRoot: THREE.Object3D | null
  builderDispose: (() => void) | null
  framedMode: ViewMode | null
  move?: (dt: number) => void
}

function setWireframe(root: THREE.Object3D | null, on: boolean) {
  if (!root) return
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if ("wireframe" in m) (m as THREE.MeshStandardMaterial).wireframe = on
    }
  })
}

export function PropRoom({ prop, home, propsFiles, params }: { prop: Prop; home: string; propsFiles: string; params: Params }) {
  const host = useRef<HTMLDivElement>(null)
  const room = useRef<RoomState | null>(null)
  const hasBuilder = Boolean(prop.builder && prop.sets.length > 0)

  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (hasBuilder && (params.view === "builder" || params.view === "split" || params.view === "glb")) return params.view
    return hasBuilder ? "split" : "glb"
  })
  const [lod, setLod] = useState(Math.max(0, Math.min(params.lod ? Number(params.lod) || 0 : 0, Math.max(0, prop.lods.length - 1))))
  const [light, setLight] = useState<LightMode>(params.light === "warm" ? "warm" : "studio")
  const [wire, setWire] = useState(false)
  const [turning, setTurning] = useState(params.turn === "1")
  const [sheet, setSheet] = useState<SheetMode>("3d")
  const [showParts, setShowParts] = useState(false)
  const [fps, setFps] = useState(0)
  const [loading, setLoading] = useState(false)
  const [builderStats, setBuilderStats] = useState<{ tris: number; drawCalls: number; setKey: string } | null>(null)

  // Initialize Three.js studio room once per prop
  useEffect(() => {
    const el = host.current
    if (!el) return
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:none"
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color("#100d0a")
    const pmrem = new THREE.PMREMGenerator(renderer)
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environmentIntensity = 0.55

    const keyLight = new THREE.DirectionalLight("#fff1dc", 2.4)
    keyLight.position.set(2.4, 3.8, 3.0)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(2048, 2048)
    Object.assign(keyLight.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2, near: 0.5, far: 14 })
    keyLight.shadow.normalBias = 0.02

    const rimLight = new THREE.DirectionalLight("#bfd0ff", 1.5)
    rimLight.position.set(-2.6, 2.8, -3.2)

    const hemiLight = new THREE.HemisphereLight("#dfe6ff", "#2a2018", 0.35)

    const floor = new THREE.Mesh(new THREE.CircleGeometry(3.6, 64), new THREE.MeshStandardMaterial({ color: "#26201a", roughness: 0.94 }))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true

    const stage = new THREE.Group()
    scene.add(keyLight, rimLight, hemiLight, floor, stage)

    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 60)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.maxPolarAngle = Math.PI * 0.52
    controls.minDistance = 0.4
    controls.maxDistance = 14

    const r: RoomState = {
      renderer,
      scene,
      camera,
      controls,
      keyLight,
      rimLight,
      hemiLight,
      floor,
      stage,
      glbRoot: null,
      builderRoot: null,
      builderDispose: null,
      framedMode: null,
    }
    room.current = r

    const size = () => {
      renderer.setSize(el.clientWidth, el.clientHeight, false)
      camera.aspect = el.clientWidth / Math.max(1, el.clientHeight)
      camera.updateProjectionMatrix()
    }
    const watch = new ResizeObserver(size)
    watch.observe(el)
    size()

    const held = new Set<string>()
    let fast = false
    const down = (e: KeyboardEvent) => {
      fast = e.shiftKey
      if (!ORBIT_KEYS.includes(e.code) || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement | null)?.closest?.("input, textarea, select")) return
      e.preventDefault()
      held.add(e.code)
    }
    const up = (e: KeyboardEvent) => {
      fast = e.shiftKey
      held.delete(e.code)
    }
    const blur = () => held.clear()
    addEventListener("keydown", down)
    addEventListener("keyup", up)
    addEventListener("blur", blur)

    r.move = (dt: number) => {
      if (!held.size) return
      const pace = dt * (fast ? 3 : 1)
      const way = (plus: string, minus: string) => (held.has(plus) ? 1 : 0) - (held.has(minus) ? 1 : 0)
      const off = camera.position.clone().sub(controls.target)
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), way("KeyD", "KeyA") * Math.PI * 0.5 * pace)
      const far = THREE.MathUtils.clamp(off.length() * (1 - way("KeyW", "KeyS") * 1.2 * pace), controls.minDistance, controls.maxDistance)
      off.setLength(far)
      controls.target.y = THREE.MathUtils.clamp(controls.target.y + way("KeyE", "KeyQ") * 1.2 * pace, 0, 3)
      camera.position.copy(controls.target).add(off)
    }

    let raf = 0
    let last = performance.now()
    let frames = 0
    let since = last
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      if (document.hidden) return void (last = now)
      r.move?.(Math.min(0.1, (now - last) / 1000))
      last = now
      controls.update()
      renderer.render(scene, camera)
      if (++frames && now - since > 1000) {
        setFps(Math.round((frames * 1000) / (now - since)))
        frames = 0
        since = now
      }
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      watch.disconnect()
      removeEventListener("keydown", down)
      removeEventListener("keyup", up)
      removeEventListener("blur", blur)
      controls.dispose()
      if (r.glbRoot) discard(r.glbRoot)
      r.builderDispose?.()
      pmrem.dispose()
      renderer.dispose()
      renderer.domElement.remove()
      room.current = null
    }
  }, [prop.id])

  // Load Blender GLB whenever LOD changes
  useEffect(() => {
    const r = room.current
    const file = prop.lods[lod]?.file
    if (!r || !file) return
    let stale = false
    setLoading(true)
    gltfLoader()
      .then((loader) => loader.loadAsync(served(`${propsFiles}/${prop.id}/${file}`)))
      .then((gltf) => {
        if (stale) return discard(gltf.scene)
        if (r.glbRoot) {
          r.stage.remove(r.glbRoot)
          discard(r.glbRoot)
        }
        const root = gltf.scene
        root.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return
          o.castShadow = o.receiveShadow = true
        })
        const box = new THREE.Box3().setFromObject(root)
        root.position.y = -box.min.y
        r.stage.add(root)
        r.glbRoot = root
        setWireframe(root, wire)
        layoutStage(r, viewMode, prop.bounds)
        setLoading(false)
      })
      .catch((err) => {
        console.error(err)
        setLoading(false)
      })
    return () => {
      stale = true
    }
  }, [prop.id, prop.lods, prop.bounds, lod, propsFiles])

  // Load matching Three.js stage builder once when needed for Builder / Side-by-Side comparison
  useEffect(() => {
    const r = room.current
    if (!r || !hasBuilder || !prop.builder || (viewMode === "glb" && !r.builderRoot)) return
    if (r.builderRoot) {
      layoutStage(r, viewMode, prop.bounds)
      return
    }
    let stale = false
    const setKey = prop.sets.find((s) => s.includes("mordava-river-pier")) ?? prop.sets[0]
    loadBuilderMesh(prop.builder, setKey)
      .then((res) => {
        if (stale || !res) {
          res?.dispose()
          return
        }
        r.stage.add(res.root)
        r.builderRoot = res.root
        r.builderDispose = res.dispose
        setBuilderStats({ tris: res.tris, drawCalls: res.drawCalls, setKey })
        setWireframe(res.root, wire)
        layoutStage(r, viewMode, prop.bounds)
      })
      .catch((err) => console.error(err))
    return () => {
      stale = true
    }
  }, [prop.builder, prop.sets, prop.bounds, hasBuilder, viewMode])

  // Update layout when viewMode changes
  useEffect(() => {
    const r = room.current
    if (!r) return
    layoutStage(r, viewMode, prop.bounds)
  }, [viewMode, prop.bounds])

  // Lighting preset: Studio neutral vs Cabin Warm (lantern key + night blue rim)
  useEffect(() => {
    const r = room.current
    if (!r) return
    if (light === "warm") {
      r.scene.background = new THREE.Color("#0b0a0e")
      r.scene.environmentIntensity = 0.28
      r.keyLight.color.set("#ffaa52")
      r.keyLight.intensity = 3.1
      r.keyLight.position.set(1.8, 2.2, 2.5)
      r.rimLight.color.set("#4a72b8")
      r.rimLight.intensity = 1.9
      r.hemiLight.color.set("#48628c")
      r.hemiLight.groundColor.set("#26170c")
      r.hemiLight.intensity = 0.42
    } else {
      r.scene.background = new THREE.Color("#100d0a")
      r.scene.environmentIntensity = 0.55
      r.keyLight.color.set("#fff1dc")
      r.keyLight.intensity = 2.4
      r.keyLight.position.set(2.4, 3.8, 3.0)
      r.rimLight.color.set("#bfd0ff")
      r.rimLight.intensity = 1.5
      r.hemiLight.color.set("#dfe6ff")
      r.hemiLight.groundColor.set("#2a2018")
      r.hemiLight.intensity = 0.35
    }
  }, [light])

  // Wireframe & turntable
  useEffect(() => {
    const r = room.current
    if (!r) return
    setWireframe(r.glbRoot, wire)
    setWireframe(r.builderRoot, wire)
  }, [wire])

  useEffect(() => {
    if (!room.current) return
    room.current.controls.autoRotate = turning
    room.current.controls.autoRotateSpeed = 2.0
  }, [turning])

  const tone = useToneMapping(room, params.tone)
  // Sync URL
  useEffect(() => {
    const q = new URLSearchParams({ prop: prop.id, view: viewMode, lod: String(lod) })
    if (light !== "studio") q.set("light", light)
    if (tone.aces) q.set("tone", "aces")
    if (turning) q.set("turn", "1")
    history.replaceState(null, "", `${home}?${q}`)
  }, [prop.id, viewMode, lod, light, turning, home, tone.aces])

  const savePng = useCallback(async () => {
    const r = room.current
    if (!r) return
    r.renderer.render(r.scene, r.camera)
    const blob = await new Promise<Blob | null>((done) => r.renderer.domElement.toBlob(done, "image/png"))
    if (!blob) return
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = `${prop.id}-${viewMode}-lod${lod}.png`
    link.click()
    URL.revokeObjectURL(link.href)
  }, [prop.id, viewMode, lod])

  const level = prop.lods[lod]
  const mapUrl =
    sheet === "preview"
      ? served(`${propsFiles}/${prop.id}/${prop.preview ?? "preview.png"}`)
      : sheet !== "3d"
        ? served(`${propsFiles}/${prop.id}/maps/${sheet}.png`)
        : null

  return (
    <>
      <div ref={host} className={`up-lib-dark absolute inset-0 ${sheet !== "3d" ? "invisible" : ""}`} />

      {mapUrl && (
        <div className="up-lib-dark absolute inset-0 flex items-center justify-center p-16">
          <img src={mapUrl} alt={`${prop.name} ${sheet}`} className="max-h-full max-w-full rounded border border-white/10 object-contain shadow-2xl" />
        </div>
      )}

      {/* Top-left controls panel */}
      <div className={`absolute top-3 left-3 ${PANEL}`}>
        {sheet === "3d" && tone.controls}
        {hasBuilder && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="w-12 opacity-60">View</span>
            <button type="button" className={pill(sheet === "3d" && viewMode === "split")} onClick={() => { setSheet("3d"); setViewMode("split") }}>
              Side by Side
            </button>
            <button type="button" className={pill(sheet === "3d" && viewMode === "glb")} onClick={() => { setSheet("3d"); setViewMode("glb") }}>
              Blender GLB
            </button>
            <button type="button" className={pill(sheet === "3d" && viewMode === "builder")} onClick={() => { setSheet("3d"); setViewMode("builder") }}>
              Current Builder
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1">
          <span className="w-12 opacity-60">Detail</span>
          {prop.lods.map((l, i) => (
            <button key={l.file} type="button" className={pill(sheet === "3d" && i === lod)} onClick={() => { setSheet("3d"); setLod(i) }}>
              LOD {i} · {count(l.triangles)}
            </button>
          ))}
          <button type="button" className={`ml-1 ${pill(wire)}`} onClick={() => setWire((w) => !w)}>
            Wire
          </button>
          <button type="button" className={pill(turning)} onClick={() => setTurning((t) => !t)}>
            Turntable
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <span className="w-12 opacity-60">Light</span>
          <button type="button" className={pill(light === "studio")} onClick={() => setLight("studio")}>
            Studio
          </button>
          <button type="button" className={pill(light === "warm")} onClick={() => setLight("warm")}>
            Cabin Warm
          </button>
          <span className="ml-2 opacity-60">Sheet</span>
          <button type="button" className={pill(sheet === "3d")} onClick={() => setSheet("3d")}>
            3D
          </button>
          {prop.preview && (
            <button type="button" className={pill(sheet === "preview")} onClick={() => setSheet("preview")}>
              Orthos
            </button>
          )}
          <button type="button" className={pill(sheet === "albedo")} onClick={() => setSheet("albedo")}>
            Albedo
          </button>
          <button type="button" className={pill(sheet === "orm")} onClick={() => setSheet("orm")}>
            ORM
          </button>
          <button type="button" className={pill(sheet === "normal")} onClick={() => setSheet("normal")}>
            Normal
          </button>
          <button type="button" className={`ml-1 ${pill(false)}`} onClick={savePng}>
            PNG
          </button>
        </div>

        <div className="font-mono text-4xs opacity-80">
          {level && `${count(level.triangles)} tris · 1 draw call · ${level.kilobytes} KB · ${level.texture} px PBR`}
          {" · "}
          {prop.bounds.map((v) => v.toFixed(2)).join(" × ")} m · {loading ? "…" : `${fps} fps`}
        </div>
        {builderStats && (
          <div className="font-mono text-4xs opacity-65">
            {viewMode === "split" ? "Left: " : ""}Current builder ({prop.builder}): {count(builderStats.tris)} tris · {builderStats.drawCalls} draw calls · used in {prop.sets.length} sets
            {viewMode === "split" ? "  |  Right: Blender GLB" : ""}
          </div>
        )}
        <div className="up-lib-hint text-4xs opacity-55">Drag to turn · scroll to zoom · W A S D Q E move · Shift faster · H hides panels</div>
      </div>

      {/* Top-right measured checks & parts table */}
      <div className={`absolute top-3 right-3 max-h-[calc(100%-24px)] w-80 overflow-y-auto ${PANEL}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className={`up-pill ${prop.checks.ok ? "is-good" : "is-bad"}`}>{prop.checks.ok ? "Checks Pass" : "Checks Fail"}</span>
            <span className="font-mono text-4xs opacity-75">max gap {prop.checks.maxGapMm.toFixed(2)} mm</span>
          </div>
          <button type="button" className={pill(showParts)} onClick={() => setShowParts((s) => !s)}>
            {prop.checks.parts.length} Parts
          </button>
        </div>
        <div className="font-mono text-4xs opacity-75">
          Budget: {count(prop.checks.totalTris)} / {count(prop.checks.triBudget)} tris · Cost: $0.00 (Blender bmesh)
        </div>
        {prop.notes && <div className="text-4xs leading-snug opacity-70">{prop.notes}</div>}

        {showParts && prop.checks.parts.length > 0 && (
          <div className="mt-1 border-t border-[var(--up-line)] pt-1.5 font-mono text-[11px]">
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-2 pb-1 opacity-55">
              <span>Part</span>
              <span className="text-right">Tris</span>
              <span className="text-right">Gap</span>
            </div>
            {prop.checks.parts.map((p) => (
              <div key={p.id} className="grid grid-cols-[1fr_auto_auto] gap-x-2 py-0.5 leading-tight">
                <span className="truncate" title={`${p.id} → ${Array.isArray(p.parent) ? p.parent.join(", ") : p.parent}`}>
                  {p.id}
                </span>
                <span className="text-right opacity-75">{count(p.tris)}</span>
                <span className={`text-right ${p.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"}`}>{p.gapMm.toFixed(2)} mm</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

function layoutStage(r: RoomState, mode: ViewMode, bounds: [number, number, number]) {
  const [w, d, h] = bounds
  const span = Math.max(w, d, h)
  const sep = w * 0.62

  if (r.glbRoot) {
    r.glbRoot.visible = mode === "glb" || mode === "split"
    r.glbRoot.position.x = mode === "split" ? sep : 0
  }
  if (r.builderRoot) {
    r.builderRoot.visible = mode === "builder" || mode === "split"
    r.builderRoot.position.x = mode === "split" ? -sep : 0
  }

  // Re-frame camera cleanly when switching between single and side-by-side layout
  const isSplit = mode === "split"
  const wasSplit = r.framedMode === "split"
  if (r.framedMode === null || isSplit !== wasSplit) {
    const dist = isSplit ? span * 3.1 : span * 2.15
    r.controls.target.set(0, h * 0.48, 0)
    r.camera.position.set(isSplit ? dist * 0.12 : dist * 0.52, Math.max(h * 0.95, dist * 0.42), dist * 0.88)
    r.controls.update()
    r.framedMode = mode
  }
}
