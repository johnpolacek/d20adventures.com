// Close pictures of a figure under the game’s light, all from one page load, on one sheet. Much faster than assets:views for a dozen looks.
//   node stills.mjs <id> <out.jpg> <columns> "<looked at:from|...>" "<Clip@seconds,...>"     places are x,y,z in metres, her left, up, ahead
// Needs a dev server at STAGE_BASE and a Chrome with a debugging port at STAGE_CDP_PORT. LOD picks the level. Carried weapons that a scene hands over do not show.
import sharp from "sharp"

const [id, out, cols, cams, moves] = process.argv.slice(2)
const port = process.env.STAGE_CDP_PORT || 9491, base = process.env.STAGE_BASE || "http://localhost:3000"
const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json()
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r))
let n = 0; const wait = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); wait.get(m.id)?.(m); wait.delete(m.id) }
const send = (method, params = {}) => new Promise((ok, no) => { const i = ++n; const t = setTimeout(() => no(new Error("timeout " + method)), 40000); wait.set(i, (m) => { clearTimeout(t); m.error ? no(new Error(JSON.stringify(m.error))) : ok(m.result) }); ws.send(JSON.stringify({ id: i, method, params })) })
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value }
try {
  await send("Page.enable"); await send("Page.bringToFront"); await send("Network.enable"); await send("Network.setCacheDisabled", { cacheDisabled: true }) // a figure built again keeps its address
  await send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 900, deviceScaleFactor: 1.5, mobile: false })
  await send("Emulation.setFocusEmulationEnabled", { enabled: true })
  await send("Page.navigate", { url: `${base}/settings/realm-of-myr/assets?id=${id}&v=${id}&lod=${process.env.LOD || 0}&clip=Idle` })
  let ok = false
  for (let i = 0; i < 200 && !ok; i++) { await new Promise((r) => setTimeout(r, 200)); ok = (await ev("window.__assets && window.__assets.ready").catch(() => null))?.startsWith(id + "/") }
  if (!ok) throw new Error("never loaded")
  const cells = []
  for (const cam of cams.split("|")) for (const m of moves.split(",")) {
    const [clip, at] = m.split("@"), [t, f] = cam.split(":").map((q) => q.split(",").map(Number))
    await ev(`(() => { const r = __assets.room, c = r.clips.find(c => c.name === ${JSON.stringify(clip)}); r.mixer.stopAllAction(); const a = r.mixer.clipAction(c).reset().play(); a.setEffectiveWeight(1); a.enabled = true; a.paused = true; a.time = ${at}; r.action = a; r.mixer.update(0); r.figure.updateMatrixWorld(true)
      r.controls.target.set(${t}); r.camera.position.set(${f}); r.controls.update(); r.controls.update() })()`)
    await new Promise((r) => setTimeout(r, 200))
    const b = await ev(`(async () => { const b = await __assets.capture(); const i = await createImageBitmap(b); const c = new OffscreenCanvas(i.width, i.height); c.getContext("2d").drawImage(i, 0, 0); const j = await c.convertToBlob({ type: "image/jpeg", quality: 0.93 }); const u = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(j) }); return u.split(",")[1] })()`)
    cells.push(await sharp(Buffer.from(b, "base64")).resize({ height: 640 }).toBuffer({ resolveWithObject: true }))
  }
  const w = cells[0].info.width, h = 640, k = Number(cols)
  await sharp({ create: { width: w * k, height: h * Math.ceil(cells.length / k), channels: 3, background: "#000" } }).composite(cells.map((c, i) => ({ input: c.data, left: (i % k) * w, top: Math.floor(i / k) * h }))).jpeg({ quality: 93 }).toFile(out)
  console.log(out, cells.length, w)
} finally { ws.close(); await fetch(`http://127.0.0.1:${port}/json/close/${tab.id}`).catch(() => null) }
