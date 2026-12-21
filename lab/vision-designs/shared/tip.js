// Shared hover tooltip: any element with data-f="<feature name>" shows its feature.
(function () {
  const tip = document.createElement("div");
  tip.className = "tip";
  document.addEventListener("DOMContentLoaded", () => document.body.appendChild(tip));
  const find = name => window.VISION.all.find(f => f.name === name);
  document.addEventListener("pointerover", e => {
    const el = e.target.closest("[data-f]");
    if (!el) { tip.classList.remove("on"); return; }
    const f = find(el.dataset.f);
    if (!f) return;
    tip.innerHTML = `<b>${f.name}</b><span class="p">${f.pct}%</span> · ${window.VISION.status(f.pct)}<div class="n">${f.note}</div>`;
    tip.classList.add("on");
  });
  document.addEventListener("pointermove", e => {
    const x = Math.min(e.clientX + 16, innerWidth - 300);
    const y = Math.min(e.clientY + 16, innerHeight - 110);
    tip.style.left = x + "px";
    tip.style.top = y + "px";
  });
})();
