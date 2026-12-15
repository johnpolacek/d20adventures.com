import { Button } from "@d20/ui/button"
import { useEffect, useState } from "react"

export function useVfxSwitch(initial?: string, enabled = true) {
  const [beforeVfx, setBeforeVfx] = useState(initial === "before")
  useEffect(() => {
    if (!enabled) return
    const compare = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.key.toLowerCase() !== "f") return
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return
      setBeforeVfx(old => !old)
    }
    window.addEventListener("keydown", compare)
    return () => window.removeEventListener("keydown", compare)
  }, [enabled])
  const controls = enabled && (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="VFX">
      <span className="mr-1 opacity-70">VFX</span>
      {[true, false].map(before => (
        <Button key={String(before)} variant="plain" className={beforeVfx === before ? "up-lib-pill is-on" : "up-lib-pill"}
          aria-pressed={beforeVfx === before} onClick={() => setBeforeVfx(before)}>
          {before ? "Before" : "After"}
        </Button>
      ))}
      <span className="mx-1 text-4xs opacity-70">Press F to switch</span>
    </div>
  )
  return { beforeVfx: enabled && beforeVfx, controls }
}
