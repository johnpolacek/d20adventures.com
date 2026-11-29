import { existsSync, readdirSync, statSync } from "node:fs"
import { homedir } from "node:os"
import { delimiter, join } from "node:path"
import type { HostFigureCapabilities } from "@d20/gm-core/host/figures"
import { locate } from "./cli.mjs"
import { PAINTERS, type Painter } from "./paint"

const isFile = (path: string) => {
  try {
    return existsSync(path) && statSync(path).isFile()
  } catch {
    return false
  }
}

/** Finds a local Blender executable for headless 3D figure work, or null when not installed. */
export function locateBlender(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): string | null {
  const candidates: string[] = []
  if (env.BLENDER?.trim()) candidates.push(env.BLENDER.trim())
  if (platform === "darwin") {
    candidates.push(
      "/Applications/Blender.app/Contents/MacOS/Blender",
      join(homedir(), "Applications", "Blender.app", "Contents", "MacOS", "Blender"),
      "/opt/homebrew/bin/blender",
      "/usr/local/bin/blender"
    )
  } else if (platform === "win32") {
    const roots = [env.ProgramFiles, env["ProgramFiles(x86)"]].filter((p): p is string => Boolean(p))
    for (const root of roots) {
      const base = join(root, "Blender Foundation")
      if (existsSync(base)) {
        try {
          for (const dir of readdirSync(base).sort().reverse()) {
            candidates.push(join(base, dir, "blender.exe"))
          }
        } catch {}
      }
    }
  } else {
    candidates.push("/usr/bin/blender", "/usr/local/bin/blender", "/snap/bin/blender")
  }
  const exe = platform === "win32" ? "blender.exe" : "blender"
  for (const dir of (env.PATH ?? "").split(delimiter)) {
    if (dir) candidates.push(join(dir, exe))
  }
  return candidates.find(isFile) ?? null
}

/** Finds the first installed image-capable CLI (`grok` or `codex`), or null when none is installed. */
export function locatePainter(find: (name: string) => string = locate): Painter | null {
  for (const name of PAINTERS) {
    try {
      find(name)
      return name
    } catch {}
  }
  return null
}

/** Probes which 3D figure modes this host machine can run right now. */
export function probeFigureCapabilities(opts?: {
  falKeyConfigured?: boolean
  env?: NodeJS.ProcessEnv
  platform?: NodeJS.Platform
  findBlender?: () => string | null
  findPainter?: () => Painter | null
}): HostFigureCapabilities {
  const env = opts?.env ?? process.env
  const blenderPath = opts?.findBlender ? opts.findBlender() : locateBlender(env, opts?.platform)
  const painter = opts?.findPainter ? opts.findPainter() : locatePainter()
  const falConfigured = opts?.falKeyConfigured ?? Boolean(env.FAL_KEY?.trim())
  return {
    stock: true,
    blender: blenderPath ? { available: true, path: blenderPath } : { available: false },
    painter: painter ? { available: true, provider: painter } : { available: false },
    fal: { configured: falConfigured },
    variant: Boolean(blenderPath),
    sculpt: Boolean(blenderPath && falConfigured),
  }
}
