import { clerkMiddleware } from "@clerk/nextjs/server"

// Clerk reads the session on these routes and protects none of them. Pages check access themselves, and
// /api/stripe/webhook, which carries no session, stays open to Stripe.
// Public /settings pages (setting overview, /play, /assets, /lands/*, and adventure overviews) stay off
// the matcher so visitors and crawlers never pay middleware CPU on unauthenticated pages.
export default clerkMiddleware()

export const config = {
  matcher: [
    "/account/:path*",
    "/admin/:path*",
    "/api/:path*",
    "/dev/:path*",
    "/mailing-list",
    "/play/:path*",
    "/playtest",
    "/player/:path*",
    "/settings/:settingId/edit",
    "/settings/:settingId/((?!lands(?:/|$))[^/]+)/:path+",
    "/sign-in",
    "/sponsors",
  ],
}
