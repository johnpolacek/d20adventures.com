import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"

// Both routes run in stock Blender. A sketch left beside build.py must never replace it.
export function propBuild(dir: string) {
  const spec = resolve(dir, "parts.json")
  const { source = "python" } = JSON.parse(readFileSync(spec, "utf8"))
  if (source !== "python" && source !== "baku") {
    throw new Error(`Unknown source in ${spec}. Expected "python" or "baku".`)
  }
  const input = resolve(dir, source === "python" ? "build.py" : "baku-source.blend")
  if (!existsSync(input)) throw new Error(`Missing ${input} for source "${source}" in ${spec}.`)
  return source === "python"
    ? { script: input, args: [] }
    : { script: resolve(dir, "../baku_bake.py"), args: [dir] }
}
