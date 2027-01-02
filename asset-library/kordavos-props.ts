import type { PropKind, Stage } from "@d20/stage"
import type { ObjectSpec } from "@d20/stage/spec/set"
import { loadModel } from "@d20/stage/figures/gltf"
import { served } from "@d20/stage/served"
import * as THREE from "three"
import { disposeObject } from "./hero-props"
import type { LookSet } from "./play"

// Both package gathering and the played scene use this list. Only the named encounters
// borrow these models. An ordinary key, book or letter elsewhere keeps its usual look.
export const storyProps: Record<string, Partial<Record<PropKind | "seat" | "journal", string>>> = {
  "mystery-cargo": { seat: "oath-stone" },
  "an-invitation": { letter: "blackthorn-invitation" },
  "entry-to-the-ball": { letter: "blackthorn-invitation" },
  "a-relic-of-old-valkara": { map: "valkaran-map", scrollcase: "valkaran-case" },
  "the-winning-bid": { scrollcase: "valkaran-case" },
  "face-to-face-with-silverhand": { scrollcase: "valkaran-case", map: "valkaran-map" },
  "the-rangers-quarters": { journal: "antonov-journal", book: "antonov-journal-open" },
  "thaddeus-blackthorns-private-chambers": { book: "blackthorn-ledger" },
  "final-confrontation": { key: "key-of-ilmarin" },
  "the-new-dawn": { key: "key-of-ilmarin" },
}

export function modelsForScene(adventure: string, encounter: string): typeof storyProps[string] {
  if (adventure === "covert-cargo" && encounter === "the-crate") return { seat: "oath-stone" }
  return adventure === "welcome-to-kordavos" ? storyProps[encounter] ?? {} : {}
}

type Point = [number, number, number]
type Placement = { id: string; at: Point; rotation?: Point; scale?: Point }

// Isolate just the fallback material batches. Keep all collision, camera and light geometry.
export function reserveProp(set: LookSet, first: number, id: string) {
  for (const part of set.objects.slice(first) as ObjectSpec[]) {
    if (typeof part.material === "string") isolate(set, part, id, part.material, part.material)
  }
}

function isolate(set: LookSet, part: ObjectSpec, id: string, role: string, material: string) {
  const name = `story-${id}-${role}`
  if (!set.materials?.[material]) throw new Error(`Missing ${material} for ${id}`)
  set.materials[name] = { ...set.materials[material] }
  part.materials = { ...part.materials, [role]: name }
}

