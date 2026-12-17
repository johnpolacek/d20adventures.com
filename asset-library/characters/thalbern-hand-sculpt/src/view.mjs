// Hold camera, clip and time across both switches.
import { chromium } from "@playwright/test"
import assert from "node:assert/strict"
import fs from "node:fs"
import sharp from "sharp"

const release = JSON.parse(fs.readFileSync("figure.json", "utf8"))
const base = "thalbern-hand-polish"
const url =
  (process.env.STAGE_BASE ?? "http://localhost:3000") + "/settings/realm-of-myr/assets?id=thalbern&v=" + release.id + "&compare=1"

fs.mkdirSync("proof", { recursive: true })
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-unsafe-swiftshader"] })
const page = await browser.newPage({ viewport: { width: 1360, height: 1000 } })
const errors = []
page.on("pageerror", (e) => errors.push(e.message))
page.on("console", (m) => {
  if (m.type() === "error" || /WebGL.*(?:error|invalid)/i.test(m.text())) errors.push(m.text().slice(0, 240))
})

const ready = (id, level = 0) =>
  page.waitForFunction((key) => window.__assets?.ready === key, id + "/lod" + level + ".glb", { timeout: 120000 })

async function load(clip, at, level = 0) {
  await page.goto(url + "&lod=" + level + "&clip=" + encodeURIComponent(clip) + "&at=" + at, {
    waitUntil: "domcontentloaded",
    timeout: 120000,
  })
  await ready(release.id, level)
}

const snapshot = () =>
  page.evaluate(() => {
    const { action, camera, controls } = window.__assets.room
    return [
      action.getClip().name,
      +action.time.toFixed(4),
      action.paused,
      camera.zoom,
      camera.near,
      camera.fov,
      ...[...camera.position.toArray(), ...controls.target.toArray()].map((v) => +v.toFixed(5)),
    ]
  })

