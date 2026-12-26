// pnpm assets:review <figure> [--against=<figure>] [--move=Cast@0.6] [--out=<dir>] [--check-only]
// Use a local Asset Library page. Each column is one export, each row one pose.
import { createHash } from "node:crypto"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { chromium, type Page } from "@playwright/test"
import sharp from "sharp"
import type { AnimationAction, AnimationMixer, Object3D, PerspectiveCamera } from "three"
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type { Figure } from "../types"
import { checkDetail, inspectDetail } from "./detail"
import { apart } from "./extras/one-draw"
import { gltfIO } from "./gltf"
import { handWidths } from "./hand-widths"

type Model = Figure & { motion?: { idle?: string; lands?: Record<string, number> } }
type Pose = { clip: string; at: number }
type View = Pose & { name: string; bone?: string; distance: number; yaw: number; lift?: number }
type Studio = Window & {
  __assets?: {
    ready?: string
    room: { action: AnimationAction; mixer: AnimationMixer; camera: PerspectiveCamera; controls: OrbitControls; figure: Object3D }
    capture: () => Promise<Blob>
  }
}

const idleClip = (figure: Model) => figure.motion?.idle ?? (figure.clips.includes("Idle") ? "Idle" : figure.clips[0])

export function reviewViews(figure: Model, move?: string, fingers = false): View[] {
  const idle = idleClip(figure)
  if (!idle) throw new Error("Review needs an animated figure")
  const still = { clip: idle, at: 0.6 }
  const views: View[] = [
    { ...still, name: "front", distance: 3.95, yaw: 0 },
    { ...still, name: "back", distance: 3.95, yaw: 170 },
    { ...still, name: "portrait", bone: "Head", distance: 0.85, yaw: 32 },
    { ...still, name: "profile", bone: "Head", distance: 0.71, yaw: -88 },
    { ...still, name: "eyes", bone: "Head", distance: 0.6, yaw: 0 },
    { ...still, name: "lids", bone: "Head", distance: 0.6, yaw: -53 },
  ]
  if (fingers) {
    for (const side of ["Left", "Right"]) {
      const sign = side === "Left" ? 1 : -1
      const name = side.toLowerCase()
      views.push(
        { ...still, name: name + "-back", bone: side + "HandMiddle1", distance: 0.31, yaw: sign * 69, lift: 0.08 },
        { ...still, name: name + "-thumb", bone: side + "HandThumb3", distance: 0.31, yaw: sign * 25, lift: -0.12 },
        { ...still, name: name + "-ring", bone: side + "HandRing1", distance: 0.31, yaw: sign * 93, lift: -0.22 }
      )
    }
  }
  const chosen = ["Shoot", "Cast", "Swing", "Walk"].find((c) => figure.clips.includes(c))
  if (!move && !chosen) return views
  const [clip, time, extra] = (move ?? chosen!).split("@")
  const cue = figure.motion?.lands?.[clip]
  const at = time === undefined ? (cue === undefined ? 0.4 : Math.max(0, cue - 0.1)) : Number(time)
  if (!figure.clips.includes(clip) || extra !== undefined || time === "" || !Number.isFinite(at) || at < 0) throw new Error(`Invalid move ${move}, use Clip@seconds`)
  return views.concat([
    { clip, at, name: "pose", distance: 3.95, yaw: -30 },
    { clip, at, name: "left-hand", bone: "LeftHand", distance: 0.67, yaw: 46, lift: 0.12 },
    { clip, at, name: "right-hand", bone: "RightHand", distance: 0.67, yaw: -46, lift: 0.12 },
    { clip, at, name: "left-elbow", bone: "LeftForeArm", distance: 0.92, yaw: 117, lift: 0.2 },
    { clip, at, name: "right-elbow", bone: "RightForeArm", distance: 0.92, yaw: -117, lift: 0.2 },
    ...[-0.2, 0, 0.2].map((offset, i) => ({
      clip,
      at: Math.max(0, at + offset),
      name: ["earlier", "rear", "later"][i],
      bone: "Spine2",
      distance: 2.1,
      yaw: -152,
      lift: 0.2,
    })),
  ])
}

const arg = (key: string) => process.argv.find((a) => a.startsWith(`--${key}=`))?.slice(key.length + 3)
const base = process.env.STAGE_BASE ?? "http://localhost:3000"
const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex")

