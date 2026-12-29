"use client"

import { useSyncExternalStore } from "react"
import { isHandheld } from "./handheld"

const never = () => () => {}

/** Whether this is a phone or a tablet. `server` is what the request's user agent said, for the first paint. */
export function useHandheld(server = false): boolean {
  return useSyncExternalStore(
    never,
    () => isHandheld(navigator.userAgent, navigator.maxTouchPoints),
    () => server
  )
}
