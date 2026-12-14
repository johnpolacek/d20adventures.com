import type { SetSpecInput } from "./spec/set"

type Room = NonNullable<SetSpecInput["rooms"]>[number]
type Spot = NonNullable<Room["spots"]>[number]
export type RoomLights = NonNullable<Room["lights"]> | Required<Pick<Room, "lights" | "spots" | "probe">>

// Spread into a set's room or use as one entry in a look's roomLights.
// The fixture and the surface it lights determine the aim and reach in metres.
const fixtures = {
  hearth: { angle: 76, penumbra: 0.94, decay: 1.45, shadowSize: 1024, map: "soft" },
  overhead: { angle: 66, penumbra: 1, decay: 1.65, shadowSize: 1024, shadowIntensity: 0.56 },
  wall: { angle: 72, penumbra: 0.9, shadowSize: 512 },
} as const

type Fixture = Omit<Spot, "angle" | "castShadow"> & { kind: keyof typeof fixtures; angle?: number }

export function interiorLighting({ fixtures: sources, lights = [], bounce = 0.5 }: {
  fixtures: Fixture[]
  lights?: Room["lights"]
  bounce?: number
}) {
  if (sources.length < 1 || sources.length > 3) throw new Error("Choose one to three interior fixtures")
  if (sources.length + lights.length + 1 > 10) throw new Error("Keep the spots, point lights and probe within ten lights")
  return {
    lights,
    spots: sources.map(({ kind, ...spec }) => ({ ...fixtures[kind], ...spec, castShadow: true })),
    probe: { intensity: bounce, reflections: true },
  } satisfies RoomLights
}
