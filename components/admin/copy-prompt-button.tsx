"use client"

import { Button } from "@d20/ui/button"
import { cn } from "@d20/ui/utils"
import { useEffect, useRef, useState } from "react"

export function CopyPromptButton({ prompt }: { prompt: string }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied(true)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1600)
    } catch (error) {
      console.error("[CopyPromptButton]", error)
    }
  }

  return (
    <Button variant="plain" type="button" onClick={copy} className={cn("up-btn is-xs", copied && "is-copied")}>
      {copied ? "Copied" : "Copy"}
    </Button>
  )
}
