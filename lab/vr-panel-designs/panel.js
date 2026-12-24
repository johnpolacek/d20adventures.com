// The mock-ups' few moves: the still scales with the page, a view can be chosen, and the panel leaves by itself 4.2
// seconds after the pointer does, as it does in the headset when nothing is
// left to read. Here it returns when the pointer comes back to the scene. It stays up while it waits for a choice.
for (const scene of document.querySelectorAll(".scene")) {
  const fit = () => scene.style.setProperty("--k", scene.clientWidth / 1600)
  new ResizeObserver(fit).observe(scene)
  fit()
  const panel = scene.querySelector(".vr")
  let timer
  const show = () => { clearTimeout(timer); panel.classList.remove("away") }
  panel.addEventListener("pointerenter", show)
  if (scene.id === "read") panel.addEventListener("pointerleave", () => { timer = setTimeout(() => panel.classList.add("away"), 4200) })
  scene.addEventListener("pointerenter", show)
  scene.addEventListener("click", show)
  panel.addEventListener("focusin", show)
  for (const row of panel.querySelectorAll(".views"))
    row.addEventListener("click", (e) => {
      const chosen = e.target.closest("button")
      if (!chosen) return
      for (const b of row.children) { b.classList.toggle("on", b === chosen); b.setAttribute("aria-pressed", b === chosen) }
    })
}
