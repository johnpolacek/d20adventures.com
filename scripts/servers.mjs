// What is running on localhost, with keys to start, stop and open it: `pnpm servers`. It finds servers by their port, so
// it sees one started from any terminal or thread. What it starts belongs to no terminal and outlives the panel.
// Without the panel: `pnpm servers list`, `pnpm servers start app`, `pnpm servers stop web`.
import { spawn, spawnSync } from "node:child_process"
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { homedir, networkInterfaces } from "node:os"
import { dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const PROJECTS = join(homedir(), "Projects")
const CACHE = join(ROOT, "node_modules/.cache/servers")
// The address a headset opens, as scripts/dev-vr.mjs prints it.
const home = Object.values(networkInterfaces())
  .flat()
  .find((n) => n && n.family === "IPv4" && !n.internal && /^(192\.168|10)\./.test(n.address))?.address
const OURS = [
  { id: "web", key: "w", name: "Website", port: 3000, script: () => "dev:web" },
  // The game plays against the local site when that is up, as `pnpm dev` has it.
  { id: "app", key: "a", name: "Game app", port: 1422, script: (up) => (up.has(3000) ? "dev:app:local" : "dev:app") },
  { id: "bench", key: "b", name: "Bench", port: 3020, script: () => "bench:dev" },
  { id: "vr", key: "v", name: "VR", port: 3443, script: () => "dev:vr", url: `https://${home ?? "localhost"}:3443/dev/vr` },
  // Starting it opens Chrome on it.
  { id: "preview", key: "p", name: "VR in Chrome", port: 3055, script: () => "dev:vr:preview", url: "http://localhost:3055/dev/stage-play?step=4" },
]
// The commands that wrap a dev server. Climbing past them would reach a terminal, or the agent that started it.
const WRAPPER = /\/node_modules\/pnpm\/|^pnpm |\/concurrently\/|\/next dev|\/next\/dist\/bin\/|tauri(\.js)? dev|^\/bin\/sh -c /

const out = (cmd, args) => spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 32e6 }).stdout ?? ""
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const logOf = (id) => join(CACHE, `${id}.log`)
const pidOf = (id) => join(CACHE, `${id}.pid`)

function processes() {
  const all = new Map()
  for (const line of out("ps", ["-axo", "pid=,ppid=,etime=,command="]).split("\n")) {
    const m = line.match(/^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/)
    if (m) all.set(Number(m[1]), { ppid: Number(m[2]), age: m[3], command: m[4] })
  }
  return all
}

// Every server listening from a folder under ~/Projects.
function listening() {
  const ports = new Map()
  let pid = 0
  for (const line of out("lsof", ["-nP", "-iTCP", "-sTCP:LISTEN", "-Fpn"]).split("\n")) {
    if (line[0] === "p") pid = Number(line.slice(1))
    if (line[0] === "n") ports.set(Number(line.split(":").pop()), pid)
  }
  if (!ports.size) return []
  const folders = new Map()
  for (const line of out("lsof", ["-a", "-p", [...new Set(ports.values())].join(","), "-d", "cwd", "-Fpn"]).split("\n")) {
    if (line[0] === "p") pid = Number(line.slice(1))
    if (line[0] === "n") folders.set(pid, line.slice(1))
  }
  const all = processes()
  return [...ports]
    .map(([port, owner]) => ({ port, pid: owner, folder: relative(PROJECTS, folders.get(owner) ?? "/"), age: all.get(owner)?.age ?? "" }))
    .filter((s) => !s.folder.startsWith(".."))
    .sort((a, b) => a.port - b.port)
}

// The pid this script started, while it still lives as the command it was.
function started(id, all) {
  if (!existsSync(pidOf(id))) return null
  const pid = Number(readFileSync(pidOf(id), "utf8"))
  return WRAPPER.test(all.get(pid)?.command ?? "") ? pid : null
}

function look() {
  const servers = listening()
  const all = processes()
  const up = new Map(servers.map((s) => [s.port, s]))
  const ours = OURS.map((o) => {
    const server = up.get(o.port)
    const pid = server?.pid ?? started(o.id, all)
    const state = server ? "running" : pid ? "starting" : existsSync(pidOf(o.id)) ? "exited" : "off"
    return { ...o, server, pid, state }
  })
  return { ours, up, others: servers.filter((s) => !OURS.some((o) => o.port === s.port)) }
}

function start(o, up) {
  mkdirSync(CACHE, { recursive: true })
  const log = openSync(logOf(o.id), "w")
  // The shell leaves at once, so the server is nobody's child and no closing terminal takes it along.
  const shell = spawnSync("/bin/sh", ["-c", `pnpm ${o.script(up)} </dev/null >&3 2>&1 3>&- & echo $!`], {
    cwd: ROOT,
    detached: true,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit", log],
  })
  closeSync(log)
  writeFileSync(pidOf(o.id), shell.stdout.trim())
}

