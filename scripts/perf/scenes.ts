import { execFile, spawn } from "node:child_process"
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { dirname, extname, join, normalize, sep } from "node:path"
import { promisify } from "node:util"
import { build } from "esbuild"
import { STAGINGS } from "../../packages/stage/src/sets"
import { holdHeavyLock, release } from "../heavy-lock.mjs"
import type { SceneMark } from "./scene-page"

// Opens every encounter's scene in a hidden Chrome, as the game builds it on Balanced, and measures each the same way:
// how long it takes to appear, the longest stop while it loads and just after, and how much it asks the GPU to draw.
// It starts its own Chrome and its own file server, and takes the heavy lock while they run.

const ROOT = join(import.meta.dirname, "../..")
const CHROME = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
const TYPES: Record<string, string> = { ".js": "text/javascript", ".html": "text/html", ".json": "application/json", ".glb": "model/gltf-binary", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".wasm": "application/wasm", ".ktx2": "image/ktx2" }

// The Road to Kordavos is retired (AGENTS.md).
export const sceneKeys = (names: string[] = []) => Object.keys(STAGINGS).filter((key) => !key.startsWith("the-road-to-kordavos/") && (!names.length || names.some((n) => key.includes(n))))

export type SceneRow = {
  /** From the scene being known to its first frame, with its files already on the disk. */
  waitMs: number
  /** The longest gap between two frames while it loaded, and in its first seconds on screen. */
  loadFreezeMs: number
  playFreezeMs: number
  fps: number
  /** The most any of its shots draws in one frame. */
  calls: number
  triangles: number
  programs: number
  /** What it read, as sent. */
  files: number
  megabytes: number
  /** The Mac ran out of memory under it, so its times are the swapping's and are not held to anything. Its counts are good. */
  starved?: true
  /** Something still held the scene after it closed, so a game keeps every scene like it in memory until it quits. */
  kept?: true
}
export type SceneRun = { at: string; rows: Record<string, SceneRow>; failed: Record<string, string>; /** Why it ended before the last scene. */ stopped?: string }

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))

// The host of figures this workspace has not kept (.env.local). Only that one line is read.
function assetHost() {
  const file = join(ROOT, ".env.local")
  const line = existsSync(file) ? readFileSync(file, "utf8").match(/^CLOUDFRONT_DOMAIN=["']?([^"'\n]+)/m)?.[1] : undefined
  return (process.env.CLOUDFRONT_DOMAIN ?? line)?.replace(/\/+$/, "")
}

/** Serves the bundled page, and the game's files from the workspace. One missing here is fetched once into `cache`. */
async function serve(cache: string) {
  const bundle = await build({
    absWorkingDir: ROOT,
    entryPoints: { page: "scripts/perf/scene-page.ts" },
    bundle: true,
    format: "esm",
    platform: "browser",
    minify: true,
    write: false,
    outdir: join(cache, "code"),
    tsconfig: "tsconfig.json",
    define: { "process.env.NODE_ENV": '"production"' },
    external: ["node:*"],
    logLevel: "error",
  })
  const code = new Map(bundle.outputFiles.map((f) => [`/code/${f.path.split(sep).pop()}`, f.contents]))
  const host = assetHost()
  let fetched = 0
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname)
    const type = TYPES[extname(path)] ?? "application/octet-stream"
    const script = code.get(path)
    if (path === "/") return void res.writeHead(200, { "Content-Type": "text/html" }).end('<!doctype html><meta charset="utf-8"><style>html,body,#stage{margin:0;height:100%;background:#000;overflow:hidden}#stage{position:relative}</style><body><script type="module" src="/code/page.js"></script>')
    if (script) return void res.writeHead(200, { "Content-Type": type }).end(script)
    const rel = normalize(path).slice(1)
    if (rel.startsWith("..") || !/^(stage|stage-lab|images|asset-library\/(characters|props))\//.test(rel)) return void res.writeHead(404).end()
    let file = join(ROOT, rel.startsWith("asset-library/") ? "" : "public", rel)
    if (!existsSync(file)) {
      file = join(cache, "files", rel)
      if (!existsSync(file) && host) {
        const sent = await fetch(`${host}/${rel}`, { signal: AbortSignal.timeout(60_000) }).catch(() => null)
        if (sent?.ok) {
          fetched++
          mkdirSync(dirname(file), { recursive: true })
          writeFileSync(file, Buffer.from(await sent.arrayBuffer()))
        }
      }
    }
    if (!existsSync(file)) return void res.writeHead(404).end()
    res.writeHead(200, { "Content-Type": type, "Content-Length": statSync(file).size, "Cache-Control": "no-store" })
    createReadStream(file).pipe(res)
  })
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok))
  const { port } = server.address() as { port: number }
  return { address: `http://127.0.0.1:${port}`, fetched: () => fetched, close: () => server.close() }
}

