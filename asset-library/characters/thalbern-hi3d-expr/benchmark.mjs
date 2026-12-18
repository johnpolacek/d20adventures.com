// Play the same take with the same actor id and the same tier-selected texture format.
// Intercept only Thalbern's GLB inside this temporary Chromium context.
import assert from "node:assert/strict"
import { chromium } from "@playwright/test"
import { resolve } from "node:path"

const url = "http://localhost:3000/dev/stage?staging=the-midnight-summons/meeting-at-the-stones&look=play&shot=ranger&drs=off&tier="
const browser = await chromium.launch({ channel: "chromium" })
try {
  for (const tier of process.argv.includes("--high") ? ["high"] : ["balanced", "high"]) {
    for (const morph of process.argv.includes("--reverse") ? [true, false] : [false, true]) {
      const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 2 })
      const errors = []
      page.on("pageerror", (e) => errors.push(e.message))
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text().slice(0, 200))
      })
      await page.route("**/characters/thalbern-hand-sculpt/*.glb*", (route) => {
        const file = new URL(route.request().url()).pathname.split("/").pop()
        console.log(tier, morph, file)
        return route.fulfill({ path: resolve(morph ? "." : "../thalbern-hand-sculpt", file), contentType: "model/gltf-binary" })
      })
      await page.goto(url + tier, { waitUntil: "domcontentloaded", timeout: 120000 })
      try {
        await page.waitForFunction(() => window.__stage?.ready || window.__stageError, null, { timeout: 120000 })
        const info = await page.evaluate(() => {
          if (window.__stageError) throw Error(window.__stageError)
          const s = window.__stage,
            m = s.models.items.get("thalbern")
          const gl = s.renderer.getContext(),
            ext = gl.getExtension("WEBGL_debug_renderer_info")
          s.models.speech = { id: "thalbern", sample: () => ({ open: 0.6, round: 0.3 }) }
          return {
            gpu: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
            morph: m?.face?.hasExpressions,
            dpr: s.stats().dpr,
            errors: s.programErrors(),
          }
        })
        console.log(info)
        assert.equal(info.morph, morph)
        assert.deepEqual(info.errors, [])
        await page.waitForTimeout(2500)
        const sample = () =>
          page.evaluate(() => {
            const s = window.__stage,
              m = s.models.items.get("thalbern")
            const mesh = m.meshes.find((o) => o.material.name === "face-card")
            return {
              time: performance.now(),
              frame: s.stats().frame,
              speech: m.face.pose.x,
              jaw: mesh.morphTargetInfluences[mesh.morphTargetDictionary.jawOpen],
            }
          })
        let prev = await sample()
        assert(prev.speech > 0 && (!morph || prev.jaw === prev.speech))
        const fps = []
        for (let i = 0; i < 5; i++) {
          await page.waitForTimeout(1200)
          const now = await sample()
          fps.push(+(((now.frame - prev.frame) * 1000) / (now.time - prev.time)).toFixed(2))
          prev = now
        }
        console.log(JSON.stringify({ tier, morph, fps }))
        assert.deepEqual(errors, [])
      } finally {
        console.log("errors", errors.slice(0, 4))
        await page.close()
      }
    }
  }
} finally {
  await browser.close()
}
