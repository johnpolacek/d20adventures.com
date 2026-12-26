/*
 * Adapted from ArcDirector (https://github.com/danielsig/ArcDirector)
 * MIT License — Copyright (c) Daniel Sigurdsson
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import * as THREE from "three"

/** Maximum character capsules evaluated per lit pixel, nearest the camera first. */
export const MAX_SHADOW_CAPSULES = 16
/** Capsule radius per metre of body height. */
const RADIUS_PER_HEIGHT = 0.14
/** Penumbra sharpness: higher is crisper. */
const SOFTNESS = 4
/** Capsule radii a capsule leans toward each light along the ground so shadows ground the feet. */
const TOWARD_LIGHT = 1
/** Capsule radii between feet and capsule bottom so it never clips the floor it stands on. */
const FOOT_LIFT = 0.75
/** Maximum vertical stretch per unit lean (capped for nearly overhead lights). */
const MAX_STRETCH = 2
/** Capsule radii from its axis that count as self-body on skinned meshes (avoids self-darkening). */
const SELF_REACH = 2

const COMMON_GLSL = /* glsl */ `
uniform int uCapsuleCount;
uniform vec4 uCapsuleBounds;
uniform vec4 uCapsuleA[${MAX_SHADOW_CAPSULES}];
uniform vec3 uCapsuleB[${MAX_SHADOW_CAPSULES}];
uniform vec4 uCapsuleSphere[${MAX_SHADOW_CAPSULES}];

// Inigo Quilez analytical soft capsule occlusion for directional and point lights.
float capsuleShadow(vec3 p, vec3 l, float far) {
	// Exact ray-cone early reject against the bounding sphere of all active capsules.
	vec3 toB = uCapsuleBounds.xyz - p;
	float tB = clamp(dot(toB, l), 0.0, far);
	vec3 perpB = toB - l * tB;
	float rB = uCapsuleBounds.w + tB * ${(0.52 / SOFTNESS).toFixed(4)};
	if (dot(perpB, perpB) > rB * rB) {
		return 1.0;
	}
	float lit = 1.0;
	for (int i = 0; i < ${MAX_SHADOW_CAPSULES}; i++) {
		if (i >= uCapsuleCount) {
			break;
		}
		vec3 toC = uCapsuleSphere[i].xyz - p;
		float tC = clamp(dot(toC, l), 0.0, far);
		vec3 perpC = toC - l * tC;
		float rC = uCapsuleSphere[i].w + tC * ${(0.52 / SOFTNESS).toFixed(4)};
		if (dot(perpC, perpC) > rC * rC) {
			continue;
		}
		float r = uCapsuleA[i].w;
		vec3 ba = uCapsuleB[i] - uCapsuleA[i].xyz;
		float baba = dot(ba, ba);
		if (baba < 1e-6) {
			continue;
		}
		#ifdef CAPSULE_SKINNED
			vec3 body = p - uCapsuleA[i].xyz;
			if (length(body - ba * clamp(dot(body, ba) / baba, 0.0, 1.0)) < r * ${SELF_REACH.toFixed(1)}) {
				continue;
			}
		#endif
		float lenBa = sqrt(baba);
		float rise = dot(l, ba) / lenBa;
		vec3 across = l - ba * (rise / lenBa);
		float level = max(length(across), 1e-3);
		float lean = r * ${TOWARD_LIGHT.toFixed(2)};
		vec3 a = uCapsuleA[i].xyz + across * (lean / level);
		ba *= 1.0 + lean * clamp(rise / level, 0.0, ${MAX_STRETCH.toFixed(1)}) / lenBa;
		baba = dot(ba, ba);
		vec3 oa = p - a;
		float oaba = dot(oa, ba);
		if (length(oa - ba * clamp(oaba / baba, 0.0, 1.0)) < r) {
			continue;
		}
		float oal = dot(oa, l);
		float bal = dot(ba, l);
		vec2 th = vec2(bal * oaba - oal * baba, oaba - bal * oal) / max(baba - bal * bal, 1e-4);
		th.x = max(th.x, 1e-4);
		if (th.x > far) {
			continue;
		}
		float d = length(a + ba * clamp(th.y, 0.0, 1.0) - p - l * th.x) - r;
		float s = clamp(${SOFTNESS.toFixed(1)} * d / th.x + 0.5, 0.0, 1.0);
		lit = min(lit, s * s * (3.0 - 2.0 * s));
	}
	return lit;
}
`

