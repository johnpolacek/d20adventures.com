// Matched camera captures from the library's own render loop.
import { chromium } from "@playwright/test"
import sharp from "sharp"
import assert from "node:assert/strict"
import { readFileSync, mkdirSync } from "node:fs"
import { execFileSync } from "node:child_process"
const args = process.argv.slice(2),
  polished = "thalbern-hi3d-polish",
  base = "thalbern-hi3d"
const hd = args.includes("proof")
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-unsafe-swiftshader"] })
const page = await browser.newPage({
  viewport: { width: 1420, height: 1140 },
  deviceScaleFactor: args.includes("eyes")
    ? 1.8
    : hd && !args.includes("controls") && !args.includes("reel")
      ? 1.35
      : 1,
})
const out = hd ? "proof/" : "work/"
const initialLod = args.includes("history") ? 1 : 0
const address =
  (process.env.BASE || "http://localhost:3000") +
  `/settings/realm-of-myr/assets?id=thalbern&lod=${initialLod}` +
  (args.includes("shoot")
    ? "&clip=Shoot&at=1.4&compare=1"
    : args.includes("history")
      ? "&clip=Sprint&at=0.6"
      : "&clip=Idle&at=0.6")
const ready = (id, l) =>
  page.waitForFunction(([id, l]) => window.__assets?.ready === id + "/lod" + l + ".glb", [id, l], { timeout: 90000 })
