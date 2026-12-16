import { interiorLighting } from "@d20/stage/interior-lighting"
import type { ObjectSpec as Part } from "@d20/stage/spec/set"
import type { Stage } from "@d20/stage"
import { contactTexture } from "@d20/stage/figures/standees"
import * as THREE from "three"
import { LOOKS, type Look } from "../looks"
import type { LookSet } from "../play"

const original = LOOKS["realm-of-myr/silver-serpent-tavern"]
const varnish = { roughness: 0.63, clearcoat: 0.4, clearcoatRoughness: 0.27 }

export const look: Look = {
  ...original,
  buildId: "codex-6",
  silverSerpent: true,
  params: {
    ...original.params,
    isolight: "1.56",
    isofill: "0",
    figenv: "1.5",
    figrim: "bcdfff,0.38",
    bloom: "off",
    dof: "off",
  },
  atmosphere: {
    // The arch faces the water. Keep the sun low enough to rake the boards.
    sun: { direction: [-0.13, 0.4, -0.92], color: "#d1ecff", intensity: 0.96 },
    hemisphere: { sky: "#b6d6ff", ground: "#806653", intensity: 1.86 },
    fog: { color: "#70abd3", density: 0.009, start: 7 },
  },
  roomLights: [
    interiorLighting({
      fixtures: [
        { kind: "overhead", at: [-1, 3.75, 0.2], target: [-3.4, 0.76, 1.25], color: "#ffc47e", intensity: 41, distance: 8 },
        { kind: "overhead", at: [-0.5, 2.98, -6.6], target: [0.6, 0.76, -5.8], color: "#ffbf73", intensity: 19, distance: 6 },
        { kind: "wall", at: [-2.66, 2.73, -3.59], target: [-4.55, 1.72, -2.58], color: "#ffc477", intensity: 21, distance: 5 },
      ],
      lights: [
        { at: [-0.4, 3.9, -10.8], color: "#c0e6ff", intensity: 26, distance: 11, decay: 1.6 },
        { at: [3.05, 2.45, -3.24], color: "#ffcb8e", intensity: 14, distance: 7, decay: 1.6 },
        { at: [2.01, 2.61, 0.22], color: "#ffbc70", intensity: 3.2, distance: 6, decay: 1.55 },
        { at: [0.6, 0.97, -2.33], color: "#ffaf48", intensity: 0.93, distance: 1.4, decay: 2 },
      ],
      bounce: 1.06,
    }),
  ],
  surfaces: {
    oak: { ...varnish, map: "/stage/textures/wood-hewn.jpg", tint: "#dfaa78", size: [0.45, 0.81], relief: 0.021, wear: 2, nails: 1, roughness: 0.49 },
    oakDark: { ...varnish, map: "/stage/textures/wood-hewn.jpg", tint: "#b58c6b", size: [0.43, 0.86], wear: 1.6 },
    timber: { map: "/stage/textures/wood-hewn.jpg", tint: "#c3a17e", relief: 0.1, size: [0.48, 1.05], wear: 2.2 },
    ceiling: { map: "/stage/textures/wood-hewn.jpg", size: [0.5, 0.86], tint: "#74614d", wear: 2 },
    floor: { map: "/stage/textures/wood-hewn.jpg", size: [0.54, 0.86], tint: "#bfad9d", roughness: 0.62, relief: 0.012, grime: 1.3, variance: 0.41, nails: 1, wear: 2.4 },
    panel: { ...varnish, map: "/stage/textures/wood-hewn.jpg", tint: "#bc936e", size: [0.52, 0.89], wear: 2 },
    iron: { color: "#504c49", roughness: 0.42 },
    brass: { color: "#e4ac61", roughness: 0.32 },
    pewter: { color: "#b0a99e", roughness: 0.31 },
    amberSerpent: { glow: 0.28, tint: "#b48963", roughness: 0.93 },
    bottleGreen: { clearcoat: 0.75, clearcoatRoughness: 0.15 },
    bottleBrown: { clearcoat: 0.75, clearcoatRoughness: 0.15 },
    pottery: { color: "#705344", clearcoat: 0.38, clearcoatRoughness: 0.22 },
    silver: { color: "#a4adbd", roughness: 0.36, metalness: 0.78 },
    lamp: { emissive: "#ffad4c", emissiveIntensity: 2.5 },
    candleFlame: { emissive: "#ffae53", emissiveIntensity: 3.4 },
    smoke: { color: "#b1cbda", opacity: 0.05 },
  },
}

