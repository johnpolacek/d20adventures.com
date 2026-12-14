// Injected by stage-verify over CDP only. Timings are CPU time in WebGL calls,
// not asynchronous GPU execution. Estimate immutable 2D storage including mips.
(() => {
  const proto = WebGL2RenderingContext.prototype
  const storage = new Map()
  const bound = new Map()
  const uploads = {}
  window.stageTextureMeter = () => ({ bytes: [...storage.values()].reduce((x, y) => x + y, 0), uploads })
  for (const key of ["bindTexture", "deleteTexture", "texStorage2D", "texImage2D", "texSubImage2D", "compressedTexSubImage2D", "compressedTexImage2D"]) {
    const old = proto[key]
    proto[key] = function (...args) {
      const [target, levels, format, width, height] = args
      if (key === "bindTexture") bound.set(target, levels)
      if (key === "deleteTexture") storage.delete(target)
      if (key === "texStorage2D") {
        const size = {
          [this.R8]: 1, [this.RG8]: 2, [this.RGBA16F]: 8, [this.RGBA32F]: 16,
          [this.RGB8]: 3, [this.SRGB8]: 3,
        }[format] ?? 4
        // BC1, BC3, BC7, ETC2 and ASTC 4x4.
        const block = [33776, 33777, 35916, 35917, 37492, 37493].includes(format) ? 8 :
          [33779, 35919, 36492, 36493, 37496, 37497, 37808, 37840].includes(format) ? 16 : 0
        let bytes = 0
        for (let i = 0; i < levels; i++) {
          const w = Math.max(1, width >> i), h = Math.max(1, height >> i)
          bytes += block ? Math.ceil(w / 4) * Math.ceil(h / 4) * block : w * h * size
        }
        storage.set(bound.get(target), bytes * (target === this.TEXTURE_CUBE_MAP ? 6 : 1))
      }
      if (!key.includes("Image2D")) return old.apply(this, args)
      const start = performance.now()
      const result = old.apply(this, args)
      uploads[key] = (uploads[key] ?? 0) + performance.now() - start
      return result
    }
  }
})()
