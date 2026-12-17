"use client"

import { CAMERA_KEYS_HINT } from "@d20/stage/kit/camera-keys"
import { STAGE_EXPOSURE } from "@d20/stage/render/exposure"
import { Box, Camera, ExternalLink, Layers, Play, RotateCw, X } from "@d20/ui/pen-icons"
import * as React from "react"
import NativeImage from "@d20/ui/native-image"
import { type Nav, Scene } from "@/asset-library/ui/scene"

export function StudioScene3DViewer({
  setId,
  stagingKey,
  figures,
  title,
  devStageUrl,
  className = "h-[440px]",
}: {
  setId: string
  stagingKey: string | null
  figures: Record<string, string>
  title: string
  devStageUrl?: string
  className?: string
}) {
  const [iso, setIso] = React.useState(false)
  const [nav, setNav] = React.useState<Nav | null>(null)
  const [activeShot, setActiveShot] = React.useState<string>("")

  const handleNav = React.useCallback((next: Nav | null) => {
    setNav(next)
    if (next?.open) setActiveShot(next.open)
  }, [])

  const handlePick = React.useCallback((shot: string) => {
    setActiveShot(shot)
  }, [])

  return (
    <div className="flex flex-col gap-2">
      <div className={`relative w-full overflow-hidden rounded-md border border-(--up-line) bg-[#120e0a] ${className}`}>
        <Scene
          set={setId}
          staging={stagingKey}
          iso={iso}
          files="/asset-library/characters"
          figures={figures}
          onNav={handleNav}
          onPick={handlePick}
        />

        {/* Top overlay bar */}
        <div className="pointer-events-none absolute inset-x-2 top-2 z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-1 rounded bg-black/65 px-2 py-1 text-[11px] text-[#f0e6cf] backdrop-blur-xs">
            <Box className="size-3 text-[#f2c97a]" />
            <span className="max-w-[200px] truncate font-medium">{title}</span>
          </div>
          <div className="pointer-events-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIso((v) => !v)}
              className={`inline-flex h-6 cursor-pointer items-center gap-1 rounded border px-2 text-[10px] font-semibold uppercase tracking-[0.06em] backdrop-blur-xs ${
                iso
                  ? "border-[#f2c97a] bg-[#f2c97a]/25 text-[#f2c97a]"
                  : "border-white/20 bg-black/60 text-[#f0e6cf] hover:border-[#f2c97a]/70"
              }`}
            >
              <Layers className="size-3" />
              {iso ? "Isometric" : "Stage View"}
            </button>
            {devStageUrl && (
              <a
                href={devStageUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-6 items-center gap-1 rounded border border-white/20 bg-black/60 px-2 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#f0e6cf] backdrop-blur-xs hover:border-[#f2c97a]/70"
              >
                /dev/stage
                <ExternalLink className="size-3" />
              </a>
            )}
          </div>
        </div>

        {/* Bottom shots bar */}
        {nav && nav.shots.length > 0 && (
          <div className="pointer-events-auto absolute inset-x-2 bottom-2 z-10 flex flex-wrap items-center gap-1 rounded bg-black/65 px-2 py-1.5 backdrop-blur-xs">
            <Camera className="mr-0.5 size-3 shrink-0 text-[#f2c97a]" />
            {nav.shots.slice(0, 10).map((shot) => (
              <button
                key={shot.key}
                type="button"
                onClick={() => {
                  setActiveShot(shot.key)
                  nav.go(shot.key)
                }}
                className={`cursor-pointer rounded border px-1.5 py-0.5 text-[10px] transition-colors ${
                  activeShot === shot.key
                    ? "border-[#f2c97a] bg-[#f2c97a]/25 text-[#f2c97a]"
                    : "border-white/15 text-[#e9dcc3]/85 hover:border-[#f2c97a]/60"
                }`}
              >
                {shot.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex items-center justify-between text-[11px] text-(--up-faint)">
        <span>Drag to orbit · Scroll to zoom · Right-drag to slide · {CAMERA_KEYS_HINT}</span>
        <span className="font-mono">{setId}</span>
      </div>
    </div>
  )
}

export function StudioFigure3DViewer({
  figureId,
  name,
  modelUrl,
  settingId,
}: {
  figureId: string
  name: string
  modelUrl: string
  settingId: string
}) {
  const hostRef = React.useRef<HTMLDivElement>(null)
  const [status, setStatus] = React.useState<string | null>("Loading 3D figure…")
  const [clipNames, setClipNames] = React.useState<string[]>([])
  const [activeClip, setActiveClip] = React.useState<string>("")
  const [autoSpin, setAutoSpin] = React.useState(true)
  const autoSpinRef = React.useRef(autoSpin)
  autoSpinRef.current = autoSpin
  const playClipRef = React.useRef<((clipName: string) => void) | null>(null)

  const bareId = figureId.includes("/") ? figureId.split("/").pop() ?? figureId : figureId

  React.useEffect(() => {
    const el = hostRef.current
    if (!el) return
    let cancelled = false
    let raf = 0
    let cleanup: (() => void) | null = null

    setStatus("Loading 3D figure…")
    setClipNames([])
    setActiveClip("")

    void (async () => {
      try {
        const [THREE, { OrbitControls }, { RoomEnvironment }, { gltfLoader }, { DEFAULT_IDLE_PACE, isIdleClip }, { attachCameraKeys }] = await Promise.all([
          import("three"),
          import("three/addons/controls/OrbitControls.js"),
          import("three/addons/environments/RoomEnvironment.js"),
          import("@d20/stage/figures/gltf"),
          import("@d20/stage/figures/idle"),
          import("@d20/stage/kit/camera-keys"),
        ])
        if (cancelled || !hostRef.current) return

        const width = el.clientWidth || 480
        const height = el.clientHeight || 420

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.setSize(width, height)
        renderer.toneMapping = THREE.AgXToneMapping
        renderer.toneMappingExposure = STAGE_EXPOSURE
        el.replaceChildren(renderer.domElement)

        const scene = new THREE.Scene()
        scene.background = new THREE.Color("#14110d")

        const pmrem = new THREE.PMREMGenerator(renderer)
        const room = new RoomEnvironment()
        const envTex = pmrem.fromScene(room, 0.04).texture
        room.dispose()
        scene.environment = envTex

        const key = new THREE.DirectionalLight("#fff1dc", 2.2)
        key.position.set(2.5, 4.5, 3.2)
        scene.add(key)

        const rim = new THREE.DirectionalLight("#9ec5ff", 0.9)
        rim.position.set(-2.5, 3, -3)
        scene.add(rim)

        const floor = new THREE.Mesh(
          new THREE.CircleGeometry(1.4, 48),
          new THREE.MeshStandardMaterial({ color: "#221c15", roughness: 0.9, metalness: 0.05 })
        )
        floor.rotation.x = -Math.PI / 2
        scene.add(floor)

        const camera = new THREE.PerspectiveCamera(35, width / height, 0.05, 50)
        camera.position.set(0, 1.35, 3.1)

        const controls = new OrbitControls(camera, renderer.domElement)
        controls.enableDamping = true
        controls.minDistance = 0.5
        controls.maxDistance = 12
        controls.target.set(0, 0.95, 0)
        controls.update()
        const cameraKeys = attachCameraKeys(camera, controls, {
          minSpeed: 0.4,
          maxSpeed: 12,
          yRange: [0, 6],
          onStart: () => setAutoSpin(false),
        })

        // Freed on unmount, and also when the model fails to load, so a bad model does not keep a WebGL context alive.
        let released = false
        const release = () => {
          if (released) return
          released = true
          cameraKeys.dispose()
          controls.dispose()
          envTex.dispose()
          pmrem.dispose()
          renderer.dispose()
          el.replaceChildren()
        }
        cleanup = release

        const loader = await gltfLoader()
        const gltf = await loader.loadAsync(modelUrl)
        if (cancelled) return

        const root = gltf.scene
        const box = new THREE.Box3().setFromObject(root)
        const size = box.getSize(new THREE.Vector3())
        const center = box.getCenter(new THREE.Vector3())
        root.position.set(-center.x, -box.min.y, -center.z)
        scene.add(root)

        const h = Math.max(size.y, 0.6)
        const dist = Math.max(2.1, h * 1.95)
        camera.position.set(0.35 * dist, h * 0.56, dist)
        controls.target.set(0, h * 0.5, 0)
        controls.update()

        let mixer: InstanceType<typeof THREE.AnimationMixer> | null = null
        let currentAction: InstanceType<typeof THREE.AnimationAction> | null = null
        const clips = gltf.animations ?? []

        if (clips.length > 0) {
          mixer = new THREE.AnimationMixer(root)
          const names = clips.map((c) => c.name).filter(Boolean)
          setClipNames(names)
          const playClip = (clipName: string) => {
            const found = clips.find((c) => c.name === clipName)
            if (!found || !mixer) return
            const nextAction = mixer.clipAction(found)
            if (currentAction && currentAction !== nextAction) {
              currentAction.fadeOut(0.2)
            }
            nextAction.reset().fadeIn(0.2).play()
            nextAction.setEffectiveTimeScale(isIdleClip(clipName) ? DEFAULT_IDLE_PACE : 1)
            currentAction = nextAction
            setActiveClip(clipName)
          }
          playClipRef.current = playClip
          const preferred =
            names.find((n) => /^idle$/i.test(n)) ??
            names.find((n) => /idle/i.test(n)) ??
            names[0]
          if (preferred) playClip(preferred)
        }

        setStatus(null)
        const clock = new THREE.Clock()

        const onResize = () => {
          if (!hostRef.current) return
          const w = hostRef.current.clientWidth || 480
          const ch = hostRef.current.clientHeight || 420
          camera.aspect = w / ch
          camera.updateProjectionMatrix()
          renderer.setSize(w, ch)
        }
        const ro = new ResizeObserver(onResize)
        ro.observe(el)

        const tick = () => {
          if (cancelled) return
          const dt = Math.min(clock.getDelta(), 0.05)
          if (mixer) mixer.update(dt)
          if (autoSpinRef.current) root.rotation.y += dt * 0.35
          cameraKeys.move(dt)
          controls.update()
          renderer.render(scene, camera)
          raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)

        cleanup = () => {
          cancelAnimationFrame(raf)
          ro.disconnect()
          playClipRef.current = null
          release()
        }
      } catch (err) {
        console.error(err)
        cleanup?.()
        cleanup = null
        if (!cancelled) setStatus("Could not load 3D figure.")
      }
    })()

    return () => {
      cancelled = true
      cleanup?.()
    }
  }, [modelUrl])

  return (
    <div className="space-y-2.5">
      <div className="relative h-[420px] w-full overflow-hidden rounded-md border border-(--up-line) bg-[#14110d]">
        <div ref={hostRef} className="absolute inset-0" />
        {status && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-[#e9dcc3]/80">
            {status}
          </div>
        )}
        <div className="pointer-events-auto absolute right-2 top-2 z-10 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoSpin((s) => !s)}
            className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded border px-2 text-[10px] font-semibold uppercase tracking-[0.06em] backdrop-blur-xs ${
              autoSpin
                ? "border-[#f2c97a] bg-[#f2c97a]/25 text-[#f2c97a]"
                : "border-white/20 bg-black/60 text-[#f0e6cf]"
            }`}
          >
            <RotateCw className="size-3" />
            Spin
          </button>
          <a
            href={`/settings/${encodeURIComponent(settingId)}/assets?id=${encodeURIComponent(bareId)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-7 items-center gap-1 rounded border border-white/20 bg-black/60 px-2 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#f0e6cf] backdrop-blur-xs hover:border-[#f2c97a]/70"
          >
            Asset Library
            <ExternalLink className="size-3" />
          </a>
        </div>
      </div>

      {clipNames.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Play className="size-3 text-(--up-muted)" />
          {clipNames.map((clip) => (
            <button
              key={clip}
              type="button"
              onClick={() => playClipRef.current?.(clip)}
              className={`up-pill cursor-pointer ${activeClip === clip ? "is-accent" : ""}`}
            >
              {clip}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between text-[11px] text-(--up-faint)">
        <span>{name} · Drag to orbit · Scroll to zoom · {CAMERA_KEYS_HINT}</span>
        <span className="font-mono">{figureId}</span>
      </div>
    </div>
  )
}

export function Studio3DModal({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
}) {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-lg border border-(--up-line) bg-(--up-bg) text-(--up-text) shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-(--up-line) bg-(--up-raise) px-5 py-3">
          <div className="min-w-0">
            <h3 className="truncate font-serif text-xl font-semibold text-(--up-strong)">{title}</h3>
            {subtitle && <div className="truncate font-mono text-[11px] text-(--up-faint)">{subtitle}</div>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close 3D viewer"
            className="grid size-8 place-items-center rounded border border-(--up-line) text-(--up-muted) hover:text-(--up-strong)"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  )
}

/**
 * A small live render of a figure for cards: random clips in slow motion, no controls.
 * It only holds a WebGL context while on screen, since browsers cap live contexts.
 */
export function StudioFigureMiniPreview({
  modelUrl,
  posterUrl,
  name,
  onOpen,
  className = "",
}: {
  modelUrl: string
  posterUrl?: string
  name: string
  onOpen?: () => void
  className?: string
}) {
  const frameRef = React.useRef<HTMLButtonElement>(null)
  const hostRef = React.useRef<HTMLDivElement>(null)
  const [visible, setVisible] = React.useState(false)
  const [ready, setReady] = React.useState(false)
  const [failed, setFailed] = React.useState(false)

  React.useEffect(() => {
    const el = frameRef.current
    if (!el) return
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: "120px" })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  React.useEffect(() => {
    const el = hostRef.current
    if (!el || !visible) return
    let cancelled = false
    let raf = 0
    let cleanup: (() => void) | null = null
    setReady(false)

    void (async () => {
      try {
        const [THREE, { RoomEnvironment }, { gltfLoader }, { figureClips, isRigged }] = await Promise.all([
          import("three"),
          import("three/addons/environments/RoomEnvironment.js"),
          import("@d20/stage/figures/gltf"),
          import("@d20/stage/figures/clips"),
        ])
        if (cancelled) return

        const width = el.clientWidth || 128
        const height = el.clientHeight || 176
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.setSize(width, height)
        renderer.toneMapping = THREE.AgXToneMapping
        renderer.toneMappingExposure = STAGE_EXPOSURE

        const scene = new THREE.Scene()
        const pmrem = new THREE.PMREMGenerator(renderer)
        const room = new RoomEnvironment()
        const envTex = pmrem.fromScene(room, 0.04).texture
        room.dispose()
        scene.environment = envTex
        const key = new THREE.DirectionalLight("#fff1dc", 2.2)
        key.position.set(2.5, 4.5, 3.2)
        scene.add(key)
        const rim = new THREE.DirectionalLight("#9ec5ff", 0.9)
        rim.position.set(-2.5, 3, -3)
        scene.add(rim)

        // Freed on unmount, and also when the model fails to load, so a bad model does not keep a WebGL context alive.
        let released = false
        const release = () => {
          if (released) return
          released = true
          envTex.dispose()
          pmrem.dispose()
          renderer.dispose()
          renderer.forceContextLoss()
          el.replaceChildren()
        }
        cleanup = release

        const loader = await gltfLoader()
        const gltf = await loader.loadAsync(modelUrl)
        if (cancelled) return

        const root = gltf.scene
        const box = new THREE.Box3().setFromObject(root)
        const size = box.getSize(new THREE.Vector3())
        const center = box.getCenter(new THREE.Vector3())
        root.position.set(-center.x, -box.min.y, -center.z)
        // A fixed three-quarter turn toward the camera, no spin.
        const pivot = new THREE.Group()
        pivot.add(root)
        pivot.rotation.y = 0.45
        scene.add(pivot)

        // Frame the whole figure: fit height and width to the tile's aspect.
        const h = Math.max(size.y, 0.4)
        const w = Math.max(size.x, size.z, 0.3)
        const fov = 30
        const camera = new THREE.PerspectiveCamera(fov, width / height, 0.05, 100)
        const halfV = THREE.MathUtils.degToRad(fov / 2)
        const halfH = Math.atan(Math.tan(halfV) * (width / height))
        const dist = Math.max((h * 0.56) / Math.tan(halfV), (w * 0.62) / Math.tan(halfH)) + w * 0.5
        camera.position.set(0, h * 0.55, dist)
        camera.lookAt(0, h * 0.5, 0)

        // Shared-skeleton figures carry no clips in the file, so build the game's own.
        const clips = gltf.animations.length ? gltf.animations : isRigged(root) ? figureClips(root, size.y) : []
        const mixer = clips.length ? new THREE.AnimationMixer(root) : null
        const SLOW = 0.35
        let current: InstanceType<typeof THREE.AnimationAction> | null = null
        let switchAt = 0
        const playNext = (now: number) => {
          if (!mixer) return
          const pool = clips.length > 1 ? clips.filter((c) => c !== current?.getClip()) : clips
          const clip = pool[Math.floor(Math.random() * pool.length)]
          const next = mixer.clipAction(clip)
          next.reset()
          next.timeScale = SLOW
          next.setLoop(THREE.LoopRepeat, Infinity)
          if (current && current !== next) next.crossFadeFrom(current, 0.8, false)
          next.play()
          current = next
          // One slowed pass, at least four seconds, so short moves still read.
          switchAt = now + Math.max(clip.duration / SLOW, 4)
        }

        el.replaceChildren(renderer.domElement)
        renderer.domElement.style.width = "100%"
        renderer.domElement.style.height = "100%"
        setReady(true)

        // 30 fps is plenty for slow motion and halves the GPU work per card.
        const clock = new THREE.Clock()
        let elapsed = 0
        let since = 0
        playNext(0)
        // Start each card at a different point so they don't move in step.
        mixer?.update(Math.random() * 2)
        const tick = () => {
          if (cancelled) return
          raf = requestAnimationFrame(tick)
          since += clock.getDelta()
          if (since < 1 / 30) return
          const dt = Math.min(since, 0.1)
          since = 0
          elapsed += dt
          if (mixer && elapsed >= switchAt) playNext(elapsed)
          mixer?.update(dt)
          renderer.render(scene, camera)
        }
        raf = requestAnimationFrame(tick)

        cleanup = () => {
          cancelAnimationFrame(raf)
          mixer?.stopAllAction()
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
  }, [visible, modelUrl])

  return (
    <button
      ref={frameRef}
      type="button"
      onClick={onOpen}
      title={`Inspect ${name} in 3D`}
      className={`group relative cursor-pointer overflow-hidden rounded border border-(--up-line) bg-[radial-gradient(ellipse_at_50%_85%,#2a2219_0%,#14110d_70%)] hover:border-(--up-accent) ${className}`}
    >
      {posterUrl && (
        <NativeImage
          src={posterUrl}
          alt=""
          fill
          className={`object-cover transition-opacity duration-300 ${ready ? "opacity-0" : "opacity-100"}`}
        />
      )}
      <div ref={hostRef} className={`absolute inset-0 transition-opacity duration-300 ${ready ? "opacity-100" : "opacity-0"}`} />
      {failed && !posterUrl && (
        <span className="absolute inset-0 grid place-items-center text-[10px] text-[#e9dcc3]/70">No preview</span>
      )}
      <span className="absolute bottom-1 right-1 inline-flex items-center gap-0.5 rounded bg-black/75 px-1 font-mono text-[9px] font-semibold text-[#f2c97a]">
        <Box className="size-2.5" />
        3D
      </span>
    </button>
  )
}
