// Run from this directory with the local Asset Library already running.
import assert from "node:assert/strict"
import { mkdirSync } from "node:fs"
import { chromium } from "@playwright/test"
import sharp from "sharp"

const trial = "thalbern-hi3d-expr",
  original = "thalbern-hand-sculpt"
const base = "http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=" + trial
const poses = ["Off", "Blink", "Smile", "Angry", "Surprise", "Wince", "Jaw Open", "Mouth Funnel", "Brow Lift"]
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-unsafe-swiftshader"] })
try {
  const page = await browser.newPage({ viewport: { width: 1180, height: 780 } })
  const errors = []
  page.on("pageerror", (e) => {
    console.error(e.message)
    errors.push(e.message)
  })
  page.on("console", (m) => {
    if (m.type() === "error" || /WebGL.*(?:error|invalid)/i.test(m.text())) {
      console.error(m.text().slice(0, 400))
      errors.push(m.text().slice(0, 150))
    }
  })
  const ready = (id, lod) => page.waitForFunction((path) => window.__assets?.ready === path, id + "/lod" + lod + ".glb", { timeout: 90000 })
  const out = "proof"
  mkdirSync(out, { recursive: true })
  await page.goto(base + "&compare=1&lod=0&clip=Idle&at=0.6&view=face", { waitUntil: "domcontentloaded", timeout: 90000 })
  await ready(trial, 0)
  const camera = () =>
    page.evaluate(() => {
      const { camera, controls, action } = window.__assets.room
      return [action.time, ...camera.position.toArray(), ...controls.target.toArray()].map((n) => n.toFixed(5))
    })
  await page.screenshot({ path: out + "/viewer.png" })
  for (const id of [trial, original]) {
    if (id === original) {
      const before = await camera()
      await page.keyboard.press("b")
      await ready(original, 0)
      assert.deepEqual(await camera(), before)
      assert.equal(new URL(page.url()).searchParams.get("expression"), "browLift")
    }
    const side = id === trial ? "morph" : "shader"
    for (const pose of poses) {
      const button = page.getByRole("group", { name: "Expression preview" }).getByRole("button", { name: pose === "Off" ? "Neutral" : pose, exact: true })
      if ((await button.getAttribute("aria-pressed")) !== "true") await button.click()
      for (const yaw of [0, 38]) {
        const data = await page.evaluate(
          async ({ yaw, morph }) => {
            const { camera, controls, figure, action, face } = window.__assets.room
            if (face.hasExpressions !== morph || Math.abs(action.time - 0.6) > 1e-4) throw Error("Wrong pose")
            camera.zoom = 1.52
            camera.updateProjectionMatrix()
            const t = controls.target
            figure.getObjectByName("Head").getWorldPosition(t)
            t.y += 0.072
            t.z += 0.087
            const a = (yaw * Math.PI) / 180
            camera.position.set(t.x + 0.65 * Math.sin(a), t.y + 0.004, t.z + 0.65 * Math.cos(a))
            controls.update()
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            const blob = await window.__assets.capture()
            return new Promise((resolve) => {
              const reader = new FileReader()
              reader.onload = () => resolve(reader.result.split(",")[1])
              reader.readAsDataURL(blob)
            })
          },
          { yaw, morph: id === trial }
        )
        await sharp(Buffer.from(data, "base64"))
          .resize(520, 560, { fit: "cover" })
          .webp({ quality: 95 })
          .toFile(out + "/" + [pose.replaceAll(" ", ""), side, yaw].join("-") + ".webp")
      }
      console.log(side, pose)
    }
  }
  await page.keyboard.press("b")
  await ready(trial, 0)
  await page.getByRole("button", { name: "20,240", exact: true }).click()
  await ready(trial, 1)
  assert(await page.evaluate(() => window.__assets.room.face.hasExpressions))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
