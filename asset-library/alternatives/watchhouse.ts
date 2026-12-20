import type { Stage } from "@d20/stage"
import { emitStageDiagnostic, errorDetails } from "@d20/stage/diagnostics"
import { loadModel } from "@d20/stage/figures/gltf"
import { served } from "@d20/stage/served"
import * as THREE from "three"
import { disposeObject } from "../hero-props"
import type { LookSet } from "../play"

export async function dressWatchhouse(stage: Stage, set: LookSet, file: string) {
  const lantern = stage.world.getObjectByName("watchhouse-lantern")
  const opening = set.objects.find(o => o.id === "drainGrate")?.at
  if (!lantern || !opening) throw new Error("Missing watchhouse lantern or drain")
  let grate: THREE.Object3D | null = null
  try {
    grate = (await loadModel(served(file))).scene
    grate.position.set(opening[0], 0.01, opening[2])
    grate.scale.setScalar(0.7)
    grate.rotation.set(0.016, 0.023, 0.014)
    grate.traverse(o => { if (o instanceof THREE.Mesh) o.receiveShadow = true })
    stage.world.add(grate)
  } catch (err) {
    const details = errorDetails(err)
    emitStageDiagnostic({
      category: /wasm|webassembly/i.test(details.message) ? "wasm_init" : /meshopt/i.test(details.message) ? "meshopt_decode" : "asset_load",
      code: "SET_PROP_FALLBACK",
      severity: "warning",
      source: "stage.set.watchhouse",
      message: details.message,
      assetPath: file,
      stack: details.stack,
      recoverable: true,
    })
    console.warn(`[watchhouse] failed to load ${file}, continuing without drain grate model:`, err)
  }
  let time = 0
  stage.scenery = {
    update(dt) {
      time += dt
      lantern.rotation.z = stage.motion ? 0.105 * Math.sin(time * Math.sqrt(9.81 / 0.81)) : 0
    },
  }
  return () => {
    stage.scenery = undefined
    if (grate) {
      grate.removeFromParent()
      disposeObject(grate)
    }
  }
}
