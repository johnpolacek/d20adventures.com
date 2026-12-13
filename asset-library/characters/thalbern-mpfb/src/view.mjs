// Check the actual library controls and capture the same held poses with both skins.
import { chromium } from "@playwright/test"
import assert from "node:assert/strict"
import fs from "node:fs"
import sharp from "sharp"

const trial = JSON.parse(fs.readFileSync("figure.json"))
const base = trial.previous
const url =
  (process.env.STAGE_BASE ?? "http://localhost:3000") +
  "/settings/realm-of-myr/assets?id=thalbern&v=" +
  trial.id +
  "&compare=1"
fs.mkdirSync("proof", { recursive: true })
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-unsafe-swiftshader"] })
const page = await browser.newPage({ viewport: { width: 1360, height: 1000 } })
const errors = []
page.on("pageerror", (e) => errors.push(e.message))
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text().slice(0, 240))
})
const ready = (id, level = 0) =>
  page.waitForFunction((key) => window.__assets?.ready === key, id + "/lod" + level + ".glb", { timeout: 60000 })
const button = (name) => page.getByRole("button", { name, exact: true })
async function load(clip, at, level = 0) {
  await page.goto(url + "&lod=" + level + "&clip=" + clip + "&at=" + at, {
    waitUntil: "domcontentloaded",
    timeout: 120000,
  })
  await ready(trial.id, level)
  assert.equal(await page.locator(".up-lib-dark canvas").count(), 1)
}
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
async function capture(name) {
  const data = await page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const blob = await window.__assets.capture()
    return new Promise((resolve) => {
      const f = new FileReader()
      f.onload = () => resolve(f.result.split(",")[1])
      f.readAsDataURL(blob)
    })
  })
  await sharp(Buffer.from(data, "base64"))
    .resize(780, 650, { fit: "cover" })
    .webp({ quality: 95 })
    .toFile("proof/" + name + ".webp")
}
async function frame(center, distance, yaw, tilt) {
  await page.evaluate(
    ({ center, distance, yaw, tilt }) => {
      const { controls, camera, figure } = window.__assets.room
      const t = controls.target
      if (typeof center === "string") figure.getObjectByName(center).getWorldPosition(t)
      else t.fromArray(center)
      const a = (yaw * Math.PI) / 180
      camera.position.set(t.x + distance * Math.sin(a), t.y + tilt, t.z + distance * Math.cos(a))
      for (let i = 0; i < 5; i++) controls.update()
    },
    { center, distance, yaw, tilt },
  )
}
try {
  if (!process.argv.includes("--face")) {
    await load("Shoot", 1.4)
    await page.screenshot({ path: "proof/library.jpg" })
    for (const [name, clip, time, center, d, yaw, tilt] of [
      ["grip", "Shoot", 1.4, [-0.14, 1.525, 0.647], 0.63, -84, 0.13],
      ["draw", "Shoot", 1.4, [-0.11, 1.55, 0.04], 0.68, -59, 0],
      ["dodge", "Dodge", 8 / 30, "LeftArm", 1.18, 56, 0.23],
      ["fall", "Fall", 73 / 30, "RightArm", 1.18, -57, 0.33],
    ]) {
      if (name !== "grip") await load(clip, time)
      await frame(center, d, yaw, tilt)
      await capture(name + "-mpfb")
      const before = await snapshot()
      assert.equal(before[0], clip)
      assert.equal(before[2], true)
      await page.keyboard.press("b")
      await ready(base)
      await capture(name + "-base")
      assert.deepEqual(await snapshot(), before)
      await page.keyboard.press("b")
      await ready(trial.id)
      assert.deepEqual(await snapshot(), before)
      console.log("Matched", name, before)
    }
    await button("SkinTokens").click()
    await ready(base)
    await button("MPFB").click()
    await ready(trial.id)
    for (let l = 0; l < 3; l++) {
      if (l) await load("Idle", 0.6, l)
      for (const clip of l ? ["Walk", "Shoot", "Dodge", "Idle"] : trial.clips) {
        await button(clip).click()
        if ((await snapshot())[2]) await page.keyboard.press("k")
        await page.waitForFunction((c) => {
          const a = window.__assets.room.action
          return a.getClip().name === c && !a.paused && a.time > 0.03 && a.getEffectiveWeight() === 1
        }, clip)
      }
      console.log("Played", l ? 4 : trial.clips.length, "clips, LOD", l)
    }
  }
  // A disposable face study. Work only on the current model in the
  // browser, after all comparisons. Reloading discards these vertex edits.
  await load("Idle", 0.6)
  await page.keyboard.press("b")
  await ready(base)
  await frame([0, 1.65, 0.05], 0.425, 5, 0.01)
  await capture("neutral")
  const samples = JSON.parse(fs.readFileSync("work/brows.json"))
  for (const [label, offset] of [
    ["raised", 3],
    ["lowered", 6],
    ["blink", 0],
  ]) {
    const count = await page.evaluate(
      ({ samples, offset }) => {
        const r = window.__assets.room
        let moved = 0
        r.figure.traverse((obj) => {
          if (!obj.isSkinnedMesh || !["pbr_material", "face-card"].includes(obj.material.name)) return
          const p = obj.geometry.getAttribute("position")
          // Meshopt stores positions in interleaved buffers on some primitives.
          const rest = (obj.userData.rest ??= p.array.slice())
          p.array.set(rest)
          p.needsUpdate = true
          if (!offset) return
          for (let i = 0; i < p.count; i++) {
            // Same eye centres and bind conversion as the polished figure.
            const x = p.getX(i) * 910 + 0.5654 - 2.55,
              y = p.getY(i) * 910 + 910 - 1681,
              z = p.getZ(i) * 910 + 0.4957
            if (Math.abs(x) > 75 || y < 9 || y > 65 || z < 65) continue
            const delta = [0, 0, 0]
            let sum = 0
            for (const v of samples) {
              const d2 = (x - v[0]) ** 2 + (y - v[1]) ** 2 + 0.25 * (z - 98 - v[2]) ** 2
              const a = Math.exp(-d2 / 40)
              for (let j = 0; j < 3; j++) delta[j] += a * v[offset + j]
              sum += a
            }
            const fade = Math.min(1, (y - 9) / 7, (65 - y) / 10, (75 - Math.abs(x)) / 10, (z - 65) / 12)
            const scale = fade / Math.max(0.1, sum) / 910
            if (Math.hypot(...delta) * scale * 910 < 0.01) continue
            p.setXYZ(i, p.getX(i) + scale * delta[0], p.getY(i) + scale * delta[1], p.getZ(i) + scale * delta[2])
            moved++
          }
        })
        if (!offset) {
          r.action.time = 1.7
          r.mixer.update(0)
        }
        return moved
      },
      { samples, offset },
    )
    console.log(label, count)
    if (offset) assert(count > 0)
    await capture(label)
  }
} finally {
  await browser.close()
  console.log(errors)
}
assert.deepEqual(errors, [])
