// A soft, warm edge where bare skin turns away from a light, in the figure's own shader and with no extra pass.
//
// Light that lands on skin comes out again a little way off, red furthest. So the edge of a face's own shade is soft and
// red, where a plain diffuse surface goes straight to grey. How soft depends on how fast the surface turns: a nose a lot,
// a cheek hardly at all.
//
// Attribution: scatterCosine, its widths and the light-skin distances are adapted from RaySynapse (MIT License, Copyright
// (c) 2026 georgevibing and contributors), https://github.com/georgevibing/raysynapse engine/device/shaders/lobes.slang
// and docs/skin.md at ebc550e7. Its screen-space blur and its light through thin parts are not here.
//
// A trial behind the `skinScatter` flag, on the figures in SKIN_TRIAL alone. Their skin is told from their hair and cloth
// by their paint and by the roughness that asset-library/pipeline/extras/bake.py gives it. Before this goes to anyone
// else, bake.py should write the mask into the free red channel of that same map.

import * as THREE from "three"

export const SKIN_TRIAL: ReadonlySet<string> = new Set(["larya-halloway"])

// Metres that red, green and blue spread under light skin.
export const SKIN_DISTANCE = [0.0011, 0.0004, 0.0002] as const
// The widest the edge gets, as a cosine, however sharp the turn.
const WIDEST = 0.5

export const SKIN_REGION_ATTR = "skinRegion"
// The sharpest turn a point can hold, in radians to the metre: a ball 5 mm in radius.
const SHARPEST = 200

// What of a material is skin: a hand all of it, a painted person where the paint says so, gear and anything else none.
export type SkinPart = "all" | "paint"
export function skinPart(material: string): SkinPart | null {
  if (material === "hand-card") return "all"
  if (material === "person") return "paint"
  return null
}

export interface SkinUniforms {
  uSkinDistance: { value: THREE.Vector3 }
  uSkinView: { value: number }
}
// One switch for all the skin of a stage. Off, the shaders are the ones without it, to the letter.
export interface SkinSwitch {
  on: boolean
  uniforms: SkinUniforms
}
export function createSkinSwitch(on = false, mask = false): SkinSwitch {
  return { on: on || mask, uniforms: { uSkinDistance: { value: new THREE.Vector3(...SKIN_DISTANCE) }, uSkinView: { value: mask ? 1 : 0 } } }
}

type ShaderLike = { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string }

const SKIN_PARS = /* glsl */ `
uniform vec3 uSkinDistance;
uniform float uSkinView;
// How much of this pixel is skin, how far past the edge its light reaches, and that by colour.
float skinShare = 0.0;
float skinEdge = 0.0;
vec3 skinWidth = vec3(0.0);

vec3 scatterCosine(float cosine, vec3 width) {
  vec3 past = max(cosine + width, 0.0);
  return mix(past * past / max(4.0 * width, 1e-6), vec3(max(cosine, 0.0)), step(width, vec3(cosine)));
}
void RE_Direct_Skin(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  if (skinShare <= 0.0) return;
  // Only the diffuse light gains, and only about the edge. Highlights and skin that faces the light stay as they were.
  float cosine = dot(geometryNormal, directLight.direction);
  if (abs(cosine) >= -skinEdge) return;
  vec3 soft = scatterCosine(cosine, skinWidth) - max(cosine, 0.0);
  vec3 F = F_Schlick(material.specularColor, material.specularF90, saturate(dot(geometryViewDir, normalize(directLight.direction + geometryViewDir))));
  reflectedLight.directDiffuse += skinShare * soft * directLight.color * BRDF_Lambert(material.diffuseContribution) * (1.0 - F);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin
`

// Skin is redder than the silver of a collar and bluer than ochre cloth. On the head and neck pale strands of hair are
// its colour too, so there the roughness has to say skin as well. The bake gives a bare arm the roughness of cloth, so
// there it is told by how light it is. The chest is left out: a tooled strap crosses it in the same colours.
const PAINT = /* glsl */ `
#if defined(USE_MAP) && defined(USE_ROUGHNESSMAP)
{
  vec3 paint = sampledDiffuseColor.rgb;
  float red = paint.r / max(paint.g, 1e-4), blue = paint.b / max(paint.g, 1e-4);
  float flesh = smoothstep(0.40, 0.50, blue) * smoothstep(1.45, 1.65, red) * (1.0 - smoothstep(2.7, 3.1, red));
  float kind = smoothstep(0.50, 0.53, texelRoughness.g) * (1.0 - smoothstep(0.575, 0.60, texelRoughness.g));
  float light = smoothstep(0.15, 0.21, dot(paint, vec3(0.2126, 0.7152, 0.0722)));
  skinShare = flesh * (vSkinRegion.x * kind + smoothstep(0.5, 0.9, vSkinRegion.y) * light);
}
#endif`

