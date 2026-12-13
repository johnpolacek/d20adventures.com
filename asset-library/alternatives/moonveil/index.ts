import type { Stage } from "@d20/stage"
import * as THREE from "three"
import type { Footprint } from "@d20/stage/builders/types"
import { createRand } from "@d20/stage/kit/rng"
import { motes } from "./life"
import { Surface } from "./mesh"
import { palette } from "./light"
import { floor, height } from "./terrain"
import { grove, distance, elders } from "./trees"
import { LOOKS, type Look } from "../../looks"
import layout from "./layout.json"

// Original deer trail and cover from 8b207b95. The encounter supplies the cast, marks and shots.
export const dressing = layout
export const look: Look = {
  shots: LOOKS["realm-of-myr/valkarr-forest-trail"].shots,
  params: {
    isobox: "-12,-15,12,22",
    isowhole: "1",
    isohaze: "1",
    isofill: "0.68",
    isovignette: "0.36",
    paint: "0",
    bloom: "off",
    figenv: "0.2",
    figrim: "a4c3ef,0.46",
  },
  rim: { owlbear: 0.32 },
}
export async function dress(stage: Stage) {
  const group = new THREE.Group()
  group.name = "Valkarr Forest Trail (Astra 6.3)"
  const far = new Surface(),
    earth = new Surface(),
    wood = new Surface(),
    rock = new Surface(),
    leaf = new Surface(),
    gold = new Surface(),
    litter = new Surface()
  const embers = [
    [4.3, 20.5],
    [-5.38, 18.85],
    [-4.63, 17.01],
    [4.12, 8.33],
    [-5.65, -2.95],
    [7.55, -10.36],
    [8.95, -3.91],
    [-4.86, -13.8],
  ].map(([x, z]) => new THREE.Vector3(x, height(x, z) + 0.26, z))
  const loading = palette(stage, embers)
  // Keep Stage's drifting mist and its near-camera fade over the replacement surfaces.
  const solid = (stage as unknown as { footprints: Footprint[] }).footprints
  for (const mesh of stage.world.children) if (mesh.name.startsWith("static:")) mesh.visible = mesh.name === "static:mist"
  floor(earth, rock, leaf, litter)
  grove(wood, leaf, solid)
  distance(far)
  elders(wood, litter, leaf)
  const rand = createRand(127)
  for (const p of embers)
    for (let i = 0; i < 7; i++) {
      const x = p.x + rand(-0.44, 0.44),
        z = p.z + rand(-0.28, 0.28),
        y = height(x, z)
      const h = rand(0.16, 0.358),
        r = rand(0.036, 0.076)
      gold.limb(
        [
          [x, y - 0.1, z, 0.012],
          [x + 0.034, y + h * 0.5, z, 0.011],
          [x, y + h, z, 0.009],
        ],
        5,
        6,
        [0.46, 0.19, 0.018]
      )
      gold.limb(
        [
          [x, y + h * 0.88, z, 0.014],
          [x + 0.008, y + h, z, r * 0.53],
          [x + 0.01, y + h + 0.026, z, r],
          [x + 0.012, y + h + 0.04, z, r * 0.92],
        ],
        16,
        8,
        [1.35, 0.44, 0.037],
        0.063
      )
      gold.limb(
        [
          [x + 0.01, y + h + 0.024, z, r],
          [x + 0.012, y + h + 0.031, z, r * 1.01],
          [x + 0.012, y + h + 0.034, z, r * 0.92],
        ],
        16,
        3,
        [3.5, 1.36, 0.22],
        0.062
      )
    }
  const { materials, release } = await loading
  const surfaces = { earth, wood, rock, leaf, litter, gold, far }
  for (const key of Object.keys(surfaces) as (keyof typeof surfaces)[]) {
    const mesh = new THREE.Mesh(surfaces[key].finish(), materials[key])
    mesh.name = key
    group.add(mesh)
  }
  const lights = motes(stage, embers)
  group.add(lights)
  stage.world.add(group)
  stage.scene.userData.alternative = "moonveil"
  return () => {
    group.removeFromParent()
    lights.material.dispose()
    for (const mesh of group.children) (mesh as THREE.Mesh).geometry.dispose()
    for (const mat of Object.values(materials)) mat.dispose()
    release()
    delete stage.scene.userData.alternative
  }
}