/** A hidden Chrome with one tab. Its shader cache is off, so a scene's cost does not depend on which came before it. */
async function browser(profile: string) {
  const args = ["--headless=new", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--disable-gpu-shader-disk-cache", "--disable-gpu-program-cache", "--no-first-run", "--mute-audio", "--window-size=1440,900", "about:blank"]
  const chrome = spawn(CHROME, args, { stdio: "ignore" })
  const portFile = join(profile, "DevToolsActivePort")
  for (let i = 0; i < 60 && !existsSync(portFile); i++) await delay(250)
  const port = readFileSync(portFile, "utf8").split("\n")[0]
  const tabs = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[]
  const socket = new WebSocket(tabs.find((t) => t.type === "page")!.webSocketDebuggerUrl)
  await new Promise((ok) => (socket.onopen = ok))
  let id = 0
  const waiting = new Map<number, (m: { error?: { message: string }; result?: unknown }) => void>()
  let sent = { files: 0, bytes: 0 }
  socket.onmessage = (event) => {
    const m = JSON.parse(String(event.data))
    if (m.id) {
      waiting.get(m.id)?.(m)
      waiting.delete(m.id)
    } else if (m.method === "Network.loadingFinished") sent = { files: sent.files + 1, bytes: sent.bytes + m.params.encodedDataLength }
  }
  const send = <T>(method: string, params: object = {}) =>
    new Promise<T>((ok, fail) => {
      const n = ++id
      const late = setTimeout(() => fail(new Error(`${method} did not answer`)), 60_000)
      waiting.set(n, (m) => {
        clearTimeout(late)
        if (m.error) fail(new Error(m.error.message))
        else ok(m.result as T)
      })
      socket.send(JSON.stringify({ id: n, method, params }))
    })
  const run = async <T>(expression: string) => {
    const r = await send<{ result: { value: T }; exceptionDetails?: { exception?: { description?: string } } }>("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "The page failed")
    return r.result.value
  }
  await send("Page.enable")
  await send("Network.enable")
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false })
  await send("Emulation.setFocusEmulationEnabled", { enabled: true })
  return {
    run,
    collect: () => send("HeapProfiler.collectGarbage"),
    load: (url: string) => send("Page.navigate", { url }),
    /** The files read since the last call. */
    sent: () => {
      const since = sent
      sent = { files: 0, bytes: 0 }
      return since
    },
    close: () => {
      socket.close()
      chrome.kill()
      return new Promise<void>((ok) => (chrome.exitCode !== null ? ok() : chrome.once("exit", () => ok())))
    },
  }
}

// With less of its memory free than this the Mac swaps, and every time measured is the swapping's.
const MEMORY_FLOOR = 20
const STARVED = 10
class LowMemory extends Error {}
/** How much of the Mac's memory is free, in percent. */
async function memoryFree() {
  if (process.platform !== "darwin") return 100
  const { stdout } = await promisify(execFile)("memory_pressure", ["-Q"])
  return Number(/free percentage: (\d+)%/.exec(stdout)?.[1] ?? 100)
}
async function enoughMemory() {
  let free = 100
  for (let n = 0; n < 12; n++) {
    free = await memoryFree()
    if (free >= MEMORY_FLOOR) return
    await delay(5000)
  }
  throw new LowMemory(`Only ${free}% of this Mac's memory is free, too little to time a scene fairly. Close something and measure the rest.`)
}

const SETTLE_MS = 2000
// Every shot in turn, a few frames each, for the most it draws. The counts do not depend on how fast the Mac is.
const SHOTS = `(async () => {
  const stage = window.__stage, most = { calls: 0, triangles: 0, programs: 0 }
  const frame = () => new Promise((ok) => requestAnimationFrame(ok))
  for (const shot of Object.keys(stage.shots)) {
    stage.shot(shot, { instant: true })
    for (let i = 0; i < 4; i++) {
      await frame()
      const s = stage.stats()
      for (const k in most) most[k] = Math.max(most[k], s[k])
    }
  }
  return most
})()`

type Tab = Awaited<ReturnType<typeof browser>>
/** Each scene opens in a page of its own, so what the scene before it left in memory does not reach it. */
async function measure(tab: Tab, address: string, key: string): Promise<SceneRow> {
  await tab.load("about:blank")
  await enoughMemory()
  await tab.load(address)
  for (let n = 0; n < 100 && !(await tab.run<boolean>("!!window.__open").catch(() => false)); n++) await delay(100)
  tab.sent()
  let least = 100
  const watch = setInterval(() => void memoryFree().then((free) => (least = Math.min(least, free))), 1000)
  try {
    const row = await time(tab, key)
    return least < STARVED ? { ...row, starved: true } : row
  } finally {
    clearInterval(watch)
  }
}

