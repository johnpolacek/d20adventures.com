import { gltfIO } from "../../../pipeline/gltf.ts"
import fs from "node:fs"
const io = await gltfIO()
const root = (await io.read("lod0.glb")).getRoot()
const m = JSON.parse(fs.readFileSync("manifest.json"))
const profile = JSON.parse(fs.readFileSync("character.json"))
const clipRoles = {
  Idle: "idle",
  Walk: "walk",
  Run: "run",
  Swing: "primary-attack",
  Hit: "hit",
  Dodge: "dodge",
  Fall: "death",
}
m.rig.rootBone = root.listSkins()[0].listJoints()[0].getName()
m.actions = root.listAnimations().map((a) => {
  const id = a.getName()
  const cue = profile.lands[id]
  const duration = Math.max(...a.listSamplers().map((s) => s.getInput().getMax([])[0]))
  return {
    id,
    role: clipRoles[id] ?? id.toLowerCase(),
    file: m.files.mainModel,
    source: profile.borrowed[id],
    loop: /Idle|Walk|Run|Sprint|Sneak|Strafe/.test(id),
    rootMotion: "in-place",
    durationSeconds: +duration.toFixed(4),
    contactEvents: cue ? [{ id: "land", timeSeconds: cue }] : [],
  }
})
m.catalog.note =
  "The existing viewer shows and hides hand props by clip. Socket mode previews attachments. The costume is part of the mesh."
m.files.editableModel = "asset-library/characters/" + m.id + "/Thalbern-Rodin-Polished.blend"
m.provenance.plates = ["portrait.png", "surfaces.png"].map(
  (f) => "asset-library/characters/thalbern-hi3d-polish/art/" + f,
)
fs.writeFileSync("manifest.json", JSON.stringify(m, null, 2) + "\n")
