// Ledger's hand-drawn sun and moon, for its light and dark switch. The pen that draws them is pen.tsx beside this.
import { type Drawing, Ink, pen } from "./pen"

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

export const SunInk = ({ className }: { className?: string }) => <Ink drawing={SUN} className={className} />
export const MoonInk = ({ className }: { className?: string }) => <Ink drawing={MOON} className={className} />
