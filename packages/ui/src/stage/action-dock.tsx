"use client"

import { topics, type Question } from "@d20/gm-core/ask"
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react"
import { Button } from "../button"
import { ArrowUpRight, BookOpen, ChevronRight, Compass, Eye, MessageSquare, RotateCcw, Sparkles, X } from "../pen-icons"
import { Presence } from "../presence"
import { SpeechButton } from "../speech-button"
import { Textarea } from "../textarea"
import { Tip } from "../tooltip"
import { cn, staggered } from "../utils"
import { Portrait } from "./frame"
import { chip, chipLit, chipPress, Pill, well } from "./hud"
import type { CardCharacter, CardListenable, CardMode, CardOffer, PromptCardProps, RecentLine } from "./prompt-card"
import { standingWords } from "./standing"

// A brass line down the left of a column, fading at both ends.
const divider = "relative before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:w-px before:bg-linear-to-b before:from-transparent before:via-brass/55 before:to-transparent"

function Heading({ children }: { children: ReactNode }) {
  return (
    <h3 className="flex items-center gap-2 font-sans text-4xs font-semibold tracking-label text-brass-pale uppercase xl:text-3xs [&>svg]:text-brass">
      {children}
      <span aria-hidden className="relative h-px flex-1">
        <span className="brass-rule-start absolute inset-0 opacity-60" />
        <span className="absolute top-1/2 left-0 size-1.5 -translate-y-1/2 rotate-45 border border-brass bg-umber" />
      </span>
    </h3>
  )
}

function RecentStory({ lines, compact, review }: { lines: readonly RecentLine[]; compact: boolean; review?: () => void }) {
  const log = useRef<HTMLDivElement>(null)
  const visible = lines.slice(-4)
  const latest = visible.at(-1)?.text
  // Keep the closing paragraph in view when the dock appears and when the type wraps.
  // Editing a draft must never pull a reader away from a line they scrolled back to.
  useLayoutEffect(() => {
    const el = log.current!
    const bottom = () => {
      el.scrollTop = el.scrollHeight
    }
    bottom()
    const observer = new ResizeObserver(bottom)
    observer.observe(el.firstElementChild!)
    return () => observer.disconnect()
  }, [latest, lines.length, compact])
  return (
    <aside aria-label="Recent story" className={cn("min-w-0 self-center", compact ? "w-[28%]" : "w-[30%]")}>
      <div className="flex items-center gap-2 [&>h3]:flex-1">
        <Heading>
          <BookOpen className="size-4" />
          Recent story
        </Heading>
        {review && (
          <Button type="button" variant="plain" onClick={review} className="py-1 text-2xs text-soft-foreground hover:text-accent">
            Open Journal
          </Button>
        )}
      </div>
      <div
        ref={log}
        tabIndex={0}
        className={cn(
          "mt-1 overflow-y-auto overscroll-contain text-left font-serif text-soft-foreground [scrollbar-width:thin] focus-visible:outline-accent",
          compact ? "max-h-[28vh] text-2xs" : "max-h-[min(30vh,14rem)] text-sm [@media(min-width:1520px)_and_(min-height:900px)]:text-base"
        )}
      >
        <div className={cn("pr-2 leading-[1.45] [overflow-wrap:anywhere]", compact ? "space-y-1" : "space-y-1.5")}>
          {visible.map(({ text, speaker }, i) => (
            <div key={i} className="flex items-start gap-2.5 last:text-accent-soft">
              {speaker?.portrait && !compact && (
                <Portrait src={speaker.portrait} name={speaker.name} className="my-1 ml-0.5 h-8 w-[26px] p-px" initialsClass="text-4xs" />
              )}
              <p className={speaker ? "text-foreground italic" : undefined}>
                {speaker && (
                  <strong className="mr-2 font-sans text-4xs font-semibold tracking-label text-accent uppercase not-italic xl:text-3xs">{speaker.name}</strong>
                )}
                {text}
              </p>
            </div>
          ))}
        </div>
      </div>
    </aside>
  )
}

