// Run through scripts/heavy-lock.mjs. Capture the actual asset library canvas.
import { chromium } from "@playwright/test"
import { readFileSync } from "node:fs"
import { strict as assert } from "node:assert"
import sharp from "sharp"
const base = process.env.BASE || "http://localhost:3000"
const args = process.argv.slice(2)
const proof = args.includes("proof")
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-unsafe-swiftshader"] })
const page = await browser.newPage({
  viewport: { width: proof ? 1510 : 1240, height: proof ? 1200 : 920 },
  deviceScaleFactor: args.includes("controls") ? 1 : proof ? 1.45 : 1,
})
const out = proof ? "proof" : "work"
const errors = []
page.on("pageerror", (e) => errors.push(e.message))
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text().slice(0, 240))
})
page.on("response", (r) => {
  if (r.status() >= 400) errors.push([r.status(), r.url().split("?")[0]])
})
const figure = JSON.parse(readFileSync("figure.json"))
const button = (name) => page.getByRole("button", { name, exact: true })
const address = base + "/settings/realm-of-myr/assets?id=thalbern-new"
async function ready(lod) {
  await page.waitForFunction((l) => window.__assets?.ready === "thalbern-new/lod" + l + ".glb", lod, { timeout: 60000, polling: 300 })
}
async function controls() {
  await page.goto(address + "&lod=0", { waitUntil: "domcontentloaded", timeout: 150000 })
  await ready(0)
  const canvas = page.locator("canvas:visible")
  assert.equal(await canvas.count(), 1)
  await page.waitForTimeout(670)
  await page.screenshot({ path: out + "/library.jpg", quality: 92 })
  const box = await canvas.boundingBox()
  const c = box.x + 0.6 * box.width,
    b = box.y + 0.55 * box.height
  const pos = () => page.evaluate(() => window.__assets.room.camera.position.toArray())
  const before = await pos()
  await page.mouse.move(c, b)
  await page.mouse.down()
  await page.mouse.move(c + 124, b + 15, { steps: 4 })
  await page.mouse.up()
  await page.waitForTimeout(450)
  assert.notDeepEqual(before, await pos())
  const distance = () => page.evaluate(() => window.__assets.room.controls.getDistance())
  const prior = await distance()
  await page.mouse.wheel(0, -120)
  await page.waitForTimeout(700)
  assert((await distance()) < prior)
  await button("Show controls").click()
  await button("Pause").click()
  await button("Forward a frame").click()
  await button("Play").click()
  for (const [i, level] of figure.lods.entries()) {
    if (i) await button(level.triangles.toLocaleString("en-US")).click()
    await ready(i)
    for (const name of figure.clips) {
      await button(name).click()
      await page.waitForFunction((c) => window.__assets.room.action.getClip().name === c, name)
      const t = await page.evaluate(() => window.__assets.room.action.time)
      await page.waitForFunction((at) => window.__assets.room.action.time !== at, t, { polling: 200, timeout: 15000 })
      console.log(level.file, name, "playing")
    }
  }
  await button("Hide controls").click()
  await page.setViewportSize({ width: 420, height: 850 })
  await page.waitForTimeout(800)
  assert.equal(await canvas.count(), 1)
  assert((await canvas.boundingBox()).height > 100)
  await page.setViewportSize({ width: 1440, height: 1050 })
  await button("← Back").click()
  const tile = page.locator("button.up-lib-figure").filter({ hasText: "Thalbern" })
  await tile.click()
  await button("Show controls").click()
  await page.locator(".up-lib-version").filter({ hasText: figure.id }).click()
  await page.waitForFunction(() => window.__assets?.ready?.startsWith("thalbern-new/lod"))
  await page.waitForTimeout(600)
  assert.equal(await canvas.count(), 1)
  console.log("Selected from library", await page.evaluate(() => window.__assets.ready))
  await page.screenshot({ path: out + "/controls.jpg", quality: 92 })
  await button("Hide controls").click()
}
let last
async function view(name, y, dist, angle, pitch = 0, clip = "Idle", at = 0.6, lod = 0) {
  const id = clip + lod
  if (last !== id) {
    if (!last) {
      await page.goto(address + "&clip=" + clip + "&lod=" + lod, { waitUntil: "domcontentloaded", timeout: 150000 })
      await ready(lod)
      await button("Show controls").click()
    } else {
      if (!last.endsWith(String(lod))) {
        await button(figure.lods[lod].triangles.toLocaleString("en-US")).click()
        await ready(lod)
      }
      await button(clip).click()
    }
    await ready(lod)
    await page.waitForFunction((c) => window.__assets.room.action.getClip().name === c, clip)

    await page.waitForTimeout(440)
    last = id
  }
  const size = await page.evaluate(
    ({ y, dist, angle, pitch, at, clip }) => {
      const r = window.__assets.room,
        T = r.controls.target,
        P = r.camera.position
      if (!r.action || r.action.getClip().name !== clip) throw Error("wrong animation")
      r.action.paused = true
      r.action.time = at
      r.mixer.update(0)
      r.figure.updateMatrixWorld(true)
      const h = r.figure.getObjectByName("Head")
      const loc = h.getWorldPosition(P.clone())
      if (y === "head" || y === "eye") {
        // Local Blender bone +Y is along the long axis. Orient orbit to the
        // world on purpose, retaining the small head turn in Idle.
        T.set(loc.x, loc.y + (y === "eye" ? 0.08 : 0.077), loc.z + 0.032)
      } else T.set(0, y, clip === "Fall" ? -0.57 : 0)
      const a = (angle * Math.PI) / 180
      P.set(T.x + Math.sin(a) * dist, T.y + pitch, T.z + Math.cos(a) * dist)
      for (let n = 0; n < 3; n++) r.controls.update()
      return [
        r.renderer.domElement.width,
        r.renderer.domElement.height,
        loc.toArray().map((n) => n.toFixed(2)),
        r.action.getClip().duration,
      ]
    },
    { y, dist, angle, pitch, at, clip },
  )
  await page.waitForTimeout(210)
  const data = await page.evaluate(
    async () =>
      new Promise(async (resolve) => {
        const b = await window.__assets.capture(),
          f = new FileReader()
        f.onload = () => resolve(f.result.split(",")[1])
        f.readAsDataURL(b)
      }),
  )
  await sharp(Buffer.from(data, "base64"))
    .webp({ quality: 95 })
    .toFile(out + "/" + name + ".webp")
  console.log(name, ...size)
}
try {
  if (args.includes("controls")) {
    const size = page.viewportSize()
    await controls()
    await page.setViewportSize(size)
  }
  if (args.includes("blink")) {
    for (const [n, t] of [
      ["open", 0.6],
      ["focus", 1.27],
      ["half", 1.79],
      ["shut", 1.72],
    ])
      await view(n, "head", 0.608, 0, 0.007, "Idle", t)
    await view("shut-angle", "head", 0.608, 52, 0.007, "Idle", 1.72)
    await view("shut-mid", "head", 0.608, 24, 0.007, "Idle", 1.72, 1)
    await view("shut-low", "head", 0.608, 24, 0.007, "Idle", 1.72, 2)
  }
  if (args.includes("portrait")) {
    for (const [label, a] of [
      ["face", 0],
      ["portrait", 36],
      ["profile", 90],
      ["left", -62],
      ["crown", 154],
    ])
      await view(label, "head", 0.608, a, 0.007)
  }
  if (args.includes("figure")) {
    await view("lod0", 0.91, 3.82, 24, 0.13)
    await view("bust", 1.52, 1.04, 19, 0.06)

    for (const [label, a] of [
      ["front", 0],
      ["three-quarter", 34],
      ["side", 90],
      ["back", 178],
      ["reverse", -120],
    ])
      await view(label, 0.91, 3.83, a, 0.13)
    await view("detail", 1.29, 1.39, -16, 0.06)
    await view("mid", 0.927, 1.35, 25, 0.06)
  }
  if (args.includes("clips")) {
    for (const [clip, times] of Object.entries({
      Walk: [0.12, 0.52],
      Shoot: [0.3, 1.32, 1.7],
      Swing: [0.2, 0.4, 0.72],
      Run: [0.13, 0.23],
      Hit: [0.21],
      Dodge: [0.5],
      Fall: [1.34, 2.29],
    })) {
      for (const t of times) {
        const full = clip === "Shoot" || clip === "Swing"
        const low = clip === "Fall"
        await view(
          clip + t,
          low ? 0.32 : full ? 1.2 : 0.91,
          full ? 5.03 : 3.95,
          clip === "Shoot" ? 32 : clip === "Swing" ? -28 : low ? -55 : 17,
          low ? 1.46 : 0.13,
          clip,
          t,
        )
      }
    }
  }
  if (args.includes("lod"))
    for (let l = 1; l <= 2; l++) {
      await view("lod" + l, 0.91, 3.82, 24, 0.13, "Idle", 0.6, l)
      await view("head" + l, "head", 0.64, 32, 0, "Idle", 0.6, l)
      for (const c of ["Walk", "Shoot", "Swing"]) await view(c + "-lod" + l, 0.91, 3.91, 25, 0.12, c, c === "Shoot" ? 1.3 : 0.46, l)
    }
} finally {
  console.log("errors", errors)
  await browser.close()
}
