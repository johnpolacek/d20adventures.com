import { isTauri } from "@tauri-apps/api/core"
import { Expand, Shrink } from "@d20/ui/pen-icons"
import { useEffect, useState } from "react"
import { Button } from "@d20/ui/button"
import { Swap } from "@d20/ui/presence"
import { Tip } from "@d20/ui/tooltip"
import { cn } from "@/lib/utils"
import { isFullscreen, toggleFullscreen } from "./bridge"

// Fullscreen for the app window, or the page when it runs in a browser for checks.
export function useFullscreen() {
  const [full, setFull] = useState(false)
  useEffect(() => {
    const check = () => void (isTauri() ? isFullscreen().then(setFull) : setFull(Boolean(document.fullscreenElement)))
    check()
    addEventListener("resize", check)
    return () => removeEventListener("resize", check)
  }, [])
  const toggle = async () => {
    if (isTauri()) return setFull(await toggleFullscreen())
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }
  return { full, toggle }
}

export function FullscreenButton({ className }: { className?: string }) {
  const { full, toggle } = useFullscreen()
  const Icon = full ? Shrink : Expand
  const label = full ? "Exit full screen" : "Full screen"
  return (
    <Tip label={label}>
      <Button
        variant="plain"
        type="button"
        onClick={() => void toggle()}
        aria-label={label}
        className={cn(
          "grid h-8 w-8 place-items-center text-white opacity-85 drop-shadow-[0_1px_6px_#000] transition-[opacity,scale] duration-150 ease-snap hover:opacity-100 active:scale-90",
          className
        )}
      >
        <Swap id={full ? "shrink" : "expand"} motion="pop" as="span" className="grid">
          <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
        </Swap>
      </Button>
    </Tip>
  )
}
