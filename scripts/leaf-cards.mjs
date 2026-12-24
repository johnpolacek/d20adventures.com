// Draws cards of growth leaf by leaf from scans of single leaves, for the scripts that make a wood's textures.
import path from "node:path"
import sharp from "sharp"

export const OUT = "public/stage/textures"
export const clear = { r: 0, g: 0, b: 0, alpha: 0 }

// `src` is a folder of <id>_diff.jpg and <id>_alpha.png.
export function leafCards(src, seed) {
  let q = seed
  const rnd = (a = 0, b = 1) => { q = (q * 16807) % 2147483647; return a + ((q / 2147483647) * (b - a)) }

  // One leaf or tuft cut out of a scan by its box (on a 512 grid), its tip turned up, with only its largest piece kept.
  const maps = new Map()
  async function sheet(id) {
    if (!maps.has(id)) {
      const { data, info } = await sharp(path.join(src, `${id}_diff.jpg`)).resize(2048, 2048).removeAlpha().raw().toBuffer({ resolveWithObject: true })
      maps.set(id, { rgb: data, a: await sharp(path.join(src, `${id}_alpha.png`)).resize(2048, 2048).greyscale().raw().toBuffer(), w: info.width })
    }
    return maps.get(id)
  }
  async function cut(id, [x0, y0, x1, y1], turn = 0, whole = false) {
    const m = await sheet(id)
    const [l, t, w, h] = [x0 * 4, y0 * 4, (x1 - x0 + 1) * 4, (y1 - y0 + 1) * 4]
    const px = Buffer.alloc(w * h * 4)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [k, s] = [(y * w + x) * 4, (y + t) * m.w + x + l]; px[k] = m.rgb[s * 3]; px[k + 1] = m.rgb[s * 3 + 1]; px[k + 2] = m.rgb[s * 3 + 2]; px[k + 3] = m.a[s] }
    if (!whole) {
      const tag = new Int32Array(w * h)
      let [best, most, n] = [0, 0, 0]
      for (let i = 0; i < w * h; i++) {
        if (tag[i] || px[i * 4 + 3] < 90) continue
        n++
        let size = 0
        const stack = [i]
        tag[i] = n
        while (stack.length) {
          const k = stack.pop()
          size++
          const [x, y] = [k % w, Math.floor(k / w)]
          for (const [u, v] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (u >= 0 && v >= 0 && u < w && v < h && !tag[v * w + u] && px[(v * w + u) * 4 + 3] >= 90) { tag[v * w + u] = n; stack.push(v * w + u) }
        }
        if (size > most) [most, best] = [size, n]
      }
      for (let i = 0; i < w * h; i++) if (tag[i] !== best) px[i * 4 + 3] = 0
    }
    const turned = await sharp(px, { raw: { width: w, height: h, channels: 4 } }).rotate(turn, { background: clear }).png().toBuffer()
    return sharp(turned).trim({ background: clear, threshold: 1 }).png().toBuffer()
  }

  // Lays leaves on a square `C` across, back to front. Each: the leaf, where its stem joins, how long, which way it points in
  // degrees from up, its light and how far its colour is kept. What lies behind is shaded by what lies before it. A list of
  // lists is laid list by list.
  async function lay(C, list, layers = 3, dark = 0.55) {
    let base = await sharp({ create: { width: C, height: C, channels: 4, background: clear } }).raw().toBuffer()
    const per = Math.ceil(list.length / layers)
    const piles = Array.isArray(list[0][0]) ? list : Array.from({ length: layers }, (_, l) => list.slice(l * per, (l + 1) * per))
    for (const pile of piles) {
      const parts = []
      for (const [leaf, x, y, long, a, light, sat = 1, hue = 0] of pile) {
        const L = Math.max(6, Math.round(long))
        const one = await sharp(leaf).resize({ height: L, fit: "inside" }).modulate({ brightness: light, saturation: sat, hue: Math.round(hue) }).png().toBuffer({ resolveWithObject: true })
        const w = one.info.width
        const box = Math.max(L * 2, w) + 2
        const { data, info } = await sharp(await sharp({ create: { width: box, height: box, channels: 4, background: clear } }).composite([{ input: one.data, left: Math.round((box - w) / 2), top: Math.round(box / 2) - one.info.height }]).png().toBuffer()).rotate(a, { background: clear }).png().toBuffer({ resolveWithObject: true })
        const [left, top] = [Math.round(x - info.width / 2), Math.round(y - info.height / 2)]
        const [cl, ct] = [Math.max(0, -left), Math.max(0, -top)]
        const [cw, ch] = [Math.min(info.width - cl, C - Math.max(0, left)), Math.min(info.height - ct, C - Math.max(0, top))]
        if (cw < 2 || ch < 2) continue
        parts.push({ input: await sharp(data).extract({ left: cl, top: ct, width: cw, height: ch }).png().toBuffer(), left: Math.max(0, left), top: Math.max(0, top) })
      }
      const over = await sharp({ create: { width: C, height: C, channels: 4, background: clear } }).composite(parts).raw().toBuffer()
      const mask = Buffer.alloc(C * C)
      for (let i = 0; i < C * C; i++) mask[i] = over[i * 4 + 3]
      const soft = await sharp(mask, { raw: { width: C, height: C, channels: 1 } }).blur(C * 0.012).extractChannel(0).raw().toBuffer()
      const next = Buffer.alloc(C * C * 4)
      for (let i = 0; i < C * C; i++) {
        const k = 1 - (dark * soft[i]) / 255
        const [ao, ab] = [over[i * 4 + 3] / 255, base[i * 4 + 3] / 255]
        const at = ao + ab * (1 - ao)
        for (let c = 0; c < 3; c++) next[i * 4 + c] = at ? (over[i * 4 + c] * ao + base[i * 4 + c] * k * ab * (1 - ao)) / at : 0
        next[i * 4 + 3] = at * 255
      }
      base = next
    }
    return sharp(base, { raw: { width: C, height: C, channels: 4 } }).png().toBuffer()
  }
  // Clear pixels take the picture's own mean, or every edge is ringed with black.
  async function save(cells, C, across, file, quality = 84) {
    const [W, H] = [C * across, C * Math.ceil(cells.length / across)]
    const px = await sharp({ create: { width: W, height: H, channels: 4, background: clear } }).composite(cells.map((input, i) => ({ input, left: (i % across) * C, top: Math.floor(i / across) * C }))).raw().toBuffer()
    const mean = [0, 0, 0, 0]
    for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) { for (let c = 0; c < 3; c++) mean[c] += px[i + c]; mean[3]++ }
    for (let c = 0; c < 3; c++) mean[c] /= mean[3]
    for (let i = 0; i < px.length; i += 4) { const k = px[i + 3] / 255; for (let c = 0; c < 3; c++) px[i + c] = mean[c] + (px[i + c] - mean[c]) * k }
    const info = await sharp(px, { raw: { width: W, height: H, channels: 4 } }).webp({ quality, alphaQuality: 92 }).toFile(`${OUT}/${file}.webp`)
    console.log(file, W, H, Math.round(info.size / 1000) + " kB")
  }
  const stick = async (long, thick, tone) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(thick * 2 + 2)}" height="${Math.ceil(long)}"><polygon points="1,${long} ${thick * 2 + 1},${long} ${thick * 1.25 + 1},0 ${thick * 0.75 + 1},0" fill="${tone}"/></svg>`)).png().toBuffer()
  return { rnd, sheet, cut, lay, save, stick }
}
