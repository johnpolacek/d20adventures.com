"use client"

// The d20.
// - D20Solid, the roll card's: a real icosahedron in three.js, in burnished metal, that tumbles and settles with a face to you.
//   Numbered, its twenty faces carry their numbers and it comes to rest on the one rolled.
// - D20Shape, kept for the dev lab: the outline a real one shows in photographs, seen slightly from above and to one
//   side (a true icosahedron tilted 20° toward the viewer, turned 22° and rolled 8° from face-on, through a 30° lens),
//   with the corners rounded the way tumbled dice are; face-on, a d20 is a plain regular hexagon and reads as any die.

import { emitStageDiagnostic, errorDetails } from "@d20/stage/diagnostics"
import { DIE_INKS, DIE_LENS, DIE_LIGHTS, DIE_TILTED, DIE_TONES, type DieTone, dieGeometry, dieMaterial, dieTexture, idleDie, restOn, throwDie, type Tumble, tumbleDie } from "@d20/stage/die"
import { served } from "@d20/stage/served"
import { useEffect, useId, useRef, useState } from "react"
import * as THREE from "three"
import { prefersReducedMotion as still } from "../motion"

export const D20_OUTLINE =
  "M10.4 73.4Q4.2 70.1 5.2 63.2L11.2 21.3Q12.2 14.4 19.1 13.0L60.9 4.4Q67.8 3.0 72.3 8.4L85.3 23.7Q89.8 29.1 91.4 35.9L94.2 48.6Q95.8 55.4 92.2 61.4L86.2 71.3Q82.6 77.3 76.8 81.3L59.8 93.0Q54.0 97.0 47.8 93.7Z"

export function D20Shape({ className }: { className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "")
  return (
    <svg viewBox="-2 -2 104 104" aria-hidden="true" className={className}>
      <defs>
        <radialGradient id={`${id}-fill`} cx="38%" cy="30%" r="78%">
          <stop offset="0" stopColor="#5a3d27" />
          <stop offset="0.78" stopColor="#1c1410" />
        </radialGradient>
        <clipPath id={`${id}-clip`}>
          <path d={D20_OUTLINE} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-clip)`} style={{ isolation: "isolate" }}>
        <rect x="0" y="0" width="100" height="100" fill={`url(#${id}-fill)`} />
        <image href={served("/images/app/backgrounds/buried.png")} x="0" y="0" width="100" height="100" preserveAspectRatio="xMidYMid slice" style={{ mixBlendMode: "overlay" }} />
      </g>
      <path d={D20_OUTLINE} fill="none" stroke="#e3b67c" strokeWidth="2.6" strokeLinejoin="round" />
    </svg>
  )
}

export type D20Tone = "gold" | "char"


