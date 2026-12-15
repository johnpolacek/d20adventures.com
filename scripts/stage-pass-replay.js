// CDP-only diagnostic for frozen shots. Metal can report overlapping elapsed
// intervals. Submit one pass per animation frame and poll on later frames.
// Keep the real targets, camera and resolved inputs from the settled frame.
window.stagePassReplay = async () => {
  const s = window.__stage, p = s.pipeline, r = s.renderer, gl = r.getContext()
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2")
  if (!ext || !p.timer) return null
  const tick = () => new Promise(resolve => requestAnimationFrame(resolve))
  const result = {}
  const maps = new Set()
  s.scene.traverse(obj => {
    for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      for (const slot of ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap"]) {
        const tex = m?.[slot]
        if (!tex?.isCompressedTexture) continue
        if (tex.colorSpace !== (slot === "map" ? "srgb" : "")) throw Error("Wrong color space for " + slot)
        maps.add(tex)
      }
    }
  })
  const measure = async (name, draw) => {
    const samples = []
    for (let i = 0; i < 6 && samples.length < 3; i++) {
      await tick()
      const q = gl.createQuery()
      try {
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
        try { draw() } finally { gl.endQuery(ext.TIME_ELAPSED_EXT) }
        await tick()
        await tick()
        while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
          if (gl.isContextLost()) throw Error("Context lost during " + name)
          await tick()
        }
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) samples.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)
      } finally {
        gl.deleteQuery(q)
      }
    }
    if (samples.length !== 3) throw Error("Disjoint GPU samples for " + name)
    result[name] = samples.sort((a, b) => a - b)[1]
  }
  s.pause()
  const c = p.composer, target = r.getRenderTarget(), clear = r.autoClear
  const sky = s.sky, visible = sky.visible, render = p.sceneRender, paused = p.timer.paused
  const rooms = s.roomVisibility
  p.timer.paused = true
  try {
    // The shadow cache is frozen. Report the live cache reading separately.
    result.shadow = s.gpuTimings().shadow
    if (s.mirror && s.shared.mirrorOn.value) {
      const throttle = s.mirror.throttle
      s.mirror.setThrottle(1)
      try { await measure("mirror", () => s.mirror.render(s.camera)) }
      finally { s.mirror.setThrottle(throttle) }
    }
    rooms?.begin(s.camera)
    const scene = () => p.scenePass.render(r, c.renderTarget1, c.renderTarget2, 0, false)
    // Keep soft cards out of the main draw, then replay just the depth
    // copy and the layer against the resolved depth left by that draw.
    let soft = false
    sky.visible = false
    p.sceneRender = (...args) => {
      render(...args)
      soft = p.vfxHidden.length > 0
      for (const mesh of p.vfxHidden) mesh.visible = true
      p.vfxHidden.length = 0
    }
    await measure("scene", scene)
    sky.visible = visible
    if (visible) {
      r.setRenderTarget(p.sceneTarget)
      r.autoClear = false
      // The legacy sky sees clear depth. The late sky sees the set's depth.
      if (sky.renderOrder < 0) r.clearDepth()
      await measure("sky", () => r.render(sky, s.camera))
      r.autoClear = clear
    }
    p.sceneRender = render
    scene()
    if (soft) {
      p.sceneRender = () => {}
      await measure("softVfx", scene)
      p.sceneRender = render
    }
    // Rebuild the normal inputs after the isolated draws. Each swapped
    // buffer must remain the next pass's input until its last sample.
    scene()
    let write = c.renderTarget1, read = c.renderTarget2
    const names = new Map([[p.focus, "focus"], [p.gtao, "gtao"], [p.bloom, "bloom"],
      [p.output, "output"], [p.fxaa, "aa"], [p.smaa, "aa"], [p.paint, "paint"], [p.impact, "impact"]])
    for (const pass of c.passes) {
      if (!pass.enabled || pass === p.scenePass || (pass === p.focus && !pass.willRun())) continue
      const source = pass.colorSource
      await measure(names.get(pass), () => {
        if (source) pass.colorSource = source
        pass.render(r, write, read, 0, false)
      })
      if (pass.needsSwap) [write, read] = [read, write]
    }
    return { gpuMs: result, compressedMaps: maps.size }
  } finally {
    p.sceneRender = render
    sky.visible = visible
    rooms?.end()
    r.autoClear = clear
    r.setRenderTarget(target)
    p.timer.paused = paused
    s.resume()
  }
}
