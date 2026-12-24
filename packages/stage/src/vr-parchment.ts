import { canvasTexture } from "./kit/geometry"
import { createRand } from "./kit/rng"
import type { VRBoardState } from "./vr-board"

type Sheet = VRBoardState["sheet"]

// A quiet ink-and-paper companion to the menu. Keep the top line readable when the player
// looks at the map and leave the lower half for details when they look down.
export class VRParchment {
  readonly texture = canvasTexture(896, 512, () => {})
  private last = ""

  constructor() {
    this.write()
  }

  write(hero?: Sheet) {
    const { name = "Adventure Notes", role = "", hp = "", ac, conditions } = hero ?? {}
    const status = conditions?.join(", ") ?? ""
    const key = JSON.stringify([name, role, hp, ac, status])
    if (this.last === key) return
    this.last = key
    const c = this.texture.image?.getContext("2d") as CanvasRenderingContext2D | undefined
    if (!c) return
    const w = c.canvas.width
    const h = c.canvas.height
    const paper = c.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, 525)
    paper.addColorStop(0, "#e2c499")
    paper.addColorStop(0.76, "#c4996e")
    paper.addColorStop(1, "#734029")
    c.fillStyle = paper
    c.fillRect(0, 0, w, h)
    const rand = createRand(310)
    c.fillStyle = "#582f1920"
    for (let i = 0; i < 8500; i++) c.fillRect(rand(0, w), rand(0, h), rand(1, 4), rand(1, 3))

    c.strokeStyle = "#63391f"
    c.lineWidth = 3
    c.strokeRect(22, 22, w - 44, h - 44)
    c.lineWidth = 1
    c.strokeRect(30, 30, w - 60, h - 60)
    for (const x of [30, w - 30]) for (const y of [30, h - 30]) {
      c.beginPath()
      c.arc(x, y, 11, 0, Math.PI * 2)
      c.fillStyle = "#653a23"
      c.fill()
    }
    c.fillStyle = "#3b2017"
    c.textAlign = "center"
    c.font = "bold 66px Georgia, serif"
    c.fillText(name, w / 2, 115, w - 152)
    c.font = "italic 37px Georgia, serif"
    c.fillText(role, w / 2, 171, w - 150)
    for (const y of [203, 210, 347, 420]) c.fillRect(76, y, w - 152, 1.5)
    c.font = "bold 54px Georgia, serif"
    c.fillText([hp, ac == null ? "" : `AC ${ac}`].filter(Boolean).join("    ·    "), w / 2, 296, w - 160)
    c.font = "italic 36px Georgia, serif"
    c.fillText(status, w / 2, 397, w - 170)
    this.texture.needsUpdate = true
  }
}
