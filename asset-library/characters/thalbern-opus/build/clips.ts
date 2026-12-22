// Gives the rigged figure its clips from the CC0 libraries under asset-library/moves.
// pnpm exec tsx asset-library/characters/thalbern-opus/build/clips.ts <raw.glb> <out.glb> [Clip,Clip]
import { gltfIO, readUnpacked } from "../../../pipeline/gltf"
import { retarget, type Part } from "../../../pipeline/retarget"
import { draw, ease, plant } from "./pose"

const CLIPS: Record<string, string> = {
  Idle: "ual1:Idle_Loop",
  Walk: "ual1:Walk_Loop",
  Shoot: "m2m/bow-pull@0-1.5 > m2m/bow-release@0-0.6",
  Swing: "ual1:Sword_Attack@0-0.44 > ual1:Sword_Attack@1.0-1.53~8",
}

async function main() {
  const [from, to, only] = process.argv.slice(2)
  const io = await gltfIO()
  const figure = await readUnpacked(io, from)
  const libraries = new Map<string, Awaited<ReturnType<typeof io.read>>>()

  for (const [name, line] of Object.entries(CLIPS)) {
    if (only && !only.split(",").includes(name)) continue
    const parts: Part[] = []
    for (const piece of line.split(">")) {
      const [whole, ease] = piece.trim().split("~")
      const [spec, cut] = whole.split("@")
      const [file, clip] = spec.split(":")
      let library = libraries.get(file)
      if (!library) {
        library = await io.read(`asset-library/moves/${file}.glb`)
        libraries.set(file, library)
      }
      const [start, end] = (cut ?? "").split("-").map(Number)
      parts.push({ library, clip, from: cut ? start : undefined, to: cut ? end : undefined, ease: ease ? Number(ease) : undefined })
    }
    const long = retarget(figure, parts, name)
    // The arrow drawn to the jaw, and the sword arm kept under the height where a pauldron folds.
    if (name === "Shoot") draw(figure, name, 1.5)
    if (name === "Swing") ease(figure, name, 100)
    const lifted = plant(figure, name, name === "Idle" || name === "Shoot", name === "Idle" || name === "Walk")
    console.log("  soles moved by up to", lifted?.map((v) => `${(v * 100).toFixed(1)} cm`).join(", "))
    console.log(name, long === null ? "could not be played" : `${long.toFixed(2)} s`)
  }
  await io.write(to, figure)
}

void main()
