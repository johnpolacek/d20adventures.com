// The pen behind Ledger's hand-drawn icons (ink.tsx and marks.tsx beside this): strokes that wobble and run past
// where they began. They take the colour of the words around them, and ledger.css (`.up-ink`) gives them their stroke.

export type Point = [number, number]
export type Drawing = { bold: string; faint?: string }

/** Numbers from 0 to 1 that look random, and come out the same each time from the same seed. */
export function seeded(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A pen that draws from a seed, so the server and the browser make the same strokes. */
export function pen(seed: number) {
  const random = seeded(seed)
  const jitter = (n: number) => (random() * 2 - 1) * n
  const f = (n: number) => n.toFixed(2)
  /** A smooth stroke through the points, each nudged by up to `n`. */
  const through = (points: Point[], n = 0.3) => {
    const p = points.map(([x, y]): Point => [x + jitter(n), y + jitter(n)])
    let d = `M${f(p[0][0])} ${f(p[0][1])}`
    for (let i = 0; i < p.length - 1; i++) {
      const p0 = p[Math.max(i - 1, 0)]
      const p1 = p[i]
      const p2 = p[i + 1]
      const p3 = p[Math.min(i + 2, p.length - 1)]
      d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`
    }
    return d
  }
  const line = (x1: number, y1: number, x2: number, y2: number, n = 0.3) =>
    through(
      [
        [x1, y1],
        [(x1 + x2) / 2, (y1 + y2) / 2],
        [x2, y2],
      ],
      n
    )
  /** A straight stroke that runs up to `over` past its end, and a little before its start. */
  const dash = ([x1, y1]: Point, [x2, y2]: Point, n = 0.3, over = 0.6) => {
    const length = Math.hypot(x2 - x1, y2 - y1) || 1
    const ux = (x2 - x1) / length
    const uy = (y2 - y1) / length
    const before = random() * over * 0.4
    const after = random() * over
    return line(x1 - ux * before, y1 - uy * before, x2 + ux * after, y2 + uy * after, n)
  }
  /** Straight strokes from point to point, the pen lifted at each corner. */
  const strokes = (points: Point[], n = 0.3, over = 0.6) =>
    points
      .slice(1)
      .map((p, i) => dash(points[i], p, n, over))
      .join("")
  /** Part of an ellipse, in degrees, clockwise from three o'clock. */
  const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, n = 0.3) => {
    const steps = Math.max(3, Math.ceil(Math.abs(to - from) / 40))
    return through(
      Array.from({ length: steps + 1 }, (_, i): Point => {
        const t = ((from + ((to - from) * i) / steps) * Math.PI) / 180
        return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]
      }),
      n
    )
  }
  /** A whole ellipse whose end runs past its start, as a pen does. */
  const loop = (cx: number, cy: number, rx: number, ry: number, n = 0.3, start = -100) => arc(cx, cy, rx, ry, start, start + 400, n)
  return { through, line, dash, strokes, arc, loop }
}

/** A drawing on a 24 grid: its bold strokes, and its hatching drawn lighter. */
export const Ink = ({ drawing, className }: { drawing: Drawing; className?: string }) => (
  <svg
    className={className ? `up-ink ${className}` : "up-ink"}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    overflow="visible"
    aria-hidden
  >
    <path d={drawing.bold} />
    {drawing.faint && <path className="up-ink-faint" strokeWidth={1} opacity={0.65} d={drawing.faint} />}
  </svg>
)
