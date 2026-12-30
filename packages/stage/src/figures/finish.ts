import * as THREE from "three"
import { createEyeUniforms, type EyeUniforms, type PaintedEyes, paintedEyes, patchEyeWhites } from "./eye-whites"
import { createHairUniforms, type HairUniforms, patchHairShader } from "./hair"
import { type Growth, growStrands, patchStrands, strandMaterial } from "./strands"
import { createWeaveUniforms, patchWeave, sizeWeave, type Weave, type WeaveUniforms } from "./weave"

// What a figure's cloth, metal and hair are finished with, over its own texture. It belongs to the figure, so it shows
// wherever the figure does: in every scene, on its page in the Asset Library and on the hero pedestal.
export interface FigureFinish {
  weave?: Weave
  metal?: Metal
  leather?: Leather
  hair?: Strands
  // Loose hairs grown over the sculpted ones (strands.ts).
  growth?: Growth
  // Where its eyes are painted, to make their whites white (eye-whites.ts).
  eyes?: PaintedEyes
}

// Metal cut by its own painting. A generated figure has no relief map, so its mail, rivets and engraving are flat paint.
// The light parts are taken to stand over the dark ones, which gives them edges the sun can catch.
export interface Metal {
  // How deep the painting is cut, 0 to 1.
  relief: number
  // How far dark metal is darkened and light metal kept, 0 to 1.
  contrast: number
}

// Leather cut the same way: its straps, seams and scuffs stand up, its folds go dark and its worn edges come up light.
export interface Leather extends Metal {
  // Its colour as painted. Only the hue is matched, and nothing as light as skin is taken for it.
  color: string
}

export interface Strands {
  // Millimetres across a strand.
  width: number
  // How far strands differ from each other, 0 to 1.
  strength: number
}

const NAVY = "#282e40"
const FINISHES: Record<string, FigureFinish> = {
  "garlan-hi3d": {
    weave: { color: NAVY, thread: 1.5, strength: 0.8 },
    metal: { relief: 0.35, contrast: 0.6 },
    hair: { width: 2, strength: 0.35 },
    growth: { color: "#573e2b", laid: 1700, loose: 160, length: 0.09, width: 0.0007, lift: 0.007, hang: 0.003 },
  },
  "lyra-scholar": {
    weave: { color: "#2b2942", thread: 1.5, strength: 1 },
    hair: { width: 2, strength: 0.8 },
    growth: { color: "#483425", laid: 2600, loose: 260, length: 0.17, width: 0.0007, lift: 0.009, hang: 0.022 },
  },
  "aelar": {
    weave: { color: "#3f443c", thread: 1.5, strength: 0.9, top: 0.62 },
    hair: { width: 2, strength: 0.35 },
    growth: { color: "#86817d", laid: 3000, loose: 140, length: 0.14, width: 0.0005, lift: 0.005, hang: 0.003 },
  },
}

const found = new Map<string, FigureFinish | undefined>()

/** The finish of the figure a model file belongs to, by the folder it is in. */
export function finishOf(path: string): FigureFinish | undefined {
  const name = /\/asset-library\/characters\/([a-z0-9-]+)(?:\/|$)/.exec(path)?.[1]
  if (!name) return undefined
  if (!found.has(name)) {
    const eyes = paintedEyes(name)
    const finish = Object.hasOwn(FINISHES, name) ? FINISHES[name] : undefined
    found.set(name, eyes ? { ...finish, eyes } : finish)
  }
  return found.get(name)
}

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }

export interface FinishUniforms {
  weave?: WeaveUniforms
  metal?: { uMetalRelief: { value: number }; uMetalContrast: { value: number } }
  leather?: { uLeatherHue: { value: THREE.Vector3 }; uLeatherRelief: { value: number }; uLeatherContrast: { value: number } }
  hair: HairUniforms
  eyes?: EyeUniforms
  // The material they are painted on.
  eyesOn?: string
}

export function createFinishUniforms(finish: FigureFinish | undefined): FinishUniforms {
  return {
    ...(finish?.weave ? { weave: createWeaveUniforms(finish.weave) } : {}),
    ...(finish?.metal ? { metal: { uMetalRelief: { value: finish.metal.relief }, uMetalContrast: { value: finish.metal.contrast } } } : {}),
    ...(finish?.leather ? { leather: createLeather(finish.leather) } : {}),
    ...(finish?.eyes ? { eyes: createEyeUniforms(finish.eyes), eyesOn: finish.eyes.material ?? "face-card" } : {}),
    // Strands break the shine up, so it is narrower and the hollows between locks are deeper.
    hair: createHairUniforms(finish?.hair ? { strands: finish.hair.strength, specSharpness: 90, cavityAO: 0.9, fiberDetail: 1 } : {}),
  }
}

