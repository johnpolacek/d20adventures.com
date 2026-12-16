import { createRand } from "@d20/stage/kit/rng"
import { served } from "@d20/stage/served"
import type { ObjectSpec as Part } from "@d20/stage/spec/set"
import type { Stage } from "@d20/stage"
import { contactTexture } from "@d20/stage/figures/standees"
import * as THREE from "three"
import type { LookSet } from "../play"
import type { Look } from "../looks"

// Keep both doors against the shed. All fittings are outside the opening and have no footprint.
export function dressDocks(set: LookSet) {
  const parts = set.objects as Part[]
  const cage = parts.find(meltedCage)
  if (cage) {
    wreckage(parts, cage)
    const hold = { tint: "#56412d", plank: [0.24, 3], nails: 0.8 }
    set.materials!.hold = { ...set.materials!.rail, ...hold }
  }
  Object.assign(set.materials!, {
    lampGlass: { type: "glass", color: "#fcdda8", form: "seeded", opacity: 0.38 },
    lampHalo: { type: "fire", color: "#ffb451", form: "halo", intensity: 0.68 },
  })
  for (const lamp of parts) {
    if (lamp.type !== "lantern" || lamp.at?.length !== 3) continue
    const [x, y, z] = lamp.at
    const h = y + Number(lamp.height)
    lamp.materials = { flame: "lampGlass" }
    parts.push({ type: "flame", at: [x, h + 0.023, z], size: 0.144, glow: 0.56, materials: { flame: "flame", halo: "lampHalo" } })
  }
  parts.push({ type: "beam", from: [-20.25, 3.08, 8.1], to: [-20.1, 3, 8.1], radius: 0.021, material: "iron" })
  const beam = (y: number, z: number, span: number, height: number, material = "door") =>
    parts.push({ type: "box", at: [-20.17, y, z], size: [0.085, height, span], material })
  beam(4.02, 10, 10.2, 0.15)
  beam(3, 10, 3.35, 0.16)
  beam(2.22, 13.4, 1.14, 0.075)
  beam(3.01, 13.4, 1.14, 0.085)
  for (const z of [5.12, 8.41, 11.59, 14.88]) {
    beam(0, z, 0.16, 4)
    for (const y of [0.12, 0.36, 2.87, 3.92]) {
      beam(y, z, 0.18, 0.063, "iron")
      for (const side of [-1, 1]) {
        parts.push({ type: "sphere", at: [-20.12, y + 0.012, z + side * 0.045], radius: 0.018, segments: 8, material: "brass" })
      }
    }
  }
  for (let i = 0; i < 41; i++) {
    const z = 5.2 + i * 0.24
    for (const y of [0.07, 3.97]) {
      if (y < 3 && Math.abs(z - 10) < 1.5) continue
      parts.push({ type: "sphere", at: [Math.abs(z - 10) < 3.02 && y < 3 ? -20.16 : -20.245, y, z], radius: 0.018, segments: 6, material: "iron" })
    }
  }
  for (const dx of [-0.07, 0.07]) {
    for (const dz of [-0.07, 0.07]) {
      parts.push({ type: "cylinder", at: [-20.1 + dx, 2.58, 8.1 + dz], radius: 0.012, height: 0.28, material: "iron" })
    }
  }
  // A local lamp on the public side of the wall. The room has its own separate fixtures.
  const atmosphere = set.atmosphere!
  atmosphere.lights = [{ at: [-19.84, 2.71, 8.1], color: "#ffa23f", intensity: 2.6, distance: 1.5, decay: 1.7 }]
}

const meltedCage = (part: Part) => part.type === "cage" && Number(part.melted) > 0

type Point = [number, number, number]

