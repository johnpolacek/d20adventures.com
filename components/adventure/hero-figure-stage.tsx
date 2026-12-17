"use client"

import { STAGE_EXPOSURE } from "@d20/stage/render/exposure"
import { figureCaption, type HeroFigureRef, resolveHeroFigureRef } from "@d20/gm-core/host/figures"
import { Button } from "@d20/ui/button"
import { prefersReducedMotion } from "@d20/ui/motion"
import { Box, RotateCw } from "@d20/ui/pen-icons"
import { useEffect, useRef, useState } from "react"
import { served } from "@/lib/served"
import { cn } from "@/lib/utils"

// Preferred showcase animations in display order. Looping clips stay active; one-shot moves blend back into Idle.
const PREFERRED_CLIPS = ["Idle", "Walk", "Swing", "Dodge"] as const
const ONE_SHOT_CLIPS = new Set(["Swing", "Shoot", "Dodge", "Hit", "Claw", "Roar"])

function figureKindLabel(figure: HeroFigureRef): string {
  const caption = figureCaption(figure)
  if (figure.kind === "variant") return caption ? `3D Variant · ${caption}` : "3D Variant"
  if (figure.kind === "custom") return caption ? `Custom 3D · ${caption}` : "Custom 3D"
  return caption ? `3D Figure · ${caption}` : "3D Figure"
}

/**
 * Interactive spotlight turntable for a hero's 3D figure.
 * Loads the real rigged GLB on a dark stone-and-brass miniature plinth with soft shadows,
 * orbit controls, gentle auto-spin, and playable animation moves.
 */
