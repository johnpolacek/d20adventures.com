import fs from "node:fs"
const base = "thalbern-skintokens"
const fields = {
  id: "thalbern-mpfb",
  name: "Thalbern (MPFB hand and shoulder weights)",
  compareLabel: "MPFB",
  previous: base,
}
for (const file of ["character.json", "figure.json"]) {
  const data = JSON.parse(fs.readFileSync("../" + base + "/" + file))
  if (data.id !== base) throw Error("Expected SkinTokens Thalbern")
  Object.assign(data, fields)
  if (file === "character.json") data.trialOf = base
  else {
    data.source.built = "2026-12-13"
    data.rig.weights = "SkinTokens seed 17 with fitted MPFB hands and shoulders"
    for (const lod of data.lods) lod.megabytes = +(fs.statSync(lod.file).size / 1024 ** 2).toFixed(2)
  }
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n")
}