const button = (name) => page.getByRole("button", { name, exact: true })
const errors = []
page.on("pageerror", (e) => errors.push(e.message))
page.on("console", (m) => {
  if (m.type() === "error") errors.push([page.url(), m.text().slice(0, 330)])
})
let current = args.includes("base") ? base : polished
async function shot(label, y, d, angle, pitch = 0, t = 0.6) {
  const loc = await page.evaluate(
    ({ y, d, angle, pitch, t }) => {
      const r = window.__assets.room,
        T = r.controls.target,
        P = r.camera.position
      r.action.paused = true
      r.action.time = t
      r.mixer.update(0)
      r.armed?.after(r.action.getClip().name, t, r.action.getEffectiveWeight())
      r.figure.updateMatrixWorld(true)
      const a = (angle * Math.PI) / 180
      if (y === "eyes") {
        const head = r.figure.getObjectByName("Head")
        head.localToWorld(T.set(0.0025, 0.098, 0.102))
      } else if (Array.isArray(y)) T.fromArray(y)
      else T.set(0, y, 0.05)
      P.set(T.x + d * Math.sin(a), T.y + pitch, T.z + d * Math.cos(a))
      for (let i = 0; i < 4; i++) r.controls.update()
      return [r.action.getClip().name, r.action.time, r.figure.position.y]
    },
    { y, d, angle, pitch, t },
  )
  if (!args.includes("reel")) await page.waitForTimeout(210)
  const data = await page.evaluate(async () => {
    const blob = await window.__assets.capture()
    return new Promise((resolve) => {
      const f = new FileReader()
      f.onload = () => resolve(f.result.split(",")[1])
      f.readAsDataURL(blob)
    })
  })
  const canvas = sharp(Buffer.from(data, "base64"))
  if (args.includes("reel")) {
    await canvas
      .resize(950, 800, { fit: "cover" })
      .png({ compressionLevel: 1 })
      .toFile("work/reel/" + label + ".png")
    return
  }
  if (y === "eyes") {
    const { width, height } = await canvas.metadata()
    canvas.extract({ left: Math.floor(width / 2) - 636, top: Math.floor(height / 2) - 221, width: 1272, height: 442 })
  }
  await canvas.webp({ quality: 97 }).toFile(out + (current === base ? "before-" : "after-") + label + ".webp")
  console.log(current, label, ...loc)
}
async function series() {
  for (const [name, a] of [
    ["face", 0],
    ["portrait", 34],
    ["side", 90],
    ["left", -57],
    ["rear", 155],
  ])
    await shot(name, 1.632, 0.658, a, 0.008)
  if (current === polished) {
    await shot("close", 1.647, 0.372, 1, 0.001)
    await shot("blink", 1.647, 0.399, 7, 0.01, 1.7)
    await shot("lower", 1.647, 0.411, 15, 0.01, 1.63)
  }
  await shot("bust", 1.5, 1.23, 20, 0.06)
  await shot("front", 0.908, 3.95, 2, 0.145)
  await shot("gear", 1.21, 1.32, -12, 0.12)
  await shot("back", 0.91, 3.95, 165, 0.145)
  await shot("profile", 0.91, 3.95, 90, 0.145)
}
const meta = JSON.parse(readFileSync("figure.json"))
async function panels() {
  const visible = await button("Show controls").count()
  if (visible) await button("Show controls").click()
  await button("Polished").waitFor({ state: "visible" })
}
async function checkSwitch() {
  await panels()
  const snapshot = () =>
    page.evaluate(() => {
      const r = window.__assets.room
      return [
        r.action.getClip().name,
        r.action.time,
        r.action.paused,
        ...[...r.camera.position.toArray(), ...r.controls.target.toArray()].map((x) => +x.toFixed(6)),
      ]
    })
  assert.ok((await snapshot())[4] > 1.45)
  await button("Face").click()
  await page.waitForTimeout(300)
  const initial = await snapshot()
  assert.equal(initial[0], "Idle")
  assert.equal(initial[2], true)
  assert.ok(initial[4] > 1.45)
  await page.screenshot({ path: out + "compare.jpg", quality: 93 })
  for (const mode of ["Previous", "Polished", "b", "b"]) {
    const next = current === polished ? base : polished
    if (mode === "b") await page.keyboard.press("b")
    else await button(mode).click()
    await ready(next, 0)
    await page.waitForTimeout(260)
    assert.deepEqual(await snapshot(), initial)
    assert.equal(new URL(page.url()).searchParams.get("v"), next === polished ? null : base)
    current = next
  }
  console.log("Switch via buttons and keyboard OK", initial)
  await page.getByRole("radio", { name: "Dark", exact: true }).first().click()
  await page.waitForTimeout(510)
  await page.screenshot({ path: out + "dark-compare.jpg", quality: 90 })
  await button("Full figure").click()
  await page.waitForTimeout(380)
  assert.ok((await snapshot())[4] < 1.4)
  await page.screenshot({ path: out + "full-controls.jpg", quality: 90 })
  await button("Hide controls").click()
}
// Compare a single-level trial with a different clip set, then a
// historical release. Check the desired detail and clip survive both.
async function checkHistory() {
  await panels()
  const entry = (id) => page.locator(".up-lib-version").filter({ has: page.getByText(id, { exact: true }) })
  const selected = async (id, l, clip) => {
    await ready(id, l)
    assert.equal(await entry(id).getAttribute("aria-pressed"), "true")
    assert.equal(new URL(page.url()).searchParams.get("v"), id === polished ? null : id)
    const state = await page.evaluate(() => {
      const r = window.__assets.room
      return [
        r.action.getClip().name,
        r.action.paused,
        r.action.time,
        ...r.camera.position.toArray(),
        ...r.controls.target.toArray(),
      ]
    })
    assert.deepEqual(state.slice(0, 3), [clip, true, 0.6])
    return state.slice(3).map((v) => +v.toFixed(6))
  }
  const camera = await selected(polished, 1, "Sprint")
  for (const [id, l, clip] of [
    ["thalbern-rodin-plain", 0, "Idle"],
    ["thalbern-new", 1, "Idle"],
    [base, 1, "Sprint"],
  ]) {
    await entry(id).click()
    assert.deepEqual(await selected(id, l, clip), camera)
    await page.keyboard.press("b")
    assert.deepEqual(await selected(polished, 1, "Sprint"), camera)
    await page.keyboard.press("b")
    assert.deepEqual(await selected(id, l, clip), camera)
  }
  console.log("Version history, clip fallback, held camera and B verified")
}
async function animate() {
  await panels()
  for (const [l, lod] of meta.lods.entries()) {
    if (l) await button(lod.triangles.toLocaleString("en-US")).click()
    await ready(polished, l)
    const names = await page.evaluate(() => window.__assets.room.clips.map((c) => c.name))
    assert.deepEqual(names.sort(), meta.clips.slice().sort())
    for (const [clip, t] of Object.entries({
      Idle: 0.6,
      Walk: 0.43,
      Shoot: 1.41,
      Swing: 0.4,
      ...(l === 0 ? { Combo: 0.7, Dodge: 0.3, Fall: 1.33, Sprint: 0.7 } : {}),
    })) {
      await button(clip).click()
      await page.waitForFunction((c) => window.__assets.room.action.getClip().name === c, clip)
      await page.keyboard.press("k")
      await page.waitForFunction(() => {
        const r = window.__assets.room
        return !r.action.paused && r.action.time > 0.035
      })
      await page.waitForTimeout(300)
      await page.keyboard.press("k")
      await page.waitForFunction(() => window.__assets.room.action.paused)
      await shot(
        clip + l,
        clip === "Fall" ? 0.48 : 0.91,
        clip === "Swing" || clip === "Combo" || clip === "Shoot" ? 4.69 : 4.02,
        clip === "Shoot" ? 32 : clip === "Swing" ? -28 : 15,
        0.12,
        t,
      )
      // Check the live renderer after changing clips. A stopped action
      // must release the corrective shapes before the next pose.
      const weights = await page.evaluate(() => {
        let result
        window.__assets.room.figure.traverse((obj) => {
          if (obj.morphTargetDictionary?.["Curl.L"] !== undefined) result = Array.from(obj.morphTargetInfluences)
        })
        return result
      })
      assert.deepEqual(weights, clip === "Shoot" ? [1, 1, 0, 1] : [0, 0, 0, 0], clip + " corrective shapes at LOD " + l)
      if (clip === "Shoot") {
        await shot("sleeve-lod" + l, [-0.126, 1.52, -0.098], 0.823, -60, 0.328, 1.4)
        await shot("shot-detail" + l, [-0.082, 1.513, 0.135], 1.79, -42, 0.105, 1.4)
      }
      if (clip === "Idle") await shot("detail" + l, 1.62, 0.76, 22, 0.01)
    }
  }
  console.log("All 20 clips present at each LOD. Idle, Walk, Shoot and Swing playback verified for each.")
}
async function shoot() {
  await panels()
  const checkPose = async () => {
    const state = await page.evaluate(() => {
      const r = window.__assets.room
      return [
        r.action.getClip().name,
        r.action.time,
        r.action.paused,
        ...r.camera.position.toArray(),
        ...r.controls.target.toArray(),
      ].map((v) => (typeof v === "number" ? +v.toFixed(6) : v))
    })
    assert.deepEqual(state.slice(0, 3), ["Shoot", 1.4, true])
    return state
  }
  const initial = await checkPose()
  if (hd && !args.includes("reel") && current === polished) {
    for (const id of [base, polished]) {
      await page.keyboard.press("b")
      await ready(id, 0)
      await page.waitForTimeout(350)
      assert.deepEqual(await checkPose(), initial)
    }
    console.log("Shoot comparison matched on both figures")
  }
  if (args.includes("reel")) {
    mkdirSync("work/reel", { recursive: true })
    if (args.includes("sleeve")) return sleeveComparison()
    for (let i = 0; i < 64; i++) await shot(String(i), [-0.056, 1.362, 0.127], 2.27, -55, 0.23, i / 30)
    encode("", 30, 64, "shoot.mp4")
    return
  }
  if (args.includes("sweep")) {
    for (const i of [20, 24, 26, 28, 30, 32, 34, 36, 42, 46, 48, 50, 52, 54, 56, 58]) {
      const center = await page.evaluate((i) => {
        const r = window.__assets.room
        r.action.paused = true
        r.action.time = i / 30
        r.mixer.update(0)
        const elbow = r.figure.getObjectByName("RightForeArm")
        return elbow.localToWorld(r.controls.target.clone().set(0, 0, 0)).toArray()
      }, i)
      await shot("sleeve-" + i, center, 0.692, -97, 0.12, i / 30)
    }
    return
  }
  if (args.includes("sleeve")) {
    for (const [name, center, d, angle, pitch] of [
      ["rear", [-0.09, 1.494, -0.15], 0.883, 147, 0.063],
      ["upper", [-0.126, 1.52, -0.098], 0.823, -60, 0.328],
      ["side", [-0.138, 1.495, -0.135], 1.066, -89, 0.008],
      ["outer", [-0.13, 1.439, -0.23], 0.73, -128, 0.11],
      ["under", [-0.138, 1.48, -0.17], 0.744, -78, -0.245],
      ["high", [-0.081, 1.5, -0.164], 0.575, -68, 0.866],
    ])
      await shot("sleeve-" + name, center, d, angle, pitch, 1.4)
    return
  }
  if (args.includes("joints")) {
    for (const [name, center, d, angle, pitch] of [
      ["back", [-0.1, 1.438, -0.104], 1.59, -174, 0.19],
      ["low", [-0.078, 1.508, 0.133], 1.83, -53, -0.133],
      ["front", [-0.072, 1.51, 0.22], 1.64, -17, 0.01],
      ["knuckles", [-0.165, 1.55, 0.616], 0.645, -27, 0.078],
      ["thumb", [-0.165, 1.55, 0.616], 0.645, -87, 0.125],
      ["draw", [-0.11, 1.55, 0.04], 0.72, -59, 0],
      ["over", [-0.1, 1.5, 0.03], 1.1, -85, 1.1],
    ])
      await shot("shot-" + name, center, d, angle, pitch, 1.4)
    await shot("shot-open", [-0.11, 1.55, -0.04], 0.72, -59, 0, 1.6)
    return
  }
  const times = args.includes("quick")
    ? [1.4, 1.6]
    : [0, 0.14, 0.27, 0.4, 0.54, 0.8, 1, 1.2, 1.4, 1.5, 1.53, 1.6, 1.75, 1.85, 1.95, 2.05, 2.13]
  for (const t of times) {
    await shot("shot-" + Math.round(t * 100), [-0.06, 1.41, 0.12], 2.02, -63, 0.17, t)
  }
  for (const [name, center, d, angle, pitch] of [
    ["high", [-0.095, 1.57, 0.21], 1.45, -32, 0.69],
    ["profile", [-0.075, 1.505, 0.188], 1.61, -93, 0.04],
    ["reverse", [0, 1.49, 0.16], 1.94, 57, 0.12],
    ["face", [-0.1, 1.58, 0.025], 0.87, -48, 0.03],
    ["hand", [-0.14, 1.525, 0.647], 0.65, -84, 0.139],
  ])
    await shot("shot-" + name, center, d, angle, pitch, 1.4)
}
// The B toggle is reserved for the in-game figure. Compare two local
// polish builds in this capture browser without swapping files on disk.
async function sleeveComparison() {
  const previous = readFileSync(process.env.PREVIOUS_GLB)
  const views = [
    [[-0.145, 1.496, -0.152], 1.07, -68, 0.26],
    [[-0.12, 1.45, -0.202], 0.979, 156, 0.129],
  ]
  const header = Buffer.from(`<svg width="1520" height="50" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="#211d1a"/>
    <g font-family="Helvetica, sans-serif" font-size="19" text-anchor="middle" fill="#f1dec4" letter-spacing="2">
      <text x="380" y="32">PREVIOUS POLISH</text><text x="1140" y="32">REVISED</text>
    </g></svg>`)
  let frame
  for (const pass of ["new", "old"]) {
    if (pass === "old") {
      let loaded = false
      await page.route(
        (url) => url.pathname.endsWith("/" + polished + "/lod0.glb"),
        (route) => {
          loaded = true
          return route.fulfill({ body: previous, contentType: "model/gltf-binary" })
        },
      )
      await page.reload({ waitUntil: "domcontentloaded" })
      await ready(polished, 0)
      await page.waitForTimeout(510)
      assert.ok(loaded, "Previous GLB not loaded")
      await panels()
    }
    assert.equal(await page.evaluate(() => window.__assets.room.action.getClip().name), "Shoot")
    frame = 0
    for (const view of views) {
      for (let i = 23; i <= 58; i++, frame++) {
        await shot(pass + frame, ...view, i / 30)
        if (pass === "new") continue
        const row = await Promise.all(
          ["old", "new"].map(async (side, j) => ({
            input: await sharp("work/reel/" + side + frame + ".png")
              .resize(760, 640)
              .png()
              .toBuffer(),
            left: j * 760,
            top: 50,
          })),
        )
        await sharp({ create: { width: 1520, height: 690, channels: 3, background: "#211d1a" } })
          .composite([{ input: header, left: 0, top: 0 }, ...row])
          .png({ compressionLevel: 1 })
          .toFile("work/reel/pair" + frame + ".png")
      }
    }
  }
  encode("pair", 15, frame, "sleeve-revision.mp4")
}

