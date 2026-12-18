"use client"

import { useEffect, useRef, useState } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/addons/controls/OrbitControls.js"
import { STOCK_3D_FIGURES } from "@d20/gm-core/host/figures"
import { isWeapon, rangedWeapon, throwable, twoHanded, weaponIds, weaponMove, weaponName, type WeaponId } from "@d20/stage/figures/armory"
import { Models } from "@d20/stage/figures/models"
import { Standees, type CastMember } from "@d20/stage/figures/standees"
import { createShared } from "@d20/stage/materials/atmosphere"
import { nextPoseTick } from "@d20/stage/three-kit"
import { served } from "@d20/stage/served"
import { Button } from "@d20/ui/button"
import type { Figure } from "../types"

const heroes = STOCK_3D_FIGURES
type Mode = "Ready" | "Attack" | "Throw" | "Stow"
const modes: Mode[] = ["Ready", "Attack", "Throw", "Stow"]
const groups: [string, WeaponId[]][] = [
  ["Blades", ["shortsword", "longsword", "greatsword", "scimitar", "dagger", "sickle"]],
  ["Axes & hammers", ["handaxe", "greataxe", "warhammer", "mace", "flail"]],
  ["Staff & spears", ["quarterstaff", "spear", "javelin"]],
  ["Ranged", ["shortbow", "longbow", "sling"]],
]
export const weaponCount = weaponIds.length

