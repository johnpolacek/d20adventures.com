// The panel a player reads and plays from in the headset, drawn as the game's own decision card: black paper, a warm glow,
// the hero's portrait on its top edge, the words, the scene's views, and the buttons. `layoutVRBoard` places it all, so
// the pointer and the drawing agree. The fonts, textures and icons come from the host (`VRBoardLook`, `icon`), since
// this package knows nothing of the game's interface.

export interface VRBoardButton {
  id: string
  label: string
  variant?: "primary" | "default" | "subtle"
  disabled?: boolean
  /** An icon, as an SVG path on a 24 grid. It goes before the label, or stands for it on a button set to one `side`. */
  icon?: string
  /** An icon after the label. */
  after?: string
  /** A small number before the label, as the views are counted. */
  mark?: string
  /** The one chosen now. */
  active?: boolean
  /** Puts the button at one side of the row as a round icon, with the primary button in the middle. */
  side?: "left" | "right"
  /** The button presses itself: it fills from left to right over this long, from this time on the page's clock. */
  fill?: VRFill
}

export interface VRFill {
  from: number
  ms: number
}

export type VRRollPhase = "waiting" | "rolling" | "landed" | "totalled" | "verdict"

/** A dice roll on the panel, as the page's roll card shows it. The words come from the host. */
export interface VRBoardRoll {
  /** One throw. A new key throws the dice again. */
  key: string
  phase: VRRollPhase
  /** When the phase began, on the page's clock, and how long the dice tumble in seconds. */
  since: number
  seconds: number
  /** What the GM asks for, above it all. */
  prompt?: string
  /** Who rolls what. */
  heading: string
  portrait?: string
  /** What gives it Advantage or Disadvantage, or what it is rolled against. */
  mode?: { name: string; why?: string }
  /** The faces rolled, one or two, or a 0 for each die still to roll. */
  dice: number[]
  /** Which of the dice counts. */
  kept: number
  /** Pressed to throw them. */
  action?: string
  fill?: VRFill
  /** What the die has to show, before the throw. */
  need?: { number: number; words: string }
  natural?: number
  terms: { sign: string; n: number; label?: string }[]
  total?: number
  against: { label: string; dc: number }
  verdict?: { word: string; margin: string; tone: "success" | "failure" | "critical" }
  golden?: boolean
  /** A 1 that fails chars its die. */
  charred?: boolean
  /** What the roll did, once the verdict is in. */
  notes?: string[]
  saves?: { successes: number; failures: number }
}

export interface VRBoardTab {
  id: string
  label: string
  icon: string
  active?: boolean
}

export interface VRBoardState {
  /** The hero at the table. Stays on the parchment even while the floating menu is closed. */
  sheet?: { name: string; role: string; hp?: string; ac?: number; conditions?: string[] }
  /** Whose card it is, at the top. */
  hero?: { name: string; line?: string; portrait?: string }
  /** The round buttons at the top right (Party, Journal, Controls). */
  tabs?: VRBoardTab[]
  /** The switch between two ways to see the scene, over the card's top right corner. */
  toggle?: VRBoardButton[]
  eyebrow?: string
  /** Not drawn over a roll, which has a heading of its own. */
  title: string
  roll?: VRBoardRoll
  /** A quiet line where the buttons go, while there is nothing to press. */
  note?: string
  body?: string
  /** Sets the body from the left, for lists and long reading. */
  flushLeft?: boolean
  badge?: string
  /** The views of the scene, small, between the words and the buttons. */
  views?: VRBoardButton[]
  buttons: VRBoardButton[]
  /** Which part of the reading this is, from 0. */
  progress?: { at: number; of: number }
  /** Button id triggered by controller A/X press. */
  primaryId?: string
  /** Brings the panel back into view if hidden (e.g., when a turn decision or roll arrives). */
  urgent?: boolean
  /** True while just watching/waiting, allowing the board to auto-hide so the 3D scene is unobstructed. */
  idle?: boolean
}

/** The host's faces, as CSS font families, and the addresses of its textures. */
export interface VRBoardLook {
  display: string
  serif: string
  sans: string
  /** The dark paper behind the card. */
  paper?: string
  /** The grain on the blue button. */
  grain?: string
}

export const PLAIN_LOOK: VRBoardLook = { display: "Georgia, serif", serif: "Georgia, serif", sans: "system-ui, sans-serif" }

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface LaidOutButton extends VRBoardButton {
  rect: Rect
  lines: string[]
  shape: "epic" | "round" | "plain" | "view" | "toggle"
}

export interface LaidOutTab extends VRBoardTab {
  rect: Rect
}

export interface LaidOutText {
  lines: string[]
  y: number
  size: number
  lineH: number
}

export interface LaidOutRoll {
  prompt: LaidOutText
  headingY: number
  modeY: number
  dice: Rect[]
  sumY: number
  verdictY: number
  marginY: number
  notes: LaidOutText
}

export interface VRBoardLayout {
  width: number
  height: number
  toggle: LaidOutButton[]
  roll: LaidOutRoll | null
  /** What a press on the dice does, while they are still to throw. */
  throws?: string
  tabs: LaidOutTab[]
  eyebrowY: number | null
  title: LaidOutText
  badgeY: number | null
  body: LaidOutText
  views: LaidOutButton[]
  buttons: LaidOutButton[]
}