function createLeather({ color, relief, contrast }: Leather): NonNullable<FinishUniforms["leather"]> {
  const c = new THREE.Color(color)
  return { uLeatherHue: { value: new THREE.Vector3(c.r, c.g, c.b).normalize() }, uLeatherRelief: { value: relief }, uLeatherContrast: { value: contrast } }
}

// `metres` is how much of the world one unit of the model's own space covers.
export function sizeFinish(uniforms: FinishUniforms, finish: FigureFinish | undefined, metres: number) {
  if (uniforms.weave && finish?.weave) sizeWeave(uniforms.weave, finish.weave, metres)
  if (finish?.hair) uniforms.hair.uHairStrandFreq.value = (metres * 1000) / finish.hair.width
}

/**
 * Grows a figure's loose hair, if its finish has any. `make` turns the plain material each is given into the one it is
 * drawn with, which must take the hair's shading too. The lighter model is seen from further off, so it has half as many.
 */
export function growHair(meshes: THREE.Mesh[], finish: FigureFinish | undefined, metres: number, make: (plain: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial): THREE.Mesh[] {
  if (!finish?.growth) return []
  const triangles = meshes.reduce((n, m) => n + (m.geometry.index?.count ?? 0) / 3, 0)
  const { laid, loose, width } = finish.growth
  const growth = triangles > 60000 ? finish.growth : { ...finish.growth, laid: Math.round(laid / 2), loose: Math.round(loose / 2), width: width * 1.4 }
  const made = new Map<THREE.Material, THREE.MeshStandardMaterial>()
  return growStrands(meshes, growth, metres, (mesh) => {
    const under = mesh.material as THREE.MeshStandardMaterial
    let mat = made.get(under)
    if (!mat) made.set(under, (mat = make(strandMaterial(under, growth))))
    return mat
  })
}

/** Shaders differ by what is patched in, so each needs its own key. `material` is the name of the one it is for. */
export const finishKey = (u: FinishUniforms, hair: boolean, material?: string) => `${u.eyes && material === u.eyesOn ? "-eyes" : ""}${hair ? "-hair" : ""}${u.weave ? "-weave" : ""}${u.metal ? "-metal" : ""}${u.leather ? "-leather" : ""}`

export function patchFinish(s: Shader, u: FinishUniforms, hair: boolean, material?: string) {
  if (u.eyes && material === u.eyesOn) patchEyeWhites(s, u.eyes)
  if (hair) patchHairShader(s, u.hair)
  if (u.weave) patchWeave(s, u.weave)
  if (u.metal) patchCut(s, METAL, u.metal)
  if (u.leather) patchCut(s, LEATHER, u.leather)
}

// Which part of the paint is cut, and which of its tones are its darks and its lights.
interface Cut { name: string; uniforms: string; amount: string; dark: number; light: number; low: number; high: number }
const METAL: Cut = { name: "Metal", uniforms: "", amount: "smoothstep(0.12, 0.4, metalnessFactor)", dark: 0.12, light: 0.62, low: 0.32, high: 1.12 }
const LEATHER: Cut = {
  name: "Leather",
  uniforms: "uniform vec3 uLeatherHue;\n",
  amount: "smoothstep(0.9, 0.96, dot(normalize(diffuseColor.rgb + 1e-5), uLeatherHue)) * (1.0 - smoothstep(0.1, 0.17, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)))) * (1.0 - smoothstep(0.12, 0.4, metalnessFactor))",
  dark: 0.1, light: 0.4, low: 0.45, high: 2.1,
}

function patchCut(s: Shader, cut: Cut, uniforms: Record<string, THREE.IUniform>) {
  const [relief, contrast] = [`u${cut.name}Relief`, `u${cut.name}Contrast`]
  Object.assign(s.uniforms, uniforms)
  s.fragmentShader = s.fragmentShader
    .replace("#include <common>", `#include <common>\n${cut.uniforms}uniform float ${relief};\nuniform float ${contrast};`)
    // Before anything is lit, and after the figure's own normal is known.
    .replace(
      "#include <emissivemap_fragment>",
      /* glsl */ `#ifdef USE_MAP
{
  float mAmount = ${cut.amount};
  if (mAmount > 0.0) {
    vec3 mWeigh = vec3(0.2126, 0.7152, 0.0722);
    vec2 mX = dFdx(vMapUv), mY = dFdy(vMapUv);
    float mHere = sqrt(dot(texture2D(map, vMapUv).rgb, mWeigh));
    // Across the edge of a painted island the texture jumps, and a slope read there is no slope.
    vec2 mRise = clamp(vec2(sqrt(dot(texture2D(map, vMapUv + mX).rgb, mWeigh)), sqrt(dot(texture2D(map, vMapUv + mY).rgb, mWeigh))) - mHere, -0.12, 0.12);
    vec3 mPx = dFdx(vViewPosition), mPy = dFdy(vViewPosition);
    vec3 mA = cross(mPy, normal), mB = cross(normal, mPx);
    float mDet = dot(mPx, mA);
    float mLong = max(length(mPx), length(mPy));
    vec3 mSlope = sign(mDet) * (mRise.x * mA + mRise.y * mB) * mLong;
    // Up to 7 mm of paint to a slope of one, whatever the distance: it goes as the pixels outgrow it.
    float mSteep = ${relief} * mAmount * 6.0 * (1.0 - smoothstep(0.002, 0.008, mLong));
    if (abs(mDet) > 1e-12) normal = normalize(normal + mSlope / abs(mDet) * mSteep);
    float mTone = smoothstep(${cut.dark}, ${cut.light}, mHere);
    diffuseColor.rgb *= mix(1.0, mix(${cut.low}, ${cut.high}, mTone), mAmount * ${contrast});
    roughnessFactor = clamp(roughnessFactor + (0.5 - mTone) * 0.3 * mAmount * ${contrast}, 0.3, 1.0);
  }
}
#endif
#include <emissivemap_fragment>`
    )
}

/**
 * Finishes a figure loaded outside the stage, keeping whatever its materials already do as they compile. `height` is
 * how tall it stands, in metres. The hair is left to `applyFigureHair`, which takes the uniforms this gives back.
 * `show` takes all of it off again, to compare.
 */
export type AppliedFinish = FinishUniforms & { show: (on: boolean) => void }
export function applyFinish(root: THREE.Object3D, path: string, height: number): AppliedFinish | null {
  const finish = finishOf(path)
  if (!finish) return null
  const uniforms = createFinishUniforms(finish)
  const done = new Set<THREE.Material>()
  const meshes: THREE.Mesh[] = []
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    meshes.push(o)
    for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!(mat instanceof THREE.MeshStandardMaterial) || done.has(mat)) continue
      done.add(mat)
      const compile = mat.onBeforeCompile
      const key = mat.customProgramCacheKey.bind(mat)
      mat.onBeforeCompile = (s, r) => {
        compile.call(mat, s, r)
        patchFinish(s, uniforms, false, mat.name)
      }
      mat.customProgramCacheKey = () => `${key()}|finish${finishKey(uniforms, false, mat.name)}`
      mat.needsUpdate = true
    }
  })
  const metres = metresPerUnit(meshes, height)
  sizeFinish(uniforms, finish, metres)
  const strands = growHair(meshes, finish, metres, (mat) => {
    // It cannot be drawn without the hair's shading, which every other part may wait for.
    mat.userData.hairShaded = true
    mat.onBeforeCompile = (s) => {
      patchHairShader(s, uniforms.hair)
      patchStrands(s)
    }
    mat.customProgramCacheKey = () => "strands"
    return mat
  })
  const parts = [uniforms.weave?.uWeaveStrength, uniforms.metal?.uMetalRelief, uniforms.metal?.uMetalContrast, uniforms.leather?.uLeatherRelief, uniforms.leather?.uLeatherContrast, uniforms.hair.uHairEnable, uniforms.eyes?.uEyeWhites].filter((u) => !!u)
  const full = parts.map((u) => u.value)
  return {
    ...uniforms,
    show(on) {
      for (const [i, u] of parts.entries()) u.value = on ? full[i] : 0
      for (const s of strands) s.visible = on
    },
  }
}

// The body is the tallest thing modelled, whichever way up its own space is.
export function metresPerUnit(meshes: THREE.Mesh[], height: number) {
  const tall = Math.max(
    ...meshes.map((mesh) => {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
      return Math.max(...(mesh.geometry.boundingBox as THREE.Box3).getSize(new THREE.Vector3()).toArray())
    })
  )
  return height / Math.max(tall, 1e-3)
}
