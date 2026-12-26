import { type ChildProcess, execFileSync, spawn } from "node:child_process"
import { cpSync, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { prunePlaythroughs } from "./playthrough-prune"
import { SKIRMISHES } from "./skirmish"

// Records the desktop app playing an adventure on its own (src/autopilot.ts), with its sound, as a video on the Desktop.
// By default the app opens in a borderless 16:9 window (up to 1440×810 logical, 2880×1620 on Retina) and the recording
// is cropped to that window and scaled to 1920×1080 so YouTube has no black bars. Pass --fullscreen to capture the full
// screen instead, or --keep-raw to keep the uncut recording and timing metadata for re-cutting.
// The app runs from the dev server on a data folder of its own, so real saves are never touched. Time spent waiting on
// the GM is cut from the video, leaving a beat at each side of the cut.
// pnpm --dir apps/desktop record:playthrough [play] [--no-audio] [--audio "BlackHole 2ch"] [--keep-waits] [--fullscreen] [--keep-raw] [--seconds 60]
// Sound is recorded from BlackHole (brew install --cask blackhole-2ch). For the run the Mac's output becomes a device
// that plays to the speakers and BlackHole at once (scripts/audio-route.swift), and is put back after. The app runs on
// its own port, so a dev app already open keeps running. The terminal needs Screen Recording access.
// Once a run is saved, videos there older than 3 days are archived to the private bucket and cleared (playthrough-prune.ts). The uncut recording is deleted once the
// cut is saved (unless --keep-raw is set). A run that stops early is still cut, up to the last turn the autopilot asked
// for. The display is kept awake for the run, since a sleeping display records as its last frame while the game plays on.

const args = process.argv.slice(2)
const flag = (name: string) => args.includes(name)
const option = (name: string) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const play = args.find((a, i) => !a.startsWith("--") && !["--audio", "--spec", "--save", "--seconds"].includes(args[i - 1])) ?? "the-midnight-summons"
// A play written out as JSON by scripts/drop.ts or scripts/record-replay.ts, and the save a replay reads.
const spec = option("--spec")
const save = option("--save")
// Played by a person: the recording ends when they quit the app.
const byHand = Boolean(spec && JSON.parse(spec).hand)
const skirmish = Boolean(spec && JSON.parse(spec).adventure === SKIRMISHES)
// Stops the recording after so many seconds, for one shot of a longer scene.
const seconds = Number(option("--seconds") ?? 0)
const audioName = flag("--no-audio") ? null : (option("--audio") ?? "BlackHole 2ch")
const fullscreen = flag("--fullscreen")
const keepRaw = flag("--keep-raw")
const WINDOW_TITLE = "D20 Adventures Recording"
// A wait shorter than this stays in. A longer one keeps its first and last moments.
const CUT_OVER = 4
const KEEP_BEFORE = 1.5
const KEEP_AFTER = 1

const desktop = resolve(fileURLToPath(import.meta.url), "../..")
// Beside the dev app's 1422, so one already open is left alone.
const PORT = 1423
const base = join(tmpdir(), "d20-autopilot")
const data = join(base, "data")
const marks = join(base, "marks")
const stamp = new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-")
const out = join(homedir(), "Desktop", "d20-playthroughs")
const raw = join(out, `${play}-${stamp}-raw.mov`)
const final = join(out, `${play}-${stamp}.mp4`)
const rawSound = join(out, `${play}-${stamp}-sound.wav`)

const say = (line: string) => console.log(`record: ${line}`)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function waitFor(file: string, minutes: number, alive: () => boolean) {
  const until = Date.now() + minutes * 60_000
  while (Date.now() < until) {
    if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"))
    if (!alive()) throw new Error("The app stopped. See its log.")
    await sleep(500)
  }
  throw new Error(`Gave up waiting for ${file}.`)
}

// The screen and sound inputs, by their index in AVFoundation's list.
function devices() {
  let text = ""
  try {
    execFileSync("ffmpeg", ["-hide_banner", "-f", "avfoundation", "-list_devices", "true", "-i", ""], { stdio: "pipe" })
  } catch (e) {
    text = String((e as { stderr?: Buffer }).stderr ?? "")
  }
  const [video, audio] = text.split("AVFoundation audio devices:")
  const find = (part: string | undefined, test: (name: string) => boolean) =>
    [...(part ?? "").matchAll(/\[(\d+)\] (.+)$/gm)].find((m) => test(m[2].trim()))?.[1]
  const screen = find(video, (n) => n.startsWith("Capture screen"))
  const sound = audioName ? find(audio, (n) => n === audioName) : undefined
  return { screen, sound, list: (audio ?? "").match(/\] .+$/gm)?.map((l) => l.slice(2)) ?? [] }
}