const POINT_ANCHOR = "getPointLightInfo( pointLight, geometryPosition, directLight );"
const DIR_ANCHOR = "getDirectionalLightInfo( directionalLight, directLight );"
const DIR_SHADOW_BLOCK =
  "directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\t#endif"

// Three writes its lamp loop out once per lamp, so the capsule test and the BRDF were in the shader a dozen times over. Metal
// compiles a shader that long badly, and it could run at half speed. This is one loop with the same sums, which passes over
// the lamps that are off or out of reach. A lamp with a shadow map keeps Three's own loop, since its map needs a fixed index.
const POINT_LOOP = /#pragma unroll_loop_start\s*for \( int i = 0; i < NUM_POINT_LIGHTS; i \+\+ \) \{[\s\S]*?#pragma unroll_loop_end/
const LAMP_LOOP = `for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
	pointLight = pointLights[ i ];
	vec3 toLamp = pointLight.position - geometryPosition;
	float lampSq = dot( toLamp, toLamp );
	if ( pointLight.color == vec3( 0.0 ) || ( pointLight.distance > 0.0 && lampSq >= pointLight.distance * pointLight.distance ) ) continue;
	getPointLightInfo( pointLight, geometryPosition, directLight );
	if ( uCapsuleCount > 0 && dot( geometryNormal, directLight.direction ) > 0.0 && max( directLight.color.r, max( directLight.color.g, directLight.color.b ) ) > 0.01 ) directLight.color *= capsuleShadow( geometryPosition, directLight.direction, sqrt( lampSq ) );
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}`

/**
 * Builds a material-scoped replacement for `#include <lights_fragment_begin>` without mutating Three's global ShaderChunk.
 * Returns null if Three's light chunk changed in an incompatible way.
 */
export function buildCapsuleLightsChunk(source: string = THREE.ShaderChunk.lights_fragment_begin): string | null {
  if (!source.includes(POINT_ANCHOR) || !source.includes(DIR_ANCHOR)) return null
  // The local lights in an interior cover only a fraction of the frame.
  // Skip the BRDF outside their reach, and the PCF reads on unlit backs.
  const local = source
    .replace("( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap", "( directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) ? getShadow( spotShadowMap")
    .replaceAll("RE_Direct( directLight,", "#if NUM_SPOT_LIGHTS > 0 && defined( STANDARD )\n if ( directLight.visible )\n #endif\n RE_Direct( directLight,")
  const lamp = local.replace(
    POINT_ANCHOR,
    `${POINT_ANCHOR}\n\t\tif ( directLight.visible && uCapsuleCount > 0 && dot( geometryNormal, directLight.direction ) > 0.0 && max( directLight.color.r, max( directLight.color.g, directLight.color.b ) ) > 0.01 ) directLight.color *= capsuleShadow( geometryPosition, directLight.direction, distance( pointLight.position, geometryPosition ) );`
  )
  const out = lamp.replace(POINT_LOOP, (unrolled) => `#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0\n${unrolled}\n#else\n${LAMP_LOOP}\n#endif`)
  const dirCap = `\t\tif ( uCapsuleCount > 0 && dot( geometryNormal, directLight.direction ) > 0.0 && max( directLight.color.r, max( directLight.color.g, directLight.color.b ) ) > 0.005 ) directLight.color *= capsuleShadow( geometryPosition, directLight.direction, 1e4 );`
  if (out.includes(DIR_SHADOW_BLOCK)) {
    return out.replace(
      DIR_SHADOW_BLOCK,
      `directLight.color *= ( directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\t#endif\n${dirCap}`
    )
  }
  return out.replace(DIR_ANCHOR, `${DIR_ANCHOR}\n${dirCap}`)
}

export interface CapsuleUniforms {
  uCapsuleCount: { value: number }
  uCapsuleBounds: { value: THREE.Vector4 }
  uCapsuleA: { value: THREE.Vector4[] }
  uCapsuleB: { value: THREE.Vector3[] }
  uCapsuleSphere: { value: THREE.Vector4[] }
}

