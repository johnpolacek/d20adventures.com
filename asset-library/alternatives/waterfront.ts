import type { ObjectSpec, SetSpec } from "@d20/stage/spec/set"
import type { LookSet } from "../play"

export function dressWaterfront(set: LookSet) {
  const parts = set.objects as ObjectSpec[]
  const lights = set.atmosphere!.lights as SetSpec["atmosphere"]["lights"]
  const lamp = parts.find(p => p.type === "wallLantern" && p.materials?.glow === "lampRed")
  const pool = lights.find(light => light.at[2] === lamp?.at?.[2])
  // The warehouse faces west. Keep the masonry outside the door's sweep.
  const box = (material: string, x: number, y: number, z: number, w: number, h: number, d: number) => {
    parts.push({ type: "box", material, at: [x, y, z], size: [w, h, d] })
  }
  const door = -21.3
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      box("stoneTrim", 4.115, 0.31 * i, door + side * 0.975, 0.18, 0.3, i % 2 ? 0.31 : 0.34)
    }
    box("stoneTrim", 4.09, 2.42, door + side * 0.98, 0.26, 0.14, 0.42)
  }
  // A low relieving arch over the straight lintel. The keystone projects
  // beyond the other stones but never crosses the timber floor above.
  for (let i = 0; i < 13; i++) {
    const a = (i + 0.027) * Math.PI / 13
    const b = (i + 0.973) * Math.PI / 13
    const point = (angle: number, outer: boolean) => [
      (outer ? 1.14 : 0.82) * Math.cos(angle),
      (outer ? (i === 6 ? 0.78 : 0.7) : 0.46) * Math.sin(angle),
    ]
    parts.push({
      type: "extrude", at: [i === 6 ? 3.97 : 4.02, 2.55, door], yaw: -90,
      material: "stoneTrim", depth: 0.24, bevel: 0.009,
      points: [point(a, false), point(a, true), point(b, true), point(b, false)],
    })
  }

  // Salt-stained uprights, sill beams and recessed casings under the boards.
  for (const z of [-28.86, -25.16, -23.58, -19.85, -16.14]) {
    box("timber", 4.33, 3.44, z, 0.22, 3.76, 0.2)
    box("timber", 4.18, 3.06, z, 0.48, 0.26, 0.23)
    box("rustIron", 4.31, 3.62, z, 0.22, 0.16, 0.22)
  }
  for (const y of [3.5, 6.94]) box("timber", 4.27, y, -22.5, 0.27, 0.22, 13)
  for (const part of parts.filter(p => p.type === "boards")) {
    if (part.at?.length !== 3) continue
    // The middle window is over the door, one bay from the old boards.
    if (part.at[2] === -23.3) part.at[2] = -21.7
    part.materials = { wood: "weatherboard" }
    const z = part.at[2]
    for (const side of [-1, 1]) box("timber", 4.33, 4.14, z + side * 0.56, 0.13, 1.29, 0.12)
    box("weatherboard", 4.25, 4.03, z, 0.32, 0.13, 1.5)
    box("timber", 4.29, 5.42, z, 0.25, 0.17, 1.46)
  }

  // The glass runs from 0.33 to 0.11 m below the bracket. Seat the hoops
  // on its six ribs and keep the light just outside the metal cage.
  if (lamp?.at?.length === 3 && pool) {
    const x = lamp.at[0] - Number(lamp.reach)
    const y = lamp.at[1] - 0.22
    const z = lamp.at[2]
    pool.at = [x - 0.18, y - 0.07, z]
    pool.color = "#ff301c"
    pool.intensity = 4.6
    pool.distance = 3.6
    for (const dy of [-0.086, 0.082]) {
      parts.push({ type: "torus", at: [x, y + dy, z], pitch: 90, radius: 0.091, tube: 0.01, material: "iron" })
    }
    parts.push({
      type: "lathe", at: [x, y + 0.106, z], segments: 12, material: "rustIron",
      profile: [[0.08, 0], [0.139, 0.006], [0.14, 0.023], [0.111, 0.031], [0.054, 0.094], [0.049, 0.126], [0, 0.126]],
    })
  }

  // The hulls sit below the quay. Only spars and stays break the river mist.
  for (const boat of parts.filter(p => p.type === "skiff")) {
    if (boat.at?.length !== 3 || boat.at[0] <= 0) continue
    const [x, y, z] = boat.at
    const yaw = Number(boat.yaw) * Math.PI / 180
    const top = y + (x < 10 ? 6.4 : 5.5)
    parts.push({ type: "beam", material: "mast", from: [x, y - 0.35, z], to: [x, top, z], radius: 0.086, radiusTo: 0.044 })
    for (const side of [-1, 1]) {
      const end = (d: number, h: number) => [x + side * d * Math.sin(yaw), h, z + side * d * Math.cos(yaw)]
      parts.push(
        { type: "beam", material: "rope", from: end(2.04, y), to: [x, top - 0.18, z], radius: 0.016 },
        { type: "beam", material: "mast", from: [x, top - 1.2, z], to: end(1.83, top - 1.2 + side * 0.52), radius: 0.043 },
      )
    }
  }
}
