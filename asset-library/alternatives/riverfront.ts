import type { ObjectSpec, SetSpecInput } from "@d20/stage/spec/set"
import type { LookSet } from "../play"

function postern(): ObjectSpec {
  // The little gate is built into the river wall. No handle, lock plate or keyhole.
  const parts: ObjectSpec[] = []
  function box(material: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    parts.push({ type: "box", at: [x, y, z], size: [w, h, d], material })
  }
  parts.push({ type: "box", at: [0, 0, -0.65], size: [9.6, 5.2, 1.3], material: "granite", solid: true })
  for (const side of [-1, 1]) {
    box("ashlar", side * 3.1, 0, 0.05, 3.4, 0.45, 0.27)
    for (let i = 0; i < 6; i++) box("ashlar", side * 1.105, i * 0.34, 0.12, i % 2 ? 0.42 : 0.48, 0.331, 0.32)
    box("ashlar", side * 1.105, 2.02, 0.14, 0.56, 0.13, 0.41)
    parts.push({ type: "wallLantern", at: [side * 1.68, 2.5, 0] })
    for (let i = 0; i < 9; i++) box("ashlar", side * 4.42, i * 0.56, 0.08, 0.63, 0.55, 0.56)
  }
  const arc = (angle: number, r: number) => [r * Math.cos(angle), 2.14 + r * Math.sin(angle)]
  parts.push({
    type: "extrude", material: "rust", at: [0, 0, 0.08], depth: 0.1, bevel: 0.01,
    points: [[-0.93, 0], [0.93, 0], ...Array.from({ length: 25 }, (_, i) => arc(i * Math.PI / 24, 0.93))],
  })
  for (let i = 0; i < 15; i++) {
    const a = (i + 0.03) * Math.PI / 15
    const b = (i + 0.97) * Math.PI / 15
    const r = i === 7 ? 1.48 : 1.32
    parts.push({
      type: "extrude", at: [0, 0, i === 7 ? 0.38 : 0.27], depth: 0.39, material: "ashlar", bevel: 0.008,
      points: [arc(a, 0.91), arc(a, r), arc(b, r), arc(b, 0.91)],
    })
  }
  for (const x of [-0.81, -0.41, 0, 0.41, 0.81]) box("iron", x, 0, 0.096, 0.047, 2.14 + Math.sqrt(0.81 - x * x), 0.04)
  for (const y of [0.18, 0.68, 1.62, 2.04]) {
    box("iron", 0, y, 0.129, 1.84, 0.12, 0.049)
    for (let i = -4; i <= 4; i++) parts.push({ type: "sphere", material: "rust", at: [i * 0.205, y + 0.032, 0.153], radius: 0.028, segments: 6 })
  }
  for (let i = -5; i <= 5; i++) {
    box("timber", i * 0.87, 4.21, 0.32, 0.19, 0.26, 0.94)
    box("boards", i * 0.87, 4.45, 0.53, 0.16, 1.5, 0.21)
  }
  for (const y of [4.45, 4.64, 4.83, 5.02, 5.69, 5.88]) box("boards", 0, y, 0.41, 9.65, 0.18, 0.14)
  box("roofRed", 0, 6.05, -0.24, 9.96, 0.18, 2.42)
  parts.push({ type: "banner", at: [2.85, 4.31, 0.83], w: 1.25, h: 2.72, material: "bannerCity" })
  return { type: "group", id: "sealed-postern", at: [3.51, 0, 5.45], yaw: -80, children: parts }
}

