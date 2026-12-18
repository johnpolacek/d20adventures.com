// Browser side of pnpm assets:playback. Use the same animation mixer and shaders as play.
import { HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from "three"
import { Models, type FigureSpec } from "../packages/stage/src/figures/models"
import { Standees, type CastMember } from "../packages/stage/src/figures/standees"
import { createShared } from "../packages/stage/src/materials/atmosphere"
import { nextPoseTick } from "../packages/stage/src/three-kit"

declare global {
  interface Window {
    playFigure: (id: string, person: boolean) => Promise<void>
  }
}

const renderer = new WebGLRenderer()
renderer.setSize(320, 320)
window.playFigure = async (id, person) => {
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
