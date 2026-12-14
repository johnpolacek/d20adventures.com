import * as THREE from "three"
import type { Stage } from "@d20/stage"
import { createRand } from "@d20/stage/kit/rng"
import { served } from "@d20/stage/served"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import { Surface } from "./valkarr-forest-trail/mesh"

export const look: Look = {
  play: true,
  buildId: "astra-6.3",
  standingStones: {
    foliage: "/stage/valkarr-forest-trail/woodland.png",
    granite: "/stage/standing-stones/mossy_rock_baseColor.jpg",
    grain: "/stage/standing-stones/mossy_rock_displacement.jpg",
  },
  params: {
    isobox: "-12,-12,12,21",
    isowhole: "1",
    isohaze: "1",
    isofill: "0.57",
    isovignette: "0.3",
    paint: "0",
    bloom: "off",
    figenv: "0.29",
    figrim: "a4ceff,0.48",
  },
  shots: {
    wide: { iso: "22,21,30,42", isoat: "-1,1.8,2" },
    play: { iso: "8,33,32,27", isoat: "0,2" },
  },
  atmosphere: {
    fog: { density: 0.028, color: "#1e344c" },
    sun: { direction: [0.85, 0.8, -0.08], color: "#accfff", intensity: 2.65 },
    hemisphere: { sky: "#7798bf", ground: "#273039", intensity: 1.06 },
    sky: { horizon: "#253956", mid: "#142543", zenith: "#040917", gain: 0.48 },
  },
  materials: {
    stone: { a: "#434547", b: "#878778", mossAmount: 0.56, lichen: "#b2b79a", lichenAmount: 1, relief: 0.31, scale: 1.65 },
    stoneBank: { a: "#343d43", b: "#838373", mossAmount: 0.65, lichenAmount: 1, relief: 0.35, scale: 1.45 },
    grass: { base: "#415438", tip: "#729055", backlight: 0.52 },
    grassTall: { base: "#394d30", tip: "#668b49", backlight: 0.58 },
    ground: { grass: "#384b30", grassDark: "#1a281e", moss: "#415634", litterAmount: 0.52, relief: 1.1 },
    mist: { color: "#648cb4", opacity: 0.32 },
    water: { color: "#071525", ripple: 0.88, reflect: 4.4 },
  },
  trees: {
    files: "/stage/trees",
    near: [0, 3],
    rings: [13, 30],
    thin: [48, 0.34],
    taller: 1.25,
    kinds: { oak: 0.38, pine: 0.3, ash: 0.22, dead: 0.1 },
    hero: { "river-oak": "oak" },
    tint: { "*": "#687569", bark: "#858079" },
  },
}

type Upright = { at: number[]; yaw: number; width: number; depth: number; height: number; lean: number; materials?: { stone: string } }
const { abs, sin, cos, pow, PI, hypot, exp } = Math

// Relief on both faces. Sweep the boughs out from the trunk with a rounded
// end at each fork, so there is no abrupt step where a branch stops.
function carving(x: number, y: number, index: number) {
  const phase = index * 1.7
  const trunk = x + 0.056 * sin(y * 8 + phase)
  const ridge = (distance: number, width: number) => exp(-((distance / width) ** 2))
  const tip = [0.68, 0.85, 0.64, 0.76, 0.72][index]
  let relief = ridge(hypot(trunk, 2.6 * Math.max(0, y - tip)), 0.078 + 0.17 * exp(-10 * y))
  const levels = [3, 4, 2, 3, 2][index]
  for (const side of [-1, 1]) {
    for (let i = 0; i < levels; i++) {
      const start = 0.22 + (i * (tip - 0.29)) / (levels - 1) + side * 0.03 * sin(i + phase)
      const t = (y - start) / 0.22
      const f = Math.max(0, Math.min(1, t))
      const reach = 0.55 + 0.092 * sin(phase + side * i) - i * 0.048
      const bough = reach * (0.5 - 0.5 * cos(PI * f)) + 0.095 * sin(2 * PI * f + phase) * sin(PI * f)
      const d = hypot(trunk - side * bough, (t - f) * 0.62)
      relief = Math.max(relief, ridge(d, 0.095 - 0.049 * f))
      // Lobed leaves radiate from each twig in the plane of the carving.
      if (t > 0.68 && t < 1.48) {
        const dx = trunk * side - reach,
          dy = (t - 1) * 0.62
        for (const angle of [-1.6, -0.72, 0.18, 1.08, 1.98]) {
          const along = dx * sin(angle) + dy * cos(angle)
          const across = dx * cos(angle) - dy * sin(angle)
          relief = Math.max(relief, 0.78 * exp(-(((along - 0.106) / 0.082) ** 2 + (across / 0.037) ** 2)))
        }
      }
    }
  }
  // Only the oldest stone bears the full moon. The riverside stone has a crescent.
  if (index === 0 || index === 3) {
    const moon = hypot(x, (y - 0.776) * 2.6)
    const fade = index === 0 ? 1 : Math.min(1, Math.max(0, 0.43 - 3 * x))
    relief = Math.max(relief, fade * ridge(moon - 0.187, 0.052))
  }
  return relief * Math.min(1, y * 8)
}