// All visits share the same solids, including the port-side gap in the barge's rail.
export function dressRiverfront(set: LookSet) {
  const parts = set.objects as ObjectSpec[]
  for (const p of parts) {
    if (p.type === "tree" && p.at?.[0] === 2.5) p.at = [2.5, 14.2]
    if (p.id === "right-front") Object.assign(p.item as object, { dress: true })
    if (p.type === "cylinder") {
      p.type = "bollard"
      delete p.radius
      delete p.material
    }
    // Keep the original paving on the stairs so changing the quay does not reseed the tiled roofs.
    if (p.id === "right-bank") p.material = "setts"
    if (p.id === "left-bank") p.material = "granite"
    if (p.id === "cog-far") p.sails = "set"
    if (p.id === "cog-near") {
      // A carved stern and ratlines are visible even at the party camera.
      delete p.masts
      Object.assign(p, {
        type: "galleon", at: [-12.3, 0, -15.5], length: 22, beam: 6.4, height: 17, depth: 3.7,
        sails: "set", fore: 3.4, stern: 4.6,
        materials: {
          wale: "timber", band: "goodsTeal", gilt: "bronze", hold: "void", rail: "trim",
          furl: "sail", hatchDoor: "boards", port: "iron", castle: "boards",
        },
      })
    }
  }
  // The old city card ends in mid-air from the boat. Continue the west bank in geometry.
  const exterior = set as LookSet & { backdrops?: unknown; life?: { rain?: unknown } }
  delete exterior.backdrops
  if (exterior.life) delete exterior.life.rain
  // The stairs rise behind the low wall to the festival street.
  for (let i = 0; i < 11; i++) parts.push({
    type: "box", material: "paving", at: [8.75, 0, 13.22 - i * 0.36], size: [4.5, 0.17 * (i + 1), 0.36], solid: true,
  })
  parts.push(postern(),
    { type: "banner", at: [5.7, 10.32, -0.88], w: 1.84, h: 4.8, material: "bannerRust" },
    { type: "banner", at: [8.12, 10.32, -0.88], w: 1.84, h: 4.8, material: "banner" },
    { type: "curtainWall", at: [-48, 0, 25], yaw: 90, length: 48, height: 9, materials: { stone: "granite", trim: "ashlar" } },
    { type: "roundTower", at: [-44, 19], r: 4.6, height: 17, roofHeight: 8, materials: { stone: "granite" } },
    { type: "ship", at: [-26, -1.58, 22], yaw: 50, length: 14, beam: 4.8, masts: 1, height: 13, sails: "furled" },
    { type: "house", at: [8.6, 4.31], yaw: -90, w: 10, d: 7, h: 10, dress: true, leaded: true },
    { type: "box", at: [4.95, 0, 9.76], size: [2.92, 5.2, 0.65], material: "granite", solid: true },
    { type: "pier", id: "timber-landing", at: [-8.77, 0.03, -2], yaw: -3.2, length: 14.56, width: 1.82, span: 2.35, rickety: 0, materials: { plank: "boards", post: "timber" } },
    {
      type: "riverboat", id: "river-barge", at: [-12.65, -0.24, 5.55], yaw: 180, length: 13.5, beam: 4.2,
      draft: 2.15, waterline: -1.34, sheer: 0.68, height: 2.33, lit: false,
      materials: {
        strake: "trim", bulwark: "boards", wall: "boards", trim: "timber", roof: "door",
        window: "cabin", lamp: "lamp", scum: "rope", post: "timber", shutter: "boards",
      },
    },
    { type: "wagon", id: "wool-cart", at: [0.69, 0.25], yaw: -174, length: 2.8, cover: true, mark: false,
      materials: { wood: "boards", canvas: "sail" } },
    { type: "crane", at: [-4.88, -27], yaw: -91, height: 12.8, reach: 7.3 },
    { type: "crane", at: [-35, -32], yaw: 78, height: 13.7, reach: 9 },
    { type: "crane", at: [-1.2, -62], yaw: -74, height: 12, reach: 8 },
  )
  // A hub on each face of the treadwheel, with iron shoes over the axle.
  for (const side of [-1, 1]) {
    parts.push({ type: "group", at: [-4.88, 0, -27], yaw: -91, children: [
      { type: "beam", material: "boards", from: [0, 2.9, -1.6], to: [side * 0.89, 2.9, -1.6], radius: 0.38, segments: 12 },
      { type: "beam", material: "iron", from: [side * 0.75, 2.9, -1.6], to: [side * 0.85, 2.9, -1.6], radius: 0.41, segments: 12 },
      { type: "beam", material: "bronze", from: [side * 0.88, 2.9, -1.6], to: [side * 0.94, 2.9, -1.6], radius: 0.19, segments: 8 },
    ] })
  }
  for (let i = 0; i < 6; i++) parts.push({
    type: "box", material: "boards", at: [-10.38, -0.105, 1.04 + (i - 2.5) * 0.19],
    size: [2.26, 0.1, 0.18], roll: 4,
  })
  // Downriver behind the speakers, beyond the start of the city glide.
  parts.push(
    { type: "curtainWall", at: [10, 48], length: 41, height: 9, materials: { stone: "granite", trim: "ashlar" } },
    { type: "roundTower", at: [-5, 45], r: 4.6, height: 16, roofHeight: 9, materials: { stone: "granite" } },
    { type: "house", at: [0.5, 34], yaw: 180, w: 8, d: 9, h: 9, dress: true, leaded: true, materials: { roof: "roofRed" } },
    { type: "house", at: [9, 33], yaw: 180, w: 9, d: 10, h: 12, dress: true, materials: { roof: "roofRed" } },
    { type: "house", at: [15, 21], yaw: -90, w: 11, d: 10, h: 11, dress: true },
    { type: "poleLantern", at: [4, 19], height: 3.4, reach: 0.6, materials: { glass: "lamp", candle: "parchment" } },
    { type: "bunting", from: [-5, 7.6, 41], to: [5, 7.1, 27.9], sag: 1.5 },
    { type: "bunting", from: [5, 7.1, 27.9], to: [10, 8.2, 18], sag: 1.1 },
  )
  for (const [x, z] of [[-6.9, 24], [-6, 24.2], [-6.45, 23.2], [3.6, 20.6], [4.4, 20.1]]) {
    parts.push({ type: "barrel", at: [x, z] })
  }
  for (const z of [5.24, -6.8, -23, -34]) {
    const x = -7.28 - 0.056 * z
    parts.push({ type: "poleLantern", at: [x, z], height: 2.93, yaw: 90, reach: 0.45, materials: { glass: "lamp", candle: "parchment" } })
  }
  parts.push(
    { type: "bunting", from: [-4.88, 7.94, -27], to: [2.6, 7.85, -21.8], sag: 1.66 },
    { type: "bunting", from: [-4.88, 7.89, -27], to: [2.7, 7.37, -31.2], sag: 1.28 },
  )
}