/** How wide text is, in the panel's pixels. */
export type Measure = (text: string, face: keyof Pick<VRBoardLook, "display" | "serif" | "sans">, size: number) => number

// The card, with room over it for the portrait and a strip under it for the bar it is moved by.
const CARD: Rect = { x: 3, y: 78, w: 1018, h: 738 }
const CARD_END = CARD.y + CARD.h
export const BOARD_CANVAS = { width: 1024, height: CARD_END + 40 } as const
export const BOARD_SIZE = { width: 0.8, height: 0.8 * (BOARD_CANVAS.height / BOARD_CANVAS.width) } as const
/** What the pointer is on when it is on the bar under the panel. */
export const BOARD_GRAB = "board:grab"

const PAD = 40
const INNER_W = BOARD_CANVAS.width - PAD * 2
const MID = BOARD_CANVAS.width / 2
const FACE_R = 74
const HEAD_Y = CARD.y + 28
const ROUND = 68
// Where the words begin, clear of the portrait and of a menu button's name.
const SAY_TOP = HEAD_Y + ROUND + 28
const SAY_W = 880
const BUTTONS_END = CARD_END - 36
const GAP = 12
const EPIC_H = 76
const VIEW_COLS = 4
const VIEW_H = 54
const VIEW_GAP = 8
/** How many views fit on the panel at once. */
export const VIEW_SLOTS = VIEW_COLS * 2
const TITLE_SIZES = [44, 38, 32]
const BODY_SIZES = [30, 26, 23]
const TOGGLE = { w: 138, h: 54, y: 9 }

const guess: Measure = (text, face, size) => text.length * size * (face === "display" ? 0.62 : 0.52)

/** Wraps text into at most `maxLines` lines that fit `max`, which counts characters unless `width` measures them. */
export function wrapText(text: string, max: number, maxLines: number, width: (line: string) => number = (line) => line.length): string[] {
  const all: string[] = []
  for (const para of text.replace(/\r/g, "").split("\n")) {
    let line = ""
    for (const word of para.trim().split(/\s+/).filter(Boolean)) {
      const longer = line ? `${line} ${word}` : word
      if (line && width(longer) > max) {
        all.push(line)
        line = word
      } else line = longer
    }
    if (line) all.push(line)
  }
  if (all.length <= maxLines) return all
  const out = all.slice(0, maxLines)
  let last = out[maxLines - 1] ?? ""
  while (last && width(`${last}…`) > max) last = last.slice(0, -1).trimEnd()
  if (maxLines > 0) out[maxLines - 1] = `${last}…`
  return out
}

// A roll, from the top down. Everything it will show has its place from the start, so the die never moves as words arrive.
function layoutRoll(roll: VRBoardRoll, top: number, end: number, measure: Measure): LaidOutRoll {
  const prompt = { size: 24, lineH: 33, y: top, lines: roll.prompt ? wrapText(roll.prompt, SAY_W, 2, (line) => measure(line, "serif", 24)) : [] }
  let y = top + prompt.lines.length * prompt.lineH + (prompt.lines.length ? 8 : 0)
  const headingY = y + 20
  y += 42
  const modeY = y + 12
  if (roll.mode) y += 28
  const under = 24 + 60 + 58 + 28 + 32
  const size = Math.max(104, Math.min(196, end - y - under))
  const between = 28
  const wide = roll.dice.length * size + (roll.dice.length - 1) * between
  const dice = roll.dice.map((_, i) => ({ x: MID - wide / 2 + i * (size + between), y, w: size, h: size }))
  y += size + 24
  const sumY = y + 30
  y += 60
  const verdictY = y + 30
  y += 58
  const marginY = y + 14
  y += 28
  const notes = { size: 22, lineH: 28, y, lines: roll.notes?.length ? wrapText(roll.notes.join("  ·  "), INNER_W, Math.max(1, Math.floor((end - y) / 28)), (line) => measure(line, "serif", 22)) : [] }
  return { prompt, headingY, modeY, dice, sumY, verdictY, marginY, notes }
}

/** Whether the panel is still moving, so it is drawn again without anything new to say. */
export function boardMoves(state: VRBoardState, now: number) {
  const { roll } = state
  if (roll && roll.phase !== "waiting" && roll.phase !== "rolling" && now - roll.since < 700) return true
  return Boolean(roll?.fill || state.buttons.some((b) => b.fill))
}

