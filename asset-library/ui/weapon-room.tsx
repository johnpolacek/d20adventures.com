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
import { implementsById, type Implement } from "@d20/stage/figures/tools"
import { armors, outfit, type Armor } from "@d20/stage/figures/outfit"
import { EquipmentControls, costume, loadout, loadoutFields } from "./equipment-controls"
import type { Fields, Figure } from "../types"

const heroes = STOCK_3D_FIGURES
type Mode = "Idle" | "Walk" | "Fall" | "Hold" | "Use" | "Ready" | "Attack" | "Throw" | "Stow"
const equipmentModes: Mode[] = ["Idle", "Walk", "Attack", "Fall", "Hold", "Use"]
const modes: Mode[] = ["Ready", "Attack", "Throw", "Stow"]
const groups: [string, WeaponId[]][] = [
  ["Blades", ["shortsword", "longsword", "greatsword", "scimitar", "rapier", "dagger", "sickle"]],
  ["Axes & hammers", ["handaxe", "battleaxe", "greataxe", "light-hammer", "warhammer", "maul", "war-pick", "mace", "morningstar", "flail", "club", "greatclub", "whip"]],
  ["Staff & spears", ["quarterstaff", "spear", "javelin", "trident", "pike", "lance", "glaive", "halberd"]],
  ["Ranged", ["shortbow", "longbow", "light-crossbow", "heavy-crossbow", "hand-crossbow", "blowgun", "sling", "dart"]],
]
// A dart is only ever thrown, so its Attack is the throw.
const thrownToo = (id: WeaponId) => throwable(id) && !rangedWeapon(id)
export const weaponCount = weaponIds.length

