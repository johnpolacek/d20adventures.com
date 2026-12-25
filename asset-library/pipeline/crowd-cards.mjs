// The flat pictures of a far crowd, taken from the figures that stand in it up close, so nobody changes when they come near.
//   STAGE_BASE=http://localhost:3000 STAGE_CDP_PORT=9491 node asset-library/pipeline/crowd-cards.mjs <library> [id ...]
// asset-library/crowds/<library>.json names the bodies, their heights to the top of whatever they hold and the kinds of passer-by each stands for, and which cards to
// keep from another library (guards, say). Writes public/stage/crowd/<library>/. Every picture is kept in PICTURES, which all the crowds share, so naming ids takes
// only those again. Needs a dev server and a Chrome with a debugging port. Then `pnpm stage:sync` puts the library on the asset host.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import sharp from "sharp"

const [name, ...only] = process.argv.slice(2)
const plan = JSON.parse(readFileSync(`asset-library/crowds/${name}.json`, "utf8"))
const port = process.env.STAGE_CDP_PORT || 9491, base = process.env.STAGE_BASE || "http://localhost:3000"
const PICTURES = process.env.PICTURES || join(homedir(), "Desktop/d20-asset-library/crowd-pictures")
const OUT = `public/stage/crowd/${name}`
const [LW, LH] = [512, 1024]
const views = ["front", "back"]
mkdirSync(PICTURES, { recursive: true }); mkdirSync(OUT, { recursive: true })

