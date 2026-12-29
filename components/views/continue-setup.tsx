"use client"

import { Button } from "@d20/ui/button"
import { panel } from "@d20/ui/stage/hud"
import { Heading } from "@d20/ui/typography/heading"
import Link from "next/link"
import { type ReactNode, useState } from "react"
import { emailNextAdventure } from "@/app/_actions/demo-next"
import { CopyBlock } from "@/components/copy-block"
import { tellStep } from "@/lib/demo-next/client"
import { nextPagePath } from "@/lib/demo-next/pages"
import type { DemoStep } from "@/lib/demo-next/steps"
import { useHandheld } from "@/lib/demo-next/use-handheld"
import { cn } from "@/lib/utils"

// How to go on with the story. On a computer everyone pastes one prompt, and their own AI tool sets up the rest, so
// someone without one gets a step to install it first. A phone or a tablet can join a game but never run one, so it
// sends the link on, asks a friend to host, or plays the combat demo now.

const RELEASE = "https://github.com/johnpolacek/d20adventures.com/releases/latest"
const link = "text-white underline decoration-accent-200/40 underline-offset-4 transition-colors duration-150 hover:text-accent-200"

type Props = { title: string; settingId: string; planId: string; prompt: string; signedIn: boolean; server: boolean }

export function ContinueSetup({ server, ...props }: Props) {
  const handheld = useHandheld(server)
  const tell = (step: DemoStep) => tellStep(props.settingId, props.planId, step)
  return (
    <section className={cn(panel, "relative mx-auto -mt-28 w-[calc(100%-2rem)] max-w-3xl px-5 py-8 sm:px-10")}>
      {handheld ? <OnPhone {...props} tell={tell} /> : <OnComputer {...props} tell={tell} />}
    </section>
  )
}

type View = Omit<Props, "server"> & { tell: (step: DemoStep) => void }

