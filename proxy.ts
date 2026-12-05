import { clerkMiddleware } from "@clerk/nextjs/server"

// Clerk reads the session on these routes and protects none of them. Pages check access themselves, and
// /api/stripe/webhook, which carries no session, stays open to Stripe.
export default clerkMiddleware()

export const config = {
  matcher: ["/account/:path*", "/admin/:path*", "/api/:path*", "/dev/:path*", "/mailing-list", "/play/:path*", "/playtest", "/player/:path*", "/settings/:path*", "/sign-in", "/sponsors"],
}
