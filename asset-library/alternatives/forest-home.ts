import * as THREE from "three"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"
import type { Stage } from "@d20/stage"
import { served } from "@d20/stage/served"
import { createRand } from "@d20/stage/kit/rng"
import type { Vec3 } from "@d20/stage/kit/geometry"
import type { Look } from "../looks"
import { Surface, type Tint } from "./valkarr-forest-trail/mesh"

export const look: Look = {
  play: true,
  buildId: "astra-6.3",
  forestHome: {
    canvas: "/stage/textures/sail-canvas.jpg",
    woods: "/stage/textures/home-woods.webp",
    moss: "/stage/standing-stones/mossy_rock_baseColor.jpg",
    stone: "/stage/textures/stone-field.jpg",
    relief: "/stage/textures/stone-field-normal.jpg",
    oak: "/stage/textures/wood-hewn.jpg",
    grain: "/stage/textures/wood-hewn-normal.jpg",
    foliage: "/stage/valkarr-forest-trail/woodland.png",
  },
  params: {
    isobox: "-14,-14,14,22",
    isowhole: "1",
    isoclear: "0,14,7;0.5,22,8;2,30,8",
    isohaze: "0.85",
    isolight: "1.02,0.14",
    isosky: "bed5e9",
    isolamps: "1.05,2.35,-2.51,1.35,1.5,ffac53",
    paint: "0",
    bloom: "off",
    figenv: "0.44",
    figrim: "ffe6bd,0.31",
    isovignette: "0.22",
  },
  shots: { wide: { iso: "-31,21,26,40", isoat: "0,-3,1.8" }, play: { iso: "17,28,22,32", isoat: "0,-1,1.4" } },
  atmosphere: {
    sun: { direction: [0.31, 0.525, 0.88], color: "#ffdfb1", intensity: 4.15, shadow: { left: -18, right: 18, top: 18, bottom: -18, near: 10, far: 420 } },
    hemisphere: { sky: "#cfdef4", ground: "#605238", intensity: 0.72 },
    fog: { start: 13, density: 0.008, color: "#58736e" },
    grade: "neutral",
    wind: 0.33,
  },
  materials: {
    grass: { base: "#324329", tip: "#808f43", backlight: 0.34 },
    ground: { grass: "#354621", grassDark: "#23341e", moss: "#455730", dry: "#716039", dirt: "#493a29", litterAmount: 0.63, relief: 1.2 },
  },
  trees: {
    files: "/stage/trees",
    near: [0, 0],
    rings: [12, 27],
    thin: [48, 0.4],
    girth: [0.72, 0.91],
    taller: 1.05,
    tint: { "*": "#c7c999", bark: "#bcae97" },
    beyond: { count: 200, from: 40, to: 90, height: [14, 26], leaves: 0.25 },
    bark: { roots: true, moss: "#52552d" },
    hero: { "front-oak": "oak4" },
    kinds: { oak: 0.28, ash: 0.2, aspen: 0.15, pine: 0.32, dead: 0.05 },
  },
}

const { PI, sin, cos } = Math
const grey = (v: number): Tint => [v, v, v]

