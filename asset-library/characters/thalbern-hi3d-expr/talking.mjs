// pnpm exec tsx talking.mjs. Render the same sampled line through both real GLBs.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, writeFileSync, readFileSync } from "node:fs"
import { chromium } from "@playwright/test"
import { sampleTalk, talkDuration, talkSource } from "../../ui/speech-preview.ts"

const trial = "thalbern-hi3d-expr"
const original = "thalbern-hand-sculpt"
const url = "http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=" + trial + "&compare=1&lod=0&clip=Idle&at=0.6&view=face"
const voice = "am_onyx"
const frames = Math.ceil(talkDuration(voice) * 30)
const browser = await chromium.launch({ channel: "chromium" })
try {
  const page = await browser.newPage({ viewport: { width: 1152, height: 800 } })
  const errors = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 250))
  })
  const ready = async (id) => {
    await page.waitForFunction((path) => window.__assets?.ready === path, id + "/lod0.glb", { timeout: 45000 }).catch(async error => {
      console.error(page.url(), await page.evaluate(() => window.__assets?.ready), errors)
      throw error
    })
    console.log("Loaded", id)
  }
  const button = (name) => page.getByRole("group", { name: "Expression preview" }).getByRole("button", { name, exact: true })
  const pose = () => page.evaluate(() => window.__assets.room.face.pose.toArray())
  const media = page.locator('audio[src*="voice-previews/"]')
  const control = (name) => page.getByRole("button", { name, exact: true })
  const playing = async () => {
    await page.waitForFunction(() => {
      const a = document.querySelector('audio[src*="voice-previews/"]')
      return !a.paused && !a.muted && a.volume > 0 && a.currentTime > 0.25 && a.readyState >= 3
    })
  }
  const snapshot = () => media.evaluate((a) => ({
    time: a.currentTime, paused: a.paused, clip: window.__assets.room.action.time, pose: window.__assets.room.face.pose.toArray(),
  }))
  const checkPause = async () => {
    await page.waitForTimeout(120)
    const held = await snapshot()
    assert.ok(held.paused)
    await page.waitForTimeout(250)
    assert.deepEqual(await snapshot(), held)
    const { open, round } = sampleTalk(voice, held.time)
    assert.deepEqual(held.pose.slice(0, 2), [open, round])
    return held
  }

  await page.goto(url + "&expression=talk", { waitUntil: "domcontentloaded", timeout: 90000 })
  await ready(trial)
  assert.deepEqual(await pose(), [0, 0, 0, 0])
  assert.equal(await media.getAttribute("src"), talkSource(voice))
  assert.ok(await media.evaluate(a => a.paused))
  await button("Play line").click()
  await playing()
  // Trigger the actual Time button on an open vowel, in the same frame.
  await page.waitForFunction(() => {
    if (window.__assets.room.face.pose.x <= 0.55) return false
    const pause = [...document.querySelectorAll("button")].find(b => b.textContent === "Pause")
    pause.click()
    return true
  })
  const held = await checkPause()
  assert.ok(held.pose[0] > 0)
  console.log("Paused", held)
  await page.screenshot({ path: "proof/paused.png" })
  await page.keyboard.press("b")
  await ready(original)
  const other = await checkPause()
  assert.equal(held.time, other.time)
  assert.deepEqual(held.pose, other.pose)
  assert.ok(Math.abs(held.clip - other.clip) < 0.001)
  console.log("Held on B", other)
  await button("Resume speech").click()
  await playing()
  await page.waitForTimeout(250)
  assert.notEqual((await snapshot()).time, held.time)
  await button("Pause speech").click()
  await checkPause()
  await control("Play").click()
  await playing()
  await page.keyboard.press("k")
  await checkPause()
  await button("Replay line").click()
  await playing()
  await page.keyboard.press("Space")
  await checkPause()
  await button("Neutral").click()
  await page.waitForFunction(() => window.__assets.room.face.pose.length() === 0)
  assert.ok((await snapshot()).paused)
  await button("Play line").click()
  await playing()
  const previous = await media.elementHandle()
  await control("Card").click()
  assert.ok(await previous.evaluate(a => a.paused))
  assert.ok(await media.evaluate(a => a.paused))
  assert.deepEqual(errors, [])
  console.log("Verified audio, main and speech controls, K, Space, neutral and card")
  for (const [id, expected] of [["lyra", "af_aoede"], ["poppen", "am_liam"], ["wollandora", "bf_lily"]]) {
    await page.goto(url.split("?")[0] + "?id=" + id + "&lod=1&compare=1", { waitUntil: "domcontentloaded" })
    await page.waitForFunction(() => window.__assets?.ready)
    assert.equal(await media.getAttribute("src"), talkSource(expected))
    await button("Play line").click()
    await playing()
    if (id !== "wollandora") await page.waitForFunction(() => window.__assets.room.face.pose.x > 0.2)
    await control("Pause").click()
    assert.ok(await media.evaluate(a => a.paused))
    console.log(id, expected, "played and paused")
  }
  assert.deepEqual(errors, [])
  if (process.argv.includes("--check-only")) {
    await browser.close()
    process.exit(0)
  }
  // Hold the identical idle frame for the side-by-side render.
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 })
  await ready(trial)
  await page.keyboard.press("b")
  await ready(original)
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
        { sample: sampleTalk(voice, (i % frames) / 30), yaw: i < frames ? 0 : (38 * Math.PI) / 180 }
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

execFileSync("bash", ["encode.sh", String(frames), "../../../public" + talkSource(voice)], { stdio: "inherit" })
