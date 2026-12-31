// Captures lab views over CDP from a real-GPU Chrome, like scripts/stage-verify.ts: one WebP (or PNG with --png) per shot
// from the Stage's own canvas, at 1350x900 CSS and device scale 2 (3:2, the paint-over models' shape).
//
//   pnpm exec next dev -p 3057
//   one-chrome run --cdp -- node --import tsx lab/stage-art/capture.ts --name=plain [--q=backdrop=stones-backdrop.webp] [--shots=stones,river] [--camera] [--png]
//   For gameplay reviews, --expect-build=<id> checks the live scene before saving any frames.
//   Without one-chrome, start Chrome yourself (see scripts/stage-verify.ts).
//
// Writes lab/stage-art/raw/captures/<name>-<shot>.webp (or .png with --png), and with --camera the shot's camera as <name>-<shot>.json.
// It waits its turn on scripts/heavy-lock.mjs, as stage-verify does.
// It first prunes old/oversized captures (prune.ts), except those raw/captures/keep.txt names.

import { mkdir, writeFile } from "node:fs/promises"
import sharp from "sharp"
import { speakerShot } from "../../packages/stage/src/director"
import { holdHeavyLock } from "../../scripts/heavy-lock.mjs"
import { pruneCaptures } from "./prune"

const BASE = process.env.STAGE_BASE || "http://localhost:3057"
const PORT = process.env.STAGE_CDP_PORT || "9478"
const OUT = "lab/stage-art/raw/captures"
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3)
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))
const asPng = process.argv.includes("--png")
const saveFrame = async (stem: string, png: Buffer) => {
  if (asPng) await writeFile(`${OUT}/${stem}.png`, png)
  else await writeFile(`${OUT}/${stem}.webp`, await sharp(png).webp({ quality: 90 }).toBuffer())
}

type Msg = { id?: number; method?: string; params?: { exceptionDetails?: { text: string; exception?: { description?: string } } }; result?: unknown; error?: unknown }