// Reuse the hall's own fittings and the forged candle wheels. Only change the cloned preview.
export function dressTavern(set: LookSet) {
  Object.assign(set.materials!, { candleHalo: { type: "fire", color: "#ff9a3c", intensity: 0.54, form: "halo" } })
  Object.assign(set.materials!, {
    agedSilver: { type: "metal", color: "#554e4b", roughness: 0.53, metalness: 0.7 },
    barrel: { type: "painted", map: "/stage/textures/wood-hewn.jpg", tint: "#ba926f", size: [0.48, 0.81], plank: [0.105, 1.4], relief: 0.075, variance: 0.55, wear: 2 },
  })
  const parts = set.objects as Part[]
  const fittings: Part[] = []
  for (const part of parts) {
    if (part.type === "chandelier" && part.at?.length === 3) {
      const [x, y, z] = part.at
      const rim = y - Number(part.drop)
      const r = Number(part.radius) + 0.053
      for (const h of [0.012, 0.073]) {
        fittings.push({ type: "torus", at: [x, rim + h, z], radius: r, tube: 0.011, pitch: 90, material: "brass" })
      }
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8
        fittings.push({ type: "sphere", at: [x + r * Math.cos(a), rim + 0.027, z + r * Math.sin(a)], radius: 0.017, material: "brass" })
      }
      Object.assign(part, { style: "forged", halo: true, materials: { timber: "oakDark", halo: "candleHalo" } })
    }
    if (part.type === "serpent") part.materials = { body: "agedSilver" }
    if (part.type === "sphere" && part.at?.[0] === -0.5 && part.at[2] === -6.6) {
      // The brass pendant hangs from the lower end of the chain at 2.3 m.
      Object.assign(part, { material: "lamp", radius: [0.135, 0.17, 0.135] })
      fittings.push(
        { type: "cylinder", at: [-0.5, 2.24, -6.6], radius: [0.13, 0.04], height: 0.08, material: "brass" },
        { type: "cylinder", at: [-0.5, 1.93, -6.6], radius: [0.06, 0.12], height: 0.08, material: "brass" },
        { type: "torus", at: [-0.5, 2.12, -6.6], radius: 0.14, tube: 0.012, pitch: 90, material: "brass" },
        { type: "flame", at: [-0.5, 2.09, -6.6], size: 0.08, glow: 0.9 },
      )
      for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const rim = [-0.5 + dx * 0.14, 2.12, -6.6 + dz * 0.14]
        for (const y of [2.005, 2.245]) {
          fittings.push({ type: "beam", from: rim, to: [-0.5 + dx * 0.115, y, -6.6 + dz * 0.115], radius: 0.01, material: "brass" })
        }
      }
    }
    if (part.type === "box" && part.at?.length === 3 && part.solid && part.material === "timber") {
      const [x, , z] = part.at
      for (const y of [0.14, 0.36, 3.17]) {
        fittings.push({ type: "box", at: [x, y, z], size: [0.326, 0.075, 0.326], material: "iron" })
        for (const dx of [-0.1, 0.1]) {
          fittings.push({ type: "sphere", at: [x + dx, y + 0.02, z + 0.163], radius: 0.017, material: "brass" })
        }
      }
    }
    if (part.type === "cylinder" && part.material === "lamp" && part.at?.length === 3) {
      const [x, y, z] = part.at
      part.material = "glass"
      fittings.push({ type: "flame", at: [x, y + 0.022, z], size: 0.099, glow: 0.32 })
      for (const h of [y + 0.015, y + 0.19]) {
        fittings.push({ type: "torus", at: [x, h, z], radius: 0.064, tube: 0.01, pitch: 90, material: "brass" })
      }
    }
  }
  // Replace the old solid cone of daylight with the arch's shadow and drifting mist.
  set.objects = parts.filter((part) => part.material !== "shaft")
  // Two runs of ship's lamps, one beside the chart and one above the bar rail.
  fittings.push(
    { type: "lanternString", from: [-2.75, 3.35, -4], to: [-0.5, 3.1, -6.6], count: 2, sag: 0.23, drop: 0.19, size: 0.16 },
    { type: "lanternString", from: [2.4, 3.65, -4], to: [6, 3.48, -6.6], count: 3, sag: 0.33, drop: 0.33, size: 0.15 },
  )
  // Wicks on the seven trestles and the counter, including their authored offsets.
  for (const [x, y, z] of wicks) fittings.push({ type: "flame", at: [x, y, z], size: 0.06, glow: 0.16 })
  fittings.push({ type: "box", at: [3.87, 1, -3.225], size: [0.019, 0.023, 7.45], material: "brass" })
  for (const [x, z] of cups) {
    const clay = x < 0.6
    fittings.push(
      { type: "torus", at: [x, clay ? 0.863 : 0.891, z], radius: 0.041, tube: 0.01, pitch: 90, material: "pewter" },
      { type: "cylinder", at: [x, clay ? 0.846 : 0.874, z], radius: 0.035, height: 0.01, material: "bottleBrown" },
    )
  }
  fittings.push({ type: "torus", at: [0.335, 0.776, -2.497], radius: 0.113, tube: 0.01, pitch: 90, material: "pewter" })
  set.objects.push(...fittings)
}

