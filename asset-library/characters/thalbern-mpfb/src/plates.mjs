// Arrange captures without changing the camera, lighting or pose.
import sharp from "sharp"

async function sheet(file, rows, width, height) {
  const layers = []
  for (const [i, row] of rows.entries()) {
    for (const [j, [image, label]] of row.entries()) {
      const top = i * (height + 48),
        left = j * (width + 4)
      const caption = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="48">
        <text x="14" y="31" font-family="Helvetica, Arial" font-size="20" fill="#f4e6cf">${label}</text></svg>`)
      const input = await sharp("proof/" + image + ".webp")
        .resize(width, height)
        .png()
        .toBuffer()
      layers.push({ input: caption, left, top }, { input, left, top: top + 48 })
    }
  }
  await sharp({
    create: { width: width * 2 + 4, height: (height + 48) * rows.length, channels: 3, background: "#18191b" },
  })
    .composite(layers)
    .webp({ quality: 93 })
    .toFile(file + ".webp")
}

await sheet(
  "face-study",
  [
    [
      ["neutral", "Current · Idle"],
      ["blink", "Current · Idle blink"],
    ],
    [
      ["raised", "MPFB study · Brow raise"],
      ["lowered", "MPFB study · Brow lower"],
    ],
  ],
  600,
  360,
)
const pair = (key, label) => [
  [key + "-base", "SkinTokens · " + label],
  [key + "-mpfb", "MPFB · " + label],
]
await sheet("hands", [pair("grip", "Left hand, Shoot 1.40 s"), pair("draw", "Right hand, Shoot 1.40 s")], 640, 480)
await sheet(
  "shoulders",
  [pair("dodge", "Left shoulder, Dodge 0.27 s"), pair("fall", "Right shoulder, Fall 2.43 s")],
  640,
  480,
)