export interface CapsuleShadows {
  readonly uniforms: CapsuleUniforms
  readonly count: number
  /** Patches one material's `onBeforeCompile` / `customProgramCacheKey` idempotently, preserving existing shader patches. */
  patch(material: THREE.Material): boolean
  /** Patches every eligible lit material under `root`. */
  patchTree(root: THREE.Object3D): number
  /** Computes up to 16 view-space body capsules from visible `SkinnedMesh`es (or world boxes) nearest `camera`. */
  update(casters: readonly THREE.Object3D[], camera: THREE.Camera): number
  /** Clears all capsules (`uCapsuleCount = 0`). */
  clear(): void
}

function isLitMaterial(material: THREE.Material): boolean {
  return (
    material instanceof THREE.MeshStandardMaterial ||
    material instanceof THREE.MeshPhysicalMaterial ||
    material instanceof THREE.MeshLambertMaterial ||
    material instanceof THREE.MeshPhongMaterial ||
    material instanceof THREE.MeshToonMaterial
  )
}

/**
 * Creates a stage-scoped analytical capsule shadow system. Each instance owns its own uniform arrays and patches
 * materials individually (chaining `onBeforeCompile` and `customProgramCacheKey`, never mutating global `THREE.ShaderChunk`).
 */
export function createCapsuleShadows(): CapsuleShadows {
  const uniforms: CapsuleUniforms = {
    uCapsuleCount: { value: 0 },
    uCapsuleBounds: { value: new THREE.Vector4() },
    uCapsuleA: { value: Array.from({ length: MAX_SHADOW_CAPSULES }, () => new THREE.Vector4()) },
    uCapsuleB: { value: Array.from({ length: MAX_SHADOW_CAPSULES }, () => new THREE.Vector3()) },
    uCapsuleSphere: { value: Array.from({ length: MAX_SHADOW_CAPSULES }, () => new THREE.Vector4()) },
  }
  const patched = new WeakSet<THREE.Material>()
  const lightsChunk = buildCapsuleLightsChunk()
  const eye = new THREE.Vector3()
  const center = new THREE.Vector3()
  const ptA = new THREE.Vector3()
  const ptB = new THREE.Vector3()
  const bodies = new Map<THREE.Object3D, THREE.Box3>()
  const boxPool: THREE.Box3[] = []
  const tmpBox = new THREE.Box3()
  const nearest: THREE.Box3[] = []
  const projScreenMatrix = new THREE.Matrix4()
  const frustum = new THREE.Frustum()
  const cullSphere = new THREE.Sphere()
  const byEyeDist = (a: THREE.Box3, b: THREE.Box3) => a.distanceToPoint(eye) - b.distanceToPoint(eye)

  const patch = (material: THREE.Material): boolean => {
    if (!lightsChunk || patched.has(material) || !isLitMaterial(material)) return false
    patched.add(material)
    const prevCompile = material.onBeforeCompile
    const hasCustomKey = material.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey
    const prevKey = hasCustomKey ? material.customProgramCacheKey.bind(material) : null
    const prevSource = hasCustomKey || prevCompile === THREE.Material.prototype.onBeforeCompile ? "" : prevCompile.toString()
    material.onBeforeCompile = (shader, renderer) => {
      prevCompile.call(material, shader, renderer)
      if (!shader.fragmentShader.includes("#include <lights_fragment_begin>")) return
      Object.assign(shader.uniforms, uniforms)
      const skinDefine = (shader as unknown as { skinning?: boolean }).skinning ? "#define CAPSULE_SKINNED\n" : ""
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${skinDefine}${COMMON_GLSL}`)
        .replace("#include <lights_fragment_begin>", lightsChunk)
    }
    material.customProgramCacheKey = () => `${prevKey ? prevKey() : prevSource}|caps`
    material.needsUpdate = true
    return true
  }

  const patchTree = (root: THREE.Object3D): number => {
    let n = 0
    root.traverse((obj) => {
      const mat = (obj as THREE.Mesh).material
      if (!mat) return
      if (Array.isArray(mat)) {
        for (const m of mat) if (patch(m)) n++
      } else if (patch(mat)) {
        n++
      }
    })
    return n
  }

  const update = (casters: readonly THREE.Object3D[], camera: THREE.Camera): number => {
    bodies.clear()
    let poolIndex = 0
    for (const obj of casters) {
      if (!obj.visible) continue
      const mesh = obj as THREE.SkinnedMesh
      if (!mesh.isSkinnedMesh) continue
      mesh.updateWorldMatrix(true, false)
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
      if (!mesh.geometry.boundingBox) continue
      tmpBox.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld)
      const body = mesh.skeleton?.bones?.[0] ?? mesh
      const seen = bodies.get(body)
      if (seen) {
        seen.union(tmpBox)
      } else {
        const pooled = boxPool[poolIndex] ?? (boxPool[poolIndex] = new THREE.Box3())
        poolIndex++
        pooled.copy(tmpBox)
        bodies.set(body, pooled)
      }
    }

    if (bodies.size === 0) {
      uniforms.uCapsuleCount.value = 0
      return 0
    }

    camera.updateWorldMatrix(true, false)
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
    camera.getWorldPosition(eye)
    projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(projScreenMatrix)
    nearest.length = 0
    for (const box of bodies.values()) {
      box.getCenter(center)
      const h = Math.max(0.2, box.max.y - box.min.y)
      // Conservative shadow-reach sphere (6× figure height ≈ 10+ m) so off-screen figures whose shadow cannot reach the viewport are skipped.
      cullSphere.set(center, h * 6.0)
      if (frustum.intersectsSphere(cullSphere)) nearest.push(box)
    }
    if (nearest.length === 0) {
      uniforms.uCapsuleCount.value = 0
      return 0
    }
    nearest.sort(byEyeDist)
    const count = Math.min(nearest.length, MAX_SHADOW_CAPSULES)

    let minX = Infinity
    let minY = Infinity
    let minZ = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    let maxZ = -Infinity

    for (let i = 0; i < count; i++) {
      const box = nearest[i]
      const height = Math.max(0.2, box.max.y - box.min.y)
      const r = height * RADIUS_PER_HEIGHT
      box.getCenter(center)
      ptA.set(center.x, box.min.y + r * (1 + FOOT_LIFT), center.z).applyMatrix4(camera.matrixWorldInverse)
      ptB.set(center.x, Math.max(box.min.y + r * (1.2 + FOOT_LIFT), box.max.y - r), center.z).applyMatrix4(camera.matrixWorldInverse)
      uniforms.uCapsuleA.value[i].set(ptA.x, ptA.y, ptA.z, r)
      uniforms.uCapsuleB.value[i].copy(ptB)
      const mx = 0.5 * (ptA.x + ptB.x)
      const my = 0.5 * (ptA.y + ptB.y)
      const mz = 0.5 * (ptA.z + ptB.z)
      const halfLen = 0.5 * ptA.distanceTo(ptB)
      // Exact conservative sphere enclosing the leaned & stretched capsule plus its radius.
      const boundR = halfLen + r * (1 + TOWARD_LIGHT + 0.5 * MAX_STRETCH) + r + 0.05
      uniforms.uCapsuleSphere.value[i].set(mx, my, mz, boundR)
      if (mx < minX) minX = mx
      if (my < minY) minY = my
      if (mz < minZ) minZ = mz
      if (mx > maxX) maxX = mx
      if (my > maxY) maxY = my
      if (mz > maxZ) maxZ = mz
    }

    const bx = 0.5 * (minX + maxX)
    const by = 0.5 * (minY + maxY)
    const bz = 0.5 * (minZ + maxZ)
    let clusterR = 0
    for (let i = 0; i < count; i++) {
      const s = uniforms.uCapsuleSphere.value[i]
      const d = Math.hypot(s.x - bx, s.y - by, s.z - bz) + s.w
      if (d > clusterR) clusterR = d
    }
    uniforms.uCapsuleBounds.value.set(bx, by, bz, clusterR)
    uniforms.uCapsuleCount.value = count
    return count
  }

  return {
    uniforms,
    get count(): number {
      return uniforms.uCapsuleCount.value
    },
    patch,
    patchTree,
    update,
    clear(): void {
      uniforms.uCapsuleCount.value = 0
    },
  }
}
