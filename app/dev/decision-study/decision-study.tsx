"use client"

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Button } from "@d20/ui/button"
import { Textarea } from "@d20/ui/textarea"
import { Tip } from "@d20/ui/tooltip"
import { Presence, Swap } from "@d20/ui/presence"
import { StageHud } from "@d20/ui/stage/hud"
import { useStage } from "@d20/ui/stage/use-stage"
import { ArrowUp, BookOpen, Camera, ChevronDown, ChevronLeft, ChevronRight, Eye, MessageSquare, Pencil, RotateCcw, Sparkles, Wand2 } from "@d20/ui/pen-icons"
import { served } from "@/lib/served"
import { ideas, sample, story } from "./shipment"
import s from "./study.module.css"

const layouts = { A: "Centered", B: "Docked", C: "Split" }
type Layout = keyof typeof layouts
const last = story.length - 1
const shots = ["exchange", "lyra", "aelar"]
const marks = [Wand2, MessageSquare, Eye]
const loadPlay = () => import("@/asset-library/play")

function Portrait({ name }: { name: string }) {
  return <img alt="" className={s.portrait} src={served(`/stage/fixtures/covert-cargo/${name.toLowerCase()}-portrait.jpg`)} />
}

function RecentStory({ layout, beat, onStep }: { layout: Layout; beat: number; onStep: (beat: number) => void }) {
  const [expanded, setExpanded] = useState(false)
  const [away, setAway] = useState(false)
  const scroll = useRef<HTMLDivElement>(null)
  const reading = beat <= last
  const full = layout === "C" || (expanded && !reading)
  const end = Math.min(beat, last)
  const start = full ? 0 : reading ? beat : layout === "B" ? last - 3 : last - 1
  useLayoutEffect(() => {
    const el = scroll.current!
    const sink = () => {
      el.scrollTop = el.scrollHeight
      setAway(false)
    }
    sink()
    const observer = new ResizeObserver(sink)
    observer.observe(el.firstElementChild!)
    return () => observer.disconnect()
  }, [beat, full, layout])

  return (
    <aside className={s.story} data-full={full} aria-label="Recent story">
      <div className={s.sectionTitle}>
        <BookOpen /> {reading ? "The shipment" : "Recent story"}
        <span className={s.rule} />
        {layout !== "C" && !reading && (
          <Button variant="plain" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? "Less" : "Earlier"} <ChevronDown />
          </Button>
        )}
      </div>
      <div
        className={s.scroll}
        tabIndex={0}
        ref={scroll}
        onScroll={(e) => {
          const el = e.currentTarget
          setAway(el.scrollHeight - el.scrollTop - el.clientHeight > 12)
        }}
      >
        <div className={s.lines}>
          {story.slice(start, end + 1).map(({ text, speaker }, i) => (
            <div key={start + i} className={`${speaker ? s.speech : s.prose} enter-fade`}>
              {speaker && <Portrait name={speaker} />}
              <div>
                {speaker && <strong>{speaker}</strong>}
                <p>{speaker ? `“${text}”` : text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
      {away && !reading && (
        <Button variant="plain" className={s.latest} onClick={() => (scroll.current!.scrollTop = scroll.current!.scrollHeight)}>
          Latest <ChevronDown />
        </Button>
      )}
      {reading && (
        <div className={s.steps}>
          <Button variant="plain" aria-label="Previous line" disabled={!beat} onClick={() => onStep(beat - 1)}>
            <ChevronLeft />
          </Button>
          {beat + 1} / {story.length}
          <Button size="sm" onClick={() => onStep(beat + 1)}>
            {beat === last ? "Your turn" : "Continue"} <ChevronRight />
          </Button>
        </div>
      )}
    </aside>
  )
}

function Suggestions({ layout, onChoose }: { layout: Layout; onChoose: (text: string) => void }) {
  const [index, setIndex] = useState(0)
  if (layout === "C") {
    return (
      <section className={s.reader} aria-label="Suggestions">
        <div className={s.sectionTitle}>
          <Sparkles /> Suggestion <span className={s.rule} />
          <Button variant="plain" aria-label="Previous suggestion" onClick={() => setIndex((index + ideas.length - 1) % ideas.length)}>
            <ChevronLeft />
          </Button>
          {index + 1} / {ideas.length}
          <Button variant="plain" aria-label="Next suggestion" onClick={() => setIndex((index + 1) % ideas.length)}>
            <ChevronRight />
          </Button>
        </div>
        <div aria-live="polite">
          <p className="enter-fade" key={index}>
            {ideas[index].text}
          </p>
        </div>
        <Button variant="plain" onClick={() => onChoose(ideas[index].text)}>
          <Pencil /> Use as draft
        </Button>
      </section>
    )
  }
  return (
    <section className={s.ideas} aria-label="Suggestions">
      <h3 className={s.sectionTitle}>
        <Sparkles /> Suggestions <span className={s.rule} />
      </h3>
      {ideas.map(({ label, text }, i) => {
        const Mark = marks[i]
        return (
          <Tip key={label} label={text}>
            <Button variant="plain" onClick={() => onChoose(text)}>
              <Mark />
              {label}
              <ChevronRight />
            </Button>
          </Tip>
        )
      })}
    </section>
  )
}

export function DecisionStudy() {
  const container = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const [specs, setSpecs] = useState<{ set: unknown; staging: unknown } | null>(null)
  const [failure, setFailure] = useState("")
  useEffect(() => {
    import("@d20/stage/sets")
      .then(async ({ SETS, STAGINGS }) => {
        const [set, staging] = await Promise.all([SETS["realm-of-myr/mordava-river-pier"](), STAGINGS["covert-cargo/the-shipment"]()])
        setSpecs({ set, staging })
      })
      .catch((error) => setFailure(String(error)))
  }, [])
  const options = useMemo(() => specs && { ...specs, play: loadPlay }, [specs])
  const { stage, status, error } = useStage(container, options)
  const [shot, setShot] = useState(0)
  const [layout, setLayout] = useState<Layout>("A")
  const [beat, setBeat] = useState(last + 1)
  const [draft, setDraft] = useState(sample)
  const [backup, setBackup] = useState<{ before: string; after: string } | null>(null)
  const [question, setQuestion] = useState("")
  const [asking, setAsking] = useState(false)
  const [preview, setPreview] = useState(false)
  const reading = beat <= last
  const value = asking ? question : draft
  const write = asking ? setQuestion : setDraft

  useEffect(() => {
    const sync = () => {
      const id = location.hash.slice(1).toUpperCase()
      setLayout(id === "B" || id === "C" ? id : "A")
    }
    sync()
    window.addEventListener("hashchange", sync)
    return () => window.removeEventListener("hashchange", sync)
  }, [])
  useLayoutEffect(() => {
    stage?.shot(shots[shot], { instant: true })
  }, [stage, shot])
  // Leave the cast room above the writing surface. Keep the same lens through
  // the narration handoff and while the player types in the growing dock.
  useLayoutEffect(() => {
    if (!stage) return
    const frame = () => stage.setInsets({ bottom: Math.round(innerHeight * { A: 0.24, B: 0.14, C: 0 }[layout]) })
    frame()
    window.addEventListener("resize", frame)
    return () => window.removeEventListener("resize", frame)
  }, [stage, layout])

  function replace(text: string) {
    // Browsing several ideas restores the original. Editing one makes it the new draft.
    setBackup({ before: backup?.after === draft ? backup.before : draft, after: text })
    setDraft(text)
    box.current?.focus()
  }

  function step(next: number) {
    setBeat(next)
    setPreview(false)
    if (next > last) requestAnimationFrame(() => box.current?.focus())
  }

  const suggestions = !preview && !asking && <Suggestions layout={layout} onChoose={replace} />
  return (
    <StageHud
      containerRef={container}
      title={{ eyebrow: "Covert Cargo", text: "The Shipment" }}
      location={{ name: "Mordava pier", hidden: true }}
      views={[]}
      activeView={null}
      onView={() => {}}
      actions={
        <div className={s.controls}>
          <Button variant="plain" onClick={() => step(reading ? last + 1 : last - 3)}>
            {reading ? <Pencil /> : <RotateCcw />}
            {reading ? "Decide" : "Replay"}
          </Button>
          {!reading && !asking && !preview && (
            <Button variant="plain" onClick={() => replace(draft ? "" : sample)}>
              <Pencil />
              {draft ? "Clear draft" : "Load draft"}
            </Button>
          )}
          <Tip label="Change camera">
            <Button variant="plain" aria-label="Change camera" onClick={() => setShot((shot + 1) % shots.length)}>
              <Camera />
            </Button>
          </Tip>
        </div>
      }
    >
      <nav aria-label="Decision layouts" className={s.switcher}>
        {(Object.keys(layouts) as Layout[]).map((id) => (
          <Button key={id} variant="plain" aria-pressed={id === layout} onClick={() => (location.hash = id)}>
            <b>{id}</b>
            <span>{layouts[id]}</span>
          </Button>
        ))}
      </nav>
      {!stage && (
        <p role="status" className={s.loading}>
          {failure || error || status + "…"}
        </p>
      )}
      <div className={s.scene} data-layout={layout} data-reading={reading}>
        <RecentStory key={layout} layout={layout} beat={beat} onStep={step} />
        <Presence show={!reading} motion={layout === "C" ? "right" : layout === "A" ? "pop" : "rise"} className={s.action}>
          <div>
            <header className={s.hero}>
              <Portrait name="Lyra" />
              <div>
                <div className={s.kicker}>Lyra Silvanus</div>
                <h2>{asking ? "Ask the GM" : "What does Lyra do?"}</h2>
              </div>
            </header>
            <Swap id={preview ? "preview" : asking ? "ask" : "act"} motion="fade">
              {preview ? (
                <div className={s.preview}>
                  <p>{value}</p>
                  <div className={s.footer}>
                    <span>{asking ? "Question" : "Action"} preview · Nothing sent</span>
                    <Button size="sm" onClick={() => setPreview(false)}>
                      <Pencil /> Edit
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <Textarea
                    ref={box}
                    plain
                    rows={4}
                    aria-label={asking ? "Question for the GM" : "Lyra’s action"}
                    className={s.field}
                    value={value}
                    onChange={(e) => write(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !e.nativeEvent.isComposing && value.trim()) {
                        e.preventDefault()
                        setPreview(true)
                      }
                    }}
                    placeholder={asking ? "What would you like to know before acting?" : "Write what Lyra says or does…"}
                  />
                  <div className={s.footer}>
                    <Button variant="plain" onClick={() => setAsking(!asking)}>
                      {asking ? <Pencil /> : <MessageSquare />}
                      {asking ? "Back to action" : "Ask the GM"}
                    </Button>
                    {!asking && backup !== null && (
                      <Button
                        variant="plain"
                        onClick={() => {
                          setDraft(backup.before)
                          setBackup(null)
                          box.current?.focus()
                        }}
                      >
                        <RotateCcw />
                        Restore draft
                      </Button>
                    )}
                    <Button disabled={!value.trim()} onClick={() => setPreview(true)}>
                      {asking ? "Ask" : "Act"} <ArrowUp />
                    </Button>
                  </div>
                </>
              )}
            </Swap>
            {layout !== "B" && suggestions}
          </div>
          {layout === "B" && suggestions}
        </Presence>
      </div>
    </StageHud>
  )
}
