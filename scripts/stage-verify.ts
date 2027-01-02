// Browser verification for Stageview, over the Chrome DevTools Protocol against a real-GPU Chrome.
//
//   1. pnpm exec next dev -p 3057            (the /dev pages need no Convex)
//   2. one-chrome run --cdp -- pnpm exec tsx scripts/stage-verify.ts [--tiers=ultra,high] [--staging=<key>] [--shots=gate,party] [--look=play] [--motion]
//
// one-chrome is John's Mac's own queue for headless Chrome (AGENTS.md). Elsewhere, start Chrome yourself with
// --user-data-dir=/tmp/stage-chrome --remote-debugging-port=9478, then run the script without it.
//
// Checks: the page builds the set, no exceptions, every shader program runnable, and per shot the draw calls and
// triangles against the Stageview budgets. Writes a full frame per shot and native-pixel crops of each visible cast member
// (the viewport is 1440x900 CSS at device scale 2, so a frame is 2880x1800 at the ultra tier and crops are 1:1 physical pixels).
// Each crop is also measured for light: a cast member darker than BRIGHT.cast fails, at night too, since a fight has to
// read at a glance. Run it with --look=play, as the game shows the set.
// --stagings=a,b checks several stagings in one run, and --night every staging whose set is graded for moonlight.
// --geometry logs GPU queries, build time, map and target MiB, and WebGL uploads at fixed DPR.
// --passes replays the frozen passes separately instead of capturing images. --opt=before loads the legacy renderer.
// --light checks the light alone, for a quick pass over many stagings.
// --interior checks the running spots, room bounce, reflections and light count in furnished rooms.
// --set=realm-of-myr/valkarr-forest-trail checks all registered stagings of a set. Use --look=play for the game,
// --alternative=fable for its previous build. --min-fps=12 checks the measured frame rate in each shot.
// It waits its turn on scripts/heavy-lock.mjs, so two sessions never draw at once on this 8 GB Mac.
// It first deletes files in test-results older than a week (test-results-prune.ts).
// Env: STAGE_BASE (http://localhost:3057), STAGE_CDP_PORT (9478), STAGE_OUT (test-results/stage-verify).
// STAGE_ALTERNATIVE or --alternative also accepts a first preview's buildId before it enters play.

import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { alternativeFor, comparisonPreview } from "../asset-library/alternatives"
import { LOOKS } from "../asset-library/looks"
import { holdHeavyLock } from "./heavy-lock.mjs"
import { pruneTestResults } from "./test-results-prune"

const BASE = process.env.STAGE_BASE || "http://localhost:3057"
const PORT = process.env.STAGE_CDP_PORT || "9478"
const OUT = process.env.STAGE_OUT || "test-results/stage-verify"
const BUDGET = { calls: 300, triangles: 2_500_000 }
// The least light, 0 to 255, of the brightest tenth of the box around a cast member. The Valkarr woods at night measured
// 31 to 38 when the owlbear fight could hardly be seen, and 58 to 67 once their light was raised on 2026-11-28. A day
// set measures over 100. Only a set the game plays in a look of its own is measured: one without is still to be made.
const BRIGHT = { cast: 45 }
const W = 1440
const H = 900
const DPR = 2

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1]
const tiers = (arg("tiers") ?? "ultra").split(",")
const setStagings = async (setId?: string) => {
  const { SETS, STAGINGS } = await import("../packages/stage/src/sets")
  const selected = new Set<string>()
  if (setId) selected.add(setId)
  else for (const [key, load] of Object.entries(SETS)) if (((await load()) as { atmosphere?: { grade?: string } }).atmosphere?.grade === "neutral") selected.add(key)
  const out: string[] = []
  for (const [key, load] of Object.entries(STAGINGS)) {
    const set = ((await load()) as { set?: string }).set ?? ""
    if (selected.has(set) && (setId || LOOKS[set]?.play)) out.push(key)
  }
  if (!out.length) throw new Error(`No registered stagings for ${setId ?? "night sets"}`)
  return out
}
const playedSet = async (staging: string) => {
  const { STAGINGS } = await import("../packages/stage/src/sets")
  const set = ((await STAGINGS[staging]?.()) as { set?: string } | undefined)?.set ?? ""
  return LOOKS[set]?.play || (await comparisonPreview(set, alternative)) ? set : undefined
}
const chosenStagings = async () =>
  arg("set") || process.argv.includes("--night") ? setStagings(arg("set")) : (arg("stagings") ?? arg("staging") ?? "welcome-to-kordavos/the-gates-of-kordavos").split(",")