const widths = (part: SkinPart) => /* glsl */ `#include <lights_physical_fragment>
${part === "all" ? "skinShare = 1.0;" : PAINT}
{
  float bend = vSkinRegion.z * ${SHARPEST.toFixed(1)};
  float most = max(uSkinDistance.r, max(uSkinDistance.g, uSkinDistance.b));
  if (skinShare > 0.0) {
    skinWidth = uSkinDistance * min(2.5 * bend, ${WIDEST} / most);
    skinEdge = -max(skinWidth.r, max(skinWidth.g, skinWidth.b));
  }
}`

/**
 * Gives a MeshStandardMaterial's shader the soft edge, where `part` of it is skin and the switch is on. Off, it still
 * holds the values: three keeps those of the last program it compiled, and goes back to an older one without asking.
 */
export function patchSkinScatter(shader: ShaderLike, skin: SkinSwitch, part: SkinPart): void {
  Object.assign(shader.uniforms, skin.uniforms)
  if (!skin.on) return
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\nattribute vec3 ${SKIN_REGION_ATTR};\nvarying vec3 vSkinRegion;`)
    .replace("#include <begin_vertex>", `#include <begin_vertex>\nvSkinRegion = ${SKIN_REGION_ATTR};`)
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vSkinRegion;")
    .replace("#include <lights_physical_pars_fragment>", `#include <lights_physical_pars_fragment>\n${SKIN_PARS}`)
    .replace("#include <lights_physical_fragment>", widths(part))
    .replace("#include <dithering_fragment>", "#include <dithering_fragment>\nif (uSkinView > 0.5) gl_FragColor = vec4(vec3(skinShare), 1.0);")
}

// The capsule shadows (three-kit/capsule-shadows.ts) save a lookup where a surface faces away from a light, since it is
// dark there anyway. The soft edge is lit a little there, and without its shadow it would glow in the shade of a house.
const FACING = "dot( geometryNormal, directLight.direction ) > 0.0"
export const openSkinShadows = (fragment: string) => fragment.replaceAll(FACING, "dot( geometryNormal, directLight.direction ) > skinEdge")

const opened = new WeakSet<THREE.Material>()
/** Chains `openSkinShadows` onto a material that `figureMaterial` gave skin. Call it after the capsule shadows are patched. */
export function openSkinShadowsOf(material: THREE.Material, skin: SkinSwitch): void {
  if (!material.userData.skinPart || opened.has(material)) return
  opened.add(material)
  const before = material.onBeforeCompile
  // The key needs no word of this: `skinKey` already names a shader with skin in it.
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    if (skin.on) shader.fragmentShader = openSkinShadows(shader.fragmentShader)
  }
}

/** Names the skin in a material's program key while the switch is on, so both sides of a comparison keep a program each. */
export function skinKey(material: THREE.Material, skin: SkinSwitch, part: SkinPart): void {
  const before = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => before() + (skin.on ? `|skin-${part}` : "")
  material.userData.skinPart = part
}

const HEAD = /^(Neck|Head)$/
const BARE = /^(Left|Right)Arm$/
const metres = new THREE.Matrix4()
/**
 * How fast the skin turns at each point, in radians to the metre. Taken from the mesh and evened out over its neighbours,
 * since taken from the screen (fwidth) it changes at every triangle, and the triangles show.
 */
