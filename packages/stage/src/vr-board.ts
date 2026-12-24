export interface VRBoardButton {
  id: string
  label: string
  variant?: "primary" | "default" | "subtle"
  disabled?: boolean
}

export interface VRBoardTab {
  id: string
  label: string
  active?: boolean
}

export interface VRBoardState {
  /** The hero at the table. Stays on the parchment even while the floating menu is closed. */
  sheet?: { name: string; role: string; hp?: string; ac?: number; conditions?: string[] }
  /** Compact always-visible status bar (e.g. "Thalbern · 24/24 HP · AC 15 · Round 2"). */
  status?: string
  /** Optional top navigation tabs (Play, Party, Journal, Controls). */
  tabs?: VRBoardTab[]
  eyebrow?: string
  title: string
  body?: string
  badge?: string
  footer?: string
  /** The views of the scene, small, between the words and the buttons. */
  views?: VRBoardButton[]
  buttons: VRBoardButton[]
  /** Sets the buttons side by side in one row, for a few with short names. */
  oneRow?: boolean
  /** Button id triggered by controller A/X press. */
  primaryId?: string
  /** Brings the panel back into view if hidden (e.g., when a turn decision or roll arrives). */
  urgent?: boolean
  /** True while just watching/waiting, allowing the board to auto-hide so the 3D scene is unobstructed. */
  idle?: boolean
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface LaidOutButton extends VRBoardButton {
  rect: Rect
  lines: string[]
}

export interface LaidOutTab extends VRBoardTab {
  rect: Rect
}

export interface VRBoardLayout {
  width: number
  height: number
  statusY: number | null
  tabs: LaidOutTab[]
  eyebrowY: number | null
  titleY: number
  badgeRect: Rect | null
  bodyY: number
  bodyLines: string[]
  views: LaidOutButton[]
  buttons: LaidOutButton[]
  footerY: number
}

// The panel, and the strip under it that holds the bar it is moved by.
const PANEL_H = 680
export const BOARD_CANVAS = { width: 1024, height: PANEL_H + 40 } as const
export const BOARD_SIZE = { width: 0.8, height: 0.8 * (BOARD_CANVAS.height / BOARD_CANVAS.width) } as const
/** What the pointer is on when it is on the bar under the panel. */
export const BOARD_GRAB = "board:grab"

const PAD = 34
const BODY_LINE_H = 30
const BTN_GAP = 12
const TAB_H = 44
const TAB_GAP = 10
const VIEW_COLS = 4
const VIEW_H = 40
const VIEW_GAP = 8
/** How many views fit on the panel at once. */
export const VIEW_SLOTS = VIEW_COLS * 2

/** Wraps text into lines that fit `maxChars`, respecting explicit newlines. */
export function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const out: string[] = []
  const paragraphs = text.replace(/\r/g, "").split("\n")
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean)
    if (!words.length) continue
    let line = ""
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word
      if (candidate.length <= maxChars || !line) {
        line = candidate
      } else {
        out.push(line)
        line = word
        if (out.length >= maxLines) break
      }
    }
    if (out.length >= maxLines) break
    if (line) out.push(line)
    if (out.length >= maxLines) break
  }
  if (out.length > maxLines) out.length = maxLines
  const joined = paragraphs.join(" ").replace(/\s+/g, " ").trim()
  const rendered = out.join(" ").replace(/\s+/g, " ").trim()
  if (out.length === maxLines && rendered.length < joined.length) {
    const last = out[maxLines - 1] ?? ""
    out[maxLines - 1] = last.length > maxChars - 1 ? `${last.slice(0, maxChars - 1).trimEnd()}…` : `${last}…`
  }
  return out
}

