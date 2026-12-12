// Only crop and arrange captures. Preserve the viewer's own shading and exposure.
import sharp from "sharp"
sharp.concurrency(2)
const frame = (name) => sharp("proof/" + name + ".webp")
async function row(file, names, width, height) {
  const tiles = []
  for (const [i, name] of names.entries()) {
    const input = await frame(name).resize(width, height, { fit: "cover" }).png().toBuffer()
    tiles.push({ input, left: width * i, top: 0 })
  }
  await sharp({ create: { width: width * names.length, height, channels: 3, background: "#100d0a" } })
    .composite(tiles)
    .webp({ quality: 94 })
    .toFile("proof/" + file + ".webp")
}
await row("turnaround", ["front", "three-quarter", "side", "back"], 482, 968)
await row("levels", ["lod0", "lod1", "lod2"], 462, 898)
await row("motion", ["Walk0.12", "Shoot1.32", "Swing0.4", "Run0.13"], 534, 760)
await row("expressions", ["focus", "half", "shut"], 540, 566)
await row("portraits", ["left", "face", "portrait", "profile"], 597, 734)
await frame("three-quarter").resize(420, 700, { fit: "cover" }).webp({ quality: 89 }).toFile("thumb.webp")
