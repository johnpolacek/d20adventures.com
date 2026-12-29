"use client"

import { Check, Copy } from "@d20/ui/pen-icons"
import { useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { Button, Steady } from "@d20/ui/button"

// A command or prompt in a dark inset well, with its own Copy button.
export function CopyBlock({ label, text, className, onCopied }: { label: string; text: string; className?: string; onCopied?: () => void }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      onCopied?.()
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2000)
    } catch (error) {
      console.error("[CopyBlock]", error)
    }
  }

  return (
    <div className={cn("overflow-hidden rounded-lg border border-accent/25 bg-black/70 text-left shadow-[inset_0_0_40px_#000c,0_8px_24px_#0008]", className)}>
      <div className="flex items-center justify-between gap-4 border-b border-accent/15 bg-primary-800/60 py-2 pr-2 pl-4">
        <span className="font-sans text-4xs font-medium tracking-label text-accent uppercase">{label}</span>
        <Button
          variant="plain"
          type="button"
          onClick={copy}
          aria-label={copied ? `${label} copied` : `Copy ${label}`}
          className={cn(
            "-my-1.5 flex min-h-10 cursor-pointer items-center gap-1.5 rounded-hud border px-3 py-1 font-sans text-3xs tracking-wide transition-[color,border-color,scale] duration-150 ease-snap active:scale-[0.97]",
            copied ? "border-emerald-400/60 text-emerald-300" : "border-foreground/25 text-foreground hover:border-accent/60 hover:text-accent"
          )}
        >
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
            Copy
          </Steady>
        </Button>
      </div>
      <pre className="overflow-x-auto px-4 py-4 font-mono text-sm leading-relaxed break-words whitespace-pre-wrap text-accent-100/95">{text}</pre>
    </div>
  )
}
