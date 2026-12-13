import { chromium } from "@playwright/test"
import sharp from "sharp"
import assert from "node:assert/strict"
import fs from "node:fs"
const figure = JSON.parse(fs.readFileSync("figure.json"))
const base = process.env.STAGE_BASE || "http://localhost:3000"
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-unsafe-swiftshader"] })
try {
  const page = await browser.newPage({ viewport: { width: 1350, height: 1040 } })
  const errors = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text())
  })
  const ready = (id) => page.waitForFunction((key) => window.__assets?.ready === key, id + "/lod0.glb", { timeout: 60000 })
  await page.goto(base + "/settings/realm-of-myr/assets?id=owlbear&lod=0&clip=Idle%20Heavy&at=0.6&compare=1&view=face", {
    waitUntil: "domcontentloaded",
  })
  await ready(figure.id)
  const state = () =>
    page.evaluate(() => {
      const { camera, controls, action } = window.__assets.room
      return [...camera.position.toArray(), ...controls.target.toArray(), action.time, action.paused, action.getClip().name]
    })
  async function capture(name) {
    const data = await page.evaluate(async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const blob = await window.__assets.capture()
      return new Promise((r) => {
        const f = new FileReader()
        f.onload = () => r(f.result.split(",")[1])
        f.readAsDataURL(blob)
      })
    })
    const img = sharp(Buffer.from(data, "base64"))
    if (name === "thumb") await img.resize(600, 800, { fit: "cover" }).webp({ quality: 90 }).toFile("thumb.webp")
    else await img.webp({ quality: 95 }).toFile("work/" + name + ".webp")
  }
  const held = await state()
  assert.deepEqual(held.slice(-3), [0.6, true, "Idle Heavy"])
  await capture("polished")
  for (const [key, id] of [
    ["Previous", figure.previous],
    ["Polished", figure.id],
    ["b", figure.previous],
    ["b", figure.id],
  ]) {
    if (key === "b") await page.keyboard.press("b")
    else await page.getByRole("button", { name: key, exact: true }).click()
    await ready(id)
    await page.waitForTimeout(250)
    assert.deepEqual(await state(), held)
    if (key === "Previous") await capture("previous")
  }
  const pair = await Promise.all(
    ["previous", "polished"].map(async (label, i) => ({
      input: await sharp("work/" + label + ".webp")
        .resize(800, 800, { fit: "cover" })
        .png()
        .toBuffer(),
      left: i * 802,
      top: 0,
    })),
  )
  await sharp({ create: { width: 1602, height: 800, channels: 3, background: "#a58961" } })
    .composite(pair)
    .webp({ quality: 94 })
    .toFile("work/comparison.webp")
  await page.evaluate(() => {
    const { camera, controls } = window.__assets.room
    controls.target.set(0, 1.48, 0.05)
    camera.position.set(0.65, 1.88, 6.45)
    controls.update()
  })
  await capture("thumb")
  for (const name of figure.clips) {
    await page.getByRole("button", { name, exact: true }).click()
    await page.waitForFunction((name) => window.__assets.room.action?.getClip().name === name, name, { timeout: 5000 })
    await page.evaluate(
      (at) => {
        const { action, mixer, camera, controls } = window.__assets.room
        camera.position.set(-2.6, 1.8, 7.35)
        controls.target.set(0, 1.6, 0)
        controls.update()
        action.paused = true
        action.time = Math.min(at, action.getClip().duration * 0.85)
        // Finish the library’s 0.2 second crossfade while the chosen clip stays paused.
        mixer.update(0.21)
      },
      figure.motion.lands[name] ?? (name === "Claw Hook" ? 0.3 : 0.6),
    )
    await capture(name)
  }
  assert.deepEqual(errors, [])
  console.log("All clips and both comparison controls passed")
} finally {
  await browser.close()
}
