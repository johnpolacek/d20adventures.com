import { type Drawing, Ink, type Point, pen } from "./pen"

// Ledger's marks for plaques, charts, tiles and lists: hand-drawn on a 24 grid with the pen in pen.tsx, in currentColor.
// The bold strokes carry each shape, and the faint ones shade or dress it.
type Pen = ReturnType<typeof pen>

// A twenty-sided die seen face on, its lowest face hatched.
const DIE: Drawing = (() => {
  const p = pen(31)
  const top: Point = [12, 2.3]
  const ne: Point = [20.3, 7.1]
  const se: Point = [20.3, 16.9]
  const foot: Point = [12, 21.7]
  const sw: Point = [3.7, 16.9]
  const nw: Point = [3.7, 7.1]
  const peak: Point = [12, 7.4]
  const left: Point = [6.8, 15.5]
  const right: Point = [17.2, 15.5]
  const inner = (from: Point, to: Point) => p.dash(from, to, 0.2, 0.25)
  return {
    bold: [
      p.strokes([top, ne, se, foot, sw, nw, top]),
      p.strokes([peak, left, right, peak], 0.2, 0.35),
      inner(top, peak),
      inner(nw, left),
      inner(ne, right),
      inner(left, sw),
      inner(right, se),
      inner(left, foot),
      inner(right, foot),
    ].join(""),
    faint: [p.line(11, 16.4, 10.1, 18.1, 0.15), p.line(13, 16.4, 11.8, 18.9, 0.15), p.line(15, 16.4, 13.4, 19.3, 0.15)].join(""),
  }
})()

// A stack of coins, each sitting a little off the one below, with ticks down their edges.
const COIN: Drawing = (() => {
  const p = pen(47)
  const rims = [9.75, 13.5, 17.25]
  const lean = [0.35, -0.3, 0.25]
  return {
    bold: [
      p.loop(12, 6, 7.5, 2.6, 0.2),
      ...rims.flatMap((y, i) => {
        const x = 12 + lean[i]
        const above = i ? rims[i - 1] : 6
        return [p.dash([x - 7.5, above], [x - 7.5, y], 0.15, 0.2), p.dash([x + 7.5, above], [x + 7.5, y], 0.15, 0.2), p.arc(x, y, 7.5, 2.6, 0, 180, 0.2)]
      }),
    ].join(""),
    faint: [
      p.line(14.5, 9.8, 14.5, 10.9, 0.12),
      p.line(16.6, 9.4, 16.6, 10.5, 0.12),
      p.line(15.4, 13.4, 15.4, 14.5, 0.12),
      p.line(17.5, 12.9, 17.5, 13.9, 0.12),
      p.line(14.6, 17.2, 14.6, 18.3, 0.12),
      p.line(16.7, 16.8, 16.7, 17.9, 0.12),
    ].join(""),
  }
})()

// An hourglass with sand heaped below, a thread of it falling and the last of it above.
const HOURGLASS: Drawing = (() => {
  const p = pen(59)
  const glass = (side: 1 | -1) =>
    p.through(
      ([[5.2, 3.1], [4.7, 6.6], [1.6, 10.3], [0.6, 12], [1.6, 13.7], [4.7, 17.4], [5.2, 20.9]] as Point[]).map(([x, y]): Point => [12 + side * x, y]),
      0.2
    )
  return {
    bold: [
      p.dash([5.2, 3], [18.8, 3], 0.2, 0.5),
      p.dash([5.2, 21], [18.8, 21], 0.2, 0.5),
      glass(-1),
      glass(1),
      p.through([[8.3, 19.7], [10.2, 17.9], [12, 17.1], [13.8, 17.9], [15.7, 19.7]], 0.2),
    ].join(""),
    faint: [p.through([[8.5, 6.5], [12, 7.5], [15.5, 6.5]], 0.15), p.line(12, 12.8, 12, 16.6, 0.12)].join(""),
  }
})()

// An open book, with a few lines written on each page.
const BOOK: Drawing = (() => {
  const p = pen(67)
  return {
    bold: [
      p.through([[3, 5.5], [6, 4.6], [9.2, 4.9], [12, 6.3]], 0.2),
      p.through([[12, 6.3], [14.8, 4.9], [18, 4.6], [21, 5.5]], 0.2),
      p.dash([3, 5.5], [3, 18.8], 0.25, 0.4),
      p.dash([21, 5.5], [21, 18.8], 0.25, 0.4),
      p.through([[3, 18.8], [6, 17.9], [9.2, 18.2], [12, 19.6]], 0.2),
      p.through([[12, 19.6], [14.8, 18.2], [18, 17.9], [21, 18.8]], 0.2),
      p.dash([12, 6.3], [12, 19.9], 0.2, 0.5),
    ].join(""),
    faint: [
      p.line(5.3, 8.2, 9.8, 8.7, 0.15),
      p.line(5.3, 10.9, 9.8, 11.4, 0.15),
      p.line(5.3, 13.6, 8.1, 13.9, 0.15),
      p.line(14.2, 8.7, 18.7, 8.2, 0.15),
      p.line(14.2, 11.4, 18.7, 10.9, 0.15),
      p.line(14.2, 14.1, 17, 13.8, 0.15),
    ].join(""),
  }
})()