function HeroRing({
  party,
  actor,
  compact,
  onPick,
  listenable,
  onListen,
}: {
  party: CardCharacter[]
  actor: CardCharacter
  compact: boolean
  onPick: (id: string) => void
  listenable?: Record<string, CardListenable>
  onListen?: (id: string) => void
}) {
  const ring = (c: CardCharacter, big: boolean) => {
    const canListen = !big && Boolean(onListen && listenable?.[c.id])
    const listenInfo = canListen ? listenable?.[c.id] : undefined
    const first = c.name.split(" ")[0]
    const btn = (
      <Button
        variant="plain"
        key={c.id}
        type="button"
        onClick={() => onPick(c.id)}
        aria-label={c.standing ? `${c.name}, ${standingWords(c.standing)}` : c.name}
        aria-current={big || undefined}
        className={cn(
          "m-0 shrink-0 transition-[opacity,scale] duration-150 ease-snap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-95",
          !big && "opacity-65 hover:opacity-100"
        )}
      >
        <Portrait
          src={c.portrait}
          name={c.name}
          lit={big}
          className={big ? (compact ? "h-8 w-[26px] p-px" : "h-10 w-8") : cn("p-px", compact ? "h-6 w-5" : "h-7 w-[23px]")}
          initialsClass={big && !compact ? "text-xs" : "text-4xs"}
        />
      </Button>
    )
    if (!canListen) return btn
    return (
      <div key={c.id} className="relative shrink-0">
        {btn}
        <Tip label={listenInfo?.listening ? `Listening to ${first}` : `Listen in on ${first}${listenInfo?.label ? ` · ${listenInfo.label}` : ""}`}>
          <Button
            variant="plain"
            type="button"
            aria-label={`Listen in on ${c.name}`}
            aria-pressed={Boolean(listenInfo?.listening)}
            onClick={(e) => {
              e.stopPropagation()
              onListen?.(c.id)
            }}
            className={cn(
              "absolute -right-1 -bottom-1 grid place-items-center rounded-full border bg-panel/95 text-accent shadow-[0_2px_8px_#000c] transition-[transform,border-color,background-color] duration-150 ease-snap hover:scale-110 hover:border-accent hover:bg-accent/20 active:scale-95",
              listenInfo?.listening ? "border-accent bg-accent/25" : "border-accent/55",
              compact ? "h-4 w-4" : "h-5 w-5"
            )}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className={compact ? "h-2.5 w-2.5" : "h-3 w-3"}
            >
              <path d="M6 8.5a6.5 6.5 0 1 1 13 0c0 6-6 6-6 10a3.5 3.5 0 1 1-7 0" />
              <path d="M15 8.5a2.5 2.5 0 0 0-5 0v1a2 2 0 1 1 0 4" />
            </svg>
          </Button>
        </Tip>
      </div>
    )
  }
  return (
    <div className="flex min-w-0 shrink-0 items-center gap-2.5 pl-1">
      {ring(actor, true)}
      {party.length > 1 && (
        <div className="flex max-w-[14vw] gap-2.5 overflow-x-auto p-1.5 [scrollbar-width:thin]">
          {party.filter((c) => c.id !== actor.id).map((c) => ring(c, false))}
        </div>
      )}
    </div>
  )
}