const onlyShots = arg("shots")?.split(",")
const look = arg("look")
const alternative = arg("alternative") ?? process.env.STAGE_ALTERNATIVE
if (alternative && look !== "play") throw new Error("--alternative requires --look=play")
const minFps = Number(arg("min-fps") ?? 0)
if (!Number.isFinite(minFps) || minFps < 0 || (minFps && process.argv.includes("--light"))) throw new Error("Use --min-fps=<number> with frame stats enabled")
const motion = process.argv.includes("--motion")
// Light alone: no frame stats or budgets, and only a dark cast member's crop is written. About four times as quick.
const lightOnly = process.argv.includes("--light")
const interior = process.argv.includes("--interior")
if (interior && look !== "play") throw new Error("--interior requires --look=play")
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))

type Msg = { id?: number; method?: string; params?: any; result?: any; error?: unknown }

async function connect() {
  const list = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[]
  let tab = list.find((t) => t.type === "page")
  if (!tab) tab = (await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json()) as { type: string; webSocketDebuggerUrl: string }
  const ws = new WebSocket(tab.webSocketDebuggerUrl)
  await new Promise((r, j) => {
    ws.onopen = r
    ws.onerror = j
  })
  let id = 0
  const pending = new Map<number, (m: Msg) => void>()
  const exceptions: string[] = []
  const consoleErrors: string[] = []
  const consoleWarnings: string[] = []
  ws.onmessage = (e) => {
    const m = JSON.parse(String(e.data)) as Msg
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)!(m)
      pending.delete(m.id)
    }
    if (m.method === "Runtime.exceptionThrown") exceptions.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "warning")
      consoleWarnings.push(m.params.args.map((a: { value?: unknown }) => a.value).join(" "))
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error")
      consoleErrors.push(m.params.args.map((a: { value?: unknown; description?: string }) => a.value ?? a.description).join(" "))
  }
  const send = (method: string, params: Record<string, unknown> = {}) =>
    new Promise<any>((resolve, reject) => {
      const i = ++id
      const t = setTimeout(() => {
        pending.delete(i)
        reject(new Error(`CDP timeout: ${method}`))
      }, 120000)
      pending.set(i, (r) => {
        clearTimeout(t)
        if (r.error) reject(new Error(JSON.stringify(r.error)))
        else resolve(r.result)
      })
      ws.send(JSON.stringify({ id: i, method, params }))
    })
  const ev = async <T = unknown>(expression: string): Promise<T> => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result?.value as T
  }
  return { ws, send, ev, exceptions, consoleErrors, consoleWarnings }
}

