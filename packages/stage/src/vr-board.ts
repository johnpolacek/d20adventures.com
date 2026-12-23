export interface VRBoardButton {
  id: string
  label: string
  variant?: "primary" | "default" | "subtle"
  disabled?: boolean
}

export interface VRBoardState {
  eyebrow?: string
  title: string
  body?: string
  badge?: string
  footer?: string
  buttons: VRBoardButton[]
  /** Button id triggered by controller A/X press. */
  primaryId?: string
  /** Brings the panel back into view if the player had hidden it. */
  urgent?: boolean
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

export interface VRBoardLayout {
  width: number
  height: number
  bodyLines: string[]
  buttons: LaidOutButton[]
  bodyY: number
  badgeRect: Rect | null
  footerY: number
}

export const BOARD_CANVAS = { width: 1024, height: 640 } as const
export const BOARD_SIZE = { width: 1.38, height: 1.38 * (BOARD_CANVAS.height / BOARD_CANVAS.width) } as const

const PAD = 38
const BODY_LINE_H = 31
const BTN_GAP = 14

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
  const { width, height } = BOARD_CANVAS
  const innerW = width - PAD * 2
  const footerY = height - 24
  const footerTop = state.footer ? height - 48 : height - 22

  const buttons = state.buttons.slice(0, 6)
  const cols = buttons.length <= 1 ? 1 : 2
  const rows = Math.ceil(buttons.length / cols)
  const btnH = rows >= 3 ? 66 : rows === 2 ? 78 : 74
  const buttonsH = rows > 0 ? rows * btnH + (rows - 1) * BTN_GAP : 0
  const buttonsTop = buttonsH > 0 ? footerTop - buttonsH - 12 : footerTop

  let cursorY = PAD
  if (state.eyebrow) cursorY += 28
  cursorY += 46 // title
  let badgeRect: Rect | null = null
  if (state.badge) {
    badgeRect = { x: PAD, y: cursorY, w: innerW, h: 38 }
    cursorY += 50
  }

  const bodyY = cursorY + 4
  const availableBodyH = Math.max(0, buttonsTop - bodyY - 14)
  const maxBodyLines = Math.max(0, Math.floor(availableBodyH / BODY_LINE_H))
  const bodyLines = state.body && maxBodyLines > 0 ? wrapText(state.body, 66, maxBodyLines) : []

  const laidOut: LaidOutButton[] = []
  if (buttons.length > 0) {
    const colW = cols === 1 ? innerW : (innerW - BTN_GAP) / 2
    const maxBtnChars = cols === 1 ? 56 : 28
    buttons.forEach((btn, idx) => {
      const r = Math.floor(idx / cols)
      const c = idx % cols
      // If an odd button sits alone on the last row of a 2-col layout, let it span cleanly.
      const span = cols === 2 && idx === buttons.length - 1 && c === 0
      const x = PAD + c * (colW + BTN_GAP)
      const y = buttonsTop + r * (btnH + BTN_GAP)
      const w = span ? innerW : colW
      laidOut.push({
        ...btn,
        rect: { x, y, w, h: btnH },
        lines: wrapText(btn.label, span ? 56 : maxBtnChars, 2),
      })
    })
  }

  return { width, height, bodyLines, buttons: laidOut, bodyY, badgeRect, footerY }
}

/** Converts normalized UV coordinates (Three.js plane UV: u left->right, v bottom->top) to a hovered button id. */
export function hitTestVRBoard(layout: VRBoardLayout, u: number, v: number): string | null {
  if (u < 0 || u > 1 || v < 0 || v > 1) return null
  const px = u * layout.width
  const py = (1 - v) * layout.height
  for (const btn of layout.buttons) {
    if (btn.disabled) continue
    const { x, y, w, h } = btn.rect
    if (px >= x && px <= x + w && py >= y && py <= y + h) return btn.id
  }
  return null
}

/** Draws the VR board onto a 2D canvas context. */
export function drawVRBoard(g: CanvasRenderingContext2D, state: VRBoardState, layout: VRBoardLayout, hoveredId: string | null) {
  const { width: w, height: h } = layout
  g.clearRect(0, 0, w, h)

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

  let y = PAD
  if (state.eyebrow) {
    g.fillStyle = "#c9a96e"
    g.font = "600 18px system-ui, -apple-system, sans-serif"
    g.fillText(state.eyebrow.toUpperCase(), PAD, y, w - PAD * 2)
    y += 28
  }

  // Title
  g.fillStyle = "#f2c97a"
  g.font = "600 32px Georgia, serif"
  g.fillText(state.title, PAD, y, w - PAD * 2)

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
    g.font = "600 20px system-ui, -apple-system, sans-serif"
    g.textBaseline = "middle"
    g.fillText(state.badge, b.x + 16, b.y + b.h / 2, b.w - 32)
    g.textBaseline = "top"
  }

  // Body lines
  g.fillStyle = "#e9dcc3"
  g.font = "23px Georgia, serif"
  layout.bodyLines.forEach((line, i) => {
    g.fillText(line, PAD, layout.bodyY + i * BODY_LINE_H, w - PAD * 2)
  })

  // Buttons
  for (const btn of layout.buttons) {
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
    g.roundRect(x, by, bw, bh, 14)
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
    g.font = primary ? "600 22px system-ui, -apple-system, sans-serif" : "500 21px system-ui, -apple-system, sans-serif"
    g.textAlign = "center"
    g.textBaseline = "middle"

    if (btn.lines.length <= 1) {
      g.fillText(btn.lines[0] ?? btn.label, x + bw / 2, by + bh / 2, bw - 28)
    } else {
      const lineGap = 24
      const startY = by + bh / 2 - ((btn.lines.length - 1) * lineGap) / 2
      btn.lines.forEach((line, li) => {
        g.fillText(line, x + bw / 2, startY + li * lineGap, bw - 28)
      })
    }
  }

  // Footer
  if (state.footer) {
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillStyle = "rgba(233, 220, 195, 0.62)"
    g.font = "17px system-ui, -apple-system, sans-serif"
    g.fillText(state.footer, w / 2, layout.footerY, w - PAD * 2)
  }
}
