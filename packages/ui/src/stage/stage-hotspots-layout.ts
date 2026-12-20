export interface LabelPoint {
  key: string
  x: number
  y: number
}

export interface LabelViewport {
  width: number
  height: number
  compact?: boolean
  dockHeight?: number
}

const MIN_X_GAP = 148
const MIN_Y_GAP = 34

/**
 * Clamps projected stage label anchors inside safe HUD margins and nudges colliding pills apart
 * vertically so clustered labels (such as distant gate props in a wide view) stay readable and clickable.
 */
export function layoutStageLabels(points: readonly LabelPoint[], viewport: LabelViewport): Record<string, { x: number; y: number }> {
  const { width, height, compact = false } = viewport
  const padX = compact ? 68 : 96
  const minY = compact ? 62 : 96
  const maxY = Math.max(minY + 24, height - Math.max(compact ? 64 : 112, viewport.dockHeight ?? 0))
  const maxX = Math.max(padX, width - padX)
  const yGap = compact ? 28 : MIN_Y_GAP
  const xGap = compact ? 116 : MIN_X_GAP

  const placed = points
    .map((p) => ({
      key: p.key,
      x: Math.round(Math.min(maxX, Math.max(padX, p.x))),
      y: Math.round(Math.min(maxY, Math.max(minY, p.y))),
    }))
    // Process top-to-bottom, left-to-right so adjustments stay deterministic frame to frame.
    .sort((a, b) => a.y - b.y || a.x - b.x || a.key.localeCompare(b.key))

  for (let i = 0; i < placed.length; i++) {
    const cur = placed[i]
    for (let pass = 0; pass < 6; pass++) {
      let moved = false
      for (let j = 0; j < i; j++) {
        const prev = placed[j]
        if (Math.abs(cur.x - prev.x) < xGap && Math.abs(cur.y - prev.y) < yGap) {
          // Prefer lifting upward first if there is room, otherwise push below the earlier label.
          const above = prev.y - yGap
          const below = prev.y + yGap
          if (cur.y <= prev.y && above >= minY) cur.y = above
          else if (below <= maxY) cur.y = below
          else if (above >= minY) cur.y = above
          moved = true
        }
      }
      if (!moved) break
    }
  }

  const out: Record<string, { x: number; y: number }> = {}
  for (const p of placed) out[p.key] = { x: p.x, y: p.y }
  return out
}