async function inspect(id: string) {
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(id)) throw new Error(`Invalid figure ID ${id}`)
  const dir = `asset-library/characters/${id}`
  const figure = JSON.parse(await readFile(`${dir}/figure.json`, "utf8")) as Model
  if (figure.id !== id || !figure.lods.length) throw new Error(`Check ${dir}/figure.json`)
  const io = await gltfIO()
  const levels = []
  for (const { file } of figure.lods) {
    try {
      const bytes = await readFile(`${dir}/${file}`)
      const doc = apart(await io.readBinary(bytes))
      const detail = inspectDetail(doc)
      const hands = handWidths(doc, idleClip(figure), figure.height)
      checkDetail(detail, levels[0]?.detail ?? detail, figure.clips)
      levels.push({ file, sha256: sha(bytes), detail, hands })
      console.log(id, file, detail.clips.length, "clips,", detail.shapes.length, "animated shape tracks,", Object.keys(detail.eyes).join(" "))
    } catch (error) {
      throw new Error(`${id}/${file}: ${error}`)
    }
  }
  for (const { side, cuts } of levels[0].hands) {
    const sections = cuts.map(({ mm, contours }) => mm + "mm [" + contours.map((c) => c.idle + (c.closed ? "" : "?")).join(" ") + "]")
    console.log(id, side, idleClip(figure), "contour diameters from index side, mm", sections.join(", "))
  }
  return { figure, levels }
}

// The real loader can fall back to a different clip or detail level. Never
// label that fallback as evidence. Check the served bytes against disk too.
async function load(page: Page, model: Awaited<ReturnType<typeof inspect>>, lod: number, pose: Pose) {
  const id = model.figure.id
  const level = model.levels[lod]
  const file = id + "/" + level.file
  const search = new URLSearchParams({ id, v: id, lod: String(lod), clip: pose.clip, at: String(pose.at) })
  const url = `${base}/settings/realm-of-myr/assets?${search}`
  const [response] = await Promise.all([
    page.waitForResponse((r) => new URL(r.url()).pathname.endsWith("/" + file), { timeout: 60000 }),
    page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 }),
  ])
  if (!response.ok() || sha(await response.body()) !== level.sha256) throw new Error(`Wrong or stale export at ${file}`)
  await page.waitForFunction((key) => (window as Studio).__assets?.ready === key, file, { timeout: 60000 })
}

async function capture(page: Page, view: View, height: number, path: string) {
  const { image, at, anchor } = await page.evaluate(
    async ({ view, height }) => {
      const studio = (window as Studio).__assets!
      const { action, mixer, camera, figure, controls } = studio.room
      if (action?.getClip().name !== view.clip || !action.paused) throw new Error(`Expected paused ${view.clip}`)
      const end = action.getClip().duration
      if (view.name === "pose" && view.at > end) throw new Error(`${view.clip} ends at ${end} s, requested ${view.at} s`)
      const at = Math.min(view.at, end - 0.0001)
      action.time = at
      mixer.update(0)
      figure.updateMatrixWorld(true)
      const k = height / 1.8
      const target = controls.target
      target.set(0, height / 2, 0)
      let anchor = "body"
      if (view.bone) {
        const aliases = view.bone === "Spine2" ? ["Spine2", "Chest", "Spine1", "Spine"] : [view.bone]
        const joint = aliases.flatMap((bone) => ["", "mixamorig", "mixamorig:"].map((prefix) => figure.getObjectByName(prefix + bone))).find(Boolean)
        if (!joint) throw new Error(`Missing joint ${view.bone}, check this rig's bone names`)
        anchor = joint.name
        joint.getWorldPosition(target)
        if (view.bone === "Head") {
          target.y += 0.075 * k
          target.z += 0.055 * k
        }
      }
      const a = (view.yaw * Math.PI) / 180
      camera.position.set(target.x + view.distance * k * Math.sin(a), target.y + (view.lift ?? 0) * k, target.z + view.distance * k * Math.cos(a))
      controls.update()
      // Let attachments and the library's normal render loop see the new time.
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      const blob = await studio.capture()
      const image = await new Promise<string>((done) => {
        const reader = new FileReader()
        reader.onload = () => done(String(reader.result).split(",")[1])
        reader.readAsDataURL(blob)
      })
      return { image, at, anchor }
    },
    { view, height }
  )
  const frame = sharp(Buffer.from(image, "base64"))
  // Crop the central part of the unmodified camera view. Keep the actual
  // renderer's near plane, lighting and orbit limits for close inspection.
  if (view.name.endsWith("-thumb") || view.name.endsWith("-ring") || view.name.endsWith("-back")) {
    const { width, height } = await frame.metadata()
    const size = Math.round(Math.min(width, height) * 0.64)
    frame.extract({ left: Math.floor((width - size) / 2), top: Math.floor((height - size) / 2), width: size, height: size })
  }
  if (view.name === "eyes" || view.name === "lids") {
    const { width, height } = await frame.metadata()
    frame.extract({ left: Math.round(width * 0.25), top: Math.round(height * 0.27), width: Math.round(width * 0.5), height: Math.round(height * 0.37) })
  }
  await frame.webp({ quality: 96 }).toFile(path)
  return { ...view, at, anchor }
}