export function HeroFigureStage({
  figure: rawFigure,
  name,
  active = true,
  compact = false,
  statusNote,
  className,
}: {
  figure: HeroFigureRef
  name: string
  /** Set false while covered by a dialog so only one WebGL canvas stays mounted at a time. */
  active?: boolean
  /** Compact height & minimal chrome for inline pickers. */
  compact?: boolean
  /** Optional live build progress pill (e.g. while a host builds a custom variant/sculpt). */
  statusNote?: string
  className?: string
}) {
  const figure = resolveHeroFigureRef(rawFigure)
  const frameRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(true)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [spin, setSpin] = useState(() => !prefersReducedMotion())
  const [interacted, setInteracted] = useState(false)
  const [clipNames, setClipNames] = useState<string[]>([])
  const [activeClip, setActiveClip] = useState<string>("Idle")

  const spinRef = useRef(spin)
  spinRef.current = spin
  const activeRef = useRef(active)
  activeRef.current = active
  const hoveredRef = useRef(false)
  const focusedRef = useRef(false)
  const nameRef = useRef(name)
  nameRef.current = name
  const playClipRef = useRef<((clipName: string) => void) | null>(null)

  const posterUrl = served(`${figure.folder}/thumb.webp`)
  const primaryUrl = served(`${figure.folder}/lod1.glb`)
  const fallbackUrl = served(`${figure.folder}/lod0.glb`)

  useEffect(() => {
    const el = frameRef.current
    if (!el) return
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: "160px" })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    const el = hostRef.current
    if (!el || !active || !inView) return
    let cancelled = false
    let raf = 0
    let cleanup: (() => void) | null = null

    setReady(false)
    setFailed(false)
    setClipNames([])
    setActiveClip("Idle")

    void (async () => {
      try {
        const [THREE, { OrbitControls }, { RoomEnvironment }, { gltfLoader }, { figureClips, isRigged }, { idleTiming, isIdleClip }, { attachCameraKeys }] = await Promise.all([
          import("three"),
          import("three/addons/controls/OrbitControls.js"),
          import("three/addons/environments/RoomEnvironment.js"),
          import("@d20/stage/figures/gltf"),
          import("@d20/stage/figures/clips"),
          import("@d20/stage/figures/idle"),
          import("@d20/stage/kit/camera-keys"),
        ])
        if (cancelled || !hostRef.current) return

        const width = el.clientWidth || 360
        const height = el.clientHeight || (compact ? 240 : 340)

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.setSize(width, height, false)
        renderer.toneMapping = THREE.AgXToneMapping
        renderer.toneMappingExposure = STAGE_EXPOSURE
        renderer.shadowMap.enabled = true
        renderer.shadowMap.type = THREE.PCFShadowMap
        renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:none"

        const scene = new THREE.Scene()
        const pmrem = new THREE.PMREMGenerator(renderer)
        const room = new RoomEnvironment()
        const envTex = pmrem.fromScene(room, 0.04).texture
        room.dispose()
        scene.environment = envTex
        scene.environmentIntensity = 0.6

        // Theatrical tabletop lighting: warm lantern key, cool moonlit rim, gentle brass fill.
        const key = new THREE.DirectionalLight("#fff0d6", 2.45)
        key.position.set(2.2, 4.4, 3.0)
        key.castShadow = true
        key.shadow.mapSize.set(1024, 1024)
        Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.4, bottom: -2.2, near: 0.5, far: 12 })
        key.shadow.normalBias = 0.02
        key.shadow.bias = -0.0005

        const rim = new THREE.DirectionalLight("#9fc4ff", 1.55)
        rim.position.set(-2.6, 2.8, -2.8)

        const kicker = new THREE.DirectionalLight("#fcd34d", 0.55)
        kicker.position.set(2.4, 1.4, -2.2)

        const hemi = new THREE.HemisphereLight("#dfe6ff", "#261d14", 0.4)
        scene.add(key, rim, kicker, hemi)

        const camera = new THREE.PerspectiveCamera(30, width / Math.max(1, height), 0.05, 50)
        const controls = new OrbitControls(camera, renderer.domElement)
        controls.enableDamping = true
        controls.dampingFactor = 0.07
        controls.enablePan = true
        controls.maxPolarAngle = Math.PI * 0.515
        controls.minPolarAngle = Math.PI * 0.18

        const onControlStart = () => {
          setSpin(false)
          setInteracted(true)
        }
        controls.addEventListener("start", onControlStart)
        const cameraKeys = attachCameraKeys(camera, controls, {
          minSpeed: 0.4,
          maxSpeed: 12,
          yRange: [0, 6],
          enabled: () => activeRef.current && (!compact || hoveredRef.current || focusedRef.current),
          onStart: onControlStart,
        })

        const turntable = new THREE.Group()
        scene.add(turntable)

        let released = false
        const disposeNode = (root: InstanceType<typeof THREE.Object3D>) => {
          root.traverse((o) => {
            if (!(o instanceof THREE.Mesh)) return
            o.geometry?.dispose()
            for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
              if (!m) continue
              for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose()
              m.dispose()
            }
          })
        }
        const release = () => {
          if (released) return
          released = true
          cameraKeys.dispose()
          controls.removeEventListener("start", onControlStart)
          controls.dispose()
          disposeNode(turntable)
          envTex.dispose()
          pmrem.dispose()
          renderer.dispose()
          renderer.forceContextLoss()
          el.replaceChildren()
        }
        cleanup = release

        const loader = await gltfLoader()
        let gltf
        try {
          gltf = await loader.loadAsync(primaryUrl)
        } catch {
          if (cancelled) return
          gltf = await loader.loadAsync(fallbackUrl)
        }
        if (cancelled) {
          disposeNode(gltf.scene)
          return
        }

        const root = gltf.scene
        root.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = true
            o.receiveShadow = true
            o.frustumCulled = false
          }
        })

        const box = new THREE.Box3().setFromObject(root)
        const size = box.getSize(new THREE.Vector3())
        const center = box.getCenter(new THREE.Vector3())
        root.position.set(-center.x, -box.min.y, -center.z)
        turntable.add(root)

        // Dark basalt miniature plinth with an antique brass inlay ring, scaled to the figure's footprint.
        const h = Math.max(size.y, 0.5)
        const footprint = Math.max(size.x, size.z, 0.35)
        const plinthRadius = Math.max(0.42, Math.min(0.95, footprint * 0.72))
        const plinthHeight = Math.max(0.055, h * 0.045)

        const plinth = new THREE.Mesh(
          new THREE.CylinderGeometry(plinthRadius * 0.96, plinthRadius, plinthHeight, 48),
          new THREE.MeshStandardMaterial({ color: "#1a171c", roughness: 0.88, metalness: 0.14 })
        )
        plinth.position.y = -plinthHeight / 2
        plinth.receiveShadow = true
        turntable.add(plinth)

        const rimRing = new THREE.Mesh(
          new THREE.TorusGeometry(plinthRadius * 0.955, Math.max(0.008, plinthHeight * 0.14), 12, 64),
          new THREE.MeshStandardMaterial({ color: "#c9a45c", roughness: 0.42, metalness: 0.78 })
        )
        rimRing.rotation.x = Math.PI / 2
        rimRing.position.y = -0.002
        turntable.add(rimRing)

        // Heroic three-quarter starting turn so the figure faces slightly toward the viewer.
        turntable.rotation.y = 0.28

        const fov = 30
        const aspect = width / Math.max(1, height)
        const halfV = THREE.MathUtils.degToRad(fov / 2)
        const halfH = Math.atan(Math.tan(halfV) * aspect)
        const totalH = h + plinthHeight
        const dist = Math.max((totalH * 0.62) / Math.tan(halfV), (Math.max(footprint, plinthRadius * 2) * 0.62) / Math.tan(halfH)) + footprint * 0.25

        camera.fov = fov
        camera.aspect = aspect
        camera.position.set(0, h * 0.56, dist)
        camera.updateProjectionMatrix()

        controls.target.set(0, h * 0.47, 0)
        controls.minDistance = Math.max(0.7, dist * 0.52)
        controls.maxDistance = Math.max(3.6, dist * 1.9)
        controls.update()

        // Animations: shared-skeleton clips for rigged figures, or embedded clips.
        const rawClips = gltf.animations.length ? gltf.animations : isRigged(root) ? figureClips(root, size.y) : []
        const byName = new Map(rawClips.map((c) => [c.name, c]))
        const curated = PREFERRED_CLIPS.filter((c) => byName.has(c))
        const available = curated.length > 0 ? [...curated] : rawClips.map((c) => c.name).filter(Boolean).slice(0, 4)

        let mixer: InstanceType<typeof THREE.AnimationMixer> | null = null
        let currentAction: InstanceType<typeof THREE.AnimationAction> | null = null
        let finishHandler: ((e: { action: InstanceType<typeof THREE.AnimationAction> }) => void) | null = null

        if (available.length > 0) {
          mixer = new THREE.AnimationMixer(root)
          setClipNames(available)
          const playClip = (clipName: string, offset = false) => {
            const clip = byName.get(clipName)
            if (!clip || !mixer) return
            const nextAction = mixer.clipAction(clip)
            const oneShot = ONE_SHOT_CLIPS.has(clipName) && byName.has("Idle")
            const timing = isIdleClip(clipName) ? idleTiming(`${nameRef.current}:${figure.folder}`, { duration: clip.duration }) : null
            nextAction.reset()
            nextAction.setEffectiveTimeScale(timing ? timing.pace : 1)
            if (oneShot) {
              nextAction.setLoop(THREE.LoopOnce, 1)
              nextAction.clampWhenFinished = true
            } else {
              nextAction.setLoop(THREE.LoopRepeat, Infinity)
              nextAction.clampWhenFinished = false
            }
            if (currentAction && currentAction !== nextAction) {
              currentAction.fadeOut(0.22)
              nextAction.fadeIn(0.22)
            }
            nextAction.play()
            if (offset && timing && timing.time > 0) {
              nextAction.time = timing.time
              mixer.update(0)
            }
            currentAction = nextAction
            setActiveClip(clipName)
          }
          finishHandler = (e) => {
            if (e.action === currentAction && byName.has("Idle")) playClip("Idle")
          }
          mixer.addEventListener("finished", finishHandler)
          playClipRef.current = (clipName) => playClip(clipName)
          const initial = available.find((n) => /^idle$/i.test(n)) ?? available[0]
          if (initial) playClip(initial, true)
        }

        el.replaceChildren(renderer.domElement)
        setReady(true)

        const resize = () => {
          if (!hostRef.current) return
          const w = hostRef.current.clientWidth || 360
          const ch = hostRef.current.clientHeight || (compact ? 240 : 340)
          camera.aspect = w / Math.max(1, ch)
          camera.updateProjectionMatrix()
          renderer.setSize(w, ch, false)
        }
        const ro = new ResizeObserver(resize)
        ro.observe(el)

        let last = performance.now()
        const tick = (now: number) => {
          if (cancelled) return
          raf = requestAnimationFrame(tick)
          if (document.hidden) {
            last = now
            return
          }
          const dt = Math.min((now - last) / 1000, 0.05)
          last = now
          mixer?.update(dt)
          if (spinRef.current) turntable.rotation.y += dt * 0.28
          cameraKeys.move(dt)
          controls.update()
          renderer.render(scene, camera)
        }
        raf = requestAnimationFrame(tick)

        cleanup = () => {
          cancelAnimationFrame(raf)
          ro.disconnect()
          if (mixer && finishHandler) mixer.removeEventListener("finished", finishHandler)
          mixer?.stopAllAction()
          playClipRef.current = null
          release()
        }
      } catch (err) {
        console.error(err)
        cleanup?.()
        cleanup = null
        if (!cancelled) setFailed(true)
      }
    })()

    return () => {
      cancelled = true
      cleanup?.()
      setReady(false)
    }
  }, [active, inView, primaryUrl, fallbackUrl, figure.hash, compact])

  return (
    <div
      ref={frameRef}
      onPointerEnter={() => {
        hoveredRef.current = true
      }}
      onPointerLeave={() => {
        hoveredRef.current = false
      }}
      onFocus={() => {
        focusedRef.current = true
      }}
      onBlur={() => {
        focusedRef.current = false
      }}
      className={cn(
        "relative overflow-hidden rounded-xl border border-accent-300/30 bg-[radial-gradient(ellipse_at_50%_20%,rgba(252,211,77,0.14)_0%,rgba(74,68,128,0.18)_38%,rgba(8,8,14,0.96)_78%)] shadow-[inset_0_0_40px_rgba(0,0,0,0.65)]",
        compact ? "h-60 sm:h-64" : "h-80 sm:h-[22rem]",
        className
      )}
    >
      {/* Subtle overhead theatrical beam */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[radial-gradient(ellipse_at_50%_0%,rgba(252,211,77,0.16),transparent_72%)]"
      />

      {/* Poster stays visible until the live 3D figure is framed, and acts as fallback if WebGL fails */}
      <img
        src={posterUrl}
        alt={`${name}’s 3D figure`}
        className={cn(
          "pointer-events-none absolute inset-0 m-auto h-full w-full object-contain p-5 transition-opacity duration-500",
          ready && !failed ? "opacity-0" : "opacity-90"
        )}
        onError={(e) => {
          e.currentTarget.style.display = "none"
        }}
      />

      {/* Live WebGL canvas */}
      <div
        ref={hostRef}
        tabIndex={0}
        aria-label={`Interactive 3D figure for ${name}`}
        className={cn("absolute inset-0 cursor-grab transition-opacity duration-500 outline-none active:cursor-grabbing", ready ? "opacity-100" : "opacity-0")}
      />

      {/* Top overlay: figure badge + spin toggle */}
      <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-10 flex items-center justify-between gap-2">
        {/* A compact stage sits in a card that already names the figure. */}
        {compact ? (
          <span />
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 font-mono text-4xs tracking-label text-accent-200 uppercase backdrop-blur-xs">
            <Box aria-hidden="true" className="size-3 text-accent-300" />
            <span className="max-w-[14rem] truncate">{figureKindLabel(figure)}</span>
          </span>
        )}
        {ready && !failed && (
          <Button
            variant="plain"
            type="button"
            aria-pressed={spin}
            onClick={() => setSpin((v) => !v)}
            className={cn(
              "pointer-events-auto inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-4xs tracking-label uppercase backdrop-blur-xs transition-colors",
              spin
                ? "border-accent-300/45 bg-accent-300/15 text-accent-200"
                : "border-white/15 bg-black/60 text-white/65 hover:border-white/30 hover:text-white"
            )}
          >
            <RotateCw aria-hidden="true" className={cn("size-3", spin && "animate-[spin_6s_linear_infinite] motion-reduce:animate-none")} />
            <span>{spin ? "Spin" : "Paused"}</span>
          </Button>
        )}
      </div>

      {/* Loading / build status pill */}
      {statusNote ? (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex justify-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-accent-300/40 bg-black/80 px-3 py-1.5 font-sans text-xs text-accent-100 backdrop-blur-xs">
            <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-accent-300 motion-reduce:animate-none" />
            <span>{statusNote}</span>
          </span>
        </div>
      ) : !ready && !failed && active ? (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/70 px-2.5 py-1 font-mono text-4xs tracking-label text-white/65 uppercase backdrop-blur-xs">
            <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-accent-300 motion-reduce:animate-none" />
            <span>Loading 3D…</span>
          </span>
        </div>
      ) : (
        ready &&
        !failed && (
          <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-10 flex flex-wrap items-center justify-between gap-2">
            {clipNames.length > 1 ? (
              <div role="group" aria-label="Figure animations" className="pointer-events-auto flex items-center gap-1">
                {clipNames.map((clip) => (
                  <Button
                    key={clip}
                    variant="plain"
                    type="button"
                    aria-pressed={activeClip === clip}
                    onClick={() => playClipRef.current?.(clip)}
                    className={cn(
                      "rounded-full border px-2 py-0.5 font-mono text-4xs tracking-label uppercase backdrop-blur-xs transition-colors",
                      activeClip === clip
                        ? "border-accent-300/55 bg-accent-300/20 text-accent-100"
                        : "border-white/15 bg-black/60 text-white/65 hover:border-white/30 hover:text-white"
                    )}
                  >
                    {clip}
                  </Button>
                ))}
              </div>
            ) : (
              <span />
            )}
            {!interacted && (
              <span className="rounded-full bg-black/55 px-2 py-0.5 font-sans text-3xs text-white/55 backdrop-blur-xs">
                Drag to turn
              </span>
            )}
          </div>
        )
      )}
    </div>
  )
}
