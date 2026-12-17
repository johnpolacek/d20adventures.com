// Use the same inspection as assets:review for each revision.
import { gltfIO } from "../../../pipeline/gltf.ts"
import { handWidths } from "../../../pipeline/hand-widths.ts"
const io = await gltfIO()
for (const dir of ["../thalbern-hand-polish", "."]) {
  const doc = await io.read(dir + "/lod0.glb")
  for (const { side, cuts } of handWidths(doc, "Idle", 1.82)) {
    for (const { mm, contours } of cuts) console.log(dir, side, mm, contours.map((c) => [c.x, c.rest, c.idle].join(":")).join(" "))
  }
}
