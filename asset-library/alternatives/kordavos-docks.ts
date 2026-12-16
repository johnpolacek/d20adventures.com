import { served } from "@d20/stage/served"
import type { ObjectSpec as Part } from "@d20/stage/spec/set"
import type { Stage } from "@d20/stage"
import { contactTexture } from "@d20/stage/figures/standees"
import * as THREE from "three"
import type { LookSet } from "../play"
import { interiorLighting } from "@d20/stage/interior-lighting"
import { LOOKS, type Look } from "../looks"

const quay = LOOKS["realm-of-myr/kordavos-docks"]

export const look: Look = {
  ...quay,
  kordavosDocks: { granite: "/stage/textures/inn-granite.webp" },
  buildId: "codex-6",
  params: { ...quay.params, isofill: "0.63", figenv: "0.86", figrim: "ffdda1,0.32", bloom: "off", dof: "off" },
  atmosphere: {
    sun: { direction: [0.24, 0.55, -0.9], color: "#ffda98", intensity: 5.6 },
    sky: { horizon: "#ffd6ad", mid: "#a7c9ee", zenith: "#497ec0", clouds: 0.71 },
    grade: "neutral",
    hemisphere: { sky: "#c1deff", ground: "#937351", intensity: 1.49 },
    fog: { color: "#edd7ba", density: 0.0038, start: 39 },
  },
  surfaces: {
    flags: { a: "#817465", b: "#ad9984", c: "#84817d", mortar: "#46372b", dust: 0.04, wetness: 0.72, joint: 0.019, relief: 0.028, roughness: 0.54, variance: 0.49 },
    paving: { a: "#786855", b: "#988773", c: "#837e75", mortar: "#483f34", dust: 0.025, stones: 0.19, joint: 0.011, relief: 0.024, wetness: 0.7, worn: 1, roughness: 0.6 },
    door: { map: "/stage/textures/wood-hewn.jpg", size: [0.49, 1.15], tint: "#b99673", nails: 1, relief: 0.042, wear: 2.3 },
    iron: { color: "#5a5553", roughness: 0.39 },
    brass: { color: "#c38943", roughness: 0.3 },
    gilt: { color: "#ffc056", roughness: 0.27, metalness: 0.62 },
    band: { color: "#17443d", roughness: 0.38, clearcoat: 0.4 },
    crate: { a: "#937353", b: "#ad8660", c: "#9a8469", wear: 2, relief: 0.026 },
    crateDark: { a: "#67533d", b: "#76573f", wear: 1.7 },
    shaft: { opacity: 0.008 },
    ground: { wetness: 0.64, grime: 0.62, variance: 0.48, dust: 0.32 },
    hull: { map: "/stage/textures/wood-hewn.jpg", tint: "#96714e", wear: 1.9, nails: 0.84, roughness: 0.61 },
    sail: { tint: "#ffba6c", roughness: 0.82 },
    floor: { wear: 1.8, nails: 0.95, relief: 0.014, roughness: 0.72 },
    boards: { map: "/stage/textures/boards-weathered.jpg", tint: "#b08360", size: [0.47, 1.25], variance: 0.48, wear: 2.6, nails: 1, relief: 0.04 },
    crateOak: { tint: "#cbb493", roughness: 0.64 },
    water: { color: "#225966", ripple: 2.5, mirror: 0.97, reflect: 2.55 },
  },
  roomLights: [
    interiorLighting({
      fixtures: [
        { kind: "wall", at: [-25.52, 1.32, 8.22], target: [-28.9, 0.8, 9.1], color: "#ffb568", intensity: 11, distance: 5 },
        { kind: "overhead", at: [-20.85, 3.55, 10], target: [-25, 0, 10], color: "#ffe0b1", intensity: 28, distance: 7 },
      ],
      lights: [
        { at: [-25.11, 1.31, 8.23], color: "#ffb866", intensity: 4, distance: 4 },
        { at: [-21.4, 2.4, 10], color: "#ffe2b8", intensity: 5, distance: 5 },
        { at: [-27.6, 2.6, 12.4], color: "#bcdaff", intensity: 2, distance: 4 },
      ],
      bounce: 0.74,
    }),
  ],
}

// Keep both doors against the shed. All fittings are outside the opening and have no footprint.
export function dressDocks(set: LookSet) {
  const parts = set.objects as Part[]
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

export async function lightDocks(stage: Stage, set: LookSet, maps: NonNullable<Look["kordavosDocks"]>) {
  const granite = await new THREE.TextureLoader().loadAsync(served(maps.granite))
  granite.wrapS = granite.wrapT = THREE.RepeatWrapping
  granite.anisotropy = 4
  const undo = harbourSurfaces(stage, granite)
  const unbatch = batchSkiffs(stage)
  const marks: THREE.Matrix4[] = []
  for (const part of set.objects as Part[]) {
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
    contact.scale.set(1.46, 1, 1.6)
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
  for (const name of ["paving", "flags", "quayWall", "stone", "boards", "door", "sail"]) {
    const mesh = stage.world.getObjectByName("static:" + name)
    if (!(mesh instanceof THREE.Mesh) || Array.isArray(mesh.material)) continue
    const material: THREE.Material = mesh.material
    const key = material.customProgramCacheKey
    const compile = material.onBeforeCompile
    material.customProgramCacheKey = () => key.call(material) + "|quay-" + name
    material.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer)
      shader.uniforms.harbourGrain = { value: granite }
      shader.fragmentShader = "uniform sampler2D harbourGrain;\n" + shader.fragmentShader
      if (name === "sail") {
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
  for (const mesh of stage.world.children) {
    if (!(mesh instanceof THREE.Mesh) || !["static:hull", "static:deck", "static:rail"].includes(mesh.name)) continue
    const bounds = mesh.geometry.boundingBox
    if (!bounds || bounds.max.y > -4.8 || bounds.max.x - bounds.min.x > 8 || bounds.max.z - bounds.min.z > 8) continue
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
    for (const batch of batches) {
      batch.removeFromParent()
      batch.dispose()
    }
    for (const boats of groups.values()) for (const mesh of boats) mesh.visible = true
  }
}
