"use client"

import { useState } from "react"
import Link from "next/link"
import { Badge } from "@d20/ui/badge"
import { Button } from "@d20/ui/button"
import { cardVariants } from "@d20/ui/card"
import { D20Icon } from "@d20/ui/icons"
import { ArrowRight, Check, Copy, ExternalLink, Shield, Sparkles, Swords } from "@d20/ui/pen-icons"
import { Rule, SectionPlate, siteLabel } from "@d20/ui/site"
import { BrassRule } from "@d20/ui/stage/frame"
import { eyebrow, inset, panel } from "@d20/ui/stage/hud"
import { toast } from "@d20/ui/toast"
import { Heading } from "@d20/ui/typography/heading"
import { cn } from "@/lib/utils"

const REPO = "https://github.com/johnpolacek/d20adventures.com"

type SurfaceKey = "game" | "ledger" | "shared"

const SURFACES: Record<
  SurfaceKey,
  {
    label: string
    href: string
    eyebrow: string
    title: string
    body: string
    cta: string
  }
> = {
  game: {
    label: "Game",
    href: "/ui/d20",
    eyebrow: "Dark Stage · Brass & Black Kit",
    title: "Stage Chrome & Combat HUD",
    body: "Dark brass-framed panels, upright portraits, live hit-odds Examine cards, Tactics Lens, Action Dock, and zero-shift loading buttons built on @ui-sdk/react.",
    cta: "Open Game tab on /ui/d20",
  },
  ledger: {
    label: "Ledger",
    href: "/ui/d20?look=ledger",
    eyebrow: "Parchment & Walnut Ink",
    title: "Ledger & Quest Board",
    body: "Warm parchment and dark walnut ink for Updates, docs, Admin, the Asset Library, and D20 Bench, so non-game pages never drift into generic SaaS cards.",
    cta: "Open Ledger tab on /ui/d20",
  },
  shared: {
    label: "Shared",
    href: "/ui/d20?look=shared",
    eyebrow: "22 UI SDK Modules · 95 Pen Icons",
    title: "Top-Layer Popups & Pen Icons",
    body: "Browser top-layer dialogs, tooltips, and menus over Three.js with zero z-index fights, plus 95 Lucide icons redrawn with a pen script and checked in CI.",
    cta: "Open Shared tab on /ui/d20",
  },
}

const PROMPTS = [
  {
    num: "01",
    title: "Get Started",
    note: "Scaffolds packages/ui on @ui-sdk/react, @layer ui-sdk, check-imports.mjs, and a live /ui catalog.",
    text: "Copy the UI architecture from github.com/johnpolacek/d20adventures.com (packages/ui, DESIGN.md, and app/ui/showcase.tsx). Create a plain-React packages/ui on @ui-sdk/react with @layer ui-sdk, a check-imports boundary script, and a live /ui catalog split into Game, Ledger, and Shared tabs.",
  },
  {
    num: "02",
    title: "Restyle for Your Game",
    note: "Swaps tokens, fonts, and the HUD frame for any genre while keeping UI SDK primitives intact.",
    text: "Restyle packages/ui and DESIGN.md for a [sci-fi / cozy / noir] game. Replace the color tokens, fonts, and stage chrome frame in packages/ui/src/stage/hud.tsx, keep all @ui-sdk/react wrappers and top-layer popups intact, and update /ui so every tile reflects the new theme.",
  },
  {
    num: "03",
    title: "Add a HUD Widget",
    note: "Builds a new HUD panel with the frame kit and adds an interactive tile on /ui outside the 3D scene.",
    text: "Build a [Inventory / Dialogue / Minimap] HUD widget in packages/ui/src/stage/ using our frame kit and @ui-sdk/react wrappers (no raw HTML inputs or hand-built popups, loadingLabel on async actions). Add an interactive tile for it on /ui with sample game state so we can test it outside the 3D scene.",
  },
  {
    num: "04",
    title: "Explore Layouts First",
    note: "Generates 3 side-by-side plain HTML takes in lab/ before editing React components.",
    text: "Before editing any React components, create 3 distinct standalone HTML layout takes for [screen name] in lab/[slug]-designs/ using our DESIGN.md tokens, plus an index.html comparing them side by side so I can pick one by eye.",
  },
] as const

