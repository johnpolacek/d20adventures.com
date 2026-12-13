// Play the comparison in the local Asset Library.
// Work through the live Asset Library so its actual materials are in frame.
import { chromium } from "@playwright/test"
import sharp from "sharp"
import fs from "node:fs"
import assert from "node:assert/strict"
const id = "thalbern-skintokens"
const out = "proof/library"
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
  for (const mode of ["Polished", "SkinTokens", "b", "b"]) {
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
    const frames = {
      Idle: 0.6,
      Walk: 0.43,
      Shoot: 1.4,
      Swing: 0.4,
      Dodge: 0.3,
      Combo: 0.7,
      Fall: 1.33,
      Throw: 0.27,
    }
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
      if (["Walk", "Swing", "Idle", "Shoot"].includes(clip))
        await shot(clip + l, 0.91, 4.15, 24, 0.25, frames[clip])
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
  await load("Sprint", 0.5)
  await page.screenshot({ path: out + "/library.jpg", quality: 95 })
  await inspect()
  for (const [clip, frame, bone, yaw, dist, pitch] of [
    ["Sprint", 16, "LeftLeg", 86, 1.05, 0.06],
    ["Dodge", 9, "LeftArm", 56, 1.25, 0.23],
    ["Shoot", 34, "RightForeArm", -145, 1.13, 0.13],
    ["Dodge", 23, "RightUpLeg", -105, 1.4, 0.25],
  ]) {
    const at = (frame - 1) / 30
    await load(clip, at)
    await shot(bone + "-trial", bone, dist, yaw, pitch, at)
    await page.keyboard.press("b")
    await ready("thalbern-hi3d-polish", 0)
    await shot(bone + "-base", bone, dist, yaw, pitch, at)
    const inputs = []
    for (const [k, variant] of ["base", "trial"].entries()) {
      const input = await sharp(out + "/" + bone + "-" + variant + ".webp")
        .resize(700, 590, { fit: "cover" })
        .toBuffer()
      inputs.push({ input, left: 704 * k, top: 58 })
    }
    const text =
      '<svg width="1404" height="58"><g fill="#f4eddc" font-size="25" font-family="Arial"><text x="22" y="38">Polished</text><text x="727" y="38">SkinTokens</text></g></svg>'
    await sharp({ create: { width: 1404, height: 648, channels: 3, background: "#171b20" } })
      .composite([...inputs, { input: Buffer.from(text), top: 0, left: 0 }])
      .png()
      .toFile(out + "/" + bone + ".png")
  }
} finally {
  await browser.close()
}
assert.deepEqual(errors, [])
