export type GpuPass = "post" | "shadow" | "mirror" | "scene" | "sky" | "softVfx" | "focus" | "gtao" | "bloom" | "output" | "aa" | "paint" | "impact"
export type GpuTimes = Partial<Record<GpuPass, number>>
type Extension = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }
type Frame = { queries: WebGLQuery[]; names: GpuPass[]; at: number }

// TIME_ELAPSED cannot nest. Switch segments around shadow and sky draws,
// then add the separated pieces of the main pass back together per frame.
export class GpuTimer {
  private ring: Frame[] = Array.from({ length: 4 }, () => ({ queries: [], names: [], at: -1 }))
  private frame = 0
  private current?: Frame
  private history: GpuTimes[] = []
  active?: GpuPass
  paused = false
  private postHistory: number[] = []

  static create(gl: WebGL2RenderingContext) {
    const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2")
    return ext ? new GpuTimer(gl, ext) : undefined
  }

  private constructor(private gl: WebGL2RenderingContext, private ext: Extension) {}

  beginFrame() {
    if (this.paused) return
    const { gl, ext, ring } = this
    this.frame++
    // Check availability first. Never read a result until the whole frame is ready.
    const ready = ring.filter(f => f.at >= 0 && this.frame - f.at >= 3 &&
      f.names.every((_, i) => gl.getQueryParameter(f.queries[i], gl.QUERY_RESULT_AVAILABLE)))
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      this.dispose()
      return
    }
    for (const f of ready.sort((a, b) => a.at - b.at)) {
      const ms: GpuTimes = {}
      f.names.forEach((name, i) => {
        ms[name] = (ms[name] ?? 0) + gl.getQueryParameter(f.queries[i], gl.QUERY_RESULT) / 1e6
      })
      if (ms.post !== undefined) {
        this.postHistory.push(ms.post)
        if (this.postHistory.length > 5) this.postHistory.shift()
      } else {
        this.history.push(ms)
        if (this.history.length > 15) this.history.shift()
      }
      f.at = -1
    }
    // A slow GPU keeps its queries. Drop the sample instead of waiting.
    const slot = ring[this.frame % ring.length]
    if (slot.at >= 0) return
    slot.names.length = 0
    slot.at = this.frame
    this.current = slot
  }

  // Adjacent Metal command buffers can overlap. Measure post as a single
  // query every fourth frame instead of summing individual pass durations.
  post(name: GpuPass) {
    this.switchTo(this.frame % 4 === 0 ? "post" : name)
  }

  switchTo(name?: GpuPass) {
    if (!this.current || name === this.active) return
    const { gl, ext, current } = this
    if (this.active) gl.endQuery(ext.TIME_ELAPSED_EXT)
    this.active = undefined
    if (!name) return
    const i = current.names.length
    const query = current.queries[i] ?? gl.createQuery()
    if (!query) return
    current.queries[i] = query
    current.names.push(name)
    gl.beginQuery(ext.TIME_ELAPSED_EXT, query)
    this.active = name
  }

  endFrame() {
    this.switchTo()
    this.current = undefined
  }

  // Include skipped passes as zero for amortized costs, e.g. throttled water.
  timings() {
    const avg: GpuTimes = {}
    for (const frame of this.history) {
      for (const key of Object.keys(frame) as GpuPass[]) avg[key] = (avg[key] ?? 0) + frame[key]! / this.history.length
    }
    if (this.postHistory.length) avg.post = this.postHistory.reduce((a, b) => a + b) / this.postHistory.length
    return avg
  }

  dispose() {
    this.endFrame()
    this.history.length = 0
    this.postHistory.length = 0
    for (const slot of this.ring) {
      for (const q of slot.queries) this.gl.deleteQuery(q)
      slot.queries.length = 0
      slot.at = -1
    }
  }
}