/** Pure layout for the VR board so hit-testing and rendering share exact rects and can be tested without a canvas. */
export function layoutVRBoard(state: VRBoardState, measure: Measure = guess): VRBoardLayout {
  const { width, height } = BOARD_CANVAS

  const tabCount = state.tabs?.length ?? 0
  const tabs = (state.tabs ?? []).map((tab, i) => ({
    ...tab,
    rect: { x: width - PAD - (tabCount - i) * ROUND - (tabCount - 1 - i) * GAP, y: HEAD_Y, w: ROUND, h: ROUND },
  }))

  const toggle = (state.toggle ?? []).map((btn, i, all) => ({
    ...btn,
    shape: "toggle" as const,
    lines: [btn.label],
    rect: { x: width - 8 - (all.length - i) * TOGGLE.w, y: TOGGLE.y, w: TOGGLE.w, h: TOGGLE.h },
  }))

  // The buttons, from the bottom up.
  const buttons: LaidOutButton[] = []
  let buttonsTop = BUTTONS_END
  const aside = state.buttons.filter((b) => b.side)
  if (aside.length || (state.buttons.length === 1 && state.buttons[0].variant !== "subtle")) {
    buttonsTop -= EPIC_H
    for (const btn of state.buttons.filter((b) => !b.side)) {
      const w = Math.min(560, Math.max(230, measure(btn.label, "display", 30) + (btn.after ? 42 : 0) + 100))
      buttons.push({ ...btn, shape: "epic", lines: [btn.label], rect: { x: MID - w / 2, y: buttonsTop, w, h: EPIC_H } })
    }
    for (const side of ["left", "right"] as const) {
      const here = aside.filter((b) => b.side === side)
      here.forEach((btn, i) => {
        const x = side === "left" ? PAD + i * (ROUND + GAP) : width - PAD - (here.length - i) * ROUND - (here.length - 1 - i) * GAP
        buttons.push({ ...btn, shape: "round", lines: [], rect: { x, y: buttonsTop + (EPIC_H - ROUND) / 2, w: ROUND, h: ROUND } })
      })
    }
  } else if (state.buttons.length) {
    const all = state.buttons.slice(0, 9)
    const rows = Math.ceil(all.length / 3)
    const h = [76, 68, 58][rows - 1]
    buttonsTop -= rows * h + (rows - 1) * GAP
    let from = 0
    for (let r = 0; r < rows; r++) {
      const count = Math.ceil((all.length - from) / (rows - r))
      const w = (INNER_W - GAP * (count - 1)) / count
      all.slice(from, from + count).forEach((btn, i) => {
        buttons.push({
          ...btn,
          shape: "plain",
          rect: { x: PAD + i * (w + GAP), y: buttonsTop + r * (h + GAP), w, h },
          lines: wrapText(btn.label, w - 32, 2, (line) => measure(line, "sans", 24)),
        })
      })
      from += count
    }
  }
  let sayEnd = state.buttons.length ? buttonsTop - 24 : BUTTONS_END

  const views: LaidOutButton[] = []
  if (state.views?.length) {
    const rows = Math.ceil(state.views.length / VIEW_COLS)
    const top = sayEnd - 14 - rows * VIEW_H - (rows - 1) * VIEW_GAP
    const w = (INNER_W - VIEW_GAP * (VIEW_COLS - 1)) / VIEW_COLS
    state.views.forEach((view, i) => {
      views.push({
        ...view,
        shape: "view",
        rect: { x: PAD + (i % VIEW_COLS) * (w + VIEW_GAP), y: top + Math.floor(i / VIEW_COLS) * (VIEW_H + VIEW_GAP), w, h: VIEW_H },
        lines: wrapText(view.label, w - 24 - (view.mark || view.icon ? 34 : 0), 2, (line) => measure(line, "sans", 21)),
      })
    })
    sayEnd = top - 28
  }

  // A roll keeps the row under it, for the button that comes with its verdict.
  const roll = state.roll ? layoutRoll(state.roll, SAY_TOP + (state.eyebrow ? 32 : 0), Math.min(sayEnd, BUTTONS_END - EPIC_H - 14), measure) : null
  if (roll)
    return { width, height, toggle, tabs, roll, throws: state.roll?.action, eyebrowY: state.eyebrow ? SAY_TOP - 4 : null, title: { lines: [], y: 0, size: 0, lineH: 0 }, badgeY: null, body: { lines: [], y: 0, size: 0, lineH: 0 }, views, buttons }

  // The words, in the middle of what is left. A long title or a long paragraph is set smaller before it is cut.
  const fits = TITLE_SIZES.find((size) => measure(state.title, "display", size) <= INNER_W - 20)
  const titleSize = fits ?? TITLE_SIZES[TITLE_SIZES.length - 1]
  const title = { size: titleSize, lineH: titleSize * 1.15, lines: wrapText(state.title, INNER_W - 20, 2, (line) => measure(line, "display", titleSize)) }
  const above = (state.eyebrow ? 34 : 0) + title.lines.length * title.lineH + (state.badge ? 56 : 0)
  const room = sayEnd - SAY_TOP - above - 12
  let body: Omit<LaidOutText, "y"> = { lines: [], size: BODY_SIZES[0], lineH: 0 }
  if (state.body)
    for (const size of BODY_SIZES) {
      const lineH = Math.round(size * 1.4)
      const most = Math.max(0, Math.floor(room / lineH))
      const wide = (line: string) => measure(line, "serif", size)
      const max = state.flushLeft ? INNER_W : SAY_W
      body = { size, lineH, lines: wrapText(state.body, max, most, wide) }
      if (wrapText(state.body, max, Infinity, wide).length <= most) break
    }
  const tall = above + (body.lines.length ? 12 + body.lines.length * body.lineH : 0)
  let y = SAY_TOP + Math.max(0, (sayEnd - SAY_TOP - tall) / 2)
  const eyebrowY = state.eyebrow ? y : null
  if (state.eyebrow) y += 34
  const titleY = y
  y += title.lines.length * title.lineH
  const badgeY = state.badge ? y + 8 : null
  if (state.badge) y += 56

  return { width, height, toggle, tabs, roll, eyebrowY, title: { ...title, y: titleY }, badgeY, body: { ...body, y: y + 12 }, views, buttons }
}

