import sharp from "sharp"
const poses = ["Off", "Blink", "Smile", "Angry", "Surprise", "Wince", "Jaw Open", "Mouth Funnel", "Brow Lift"]
for (const [i, group] of [poses.slice(0, 5), poses.slice(5)].entries()) {
  const cols = ["shader-0", "morph-0", "shader-38", "morph-38"]
  const w = 390,
    h = 420,
    x0 = 168,
    y0 = 61
  const width = x0 + w * 4,
    height = y0 + group.length * h
  const items = []
  const labels = ["Shader · front", "GNM · front", "Shader · 38°", "GNM · 38°"].map(
    (label, j) => `<text x="${x0 + w * j + 12}" y="40">${label}</text>`
  )
  for (const [row, pose] of group.entries()) {
    labels.push(`<text x="12" y="${y0 + h * row + h / 2}">${pose === "Off" ? "Neutral" : pose}</text>`)
    for (const [col, view] of cols.entries())
      items.push({
        input: await sharp("proof/" + pose.replaceAll(" ", "") + "-" + view + ".webp")
          .resize(w, h)
          .png()
          .toBuffer(),
        left: x0 + w * col,
        top: y0 + h * row,
      })
  }
  items.push({
    input: Buffer.from(
      `<svg width="${width}" height="${height}"><g font-family="Helvetica" font-size="22" fill="#f3dec2">${labels.join("")}</g></svg>`
    ),
    top: 0,
    left: 0,
  })
  const file = i ? "speech.webp" : "expressions.webp"
  await sharp({ create: { width, height, channels: 3, background: "#191713" } })
    .composite(items)
    .webp({ quality: 94 })
    .toFile(file)
}