export function skinBend(mesh: THREE.SkinnedMesh, rounds = 4): Float32Array {
  const { position, normal } = mesh.geometry.attributes
  const index = mesh.geometry.index
  // A packed mesh is not in metres. Its skeleton knows what it is in.
  const bone = mesh.skeleton.bones[0]
  bone.updateWorldMatrix(true, false)
  const unit = metres.multiplyMatrices(bone.matrixWorld, mesh.skeleton.boneInverses[0]).multiply(mesh.bindMatrix).getMaxScaleOnAxis()
  // The points of a seam are one point.
  const at = new Map<string, number>()
  const joined = Uint32Array.from({ length: position.count }, (_, i) => {
    const key = `${position.getX(i)},${position.getY(i)},${position.getZ(i)}`
    if (!at.has(key)) at.set(key, at.size)
    return at.get(key)!
  })
  const p = new Float32Array(at.size * 3)
  const n = new Float32Array(at.size * 3)
  for (let i = 0; i < position.count; i++)
    for (let c = 0; c < 3; c++) {
      p[joined[i] * 3 + c] = position.getComponent(i, c) * unit
      n[joined[i] * 3 + c] += normal.getComponent(i, c)
    }
  for (let i = 0; i < n.length; i += 3) {
    const long = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1
    for (let c = 0; c < 3; c++) n[i + c] /= long
  }
  const edges: number[] = []
  const corners = index ? index.count : position.count
  const corner = (i: number) => joined[index ? index.getX(i) : i]
  for (let t = 0; t < corners; t += 3) for (let k = 0; k < 3; k++) edges.push(corner(t + k), corner(t + ((k + 1) % 3)))
  const apart = (of: Float32Array, a: number, b: number) => Math.hypot(of[a * 3] - of[b * 3], of[a * 3 + 1] - of[b * 3 + 1], of[a * 3 + 2] - of[b * 3 + 2])
  // By length, so a sliver of a triangle counts for little.
  const turn = new Float32Array(at.size)
  const run = new Float32Array(at.size)
  for (let e = 0; e < edges.length; e += 2) {
    const [a, b] = [edges[e], edges[e + 1]]
    const [dn, dp] = [apart(n, a, b), apart(p, a, b)]
    for (const v of [a, b]) {
      turn[v] += dn
      run[v] += dp
    }
  }
  let bend = turn.map((t, i) => Math.min(SHARPEST, t / Math.max(run[i], 1e-6)))
  for (let r = 0; r < rounds; r++) {
    const sum = bend.slice()
    const of = new Float32Array(at.size).fill(1)
    for (let e = 0; e < edges.length; e += 2) {
      const [a, b] = [edges[e], edges[e + 1]]
      sum[a] += bend[b]
      sum[b] += bend[a]
      of[a]++
      of[b]++
    }
    bend = sum.map((v, i) => v / of[i])
  }
  return Float32Array.from(joined, (j) => bend[j])
}

/** Marks each point of a person or a hand by how far it goes with the head and neck, with the upper arms, and how fast it turns. */
export function markSkinRegions(mesh: THREE.Mesh): boolean {
  const { geometry } = mesh
  if (geometry.attributes[SKIN_REGION_ATTR]) return true
  const { skinIndex, skinWeight } = geometry.attributes
  if (!(mesh instanceof THREE.SkinnedMesh) || !skinIndex || !skinWeight) return false
  const names = mesh.skeleton.bones.map((b) => b.name.replace(/^mixamorig:?/, ""))
  const region = names.map((n) => (HEAD.test(n) ? 0 : BARE.test(n) ? 1 : -1))
  const bend = skinBend(mesh)
  const out = new Uint8Array(skinIndex.count * 4)
  const sum = [0, 0]
  for (let i = 0; i < skinIndex.count; i++) {
    sum[0] = sum[1] = 0
    for (let k = 0; k < 4; k++) {
      const r = region[skinIndex.getComponent(i, k)]
      if (r >= 0) sum[r] += skinWeight.getComponent(i, k)
    }
    out[i * 4] = Math.round(Math.min(1, sum[0]) * 255)
    out[i * 4 + 1] = Math.round(Math.min(1, sum[1]) * 255)
    out[i * 4 + 2] = Math.round((bend[i] / SHARPEST) * 255)
  }
  geometry.setAttribute(SKIN_REGION_ATTR, new THREE.BufferAttribute(out, 4, true))
  return true
}

/** The same for a figure that stands outside a Stage, as in the Asset Library: its loaded materials, each patched once. */
export function applySkinScatter(root: THREE.Object3D, skin: SkinSwitch): { materials: THREE.Material[]; set: (on: boolean, mask?: boolean) => void } {
  const materials = new Set<THREE.Material>()
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      const part = m instanceof THREE.MeshStandardMaterial ? skinPart(m.name) : null
      if (!part || !markSkinRegions(o) || materials.has(m)) continue
      materials.add(m)
      const before = m.onBeforeCompile
      skinKey(m, skin, part)
      m.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms, renderer: THREE.WebGLRenderer) => {
        before.call(m, shader, renderer)
        patchSkinScatter(shader, skin, part)
      }
      m.needsUpdate = true
    }
  })
  const list = [...materials]
  root.userData.skinScatter = skin // where a capture script finds the distances
  return { materials: list, set: (on, mask = false) => setSkin(skin, list, on, mask) }
}

export function setSkin(skin: SkinSwitch, materials: Iterable<THREE.Material>, on: boolean, mask = false): void {
  skin.uniforms.uSkinView.value = mask ? 1 : 0
  if (skin.on === (on || mask)) return
  skin.on = on || mask
  for (const m of materials) m.needsUpdate = true
}