/** Pure layout for the VR board so hit-testing and rendering share exact rects and can be tested without a canvas. */
export function layoutVRBoard(state: VRBoardState): VRBoardLayout {
  const { width } = BOARD_CANVAS
  const height = PANEL_H
  const innerW = width - PAD * 2
  const footerY = height - 22
  const footerTop = state.footer ? height - 44 : height - 20

  const buttons = state.buttons.slice(0, 8)
  const cols = buttons.length <= 1 ? 1 : state.oneRow ? buttons.length : 2
  const rows = Math.ceil(buttons.length / cols)
  const btnH = rows === 4 ? 54 : rows === 3 ? 62 : rows === 2 ? 72 : state.oneRow ? 62 : 70
  const buttonsH = rows > 0 ? rows * btnH + (rows - 1) * BTN_GAP : 0
  const buttonsTop = buttonsH > 0 ? footerTop - buttonsH - 12 : footerTop

  const viewRows = Math.ceil((state.views?.length ?? 0) / VIEW_COLS)
  const viewsTop = viewRows > 0 ? buttonsTop - viewRows * (VIEW_H + VIEW_GAP) - 8 : buttonsTop
  const viewW = (innerW - VIEW_GAP * (VIEW_COLS - 1)) / VIEW_COLS
  const views = (state.views ?? []).map((view, i) => ({
    ...view,
    rect: { x: PAD + (i % VIEW_COLS) * (viewW + VIEW_GAP), y: viewsTop + Math.floor(i / VIEW_COLS) * (VIEW_H + VIEW_GAP), w: viewW, h: VIEW_H },
    lines: [view.label],
  }))

  let cursorY = 22
  let statusY: number | null = null
  if (state.status) {
    statusY = cursorY
    cursorY += 30
  }

  const tabs: LaidOutTab[] = []
  if (state.tabs?.length) {
    const tabW = (innerW - TAB_GAP * (state.tabs.length - 1)) / state.tabs.length
    state.tabs.forEach((tab, i) => {
      tabs.push({
        ...tab,
        rect: { x: PAD + i * (tabW + TAB_GAP), y: cursorY, w: tabW, h: TAB_H },
      })
    })
    cursorY += TAB_H + 16
  } else {
    cursorY += 8
  }

  let eyebrowY: number | null = null
  if (state.eyebrow) {
    eyebrowY = cursorY
    cursorY += 26
  }

  const titleY = cursorY
  cursorY += 42

  let badgeRect: Rect | null = null
  if (state.badge) {
    badgeRect = { x: PAD, y: cursorY, w: innerW, h: 36 }
    cursorY += 46
  }

  const bodyY = cursorY + 4
  const availableBodyH = Math.max(0, viewsTop - bodyY - 12)
  const maxBodyLines = Math.max(0, Math.floor(availableBodyH / BODY_LINE_H))
  const bodyLines = state.body && maxBodyLines > 0 ? wrapText(state.body, 68, maxBodyLines) : []

  const laidOut: LaidOutButton[] = []
  if (buttons.length > 0) {
    const colW = (innerW - BTN_GAP * (cols - 1)) / cols
    const maxBtnChars = Math.floor(58 / cols)
    buttons.forEach((btn, idx) => {
      const r = Math.floor(idx / cols)
      const c = idx % cols
      const span = cols === 2 && idx === buttons.length - 1 && c === 0
      const x = PAD + c * (colW + BTN_GAP)
      const y = buttonsTop + r * (btnH + BTN_GAP)
      const w = span ? innerW : colW
      laidOut.push({
        ...btn,
        rect: { x, y, w, h: btnH },
        lines: wrapText(btn.label, span ? 58 : maxBtnChars, 2),
      })
    })
  }

  return { width, height: BOARD_CANVAS.height, statusY, tabs, eyebrowY, titleY, badgeRect, bodyY, bodyLines, views, buttons: laidOut, footerY }
}

/** Converts normalized UV coordinates (Three.js plane UV: u left->right, v bottom->top) to a hovered tab or button id. */
export function hitTestVRBoard(layout: VRBoardLayout, u: number, v: number): string | null {
  if (u < 0 || u > 1 || v < 0 || v > 1) return null
  const px = u * layout.width
  const py = (1 - v) * layout.height
  if (py > PANEL_H) return BOARD_GRAB
  for (const tab of layout.tabs) {
    const { x, y, w, h } = tab.rect
    if (px >= x && px <= x + w && py >= y && py <= y + h) return tab.id
  }
  for (const btn of [...layout.views, ...layout.buttons]) {
    if (btn.disabled) continue
    const { x, y, w, h } = btn.rect
    if (px >= x && px <= x + w && py >= y && py <= y + h) return btn.id
  }
  return null
}