// Keep the arrival and the escape independent even when a package reuses the set.
export function visitRiverfront(set: LookSet, staging?: string) {
  const parts = set.objects as ObjectSpec[]
  const { shots } = set as LookSet & { shots: Record<string, unknown> }
  if (staging === "welcome-to-kordavos/the-eastern-quay") {
    shots.freight = { label: "Blackthorn cart", position: [-0.65, 1.59, 3.78], target: [0.68, 1.4, 1.52], fov: 43 }
    // The porters at the cart and the child up the road are in the scene's opening. The rest are about their day's work.
    // They stand clear of the party, the cart's own view and the line up the quay.
    set.crowd = { library: "kordavos-river", groups: [
      { type: "points", people: [
        { kind: "porter", at: [-1.25, -0.35], yaw: 78 },
        { kind: "packer", at: [-1.7, -1.45], yaw: 40 },
        { kind: "child", at: [-1.1, -7.2], yaw: -12 },
        { kind: "merchant", at: [-3.5, -9.4], yaw: 105 },
        { kind: "porter", at: [-2.5, -9.8], yaw: -70 },
        { kind: "porter", at: [-5.5, -5.4], yaw: 62 },
        { kind: "woman", at: [-0.9, -13.6], yaw: 170 },
        { kind: "traveler", at: [-3.9, -17.2], yaw: -80 },
        { kind: "woman", at: [0.6, 21.6], yaw: -60 },
        { kind: "packer", at: [-0.4, 22.3], yaw: 120 },
      ] },
      { type: "walkers", path: [[-1.8, -15], [-1.2, -34], [-0.6, -58]], count: 9, lateral: [-1.4, 1.4], speed: [0.7, 1.1], mode: "loop", both: true, mix: { traveler: 3, woman: 3, porter: 2, merchant: 1 } },
    ] } satisfies SetSpecInput["crowd"] as unknown as LookSet["crowd"]
    // Wax and a black thorn on the tailboard, visible from the quay.
    parts.push({ type: "group", id: "blackthorn-seal", at: [0.69, 0.09, 0.25], yaw: 6, children: [
      { type: "box", at: [0, 0.91, 1.426], size: [1.54, 0.28, 0.06], material: "boards" },
      ...[-1, 1].flatMap(side => [
        { type: "box", at: [side * 0.61, 0.915, 1.465], size: [0.09, 0.27, 0.025], material: "iron" },
        ...[0.95, 1.14].map(y => ({ type: "sphere", at: [side * 0.61, y, 1.48], radius: 0.021, material: "bronze" })),
      ]),
      { type: "cylinder", at: [0, 1.05, 1.455], radius: 0.112, height: 0.034, pitch: 90, material: "goodsRed" },
      { type: "beam", from: [-0.044, 0.98, 1.49], to: [0.048, 1.123, 1.49], material: "void", radius: 0.011 },
      { type: "beam", from: [0, 1.046, 1.49], to: [-0.052, 1.093, 1.49], material: "void", radius: 0.016, radiusTo: 0.01 },
    ] })
  }
  if (staging !== "welcome-to-kordavos/the-fugitives") return
  shots.postern = { label: "The sealed postern", position: [-1.65, 1.58, 7.5], target: [3.51, 1.77, 5.45], fov: 47 }
  shots.escape = { label: "The Raskov barge", position: [-7.32, 1.64, -1.49], target: [-12.45, 1.38, 4.08], fov: 54 }
  const boat = parts.find(p => p.id === "river-barge")!
  boat.id = "raskov-barge"
  boat.lit = true
  delete set.life
  Object.assign(set, { ambience: ["river"] })
  Object.assign(set.materials!.lamp, { emissiveIntensity: 5 })
  Object.assign(set.materials!.cabin, { emissiveIntensity: 1.4 })
  Object.assign(set.materials!.window, { emissive: "#ffb460", emissiveIntensity: 0.36 })
  const sky = set.atmosphere!
  Object.assign(sky.sun as object, { direction: [-0.45, 0.46, -0.8], color: "#aacfff", intensity: 0.92 })
  Object.assign(sky, {
    grade: "neutral", environment: 0.19, exposure: 0.92,
    hemisphere: { sky: "#93b8e2", ground: "#4c5974", intensity: 0.94 },
    sky: { horizon: "#bb9383", mid: "#3a5477", zenith: "#121d37", gain: 0.38, clouds: 0.36, stars: 0.4 },
    fog: { color: "#425d78", density: 0.026, start: 5, ground: { density: 0.09, level: -0.9, height: 2, start: 4 } },
    glow: "#7497bf",
    fill: { color: "#ccddff", intensity: 7, distance: 14 },
    lights: [
      [2.52, 2.24, 3.9, 11], [3.1, 2.24, 7.19, 14], [-7.12, 2.44, 5.24, 20],
      [-6.3, 2.44, -6.8, 12], [-10.93, 1.14, 4.22, 7], [-6.71, 3, -1, 10],
    ].map(([x, y, z, intensity]) => ({ at: [x, y, z], intensity, distance: 7, color: "#ff9b48" })),
  })
}
