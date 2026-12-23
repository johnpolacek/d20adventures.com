import type { Metadata } from "next"
import Link from "next/link"
import type { ReactNode } from "react"
import { Button } from "@d20/ui/button"
import { Camera, ChevronDown, Compass, Dices, Eye, Gamepad2, MessageSquare, Sparkles, Users } from "@d20/ui/pen-icons"
import { Heading } from "@d20/ui/typography/heading"
import { textShadow, textShadowSpreadLight } from "@d20/ui/typography/styles"
import { share } from "@/lib/share"
import "@/components/views/home.css"

const hairline = "h-px w-full bg-gradient-to-r from-accent-200/0 via-accent-200/40 to-accent-200/0"
const label = "font-display text-xs font-bold tracking-label text-accent-200/80 uppercase sm:text-sm"
const prose = "font-serif text-base leading-relaxed text-white/80 sm:text-lg"
const link = "text-white underline decoration-accent-200/40 underline-offset-4 transition-[color,opacity] duration-150 hover:text-accent-200 active:opacity-70"

export const metadata: Metadata = share({
  title: "Play in VR",
  cardTitle: "Play D20 Adventures in VR",
  path: "/vr",
  description: "Step inside D20 Adventures in VR straight from your headset’s WebXR browser — comfort-first camera, free movement, voice actions, and seamless VR scene transitions.",
  image: {
    url: "/images/vr/vr-forest-board.webp",
    width: 1304,
    height: 720,
    alt: "Floating tabbed VR gameplay panel inside D20 Adventures",
  },
})

const features: { icon: ReactNode; title: string; text: string }[] = [
  {
    icon: <Eye className="size-6" />,
    title: "Stay Put by Default",
    text: "Watch creatures step into the clearing and fights unfold with your own head — without the camera cutting away. Switch to Follow Director Cuts anytime.",
  },
  {
    icon: <Compass className="size-6" />,
    title: "Walk Freely Around the Set",
    text: "Use the left thumbstick to glide across the ground plane and inspect the pier, tavern, or forest from any angle, with 30° snap-turns on the right stick.",
  },
  {
    icon: <Sparkles className="size-6" />,
    title: "Drop-Away UI & Wrist Glance",
    text: "The floating panel glides out of sight while you watch. Raise your left wrist like a smartwatch or press Grip to summon it back with a haptic pulse.",
  },
  {
    icon: <Camera className="size-6" />,
    title: "Seamless Scene Transitions",
    text: "Moving to a new 3D encounter keeps you inside VR in a calm, candlelit Loading Sanctuary while the next set builds — no getting kicked back to the browser.",
  },
  {
    icon: <MessageSquare className="size-6" />,
    title: "Voice Actions & Table Chat",
    text: "Speak custom actions or chat with your party via push-to-talk instead of typing on a VR keyboard, or pick from the Game Master’s suggested moves.",
  },
  {
    icon: <Users className="size-6" />,
    title: "Solo Demo or Hosted Tables",
    text: "Play The Midnight Summons solo, or join a friend’s hosted Covert Cargo table with live narrator audio, teammate Listen In, and conversation stance votes.",
  },
]

const steps = [
  "Open the web browser on any WebXR headset (Meta Quest, Pico, PCVR, or Vision Pro) — no app store download required.",
  "Visit d20adventures.com/vr/demo for the solo demo, or open your host’s invite link.",
  "Wait for the 3D stage to load, then tap Enter VR in the top-right bar.",
]

const controls: { input: string; action: string }[] = [
  { input: "Right Trigger", action: "Click buttons on the floating board, or point at figures and hotspots in the 3D scene" },
  { input: "Left Thumbstick", action: "Walk freely around the scene along the ground" },
  { input: "Right Thumbstick (L / R)", action: "Snap-turn 30 degrees" },
  { input: "Right Thumbstick (Up / Down)", action: "Cycle through named scene viewpoints" },
  { input: "A or X", action: "Confirm the primary action (Continue narration, Roll d20, Send)" },
  { input: "B or Y", action: "Jump to the director’s current shot on demand" },
  { input: "Grip / Left-Wrist Glance", action: "Hide or summon (and re-center) the floating panel" },
]