// The waits, as seconds into the recording, that come out of the video.
function cuts(spans: [number, number][], start: number) {
  return spans
    .map(([a, b]) => [(a - start) / 1000, (b - start) / 1000] as const)
    .filter(([a, b]) => b - a > CUT_OVER && b > 0)
    .map(([a, b]) => [Math.max(0, a) + KEEP_BEFORE, b - KEEP_AFTER] as const)
    .filter(([a, b]) => b > a)
}

type Rect = { x: number; y: number; width: number; height: number }
type ScreenInfo = { screenW: number; screenH: number; visX: number; visY: number; visW: number; visH: number; scale: number }

// The main display's full size and usable area (below the menu bar / notch), in top-left logical points.
function screenInfo(): ScreenInfo {
  const swift = `
import AppKit
if let s = NSScreen.main {
  let f = s.frame, v = s.visibleFrame
  let topY = f.height - (v.origin.y + v.height)
  print("{\\"screenW\\":\\(Int(f.width)),\\"screenH\\":\\(Int(f.height)),\\"visX\\":\\(Int(v.origin.x)),\\"visY\\":\\(Int(topY)),\\"visW\\":\\(Int(v.width)),\\"visH\\":\\(Int(v.height)),\\"scale\\":\\(s.backingScaleFactor)}")
}
`
  const out = execFileSync("swift", ["-e", swift], { encoding: "utf8" }).trim()
  return JSON.parse(out) as ScreenInfo
}

// A 16:9 logical window centered in the visible display area (1440×810 when it fits, keeping full desktop HUD and
// readable story text on Retina displays).
function windowRectFor(screen: ScreenInfo): Rect {
  const k = Math.max(40, Math.min(90, Math.floor(screen.visW / 16), Math.floor(screen.visH / 9)))
  const width = k * 16
  const height = k * 9
  const x = screen.visX + Math.floor((screen.visW - width) / 2)
  const y = screen.visY + Math.floor((screen.visH - height) / 2)
  return { x, y, width, height }
}

// The actual Quartz window bounds in top-left logical points once the window is on screen.
function actualWindowBounds(title: string, fallback: Rect): Rect {
  const swift = `
import CoreGraphics
import Foundation
let target = ${JSON.stringify(title)}
let wantW = ${fallback.width}.0
let wantH = ${fallback.height}.0
if let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] {
  for w in list {
    let name = (w[kCGWindowName as String] as? String) ?? ""
    let owner = (w[kCGWindowOwnerName as String] as? String) ?? ""
    guard let b = w[kCGWindowBounds as String] as? [String: Any],
          let x = b["X"] as? Double, let y = b["Y"] as? Double,
          let width = b["Width"] as? Double, let height = b["Height"] as? Double else { continue }
    let sizeMatch = abs(width - wantW) <= 2 && abs(height - wantH) <= 2
    if name == target || (owner == "d20-desktop" && sizeMatch) {
      print("{\\"x\\":\\(Int(round(x))),\\"y\\":\\(Int(round(y))),\\"width\\":\\(Int(round(width))),\\"height\\":\\(Int(round(height)))}")
      exit(0)
    }
  }
}
`
  try {
    const out = execFileSync("swift", ["-e", swift], { encoding: "utf8" }).trim()
    if (out) return JSON.parse(out) as Rect
  } catch {}
  return fallback
}

// Converts logical window bounds to exact even-aligned physical crop coordinates in the raw AVFoundation video.
function physicalCrop(rawPath: string, screen: ScreenInfo, logical: Rect): Rect {
  const dims = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", rawPath], { encoding: "utf8" }).trim()
  const [rawW, rawH] = dims.split(",").map(Number)
  const scaleX = rawW / screen.screenW
  const scaleY = rawH / screen.screenH
  const even = (n: number) => Math.max(0, Math.round(n / 2) * 2)
  const x = Math.min(rawW - 2, even(logical.x * scaleX))
  const y = Math.min(rawH - 2, even(logical.y * scaleY))
  const width = Math.min(rawW - x, even(logical.width * scaleX))
  const height = Math.min(rawH - y, even(logical.height * scaleY))
  return { x, y, width, height }
}

