import { SignInButton, SignUpButton } from "@clerk/nextjs"
import { auth } from "@clerk/nextjs/server"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Button } from "@d20/ui/button"
import Image from "@d20/ui/native-image"
import { Heading } from "@d20/ui/typography/heading"
import { served } from "@/lib/served"
import { cn } from "@/lib/utils"

// The stage's panel and the small label over its title, as /desktop/link wears them. They are written out here because
// @d20/ui/stage/hud is a client module, and a server page cannot read its strings.
const eyebrow = "font-sans text-4xs font-medium uppercase tracking-label text-accent"
const panel = "stage-grain rounded-md border border-foreground/25 bg-panel/95 shadow-[0_20px_50px_#0006,inset_0_1px_0_#f0d6b214,inset_0_0_60px_#0000004d] backdrop-blur-xl"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Sign In | D20 Adventures", robots: { index: false } }

// Where a page for players sends a visitor who is signed out: a player's page, a game in play. It asks them to sign
// in and then takes them on to where they were going. Sign-in itself is Clerk's window, as everywhere on the site.

/** A path on this site, or home. An address from the query string may be anyone's, so nothing else is followed. */
function onSite(target: unknown): string {
  return typeof target === "string" && target.startsWith("/") && !target.startsWith("//") && !target.includes("\\") ? target : "/"
}

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ redirect_url?: string | string[] }> }) {
  const to = onSite((await searchParams).redirect_url)
  const { userId } = await auth()
  if (userId) redirect(to)

  return (
    <section className="relative grid min-h-screen place-items-center overflow-hidden px-4 pt-28 pb-16">
      <Image fill src={served("/stage/covers/welcome-to-kordavos.jpg")} alt="" className="scale-105 object-cover blur-[2px]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,#0008,#000d_70%)]" />
      <div className={cn(panel, "enter-rise relative w-full max-w-md px-8 py-9 text-center text-foreground")}>
        <div className={eyebrow}>D20 Adventures</div>
        <Heading variant="h2" as="h1" className="mt-3">
          Sign In to Continue
        </Heading>
        <div className="mx-auto mt-5 mb-7 h-px w-32 bg-gradient-to-r from-transparent via-accent/80 to-transparent" />
        <p className="font-serif text-foreground/85">This page is for players. Sign in, or make a free account, and you’ll go right on to it.</p>
        <div className="mt-7 flex flex-col items-center gap-4">
          <SignInButton mode="modal" forceRedirectUrl={to} signUpForceRedirectUrl={to}>
            <Button variant="epic">Sign In</Button>
          </SignInButton>
          <SignUpButton mode="modal" forceRedirectUrl={to} signInForceRedirectUrl={to}>
            <Button variant="caps" size="sm">
              Create an Account
            </Button>
          </SignUpButton>
        </div>
      </div>
    </section>
  )
}