// A pair of scales, level, with the bowls of its pans hatched.
const SCALES: Drawing = (() => {
  const p = pen(73)
  const pan = (x: number) => [
    p.dash([x, 6.9], [x - 2.5, 13.6], 0.2, 0.15),
    p.dash([x, 6.9], [x + 2.5, 13.6], 0.2, 0.15),
    p.dash([x - 2.9, 13.6], [x + 2.9, 13.6], 0.15, 0.3),
    p.arc(x, 13.6, 2.7, 2.6, 0, 180, 0.15),
  ]
  return {
    bold: [p.loop(12, 3.4, 1.1, 1.1, 0.1), p.dash([12, 4.6], [12, 20.3], 0.2, 0.2), p.dash([7.6, 20.5], [16.4, 20.5], 0.2, 0.5), p.dash([4.2, 6.9], [19.8, 6.9], 0.25, 0.5), ...pan(4.5), ...pan(19.5)].join(""),
    faint: [4.5, 19.5].flatMap((x) => [p.line(x - 1.1, 14.3, x - 0.7, 15.4, 0.1), p.line(x + 0.5, 14.3, x + 0.9, 15.5, 0.1)]).join(""),
  }
})()

// One sword, from its point at the top corner down to its pommel. `along` runs down the blade and `across` to its
// side. The second sword lies under the first, so its edges break where they cross.
const sword = (p: Pen, under: boolean) => {
  const at = (along: number, across: number): Point => {
    const x = 3.6 + (along + across) * Math.SQRT1_2
    const y = 3.6 + (along - across) * Math.SQRT1_2
    return [under ? 24 - x : x, y]
  }
  const edge = (side: 1 | -1) =>
    under
      ? p.strokes([at(0, 0), at(2.4, side * 1.5), at(9.7, side * 1.5)], 0.2, 0.2) + p.dash(at(14.1, side * 1.5), at(16.6, side * 1.5), 0.2, 0.2)
      : p.strokes([at(0, 0), at(2.4, side * 1.5), at(16.6, side * 1.5)], 0.2, 0.2)
  const [px, py] = at(22.8, 0)
  return [edge(1), edge(-1), p.dash(at(16.8, -3.1), at(16.8, 3.1), 0.2, 0.4), p.dash(at(17, 0), at(21.5, 0), 0.15, 0.1), p.loop(px, py, 1.1, 1.1, 0.1)]
}

// Two swords crossed, with sparks where they met.
const SWORDS: Drawing = (() => {
  const p = pen(83)
  return {
    bold: [...sword(p, false), ...sword(p, true)].join(""),
    faint: [p.line(12, 6.7, 12, 4.4, 0.15), p.line(13.3, 7.1, 14.5, 5.5, 0.15), p.line(10.7, 7.1, 9.5, 5.5, 0.15)].join(""),
  }
})()

// A banded wand with a star off its tip, and two smaller ones thrown wide.
const WAND: Drawing = (() => {
  const p = pen(97)
  const star = (x: number, y: number, near: number, far: number) =>
    ([[0, -1], [0, 1], [-1, 0], [1, 0]] as Point[]).map(([dx, dy]) => p.dash([x + dx * near, y + dy * near], [x + dx * far, y + dy * far], 0.15, 0.3)).join("")
  return {
    bold: [
      p.dash([3.8, 20.2], [14.4, 9.6], 0.25, 0.2),
      p.dash([12.5, 10], [14, 11.5], 0.15, 0.2),
      p.dash([5.4, 17.2], [6.8, 18.6], 0.15, 0.2),
      star(18, 5.8, 1.5, 3.7),
      p.dash([6, 4.2], [6, 6.9], 0.15, 0.2),
      p.dash([4.7, 5.5], [7.3, 5.5], 0.15, 0.2),
      p.dash([19.6, 15], [19.6, 17.7], 0.15, 0.2),
      p.dash([18.3, 16.3], [20.9, 16.3], 0.15, 0.2),
    ].join(""),
    faint: [p.line(19.1, 4.7, 20.1, 3.7, 0.1), p.line(19.1, 6.9, 20.1, 7.9, 0.1), p.line(16.9, 4.7, 15.9, 3.7, 0.1)].join(""),
  }
})()

// A shield bearing a cross, one quarter hatched.
const SHIELD: Drawing = (() => {
  const p = pen(109)
  const side = (s: 1 | -1) =>
    p.through(
      ([[7.5, 6.2], [7.5, 11.6], [6.1, 16.2], [3.3, 19.5], [0, 21.5]] as Point[]).map(([x, y]): Point => [12 + s * x, y]),
      0.25
    )
  return {
    bold: [p.strokes([[4.4, 6.2], [12, 3.1], [19.6, 6.2]], 0.25, 0.5), side(-1), side(1), p.dash([12, 7], [12, 17.4], 0.2, 0.4), p.dash([8.2, 10.6], [15.8, 10.6], 0.2, 0.4)].join(""),
    faint: [p.line(14.7, 12.1, 13.3, 14.2, 0.15), p.line(16.6, 12.1, 13.7, 16.5, 0.15), p.line(17.9, 12.8, 15.2, 16.9, 0.15)].join(""),
  }
})()

export const DieMark = ({ className }: { className?: string }) => <Ink drawing={DIE} className={className} />
export const CoinMark = ({ className }: { className?: string }) => <Ink drawing={COIN} className={className} />
export const HourglassMark = ({ className }: { className?: string }) => <Ink drawing={HOURGLASS} className={className} />
export const BookMark = ({ className }: { className?: string }) => <Ink drawing={BOOK} className={className} />
export const ScalesMark = ({ className }: { className?: string }) => <Ink drawing={SCALES} className={className} />
export const SwordsMark = ({ className }: { className?: string }) => <Ink drawing={SWORDS} className={className} />
export const WandMark = ({ className }: { className?: string }) => <Ink drawing={WAND} className={className} />
export const ShieldMark = ({ className }: { className?: string }) => <Ink drawing={SHIELD} className={className} />

// GitHub's own mark, filled rather than stroked, for links to the source.
export const GitHubMark = ({ size = 16, className }: { size?: number; className?: string }) => (
  <svg className={className} viewBox="0 0 16 16" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
  </svg>
)