function Questions({ ask, close, compact, open }: { ask: NonNullable<PromptCardProps["onAsk"]>; close: () => void; compact: boolean; open: boolean }) {
  const [draft, setDraft] = useState("")
  const [history, setHistory] = useState<{ question: string; answer: string }[]>([])
  const [pending, setPending] = useState("")
  const [failed, setFailed] = useState<Question | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const latest = useRef<HTMLDivElement>(null)
  const busy = useRef(false)
  useLayoutEffect(() => {
    if (open) field.current?.focus({ preventScroll: true })
  }, [open])
  useLayoutEffect(() => {
    // Show the beginning of a long answer, keeping older exchanges above it.
    const log = latest.current
    if (!open || !log) return
    const reveal = () => {
      const row = log.lastElementChild
      if (row instanceof HTMLElement) log.scrollTop = row.offsetTop
    }
    reveal()
    window.addEventListener("resize", reveal)
    return () => window.removeEventListener("resize", reveal)
  }, [open, history, pending, failed])

  const send = async (request: Question) => {
    if (busy.current || ("question" in request && !request.question)) return
    busy.current = true
    const question = "topic" in request ? topics[request.topic] : request.question
    setPending(question)
    setFailed(null)
    try {
      const answer = await ask(request)
      if (!answer.trim()) throw new Error()
      setHistory((rows) => [...rows.slice(-11), { question, answer }])
      if ("question" in request) setDraft((value) => (value.trim() === question ? "" : value))
    } catch {
      setFailed(request)
    } finally {
      busy.current = false
      setPending("")
    }
  }
  const submit = () => send({ question: draft.trim(), history: history.slice(-4) })
  if (!open) return null
  return (
    <aside
      aria-label="Private GM questions"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.nativeEvent.isComposing) {
          e.stopPropagation()
          close()
        }
      }}
      className={cn(
        divider,
        "min-w-0 self-center text-left",
        compact ? "w-[34%] pl-2 text-2xs" : "w-[32%] pl-[1.6vw] text-xs xl:text-sm"
      )}
    >
      <div className="flex items-center gap-2 [&>h3]:flex-1">
        <Heading>
          <MessageSquare className="size-4" />
          Ask the GM
        </Heading>
        <Button type="button" variant="plain" aria-label="Close Ask the GM" className="p-1 text-soft-foreground hover:text-accent" onClick={close}>
          <X className="size-4" />
        </Button>
      </div>
      <p className="mb-1.5 text-2xs text-soft-foreground">Private · Doesn’t use your turn</p>
      <div
        ref={latest}
        role="log"
        aria-label="Your questions and answers"
        tabIndex={0}
        className={cn(
          "relative overflow-y-auto overscroll-contain space-y-2 [scrollbar-width:thin] [overflow-wrap:anywhere]",
          compact ? "max-h-[20dvh]" : "max-h-[min(22dvh,13rem)]"
        )}
      >
        {history.map(({ question, answer }, i) => (
          <div key={i} className="space-y-1 pr-1">
            <p className="font-medium text-accent">{question}</p>
            <p className="font-serif leading-snug whitespace-pre-wrap text-foreground">{answer}</p>
          </div>
        ))}
        {pending && (
          <div role="status">
            <p className="text-accent">{pending}</p>Checking with the GM…
          </div>
        )}
        {failed && (
          <div role="alert">
            No answer yet.{" "}
            <Button type="button" variant="plain" className="text-accent underline" onClick={() => send(failed)}>
              Try again
            </Button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-1 py-1.5">
        {(Object.keys(topics) as (keyof typeof topics)[]).map((topic) => (
          <Button
            key={topic}
            variant="plain"
            type="button"
            disabled={!!pending}
            onClick={() => send({ topic })}
            className="rounded-hud border border-brass/35 bg-black/25 px-2 py-1 text-2xs capitalize text-accent-soft transition-colors duration-150 hover:border-accent focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"
          >
            {topic}
          </Button>
        ))}
      </div>
      <div className={cn(well, "flex items-end gap-1 p-1 focus-within:border-accent")}>
        <Textarea
          ref={field}
          plain
          rows={2}
          maxLength={600}
          value={draft}
          aria-label="Private question"
          placeholder={history.length ? "Ask a follow-up…" : "Would I need a check to…"}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              e.stopPropagation()
              if (!e.repeat) void submit()
            }
          }}
          className="min-w-0 flex-1 resize-none bg-transparent px-2 py-1 font-serif text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
        <SpeechButton field={field} value={draft} onChange={setDraft} disabled={!!pending} />
        <Button type="button" size="xs" disabled={!draft.trim() || !!pending} onClick={submit}>
          Ask
        </Button>
      </div>
    </aside>
  )
}

const spoken = new Intl.ListFormat("en", { type: "conjunction" })