export function WeaponRoom({ params, home, files }: {
  params: Record<string, string | undefined>
  home: string
  files: string
}) {
  const host = useRef<HTMLDivElement>(null)
  const [hero, setHero] = useState(heroes.find(h => h.id === params.hero) ?? heroes[0])
  const [item, setItem] = useState<WeaponId>(params.gear && isWeapon(params.gear) ? params.gear : "greataxe")
  const [mode, setMode] = useState<Mode>(modes.find(m => m.toLowerCase() === params.pose && (m !== "Throw" || throwable(item))) ?? "Ready")
  const [shield, setShield] = useState(params.shield === "1")
  const [slow, setSlow] = useState(false)
  const [paused, setPaused] = useState(false)
  const [loop, setLoop] = useState(true)
  const [status, setStatus] = useState("Loading figure…")
  const [replay, setReplay] = useState(0)
  const [retry, setRetry] = useState(0)
  const shieldOn = shield && !twoHanded(item)
  const control = useRef({ item, mode, shieldOn, slow, paused, loop, replay })
  const reset = useRef<() => void>(() => {})
  const seek = useRef(false)
  useEffect(() => {
    control.current = { item, mode, shieldOn, slow, paused, loop, replay }
    const query = new URLSearchParams({ tab: "weapons", hero: hero.id, gear: item, pose: mode.toLowerCase() })
    if (shieldOn) query.set("shield", "1")
    history.replaceState(null, "", home + "?" + query)
  }, [hero, item, mode, shieldOn, slow, paused, loop, replay, home])

  useEffect(() => {
    const div = host.current!
    const abort = new AbortController()
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    div.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    scene.background = new THREE.Color("#100d0a")
    const camera = new THREE.PerspectiveCamera(31, 1, 0.03, 30)
    const orbit = new OrbitControls(camera, renderer.domElement)
    orbit.minDistance = 0.45
    orbit.maxDistance = 10
    orbit.maxPolarAngle = Math.PI * 0.52
    const key = new THREE.DirectionalLight(0xffedd7, 2.5)
    key.position.set(2, 4, 3)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    Object.assign(key.shadow.camera, { left: -1.65, right: 1.65, top: 1.65, bottom: -1.65, near: 0.5, far: 10 })
    key.shadow.normalBias = 0.012
    const rim = new THREE.DirectionalLight(0xbaceff, 2)
    rim.position.set(-2, 3, -3)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(2.5, 80), new THREE.MeshStandardMaterial({ color: 0x322921 }))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    scene.add(key, rim, floor, new THREE.HemisphereLight(0xfff5ed, 0xe7d5bc, 0.95))
    const h = hero.height
    let manual = false
    orbit.addEventListener("start", () => { manual = true })
    reset.current = () => {
      manual = false
      orbit.target.set(0, h * 0.56, 0)
      camera.position.copy(orbit.target).add(new THREE.Vector3(0.42, 0.09, 1).multiplyScalar(Math.max(h * 2.3, h * 1.3 + 2.05, 3.1 / camera.aspect)))
      orbit.update()
    }
    const resize = () => {
      const w = Math.max(div.clientWidth, 1), height = Math.max(div.clientHeight, 1)
      renderer.setSize(w, height, false)
      camera.aspect = w / height
      camera.updateProjectionMatrix()
      if (!manual) reset.current()
    }
    const watch = new ResizeObserver(resize)
    watch.observe(div)
    resize()
    reset.current()
    const shared = createShared()
    const cast: CastMember[] = []
    const standees = new Standees(cast, shared, 1)
    const models = new Models(cast, shared, standees, renderer, false)
    const id = hero.id
    const folder = files + "/" + id
    let raf = 0
    setStatus("Loading figure…")
    async function load() {
      const response = await fetch(served(folder + "/figure.json"), { signal: abort.signal })
      if (!response.ok) throw Error("Missing figure")
      const spec: Figure = await response.json()
      if (abort.signal.aborted) return
      cast.push({ id, height: h, name: hero.name, role: hero.role, art: { front: served(folder + "/" + spec.front) },
        x: 0, z: 0, ry: 0, walk: 0, walking: false, stride: 0,
        figure: { ...spec.motion, env: 0.6, model: served(folder + "/lod1.glb") } })
      await models.enable(true, abort.signal)
      if (abort.signal.aborted) return
      const model = models.items.get(id)
      if (!model?.armed?.present) throw Error("Missing hand rig")
      scene.environment = await models.lit()
      if (abort.signal.aborted) return
      scene.environmentIntensity = 0.65
      scene.add(models.group)
      setStatus("")
      let last = performance.now(), previous = "", wait = 0, attacking = false
      const tick = (now: number) => {
        raf = requestAnimationFrame(tick)
        const c = control.current
        const dt = c.paused || document.hidden ? 0 : Math.min(0.1, (now - last) / 1000) * (c.slow ? 0.35 : 1)
        last = now
        const signature = [c.item, c.shieldOn, c.mode, c.replay].join("/")
        const strike = c.mode === "Attack" || c.mode === "Throw"
        const changed = previous !== signature
        if (changed) {
          previous = signature
          attacking = false
          models.stopAction(id)
          models.equip(id, { weapons: c.mode === "Stow" ? [] : [c.item], shield: c.shieldOn })
          models.ready(id, c.mode === "Stow" ? null : c.item)
          wait = seek.current ? 0 : 0.35
        }
        if (!model.move && strike) {
          wait -= dt
          if (wait <= 0) {
            const land = models.attackWith(id, c.item, c.mode === "Throw")
            if (seek.current && land && model.move) {
              // Stop just before a missile leaves the hand so the grip is still visible.
              const release = c.mode === "Throw" || rangedWeapon(c.item)
              Object.assign(model.move, { t: land - (release ? 0.01 : 0) })
            }
            seek.current = false
            attacking = true
            wait = 0.95
          }
        }
        if (dt || changed) {
          nextPoseTick()
          models.update(dt, true, camera)
        }
        if (attacking && !model.move) {
          attacking = false
          if (c.mode === "Throw") models.ready(id, c.item)
          if (!c.loop) setMode("Ready")
        }
        div.dataset.pose = model.move?.clip ?? (model.readyId ? "Ready" : "Stowed")
        div.dataset.weapon = model.move?.weapon ?? model.readyId ?? ""
        orbit.update()
        renderer.render(scene, camera)
      }
      raf = requestAnimationFrame(tick)
    }
    void load().catch(() => {
      if (!abort.signal.aborted) setStatus("Couldn’t load this figure.")
    })
    return () => {
      abort.abort()
      cancelAnimationFrame(raf)
      watch.disconnect()
      orbit.dispose()
      models.dispose()
      standees.dispose()
      key.shadow.dispose()
      floor.material.dispose()
      floor.geometry.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [hero, files, retry])

  const choose = (id: WeaponId) => {
    setItem(id)
    setPaused(false)
    if (mode === "Throw" && !throwable(id)) setMode("Attack")
    if (mode === "Stow") setMode("Ready")
  }
  const action = weaponMove(item, mode === "Throw")
  const preview = mode === "Throw" ? (item === "dagger" ? "dagger" : "throw-" + item) : item === "dagger" ? "stab" : item
  return (
    <section className="up-armory up-desk" aria-label="Weapon preview">
      <aside>
        <select className="up-field w-full" aria-label="Hero" value={hero.id} onChange={e => {
          setHero(heroes.find(h => h.id === e.target.value)!)
          setPaused(false)
        }}>
          {heroes.map(h => <option key={h.id} value={h.id}>{h.name} · {h.role}</option>)}
        </select>
        <select className="up-field w-full md:hidden" aria-label="Weapon" value={item} onChange={e => choose(e.target.value as WeaponId)}>
          {groups.map(([title, list]) => <optgroup key={title} label={title}>{list.map(id => <option key={id} value={id}>{weaponName(id)}</option>)}</optgroup>)}
        </select>
        <div className="hidden md:block">
          {groups.map(([title, list]) => <div key={title}>
            <h3 className="up-meta">{title}</h3>
            <div className="up-chips">{list.map(id => <Button key={id} variant="plain" className="up-chip" aria-pressed={item === id} onClick={() => choose(id)}>{weaponName(id)}</Button>)}</div>
          </div>)}
        </div>
      </aside>
      <div className="up-armory-stage">
        <div ref={host} className="up-armory-canvas" aria-label={hero.name + " with " + weaponName(item)} />
        {status && <div role="status" className="up-armory-loading">{status}
          {status.startsWith("Couldn") && <Button variant="plain" className="up-btn is-xs" onClick={() => setRetry(x => x + 1)}>Retry</Button>}
        </div>}
        <div className="up-armory-caption">
          <strong>{weaponName(item)}</strong>
          <span>{hero.name} · {mode === "Attack" || mode === "Throw" ? action.clip : mode}</span>
        </div>
        <div className="up-armory-credit">Figure generated by Hi3D</div>
      </div>
      <div className="up-armory-actions">
        <div className="flex flex-wrap gap-2">
          {modes.filter(m => m !== "Throw" || throwable(item)).map(m => <Button key={m} variant="plain" aria-pressed={mode === m}
            className={mode === m ? "up-btn is-primary" : "up-btn"} onClick={() => { setMode(m); setPaused(false); setReplay(n => n + 1) }}>{m}</Button>)}
        </div>
        <div className="up-chips">
          <Button variant="plain" className="up-chip" aria-pressed={shieldOn} disabled={twoHanded(item)} onClick={() => { setShield(!shield); setPaused(false) }}>Shield</Button>
          <Button variant="plain" className="up-chip" disabled={!!status} onClick={() => {
            seek.current = true
            if (mode !== "Throw") setMode("Attack")
            setPaused(true)
            setReplay(n => n + 1)
          }}>{mode === "Throw" || rangedWeapon(item) ? "Freeze release" : "Freeze impact"}</Button>
          <Button variant="plain" className="up-chip" aria-pressed={loop} onClick={() => setLoop(!loop)}>Loop</Button>
          <Button variant="plain" className="up-chip" aria-pressed={slow} onClick={() => setSlow(!slow)}>Slow</Button>
          <Button variant="plain" className="up-chip" onClick={() => setPaused(!paused)}>{paused ? "Play" : "Pause"}</Button>
          <Button variant="plain" className="up-chip" onClick={() => reset.current()}>Reset view</Button>
          <a className="up-chip" title="See this move with the forest encounter cast" href={home + "?tab=effects&view=combat&scene=forest&weapon=" + preview}>In combat ↗</a>
        </div>
      </div>
    </section>
  )
}
