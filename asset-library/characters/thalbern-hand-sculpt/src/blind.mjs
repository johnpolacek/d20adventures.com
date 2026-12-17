// Shuffle each matched pair independently. Read the answer key only after scoring.
import { randomInt } from "node:crypto"
import fs from "node:fs"
import sharp from "sharp"
const answer = {}
const layers = []
for (const [i, key] of ["back-left", "inside-left", "back-right", "idle-left", "sword-right"].entries()) {
  const order = randomInt(2) ? ["base", "hands"] : ["hands", "base"]
  answer[key] = order[0] === "hands" ? "left" : "right"
  for (const [side, variant] of order.entries()) {
    const left = [202, 157, 160, 204, 213][i]
    const input = await sharp("proof/" + key + "-" + variant + ".webp")
      .extract({ left, top: 162, width: 400, height: 295 })
      .png()
      .toBuffer()
    layers.push({ input, left: side * 406, top: i * 301 })
  }
}
await sharp({ create: { width: 806, height: 1499, channels: 3, background: "#18191b" } })
  .composite(layers)
  .webp({ quality: 97 })
  .toFile("proof/blind.webp")
fs.writeFileSync("proof/answers.json", JSON.stringify(answer, null, 2) + "\n")
