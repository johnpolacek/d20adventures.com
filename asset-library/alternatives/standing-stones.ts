import * as THREE from "three"
import type { Stage } from "@d20/stage"
import { createRand } from "@d20/stage/kit/rng"
import { served } from "@d20/stage/served"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import { Surface } from "./valkarr-forest-trail/mesh"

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

// The xz extrude rotates its outline about X, so a positive second coordinate
// points toward negative world Z. Walk the return side of the river downstream.
function riverBanks(outline: number[][], plants: Surface, rubble: Surface) {
  const rand = createRand(8519)
  const slope = new Surface()
  const trees = new Surface()
  const tip = Math.min(...outline.map(([, z]) => z))
  const turn = outline.findIndex(([, z]) => z === tip)
  // Continue the opposite shore around the bend, beyond the playable path.
  build(outline.slice(turn + 1).reverse(), 1, -outline.at(-1)![1])
  build(outline.slice(0, turn + 1), -1, 36)

  // Keep the opening under the moon clear. Only low, broken spits reach
  // into the current here, with reeds between the rocks.
  const [left, upstream] = outline[0]
  const right = outline.at(-1)![0]
  for (let x = left; x < right + 2; x += rand(0.85, 1.7)) {
    const z = -upstream + 0.95 * sin(0.68 * x) + 0.7
    const h = 0.3 + 0.46 * cos(x * 0.41) ** 2
    const ledge = new THREE.IcosahedronGeometry(1, 1)
    ledge.scale(rand(1.2, 2.3), h, rand(1.4, 2.5)).rotateZ(rand(-0.15, 0.15))
    rubble.append(ledge.translate(x, -0.2, z))
    for (let j = 0; j < 7; j++) {
      const size = h * rand(0.65, 1.55)
      plants.spray(3, [x + rand(-1, 1), 0, z - 0.6], size * 1.6, size, rand(-1.4, 1.4), 0.4, 1)
    }
  }
  // Break up the valley floor where it meets the painted ridge at eye level.
  // Only the sapling crowns show through the gaps between the tall trunks.
  for (let x = 2; x < 65; x += rand(4, 7)) {
    const z = rand(-78, -52)
    const height = rand(3.1, 5.8)
    const width = rand(7, 11)
    grove(height, rand() < 0.5, (t) => [x + width * (t - 0.5), 0, z + sin(t * PI)])
  }
  const mist = new Surface()
  for (const [x, z, width, height] of [[12, 3, 28, 3.8], [19, 6, 19, 2.4], [9, -2, 30, 5]]) {
    mist.append(new THREE.PlaneGeometry(width, height).translate(x, 0.55, z - upstream))
  }
  return { slope: slope.finish(), trees: trees.finish(), mist: mist.finish() }

  function grove(height: number, flip: boolean, base: (t: number) => [number, number, number]) {
    for (let j = 0; j <= 8; j++) {
      const t = j / 8
      const [x, y, z] = base(t)
      const u = flip ? 1 - t : t
      const i = trees.point(x, y - 1.4, z, u, 0)
      trees.point(x, y + height, z, u, 1)
      if (j) trees.quad(i - 2, i, i - 1, i + 1)
    }
  }

  function build(edge: number[][], side: number, start: number) {
    const end = Math.min(140, -edge.at(-1)![1])
    function shore(z: number) {
      const j = edge.findIndex(([, v]) => -v >= z)
      if (j === 0) return edge[0][0]
      const [x, v] = edge[j - 1]
      const [next, w] = edge[j]
      return x + (next - x) * ((z + v) / (v - w))
    }
    // Narrow ledges alternate with gravel shelves. Let the soil intersect the
    // water, then rise behind the existing tree bases to hide the level horizon.
    function ground(d: number, z: number): [number, number, number] {
      const x = shore(z) + side * (d - 0.48 - 0.32 * sin(z * 0.71) - 0.21 * cos(1.41 * z))
      const shelf = 0.78 + 0.32 * sin(z * 0.39) + 0.19 * cos(z * 0.94)
      const ridge = 2.6 + 1.2 * sin(z * 0.22 + d * 0.28) + 0.7 * cos(z * 0.43)
      const y = -0.1 + shelf * (1 - exp(-d * 0.84)) + ridge * (1 - exp(-d * d * 0.012))
      const fade = Math.min(1, (z - start) / 6, (end - z) / 8)
      return [x, fade * (y + 0.09 * sin(3 * z + d) + 0.07 * cos(4 * d - z)) - (1 - fade) * 0.1, z]
    }
    const depths = [0, 0.32, 0.7, 1.2, 1.9, 2.8, 4, 5.5, 7, 9, 12, 16, 22, 29]
    const n = depths.length
    for (let z = start; z <= end; z += 0.25) {
      for (const d of depths) {
        const [x, y] = ground(d, z)
        const i = slope.point(x, y, z, x * 0.32, z * 0.32)
        if (z > start && d) {
          if (side > 0) slope.quad(i - n - 1, i - 1, i - n, i)
          else slope.quad(i - n - 1, i - n, i - 1, i)
        }
      }
    }

    // Split outcrops, each with smaller pieces tumbling into the shallows.
    for (let z = start + 3; z < end - 3; z += rand(2.5, 8)) {
      const size = rand(0.55, 2.1)
      const tilt = rand(-0.38, 0.38)
      for (let i = 0; i < 14; i++) {
        const r = size * (i ? rand(0.1, 0.62) : 1)
        const [x, y, pz] = ground(i ? rand(0, 1.6) : 1.1, z + rand(-2.8, 2.8))
        const rock = new THREE.IcosahedronGeometry(r, r < 0.48 || z > 60 ? 0 : 1)
        rock.rotateY(rand(0, PI)).scale(0.85, rand(0.4, 0.84), rand(0.82, 1.6))
        rock.rotateX(tilt).rotateZ(rand(-0.22, 0.22))
        rubble.append(rock.translate(x - side * 0.45, y - r * 0.16, pz))
      }
    }
    for (let i = 0; i < (end - start) * 10; i++) {
      const z = rand(start, end)
      const d = rand() ** 2 * 11 + 0.38
      const [x, y] = ground(d, z)
      const h = rand(0.32, 1) * Math.min(1.95, 0.42 + 0.49 * d) * (1 + 0.36 * sin(z * 1.22))
      const kind = d > 2 ? 2 : rand.pick([0, 3])
      const yaw = rand(0, 2 * PI)
      for (let j = 0; j < 5; j++) {
        plants.spray(kind, [x, y - 0.14, z], h * 1.45, h * rand(0.75, 1.35), j * 2.4 + yaw, h * rand(0.16, 0.58), 1)
      }
    }
    // Stagger the woodland behind the 3D trunks, bending each grove around the slope.
    for (const layer of [8, 16]) {
      for (let z = start + 8; z < end - 8; z += rand(6, 11)) {
        const width = rand(11, 16)
        const height = rand(7, 15) * Math.min(1, 53 / Math.max(1, z))
        const flip = rand() < 0.5
        const depth = layer + rand(-2, 2)
        grove(height, flip, (t) => ground(depth + 4 * (t - 0.5) ** 2, z + width * (t - 0.5)))
      }
    }
  }
}

