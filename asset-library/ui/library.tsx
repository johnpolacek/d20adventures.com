"use client"

// The asset library's page, at /settings/<setting>/assets in the workspace and on the site. It wears Ledger, the look of
// the pages that are read (packages/ui/src/ledger/ledger.css), with its own few classes in library.css. One bar stays under the
// site's header wherever the visitor is: the library's name, its tabs and a search, then the filters of a grid or
// the way back from an asset. It opens on the places, each under the adventure it belongs to, and the characters
// open on the party. A grid is narrowed by a search or a filter. A card opens the asset itself, in the frame below the bar:
//   - a character with a 3D figure stands in a lit room, dark in both looks as the game shows it, at any detail level and in any clip the game plays
//     (asset-library/clips.ts), and one without shows its card;
//   - a place is assembled and live (scene.ts): a variant, with one of its encounters as that encounter opens or
//     empty, as the stage shows it or as an isometric cut-away, with a camera the visitor moves.
// Sounds open nowhere: each card plays its takes in place, one sound at a time.

import { useNarratorVoice } from "@d20/ui/sound/use-narrator"
import { assignCastVoices, type VoiceId, voiceLabel } from "@d20/ui/sound/voices"
import { sampleTalk, talkSource } from "./speech-preview"
import { useVfxSwitch } from "./vfx-switch"
import { CAMERA_KEYS_HINT, CAMERA_KEYS_HINT_NO_LR_ARROWS } from "@d20/stage/kit/camera-keys"
import { TIER_NAMES, type TierName } from "@d20/stage/quality"
import { gestureNames, postureNames, type BodyCue } from "@d20/stage/figures/body-language"
import { bodyPreview } from "./body-preview"
import { EXPRESSIONS, Face, type Expression } from "@d20/stage/figures/face"
import { type Armed, arm } from "@d20/stage/figures/fight"
import { carry, fingered, wield } from "@d20/stage/figures/hold"
import { DEFAULT_IDLE_PACE, isIdleClip } from "@d20/stage/figures/idle"
import { type Modelled, modelled, takenBy } from "@d20/stage/figures/modelled"
import { rigFor, type Rig } from "@d20/stage/figures/ik"
import { PoseTuner, type PoseRoom } from "./pose-tuner"
import { Button } from "@d20/ui/button"
import { gsap, prefersReducedMotion } from "@d20/ui/motion"
import { ArrowLeft, Expand, Layers, Shrink, X } from "@d20/ui/pen-icons"
import { type CSSProperties, createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { useHairShading } from "./hair-shading"
import { useToneMapping } from "./tone-mapping"
import * as THREE from "three"
import { OrbitControls } from "three/addons/controls/OrbitControls.js"
import { TransformControls } from "three/addons/controls/TransformControls.js"
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js"
import { applyFinish, finishOf } from "@d20/stage/figures/finish"
import { gltfLoader } from "@d20/stage/figures/gltf"
import { HeldFlames } from "@d20/stage/held-flames"
import { createShared } from "@d20/stage/materials/atmosphere"
import { alternativeFor, alternativesFor, libraryLook, treeTrials } from "../alternatives"
import { figureClips, isRigged, MOVE_NAMES } from "../clips"
import { served } from "@d20/stage/served"
import { holdProps } from "../props"
import { EARLIER_LOOKS } from "../looks-earlier"
import { paintedDays } from "../paintings"
import { hasIso } from "../scene"
import { type Asset, figureOf, findAsset, libraryAddress, TABS, type Tab, tabOf, versionsOf } from "../address"
import type { Character, Fields, Figure, Library, Picture, Place, Sound } from "../types"
import { effectCards, effectFields, effectGroups, matchesEffect, spellCoverage } from "../effects"
import { coverageFilter, filterCoverage, EffectTile, EffectsRoom, SpellCoverage } from "./effects-room"
import { equipmentCount } from "./equipment-controls"
import { MovementRoom, obstacleCount } from "./movement-room"
import { WeaponRoom, weaponCount } from "./weapon-room"
import { combatFields, combatScenes } from "../combat"
import { CombatRoom } from "./combat-room"
import { PropRoom } from "./prop-room"
import { attachOrbitKeys } from "./orbit-keys"
import { type Nav, Scene } from "./scene"
import {
  applySocketTransform,
  buildSocketProxy,
  disposeSocketObject,
  listSocketBones,
  loadCustomPropFile,
  readSocketSnapshot,
  type SocketSnapshot,
} from "./socket-tuner"
import { LibraryTitle, pushed, useAddress, useOpening } from "./use-address"
import { useHistory } from "./use-history"
import "./library.css"

// Where the figures' files are served from, how what is shown is kept in the address, and, for a scene, which
// character's figure stands for a cast id.
const Config = createContext<{ files: string; write: (fields: Fields) => void; figures: Record<string, string> }>({ files: "/asset-library/characters", write: () => {}, figures: {} })

// A toggle in a panel over an asset, and the panel itself (library.css).
const pill = (on: boolean) => `up-lib-pill${on ? " is-on" : ""}`
const PANEL = "up-lib-panel"
// Room for the panels beside the 3D, so they start open.
const roomy = () => matchMedia("(min-width: 1200px) and (min-height: 561px)").matches
const count = (n: number) => n.toLocaleString("en-US")
const SMALL = new Set(["a", "an", "and", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with"])
// Title case, as names read in the game: small words stay small unless they open the name or follow a colon.
const named = (s: string) =>
  s
    .replaceAll("-", " ")
    .split(" ")
    .map((w, i, all) => (i > 0 && !all[i - 1].endsWith(":") && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ")
const scene = (staging: string) => named(staging.split("/")[1] ?? staging)
// The tabs that open on one room of their own in place of cards.
const isRoom = (tab: Tab) => tab === "weapons" || tab === "equipment" || tab === "movement"

// A step of a held clip, in frames a second.
const FRAMES = 30
const scenes = (n: number) => `${n} ${n === 1 ? "Scene" : "Scenes"}`
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
// A day as it is read: "2026-11-19" is "Nov 19, 2026".
const day = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return `${MONTHS[m - 1] ?? ""} ${d}, ${y}`
}
// Who made a figure's model, and who rigged it, from "Hi3D v3.0 on fal, rigged by Hyper3D": a figure rigged in the
// workspace (rig.py, in Blender) names no rigger.
const maker = (f: Figure) => f.source.generator.split(" on ")[0]
// Hi3D's terms ask that what it made be credited "Generated by Hi3D" wherever it is shown (asset-library/README.md,
// What the generators allow). The card is narrow, so it drops the version.
const credit = (f: Figure, short = false) => (maker(f).startsWith("Hi3D") ? `Generated by ${short ? "Hi3D" : maker(f)}` : maker(f))
const rigger = (f: Figure) => {
  const by = /rigged by (.*)$/.exec(f.source.generator)?.[1]
  return by ? `Rigged by ${named(by)}` : "Rigged in Blender"
}
// ── A figure in a lit room ──
interface Room extends PoseRoom {
  body?: ReturnType<typeof bodyPreview>
  face?: Face
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  floor: THREE.Mesh<THREE.CircleGeometry>
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  figure: THREE.Object3D | null
  mixer: THREE.AnimationMixer | null
  clips: THREE.AnimationClip[]
  action: THREE.AnimationAction | null
  // What the figure holds (props.ts), moved with it each frame.
  carried: { follow?: (weight: number) => void; update: (weight?: number) => void; dispose: () => void } | null
  // Its weapons, and its arms put where a fight move needs them (packages/stage/src/figures/fight.ts), as the game does.
  armed: Armed | null
  // What it was modelled holding, left out while a move puts a weapon in that hand, as the game does.
  modelled: Modelled | null
  // Fire on what it holds, burned as the game burns it, once a figure with any is shown.
  burn: (dt: number) => void
  framed: boolean
  // Interactive weapon/prop socket gizmo (socket-tuner.ts), created lazily when Socket mode is opened.
  gizmo: TransformControls | null
  socketObj: THREE.Object3D | null
  socketOwned: THREE.Object3D | null
  socketBaseline: { pos: THREE.Vector3; quat: THREE.Quaternion; scale: THREE.Vector3 } | null
  // The camera moved by the keys held, each frame.
  move?: (dt: number) => void
}

// The weapon a clip needs goes in its hand, in place of any it was modelled holding there.
function takeUp(r: Room, clip: string) {
  const weapon = r.armed?.show(clip) ?? null
  r.modelled?.clear(takenBy(weapon))
}

function selectAnimation(r: Room, next: THREE.AnimationClip, cue: BodyCue, paused: boolean, at?: number) {
  if (!r.mixer) return
  r.armed?.before()
  r.body?.stop()
  let action: THREE.AnimationAction
  if (r.body && (cue.gesture || cue.posture)) {
    action = r.body.play(cue)
  } else {
    if (paused) r.mixer.stopAllAction()
    action = r.mixer.clipAction(next).reset().play()
    action.setEffectiveTimeScale(isIdleClip(next.name) ? DEFAULT_IDLE_PACE : 1)
    if (!paused && r.action && r.action !== action && r.action.getMixer() === r.mixer) r.action.crossFadeTo(action, 0.2, false)
  }
  r.action = action
  const duration = action.getClip().duration
  // A newly chosen gesture should be visible even when playback is paused.
  action.time = Math.min(at ?? (paused && cue.gesture ? duration * 0.4 : 0), Math.max(0, duration - 1e-4))
  action.paused = paused
  takeUp(r, next.name)
}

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

function frameFigure(r: Room | null, height: number, close: boolean, frame?: Figure["faceFrame"]) {
  if (!r?.figure) return
  const head = close && r.figure.getObjectByName("Head")
  const target = r.controls.target
  if (head) {
    head.getWorldPosition(target)
    target.add(new THREE.Vector3(0, frame?.lift ?? 0.091, frame?.forward ?? 0.06))
  } else target.set(0, height / 2, 0)
  r.camera.position.copy(target).add(head ? new THREE.Vector3(0, 0.004, frame?.distance ?? 0.68) : new THREE.Vector3(0, 0.14, height * 2.2))
  r.controls.update()
}

// `address` is the character it is a figure of, and the figure itself when it is not the one that stands for them now.
function FigureRoom({ figure, address, params, comparing, faceFrame, voice }: { voice?: VoiceId; faceFrame?: Figure["faceFrame"]; comparing: boolean; figure: Figure; address: { id: string; v?: string }; params: Fields }) {
  const config = useContext(Config)
  const host = useRef<HTMLDivElement>(null)
  const room = useRef<Room | null>(null)
  // It opens at the second level, a seventh the size of the full figure, so a crowd of visitors costs little to serve.
  // The full figure is a click away, and `lod=0` in the address opens it.
  // An older version may have just one level or fewer clips. Keep the
  // preference so a comparison round trip restores the original view.
  const [preferredLod, setLod] = useState(params.lod ? Number(params.lod) || 0 : 1)
  const lod = Math.max(0, Math.min(Math.trunc(preferredLod), figure.lods.length - 1))
  // The clips its shelf lists, and the fight moves every figure rigged by rig.py plays as well. One rigged elsewhere
  // (pipeline/pilot.ts, or an authored creature with its own skeleton) carries its own clips and no others.
  const clips = useMemo(
    () => (["meshy", "hyper3d", "authored"].includes(figure.rig.weights) ? figure.clips : [...new Set([...figure.clips, ...(figure.clips.length ? MOVE_NAMES : [])])]),
    [figure.clips, figure.rig.weights]
  )
  const [preferredClip, setClip] = useState(params.clip ?? clips[0] ?? "")
  const [cue, setCue] = useState<BodyCue>(() => ({
    posture: postureNames.find(name => name === params.posture),
    gesture: gestureNames.find(name => name === params.gesture),
  }))
  const idle = figure.motion?.idle ?? "Idle"
  const wanted = (cue.gesture || cue.posture) && clips.includes(idle) ? idle : preferredClip
  const clip = clips.includes(wanted) ? wanted : (clips[0] ?? "")
  const requested = useRef({ clip, cue })
  requested.current = { clip, cue }
  const [turning, setTurning] = useState(params.turn === "1")
  // The moment a clip is held at, in seconds, or null while it plays. The address keeps it: `at=1.2`.
  // A shared Talk link waits for a gesture before starting audible playback.
  const talkLink = params.expression === "talk" && !!voice
  const [held, setHeld] = useState<number | null>(params.at ? Number(params.at) || 0 : talkLink ? 0 : null)
  const holding = useRef(held)
  holding.current = held
  const scrub = useRef<HTMLInputElement>(null)
  const clock = useRef<HTMLSpanElement>(null)
  const [fps, setFps] = useState(0)
  const [loading, setLoading] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [figureRev, setFigureRev] = useState(0)
  const [expression, setExpression] = useState<Expression | "talk" | null>(
    talkLink ? "talk" : params.expression && Object.hasOwn(EXPRESSIONS, params.expression) ? params.expression as Expression : null
  )
  const audio = useRef<HTMLAudioElement>(null)
  const [started, setStarted] = useState(false)
  const [voiceError, setVoiceError] = useState(false)
  const preview = useRef({ expression, voice })
  const burning = useRef(figure.motion?.flame)
  burning.current = figure.motion?.flame
  preview.current = { expression, voice }
  const hasFace = !!figure.motion?.face && lod < 2
  // Both tuners start closed so normal views and captures stay clean.
  const [poseOpen, setPoseOpen] = useState(false)
  const [rig, setRig] = useState<Rig | null>(null)
  const [socketOpen, setSocketOpen] = useState(false)
  const [socketBones, setSocketBones] = useState<string[]>([])
  const [socketWeapons, setSocketWeapons] = useState<string[]>([])
  const [socketTarget, setSocketTarget] = useState<string>("proxy")
  const [socketBone, setSocketBone] = useState<string>("")
  const [socketMode, setSocketMode] = useState<"translate" | "rotate" | "scale">("translate")
  const [socketSpace, setSocketSpace] = useState<"local" | "world">("local")
  const [socketState, setSocketState] = useState<{ key: string; snap: SocketSnapshot } | null>(null)
  const [socketCustomFile, setSocketCustomFile] = useState<File | null>(null)
  const [socketError, setSocketError] = useState<string | null>(null)
  const [socketCopied, setSocketCopied] = useState(false)
  const socketFileInput = useRef<HTMLInputElement>(null)
  const socketContextKey = `${figure.id}|${figureRev}|${socketTarget}|${socketBone}|${socketCustomFile?.name ?? ""}|${socketOpen ? 1 : 0}`
  const socketSnap = socketOpen && socketState?.key === socketContextKey ? socketState.snap : null

  // The room: made when a figure is opened, and kept while its detail and its clip change.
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
    const key = new THREE.DirectionalLight("#fff1dc", 2.4)
    key.position.set(2, 4, 3)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 0.5, far: 12 })
    key.shadow.normalBias = 0.02
    const rim = new THREE.DirectionalLight("#bfd0ff", 1.6)
    rim.position.set(-2.5, 3, -3)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(2.4, 64), new THREE.MeshStandardMaterial({ color: "#2a231c", roughness: 0.95 }))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    scene.add(key, rim, new THREE.HemisphereLight("#dfe6ff", "#2a2018", 0.35), floor)
    const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.maxPolarAngle = Math.PI * 0.52
    controls.minDistance = 0.6
    controls.maxDistance = 12
    let flames: HeldFlames | undefined
    const shared = createShared()
    const light = new THREE.PointLight("#ff9a4d", 0)
    const burn = (dt: number) => {
      const { root, flame } = r.figure && burning.current ? { root: r.figure, flame: burning.current } : {}
      if (!flames && !flame) return
      if (!flames) scene.add((flames = new HeldFlames(shared)).group, light)
      shared.time.value += dt
      flames.returnLights()
      flames.update(dt, true, root && flame ? [{ id: "figure", root, flame, out: r.action?.getClip().name === "Fall" && r.action.time > 0.9 }] : [], [light])
    }
    const r: Room = {
      burn,
      renderer,
      scene,
      floor,
      camera,
      controls,
      figure: null,
      mixer: null,
      clips: [],
      action: null,
      carried: null,
      armed: null,
      modelled: null,
      framed: false,
      gizmo: null,
      socketObj: null,
      socketOwned: null,
      socketBaseline: null,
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
    let raf = 0
    let last = performance.now()
    let frames = 0
    let since = last
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      if (document.hidden) return void (last = now)
      r.tuner?.rewind()
      r.face?.before()
      r.armed?.before()
      const dt = Math.min(0.1, (now - last) / 1000)
      if (r.body) r.body.update(dt)
      else r.mixer?.update(dt)
      const { expression, voice } = preview.current
      if (expression === "talk") {
        if (voice && audio.current) r.face?.preview(sampleTalk(voice, audio.current.currentTime))
      } else r.face?.preview(expression)
      // A staff is let fall as its bearer goes down: the game says how far down, and here the fall's own clip does.
      const standing = r.action?.getClip().name === "Fall" ? Math.max(0, 1 - r.action.time / 0.5) : 1
      r.carried?.update(standing)
      const pose = r.tuner?.pose
      if (r.action) r.armed?.after(r.action.getClip().name, r.action.time, r.action.getEffectiveWeight(), pose)
      if (pose && r.figure) {
        if (!r.armed) rigFor(r.figure).restore(pose)
        r.carried?.follow?.(standing)
      }
      if (r.action && scrub.current && clock.current) {
        const long = r.action.getClip().duration
        scrub.current.max = String(long)
        scrub.current.value = String(r.action.time)
        clock.current.textContent = `${r.action.time.toFixed(2)} / ${long.toFixed(2)} s · ${Math.round(r.action.time * FRAMES)}`
      }
      r.move?.(Math.min(0.1, (now - last) / 1000))
      last = now
      controls.update()
      r.tuner?.project()
      r.burn(dt)
      renderer.render(scene, camera)
      if (++frames && now - since > 1000) {
        setFps(Math.round((frames * 1000) / (now - since)))
        frames = 0
        since = now
      }
    }
    raf = requestAnimationFrame(tick)
    // Unified camera keys across every 3D scene (←/→ stay with the clip's frames here).
    const orbitKeys = attachOrbitKeys(camera, controls)
    r.move = orbitKeys.move
    // For a capture: the frame is drawn and read in one task, since the canvas keeps nothing between frames.
    const w = window as unknown as { __assets?: unknown }
    w.__assets = {
      room: r,
      capture: () =>
        new Promise<Blob | null>((done) => {
          renderer.render(scene, camera)
          renderer.domElement.toBlob(done, "image/png")
        }),
    }
    return () => {
      cancelAnimationFrame(raf)
      watch.disconnect()
      orbitKeys.dispose()
      controls.dispose()
      if (r.gizmo) {
        r.gizmo.detach()
        r.scene.remove(r.gizmo.getHelper())
        r.gizmo.dispose()
      }
      if (r.socketOwned) disposeSocketObject(r.socketOwned)
      if (r.figure) discard(r.figure)
      flames?.dispose()
      shared.noiseMap.value.dispose()
      pmrem.dispose()
      renderer.dispose()
      renderer.domElement.remove()
      room.current = null
      w.__assets = undefined
    }
  }, [])

  // The figure: loaded when its detail level changes. The camera and the moment in the clip are kept.
  useEffect(() => {
    const r = room.current
    const file = figure.lods[lod]?.file
    if (!r || !file) return
    let stale = false
    setLoading(true)
    setUnavailable(false)
    gltfLoader()
      .then((loader) => loader.loadAsync(served(`${config.files}/${figure.id}/${file}`)))
      .then((gltf) => {
        if (stale) return discard(gltf.scene)
        const at = holding.current ?? r.action?.time ?? 0
        if (r.gizmo) r.gizmo.detach()
        if (r.socketOwned) {
          disposeSocketObject(r.socketOwned)
          r.socketOwned = null
        }
        r.socketObj = null
        r.socketBaseline = null
        if (r.figure) {
          r.scene.remove(r.figure)
          discard(r.figure)
        }
        const root = gltf.scene
        root.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return
          o.castShadow = o.receiveShadow = true
          o.frustumCulled = false
        })
        const box = new THREE.Box3().setFromObject(root)
        const tall = box.max.y - box.min.y
        // Long creatures can plant their forefeet beyond the default disc.
        const extent = Math.max(box.max.z, -box.min.z, box.max.x, -box.min.x)
        r.floor.scale.setScalar(Math.max(1, extent / r.floor.geometry.parameters.radius))
        root.position.y = -box.min.y
        r.scene.add(root)
        r.figure = root
        // Its cloth, metal and hair, as the game finishes them. The hair waits for useHairShading.
        root.userData.finish = applyFinish(root, `/asset-library/characters/${figure.id}`, figure.height)
        const face = figure.motion?.face && lod < 2 ? new Face(root, figure.id, figure.motion.face, finishOf(`/asset-library/characters/${figure.id}`)?.eyes?.lid) : undefined
        if (face) {
          root.updateMatrixWorld(true)
          face.prepare(root)
          root.traverse((o) => {
            if (o instanceof THREE.Mesh) face.patch(o)
          })
        }
        r.face = face
        const adapter = rigFor(root)
        setRig(adapter.complete ? adapter : null)
        r.mixer = new THREE.AnimationMixer(root)
        r.clips = gltf.animations.length ? gltf.animations : isRigged(root) ? figureClips(root, tall) : []
        const standing = r.clips.find(c => c.name === idle)
        const beast = figure.motion?.moves?.melee === "Claw" || figure.clips.some(c => c === "Claw" || c === "Rend")
        r.body = adapter.complete && standing && !beast ? bodyPreview(adapter, r.clips, standing, r.mixer, figure.id) : undefined
        // What it holds, stood beside it once its height is known: a staff is taller than its bearer.
        r.carried = isRigged(root) ? holdProps(root, box.min.y) : null
        r.armed?.dispose()
        r.armed = isRigged(root) ? arm(root, MOVE_NAMES, tall) : fingered(root) ? wield(root, undefined, figure.motion?.swingWeapon) : null
        const meshes: THREE.Object3D[] = []
        root.traverse((o) => void meshes.push(o))
        r.modelled = r.armed && modelled(meshes, (mesh) => (mesh.material as THREE.Material).name)
        // A staff in a hand with fingers, stood after the weapons are seated: they want the hand as it was modelled.
        if (!isRigged(root) && fingered(root)) r.carried = carry(root, box.min.y)
        r.action = null
        const next = r.clips.find((c) => c.name === requested.current.clip) ?? r.clips[0]
        if (next) selectAnimation(r, next, requested.current.cue, holding.current !== null, at)
        if (!r.framed && comparing && params.view === "face") {
          r.mixer.update(0)
          frameFigure(r, figure.height, true, faceFrame)
          r.framed = true
        }
        if (!r.framed) {
          const span = Math.max(tall, (box.max.x - box.min.x) * 0.75, (box.max.z - box.min.z) * 0.75)
          r.controls.target.set(0, tall * 0.5, 0)
          r.camera.position.set(span * 0.8, Math.max(tall * 0.72, span * 0.62), span * 2.25)
          r.framed = true
        }
        ;(window as unknown as { __assets: { ready?: string } }).__assets.ready = `${figure.id}/${file}`
        const bones = listSocketBones(root).map((b) => b.name)
        const weapons = r.armed ? [...r.armed.weapons.keys()] : []
        setSocketBones(bones)
        setSocketWeapons(weapons)
        setSocketBone((prev) => (prev && bones.includes(prev) ? prev : (bones[0] ?? "")))
        setSocketTarget((prev) => {
          if (prev === "custom" || prev === "proxy") return prev
          if (prev.startsWith("weapon:") && weapons.includes(prev.slice(7))) return prev
          return weapons.length ? `weapon:${weapons[0]}` : "proxy"
        })
        setFigureRev((n) => n + 1)
        setLoading(false)
      })
      .catch((error) => {
        if (stale) return
        console.error(error)
        setUnavailable(true)
        setLoading(false)
      })
    return () => {
      stale = true
    }
    // The clip is changed below without loading again.
  }, [figure, lod, config.files])

  useEffect(() => {
    const r = room.current
    const next = r?.clips.find((c) => c.name === clip)
    if (!r?.mixer || !next) return
    selectAnimation(r, next, cue, holding.current !== null)
    // Keep the tuned built-in weapon visible if Socket mode is actively editing it.
    const tuned = [...(r.armed?.weapons.values() ?? [])].find((w) => w.group === r.socketObj)
    if (tuned) {
      tuned.group.visible = true
      r.modelled?.clear(takenBy(tuned))
    }
    if (holding.current !== null) setHeld(r.action?.time ?? 0)
  }, [clip, cue])

  const choosePose = (next: BodyCue) => {
    setPoseOpen(false)
    setSocketOpen(false)
    setClip(idle)
    setCue(next)
  }

  // The clip held at a moment, or let go. A step past either end comes round to the other.
  const hold = useCallback((to: (time: number, long: number) => number) => {
    audio.current?.pause()
    const action = room.current?.action
    if (!action) return setHeld(0)
    const long = action.getClip().duration
    const time = to(action.time, long)
    action.paused = true
    action.time = long ? Math.min(long - 1e-4, ((time % long) + long) % long) : 0
    setHeld(Math.round(action.time * 1000) / 1000)
  }, [])
  const play = useCallback(() => {
    const action = room.current?.action
    if (action) action.paused = false
    setPoseOpen(false)
    setHeld(null)
  }, [])
  const toggle = useCallback(() => {
    if (holding.current === null) hold((time) => time)
    else play()
  }, [hold, play])
  const playLine = () => {
    if (audio.current) audio.current.currentTime = 0
    setExpression("talk")
    play()
  }

  // One transport for the body and the voice. B keeps this element and its
  // playhead, pausing only while the replacement figure loads.
  useEffect(() => {
    const line = audio.current
    if (!line) return
    if (expression !== "talk") {
      line.currentTime = 0
      setStarted(false)
      setVoiceError(false)
      return
    }
    if (held !== null || loading || unavailable) return
    let active = true
    setVoiceError(false)
    line.play()
      .then(() => {
        if (active) setStarted(true)
      })
      .catch(() => {
        if (!active) return
        hold((time) => time)
        setVoiceError(true)
      })
    return () => {
      active = false
      line.pause()
    }
  }, [expression, held, loading, unavailable, voice, hold])
  useEffect(() => {
    const hide = () => {
      if (document.hidden && preview.current.expression === "talk") hold((time) => time)
    }
    document.addEventListener("visibilitychange", hide)
    return () => document.removeEventListener("visibilitychange", hide)
  }, [hold])
  const step = useCallback((frames: number) => hold((time) => time + frames / FRAMES), [hold])
  // K or Space holds and lets go. The arrows, or comma and full stop, step a frame, and ten with Shift.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const on = (e.target as HTMLElement).tagName
      if (e.metaKey || e.ctrlKey || e.altKey || ["INPUT", "TEXTAREA", "SELECT"].includes(on)) return
      if (e.key === "k" || (e.key === " " && on !== "BUTTON")) {
        if (!e.repeat) toggle()
      } else if (e.key === "ArrowRight" || e.key === "." || e.key === ">") step(e.shiftKey ? 10 : 1)
      else if (e.key === "ArrowLeft" || e.key === "," || e.key === "<") step(e.shiftKey ? -10 : -1)
      else return
      e.preventDefault()
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [toggle, step])
  // The frame as it stands, saved under the figure, the clip and the moment.
  const save = useCallback(async () => {
    const r = room.current
    if (!r) return
    r.renderer.render(r.scene, r.camera)
    const blob = await new Promise<Blob | null>((done) => r.renderer.domElement.toBlob(done, "image/png"))
    if (!blob) return
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = `${figure.id}-${r.action?.getClip().name ?? "still"}-${(r.action?.time ?? 0).toFixed(2)}.png`
    link.click()
    URL.revokeObjectURL(link.href)
  }, [figure.id])

  useEffect(() => {
    if (!room.current) return
    room.current.controls.autoRotate = turning
    room.current.controls.autoRotateSpeed = 2.4
  }, [turning])

  // Interactive weapon/prop socket tuner: attaches TransformControls to a weapon, proxy grip, or dropped .glb prop.
  useEffect(() => {
    const r = room.current
    if (!r) return
    const detachAll = () => {
      if (r.gizmo) {
        r.gizmo.detach()
        r.scene.remove(r.gizmo.getHelper())
        r.gizmo.dispose()
        r.gizmo = null
      }
      if (r.socketOwned) {
        disposeSocketObject(r.socketOwned)
        r.socketOwned = null
      }
      r.socketObj = null
      r.socketBaseline = null
      r.controls.enabled = true
    }

    if (!socketOpen || !r.figure) {
      detachAll()
      takeUp(r, clip)
      setSocketState(null)
      setSocketError(null)
      return
    }

    let cancelled = false
    setSocketError(null)

    const gizmo = new TransformControls(r.camera, r.renderer.domElement)
    gizmo.setSize(0.65)
    gizmo.setMode(socketMode)
    gizmo.setSpace(socketSpace)
    r.scene.add(gizmo.getHelper())
    r.gizmo = gizmo

    const onDrag = (e: { value: unknown }) => {
      r.controls.enabled = !e.value
    }
    let activeBoneName = socketBone
    const refreshSnap = () => {
      if (r.socketObj) setSocketState({ key: socketContextKey, snap: readSocketSnapshot(r.socketObj, activeBoneName) })
    }
    gizmo.addEventListener("dragging-changed", onDrag)
    gizmo.addEventListener("objectChange", refreshSnap)

    const bind = (obj: THREE.Object3D, boneName: string, owned: boolean) => {
      if (cancelled) {
        if (owned) disposeSocketObject(obj)
        return
      }
      activeBoneName = boneName
      r.socketObj = obj
      r.socketOwned = owned ? obj : null
      r.socketBaseline = { pos: obj.position.clone(), quat: obj.quaternion.clone(), scale: obj.scale.clone() }
      gizmo.attach(obj)
      setSocketState({ key: socketContextKey, snap: readSocketSnapshot(obj, boneName) })
    }

    const mountTarget = async () => {
      if (socketTarget.startsWith("weapon:")) {
        const name = socketTarget.slice(7)
        const weapon = r.armed?.weapons.get(name)
        if (!weapon) return setSocketError(`Weapon "${name}" is not available on this figure.`)
        weapon.group.visible = true
        r.modelled?.clear(takenBy(weapon))
        bind(weapon.group, weapon.group.parent?.name || socketBone, false)
        return
      }

      const boneObj = r.figure ? (listSocketBones(r.figure).find((b) => b.name === socketBone) ?? listSocketBones(r.figure)[0]) : null
      if (!boneObj) return setSocketError("No skeleton bones found on this figure.")

      if (socketTarget === "custom" && socketCustomFile) {
        try {
          const loaded = await loadCustomPropFile(socketCustomFile)
          if (cancelled) return disposeSocketObject(loaded)
          boneObj.add(loaded)
          bind(loaded, boneObj.name, true)
        } catch (err) {
          if (!cancelled) setSocketError(err instanceof Error ? err.message : "Failed to load .glb prop")
        }
        return
      }

      const proxy = buildSocketProxy()
      boneObj.add(proxy)
      bind(proxy, boneObj.name, true)
    }

    void mountTarget()

    return () => {
      cancelled = true
      gizmo.removeEventListener("dragging-changed", onDrag)
      gizmo.removeEventListener("objectChange", refreshSnap)
      detachAll()
    }
    // Mode and space update in place below without remounting the prop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socketContextKey])

  useEffect(() => {
    const gizmo = room.current?.gizmo
    if (!gizmo) return
    gizmo.setMode(socketMode)
    gizmo.setSpace(socketSpace)
  }, [socketMode, socketSpace])

  // G = Move, R = Rotate, T = Scale, X = toggle Local/World while Socket mode is open (keeps WASD orbit free).
  useEffect(() => {
    if (!socketOpen) return
    const key = (e: KeyboardEvent) => {
      const on = (e.target as HTMLElement).tagName
      if (e.metaKey || e.ctrlKey || e.altKey || ["INPUT", "TEXTAREA", "SELECT"].includes(on)) return
      const k = e.key.toLowerCase()
      if (k === "g") setSocketMode("translate")
      else if (k === "r") setSocketMode("rotate")
      else if (k === "t") setSocketMode("scale")
      else if (k === "x") setSocketSpace((s) => (s === "local" ? "world" : "local"))
      else return
      e.preventDefault()
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [socketOpen])

  const socketTransform = useMemo(
    () => (socketSnap ? { position: socketSnap.position, rotationDeg: socketSnap.rotationDeg, scale: socketSnap.scale } : null),
    [socketSnap]
  )

  const restoreSocket = useCallback(
    (step: Pick<SocketSnapshot, "position" | "rotationDeg" | "scale">) => {
      const r = room.current
      if (!r?.socketObj) return
      applySocketTransform(r.socketObj, step)
      setSocketState((prev) => {
        if (!prev) return prev
        const fresh = readSocketSnapshot(r.socketObj!, prev.snap.bone)
        return {
          ...prev,
          snap: { ...fresh, position: step.position, rotationDeg: step.rotationDeg, scale: step.scale },
        }
      })
    },
    []
  )

  const socketHistory = useHistory(socketTransform, restoreSocket, {
    enabled: socketOpen && socketTransform !== null,
    resetKey: socketContextKey,
  })

  const nudgeSocket = useCallback(
    (patch: { position?: [number, number, number]; rotationDeg?: [number, number, number]; scale?: [number, number, number] }) => {
      const r = room.current
      if (!r?.socketObj || !socketSnap) return
      applySocketTransform(r.socketObj, patch)
      setSocketState({ key: socketContextKey, snap: readSocketSnapshot(r.socketObj, socketSnap.bone) })
    },
    [socketContextKey, socketSnap]
  )

  const resetSocket = useCallback(() => {
    const r = room.current
    if (!r?.socketObj || !r.socketBaseline || !socketSnap) return
    r.socketObj.position.copy(r.socketBaseline.pos)
    r.socketObj.quaternion.copy(r.socketBaseline.quat)
    r.socketObj.scale.copy(r.socketBaseline.scale)
    setSocketState({ key: socketContextKey, snap: readSocketSnapshot(r.socketObj, socketSnap.bone) })
  }, [socketContextKey, socketSnap])

  const copySocketJson = useCallback(async () => {
    if (!socketSnap) return
    try {
      await navigator.clipboard.writeText(JSON.stringify(socketSnap, null, 2))
      setSocketCopied(true)
      window.setTimeout(() => setSocketCopied(false), 1400)
    } catch {
      setSocketError("Clipboard write blocked by browser.")
    }
  }, [socketSnap])

  const pickSocketFile = useCallback((file: File | null) => {
    if (!file) return
    setSocketCustomFile(file)
    setSocketTarget("custom")
  }, [])

  const tone = useToneMapping(room, params.tone)
  const hair = useHairShading(room, figureRev, params.hair ?? params.finish)
  // The address keeps what is shown, so a view can be opened again.
  useEffect(() => {
    config.write({
      id: address.id,
      v: address.v,
      lod: lod === Math.min(1, figure.lods.length - 1) ? undefined : String(lod),
      clip: clip === (clips[0] ?? "") ? undefined : clip,
      compare: comparing && params.compare === "1" ? "1" : undefined,
      tone: tone.aces ? "aces" : undefined,
      hair: hair.before && !hair.finished ? "before" : undefined,
      finish: hair.before && hair.finished ? "before" : undefined,
      posture: cue.posture,
      gesture: cue.gesture,
      expression: expression ?? undefined,
      view: params.view === "face" ? "face" : undefined,
      turn: turning ? "1" : undefined,
      at: held === null ? undefined : String(held),
    })
  }, [address.id, address.v, lod, figure.lods.length, clip, clips, cue, turning, held, config.write, comparing, params.compare, tone.aces, hair.before, hair.finished, expression, params.view])

  const level = figure.lods[lod]
  const hasPoses = !!room.current?.body
  return (
    <>
      {voice && <audio ref={audio} preload="none" loop src={talkSource(voice)} />}
      <div ref={host} className="up-lib-dark absolute inset-0" hidden={unavailable} />
      {poseOpen && rig && !loading && held !== null && room.current && (
        <PoseTuner key={`${figureRev}/${clip}/${held}`} room={room.current} rig={rig} figure={figure.id} clip={room.current.action?.getClip().name ?? clip} time={held} />
      )}
      {unavailable && <div role="alert" className="absolute inset-0 grid place-items-center">This model is unavailable. Select another version.</div>}
      <div className={`absolute top-3 left-3 ${PANEL}${comparing || hasPoses ? " min-[900px]:w-[min(338px,26vw)]" : ""}`}>
        <div className="flex items-center gap-1">
          <span className="w-10 opacity-60">Detail</span>
          {figure.lods.map((l, i) => (
            <button key={l.file} type="button" className={pill(i === lod)} onClick={() => setLod(i)}>
              {count(l.triangles)}
            </button>
          ))}
        </div>
        {tone.controls}
        {hair.controls}
        {(hasFace || voice) && (
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Expression preview">
            <span className="w-10 opacity-60">{hasFace ? room.current?.face?.hasExpressions ? "Morph" : "Shader" : "Voice"}</span>
            {(hasFace || expression === "talk") && (
              <Button variant="plain" className={pill(!expression)} aria-pressed={!expression} onClick={() => setExpression(null)}>
                {hasFace ? "Neutral" : "Stop"}
              </Button>
            )}
            {voice && (
              <Button variant="plain" className={pill(expression === "talk")} aria-pressed={expression === "talk"}
                onClick={(e) => {
                  if (e.detail) e.currentTarget.blur()
                  playLine()
                }}>
                {started ? "Replay line" : "Play line"}
              </Button>
            )}
            {expression === "talk" && started && (
              <Button variant="plain" className={pill(held !== null)} onClick={toggle}>
                {held !== null ? "Resume speech" : "Pause speech"}
              </Button>
            )}
            {hasFace && (Object.keys(EXPRESSIONS) as Expression[]).map(name => (
              <Button key={name} variant="plain" className={pill(expression === name)} aria-pressed={expression === name}
                onClick={() => setExpression(expression === name ? null : name)}>
                {named(name.replace(/([A-Z])/g, " $1"))}
              </Button>
            ))}
            {expression === "talk" && (
              <span className="w-full text-3xs opacity-80">
                {voiceError ? "Could not play the voice. Try again." : !hasFace ? "Audio only at this detail." : comparing ? "Pause and press B to compare the same syllable." : "The line repeats until paused."}
              </span>
            )}
          </div>
        )}
        {comparing && (
          <div className="flex items-center gap-1">
            <span className="w-10 opacity-60">View</span>
            <Button variant="plain" className={pill(false)} onClick={() => frameFigure(room.current, figure.height, true, faceFrame)}>
              Face
            </Button>
            <Button variant="plain" className={pill(false)} onClick={() => frameFigure(room.current, figure.height, false)}>
              Full figure
            </Button>
          </div>
        )}
        <div className="flex items-center gap-1">
          <span className="w-10 opacity-60">Clip</span>
          {clips.map((c) => (
            <button key={c} type="button" className={pill(c === clip)} onClick={() => {
              if (cue.gesture || cue.posture) {
                setPoseOpen(false)
                setCue({})
              }
              setClip(c)
            }}>
              {c}
            </button>
          ))}
          <button type="button" className={`ml-2 ${pill(turning)}`} onClick={() => setTurning((t) => !t)}>
            Turntable
          </button>
          <button type="button" className={pill(socketOpen)} onClick={() => {
            setPoseOpen(false)
            setSocketOpen((open) => !open)
          }}>
            Socket
          </button>
          {rig && clip && (
            <Button variant="plain" className={pill(poseOpen)} aria-pressed={poseOpen} onClick={() => {
              if (!poseOpen) {
                setSocketOpen(false)
                setTurning(false)
                hold((time) => time)
              }
              setPoseOpen(!poseOpen)
            }}>
              Edit pose
            </Button>
          )}
        </div>
        {hasPoses && (
          <>
            {!!room.current?.body?.postures.length && (
              <div className="flex items-center gap-1" role="group" aria-label="Posture">
                <span className="opacity-60">Posture</span>
                <button type="button" className={pill(!cue.posture)} aria-pressed={!cue.posture} onClick={() => choosePose({ gesture: cue.gesture })}>Stand</button>
                {room.current.body.postures.map(posture => (
                  <button key={posture} type="button" className={pill(cue.posture === posture)} aria-pressed={cue.posture === posture}
                    onClick={() => choosePose({ ...cue, posture: cue.posture === posture ? undefined : posture })}>
                    {named(posture)}
                  </button>
                ))}
              </div>
            )}
            {!!room.current?.body?.gestures.length && (
              <div className="flex items-center gap-1" role="group" aria-label="Gesture">
                <span className="opacity-60">Gesture</span>
                <button type="button" className={pill(!cue.gesture)} aria-pressed={!cue.gesture} onClick={() => choosePose({ posture: cue.posture })}>None</button>
                {room.current.body.gestures.map(gesture => (
                  <button key={gesture} type="button" className={pill(cue.gesture === gesture)} aria-pressed={cue.gesture === gesture}
                    onClick={() => choosePose({ ...cue, gesture: cue.gesture === gesture ? undefined : gesture })}>
                    {named(gesture)}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        <div className="flex items-center gap-1">
          <span className="w-10 opacity-60">Time</span>
          <button type="button" aria-label="Back a frame" className={pill(false)} onClick={() => step(-1)}>
            ‹
          </button>
          <button type="button" className={`w-12 ${pill(held !== null)}`} onClick={toggle}>
            {held === null ? "Pause" : "Play"}
          </button>
          <button type="button" aria-label="Forward a frame" className={pill(false)} onClick={() => step(1)}>
            ›
          </button>
          <input ref={scrub} type="range" aria-label="Moment" min={0} step={0.001} defaultValue={0} className="mx-1 w-44" onChange={(e) => hold(() => Number(e.target.value))} />
          <span ref={clock} className="w-32 font-mono text-4xs opacity-75" />
          <button type="button" className={pill(false)} onClick={save}>
            PNG
          </button>
        </div>
        {level && (
          <div className="font-mono text-4xs opacity-75">
            {count(level.triangles)} tris · {level.megabytes} MB · {level.texture} px · {figure.rig.bones} bones · {figure.height} m · {loading ? "…" : `${fps} fps`}
          </div>
        )}
        <div className="font-mono text-4xs opacity-55">
          {figure.source.generator} · {count(figure.source.triangles)} tris · ${figure.source.cost.toFixed(2)} · {day(figure.source.made)}
        </div>
        <div className="up-lib-hint text-4xs opacity-55">Drag to turn · scroll to zoom · right-drag to slide · {CAMERA_KEYS_HINT_NO_LR_ARROWS} · H hides the panels</div>
      </div>
      {socketOpen && (
        <div
          className={`absolute bottom-3 left-3 w-[360px] max-w-[calc(100vw-24px)] ${PANEL}`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const f = e.dataTransfer.files?.[0]
            if (f && /\.(glb|gltf)$/i.test(f.name)) pickSocketFile(f)
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-mono text-4xs uppercase tracking-wider opacity-75">Socket Tuner</span>
            <div className="flex flex-wrap items-center gap-1">
              <button type="button" className={pill(false)} onClick={() => socketFileInput.current?.click()}>
                Load .glb
              </button>
              <button type="button" className={pill(false)} disabled={!socketHistory.canUndo} title="Undo (⌘Z)" onClick={socketHistory.undo}>
                Undo
              </button>
              <button type="button" className={pill(false)} disabled={!socketHistory.canRedo} title="Redo (⇧⌘Z)" onClick={socketHistory.redo}>
                Redo
              </button>
              <button type="button" className={pill(false)} onClick={resetSocket}>
                Reset
              </button>
              <button type="button" className={pill(socketCopied)} onClick={copySocketJson}>
                {socketCopied ? "Copied" : "Copy JSON"}
              </button>
            </div>
            <input
              ref={socketFileInput}
              type="file"
              accept=".glb,.gltf"
              className="hidden"
              onChange={(e) => {
                pickSocketFile(e.target.files?.[0] ?? null)
                e.target.value = ""
              }}
            />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-11 text-4xs opacity-60">Prop</span>
            <select
              aria-label="Socket prop"
              value={socketTarget}
              onChange={(e) => setSocketTarget(e.target.value)}
              className="min-w-0 flex-1 rounded border border-white/15 bg-black/40 px-1.5 py-0.5 font-mono text-4xs"
            >
              {socketWeapons.map((w) => (
                <option key={w} value={`weapon:${w}`}>
                  Weapon: {w}
                </option>
              ))}
              <option value="proxy">Proxy grip</option>
              {socketCustomFile && <option value="custom">GLB: {socketCustomFile.name}</option>}
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-11 text-4xs opacity-60">Bone</span>
            {socketTarget.startsWith("weapon:") ? (
              <span className="font-mono text-4xs opacity-80">{socketSnap?.bone ?? "—"}</span>
            ) : (
              <select
                aria-label="Socket bone"
                value={socketBone}
                onChange={(e) => setSocketBone(e.target.value)}
                className="min-w-0 flex-1 rounded border border-white/15 bg-black/40 px-1.5 py-0.5 font-mono text-4xs"
              >
                {socketBones.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="flex items-center gap-1">
            <span className="w-11 text-4xs opacity-60">Gizmo</span>
            <button type="button" className={pill(socketMode === "translate")} onClick={() => setSocketMode("translate")}>
              Move (G)
            </button>
            <button type="button" className={pill(socketMode === "rotate")} onClick={() => setSocketMode("rotate")}>
              Rot (R)
            </button>
            <button type="button" className={pill(socketMode === "scale")} onClick={() => setSocketMode("scale")}>
              Scale (T)
            </button>
            <button type="button" className={`ml-auto ${pill(socketSpace === "world")}`} onClick={() => setSocketSpace((s) => (s === "local" ? "world" : "local"))}>
              {socketSpace === "local" ? "Local (X)" : "World (X)"}
            </button>
          </div>
          {socketError && <div className="font-mono text-4xs text-red-400">{socketError}</div>}
          {socketSnap && (
            <div className="flex flex-col gap-1 font-mono text-4xs">
              {(
                [
                  ["Pos m", "position", 0.005] as const,
                  ["Rot °", "rotationDeg", 1] as const,
                  ["Scale", "scale", 0.05] as const,
                ] as const
              ).map(([label, field, stepSize]) => (
                <div key={field} className="flex items-center gap-1">
                  <span className="w-11 opacity-60">{label}</span>
                  {[0, 1, 2].map((axis) => (
                    <input
                      key={axis}
                      type="number"
                      step={stepSize}
                      aria-label={`${label} ${["X", "Y", "Z"][axis]}`}
                      value={socketSnap[field][axis]}
                      onChange={(e) => {
                        const v = Number(e.target.value)
                        if (!Number.isFinite(v)) return
                        const next = [...socketSnap[field]] as [number, number, number]
                        next[axis] = v
                        nudgeSocket({ [field]: next })
                      }}
                      className="w-0 flex-1 rounded border border-white/15 bg-black/40 px-1 py-0.5 text-right font-mono text-4xs"
                    />
                  ))}
                </div>
              ))}
              <div className="opacity-55">
                quat [{socketSnap.quaternion.join(", ")}] · ⌘Z undo · drop a .glb here
              </div>
            </div>
          )}
        </div>
      )}
    </>
  )
}

// ── A character: the figure that stands for them now, any earlier one, their card, or local reference art ──
function CharacterView({ character, params }: { character: Character; params: Fields }) {
  const config = useContext(Config)
  const narrator = useNarratorVoice() ?? "bf_emma"
  const { speaker } = character
  const voice = speaker && assignCastVoices([speaker], narrator).get(speaker.id)
  const all = versionsOf(character)
  const [first] = useState(() => figureOf(character, params))
  const [figure, setFigure] = useState(first)
  const references = figure?.references?.length ? figure.references : (character.references ?? [])
  const [as, setAs] = useState<"figure" | "card" | "reference">(() =>
    params.as === "reference" && references.length
      ? "reference"
      : figure && params.as !== "card"
        ? "figure"
        : !figure && references.length && params.as !== "card"
          ? "reference"
          : "card"
  )
  const [refFile, setRefFile] = useState<string | null>(() => (params.ref && references.some((r) => r.file === params.ref) ? params.ref : null))
  const activeRef = references.find((r) => r.file === refFile) ?? null
  const current = character.figure
  // The index may have made a fresh copy of the current figure in
  // versions. Use IDs throughout, including on a JSON round trip.
  const alternatives = all
    .filter((f) => f.id !== current?.id)
    .sort((a, b) => (b.source.built ?? b.source.made).localeCompare(a.source.built ?? a.source.made))
  const [other, setOther] = useState(() =>
    first && first.id !== current?.id
      ? first
      : alternatives.find((f) => f.id === current?.previous) ?? alternatives.find((f) => f.trial === current?.id && f.compareLabel) ?? alternatives[0]
  )
  const comparing = !!other && as === "figure"
  const select = (f: Figure) => {
    if (f.id !== current?.id) setOther(f)
    setFigure(f)
    setAs("figure")
  }
  useEffect(() => {
    if (!comparing || !other || !current) return
    const swap = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "b" || e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return
      setFigure((f) => (f?.id === other.id ? current : other))
    }
    window.addEventListener("keydown", swap)
    return () => window.removeEventListener("keydown", swap)
  }, [comparing, current, other])
  useEffect(() => {
    if (as !== "figure") config.write({ id: character.id, as, ref: as === "reference" ? activeRef?.file : undefined })
  }, [as, activeRef, character, config.write])
  return (
    <>
      {as === "figure" && figure ? (
        <FigureRoom
          key={character.id}
          voice={voice}
          comparing={comparing}
          faceFrame={character.figure?.faceFrame}
          figure={figure}
          address={{ id: character.id, v: figure.id === character.figure?.id ? undefined : figure.id }}
          params={params}
        />
      ) : as === "reference" && references.length > 0 ? (
        activeRef ? (
          <div className="up-lib-ref-stage">
            <img src={activeRef.src} alt={`${named(character.name)} — ${activeRef.label}`} className="h-full w-full cursor-zoom-out object-contain" onClick={() => setRefFile(null)} />
          </div>
        ) : (
          <div className="up-lib-ref-stage is-grid">
            <div className="up-lib-ref-grid">
              {references.map((ref) => (
                <button key={ref.src} type="button" onClick={() => setRefFile(ref.file)} className="up-card text-left">
                  <span className="up-lib-ref-frame block">
                    <img src={ref.src} alt={`${named(character.name)} — ${ref.label}`} loading="lazy" />
                  </span>
                  <span className="up-card-body block">
                    <span className="up-lib-card-name">{ref.label}</span>
                    <span className="up-lib-card-sub font-mono">{ref.file}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )
      ) : (
        <div className="absolute inset-0 flex items-center justify-center gap-10 p-10">
          {[character.front, character.back].map(
            (src) =>
              src && (
                <img key={src} src={src} alt="" className="max-h-full min-h-0 max-w-[42%] object-contain" />
              )
          )}
        </div>
      )}
      <div className={`absolute top-3 right-3 max-h-[calc(100%-1.5rem)] w-[290px] overflow-y-auto ${PANEL}`}>
        <div className="up-lib-title">{named(character.name)}</div>
        <div className="opacity-70">{named(character.role)}</div>
        {voice && (
          <div>
            Voice · {voiceLabel(voice)}
            {as !== "figure" && <audio className="mt-1 h-8 w-full" controls preload="none" src={talkSource(voice)} />}
          </div>
        )}
        {(figure || references.length > 0) && (
          <div className="flex flex-wrap items-center gap-1">
            {figure && (
              <button type="button" className={pill(as === "figure")} onClick={() => setAs("figure")}>
                Figure
              </button>
            )}
            <button type="button" className={pill(as === "card")} onClick={() => setAs("card")}>
              Card
            </button>
            {references.length > 0 && (
              <button type="button" className={pill(as === "reference")} onClick={() => setAs("reference")}>
                Reference · {references.length}
              </button>
            )}
          </div>
        )}
        <div className="font-mono text-4xs opacity-75">
          {character.height ? `${character.height} m · ` : ""}
          {scenes(character.scenes).toLowerCase()} · {figure ? "3D figure" : references.length ? "reference art" : "card only"}
        </div>
        {as === "reference" && references.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Reference sheets">
              <button type="button" className={pill(!activeRef)} onClick={() => setRefFile(null)}>
                All
              </button>
              {references.map((ref) => (
                <button key={ref.file} type="button" className={pill(activeRef?.file === ref.file)} onClick={() => setRefFile(ref.file)}>
                  {ref.label}
                </button>
              ))}
            </div>
            {activeRef && (
              <a href={activeRef.src} target="_blank" rel="noreferrer" className={`inline-block ${pill(false)}`}>
                Open Original
              </a>
            )}
          </div>
        )}
        {comparing && current && other && (
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Compare versions">
            <span className="mr-1 opacity-70">Compare · B</span>
            {[current, other].map((f) => (
              <Button key={f.id} variant="plain" aria-pressed={figure?.id === f.id} className={pill(figure?.id === f.id)} onClick={() => select(f)}>
                {f.compareLabel ?? (f.id === current.id ? "Current" : f.id === current.previous ? "Previous" : f.note ?? maker(f))}
              </Button>
            ))}
          </div>
        )}
        {current && (
          <div role="group" aria-label="Version history" className="space-y-1 pt-1">
            {alternatives.length > 0 && <div className="font-semibold">Version history · {all.length}</div>}
            {[
              { title: "Current", of: [current] },
              { title: "Earlier versions", of: alternatives.filter((f) => !f.trial) },
              { title: "Local trials", of: alternatives.filter((f) => f.trial) },
            ].map(({ title, of }) =>
              of.length ? (
                <div key={title} className="space-y-1">
                  {title !== "Current" && <div className="pt-1 opacity-70">{title} · {of.length}</div>}
                  {of.map((f) => {
                    const on = f.id === figure?.id && as === "figure"
                    const triangles = f.lods[0]?.triangles || f.source.triangles
                    const label = f.compareLabel ?? f.note ?? maker(f)
                    return (
                      <Button key={f.id} variant="plain" aria-pressed={on} onClick={() => select(f)} className="up-lib-version">
                        <span className="flex flex-wrap items-center justify-between gap-1">
                          <span className="text-2xs font-semibold">{label}</span>
                          {f.id === current.id ? <span className="up-pill is-good">{f.plays?.length ? "In game" : "Current"}</span>
                            : f.id === current.previous ? <span className="up-pill">Previous</span> : null}
                        </span>
                        <span className="block text-4xs opacity-75">
                          {day(f.source.built ?? f.source.made)}{label !== maker(f) || maker(f).startsWith("Hi3D") ? ` · ${credit(f, true)}` : ""}
                        </span>
                        {on && (
                          <>
                            {f.compareLabel && f.note && <span className="block text-4xs opacity-85">{f.note}</span>}
                            <span className="block text-4xs opacity-70">
                              {rigger(f)}{triangles ? ` · ${count(triangles)} triangles` : ""}
                            </span>
                            {f.source.built && f.source.built !== f.source.made && <span className="block text-4xs opacity-70">Original model · {day(f.source.made)}</span>}
                            {!!f.plays?.length && <span className="block text-4xs opacity-70">Plays in {f.plays.map(named).join(", ")}</span>}
                          </>
                        )}
                        <span className="block font-mono text-4xs opacity-55">{f.id}</span>
                      </Button>
                    )
                  })}
                </div>
              ) : null
            )}
          </div>
        )}
      </div>
    </>
  )
}

// 36mm full-frame focal-length presets for the place viewer.
const LENS_PRESETS = [24, 35, 50, 85] as const

// ── A place, assembled and live: a variant, empty or with one of its encounters, as the stage shows it or cut open ──
function PlaceView({ place, params }: { place: Place; params: Fields }) {
  const config = useContext(Config)
  const [key, setKey] = useState(place.variants.find((v) => v.key === params.env)?.key ?? place.variants[0].key)
  const env = place.variants.find((v) => v.key === key) ?? place.variants[0]
  // It opens on its first encounter, where that encounter opens. "empty" in the address is the set alone.
  const [staging, setStaging] = useState(params.scene === "empty" ? null : params.scene && env.stagings.includes(params.scene) ? params.scene : (env.stagings[0] ?? null))
  const canCut = hasIso(env.key, env.room)
  // A painted set can also be seen as the game plays it, from its painted points, with its paintings as they are now
  // or as they stood on a day before one was replaced.
  const canPaint = env.paintings > 0
  // A played look that has been worked on can be built as it stood before, to switch between the two live.
  const earlier = EARLIER_LOOKS[env.key] ?? []
  const alternative = alternativeFor(env.key)
  const [lookOn, setLookOn] = useState(() => libraryLook(env.key, params.look))
  const shownLook = earlier.find((e) => e.made === lookOn)
  const builds = alternativesFor(env.key)
  const trials = useMemo(() => treeTrials(env.key), [env.key])
  // Remember which build or trial B returns to while the played look is on screen.
  const [comparison, setComparison] = useState(lookOn)
  const compareWith = (id: string) => {
    setComparison(id)
    setLookOn(id)
  }
  const trial = trials.find(t => t.id === comparison)
  const build = builds.find((b) => b.id === comparison) ?? alternative
  const selected = builds.some((b) => b.id === lookOn) || trials.some(t => t.id === lookOn) ? lookOn : shownLook?.made
  const [view, setView] = useState(params.view === "stage" || params.view === "painted" ? params.view : "iso")
  const cut = view === "iso" && canCut
  const painting = view === "painted" && canPaint
  const compareShadows = !painting && (env.key === "realm-of-myr/kordavos-south-gate" || env.key === "realm-of-myr/dragonbone-inn")
  const [optimized, setOptimized] = useState(params.opt !== "before")
  const [tier, setTier] = useState<TierName | undefined>(() => TIER_NAMES.find(name => name === params.tier))
  const { beforeVfx, controls: vfxControls } = useVfxSwitch(params.vfx, !painting)
  const [beforeAA, setBeforeAA] = useState(params.aa === "before")
  const [fixedDpr, setFixedDpr] = useState(params.drs === "off")
  const brush = params.brush === "1"
  const [beforeMaterials, setBeforeMaterials] = useState(!shownLook && params.materials === "before")
  const [beforePost, setBeforePost] = useState(params.post === "before")
  const [beforeShadows, setBeforeShadows] = useState(params.shadows === "before")
  const days = paintedDays(env.key.split("/")[1] ?? env.key)
  const [paintDay, setPaintDay] = useState(params.paint && days.includes(params.paint) ? params.paint : "current")
  // Where the camera can jump to in the scene now showing, and where it last went.
  const [nav, setNav] = useState<Nav | null>(null)
  const [at, setAt] = useState("")
  // The one the link or the visitor asked for. The address leaves out a shot the scene opened on by itself.
  const [asked, setAsked] = useState(params.shot)
  const pickShot = useCallback((shot: string) => {
    setAt(shot)
    setAsked(shot)
  }, [])
  const [lensMm, setLensMm] = useState<number | null>(null)
  const onLens = useCallback((mm: number) => setLensMm(Math.round(mm)), [])
  const onNav = useCallback((n: Nav | null) => {
    setNav(n)
    // A look change restores the camera in place. Keep the matching shot in the share URL.
    if (n) {
      setAt((previous) => n.open || (n.shots.some((s) => s.key === previous) ? previous : ""))
      if (n.lensMm) setLensMm(Math.round(n.lensMm()))
    }
  }, [])
  useEffect(() => {
    const shown = painting ? "painted" : cut ? "iso" : "stage"
    const look = selected ?? "current"
    config.write({
      env: env.key,
      view: shown === (canCut ? "iso" : "stage") ? undefined : shown,
      scene: staging === (env.stagings[0] ?? null) ? undefined : (staging ?? "empty"),
      vfx: beforeVfx ? "before" : undefined,
      ...(painting
        ? { paint: paintDay === "current" ? undefined : paintDay }
        : {
            look: look === libraryLook(env.key) ? undefined : look,
            shadows: compareShadows && beforeShadows ? "before" : undefined,
            materials: !shownLook && beforeMaterials ? "before" : undefined,
            post: beforePost ? "before" : undefined,
            aa: beforeAA ? "before" : undefined,
            drs: fixedDpr ? "off" : undefined,
            brush: brush ? "1" : undefined,
            opt: optimized ? undefined : "before",
            tier,
            shot: at && at === asked ? at : undefined,
          }),
    })
  }, [env, canCut, cut, painting, paintDay, staging, selected, config.write, compareShadows, beforeShadows, beforeVfx, beforePost, beforeAA, fixedDpr, brush, shownLook, beforeMaterials, optimized, tier, at, asked])
  // Switch without putting the controls back over the shot.
  const dated = earlier.find((e) => e.made === comparison)
  const other = dated?.made ?? trial?.id ?? build?.id
  useEffect(() => {
    if (painting) return
    const compare = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return
      if (e.key.toLowerCase() === "r") setOptimized((old) => !old)
      if (!shownLook && e.key.toLowerCase() === "m") setBeforeMaterials((old) => !old)
      if (e.key.toLowerCase() === "x") setBeforeAA((old) => !old)
      if (e.key.toLowerCase() === "p") setBeforePost((old) => !old)
      if (compareShadows && e.key.toLowerCase() === "v") setBeforeShadows((old) => !old)
      if (other && e.key.toLowerCase() === "b") setLookOn((old) => (old === other ? "current" : other))
    }
    window.addEventListener("keydown", compare)
    return () => window.removeEventListener("keydown", compare)
  }, [other, painting, compareShadows, shownLook])
  return (
    <>
      <Scene
        set={env.key}
        staging={staging}
        iso={cut}
        painted={painting ? paintDay : undefined}
        lookOn={painting ? undefined : selected}
        initialShot={params.shot}
        optimized={optimized}
        tier={tier}
        beforeMaterials={!painting && (!!shownLook || beforeMaterials)}
        beforeVfx={beforeVfx}
        beforePost={!painting && beforePost}
        beforeAA={!painting && beforeAA}
        brush={!painting && brush}
        fixedDpr={!painting && fixedDpr}
        beforeShadows={compareShadows && beforeShadows}
        files={config.files}
        figures={config.figures}
        onNav={onNav}
        onPick={pickShot}
        onLens={onLens}
      />
      <div className={`absolute top-3 right-3 max-w-[420px] ${PANEL}`}>
        <div className="up-lib-title">{named(env.title)}</div>
        {place.variants.length > 1 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="w-12 opacity-60">Variant</span>
            {place.variants.map((v) => (
              <button
                key={v.key}
                type="button"
                className={pill(v.key === env.key)}
                onClick={() => {
                  setKey(v.key)
                  if (alternative || alternativeFor(v.key)) setLookOn(libraryLook(v.key))
                  setStaging(v.stagings[0] ?? null)
                }}
              >
                {v.key === place.id ? "Base" : named(v.key.slice(place.id.length + 1))}
              </button>
            ))}
          </div>
        )}
        {(canCut || canPaint) && (
          <div className="flex items-center gap-1">
            <span className="w-12 opacity-60">View</span>
            {canCut && (
              <button type="button" className={pill(cut)} onClick={() => setView("iso")}>
                Isometric
              </button>
            )}
            <button type="button" className={pill(!cut && !painting)} onClick={() => setView("stage")}>
              Stage
            </button>
            {canPaint && (
              <button type="button" className={pill(painting)} onClick={() => setView("painted")}>
                Painted
              </button>
            )}
          </div>
        )}
        {!painting && (earlier.length > 0 || alternative) && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="w-12 opacity-60">Look</span>
            {[...earlier].reverse().map((e) => (
              <button key={e.made} type="button" className={pill(lookOn === e.made)} onClick={() => compareWith(e.made)}>
                Before {day(e.made)}
              </button>
            ))}
            <button type="button" className={pill(!selected)} aria-pressed={!selected} onClick={() => { setBeforeMaterials(false); setLookOn("current") }}>
              {alternative?.currentLabel ?? "After"}{trials.length ? " · ez-tree" : ""}
            </button>
            {builds.map((b) => (
              <button key={b.id} type="button" className={pill(selected === b.id)} aria-pressed={selected === b.id} onClick={() => compareWith(b.id)}>
                {b.label}
              </button>
            ))}
            {trials.map(t => (
              <Button variant="plain" key={t.id} className={pill(selected === t.id)} aria-pressed={selected === t.id} onClick={() => compareWith(t.id)}>
                {t.label}
              </Button>
            ))}
            <span className="w-full text-4xs opacity-70">
              {shownLook ? `${shownLook.note}. Press B to switch.` : dated ? `Press B to switch to Before ${day(dated.made)} at this camera angle.` : build ? `Press B to switch between ${trial ? "ez-tree" : build.currentLabel} and ${trial?.label ?? build.label} at this camera angle.` : earlier[0].note}
            </span>
          </div>
        )}
        {!painting && (
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Renderer">
            <span className="mr-1 opacity-70">Renderer</span>
            {[false, true].map(after => (
              <Button variant="plain" key={String(after)} className={pill(optimized === after)} aria-pressed={optimized === after} onClick={() => setOptimized(after)}>
                {after ? "After" : "Before"}
              </Button>
            ))}
            <span className="ml-1 text-4xs opacity-70">Press R to switch</span>
          </div>
        )}
        {!painting && (
          <>
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Tier">
              <span className="mr-1 opacity-70">Tier</span>
              {[undefined, ...TIER_NAMES].map(name => (
                <Button key={name ?? "auto"} variant="plain" className={pill(tier === name)} aria-pressed={tier === name} onClick={() => setTier(name)}>
                  {named(name ?? "auto")}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="AA">
              <span className="mr-1 opacity-70">AA</span>
              {[true, false].map(before => (
                <Button key={String(before)} variant="plain" className={pill(beforeAA === before)} aria-pressed={beforeAA === before} onClick={() => setBeforeAA(before)}>
                  {before ? "Before" : "After"}
                </Button>
              ))}
              <span className="mx-1 text-4xs opacity-70">Press X to switch</span>
              <Button variant="plain" className={pill(fixedDpr)} aria-pressed={fixedDpr} onClick={() => setFixedDpr(old => !old)}>
                Fixed DPR
              </Button>
            </div>
          </>
        )}
        {!painting && !shownLook && (
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Materials">
            <span className="mr-1 opacity-70">Materials</span>
            <button type="button" className={pill(beforeMaterials)} aria-pressed={beforeMaterials} onClick={() => setBeforeMaterials(true)}>
              Before
            </button>
            <button type="button" className={pill(!beforeMaterials)} aria-pressed={!beforeMaterials} onClick={() => setBeforeMaterials(false)}>
              After
            </button>
            <span className="ml-1 text-4xs opacity-70">Press M to switch</span>
          </div>
        )}
        {compareShadows && (
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Shadows">
            <span className="mr-1 opacity-70">Shadows</span>
            <button type="button" className={pill(beforeShadows)} aria-pressed={beforeShadows} onClick={() => setBeforeShadows(true)}>
              Before
            </button>
            <button type="button" className={pill(!beforeShadows)} aria-pressed={!beforeShadows} onClick={() => setBeforeShadows(false)}>
              After
            </button>
            <span className="ml-1 text-4xs opacity-70">Press V to switch</span>
          </div>
        )}
        {vfxControls}
        {!painting && (
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Post">
            <span className="mr-1 opacity-70">Post</span>
            {[true, false].map((before) => (
              <Button key={String(before)} variant="plain" className={pill(beforePost === before)} aria-pressed={beforePost === before} onClick={() => setBeforePost(before)}>
                {before ? "Before" : "After"}
              </Button>
            ))}
            <span className="mx-1 text-4xs opacity-70">Press P to switch</span>
            <Button variant="plain" className={pill(false)} disabled={!nav?.shake} onClick={() => nav?.shake?.()}>
              Shake
            </Button>
          </div>
        )}
        {painting && days.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="w-12 opacity-60">Paint</span>
            <button type="button" className={pill(paintDay === "current")} onClick={() => setPaintDay("current")}>
              Current
            </button>
            {days.map((d) => (
              <button key={d} type="button" className={pill(paintDay === d)} onClick={() => setPaintDay(d)}>
                {day(d)}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-1">
          <span className="w-12 opacity-60">Scene</span>
          {env.stagings.map((s) => (
            <button key={s} type="button" className={pill(s === staging)} onClick={() => setStaging(s)}>
              {scene(s)}
            </button>
          ))}
          <button type="button" className={pill(!staging)} title="The set alone, with nobody on it" onClick={() => setStaging(null)}>
            Set only
          </button>
        </div>
        {[false, true].map((cast) => {
          const row = nav?.shots.filter((s) => !!s.cast === cast) ?? []
          return row.length ? (
            <div key={String(cast)} className="flex flex-wrap items-center gap-1">
              <span className="w-12 opacity-60">{cast ? "Cast" : "Camera"}</span>
              {row.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={pill(s.key === at)}
                  onClick={() => {
                    nav?.go(s.key)
                    pickShot(s.key)
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>
          ) : null
        })}
        {!painting && nav?.lens && (
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Focal length">
            <span className="w-12 opacity-60">Lens</span>
            {LENS_PRESETS.map((mm) => (
              <button
                key={mm}
                type="button"
                className={pill(lensMm !== null && Math.abs(lensMm - mm) <= 1)}
                aria-pressed={lensMm !== null && Math.abs(lensMm - mm) <= 1}
                onClick={() => nav.lens?.(mm)}
              >
                {mm}mm
              </button>
            ))}
            {lensMm !== null && <span className="ml-1 font-mono text-4xs opacity-65">{lensMm}mm</span>}
          </div>
        )}
        <div className="font-mono text-4xs opacity-75">
          {trial && selected === trial.id ? trial.label : build && selected === build.id ? build.description : `${env.objects} parts · ${env.shots} shots · ${env.paintings} paintings`}
          {env.room ? ` · ${env.room[0].toFixed(1)} × ${env.room[1].toFixed(1)} m` : ""}
        </div>
        <div className="up-lib-hint text-4xs opacity-55">
          {painting ? "Drag to look around · scroll to zoom · A D or Z C turn · Q E tilt · W S or [ ] zoom · Shift faster" : `Drag to turn · scroll to zoom · right-drag to slide · ${CAMERA_KEYS_HINT} · click a character`} · H hides the panels
        </div>
      </div>
    </>
  )
}

// ── A picture, whole ──
// A set painting that has been replaced lists its versions, the current one first: `&v=<day>` opens an earlier one.
function PictureView({ picture, params }: { picture: Picture; params: Fields }) {
  const config = useContext(Config)
  const versions = [{ src: picture.src, made: picture.made ?? "", note: picture.note, current: true }, ...(picture.earlier ?? []).map((v) => ({ ...v, current: false }))]
  const [shown, setShown] = useState(() => versions.find((v) => !v.current && v.made === params.v) ?? versions[0])
  useEffect(() => {
    config.write({ img: picture.src, v: shown.current ? undefined : shown.made })
  }, [picture, shown, config.write])
  return (
    <>
      <img src={shown.src} alt="" className="absolute inset-0 h-full w-full object-contain p-4" />
      <div className={`absolute top-3 right-3 max-w-[420px] ${PANEL}`}>
        <div className="up-lib-title">{named(picture.title)}</div>
        <div className="opacity-70">
          {picture.kind}
          {picture.of ? ` · ${named(picture.of)}` : ""}
        </div>
        {versions.length > 1 && (
          <div className="flex flex-col gap-1">
            {versions.map((v) => (
              <button key={v.src} type="button" className={`text-left ${pill(v.src === shown.src)}`} onClick={() => setShown(v)}>
                {v.current ? "Current" : "Earlier"}
                {v.made ? ` · ${day(v.made)}` : ""}
                {v.note ? <span className="block text-4xs opacity-70">{v.note}</span> : null}
              </button>
            ))}
          </div>
        )}
        <a href={shown.src} target="_blank" rel="noreferrer" className={`inline-block ${pill(false)}`}>
          Open Original
        </a>
      </div>
    </>
  )
}

// ── A sound, played in place ──
// One sound plays at a time: pressing another stops the last, and pressing the one playing stops it.
let playing: { audio: HTMLAudioElement; src: string; card: (src: string | null) => void } | null = null
function stopPlaying() {
  if (!playing) return
  playing.audio.pause()
  playing.card(null)
  playing = null
}
function SoundCard({ sound }: { sound: Sound }) {
  const [on, setOn] = useState<string | null>(null)
  // A card leaving the page stops what it was playing.
  useEffect(() => () => void (playing?.card === setOn && stopPlaying()), [])
  const toggle = (src: string) => {
    const was = playing?.src
    stopPlaying()
    if (was === src) return
    const audio = new Audio(served(src))
    audio.loop = !!sound.loop
    audio.volume = 0.8
    audio.onended = () => {
      if (playing?.audio === audio) playing = null
      setOn(null)
    }
    playing = { audio, src, card: setOn }
    setOn(src)
    void audio.play().catch(() => stopPlaying())
  }
  return (
    <div className="up-card up-card-body">
      <div className="flex items-baseline justify-between gap-2">
        <span className="up-lib-card-name">{named(sound.id)}</span>
        {sound.loop && <span className="font-mono text-4xs opacity-55">Loops</span>}
      </div>
      {sound.use && <div className="up-small pt-0.5 leading-snug">{sound.use}</div>}
      <div className="flex flex-wrap gap-1 pt-2">
        {sound.takes.map((src, i) => (
          <button key={src} type="button" className={pill(on === src)} onClick={() => toggle(src)} aria-label={`${on === src ? "Stop" : "Play"} ${named(sound.id)} ${i + 1}`}>
            {on === src ? "■" : "▶"} {sound.takes.length > 1 ? i + 1 : "Play"}
          </button>
        ))}
      </div>
      <div className="up-lib-card-sub pt-2 font-mono">
        {sound.source ? (
          sound.source.url ? (
            <a href={sound.source.url} target="_blank" rel="noreferrer" className="hover:text-[var(--up-accent)]">
              {sound.source.name}
            </a>
          ) : (
            sound.source.name
          )
        ) : (
          "Source not listed"
        )}
      </div>
    </div>
  )
}

// How a kind of picture is laid out in the grid: the narrowest a card may be, and its shape.
const SHAPES: Record<string, [number, string]> = {
  Setting: [280, "aspect-[16/9]"],
  "Adventure Covers": [170, "aspect-[3/4]"],
  "Scene Art": [260, "aspect-[2/1]"],
  Maps: [230, "aspect-square"],
  Portraits: [112, "aspect-[5/6]"],
  "Set Paintings": [240, "aspect-[3/2]"],
  Backgrounds: [240, "aspect-[16/9]"],
  "Reference Art": [180, "aspect-[4/5]"],
}

// ── The library ──
interface LibraryProps {
  attackSpellIds: string[]
  library: Library
  // Where the figures' files are served from.
  files: string
}
export function AssetLibrary(props: LibraryProps) {
  const opening = useOpening(props.library)
  return (
    <>
      <LibraryTitle library={props.library} />
      <Shelves {...props} opening={opening} />
    </>
  )
}

// Kept apart from the address, so a clip being scrubbed does not draw every card again.
const Shelves = memo(function Shelves({ library, files, opening, attackSpellIds }: LibraryProps & { opening: Fields }) {
  const { characters, places, groups } = library
  const props = library.props ?? []
  const propKinds = [...new Set(props.map((p) => p.kind))]
  const propsFiles = files.replace(/\/characters$/, "/props")
  const pictures = library.pictures ?? []
  const sounds = library.sounds ?? []
  const soundKinds = [...new Set(sounds.map((s) => s.kind))]
  const kinds = library.kinds ?? []
  const clipsOf = useMemo(() => {
    const clips = new Map(characters.flatMap((c) => (c.standIn ? [] : versionsOf(c).map((f) => [f.id, f.clips] as const))))
    return (figure: string) => clips.get(figure) ?? []
  }, [characters])
  const [open, setOpen] = useState<Asset | null>(() => findAsset(library, opening))
  const tabAt = (fields: Fields, asset: Asset | null): Tab => (asset ? tabOf(asset) : (TABS.find((t) => t === fields.tab) ?? TABS[0]))
  const [tab, setTab] = useState<Tab>(() => tabAt(opening, open))
  // The filter is an adventure for characters and places, and a kind for props, pictures, and sounds.
  const [coverage, setCoverage] = useState(() => coverageFilter(opening.coverage))
  const groupAt = (fields: Fields, tab: Tab) =>
    fields.group && [...groups, ...effectGroups, ...(tab === "effects" ? ["spells"] : []), ...propKinds, ...kinds, ...soundKinds].includes(fields.group) ? fields.group : "all"
  const [group, setGroup] = useState(() => groupAt(opening, tab))
  // Where the grid was when a card was opened, to come back to.
  const left = useRef(0)
  const back = useRef(0)
  // The controls panels start open on a wide screen. On a smaller one they stay hidden so the 3D takes center stage,
  // unless the link asks for a look other than the place's own. A button shows and hides them.
  const [combat, setCombat] = useState(opening.view === "combat")
  const asksControls = (fields: Fields) => {
    if (fields.view === "combat" && (fields.spell || fields.weapon)) return true
    const env = fields.env ?? ""
    return fields.compare === "1" || (!!fields.look && !!alternativeFor(env) && libraryLook(env, fields.look) !== libraryLook(env))
  }
  const [controlsOpen, setControlsOpen] = useState(() => asksControls(opening))
  // The server cannot know the screen, so a link straight to an asset opens them before the first paint.
  useLayoutEffect(() => {
    if (roomy()) setControlsOpen(true)
  }, [])
  // Panels are set down under the scene and lifted away again: each rises in, then its rows land in order.
  // Hiding plays the exit first and only then lets the CSS hide them.
  const stageRef = useRef<HTMLDivElement>(null)
  const hiding = useRef(false)
  const panelsShown = () => [...(stageRef.current?.querySelectorAll<HTMLElement>(".up-lib-panel") ?? [])]
  const hideControls = useCallback(() => {
    const panels = panelsShown()
    if (!panels.length || prefersReducedMotion()) return setControlsOpen(false)
    if (hiding.current) return
    hiding.current = true
    gsap.killTweensOf(panels)
    gsap.to(panels, {
      y: 14,
      autoAlpha: 0,
      duration: 0.22,
      ease: "power2.in",
      stagger: 0.03,
      onComplete: () => {
        hiding.current = false
        setControlsOpen(false)
        gsap.set(panels, { clearProps: "transform,opacity,visibility" })
      },
    })
  }, [])
  const isOpen = !!open
  useLayoutEffect(() => {
    if (!controlsOpen || !isOpen || prefersReducedMotion()) return
    const panels = panelsShown()
    if (!panels.length) return
    const rows = panels.flatMap((panel) => [...panel.querySelectorAll<HTMLElement>(":scope > *")])
    const settle = { clearProps: "transform,opacity,visibility" }
    const timeline = gsap
      .timeline({ defaults: { ease: "power3.out" } })
      .from(panels, { y: 18, autoAlpha: 0, duration: 0.45, stagger: 0.05, ...settle })
      .from(rows, { y: 10, autoAlpha: 0, duration: 0.35, stagger: 0.025, ...settle }, 0.1)
    return () => {
      timeline.progress(1).kill()
    }
  }, [controlsOpen, isOpen])
  // Full-screen expansion on desktop hides the site header and library bar too (compact phones are always full-viewport).
  const [expanded, setExpanded] = useState(false)
  const [q, setQ] = useState(opening.q ?? "")
  const [only, setOnly] = useState(opening.only === "1")
  // What an address asked for is used once: a card opened later starts from its own defaults. A step back or forward
  // asks again, and `visit` counts those so that what it opens starts afresh.
  const [asked, setAsked] = useState(opening)
  const [visit, setVisit] = useState(0)
  // Hands the page back to the cards, scrolled to where they were or to the top.
  const leave = useCallback((where = left.current) => {
    back.current = where
    setAsked({})
    setControlsOpen(false)
    setExpanded(false)
    setOpen(null)
  }, [])
  const { push, write } = useAddress(library, (fields) => {
    const asset = findAsset(library, fields)
    const next = tabAt(fields, asset)
    stopPlaying()
    if (asset) {
      if (!open) left.current = window.scrollY
      setExpanded(false)
      setControlsOpen(roomy() || asksControls(fields))
      setCombat(fields.view === "combat")
      setOpen(asset)
      // The cards behind it stay as they were narrowed, unless they were another tab's.
      if (next !== tab) {
        setGroup("all")
        setOnly(false)
      }
    } else {
      leave()
      setGroup(groupAt(fields, next))
      setCoverage(coverageFilter(fields.coverage))
      setQ(fields.q ?? "")
      setOnly(fields.only === "1")
    }
    setTab(next)
    setAsked(fields)
    setVisit((n) => n + 1)
  })
  // The address of the cards as they are narrowed now.
  const cards = useMemo(
    (): Fields => ({
      tab,
      group: group === "all" ? undefined : group,
      coverage: tab === "effects" && group === "spells" && coverage !== "all" ? coverage : undefined,
      q: q || undefined,
      only: only ? "1" : undefined,
    }),
    [tab, group, coverage, q, only]
  )
  const view = (o: Asset, inCombat = combat) => {
    const fighting = inCombat && "effect" in o && !!(o.effect.spell || o.effect.weapon)
    left.current = window.scrollY
    setCombat(inCombat)
    setControlsOpen(roomy() || fighting)
    setOpen(o)
    push(
      "character" in o ? { id: o.character.id }
      : "place" in o ? { env: o.place.variants[0].key }
      : "prop" in o ? { prop: o.prop.id }
      : "picture" in o ? { img: o.picture.src }
      : fighting ? combatFields(o.effect, combatScenes[0], false, "hit")
      : effectFields(o.effect, o.effect.element)
    )
  }
  // Back to the cards it was opened from, which are the step before, or onto them from a link straight to an asset.
  const close = useCallback(() => {
    if (pushed()) return history.back()
    leave()
    push(cards)
  }, [cards, leave, push])
  const turnTo = (t: Tab) => {
    stopPlaying()
    leave(0)
    window.scrollTo(0, 0)
    setTab(t)
    setGroup("all")
    setOnly(false)
  }
  const show = (t: Tab) => {
    turnTo(t)
    push({ tab: t, q: q || undefined })
  }
  const pick = (g: string) => {
    leave(0)
    window.scrollTo(0, 0)
    setGroup(g)
    push({ ...cards, group: g === "all" ? undefined : g, coverage: undefined })
  }
  // The bar sits under the site's header, which is taller for a visitor who is signed out.
  // Keep the last visible height so hiding the header on compact or full-screen asset views does not flash to 0.
  const [top, setTop] = useState<number>()
  useEffect(() => {
    const header = document.querySelector("header")
    if (!header) return
    const measure = () => {
      const rect = header.getBoundingClientRect()
      if (rect.height > 0) setTop(rect.bottom)
    }
    const watch = new ResizeObserver(measure)
    watch.observe(header)
    measure()
    return () => watch.disconnect()
  }, [])
  // H hides every bar, button and panel over an open asset, for a clean look or a screenshot, and shows them again.
  const [bare, setBare] = useState(false)
  useEffect(() => {
    if (!open) return setBare(false)
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "h" || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement | null)?.closest?.("input, textarea, select")) return
      e.preventDefault()
      setBare((b) => !b)
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [open])
  const was = useRef(!!open)
  useLayoutEffect(() => {
    if (was.current && !open) window.scrollTo(0, back.current)
    was.current = !!open
  }, [open])
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      if (bare) setBare(false)
      else if (controlsOpen && !roomy()) hideControls()
      else if (expanded) setExpanded(false)
      else close()
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [open, bare, controlsOpen, expanded, close, hideControls])

  useEffect(() => {
    if (open || isRoom(tab)) return
    write(cards)
  }, [open, tab, cards, write])

  const words = q.trim().toLowerCase()
  // A search for a character finds them in every encounter, and a search for an encounter finds its cast there alone.
  const called = (c: Character) => `${c.name} ${c.role} ${c.id} ${versionsOf(c).map((f) => `${f.id} ${f.source.generator}`).join(" ")}`.toLowerCase().includes(words)
  const foundIn = (c: Character) => (c.encounters ?? []).filter((e) => !words || called(c) || e.title.toLowerCase().includes(words))
  const inAdventure = (c: Character, g: string) => (c.encounters?.length ? foundIn(c).some((e) => e.adventure === g) : c.group === g)
  const shownCharacters = characters.filter((c) => (!only || c.figure) && (!words || called(c) || foundIn(c).length > 0))
  const shownPlaces = places.filter((p) => (!only || p.variants.some((v) => hasIso(v.key, v.room))) && (!words || `${p.title} ${p.variants.map((v) => v.key).join(" ")}`.toLowerCase().includes(words)))
  const matchingSpells = tab === "effects" ? spellCoverage.filter((s) => s.keywords.includes(words)) : []
  const shownEffects = tab === "effects" ? effectCards.filter(c => matchesEffect(c, words)) : []
  const shownProps = props.filter((p) => !words || `${p.name} ${p.id} ${p.kind} ${p.notes ?? ""} ${p.builder ?? ""}`.toLowerCase().includes(words))
  const shownPictures = pictures.filter((p) => !words || `${p.title} ${p.kind} ${p.of ?? ""}`.toLowerCase().includes(words))
  const shownSounds = sounds.filter((s) => !words || `${s.id} ${s.kind} ${s.use ?? ""} ${s.source?.name ?? ""}`.toLowerCase().includes(words))
  const inGroup = (g: string) =>
    tab === "characters"
      ? shownCharacters.filter((c) => inAdventure(c, g)).length
      : tab === "environments"
        ? shownPlaces.filter((p) => p.groups.includes(g)).length
        : tab === "effects" ? shownEffects.filter((c) => c.group === g).length
        : tab === "props"
          ? shownProps.filter((p) => p.kind === g).length
          : tab === "sounds"
            ? shownSounds.filter((s) => s.kind === g).length
            : shownPictures.filter((p) => p.kind === g).length
  // What a tab files its cards under: an adventure for characters and places, a kind for props, pictures and sounds.
  const filed = tab === "effects" ? effectGroups : tab === "props" ? propKinds : tab === "images" ? kinds : tab === "sounds" ? soundKinds : groups
  const sections = filed.filter((g) => (group === "all" || group === g) && inGroup(g) > 0)
  const spellSequence = group === "spells"
    ? filterCoverage(matchingSpells, coverage, attackSpellIds).flatMap(s => s.card ?? [])
    : sections.flatMap(g => shownEffects.filter(c => c.group === g && c.spell))
  const preview = spellSequence.find((card) => card.spell === "ray-of-frost") ?? spellSequence[0]
  const total = tab === "effects" ? shownEffects.length : tab === "characters" ? shownCharacters.length : tab === "environments" ? shownPlaces.length : tab === "props" ? shownProps.length : tab === "sounds" ? shownSounds.length : shownPictures.length
  const groupName = (g: string) => (tab === "effects" || tab === "props" || tab === "images" || tab === "sounds" ? g : g === "heroes" ? "Player Heroes" : g === "unused" ? "Not in a Scene" : named(g))
  // An adventure's places in the order the story reaches them, a run for each chapter.
  const chapters = (g: string) => {
    const first = (p: Place) => p.story?.[g]?.order ?? Number.MAX_SAFE_INTEGER
    const runs: { chapter: string; places: Place[] }[] = []
    for (const p of shownPlaces.filter((p) => p.groups.includes(g)).sort((a, b) => first(a) - first(b))) {
      const chapter = p.story?.[g]?.chapter ?? ""
      const last = runs.at(-1)
      if (last?.chapter === chapter) last.places.push(p)
      else runs.push({ chapter, places: [p] })
    }
    return runs
  }
  // An adventure's encounters in the order the story reaches them, each with its whole cast.
  const encounters = (g: string) => {
    const runs = new Map<string, { id: string; title: string; order: number; characters: Character[] }>()
    for (const c of shownCharacters.filter((c) => inAdventure(c, g))) {
      const found = foundIn(c).filter((e) => e.adventure === g)
      for (const { id, title, order } of found.length ? found : [{ id: "", title: "", order: Number.MAX_SAFE_INTEGER }]) {
        const run = runs.get(id) ?? { id, title, order, characters: [] }
        run.characters.push(c)
        runs.set(id, run)
      }
    }
    return [...runs.values()].sort((a, b) => a.order - b.order)
  }
  const figured = characters.filter((c) => c.figure && !c.standIn)
  const party = figured.filter((c) => c.figure?.party)
  const others = figured.filter((c) => !c.figure?.party)
  // Nothing narrowed: the first tab opens under the library's title, and the characters under the party.
  const whole = !words && !only && group === "all"
  const home = whole && tab === "characters"
  // Which character's figure stands for a cast id, for a scene.
  const provided = useMemo(
    () => ({ files, write, figures: Object.fromEntries(characters.flatMap((c) => (c.figure ? [...(c.standIn ? [] : (c.figure.cast ?? [])), c.id, ...(c.aliases ?? [])].map((id) => [id, c.figure?.id as string]) : []))) }),
    [files, write, characters]
  )

  const figureCard = (c: Character, wide: boolean) => (
    <button
      key={c.id}
      type="button"
      onClick={() => view({ character: c })}
      className={`up-card up-lib-figure relative text-left ${wide ? "is-wide" : ""}`}
    >
      <span className="up-card-art up-lib-portrait block">
        <img src={served(`${files}/${c.figure?.id}/${c.figure?.thumb ?? c.figure?.front}`)} alt="" loading="lazy" />
      </span>
      <span className="up-card-body block">
        <span className="up-lib-card-name">{named(c.name)}</span>
        <span className="up-lib-card-sub">{named(c.figure?.role ?? c.role)}</span>
        {c.figure && (
          <span className="up-lib-card-sub mt-1 font-mono">
            {credit(c.figure, true)} · {day(c.figure.source.built ?? c.figure.source.made).split(",")[0]}
          </span>
        )}
        {c.figure && <span className="up-lib-card-sub h-[18px] font-mono">{versionsOf(c).length > 1 ? `${versionsOf(c).length} Versions` : ""}</span>}
      </span>
      {!!c.figure?.plays?.length && <span className="up-pill is-good up-lib-tag">In the Game</span>}
    </button>
  )

  // What is open, and the group it is filed under.
  const shown = !open
    ? null
    : "character" in open
      ? { name: open.character.name, group: open.character.encounters?.some((e) => e.adventure === group) ? group : open.character.group }
      : "place" in open
        ? { name: open.place.title, group: open.place.groups.includes(group) ? group : open.place.groups[0] }
        : "effect" in open ? { name: open.effect.name, group: group === "spells" ? "spells" : open.effect.group }
        : "prop" in open
          ? { name: open.prop.name, group: open.prop.kind }
          : { name: open.picture.title, group: open.picture.kind }

  const comparison = process.env.NODE_ENV === "development" && (
    (tab === "props" && (!open || ("prop" in open && open.prop.id === "strongbox"))) ||
    (tab === "environments" && (!open || ("place" in open && open.place.variants.some((v) => v.key === "realm-of-myr/mordava-river-pier"))))
  ) && (
    <a className="up-btn is-xs" href={tab === "props" ? "?compare=rendering#strongbox" : "?compare=rendering"}>
      Before &amp; after
    </a>
  )

  const openClasses = [
    "up-lib-open",
    controlsOpen && "has-controls",
    expanded && "is-expanded",
    bare && "is-bare",
  ]
    .filter(Boolean)
    .join(" ")

  return (
    <Config.Provider value={provided}>
      <div className="up-lib min-h-screen" style={top !== undefined ? ({ "--up-lib-top": `${top}px` } as CSSProperties) : undefined}>
        <div className={open ? openClasses : "contents"} ref={stageRef}>
          <div className={`up-lib-bar ${open ? "shrink-0" : "is-sticky"}`}>
            <div className="up-desk space-y-2">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 lg:gap-x-6">
                <button
                  type="button"
                  className="up-lib-name shrink-0"
                  onClick={() => {
                    turnTo(TABS[0])
                    setQ("")
                    push({})
                  }}
                >
                  Asset Library
                </button>
                <div role="tablist" aria-label="Assets" className="up-tabs order-3 w-full md:order-2 md:w-auto">
                  {TABS.map((t) => (
                    <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => (t === tab && open ? close() : show(t))}>
                      {t === "movement" ? "Movement" : t === "equipment" ? "Equipment" : t === "weapons" ? "Weapons" : t === "characters" ? "Characters" : t === "environments" ? "Places" : t === "effects" ? "Effects" : t === "props" ? "Props" : t === "sounds" ? "Sounds" : "Images"}
                      <span className="up-count">{t === "movement" ? obstacleCount : t === "equipment" ? equipmentCount : t === "weapons" ? weaponCount : t === "characters" ? characters.length : t === "environments" ? places.length : t === "effects" ? effectCards.length : t === "props" ? props.length : t === "sounds" ? sounds.length : pictures.length}</span>
                    </button>
                  ))}
                </div>
                {!isRoom(tab) && <input
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value)
                    if (!open) return
                    leave(0)
                    push({ ...cards, q: e.target.value || undefined })
                  }}
                  placeholder="Search"
                  aria-label="Search"
                  className="up-field order-2 min-w-0 flex-1 md:order-3 md:ml-auto md:max-w-56 lg:!w-56 lg:flex-none"
                />}
              </div>
              {isRoom(tab) ? null : shown ? (
                <div className="up-lib-crumbs">
                  <button type="button" className="up-btn is-xs" onClick={() => close()}>
                    ← Back
                  </button>
                  <button type="button" onClick={() => pick(shown.group)}>
                    {shown.group === "spells" ? "Spell coverage" : groupName(shown.group)}
                  </button>
                  <span aria-hidden>/</span>
                  <strong>{named(shown.name)}</strong>
                  {comparison}
                </div>
              ) : (
                <div className="up-chips">
                  <button type="button" className="up-chip" aria-pressed={group === "all"} onClick={() => pick("all")}>
                    All · {total}
                  </button>
                  {tab === "effects" && preview && (
                    <button
                      type="button"
                      className="up-btn is-xs"
                      onClick={() => view({ effect: preview }, true)}
                    >
                      Combat preview
                    </button>
                  )}
                  {tab === "effects" && (
                    <button type="button" className="up-chip" aria-pressed={group === "spells"} onClick={() => pick("spells")}>
                      Spell coverage · {matchingSpells.length}
                    </button>
                  )}
                  {filed
                    .filter((g) => inGroup(g) > 0 || g === group)
                    .map((g) => (
                      <button key={g} type="button" className="up-chip" aria-pressed={group === g} onClick={() => pick(g)}>
                        {groupName(g)} · {inGroup(g)}
                      </button>
                    ))}
                  {(tab === "characters" || tab === "environments") && (
                    <button type="button" className="up-chip ml-3" aria-pressed={only} onClick={() => setOnly((o) => !o)}>
                      {tab === "characters" ? `3D · ${figured.length}` : `Isometric · ${places.filter((p) => p.variants.some((v) => hasIso(v.key, v.room))).length}`}
                    </button>
                  )}
                  {comparison}
                </div>
              )}
            </div>
          </div>
          {open && (
            <div key={visit} className="relative min-h-0 flex-1 overflow-hidden">
              {"character" in open ? (
                <CharacterView key={open.character.id} character={open.character} params={asked} />
              ) : "place" in open ? (
                <PlaceView place={open.place} params={asked} />
              ) : "effect" in open && (open.effect.spell || open.effect.weapon) && combat ? (
                <CombatRoom
                  sequence={spellSequence}
                  choose={effect => setOpen({ effect })}
                  card={open.effect}
                  write={write}
                  params={asked}
                  attack={!!open.effect.weapon || attackSpellIds.includes(open.effect.spell ?? "")}
                  onHide={hideControls}
                />
              ) : "effect" in open ? (
                <EffectsRoom
                  sequence={spellSequence}
                  choose={effect => setOpen({ effect })}
                  card={open.effect}
                  write={write}
                  propsFiles={propsFiles}
                  params={asked.spell && asked.spell !== open.effect.spell ? {} : asked}
                />
              ) : "prop" in open ? (
                <PropRoom prop={open.prop} write={write} propsFiles={propsFiles} params={asked} />
              ) : (
                <PictureView picture={open.picture} params={asked} />
              )}
              <div className="up-lib-float">
                <div className="up-lib-float-left">
                  <div className="up-lib-float-group">
                    <button type="button" className="up-lib-float-back" onClick={() => close()} aria-label="Back to asset library">
                      <ArrowLeft className="size-3.5 shrink-0" />
                      <span>Back</span>
                    </button>
                    {shown && <span className="up-lib-float-name">{named(shown.name)}</span>}
                  </div>
                </div>
                <div className="up-lib-float-right">
                  {"effect" in open && (open.effect.spell || open.effect.weapon) && (
                    <button
                      type="button"
                      className="up-lib-float-btn"
                      onClick={() => {
                        setCombat(!combat)
                        setControlsOpen(!combat || roomy())
                      }}
                    >
                      {combat ? "Studio" : "Combat"}
                    </button>
                  )}
                  <button
                    type="button"
                    className={`up-lib-float-btn${controlsOpen ? " is-on" : ""}`}
                    aria-expanded={controlsOpen}
                    aria-label={controlsOpen ? "Hide controls" : "Show controls"}
                    onClick={() => (controlsOpen ? hideControls() : setControlsOpen(true))}
                  >
                    {controlsOpen ? <X className="size-3.5 shrink-0" /> : <Layers className="size-3.5 shrink-0" />}
                    <span>Controls{"character" in open && versionsOf(open.character).length > 1 ? ` · ${versionsOf(open.character).length} versions` : ""}</span>
                  </button>
                  <button
                    type="button"
                    className={`up-lib-float-btn up-lib-expand-btn${expanded ? " is-on" : ""}`}
                    aria-pressed={expanded}
                    aria-label={expanded ? "Exit full screen" : "Full screen"}
                    onClick={() => setExpanded((e) => !e)}
                  >
                    {expanded ? <Shrink className="size-3.5 shrink-0" /> : <Expand className="size-3.5 shrink-0" />}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {tab === "movement" ? <MovementRoom key={visit} write={write} files={files} params={asked} clipsOf={clipsOf} /> : tab === "weapons" || tab === "equipment" ? <WeaponRoom key={`${tab}/${visit}`} equipment={tab === "equipment"} write={write} link={(fields) => libraryAddress(library, fields)} files={files} params={asked} /> : <div className={open ? "hidden" : "up-desk pb-16"}>
          {whole && tab === TABS[0] && (
            <header className="up-desk-head !mb-0">
              <div>
                <h1>{library.settingName}</h1>
                <p className="up-meta">
                  {figured.length} Figures in 3D · {characters.length} Characters · {places.length} Places
                  {props.length ? ` · ${props.length} ${props.length === 1 ? "Prop" : "Props"}` : ""} · {pictures.length} Images
                  {sounds.length ? ` · ${sounds.length} Sounds` : ""}
                </p>
              </div>
            </header>
          )}

          {home && party.length > 0 && (
            <section>
              <h2 className="up-label">The Party</h2>
              <div className="flex flex-wrap gap-3">{party.map((c) => figureCard(c, true))}</div>
            </section>
          )}
          {home && others.length > 0 && (
            <section>
              <h2 className="up-label">Also in 3D</h2>
              <div className="flex flex-wrap gap-3">{others.map((c) => figureCard(c, false))}</div>
            </section>
          )}

          {tab === "effects" && group === "spells" && (
            <SpellCoverage results={matchingSpells} searching={!!words} attackSpellIds={attackSpellIds} filter={coverage} select={setCoverage} preview={(effect) => view({ effect })} />
          )}
          {sections.map((g) => (
            <section key={g}>
              <h2 className="up-label">
                {groupName(g)} · {inGroup(g)}
              </h2>
              {tab === "characters" ? (
                encounters(g).map(({ id, title, characters: run }, i) => (
                  <div key={id}>
                    {title && (
                      <h3 className={`up-lib-chapter ${i ? "pt-5" : ""}`}>
                        {named(title)}
                        <span>{run.length}</span>
                      </h3>
                    )}
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(118px,1fr))] gap-2.5">
                      {run.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => view({ character: c })}
                          className="up-card relative text-left"
                        >
                          <span className="up-card-art up-lib-portrait block">
                            <img src={c.front} alt="" loading="lazy" />
                          </span>
                          {c.figure ? <span className="up-pill is-accent up-lib-tag">3D</span> : c.references?.length ? <span className="up-pill up-lib-tag">Ref</span> : null}
                          <span className="up-card-body block">
                            <span className="up-lib-card-name">{named(c.name)}</span>
                            <span className="up-lib-card-sub">{named(c.role)}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              ) : tab === "effects" ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {shownEffects.filter((card) => card.group === g).map((card) => (
                    <EffectTile key={card.spell ?? card.kind} card={card} onClick={() => view({ effect: card })} />
                  ))}
                </div>
              ) : tab === "props" ? (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
                  {shownProps
                    .filter((p) => p.kind === g)
                    .map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => view({ prop: p })}
                        className="up-card relative text-left"
                      >
                        {p.thumb || p.preview ? (
                          <img src={served(`${propsFiles}/${p.id}/${p.thumb ?? p.preview}`)} alt="" loading="lazy" className="aspect-square w-full bg-[#100d0a] object-cover" />
                        ) : (
                          <span className="block aspect-square w-full bg-[var(--up-raise)]" />
                        )}
                        <span className={`up-pill up-lib-tag ${p.checks.ok ? "is-good" : "is-bad"}`}>{p.checks.ok ? "3D · 0 mm" : "Check"}</span>
                        <span className="up-card-body block">
                          <span className="up-lib-card-name">{p.name}</span>
                          <span className="up-lib-card-sub font-mono">
                            {count(p.lods[0]?.triangles ?? p.checks.totalTris)} tris · {p.lods[0]?.kilobytes ?? 0} KB · {p.bounds.map((v) => v.toFixed(2)).join("×")} m
                          </span>
                          <span className="up-lib-card-sub font-mono">
                            {p.builder && p.sets.length ? `Compare vs ${p.builder} (${p.sets.length} sets)` : "Blender bmesh · 1K PBR"}
                          </span>
                        </span>
                      </button>
                    ))}
                </div>
              ) : tab === "sounds" ? (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
                  {shownSounds
                    .filter((s) => s.kind === g)
                    .map((s) => (
                      <SoundCard key={`${s.kind}/${s.id}`} sound={s} />
                    ))}
                </div>
              ) : tab === "images" ? (
                <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${(SHAPES[g] ?? [240])[0]}px, 1fr))` }}>
                  {shownPictures
                    .filter((p) => p.kind === g)
                    .map((p) => (
                      <button
                        key={p.src}
                        type="button"
                        onClick={() => view({ picture: p })}
                        className="up-card text-left"
                      >
                        <img src={p.src} alt="" loading="lazy" decoding="async" className={`${(SHAPES[g] ?? [0, "aspect-[3/2]"])[1]} w-full bg-[var(--up-raise)] ${g === "Reference Art" ? "object-contain p-1.5" : "object-cover"}`} />
                        <span className="up-card-body block">
                          <span className="up-lib-card-name">{named(p.title)}</span>
                          <span className="up-lib-card-sub">
                            {p.of ? named(p.of) : g}
                            {p.earlier?.length ? ` · ${p.earlier.length + 1} Versions` : ""}
                          </span>
                        </span>
                      </button>
                    ))}
                </div>
              ) : (
                chapters(g).map(({ chapter, places: run }, i, all) => (
                  <div key={chapter}>
                    {all.length > 1 && chapter && (
                      <h3 className={`up-lib-chapter ${i ? "pt-5" : ""}`}>
                        {named(chapter)}
                        <span>{run.length}</span>
                      </h3>
                    )}
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
                      {run.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => view({ place: p })}
                          className="up-card relative text-left"
                        >
                          {p.picture ? (
                            <img src={p.picture} alt="" loading="lazy" className="aspect-[3/2] w-full object-cover" />
                          ) : (
                            <span className="block aspect-[3/2] w-full bg-[var(--up-raise)]" />
                          )}
                          {p.variants.some((v) => hasIso(v.key, v.room)) && <span className="up-pill is-accent up-lib-tag">Iso</span>}
                          <span className="up-card-body block">
                            <span className="up-lib-card-name">{named(p.title)}</span>
                            <span className="up-lib-card-sub">
                              {p.variants.length > 1 ? `${p.variants.length} Variants · ` : ""}
                              {scenes(p.variants.reduce((n, v) => n + v.stagings.length, 0))}
                              {p.variants.some((v) => v.paintings) ? " · Painted" : ""}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </section>
          ))}
        </div>}
      </div>
    </Config.Provider>
  )
})