export function prepareStoryProps(set: LookSet, scene: string | undefined, changes: readonly string[]) {
  const encounter = scene?.startsWith("welcome-to-kordavos/") ? scene.split("/")[1] : ""
  const [adventure, name] = scene?.split("/") ?? []
  const models = modelsForScene(adventure, name)
  const places: Placement[] = []
  const shots = (set as LookSet & { shots: Record<string, object> }).shots
  const parts = set.objects as ObjectSpec[]
  const has = (id: string) => changes.includes(id)
  if (scene === "the-road-to-kordavos/well-met" && has("shrine-offering-hollow:found")) {
    const stone = parts.find(part => part.id === "offering-stone")
    if (stone) {
      stone.at = [-5.92, 0.015, -4.5]
      parts.push({ type: "box", at: [-5.68, 0.013, -4.15], size: [0.48, 0.018, 0.34], material: "rut" })
    }
  }
  // Moved off the tug by day, the crate is not in its cabin when Blackthorn's men come for it.
  if (scene === "covert-cargo/nightfall-at-the-pier" && has("crate-lost")) {
    const crate = parts.findIndex(p => p.id === "shipment")
    if (crate >= 0) parts.splice(crate, 1)
  }
  const pier = scene === "covert-cargo/the-crate"
  const opened = pier && (has("crate-iron-lock:unlocked") || has("crate-iron-lock:broken"))
  const tally = pier && has("crate-shipping-tally:found")
  if (opened) {
    const i = parts.findIndex(p => p.id === "shipment")
    if (i < 0) throw new Error("Missing pier shipment")
    // Leave the original walk boundary around the skids. The front board drops with the chains.
    parts.splice(i, 1, { type: "box", id: "shipment", at: [5.2, 0, -1.3], size: [1.45, 0.09, 1.02], material: "crateOak", solid: true })
    for (const x of [4.555, 5.845]) {
      parts.push({ type: "box", at: [x, 0.09, -1.3], size: [0.06, 0.6, 0.92], material: "crateOak" })
      for (const z of [-1.685, -0.915]) parts.push({ type: "box", at: [x, 0.09, z], size: [0.075, 0.61, 0.07], material: "crateIron" })
    }
    parts.push({ type: "box", at: [5.2, 0.09, -0.87], size: [1.23, 0.6, 0.06], material: "crateOak" })
    const first = parts.length
    parts.push(
      { type: "box", at: [5.2, 0.09, -1.3], size: [0.73, 0.36, 0.6], material: "stone" },
      { type: "box", at: [5.2, 0.45, -1.05], size: [0.67, 0.48, 0.16], material: "stone" }
    )
    reserveProp(set, first, "oath-stone")
    places.push({ id: "oath-stone", at: [5.2, 0.09, -1.3], rotation: [0, Math.PI, 0], scale: [0.71, 0.71, 0.71] })
    shots.oathStone = { position: [5.48, 1.48, -3.06], target: [5.2, 0.51, -1.3], fov: 46, label: "The Oath Stone" }
  }
  if (encounter === "mystery-cargo" || encounter === "arrival-at-the-docks") {
    const crate = parts.find((p) => p.id === "chained-crate")
    if (crate && has("crate-lost")) parts.splice(parts.indexOf(crate), 1)
    else if (crate && (has("chained-crate-padlock:unlocked") || has("chained-crate-padlock:broken"))) {
      // The front and lid come off together. Keep the original 1.8 x 1.3 m walk boundary.
      parts.splice(parts.indexOf(crate), 1, { type: "box", material: "crateOak", at: [-29, 0, 9.1], size: [1.3, 0.09, 1.8], solid: true })
      parts.push({ type: "box", material: "crateOak", at: [-29.61, 0.09, 9.1], size: [0.08, 1.21, 1.8] })
      for (const z of [8.24, 9.96]) {
        parts.push({ type: "box", material: "crateOak", at: [-29, 0.09, z], size: [1.3, 1.21, 0.08] })
        for (const y of [0.17, 1.18]) parts.push({ type: "box", material: "iron", at: [-29, y, z], size: [1.315, 0.07, 0.096] })
      }
      const first = parts.length
      parts.push(
        { type: "box", material: "stone", at: [-29, 0.09, 9.1], size: [0.84, 0.48, 1] },
        { type: "box", material: "stone", at: [-29.31, 0.57, 9.1], size: [0.2, 0.68, 0.9] }
      )
      reserveProp(set, first, "oath-stone")
      shots.oathStone = { position: [-26.5, 1.3, 10.25], target: [-29, 0.68, 9.1], fov: 39, label: "The Oath Stone" }
      places.push({ id: "oath-stone", at: [-29, 0.09, 9.1], rotation: [0, Math.PI / 2, 0] })
    }
  }
  if (encounter === "a-relic-of-old-valkara") {
    const lectern = parts.find((p) => p.type === "lectern" && p.lot === "map")
    if (lectern?.at) {
      const [x, z] = lectern.at
      const top = Number(lectern.height ?? 1.08) - 0.01
      isolate(set, lectern, "valkaran-map", "map", "relicMap")
      isolate(set, lectern, "valkaran-map", "paper", "mapRoll")
      places.push({ id: "valkaran-map", at: [x - 0.05, top + 0.001, z + 0.02] })
      if (lectern.fitted) {
        isolate(set, lectern, "valkaran-case", "tube", "leatherRed")
        isolate(set, lectern, "valkaran-case", "caps", "brass")
        places.push({ id: "valkaran-case", at: [x - 0.05, top, z + 0.275], scale: [0.912, 0.317, 0.317] })
      }
    }
  }
  if (encounter === "face-to-face-with-silverhand") places.push({ id: "valkaran-case", at: [-0.06, 0.78, -8.045] })
  if (models.journal && has("ranger-niche-open") && has("ranger-door-open")) {
    places.push({ id: models.journal, at: [0, 1.13, -34.47] })
  }
  if (models.book === "blackthorn-ledger" && (has("mahogany-desk-drawer:open") || has("mahogany-desk-drawer:destroyed"))) {
    places.push({ id: models.book, at: [0, 0.52, -4.58] })
  }
  if (encounter === "final-confrontation" && models.key && has("key-on-altar"))
    places.push({ id: models.key, at: [0.16, 1.824, -17.58], rotation: [-Math.PI / 2, 0, -Math.PI / 2] })
  return { models, places, opened, tally, settled: has("crate-settled") }
}