// Stops the whole command a server came from, so Convex goes with the website and the game's window with its server.
async function stop(pid) {
  const all = processes()
  let top = pid
  while (WRAPPER.test(all.get(all.get(top)?.ppid)?.command ?? "")) top = all.get(top).ppid
  const tree = [top]
  for (const parent of tree) for (const [child, p] of all) if (p.ppid === parent) tree.push(child)
  const signal = (sig, pids) => {
    for (const p of pids)
      try {
        process.kill(p, sig)
      } catch {}
  }
  signal("SIGTERM", tree)
  const left = () => {
    const now = processes()
    return tree.filter((p) => now.get(p)?.command === all.get(p)?.command && now.has(p))
  }
  for (let i = 0; i < 10 && left().length; i++) await wait(400)
  signal("SIGKILL", left())
}

async function stopOurs(o) {
  if (o.pid) await stop(o.pid)
  rmSync(pidOf(o.id), { force: true })
}

const paint = (code, text) => (process.stdout.isTTY ? `\x1b[${code}m${text}\x1b[0m` : text)
const LOOK = { running: [32, "●"], starting: [33, "◐"], exited: [31, "✕"], off: [2, "○"] }

function draw({ ours, others }, panel) {
  const lines = ["", paint(1, "  D20 Adventures")]
  for (const o of ours) {
    const [color, dot] = LOOK[o.state]
    const key = panel ? `  ${paint(1, o.key)} ${o.pid ? "stop " : "start"}` : ""
    const about = o.server ? `${o.url ?? `http://localhost:${o.port}`}  up ${o.server.age}` : o.state === "exited" ? "stopped by itself, see its log" : ""
    lines.push(`${key}  ${paint(color, `${dot} ${o.name.padEnd(12)} ${o.state.padEnd(9)}`)} ${about}`)
  }
  if (others.length) lines.push("", paint(1, "  Everything else in ~/Projects"))
  others.forEach((s, i) => {
    const key = panel && i < 9 ? `  ${paint(1, i + 1)} stop ` : ""
    lines.push(`${key}  ${paint(32, "●")} http://localhost:${s.port}  ${s.folder}  up ${s.age}`)
  })
  return lines.join("\n")
}

async function panel() {
  let now = look()
  let note = ""
  let ask = null
  let log = null
  let busy = false
  const show = () => {
    let body = draw(now, true)
    if (log) {
      const text = existsSync(logOf(log.id)) ? readFileSync(logOf(log.id), "utf8") : "No log. This panel did not start it."
      const tail = text.trimEnd().split("\n").slice(-Math.max(5, (process.stdout.rows ?? 24) - 6))
      body = `\n${paint(1, `  ${log.name} log`)}\n\n${tail.join("\n")}\n\n  any key  back`
    } else body += `\n\n  ${paint(1, "o")} open website   ${paint(1, "l")} then w, a, b, v or p for a log   ${paint(1, "q")} close, servers stay up\n\n  ${note}`
    process.stdout.write(`\x1b[H\x1b[2J${body}\n`)
  }
  const refresh = () => {
    if (busy) return
    now = look()
    show()
  }
  const run = async (text, act) => {
    busy = true
    note = text
    show()
    await act()
    busy = false
    note = ""
    refresh()
  }
  process.stdin.setRawMode(true)
  process.stdin.setEncoding("utf8")
  process.stdin.on("data", (key) => {
    if (key === "\x03" || (key === "q" && !log)) {
      process.stdin.setRawMode(false)
      process.exit(0)
    }
    if (busy) return
    if (log) {
      log = null
      return show()
    }
    const ours = now.ours.find((o) => o.key === key)
    if (ask) {
      const answer = ask
      ask = null
      note = ""
      if (answer === "log") log = ours ?? null
      else if (key === "y") return void run(`Stopping localhost:${answer.port}…`, () => stop(answer.pid))
      return show()
    }
    if (ours?.pid) return void run(`Stopping ${ours.name}…`, () => stopOurs(ours))
    if (ours) return void run(`Starting ${ours.name}…`, async () => start(ours, now.up))
    const other = now.others[Number(key) - 1]
    if (other) {
      ask = other
      note = `Stop ${other.folder} on ${other.port}? An agent may be using it. y or n`
    } else if (key === "l") {
      ask = "log"
      note = "Which log? w, a, b, v or p"
    } else if (key === "o") spawn("open", ["http://localhost:3000"], { stdio: "ignore" })
    show()
  })
  show()
  setInterval(refresh, 3000)
}

const [verb, id] = process.argv.slice(2)
const now = look()
const target = now.ours.find((o) => o.id === id)
if (!verb && process.stdin.isTTY && process.stdout.isTTY) await panel()
else if (!verb || verb === "list") console.log(draw(now, false))
else if (verb === "start" && target) {
  if (target.pid) console.log(`${target.name} is already ${target.state}.`)
  else {
    start(target, now.up)
    console.log(`Starting ${target.name}. Log: ${logOf(id)}`)
  }
} else if (verb === "stop" && target) {
  await stopOurs(target)
  console.log(target.pid ? `Stopped ${target.name}.` : `${target.name} was not running.`)
} else {
  console.error("Use: pnpm servers [list | start web|app|bench|vr|preview | stop web|app|bench|vr|preview]")
  process.exit(1)
}