/** Draws the VR board onto a 2D canvas context. */
export function drawVRBoard(g: CanvasRenderingContext2D, state: VRBoardState, layout: VRBoardLayout, hoveredId: string | null) {
  const { width: w } = layout
  const h = PANEL_H
  g.clearRect(0, 0, w, layout.height)

  // The bar the panel is moved by.
  const held = hoveredId === BOARD_GRAB
  g.fillStyle = held ? "#f2c97a" : "rgba(242, 201, 122, 0.6)"
  g.beginPath()
  g.roundRect(w / 2 - (held ? 190 : 160), h + 14, held ? 380 : 320, 14, 7)
  g.fill()

  // Backdrop panel
  g.fillStyle = "rgba(14, 10, 6, 0.92)"
  g.beginPath()
  g.roundRect(4, 4, w - 8, h - 8, 24)
  g.fill()
  g.strokeStyle = "rgba(242, 201, 122, 0.48)"
  g.lineWidth = 3
  g.stroke()

  g.textAlign = "left"
  g.textBaseline = "top"

  // Top status strip
  if (state.status && layout.statusY !== null) {
    g.fillStyle = "rgba(233, 220, 195, 0.78)"
    g.font = "600 17px system-ui, -apple-system, sans-serif"
    g.fillText(state.status, PAD, layout.statusY, w - PAD * 2)
  }

  // Tab bar
  for (const tab of layout.tabs) {
    const { x, y, w: tw, h: th } = tab.rect
    const hovered = tab.id === hoveredId
    g.fillStyle = tab.active
      ? "rgba(242, 201, 122, 0.28)"
      : hovered
        ? "rgba(242, 201, 122, 0.16)"
        : "rgba(255, 255, 255, 0.06)"
    g.beginPath()
    g.roundRect(x, y, tw, th, 10)
    g.fill()
    g.strokeStyle = tab.active
      ? "#f2c97a"
      : hovered
        ? "rgba(242, 201, 122, 0.7)"
        : "rgba(233, 220, 195, 0.22)"
    g.lineWidth = tab.active || hovered ? 2.5 : 1.5
    g.stroke()

    g.fillStyle = tab.active || hovered ? "#fff4dc" : "#d8cab0"
    g.font = tab.active ? "700 19px system-ui, -apple-system, sans-serif" : "500 18px system-ui, -apple-system, sans-serif"
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillText(tab.label, x + tw / 2, y + th / 2, tw - 16)
  }

  g.textAlign = "left"
  g.textBaseline = "top"

  if (state.eyebrow && layout.eyebrowY !== null) {
    g.fillStyle = "#c9a96e"
    g.font = "600 17px system-ui, -apple-system, sans-serif"
    g.fillText(state.eyebrow.toUpperCase(), PAD, layout.eyebrowY, w - PAD * 2)
  }

  // Title
  g.fillStyle = "#f2c97a"
  g.font = "600 30px Georgia, serif"
  g.fillText(state.title, PAD, layout.titleY, w - PAD * 2)

  // Badge bar
  if (state.badge && layout.badgeRect) {
    const b = layout.badgeRect
    g.fillStyle = "rgba(242, 201, 122, 0.14)"
    g.beginPath()
    g.roundRect(b.x, b.y, b.w, b.h, 10)
    g.fill()
    g.strokeStyle = "rgba(242, 201, 122, 0.35)"
    g.lineWidth = 1.5
    g.stroke()
    g.fillStyle = "#f7dfa8"
    g.font = "600 19px system-ui, -apple-system, sans-serif"
    g.textBaseline = "middle"
    g.fillText(state.badge, b.x + 16, b.y + b.h / 2, b.w - 32)
    g.textBaseline = "top"
  }

  // Body lines
  g.fillStyle = "#e9dcc3"
  g.font = "22px Georgia, serif"
  layout.bodyLines.forEach((line, i) => {
    g.fillText(line, PAD, layout.bodyY + i * BODY_LINE_H, w - PAD * 2)
  })

  // Views, then buttons
  for (const btn of [...layout.views, ...layout.buttons]) {
    const small = btn.rect.h === VIEW_H
    const { x, y: by, w: bw, h: bh } = btn.rect
    const hovered = !btn.disabled && btn.id === hoveredId
    const primary = btn.variant === "primary"
    const subtle = btn.variant === "subtle"

    g.fillStyle = btn.disabled
      ? "rgba(255, 255, 255, 0.04)"
      : hovered
        ? primary
          ? "rgba(242, 201, 122, 0.38)"
          : "rgba(242, 201, 122, 0.22)"
        : primary
          ? "rgba(242, 201, 122, 0.22)"
          : subtle
            ? "rgba(255, 255, 255, 0.05)"
            : "rgba(255, 255, 255, 0.10)"

    g.beginPath()
    g.roundRect(x, by, bw, bh, small ? 8 : 14)
    g.fill()

    g.strokeStyle = btn.disabled
      ? "rgba(233, 220, 195, 0.15)"
      : hovered
        ? "#f2c97a"
        : primary
          ? "rgba(242, 201, 122, 0.75)"
          : "rgba(233, 220, 195, 0.30)"
    g.lineWidth = hovered ? 3 : 2
    g.stroke()

    g.fillStyle = btn.disabled ? "rgba(233, 220, 195, 0.42)" : primary || hovered ? "#fff4dc" : "#e9dcc3"
    g.font = small ? "500 17px system-ui, -apple-system, sans-serif" : primary ? "600 21px system-ui, -apple-system, sans-serif" : "500 20px system-ui, -apple-system, sans-serif"
    g.textAlign = "center"
    g.textBaseline = "middle"

    if (btn.lines.length <= 1) {
      g.fillText(btn.lines[0] ?? btn.label, x + bw / 2, by + bh / 2, bw - 26)
    } else {
      const lineGap = 23
      const startY = by + bh / 2 - ((btn.lines.length - 1) * lineGap) / 2
      btn.lines.forEach((line, li) => {
        g.fillText(line, x + bw / 2, startY + li * lineGap, bw - 26)
      })
    }
  }

  // Footer
  if (state.footer) {
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillStyle = "rgba(233, 220, 195, 0.62)"
    g.font = "16px system-ui, -apple-system, sans-serif"
    g.fillText(state.footer, w / 2, layout.footerY, w - PAD * 2)
  }
}
