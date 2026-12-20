import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { createInterface } from "node:readline"
import { heroFigureFolder } from "@d20/gm-core/host/figures"
import { probeFigureCapabilities } from "./capabilities"
import { locate } from "./cli.mjs"
import { buildSculptFigure, generateAPoseSheet } from "./figure-sculpt"
import { buildVariantFigure } from "./figure-variant"
import type { Packs } from "./game"
import { type HostPost, hostLoop, remoteStore } from "./host"
import { followQueue } from "./host-watch"
import { localLlm } from "./llm"
import { loadPacks } from "./packs"
import { flushSessionCleanup } from "./sessions.mjs"
import { useCreator } from "./scenes-node"
import { PAINTERS, type Painter, paint, storeArt } from "./paint"

// The host worker: a long-lived process while the host's app hosts a game. Rust starts it with one line of JSON
// on stdin and stops it by closing stdin or with SIGTERM. Each stdout line is an event for the app.
console.log = console.warn = console.error = () => {}
const bundled: Packs = JSON.parse(readFileSync(join(__dirname, "packs.json"), "utf8"))
type Start = { adventureId: string; provider: string; model?: string; token: string; falKey?: string | null; site: string; data: string }
const stopController = new AbortController()
const stop = () => stopController.abort()
process.on("SIGTERM", stop)
process.on("SIGINT", stop)
const parentWatch = setInterval(() => process.ppid === 1 && stop(), 2000)
const emit = (event: unknown) => process.stdout.write(`${JSON.stringify(event)}\n`)
// The host's GM CLI where it can paint, else the first image CLI installed.
const painter = (provider: string) =>
  [provider as Painter, ...PAINTERS].find((name) => {
    if (!PAINTERS.includes(name)) return false
    try {
      locate(name)
      return true
    } catch {
      return false
    }
  })

