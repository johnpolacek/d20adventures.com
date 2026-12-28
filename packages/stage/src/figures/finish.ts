import * as THREE from "three"
import { createHairUniforms, type HairUniforms, patchHairShader } from "./hair"
import { createWeaveUniforms, patchWeave, sizeWeave, type Weave, type WeaveUniforms } from "./weave"

// What a figure's cloth, metal and hair are finished with, over its own texture. It belongs to the figure, so it shows
// wherever the figure does: in every scene, on its page in the Asset Library and on the hero pedestal.
export interface FigureFinish {
  weave?: Weave
  metal?: Metal
  hair?: Strands
}

// Metal cut by its own painting. A generated figure has no relief map, so its mail, rivets and engraving are flat paint.
// The light parts are taken to stand over the dark ones, which gives them edges the sun can catch.
export interface Metal {
  // How deep the painting is cut, 0 to 1.
  relief: number
  // How far dark metal is darkened and light metal kept, 0 to 1.
  contrast: number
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
    weave: { color: NAVY, thread: 4, strength: 0.8 },
    metal: { relief: 0.35, contrast: 0.6 },
    hair: { width: 2, strength: 0.8 },
  },
  "lyra-scholar": {
    weave: { color: "#2b2942", thread: 4, strength: 1 },
    hair: { width: 2, strength: 0.8 },
  },
}

/** The finish of the figure a model file belongs to, by the folder it is in. */
export function finishOf(path: string): FigureFinish | undefined {
  const name = /\/asset-library\/characters\/([a-z0-9-]+)(?:\/|$)/.exec(path)?.[1]
  return name && Object.hasOwn(FINISHES, name) ? FINISHES[name] : undefined
}

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }

export interface FinishUniforms {
  weave?: WeaveUniforms
  metal?: { uMetalRelief: { value: number }; uMetalContrast: { value: number } }
  hair: HairUniforms
}

export function createFinishUniforms(finish: FigureFinish | undefined): FinishUniforms {
  return {
    ...(finish?.weave ? { weave: createWeaveUniforms(finish.weave) } : {}),
    ...(finish?.metal ? { metal: { uMetalRelief: { value: finish.metal.relief }, uMetalContrast: { value: finish.metal.contrast } } } : {}),
    // Strands break the shine up, so it is narrower and the hollows between locks are deeper.
    hair: createHairUniforms(finish?.hair ? { strands: finish.hair.strength, specSharpness: 90, cavityAO: 0.9, fiberDetail: 1 } : {}),
  }
}

// `metres` is how much of the world one unit of the model's own space covers.
export function sizeFinish(uniforms: FinishUniforms, finish: FigureFinish | undefined, metres: number) {
  if (uniforms.weave && finish?.weave) sizeWeave(uniforms.weave, finish.weave, metres)
  if (finish?.hair) uniforms.hair.uHairStrandFreq.value = (metres * 1000) / finish.hair.width
}

/** Shaders differ by what is patched in, so each needs its own key. */
export const finishKey = (u: FinishUniforms, hair: boolean) => `${hair ? "-hair" : ""}${u.weave ? "-weave" : ""}${u.metal ? "-metal" : ""}`

export function patchFinish(s: Shader, u: FinishUniforms, hair: boolean) {
  if (hair) patchHairShader(s, u.hair)
  if (u.weave) patchWeave(s, u.weave)
  if (u.metal) patchMetal(s, u.metal)
}

function patchMetal(s: Shader, uniforms: NonNullable<FinishUniforms["metal"]>) {
  Object.assign(s.uniforms, uniforms)
  s.fragmentShader = s.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform float uMetalRelief;\nuniform float uMetalContrast;")
    // Before anything is lit, and after the figure's own normal is known.
    .replace(
      "#include <emissivemap_fragment>",
      /* glsl */ `#ifdef USE_MAP
{
  float mAmount = smoothstep(0.12, 0.4, metalnessFactor);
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
    float mSteep = uMetalRelief * mAmount * 6.0 * (1.0 - smoothstep(0.002, 0.008, mLong));
    if (abs(mDet) > 1e-12) normal = normalize(normal + mSlope / abs(mDet) * mSteep);
    float mTone = smoothstep(0.12, 0.62, mHere);
    diffuseColor.rgb *= mix(1.0, mix(0.32, 1.12, mTone), mAmount * uMetalContrast);
    roughnessFactor = clamp(roughnessFactor + (0.5 - mTone) * 0.3 * mAmount * uMetalContrast, 0.3, 1.0);
  }
}
#endif
#include <emissivemap_fragment>`
    )
}

/**
 * Finishes a figure loaded outside the stage, keeping whatever its materials already do as they compile. `height` is
 * how tall it stands, in metres. The hair is left to `applyFigureHair`, which takes the uniforms this gives back.
 */
export function applyFinish(root: THREE.Object3D, path: string, height: number): FinishUniforms | null {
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
        patchFinish(s, uniforms, false)
      }
      mat.customProgramCacheKey = () => `${key()}|finish${finishKey(uniforms, false)}`
      mat.needsUpdate = true
    }
  })
  sizeFinish(uniforms, finish, metresPerUnit(meshes, height))
  return uniforms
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
