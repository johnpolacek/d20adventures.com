// What `pnpm dev:vr:preview` opens: the solo demo, or a staging on the tabletop at /dev/vr.
const SHORT = { "temple-skirmish": "skirmishes/temple-skirmish" }

/** The page for the command's words. `stagings` lists the ones there are, as adventure/encounter. */
export function previewPath(args, stagings) {
  const name = args.find((a) => !a.startsWith("-"))
  if (!name) return "/vr/demo"
  const staging = SHORT[name] ?? name
  if (!stagings.includes(staging)) throw new Error(`There is no staging called ${name}. There is:\n  ${[...Object.keys(SHORT).filter((s) => stagings.includes(SHORT[s])), ...stagings].join("\n  ")}`)
  return `/dev/vr?staging=${staging}&mode=tabletop&tier=balanced`
}

/** The stagings named in packages/stage/src/sets/index.ts. */
export const stagingsIn = (source) => [...source.matchAll(/^\s*"([^"]+)": \(\) => import\("\.\.\/stagings\/\1\.json"\)/gm)].map((m) => m[1])
