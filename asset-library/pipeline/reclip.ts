// One clip of figures already built, made again from its recipe in every copy of each figure, and nothing else touched.
//
//   pnpm exec tsx asset-library/pipeline/reclip.ts Sneak kimodo/low-creep thalbern-hand-sculpt lyra-scholar
//
// `pnpm assets:pilot <id> --replace-clip=Sneak` does the same for a figure pilot.ts built. This also takes one with a
// build of its own, and many at once. Copies not on disk come from the public site, whose files a sync puts there.
// Then `pnpm assets:sync <id>`.
//
// `reclip.ts Swing cut <id>` gives a figure the sword cut posed on its own skeleton (cut.ts), and
// `reclip.ts Sidestep dodge <id>` the sidestep (dodge.ts).
//
// The recipe goes in the figure's brief, so a rebuild makes the same clip. A brief that turned or damped the old clip
// (`chin`, `eased`, `torsoScale`) loses that, since it was measured on the old one.
import { existsSync } from "node:fs"
import { readFile, stat, writeFile } from "node:fs/promises"
import { isDeepStrictEqual } from "node:util"
import type { Document } from "@gltf-transform/core"
import { CUT_LANDS, cut } from "./cut"
import { checkDetail, inspectDetail } from "./detail"
import { dodge } from "./dodge"
import { measureGaits } from "./gait"
import { gltfIO } from "./gltf"
import { retarget } from "./retarget"

const HOST = "https://d1dkwd3w4hheqw.cloudfront.net"
const [name, from, ...ids] = process.argv.slice(2)

function drop(doc: Document) {
  for (const clip of doc.getRoot().listAnimations()) {
    if (clip.getName() !== name) continue
    for (const channel of clip.listChannels()) channel.dispose()
    for (const sampler of clip.listSamplers()) {
      // A time track may be shared with another clip.
      for (const track of [sampler.getInput(), sampler.getOutput()]) if (track && track.listParents().filter((p) => p !== doc.getRoot()).length < 2) track.dispose()
      sampler.dispose()
    }
    clip.dispose()
  }
}

// A file with these swaps made in its text, so its own layout stays. Laid out afresh where they do not come to `wanted`.
function written(text: string, wanted: unknown, swaps: [RegExp, string][]) {
  const swapped = swaps.reduce((t, [find, put]) => t.replace(find, put), text)
  try {
    if (isDeepStrictEqual(JSON.parse(swapped), wanted)) return swapped
  } catch {}
  return `${JSON.stringify(wanted, null, 2)}\n`
}

async function main() {
  if (!ids.length) throw new Error("Name a clip, where it is from and the figures")
  const io = await gltfIO()
  const library = from === "dodge" ? null : await io.read(`asset-library/moves/${from === "cut" ? "ual1" : from}.glb`)
  for (const id of ids) {
    const dir = `asset-library/characters/${id}`
    const text = { figure: await readFile(`${dir}/figure.json`, "utf8"), brief: await readFile(`${dir}/character.json`, "utf8") }
    const figure = JSON.parse(text.figure)
    const brief = JSON.parse(text.brief)
    const swaps: [RegExp, string][] = []
    const writes = new Map<string, Uint8Array>()
    for (const lod of figure.lods)
      for (const file of [lod.file, lod.file.replace(/\.glb$/, ".ktx2.glb")]) {
        const path = `${dir}/${file}`
        if (!existsSync(path)) {
          const got = await fetch(`${HOST}/${path}`)
          if (!got.ok) {
            if (file === lod.file) throw new Error(`${path}: ${got.status}`)
            continue
          }
          await writeFile(path, new Uint8Array(await got.arrayBuffer()))
        }
        const old = (await stat(path)).size
        const doc = await io.read(path)
        const before = inspectDetail(doc)
        drop(doc)
        const long = !library ? dodge(doc, name) : from === "cut" ? cut(doc, library, name, figure.motion.flame?.at) : retarget(doc, [{ library }], name, brief.robed ? { robed: true } : {})
        if (long === null) throw new Error(`${path}: ${from} cannot be played`)
        const bytes = await io.writeBinary(doc)
        const checked = await io.readBinary(bytes)
        checkDetail(inspectDetail(checked), before, [name])
        if (file === "lod0.glb") {
          const gaits = measureGaits(checked, figure.height, figure.motion.walk)
          for (const [gait, g] of Object.entries(gaits)) {
            if (g.clip !== name || !figure.motion.gaits?.[gait]) continue
            figure.motion.gaits[gait].speed = g.speed
            swaps.push([new RegExp(`("${gait}": \\{\\s*"clip": "${name}",\\s*"speed": )[\\d.]+`), `$1${g.speed}`])
          }
        }
        if (file === lod.file) {
          // Some builds count a megabyte as 1000 KB and some as 1024, so the old figure is scaled.
          lod.megabytes = Math.round(((lod.megabytes * bytes.length) / old) * 100) / 100
          swaps.push([new RegExp(`("file": "${file}"[^}]*"megabytes": )[\\d.]+`), `$1${lod.megabytes}`])
        }
        writes.set(path, bytes)
      }
    if (from === "cut" && figure.motion.lands?.[name]) {
      figure.motion.lands[name] = CUT_LANDS
      swaps.push([new RegExp(`("lands": \\{[^}]*"${name}": )[\\d.]+`), `$1${CUT_LANDS}`])
    }
    // Nothing is written until every copy has passed.
    for (const [path, bytes] of writes) await writeFile(path, bytes)
    await writeFile(`${dir}/figure.json`, written(text.figure, figure, swaps))
    if (brief.borrowed) brief.borrowed[name] = from
    for (const kept of ["chin", "eased"]) {
      if (brief[kept]) delete brief[kept][name]
      if (brief[kept] && !Object.keys(brief[kept]).length) delete brief[kept]
    }
    await writeFile(
      `${dir}/character.json`,
      written(text.brief, brief, [
        [new RegExp(`("${name}": )"[^"]*"`), `$1"${from}"`],
        [new RegExp(`\\n *"chin": \\{\\s*"${name}": \\d+\\s*\\},`), ""],
        [new RegExp(`\\n *"eased": \\{\\s*"${name}": \\d+\\s*\\},`), ""],
      ])
    )
    // An extra is built from its person.json, and its place on the shelf made from that.
    const extra = `${dir}/build/person.json`
    if (existsSync(extra)) {
      const was = await readFile(extra, "utf8")
      const person = JSON.parse(was)
      const lands = person.about?.motion?.lands
      if (person.clips?.[name]) person.clips[name] = from
      if (from === "cut" && lands?.[name]) lands[name] = CUT_LANDS
      await writeFile(
        extra,
        written(was, person, [
          [new RegExp(`("clips": \\{[^}]*"${name}": )"[^"]*"`), `$1"${from}"`],
          ...(from === "cut" ? ([[new RegExp(`("lands": \\{[^}]*"${name}": )[\\d.]+`), `$1${CUT_LANDS}`]] as [RegExp, string][]) : []),
        ])
      )
    }
    console.log(id, [...writes.keys()].map((p) => p.split("/").pop()).join(" "), JSON.stringify(figure.motion.gaits))
  }
}
main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
