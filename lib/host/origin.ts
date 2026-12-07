const isLoopbackHttp = (origin: string) => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)

// The site's public origin, for invite links. When local dev runs on a custom PORT while .env.local keeps the default
// http://localhost:3000 NEXT_PUBLIC_APP_URL, prefer the actual loopback request origin so invite links match the server.
export const siteOrigin = (request: Request, configured = process.env.NEXT_PUBLIC_APP_URL) => {
  const requestOrigin = new URL(request.url).origin.replace(/\/$/, "")
  const appUrl = configured?.trim().replace(/\/$/, "")
  if (!appUrl) return requestOrigin
  if (isLoopbackHttp(appUrl) && isLoopbackHttp(requestOrigin)) return requestOrigin
  return appUrl
}
