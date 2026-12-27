export type BubbleSide = "" | "l" | "r"

// Clearance required before flipping back to a previous placement once placed,
// so slow camera drift or subtle animation near a threshold cannot chatter.
export const BUBBLE_HYSTERESIS_PX = 24

// Gap between the speaker's head anchor and the bottom of an above-head bubble (matches `calc(-100% - 12px)`).
export const ABOVE_GAP_PX = 12

export interface BubbleAboveInput {
  /** Projected head y position in canvas CSS px. */
  y: number
  /** Top HUD safe margin in CSS px (turn order + name). */
  safeTop: number
  /** Bubble scale factor (<= 1). */
  scale: number
  /**
   * Unscaled height of the bubble when rendered in above-head layout (`side === ""`).
   * Kept separate from the side-layout height so wider side padding (fewer wrapped lines)
   * can never trick the check into flipping back above on the next frame.
   */
  aboveOffsetHeight: number
  /** Current side from the previous frame, or `null` when placing fresh. */
  currentSide: BubbleSide | null
}

/**
 * Decides whether a speech bubble should sit above the speaker's head (`true`)
 * or beside their face (`false`), using the above-head height and hysteresis.
 */
export function shouldPlaceBubbleAbove(input: BubbleAboveInput): boolean {
  const aboveH = input.aboveOffsetHeight * input.scale
  const clearance = input.y - ABOVE_GAP_PX - aboveH - input.safeTop
  if (input.currentSide === "l" || input.currentSide === "r") {
    return clearance >= BUBBLE_HYSTERESIS_PX
  }
  return clearance >= 0
}

export interface BubbleSideInput {
  /** Projected head x position in canvas CSS px. */
  x: number
  /** Container width in CSS px. */
  roomWidth: number
  /** Bubble scale factor (<= 1). */
  scale: number
  /** Pixels per metre at the speaker's depth. */
  ppm: number
  /** Unscaled width of the bubble measured in side layout (`"l"` or `"r"`). */
  sideOffsetWidth: number
  /** Current side from the previous frame, or `null` when placing fresh. */
  currentSide: BubbleSide | null
}

/**
 * Decides whether a beside-the-face bubble sits on the right (`"r"`) or left (`"l"`),
 * given the unscaled width measured in side layout and hysteresis from the current side.
 */
export function pickBubbleSide(input: BubbleSideInput): "l" | "r" {
  const gap = Math.max(32, input.ppm * 0.2)
  const sideW = input.sideOffsetWidth * input.scale
  const rightRoom = input.roomWidth - 16 - (input.x + gap + sideW)
  const leftRoom = input.x - gap - sideW - 16

  if (input.currentSide === "l") {
    if (rightRoom >= BUBBLE_HYSTERESIS_PX) return "r"
    if (leftRoom >= 0) return "l"
    return rightRoom >= leftRoom + BUBBLE_HYSTERESIS_PX ? "r" : "l"
  }
  if (input.currentSide === "r") {
    if (rightRoom >= 0) return "r"
    if (leftRoom >= 0) return "l"
    return leftRoom >= rightRoom + BUBBLE_HYSTERESIS_PX ? "l" : "r"
  }
  if (rightRoom >= 0) return "r"
  if (leftRoom >= 0) return "l"
  return rightRoom >= leftRoom ? "r" : "l"
}

/** A bark is on screen this long, and one whose speaker is never seen is let go after waiting this long. */
export const BARK_MS = 3400
export const BARK_WAIT_MS = 7000
// Clear space kept between two barks, and between a bark and the sides of the screen.
export const BARK_GAP_PX = 6
const BARK_EDGE_PX = 16

/** A bark over a speaker's head: where the head is, and the size the bark is drawn. */
export interface BarkBox {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Where each bark's top left corner goes, in the order given: over its speaker's head, held inside the screen and under
 * the turn order. One that would cover a bark already placed goes above it, or below it where there is no room above.
 */
export function placeBarks(boxes: readonly BarkBox[], room: { width: number; safeTop: number }): { left: number; top: number }[] {
  const placed: { left: number; top: number; width: number; height: number }[] = []
  for (const box of boxes) {
    const left = Math.max(BARK_EDGE_PX, Math.min(box.x - box.width / 2, room.width - BARK_EDGE_PX - box.width))
    const covered = (top: number) =>
      placed.find((p) => left < p.left + p.width + BARK_GAP_PX && left + box.width + BARK_GAP_PX > p.left && top < p.top + p.height + BARK_GAP_PX && top + box.height + BARK_GAP_PX > p.top)
    const clear = (from: number, step: (over: { top: number; height: number }) => number) => {
      let top = from
      // Each step passes at least one placed bark, so as many steps as barks finds room.
      for (let i = 0; i < placed.length; i++) {
        const over = covered(top)
        if (!over) break
        top = step(over)
      }
      return top
    }
    const own = Math.max(room.safeTop, box.y - ABOVE_GAP_PX - box.height)
    const above = clear(own, (over) => over.top - BARK_GAP_PX - box.height)
    const top = above >= room.safeTop ? above : clear(own, (over) => over.top + over.height + BARK_GAP_PX)
    placed.push({ left, top, width: box.width, height: box.height })
  }
  return placed.map(({ left, top }) => ({ left, top }))
}
