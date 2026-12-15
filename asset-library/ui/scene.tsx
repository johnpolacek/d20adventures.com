"use client"

// A live scene in the asset library (scene.ts): the place fills its frame. Drag to turn the camera, scroll or pinch to
// move in and out, drag with two fingers or the right button to slide, and fly with W A S D. Where the camera can jump
// to is handed to whoever shows the scene, to lay out as it likes. The frame stays dark until the scene is whole: the set
// built, the cast standing as their figures and the camera where the scene opens. Then it fades in.

import { useEffect, useRef, useState } from "react"
import type { Scene as Opened, SceneOptions, Spot } from "../scene"

export interface Nav {
  shake?: () => void
  shots: Spot[]
  open: string
  go: (shot: string) => void
  lens?: (mm: number) => void
  lensMm?: () => number
  push?: (metres: number) => void
  orbit?: (rightRad: number, upRad: number) => void
}

export function Scene(props: Omit<SceneOptions, "onProgress" | "onPick"> & { beforeShadows?: boolean; beforeMaterials?: boolean; beforePost?: boolean; beforeVfx?: boolean; beforeAA?: boolean; fixedDpr?: boolean; onNav: (nav: Nav | null) => void; onPick: (shot: string) => void }) {
  const host = useRef<HTMLDivElement>(null)
  const queue = useRef(Promise.resolve())
  const [hud, setHud] = useState("")
  const scene = useRef<Opened | null>(null)
  const [status, setStatus] = useState<string | null>("Loading")
  // Where the camera stood when the scene was last taken down. A place built again in another look opens there, so
  // the two can be switched between at one view.
  const kept = useRef<{ place: string; room?: number[]; opening: boolean; position: number[]; target: number[]; fov: number } | null>(null)
  const { set, staging, iso, files, figures, painted, lookOn, initialShot, optimized, brush, tier, fixedDpr = false, beforeVfx = false, beforeAA = false, beforeShadows = false, beforeMaterials = false, beforePost = false, onNav, onPick, onLens } = props
  // Also remember a switch made while the set or figures are still loading.
  const fixed = useRef(fixedDpr)
  useEffect(() => {
    fixed.current = fixedDpr
    scene.current?.stage.setFlags({ dynamicResolution: fixedDpr ? false : undefined })
  }, [fixedDpr])
  const vfx = useRef(beforeVfx)
  useEffect(() => {
    vfx.current = beforeVfx
    if (scene.current) scene.current.stage.shared.beforeVfx.value = beforeVfx
  }, [beforeVfx])
  const aa = useRef(beforeAA)
  useEffect(() => {
    aa.current = beforeAA
    if (scene.current) scene.current.stage.shared.beforeAA.value = beforeAA
  }, [beforeAA])
  const post = useRef(beforePost)
  useEffect(() => {
    post.current = beforePost
    if (scene.current) scene.current.stage.shared.beforePost.value = beforePost
  }, [beforePost])
  const materials = useRef(beforeMaterials)
  useEffect(() => {
    materials.current = beforeMaterials
    if (scene.current) scene.current.stage.shared.beforeMaterials.value = beforeMaterials
  }, [beforeMaterials])
  const before = useRef(beforeShadows)
  useEffect(() => {
    before.current = beforeShadows
    if (scene.current) scene.current.stage.shared.beforeShadows.value = beforeShadows
  }, [beforeShadows])

  useEffect(() => {
    const el = host.current
    if (!el) return
    let gone = false
    const place = `${set}|${staging}|${iso}|${painted ?? ""}`
    setStatus("Loading")
    onNav(null)
    let timer: number | undefined
    // Rapid flips must not build two WebGL contexts at once.
    queue.current = queue.current.then(async () => {
        const { openScene } = await import("../scene")
        if (gone) return
        const opened = await openScene(el, { set, staging, iso, files, figures, painted, lookOn, initialShot, optimized, brush, tier,
          onProgress: message => { if (!gone) setStatus(message) }, onPick, onLens })
        if (gone) return opened.stop()
        scene.current = opened
        opened.stage.shared.beforeVfx.value = vfx.current
        opened.stage.shared.beforeAA.value = aa.current
        if (fixed.current) opened.stage.setFlags({ dynamicResolution: false })
        opened.stage.shared.beforePost.value = post.current
        opened.stage.shared.beforeMaterials.value = materials.current
        opened.stage.shared.beforeShadows.value = before.current
        const was = kept.current
        // Different sized halls get their own establishing shot. A visitor's
        // camera can still follow them across B anywhere inside both builds.
        const rooms = opened.stage.set.rooms
        const resized = was?.room && rooms.length && was.room.some((v, i) => v !== rooms[0].box[i])
        const stay = !!was && was.place === place && (!resized ||
          (!was.opening && rooms.some(({ box }) => was.position.every((v, i) => v > box[i] && v < box[i + 3]))))
        if (was && stay) {
          opened.stage.shot({ position: was.position, target: was.target, fov: was.fov } as Parameters<typeof opened.stage.shot>[0], { instant: true })
          const { camera, controls } = opened.stage
          camera.position.fromArray(was.position)
          controls?.target.fromArray(was.target)
          controls?.update()
          // Instant shots normally widen the lens again in portrait view, and resize() would re-apply activeFov.
          const camState = (opened.stage as unknown as { cam?: { activeFov?: number | null } }).cam
          if (camState) camState.activeFov = null
          camera.fov = was.fov
          camera.updateProjectionMatrix()
        }
        await opened.stage.firstFrame
        // The camera was sent to where the scene opens: let that be drawn before anything is seen.
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        if (gone) return
        if (!painted) {
          const stage = opened.stage
          const update = () => {
            const s = stage.stats()
            const mode = s.samples ? `${s.samples}× MSAA` : s.aa.toUpperCase()
            const scale = s.dynamicResolution ? `DRS ${Math.round(s.resolutionScale * 100)}%` : "fixed"
            const memory = stage.memoryMiB()
            const times = stage.gpuTimings()
            const gpu = times && Object.entries(times).map(([name, ms]) => `${name} ${ms.toFixed(2)}`).join(" · ")
            setHud([
              `Renderer ${optimized === false ? "Before" : "After"} (R) · ${s.tier} · AA ${stage.shared.beforeAA.value ? "Before" : "After"} (${mode}) · ${s.dpr.toFixed(2)} DPR (${scale}) · ${s.fps} FPS · HUD (H)`,
              `${s.calls} calls · ${s.triangles.toLocaleString()} tris · ${stage.renderer.info.memory.textures} textures · ≈${memory.maps.toFixed(1)} MiB maps · ≈${memory.targets.toFixed(1)} MiB targets`,
              gpu && `GPU ms (may overlap) · ${gpu}`,
            ].filter(Boolean).join("\n"))
          }
          update()
          timer = window.setInterval(update, 1000)
        }
        setStatus(null)
        const shake = (strength = 0.85, punch = 0.35) => opened.stage.jolt(strength, punch)
        onNav({
          shots: opened.shots,
          open: stay ? "" : opened.open,
          go: opened.go,
          shake: opened.stage.motion ? shake : undefined,
          lens: opened.lens,
          lensMm: opened.lensMm,
          push: opened.push,
          orbit: opened.orbit,
        })
        // For whoever is finding a view for a look: `__place.view()` in the console is the camera as a shot is written,
        // and `__place.lens(mm)` sets a 36mm full-frame focal length.
        ;(window as unknown as { __place?: unknown }).__place = {
          stage: opened.stage,
          shake,
          view: opened.view,
          go: opened.go,
          lens: opened.lens,
          lensMm: opened.lensMm,
          push: opened.push,
          orbit: opened.orbit,
          shots: opened.shots,
          open: opened.open,
        }
      })
      .catch((error) => {
        console.error(error)
        if (!gone) setStatus("This place could not be shown here.")
      })
    return () => {
      gone = true
      window.clearInterval(timer)
      delete (window as unknown as { __place?: unknown }).__place
      const st = scene.current?.stage
      if (st) {
        const at = st.controls?.target ?? st.camera.getWorldDirection(st.camera.position.clone()).multiplyScalar(10).add(st.camera.position)
        const position = st.camera.position.toArray()
        const first = st.shots[scene.current!.open]
        const opening = !!first && position.every((v, i) => Math.abs(v - first.position[i]) < 0.001) && Math.abs(st.camera.fov - first.fov) < 0.01
        kept.current = { place, room: st.set.rooms[0]?.box, opening, position, target: at.toArray(), fov: st.camera.fov }
      }
      scene.current?.stop()
      scene.current = null
      el.replaceChildren()
    }
  }, [set, staging, iso, files, figures, painted, lookOn, initialShot, optimized, brush, tier, onNav, onPick, onLens])

  return (
    <>
      <div className="up-lib-dark absolute inset-0" />
      <div ref={host} className={`absolute inset-0 transition-opacity duration-300 ${status ? "opacity-0" : "opacity-100"}`} />
      {!status && !painted && <div className="up-render-hud">{hud}</div>}
      {status && <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-[#e9dcc3] opacity-70">{status}</div>}
    </>
  )
}