// A true icosahedron in burnished bronze, its edges bevelled when it is numbered, at rest with one face square to the
// viewer and a corner up, so a number laid over the middle sits on that face. Each change of `roll` tumbles it about a
// random axis, slowing, back to rest over `seconds`. A `tone` turns the die gold or charred over half a second.
// `numbered` paints each face's number on it: the die then waits tilted, with no face square to the viewer, turns
// slowly while `idle`, and each roll brings it to rest on `face`. `landed` puts it there at once: a tumble cut short.
export function D20Solid({
  size,
  roll,
  seconds = 1.2,
  tone,
  numbered = false,
  face,
  idle = false,
  landed = false,
  className,
}: {
  size: number
  roll: number
  seconds?: number
  tone?: D20Tone
  numbered?: boolean
  face?: number
  idle?: boolean
  landed?: boolean
  className?: string
}) {
  const host = useRef<HTMLDivElement>(null)
  const [fallback, setFallback] = useState(false)
  const start = useRef<((face?: number) => void) | null>(null)
  const recolor = useRef<((tone: D20Tone | undefined) => void) | null>(null)
  const show = useRef<((face: number) => void) | null>(null)
  const drift = useRef<((on: boolean) => void) | null>(null)
  // The face the die is on, or is tumbling to, kept so a die rebuilt at a new size shows it again.
  const settled = useRef<number | null>(null)
  const landing = useRef(face)
  landing.current = face
  useEffect(() => {
    const el = host.current
    if (!el) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch (err) {
      const details = errorDetails(err)
      emitStageDiagnostic({
        category: "webgl_context_loss",
        code: "D20_WEBGL_INIT_FAILED",
        severity: "warning",
        source: "ui.d20",
        message: details.message,
        stack: details.stack,
        recoverable: true,
      })
      setFallback(true)
      return
    }
    setFallback(false)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(size, size)
    renderer.domElement.style.display = "block"
    el.append(renderer.domElement)
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(DIE_LENS.fov, 1, 0.1, 20)
    camera.position.set(0, 0, DIE_LENS.distance)
    const { sky, sun, fill } = DIE_LIGHTS
    scene.add(new THREE.HemisphereLight(sky.color, sky.ground, sky.intensity))
    for (const { color, intensity, from } of [sun, fill]) {
      const light = new THREE.DirectionalLight(color, intensity)
      light.position.set(from[0], from[1], from[2])
      scene.add(light)
    }
    const geo = dieGeometry(numbered)
    const mat = dieMaterial(numbered)
    // The painted sheets, one a tone, made as they are needed.
    const maps = new Map<DieTone, THREE.CanvasTexture>()
    const mapOf = (t: DieTone) => {
      const map = maps.get(t) ?? dieTexture(t)
      maps.set(t, map)
      return map
    }
    const paint = (t: DieTone) => {
      mat.map = mat.emissiveMap = mapOf(t)
    }
    if (numbered) paint("base")
    const die = new THREE.Mesh(geo, mat)
    scene.add(die)
    die.quaternion.copy(numbered ? (settled.current ? restOn(geo, settled.current - 1) : DIE_TILTED) : restOn(geo, 0))
    renderer.render(scene, camera)

    type DieMotion =
      | { kind: "settled" }
      | { kind: "idle"; startedAt: number }
      | { kind: "tumbling"; startedAt: number; tumble: Tumble }
    type ToneFade = {
      startedAt: number
      from: { color: THREE.Color; emissive: THREE.Color; glow: number; metalness: number; roughness: number }
      target: { color: THREE.Color; emissive: THREE.Color; glow: number; metalness: number; roughness: number }
    }

    let motion: DieMotion = { kind: "settled" }
    let toneFade: ToneFade | null = null
    let raf = 0

    const renderFrame = (now: number) => {
      raf = 0
      if (motion.kind === "tumbling") {
        const t = Math.min(1, (now - motion.startedAt) / (seconds * 1000))
        die.position.y = tumbleDie(die.quaternion, motion.tumble, t, numbered)
        if (t >= 1) motion = { kind: "settled" }
      } else if (motion.kind === "idle") {
        die.position.y = idleDie(die.quaternion, (now - motion.startedAt) / 1000)
      }
      if (toneFade) {
        const t = Math.min(1, (now - toneFade.startedAt) / 500)
        const e = t * t * (3 - 2 * t)
        mat.color.lerpColors(toneFade.from.color, toneFade.target.color, e)
        mat.emissive.lerpColors(toneFade.from.emissive, toneFade.target.emissive, e)
        mat.emissiveIntensity = toneFade.from.glow + (toneFade.target.glow - toneFade.from.glow) * e
        mat.metalness = toneFade.from.metalness + (toneFade.target.metalness - toneFade.from.metalness) * e
        mat.roughness = toneFade.from.roughness + (toneFade.target.roughness - toneFade.from.roughness) * e
        if (t >= 1) toneFade = null
      }
      renderer.render(scene, camera)
      if (motion.kind !== "settled" || toneFade !== null) {
        raf = requestAnimationFrame(renderFrame)
      }
    }

    const drive = () => {
      if (raf !== 0) {
        cancelAnimationFrame(raf)
        raf = 0
      }
      renderFrame(performance.now())
    }

    start.current = (to) => {
      settled.current = numbered && to ? to : null
      motion = { kind: "tumbling", startedAt: performance.now(), tumble: throwDie(die.quaternion, restOn(geo, numbered && to ? to - 1 : 0)) }
      drive()
    }
    show.current = (to) => {
      settled.current = to
      motion = { kind: "settled" }
      die.quaternion.copy(restOn(geo, to - 1))
      die.position.y = 0
      drive()
    }
    // Waiting to be rolled, the die turns slowly and rises and falls a little.
    drift.current = (on) => {
      if (!on || still()) {
        if (motion.kind === "idle") {
          motion = { kind: "settled" }
          drive()
        }
        return
      }
      motion = { kind: "idle", startedAt: performance.now() }
      drive()
    }
    recolor.current = (next) => {
      const to = DIE_TONES[next ?? "base"]
      // A numbered die's colour is in its sheet, which changes at once. The shine and the glow follow.
      if (numbered) paint(next ?? "base")
      toneFade = {
        startedAt: performance.now(),
        from: { color: mat.color.clone(), emissive: mat.emissive.clone(), glow: mat.emissiveIntensity, metalness: mat.metalness, roughness: mat.roughness },
        target: {
          color: new THREE.Color(numbered ? 0xffffff : to.color),
          emissive: new THREE.Color(to.emissive),
          glow: to.glow,
          // One with no numbers has no relief sheet for these to be a share of.
          metalness: to.metalness * (numbered ? 1 : 0.9),
          roughness: to.roughness * (numbered ? 1 : 0.42),
        },
      }
      drive()
    }
    return () => {
      cancelAnimationFrame(raf)
      raf = 0
      start.current = null
      recolor.current = null
      show.current = null
      drift.current = null
      for (const map of maps.values()) map.dispose()
      geo.dispose()
      mat.dispose()
      // Each roll in the narration is a new die, and a browser keeps only so many WebGL contexts: this one goes now.
      renderer.forceContextLoss()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [size, seconds, numbered])
  // With reduced motion there is no tumble: the die shows its face at once.
  useEffect(() => {
    if (face && still()) show.current?.(face)
  }, [face, size, seconds, numbered])
  useEffect(() => {
    if (face && landed) show.current?.(face)
  }, [landed, face, size, seconds, numbered])
  useEffect(() => {
    if (roll > 0) start.current?.(landing.current)
  }, [roll])
  useEffect(() => {
    recolor.current?.(tone)
  }, [tone, size, seconds, numbered])
  useEffect(() => {
    drift.current?.(idle)
  }, [idle, size, seconds, numbered])
  if (fallback) {
    const ink = DIE_INKS[tone ?? "base"]
    return (
      <div
        className={className}
        style={{ width: size, height: size }}
        aria-hidden={!numbered || undefined}
      >
        <div
          className="grid h-full w-full place-items-center rounded-full border font-display font-semibold shadow-inner"
          style={{
            background: `radial-gradient(circle at 35% 30%, ${ink.light}, ${ink.dark})`,
            borderColor: ink.bevel,
            color: ink.number,
            fontSize: Math.max(12, Math.round(size * 0.36)),
          }}
        >
          {numbered ? (face ?? "20") : ""}
        </div>
      </div>
    )
  }
  return <div ref={host} className={className} style={{ width: size, height: size }} />
}