// The ways on other heroes have chosen, one button each, and a way back to the reply box.
function Offer({ offer, compact, onOffer, onOwnWords }: { offer: CardOffer; compact: boolean; onOffer: (id: string) => void | Promise<void>; onOwnWords: () => void }) {
  const [chosen, setChosen] = useState<string | null>(null)
  return (
    <div className={cn("flex flex-wrap items-stretch", compact ? "gap-1.5" : "gap-2.5")}>
      {offer.options.map(({ id, with: heroes, way }, i) => (
        <Button
          key={id}
          variant="plain"
          type="button"
          disabled={chosen !== null}
          style={staggered(i)}
          onClick={() => {
            setChosen(id)
            // One that could not be sent can be tried again.
            void Promise.resolve(onOffer(id)).finally(() => setChosen(null))
          }}
          className={cn(
            "enter-rise stage-navy flex min-w-[min(100%,15rem)] flex-1 items-center rounded-hud border border-brass/45 text-left transition-[border-color,scale,opacity] duration-150 ease-snap not-disabled:hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent not-disabled:active:scale-[0.98]",
            chosen !== null && (chosen === id ? "border-accent" : "opacity-50"),
            compact ? "gap-2 px-2.5 py-1.5" : "gap-3 px-4 py-3"
          )}
        >
          <span aria-hidden="true" className="flex shrink-0 gap-1">
            {heroes.map((hero) => (
              <Portrait key={hero.id} src={hero.portrait} name={hero.name} className={compact ? "h-6 w-5 p-px" : "h-9 w-[30px]"} initialsClass="text-4xs" />
            ))}
          </span>
          <span className="min-w-0 flex-1">
            <span className={cn("block font-display text-accent", compact ? "text-2xs" : "text-sm xl:text-base")}>Go With {spoken.format(heroes.map((hero) => hero.name.split(" ")[0]!))}</span>
            <span className={cn("block font-serif text-foreground", compact ? "text-2xs" : "mt-0.5 text-xs xl:text-sm")}>{way}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-brass" />
        </Button>
      ))}
      <Button
        variant="plain"
        type="button"
        disabled={chosen !== null}
        style={staggered(offer.options.length)}
        onClick={onOwnWords}
        className={cn(
          "enter-rise shrink-0 self-center rounded-hud text-soft-foreground transition-colors duration-150 not-disabled:hover:text-accent focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50",
          compact ? "px-2 py-1.5 text-2xs" : "px-4 py-3 text-xs xl:text-sm"
        )}
      >
        Something Else…
      </Button>
    </div>
  )
}

type ActionProps = Pick<
  PromptCardProps,
  | "party"
  | "onPick"
  | "onListen"
  | "listenable"
  | "onReply"
  | "onAsk"
  | "onReviewStory"
  | "onSkip"
  | "demo"
  | "draft"
  | "onDraft"
  | "target"
  | "onClearTarget"
  | "votes"
  | "unworkable"
  | "onOffer"
  | "onOwnWords"
> & {
  actor: CardCharacter
  mode: Extract<CardMode, { kind: "hold" }>
  compact: boolean
}

