// Browser side of pnpm assets:playback. Use the same animation mixer and shaders as play.
import { armors, amulets, cloaks, outfit as previewOutfit, shields } from "../packages/stage/src/figures/outfit"
import { relics } from "../packages/stage/src/figures/relics"
import { implementsById, useTime, type Implement } from "../packages/stage/src/figures/tools"
import { SkinnedMesh } from "three"
import { weaponIds, throwable, twoHanded, WEAPONS, BAKED_WEAPONS, type WeaponId } from "../packages/stage/src/figures/armory"
import { Vector3, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from "three"
import { Models, type FigureSpec } from "../packages/stage/src/figures/models"
import { Standees, type CastMember } from "../packages/stage/src/figures/standees"
import { createShared } from "../packages/stage/src/materials/atmosphere"
import { nextPoseTick } from "../packages/stage/src/three-kit"

declare global {
  interface Window {
    playFigure: (id: string, person: boolean, arms: boolean, outfit: boolean) => Promise<void>
  }
}

// Held in both hands with no shield, so the second palm must stay on the shaft. A bow has its own check.
const twoGrips = (id: WeaponId) => WEAPONS[id] !== "bow" && id !== "javelin" && (twoHanded(id) || ["thrust", "staff"].includes(WEAPONS[id]))
const renderer = new WebGLRenderer()
renderer.setSize(320, 320)
window.playFigure = async (id, person, arms, outfit) => {
  const dir = `/asset-library/characters/${id}`
  const { height, motion } = await (await fetch(dir + "/figure.json")).json()
  const actor: CastMember = {
    id, height, name: id, role: "", art: { front: "" }, x: 0, z: 0, ry: 0, walk: 0, walking: false, stride: 0,
    figure: { ...motion, model: dir + "/lod1.glb" },
  }
  const shared = createShared()
  const standees = new Standees([actor], shared, 1)
  const models = new Models([actor], shared, standees, renderer)
  if (outfit) models.previewOutfit = previewOutfit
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
    if (!outfit && m.outfit) throw Error(id + " loaded preview clothing in play")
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
        const own = item === "quarterstaff" && !!m.carried?.prop
        if (!prop || (own ? !m.carried?.prop?.visible : !prop.visible || m.readyId !== item || m.carried?.prop?.visible)) throw Error(tag + " failed ready")
        if (BAKED_WEAPONS.some(w => w === item)) {
          const baked = prop.getObjectByName("weapon:" + item)
          for (let i = 0; i < 100 && !baked?.userData.baked; i++) await new Promise(resolve => setTimeout(resolve, 20))
          if (!baked?.userData.baked) throw Error(tag + " failed to load its prop")
        }
        const measure = (when: string) => {
          if (!twoGrips(item)) return
          const support = m.root.getObjectByName("support:grip")!
          const point = prop.worldToLocal(support.getWorldPosition(new Vector3()))
          // The support socket must stay on the shaft throughout windup and recovery.
          const mm = Math.hypot(point.x, point.z) * 1000
          // A crossbow's stock is twice as thick as a shaft.
          if (!(mm <= (WEAPONS[item] === "crossbow" ? 15 : 10))) throw Error(tag + " at " + when + ": support grip off by " + mm.toFixed(1) + " mm")
        }
        if (!own) measure("ready")
        for (const cast of throwable(item) ? [false, true] : [false]) {
          // A dart is thrown either way.
          const thrown = cast || item === "dart"
          const at = models.attackWith(id, item, thrown)
          if (!at || !m.move || m.move.weapon !== item) throw Error(tag + " failed attack")
          const duration = m.move.action.getClip().duration
          if (duration <= at) throw Error(tag + " ends before impact")
          const times = [at * 0.55, at - 0.01, at + 0.01, duration - 0.05]
          if (!thrown && twoGrips(item)) {
            for (let frame = 1; frame < 24; frame++) times.push(duration * frame / 24)
          }
          for (const time of times.sort((a, b) => a - b)) {
            tick(time - m.move.t)
            // Someone who carries a staff takes it up from their side, so both palms are on it once the blow is under way.
            if (!thrown && (!own || (time > 0.2 && time < duration - 0.3))) measure(String(time))
            const pos = prop.getWorldPosition(new Vector3())
            if (!Number.isFinite(pos.length()) || prop.visible !== (!thrown || time < at)) throw Error(tag + " lost grip or release")
          }
          tick(0.35)
          if (m.move || (!thrown && !own && !prop.visible)) throw Error(tag + " failed recovery")
        }
        models.ready(id, null)
        tick(0.32)
        if (prop.visible && prop.parent?.name !== "BowStow") throw Error(tag + " failed stow")
      }
    }
    if (outfit) {
      const tick = (dt: number) => {
        nextPoseTick()
        models.update(dt, true, camera)
        scene.updateMatrixWorld(true)
      }
      const slot = (name: string) => m.root.getObjectByName(name)
      const check = (when: string) => {
        for (const name of ["armor", "cloak", "amulet", "pack"]) {
          const group = slot("outfit:" + name)
          if (!group?.visible) throw Error([id, when, name, "missing"].join(" "))
          group.traverse(o => {
            if (!(o instanceof SkinnedMesh)) return
            const pos = new Vector3()
            for (let i = 0; i < o.geometry.attributes.position.count; i += 71) {
              o.getVertexPosition(i, pos).applyMatrix4(o.matrixWorld)
              if (!(pos.length() < height * 2)) throw Error([id, when, name, "invalid skin"].join(" "))
            }
          })
        }
      }
      const pick = <T extends object>(table: T, n: number) => Object.keys(table)[n % Object.keys(table).length] as keyof T
      for (const [n, armor] of Object.keys(armors).entries()) {
        const relic = pick(relics, n)
        const weapon = relics[relic].weapon
        models.equip(id, { armor, cloak: pick(cloaks, n), amulet: pick(amulets, n), back: "both", shield: true,
          shieldStyle: pick(shields, n), enchanted: { [armor]: "runes", [weapon]: relic, shield: "runes" }, weapons: [weapon] })
        models.ready(id, weapon)
        tick(0.35)
        check(armor)
        if (!slot("magic:" + relic) || !slot("weapon:shield")) throw Error(id + " missing enchantment or shield")
        if (!!slot("outfit:quiver") === !!slot("BowStow")) throw Error(id + " missing or duplicate quiver")
        actor.walk = 1
        actor.walking = true
        tick(0.3)
        check("walk")
        actor.walk = 0
        actor.walking = false
        const land = models.attackWith(id, weapon)
        if (!land) throw Error(id + " could not attack with " + relic)
        tick(land)
        check("strike")
        tick(3)
        standees.down.add(id)
        tick(0.6)
        check("fall")
        standees.down.delete(id)
        tick(2)
      }
      for (const kind of Object.keys(implementsById) as Implement[]) {
        for (const use of [false, true]) {
          if (!models.tool(id, kind, use)) throw Error(id + " could not handle " + kind)
          for (const dt of [0.25, 0.6, 0.5, 0.8]) {
            tick(dt)
            const tool = slot("tool:" + kind)
            if (!tool?.visible || slot("weapon:shield")?.visible) throw Error(id + " hand conflict " + kind)
            const palm = slot("graspR")!.getWorldPosition(new Vector3())
            if (!(palm.distanceTo(tool.getWorldPosition(new Vector3())) < (kind === "lute" ? 0.07 : 0.003))) throw Error(id + " lost " + kind)
          }
          if (use) {
            tick(useTime - 2.15 + 0.1)
            if (m.tool || slot("tool:" + kind)) throw Error(id + " did not put away " + kind)
          }
        }
      }
      step(2)
      models.equip(id, { weapons: [] })
      models.ready(id, null)
      tick(0.4)
      if (slot("outfit")?.children.length || slot("outfit:socket")?.children.length || slot("weapon:shield")?.visible) throw Error(id + " failed unequip")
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
