"use client"

import { useState } from "react"
import { Button } from "@d20/ui/button"
import { Swap } from "@d20/ui/presence"
import { Check, Copy } from "@d20/ui/pen-icons"
import { cn } from "@/lib/utils"

export function CopyHostLink({ handle }: { handle: string }) {
  const [copied, setCopied] = useState(false)
  const display = `d20adventures.com/@${handle}`

  const onCopy = () => {
    const url = typeof window !== "undefined" ? `${window.location.origin}/@${handle}` : `https://${display}`
    void navigator.clipboard.writeText(url).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    })
  }

  return (
    <Button
      variant="plain"
      type="button"
      onClick={onCopy}
      className={cn(
        "flex h-10 w-full items-center justify-center gap-2 rounded-[3px] border px-3 font-mono text-xs transition-colors",
        copied
          ? "border-roll-success/50 bg-roll-success/15 text-roll-success"
          : "border-white/15 bg-white/[0.03] text-white/70 hover:border-accent-300/45 hover:text-accent-100"
      )}
    >
      {copied ? <Check className="h-3.5 w-3.5 shrink-0" /> : <Copy className="h-3.5 w-3.5 shrink-0" />}
      <Swap id={copied ? "copied" : "url"} motion="pop" as="span" className="truncate">
        {copied ? "Link Copied" : display}
      </Swap>
    </Button>
  )
}
