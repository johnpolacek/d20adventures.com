// The player on index.html. Each scene is a clip recorded off the real stage. Everything laid over it (glow, linen,
// breath, the picture's colour, the HUD) is drawn from the clip's own time, so it can be scrubbed, slowed and compared.
// A direction is only a preset of ingredients: switch any of them and it becomes your own mix.
;(() => {
  const PUB = "../../public/stage"
  const W = 1280, H = 720
  const $ = (s, el = document) => el.querySelector(s)
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
  const ease = (a, b, t) => { const k = clamp((t - a) / (b - a || 1)); return k * k * (3 - 2 * k) }
  const lerp = (a, b, k) => a + (b - a) * k
  const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }

  // `hands`, `light` and `brink` say how much of each a scene calls for when Match the Moment is on.
  const SCENES = {
    rescue: {
      name: "Wollandora’s Rescue", clip: "rescue", touch: 1.9, res: 5, from: 0, to: 1, dying: 1, two: true,
      hands: 1, light: 1, brink: 1, back: 1, color: [143, 220, 106], tint: "Nature",
      before: "Wollandora kneels in the moss and checks Thalbern’s wounds.", after: "“You look like you’ve seen better nights, ranger.”", speaker: "Wollandora",
      who: "Bound by Wollandora", gain: "0 → 1 Hit Point", state: "Prone",
    },
    stabilize: {
      name: "Stabilize", clip: "stabilize", touch: 1.9, res: 5, from: 0, to: 0, dying: 2, two: true,
      hands: 1, light: 0, brink: 1, back: 0.45, color: [230, 214, 180], tint: "None",
      before: "Wollandora presses her hand to the wound and holds it there.", after: "The bleeding stops. He does not wake.", roll: "Medicine · 14 · Success",
      who: "Stabilized by Wollandora", gain: "Still at 0 Hit Points", state: "Stable",
    },
    cure: {
      name: "Cure Wounds", clip: "cure", touch: 1.2, res: 3.4, from: 4, to: 10,
      hands: 0, light: 1, brink: 0, back: 1, color: [255, 224, 138], tint: "Radiant",
      before: "Thalbern sets his palm over the claw marks and speaks the old words.", after: "The skin closes under his hand.", dice: [3, 2], bonus: 1,
      who: "Cure Wounds", gain: "+6 Hit Points",
    },
    potion: {
      name: "Potion of Healing", clip: "potion", touch: 1.6, res: 3.3, from: 2, to: 8,
      hands: 0, light: 1, brink: 0.55, back: 1, color: [255, 158, 122], tint: "Red draught", draught: true,
      before: "Thalbern thumbs the cork loose and drinks.", after: "Heat runs down his throat and settles in his chest.", dice: [1, 3], bonus: 2,
      who: "Potion of Healing", gain: "+6 Hit Points",
    },
    rest: {
      name: "Short Rest", clip: "rest", touch: 1.2, res: 3.9, from: 5, to: 11,
      hands: 1, light: 0, brink: 0, back: 1, color: [255, 176, 96], tint: "None",
      before: "An hour in the lee of the old roots. Thalbern sees to himself.", after: "His breath comes easier.", dice: [5], bonus: 1,
      who: "Short Rest · 1 Hit Point Die", gain: "+6 Hit Points",
    },
  }
  // How strong a healing is, 0 to 1, from the hit points it restores. Each step up takes more than the last, so 1 is a
  // trace, 6 is modest and 70 (the Heal spell) is everything. The glow, the bar and the hum all take their size from it.
  const strengthOf = (hp) => clamp(Math.log(1 + hp) / Math.log(71))
  const glowOf = (sc, k) => { const p = strengthOf(sc.to - sc.from); return p ? { p, k, rise: 0.3 + 0.9 * p, hold: 0.9 * p * p, fall: 0.5 + 2 * p } : null }
  // A scene at another strength, on a hero with enough hit points to take it.
  const TRY = [1, 5, 15, 35, 70]
  const tuned = (key) => { const sc = SCENES[key]; return state.hp && sc.to > sc.from ? { ...sc, max: 80, from: sc.dying ? 0 : 8, to: (sc.dying ? 0 : 8) + state.hp, dice: undefined, free: true, who: sc.dying ? sc.who : "Healing", gain: (sc.dying ? "0 → " : "+") + state.hp + (state.hp === 1 ? " Hit Point" : " Hit Points") } : { max: 11, ...sc } }
  const PARTS = {
    camera: "Camera Moves In", linen: "Linen and Cloth", light: "Glow by Strength", breath: "The Picture Breathes", receipt: "Who and How Much", match: "Match the Moment",
  }
  const PRESETS = {
    today: { name: "Today", parts: {} },
    hands: { name: "A · Healer’s Hands", parts: { camera: 1, linen: 1, receipt: 1 } },
    glow: { name: "B · The Glow", parts: { light: 1, receipt: 1 } },
    breath: { name: "C · First Breath", parts: { breath: 1 } },
    mend: { name: "D · The Mending", parts: { camera: 1, linen: 1, light: 1, breath: 1, receipt: 1, match: 1 } },
  }

  const state = { hp: 0, scene: "rescue", dir: "mend", parts: { ...PRESETS.mend.parts }, compare: false, rate: 1, sound: true, still: matchMedia("(prefers-reduced-motion: reduce)").matches }

  // How strongly each ingredient plays in a scene, 0 to 1.
  function mix(scene, parts) {
    const m = !!parts.match
    return {
      camera: parts.camera ? 1 : 0,
      linen: parts.linen ? (m ? scene.hands : 1) : 0,
      light: parts.light ? (m ? scene.light : 1) : 0,
      breath: parts.breath ? (m ? scene.brink : Math.max(0.6, scene.brink)) : 0,
      receipt: parts.receipt ? 1 : 0,
      any: Object.values(parts).some(Boolean),
    }
  }

  // ── Sound ── soft, low and short. No chimes: only air, cloth, a heart and a hum below the voice.
  const snd = { c: null, out: null, bed: null, low: null, bufs: {}, els: {} }
  async function wake() {
    if (snd.c) return void snd.c.resume()
    const c = (snd.c = new AudioContext())
    snd.out = c.createGain(); snd.out.gain.value = 0.9; snd.out.connect(c.destination)
    snd.low = c.createBiquadFilter(); snd.low.type = "lowpass"; snd.low.frequency.value = 9000
    snd.bedGain = c.createGain(); snd.bedGain.gain.value = 0; snd.low.connect(snd.bedGain).connect(snd.out)
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    snd.noise = n
    const load = async (key, url) => {
      try { snd.bufs[key] = await c.decodeAudioData(await (await fetch(url)).arrayBuffer()) } catch { snd.els[key] = new Audio(url) } // opened from disk, fetch is refused
    }
    await Promise.all([load("night", `${PUB}/sounds/ambience/night.mp3`), ...[1, 2, 3].map((i) => load("cloth" + i, `${PUB}/sounds/fx/cloth-${i}.mp3`))])
    if (snd.bufs.night) { const s = c.createBufferSource(); s.buffer = snd.bufs.night; s.loop = true; s.connect(snd.low); s.start() }
  }
  const env = (t, peak, a, len) => { const g = snd.c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + len); g.connect(snd.out); return g }
  const S = {
    thump(peak, from = 58, to = 36, len = 0.22) { const t = snd.c.currentTime, o = snd.c.createOscillator(); o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len); o.connect(env(t, peak, 0.012, len)); o.start(t); o.stop(t + len + 0.05) },
    heart(k) { S.thump(0.42 * k); setTimeout(() => snd.c && S.thump(0.26 * k, 50, 34, 0.2), 170) },
    air(peak, from, to, len, a = len * 0.4) { const t = snd.c.currentTime, s = snd.c.createBufferSource(), f = snd.c.createBiquadFilter(); s.buffer = snd.noise; f.type = "bandpass"; f.Q.value = 0.8; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len); s.connect(f).connect(env(t, peak, a, len)); s.start(t, Math.random()); s.stop(t + len + 0.05) },
    hum(peak, len) { const t = snd.c.currentTime; for (const [hz, k] of [[98, 1], [147, 0.5], [98.6, 0.7]]) { const o = snd.c.createOscillator(); o.frequency.value = hz; o.connect(env(t, peak * k, len * 0.75, len + 0.7)); o.start(t); o.stop(t + len + 0.8) } },
    cloth(i, gain) {
      const b = snd.bufs["cloth" + i], el = snd.els["cloth" + i]
      if (b) { const s = snd.c.createBufferSource(), g = snd.c.createGain(); s.buffer = b; g.gain.value = gain; s.connect(g).connect(snd.out); s.start() } else if (el) { el.currentTime = 0; el.volume = clamp(gain); void el.play().catch(() => {}) }
    },
  }

  // Everything a scene does with these ingredients, as cues on five lanes. The lanes under the player draw this list
  // and the sound plays from it, so what is written there is what happens.
  function score(sc, m, today) {
    const { touch: a, res: r } = sc, cues = []
    const add = (lane, label, t0, t1, play) => cues.push({ lane, label, t0, t1, play })
    if (today) {
      if ((sc.dice || sc.free) && !sc.two && sc.clip !== "rest") { add("Light", "Sparkles", a, a + 1.4); add("Sound", "Faint air", a, a + 0.9, () => S.air(0.05, 3200, 4200, 0.9)); add("Camera", "Slow drift", a, a + 2) }
      if (sc.to > sc.from && sc.clip !== "rescue") add("Screen", "Bar fills", r, r + 0.34)
      if (sc.clip === "stabilize") add("Screen", "“Stable”", r, r + 0.3)
      return cues
    }
    add("Body", sc.two ? "Kneels, works" : sc.draught ? "Drinks" : "Hand to wound", Math.max(0.3, a - 1), r)
    add("Body", sc.clip === "rescue" ? "Props himself up" : sc.clip === "stabilize" ? "Lies still, breathes" : "Straightens", r + 0.4, r + 2.4)
    if (m.camera) { add("Camera", "Moves in", a - 0.6, a + 0.8); add("Camera", "Eases back", r + 0.6, r + 2) }
    if (m.linen) {
      ;[0.35, 1.15, 1.95].forEach((d, i) => { const t = a + d * ((r - a) / 3.1); add("Sound", i ? "" : "Cloth × 3", t, t + 0.4, () => S.cloth(i + 1, 0.34 * m.linen)) })
      add("Sound", "Pulled tight", r - 0.1, r + 0.2, () => S.thump(0.2, 90, 52, 0.14))
      add("Screen", "Linen on portrait", a + 0.4, r)
    }
    const glow = m.light && glowOf(sc, m.light)
    if (glow) {
      add("Light", `Glow, ${glow.p < 0.3 ? "a trace" : glow.p < 0.6 ? "modest" : glow.p < 0.85 ? "strong" : "full"}`, r - glow.rise, r + glow.hold + glow.fall)
      add("Sound", "Low hum", r - glow.rise, r + glow.hold + glow.fall * 0.6, () => S.hum(0.02 + 0.085 * glow.p, glow.rise + glow.hold + glow.fall * 0.4))
    }
    if (sc.draught) add("Sound", "Swallow", a + 0.1, a + 0.6, () => { S.thump(0.16, 150, 80, 0.1); setTimeout(() => S.thump(0.13, 135, 70, 0.1), 330) })
    if (m.breath) {
      let t = 0.25, i = 0
      while (t < r + 3) { const k = m.breath * (t < r ? 0.8 : 0.5 * (1 - ease(r, r + 3, t)) + 0.1); add("Sound", i++ ? "" : "Heart, fast then slow", t, t + 0.25, () => S.heart(k)); t += t < r ? 0.62 : 1.05 }
      add("Light", "Cold, tunnelled picture", 0, r)
      add("Light", sc.back < 1 ? "Colour half returns" : "Colour returns", r, r + 1.8)
    }
    add("Sound", "Breath in", r + 0.05, r + 0.9, () => S.air(0.1 + 0.08 * m.breath, 520, 1150, 0.85, 0.6))
    add("Sound", "Breath out", r + 1.05, r + 2.4, () => S.air(0.085 + 0.06 * m.breath, 820, 330, 1.35, 0.3))
    if (sc.to > sc.from) add("Screen", "Bar fills", fillAt(sc), fillAt(sc) + fillFor(sc))
    else add("Screen", "Marks close", r + 0.2, r + 0.9)
    if (m.receipt) add("Screen", "Who and how much", r + 0.5, r + 3)
    return cues
  }
  const fillAt = (sc) => sc.res + 0.1
  const fillFor = (sc) => 0.4 + 1.3 * strengthOf(sc.to - sc.from)

  const HUD = `
    <div class="world"><video muted playsinline preload="auto"></video></div>
    <div class="cold"></div><div class="danger"></div>
    <div class="shade"></div>
    <div class="hud">
      <div class="place"><i>The Midnight Summons</i><b>Path Through the Dark Forest</b></div>
      <div class="order">
        <div class="chip hero"><div class="pic"><img src="${PUB}/fixtures/the-midnight-summons/thalbern-portrait.jpg" alt="Thalbern">
          <svg class="wrap" viewBox="0 0 62 78" aria-hidden="true"><g fill="#e9dcc0" stroke="#8d7a58" stroke-width=".7"><path d="M-4 47 66 25v10L-4 57z"/><path d="M-4 60 66 38v10L-4 70z"/><path d="M-6 30 40 82l-10 2L-10 40z"/></g><circle cx="47" cy="38" r="4" fill="#d9c8a4" stroke="#8d7a58" stroke-width=".8"/></svg>
          <span class="num"></span></div>
          <div class="bar"><i class="ghost"></i><i class="fill"></i></div>
          <div class="marks"><s class="ok"></s><s class="ok"></s><s class="ok"></s><s></s><s></s><s></s></div>
        </div>
        <div class="chip ally"><div class="pic"><img src="${PUB}/fixtures/the-midnight-summons/wollandora-portrait.jpg" alt="Wollandora"></div></div>
      </div>
      <div class="receipt"><b></b><span></span></div>
      <div class="story"><i></i><p></p><div class="roll"></div></div>
    </div>
    <canvas width="${W}" height="${H}" aria-hidden="true"></canvas><div class="tagline"></div>`

  class Player {
    constructor(el) {
      this.el = el; el.innerHTML = HUD
      this.v = $("video", el); this.g = $("canvas", el).getContext("2d"); this.world = $(".world", el)
      this.q = Object.fromEntries([["cold", ".cold"], ["danger", ".danger"], ["num", ".num"], ["fill", ".fill"], ["ghost", ".ghost"], ["marks", ".marks"], ["wrap", ".wrap"], ["rec", ".receipt"], ["story", ".story"], ["hero", ".hero"], ["img", ".hero img"], ["bar", ".bar"]].map(([k, s]) => [k, $(s, el)]))
      this.strips = [...this.q.wrap.querySelectorAll("path,circle")]
    }
    set(key, parts, label) {
      const sc = (this.sc = tuned(key)); this.m = mix(sc, parts); this.today = !this.m.any
      this.cues = score(sc, this.m, this.today)
      $(".tagline", this.el).textContent = label
      $(".ally", this.el).style.display = sc.two ? "" : "none"
      const src = sc.clip + ".mp4"
      if (this.src !== src) { this.src = src; this.v.src = src }
    }
    // A tracked point, moved with the camera's push.
    at(name, t) {
      const tr = TRACKS[this.sc.clip], f = clamp(t * tr.fps, 0, tr.track.length - 1), i = Math.floor(f), a = tr.track[i][name], b = tr.track[Math.min(i + 1, tr.track.length - 1)][name]
      const x = lerp(a[0], b[0], f - i) * W, y = lerp(a[1], b[1], f - i) * H, { z, ox, oy } = this.cam
      return [ox + (x - ox) * z, oy + (y - oy) * z]
    }
    draw(t) {
      const { sc, m, q, g, today } = this, a = sc.touch, r = sc.res, still = state.still
      // Camera: in to the hands, held, then back as it is over.
      const tr = TRACKS[sc.clip].track, c0 = tr[Math.round(r * 12)].chest
      const push = still ? 0 : today ? (sc.dice && sc.clip !== "rest" ? 0.05 * ease(a, a + 2, t) : 0) : m.camera * 0.34 * ease(a - 0.6, a + 1, t) * (1 - 0.75 * ease(r + 0.6, r + 2.2, t)) + (m.breath && !m.camera ? 0.12 * m.breath * (1 - ease(r, r + 2.4, t)) : 0)
      this.cam = { z: 1 + push, ox: c0[0] * W, oy: c0[1] * H * 0.92 }
      this.world.style.transformOrigin = `${c0[0] * 100}% ${c0[1] * 92}%`
      this.world.style.transform = `scale(${this.cam.z})`
      // The picture is the hero's own senses: colour and edges go as they fade, and come back with the breath.
      const gone = m.breath * (1 - sc.back * ease(r, r + 1.8, t)), beat = still ? 0 : this.pulse(t) * gone
      const lift = m.breath * sc.back * ease(r, r + 0.7, t) * (1 - ease(r + 0.7, r + 2.6, t)) * 0.14
      this.v.style.filter = m.breath ? `saturate(${(1 - 0.8 * gone + lift).toFixed(3)}) brightness(${(1 - 0.04 * gone + lift).toFixed(3)}) contrast(${(1 + 0.08 * gone).toFixed(3)})` : ""
      q.cold.style.opacity = (gone * (0.94 + 0.06 * beat)).toFixed(3)
      q.cold.style.transform = `scale(${(1.12 - 0.1 * gone - 0.03 * beat).toFixed(3)})`

      // The HUD: hit points, marks, linen, receipt, story.
      const start = today && sc.clip === "rescue" ? 1 : sc.from // Today the rescue has already given the hit point.
      const f0 = today ? r : fillAt(sc), len = today ? 0.34 : fillFor(sc), k = ease(f0, f0 + len, t), hp = Math.round(lerp(start, sc.to, k))
      const down = sc.dying && !(today && sc.clip === "rescue"), up = down && sc.to === 0
      const steady = down ? ease(r + 0.2, r + 0.9, t) : 0
      q.num.textContent = down && (up ? true : k < 0.5) ? (steady > 0.5 && up ? "Stable" : "Dying") : `${hp}/${sc.max}`
      const pct = (lerp(start, sc.to, k) / sc.max) * 100, color = pct <= 25 ? "#c8452f" : pct <= 50 ? "#d98a3a" : pct <= 75 ? "#d9b44a" : "#7fb069"
      q.fill.style.cssText = `transform:scaleX(${pct / 100});background:${color}`
      q.ghost.style.cssText = `transform:scaleX(${(!today && t > f0 - 0.15 ? sc.to : 0) / sc.max});opacity:${(1 - ease(f0 + len, f0 + len + 0.9, t)) * 0.85}`
      q.marks.style.opacity = down ? 1 - (up ? 0.55 : 1) * steady : 0
      q.marks.style.transform = `scaleX(${1 - (today ? 0 : 0.35) * steady})`
      ;[...q.marks.children].forEach((d, i) => d.classList.toggle("on", i >= 3 && i - 3 < sc.dying))
      q.img.style.filter = `sepia(.2) saturate(${(0.88 * (1 - 0.9 * Math.max(gone, down && !today ? 0.6 * (1 - ease(r, r + 1.6, t) * sc.back) : 0))).toFixed(2)})`
      const power = strengthOf(sc.to - sc.from), glow = today ? 0 : (0.35 + 0.65 * power) * this.swell(t)
      q.hero.style.filter = glow > 0.01 && sc.to > sc.from ? `drop-shadow(0 0 ${(4 + 18 * power) * glow}px rgba(${(m.light ? sc.color : [240, 222, 184]).join()},${0.9 * glow}))` : ""
      this.strips.forEach((p, i) => { const t0 = a + [0.35, 1.15, 1.95, 2.9][i] * ((r - a) / 3.1); p.style.opacity = m.linen ? ease(t0, t0 + 0.35, t) * m.linen : 0; p.style.clipPath = "" })
      const low = pct > 0 && pct <= 25
      q.danger.style.opacity = (down && !up ? 1 - k * (today ? 0 : 0.7) : up ? 1 - steady * (today ? 0 : 0.6) : low ? 1 : 0) * (m.breath ? 0.35 : 0.8)
      const show = m.receipt * ease(r + 0.5, r + 0.85, t)
      q.rec.style.opacity = show; q.rec.style.transform = `translate(${(1 - show) * (still ? 0 : -8)}px,0)`
      q.rec.firstChild.textContent = sc.who; q.rec.lastChild.textContent = sc.gain + (sc.state === "Prone" ? " · Prone" : "")
      const later = t > r + 0.4
      const [head, words, roll] = [q.story.children[0], q.story.children[1], q.story.children[2]]
      head.textContent = later && sc.speaker ? sc.speaker : ""
      const line = later ? sc.after : sc.before
      if (words.textContent !== line) words.textContent = line
      const rolled = sc.dice ? `${sc.dice.join(" + ")} + ${sc.bonus} = <b>${sc.to - sc.from}</b> <em>Thalbern regains ${sc.to - sc.from} hit points</em>` : sc.roll || ""
      if (roll.dataset.r !== rolled) { roll.dataset.r = rolled; roll.innerHTML = rolled }
      roll.style.opacity = (sc.dice && later) || sc.roll ? 1 : 0

      // The effects.
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H)
      if (today) return void (!sc.two && sc.clip !== "rest" && this.motes(t, a, a + 1.4, this.at("chest", t), 14, [255, 224, 138], 0.7, 46))
      if (m.light) this.glow(t, m.light)
      this.vapour(t, m.breath ? 1 : 0.4)
    }
    pulse(t) { const p = t < this.sc.res ? 0.62 : 1.05, u = ((t - 0.25) % p + p) % p; return Math.exp(-u * 9) + 0.6 * Math.exp(-Math.abs(u - 0.17) * 16) }
    dot(x, y, rad, [cr, cg, cb], alpha) { const g = this.g, d = g.createRadialGradient(x, y, 0, x, y, rad); d.addColorStop(0, `rgba(${cr},${cg},${cb},${alpha})`); d.addColorStop(0.35, `rgba(${cr},${cg},${cb},${alpha * 0.36})`); d.addColorStop(1, `rgba(${cr},${cg},${cb},0)`); g.fillStyle = d; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill() }
    motes(t, t0, t1, [x, y], n, color, alpha, spread) {
      if (t < t0 || t > t1 + 1.2) return
      this.g.globalCompositeOperation = "lighter"
      for (let i = 0; i < n; i++) {
        const born = t0 + rnd(i) * (t1 - t0), age = t - born, life = 0.9 + rnd(i + 50) * 0.7
        if (age < 0 || age > life) continue
        const k = age / life, ang = rnd(i + 9) * 6.28
        const px = x + Math.cos(ang) * spread * rnd(i + 20) + Math.sin(age * 3 + i) * 6, py = y + Math.sin(ang) * spread * 0.5 * rnd(i + 30) - (state.still ? 0 : age * 34)
        this.dot(px, py, 5 + rnd(i + 70) * 5, color, alpha * Math.sin(Math.PI * k))
      }
      this.g.globalCompositeOperation = "source-over"
    }
    // The rise, hold and fall of a healing, 0 to 1. Weak ones are over in under a second, strong ones take their time.
    swell(t) { const g = glowOf(this.sc, 1), r = this.sc.res; return g ? ease(r - g.rise, r, t) * (1 - ease(r + g.hold, r + g.hold + g.fall, t)) : 0 }
    // One soft light on the hero, in the healer's colour. The clip itself is brightened, so cloth, moss and faces catch
    // it as they would a lamp, with only a little haze over it. In the game this is a light on the figure.
    glow(t, k) {
      const { sc, g } = this, s = this.swell(t) * k, p = strengthOf(sc.to - sc.from)
      if (s < 0.004 || this.v.readyState < 2) return
      const z = this.cam.z, [x, y] = this.at("chest", t), rad = (110 + 480 * p) * (0.85 + 0.15 * s) * z, [cr, cg, cb] = sc.color
      const b = (this.buf ??= Object.assign(document.createElement("canvas"), { width: W, height: H }).getContext("2d")), { ox, oy } = this.cam
      b.globalCompositeOperation = "source-over"; b.clearRect(0, 0, W, H); b.drawImage(this.v, ox - ox * z, oy - oy * z, W * z, H * z)
      b.globalCompositeOperation = "color"; b.fillStyle = `rgba(${cr},${cg},${cb},.65)`; b.fillRect(0, 0, W, H)
      b.globalCompositeOperation = "destination-in"
      const d = b.createRadialGradient(x, y, 0, x, y, rad)
      for (const [at, v] of [[0, 1], [0.25, 0.78], [0.5, 0.4], [0.75, 0.12], [1, 0]]) d.addColorStop(at, `rgba(0,0,0,${v})`)
      b.fillStyle = d; b.fillRect(0, 0, W, H)
      g.globalCompositeOperation = "lighter"
      for (let left = s * (0.25 + 2.3 * p * p) * (this.m.breath && sc.dying ? 0.55 : 1); left > 0; left--) { g.globalAlpha = Math.min(1, left); g.drawImage(b.canvas, 0, 0) }
      g.globalAlpha = 1
      this.dot(x, y, rad * 0.8, sc.color, s * (0.03 + 0.24 * p * p))
      g.globalCompositeOperation = "source-over"
    }
    // Breath on cold air: short and shallow, then one long one.
    vapour(t, k) {
      const { sc, g } = this, r = sc.res, h = this.at("head", t), z = this.cam.z
      const puffs = []
      for (let s = 0.5; s < r - 0.6; s += 1.15) puffs.push([s, 0.7, 0.4])
      puffs.push([r + 1.05, 2.1, 1.25], [r + 4, 2, 0.7])
      g.globalCompositeOperation = "screen"
      for (const [s, life, size] of puffs) { const age = t - s; if (age < 0 || age > life) continue
        const u = age / life
        for (let i = 0; i < 7; i++) this.dot(h[0] + (8 + (state.still ? 10 : u * 44 * size) + rnd(i + s) * 16) * z, h[1] - (4 + u * 34 * size + rnd(i * 3 + s) * 14) * z, (10 + 30 * u * size) * z, [206, 222, 236], 0.12 * k * size * Math.sin(Math.PI * Math.sqrt(u))) }
      g.globalCompositeOperation = "source-over"
    }
  }

  // ── The page ──
  const main = new Player($("#main")), other = new Player($("#other"))
  let last = 0, ended = false
  const dur = () => TRACKS[SCENES[state.scene].clip].dur
  const nameOf = () => { const d = PRESETS[state.dir]; return d ? d.name : "Your Mix" }
  const same = (x, y) => Object.keys(PARTS).every((k) => !!x[k] === !!y[k])

  function lanes() {
    const el = $("#lanes"), D = dur()
    const rows = ["Camera", "Body", "Light", "Sound", "Screen"].map((lane) => {
      const own = main.cues.filter((c) => c.lane === lane), ends = []
      const bars = own.map((c) => {
        let row = 0
        if (c.label) { const need = Math.max(c.t1, c.t0 + c.label.length * 0.085 * (900 / Math.max(500, el.clientWidth))); while (ends[row] > c.t0) row++; ends[row] = need } else row = 0
        return `<i class="${c.label ? "" : "tick"}" style="left:${(c.t0 / D) * 100}%;width:${(Math.max(0.08, Math.min(D, c.t1) - c.t0) / D) * 100}%;top:${row * 20 + 4}px"><em>${c.label}</em></i>`
      }).join("")
      return `<div class="lane"><b>${lane}</b><div style="height:${Math.max(1, ends.length) * 20 + 6}px">${bars || "<span>Nothing</span>"}</div></div>`
    })
    el.innerHTML = rows.join("") + '<div class="head"></div>'
  }
  function paint() {
    const t = clamp(main.v.currentTime || 0, 0, dur())
    main.draw(t); if (state.compare) other.draw(t)
    $("#scrub").value = t; $("#time").textContent = t.toFixed(1) + " s"
    const box = $("#lanes .lane div"), head = $("#lanes .head")
    if (box && head) head.style.left = box.offsetLeft + (t / dur()) * box.clientWidth + "px"
    if (snd.c) {
      const sc = main.sc, gone = main.m.breath * (1 - sc.back * ease(sc.res, sc.res + 1.8, t)), on = state.sound && !main.v.paused
      snd.low.frequency.setTargetAtTime(9000 * Math.pow(0.035, gone), snd.c.currentTime, 0.08); snd.bedGain.gain.setTargetAtTime(on ? 0.3 : 0, snd.c.currentTime, 0.12)
    }
    return t
  }
  function loop() {
    const t = paint()
    if (!main.v.paused && t > last && t - last < 0.5 && state.sound && snd.c?.state === "running") for (const c of main.cues) if (c.play && c.t0 > last && c.t0 <= t) c.play()
    last = t
    if (state.compare && Math.abs(other.v.currentTime - t) > 0.09) other.v.currentTime = t
    if (state.compare && other.v.paused !== main.v.paused) main.v.paused ? other.v.pause() : void other.v.play().catch(() => {})
    $("#play").textContent = main.v.ended ? "Replay" : main.v.paused ? "Play" : "Pause"
    requestAnimationFrame(loop)
  }
  const play = () => { main.v.playbackRate = other.v.playbackRate = state.rate; void main.v.play().catch(() => {}) }
  const seek = (t) => { last = t; main.v.currentTime = t; if (state.compare) other.v.currentTime = t }

  function sync(restart = true) {
    const hit = Object.keys(PRESETS).find((k) => same(PRESETS[k].parts, state.parts)); state.dir = hit || "mix"
    $("#tries").querySelectorAll("button").forEach((b) => { b.setAttribute("aria-pressed", +b.dataset.hp === state.hp); b.disabled = state.scene === "stabilize" })
    main.set(state.scene, state.parts, nameOf()); other.set(state.scene, {}, "Today")
    $("#stages").classList.toggle("pair", state.compare)
    document.querySelectorAll("[data-dir]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.dir === state.dir))
    document.querySelectorAll("[data-scene]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.scene === state.scene))
    document.querySelectorAll("[data-part]").forEach((b) => (b.checked = !!state.parts[b.dataset.part]))
    $("#mixname").textContent = nameOf(); $("#scrub").max = dur()
    lanes()
    history.replaceState(null, "", "#" + [state.dir === "mix" ? "mix:" + Object.keys(PARTS).filter((k) => state.parts[k]).join("+") : state.dir, state.scene, ...(state.hp ? [state.hp] : [])].join("/"))
    if (restart) { seek(0); play() }
  }
  function fromHash() {
    const [d, s, hp] = location.hash.slice(1).split("/")
    state.hp = TRY.includes(+hp) ? +hp : 0
    if (SCENES[s]) state.scene = s
    if (PRESETS[d]) state.parts = { ...PRESETS[d].parts }
    else if (d?.startsWith("mix:")) state.parts = Object.fromEntries(d.slice(4).split("+").filter((k) => PARTS[k]).map((k) => [k, 1]))
  }

  $("#dirs").innerHTML = Object.entries(PRESETS).map(([k, d]) => `<button data-dir="${k}">${d.name}${k === "mend" ? "<small>Recommended</small>" : ""}</button>`).join("")
  $("#scenes").innerHTML = Object.entries(SCENES).map(([k, s]) => `<button data-scene="${k}">${s.name}</button>`).join("")
  $("#parts").innerHTML = Object.entries(PARTS).map(([k, n]) => `<label><input type="checkbox" data-part="${k}"> ${n}</label>`).join("")
  $("#tries").innerHTML = [0, ...TRY].map((n) => `<button data-hp="${n}">${n ? "+" + n : "As Played"}</button>`).join("")
  document.addEventListener("click", (e) => {
    if (state.sound) void wake()
    const b = e.target.closest("[data-dir],[data-scene],[data-go],[data-hp]")
    if (!b) return
    if (b.dataset.go) { const [d, s, hp] = b.dataset.go.split("/"); state.hp = +hp || 0; state.parts = { ...PRESETS[d].parts }; state.scene = s; $("#player").scrollIntoView({ behavior: state.still ? "auto" : "smooth" }) }
    if (b.dataset.dir) state.parts = { ...PRESETS[b.dataset.dir].parts }
    if (b.dataset.hp) state.hp = +b.dataset.hp
    if (b.dataset.scene) state.scene = b.dataset.scene
    sync()
  })
  document.querySelectorAll("[data-part]").forEach((b) => b.addEventListener("change", () => { state.parts = { ...state.parts, [b.dataset.part]: b.checked ? 1 : 0 }; sync() }))
  $("#play").onclick = () => { if (main.v.ended) seek(0); main.v.paused || main.v.ended ? play() : main.v.pause() }
  $("#scrub").oninput = (e) => { main.v.pause(); seek(+e.target.value) }
  $("#slow").onchange = (e) => { state.rate = e.target.checked ? 0.5 : 1; main.v.playbackRate = other.v.playbackRate = state.rate }
  $("#sound").onchange = (e) => { state.sound = e.target.checked; if (state.sound) void wake() }
  $("#still").checked = state.still; $("#still").onchange = (e) => { state.still = e.target.checked }
  $("#compare").onchange = (e) => { state.compare = e.target.checked; sync() }
  addEventListener("resize", lanes); addEventListener("hashchange", () => { fromHash(); sync() })
  addEventListener("keydown", (e) => { if (e.code === "Space" && !e.target.matches("button,input,a")) { e.preventDefault(); $("#play").click() } })
  fromHash(); sync(); loop()
  window.__healing = { state, main, other, seek, snd }
})()