function encode(prefix, fps, frames, file) {
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-y",
    "-framerate",
    String(fps),
    "-i",
    "work/reel/" + prefix + "%d.png",
    "-frames:v",
    String(frames),
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    "-c:v",
    "libx264",
    "-crf",
    "16",
    out + file,
  ])
}

async function ui() {
  await page.goto(new URL("/ui?look=ledger", address).href, { waitUntil: "domcontentloaded", timeout: 120000 })
  for (const colorScheme of ["Dark", "Light"]) {
    await page.getByRole("radio", { name: colorScheme, exact: true }).first().click()
    await page.waitForTimeout(500)
    await page.screenshot({ path: "work/" + colorScheme + ".jpg", quality: 80 })
  }
}

try {
  await page.goto(
    address + (args.includes("controls") ? "&compare=1&view=face" : "") + (current === base ? "&v=" + base : ""),
    { waitUntil: "domcontentloaded", timeout: 120000 },
  )
  await ready(current, initialLod)
  await page.waitForTimeout(510)
  if (args.includes("controls")) await checkSwitch()
  if (args.includes("animate")) await animate()
  if (args.includes("history")) await checkHistory()
  else if (args.includes("shoot")) await shoot()
  else if (args.includes("eyes")) {
    for (const [name, angle, pitch, time] of [
      ["front", 1, 0, 0.6],
      ["left", -54, 0.022, 0.6],
      ["right", 47, 0.035, 0.6],
      ["blink", -14, -0.019, 1.7],
      ["lower", -32, 0, 1.63],
      ["side", -80, 0, 0.6],
    ])
      await shot("eyes-" + name, "eyes", 0.613, angle, pitch, time)
  } else if (!args.includes("controls") && !args.includes("animate")) await series()
  if (args.includes("ui")) {
    console.log("library errors", errors)
    await ui()
  }
  assert.equal(errors.length, 0)
} finally {
  console.log("errors", errors)
  await browser.close()
}