async function take(ids) {
  const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json()
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r))
  let n = 0; const wait = new Map()
  ws.onmessage = (e) => { const m = JSON.parse(e.data); wait.get(m.id)?.(m); wait.delete(m.id) }
  const send = (method, params = {}) => new Promise((ok, no) => { const i = ++n; const t = setTimeout(() => no(new Error("timeout " + method)), 40000); wait.set(i, (m) => { clearTimeout(t); m.error ? no(new Error(JSON.stringify(m.error))) : ok(m.result) }); ws.send(JSON.stringify({ id: i, method, params })) })
  const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value }
  try {
    await send("Page.enable"); await send("Page.bringToFront"); await send("Network.enable"); await send("Network.setCacheDisabled", { cacheDisabled: true })
    await send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 1200, deviceScaleFactor: 1, mobile: false })
    await send("Emulation.setFocusEmulationEnabled", { enabled: true })
    for (const id of ids) {
      await send("Page.navigate", { url: `${base}/settings/realm-of-myr/assets?id=${id}&v=${id}&lod=0&clip=Idle` })
      let ok = false
      for (let i = 0; i < 900 && !ok; i++) { await new Promise((r) => setTimeout(r, 200)); ok = (await ev("window.__assets && window.__assets.ready").catch(() => null))?.startsWith(id + "/") }
      if (!ok) throw new Error(`${id} never loaded`)
      const height = JSON.parse(readFileSync(`asset-library/characters/${id}/figure.json`, "utf8")).height
      for (const view of views) {
        // Even light, since the scene lights the card itself, over black and over white: what differs between the two is not the person.
        const shots = await ev(`(async () => {
          const r = __assets.room, s = r.scene, H = ${height}, z = ${view === "front" ? 1 : -1}
          const clip = r.clips.find((c) => c.name === "Idle"); r.mixer.stopAllAction()
          const a = r.mixer.clipAction(clip).reset().play(); a.paused = true; a.time = 0.6; r.action = a; r.mixer.update(0)
          r.floor.visible = false; r.renderer.toneMapping = 0; r.renderer.setPixelRatio(1); r.renderer.setSize(1200, 1600, false)
          s.environmentIntensity = 0.9
          for (const l of s.children) { if (l.isDirectionalLight) { l.castShadow = false; l.intensity = l === s.children.find((q) => q.isDirectionalLight) ? 0.85 : 0; l.position.set(0.8, 3, 4 * z) } if (l.isHemisphereLight) l.intensity = 0.7 }
          r.controls.enabled = false; r.controls.enableDamping = false; r.controls.maxDistance = 100
          const c = r.camera; c.fov = 8; c.aspect = 0.75; c.far = 100; c.updateProjectionMatrix()
          const d = (H * 1.16) / 2 / Math.tan(4 * Math.PI / 180)
          r.controls.target.set(0, H * 0.52, 0); c.position.set(0, H * 0.52, d * z); r.controls.update(); r.figure.updateMatrixWorld(true)
          const out = []
          const lights = s.children.filter((l) => l.isLight), was = lights.map((l) => l.intensity)
          for (const v of [0, 1, 2]) {
            // The third picture is their own paint with no light on it, which says how bright the card should be.
            if (v === 2) {
              s.environmentIntensity = 0; for (const l of lights) l.intensity = 0
              r.figure.traverse((o) => { for (const m of [o.material].flat()) if (m?.map) { m.emissive.setRGB(1, 1, 1); m.emissiveMap = m.map; m.emissiveIntensity = 1; m.needsUpdate = true } })
            }
            s.background.setRGB(v % 2, v % 2, v % 2); r.renderer.render(s, c)
            const b = await new Promise((k) => { r.renderer.render(s, c); r.renderer.domElement.toBlob(k, "image/png") })
            out.push(await new Promise((k) => { const f = new FileReader(); f.onload = () => k(f.result.split(",")[1]); f.readAsDataURL(b) }))
          }
          for (const [i, l] of lights.entries()) l.intensity = was[i]
          r.figure.traverse((o) => { for (const m of [o.material].flat()) if (m?.map) { m.emissive.setRGB(0, 0, 0); m.emissiveMap = null; m.needsUpdate = true } })
          return out })()`)
        const [black, white, paint] = await Promise.all(shots.map((b) => sharp(Buffer.from(b, "base64")).removeAlpha().raw().toBuffer({ resolveWithObject: true })))
        const { width: w, height: h } = black.info, px = Buffer.alloc(w * h * 4)
        const line = Float64Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2)
        let lit = 0, own = 0
        for (let i = 0; i < w * h * 3; i++) if (white.data[i] - black.data[i] < 8) { lit += line[black.data[i]]; own += line[paint.data[i]] }
        const gain = (own / lit) ** (1 / 2.2)
        for (let i = 0; i < w * h; i++) {
          let a = 0
          for (let k = 0; k < 3; k++) a += 255 - (white.data[i * 3 + k] - black.data[i * 3 + k])
          a = Math.max(0, Math.min(255, a / 3))
          for (let k = 0; k < 3; k++) px[i * 4 + k] = a > 8 ? Math.min(255, (black.data[i * 3 + k] * gain * 255) / a) : 0
          px[i * 4 + 3] = a > 6 ? a : 0
        }
        await sharp(px, { raw: { width: w, height: h, channels: 4 } }).png().toFile(`${PICTURES}/${id}-${view}.png`)
        console.log(id, view, "brightness", gain.toFixed(2))
      }
      console.log(id, "taken")
    }
  } finally { ws.close(); await fetch(`http://127.0.0.1:${port}/json/close/${tab.id}`).catch(() => null) }
}

// The person's own outline, the same distance either side of the middle, so they stand on their mark.
async function trim(file) {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true })
  let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (data[(y * info.width + x) * 4 + 3] > 110) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  const mid = info.width / 2, half = Math.ceil(Math.max(mid - x0, x1 - mid)) + 2
  return sharp(file).extract({ left: Math.max(0, Math.floor(mid - half)), top: y0, width: Math.min(info.width, half * 2), height: y1 - y0 + 1 })
}

// Colour runs on past the outline, so no dark ground shows at the edge of a card seen small.
function spread(px, w, h) {
  const seen = new Uint8Array(w * h)
  let edge = []
  for (let i = 0; i < w * h; i++) if (px[i * 4 + 3] > 200) { seen[i] = 1; edge.push(i) }
  while (edge.length) {
    const next = []
    for (const i of edge) {
      const x = i % w
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= w * h || seen[j]) continue
        seen[j] = 1
        for (let k = 0; k < 3; k++) px[j * 4 + k] = px[i * 4 + k]
        next.push(j)
      }
    }
    edge = next
  }
}