async function main() {
  const name = arg("name") ?? "view"
  const q = arg("q") ?? ""
  const only = arg("shots")?.split(",")
  const expected = arg("expect-build")
  if (expected !== undefined && !expected.trim()) throw new Error("--expect-build needs a build id")
  await holdHeavyLock("stage-capture")
  const tab = (await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json()) as { id: string; webSocketDebuggerUrl: string }
  const ws = new WebSocket(tab.webSocketDebuggerUrl)
  const closeTab = async () => {
    ws.close()
    await fetch(`http://127.0.0.1:${PORT}/json/close/${tab.id}`).catch(() => null)
  }
  await new Promise((r, j) => {
    ws.onopen = r
    ws.onerror = j
  })
  let id = 0
  const pending = new Map<number, (m: Msg) => void>()
  const exceptions: string[] = []
  ws.onmessage = (e) => {
    const m = JSON.parse(String(e.data)) as Msg
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)?.(m)
      pending.delete(m.id)
    }
    if (m.method === "Runtime.exceptionThrown") exceptions.push(m.params?.exceptionDetails?.exception?.description ?? m.params?.exceptionDetails?.text ?? "")
  }
  const send = (method: string, params: Record<string, unknown> = {}) =>
    new Promise<{ result?: { value?: unknown }; exceptionDetails?: { text: string; exception?: { description?: string } } }>((resolve, reject) => {
      const i = ++id
      const t = setTimeout(() => reject(new Error(`CDP timeout: ${method}`)), 120000)
      pending.set(i, (r) => {
        clearTimeout(t)
        if (r.error) reject(new Error(JSON.stringify(r.error)))
        else resolve(r.result as never)
      })
      ws.send(JSON.stringify({ id: i, method, params }))
    })
  const ev = async <T>(expression: string): Promise<T> => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result?.value as T
  }
  // A PNG blob from the page, moved in 2 MB slices: one large CDP message stalls the socket.
  const pull = async (blobExpr: string) => {
    const n = await ev<number>(
      `(async () => { const b = await (${blobExpr}); const u = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b) }); window.__pull = u.split(',')[1]; return window.__pull.length })()`
    )
    let b64 = ""
    for (let i = 0; i < n; i += 2_000_000) b64 += await ev<string>(`window.__pull.slice(${i}, ${i + 2_000_000})`)
    await ev("window.__pull = null")
    return Buffer.from(b64, "base64")
  }
  await send("Runtime.enable")
  await send("Page.enable")
  await send("Page.bringToFront")
  // --dpr=1: a lighter page, for measuring rather than judging.
  await send("Emulation.setDeviceMetricsOverride", { width: 1350, height: 900, deviceScaleFactor: Number(arg("dpr") ?? 2), mobile: false })
  await send("Emulation.setFocusEmulationEnabled", { enabled: true })
  // --page=stage: /dev/stage, the game's own stage page, where &look=play builds a set as the game plays it (play.ts).
  const page = arg("page") === "stage" ? "stage" : "stage-lab"
  const url = `${BASE}/dev/${page}?motion=${process.argv.includes("--motion") || arg("glide") ? 1 : 0}&tier=${arg("tier") ?? "high"}${q ? `&${q}` : ""}`
  await send("Page.navigate", { url })
  let ready = false
  for (let i = 0; i < 480 && !ready; i++) {
    await delay(250)
    const state = await ev<{ ready: boolean; error?: string } | null>(
      `window.__stageError ? { ready: false, error: window.__stageError } : window.__stage && (window.__lab || ${page === "stage"}) ? { ready: window.__stage.ready } : null`
    ).catch(() => null)
    if (state?.error) throw new Error(state.error)
    ready = !!state?.ready
  }
  if (!ready) throw new Error(`never ready: ${url}`)
  await delay(2000)
  if (expected) {
    const rendered = await ev<string | undefined>("window.__stage.scene.userData.buildId")
    if (rendered !== expected) {
      await closeTab()
      throw new Error(`Expected ${expected}, got ${rendered ?? "unmarked stage"} at ${url}`)
    }
    console.log(`${name}: rendered ${rendered}`)
  }
  await mkdir(OUT, { recursive: true })
  await pruneCaptures()
  // --pano=x,y,z: the set as 360 panoramas from that point, in colour and as depth, for the splat track (pano in lab.ts).
  const pano = arg("pano")?.split(",").map(Number)
  if (pano) {
    const stats = await ev<{ zMin: number; zMax: number }>(
      `(async () => { const p = await window.__lab.pano(${JSON.stringify(pano)}, "depth", 2048); window.__pano = p.blob; return { zMin: p.zMin, zMax: p.zMax } })()`
    )
    await writeFile(`${OUT}/${name}-depth.png`, await pull("window.__pano"))
    await writeFile(`${OUT}/${name}-depth.json`, JSON.stringify({ position: pano, ...stats }))
    await ev(`(async () => { window.__pano = (await window.__lab.pano(${JSON.stringify(pano)}, "color", 3840)).blob })()`)
    await writeFile(`${OUT}/${name}-rgb.png`, await pull("window.__pano"))
    console.log(`${name}-depth ${JSON.stringify(stats)}, ${name}-rgb`)
  }
  const shots =
    (pano || arg("glide") || arg("eval") || arg("poses") || process.argv.includes("--view")) && !only
      ? []
      : (await ev<string[]>("Object.keys(window.__stage.shots)")).filter((s) => !only || only.includes(s))
  // --eval=<expression>: its value, printed. For looking inside the page.
  if (arg("eval")) console.log(JSON.stringify(await ev(arg("eval") as string)))
  // --glide=from,to[,ms]: the eased move between two shots, caught part way, as <name>-glide.png. Turns motion on.
  const glide = arg("glide")?.split(",")
  if (glide) {
    await ev(`window.__stage.shot(${JSON.stringify(glide[0])}, { instant: true })`)
    await delay(1200)
    await ev(`window.__stage.shot(${JSON.stringify(glide[1])})`)
    await delay(Number(glide[2] ?? 1000))
    await saveFrame(`${name}-glide`, await pull("window.__stage.capture()"))
    console.log(`${name}-glide`)
  }
  // --record=<seconds>: the canvas as it plays, in real time, as WebM.
  const record = async (file: string) => {
    const seconds = Number(arg("record") ?? 0)
    if (seconds <= 0) return
    await ev(`(() => { const rec = new MediaRecorder(window.__stage.canvas.captureStream(30), { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 16e6 }); const parts = [];
      rec.ondataavailable = e => parts.push(e.data); window.__rec = new Promise(r => { rec.onstop = () => r(new Blob(parts, { type: 'video/webm' })) }); rec.start(); setTimeout(() => rec.stop(), ${seconds * 1000}) })()`)
    await delay(seconds * 1000 + 1500)
    await writeFile(`${OUT}/${file}.webm`, await pull("window.__rec"))
  }
  // --view: the page's free viewpoint (&view=...), as <name>-view.png.
  if (process.argv.includes("--view")) {
    await ev("window.__stage.shot(window.__lab.view, { instant: true })")
    await delay(1500)
    await saveFrame(`${name}-view`, await pull("window.__stage.capture()"))
    if (process.argv.includes("--camera")) await writeFile(`${OUT}/${name}-view.json`, JSON.stringify(await ev("window.__lab.camera()")))
    await record(`${name}-view`)
    console.log(`${name}-view`)
  }
  // --poses=<castId>:<clip>:<count>: that figure's clip held at `count` moments across it, from the page's free viewpoint,
  // as <name>-<clip>-<i>.png. For looking at a movement frame by frame.
  const poses = arg("poses")?.split(":")
  if (poses) {
    const [castId, clip, count] = [poses[0], poses[1], Number(poses[2] ?? 8)]
    await ev("window.__stage.shot(window.__lab.view, { instant: true })")
    const seconds = await ev<number>(`parseFloat(window.__lab.figures[${JSON.stringify(castId)}].clips.find(c => c.startsWith(${JSON.stringify(`${clip} `)})).split(' ')[1])`)
    for (let i = 0; i < count; i++) {
      await ev(`window.__lab.figures[${JSON.stringify(castId)}].pose(${JSON.stringify(clip)}, ${(i / count) * seconds})`)
      await delay(350)
      await saveFrame(`${name}-${clip}-${i}`, await pull("window.__stage.capture()"))
    }
    console.log(`${name}-${clip} x${count}`)
  }
  // --heroes: each cast member's speaker view as well, framed as stage:check's HERO_SHOT, as <name>-on-<id>.png.
  const views: [string, unknown][] = shots.map((s) => [s, s])
  if (process.argv.includes("--heroes"))
    for (const c of await ev<{ id: string; height: number; voice?: "beast" }[]>("window.__stage.cast.map(c => ({ id: c.id, height: c.height, voice: c.voice }))"))
      views.push([`on-${c.id.split("/").pop()}`, speakerShot(c, { distance: 4, angle: 18, height: 1.6, lookHeight: 1.1, fov: 40 })])
  for (const [shot, which] of views) {
    await ev(`window.__stage.shot(${JSON.stringify(which)}, { instant: true })`)
    await delay(1500)
    // --do=<expression>: run in the page once the shot is up, before it is captured. For a hand on the camera.
    if (arg("do")) {
      await ev(arg("do") as string)
      await delay(700)
    }
    await saveFrame(`${name}-${shot}`, await pull("window.__stage.capture()"))
    // --fps: frames drawn over two seconds of this shot.
    if (process.argv.includes("--fps")) {
      const f0 = await ev<number>("window.__stage.stats().frame")
      await delay(2000)
      const st = await ev<{ frame: number; calls: number; triangles: number }>("window.__stage.stats()")
      console.log(`${name}-${shot}: ${((st.frame - f0) / 2).toFixed(0)} fps, ${st.calls} calls, ${(st.triangles / 1e6).toFixed(2)}M triangles`)
    }
    if (process.argv.includes("--camera")) await writeFile(`${OUT}/${name}-${shot}.json`, JSON.stringify(await ev("window.__lab.camera()")))
    await record(`${name}-${shot}`)
    console.log(`${name}-${shot}`)
  }
  if (exceptions.length) console.log(`page exceptions: ${exceptions.slice(0, 3).join(" | ")}`)
  await closeTab()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