// The cut video, from the raw picture and sound: the waits out, and nothing after until seconds when given. Picture and
// sound are each cut into the same kept pieces by their own timestamps and joined, so both keep the clock they were
// recorded on. The screen is captured at a varying rate, fewer frames while the app stalls, so the picture is set to 30
// frames a second only after the cut (fps), holding a frame through a stall. Renumbering its frames instead
// (N/FRAME_RATE) ran the picture ahead of the sound wherever frames were missing. A gap in the sound is filled with
// silence (aresample async) so it too keeps time. The raw files are kept when the cut's picture and sound differ in
// length by more than half a second, so a bad cut can be made again.
function cutVideo(
  raw: string,
  rawSound: string | null,
  soundLate: number,
  cut: (readonly [number, number])[],
  final: string,
  opts: { until?: number; crop?: Rect | null; keepRaw?: boolean } = {}
) {
  const { until, crop, keepRaw: preserve } = opts
  const end = until ?? Infinity
  const pieces: [number, number][] = []
  let from = rawSound ? Math.max(0, soundLate) : 0
  for (const [a, b] of cut) {
    if (a >= end) break
    if (b <= from) continue
    if (a > from) pieces.push([from, a])
    from = Math.max(from, b)
  }
  if (from < end) pieces.push([from, end])
  if (!pieces.length) pieces.push([0, end])
  const span = ([a, b]: [number, number]) => `start=${a.toFixed(3)}${Number.isFinite(b) ? `:end=${b.toFixed(3)}` : ""}`
  const join = (kind: "v" | "a", split: string, trim: string) =>
    `${split}=${pieces.length}${pieces.map((_, i) => `[${kind}s${i}]`).join("")};${pieces.map((p, i) => `[${kind}s${i}]${trim}=${span(p)},${kind === "v" ? "setpts" : "asetpts"}=PTS-STARTPTS[${kind}k${i}]`).join(";")};${pieces.map((_, i) => `[${kind}k${i}]`).join("")}concat=n=${pieces.length}:v=${kind === "v" ? 1 : 0}:a=${kind === "a" ? 1 : 0}`
  const framing = crop ? `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y},scale=1920:1080:flags=lanczos,setsar=1` : "scale=1920:-2"
  const picture = `[0:v]${join("v", "split", "trim")},fps=30,${framing}[v]`
  const sound = rawSound ? `;[1:a]aresample=async=1000:first_pts=0,${join("a", "asplit", "atrim")}[a]` : ""
  const limit = until === undefined ? [] : ["-t", until.toFixed(2)]
  execFileSync(
    "ffmpeg",
    ["-hide_banner", "-y", ...limit, "-i", raw, ...(rawSound ? ["-itsoffset", soundLate.toFixed(3), ...limit, "-i", rawSound] : []), "-filter_complex", picture + sound, "-map", "[v]", ...(rawSound ? ["-map", "[a]", "-c:a", "aac", "-b:a", "192k"] : []), "-c:v", "h264_videotoolbox", "-b:v", "12M", "-movflags", "+faststart", final],
    { stdio: "inherit" }
  )
  if (rawSound) {
    const length = (stream: string) => Number(execFileSync("ffprobe", ["-v", "error", "-select_streams", stream, "-show_entries", "stream=duration", "-of", "csv=p=0", final]).toString().trim())
    const off = Math.abs(length("v:0") - length("a:0"))
    // The sound may run on past the picture by as much as it started late.
    if (!(off <= 0.5 + Math.abs(soundLate))) {
      console.log(`The cut's picture and sound differ by ${off.toFixed(2)}s, so the raw files are kept: ${raw}, ${rawSound}`)
      return
    }
  }
  if (!preserve) {
    rmSync(raw, { force: true })
    if (rawSound) rmSync(rawSound, { force: true })
  }
}

function lsofBusy() {
  try {
    return execFileSync("lsof", ["-ti", `tcp:${PORT}`], { stdio: "pipe" }).toString().trim().length > 0
  } catch {
    return false
  }
}

function stopApp(app: ChildProcess) {
  if (app.pid) {
    try {
      process.kill(-app.pid, "SIGTERM")
    } catch {}
  }
  // The dev server, by the port it listens on.
  try {
    const pids = execFileSync("lsof", ["-ti", `tcp:${PORT}`], { stdio: "pipe" }).toString().trim().split("\n").filter(Boolean)
    for (const pid of pids) process.kill(Number(pid), "SIGTERM")
  } catch {}
}

// A Swift tool beside this script, built when its source is newer.
function swiftTool(name: string) {
  const source = join(desktop, `scripts/${name}.swift`)
  const tool = join(base, name)
  if (!existsSync(tool) || statSync(tool).mtimeMs < statSync(source).mtimeMs) execFileSync("swiftc", ["-O", "-o", tool, source], { stdio: "inherit" })
  return tool
}

