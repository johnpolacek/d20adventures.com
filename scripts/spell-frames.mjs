// node scripts/heavy-lock.mjs spells -- node scripts/spell-frames.mjs public/effects [spell-id ...]
// Render directly from the Asset Library, without a Next server or a new WebGL context per card.
import { mkdir, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { chromium } from "@playwright/test"
import { build } from "esbuild"

const [dir, ...only] = process.argv.slice(2)
if (!dir) throw new Error("Pass a directory for the WebP frames")
await mkdir(dir, { recursive: true })
const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      import { createEffectsScene } from "./asset-library/ui/effects-scene"
      import { AgXToneMapping } from "three"
      import { STAGE_EXPOSURE } from "@d20/stage/render/exposure"
      import { spellCoverage } from "./asset-library/effects"
      const room = createEffectsScene(document.body, "/asset-library/props", console.error, true)
      room.renderer.toneMapping = AgXToneMapping
      room.renderer.toneMappingExposure = STAGE_EXPOSURE
      window.ready = room.loaded.then(() => spellCoverage.map(row => row.id))
      window.draw = async (id, samples, tier) => {
        const {card} = spellCoverage.find(s => s.id === id)
        room.configure({...card, tier, self:false, beforeVfx:false, loop:false, sound:false})
        room.replay()
        const peak = id === "fireball" ? .53 : id === "detect-magic" ? 1.08 : card.darts ? .39 : ({bolt:.66, beam:.71, burst:.42, slash:.32, impact:.36, sense:.92, inspect:.94, mist:.93})[card.kind] ?? .8
        const thumb = document.createElement("canvas")
        thumb.width = 480
        thumb.height = 270
        const ctx = thumb.getContext("2d")
        ctx.imageSmoothingQuality = "high"
        const images = []
        let t = 0
        for (const time of samples || [peak]) {
          while (t < time - .00001) {
            const dt = Math.min(1/30, time - t)
            t += dt
            room.advance(dt, t > time - .00001)
            await Promise.resolve()
          }
          ctx.drawImage(room.renderer.domElement, 0, 0, 480, 270)
          images.push(thumb.toDataURL("image/webp", .88).split(",")[1])
        }
        return images
      }
      window.dispose = room.dispose
    `,
  },
  define: { "process.env.NODE_ENV": '"production"' },
  bundle: true,
  write: false,
})
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-unsafe-swiftshader"] })
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const errors = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text())
  })
  await page.route("**/*", (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === "/") return route.fulfill({ contentType: "text/html", body: "<body style='margin:0;height:100vh'></body>" })
    if (path.startsWith("/stage/") || path.startsWith("/asset-library/props/"))
      return route.fulfill({ path: resolve(path.startsWith("/stage/") ? "public" : ".", path.slice(1)) })
    return route.abort()
  })
  await page.goto("http://localhost/")
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  const ids = await page.evaluate(() => window.ready)
  if (errors.length) throw new Error(errors.join("\n"))
  const samples = process.env.FRAMES?.split(",").map(Number)
  let count = 0
  for (const id of only.length ? only : ids) {
    const frames = await page.evaluate((args) => window.draw(...args), [id, samples, process.env.TIER ?? "high"])
    if (errors.length) throw new Error(id + " " + errors.join("\n"))
    for (const [i, data] of frames.entries()) await writeFile(resolve(dir, id + (samples ? "-" + i : "") + ".webp"), Buffer.from(data, "base64"))
    if (++count % 50 === 0) console.log(count, id)
  }
  console.log(count, "spells rendered")
  await page.evaluate(() => window.dispose())
} finally {
  await browser.close()
}
