import fs from "node:fs"
// Bake the direction of combing into both halves of the UV atlas. Compute
// flow in bind space so it keeps its direction across UV islands.
export function fibres(w, colour, relief, rm, detail) {
  const clamp = (v) => Math.max(0, Math.min(1, v))
  for (const k of [0, 1]) {
    const read = (s) => Uint8Array.from(fs.readFileSync("work/base0" + k + "." + s)).buffer
    const v = new Float32Array(read("f32")),
      tri = new Uint32Array(read("u32"))
    for (let i = 0; i < tri.length; i += 3) {
      const a = tri[i] * 11,
        j = tri[i + 1] * 11,
        b = tri[i + 2] * 11
      if (v[a + 1] < 1480 || Math.abs(v[a]) > 108) continue
      const x = v[a + 6] * w - 0.5,
        y = v[a + 7] * w - 0.5,
        x1 = v[j + 6] * w - 0.5,
        y1 = v[j + 7] * w - 0.5,
        x2 = v[b + 6] * w - 0.5,
        y2 = v[b + 7] * w - 0.5
      const det = (x1 - x) * (y2 - y) - (y1 - y) * (x2 - x)
      if (Math.abs(det) < 1e-6) continue
      const right = Math.max(x, x1, x2),
        bottom = Math.max(y, y1, y2)
      for (let Y = Math.ceil(Math.min(y, y1, y2)); Y <= bottom; Y++)
        for (let X = Math.ceil(Math.min(x, x1, x2)); X <= right; X++) {
          const f = ((X - x) * (y2 - y) - (Y - y) * (x2 - x)) / det,
            g = ((Y - y) * (x1 - x) - (X - x) * (y1 - y)) / det
          if (f < 0 || g < 0 || f + g > 1) continue
          const p = Y * w + X,
            m = p * 3
          const at = (c) => v[a + c] * (1 - f - g) + v[j + c] * f + v[b + c] * g
          const u = at(0) - 3,
            t = at(1) - 1685,
            z = at(2)
          if (t < -50 || (z > 25 && t < 10)) {
            // The neck should have the same grain and skin response as the face.
            const skin = clamp((colour[m] - colour[m + 1] - 6) / 17)
            relief[p] *= 1 - 0.82 * skin
            rm[m + 2] *= 1 - skin
            continue
          }
          const hair = clamp((66 - colour[m]) / 29) * clamp((t + 51) / 43)
          if (!hair) continue
          const a1 = Math.atan2(t, z),
            a2 = Math.atan2(u, Math.hypot(t, z))
          const az = Math.atan2(Math.abs(u), z)
          const b1 = Math.atan2(t, Math.hypot(u, z))
          const side = clamp((az - 0.055) / 0.33) * clamp((1.41 - b1) / 0.34)
          const comb = (a2 - 0.113 * Math.sin(a1 * 4 + a2 * 2) - 0.047 * Math.sin(8 * a1 - a2 * 2)) * 233
          const temple =
            (b1 + 0.32 * Math.max(0, az - 1.7) - 0.26 * Math.sin(az * 2.4) + 0.046 * Math.sin(az * 8 + b1 * 3)) * 237
          const line = (x, y) => detail[((y + 1024) & 511) * 512 + ((x + 1024) & 511)]
          const d = line(a1 * 111, comb) * (1 - side) + line(az * 115, temple) * side
          for (let c = 0; c < 3; c++)
            colour[m + c] = Math.max(2, Math.min(255, Math.round(colour[m + c] + hair * (d * 1.32 + 2))))
          relief[p] = relief[p] * (1 - 0.72 * hair) + hair * d * 0.011
          rm[m + 1] = Math.round(165 - 17 * hair - 0.57 * d)
          rm[m + 2] = 0
        }
    }
  }
}
