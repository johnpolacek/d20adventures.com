// Compare two isolated preview pages. Only this browser context receives
// the local trial, using identical stage, shot, motion metadata and lighting.
import { chromium } from "@playwright/test"
import fs from "node:fs"
import assert from "node:assert/strict"
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-unsafe-swiftshader"] })
const base = process.env.STAGE_BASE || "http://localhost:3000"
fs.mkdirSync("proof/stage", { recursive: true })
try {
  for (const name of ["rodin", "current"]) {
    const page = await browser.newPage({ viewport: { width: 1380, height: 870 } })
    const errors = []
    page.on("pageerror", (e) => errors.push(e.message))
    const files = []
    await page.route(/\/thalbern-hi3d-polish\/lod[012]\.glb/, async (route) => {
      const file = new URL(route.request().url()).pathname.split("/").at(-1)
      files.push(file)
      const path = name === "rodin" ? file : "../thalbern-hi3d-polish/" + file
      const bytes = fs.readFileSync(path)
      console.log(name, path, bytes.length)
      await route.fulfill({
        body: bytes,
        contentType: "model/gltf-binary",
        headers: { "access-control-allow-origin": "*" },
      })
    })
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text().slice(0, 160))
    })
    const url =
      base + "/dev/stage?staging=the-midnight-summons/broken-silence&panel=0&look=play&shot=ranger&tier=high&motion=0"
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 70000 })
    await page.waitForFunction(() => window.__stageError || window.__stage?.ready, undefined, { timeout: 90000 })
    const error = await page.evaluate(() => window.__stageError)
    if (error) throw Error(String(error))
    await page.evaluate(() => window.__stage.firstFrame)
    await page.waitForTimeout(1200)
    await page.screenshot({ path: "proof/stage/" + name + ".jpg", quality: 96 })
    console.log(name, files, errors)
    assert.ok(files.includes("lod0.glb"), "Expected full detail in the ranger shot")
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