type Shot = View & { column: string; anchor: string }

async function sheet(out: string, name: string, columns: string[], shots: Shot[]) {
  const width = 430,
    height = 340,
    label = 30
  const cells = []
  const rows = shots.filter((shot) => shot.column === columns[0]).length
  for (const [x, column] of columns.entries()) {
    for (const [y, view] of shots.filter((shot) => shot.column === column).entries()) {
      const input = await sharp(`${out}/${column}/${view.name}.webp`).resize(width, height, { fit: "contain", background: "#100d0a" }).toBuffer()
      const left = x * width,
        top = y * (height + label)
      const clip = view.clip.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
      const caption = `${column}   /   ${view.name}   /   ${clip} ${view.at.toFixed(2)} s`
      cells.push(
        { input, left, top: top + label },
        {
          input: Buffer.from(`<svg width="${width}" height="${label}"><text x="12" y="21" font-family="sans-serif" font-size="15" fill="#f1e6d6">${caption}</text></svg>`),
          left,
          top,
        }
      )
    }
  }
  await sharp({ create: { width: width * columns.length, height: (height + label) * rows, channels: 3, background: "#302925" } })
    .composite(cells)
    .jpeg({ quality: 92 })
    .toFile(`${out}/${name}.jpg`)
}

async function main() {
  const id = process.argv[2]
  if (!id || id.startsWith("--")) throw new Error("pnpm assets:review <id> [--against=<id>] [--move=Clip@seconds] [--out=<dir>] [--check-only]")
  const model = await inspect(id)
  const models = [model]
  const before = arg("against")
  if (before && before !== id) models.unshift(await inspect(before))
  if (process.argv.includes("--check-only")) return
  const fingers = models.every((m) => m.levels[0].detail.fingers)
  const views = reviewViews(model.figure, arg("move"), fingers)
  if (models.length > 1) {
    for (const { clip } of views) {
      if (!models[0].figure.clips.includes(clip)) throw new Error(`${before} has no ${clip} clip. Compare a shared clip with --move or review the figures separately.`)
    }
  }
  const out = arg("out") || `lab/stage-art/raw/figure-reviews/${id}`
  const browser = await chromium.launch({ channel: "chromium", args: ["--enable-unsafe-swiftshader"] })
  try {
    const page = await browser.newPage({ viewport: { width: 1250, height: 1150 }, deviceScaleFactor: 1.25 })
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text())
    })
    const shots: Shot[] = []
    for (const asset of models) {
      const columns = []
      for (const [lod, level] of asset.levels.entries()) {
        const column = `${asset.figure.id}/lod${lod}`
        columns.push(column)
        await mkdir(`${out}/${column}`, { recursive: true })
        let clip = ""
        for (const view of views) {
          if (clip !== view.clip) {
            await load(page, asset, lod, view)
            clip = view.clip
          }
          const shot = await capture(page, view, asset.figure.height, `${out}/${column}/${view.name}.webp`)
          shots.push({ column, ...shot })
          if (errors.length) throw new Error(errors.join("\n"))
        }
        console.log(column, level.file, views.length, "views")
      }
      await sheet(out, asset.figure.id + "/sheet", columns, shots)
      if (fingers) await sheet(out, asset.figure.id + "/hands", columns, shots.filter((s) => s.bone?.includes("Hand")))
    }
    if (models.length > 1) await sheet(out, "compare", [before + "/lod0", id + "/lod0"], shots)
    await writeFile(`${out}/review.json`, JSON.stringify({ models: models.map((m) => ({ id: m.figure.id, levels: m.levels })), shots }, null, 2) + "\n")
    if (fingers) console.log("Review hands.jpg for finger widths, webs, single nails, cuff and grip. Follow asset-library/pipeline/hero-hands.md.")
    console.log("Inspect", out, "at full resolution, then check a played scene. See asset-library/README.md.")
  } finally {
    await browser.close()
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
}