function hew(p: Upright, index: number) {
  const surface = new Surface()
  const phase = 1.7 * index
  const sides = index < 3 ? 208 : 160,
    rows = index < 3 ? 216 : 156
  const [cx, cz] = p.at
  const lean = p.height * sin(phase) * p.lean * 0.012
  const yaw = (p.yaw * PI) / 180
  const edge = (a: number) => a * (1.3 - 0.3 * a * a)
  for (let j = 0; j <= rows; j++) {
    const t = j / rows
    for (let i = 0; i < sides; i++) {
      // Put more samples across the carved faces than the narrow edges.
      const angle = (2 * PI * i) / sides
      const a = angle - 0.16 * sin(2 * angle)
      const u = edge(sin(a)),
        v = Math.sign(cos(a)) * pow(abs(cos(a)), 0.45)
      const grain = sin(23 * u + 11 * v + 41 * t + phase) * 0.009 + sin(61 * t - 9 * u + phase) * 0.012
      const wear = 0.043 * sin(5 * a + phase + 4 * t) + 0.024 * cos(9 * a - 8 * t) + grain
      const crown = pow(t, 7) * (0.26 + 0.16 * cos(phase))
      const width = 1 - 0.14 * t - crown + wear
      const x = p.width * 0.5 * u * width + t * lean
      const y =
        t * (p.height + 0.13) -
        0.13 -
        pow(t, 6) * ((0.19 + 0.27 * cos(phase) ** 2) * abs(u) + 0.34 * u * sin(phase) + 0.09 * sin(4 * a + phase) + 0.12 * abs(v))
      const relief = carving(u, t, index) * 0.096 * Math.max(0, 1 - abs(u) ** 6)
      const z = v * (p.depth * 0.5 * (width + 0.08 * sin(8 * t + phase)) + relief)
      const k = surface.point(cx + x * cos(yaw) + z * sin(yaw), y, cz + z * cos(yaw) - x * sin(yaw), u, t)
      const next = i === sides - 1 ? k + 1 - sides : k + 1
      if (j) surface.quad(k - sides, next - sides, k, next)
      if (j === rows) surface.triangle(k, next, (rows + 1) * sides)
    }
  }
  surface.point(cx + lean * cos(yaw), p.height, cz - lean * sin(yaw), 0, 0)
  return surface.finish()
}

// Keep the large fractures of the stage rock under a second, fine layer of
// mineral flecks and pale lichen. Only the two local upright materials use it.
function weather(material: THREE.Material, granite: THREE.Texture, grain: THREE.Texture) {
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey
  material.customProgramCacheKey = () => key.call(material) + "|oath-stones"
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    shader.uniforms.tGranite = { value: granite }
    shader.uniforms.tGrain = { value: grain }
    // Use the stage rock's world projection so the lichen wraps over the shoulders.
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `
      #include <common>
      uniform sampler2D tGranite, tGrain;
      vec3 rockSample(sampler2D tile, vec3 p, vec3 w) {
        return texture2D(tile,p.yz).rgb*w.x + texture2D(tile,p.xz).rgb*w.y + texture2D(tile,p.xy).rgb*w.z;
      }
    `
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `
      #include <roughnessmap_fragment>
      vec3 tilePos = rP * .49 + rLo.rgb * .04;
      vec3 granite = rockSample(tGranite, tilePos, rWt);
      vec3 silver = mix(granite,vec3(dot(granite,vec3(.21,.72,.07))),.46);
      float relief = rockSample(tGrain, tilePos, rWt).r;
      diffuseColor.rgb = mix(diffuseColor.rgb, silver * (1.18 - .66*rCrack), .78 * (1.-rMoss) * smoothstep(.0,.72,rP.y));
      rH = .54*rH + .068*relief;
    `
      )
  }
  material.needsUpdate = true
  return () => {
    material.onBeforeCompile = compile
    material.customProgramCacheKey = key
    material.needsUpdate = true
  }
}

