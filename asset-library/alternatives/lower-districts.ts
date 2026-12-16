import type { ObjectSpec, SetSpec } from "@d20/stage/spec/set"
import type { LookSet } from "../play"

// The lamps along the main street alternate sides. The original pools were
// across the street from their brackets. Keep the eight outdoor light slots.
export function dressLowerDistricts(set: LookSet) {
  const parts = set.objects as ObjectSpec[]
  const street = parts.filter(p => p.type === "wallLantern" && p.at?.length === 3 && Math.abs(p.at[0]) === 3.25)
  const lights = set.atmosphere!.lights as SetSpec["atmosphere"]["lights"]
  for (const light of lights) {
    const bracket = street.find(p => p.at?.[2] === light.at[2])?.at
    if (!bracket) continue
    light.at[0] = Math.sign(bracket[0]) * 2.57
    light.intensity = 10
    light.distance = 6.8
  }

  // The panels start at their bottom edge. Bed each face on a solid stone
  // just behind it, down to the cobbles or back into the wall.
  for (const p of parts.filter(p => p.type === "panel")) {
    if (p.at?.length !== 3) continue
    const [x, y, z] = p.at
    const [w, h] = p.size as number[]
    if (p.material === "signDagger") {
      // Paving tops out at y=0, only 5 mm below the face. A narrow
      // mortar joint and a continuous stone lip bridge that step.
      const centre = z - h / 2
      parts.push(
        { type: "box", material: "dark", at: [x, y - 0.05, centre], size: [w + 0.086, 0.048, h + 0.086] },
        { type: "box", material: "stoneTrim", at: [x, y - 0.05, centre], size: [w + 0.045, 0.05, h + 0.045] },
      )
    }
    if (p.material === "signSerpent") {
      parts.push({ type: "box", material: "stoneTrim", at: [x, y - 0.014, z - 0.04], size: [w + 0.035, h + 0.028, 0.08] })
    }
  }

  // The blank return of the first alley house shows above the party.
  // Its own side framing would reroll the windows on the other facades.
  const end = parts.find(p => p.type === "tenement" && p.yaw === 180 && p.at?.[0] === -13.94)
  if (end?.at) {
    const x = end.at[0] + Number(end.w) / 2 - Number(end.lean) * 0.3
    const bottom = Number(end.ground)
    const height = Number(end.storey)
    const start = end.at[1] - Number(end.d) / 2 - Number(end.jetty)
    for (let i = 0; i <= 4; i++) {
      parts.push({ type: "box", material: "timber", at: [x, bottom, start + 0.09 + 1.35 * i], size: [0.16, height, 0.14] })
    }
    for (const y of [bottom, bottom + height - 0.16]) {
      parts.push({ type: "box", material: "timber", at: [x, y, start + 2.79], size: [0.15, 0.16, 5.54] })
    }
  }

  // The two west fronts stop at different distances from the alley centre.
  // Wrap each exposed corner in alternating long and short stones.
  const west = parts.filter(p => p.type === "tenement" && p.yaw === 90 && p.at?.[0] === -7.2)
  for (const side of [-1, 1]) {
    const edge = (p: ObjectSpec) => (p.at![1] + 7.5) * side - Number(p.w) / 2
    const house = west.filter(p => edge(p) > 0).sort((a, b) => edge(a) - edge(b))[0]
    if (!house) continue
    const corner = house.at![1] - side * Number(house.w) / 2
    const front = house.at![0] + Number(house.d) / 2
    for (let row = 0; row < 9; row++) {
      const [w, d] = row % 2 ? [0.46, 0.28] : [0.29, 0.45]
      parts.push({
        type: "box", material: "stoneTrim", size: [w, 0.3, d],
        at: [front + 0.06 - w / 2, row * 0.31, corner + side * (d / 2 - 0.065)],
      })
    }
  }
}