function OnComputer({ prompt, tell }: View) {
  const [tool, setTool] = useState(true)
  const steps: { title: string; body: ReactNode }[] = [
    ...(tool
      ? []
      : [
          {
            title: "Get an AI Tool",
            body: (
              <>
                It sets up the game, then runs it as your Game Master. Install{" "}
                <a href="https://claude.com/claude-code" target="_blank" rel="noreferrer" className={link}>
                  Claude Code
                </a>{" "}
                or{" "}
                <a href="https://developers.openai.com/codex/cli" target="_blank" rel="noreferrer" className={link}>
                  Codex
                </a>{" "}
                and sign in. A chat website can’t do this part.
              </>
            ),
          },
        ]),
    { title: "Copy This", body: <CopyBlock label="Prompt" text={prompt} className="mt-3" onCopied={() => tell("copy")} /> },
    { title: "Paste It Into Your AI Tool", body: "It checks your computer, sets up what’s missing and opens the app. Then it walks you through starting the game." },
  ]
  const choose = (has: boolean) => {
    setTool(has)
    if (!has && tool) tell("no-tool")
  }
  return (
    <>
      <Heading variant="h3" as="h2" className="text-center text-balance">
        Do You Have Claude Code or Codex?
      </Heading>
      <div role="group" aria-label="Do you have Claude Code or Codex?" className="mt-5 grid gap-3 sm:grid-cols-2">
        <Choice on={tool} onClick={() => choose(true)} title="Yes, or One Like Them" note="Grok, Antigravity or OpenCode work too" />
        <Choice on={!tool} onClick={() => choose(false)} title="Not Yet" note="One extra step to start" />
      </div>
      <ol className="mt-8 space-y-6">
        {steps.map((step, i) => (
          <li key={step.title} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-4">
            <span aria-hidden className="grid size-8 place-items-center rounded-full border border-brass bg-umber font-sans text-sm text-brass-pale">
              {i + 1}
            </span>
            <div>
              <Heading variant="h4" as="h3" className="leading-8">
                {step.title}
              </Heading>
              <div className="font-serif text-base leading-relaxed text-white/85">{step.body}</div>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-7 border-t border-brass/25 pt-4 text-center font-sans text-sm text-balance text-white/70">
        Rather do it yourself?{" "}
        <a href={RELEASE} target="_blank" rel="noreferrer" className={link} onClick={() => tell("download")}>
          Download the App
        </a>{" "}
        and{" "}
        <Link href="/hosting" className={link} onClick={() => tell("guide")}>
          Follow the Guide
        </Link>
      </p>
    </>
  )
}

function Choice({ on, title, note, onClick }: { on: boolean; title: string; note: string; onClick: () => void }) {
  return (
    <Button variant="outline" active={on} aria-pressed={on} onClick={onClick} className="h-auto min-h-16 flex-col gap-0.5 rounded-hud border-brass/40 px-3 py-3 whitespace-normal">
      <span className="block font-sans text-base font-semibold">{title}</span>
      <span className="block font-sans text-xs font-normal opacity-75">{note}</span>
    </Button>
  )
}

function OnPhone({ title, settingId, planId, signedIn, tell }: View) {
  const [sending, setSending] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [copied, setCopied] = useState(false)

  const email = async () => {
    setSending(true)
    const sent = await emailNextAdventure(settingId, planId).catch(() => ({ ok: false as const, error: "The email could not be sent. Try again in a minute." }))
    setNote(sent.ok ? { ok: true, text: "Sent. Open it on your computer." } : { ok: false, text: sent.error })
    setSending(false)
  }
  const ask = async () => {
    tell("share")
    const text = `I just finished The Midnight Summons in D20 Adventures. ${title} is next, and it needs someone with a computer to host. Want to run it for us?`
    const url = `${location.origin}/hosting`
    try {
      if (navigator.share) return await navigator.share({ text, url })
      await navigator.clipboard.writeText(`${text} ${url}`)
      setCopied(true)
    } catch {
      // Closing the share menu lands here too.
    }
  }

  return (
    <div className="text-center text-balance">
      <Heading variant="h3" as="h2">
        Next, on Your Computer
      </Heading>
      <p className="mt-3 font-serif text-base leading-relaxed text-white/90">{title} runs in an app for Mac, Windows and Linux. We’ll send you this page to open there.</p>
      {signedIn ? (
        <Button variant="epic" size="sm" className="mt-6" loading={sending} loadingLabel="Sending…" onClick={() => void email()}>
          Email Me the Link
        </Button>
      ) : (
        <Button variant="epic" size="sm" className="mt-6" render={<Link href={`/sign-in?redirect_url=${encodeURIComponent(nextPagePath(settingId, planId))}`} />}>
          Sign In to Email the Link
        </Button>
      )}
      <p aria-live="polite" className={cn("mt-4 font-sans text-sm", note ? (note.ok ? "text-roll-success" : "text-roll-failure") : "text-white/70")}>
        {note?.text ?? (signedIn ? "It goes to the email you signed in with." : "It goes to your account’s email.")}
      </p>

      <Other title="No Computer Handy?" text="A friend can host the game on theirs, and you can join from this phone.">
        <Button variant="outline" onClick={() => void ask()}>
          Ask a Friend to Host
        </Button>
        <p aria-live="polite" className={cn("mt-3 font-sans text-sm text-roll-success", !copied && "sr-only")}>
          {copied && "Message copied. Paste it to a friend."}
        </p>
      </Other>
      <Other title="Want to Play Now?" text="Lead four heroes through one big fight, right here.">
        <Button variant="outline" render={<Link href="/play/combat" />} onClick={() => tell("combat")}>
          Play the Combat Demo
        </Button>
      </Other>
    </div>
  )
}

function Other({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="mt-7 border-t border-brass/25 pt-6">
      <Heading variant="h4" as="h3">
        {title}
      </Heading>
      <p className="mt-1 mb-4 font-serif text-sm leading-relaxed text-white/85">{text}</p>
      {children}
    </div>
  )
}
