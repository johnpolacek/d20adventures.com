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
  eyebrow?: string
  title: string
  /** How a roll came out, which colors the title. */
  tone?: "success" | "failure" | "critical"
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
  shape: "epic" | "round" | "plain" | "view"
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

export interface VRBoardLayout {
  width: number
  height: number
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

/** Pure layout for the VR board so hit-testing and rendering share exact rects and can be tested without a canvas. */
export function layoutVRBoard(state: VRBoardState, measure: Measure = guess): VRBoardLayout {
  const { width, height } = BOARD_CANVAS

  const tabCount = state.tabs?.length ?? 0
  const tabs = (state.tabs ?? []).map((tab, i) => ({
    ...tab,
    rect: { x: width - PAD - (tabCount - i) * ROUND - (tabCount - 1 - i) * GAP, y: HEAD_Y, w: ROUND, h: ROUND },
  }))

  // The buttons, from the bottom up.
  const buttons: LaidOutButton[] = []
  let buttonsTop = BUTTONS_END
  const aside = state.buttons.filter((b) => b.side)
  if (aside.length || state.buttons.length === 1) {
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

  return { width, height, tabs, eyebrowY, title: { ...title, y: titleY }, badgeY, body: { ...body, y: y + 12 }, views, buttons }
}

/** Converts normalized UV coordinates (Three.js plane UV: u left->right, v bottom->top) to a hovered tab or button id. */
export function hitTestVRBoard(layout: VRBoardLayout, u: number, v: number): string | null {
  if (u < 0 || u > 1 || v < 0 || v > 1) return null
  const px = u * layout.width
  const py = (1 - v) * layout.height
  if (py > CARD_END) return BOARD_GRAB
  const on = [...layout.tabs, ...layout.views, ...layout.buttons].find(({ rect: r }) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h)
  return on && !("disabled" in on && on.disabled) ? on.id : null
}

const GOLD = "#fcd34d"
const SOFT_GOLD = "#fef3c7"
const EDGE = "rgba(255, 255, 255, 0.25)"
const NAVY = "#172554"
const TONES = { success: "#b7d38a", failure: "#e39a7c", critical: "#ffd88a" }

/** Draws the VR board onto a 2D canvas context. `picture` gives an image once it has come, or null until then. */
export function drawVRBoard(
  g: CanvasRenderingContext2D,
  state: VRBoardState,
  layout: VRBoardLayout,
  hoveredId: string | null,
  look: VRBoardLook = PLAIN_LOOK,
  picture: (url: string | undefined) => HTMLImageElement | null = () => null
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
  g.fillStyle = state.tone ? TONES[state.tone] : SOFT_GOLD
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
