"use server"

import { auth } from "@clerk/nextjs/server"
import { headers } from "next/headers"
import { verifyCaptcha } from "@/app/_actions/verifyCaptcha"
import { api } from "@/convex/_generated/api"
import { convex } from "@/lib/convex/server"
import { serverSecret } from "@/lib/convex/server-secret"
import { checkProfile, usd, budgetUsdOf, validAmount } from "@/lib/sponsors/math"
import { SPONSOR_KIND, stripe } from "@/lib/sponsors/server"

// Starts a demo sponsorship: checks what the sponsor wrote, asks a guest to pass reCAPTCHA, opens a Stripe Checkout
// Session, and keeps the sponsor's words in Convex until the webhook (app/api/stripe/webhook) says it is paid.
export async function startSponsorship(input: { cents: number; displayName?: string; url?: string; message?: string; anonymous?: boolean; captchaToken?: string }) {
  if (!validAmount(input.cents)) return { error: "Choose $5 or more, in whole cents." }
  const checked = checkProfile(input)
  if (!checked.ok) return { error: checked.error }
  const { profile } = checked

  const { userId } = await auth()
  if (!userId) {
    if (!input.captchaToken) return { error: "Please complete the reCAPTCHA check, or sign in." }
    try {
      await verifyCaptcha(input.captchaToken)
    } catch {
      return { error: "The reCAPTCHA check failed. Please try it again." }
    }
  }

  const host = (await headers()).get("host")
  const origin = (process.env.NEXT_PUBLIC_APP_URL ?? (host ? `${host.startsWith("localhost") ? "http" : "https"}://${host}` : "https://d20adventures.com")).replace(/\/$/, "")
  try {
    const session = await stripe().checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: input.cents,
            product_data: {
              name: "D20 Adventures Demo Sponsorship",
              description: `Funds about ${usd(budgetUsdOf(input.cents))} of free demo play. The rest supports running and building D20 Adventures.`,
            },
          },
        },
      ],
      metadata: { kind: SPONSOR_KIND },
      payment_intent_data: { metadata: { kind: SPONSOR_KIND } },
      ...(userId && { client_reference_id: userId }),
      success_url: `${origin}/sponsors?thanks=1`,
      cancel_url: `${origin}/sponsors`,
    })
    if (!session.url) return { error: "Stripe did not open a checkout. Please try again." }
    await convex.mutation(api.sponsors.begin, {
      secret: serverSecret(),
      stripeSessionId: session.id,
      paidCents: input.cents,
      ...(userId && { userId }),
      ...profile,
    })
    return { url: session.url }
  } catch (error) {
    console.error("sponsors: checkout could not start:", error)
    return { error: "Checkout could not start. Please try again in a moment." }
  }
}
