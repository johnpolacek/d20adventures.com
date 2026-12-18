// Browser side of pnpm assets:playback. Use the same animation mixer and shaders as play.
import { weaponIds, throwable, WEAPONS, BAKED_WEAPONS } from "../packages/stage/src/figures/armory"
import { Vector3, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from "three"
import { Models, type FigureSpec } from "../packages/stage/src/figures/models"
import { Standees, type CastMember } from "../packages/stage/src/figures/standees"
import { createShared } from "../packages/stage/src/materials/atmosphere"
import { nextPoseTick } from "../packages/stage/src/three-kit"

declare global {
  interface Window {
    playFigure: (id: string, person: boolean, arms: boolean) => Promise<void>
  }
}

const renderer = new WebGLRenderer()
renderer.setSize(320, 320)
window.playFigure = async (id, person, arms) => {
  const dir = `/asset-library/characters/${id}`
  const { height, motion } = await (await fetch(dir + "/figure.json")).json()
  const actor: CastMember = {
    id, height, name: id, role: "", art: { front: "" }, x: 0, z: 0, ry: 0, walk: 0, walking: false, stride: 0,
    figure: { ...motion, model: dir + "/lod1.glb" },
  }
  const shared = createShared()
  const standees = new Standees([actor], shared, 1)
  const models = new Models([actor], shared, standees, renderer)
  const scene = new Scene()
  scene.add(models.group, new HemisphereLight(0xfff5ed, 0xddddff, 1.8))
  const camera = new PerspectiveCamera(32, 1, 0.01, 60)
  camera.position.set(0, height / 2, height * 2.15)
  camera.lookAt(0, height / 2, 0)
  const step = (frames: number) => {
    for (let i = 0; i < frames; i++) {
      nextPoseTick()
      models.update(1 / 60, true, camera)
    }
    renderer.render(scene, camera)
  }
  try {
    await models.enable(true)
    const m = models.items.get(id)
    if (!m) throw Error(`${id} fell back to a card`)
    if (motion.face) {
      models.setGaze(id, { x: 0.7, y: 1.6, z: 2.7 })
      models.speech = { id, sample: () => ({ open: 0.7, round: 0.2 }) }
      step(12)
      if (!m.face?.pose.x || !m.face.gaze.x) throw Error(`${id} did not look and speak`)
      models.speech = undefined
      models.setGaze(id, null)
    }
    step(2)
    if (person) {
      actor.walk = 1
      actor.walking = true
      for (const [name, speed] of Object.entries({ sneak: 0.8, walk: 1.2, run: 2.6, sprint: 4.6 })) {
        actor.gait = speed
        actor.pace = name === "sneak" ? "sneak" : undefined
        step(8)
        const action = m.gaits.find(g => g.gait === name)?.action
        if (!action || action.getEffectiveWeight() < 0.98 || !(Number(models.stepSeconds(id, speed, actor.pace)) > 0)) {
          throw Error(`${id} failed to play ${name}`)
        }
      }
      actor.walk = 0
      actor.walking = false
    }
    type Move = keyof NonNullable<FigureSpec["moves"]>
    for (const [kind, clip] of Object.entries(motion.moves ?? {}) as [Move, string][]) {
      if (models.moveFor(id, kind) !== clip) throw Error(`${id} cannot play ${kind}`)
      const duration = m.actions.get(clip)!.getClip().duration
      const at = models.act(id, clip, { x: 1, z: 1 })
      if (at === null || at < 0 || at > duration) throw Error(`${id} has invalid impact timing for ${clip}`)
      step(Math.floor(60 * at))
      step(Math.ceil(60 * (duration - at)) + 12)
      if (m.move) throw Error(`${id} did not recover from ${clip}`)
    }
    if (arms) {
      const tick = (dt: number) => {
        nextPoseTick()
        models.update(dt, true, camera)
      }
      for (const item of weaponIds) {
        const tag = id + "/" + item
        models.equip(id, { weapons: [item] })
        models.ready(id, item)
        tick(0.32)
        const key = WEAPONS[item] === "bow" ? "bow" : item === "dagger" || item === "sling" ? item : "sword"
        const prop = m.armed?.weapons.get(key)?.group
        if (!prop?.visible || m.readyId !== item || m.carried?.prop?.visible) throw Error(tag + " failed ready")
        if (BAKED_WEAPONS.some(w => w === item)) {
          const baked = prop.getObjectByName("weapon:" + item)
          for (let i = 0; i < 100 && !baked?.userData.baked; i++) await new Promise(resolve => setTimeout(resolve, 20))
          if (!baked?.userData.baked) throw Error(tag + " failed to load its prop")
        }
        const measure = (when: string) => {
          if (!["greataxe", "greatsword", "spear", "quarterstaff"].includes(item)) return
          const support = m.root.getObjectByName("support:grip")!
          const point = prop.worldToLocal(support.getWorldPosition(new Vector3()))
          // The support socket must stay on the shaft throughout windup and recovery.
          const mm = Math.hypot(point.x, point.z) * 1000
          if (!(mm <= 10)) throw Error(tag + " at " + when + ": support grip off by " + mm.toFixed(1) + " mm")
        }
        measure("ready")
        for (const thrown of throwable(item) ? [false, true] : [false]) {
          const at = models.attackWith(id, item, thrown)
          if (!at || !m.move || m.move.weapon !== item) throw Error(tag + " failed attack")
          const duration = m.move.action.getClip().duration
          if (duration <= at) throw Error(tag + " ends before impact")
          const times = [at * 0.55, at - 0.01, at + 0.01, duration - 0.05]
          if (!thrown && ["greataxe", "greatsword", "spear", "quarterstaff"].includes(item)) {
            for (let frame = 1; frame < 24; frame++) times.push(duration * frame / 24)
          }
          for (const time of times.sort((a, b) => a - b)) {
            tick(time - m.move.t)
            if (!thrown) measure(String(time))
            const pos = prop.getWorldPosition(new Vector3())
            if (!Number.isFinite(pos.length()) || prop.visible !== (!thrown || time < at)) throw Error(tag + " lost grip or release")
          }
          tick(0.35)
          if (m.move || (!thrown && !prop.visible)) throw Error(tag + " failed recovery")
        }
        models.ready(id, null)
        tick(0.32)
        if (prop.visible && prop.parent?.name !== "BowStow") throw Error(tag + " failed stow")
      }
    }
    models.hit(id, "#ffaaff")
    step(12)
    standees.down.add(id)
    step(90)
    if (!m.fallT) throw Error(`${id} did not fall`)
  } finally {
    models.dispose()
    standees.dispose()
  }
}
