// Ledger's hand-drawn icons: pen strokes that wobble and run past where they began. They take the colour of the words
// around them, and ledger.css (`.up-ink`) gives them their stroke.

type Point = [number, number]
type Drawing = { bold: string; faint?: string }

/** A pen that draws from a seed, so the server and the browser make the same strokes. */
function pen(seed: number) {
  let a = seed
  const random = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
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
  return { through, line, arc, loop }
}

// The drawings, on a 24 grid.
const SUN: Drawing = (() => {
  const p = pen(11)
  const rays = Array.from({ length: 8 }, (_, k) => {
    const t = (k * Math.PI) / 4 + 0.12
    const far = k % 2 ? 9.3 : 10.9
    return p.line(12 + 6.5 * Math.cos(t), 12 + 6.5 * Math.sin(t), 12 + far * Math.cos(t), 12 + far * Math.sin(t), 0.35)
  })
  return { bold: [p.loop(12, 12, 4.1, 4.1, 0.3), ...rays].join("") }
})()

// A crescent with a star in its hollow, and its dark side hatched.
const MOON: Drawing = (() => {
  const p = pen(23)
  return {
    bold: [p.arc(11.5, 12.5, 8.5, 8.5, -73, -347, 0.3), p.arc(19.3, 8, 6.7, 6.7, 82, 218, 0.25), p.line(18.7, 4.7, 18.7, 8, 0.2), p.line(17, 6.4, 20.3, 6.3, 0.2)].join(""),
    faint: [p.line(5.6, 11.6, 8.2, 17.2, 0.25), p.line(7.7, 10.3, 10.6, 18.3, 0.25), p.line(9.9, 9.7, 12.8, 18.5, 0.25)].join(""),
  }
})()

const Ink = ({ drawing, className }: { drawing: Drawing; className?: string }) => (
  <svg className={className ? `up-ink ${className}` : "up-ink"} viewBox="0 0 24 24" aria-hidden>
    <path d={drawing.bold} />
    {drawing.faint && <path className="up-ink-faint" d={drawing.faint} />}
  </svg>
)

export const SunInk = ({ className }: { className?: string }) => <Ink drawing={SUN} className={className} />
export const MoonInk = ({ className }: { className?: string }) => <Ink drawing={MOON} className={className} />
