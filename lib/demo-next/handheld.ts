// A phone or a tablet cannot run the desktop app. The device decides, not the width of the window, since a laptop's
// window can be narrow too. An iPad asks for pages as a Mac does, and only its touch screen gives it away, which the
// browser knows and the server does not.
export function isHandheld(userAgent: string | null | undefined, touchPoints = 0): boolean {
  if (!userAgent) return false
  return /Android|iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)
}
