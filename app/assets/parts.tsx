// What both versions of /assets are drawn with: the linked names, the lanes, the numbered stages and the figures.

import type { CSSProperties, ReactNode } from "react"
import { LedgerSeal } from "@d20/ui/ledger/board"
import { served } from "@/lib/served"

export const PICS = served("/images/updates/pipeline")
export const LIBRARY = "/settings/realm-of-myr/assets"
export const REPO = "https://github.com/johnpolacek/d20adventures.com"

// Every service and library the page names, so each mention links to its own site.
const SITES = {
  blender: "https://www.blender.org",
  baku: "https://github.com/anomalyco/baku",
  codex: "https://github.com/openai/codex",
  david: "https://github.com/microsoft/DAViD",
  eztree: "https://github.com/dgreenheck/ez-tree",
  fal: "https://fal.ai",
  gemini: "https://ai.google.dev/gemini-api/docs/image-generation",
  nanoBanana3: "https://cloud.google.com/blog/topics/developers-practitioners/devs-guide-to-nano-banana-3",
  gltf: "https://gltf-transform.dev",
  gnm: "https://github.com/google/GNM",
  hi3d: "https://hi3d.ai",
  hi3dFal: "https://fal.ai/models/hitem3d/hi3d/v3.0/multi-view-to-3d",
  hyper3d: "https://hyper3d.ai",
  hyper3dRig: "https://fal.ai/models/hyper3d/rigging",
  idol: "https://fal.ai/models/speridlabs/idol/max",
  mediapipe: "https://ai.google.dev/edge/mediapipe/solutions/guide",
  mesh2motion: "https://mesh2motion.org",
  meshopt: "https://meshoptimizer.org",
  polyhaven: "https://polyhaven.com",
  quaternius: "https://quaternius.com/packs/universalanimationlibrary.html",
  rodin: "https://fal.ai/models/fal-ai/hyper3d/rodin/v2.5",
  skinTokens: "https://github.com/VAST-AI-Research/SkinTokens",
  tripo: "https://www.tripo3d.ai",
} as const

// Where the ideas came from: each project's repo and, where its author posted it, the post.
const SOURCES = {
  assetFurnace: "https://github.com/Bingeljell/image-to-3dlab",
  anymachine: "https://github.com/apekshik/anymachine",
  anymachinePost: "https://x.com/apekshik/status/2124655714312540222",
  blenderSkills: "https://github.com/patch-gg/cloud-blender-skills",
  dreamLoop: "https://github.com/achimala/dream-loop",
  dreamLoopPost: "https://x.com/anshuc/status/2097001438736166960",
  eztreePost: "https://x.com/dangreenheck/status/1847272488725537246",
  lostStorm: "https://github.com/marginsystems/the-lost-storm",
  lostStormPost: "https://x.com/marginsystems/status/2120546439613051247",
  mengSkills: "https://github.com/MengTo/Skills",
  mengHi3dPost: "https://x.com/MengTo/status/2123355714693521766",
  scenario: "https://github.com/scenario-labs/skills",
  scenarioPost: "https://x.com/Scenario_gg/status/2117273548217524720",
} as const

const LINKS = { ...SITES, ...SOURCES }

/** A named service or library, linked to its site in a new tab. */
export function Ext({ to, children }: { to: keyof typeof LINKS; children: ReactNode }) {
  return (
    <a className="pl-ext" href={LINKS[to]} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

export type Lane = { name: string; note: string; paid?: boolean; steps: [name: string, tool: ReactNode][] }

/** A pipeline drawn as lanes, read left to right on a wide window and top to bottom on a phone. */
export function Flow({ lanes, label }: { lanes: Lane[]; label: string }) {
  return (
    <ol className="pl-flow" aria-label={label} style={{ "--pl-lanes": lanes.length } as CSSProperties}>
      {lanes.map((lane, i) => (
        <li key={lane.name} className={lane.paid ? "pl-lane is-marked" : "pl-lane"}>
          <header>
            <span className="pl-lane-n">{i + 1}</span>
            <strong>{lane.name}</strong>
            <span className="pl-lane-note">{lane.note}</span>
          </header>
          <ul>
            {lane.steps.map(([name, tool]) => (
              <li key={name}>
                <b>{name}</b>
                <span>{tool}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}

export function Part({ kicker, title, dek, id }: { kicker: string; title: string; dek: string; id: string }) {
  return (
    <header className="pl-part" id={id}>
      <p className="up-kicker">{kicker}</p>
      <h2 className="up-section">{title}</h2>
      <p className="up-section-dek">{dek}</p>
    </header>
  )
}

/** One stage: its number on a seal, its name and cost, the story, then what it runs. */
export function Step({ n, title, cost, stamps, children }: { n: number; title: string; cost?: string; stamps?: [label: string, value: ReactNode][]; children: ReactNode }) {
  return (
    <li className="pl-step">
      <LedgerSeal size="sm" className="pl-step-seal" aria-hidden>
        {n}
      </LedgerSeal>
      <div className="pl-step-body">
        <h3>
          {title}
          {cost && <span className={cost.startsWith("Free") ? "up-pill" : "up-pill is-accent"}>{cost}</span>}
        </h3>
        <div className="up-prose">{children}</div>
        {stamps && (
          <dl className="up-stamps pl-stamps">
            {stamps.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </li>
  )
}

export function Pic({ n, src, width, height, alt, tall, href, children }: { n: number; src: string; width: number; height: number; alt: string; tall?: boolean; href?: string; children: ReactNode }) {
  const img = <img src={`${PICS}/${src}`} width={width} height={height} alt={alt} loading="lazy" />
  return (
    <figure className={tall ? "up-fig pl-fig is-tall" : "up-fig pl-fig"}>
      {href ? <a href={href}>{img}</a> : img}
      <figcaption>
        <span className="up-fig-num">Fig. {n}</span>
        {children}
      </figcaption>
    </figure>
  )
}