// Work in the frame of each piece of wreckage, including the two different wheel tilts.
function localPoint(part: Part) {
  const radians = (n: unknown) => THREE.MathUtils.degToRad(Number(n ?? 0))
  const rotation = new THREE.Euler(radians(part.pitch), radians(part.yaw), radians(part.roll), "YXZ")
  const origin = new THREE.Vector3(...part.at as Point)
  return (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyEuler(rotation).add(origin).toArray()
}

function wreckage(parts: Part[], cage: Part) {
  const fittings: Part[] = []
  const rod = (material: string, from: Point, to: Point, radius: number, radiusTo = radius) =>
    fittings.push({ type: "beam", material, from, to, radius, radiusTo, segments: radius > 0.25 ? 24 : 8 })

  for (const [index, part] of parts.entries()) {
    if (part.at?.length !== 3) continue
    const [x, , z] = part.at
    const point = localPoint(part)
    const { material, yaw } = part
    if (part.type === "box" && (material === "scorch" || material === "acid")) {
      // Keep the authored drag direction. Let the stone show through a dry burn and a smaller wet centre.
      const [w, , d] = part.size as Point
      parts[index] = { type: "decal", material: "etch", at: [x, 0.002, z], yaw, size: [w * 1.85, d * 1.8] }
      if (material === "acid") {
        fittings.push({ type: "decal", material: "runoff", at: [x, 0.004, z], yaw, size: [w * 1.22, d * 1.27] })
        for (const [dx, dz, r] of [[0.29, 0.32, 0.26], [-0.18, 0.62, 0.16], [-0.24, 0.74, 0.09]]) {
          fittings.push({ type: "decal", material: "runoff", at: [x + dx, 0.004, z + dz], size: [r, r * 1.45] })
        }
      }
    } else if (part.type === "box" && material === "crate") {
      const [w, h, d] = part.size as Point
      if (part.roll) {
        // A tipped box pivots about its base, so lower or lift it until the bottom edge touches.
        part.at[1] = w / 2 * Math.sin(THREE.MathUtils.degToRad(Number(part.roll)))
        part.material = "crateOak"
        const edge = localPoint(part)
        for (const side of [-1, 1]) {
          for (const y of [0.045, h - 0.045]) rod("crateDark", edge(-w / 2, y, side * d / 2), edge(w / 2, y, side * d / 2), 0.034)
          rod("crateDark", edge(-w / 2, 0.045, side * d / 2), edge(w / 2, h - 0.045, side * d / 2), 0.03)
        }
      } else {
        // Split ends and exposed grain on the loose crate staves.
        const a = w / 2, b = d / 2
        parts[index] = {
          type: "extrude", material: index % 3 ? "crateOak" : "crateDark", at: [x, 0.002 + (index % 3) * 0.006, z], yaw,
          plane: "xz", depth: h, bevel: 0.003,
          points: [[-a, -b], [a, -b], [a, b - 0.06], [a * 0.4, b], [0, b - 0.16], [-a * 0.4, b - 0.04], [-a, b - 0.11]],
        }
      }
    } else if (part.type === "cylinder" && material === "barrel" && part.roll === 90) {
      for (const start of [0.04, 0.24, 0.67, 0.87]) rod("iron", point(0, start, 0), point(0, start + 0.04, 0), 0.394)
    } else if (part.type === "box" && (material === "silk" || material === "silkB")) {
      rod(material, point(-0.28, 0.09, 0.73), point(0.28, 0.09, 0.73), 0.1)
      for (const side of [-1, 1]) rod("gilt", point(side * 0.237, 0.02, -0.8), point(side * 0.237, 0.02, 0.7), 0.01)
    } else if (part.type === "torus" && material === "planks") {
      part.segments = 32
      fittings.push({ ...part, radius: 0.55, tube: 0.022, material: "iron" })
      rod("iron", point(0, 0, -0.06), point(0, 0, 0.06), 0.1)
      for (let i = 0; i < 10; i++) {
        const t = i * Math.PI / 5
        rod("planks", point(0.094 * Math.cos(t), 0.094 * Math.sin(t), 0), point(0.48 * Math.cos(t), 0.48 * Math.sin(t), 0), 0.037, 0.023)
      }
      if (part.pitch) rod("iron", point(0, 0, 0), point(-0.25, -0.06, 0.35), 0.062)
    }
  }

  dressHatch(cage, fittings, rod)
  parts.push(...fittings)
}

function dressHatch(cage: Part, fittings: Part[], rod: (material: string, from: Point, to: Point, radius: number, radiusTo?: number) => void) {
  const random = createRand(7310)
  const [cx, floor, cz] = cage.at as Point
  const top = floor + Number(cage.height)
  // Steel straps across the burst coaming. The hinge pins sit on the long edges of the two leaves.
  for (const side of [-1, 1]) {
    for (const offset of [-0.98, 0.98]) {
      const x = cx + offset, z = cz + side * 1.48
      fittings.push({ type: "box", material: "iron", at: [x, 0.396, z], size: [0.17, 0.018, 0.18] })
      rod("iron", [x - 0.16, 0.43, z + side * 0.08], [x + 0.16, 0.43, z + side * 0.08], 0.048)
      for (const dx of [-0.05, 0.05]) fittings.push({ type: "sphere", at: [x + dx, 0.405, z - side * 0.04], material: "brass", radius: 0.021 })
    }
    for (const end of [-1, 1]) {
      const x = cx + end * 1.15, z = cz + side * 1.15
      fittings.push({ type: "box", material: "iron", at: [x, top - 0.14, z], size: [0.21, 0.16, 0.21] })
      fittings.push({ type: "sphere", material: "brass", at: [x, top, z], radius: 0.055, segments: 8 })
    }
  }
  // The cage builder leaves the last bars short on the door side. Follow their spacing and broken ends.
  const width = Number(cage.width), depth = Number(cage.depth)
  const count = Math.round(width / Number(cage.spacing ?? 0.18))
  for (let i = 1; i < count; i++) {
    const z = cz - width / 2 + width * i / count
    const broken = z > cz + width * 0.1
    const end = cx + depth * 0.1
    fittings.push({ type: "box", material: "iron", at: [cx + depth / 2 - 0.09, top - 0.085, z], size: [0.16, 0.101, 0.086] })
    if (!broken) continue
    const tip: Point = [end - random(0.02, 0.15), top - random(0.06, 0.34), z + random(-0.05, 0.05)]
    rod("slag", [end + 0.1, top - 0.03, z], tip, 0.052, 0.029)
    rod("acid", tip, [tip[0], tip[1] - random(0.03, 0.12), tip[2]], 0.029, 0.01)
    for (let j = 0; j < 6; j++) {
      const r = random(0.016, 0.044)
      fittings.push({ type: "sphere", material: j % 3 ? "slag" : "acid", at: [end + random(0, 0.19), top - r, z + random(-0.028, 0.028)],
        radius: [r * 1.3, r * 0.68, r], segments: 7 })
    }
    fittings.push({ type: "decal", material: "runoff", at: [tip[0], floor + 0.055, z], size: [random(0.26, 0.68), 0.31] })
  }
  // Chaff on the scorched bedding under the bars, clear of the deck.
  for (let i = 0; i < 140; i++) {
    const x = cx + (random() - 0.5) * 1.84, z = cz + (random() - 0.5) * 1.84
    fittings.push({ type: "box", material: i % 3 ? "crateOak" : "crateDark", at: [x, floor + 0.049 + random() * 0.02, z],
      size: [0.012, 0.01, 0.07 + random() * 0.24], yaw: random() * 180 })
  }
}

export async function lightDocks(stage: Stage, set: LookSet, maps: NonNullable<Look["kordavosDocks"]>) {
  const granite = await new THREE.TextureLoader().loadAsync(served(maps.granite))
  granite.wrapS = granite.wrapT = THREE.RepeatWrapping
  granite.anisotropy = 4
  const undo = harbourSurfaces(stage, granite)
  const unbatch = batchSkiffs(stage)
  const marks: THREE.Matrix4[] = []
  const parts = set.objects as Part[]
  const wrecked = parts.some(meltedCage)
  for (const part of parts) {
    if (wrecked && part.at?.length === 3) {
      const [x, , z] = part.at
      const contact = (w: number, d: number, dx = 0) => {
        const angle = THREE.MathUtils.degToRad(part.yaw ?? 0)
        marks.push(new THREE.Matrix4().makeRotationY(angle).scale(new THREE.Vector3(w, 1, d))
          .setPosition(x + dx * Math.cos(angle), 0.006, z - dx * Math.sin(angle)))
      }
      if (part.type === "box" && part.material === "planks") contact(1.42, 4.5)
      if (part.type === "torus" && part.material === "planks" && !part.pitch) contact(1.55, 0.72)
      if (part.type === "cylinder" && part.material === "barrel") contact(2.15, 1.17, -Number(part.height) / 2)
      if (part.type === "box" && part.material === "crateOak" && part.roll) contact(1.55, 1.82, -0.28)
      if (part.type === "extrude" && part.plane === "xz") contact(0.43, 1.57)
      if (part.type === "box" && (part.material === "silk" || part.material === "silkB")) contact(1.08, 2.68)
    }
    if (!part.at || (part.at.length === 3 && part.at[1] !== 0)) continue
    if (!["crate", "barrel", "bollard", "strongbox", "sack"].includes(part.type)) continue
    const x = part.at[0], z = part.at.at(-1)!
    const width = part.type === "bollard" ? 0.68 : Number(part.size ?? part.width ?? 0.84) * 2.15
    marks.push(new THREE.Matrix4().makeScale(width, 1, width).setPosition(x, 0.009, z))
  }
  // The near quay has four fixed workers. The low sun casts their shade toward
  // the viewer. Keep it in the crowd group so a clean plate hides it too.
  const shadows: THREE.Matrix4[] = []
  const sun = stage.sun.position.clone().sub(stage.sun.target.position).normalize()
  const azimuth = Math.atan2(-sun.x, -sun.z)
  for (const person of stage.crowd.people) {
    if (person.walker || person.x > -22 || person.z > 0) continue
    const { x, z } = person
    shadows.push(new THREE.Matrix4().makeScale(1.44, 1, 1.13).setPosition(x, 0.01, z))
    for (const h of [0.16, 0.5, 0.89, 1.25]) {
      shadows.push(new THREE.Matrix4().makeRotationY(azimuth).scale(new THREE.Vector3(0.67 + 0.18 * h, 1, 1.38))
        .setPosition(x - sun.x * h / sun.y, 0.011, z - sun.z * h / sun.y))
    }
  }
  const shadow = new THREE.InstancedMesh(new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x1a110b, alphaMap: contactTexture(), transparent: true, opacity: 0.94, depthWrite: false }), marks.length)
  marks.forEach((m, i) => shadow.setMatrixAt(i, m))
  shadow.raycast = () => {}
  stage.world.add(shadow)
  const workers = new THREE.InstancedMesh(shadow.geometry, shadow.material, shadows.length)
  shadows.forEach((m, i) => workers.setMatrixAt(i, m))
  workers.raycast = () => {}
  stage.crowd.group.add(workers)
  // A second soft patch moves with the actors under the warehouse eaves.
  const contacts: THREE.Mesh[] = []
  for (const c of stage.cast) {
    const foot = stage.standees.group.getObjectByName("contact:" + c.id)
    if (!foot) continue
    const contact = new THREE.Mesh(shadow.geometry, shadow.material)
    contact.rotation.x = Math.PI / 2
    if (c.id === "forest-drake") contact.scale.set(3.7, 1, 5.2)
    else contact.scale.set(1.46, 1, 1.6)
    contact.raycast = () => {}
    foot.add(contact)
    contacts.push(contact)
  }
  return () => {
    contacts.forEach((m) => m.removeFromParent())
    workers.removeFromParent()
    workers.dispose()
    unbatch()
    undo()
    granite.dispose()
    shadow.removeFromParent()
    shadow.geometry.dispose()
    shadow.material.dispose()
    shadow.dispose()
  }
}