const missing = plan.bodies.map((b) => b.id).filter((id) => only.includes(id) || (!only.length && views.some((v) => !existsSync(`${PICTURES}/${id}-${v}.png`))))
if (missing.length) await take(missing)

const from = plan.from && JSON.parse(readFileSync(`public/stage/crowd/${plan.from.library}/atlas.json`, "utf8"))
const kept = (plan.from?.cards ?? []).map((id) => from.variants.find((v) => v.id === id))
const N = plan.bodies.length + kept.length, cols = 4, rows = Math.ceil(N / cols)
const variants = [...plan.bodies.map((b, i) => ({ id: b.id, body: b.height, frac: 1, layer: i })), ...kept.map((v, i) => ({ ...v, layer: plan.bodies.length + i, back: { ...v.back, layer: N + plan.bodies.length + i } }))]
for (const [set, view] of views.entries()) {
  const rgb = [], alpha = []
  for (const [i, b] of plan.bodies.entries()) {
    const cut = await (await trim(`${PICTURES}/${b.id}-${view}.png`)).png().toBuffer()
    const { data, info } = await sharp(cut).resize({ width: LW, height: LH - 2, fit: "inside" }).raw().toBuffer({ resolveWithObject: true })
    // Somebody wide fills the card from side to side and leaves it empty over their head.
    const top = LH - 1 - info.height
    const px = Buffer.alloc(LW * LH * 4)
    for (let y = 0; y < info.height; y++) data.copy(px, ((y + top) * LW) * 4, y * info.width * 4, (y + 1) * info.width * 4)
    const a = Buffer.alloc(LW * LH); for (let k = 0; k < LW * LH; k++) a[k] = px[k * 4 + 3]
    spread(px, LW, LH)
    const at = { left: (i % cols) * LW, top: Math.floor(i / cols) * LH }
    rgb.push({ input: await sharp(px, { raw: { width: LW, height: LH, channels: 4 } }).removeAlpha().png().toBuffer(), ...at })
    alpha.push({ input: await sharp(a, { raw: { width: LW, height: LH, channels: 1 } }).png().toBuffer(), ...at })
    const v = { layer: set * N + i, uMax: +(info.width / LW).toFixed(5), vMax: +((info.height + 2) / LH).toFixed(5), aspect: +(info.width / (info.height + 2)).toFixed(5), frac: 1 }
    if (set) variants[i].back = v
    else Object.assign(variants[i], v)
  }
  for (const [i, v] of kept.entries()) {
    const was = from.variants.indexOf(v), spot = { left: (was % from.cols) * LW, top: Math.floor(was / from.cols) * LH, width: LW, height: LH }, k = plan.bodies.length + i, at = { left: (k % cols) * LW, top: Math.floor(k / cols) * LH }
    for (const [list, kind] of [[rgb, "rgb"], [alpha, "a"]]) list.push({ input: await sharp(`public/stage/crowd/${plan.from.library}/${view}-${kind}.webp`).extract(spot).png().toBuffer(), ...at })
  }
  const sheet = (list) => sharp({ create: { width: cols * LW, height: rows * LH, channels: 3, background: "#000" } }).composite(list)
  await sheet(rgb).webp({ quality: 84 }).toFile(`${OUT}/${view}-rgb.webp`)
  await sheet(alpha).webp({ quality: 80 }).toFile(`${OUT}/${view}-a.webp`)
}
const kinds = {}
for (const b of plan.bodies) for (const k of b.kinds) (kinds[k] ??= {})[b.id] = 1
for (const [k, ids] of Object.entries(plan.from?.kinds ?? {})) for (const id of ids) (kinds[k] ??= {})[id] = 1
writeFileSync(`${OUT}/atlas.json`, `${JSON.stringify({ variants, kinds, layer: [LW, LH], cols, rows }, null, 1)}\n`)
console.log(OUT, N, "people")