export function WeaponRoom({ params, write, link, files, equipment = false }: {
  equipment?: boolean
  params: Fields
  write: (fields: Fields) => void
  link: (fields: Fields) => string
  files: string
}) {
  const host = useRef<HTMLDivElement>(null)
  const [hero, setHero] = useState(heroes.find(h => h.id === params.hero) ?? heroes[0])
  const [kit, setKit] = useState(() => loadout(params))
  const [unarmed, setUnarmed] = useState(equipment && params.gear === "none")
  const available = equipment ? equipmentModes : modes
  const rest = equipment ? "Idle" : "Ready"
  const first: WeaponId = equipment ? "longsword" : "greataxe"
  const [item, setItem] = useState<WeaponId>(params.gear && isWeapon(params.gear) ? params.gear : first)
  const [mode, setMode] = useState<Mode>(available.find(m => m.toLowerCase() === params.pose && (m !== "Throw" || thrownToo(item)) &&
    (m !== "Attack" || !unarmed) && ((m !== "Hold" && m !== "Use") || kit.tool)) ?? rest)
  const [shield, setShield] = useState(params.shield === "1")
  const [slow, setSlow] = useState(false)
  const [paused, setPaused] = useState(false)
  const [loop, setLoop] = useState(true)
  const [status, setStatus] = useState("Loading figure…")
  const [replay, setReplay] = useState(0)
  const [retry, setRetry] = useState(0)
  const shieldOn = (equipment ? !!kit.guard : shield) && (unarmed || !twoHanded(item))
  const tool = kit.tool as Implement
  const using = mode === "Hold" || mode === "Use"
  const turn = useRef<(back?: boolean) => void>(() => {})
  const control = useRef({ item, mode, shieldOn, slow, paused, loop, replay, kit, unarmed })
  const reset = useRef<() => void>(() => {})
  const seek = useRef(false)
  useEffect(() => {
    control.current = { item, mode, shieldOn, slow, paused, loop, replay, kit, unarmed }
    write({
      tab: equipment ? "equipment" : "weapons",
      hero: hero === heroes[0] ? undefined : hero.id,
      gear: unarmed ? "none" : item === first ? undefined : item,
      pose: mode === rest ? undefined : mode.toLowerCase(),
      ...(equipment ? loadoutFields(kit) : { shield: shieldOn ? "1" : undefined }),
    })
  }, [hero, item, first, mode, rest, shieldOn, slow, paused, loop, replay, write, equipment, kit, unarmed])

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
      orbit.target.set(0, h * (equipment ? 0.59 : 0.56), 0)
      camera.position.copy(orbit.target).add(new THREE.Vector3(0.42, 0.09, 1).multiplyScalar(Math.max(h * 2.3, h * 1.3 + 2.05, 3.1 / camera.aspect)))
      orbit.update()
    }
    turn.current = (back = false) => {
      reset.current()
      if (back) {
        camera.position.x *= -1
        camera.position.z *= -1
        orbit.update()
        manual = true
      }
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
    if (equipment) models.previewOutfit = outfit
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
        const signature = [c.item, c.shieldOn, c.mode, c.replay, c.unarmed, ...Object.values(c.kit)].join("/")
        const strike = c.mode === "Attack" || c.mode === "Throw"
        const changed = previous !== signature
        if (changed) {
          previous = signature
          attacking = false
          models.stopAction(id)
          models.tool(id, null)
          standees.down.delete(id)
          model.fallT = 0
          cast[0].walk = c.mode === "Walk" ? 1 : 0
          cast[0].walking = c.mode === "Walk"
          const empty = c.mode === "Stow" || c.unarmed
          models.equip(id, { ...(equipment ? costume(c.kit, c.item) : {}), weapons: empty ? [] : [c.item], shield: c.shieldOn })
          models.ready(id, empty ? null : c.item)
          if (c.mode === "Fall") standees.down.add(id)
          if (c.mode === "Hold" || c.mode === "Use") models.tool(id, c.kit.tool as Implement, c.mode === "Use")
          wait = seek.current ? 0 : 0.35
        }
        if (c.mode === "Use" && !model.tool) {
          if (!c.loop) setMode("Hold")
          else models.tool(id, c.kit.tool as Implement, true)
        }
        if (c.mode === "Fall" && c.loop && model.fallT >= (model.fall?.getClip().duration ?? 1)) {
          wait -= dt
          if (wait <= 0) { model.fallT = 0; wait = 0.9 }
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
          if (weaponMove(c.item, c.mode === "Throw").clip === "Throw") models.ready(id, c.item)
          if (!c.loop) setMode(rest)
        }
        div.dataset.pose = model.move?.clip ?? (equipment ? c.mode : model.readyId ? "Ready" : "Stowed")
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
  }, [hero, files, retry, equipment, rest])

  const choose = (id: WeaponId) => {
    setItem(id)
    setPaused(false)
    if (mode === "Throw" && !thrownToo(id)) setMode("Attack")
    if (mode === "Stow") setMode("Ready")
  }
  const action = weaponMove(item, mode === "Throw")
  const preview = mode === "Throw" ? (item === "dagger" ? "dagger" : "throw-" + item) : item === "dagger" ? "stab" : item
  const title = using ? implementsById[tool][0] : equipment ? armors[kit.armor as Armor] ?? "Original clothing" : weaponName(item)
  return (
    <section className={"up-armory up-desk" + (equipment ? " is-equipment" : "")} aria-label={equipment ? "Equipment preview" : "Weapon preview"}>
      <aside>
        <select className="up-field w-full" aria-label="Hero" value={hero.id} onChange={e => {
          setHero(heroes.find(h => h.id === e.target.value)!)
          setPaused(false)
        }}>
          {heroes.map(h => <option key={h.id} value={h.id}>{h.name} · {h.role}</option>)}
        </select>
        {equipment ? <EquipmentControls kit={kit} item={item} unarmed={unarmed} originalQuiver={hero.id === "thalbern-hand-sculpt"}
          onBack={() => turn.current(true)} update={(next, weapon, held) => {
            setKit(next)
            setUnarmed(!weapon)
            if (weapon) setItem(weapon)
            setMode(held ? "Hold" : "Idle")
            setPaused(false)
            turn.current()
          }} /> : <>
        <select className="up-field w-full md:hidden" aria-label="Weapon" value={item} onChange={e => choose(e.target.value as WeaponId)}>
          {groups.map(([title, list]) => <optgroup key={title} label={title}>{list.map(id => <option key={id} value={id}>{weaponName(id)}</option>)}</optgroup>)}
        </select>
        <div className="hidden md:block">
          {groups.map(([title, list]) => <div key={title}>
            <h3 className="up-meta">{title}</h3>
            <div className="up-chips">{list.map(id => <Button key={id} variant="plain" className="up-chip" aria-pressed={item === id} onClick={() => choose(id)}>{weaponName(id)}</Button>)}</div>
          </div>)}
        </div>
        </>}
      </aside>
      <div className="up-armory-stage">
        <div ref={host} className="up-armory-canvas" aria-label={hero.name + " with " + title} />
        {status && <div role="status" className="up-armory-loading">{status}
          {status.startsWith("Couldn") && <Button variant="plain" className="up-btn is-xs" onClick={() => setRetry(x => x + 1)}>Retry</Button>}
        </div>}
        <div className="up-armory-caption">
          <strong>{title}</strong>
          <span>{hero.name} · {mode === "Attack" || mode === "Throw" ? action.clip : mode === "Use" ? implementsById[tool][1] : mode}</span>
        </div>
        <div className="up-armory-credit">Figure generated by Hi3D</div>
      </div>
      <div className="up-armory-actions">
        <div className="flex flex-wrap gap-2">
          {available.filter(m => m !== "Throw" || thrownToo(item)).map(m => <Button key={m} variant="plain"
            disabled={(m === "Attack" && unarmed) || ((m === "Hold" || m === "Use") && !tool)} aria-pressed={mode === m}
            className={mode === m ? "up-btn is-primary" : "up-btn"} onClick={() => { setMode(m); setPaused(false); setReplay(n => n + 1) }}>{m}</Button>)}
        </div>
        <div className="up-chips">
          {equipment ? <Button variant="plain" className="up-chip" onClick={() => turn.current(true)}>Back view</Button> : <>
          <Button variant="plain" className="up-chip" aria-pressed={shieldOn} disabled={twoHanded(item)} onClick={() => { setShield(!shield); setPaused(false) }}>Shield</Button>
          <Button variant="plain" className="up-chip" disabled={!!status} onClick={() => {
            seek.current = true
            if (mode !== "Throw") setMode("Attack")
            setPaused(true)
            setReplay(n => n + 1)
          }}>{mode === "Throw" || rangedWeapon(item) ? "Freeze release" : "Freeze impact"}</Button></>}
          <Button variant="plain" className="up-chip" aria-pressed={loop} onClick={() => setLoop(!loop)}>Loop</Button>
          <Button variant="plain" className="up-chip" aria-pressed={slow} onClick={() => setSlow(!slow)}>Slow</Button>
          <Button variant="plain" className="up-chip" onClick={() => setPaused(!paused)}>{paused ? "Play" : "Pause"}</Button>
          <Button variant="plain" className="up-chip" onClick={() => reset.current()}>Reset view</Button>
          {!equipment && <a className="up-chip" title="See this move with the forest encounter cast" href={link({ weapon: preview, view: "combat", scene: "forest" })}>In combat ↗</a>}
        </div>
      </div>
    </section>
  )
}
