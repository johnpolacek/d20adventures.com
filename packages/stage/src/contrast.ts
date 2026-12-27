import * as THREE from "three"
import type { LampPool } from "./materials/fire-radiance"
import type { SetSpec } from "./spec/set"

type Atmosphere = SetSpec["atmosphere"]
type Lamp = Atmosphere["lights"][number]
type Spot = NonNullable<Atmosphere["spots"]>[number]

// The blue that shade falls toward: open sky with no sun in it.
const SHADE = new THREE.Color("#5f86c4")
// A lamp hung higher than this over the ground lights none of it.
const HUNG = 3.4
// A room that lets in more of the sky's light than this has no roof.
const SKY = 0.5

const warmth = (color: string) => {
  const { r, b } = new THREE.Color(color)
  return r > b * 1.15
}
const dimmed = <L extends Lamp | Spot>(l: L, by: number, reach = 1): L => (warmth(l.color) ? { ...l, intensity: l.intensity * by, distance: l.distance * reach } : l)
function cooled(color: string, by: number) {
  const c = new THREE.Color(color)
  const { r, g, b } = c
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const blue = SHADE.clone().multiplyScalar(light / (0.2126 * SHADE.r + 0.7152 * SHADE.g + 0.0722 * SHADE.b))
  c.lerp(blue, by)
  return `#${c.getHexString()}`
}

/**
 * The set as `atmosphere.contrast` lights it. Outdoors, less of the sky's even fill and that fill blue, and the flames
 * stronger and wider. In a room the flames that cast shadows are its key and grow, its other warm lamps are its fill and
 * sink, and a little blue takes their place, so what the fire misses reads as shade and not as more brown. It is worked
 * out once, before anything reads the atmosphere, so rooms, probes and story lighting all start from it. The camera's
 * own fill, which keeps faces readable, is left alone. A set that asks for none is returned as it came.
 */
export function contrasted<T extends Pick<SetSpec, "atmosphere" | "rooms">>(set: T): T {
  const { atmosphere: a } = set
  const c = a.contrast
  if (!c || (!c.cool && !c.warm)) return set
  return {
    ...set,
    atmosphere: {
      ...a,
      hemisphere: {
        sky: cooled(a.hemisphere.sky, 0.65 * c.cool),
        ground: cooled(a.hemisphere.ground, 0.65 * c.cool),
        intensity: a.hemisphere.intensity * (1 - 0.15 * c.cool),
      },
      environment: a.environment * (1 - 0.15 * c.cool),
      lights: a.lights.map((l) => dimmed(l, 1 + 0.8 * c.warm, 1 + 0.3 * c.warm)),
      spots: a.spots?.map((l) => dimmed(l, 1 + 0.6 * c.warm, 1 + 0.2 * c.warm)),
    },
    rooms: set.rooms.map((r) => {
      const spots = r.spots?.map((l) => dimmed(l, 1 + 0.6 * c.warm, 1 + 0.2 * c.warm))
      // A yard under the sky is lit as the street is: the sky is its shade, and its lamps are pools of their own.
      if (a.hemisphere.intensity * r.ambient > SKY) return { ...r, ambient: r.ambient * (1 - 0.15 * c.cool), lights: r.lights.map((l) => dimmed(l, 1 + 0.8 * c.warm, 1 + 0.3 * c.warm)), spots }
      return {
        ...r,
        ambient: r.ambient * (1 - 0.4 * c.cool),
        shade: r.shade ?? 1.4 * c.cool,
        // A room with no keyed flame keeps its lamps: they are all it has.
        lights: r.spots?.length ? r.lights.map((l) => dimmed(l, 1 - 0.6 * c.cool)) : r.lights,
        spots,
      }
    }),
  }
}

/** The glow on the ground under each warm lamp the set hangs near it, for the baked fire bounce. */
export function lampPools({ atmosphere: a, rooms, ground }: Pick<SetSpec, "atmosphere" | "rooms" | "ground">): LampPool[] {
  const warm = a.contrast?.warm ?? 0
  if (!warm) return []
  const level = ground?.level ?? 0
  return [a, ...rooms].flatMap((place) =>
    place.lights
      .filter((l) => warmth(l.color) && l.at[1] - level < HUNG && l.at[1] >= level)
      .map((l) => ({ at: [l.at[0], level + 0.3, l.at[2]] as const, gain: warm * Math.min(1, l.intensity / 14) * (1 - Math.max(0, l.at[1] - level) / (HUNG * 1.4)) }))
  )
}
