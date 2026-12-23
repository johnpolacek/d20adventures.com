"use client"

import { Check, Copy } from "@d20/ui/pen-icons"
import { cn } from "@d20/ui/utils"
import { useEffect, useRef, useState } from "react"

export function CopyEmailButton({ email, className }: { email: string; className?: string }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )

  const handleCopy = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    try {
      await navigator.clipboard.writeText(email)
      setCopied(true)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1800)
    } catch (error) {
      console.error("[CopyEmailButton]", error)
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={copied ? `Copied ${email}` : `Copy ${email}`}
      title={copied ? "Copied" : `Copy ${email}`}
      className={cn(
        "inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded align-middle transition-[color,background-color,scale] duration-150 active:scale-95",
        copied
          ? "text-[var(--up-good)]"
          : "text-[var(--up-muted)] hover:bg-[var(--up-raise)] hover:text-[var(--up-strong)]",
        className
      )}
    >
      {copied ? <Check aria-hidden="true" className="size-3" /> : <Copy aria-hidden="true" className="size-3" />}
    </button>
  )
}
