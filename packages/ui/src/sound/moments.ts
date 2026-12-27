"use client"

import { audio, play, thump, whoosh } from "./engine"

// Subtle cues for the stage's moments of drama: soft, low, short, and unpitched — never a chime or ding
// (plans/sound.md). Everything runs through the shared Web Audio engine on the `ui` bus, so turning sound off or
// turning down Effects quiets them together, and a locked or absent context never blocks play.

/** Warm low weight and breath of air under a Critical Hit or golden natural 20 verdict. */
export function criticalMoment() {
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.015
  thump(c, "ui", t, { peak: 0.18, from: 98, to: 42, length: 0.24, attack: 0.008, priority: 2 })
  whoosh(c, "ui", t + 0.02, { peak: 0.085, from: 260, to: 720, length: 0.4, attack: 0.09, q: 1.4, priority: 1 })
}

/** Low band sweep and grounded drum tap as "Roll for Initiative" opens. */
export function initiativeOpen() {
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.01
  thump(c, "ui", t, { peak: 0.19, from: 108, to: 46, length: 0.2, attack: 0.006, priority: 2 })
  whoosh(c, "ui", t, { peak: 0.075, from: 180, to: 440, length: 0.36, attack: 0.1, q: 1.2, priority: 1 })
}

/** Quiet card-set-down tap as each combatant lands on the initiative band. */
export function initiativeCard(index = 0) {
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.005
  const startHz = 158 + (index % 5) * 12
  thump(c, "ui", t, { peak: 0.085, from: startHz, to: 74, length: 0.055, attack: 0.003, priority: 0 })
  whoosh(c, "ui", t, { peak: 0.04, from: 420, to: 240, length: 0.06, attack: 0.01, q: 1.6, priority: -1 })
}

/** Quiet upward air sweep as the dealt initiative cards gather into the turn order. */
export function initiativeLock() {
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.01
  whoosh(c, "ui", t, { peak: 0.07, from: 240, to: 660, length: 0.3, attack: 0.08, q: 1.3, priority: 1 })
}

/** Soft rising air breath as the brass level-gained crest draws in. */
export function levelGainedOpen() {
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.01
  whoosh(c, "ui", t, { peak: 0.07, from: 160, to: 520, length: 0.62, attack: 0.22, q: 1.3, priority: 1 })
}

/** Warm grounded double-thump and soft air bloom when the new level number lands. */
export function levelGainedLand() {
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.01
  thump(c, "ui", t, { peak: 0.22, from: 122, to: 54, length: 0.24, attack: 0.006, priority: 2 })
  thump(c, "ui", t + 0.11, { peak: 0.14, from: 176, to: 88, length: 0.2, attack: 0.008, priority: 1 })
  whoosh(c, "ui", t + 0.02, { peak: 0.08, from: 300, to: 840, length: 0.48, attack: 0.1, q: 1.4, priority: 1 })
}

/** Ultra-subtle parchment air breath and low pulse as a non-combat encounter title opens. */
export function encounterTitleOpen() {
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.01
  thump(c, "ui", t, { peak: 0.11, from: 88, to: 44, length: 0.18, attack: 0.01, priority: 1 })
  whoosh(c, "ui", t, { peak: 0.055, from: 150, to: 360, length: 0.42, attack: 0.14, q: 1.1, priority: 0 })
}

/** A rest's hours going by: the fire heard close for a moment, and where the night ends in morning, its first birds. */
export function restPasses(kind: "short" | "long", morning = false) {
  if (!audio()) return
  const long = kind === "long"
  void play(["/stage/sounds/ambience/hearth.mp3"], "ambience", { gain: 0.2, vary: 0, swell: { seconds: long ? 5.5 : 3.6, rise: 0.9, fall: long ? 2.8 : 1.8 } })
  if (morning) void play(["/stage/sounds/ambience/dawn.mp3"], "ambience", { gain: 0.15, vary: 0, delay: 3, swell: { seconds: 6.5, rise: 2.4, fall: 3 } })
}