export default function VRPage() {
  return (
    <div className="home">
      {/* Full-bleed atmospheric hero matching the homepage */}
      <div className="relative flex min-h-[max(82svh,34rem)] flex-col justify-end overflow-hidden bg-[#010104]">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <img
            src="/images/vr/vr-forest-board.webp"
            alt=""
            className="h-full w-full object-cover object-center opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#010104]/80 via-[#010104]/45 to-[#010104]" />
          <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#010104] via-[#010104]/80 to-transparent" />
        </div>

        <div className="relative z-10 mx-auto flex max-w-4xl flex-col items-center px-6 pt-28 pb-12 text-center sm:pt-36 sm:pb-16">
          <p className={`${label} fade-in`}>WebXR · Any VR Headset Browser</p>
          <h1
            className="mt-3 font-display text-4xl tracking-tight text-white sm:text-6xl lg:text-7xl fade-in delay-100"
            style={textShadowSpreadLight}
          >
            Step Inside the Stage
          </h1>
          <p
            className="mt-4 max-w-2xl font-serif text-base leading-relaxed text-white/90 text-balance sm:text-xl fade-in delay-[180ms]"
            style={textShadow}
          >
            Play D20 Adventures in VR straight from your headset’s browser. Walk around the 3D set, watch the Owlbear emerge, roll d20s, and speak your hero’s actions aloud.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-5 fade-in delay-[260ms]">
            <Button variant="epic" render={<Link href="/vr/demo" />}>
              Play the VR Demo
            </Button>
            <Button variant="ring" render={<Link href="/hosting" />}>
              Host a VR Table
            </Button>
          </div>
          <a
            href="#how-it-works"
            aria-label="How VR Works"
            className="mt-8 flex size-10 items-center justify-center rounded-full text-white/70 transition-[color,opacity] duration-150 hover:text-white active:opacity-70"
          >
            <ChevronDown className="size-6" />
          </a>
        </div>
      </div>

      {/* Main dark theatrical ground matching HomeIntro */}
      <div className="home-ground">
        {/* Live In-Headset Showcase */}
        <section id="how-it-works" aria-labelledby="vr-overview-heading" className="container mx-auto max-w-5xl scroll-mt-20 px-6 pt-6 pb-16 sm:pt-10 sm:pb-24">
          <div className="mx-auto max-w-3xl text-center">
            <p className={label}>Built for Comfort</p>
            <Heading variant="h1" as="h2" id="vr-overview-heading" className="home-heading mt-3 text-3xl sm:text-5xl">
              Your Tabletop, Life-Sized
            </Heading>
            <p className={`${prose} mt-5`}>
              No app store download and no flat-screen camera cuts that make you dizzy. Stand inside the scene, look around freely, and summon the tabbed gameplay board only when you need it.
            </p>
          </div>

          <div className="mt-12 grid gap-8 lg:grid-cols-2">
            <figure className="overflow-hidden rounded-lg border border-accent-200/20 bg-black/60 shadow-float">
              <img
                src="/images/vr/vr-forest-board.webp"
                alt="Floating tabbed VR gameplay panel inside the Owlbear Forest encounter"
                width={1304}
                height={720}
                className="aspect-video w-full object-cover"
              />
              <figcaption className="border-t border-white/10 px-5 py-3.5 font-sans text-sm text-white/70">
                <strong className="font-display text-xs tracking-label text-accent-200 uppercase">Play Tab</strong> — Narration, suggested actions, voice input, target picking, and d20 rolls floating in front of the Owlbear Forest.
              </figcaption>
            </figure>

            <figure className="overflow-hidden rounded-lg border border-accent-200/20 bg-black/60 shadow-float">
              <img
                src="/images/vr/vr-cellar-controls.webp"
                alt="VR Controls tab showing Stay Put camera mode and headset settings in the Wine Cellar"
                width={1304}
                height={720}
                className="aspect-video w-full object-cover"
              />
              <figcaption className="border-t border-white/10 px-5 py-3.5 font-sans text-sm text-white/70">
                <strong className="font-display text-xs tracking-label text-accent-200 uppercase">Controls Tab</strong> — Switch between Stay Put and Director Cuts, toggle narrator voice, or jump to any viewpoint.
              </figcaption>
            </figure>
          </div>

          <ul className="mt-16 grid gap-x-12 gap-y-10 sm:mt-20 sm:grid-cols-2">
            {features.map((f) => (
              <li key={f.title} className="flex gap-4 sm:gap-5">
                <span aria-hidden className="mt-0.5 flex size-12 shrink-0 items-center justify-center rounded-full border border-accent-200/40 bg-accent-200/5 text-accent-200">
                  {f.icon}
                </span>
                <div>
                  <Heading variant="h3">{f.title}</Heading>
                  <p className={`${prose} mt-2`}>{f.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* Quick Start & Controls */}
        <section aria-labelledby="vr-controls-heading" className="container mx-auto max-w-5xl px-6 pb-16 sm:pb-24">
          <div className={hairline} />
          <div className="mt-14 grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            <div>
              <p className={label}>Quick Start</p>
              <Heading variant="h2" id="vr-controls-heading" className="home-heading mt-2">
                In the Headset in Seconds
              </Heading>
              <p className={`${prose} mt-4`}>
                Both the solo demo and hosted adventures like Covert Cargo run over standard WebXR in any VR headset browser — no separate app to install.
              </p>
              <ol className="mt-7 space-y-4">
                {steps.map((text, i) => (
                  <li key={text} className="flex items-baseline gap-4">
                    <span aria-hidden className="flex size-8 shrink-0 items-center justify-center self-start rounded-full border border-accent-200/40 bg-accent-200/5 font-display text-sm text-accent-200">
                      {i + 1}
                    </span>
                    <span className="font-serif text-base leading-relaxed text-white/80">{text}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-6 font-sans text-sm text-white/60">
                Shortcut for headset browsers:{" "}
                <Link href="/vr/demo" className={link}>
                  d20adventures.com/vr/demo
                </Link>
              </p>
            </div>

            <div className="rounded-lg border border-accent-200/20 bg-white/[0.03] p-6 sm:p-7">
              <div className="flex items-center gap-3">
                <Gamepad2 className="size-5 text-accent-200" aria-hidden />
                <Heading variant="h3" as="h3">
                  VR Controller Guide
                </Heading>
              </div>
              <dl className="mt-5 divide-y divide-white/10">
                {controls.map((c) => (
                  <div key={c.input} className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
                    <dt className="font-mono text-xs tracking-wide text-accent-200 uppercase sm:pt-0.5">{c.input}</dt>
                    <dd className="font-serif text-sm leading-relaxed text-white/80 sm:text-base">{c.action}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {/* Bottom CTA matching HomeIntro */}
        <section aria-labelledby="vr-cta-heading" className="container mx-auto max-w-3xl px-6 pb-20 text-center sm:pb-28">
          <div className={hairline} />
          <div className="mt-12 inline-flex size-12 items-center justify-center rounded-full border border-accent-200/40 bg-accent-200/5 text-accent-200 sm:mt-16">
            <Dices className="size-6" aria-hidden />
          </div>
          <Heading variant="h2" id="vr-cta-heading" className="home-heading mt-4">
            Ready to Step Inside?
          </Heading>
          <p className={`${prose} mx-auto mt-4 max-w-xl`}>
            Open{" "}
            <Link href="/vr/demo" className={link}>
              /vr/demo
            </Link>{" "}
            in your VR headset’s browser, or invite friends to join your hosted table from their headsets.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-5 sm:flex-row sm:gap-6">
            <Button variant="epic" render={<Link href="/vr/demo" />}>
              Play the VR Demo
            </Button>
            <Button variant="ring" render={<Link href="/hosting" />}>
              How Hosting Works
            </Button>
          </div>
        </section>
      </div>
    </div>
  )
}
