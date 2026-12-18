// pnpm exec tsx talking.mjs. Render the same sampled line through both real GLBs.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, writeFileSync, readFileSync } from "node:fs"
import { chromium } from "@playwright/test"
import { sampleTalk, talkDuration } from "../../ui/speech-preview.ts"

const trial = "thalbern-hi3d-expr"
const original = "thalbern-hand-sculpt"
const url = "http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=" + trial + "&compare=1&lod=0&clip=Idle&at=0.6&view=face"
const browser = await chromium.launch({ channel: "chromium" })
try {
  const page = await browser.newPage({ viewport: { width: 1152, height: 800 } })
  const errors = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 250))
  })
  const ready = (id) => page.waitForFunction((path) => window.__assets?.ready === path, id + "/lod0.glb", { timeout: 90000 })
  const button = (name) => page.getByRole("group", { name: "Expression preview" }).getByRole("button", { name, exact: true })
  const pose = () => page.evaluate(() => window.__assets.room.face.pose.toArray())
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 })
  await ready(trial)
  assert.deepEqual(await pose(), [0, 0, 0, 0])
  await button("Talk").click()
  await page.waitForFunction(() => window.__assets.room.face.pose.x > 0.55)
  await button("Pause speech").click()
  await page.waitForTimeout(120)
  const held = await pose()
  await page.waitForTimeout(200)
  assert.deepEqual(await pose(), held)
  await page.keyboard.press("b")
  await ready(original)
  await page.waitForTimeout(200)
  assert.deepEqual(await pose(), held)
  console.log("Held on B", held)
  await button("Resume speech").click()
  await page.waitForFunction((open) => window.__assets.room.face.pose.x !== open, held[0])
  await button("Neutral").click()
  await page.waitForFunction(() => window.__assets.room.face.pose.length() === 0)
  const frames = Math.round(talkDuration * 30)
  for (const id of [original, trial]) {
    if (id === trial) {
      await page.keyboard.press("b")
      await ready(trial)
    }
    await page.waitForTimeout(500)
    const out = "proof/" + id
    mkdirSync(out, { recursive: true })
    for (let i = 0; i < frames * 2; i++) {
      const jpeg = await page.evaluate(
        ({ sample, yaw }) => {
          const { camera, controls, figure, face, renderer, scene } = window.__assets.room
          const t = controls.target
          figure.getObjectByName("Head").getWorldPosition(t)
          t.y += 0.073
          t.z += 0.087
          camera.position.set(t.x + 0.65 * Math.sin(yaw), t.y + 0.004, t.z + 0.65 * Math.cos(yaw))
          camera.zoom = 1.42
          camera.updateProjectionMatrix()
          controls.update()
          face.before()
          face.preview(sample)
          renderer.render(scene, camera)
          const canvas = renderer.domElement
          const square = document.createElement("canvas")
          square.width = square.height = 608
          const size = Math.min(canvas.width, canvas.height)
          square.getContext("2d").drawImage(canvas, (canvas.width - size) / 2, (canvas.height - size) / 2, size, size, 0, 0, 608, 608)
          return square.toDataURL("image/jpeg", 0.97).split(",")[1]
        },
        { sample: sampleTalk((i % frames) / 30), yaw: i < frames ? 0 : (38 * Math.PI) / 180 }
      )
      writeFileSync(out + "/" + i + ".jpg", Buffer.from(jpeg, "base64"))
      if (i % 60 === 0) console.log(id, i)
    }
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(readFileSync("proof/" + original + "/0.jpg"), readFileSync("proof/" + trial + "/0.jpg"))
} finally {
  await browser.close()
}

// This scratch voice stays local. The viewer uses only the sampled mouth motion.
execFileSync("say", ["-v", "Daniel", "-r", "152", "-o", "proof/line.aiff", "Keep your voice down. Two more riders are coming through the woods."])
execFileSync("ffmpeg", [
  "-loglevel",
  "error",
  "-y",
  "-i",
  "proof/line.aiff",
  "-af",
  "adelay=450:all=1,apad=pad_dur=0.65,volume=0.78",
  "-ac",
  "1",
  "-ar",
  "24000",
  "-f",
  "f32le",
  "proof/line.raw",
])
execFileSync("bash", ["encode.sh"], { stdio: "inherit" })
