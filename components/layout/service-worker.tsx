"use client"

import { useEffect } from "react"

// Registers public/sw.js, which keeps the stage's art on disk between visits. Development skips it, so the dev
// server's files are never served stale.
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined)
  }, [])
  return null
}