// The Mac's output, sent to the speakers and BlackHole for the run. Returns how to put it back.
function routeSound() {
  const tool = swiftTool("audio-route")
  const previous = execFileSync(tool, ["start"]).toString().trim()
  let restored = false
  return () => {
    if (restored) return
    restored = true
    try {
      execFileSync(tool, ["stop", previous])
    } catch {}
  }
}

// The pointer, moved to the screen's right edge. macOS draws one resting over the game whatever the page asks for, until
// it next moves, and capture_cursor leaves it in.
function parkPointer() {
  const script = `ObjC.import("CoreGraphics"); const b = $.CGDisplayBounds($.CGMainDisplayID()); $.CGWarpMouseCursorPosition({ x: b.size.width - 2, y: Math.round(b.size.height * 0.6) })`
  try {
    execFileSync("osascript", ["-l", "JavaScript", "-e", script], { stdio: "ignore" })
  } catch {
    say("could not move the pointer, so it may show in the recording")
  }
}

async function main() {
  const { screen, sound, list } = devices()
  if (!screen) throw new Error("No screen to capture. Give the terminal Screen Recording access in System Settings.")
  if (audioName && !sound)
    throw new Error(`No sound input named “${audioName}”. Install BlackHole (brew install --cask blackhole-2ch), or pass --no-audio. Inputs: ${list.join(", ")}`)

  // A fresh game each time. The narrator's voice model and the downloaded art and figures stay, so a run never waits on
  // a download: a figure still downloading when its scene opens shows as a standee. The voice model can come from the
  // installed app.
  mkdirSync(data, { recursive: true })
  for (const f of readdirSync(data)) if (f !== "models" && f !== "files") rmSync(join(data, f), { recursive: true, force: true })
  const installed = join(homedir(), "Library/Application Support/com.d20adventures.desktop/models")
  if (!existsSync(join(data, "models")) && existsSync(installed)) cpSync(installed, join(data, "models"), { recursive: true })
  if (save) cpSync(save, join(data, "adventure.sqlite"))
  rmSync(marks, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })

  if (lsofBusy()) throw new Error(`Port ${PORT} is in use. Is another recording running?`)
  // Held until this script exits.
  spawn("caffeinate", ["-d", "-i", "-w", String(process.pid)], { stdio: "ignore", detached: true }).unref()
  mkdirSync(base, { recursive: true })
  const soundTool = sound ? swiftTool("audio-record") : null
  const restore = sound ? routeSound() : () => {}
  process.on("exit", restore)

  const screenGeom = fullscreen ? null : screenInfo()
  const targetRect = screenGeom ? windowRectFor(screenGeom) : null
  say(`starting the app to play ${play}${targetRect ? ` (${targetRect.width}x${targetRect.height} 16:9 at ${targetRect.x},${targetRect.y})` : " (fullscreen)"}`)
  const log = createWriteStream(join(base, "app.log"))
  const config = {
    ...(targetRect
      ? {
          app: {
            windows: [
              {
                label: "main",
                title: WINDOW_TITLE,
                width: targetRect.width,
                height: targetRect.height,
                x: targetRect.x,
                y: targetRect.y,
                decorations: false,
                shadow: false,
                resizable: false,
              },
            ],
          },
        }
      : {}),
    build: { devUrl: `http://127.0.0.1:${PORT}`, beforeDevCommand: `pnpm prepare:runtime${skirmish ? " --skirmishes" : ""} && vite --host 127.0.0.1 --port ${PORT} --strictPort` },
  }
  const app = spawn("pnpm", ["tauri", "dev", "--config", JSON.stringify(config)], {
    cwd: desktop,
    detached: true,
    env: {
      ...process.env,
      VITE_D20_AUTOPILOT: spec ?? play,
      VITE_D20_AUTOPILOT_WINDOWED: targetRect ? "1" : "0",
      D20_DATA_DIR: data,
      D20_AUTOPILOT_DIR: marks,
    },
  })
  app.stdout?.pipe(log)
  app.stderr?.pipe(log)
  let running = true
  let stoppedAt = 0
  app.on("exit", () => {
    running = false
    stoppedAt = Date.now()
  })
  // The screen is recorded by ffmpeg and the sound by scripts/audio-record.swift. ffmpeg drops pieces of the sound on a
  // busy Mac, which left clicks all through the narration and ran it ahead of the picture.
  const recorders: ChildProcess[] = []
  const capture = (command: string, args: string[], capturing: string) => {
    const proc = spawn(command, args, { stdio: ["pipe", "ignore", "pipe"] })
    recorders.push(proc)
    // Recording starts when the recorder says it is capturing.
    const started = new Promise<number>((done) => {
      proc.stderr!.on("data", (chunk: Buffer) => {
        const text = chunk.toString()
        if (text.includes(capturing)) done(Date.now())
        if (text.startsWith("lost ")) say(text.trim())
      })
      setTimeout(() => done(Date.now()), 8000)
    })
    return { proc, started }
  }
  const stopRecording = async () => {
    for (const r of recorders) r.stdin?.write("q")
    await Promise.all(recorders.map((r) => (r.exitCode === null ? new Promise((done) => r.on("exit", done)) : null)))
    recorders.length = 0
  }
  const quit = () => {
    for (const r of recorders) r.kill("SIGINT")
    stopApp(app)
    process.exit(1)
  }
  process.on("SIGINT", quit)

  let start = 0
  let soundLate = 0
  let logicalCrop: Rect | null = null
  try {
    const ready: { at: number; frame?: Rect & { dpr?: number } } = await waitFor(join(marks, "ready.json"), 10, () => running)
    if (targetRect) {
      logicalCrop = actualWindowBounds(WINDOW_TITLE, ready.frame ?? targetRect)
      say(`window bounds: ${logicalCrop.width}x${logicalCrop.height} at ${logicalCrop.x},${logicalCrop.y}`)
    }
    if (!byHand) parkPointer()
    say("recording")
    const video = capture("ffmpeg", ["-hide_banner", "-y", "-f", "avfoundation", "-capture_cursor", "0", "-framerate", "30", "-i", `${screen}:none`, "-c:v", "h264_videotoolbox", "-b:v", "20M", "-pix_fmt", "yuv420p", raw], "Press [q]")
    const audio = soundTool ? capture(soundTool, [audioName!, rawSound], "recording") : null
    start = await video.started
    // How much later the sound began than the picture, so the two line up.
    soundLate = audio ? ((await audio.started) - start) / 1000 : 0
    const done: { spans: [number, number][]; problems: string[] } = await waitFor(join(marks, "done.json"), seconds ? seconds / 60 : 150, () => running).catch((e) => {
      if (!seconds || !running) throw e
      const turn = join(marks, "turn.json")
      return { spans: existsSync(turn) ? (JSON.parse(readFileSync(turn, "utf8")).spans ?? []) : [], problems: [] }
    })
    await stopRecording()
    stopApp(app)
    restore()
    for (const p of done.problems) say(`problem: ${p}`)

    const crop = screenGeom && logicalCrop ? physicalCrop(raw, screenGeom, logicalCrop) : null
    if (crop) say(`cropping to ${crop.width}x${crop.height}+${crop.x}+${crop.y} -> 1920x1080`)
    const cut = flag("--keep-waits") ? [] : cuts(done.spans, start)
    say(`cutting ${cut.length} waits, ${Math.round(cut.reduce((s, [a, b]) => s + b - a, 0))}s in all`)
    if (keepRaw) {
      writeFileSync(
        `${final}.meta.json`,
        `${JSON.stringify({ start, soundLate, crop, cut, spans: done.spans, raw, rawSound: sound ? rawSound : null }, null, 2)}\n`
      )
    }
    cutVideo(raw, sound ? rawSound : null, soundLate, cut, final, { crop, keepRaw })
    say(`saved ${final}`)
    prunePlaythroughs()
  } catch (e) {
    if (byHand && stoppedAt) say("the app was quit, so the recording is over")
    else say(String(e instanceof Error ? e.message : e))
    say(`app log: ${join(base, "app.log")}`)
    await stopRecording()
    stopApp(app)
    restore()
    // What was recorded, cut up to the last turn a live autopilot asked for, a few seconds after it was asked.
    if (start && existsSync(raw)) {
      try {
        const turn = existsSync(join(marks, "turn.json")) ? JSON.parse(readFileSync(join(marks, "turn.json"), "utf8")) : null
        // By hand, up to a second before the app closed, so the desktop behind it is never in the video.
        const until = byHand && stoppedAt ? (stoppedAt - start) / 1000 - 1 : turn?.at ? (turn.at - start) / 1000 + 5 : undefined
        const partial = byHand ? final : final.replace(/\.mp4$/, "-partial.mp4")
        const crop = screenGeom && logicalCrop ? physicalCrop(raw, screenGeom, logicalCrop) : null
        cutVideo(raw, sound ? rawSound : null, soundLate, flag("--keep-waits") ? [] : cuts(turn?.spans ?? [], start), partial, { until, crop, keepRaw })
        say(`saved what was recorded, ${partial}`)
      } catch (e) {
        say(`could not cut what was recorded, so it stays uncut: ${raw}. ${String(e instanceof Error ? e.message : e)}`)
      }
    }
    process.exit(1)
  }
}

void main()
