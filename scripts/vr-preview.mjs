// The dev site with an emulated Quest 3 in every page, played with a mouse and keyboard in Chrome: `pnpm dev:vr:preview`.
// It opens the solo demo at the address a headset uses, so it asks for a sign-in and runs the real GM. The site is told
// the browser is a Quest's, since /vr/demo sends any other to the demo's web page.
// `pnpm dev:vr:preview temple-skirmish` opens a staged battle on the tabletop at /dev/vr instead, with no sign-in and no
// GM. Any other staging opens by its full name, as `welcome-to-kordavos/big-empty` (vr-preview-target.mjs).
// It stands in front of the dev server already running, or starts one, and puts the emulator (iwer) and its controls
// (vr-preview-mouse.js) at the top of each page. The site itself never loads them. `--no-open` leaves Chrome alone.
// An emulator cannot judge comfort or frame rate, and unlike a headset it lets the page keep its own frames: for those,
// `pnpm dev:vr` and a real Quest.
import { spawn } from "node:child_process"
import { readFileSync } from "node:fs"
import http from "node:http"
import { connect } from "node:net"
import { previewPath, stagingsIn } from "./vr-preview-target.mjs"

const port = Number(process.env.PORT || 3055)
let url
try {
  url = `http://localhost:${port}${previewPath(process.argv.slice(2), stagingsIn(readFileSync(new URL("../packages/stage/src/sets/index.ts", import.meta.url), "utf8")))}`
} catch (error) {
  console.error(error.message)
  process.exit(1)
}
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/33.0.0.x.x.x Chrome/126.0.6478.122 VR Safari/537.36"
const FILES = {
  "/__vr/iwer.js": new URL("../node_modules/iwer/build/iwer.min.js", import.meta.url),
  "/__vr/mouse.js": new URL("./vr-preview-mouse.js", import.meta.url),
}
const HEAD = Object.keys(FILES)
  .map((src) => `<script src="${src}"></script>`)
  .join("")

// Next keeps one dev server to a checkout, and writes where it is.
function running() {
  try {
    const lock = JSON.parse(readFileSync(".next/dev/lock", "utf8"))
    process.kill(lock.pid, 0)
    return lock.port
  } catch {
    return null
  }
}
let site = running()
if (!site) {
  site = 3000
  const next = spawn("next", ["dev", "-p", String(site)], { stdio: "inherit" })
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => next.kill(s))
  next.on("exit", (code) => process.exit(code ?? 0))
}

const server = http.createServer((req, res) => {
  if (FILES[req.url]) return res.writeHead(200, { "content-type": "text/javascript" }).end(readFileSync(FILES[req.url]))
  const up = http.request({ host: "localhost", port: site, path: req.url, method: req.method, headers: { ...req.headers, "accept-encoding": "identity", "user-agent": QUEST } }, (r) => {
    if (!r.headers["content-type"]?.includes("text/html")) {
      res.writeHead(r.statusCode ?? 502, r.headers)
      return r.pipe(res)
    }
    const parts = []
    r.on("data", (part) => parts.push(part)).on("end", () => {
      const { "content-length": _, "transfer-encoding": __, ...headers } = r.headers
      res.writeHead(r.statusCode ?? 502, headers).end(Buffer.concat(parts).toString().replace(/<head[^>]*>/, (tag) => tag + HEAD))
    })
  })
  up.on("error", () => {
    if (!res.headersSent) res.writeHead(502)
    res.end("The dev server is not answering yet. Reload in a moment.")
  })
  req.pipe(up)
})
server.on("upgrade", (req, socket, head) => {
  const up = connect(site, "localhost", () => {
    const lines = Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`)
    up.write(`${req.method} ${req.url} HTTP/1.1\r\n${lines.join("\r\n")}\r\n\r\n`)
    up.write(head)
    up.pipe(socket)
    socket.pipe(up)
  })
  up.on("error", () => socket.destroy())
  socket.on("error", () => up.destroy())
})
server.on("error", (err) => {
  console.error(err.code === "EADDRINUSE" ? `Port ${port} is taken. The preview may already be up: ${url}` : err.message)
  process.exit(1)
})
server.listen(port, "127.0.0.1", async () => {
  console.log(`\n  VR preview: ${url}\n  Press Enter VR. The keys are listed at the foot of the scene.\n`)
  if (process.argv.includes("--no-open")) return
  for (let i = 0; i < 90; i++) {
    const ok = await fetch(url).then(
      (r) => r.ok,
      () => false,
    )
    if (ok) return void spawn("open", ["-a", "Google Chrome", url], { stdio: "ignore" }).on("error", () => {})
    await new Promise((done) => setTimeout(done, 1000))
  }
})