async function capture(name) {
  // The high-detail equipment loads after the GLB.
  await page.waitForFunction(() => {
    const { figure, action } = window.__assets.room
    return action.getClip().name !== "Swing" || !!figure.getObjectByName("hero:arming-sword")
  })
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
      camera.near = 0.05
      camera.zoom = 1
      camera.updateProjectionMatrix()
      // The near plane clears the intervening thigh for the palm study.
      if (yaw === -112) {
        camera.near = 0.505
        camera.zoom = 1.2
        camera.updateProjectionMatrix()
      }
      if (yaw === 69 || yaw === -67) {
        camera.zoom = 1.24
        camera.updateProjectionMatrix()
      }
      if (Math.abs(yaw) === 25 || Math.abs(yaw) === 93) {
        camera.zoom = 1.6
        camera.updateProjectionMatrix()
      }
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

const shots = [
  ["right-thumb", "Idle", 0.6, "RightHandThumb3", 0.31, -25, -0.12],
  ["left-thumb", "Idle", 0.6, "LeftHandThumb3", 0.31, 25, -0.12],
  ["right-ring", "Idle", 0.6, "RightHandRing1", 0.31, -93, -0.22],
  ["left-ring", "Idle", 0.6, "LeftHandRing1", 0.31, 93, -0.22],
  ["back-left", "Idle", 0.6, "LeftHandMiddle1", 0.27, 69, 0.09],
  ["inside-left", "Idle", 0.6, "LeftHandMiddle1", 0.3, -112, -0.2],
  ["back-right", "Idle", 0.6, "RightHandMiddle1", 0.27, -67, 0.075],
  ["grip", "Shoot", 1.4, [-0.14, 1.525, 0.647], 0.56, -84, 0.12],
  ["draw", "Shoot", 1.4, [-0.11, 1.55, 0.04], 0.62, -59, 0.0],
  ["idle-left", "Idle", 0.6, "LeftHandMiddle1", 0.42, 35, 0.08],
  ["sword-right", "Swing", 0.4, "RightHandMiddle1", 0.48, -35, 0.1],
  ["palm", "Shoot", 1.4, "LeftHandRing2", 0.6, 103, -0.16],
  ["mid", "Shoot", 1.4, [-0.14, 1.525, 0.647], 0.56, -84, 0.12, 1],
  ["mid-draw", "Shoot", 1.4, [-0.11, 1.55, 0.04], 0.62, -59, 0, 1],
  ["far", "Bow Idle", 0, "LeftHandRing2", 0.6, -84, 0.12, 2],
]

try {
  // Load a model once per pose. Switching it for every angle needlessly
  // keeps several high-resolution atlases alive in the browser.
  const groups = Map.groupBy(shots, ([, clip, time, , , , , lod = 0]) => [clip, time, lod].join("/"))
  for (const group of groups.values()) {
    const [, clip, time, , , , , lod = 0] = group[0]
    await load(clip, time, lod)
    const cameras = new Map()
    for (const version of ["hands", "previous", "base"]) {
      if (version === "previous") {
        await page.keyboard.press("b")
        await ready(release.previous, lod)
      }
      if (version === "base") {
        await page.getByRole("group", { name: "Version history" }).getByText("Hand polish", { exact: true }).click()
        await ready(base, lod)
      }
      for (const [name, , , center, d, yaw, tilt] of group) {
        await frame(center, d, yaw, tilt)
        await capture(name + "-" + version)
        const current = await snapshot()
        assert.deepEqual(current.slice(0, 3), [clip, time, true])
        if (version === "hands") cameras.set(name, current)
        else assert.deepEqual(current, cameras.get(name))
        console.log(version, name)
      }
    }
  }
} finally {
  await browser.close()
  if (errors.length) console.error("Browser errors:", errors)
}
assert.deepEqual(errors, [])

// Use untouched browser captures for each panel.
async function sheet(file, rows, width, height) {
  const layers = []
  for (const [i, row] of rows.entries()) {
    for (const [j, [image, label]] of row.entries()) {
      const top = i * (height + 48)
      const left = j * (width + 4)
      const caption = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="48">` +
          `<text x="14" y="31" font-family="Helvetica, Arial" font-size="20" fill="#f4e6cf">${label}</text></svg>`,
      )
      const input = await sharp("proof/" + image + ".webp")
        .resize(width, height)
        .png()
        .toBuffer()
      layers.push({ input: caption, left, top }, { input, left, top: top + 48 })
    }
  }
  await sharp({
    create: { width: width * 2 + 4, height: (height + 48) * rows.length, channels: 3, background: "#18191b" },
  })
    .composite(layers)
    .webp({ quality: 94 })
    .toFile(file + ".webp")
}

const pair = (key, label) => [
  [key + "-base", "Hand polish · " + label],
  [key + "-hands", "Hand sculpt · " + label],
]

await sheet(
  "hands-grip",
  [
    pair("grip", "Left hand, Shoot 1.40 s"),
    pair("palm", "Curled fingers, Shoot 1.40 s"),
    pair("draw", "Right hand, Shoot 1.40 s"),
  ],
  640,
  480,
)
await sheet(
  "hands-detail",
  [pair("idle-left", "Left hand &amp; cuff, Idle 0.60 s"), pair("sword-right", "Right hand, Swing 0.40 s")],
  640,
  480,
)
await sheet(
  "hands-lods",
  [pair("mid", "Left hand, Shoot, LOD1"), pair("mid-draw", "Right hand, Shoot, LOD1"), pair("far", "Bow Idle, LOD2")],
  640,
  480,
)

await sheet(
  "hands",
  [
    pair("back-left", "Left hand, Idle 0.60 s"),
    pair("inside-left", "Palm, Idle 0.60 s"),
    pair("back-right", "Right hand, Idle 0.60 s"),
  ],
  740,
  600,
)

await sheet(
  "hands-nails",
  [
    pair("right-thumb", "Right thumb"),
    pair("left-thumb", "Left thumb"),
    pair("right-ring", "Right ring finger"),
    pair("left-ring", "Left ring finger"),
  ],
  640,
  480,
)
