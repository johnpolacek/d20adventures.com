import type Stripe from "stripe"
import { abandonSponsorship, completeSponsorship, stripe } from "@/lib/sponsors/server"

// Stripe's word that a payment went through, or that a checkout was abandoned. The signature is checked against the raw body, so the body is read as
// text and never parsed first. A demo sponsorship is completed idempotently (convex/sponsors.ts `complete`), so a
// repeated event changes nothing. Public: it carries no Clerk session, and proxy.ts protects no route.
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  const signature = request.headers.get("stripe-signature")
  if (!secret || !signature) return new Response("Not configured", { status: 400 })

  let event: Stripe.Event
  try {
    event = stripe().webhooks.constructEvent(await request.text(), signature, secret)
  } catch (error) {
    console.error("stripe: webhook signature failed:", error)
    return new Response("Bad signature", { status: 400 })
  }

  try {
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      await completeSponsorship(event.data.object)
    } else if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
      await abandonSponsorship(event.data.object)
    }
  } catch (error) {
    // A 500 asks Stripe to send it again later.
    console.error(`stripe: ${event.type} ${event.id} failed:`, error)
    return new Response("Failed", { status: 500 })
  }
  return Response.json({ received: true })
}