const cups = [[0.335, -1.643], [0.335, -3.091], [0.865, -1.872], [0.865, -3.083]]
const wicks = [
  [-3.3, 0.896, -9.536], [-3.3, 0.896, -5.947], [-3.3, 0.896, -2.118], [-3.3, 0.896, 1.283],
  [0.6, 0.896, -9.546], [0.6, 0.896, -5.794], [0.6, 0.896, -2.329], [4.3, 1.256, 0.05],
]

// Two draws for the contact shadows and small pools of reflected candlelight.
export function lightTavern(stage: Stage, set: LookSet) {
  const shade: THREE.Matrix4[] = []
  const pools: THREE.Matrix4[] = []
  const patch = (x: number, y: number, z: number, w: number, d: number) =>
    new THREE.Matrix4().makeScale(w, 1, d).setPosition(x, y, z)
  for (const part of set.objects as Part[]) {
    if (!part.at || (part.at.length === 3 && part.at[1] !== 0)) continue
    const x = part.at[0], z = part.at.at(-1)!
    if (part.type === "table") {
      shade.push(patch(x, 0.006, z, 1.65, Number(part.length) * 1.55))
      for (const end of [-1, 1]) shade.push(patch(x, 0.007, z + end * (Number(part.length) / 2 - 0.3), 1.25, 0.42))
    }
    if (part.type === "box" && part.solid && part.material === "timber") shade.push(patch(x, 0.006, z, 1.36, 1.36))
    if (["stool", "chair", "barrel"].includes(part.type)) shade.push(patch(x, 0.006, z, 1.14, 1.14))
  }
  for (const [x, y, z] of wicks) {
    const top = y > 1 ? 1.083 : 0.763
    shade.push(patch(x, top, z, 0.22, 0.22))
    pools.push(patch(x, top, z, 0.59, 0.86))
  }
  for (const [x, z] of [...cups, [0.335, -2.497]]) {
    const dx = x - 0.6, dz = z + 2.329
    const angle = Math.atan2(dx, dz)
    shade.push(patch(x, 0.764, z, 0.27, 0.27))
    shade.push(new THREE.Matrix4().makeRotationY(angle).scale(new THREE.Vector3(0.19, 1, 0.49))
      .setPosition(x + dx * 0.18, 0.763, z + dz * 0.18))
  }
  // The casks at the near edge of the hall face away from both chandeliers.
  // Lift their indirect light with the cask's own albedo, preserving the hoops.
  const casks = new Set<THREE.MeshStandardMaterial>()
  stage.world.getObjectByName("hero-props")?.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && o.material.map) casks.add(o.material)
  })
  for (const m of casks) {
    m.emissiveMap = m.map
    m.emissive.setRGB(0.38, 0.32, 0.29)
    m.needsUpdate = true
  }
  const scales = silverScales(stage, set)
  const restore = scuffWood(stage)
  const plane = new THREE.PlaneGeometry().rotateX(-Math.PI / 2)
  const lay = (items: THREE.Matrix4[], color: number, opacity: number, blending: THREE.Blending) => {
    const material = new THREE.MeshBasicMaterial({ color, alphaMap: contactTexture(), opacity, blending, transparent: true, depthWrite: false })
    const mesh = new THREE.InstancedMesh(plane, material, items.length)
    items.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.raycast = () => {}
    stage.world.add(mesh)
    return mesh
  }
  const dark = lay(shade, 0x110907, 1, THREE.NormalBlending)
  const warm = lay(pools, 0xff9329, 0.22, THREE.AdditiveBlending)
  return () => {
    for (const mesh of [dark, warm]) {
      mesh.removeFromParent()
      mesh.material.dispose()
      mesh.dispose()
    }
    scales?.()
    restore()
    plane.dispose()
  }
}