const KEY_FILES = [
  {
    name: "DESIGN.md",
    href: `${REPO}/blob/main/DESIGN.md`,
    role: "Surface rules, typography scale, color roles, Stage Chrome kit, and anti-patterns your agent reads first.",
  },
  {
    name: "packages/ui/AGENTS.md",
    href: `${REPO}/blob/main/packages/ui/AGENTS.md`,
    role: "UI SDK conventions: @layer ui-sdk, render={<a />}, top-layer popups, and zero-shift loading buttons.",
  },
  {
    name: "packages/ui/scripts/check-imports.mjs",
    href: `${REPO}/blob/main/packages/ui/scripts/check-imports.mjs`,
    role: "24-line build guard that fails web and desktop builds if packages/ui imports Next, Clerk, Convex, or @/.",
  },
  {
    name: "scripts/icons-draw.ts",
    href: `${REPO}/blob/main/scripts/icons-draw.ts`,
    role: "Redraws Lucide icons with Ledger’s pen stroke, paired with pnpm icons:check to keep the catalog honest in CI.",
  },
] as const

export function Starter() {
  const [surface, setSurface] = useState<SurfaceKey>("game")
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const active = SURFACES[surface]

  const copyPrompt = async (num: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(num)
      toast.success("Prompt copied")
      setTimeout(() => setCopiedId((prev) => (prev === num ? null : prev)), 1600)
    } catch {
      toast.error("Could not copy to clipboard")
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pt-24 pb-20">
      {/* Split Hero */}
      <section className="grid items-start gap-10 lg:grid-cols-[1.15fr_1fr]">
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-2.5">
            <D20Icon className="size-4 text-accent-300" aria-hidden="true" />
            <span className={eyebrow}>Open-Source Game UI Architecture · Built on UI SDK</span>
          </div>
          <Heading variant="h1" as="h1" className="text-balance">
            One UI System for Your Game, Docs, and Tools
          </Heading>
          <p className="max-w-xl font-serif text-base leading-relaxed text-white/80">
            Copy our plain-React package pattern built on Vercel’s{" "}
            <a href="https://ui-sdk.dev/docs" target="_blank" rel="noreferrer" className="text-accent-300 underline decoration-accent-300/40 underline-offset-4 hover:text-accent-200">
              UI SDK
            </a>
            . Run a dark 3D stage HUD, warm parchment docs and desks, and browser top-layer popups from one codebase, and test every HUD widget live outside the 3D scene.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <Button variant="epic" size="default" render={<Link href="/ui/d20" />}>
              Open /ui/d20
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
            <Button variant="ring" size="default" render={<a href={`${REPO}/tree/main/packages/ui`} target="_blank" rel="noreferrer" />}>
              Browse packages/ui
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {/* Live Surface Switcher in Stage Panel */}
        <div className={cn(panel, "overflow-hidden")}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brass/25 bg-black/40 px-4 py-3">
            <span className={siteLabel}>Live Surface Preview</span>
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Surface preview">
              {(["game", "ledger", "shared"] as const).map((key) => (
                <Button
                  key={key}
                  type="button"
                  size="xs"
                  variant="outline"
                  active={surface === key}
                  role="tab"
                  aria-selected={surface === key}
                  onClick={() => setSurface(key)}
                >
                  {SURFACES[key].label}
                </Button>
              ))}
            </div>
          </div>

          <div
            className={cn(
              "p-6 transition-colors duration-200",
              surface === "ledger" ? "bg-[#fff7eb] text-[#2f1000]" : surface === "shared" ? "bg-[#111014] text-white" : "bg-[#080706] text-white"
            )}
          >
            {surface === "game" && (
              <div className={cn(inset, "flex flex-col gap-3 p-4")}>
                <div className="flex items-center justify-between gap-2">
                  <span className={eyebrow}>{active.eyebrow}</span>
                  <Badge variant="outline" className="border-brass/40 text-accent-300">
                    <Swords className="mr-1 size-3" aria-hidden="true" />
                    60% Hit
                  </Badge>
                </div>
                <h2 className="font-display text-lg font-bold text-accent-300">{active.title}</h2>
                <p className="text-sm leading-relaxed text-white/75">{active.body}</p>
                <BrassRule className="my-1" />
                <div className="flex items-center justify-between">
                  <span className="font-mono text-2xs uppercase tracking-label text-white/50">Three.js + Tauri + WebXR</span>
                  <Link href={active.href} className="inline-flex items-center gap-1.5 font-mono text-2xs uppercase tracking-label text-accent-300 hover:text-accent-200">
                    {active.cta}
                    <ArrowRight className="size-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            )}

            {surface === "ledger" && (
              <div className="flex flex-col gap-3 rounded-sm border border-[#b7832c]/50 bg-[#f8eee0] p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-4xs uppercase tracking-label text-[#7a5c3d]">{active.eyebrow}</span>
                  <span className="bg-[#7a1f1c] px-2 py-0.5 font-display text-4xs tracking-wide text-[#fff7eb]">QUEST BOARD</span>
                </div>
                <h2 className="font-display text-lg font-semibold text-[#2f1000]">{active.title}</h2>
                <p className="font-serif text-sm leading-relaxed text-[#4a2800]">{active.body}</p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-[#4a2800]/15 pt-3">
                  <span className="font-mono text-2xs uppercase tracking-label text-[#7a5c3d]">Parchment + Walnut</span>
                  <Link href={active.href} className="inline-flex shrink-0 items-center gap-1.5 font-mono text-2xs uppercase tracking-label text-[#2b4a7e] hover:underline">
                    {active.cta}
                    <ArrowRight className="size-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            )}

            {surface === "shared" && (
              <div className={cn(inset, "flex flex-col gap-3 p-4")}>
                <div className="flex items-center justify-between gap-2">
                  <span className={eyebrow}>{active.eyebrow}</span>
                  <div className="flex items-center gap-2 text-accent-300">
                    <Shield className="size-4" aria-hidden="true" />
                    <Swords className="size-4" aria-hidden="true" />
                    <Sparkles className="size-4" aria-hidden="true" />
                  </div>
                </div>
                <h2 className="font-display text-lg font-bold text-white">{active.title}</h2>
                <p className="text-sm leading-relaxed text-white/75">{active.body}</p>
                <BrassRule className="my-1" />
                <div className="flex items-center justify-between">
                  <span className="font-mono text-2xs uppercase tracking-label text-white/50">No Portals · @layer ui-sdk</span>
                  <Link href={active.href} className="inline-flex items-center gap-1.5 font-mono text-2xs uppercase tracking-label text-accent-300 hover:text-accent-200">
                    {active.cta}
                    <ArrowRight className="size-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Agent Prompt Playbook */}
      <section className="mt-20">
        <SectionPlate>Agent Prompt Playbook</SectionPlate>
        <Rule />
        <p className="mt-4 max-w-2xl font-serif text-sm text-white/70">
          Copy-and-adapt starter prompts for your coding agent. Point it at our repo to scaffold the package, restyle it for your game’s genre, add a HUD widget, or sketch HTML layouts before writing React.
        </p>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {PROMPTS.map((prompt) => {
            const copied = copiedId === prompt.num
            return (
              <article key={prompt.num} className={cn(cardVariants({ variant: "quiet" }), "flex flex-col gap-3 p-5")}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className={eyebrow}>{prompt.num}</span>
                    <h2 className="mt-0.5 font-display text-base font-bold text-white">{prompt.title}</h2>
                  </div>
                  <Button type="button" variant="outline" size="xs" onClick={() => copyPrompt(prompt.num, prompt.text)}>
                    {copied ? <Check className="size-3.5 text-emerald-300" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
                    {copied ? "Copied" : "Copy"}
                  </Button>
                </div>
                <p className="text-xs leading-relaxed text-white/60">{prompt.note}</p>
                <pre className={cn(inset, "m-0 flex-1 overflow-x-auto p-3.5 font-mono text-xs leading-relaxed whitespace-pre-wrap text-white/90")}>{prompt.text}</pre>
              </article>
            )
          })}
        </div>
      </section>

      {/* Live Catalogs & Variations */}
      <section className="mt-20">
        <SectionPlate>Live Catalogs &amp; Variations</SectionPlate>
        <Rule />
        <p className="mt-4 max-w-2xl font-serif text-sm text-white/70">
          Explore our production D20 Adventures catalog now. We’re also spinning up theme variations from Prompt 02 to test the starter kit across different genres.
        </p>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <div className={cn(panel, "flex flex-col gap-3 p-5")}>
            <div className="flex items-center justify-between gap-2">
              <span className={eyebrow}>Live · /ui/d20</span>
              <Badge>Production</Badge>
            </div>
            <h3 className="font-display text-lg font-bold text-accent-300">D20 Adventures</h3>
            <p className="flex-1 text-sm leading-relaxed text-white/75">
              The full tabletop fantasy catalog: interactive HUD widgets with live 5E engine math, Ledger parchment pages, Quest Board, and 95 pen-drawn icons.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button variant="primary" size="xs" render={<Link href="/ui/d20" />}>
                Game
              </Button>
              <Button variant="outline" size="xs" render={<Link href="/ui/d20?look=ledger" />}>
                Ledger
              </Button>
              <Button variant="outline" size="xs" render={<Link href="/ui/d20?look=shared" />}>
                Shared
              </Button>
            </div>
          </div>

          <div className={cn(cardVariants({ variant: "quiet" }), "flex flex-col gap-3 p-5")}>
            <div className="flex items-center justify-between gap-2">
              <span className={siteLabel}>Variation · Next</span>
              <Badge variant="outline">Prompt 02 Test</Badge>
            </div>
            <h3 className="font-display text-lg font-bold text-white/90">Genre Variations</h3>
            <p className="flex-1 text-sm leading-relaxed text-white/65">
              Upcoming side-by-side catalogs (sci-fi, noir, cozy) generated by running Prompt 02 against this same UI SDK architecture to verify how cleanly it adapts.
            </p>
            <span className="pt-2 font-mono text-2xs uppercase tracking-label text-white/40">Coming soon</span>
          </div>

          <div className={cn(cardVariants({ variant: "quiet" }), "flex flex-col gap-3 p-5")}>
            <div className="flex items-center justify-between gap-2">
              <span className={siteLabel}>Workflow · /designs</span>
              <Badge variant="outline">23 Explorations</Badge>
            </div>
            <h3 className="font-display text-lg font-bold text-white/90">Design Explorations</h3>
            <p className="flex-1 text-sm leading-relaxed text-white/65">
              Before a screen changes, we lay 3+ plain HTML takes side by side and pick with our eyes. Winners land in the catalog and cascade to web, desktop, and VR.
            </p>
            <div className="pt-2">
              <Button variant="outline" size="xs" render={<Link href="/designs" />}>
                Browse /designs
                <ArrowRight className="size-3" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Key Files & Guardrails */}
      <section className="mt-20">
        <SectionPlate>Under the Hood</SectionPlate>
        <Rule />
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {KEY_FILES.map((file) => (
            <a
              key={file.name}
              href={file.href}
              target="_blank"
              rel="noreferrer"
              className={cn(
                cardVariants({ variant: "quiet" }),
                "group flex flex-col gap-2 p-5 transition-colors hover:border-brass/50"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <code className="font-mono text-xs text-accent-300 group-hover:text-accent-200">{file.name}</code>
                <ExternalLink className="size-3.5 text-white/40 group-hover:text-accent-300" aria-hidden="true" />
              </div>
              <p className="text-sm leading-relaxed text-white/70">{file.role}</p>
            </a>
          ))}
        </div>
      </section>
    </div>
  )
}
