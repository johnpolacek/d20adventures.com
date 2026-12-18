import { createStage, type Stage, type TierName, stagingSpecSchema } from "@d20/stage"
import { compose, planTakes } from "@d20/stage/director"
import { SETS, STAGINGS } from "@d20/stage/sets"
import { builtPlay, playedLook } from "../play"
import type { CombatScene } from "../combat"

export async function openCombat(
  container: HTMLElement,
  scene: CombatScene,
  tier: TierName,
  onProgress: (message: string) => void,
  signal: AbortSignal
) {
  const staging = stagingSpecSchema.parse(await STAGINGS[scene.staging]())
  const look = playedLook(staging.set)
  if (!look) throw new Error("This encounter has no playable look.")
  signal.throwIfAborted()
  const built = await builtPlay(await SETS[staging.set](), staging, look, { tier })
  signal.throwIfAborted()
  const stage = await createStage({
    container,
    set: built.set,
    staging: built.staging,
    flags: built.flags,
    dress: built.dress,
    tier,
    motion: true,
    onProgress,
  })
  try {
    signal.throwIfAborted()
    for (const id of [scene.caster, scene.target]) {
      if (!stage.isOnStage(id) || !stage.models.active(id)) throw new Error("A character could not load.")
    }
    frameCombat(stage, scene)
    const resize = new ResizeObserver(() => fitPair(stage, scene))
    resize.observe(container)
    signal.addEventListener("abort", () => resize.disconnect(), { once: true })
    return stage
  } catch (error) {
    stage.dispose()
    throw error
  }
}

// Use the director's two-shot, without a push or camera shake. The camera stays
// put through changes of spell or direction, including a visitor's own orbit.
export function frameCombat(stage: Stage, scene: CombatScene) {
  const [plan] = planTakes([{ kind: "spell", actor: scene.caster, target: scene.target, outcome: "hit" }], scene.id)
  const take =
    plan &&
    compose(plan, {
      cast: stage.cast.filter((member) => stage.isOnStage(member.id)),
      clear: (from, at) => !stage.reach(from.id, at, Math.hypot(at.x - from.x, at.z - from.z) + 0.1).blocked,
      sees: (lens, height, spots) => stage.sees(lens, height, spots),
    })
  if (!take || !stage.shot(scene.id === "forest" ? "standoff" : take.shot, { instant: true, follow: take.follow, take: take.label }))
    throw new Error("Could not frame this encounter.")
  fitPair(stage, scene)
}

// The game can crop to one subject on a phone. A comparison needs the caster's
// hand and the impact in view together, even after the controls change height.
export function fitPair(stage: Pick<Stage, "camera" | "castAt">, scene: CombatScene) {
  const { camera } = stage
  camera.updateMatrixWorld()
  let half = Math.tan((camera.fov * Math.PI) / 360)
  for (const id of [scene.caster, scene.target]) {
    const { x, y, z, height } = stage.castAt(id)
    for (const level of [0, height + 0.8]) {
      const local = camera.position
        .clone()
        .set(x, y + level, z)
        .applyMatrix4(camera.matrixWorldInverse)
      if (local.z >= 0) continue
      half = Math.max(half, (Math.abs(local.x) + 0.72) / (-local.z * camera.aspect), Math.abs(local.y) / -local.z)
    }
  }
  camera.fov = Math.min(116, (360 * Math.atan(half)) / Math.PI)
  camera.updateProjectionMatrix()
}