// Thin, ridged plates follow the tangent of the nautical builder's curved spine.
function silverScales(stage: Stage, set: LookSet) {
  const sign = (set.objects as Part[]).find((p) => p.id === "silver-serpent")
  if (sign?.at?.length !== 3) return
  const [x, y, z] = sign.at
  const length = Number(sign.length)
  const crest = (t: number) => Math.sin(t * Number(sign.humps) * Math.PI) * length * 0.09 * (0.4 + 0.6 * t)
  const plate = new THREE.BufferGeometry()
  plate.setAttribute("position", new THREE.Float32BufferAttribute([
    -0.65, 0, 0, -0.25, 0.5, 0, 0.47, 0.42, 0, 0.64, 0, 0, 0.47, -0.42, 0, -0.25, -0.5, 0, -0.17, 0, 0.15,
  ], 3))
  plate.setIndex([0,6,1, 1,6,2, 2,6,3, 3,6,4, 4,6,5, 5,6,0])
  plate.computeVertexNormals()
  const material = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.83, side: THREE.DoubleSide })
  const scales = new THREE.InstancedMesh(plate, material, 5 * 52)
  const node = new THREE.Object3D()
  let n = 0
  for (let row = -2; row <= 2; row++) {
    const a = row * 0.45
    for (let i = 0; i < 52; i++) {
      const t = (i + 5 + 0.5 * (row & 1)) / 57
      const r = Number(sign.girth) * (0.18 + 0.82 * Math.sin(Math.min(1, t * 1.15) * Math.PI / 2)) * (1 - 2 * Math.max(0, t - 0.9))
      const pitch = Math.atan((crest(t + 0.001) - crest(t - 0.001)) / (0.002 * length))
      const h = r * Math.sin(a)
      node.position.set(x - Math.sin(t * Math.PI * 1.4) * 0.06 - r * Math.cos(a), y + crest(t) + h * Math.cos(pitch), z + length * (t - 0.5) - h * Math.sin(pitch))
      node.rotation.set(-a, -Math.PI / 2, pitch, "YZX")
      node.scale.set(0.077 / Math.cos(pitch), r * 0.51, r * 0.91)
      node.updateMatrix()
      scales.setMatrixAt(n, node.matrix)
      scales.setColorAt(n++, new THREE.Color(0xc7d5e6).multiplyScalar(0.52 + 0.24 * Math.cos(i * 7 + row * 5)))
    }
  }
  scales.raycast = () => {}
  stage.world.add(scales)
  return () => {
    scales.removeFromParent()
    scales.dispose()
    plate.dispose()
    material.dispose()
  }
}

// Break up the varnish with patches of exposed fibres and scratches across the grain.
function scuffWood(stage: Stage) {
  const originals = new Map<THREE.Material, [THREE.Material["onBeforeCompile"], THREE.Material["customProgramCacheKey"]]>()
  stage.world.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh) || !mesh.material.userData?.wood || !mesh.material.defines || !("WMAP" in mesh.material.defines)) return
    const mat: THREE.Material = mesh.material
    if (originals.has(mat)) return
    const compile = mat.onBeforeCompile
    const key = mat.customProgramCacheKey()
    originals.set(mat, [compile, mat.customProgramCacheKey])
    mat.customProgramCacheKey = () => key + "-tavern-wear"
    mat.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer)
      shader.fragmentShader = shader.fragmentShader.replace("diffuseColor.rgb *= wCol;", `
        vec2 board = wP + vec2(wId * 1.3, 0.);
        float rub = sNoiseDual(board * vec2(.6,1.1)).r;
        float tooth = sNoiseDual(board * vec2(3.3,14.7)).r;
        float scratch = smoothstep(.56,.78,tooth + .46 * (rub-.5)) * wSharp;
        vec3 bare = vec3(.32,.265,.2);
        wCol *= .57 + .76 * smoothstep(.24,.74,rub);
        wCol = mix(wCol, bare, scratch * (.33 + .38 * wWearAmt) * wGroove);
        diffuseColor.rgb *= wCol;
      `).replace("#include <metalnessmap_fragment>", `
        #include <metalnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (tooth-.5)*.46 - .13*rub, .32, .94);
      `)
    }
    mat.needsUpdate = true
  })
  return () => {
    for (const [mat, [compile, key]] of originals) {
      mat.onBeforeCompile = compile
      mat.customProgramCacheKey = key
      mat.needsUpdate = true
    }
  }
}