/** Converts normalized UV coordinates (Three.js plane UV: u left->right, v bottom->top) to a hovered tab or button id. */
export function hitTestVRBoard(layout: VRBoardLayout, u: number, v: number): string | null {
  if (u < 0 || u > 1 || v < 0 || v > 1) return null
  const px = u * layout.width
  const py = (1 - v) * layout.height
  if (py > CARD_END) return BOARD_GRAB
  const within = (r: Rect) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h
  if (layout.throws && layout.roll?.dice.some(within)) return layout.throws
  const on = [...layout.toggle, ...layout.tabs, ...layout.views, ...layout.buttons].find(({ rect }) => within(rect))
  return on && !("disabled" in on && on.disabled) ? on.id : null
}

const GOLD = "#fcd34d"
const SOFT_GOLD = "#fef3c7"
const EDGE = "rgba(255, 255, 255, 0.25)"
const NAVY = "#172554"
const TONES = { success: "#b7d38a", failure: "#e39a7c", critical: "#ffd88a" }
const MUTED = "#a6a58c"
const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
// Past its mark and back to it, as the page's verdict falls.
const slam = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2

/** Draws the VR board onto a 2D canvas context. `picture` gives an image once it has come, or null until then. */
export function drawVRBoard(
  g: CanvasRenderingContext2D,
  state: VRBoardState,
  layout: VRBoardLayout,
  hoveredId: string | null,
  look: VRBoardLook = PLAIN_LOOK,
  picture: (url: string | undefined) => HTMLImageElement | null = () => null,
  now = 0
) {
  const box = (r: Rect, radius: number) => {
    g.beginPath()
    g.roundRect(r.x, r.y, r.w, r.h, radius)
  }
  const font = (face: keyof VRBoardLook, size: number, weight = 400) => {
    g.font = `${weight} ${size}px ${look[face]}`
  }
  const icon = (d: string, x: number, y: number, size: number, stroke = 2) => {
    g.save()
    g.translate(x, y)
    g.scale(size / 24, size / 24)
    g.lineWidth = stroke
    g.lineCap = g.lineJoin = "round"
    g.stroke(new Path2D(d))
    g.restore()
  }
  // Fills the shape just traced with a texture, repeated at `size`.
  const grain = (url: string | undefined, size: number, blend: GlobalCompositeOperation = "source-over") => {
    const image = picture(url)
    const pattern = image && g.createPattern(image, "repeat")
    if (!image || !pattern) return
    pattern.setTransform(new DOMMatrix().scale(size / image.naturalWidth))
    g.save()
    g.globalCompositeOperation = blend
    g.fillStyle = pattern
    g.fill()
    g.restore()
  }
  const rule = (y: number) => {
    g.fillStyle = "rgba(252, 211, 77, 0.22)"
    g.fillRect(PAD, y, INNER_W, 1.5)
  }
  // A round button's name, under it while it is pointed at.
  const named = (label: string, r: Rect) => {
    font("sans", 20, 500)
    const half = g.measureText(label).width / 2
    g.fillStyle = SOFT_GOLD
    g.textAlign = "center"
    g.fillText(label, Math.min(BOARD_CANVAS.width - PAD - half, Math.max(PAD + half, r.x + r.w / 2)), r.y + r.h + 15)
  }
  const round = (r: Rect, d: string | undefined, lit: boolean, disabled = false) => {
    g.globalAlpha = disabled ? 0.35 : 1
    box({ x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 }, r.w / 2)
    g.fillStyle = NAVY
    g.fill()
    g.lineWidth = 2
    g.strokeStyle = lit ? GOLD : EDGE
    g.stroke()
    g.strokeStyle = lit ? GOLD : "#fff"
    if (d) icon(d, r.x + r.w / 2 - 14, r.y + r.h / 2 - 14, 28)
    g.globalAlpha = 1
  }

  const filled = (fill: VRFill) => clamp01((now - fill.from) / fill.ms)

  const drawRoll = (roll: VRBoardRoll, at: LaidOutRoll) => {
    const { phase } = roll
    const made = phase !== "waiting"
    const landed = made && phase !== "rolling"
    const summed = phase === "totalled" || phase === "verdict"
    const t = Math.max(0, now - roll.since) / 1000
    const tone = roll.verdict ? TONES[roll.verdict.tone] : SOFT_GOLD
    g.textAlign = "center"
    g.fillStyle = "#fff"
    font("serif", at.prompt.size)
    at.prompt.lines.forEach((line, i) => g.fillText(line, MID, at.prompt.y + (i + 0.5) * at.prompt.lineH, INNER_W))

    // Who rolls what, and what helps or hinders it.
    font("serif", 28)
    const face = picture(roll.portrait)
    const more = face ? 50 : 0
    const said = Math.min(INNER_W - more, g.measureText(roll.heading).width)
    g.fillText(roll.heading, MID + more / 2, at.headingY, INNER_W - more)
    if (face) {
      const x = MID - (said + more) / 2 + 19
      g.save()
      g.beginPath()
      g.arc(x, at.headingY, 19, 0, Math.PI * 2)
      g.clip()
      const side = Math.min(face.naturalWidth, face.naturalHeight) * 0.7
      g.drawImage(face, (face.naturalWidth - side) / 2, 0, side, side, x - 19, at.headingY - 19, 38, 38)
      g.restore()
      g.beginPath()
      g.arc(x, at.headingY, 19, 0, Math.PI * 2)
      g.lineWidth = 1.5
      g.strokeStyle = GOLD
      g.stroke()
    }
    if (roll.mode) {
      const why = roll.mode.why ? ` · ${roll.mode.why}` : ""
      const bold = `600 22px ${look.serif}`
      const slant = `italic 400 22px ${look.serif}`
      g.font = bold
      const nameW = g.measureText(roll.mode.name).width
      g.font = slant
      const whyW = Math.min(INNER_W - nameW, g.measureText(why).width)
      g.textAlign = "left"
      g.fillStyle = MUTED
      g.fillText(why, MID - (nameW + whyW) / 2 + nameW, at.modeY, INNER_W - nameW)
      g.font = bold
      g.fillStyle = GOLD
      g.fillText(roll.mode.name, MID - (nameW + whyW) / 2, at.modeY)
    }

    // Under each die, a pool of light that takes the verdict's color, and its shadow. The dice stand out from the panel.
    at.dice.forEach((r, i) => {
      const lit = landed && i === roll.kept
      const x = r.x + r.w / 2
      const y = r.y + r.h / 2
      const pool = (cy: number, rx: number, ry: number, color: string, clear: string) => {
        g.save()
        g.translate(x, cy)
        g.scale(1, ry / rx)
        const glow = g.createRadialGradient(0, 0, 0, 0, 0, rx)
        glow.addColorStop(0, color)
        glow.addColorStop(1, clear)
        g.fillStyle = glow
        g.fillRect(-rx, -rx, rx * 2, rx * 2)
        g.restore()
      }
      pool(r.y + r.h + 2, r.w * 0.78, 38, lit ? `${tone}8c` : `${SOFT_GOLD}40`, `${lit ? tone : SOFT_GOLD}00`)
      pool(r.y + r.h, r.w * 0.42, 14, "#000000dd", "#00000000")
      if (lit && roll.golden && phase === "verdict") {
        g.save()
        g.translate(x, y)
        g.rotate((1 - (1 - clamp01(t / 5)) ** 2) * (Math.PI / 2))
        const rays = g.createRadialGradient(0, 0, r.w * 0.3, 0, 0, r.w * 0.72)
        rays.addColorStop(0, "rgba(255, 216, 138, 0.42)")
        rays.addColorStop(1, "rgba(255, 216, 138, 0)")
        g.fillStyle = rays
        for (let k = 0; k < 12; k++) {
          g.beginPath()
          g.moveTo(0, 0)
          g.arc(0, 0, r.w * 0.72, (k * Math.PI) / 6, (k * Math.PI) / 6 + 0.2)
          g.fill()
        }
        g.restore()
      }
      const ring = (radius: number, color: string, width: number) => {
        g.beginPath()
        g.arc(x, y, radius, 0, Math.PI * 2)
        g.lineWidth = width
        g.strokeStyle = color
        g.stroke()
      }
      if (lit && t < 0.55 && (phase === "landed" || (roll.golden && phase === "verdict"))) {
        const k = t / 0.55
        g.globalAlpha = 1 - k
        ring((r.w / 2) * (0.5 + 1.1 * k), tone, 4)
        g.globalAlpha = 1
      }
      if (!made && roll.action) {
        const hovered = hoveredId === roll.action
        ring(r.w / 2 + 4, hovered ? GOLD : "rgba(252, 211, 77, 0.55)", hovered ? 4 : 2)
        if (roll.fill) {
          g.beginPath()
          g.arc(x, y, r.w / 2 + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * filled(roll.fill))
          g.lineWidth = 7
          g.strokeStyle = GOLD
          g.stroke()
        }
      }
    })
    if (!made && roll.action) {
      const last = at.dice[0]
      g.textAlign = "center"
      font("sans", 21, 500)
      g.letterSpacing = "2.8px"
      g.fillStyle = GOLD
      g.fillText("ROLL", MID, last.y + last.h + 14)
      g.letterSpacing = "0px"
    }

    // What the die has to show. After it: natural + modifier + the dice added = total. Both beside the number to beat.
    type Part = { text: string; font: string; color: string; gap: number }
    const parts: Part[] = []
    const add = (text: string, size: number, color: string, gap: number, weight = 600, family: "serif" | "sans" = "serif") => parts.push({ text, font: `${weight} ${size}px ${look[family]}`, color, gap })
    if (!made && roll.need) {
      add("Roll", 28, "#fff", 0, 400)
      add(String(roll.need.number), 40, GOLD, 11, 700)
      add(roll.need.words, 28, "#fff", 11, 400)
    } else {
      add(landed ? String(roll.natural) : "?", 40, landed ? "#fff" : "rgba(255, 255, 255, 0.3)", 0)
      if (summed || !made)
        for (const term of roll.terms) {
          add(term.sign, 32, MUTED, 14)
          add(String(term.n), 40, term.label ? GOLD : "#fff", 12)
          if (term.label) add(term.label.toUpperCase(), 17, MUTED, 8, 500, "sans")
        }
      if (summed && roll.total !== undefined) {
        const up = phase === "totalled" ? clamp01(t / 0.3) : 1
        add("=", 32, MUTED, 14)
        add(String(Math.round((roll.natural ?? 0) + (roll.total - (roll.natural ?? 0)) * up)), 60, GOLD, 14, 700)
      }
    }
    const widths = parts.map((part) => {
      g.font = part.font
      return part.gap + g.measureText(part.text).width
    })
    font("sans", 19)
    const labelW = g.measureText(roll.against.label).width
    font("serif", 30, 600)
    const dcW = g.measureText(String(roll.against.dc)).width
    const chip = labelW + dcW + 36
    let x = MID - (widths.reduce((a, b) => a + b, 0) + 22 + chip) / 2
    g.textAlign = "left"
    parts.forEach((part, i) => {
      g.font = part.font
      g.fillStyle = part.color
      g.fillText(part.text, x + part.gap, at.sumY)
      x += widths[i]
    })
    x += 22
    box({ x, y: at.sumY - 23, w: chip, h: 44 }, 4)
    g.lineWidth = 1.5
    g.strokeStyle = EDGE
    g.stroke()
    g.fillStyle = MUTED
    font("sans", 19)
    g.fillText(roll.against.label, x + 14, at.sumY)
    g.fillStyle = "#fff"
    font("serif", 30, 600)
    g.fillText(String(roll.against.dc), x + 22 + labelW, at.sumY)

    // The verdict, slammed in between two rules, and by how much it was made or missed.
    if (phase === "verdict" && roll.verdict) {
      const { word, margin } = roll.verdict
      const k = clamp01(t / 0.4)
      const from = roll.golden ? 2.7 : 1.7
      g.save()
      g.translate(MID, at.verdictY)
      const size = from + (1 - from) * slam(k)
      g.scale(size, size)
      g.globalAlpha = k
      g.textAlign = "center"
      font("display", 46, 700)
      g.letterSpacing = "1.5px"
      g.fillStyle = tone
      g.shadowColor = `${tone}8c`
      g.shadowBlur = 26
      const text = word.toUpperCase()
      const half = g.measureText(text).width / 2
      g.fillText(text, 0, 0, INNER_W - 240)
      g.restore()
      const w = 100 * (1 - (1 - clamp01((t - 0.12) / 0.6)) ** 3)
      for (const side of [-1, 1]) {
        const near = MID + side * (half + 30)
        const line = g.createLinearGradient(near, 0, near + side * 100, 0)
        line.addColorStop(0, tone)
        line.addColorStop(1, `${tone}00`)
        g.fillStyle = line
        g.fillRect(side < 0 ? near - w : near, at.verdictY - 1, w, 2)
      }
      g.textAlign = "center"
      g.font = `italic 400 23px ${look.serif}`
      g.fillStyle = "#c9c5b2"
      g.fillText(margin, MID, at.marginY, INNER_W)
      g.fillStyle = "#fff"
      font("serif", at.notes.size)
      at.notes.lines.forEach((line, i) => g.fillText(line, MID, at.notes.y + (i + 0.5) * at.notes.lineH, INNER_W))
    }

    // A dying hero's saves, in the margin's place until there is one.
    if (roll.saves && !(phase === "verdict" && roll.verdict?.margin)) {
      const marks = (from: number, count: number, color: string) => {
        for (let i = 0; i < 3; i++) {
          g.save()
          g.translate(from + i * 26, at.marginY)
          g.rotate(Math.PI / 4)
          g.lineWidth = 2
          g.strokeStyle = g.fillStyle = color
          if (i < count) g.fillRect(-7, -7, 14, 14)
          g.strokeRect(-7, -7, 14, 14)
          g.restore()
        }
      }
      font("sans", 18, 500)
      g.fillStyle = MUTED
      g.textAlign = "right"
      g.fillText("SUCCESSES", MID - 104, at.marginY + 1)
      marks(MID - 84, roll.saves.successes, TONES.success)
      marks(MID + 32, roll.saves.failures, TONES.failure)
      g.fillStyle = MUTED
      g.textAlign = "left"
      g.fillText("FAILURES", MID + 104, at.marginY + 1)
    }
  }

  g.clearRect(0, 0, layout.width, layout.height)
  g.textBaseline = "middle"

  // The bar the panel is moved by.
  const held = hoveredId === BOARD_GRAB
  const barW = held ? 280 : 220
  box({ x: MID - barW / 2, y: CARD_END + 18, w: barW, h: 10 }, 5)
  g.fillStyle = held ? GOLD : "rgba(254, 243, 199, 0.75)"
  g.fill()

  // The card: dark paper, with a warm glow from behind the portrait.
  box(CARD, 14)
  g.fillStyle = "#0b0a09"
  g.fill()
  grain(look.paper, 260)
  g.save()
  g.clip()
  g.translate(MID, CARD.y)
  g.scale(1, 0.55)
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, 600)
  glow.addColorStop(0, "rgba(252, 211, 77, 0.2)")
  glow.addColorStop(0.7, "rgba(252, 211, 77, 0)")
  g.fillStyle = glow
  g.fillRect(-MID, 0, MID * 2, 700)
  g.restore()
  box(CARD, 14)
  g.lineWidth = 2
  g.strokeStyle = "rgba(252, 211, 77, 0.38)"
  g.stroke()

  // Whose card it is.
  if (state.hero) {
    const { name, line, portrait } = state.hero
    const room = MID - FACE_R - 16 - PAD
    g.textAlign = "left"
    g.fillStyle = "#fff"
    font("display", 27)
    g.fillText(name, PAD, HEAD_Y + 18, room)
    if (line) {
      g.fillStyle = "#d9d9de"
      font("sans", 21, 500)
      g.fillText(line, PAD, HEAD_Y + 52, room)
    }
    g.save()
    g.beginPath()
    g.arc(MID, CARD.y, FACE_R - 2, 0, Math.PI * 2)
    g.fillStyle = NAVY
    g.fill()
    const face = picture(portrait)
    if (face) {
      g.clip()
      // The portraits all hold the head in the top middle, so the medallion takes that and leaves the shoulders.
      const side = Math.min(face.naturalWidth, face.naturalHeight) * 0.7
      g.drawImage(face, (face.naturalWidth - side) / 2, 0, side, side, MID - FACE_R, CARD.y - FACE_R, FACE_R * 2, FACE_R * 2)
    } else {
      g.fillStyle = SOFT_GOLD
      g.textAlign = "center"
      font("display", 64)
      g.fillText(name.slice(0, 1), MID, CARD.y + 4)
    }
    g.restore()
    g.beginPath()
    g.arc(MID, CARD.y, FACE_R - 2, 0, Math.PI * 2)
    g.lineWidth = 3
    g.strokeStyle = GOLD
    g.stroke()
  }

  // The two ways to see the scene, as one switch.
  const [one] = layout.toggle
  if (one) {
    const all = { ...one.rect, w: one.rect.w * layout.toggle.length }
    box(all, all.h / 2)
    g.fillStyle = "#0b0a09"
    g.fill()
    g.lineWidth = 2
    g.strokeStyle = "rgba(252, 211, 77, 0.38)"
    g.stroke()
    for (const btn of layout.toggle) {
      const r = btn.rect
      const hovered = btn.id === hoveredId
      if (btn.active || hovered) {
        box({ x: r.x + 5, y: r.y + 5, w: r.w - 10, h: r.h - 10 }, r.h / 2)
        g.fillStyle = btn.active ? NAVY : "rgba(255, 255, 255, 0.08)"
        g.fill()
        g.lineWidth = 1.5
        g.strokeStyle = btn.active ? GOLD : EDGE
        g.stroke()
      }
      g.textAlign = "center"
      g.fillStyle = btn.active ? SOFT_GOLD : hovered ? "#fff" : "#bfc5b9"
      font("sans", 21, 500)
      g.fillText(btn.label, r.x + r.w / 2, r.y + r.h / 2 + 1, r.w - 24)
    }
  }

  for (const tab of layout.tabs) {
    round(tab.rect, tab.icon, Boolean(tab.active) || tab.id === hoveredId)
    if (tab.id === hoveredId) named(tab.label, tab.rect)
  }

  // The words.
  g.textAlign = "center"
  if (state.eyebrow && layout.eyebrowY !== null) {
    font("sans", 20, 500)
    g.letterSpacing = "2.8px"
    g.fillStyle = GOLD
    const text = state.eyebrow.toUpperCase()
    const y = layout.eyebrowY + 12
    const half = Math.min(INNER_W - 100, g.measureText(text).width) / 2
    g.fillText(text, MID + 1.4, y, INNER_W - 100)
    g.letterSpacing = "0px"
    g.fillRect(MID - half - 48, y - 1, 34, 2)
    g.fillRect(MID + half + 14, y - 1, 34, 2)
  }
  if (state.roll && layout.roll) drawRoll(state.roll, layout.roll)
  if (state.note) {
    font("sans", 20, 500)
    g.textAlign = "center"
    g.letterSpacing = "2.8px"
    g.fillStyle = GOLD
    g.fillText(state.note.toUpperCase(), MID, BUTTONS_END - EPIC_H / 2, INNER_W)
    g.letterSpacing = "0px"
  }
  g.textAlign = "center"
  g.fillStyle = SOFT_GOLD
  font("display", layout.title.size)
  layout.title.lines.forEach((line, i) => g.fillText(line, MID, layout.title.y + (i + 0.5) * layout.title.lineH, INNER_W))

  if (state.badge && layout.badgeY !== null) {
    font("sans", 22, 500)
    const w = Math.min(INNER_W, g.measureText(state.badge).width + 44)
    box({ x: MID - w / 2, y: layout.badgeY, w, h: 42 }, 3)
    g.fillStyle = "rgba(252, 211, 77, 0.1)"
    g.fill()
    g.lineWidth = 1.5
    g.strokeStyle = "rgba(252, 211, 77, 0.35)"
    g.stroke()
    g.fillStyle = SOFT_GOLD
    g.fillText(state.badge, MID, layout.badgeY + 22, w - 28)
  }

  g.fillStyle = "#fff"
  font("serif", layout.body.size)
  g.textAlign = state.flushLeft ? "left" : "center"
  layout.body.lines.forEach((line, i) => g.fillText(line, state.flushLeft ? PAD : MID, layout.body.y + (i + 0.5) * layout.body.lineH, INNER_W))

  // The scene's views, between two gold lines.
  const last = layout.views.at(-1)
  if (last) {
    rule(layout.views[0].rect.y - 14)
    rule(last.rect.y + last.rect.h + 14)
  }
  for (const view of layout.views) {
    const { x, y, w, h } = view.rect
    const hovered = view.id === hoveredId
    box(view.rect, 3)
    if (view.active) {
      g.fillStyle = NAVY
      g.fill()
    }
    if (view.active || hovered) {
      g.lineWidth = 1.5
      g.strokeStyle = view.active ? "rgba(112, 103, 183, 0.8)" : EDGE
      g.stroke()
    }
    g.textAlign = "left"
    let left = x + 12
    if (view.icon) {
      g.strokeStyle = view.active ? GOLD : "#a6a58c"
      icon(view.icon, left, y + h / 2 - 12, 24)
    } else if (view.mark) {
      g.fillStyle = view.active ? GOLD : "#a6a58c"
      font("sans", 20)
      g.fillText(view.mark, left, y + h / 2 + 1)
    }
    if (view.icon || view.mark) left += 34
    g.fillStyle = view.active ? "#fbe7c9" : hovered ? "#fff" : "#bfc5b9"
    font("sans", 21, 500)
    view.lines.forEach((line, i) => g.fillText(line, left, y + h / 2 + 1 + (i - (view.lines.length - 1) / 2) * 23, x + w - left - 6))
  }

  for (const btn of layout.buttons) {
    const { x, y, w, h } = btn.rect
    const hovered = btn.id === hoveredId && !btn.disabled
    if (btn.shape === "round") {
      round(btn.rect, btn.icon, hovered, btn.disabled)
      if (hovered) named(btn.label, btn.rect)
      continue
    }
    g.textAlign = "center"
    if (btn.shape === "epic") {
      g.globalAlpha = btn.disabled ? 0.45 : 1
      box({ x: x + 2, y: y + 2, w: w - 4, h: h - 4 }, h / 2)
      g.fillStyle = hovered ? "#3b82f6" : "#2563eb"
      g.fill()
      grain(look.grain, 180, "multiply")
      g.save()
      g.clip()
      const bevel = g.createLinearGradient(0, y, 0, y + h)
      bevel.addColorStop(0, "rgba(255, 255, 255, 0.4)")
      bevel.addColorStop(0.09, "rgba(255, 255, 255, 0)")
      bevel.addColorStop(0.88, "rgba(0, 0, 0, 0)")
      bevel.addColorStop(1, "rgba(0, 0, 0, 0.45)")
      g.fillStyle = bevel
      g.fillRect(x, y, w, h)
      if (btn.fill) {
        g.fillStyle = "rgba(0, 0, 0, 0.3)"
        g.fillRect(x, y, w * filled(btn.fill), h)
      }
      g.restore()
      box({ x: x + 1, y: y + 1, w: w - 2, h: h - 2 }, h / 2)
      g.lineWidth = 2
      g.strokeStyle = "#1e3a8a"
      g.stroke()
      font("display", 30)
      const more = btn.after ? 42 : 0
      const room = w - 60 - more
      const textW = Math.min(room, g.measureText(btn.label).width)
      const mid = x + w / 2 - more / 2
      g.lineJoin = "round"
      g.lineWidth = 6
      g.strokeStyle = "rgba(0, 0, 0, 0.75)"
      g.strokeText(btn.label, mid, y + h / 2 + 1, room)
      if (btn.after) icon(btn.after, mid + textW / 2 + 14, y + h / 2 - 14, 28, 5)
      g.fillStyle = g.strokeStyle = "#eff6ff"
      g.fillText(btn.label, mid, y + h / 2 + 1, room)
      if (btn.after) icon(btn.after, mid + textW / 2 + 14, y + h / 2 - 14, 28)
      g.globalAlpha = 1
      continue
    }
    const lit = hovered || btn.active || btn.variant === "primary"
    g.globalAlpha = btn.disabled ? 0.45 : 1
    box({ x: x + 1, y: y + 1, w: w - 2, h: h - 2 }, 3)
    g.fillStyle = hovered ? "#1e3a8a" : btn.variant === "subtle" ? "rgba(255, 255, 255, 0.05)" : NAVY
    g.fill()
    if (btn.fill) {
      g.fillStyle = "rgba(252, 211, 77, 0.2)"
      g.fillRect(x + 2, y + 2, (w - 4) * filled(btn.fill), h - 4)
    }
    g.lineWidth = 2
    g.strokeStyle = hovered || btn.active ? GOLD : lit ? "rgba(252, 211, 77, 0.6)" : EDGE
    g.stroke()
    g.fillStyle = lit ? SOFT_GOLD : btn.variant === "subtle" ? "#d9d9de" : "#fff"
    font("sans", 24, 500)
    btn.lines.forEach((line, i) => g.fillText(line, x + w / 2, y + h / 2 + 1 + (i - (btn.lines.length - 1) / 2) * 27, w - 24))
    g.globalAlpha = 1
  }

  // How far the reading has come, beside the button that skips it.
  if (state.progress && state.progress.of > 1) {
    const { at, of } = state.progress
    const aside = layout.buttons.filter((b) => b.shape === "round" && b.side === "right")
    const end = aside.length ? Math.min(...aside.map((b) => b.rect.x)) - 18 : BOARD_CANVAS.width - PAD
    const y = BUTTONS_END - EPIC_H / 2
    if (of > 10) {
      g.textAlign = "right"
      g.fillStyle = "#d9d9de"
      font("sans", 22, 500)
      g.fillText(`${at + 1} / ${of}`, end, y + 1)
    } else
      for (let i = 0; i < of; i++) {
        g.beginPath()
        g.arc(end - 6 - (of - 1 - i) * 21, y, 5.5, 0, Math.PI * 2)
        g.fillStyle = i === at ? GOLD : "rgba(255, 255, 255, 0.22)"
        g.fill()
      }
  }
}