export function ActionDock({
  mode,
  actor,
  party,
  compact,
  onReply,
  onAsk,
  onReviewStory,
  onSkip,
  onPick,
  listenable,
  onListen,
  votes,
  draft: draftProp,
  onDraft,
  target,
  onClearTarget,
  demo,
  unworkable,
  onOffer,
  onOwnWords,
}: ActionProps) {
  const [questionsOpen, setQuestionsOpen] = useState(false)
  const [ownDraft, setOwnDraft] = useState("")
  const draft = onDraft ? (draftProp ?? "") : ownDraft
  const setDraft = onDraft ?? setOwnDraft
  const box = useRef<HTMLTextAreaElement>(null)
  const { suggestions, recent } = mode
  // "Something Else" puts the offer away for the reply box, which then has the cursor.
  const [ownWords, setOwnWords] = useState(false)
  const offer = onOffer && !ownWords ? mode.offer : undefined
  useEffect(() => {
    if (ownWords) box.current?.focus({ preventScroll: true })
  }, [ownWords])
  const prompt = offer ? `Where does ${actor.name.split(" ")[0]} go?` : mode.prompt
  const [backup, setBackup] = useState<{ before: string; after: string } | null>(null)
  const choose = (text: string) => {
    if (draft !== text) setBackup({ before: backup?.after === draft ? backup.before : draft, after: text })
    setDraft(text)
    box.current?.focus()
  }
  // The spell a reply names that has no one here to work on, held until the player edits the reply or sends it anyway.
  const [asking, setAsking] = useState<{ draft: string; why: string } | null>(null)
  const warning = asking?.draft === draft ? asking.why : null
  const send = (anyway = false) => {
    const text = draft.trim()
    if (!text) return
    const said = text.toLowerCase()
    const named = anyway ? undefined : unworkable?.find((entry) => said.includes(entry.spell.toLowerCase()))
    if (named) return setAsking({ draft, why: named.why })
    setAsking(null)
    onReply(text)
  }
  return (
    <div
      className={cn(
        "mx-auto flex max-h-[65dvh] max-w-[2100px] items-start overflow-y-auto font-sans [scrollbar-width:thin]",
        compact ? "gap-2 px-3 py-1.5" : "gap-[1.7vw] px-[2.5vw] py-3 xl:py-4"
      )}
    >
      {!!recent?.length && <RecentStory lines={recent} compact={compact} review={onReviewStory} />}
      <div className="min-w-0 flex-1 self-center">
        <div className={cn("flex items-center gap-3", compact ? "mb-1.5" : "mb-2.5")}>
          <HeroRing party={party} actor={actor} compact={compact} onPick={onPick} listenable={listenable} onListen={onListen} />
          <h2
            className={cn(
              prompt.length <= 60 ? "font-display text-accent" : "font-serif text-foreground",
              compact ? "text-xs" : prompt.length <= 60 ? (questionsOpen ? "text-base xl:text-lg" : "text-lg xl:text-xl") : "text-sm"
            )}
          >
            {prompt}
          </h2>
          {onReviewStory && !recent?.length && (
            <Button
              variant="plain"
              type="button"
              className="ml-auto shrink-0 py-1 text-2xs text-soft-foreground underline underline-offset-4 hover:text-accent"
              onClick={onReviewStory}
            >
              Open Journal
            </Button>
          )}
        </div>
        {offer && (
          <Offer
            offer={offer}
            compact={compact}
            onOffer={onOffer!}
            onOwnWords={() => {
              setOwnWords(true)
              onOwnWords?.()
            }}
          />
        )}
        {!offer && (
          <>
            {votes && votes.length > 0 && (
              <div
                className={cn("flex items-center gap-1.5 overflow-x-auto [scrollbar-width:thin]", compact ? "mb-1" : "mb-2")}
                aria-label="Teammate conversation votes"
              >
                {votes.map((v) => {
                  const first = v.voterName.split(" ")[0]
                  const summary = [v.stanceLabel, v.suggestionLabel ? `“${v.suggestionLabel}”` : undefined].filter(Boolean).join(" · ")
                  const content = (
                    <>
                      <Portrait src={v.voterPortrait} name={v.voterName} className="h-5 w-4 p-px" initialsClass="text-4xs" />
                      <span className="shrink-0 font-sans text-4xs font-medium tracking-wide text-accent uppercase">{first}</span>
                      {summary && <span className="truncate font-sans text-4xs text-foreground/80">{summary}</span>}
                      {v.nudge && <span className="truncate font-serif text-2xs text-foreground italic">“{v.nudge}”</span>}
                    </>
                  )
                  if (v.nudge) {
                    return (
                      <Tip key={v.voterHeroId} label="Click to drop this nudge into your reply">
                        <Button
                          variant="plain"
                          type="button"
                          onClick={() => choose(v.nudge!)}
                          className={cn(chip, chipPress, "border-accent/40 bg-accent/10 py-1 pr-2.5 pl-1.5 text-left")}
                        >
                          {content}
                        </Button>
                      </Tip>
                    )
                  }
                  return (
                    <span
                      key={v.voterHeroId}
                      className={cn(chip, "py-1 pr-2.5 pl-1.5")}
                    >
                      {content}
                    </span>
                  )
                })}
              </div>
            )}
            {target && (
              <div className={cn("flex items-center justify-start", compact ? "mb-1" : "mb-2")}>
                <span className={cn(chip, chipLit, "py-0.5 pr-1.5 pl-2.5 font-sans text-2xs tracking-wide")}>
                  {target.kind === "exit" ? (
                    <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : target.kind === "npc" ? (
                    <MessageSquare className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : target.kind === "place" ? (
                    <Compass className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">{target.label}</span>
                  {onClearTarget && (
                    <Button
                      variant="plain"
                      type="button"
                      aria-label={`Remove target ${target.label}`}
                      onClick={() => {
                        onClearTarget()
                        box.current?.focus()
                      }}
                      className="grid h-4 w-4 shrink-0 place-items-center rounded-hud text-accent/75 transition-colors hover:bg-accent/20 hover:text-accent"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </Button>
                  )}
                </span>
              </div>
            )}
            <Textarea
              plain
              ref={box}
              value={draft}
              aria-label={mode.prompt}
              onChange={(e) => {
                const next = e.target.value
                setDraft(next)
                if (!next.trim() && target) onClearTarget?.()
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  if (!e.repeat) send()
                }
              }}
              disabled={demo && !draft}
              readOnly={demo}
              rows={compact ? 2 : 4}
              placeholder={demo ? "Demo only · Click Suggest for a reply" : `What does ${actor.name.split(" ")[0]} say and do?`}
              className={cn(
                well,
                "block w-full min-w-0 resize-none field-sizing-content overflow-y-auto overscroll-contain text-left font-serif leading-[1.5] text-foreground placeholder:text-muted-foreground placeholder:italic focus:border-accent focus:outline-none disabled:cursor-not-allowed",
                compact
                  ? "max-h-[24dvh] min-h-[calc(2lh+12px)] px-2 py-1 text-xs"
                  : "max-h-[min(31dvh,calc(9lh+26px))] min-h-[calc(4lh+26px)] px-4 py-2.5 text-sm [@media(min-width:1520px)_and_(min-height:900px)]:text-base"
              )}
            />
            <div className={cn("flex flex-wrap items-center gap-2 text-xs text-soft-foreground", compact ? "mt-1" : "mt-2")}>
              {onAsk && (
                <Button
                  variant="plain"
                  type="button"
                  aria-expanded={questionsOpen}
                  onClick={() => setQuestionsOpen(!questionsOpen)}
                  className="inline-flex shrink-0 items-center gap-1.5 py-1 font-medium text-accent hover:text-accent-soft"
                >
                  <MessageSquare className="size-4" /> Ask the GM
                </Button>
              )}
              {backup?.before && !demo ? (
                <Button
                  variant="plain"
                  type="button"
                  className="inline-flex items-center gap-1 py-1 hover:text-accent"
                  onClick={() => {
                    setDraft(backup.before)
                    setBackup(null)
                    box.current?.focus()
                  }}
                >
                  <RotateCcw className="size-3" />
                  Restore draft
                </Button>
              ) : (
                !demo && !compact && <span className="hidden text-2xs text-muted-foreground 2xl:inline">Ctrl / ⌘ + Enter to send</span>
              )}
              <div className="ml-auto flex items-center gap-3">
                {!demo && <SpeechButton field={box} value={draft} onChange={setDraft} />}
                {mode.suggestion && (
                  <Pill variant="ai" onClick={() => mode.suggestion && choose(mode.suggestion)}>
                    Suggest
                  </Pill>
                )}
                {onSkip && (
                  <Button variant="plain" type="button" onClick={onSkip} className="px-1 py-1 hover:text-foreground">
                    Skip
                  </Button>
                )}
                <Button
                  variant="epic"
                  size="xs"
                  type="button"
                  aria-keyshortcuts="Control+Enter Meta+Enter"
                  disabled={!draft.trim()}
                  onClick={() => send()}
                  className={cn("shrink-0", compact ? "px-4" : "px-6 py-1.5 text-sm")}
                >
                  Send
                </Button>
              </div>
            </div>
            <Presence show={Boolean(warning)} motion="rise" asChild>
              {warning && (
                <div
                  role="alert"
                  className={cn(
                    "rounded-hud border border-accent/40 bg-black/50 text-left font-serif text-foreground",
                    compact ? "mt-1.5 px-3 py-2 text-2xs" : "mt-2.5 px-4 py-3 text-sm"
                  )}
                >
                  <p>
                    {warning}. {actor.name.split(" ")[0]} would spend a spell slot for nothing.
                  </p>
                  <div className="mt-2 flex justify-end gap-2">
                    <Pill
                      onClick={() => {
                        setAsking(null)
                        box.current?.focus()
                      }}
                    >
                      Edit Reply
                    </Pill>
                    <Pill onClick={() => send(true)}>Send Anyway</Pill>
                  </div>
                </div>
              )}
            </Presence>
          </>
        )}
      </div>
      {onAsk && (
        <Questions
          ask={onAsk}
          open={questionsOpen}
          compact={compact}
          close={() => {
            setQuestionsOpen(false)
            box.current?.focus({ preventScroll: true })
          }}
        />
      )}
      {!questionsOpen && suggestions && (!Array.isArray(suggestions) || suggestions.length > 0) && (
        <aside
          aria-label="Suggestions"
          className={cn(divider, "min-w-0 self-center text-left", compact ? "w-[22%] pl-2" : "w-[20%] pl-[1.6vw]")}
        >
          <Heading>
            <Sparkles className="size-3.5" />
            Suggestions
          </Heading>
          <div className={cn("overflow-y-auto overscroll-contain [scrollbar-width:thin]", compact ? "max-h-[27vh]" : "mt-2 max-h-[30vh]")}>
            {suggestions === "loading" ? (
              <div role="status" aria-label="Loading suggestions" className="motion-safe:animate-pulse">
                {[0, 1, 2].map((i) => (
                  <div key={i} className={cn("flex items-center", compact ? "h-7" : "h-10")}>
                    <span className="h-1.5 w-3/4 rounded-full bg-foreground/15" />
                  </div>
                ))}
              </div>
            ) : !Array.isArray(suggestions) ? (
              <div className="space-y-1.5">{suggestions.notice}</div>
            ) : (
              suggestions.map((s, i) => {
                const supporters = votes?.filter((v) => v.suggestionIndex === i) ?? []
                return (
                  <Tip
                    key={s.text}
                    side="left"
                    label={supporters.length ? `${s.text} (${supporters.map((v) => v.voterName.split(" ")[0]).join(", ")})` : s.text}
                  >
                    <Button
                      variant="plain"
                      type="button"
                      aria-pressed={draft === s.text}
                      style={staggered(i)}
                      onClick={() => choose(s.text)}
                      className={cn(
                        "enter-rise flex w-full items-center gap-2 border-b border-brass/15 text-left font-medium text-soft-foreground transition-colors last:border-0 hover:text-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent aria-pressed:text-accent",
                        compact ? "min-h-7 py-1 text-2xs" : "min-h-10 py-1.5 text-xs xl:text-sm"
                      )}
                    >
                      <span className="line-clamp-2 flex-1 [overflow-wrap:anywhere]">{s.label}</span>
                      {supporters.length > 0 && (
                        <span className={cn(chip, chipLit, "shrink-0 px-1.5 text-3xs tabular-nums")}>{supporters.length}</span>
                      )}
                      <ChevronRight className="size-3 shrink-0 text-brass" />
                    </Button>
                  </Tip>
                )
              })
            )}
          </div>
        </aside>
      )}
    </div>
  )
}