async function main() {
  await holdHeavyLock("stage-verify")
  const cdp = await connect()
  const { send, ev } = cdp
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
  const replay = process.argv.includes("--passes")
  if (replay && (motion || lightOnly)) throw new Error("--passes needs frozen frames and frame stats")
  const geometry = replay || process.argv.includes("--geometry")
  if (replay) await send("Page.addScriptToEvaluateOnNewDocument", { source: await readFile("scripts/stage-pass-replay.js", "utf8") })
  if (geometry) await send("Page.addScriptToEvaluateOnNewDocument", { source: await readFile("scripts/stage-texture-meter.js", "utf8") })
  await send("Page.bringToFront")
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: DPR, mobile: false })
  await send("Emulation.setFocusEmulationEnabled", { enabled: true })
  await pruneTestResults()
  await mkdir(OUT, { recursive: true })
  let failures = 0
  const fail = (m: string) => {
    failures++
    console.log(`FAIL: ${m}`)
  }
  const pass = (m: string) => console.log(`PASS: ${m}`)

  const stagings = await chosenStagings()
  const dark: string[] = []
  for (const staging of stagings)
  for (const tier of tiers) {
    const name = stagings.length > 1 ? `${staging.split("/").pop()}/${tier}` : tier
    const renderer = (arg("opt") === "before" ? "&opt=before" : "&opt=after") + (geometry ? "&gpu=on&drs=off" : "")
    const variant = alternative ? `&alternative=${encodeURIComponent(alternative)}` : ""
    const url = `${BASE}/dev/stage?staging=${staging}&tier=${tier}${look ? `&look=${look}` : ""}${variant}${renderer}${motion ? "" : "&motion=0"}`
    const t0 = Date.now()
    await send("Page.navigate", { url })
    let ok = false
    for (let i = 0; i < 400; i++) {
      await delay(250)
      const state = await ev<{ ready: boolean; error?: string } | null>(
        "window.__stageError ? { ready: false, error: window.__stageError } : window.__stage ? { ready: window.__stage.ready } : null"
      ).catch(() => null)
      if (state?.error) {
        fail(`${name}: ${state.error}`)
        break
      }
      if (state?.ready) {
        ok = true
        break
      }
    }
    if (!ok) {
      fail(`${name}: stage never became ready (${url})`)
      continue
    }
    const readyMs = Date.now() - t0
    const set = look === "play" ? await playedSet(staging) : undefined
    const expected = set && (!alternative || alternative === alternativeFor(set)?.previousId) ? LOOKS[set].buildId : alternative
    if (expected) {
      const rendered = await ev<string | undefined>("window.__stage.scene.userData.buildId")
      if (rendered !== expected) {
        fail(`${name}: expected ${expected}, got ${rendered ?? "unmarked stage"}`)
        continue
      }
      pass(`${name}: rendered ${rendered}`)
    }
    // Let the atlas upload, shaders warm and the first LOD pass settle.
    await delay(1500)
    const errs = await ev<string[]>("window.__stage.programErrors()")
    if (errs.length) fail(`${name}: shader programs failed: ${errs.join(", ")}`)
    else pass(`${name}: ready in ${(readyMs / 1000).toFixed(1)} s (dev build); ${await ev<number>("window.__stage.stats().programs")} shader programs, all runnable`)
    const heap = await ev<number | null>("performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null")
    if (heap !== null) console.log(`NOTE: ${name}: JS heap ${heap} MB after load`)
    const cast = await ev<{ id: string; height: number }[]>("window.__stage.cast.map(c => ({ id: c.id, height: c.height }))")
    // Light is judged only as the game plays a set with a look of its own.
    const lit = !!set
    if (!lit) console.log(`NOTE: ${name}: no played look${look === "play" ? "" : " asked for"}, light not judged`)
    if (lightOnly && !lit) continue
    const shots = (await ev<string[]>("Object.keys(window.__stage.shots)")).filter((s) => !onlyShots || onlyShots.includes(s))
    let checkedInterior = false
    for (const shot of shots) {
      if (geometry) await ev("if (window.__stage.pipeline.timer) { window.__stage.pipeline.timer.dispose(); window.__stage.pipeline.timer.paused = false }")
      await ev(`window.__stage.shot(${JSON.stringify(shot)}, { instant: true })`)
      await delay(motion ? 1600 : lightOnly ? 600 : geometry ? 1400 : 900)
      if (interior) {
        // Count what the renderer actually uses, including extra lights added by the look.
        const rig = await ev<{ active: number; shadows: number; bounce: boolean; reflections: boolean } | null>(`(() => {
          const s = window.__stage, state = s.roomLighting.state
          if (state.kind !== "indoors" || !state.room.probe && !state.room.spots?.length) return null
          let active = 0, shadows = 0, bounce = false
          s.scene.traverseVisible(light => {
            if (!light.isLight || light.intensity <= 0) return
            active++
            if (light.isSpotLight && light.castShadow && light.shadow.intensity > 0 && light.shadow.map) shadows++
            if (light.isLightProbe && light.sh.coefficients[0].lengthSq() > 0) bounce = true
          })
          const env = s.models.reflection
          const reflections = !!env && s.scene.environment === env && [...s.models.reflective].every(m => m.envMap === env)
          return { active, shadows, bounce, reflections }
        })()`)
        if (rig) {
          checkedInterior = true
          const line = `${name}/${shot}: ${rig.active} lights, ${rig.shadows} shadow spots, bounce ${rig.bounce}, room reflections ${rig.reflections}`
          if (rig.active > 10 || !rig.shadows || rig.shadows > 3 || !rig.bounce || !rig.reflections) fail(line)
          else pass(line)
        }
      }
      if (replay) {
        const samples = await ev<Record<string, unknown> | null>("window.stagePassReplay()")
        console.log("REPLAY", JSON.stringify({ staging, tier, shot, ...samples }))
        continue
      }
      if (!lightOnly) {
        // Freeze the settled GPU sample. Query boundaries can split a tile
        // render, so measure normal FPS and capture pixels without queries.
        if (geometry) await ev("if (window.__stage.pipeline.timer) window.__stage.pipeline.timer.paused = true")
        // Frame stats over a second of rendering.
        const sample = "({ ...window.__stage.stats(), at: performance.now() })"
        const s0 = await ev<{ frame: number; at: number }>(sample)
        await delay(1100)
        const s = await ev<{ fps: number; calls: number; triangles: number; cards: number; people: number; dpr: number; paintHeight: number; frame: number; aa: string; at: number }>(sample)
        const fps = (1000 * (s.frame - s0.frame)) / (s.at - s0.at)
        if (geometry) {
          const data = await ev(`(() => {
            const stage = window.__stage
            const gl = stage.renderer.getContext(), dbg = gl.getExtension("WEBGL_debug_renderer_info")
            const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null
            return { staging: ${JSON.stringify(staging)}, tier: ${JSON.stringify(tier)}, shot: ${JSON.stringify(shot)}, fps: ${fps},
              gpu, gpuMs: stage.gpuTimings() ?? null, memoryMiB: stage.memoryMiB(), dpr: stage.stats().dpr,
              packed: performance.getEntriesByType("resource").filter(t => t.name.includes(".ktx2.glb")).map(t => new URL(t.name).pathname),
              ...window.stageTextureMeter(), ...stage.renderer.info.memory, buildMs: stage.buildMs,
              triangles: stage.stats().triangles, cam: [...stage.camera.position.toArray(), ...stage.camera.quaternion.toArray(), stage.camera.fov] }
          })()`)
          console.log("METER", JSON.stringify(data))
        }
        const line = `${name}/${shot}: ${s.calls} calls, ${(s.triangles / 1e6).toFixed(2)}M tris, ${s.cards}/${s.people} cards, ${fps.toFixed(1)} fps (dpr ${s.dpr}, paint ${s.paintHeight}px, aa ${s.aa})`
        if (s.calls > BUDGET.calls || s.triangles > BUDGET.triangles) fail(`${line} — over budget (${BUDGET.calls} calls, ${BUDGET.triangles / 1e6}M tris)`)
        else if (fps < minFps) fail(`${line} — below ${minFps} fps`)
        else pass(line)
      }
      // Capture renders synchronously, but PNG encoding and transfer take several frames.
      // Freeze the projection and actor positions now. Motion and adaptive resolution
      // can otherwise put a later crop on the wall behind a correctly lit actor.
      await ev(`(async () => {
        const st = window.__stage, png = st.capture()
        const camera = st.camera.clone(), cssWidth = st.canvas.clientWidth
        const people = st.cast.map(c => ({ ...c }))
        const blob = await png
        window.__shot = { camera, cssWidth, people, blob, frame: await createImageBitmap(blob) }
      })()`)
      if (!lightOnly)
        await writeFile(path.join(OUT, `${name.replace("/", "-")}-${shot}.png`), await pull("window.__shot.blob"))
      for (const c of cast) {
        const crop = await ev<number | null>(`(async () => {
          const st = window.__stage, { camera: cam, frame: cv, people, cssWidth } = window.__shot
          const c = people.find(m => m.id === ${JSON.stringify(c.id)}); if (!c) return null
          const k = cv.width / cssWidth
          const pts = [0, c.height * 1.04].map(y => cam.position.clone().set(c.x, (c.y ?? 0) + y, c.z).project(cam))
          if (pts.some(v => v.z > 1)) return null
          const sx = v => (v.x * .5 + .5) * cv.width, sy = v => (-v.y * .5 + .5) * cv.height
          const top = sy(pts[1]), bottom = sy(pts[0]), h = (bottom - top) * 1.1, cx = sx(pts[0])
          if (h < 80 * k) return null
          const w = h * .6, x0 = cx - w / 2, y0 = top - h * .05
          const x = Math.max(0, Math.round(x0)), y = Math.max(0, Math.round(y0))
          const cw = Math.min(Math.round(x0 + w) - x, cv.width - x), ch = Math.min(Math.round(y0 + h) - y, cv.height - y)
          if (cw < 40 || ch < 40) return null
          // Mostly off the frame is not in the shot: clamped, its box would measure the frame's edge instead.
          if (cw * ch < 0.6 * w * h) return null
          // Hidden behind a wall, a hull or leaves is not dark, and stage:check answers for what hides whom. A ray from
          // the camera to the head, chest and hips that meets something else first counts as hidden.
          const ray = new st.ray.constructor()
          let hidden = 0
          for (const f of [0.9, 0.65, 0.4]) {
            const to = cam.position.clone().set(c.x, (c.y ?? 0) + c.height * f, c.z)
            const dir = to.clone().sub(cam.position), far = dir.length()
            ray.set(cam.position, dir.normalize()); ray.far = far - 0.4
            // Some of the scene cannot be hit (a mesh with no positions yet), so each mesh is tried alone.
            const hits = []
            st.scene.traverse(o => { if (o.isMesh || o.isInstancedMesh) try { o.raycast(ray, hits) } catch {} })
            hits.sort((a, b) => a.distance - b.distance)
            const hit = hits.find(h => {
              // Spell effects wait at the middle of the set in a hidden group, each of them visible itself.
              for (let o = h.object; o; o = o.parent) if (!o.visible || o.userData?.castId) return false
              return true
            })
            if (hit) hidden++
          }
          if (hidden >= 2) return -1
          // Batch drops CPU vertices after upload. A ray can miss a whole wall or hedge.
          // Ask the director's depth probe over the entire frame, with no composition margin.
          // Require every head and shoulder sample to be behind another surface.
          const view = st.drawn({
            position: cam.position.toArray(),
            target: cam.getWorldDirection(cam.position.clone()).add(cam.position).toArray(),
            fov: cam.fov, aspect: cam.aspect
          }, [c], 1)
          if (view?.hidden === 1) return -1
          const o = document.createElement('canvas'); o.width = cw; o.height = ch
          o.getContext('2d').drawImage(cv, x, y, cw, ch, 0, 0, cw, ch)
          window.__crop = o
          // The light of the box's brighter quarter, 0 to 255, as the eye weighs red, green and blue. A lit figure
          // against a dark wall reads, so the wall around it is left out of the measure.
          const px = o.getContext('2d').getImageData(0, 0, cw, ch).data
          const hist = new Uint32Array(256)
          for (let i = 0; i < px.length; i += 4) hist[Math.round(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2])]++
          let seen = 0, v = 255
          for (const want = (px.length / 4) * 0.1; v > 0 && seen + hist[v] < want; v--) seen += hist[v]
          return v
        })()`)
        if (crop === null) continue
        if (crop < 0) {
          console.log(`NOTE: ${name}/${shot}/${c.id}: hidden from the camera, light not measured`)
          continue
        }
        const tooDark = lit && crop < BRIGHT.cast
        if (!lightOnly || tooDark)
          await writeFile(path.join(OUT, `${name.replace("/", "-")}-${shot}-${c.id}.png`), await pull("new Promise(r => window.__crop.toBlob(r, 'image/png'))"))
        const light = `${name}/${shot}/${c.id}: light ${crop.toFixed(1)}`
        if (tooDark) {
          dark.push(light)
          fail(`${light}, under ${BRIGHT.cast}: too dark to read`)
        } else if (lit) pass(light)
      }
      await ev("window.__shot.frame.close(); delete window.__shot; delete window.__crop")
    }
    const lateErrors = await ev<string[]>("window.__stage.programErrors()")
    if (lateErrors.length) fail(`${name}: shader programs failed after cuts: ${lateErrors.join(", ")}`)
    if (interior && !checkedInterior) fail(`${name}: no selected shot used an interior probe or spots`)
  }
  if (dark.length) console.log(`\nToo dark, under ${BRIGHT.cast}:\n  ${dark.join("\n  ")}`)
  if (cdp.exceptions.length) fail(`page exceptions: ${cdp.exceptions.slice(0, 5).join(" | ")}`)
  const errors = cdp.consoleErrors.filter((e) => !/Download the React DevTools|favicon/i.test(e))
  if (errors.some(e => /WebGLProgram|GL_INVALID|shader error/i.test(e))) fail("WebGL errors in console")
  if (errors.length) console.log(`NOTE: console errors: ${errors.slice(0, 5).join(" | ")}`)
  const warnings = [...new Set(cdp.consoleWarnings)].filter((w) => /THREE|WebGL|GL_/i.test(w))
  if (warnings.length) console.log(`NOTE: three/WebGL warnings: ${warnings.slice(0, 5).join(" | ")}`)
  console.log(failures ? `${failures} failure(s); screenshots in ${OUT}` : `All checks passed; screenshots in ${OUT}`)
  cdp.ws.close()
  process.exit(failures ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