// The original card has the Key painted into Joran’s raised hand.
export const emptyJoran = {
  front: "/stage/fixtures/welcome-to-kordavos/joran-empty-front.webp",
  back: "/stage/fixtures/welcome-to-kordavos/joran-empty-back.webp",
}

export function showOffering(
  set: LookSet,
  staging: { id?: string; shot?: string; cast?: { id: string; art?: object }[] },
  changes: readonly string[]
) {
  if (staging.id !== "welcome-to-kordavos/final-confrontation") return
  const placed = changes.includes("key-on-altar")
  if (!placed && !changes.includes("key-transferred")) return
  const joran = staging.cast?.find((c) => c.id === "joran-antonov")
  if (joran?.art) Object.assign(joran.art, emptyJoran)
  if (placed) {
    // The normal altar shot looks up at the slab, hiding anything laid on top.
    const view = set as LookSet & { shots: Record<string, object> }
    view.shots.offering = { position: [0.6, 2.65, -16.76], target: [0.14, 1.82, -17.58], fov: 34, label: "The Key of Ilmarin" }
    staging.shot = "offering"
  }
}

export async function standStoryProps(stage: Stage, plan: ReturnType<typeof prepareStoryProps>) {
  const roots: THREE.Object3D[] = []
  const group = new THREE.Group()
  const detail = stage.tier === "balanced" || stage.tier === "mobile" ? "lod1" : "lod0"
  await Promise.all(
    Object.entries(plan.models).map(async ([kind, id]) => {
      const place = plan.places.find((p) => p.id === id)
      if ((kind === "seat" || kind === "journal") && !place) return
      const url = served(`/asset-library/props/${id}/${detail}.glb`)
      try {
        const { scene } = await loadModel(url, stage.renderer)
        roots.push(scene)
        scene.name = "story:" + id
        scene.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return
          o.castShadow = o.receiveShadow = true
          o.material.envMapIntensity = 0.55
        })
        if (kind === "key") {
          const gem = new THREE.Mesh(
            new THREE.SphereGeometry(0.013, 16, 10),
            new THREE.MeshStandardMaterial({ color: 0x9df5ff, emissive: 0x40caff, emissiveIntensity: 1.6 })
          )
          gem.scale.set(1, 1.28, 1.52)
          gem.position.y = -0.2
          scene.add(gem)
        }
        if (place) {
          stage.world.traverse((o) => {
            if (o.name.startsWith(`static:story-${id}-`)) o.visible = false
          })
          const holder = new THREE.Group()
          holder.position.set(...place.at)
          if (place.rotation) holder.rotation.set(...place.rotation)
          if (place.scale) holder.scale.set(...place.scale)
          holder.add(scene)
          group.add(holder)
        }
        if (kind !== "seat" && kind !== "journal") {
          const hand = new THREE.Group()
          const model = scene.clone()
          if (kind !== "key") {
            model.position.sub(new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3()))
            if (kind !== "scrollcase") hand.rotation.x = Math.PI / 2
          }
          hand.add(model)
          stage.propModels.set(kind as PropKind, hand)
        }
      } catch (err) {
        console.warn("Keeping the built prop for", url, err)
      }
    })
  )
  if (plan.opened || plan.tally) {
    const { dressShipment } = await import("./shipment")
    const cargo = dressShipment(stage, plan.opened, plan.tally, plan.settled)
    group.add(cargo)
    roots.push(cargo)
  }
  stage.world.add(group)
  return () => {
    group.removeFromParent()
    stage.propModels.clear()
    for (const root of roots) disposeObject(root)
  }
}
