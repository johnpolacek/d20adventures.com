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

/** Layer bit reserved for dynamic shadow casters so live passes skip static set geometry. */
export const SHADOW_MOVING_LAYER = 31

export type ShadowCacheMode = "off" | "static" | "dynamic"

export interface ShadowCacheStats {
  readonly staticBakes: number
  readonly livePasses: number
  readonly blits: number
}

export interface ShadowCache {
  /** Registers a directional or spot shadow light whose static map should be cached across frames. */
  attach(light: THREE.DirectionalLight | THREE.SpotLight): void
  /** Registers a subtree whose shadow-casting meshes move (figures, standees, crowd, props, VFX). */
  addMovingRoot(root: THREE.Object3D): void
  /** Removes a previously registered moving subtree. */
  removeMovingRoot(root: THREE.Object3D): void
  /** Marks all cached static shadow maps stale so the next render re-bakes them. */
  invalidate(light?: THREE.DirectionalLight | THREE.SpotLight): void
  /** Switches caching mode at runtime (`dynamic` = static bake + live movers, `static` = static only, `off` = pass-through). */
  setMode(mode: ShadowCacheMode): void
  /** Optional hooks invoked immediately before and after a static shadow map bake (e.g. to un-cull static crowd shadows). */
  setStaticHooks(before: (() => void) | null, after: (() => void) | null): void
  /** When true and `live` is already populated with a fresh static map, reuses `live` without blitting or re-rendering movers. */
  setLiveFrozen(frozen: boolean): void
  readonly mode: ShadowCacheMode
  stats(): ShadowCacheStats
  dispose(): void
}

type CachedLight = THREE.DirectionalLight | THREE.SpotLight

interface LightMaps {
  still: THREE.RenderTarget | null
  live: THREE.RenderTarget | null
  dirty: boolean
  sizeKey: string
  poseKey: string
}

function sizeKeyOf(light: CachedLight): string {
  return `${light.shadow.mapSize.x}x${light.shadow.mapSize.y}`
}

function poseKeyOf(light: CachedLight): string {
  const p = light.position
  const t = light.target.position
  const cam = light.shadow.camera
  // A spot's camera.far is derived during rendering. Key the projection by
  // its inputs so a changed cone rebakes once, and never for an intensity fade.
  const projection =
    cam instanceof THREE.OrthographicCamera
      ? `${cam.left.toFixed(3)},${cam.right.toFixed(3)},${cam.top.toFixed(3)},${cam.bottom.toFixed(3)},${cam.near.toFixed(3)},${cam.far.toFixed(3)}`
      : light instanceof THREE.SpotLight
        ? `${cam.near},${light.distance || cam.far},${light.angle},${light.shadow.focus},${light.shadow.aspect}`
        : `${cam.near},${cam.far}`
  return `${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}|${t.x.toFixed(3)},${t.y.toFixed(3)},${t.z.toFixed(3)}|${projection}`
}

/**
 * A spot's shadow map is a square round its cone, as deep all over as the light reaches at the middle. Whoever stands in
 * the corners, out of the cone or past its reach, is in no light of it and shades nobody, so they are left out of the map.
 */
export function cullToLight(light: THREE.SpotLight): void {
  const frustum = light.shadow.getFrustum()
  const apex = new THREE.Vector3()
  const axis = new THREE.Vector3()
  const to = new THREE.Vector3()
  const square = frustum.intersectsSphere
  frustum.intersectsSphere = (sphere: THREE.Sphere): boolean => {
    if (!square.call(frustum, sphere)) return false
    apex.setFromMatrixPosition(light.matrixWorld)
    axis.setFromMatrixPosition(light.target.matrixWorld).sub(apex).normalize()
    to.subVectors(sphere.center, apex)
    if (light.distance > 0 && to.length() - sphere.radius > light.distance) return false
    if (light.angle >= Math.PI / 2) return true
    const along = to.dot(axis)
    const aside = Math.sqrt(Math.max(0, to.lengthSq() - along * along))
    return aside * Math.cos(light.angle) - along * Math.sin(light.angle) <= sphere.radius
  }
}

function disposeTarget(rt: THREE.RenderTarget | null): void {
  if (!rt) return
  rt.depthTexture?.dispose()
  rt.dispose()
}

function supportsBlit(renderer: THREE.WebGLRenderer): boolean {
  const gl = renderer.getContext() as Partial<WebGL2RenderingContext> | null | undefined
  return Boolean(gl && typeof gl.blitFramebuffer === "function" && typeof gl.createFramebuffer === "function")
}