// Coordinates follow the authored cottage in world space. Keep the original
// solids for navigation, and batch the visible joinery by finish.
function build() {
  const rand = createRand(1697)
  const stone = new Surface(),
    oak = new Surface(),
    metal = new Surface(),
    glass = new Surface(),
    leaf = new Surface(),
    cloth = new Surface()
  const surfaces = { stone, oak, metal, glass, leaf, cloth }
  function box(s: Surface, at: Vec3, size: Vec3, color: Tint, r = 0.012, roll = 0, yaw = 0) {
    const g = r ? new RoundedBoxGeometry(...size, s === cloth ? 4 : 1, r) : new THREE.BoxGeometry(...size)
    const { uv, position: p, normal: n } = g.attributes
    const du = rand(),
      dv = rand()
    for (let i = 0; i < p.count; i++) {
      const side = Math.abs(n.getX(i)) > 0.7,
        top = Math.abs(n.getY(i)) > 0.7
      const u = side ? p.getZ(i) : p.getX(i),
        v = top ? p.getZ(i) : p.getY(i)
      const upright = s === oak && size[1] <= size[0]
      uv.setXY(i, du + (upright ? v : u) * 0.7, dv + (upright ? u : v) * 0.7)
      if (s === glass) uv.setXY(i, 0.5 + at[0] * 0.075 + u * 0.21, 0.5 + v * 0.27)
      if (s === cloth && r > 0.04) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i)
        const sag = 0.033 * Math.max(0, 1 - 12 * x * x)
        p.setXYZ(i, x + 0.009 * sin(29 * y + 13 * z), y - sag, z + 0.013 * cos(27 * x + 3 * y) + 0.008 * sin(57 * y + 17 * x))
      }
      if (s === stone && r > 0) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i)
        p.setXYZ(i, x + 0.012 * sin(7 * y + du * 15 + z), y + 0.012 * sin(9 * x + dv * 18 + z), z + 0.012 * cos(8 * y + 6 * x + du * 17))
      }
    }
    s.append(
      g
        .rotateZ(roll)
        .rotateY(yaw)
        .translate(...at),
      color
    )
  }
  const beam = (at: Vec3, size: Vec3, roll = 0, tint: Tint = [0.49, 0.32, 0.2]) => box(oak, at, size, tint, 0.013, roll)
  const iron = (at: Vec3, size: Vec3, roll = 0) => box(metal, at, size, grey(0.83), 0.005, roll)
  const pin = (x: number, y: number, z: number, r = 0.021) => metal.append(new THREE.IcosahedronGeometry(r, 1).translate(x, y, z))
  const ash = [0.31, 0.22, 0.145] as Tint
  // Deep mortar behind uneven courses, with full returns on all four walls.
  box(stone, [0, 1.58, -6], [7.48, 3.16, 6.08], grey(0.23), 0)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 13; j++) {
      for (const front of [true, false]) {
        const span = front ? 7.58 : 6.06
        let x = -span / 2
        while (x < span / 2 - 0.001) {
          const remain = span / 2 - x,
            w = remain < 0.83 ? remain : rand(0.34, 0.62)
          const mid = x + w / 2,
            y = 0.125 + j * 0.25,
            depth = rand(0.145, 0.23)
          const c = rand(0.5, 1.03) * (j === 0 ? 0.53 : 1)
          box(
            stone,
            front ? [mid, y, -6 + side * 3.055] : [side * 3.755, y, mid - 6],
            [w - 0.009, 0.244, depth],
            [c * (j < 3 ? 0.78 : 1), c * rand(0.88, 1.03), c * rand(0.68, 0.96)],
            rand(0.028, 0.055),
            rand(-0.027, 0.027),
            front ? 0 : PI / 2
          )
          x += w
        }
      }
    }
    for (const x of [-3.67, -1.51, 1.51, 3.67]) beam([x, 2.58, -6 + side * 3.15], [0.19, 1.23, 0.19], 0, ash)
    for (let j = -18; j <= 18; j++) {
      const h = 2.85 - Math.abs(j) * 0.143
      beam([j * 0.22, 3.18 + h / 2, -6 + side * 3.1], [0.219, h, 0.13], 0, grey(rand(0.45, 0.78)))
    }
    for (let j = 0; j < 11; j++) {
      const count = 15 - Math.ceil(j * 1.36)
      for (let i = -count; i <= count; i++) {
        const x = 0.25 * i + 0.105 * (j % 2),
          y = 3.34 + 0.24 * j
        box(oak, [x, y, -6 + side * (3.22 + rand(0, 0.025))], [0.245, 0.298, 0.062], grey(rand(0.3, 0.6)), 0.007, rand(-0.028, 0.028))
      }
    }
    const slope = Math.atan2(2.9, 4.5)
    for (const end of [-1, 1]) {
      const z = -6 + end * 3.51
      beam([0, 3.19, z], [9.07, 0.22, 0.21], 0, ash)
      beam([0, 4.53, z], [0.23, 2.73, 0.22])
      beam([side * 2.23, 4.64, z], [5.45, 0.25, 0.21], -side * slope)
      beam([side * 0.91, 3.97, z], [2.26, 0.16, 0.17], side * 0.73)
      for (const x of [0.17, 1.68, 3.85]) pin(side * x, 3.19, z + end * 0.11, 0.044)
    }
    beam([side * 2.25, 4.65, -6], [5.42, 0.15, 7.35], -side * slope, ash)
    // Split shakes overlap from the eaves to the ridge.
    for (let j = 0; j < 20; j++)
      for (let i = 0; i < 28; i++) {
        const t = (j + 0.5) / 20,
          c = rand(0.24, 0.52)
        box(
          oak,
          [side * 4.51 * (1 - t), 3.33 + t * 2.9 + rand(0, 0.023), -9.68 + i * 0.27 + (j % 2) * 0.105],
          [0.396, 0.051, 0.268],
          [c, c * 0.86, c * 0.62],
          0,
          -side * (slope - 0.088)
        )
      }
  }
  beam([0, 6.23, -6], [0.29, 0.24, 7.99])
  for (let i = 0; i < 15; i++) box(stone, [-2.7, 3.91 + i * 0.16, -7.4], [0.89, 0.16, 0.89], grey(rand(0.62, 0.98)), 0.03)
  box(stone, [-2.7, 6.28, -7.4], [1.05, 0.16, 1.05], grey(0.7), 0.03)
  // Worn thresholds and plank door with forged straps and a ring pull.
  for (let j = 0; j < 3; j++) {
    const width = 2.6 - j * 0.44
    for (let i = -1; i <= 1; i++)
      box(stone, [(i * width) / 3, 0.1 + j * 0.2, -2.45 - j * 0.225], [width / 3 - 0.014, 0.222, 0.88 - j * 0.19], grey(rand(0.72, 1.06)), 0.03)
  }
  for (let i = -3; i <= 3; i++) beam([i * 0.169, 1.67, -2.75], [0.166, 2.12, 0.103], 0, [rand(0.5, 0.72), 0.31, 0.145])
  for (const side of [-1, 1]) beam([side * 0.71, 1.61, -2.77], [0.22, 2.36, 0.32], 0, ash)
  beam([0, 2.87, -2.78], [1.91, 0.26, 0.34])
  for (const y of [0.93, 2.39]) {
    iron([-0.34, y, -2.675], [0.6, 0.079, 0.04])
    for (let i = 0; i < 4; i++) pin(-0.54 + i * 0.146, y, -2.65)
    iron([-0.07, y, -2.669], [0.13, 0.13, 0.034], PI / 4)
  }
  iron([0.39, 1.62, -2.665], [0.13, 0.19, 0.04], PI / 4)
  pin(0.39, 1.63, -2.607, 0.044)
  metal.append(new THREE.TorusGeometry(0.083, 0.015, 9, 30).translate(0.39, 1.56, -2.59))
  // Bent bracket and corner bars around the existing amber lamp.
  iron([1.05, 2.62, -2.78], [0.042, 0.045, 0.39])
  iron([1.05, 2.56, -2.83], [0.026, 0.14, 0.026])
  for (const x of [0.977, 1.123]) iron([x, 2.35, -2.807], [0.013, 0.29, 0.014])
  // Recessed leaded panes, moss-green shutters and stacked winter fuel.
  for (const side of [-1, 1]) {
    const x = side * 2.3
    box(glass, [x, 1.87, -2.79], [1, 1.13, 0.045], grey(1))
    for (const sign of [-1, 1]) {
      beam([x + sign * 0.52, 1.87, -2.73], [0.135, 1.28, 0.22])
      beam([x, 1.87 + sign * 0.603, -2.72], [1.26, 0.135, 0.29])
      for (let i = 0; i < 3; i++) beam([x + sign * (0.69 + 0.148 * i), 1.87, -2.765], [0.142, 1.1, 0.068], 0, [0.17, 0.29, 0.18])
      for (const y of [1.5, 2.25]) iron([x + sign * 0.815, y, -2.71], [0.414, 0.045, 0.033])
      beam([x + sign * 0.418, 1.08, -2.74], [0.13, 0.31, 0.21])
    }
    beam([x, 1.87, -2.716], [0.053, 1.1, 0.072])
    for (const y of [1.69, 2.05]) beam([x, y, -2.724], [0.97, 0.041, 0.065])
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 7 - j; i++) {
        const r = rand(0.072, 0.095),
          px = x + side * 0.347 + (i - 3 + j * 0.5) * 0.183,
          y = 0.098 + j * 0.156
        const z = rand(-2.68, -2.55)
        oak.append(new THREE.CylinderGeometry(r, r * 0.98, 0.49, 10).rotateX(PI / 2).translate(px, y, z), ash)
        oak.append(new THREE.CircleGeometry(r * 0.87, 10).translate(px, y, z + 0.246), [1.1, 0.76, 0.41])
      }
  }
  // The joint between the stone apron and the dirt of the forest trail.
  for (let row = 0; row < 66; row++) {
    const z = -1.82 + row * 0.39
    const centre = z < 7 ? (z + 2) * 0.022 : z < 14 ? 0.2 + (z - 7) * 0.057 : 0.6 - (z - 14) * 0.04
    let edge = centre - 0.72 + rand(-0.11, 0.11)
    const end = centre + 0.72 + rand(-0.11, 0.11)
    while (edge < end) {
      const gap = end - edge,
        w = gap < 0.67 ? gap : rand(0.33, 0.59)
      const tone = rand(0.63, 0.99)
      box(stone, [edge + w * 0.5, -0.038 + rand(0, 0.011), z], [w - 0.024, 0.106, 0.381], [tone, tone * 0.92, tone * 0.72], 0.032, 0, rand(-0.047, 0.047))
      edge += w
    }
  }
  // Canvas and oiled leather over the authored gear mark.
  box(cloth, [1.53, 0.417, -1.97], [0.59, 0.804, 0.49], [0.43, 0.39, 0.29], 0.11)
  box(cloth, [1.53, 0.445, -1.713], [0.56, 0.076, 0.114], [0.2, 0.113, 0.055], 0.032)
  box(cloth, [1.53, 0.604, -1.72], [0.57, 0.37, 0.09], [0.32, 0.27, 0.19], 0.041)
  cloth.append(new THREE.CylinderGeometry(0.141, 0.146, 0.83, 32).rotateZ(PI / 2).translate(1.53, 0.915, -1.97), [0.105, 0.32, 0.295])
  // A saddle-stitched seam across the flap, with the same dip as the canvas.
  for (let i = -11; i <= 11; i++) {
    const u = i * 0.021
    box(cloth, [1.53 + u, 0.43 + 0.39 * u * u, -1.649], [0.013, 0.004, 0.005], [0.81, 0.66, 0.4], 0, u * 0.78)
  }
  for (const x of [1.337, 1.723]) {
    cloth.append(new THREE.TorusGeometry(0.147, 0.017, 8, 32).rotateY(PI / 2).translate(x, 0.915, -1.97), ash)
    box(cloth, [x, 0.42, -1.66], [0.052, 0.69, 0.034], ash)
    for (const sign of [-1, 1]) {
      iron([x + sign * 0.038, 0.495, -1.63], [0.012, 0.089, 0.016])
      iron([x, 0.495 + sign * 0.038, -1.63], [0.08, 0.012, 0.016])
    }
    iron([x, 0.5, -1.62], [0.01, 0.062, 0.012])
  }
  for (const side of [-1, 1]) {
    for (let i = 1; i < 5; i++)
      cloth.append(new THREE.TorusGeometry(i * 0.029, 0.008, 6, 32).rotateY(PI / 2).translate(1.53 + side * 0.418, 0.915, -1.97), [0.22, 0.27, 0.15])
    box(cloth, [1.53 + side * 0.325, 0.328, -1.98], [0.143, 0.414, 0.34], [0.42, 0.29, 0.15], 0.064)
    for (let j = 0; j < 3; j++) pin(1.53 + side * 0.193, 0.3 + j * 0.047, -1.64, 0.008)
    for (let i = 0; i < 20; i++) {
      const x = side * (1.23 + i * 0.135)
      const z = rand(-2.36, -1.68)
      if (side > 0 && x < 2.02) continue
      for (let j = 0; j < 6; j++) leaf.spray(0, [x, 0, z], 0.5, rand(0.21, 0.52), j * 2.4, 0.25, 1)
    }
  }
  for (let i = 0; i < 1350; i++) {
    const z = rand(-1.86, 17),
      x = rand.pick([-1, 1]) * rand(0.68, 1.8) + 0.027 * z
    if (z < 0 && Math.abs(x) < 2.55) continue
    leaf.spray(i % 13 ? 0 : 3, [x, 0, z], rand(0.1, 0.28), rand(0.052, 0.2), rand(-PI, PI), 0.11, 1)
  }
  for (let i = 0; i < 800; i++) {
    const side = rand.pick([-1, 1]),
      z = rand(-3, 15),
      x = side * rand(1.04, 6.2) + 0.029 * z
    if (z < 0 && Math.abs(x) < 2.64) continue
    const h = rand(0.16, 0.57) * (0.75 + 0.24 * sin(1.84 * x + z))
    for (let j = 0; j < 6; j++) leaf.spray(i % 5 === 0 ? 3 : 0, [x, 0, z], h * 0.93, h * rand(0.38, 1), j * 2.4, h * 0.65, 1)
  }
  // A ragged skirt of wood sorrel and dwarf ferns follows both edges.
  const verge = rand.fork("verge")
  for (let i = 0; i < 3700; i++) {
    const z = verge(-1.78, 21),
      x = verge.pick([-1, 1]) * verge(0.59, 1.34) + Math.min(0.55, 0.035 * z)
    if (z < 0 && x > 1.05) continue
    const h = verge(0.06, 0.18)
    leaf.spray(0, [x, 0, z], h * 1.3, h, verge(0, PI * 2), h * 0.6, 1)
  }
  for (let i = 0; i < 1500; i++) {
    const x = verge(-15, 15),
      z = verge(-14, 21)
    if ((Math.abs(x) < 5 && z < 0) || Math.abs(x - 0.03 * z) < 1.2) continue
    const patch = sin(x * 0.93 + z * 0.37) * cos(z * 1.17 - x * 0.47)
    if (patch < 0.06) continue
    const h = verge(0.15, 0.67) * (0.5 + patch * 0.72)
    for (let k = 0; k < 4; k++) leaf.spray(0, [x, -0.025, z], h, h * verge(0.46, 0.88), k * 1.6 + z, h * 0.53, 0.58 + patch * 0.33)
  }
  // Low hazel in the sun breaks up the fern beds. Keep the sight line
  // to the bedroll and the entire approach from the forest clear.
  function hazel(x: number, z: number, r: number) {
    for (let i = 0; i < 64; i++) {
      const a = verge(0, PI * 2),
        d = Math.sqrt(verge()) * r
      const h = (r - 0.62 * d) * verge(0.85, 1.3)
      leaf.spray(2, [x + cos(a) * d, 0, z + sin(a) * d], r * 0.81, h, a, verge(0.08, 0.27), verge(0.52, 0.86))
    }
  }
  hazel(1.74, 0.93, 0.66)
  for (let i = 0; i < 104; i++) {
    const x = verge(-16, 16),
      z = verge(-15, 21)
    if (Math.abs(x) < 5.2 || Math.hypot(x + 7.5, z - 15) < 2.5) continue
    hazel(x, z, verge(0.48, 1.35))
  }
  return surfaces
}

