// Additional turnarounds, expressions, clip sweeps and version toggles.
// Work through the live Asset Library so its actual materials are in frame.
import { chromium } from "@playwright/test"
import sharp from "sharp"
import fs from "node:fs"
import assert from "node:assert/strict"
const id = "thalbern-rodin-polish"
const out = "proof/" + (process.argv[2] || "studio")
fs.mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-unsafe-swiftshader"] })
const page = await browser.newPage({ viewport: { width: 1520, height: 1210 }, deviceScaleFactor: 1.1 })
const errors = []
page.on("pageerror", (e) => errors.push(e.message))
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text().slice(0, 130))
})
const ready = (v, l) =>
  page.waitForFunction((key) => window.__assets?.ready === key, v + "/lod" + l + ".glb", { timeout: 65000 })
async function load(clip = "Idle", at = 0.6, l = 0, v = id) {
  await page.goto(
    (process.env.STAGE_BASE || "http://localhost:3000") +
      "/settings/realm-of-myr/assets?id=thalbern&v=" +
      v +
      "&compare=1&lod=" +
      l +
      "&view=face&clip=" +
      clip +
      "&at=" +
      at,
    { waitUntil: "domcontentloaded" },
  )
  await ready(v, l)
  console.log(v, l, clip)
}
async function shot(name, bone, d, yaw, pitch = 0, time = 0.6, dy = 0, dz = 0) {
  const buf = await page.evaluate(
    async ({ bone, d, yaw, pitch, time, dy, dz }) => {
      const { room: r, capture } = window.__assets
      const t = r.controls.target
      r.action.paused = true
      r.action.time = time
      r.mixer.update(0)
      r.armed?.after(r.action.getClip().name, time, r.action.getEffectiveWeight())
      r.figure.updateMatrixWorld(true)
      if (typeof bone === "string") r.figure.getObjectByName(bone).getWorldPosition(t)
      else t.set(0, bone, 0)
      t.y += dy
      t.z += dz
      const a = (yaw * Math.PI) / 180
      r.camera.position.set(t.x + d * Math.sin(a), t.y + pitch, t.z + d * Math.cos(a))
      for (let i = 0; i < 4; i++) r.controls.update()
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const blob = await capture()
      return new Promise((resolve) => {
        const f = new FileReader()
        f.onload = () => resolve(f.result.split(",")[1])
        f.readAsDataURL(blob)
      })
    },
    { bone, d, yaw, pitch, time, dy, dz },
  )
  await sharp(Buffer.from(buf, "base64"))
    .webp({ quality: 97 })
    .toFile(out + "/" + name + ".webp")
  console.log(name)
}
async function inspect() {
  const meta = JSON.parse(fs.readFileSync("figure.json"))
  const button = (name) => page.getByRole("button", { name, exact: true })
  assert.equal(await page.locator(".up-lib-dark canvas").count(), 1)
  const snapshot = () =>
    page.evaluate(() => {
      const { action, camera, controls } = window.__assets.room
      return [
        action.getClip().name,
        action.time,
        action.paused,
        ...[...camera.position.toArray(), ...controls.target.toArray()].map((v) => +v.toFixed(5)),
      ]
    })
  const initial = await snapshot()
  assert.equal(initial[2], true)
  for (const mode of ["Polished", "Rodin Polished", "b", "b"]) {
    const next =
      mode === "Polished" || (mode === "b" && new URL(page.url()).searchParams.get("v") === id)
        ? "thalbern-hi3d-polish"
        : id
    if (mode === "b") await page.keyboard.press("b")
    else await button(mode).click()
    await ready(next, 0)
    await page.waitForTimeout(350)
    assert.deepEqual(await snapshot(), initial)
  }
  console.log("Both comparison buttons and B hold the camera, frame and clip")
  for (const [l, lod] of meta.lods.entries()) {
    if (l) await button(lod.triangles.toLocaleString("en-US")).click()
    await ready(id, l)
    const clips = await page.evaluate(() => window.__assets.room.clips.map((c) => c.name))
    assert.deepEqual(clips.sort(), meta.clips.slice().sort())
    const frames = { Idle: 0.6, Walk: 0.43, Shoot: 1.4, Swing: 0.4, Dodge: 0.3, Combo: 0.7, Fall: 1.33, Throw: 0.27 }
    for (const clip of l ? ["Idle", "Walk", "Shoot", "Swing"] : meta.clips) {
      await button(clip).click()
      await page.waitForFunction((c) => window.__assets.room.action.getClip().name === c, clip)
      if ((await snapshot())[2]) await page.keyboard.press("k")
      await page.waitForFunction(() => {
        const r = window.__assets.room
        return !r.action.paused && r.action.time > 0.03 && r.action.getEffectiveWeight() === 1
      })
      await page.keyboard.press("k")
      await page.waitForFunction(() => window.__assets.room.action.paused)
      if (clip in frames) {
        const distance = clip === "Shoot" || clip === "Swing" || clip === "Combo" ? 4.58 : 3.97
        await shot(clip + l, clip === "Fall" ? 0.53 : 0.91, distance, clip === "Shoot" ? -38 : 16, 0.19, frames[clip])
        const values = await page.evaluate(() => {
          let result
          window.__assets.room.figure.traverse((o) => {
            if (o.morphTargetDictionary?.["Curl.L"] !== undefined) result = [...o.morphTargetInfluences]
          })
          return result
        })
        assert.deepEqual(values, clip === "Shoot" ? [1, 1, 0, 1] : [0, 0, 0, 0])
        if (clip === "Idle") await shot("face" + l, "Head", 0.73, 26, 0.008, 0.6, 0.074, 0.06)
        if (clip === "Shoot") {
          await shot("join" + l, "RightArm", 1.11, -124, 0.18, 0.6)
          await shot("raised" + l, "Spine2", 1.92, -67, 0.19, 1.1, 0.11)
          await shot("release" + l, "RightForeArm", 1.11, -124, 0.17, 1.87)
        }
      }
    }
    console.log("Played", l ? 4 : clips.length, "clips at LOD", l)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(500)
  if (await button("Hide controls").isVisible()) await button("Hide controls").click()
  await page.screenshot({ path: out + "/narrow.jpg", quality: 92 })
  const canvas = page.locator(".up-lib-dark canvas").first()
  const box = await canvas.boundingBox()
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  const a = await snapshot()
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 94, y + 18, { steps: 6 })
  await page.mouse.up()
  await page.waitForTimeout(480)
  const b = await snapshot()
  assert.notDeepEqual(a.slice(3, 6), b.slice(3, 6))
  await page.mouse.wheel(0, 110)
  await page.waitForTimeout(480)
  assert.notDeepEqual((await snapshot()).slice(3, 6), b.slice(3, 6))
  console.log("Narrow rotate and zoom verified")
  await page.setViewportSize({ width: 1520, height: 1210 })
}
try {
  await load()
  await page.screenshot({ path: out + "/library.jpg", quality: 94 })
  if (process.argv.includes("--test") || process.argv.includes("--history")) {
    const versions = page.locator(".up-lib-version")
    const current = versions.filter({ hasText: id })
    const first = versions.first()
    const before = await first.boundingBox()
    await first.hover()
    await page.mouse.wheel(0, 420)
    await page.waitForTimeout(500)
    assert.ok((await first.boundingBox()).y < before.y)
    await versions.filter({ hasText: "Rodin Gen-2.5" }).filter({ hasNotText: "Polished" }).first().click()
    await ready("thalbern-rodin", 0)
    await current.click()
    await ready(id, 0)
    console.log("Scrolled the version list and returned from the original Rodin")
    await load()
  }
  if (process.argv.includes("--test")) {
    await inspect()
    await load()
  }
  if (!process.argv.includes("--history")) {
    for (const [view, angle] of [
      ["front", 0],
      ["side", 90],
      ["back", 176],
      ["left", -90],
      ["card", 14],
    ])
      await shot(view, 0.905, 3.99, angle, 0.14)
    await shot("costume", 1.22, 1.46, -19, 0.094)
    await shot("shoulder", 1.4, 1.36, 136, 0.085)
    await shot("hair", "Head", 0.54, 68, 0.18, 0.6, 0.141, 0.025)
    for (const [name, d, a, dy, dz, t] of [
      ["portrait", 0.694, 30, 0.075, 0.055],
      ["profile", 0.64, -86, 0.077, 0.048],
      ["close", 0.416, 0, 0.092, 0.089],
      ["three-quarter", 0.498, -44, 0.081, 0.083],
      ["blink", 0.396, 6, 0.093, 0.089, 1.7],
      ["head", 0.695, 0, 0.076, 0.056],
      ["bust", 1.21, 24, -0.042, 0.04],
    ])
      await shot(name, "Head", d, a, 0.004, t, dy, dz)
    await load("Shoot", 1.4)
    await shot("form", 1.48, 1.88, -57, 0.145, 1.4)
    await shot("bend", "RightForeArm", 0.9, -126, 0.16, 1.4)
    await shot("palm", "RightHand", 0.65, -47, 0.05, 1.4)
    await shot("fingers", "LeftHand", 0.58, 37, 0.05, 1.4)
  }
} finally {
  await browser.close()
  if (errors.length) console.error(errors)
}
assert.equal(errors.length, 0)