// The same granite shows through the flagstones and the smaller setts, with salt at
// the foot of the shed. Use world coordinates to keep the grain fixed on a dolly.
function harbourSurfaces(stage: Stage, granite: THREE.Texture) {
  const restore: (() => void)[] = []
  for (const name of ["paving", "flags", "quayWall", "stone", "boards", "door", "sail", "sailTorn"]) {
    const mesh = stage.world.getObjectByName("static:" + name)
    if (!(mesh instanceof THREE.Mesh) || Array.isArray(mesh.material)) continue
    const material: THREE.Material = mesh.material
    if (name === "sailTorn" && material instanceof THREE.MeshStandardMaterial) {
      const previous = material.roughness
      const sail = stage.world.getObjectByName("static:sail")
      if (sail instanceof THREE.Mesh && sail.material instanceof THREE.MeshStandardMaterial) material.roughness = sail.material.roughness
      restore.push(() => { material.roughness = previous })
    }
    const key = material.customProgramCacheKey
    const compile = material.onBeforeCompile
    material.customProgramCacheKey = () => key.call(material) + "|quay-" + name
    material.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer)
      shader.uniforms.harbourGrain = { value: granite }
      shader.fragmentShader = "uniform sampler2D harbourGrain;\n" + shader.fragmentShader
      if (name === "sail" || name === "sailTorn") {
        shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", `
          #include <color_fragment>
          #ifdef USE_MAP
          float bend = vMapUv.y + .18 * pow(abs(vMapUv.x - .5) * 2., 2.);
          float folds = sin(18. * bend) * .084 + sin(42. * bend) * .05;
          vec2 hem = min(vMapUv, 1. - vMapUv);
          float seam = smoothstep(.0,.024,min(hem.x,hem.y));
          float weave = texture2D(harbourGrain,vMapUv * vec2(7.,6.)).g;
          diffuseColor.rgb *= (.62 + .85 * weave + folds) * mix(.35,1.,seam);
          #endif
        `)
        // Light transmitted through the weave, retaining the sail as a shadow caster.
        shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", `
          #include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb * .46;
        `)
      } else if (name === "boards" || name === "door") {
        shader.fragmentShader = shader.fragmentShader.replace("diffuseColor.rgb *= wCol;", `
          float salt = texture2D(harbourGrain, wP * vec2(.82,1.45)).r;
          float tide = 1. - smoothstep(.03,.22 + salt * .68,vMWorld.y);
          float behind = 1. - smoothstep(-28.,-21.,vMWorld.x);
          wCol *= (.60 + 1.6 * salt) * (1. - .62 * behind);
          wCol = mix(wCol,vec3(.58,.49,.37),tide * smoothstep(.2,.48,salt) * .38);
          diffuseColor.rgb *= wCol;
        `)
      } else {
        shader.fragmentShader = shader.fragmentShader.replace("diffuseColor.rgb *= mBase;", `
          vec2 coast = abs(vMNormalW.y) > .5 ? mW.xz : vec2(mW.x + mW.z, mW.y);
          float grit = texture2D(harbourGrain, coast * .74).r;
          float pits = texture2D(harbourGrain, coast * 2.35 + .41).b;
          float grain = clamp(.05 + 2.25 * grit + 1.1 * pits, .38, 1.87);
          float rim = 1. - smoothstep(.002,.03 + grit * .048,mEdge);
          mBase *= grain * (1. + rim * (grit * 3.7 - .47));
          diffuseColor.rgb *= mBase;
        `).replace("#include <metalnessmap_fragment>", `
          #include <metalnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor + .52 * (grit - .29) - .11 * rim,.18,.91);
        `)
      }
    }
    material.needsUpdate = true
    restore.push(() => {
      material.onBeforeCompile = compile
      material.customProgramCacheKey = key
      material.needsUpdate = true
    })
  }
  return () => restore.forEach((reset) => reset())
}

// With motion enabled Stage splits each skiff into three moving meshes. Submit
// their planks, decks and rails together, keeping the original buoyancy matrices.
// The little boats sit below the quay and cast no shadow onto the water.
function batchSkiffs(stage: Stage) {
  const groups = new Map<THREE.Material, THREE.Mesh[]>()
  const uploaded: THREE.Mesh[] = []
  for (const mesh of stage.world.children) {
    if (!(mesh instanceof THREE.Mesh) || !["static:hull", "static:deck", "static:rail"].includes(mesh.name)) continue
    const bounds = mesh.geometry.boundingBox
    if (!bounds || bounds.max.y > -4.8 || bounds.max.x - bounds.min.x > 8 || bounds.max.z - bounds.min.z > 8) continue
    // A subject opening (Astrid) can draw a depth probe before dressing. Uploaded
    // skiffs have released their CPU buffers and must keep their own draw.
    if (!mesh.geometry.attributes.position.array) {
      if (mesh.castShadow) {
        uploaded.push(mesh)
        mesh.castShadow = false
      }
      continue
    }
    const list = groups.get(mesh.material) ?? []
    list.push(mesh)
    groups.set(mesh.material, list)
  }
  const batches: THREE.BatchedMesh[] = []
  for (const [material, boats] of groups) {
    if (boats.length < 2) continue
    const vertices = boats.reduce((total, mesh) => total + mesh.geometry.attributes.position.count, 0)
    const batch = new THREE.BatchedMesh(boats.length, vertices, 0, material)
    batch.name = "Moored skiffs " + material.name
    batch.receiveShadow = true
    batch.frustumCulled = false
    const ids = boats.map((mesh) => {
      mesh.visible = false
      return batch.addInstance(batch.addGeometry(mesh.geometry))
    })
    const draw = batch.onBeforeRender
    batch.onBeforeRender = function (...args) {
      boats.forEach((mesh, i) => batch.setMatrixAt(ids[i], mesh.matrix))
      draw.apply(this, args)
    }
    stage.world.add(batch)
    batches.push(batch)
  }
  return () => {
    for (const mesh of uploaded) mesh.castShadow = true
    for (const batch of batches) {
      batch.removeFromParent()
      batch.dispose()
    }
    for (const boats of groups.values()) for (const mesh of boats) mesh.visible = true
  }
}