export async function dress(stage: Stage, maps: NonNullable<Look["forestHome"]>) {
  const loader = new THREE.TextureLoader()
  const [rock, normal, wood, grain, atlas, moss, canvas, woods] = await Promise.all(
    [maps.stone, maps.relief, maps.oak, maps.grain, maps.foliage, maps.moss, maps.canvas, maps.woods].map((path) => loader.loadAsync(served(path)))
  )
  for (const map of [wood, rock, atlas, moss, canvas, woods]) map.colorSpace = THREE.SRGBColorSpace
  for (const map of [wood, rock, normal, grain, moss, canvas]) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.anisotropy = 4
  }
  const materials = {
    stone: new THREE.MeshStandardMaterial({ map: rock, normalMap: normal, roughness: 0.94 }),
    oak: new THREE.MeshStandardMaterial({ map: wood, normalMap: grain, roughness: 0.84 }),
    glass: new THREE.MeshStandardMaterial({ map: woods, color: 0x556663, roughness: 0.17, emissive: 0x100c05 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x372f24, metalness: 0.64, roughness: 0.56 }),
    cloth: new THREE.MeshStandardMaterial({ map: canvas, bumpMap: canvas, bumpScale: 0.002, color: 0xbcc1bd, roughness: 0.97 }),
    leaf: new THREE.MeshStandardMaterial({ map: atlas, color: 0xa0b37a, alphaTest: 0.46, side: THREE.DoubleSide }),
  }
  // Darken the fabric in the folds without changing the shared canvas map.
  materials.cloth.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      #include <map_fragment>
      vec2 yarn = vMapUv * 1250.;
      float grain = sin(yarn.x) * cos(yarn.y) * (1. - smoothstep(1.,4.,length(fwidth(yarn))));
      diffuseColor.rgb *= .88 + .12 * grain;
    `
    )
  }
  // The same lichen reaches the lower courses and worn paving. Vary
  // coverage per face with the stone UVs, keeping the scale in metres.
  materials.stone.onBeforeCompile = (shader) => {
    shader.uniforms.lichen = { value: moss }
    shader.vertexShader =
      "varying float courseHeight;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ncourseHeight = position.y;")
    shader.fragmentShader =
      "uniform sampler2D lichen; varying float courseHeight;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
       #include <map_fragment>
       vec3 patchColor=texture2D(lichen,vMapUv*1.17).rgb;
       float low=1.0-smoothstep(.12,2.5,courseHeight);
       float cover=smoothstep(.03,.19,patchColor.g-patchColor.b+.085*low);
       diffuseColor.rgb*=.84+.24*patchColor.g;
       diffuseColor.rgb=mix(diffuseColor.rgb,patchColor*vec3(.44,.61,.28),cover*.77);
    `
      )
  }
  const group = new THREE.Group()
  const hidden = stage.world.children.filter(
    (m) =>
      m.visible &&
      ["fieldstone", "logs", "door", "shingles", "void", "trim", "sack", "sackB", "wool", "leather", "bow", "leaves", "leavesDark", "path"].includes(
        m.name.slice(7)
      ) &&
      m.name.startsWith("static:")
  )
  const surfaces = build()
  for (const key of Object.keys(surfaces) as (keyof typeof surfaces)[]) {
    const geometry = surfaces[key].finish()
    const tint = geometry.getAttribute("tint")
    const colors = new THREE.BufferAttribute(new Float32Array(tint.count * 3), 3)
    for (let i = 0; i < tint.count; i++) colors.setXYZ(i, tint.getX(i), tint.getY(i), tint.getZ(i))
    geometry.setAttribute("color", colors)
    geometry.deleteAttribute("tint")
    materials[key].vertexColors = true
    const mesh = new THREE.Mesh(geometry, materials[key])
    mesh.castShadow = key !== "leaf"
    mesh.receiveShadow = true
    group.add(mesh)
  }
  for (const mesh of hidden) mesh.visible = false
  stage.world.add(group)
  return () => {
    group.removeFromParent()
    for (const mesh of hidden) mesh.visible = true
    for (const mesh of group.children) (mesh as THREE.Mesh).geometry.dispose()
    for (const m of Object.values(materials)) m.dispose()
    for (const t of [wood, rock, normal, grain, atlas, moss, canvas, woods]) t.dispose()
  }
}