export async function dress(stage: Stage, set: LookSet, maps: NonNullable<Look["standingStones"]>) {
  const loader = new THREE.TextureLoader()
  const load = (path: string) => loader.loadAsync(served(path))
  const [atlas, granite, grain, distance] = await Promise.all([
    load(maps.foliage),
    load(maps.granite),
    load(maps.grain),
    maps.distance ? load(maps.distance) : undefined,
  ])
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
  if (distance) {
    distance.colorSpace = THREE.SRGBColorSpace
    const { slope, trees, mist } = riverBanks(bank, plants, rubble)
    const haze = stage.world.getObjectByName("static:mist")
    if (haze instanceof THREE.Mesh) group.add(new THREE.Mesh(mist, haze.material))
    else mist.dispose()
    const soil = new THREE.MeshStandardMaterial({ map: granite, color: 0x526047, roughness: 1 })
    const wood = new THREE.MeshStandardMaterial({ map: distance, color: 0x73847b, side: THREE.DoubleSide, alphaTest: 0.4 })
    const hillside = new THREE.Mesh(slope, soil)
    hillside.receiveShadow = true
    group.add(hillside, new THREE.Mesh(trees, wood))
    restore.push(() => {
      soil.dispose()
      wood.dispose()
    })
  }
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
    distance?.dispose()
    atlas.dispose()
    leaf.dispose()
    bark.dispose()
  }
}
