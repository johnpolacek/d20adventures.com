// What one frame of a set draws, by pass (the river's mirror, the shadow map, the picture) and by material. Use it when
// scripts/stage-verify.ts fails a view on triangles: the cast and whatever the river mirrors are counted more than once.
// Needs the dev server and the Chrome that stage-verify.ts describes.
//
//   one-chrome run --cdp -- node scripts/stage-passes.mjs the-midnight-summons/meeting-at-the-stones river high opus-5.6
//   The tier is high unless named. Leave out the last word for the version the game plays.
const [, , staging, shot, tier = "high", alt] = process.argv
if (!shot) throw new Error("Usage: node scripts/stage-passes.mjs <adventure/staging> <shot> [tier] [alternative]")
const P = process.env.STAGE_CDP_PORT || "9478"
const BASE = process.env.STAGE_BASE || "http://localhost:3000"
const tab = await (await fetch(`http://127.0.0.1:${P}/json/new?about:blank`, { method: "PUT" })).json()
const ws = new WebSocket(tab.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let id = 0; const wait = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (wait.has(m.id)) { wait.get(m.id)(m.result); wait.delete(m.id) } }
const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "eval"); return r.result.value }
await send("Page.enable"); await send("Page.bringToFront")
await send("Emulation.setDeviceMetricsOverride", { width: 1350, height: 900, deviceScaleFactor: 2, mobile: false })
await send("Page.navigate", { url: `${BASE}/dev/stage?staging=${staging}&tier=${tier}&look=play${!alt ? "" : `&alternative=${alt}`}` })
for (let i = 0; i < 240; i++) { await new Promise((r) => setTimeout(r, 500)); if (await ev("!!(window.__stage && window.__stage.readyState !== 0 && document.querySelector('canvas'))").catch(() => false)) break }
await new Promise((r) => setTimeout(r, 20000))
const got = await ev(`(async () => { const st = window.__stage; const R = st.renderer; if (st.goTo) await st.goTo(${JSON.stringify(shot)}, { cut: true }); else if (st.shot) st.shot(${JSON.stringify(shot)}); await new Promise(r => setTimeout(r, 1500)); const by = {}, pass = {}; const old = R.renderBufferDirect; let frames = 0; const f0 = R.info.render.frame
 R.renderBufferDirect = function (cam, scene, geo, mat, obj, group) { const t0 = R.info.render.triangles; old.call(this, cam, scene, geo, mat, obj, group); const n = R.info.render.triangles - t0; const rt = R.getRenderTarget(); const kind = mat.isMeshDepthMaterial || /depth/i.test(mat.type) ? 'shadow' : mat.isMeshNormalMaterial ? 'normal' : (rt ? rt.width + 'x' + rt.height : 'screen'); const own = obj.material?.name || obj.name || obj.type; const k = kind + ' ' + (obj.isSkinnedMesh ? 'FIGURE' : own); by[k] = (by[k] || 0) + n; pass[kind] = (pass[kind] || 0) + n }
 await new Promise(r => requestAnimationFrame(r)); for (const k in by) delete by[k]; for (const k in pass) delete pass[k]; await new Promise(r => requestAnimationFrame(r)); const o1 = { pass: { ...pass }, by: { ...by } }; R.renderBufferDirect = old; return o1 })()`)
console.log(got.pass)
console.log(Object.entries(got.by).sort((a, b) => b[1] - a[1]).slice(0, 45).map(([k, v]) => `${k} ${Math.round(v / 1000)}k`).join("\n"))
await fetch(`http://127.0.0.1:${P}/json/close/${tab.id}`)
process.exit(0)
