// Gives the finished exports the clips they lack, from the brief's `borrowed`, and touches nothing else in them.
// build.mjs needs the original exports by hash, and those have since been given hair and new levels, so a clip added
// after that is laid on the exports as they are. Run from this folder.
import fs from "node:fs"
import { Quaternion } from "three"
import { checkDetail, inspectDetail } from "../../pipeline/detail.ts"
import { gltfIO } from "../../pipeline/gltf.ts"
import { retarget } from "../../pipeline/retarget.ts"

const io = await gltfIO()
const { borrowed } = JSON.parse(fs.readFileSync("character.json"))
const figure = JSON.parse(fs.readFileSync("figure.json"))
const wanted = ["Combat Idle"]
const made = []
for (const level of figure.lods) {
  const doc = await io.read(level.file)
  const before = inspectDetail(doc)
  for (const name of wanted.filter((n) => !before.clips.includes(n))) {
    const [file, clip] = borrowed[name].split(":")
    const library = await io.read(`../../moves/${file}.glb`)
    if (retarget(doc, [{ library, clip }], name) === null) throw new Error(`${name} cannot be played`)
    const clips = doc.getRoot().listAnimations()
    const turns = (as) => new Map(clips.find((a) => a.getName() === as).listChannels()
      .filter((ch) => ch.getTargetPath() === "rotation").map((ch) => [ch.getTargetNode().getName(), ch]))
    const idle = turns("Idle")
    for (const [bone, ch] of turns(name)) {
      // As build.mjs does for every other clip: her right hand is a closed fist, eased back toward how it was modelled.
      // The long left sleeve is stiff and points out ahead of a raised arm, so the upper arm stays near where Idle has
      // it and the forearm comes up half way.
      const fist = /^RightHand$|^RightForeArmRoll$/.test(bone)
      const sleeve = /^LeftArm$|^LeftArmHalf$|^LeftForeArm$|^LeftForeArmRoll$/.test(bone)
      if (!fist && !sleeve) continue
      const to = new Quaternion().fromArray(fist ? ch.getTargetNode().getRotation() : idle.get(bone).getSampler().getOutput().getElement(0, []))
      const track = ch.getSampler().getOutput()
      for (let i = 0; i < track.getCount(); i++) track.setElement(i, to.clone().slerp(new Quaternion().fromArray(track.getElement(i, [])), fist ? 0.32 : bone.includes("Fore") ? 0.5 : 0.1).toArray())
    }
  }
  const bytes = await io.writeBinary(doc)
  const after = inspectDetail(await io.readBinary(bytes))
  checkDetail(after, before, [...new Set([...figure.clips, ...wanted])])
  made.push([level, bytes, after.clips])
}
// Nothing is written until every level has passed.
for (const [level, bytes] of made) {
  fs.writeFileSync(level.file, bytes)
  level.megabytes = +(bytes.length / 1048576).toFixed(2)
  console.log(level.file, level.megabytes, "MB")
}
for (const name of wanted) if (!figure.clips.includes(name)) figure.clips.push(name)
fs.writeFileSync("figure.json", JSON.stringify(figure, null, 2) + "\n")
