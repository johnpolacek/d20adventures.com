import { canvasTexture, TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"

// Heraldry from the Realm of Myr art direction, painted without lettering.
// Asterian: gold sunburst and eagle on navy. Valkaran: dark oak and stag on harvest
// orange with a green base band. The city: gold tower beneath a sun on a navy shield.
export const HERALDRY = ["asterian", "valkaran", "city", "valkaranSewn"] as const
export type Heraldry = (typeof HERALDRY)[number]

type C2D = CanvasRenderingContext2D

function weathered(rand: Rand, c: C2D, w: number, h: number, field: string) {
  c.fillStyle = field
  c.fillRect(0, 0, w, h)
  const g = c.createLinearGradient(0, 0, w, 0)
  g.addColorStop(0, "#0000004a")
  g.addColorStop(0.25, "#ffffff10")
  g.addColorStop(0.7, "#00000012")
  g.addColorStop(1, "#00000055")
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 70; i++) {
    const x = rand(0, w)
    const y = rand(0, h * 0.9)
    const l = rand(40, 260)
    const s = c.createLinearGradient(x, y, x, y + l)
    s.addColorStop(0, "#1a0a0628")
    s.addColorStop(1, "#1a0a0600")
    c.fillStyle = s
    c.fillRect(x, y, rand(3, 14), l)
  }
  for (let i = 0; i < 9000; i++) {
    c.fillStyle = rand.pick(["#f2dcb012", "#00000016"])
    c.fillRect(rand(0, w), rand(0, h), rand(1, 2), rand(1, 5))
  }
}
function sunburst(c: C2D, x: number, y: number, r: number, gold: string) {
  c.fillStyle = gold
  for (let i = 0; i < 24; i++) {
    c.save()
    c.translate(x, y)
    c.rotate((i * TAU) / 24)
    c.beginPath()
    c.moveTo(-r * 0.09, -r * 0.5)
    c.lineTo(0, -r * (i % 2 ? 0.82 : 1))
    c.lineTo(r * 0.09, -r * 0.5)
    c.fill()
    c.restore()
  }
  c.beginPath()
  c.arc(x, y, r * 0.5, 0, TAU)
  c.fill()
}
function eagle(c: C2D, x: number, y: number, s: number, col: string) {
  c.fillStyle = col
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  for (const k of [-1, 1]) {
    c.beginPath()
    c.moveTo(0, -4)
    c.bezierCurveTo(k * 20, -14, k * 44, -30, k * 62, -26)
    for (let f = 0; f < 5; f++) c.lineTo(k * (58 - f * 9), -14 + f * 9 + (f % 2) * 5)
    c.lineTo(k * 10, 16)
    c.closePath()
    c.fill()
  }
  c.beginPath()
  c.ellipse(0, 6, 11, 22, 0, 0, TAU)
  c.fill()
  c.beginPath()
  c.arc(0, -20, 8, 0, TAU)
  c.fill()
  c.beginPath()
  c.moveTo(4, -22)
  c.lineTo(13, -17)
  c.lineTo(4, -15)
  c.fill()
  c.beginPath()
  c.moveTo(-10, 24)
  c.lineTo(0, 44)
  c.lineTo(10, 24)
  c.fill()
  c.restore()
}
function oakAndStag(c: C2D, x: number, y: number, s: number) {
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  c.fillStyle = "#2b2116"
  c.fillRect(-7, -10, 14, 70)
  for (const [dx, dy, r] of [
    [0, -48, 34],
    [-30, -30, 26],
    [30, -30, 26],
    [-18, -70, 24],
    [18, -70, 24],
    [-40, -58, 18],
    [40, -58, 18],
    [0, -84, 20],
  ]) {
    c.beginPath()
    c.arc(dx, dy, r, 0, TAU)
    c.fill()
  }
  for (const k of [-1, 1]) {
    c.beginPath()
    c.moveTo(0, 56)
    c.quadraticCurveTo(k * 22, 58, k * 34, 70)
    c.lineTo(k * 30, 72)
    c.quadraticCurveTo(k * 18, 64, 0, 62)
    c.fill()
  }
  // Frontal stag's head with branching antlers, set before the trunk.
  c.fillStyle = "#231a12"
  c.beginPath()
  c.moveTo(-14, 72)
  c.lineTo(14, 72)
  c.lineTo(8, 108)
  c.lineTo(0, 116)
  c.lineTo(-8, 108)
  c.fill()
  for (const k of [-1, 1]) {
    c.beginPath()
    c.ellipse(k * 20, 74, 10, 5, k * 0.5, 0, TAU)
    c.fill()
    c.lineWidth = 5
    c.strokeStyle = "#231a12"
    c.beginPath()
    c.moveTo(k * 8, 70)
    c.quadraticCurveTo(k * 26, 50, k * 30, 24)
    c.moveTo(k * 20, 50)
    c.lineTo(k * 38, 44)
    c.moveTo(k * 27, 36)
    c.lineTo(k * 42, 26)
    c.moveTo(k * 16, 60)
    c.lineTo(k * 30, 60)
    c.stroke()
  }
  c.restore()
}
export function cityCrest(c: C2D, x: number, y: number, s: number, gold = "#caa04e", navy = "#1d2a4a") {
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  const shield = () => {
    c.beginPath()
    c.moveTo(-60, -70)
    c.lineTo(60, -70)
    c.lineTo(58, 10)
    c.quadraticCurveTo(50, 60, 0, 86)
    c.quadraticCurveTo(-50, 60, -58, 10)
    c.closePath()
  }
  c.fillStyle = gold
  shield()
  c.fill()
  c.save()
  c.scale(0.86, 0.86)
  c.fillStyle = navy
  shield()
  c.fill()
  c.restore()
  c.fillStyle = gold
  c.fillRect(-20, -14, 40, 70)
  for (let i = -2; i <= 2; i++)
    if (i % 2 === 0) c.fillRect(i * 9 - 5, -26, 10, 13)
    else c.fillRect(i * 9 - 4, -20, 8, 7)
  c.fillRect(-26, -16, 52, 6)
  c.fillStyle = navy
  c.beginPath()
  c.moveTo(-8, 56)
  c.lineTo(-8, 34)
  c.arc(0, 34, 8, Math.PI, 0)
  c.lineTo(8, 56)
  c.fill()
  c.fillStyle = gold
  sunburst(c, 0, -48, 18, gold)
  c.restore()
}
// The oak and stag cut from brown wool and sewn on by hand, every leaf of it edged in thread. Drawn in halves of its width.
function oakSewn(rand: Rand, c: C2D, x: number, y: number, s: number) {
  const patch = (fill: string, path: () => void, thread = "#86734c") => {
    c.beginPath()
    path()
    c.save()
    c.shadowColor = "#00000090"
    c.shadowBlur = 5
    c.shadowOffsetY = 2
    c.fillStyle = fill
    c.fill()
    c.restore()
    c.save()
    c.clip()
    c.lineWidth = 6
    c.strokeStyle = "#00000050"
    c.stroke()
    c.setLineDash([2.2, 1.3])
    c.lineWidth = 2
    c.strokeStyle = thread
    c.stroke()
    c.restore()
  }
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  patch("#301c10", () => c.rect(-6.2, -13, 12.4, 74))
  // Its crown stands a little taller than the spread it is drawn at.
  c.save()
  c.translate(0, -104)
  c.scale(0.88, 1.09)
  c.translate(0, 104)
  // Russet cloud behind, green-brown leaves on it, and the boughs between them.
  const leaves: [number, number, number, number, number, boolean?][] = [[-51, -62, 16, 15, 0], [52, -60, 15, 15, 0], [-25, -77, 21, 18, 0], [31, -79, 20, 17, 0], [0, -88, 20, 16, 0], [-37, -35, 26, 21, -0.1], [35, -34, 29, 22, 0.1], [0, -52, 24, 34, 0], [-33, -68, 12, 11, 0, true], [-45, -52, 11, 7, -0.3, true], [-20, -49, 25, 15, 0.95, true], [-11, -80, 10, 14, -0.2, true], [47, -49, 12, 7, 0.2, true], [39, -67, 13, 9, -0.6, true], [19, -45, 27, 14, -0.95, true], [13, -81, 16, 9, -1.1, true]]
  c.fillStyle = "#3e2513"
  c.beginPath()
  c.ellipse(0, -55, 46, 30, 0, 0, TAU)
  c.fill()
  for (const [dx, dy, rx, ry, turn, green] of leaves) patch(green ? "#2d2714" : "#3e2513", () => c.ellipse(dx, dy, rx, ry, turn, 0, TAU))
  const bough = (wide: number, hue: string, line: () => void) => { for (const [w, h] of [[wide + 1.8, "#86734c"], [wide, hue]] as const) { c.lineWidth = w; c.strokeStyle = h; c.setLineDash(h === hue ? [] : [2.2, 1.2]); c.beginPath(); line(); c.stroke() } c.setLineDash([]) }
  bough(3.4, "#3e2513", () => { c.moveTo(1, -52); c.quadraticCurveTo(14, -58, 30, -68); c.moveTo(-1, -50); c.quadraticCurveTo(-10, -58, -24, -62); c.moveTo(1, -48); c.quadraticCurveTo(1, -70, 4, -90) })
  bough(8, "#3e2513", () => { c.moveTo(0, -17); c.quadraticCurveTo(1, -34, 1, -52) })
  c.restore()
  // Its antlers, each a beam with three points, and an ear under them.
  for (const k of [-1, 1]) {
    bough(3.8, "#301c10", () => {
      c.moveTo(k * 13, 63)
      c.quadraticCurveTo(k * 21, 48, k * 33, 18)
    })
    for (const [x, y, u, v] of [[28, 33, 43, 21], [23, 45, 40, 37], [17, 56, 34, 53], [15, 60, 35, 64]]) bough(3.2, "#301c10", () => { c.moveTo(k * x, y); c.lineTo(k * u, v) })
    patch("#35200f", () => c.ellipse(k * 25, 71, 11.5, 5.6, k * 0.45, 0, TAU))
  }
  // Its brow, from ear to ear, and a long face cut straight to a blunt point.
  bough(4, "#301c10", () => { c.moveTo(-16, 70); c.quadraticCurveTo(-15, 62, -9, 60); c.quadraticCurveTo(0, 57.5, 9, 60); c.quadraticCurveTo(15, 62, 16, 70) })
  patch("#301c10", () => { c.moveTo(-14.5, 70); c.lineTo(14.5, 70); c.lineTo(8.5, 105); c.lineTo(0, 115); c.lineTo(-8.5, 105); c.closePath() })
  // The nap of the wool, over cloth and thread alike.
  for (let i = 0; i < 1500; i++) { c.fillStyle = rand.pick(["#ffd9a010", "#00000022", "#00000016"]); c.fillRect(rand(-62, 60), rand(-104, 114), rand(1, 4), rand(0.4, 0.9)) }
  c.restore()
}
// A great banner made to be seen close to: heavy orange wool, a green band let in between cords, a border sewn in gold.
function sewnBanner(rand: Rand, c: C2D, w: number, h: number) {
  weathered(rand, c, w, h, "#a15001")
  c.fillStyle = "#33461f"
  c.fillRect(0, h * 0.78, w, h * 0.1)
  // Where the dye took twice, in long runs down the cloth.
  for (let i = 0; i < 30; i++) {
    const [x, y] = [rand(0, w), rand(-0.05, 0.92) * h]
    for (let k = 0; k < 4; k++) { c.fillStyle = rand.pick(["#5e200024", "#5e200038", "#5e200048", "#ffb4501c"]); c.fillRect(x + rand(-34, 34), y + rand(-110, 110), rand(5, 14), rand(90, 330)) }
  }
  // Its weave: a thread over and a thread under.
  for (let y = 0; y < h; y += 3) { c.fillStyle = y % 6 ? "#0000000a" : "#ffe0a006"; c.fillRect(0, y, w, 1.5) }
  for (let x = 0; x < w; x += 3) { c.fillStyle = x % 6 ? "#00000008" : "#ffe0a005"; c.fillRect(x, 0, 1.5, h) }
  for (let i = 0; i < 26000; i++) { c.fillStyle = rand.pick(["#ffcf8a1c", "#2a0f0024", "#2a0f0018"]); c.fillRect(rand(0, w), rand(0, h), rand(1, 3), rand(2, 9)) }
  const cord = (line: () => void, wide: number, dash: number[]) => {
    for (const [k, hue] of [[1.9, "#3a1c0670"], [1, "#a5762c"]] as const) { c.lineWidth = wide * k; c.strokeStyle = hue; c.setLineDash([]); c.beginPath(); line(); c.stroke() }
    c.lineWidth = wide * 0.55
    c.strokeStyle = "#d0a354"
    c.setLineDash(dash)
    c.beginPath()
    line()
    c.stroke()
    c.setLineDash([])
  }
  for (const v of [0.779, 0.881]) cord(() => { c.moveTo(0, h * v); c.lineTo(w, h * v) }, 7, [10, 3])
  cord(() => c.rect(28, 28, w - 56, h - 56), 5.6, [10, 3])
  oakSewn(rand, c, w / 2, h * 0.375, 2.5)
}
export function bannerTexture(rand: Rand, kind: Heraldry) {
  if (kind === "valkaranSewn") return canvasTexture(512, 2048, (c, w, h) => sewnBanner(rand, c, w, h))
  return canvasTexture(256, 1024, (c, w, h) => {
    const gold = "#c79d52"
    if (kind === "valkaran") {
      weathered(rand, c, w, h, "#a8582a")
      c.fillStyle = "#3d5530"
      c.fillRect(0, h * 0.78, w, h * 0.1)
      c.fillStyle = gold
      c.fillRect(0, h * 0.77, w, 5)
      c.fillRect(0, h * 0.885, w, 4)
      c.globalAlpha = 0.9
      oakAndStag(c, w / 2, h * 0.36, 1.25)
      c.globalAlpha = 1
      c.strokeStyle = gold
      c.lineWidth = 3
      c.strokeRect(14, 14, w - 28, h - 28)
    } else if (kind === "city") {
      weathered(rand, c, w, h, "#1d2a4a")
      c.strokeStyle = gold
      c.lineWidth = 7
      c.strokeRect(16, 14, w - 32, h - 28)
      cityCrest(c, w / 2, h * 0.34, 1.3, gold)
      for (let y = h - 200; y < h - 120; y += 24) {
        c.fillStyle = gold
        c.globalAlpha = 0.6
        c.fillRect(30, y, w - 60, 5)
      }
      c.globalAlpha = 1
    } else {
      weathered(rand, c, w, h, "#1f2c4e")
      c.strokeStyle = gold
      c.lineWidth = 7
      c.strokeRect(16, 14, w - 32, h - 28)
      c.lineWidth = 2
      c.strokeRect(28, 26, w - 56, h - 52)
      sunburst(c, w / 2, h * 0.3, 104, gold)
      eagle(c, w / 2, h * 0.3, 1.35, "#1f2c4e")
      for (let y = h - 200; y < h - 120; y += 24) {
        c.fillStyle = gold
        c.globalAlpha = 0.6
        c.fillRect(30, y, w - 60, 5)
      }
      c.globalAlpha = 1
    }
  })
}
