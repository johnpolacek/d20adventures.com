import assert from "node:assert/strict"
import { test } from "node:test"
import sharp from "sharp"
import { interiorDiff } from "./gen"

// Create a synthetic studio image with a centered figure silhouette and configurable head/body brightness.
async function makeFigureImage(headShade: number, bodyShade: number, bgShade = 20): Promise<Buffer> {
  const width = 100
  const height = 100
  const buf = Buffer.alloc(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4
      const inBox = x >= 30 && x < 70 && y >= 10 && y < 90
      const shade = !inBox ? bgShade : y < 26 ? headShade : bodyShade
      buf[o] = shade
      buf[o + 1] = shade
      buf[o + 2] = shade
      buf[o + 3] = 255
    }
  }
  return sharp(buf, { raw: { width, height, channels: 4 } }).png().toBuffer()
}

test("interiorDiff is zero on identical figures and isolates changes to the targeted height band", async () => {
  const baseline = await makeFigureImage(180, 120)
  const alteredHead = await makeFigureImage(70, 120)

  const same = await interiorDiff(baseline, baseline, { grid: 64 })
  assert.equal(same.meanAbsDiff, 0)
  assert.ok(same.cellsCompared > 0)

  // Head band (top 20% of the figure's bbox) catches the darkened face while body band stays clean.
  const head = await interiorDiff(baseline, alteredHead, { from: 0, to: 0.2, grid: 64 })
  const body = await interiorDiff(baseline, alteredHead, { from: 0.25, to: 1, grid: 64 })
  assert.ok(head.meanAbsDiff !== null && head.meanAbsDiff > 0.35, `expected strong head diff, got ${head.meanAbsDiff}`)
  assert.ok(body.meanAbsDiff !== null && body.meanAbsDiff < 0.01, `expected near-zero body diff, got ${body.meanAbsDiff}`)
})