/**
 * Caches static shadow maps across frames for attached lights: bakes static set geometry once into a `still`
 * depth target, then blits `still` into `live` each frame and renders only dynamic subtrees (`SHADOW_MOVING_LAYER`).
 * Falls back transparently to stock Three.js shadow rendering when WebGL2 framebuffer blitting is unavailable.
 */
export function createShadowCache(renderer: THREE.WebGLRenderer, initialMode: ShadowCacheMode = "dynamic"): ShadowCache {
  const maps = new Map<CachedLight, LightMaps>()
  const movingRoots = new Set<THREE.Object3D>()
  const movingEye = new THREE.PerspectiveCamera()
  movingEye.layers.set(SHADOW_MOVING_LAYER)

  const originalRender = renderer.shadowMap.render
  const canBlit = supportsBlit(renderer)

  let mode: ShadowCacheMode = initialMode
  let disposed = false
  let liveFrozen = false
  let beforeStaticBake: (() => void) | null = null
  let afterStaticBake: (() => void) | null = null
  let readFBO: WebGLFramebuffer | null = null
  let drawFBO: WebGLFramebuffer | null = null
  let staticBakes = 0
  let livePasses = 0
  let blits = 0

  const tagMovingLayers = (): void => {
    for (const root of movingRoots) {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh && !obj.layers.isEnabled(SHADOW_MOVING_LAYER)) {
          obj.layers.enable(SHADOW_MOVING_LAYER)
        }
      })
    }
  }

  const restoreStill = (liveLights: readonly CachedLight[]): boolean => {
    if (!canBlit) return false
    const live = renderer.getRenderTarget()
    if (!live?.depthTexture) return false
    const light = liveLights.find((l) => l.shadow.map === live)
    const entry = light ? maps.get(light) : undefined
    const still = entry?.still
    if (!still?.depthTexture) return false
    if (still.width !== live.width || still.height !== live.height) return false

    const gl = renderer.getContext() as WebGL2RenderingContext
    const stillProps = renderer.properties.get(still.depthTexture) as Record<string, WebGLTexture | undefined> | undefined
    const liveProps = renderer.properties.get(live.depthTexture) as Record<string, WebGLTexture | undefined> | undefined
    const stillTex = stillProps?.__webglTexture
    const liveTex = liveProps?.__webglTexture
    if (!stillTex || !liveTex) return false

    readFBO ??= gl.createFramebuffer()
    drawFBO ??= gl.createFramebuffer()
    if (!readFBO || !drawFBO) return false

    const state = renderer.state as unknown as { bindFramebuffer(target: number, fb: WebGLFramebuffer | null): void }
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, readFBO)
    gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, stillTex, 0)
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, drawFBO)
    gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, liveTex, 0)
    gl.blitFramebuffer(0, 0, still.width, still.height, 0, 0, live.width, live.height, gl.DEPTH_BUFFER_BIT, gl.NEAREST)
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
    renderer.setRenderTarget(live)
    blits++
    return true
  }

  const renderInto = (lights: CachedLight[], which: "still" | "live", scene: THREE.Scene, camera: THREE.Camera): void => {
    for (const light of lights) {
      const entry = maps.get(light)!
      light.shadow.map = entry[which]
      light.shadow.needsUpdate = true
    }
    originalRender.call(renderer.shadowMap, lights, scene, camera)
    for (const light of lights) {
      const entry = maps.get(light)!
      entry[which] = light.shadow.map
    }
  }

  // Straight through, with the casters that only the moving pass would see (figures/shadow-body.ts).
  const renderWhole = (lights: THREE.Light[], scene: THREE.Scene, camera: THREE.Camera): void => {
    const mask = camera.layers.mask
    camera.layers.enable(SHADOW_MOVING_LAYER)
    try {
      originalRender.call(renderer.shadowMap, lights, scene, camera)
    } finally {
      camera.layers.mask = mask
    }
  }

  const cachedRender = (lights: THREE.Light[], scene: THREE.Scene, camera: THREE.Camera): void => {
    if (disposed || mode === "off" || !renderer.shadowMap.enabled || lights.length === 0 || !canBlit) {
      renderWhole(lights, scene, camera)
      return
    }

    const managed: CachedLight[] = []
    const other: THREE.Light[] = []
    for (const light of lights) {
      if (maps.has(light as CachedLight)) managed.push(light as CachedLight)
      else other.push(light)
    }

    if (other.length > 0) {
      renderWhole(other, scene, camera)
    }
    if (managed.length === 0) return

    const toBake: CachedLight[] = []
    for (const light of managed) {
      const entry = maps.get(light)!
      const nextSize = sizeKeyOf(light)
      const nextPose = poseKeyOf(light)
      if (entry.sizeKey !== nextSize) {
        disposeTarget(entry.still)
        disposeTarget(entry.live)
        entry.still = null
        entry.live = null
        light.shadow.map = null
        entry.sizeKey = nextSize
        entry.dirty = true
      }
      if (entry.poseKey !== nextPose || !entry.still) {
        entry.poseKey = nextPose
        entry.dirty = true
      }
      if (entry.dirty) toBake.push(light)
    }

    if (toBake.length > 0) {
      const hidden: [THREE.Object3D, boolean][] = []
      for (const root of movingRoots) {
        hidden.push([root, root.visible])
        root.visible = false
      }
      beforeStaticBake?.()
      try {
        renderInto(toBake, "still", scene, camera)
        for (const light of toBake) maps.get(light)!.dirty = false
        staticBakes += toBake.length
      } finally {
        afterStaticBake?.()
        for (const [root, was] of hidden) root.visible = was
      }
    }

    if (mode === "static" || movingRoots.size === 0) {
      for (const light of managed) {
        light.shadow.map = maps.get(light)!.still
      }
      return
    }

    if (liveFrozen && toBake.length === 0 && managed.every((l) => maps.get(l)!.live !== null)) {
      for (const light of managed) {
        light.shadow.map = maps.get(light)!.live
      }
      return
    }

    tagMovingLayers()
    // Three clears each shadow target before drawing into it; intercept `clear` to blit `still` depth into `live`.
    const origClear = renderer.clear
    renderer.clear = (...args: Parameters<THREE.WebGLRenderer["clear"]>): void => {
      if (!restoreStill(managed)) {
        origClear.apply(renderer, args)
      }
    }
    try {
      renderInto(managed, "live", scene, movingEye)
      livePasses += managed.length
    } finally {
      renderer.clear = origClear
    }
  }

  renderer.shadowMap.render = cachedRender

  return {
    get mode(): ShadowCacheMode {
      return mode
    },
    attach(light: CachedLight): void {
      if (maps.has(light)) return
      if (light instanceof THREE.SpotLight) cullToLight(light)
      maps.set(light, {
        still: null,
        live: null,
        dirty: true,
        sizeKey: sizeKeyOf(light),
        poseKey: poseKeyOf(light),
      })
    },
    addMovingRoot(root: THREE.Object3D): void {
      movingRoots.add(root)
    },
    removeMovingRoot(root: THREE.Object3D): void {
      movingRoots.delete(root)
    },
    invalidate(light?: CachedLight): void {
      if (light) {
        const entry = maps.get(light)
        if (entry) entry.dirty = true
        return
      }
      for (const entry of maps.values()) entry.dirty = true
    },
    setMode(next: ShadowCacheMode): void {
      if (mode === next) return
      mode = next
      if (next === "off") {
        for (const [light, entry] of maps) {
          if (light.shadow.map === entry.still || light.shadow.map === entry.live) light.shadow.map = null
          disposeTarget(entry.still)
          disposeTarget(entry.live)
          entry.still = null
          entry.live = null
          entry.dirty = true
        }
      } else {
        for (const entry of maps.values()) entry.dirty = true
      }
    },
    setStaticHooks(before: (() => void) | null, after: (() => void) | null): void {
      beforeStaticBake = before
      afterStaticBake = after
    },
    setLiveFrozen(frozen: boolean): void {
      liveFrozen = frozen
    },
    stats(): ShadowCacheStats {
      return { staticBakes, livePasses, blits }
    },
    dispose(): void {
      if (disposed) return
      disposed = true
      if (renderer.shadowMap.render === cachedRender) {
        renderer.shadowMap.render = originalRender
      }
      for (const [light, entry] of maps) {
        if (light.shadow.map === entry.still || light.shadow.map === entry.live) light.shadow.map = null
        disposeTarget(entry.still)
        disposeTarget(entry.live)
      }
      maps.clear()
      movingRoots.clear()
      if (canBlit) {
        const gl = renderer.getContext() as WebGL2RenderingContext
        if (readFBO) gl.deleteFramebuffer(readFBO)
        if (drawFBO) gl.deleteFramebuffer(drawFBO)
      }
      readFBO = null
      drawFBO = null
    },
  }
}