export async function dress(stage: Stage, set: LookSet, maps: NonNullable<Look["standingStones"]>) {
  const loader = new THREE.TextureLoader()
  const [atlas, granite, grain] = await Promise.all([maps.foliage, maps.granite, maps.grain].map((path) => loader.loadAsync(served(path))))
  granite.colorSpace = THREE.SRGBColorSpace
  for (const map of [granite, grain]) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.anisotropy = 4
  }
  atlas.colorSpace = THREE.SRGBColorSpace
  const group = new THREE.Group()
  const plants = new Surface(),
    roots = new Surface()
  const rand = createRand(2718)
  const hidden = new Set<THREE.Mesh>()
  const restore: (() => void)[] = []
  const stones = set.objects.filter((p) => p.type === "standingStone") as unknown as Upright[]
  for (const [i, p] of stones.entries()) {
    const name = "static:" + (p.materials?.stone ?? "stone")
    const originals = stage.world.children.filter((m) => m.name === name) as THREE.Mesh[]
    const original = originals[0]
    if (!original) throw new Error("Missing standing stone surface " + name)
    if (!hidden.has(original)) {
      hidden.add(original)
      const visible = originals.map(m => m.visible)
      for (const m of originals) m.visible = false
      restore.push(
        () => {
          originals.forEach((m, i) => { m.visible = visible[i] })
        },
        weather(original.material as THREE.Material, granite, grain)
      )
    }
    const stone = new THREE.Mesh(hew(p, i), original.material)
    stone.castShadow = stone.receiveShadow = true
    group.add(stone)
    const [x, z] = p.at
    for (let k = 0; k < 13; k++) {
      const a = rand(0, 2 * PI),
        dx = cos(a),
        dz = sin(a),
        r = rand(0.8, 1.75)
      roots.limb(
        [
          [x, 0.55, z, 0.14],
          [x + dx * 0.53, 0.14, z + dz * 0.53, 0.105],
          [x + dx * r * 0.78, 0.045, z + dz * r * 0.78 + 0.12, 0.056],
          [x + dx * r, -0.05, z + dz * r, 0.009],
        ],
        7,
        12
      )
    }
  }
  function fern(x: number, z: number, size: number) {
    for (let j = 0; j < 8; j++) plants.spray(0, [x, -0.02, z], size * rand(0.5, 1), size * rand(0.4, 1), j * 2.4, rand(0.2, 0.85) * size, 1)
  }
  for (const p of stones)
    for (let k = 0; k < 20; k++) {
      const a = rand(0, 2 * PI),
        r = rand(0.5, 1.25)
      fern(p.at[0] + cos(a) * r, p.at[1] + sin(a) * r, rand(0.22, 0.68))
    }
  for (let i = 0; i < 140; i++) {
    const z = rand(-8, 25)
    fern(rand(3.86, 4.45) + 0.04 * abs(z), z, rand(0.24, 0.8))
    fern(rand(-5, -1.35), z + 10, rand(0.32, 0.96))
  }
  // Small fronds fill the gaps between large clumps, leaving the flags clear.
  const mat = rand.fork("foot")
  for (let i = 0; i < 1300; i++) {
    const z = mat(-7, 16),
      x = mat(-8, 4.4)
    if (abs(x - Math.min(0.5, 0.34 * z - 0.8)) < 1.15 || hypot(x + 1.3, z - 0.4) < 2.45) continue
    const size = mat(0.09, 0.28)
    for (let a = 0; a < 3; a++) plants.spray(0, [x, -0.01, z], size, size * mat(0.4, 0.86), 2.1 * a + x, size * 0.55, 1)
  }
  // Low scree follows the surveyed bank, breaking up the waterline. The
  // oath-watcher’s mound at the western foot stays sealed under its cap.
  const rubble = new Surface()
  function slab(x: number, y: number, z: number, r: number) {
    const g = new THREE.IcosahedronGeometry(r, 1)
    g.scale(1, rand(0.28, 0.52), rand(0.59, 0.9))
    g.rotateY(rand(0, PI))
    g.rotateX(rand(-0.18, 0.18))
    rubble.append(g.translate(x, y, z))
  }
  const river = set.objects.find((p) => p.id === "river") as (LookSet["objects"][number] & { points: number[][] }) | undefined
  const bank = river?.points ?? []
  for (let j = 1; j < bank.length && bank[j - 1][1] > -20; j++) {
    const [x, z] = bank[j - 1],
      [ex, ez] = bank[j]
    for (let i = 0; i < (z - ez) * 8; i++) {
      const t = rand()
      slab(x + (ex - x) * t + rand(-0.36, 0.2), 0, z + (ez - z) * t, rand(0.045, 0.22))
    }
  }
  for (let i = 0; i < 23; i++) {
    const t = i / 23,
      a = i * 2.4,
      r = 0.48 * (1 - t)
    slab(-5.95 + cos(a) * r, t * 0.38, 3.45 + sin(a) * r, rand(0.15, 0.29))
  }
  slab(-5.95, 0.48, 3.45, 0.26)
  group.add(new THREE.Mesh(rubble.finish(), (group.children[0] as THREE.Mesh).material))
  const leaf = new THREE.MeshStandardMaterial({ map: atlas, side: THREE.DoubleSide, alphaTest: 0.44, color: 0xb6c99c })
  const bark = new THREE.MeshStandardMaterial({ color: 0x3d3125, roughness: 1 })
  group.add(new THREE.Mesh(plants.finish(), leaf), new THREE.Mesh(roots.finish(), bark))
  stage.world.add(group)
  return () => {
    group.removeFromParent()
    for (const mesh of group.children) (mesh as THREE.Mesh).geometry.dispose()
    for (const undo of restore) undo()
    granite.dispose()
    grain.dispose()
    atlas.dispose()
    leaf.dispose()
    bark.dispose()
  }
}
