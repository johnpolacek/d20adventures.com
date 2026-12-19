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
