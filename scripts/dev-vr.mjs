// The dev site over https on the local network, for a headset: browsers give a page a headset only over https. It stands
// in front of the dev server already running, or starts one. The certificate is made here and signed by nobody, so the
// headset's browser warns once and is told to go on.
import { execFileSync, spawn } from "node:child_process"
import { existsSync, mkdirSync, readFileSync } from "node:fs"
import http from "node:http"
import https from "node:https"
import { connect } from "node:net"
import { networkInterfaces } from "node:os"

const port = Number(process.env.PORT || 3443)
const ip = Object.values(networkInterfaces())
  .flat()
  .find((n) => n && n.family === "IPv4" && !n.internal && /^(192\.168|10)\./.test(n.address))?.address
if (!ip) {
  console.error("No home network address found. Join the Wi-Fi the headset is on.")
  process.exit(1)
}

const dir = "node_modules/.cache/dev-vr"
const key = `${dir}/${ip}.key`
const cert = `${dir}/${ip}.pem`
mkdirSync(dir, { recursive: true })
if (!existsSync(cert))
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "365", "-keyout", key, "-out", cert, "-subj", "/CN=D20 dev", "-addext", `subjectAltName=IP:${ip},DNS:localhost`], { stdio: "ignore" })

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

const headers = (req) => ({ ...req.headers, "x-forwarded-proto": "https", "x-forwarded-host": req.headers.host })
https
  .createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (req, res) => {
    const up = http.request({ host: "localhost", port: site, path: req.url, method: req.method, headers: headers(req) }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers)
      r.pipe(res)
    })
    up.on("error", () => {
      if (!res.headersSent) res.writeHead(502)
      res.end("The dev server is not answering yet. Reload in a moment.")
    })
    req.pipe(up)
  })
  .on("upgrade", (req, socket, head) => {
    const up = connect(site, "localhost", () => {
      const lines = Object.entries(headers(req)).map(([k, v]) => `${k}: ${v}`)
      up.write(`${req.method} ${req.url} HTTP/1.1\r\n${lines.join("\r\n")}\r\n\r\n`)
      up.write(head)
      up.pipe(socket)
      socket.pipe(up)
    })
    up.on("error", () => socket.destroy())
    socket.on("error", () => up.destroy())
  })
  .listen(port, "0.0.0.0", () => console.log(`\n  In the headset's browser: https://${ip}:${port}/dev/vr\n`))