async function main() {
  const lines = createInterface({ input: process.stdin })
  let start: Start | undefined
  for await (const line of lines) {
    start = JSON.parse(line) as Start
    break
  }
  // Closing stdin stops the worker. Any line after the first wakes it to ask for work at once, as after the host's
  // own action, and so does a change in its queue. One that comes while it is busy wakes its next wait at once.
  process.stdin.on("end", stop)
  let wake: (() => void) | null = null
  let woken = false
  // The host loop's waits while beats run listen here too (host.ts, `wakes`).
  const wakeListeners = new Set<() => void>()
  const wakeUp = () => {
    for (const l of wakeListeners) l()
    if (wake) wake()
    else woken = true
  }
  stopController.signal.addEventListener("abort", () => {
    for (const l of wakeListeners) l()
  })
  process.stdin.on("data", wakeUp)
  if (!start) return
  const scratch = mkdtempSync(join(start.data, "host-"))
  const model = localLlm(start.provider, scratch, undefined, false, start.model, true, { dataDir: start.data })
  let queue: ReturnType<typeof followQueue> | null = null
  try {
    const post: HostPost = async (path, body) => {
      const res = await fetch(`${start.site}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${start.token}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(json.error ?? `The website answered ${res.status}.`)
      return json
    }
    useCreator(start.data)
    const packs = await loadPacks(bundled, start.data)
    queue = followQueue({ adventureId: start.adventureId, post, onChange: wakeUp, stopped: () => stopController.signal.aborted })
    const followed = queue
    await hostLoop({
      adventureId: start.adventureId,
      post,
      store: remoteStore(post),
      packs,
      llm: model.llm,
      // No conversation reuse in either direction between an ask and gameplay.
      privateModel: () => {
        const cwd = mkdtempSync(join(scratch, "question-"))
        const session = localLlm(start.provider, cwd, undefined, true, start.model, false, { dataDir: start.data, privateRequest: true })
        return {
          llm: session.llm,
          close: () => {
            session.close()
            rmSync(cwd, { recursive: true, force: true })
          },
        }
      },
      // Kept beside the host's own painted heroes too, since the app shows only local pictures.
      paint: async (hero) => {
        const name = painter(start.provider)
        if (!name) throw new Error("No image CLI is installed.")
        const cwd = join(scratch, "paint")
        mkdirSync(cwd, { recursive: true })
        const art = await paint(name, hero, cwd, stopController.signal)
        if (stopController.signal.aborted) throw new Error("aborted")
        storeArt(start.data, hero.id, art)
        return art
      },
      dataDir: start.data,
      buildFigure: async (job, ctx) => {
        const caps = probeFigureCapabilities({ falKeyConfigured: Boolean(start.falKey) })
        const mode = job.figureRequest?.mode ?? "variant"
        if (mode === "variant") {
          if (!caps.variant) throw new Error("Install Blender on this host to build $0 3D variants.")
          if (!job.sheet?.id || !job.sheet.name) throw new Error("The hero's sheet could not be read.")
          const { baseId, bundle } = await buildVariantFigure({
            data: start.data,
            scratch,
            hero: {
              id: job.sheet.id,
              name: job.sheet.name,
              race: job.sheet.race,
              gender: job.sheet.gender,
              archetype: job.sheet.archetype,
              appearance: job.sheet.appearance,
            },
            baseId: job.figureRequest?.baseId,
            recolor: job.figureRequest?.recolor,
            llm: model.llm,
            blenderPath: caps.blender.path,
            progress: ctx.progress,
            signal: stopController.signal,
          })
          await ctx.upload(bundle, { kind: "variant", baseId })
          return
        }
        if (!caps.blender.available) throw new Error("Install Blender on this host to prepare or rig sculpted 3D figures.")
        if (!job.sheet?.id || !job.sheet.name) throw new Error("The hero's sheet could not be read.")
        const hero = {
          id: job.sheet.id,
          name: job.sheet.name,
          race: job.sheet.race,
          gender: job.sheet.gender,
          archetype: job.sheet.archetype,
          appearance: job.sheet.appearance,
        }
        if (mode === "sheet") {
          if (!caps.painter.available && !caps.fal.configured) {
            throw new Error("Add your fal API key in Settings (or install Codex/Grok CLI) to paint an A-pose sheet.")
          }
          const sheet = await generateAPoseSheet({
            hero,
            scratch,
            falKey: start.falKey,
            blenderPath: caps.blender.path,
            progress: ctx.progress,
            signal: stopController.signal,
          })
          await ctx.uploadSheet(sheet)
          return
        }
        if (!caps.fal.configured || !start.falKey) throw new Error("Add your fal API key in Settings to sculpt custom 3D figures.")
        let frontPng: Buffer | null = null
        let backPng: Buffer | null = null
        const sheetHash = job.figureRequest?.sheetHash
        if (sheetHash) {
          const folder = heroFigureFolder(job.userId, hero.id, `sheet-${sheetHash}`)
          const localDir = join(start.data, "files", folder.replace(/^\/+/, ""))
          if (existsSync(join(localDir, "front.png")) && existsSync(join(localDir, "back.png"))) {
            frontPng = readFileSync(join(localDir, "front.png"))
            backPng = readFileSync(join(localDir, "back.png"))
          } else {
            const [fRes, bRes] = await Promise.all([fetch(`${start.site}${folder}/front.png`), fetch(`${start.site}${folder}/back.png`)])
            if (fRes.ok && bRes.ok) {
              frontPng = Buffer.from(await fRes.arrayBuffer())
              backPng = Buffer.from(await bRes.arrayBuffer())
            }
          }
        }
        if (!frontPng || !backPng) {
          const fresh = await generateAPoseSheet({
            hero,
            scratch,
            falKey: start.falKey,
            blenderPath: caps.blender.path,
            progress: ctx.progress,
            signal: stopController.signal,
          })
          await ctx.uploadSheet(fresh).catch(() => {})
          frontPng = fresh.front
          backPng = fresh.back
        }
        const bundle = await buildSculptFigure({
          hero,
          maker: job.figureRequest?.maker ?? "lowpoly",
          falKey: start.falKey,
          scratch,
          frontPng,
          backPng,
          blenderPath: caps.blender.path,
          progress: ctx.progress,
          signal: stopController.signal,
        })
        await ctx.upload(bundle, { kind: "custom" })
      },
      emit,
      stopped: () => stopController.signal.aborted,
      live: followed.live,
      quiet: followed.quiet,
      wakes: (listener) => {
        wakeListeners.add(listener)
        return () => void wakeListeners.delete(listener)
      },
      wait: (ms) =>
        new Promise<void>((resolve) => {
          if (stopController.signal.aborted || woken) {
            woken = false
            resolve()
            return
          }
          const done = () => {
            clearTimeout(timer)
            stopController.signal.removeEventListener("abort", done)
            if (wake === done) wake = null
            resolve()
          }
          const timer = setTimeout(done, ms)
          stopController.signal.addEventListener("abort", done, { once: true })
          wake = done
        }),
    })
  } finally {
    stop()
    await queue?.close().catch(() => {})
    model.close()
    await flushSessionCleanup(5_000)
    rmSync(scratch, { recursive: true, force: true })
    clearInterval(parentWatch)
  }
}
void main().then(
  () => process.exit(0),
  (error) => {
    emit({ type: "offline", error: error instanceof Error ? error.message : String(error) })
    process.exit(1)
  }
)
