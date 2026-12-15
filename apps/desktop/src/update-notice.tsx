import { Button, Steady } from "@d20/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@d20/ui/dialog"
import { ArrowRight, ArrowUp, Check, Copy, ExternalLink, Terminal } from "@d20/ui/pen-icons"
import { Presence } from "@d20/ui/presence"
import { cn } from "@/lib/utils"
import { useCallback, useEffect, useState } from "react"
import { checkUpdate, openSite, type UpdateCheckResult } from "./bridge"

export const DISMISSED_UPDATE_KEY = "d20-dismissed-update-version"

type StorageLike = Pick<Storage, "getItem" | "setItem">

export function readDismissedUpdate(storage?: StorageLike | null): string | null {
  try {
    const value = (storage ?? globalThis.localStorage)?.getItem(DISMISSED_UPDATE_KEY)?.trim()
    return value || null
  } catch {
    return null
  }
}

export function writeDismissedUpdate(version: string, storage?: StorageLike | null): void {
  try {
    ;(storage ?? globalThis.localStorage)?.setItem(DISMISSED_UPDATE_KEY, version)
  } catch {}
}

export function shouldShowUpdateNotice(update: UpdateCheckResult | null, dismissedVersion: string | null): boolean {
  return Boolean(update?.updateAvailable && update.latestVersion && update.latestVersion !== dismissedVersion)
}

/**
 * Checks once on app mount for a newer GitHub desktop release without blocking startup or polling.
 * Dismissal persists per latestVersion in localStorage so a future release surfaces automatically.
 */
export function useUpdateCheck() {
  const [update, setUpdate] = useState<UpdateCheckResult | null>(null)
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(() => readDismissedUpdate())

  useEffect(() => {
    let live = true
    void checkUpdate()
      .then((res) => {
        if (live && res) setUpdate(res)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])

  const dismiss = useCallback(() => {
    const version = update?.latestVersion
    if (!version) return
    writeDismissedUpdate(version)
    setDismissedVersion(version)
  }, [update?.latestVersion])

  return {
    update,
    visible: shouldShowUpdateNotice(update, dismissedVersion),
    dismiss,
  }
}

export function UpdatePill(props: { update: UpdateCheckResult | null; show: boolean; onOpen: () => void }) {
  const version = props.update?.latestVersion
  return (
    <Presence show={Boolean(props.show && version)} motion="fade" className="flex items-center">
      {version && (
        <Button
          variant="plain"
          type="button"
          onClick={props.onOpen}
          aria-label={`Update available: v${version}`}
          className="inline-flex items-center gap-1.5 rounded-full border border-accent-950/30 bg-accent-950/10 px-2.5 py-0.5 font-sans text-2xs font-medium text-accent-950/90 transition-[background-color,border-color,color,opacity] duration-150 ease-snap hover:border-accent-950/50 hover:bg-accent-950/18 hover:text-accent-950 active:opacity-65"
        >
          <ArrowUp aria-hidden="true" className="size-3.5 text-primary-600" strokeWidth={2} />
          <span>Update v{version}</span>
        </Button>
      )}
    </Presence>
  )
}

function fallbackCopy(text: string): boolean {
  try {
    // Mount inside an open top-layer dialog when present, since elements on document.body are inert behind it.
    const host = (document.activeElement instanceof Element && document.activeElement.closest('dialog,[role="dialog"]')) || document.body
    const area = document.createElement("textarea")
    area.value = text
    area.setAttribute("readonly", "")
    area.style.position = "fixed"
    area.style.opacity = "0"
    host.appendChild(area)
    area.focus()
    area.select()
    const ok = document.execCommand("copy")
    host.removeChild(area)
    return ok
  } catch {
    return false
  }
}

export function UpdateDialog(props: {
  open: boolean
  update: UpdateCheckResult | null
  onOpenChange: (open: boolean) => void
  onDismiss: () => void
}) {
  const { open, update, onOpenChange, onDismiss } = props
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!open) setCopied(false)
  }, [open])

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  if (!update?.latestVersion) return null

  const copyCommand = () => {
    const markCopied = () => setCopied(true)
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(update.installCommand).then(markCopied, () => {
        if (fallbackCopy(update.installCommand)) markCopied()
      })
    } else if (fallbackCopy(update.installCommand)) {
      markCopied()
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Update Available</DialogTitle>
          <div className="flex items-center justify-center gap-2 pt-0.5 font-mono text-xs sm:justify-start">
            <span className="text-zinc-400">v{update.currentVersion}</span>
            <ArrowRight aria-hidden="true" className="size-3.5 text-accent-300/80" />
            <span className="rounded border border-accent-300/30 bg-accent-300/10 px-1.5 py-0.5 text-accent-200">v{update.latestVersion}</span>
          </div>
          <DialogDescription className="pt-1 text-white/75">
            A newer release of D20 Adventures is ready. Your saved adventures, heroes, and linked account stay intact when you update in place.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <p className="flex items-center gap-1.5 font-mono text-3xs uppercase tracking-label text-zinc-400">
            <Terminal aria-hidden="true" className="size-3.5 text-zinc-400" />
            <span>{update.platform === "win32" ? "Run in PowerShell" : "Run in Terminal"}</span>
          </p>
          <div className="rounded-md border border-white/15 bg-white/[0.04] px-3.5 py-3 shadow-[inset_0_2px_8px_rgba(0,0,0,0.45)]">
            <code className="block overflow-x-auto whitespace-nowrap select-all font-mono text-xs text-accent-100">{update.installCommand}</code>
          </div>
        </div>

        <DialogFooter className="pt-1 sm:items-center">
          <Button variant="ghost" size="sm" type="button" className="sm:mr-auto" onClick={onDismiss}>
            Dismiss
          </Button>
          {update.releaseUrl && (
            <Button variant="outline" size="sm" type="button" onClick={() => void openSite(update.releaseUrl!)}>
              <ExternalLink aria-hidden="true" className="size-3.5" />
              Release notes
            </Button>
          )}
          <Button variant="primary" size="sm" type="button" onClick={copyCommand} className={cn(copied && "ring-2 ring-roll-success/60")}>
            <Steady
              busy={copied}
              label={
                <>
                  <Check aria-hidden="true" className="size-3.5" />
                  Copied
                </>
              }
            >
              <Copy aria-hidden="true" className="size-3.5" />
              Copy command
            </Steady>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