async function time(tab: Tab, key: string): Promise<SceneRow> {
  await tab.run(`window.__open(${JSON.stringify(key)})`)
  let mark: SceneMark = { state: "loading" }
  for (const until = Date.now() + 90_000; mark.state === "loading" && Date.now() < until; ) {
    await delay(100)
    mark = (await tab.run<SceneMark | undefined>("window.__mark").catch(() => undefined)) ?? mark
  }
  if (mark.state !== "ready") throw new Error(mark.error ?? "It was not ready in 90 seconds")
  const { files, bytes } = tab.sent()
  await delay(SETTLE_MS)
  const pace = await tab.run<{ longestMs: number; fps: number }>("window.__stage.framePace.stats()")
  const most = await tab.run<{ calls: number; triangles: number; programs: number }>(SHOTS)
  await tab.run("window.__leave()")
  let kept = true
  for (let n = 0; n < 4 && kept; n++) {
    await delay(500)
    await tab.collect()
    kept = await tab.run<boolean>("window.__kept()")
  }
  return { ...(kept && { kept: true as const }), waitMs: mark.waitMs!, loadFreezeMs: mark.load!.longestMs, playFreezeMs: pace.longestMs, fps: pace.fps, ...most, files, megabytes: Math.round(bytes / 1e5) / 10 }
}

/** A stop this long fails a scene, once a second try has shown it was the scene and not a busy Mac. */
export const FREEZE_LIMIT_MS = 1000
/** Two runs of the same scene differ by up to this much on this Mac, so a smaller change says nothing. */
export const NOISE = 1.25
export const freezeOf = (row: SceneRow) => Math.max(row.loadFreezeMs, row.playFreezeMs)

// A run's downloads and Chrome profile. One that was killed could not clear its own, so the next run does.
const SCRATCH = "d20-perf-scenes-"
function clearKilled() {
  for (const name of readdirSync(tmpdir()).filter((n) => n.startsWith(SCRATCH))) {
    try {
      process.kill(Number(name.slice(SCRATCH.length).split("-")[0]), 0)
    } catch {
      rmSync(join(tmpdir(), name), { recursive: true, force: true, maxRetries: 5 })
    }
  }
}

// The lock is given up and Chrome closed after this many, so another session waits a minute or so and not for them all.
const BATCH = 6

export async function measureScenes(keys: string[], was: Record<string, SceneRow> | undefined, said: (key: string, row?: SceneRow, error?: string) => void): Promise<SceneRun> {
  if (!existsSync(CHROME)) throw new Error("Google Chrome is not here. Name it with CHROME_PATH.")
  const run: SceneRun = { at: new Date().toISOString(), rows: {}, failed: {} }
  clearKilled()
  const scratch = mkdtempSync(join(tmpdir(), `${SCRATCH}${process.pid}-`))
  const files = await serve(scratch)
  let tab: Tab | undefined
  const stopped = () => {
    void (tab?.close() ?? Promise.resolve()).finally(() => {
      rmSync(scratch, { recursive: true, force: true, maxRetries: 5 })
      release()
      process.exit(1)
    })
  }
  process.once("SIGINT", stopped)
  process.once("SIGTERM", stopped)
  // The better of two tries, where files came over the network or it stopped for longer than it used to.
  const best = async (tab: Tab, key: string) => {
    const before = files.fetched()
    const row = await measure(tab, files.address, key)
    const slow = freezeOf(row) > Math.max(FREEZE_LIMIT_MS, was?.[key] ? freezeOf(was[key]) * NOISE : 0)
    if (files.fetched() === before && !slow) return row
    const again = await measure(tab, files.address, key)
    return freezeOf(again) < freezeOf(row) ? again : row
  }
  try {
    for (let i = 0; i < keys.length && !run.stopped; i += BATCH) {
      await holdHeavyLock("perf scenes")
      for (const key of keys.slice(i, i + BATCH)) {
        try {
          tab ??= await browser(mkdtempSync(join(scratch, "chrome-")))
          run.rows[key] = await best(tab, key)
          said(key, run.rows[key])
        } catch (error) {
          // A page that hung would hang the next scene too.
          await tab?.close()
          tab = undefined
          if (error instanceof LowMemory) {
            run.stopped = error.message
            break
          }
          run.failed[key] = error instanceof Error ? error.message.split("\n")[0] : String(error)
          said(key, undefined, run.failed[key])
        }
      }
      await tab?.close()
      tab = undefined
      release()
    }
  } finally {
    process.off("SIGINT", stopped)
    process.off("SIGTERM", stopped)
    files.close()
    await tab?.close()
    rmSync(scratch, { recursive: true, force: true, maxRetries: 5 })
    release()
  }
  return run
}
