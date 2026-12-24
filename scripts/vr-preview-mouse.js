// An ordinary mouse and keyboard as a Quest 3: the pointer aims the right hand, a click is its trigger.
(() => {
  try { localStorage.setItem("d20-tips-seen", JSON.stringify(["all"])) } catch {}
  const d = new IWER.XRDevice(IWER.metaQuest3)
  d.installRuntime({ forceInstall: true }); d.ipd = 0; d.stereoEnabled = false
  window.__xr = d
  let yaw = 0, pitch = 0, mx = 0, my = 0, look = false
  const held = new Set(), on = () => !!d.activeSession
  const quat = (o, y, p) => { const a = Math.sin(y / 2), b = Math.cos(y / 2), c = Math.sin(p / 2), e = Math.cos(p / 2); o.set(b * c, a * e, -a * c, b * e) }
  const put = () => {
    quat(d.quaternion, yaw, pitch)
    const t = Math.tan(d.fovy / 2), x = mx * t * innerWidth / innerHeight, y = my * t
    // The ray through the pointer: in the head's space, then pitched, then turned.
    const y1 = y * Math.cos(pitch) + Math.sin(pitch), z1 = y * Math.sin(pitch) - Math.cos(pitch)
    const X = x * Math.cos(yaw) + z1 * Math.sin(yaw), Z = z1 * Math.cos(yaw) - x * Math.sin(yaw)
    const r = d.controllers.right, l = d.controllers.left, h = d.position
    // The hand is off to the side, so aim it at the spot where the eye's ray meets the panel.
    let far = 6
    const m = window.__stage?.vr?.boardMesh
    if (m) {
      const n = m.position.clone().set(0, 0, 1).applyQuaternion(m.quaternion), down = n.x * X + n.y * y1 + n.z * Z
      const k = (n.x * (m.position.x - h.x) + n.y * (m.position.y - h.y) + n.z * (m.position.z - h.z)) / down
      if (k > 0.2 && k < 6) far = k
    }
    const ox = 0.15 * Math.cos(yaw), oz = -0.15 * Math.sin(yaw), oy = -0.2
    const tx = X * far - ox, ty = y1 * far - oy, tz = Z * far - oz
    r.position.set(h.x + ox, h.y + oy, h.z + oz)
    quat(r.quaternion, Math.atan2(-tx, -tz), Math.atan2(ty, Math.hypot(tx, tz)))
    l.position.set(h.x - 0.3 * Math.cos(yaw), h.y - 0.6, h.z + 0.3 * Math.sin(yaw)); quat(l.quaternion, yaw, -0.6)
  }
  const sticks = () => {
    const a = (n, p) => (held.has(p) ? 1 : 0) - (held.has(n) ? 1 : 0)
    d.controllers.left.updateAxes("thumbstick", a("KeyA", "KeyD"), a("KeyW", "KeyS"))
    d.controllers.right.updateAxes("thumbstick", a("ArrowLeft", "ArrowRight"), a("ArrowUp", "ArrowDown"))
  }
  const stop = e => { e.preventDefault(); e.stopImmediatePropagation() }
  const listen = (n, f) => addEventListener(n, e => { if (on()) { stop(e); f(e) } }, { capture: true, passive: false })
  listen("pointermove", e => {
    if (look) { yaw += e.movementX * 0.004; pitch = Math.max(-1.4, Math.min(1.4, pitch + e.movementY * 0.004)) }
    mx = e.clientX / innerWidth * 2 - 1; my = 1 - e.clientY / innerHeight * 2; put()
  })
  listen("pointerdown", e => { mx = e.clientX / innerWidth * 2 - 1; my = 1 - e.clientY / innerHeight * 2; put(); if (e.button === 2) look = true; else setTimeout(() => d.controllers.right.updateButtonValue("trigger", 1), 60) })
  listen("pointerup", e => { if (e.button === 2) look = false; else setTimeout(() => d.controllers.right.updateButtonValue("trigger", 0), 140) })
  for (const n of ["click", "mousedown", "mouseup", "contextmenu", "dblclick"]) listen(n, () => {})
  const buttons = { KeyG: ["right", "squeeze"], KeyB: ["right", "b-button"], KeyY: ["left", "y-button"] }
  listen("keydown", e => { held.add(e.code); sticks(); const b = buttons[e.code]; if (b) d.controllers[b[0]].updateButtonValue(b[1], 1); if (e.code === "Escape") d.activeSession.end() })
  listen("keyup", e => { held.delete(e.code); sticks(); const b = buttons[e.code]; if (b) d.controllers[b[0]].updateButtonValue(b[1], 0) })
  addEventListener("blur", () => { held.clear(); look = false; sticks(); d.controllers.right.updateButtonValue("trigger", 0) })
  let hint
  setInterval(() => {
    if (!hint && document.body) { hint = document.createElement("div"); hint.style.cssText = "position:fixed;bottom:8px;left:50%;transform:translateX(-50%);z-index:2147483647;pointer-events:none;background:#000b;color:#fff;font:12px system-ui;padding:6px 12px;border-radius:6px;white-space:nowrap"; hint.textContent = "Click: press or drag · Right-drag: look · WASD: walk · Arrows: turn, views · G: grip · B: camera mode · Esc: leave VR"; document.documentElement.append(hint) }
    if (hint) hint.style.display = on() ? "" : "none"
  }, 500)
  d.position.set(0, 1.6, 0); put()
})()
