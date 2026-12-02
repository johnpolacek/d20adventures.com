import type { Suite } from "@d20/bench"
import { categoryScore } from "@d20/bench"
import Link from "next/link"
import type { Row } from "@/lib/results"

/** The design explorations, from the lightest touch of fantasy to the most. */
export const looks = [
  { id: 1, name: "Rulebook" },
  { id: 2, name: "Illuminated" },
  { id: 3, name: "Stat Block" },
  { id: 4, name: "Quest Board" },
] as const
export type Look = (typeof looks)[number]["id"]

/** Grounds for the Quest Board: what lies under its plaques, between the page's grain and its burnt edges. */
export const grounds = [
  { id: "a", name: "Laid Paper" },
  { id: "b", name: "Vellum" },
  { id: "c", name: "Parchment" },
  { id: "d", name: "Sea Chart" },
  { id: "e", name: "Fine Grain" },
  { id: "f", name: "Grain and Laid" },
  { id: "g", name: "Lit Cards" },
] as const
export type Ground = (typeof grounds)[number]["id"]

/** Marks for the Quest Board on its chosen ground: the die that stands between D20 and Bench, in each treatment. */
export const marks = [
  { id: 1, name: "Sepia Die" },
  { id: 2, name: "Gold Die" },
  { id: 3, name: "Crimson Die" },
  { id: 4, name: "Engraved" },
  { id: 5, name: "Gilded" },
  { id: 6, name: "Wax Seal" },
] as const
export type Mark = (typeof marks)[number]["id"]
/** The ground the marks are shown on: the one chosen for the page. */
export const markGround: Ground = "g"

/** Rules for the page with a mark: what parts the title from the charts and one section from the next, plainest first. */
export const rules = [
  { id: "a", name: "Hairline" },
  { id: "b", name: "Double Rule" },
  { id: "c", name: "Diamond" },
  { id: "d", name: "Three Diamonds" },
  { id: "e", name: "Die" },
  { id: "f", name: "Full Width" },
  { id: "g", name: "Small Die" },
] as const
export type Rule = (typeof rules)[number]["id"]

// What sits at the middle of each rule that has something there, in a box as wide as it needs.
const ruleMarks: Partial<Record<Rule, [number, React.ReactNode]>> = {
  c: [14, <path key="c" d="M7 1l6 6-6 6-6-6Z" fill="currentColor" />],
  d: [
    46,
    <g key="d" fill="currentColor">
      <path d="M23 1l6 6-6 6-6-6Z" />
      <path d="M6 3.5 9.5 7 6 10.5 2.5 7ZM40 3.5 43.5 7 40 10.5 36.5 7Z" />
    </g>,
  ],
  e: [
    16,
    <g key="e">
      <path d="M8 .8 13.4 3.9v6.2L8 13.2 2.6 10.1V3.9Z" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
      <path className="b-gem" d="M8 3.700 11 9H5Z" />
    </g>,
  ],
  f: [14, <path key="f" d="M7 1l6 6-6 6-6-6Z" fill="currentColor" />],
}

// The die in line alone, small enough to sit on a rule: its six sides, the face toward us, and the edges between.
function SmallDie() {
  const { t, ur, lr, b, ll, ul, it, il, ir } = die
  const edges = [[t, it], [ul, it], [ur, it], [ul, il], [ll, il], [b, il], [b, ir], [lr, ir], [ur, ir]]
  const inside = `M${[it, il, ir].join(" ")}Z${edges.map(([from, to]) => `M${from} ${to}`).join("")}`
  // The six sides are drawn heavier than the edges inside them, so the die reads as one shape before it reads as faces.
  return (
    <svg className="b-rule-die" viewBox="0 0 120 120" width="26" height="26" fill="none" stroke="currentColor" strokeLinejoin="round">
      <path d={inside} strokeWidth="0.9" vectorEffect="non-scaling-stroke" />
      <path d={`M${[t, ur, lr, b, ll, ul].join(" ")}Z`} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** A rule across the page: a line out to each side, and at its middle whatever that kind of rule carries. */
export function Divider({ rule }: { rule: Rule }) {
  const mark = ruleMarks[rule]
  return (
    <div className={`b-rule b-rule-${rule}`} aria-hidden>
      <i />
      {mark && (
        <svg viewBox={`0 0 ${mark[0]} 14`} width={mark[0]} height="14">
          {mark[1]}
        </svg>
      )}
      {rule === "g" && <SmallDie />}
      <i />
    </div>
  )
}

// A sea chart's rhumb lines: sixteen points round a circle, each joined to every other.
const ring = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2
  return [Math.round((500 + 470 * Math.sin(a)) * 10) / 10, Math.round((500 - 470 * Math.cos(a)) * 10) / 10]
})
const rhumbs = ring.flatMap((p, i) => ring.slice(i + 1).map((q) => `M${p[0]} ${p[1]}L${q[0]} ${q[1]}`)).join("")

/** The sheet under the Quest Board's plaques. Each ground is drawn in looks.css, and the sea chart adds its lines. */
export function GroundSheet({ ground }: { ground: Ground }) {
  return (
    <div className={`b-ground b-ground-${ground}`} aria-hidden>
      {ground === "d" && (
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor">
          <path d={rhumbs} strokeWidth="0.6" />
          <circle cx="500" cy="500" r="470" strokeWidth="1.2" />
          <circle cx="500" cy="500" r="482" strokeWidth="0.6" />
          <circle cx="500" cy="500" r="235" strokeWidth="0.6" />
        </svg>
      )}
    </div>
  )
}

const numerals = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"]
/** A rank in Roman numerals, as a manuscript numbers its leaves. */
export const roman = (n: number) => numerals[n] ?? String(n)

/** The rule that closes a title or parts two sections, drawn for each look. */
export function Flourish({ look }: { look: Look }) {
  if (look === 3) return <div className="b-taper" aria-hidden />
  if (look === 1)
    return (
      <svg className="b-flourish" viewBox="0 0 240 16" aria-hidden>
        <path d="M0 8H98M142 8H240" stroke="currentColor" fill="none" />
        <path d="M120 2l6 6-6 6-6-6Z" fill="currentColor" />
        <circle cx="106" cy="8" r="1.6" fill="currentColor" />
        <circle cx="134" cy="8" r="1.6" fill="currentColor" />
      </svg>
    )
  if (look === 2) {
    // A vine to each side of a red stone: one side drawn, the other its mirror.
    const vine = (
      <>
        <path d="M100 8c-9 0-11-5-20-5s-11 5-20 5H8" fill="none" stroke="currentColor" />
        <circle cx="4" cy="8" r="1.8" fill="currentColor" />
        <path d="M80 3c2-3 6-3 8 0-2 3-6 3-8 0ZM60 8c2 3 6 3 8 0-2-3-6-3-8 0Z" fill="currentColor" />
      </>
    )
    return (
      <svg className="b-flourish" viewBox="0 0 240 16" aria-hidden>
        {vine}
        <g transform="translate(240 0) scale(-1 1)">{vine}</g>
        <path className="b-gem" d="M120 1l8 7-8 7-8-7Z" />
        <path d="M120 1l8 7-8 7-8-7Z" fill="none" stroke="currentColor" />
      </svg>
    )
  }
  // Two blades, point out, from a die at the middle.
  const blade = (
    <>
      <path d="M102 12 34 10.4 6 12l28 1.6Z" fill="currentColor" />
      <path d="M102 5v14M98 12h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
    </>
  )
  return (
    <svg className="b-flourish" viewBox="0 0 240 24" aria-hidden>
      {blade}
      <g transform="translate(240 0) scale(-1 1)">{blade}</g>
      <path d="M120 2 128.7 7v10L120 22l-8.7-5V7Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path className="b-gem" d="M120 6.5 124.8 15h-9.6Z" />
    </svg>
  )
}

/** The bench's arms, over the title of the fullest look: the die on a shield, before two crossed swords. */
export function Crest() {
  return (
    <svg className="b-crest" viewBox="0 0 96 80" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d="M10 6 78 70M86 6 18 70M70 74l12-12M26 74 14 62" />
      <path className="b-crest-field" d="M48 8 72 15v22c0 15-10 27-24 35-14-8-24-20-24-35V15Z" />
      <path d="M48 22 61 29.5v15L48 52 35 44.5v-15Z" strokeWidth="1.6" />
      <path d="M48 22v7.5M48 29.5 40 42h16ZM35 29.5 40 42M61 29.5 56 42M40 42l-5 2.5M56 42l5 2.5M40 42l8 10 8-10" strokeWidth="1.4" />
    </svg>
  )
}

// The die from the front: six points round it, and the face toward the reader with its three corners.
const die = { t: [60, 6], ur: [106.8, 33], lr: [106.8, 87], b: [60, 114], ll: [13.2, 87], ul: [13.2, 33], it: [60, 36], il: [30, 79], ir: [90, 79] }
// Its ten faces in sight, named by where they lie, the lit ones first and the front face last so it is drawn over the rest.
const faces: [string, number[][]][] = [
  ["tl", [die.t, die.ul, die.it]],
  ["tr", [die.t, die.it, die.ur]],
  ["l", [die.ul, die.il, die.it]],
  ["r", [die.ur, die.it, die.ir]],
  ["fl", [die.ul, die.ll, die.il]],
  ["fr", [die.ur, die.ir, die.lr]],
  ["bl", [die.il, die.ll, die.b]],
  ["br", [die.ir, die.b, die.lr]],
  ["b", [die.il, die.b, die.ir]],
  ["c", [die.it, die.il, die.ir]],
]
// A seal's edge: a circle that wanders a little, as pressed wax does.
const wax =
  Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2
    const r = 53 + 2.6 * Math.cos(9 * a + 1) + 1.6 * Math.sin(5 * a)
    return `${i ? "L" : "M"}${Math.round((60 + r * Math.cos(a)) * 10) / 10} ${Math.round((60 + r * Math.sin(a)) * 10) / 10}`
  }).join("") + "Z"

/** The die drawn in lines and faces, which each mark inks its own way in looks.css. */
function DrawnDie() {
  return (
    <g className="b-die-drawn">
      {faces.map(([id, points]) => (
        <polygon key={id} className={`b-face b-face-${id}`} points={points.map((p) => p.join(",")).join(" ")} />
      ))}
      <text className="b-die-num" x="60" y="72" textAnchor="middle">
        20
      </text>
    </g>
  )
}

/** The die between the two words of the name, in one of its treatments. The first three are the game's painted die. */
function DieArt({ mark }: { mark: Mark }) {
  if (mark <= 3) return <img className="b-die b-die-art" src="/images/d20.jpg" width={833} height={833} alt="" />
  return (
    <svg className="b-die" viewBox="0 0 120 120" aria-hidden>
      <defs>
        <pattern id="b-hatch" width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
          <line x1="0" y1="0" x2="0" y2="3.2" stroke="currentColor" strokeWidth="0.9" />
        </pattern>
        <radialGradient id="b-wax" cx="38%" cy="30%" r="80%">
          <stop offset="0" stopColor="var(--q-crimson-hi)" />
          <stop offset="0.7" stopColor="var(--q-crimson)" />
          <stop offset="1" stopColor="#5a1513" />
        </radialGradient>
      </defs>
      {mark === 6 ? (
        <>
          <path className="b-wax" d={wax} />
          <circle className="b-wax-ring b-wax-low" cx="60.7" cy="60.7" r="43" />
          <circle className="b-wax-ring b-wax-high" cx="59.5" cy="59.5" r="43" />
          {/* Pressed in: the die twice, a dark line under a light one, a little apart. */}
          <g transform="translate(60 60) scale(0.56) translate(-60 -60)">
            <g className="b-wax-low" transform="translate(1.3 1.3)">
              <DrawnDie />
            </g>
            <g className="b-wax-high" transform="translate(-0.9 -0.9)">
              <DrawnDie />
            </g>
          </g>
        </>
      ) : (
        <DrawnDie />
      )}
    </svg>
  )
}

/** The name over the title of a page with no header: D20 and Bench to either side of the die, which sits at the page's middle. */
export function Lockup({ mark }: { mark: Mark }) {
  return (
    <a className={`b-lockup b-mark-${mark}`} href="/" aria-label="D20 Bench">
      <span aria-hidden>D20</span>
      <DieArt mark={mark} />
      {/* The display face's lowercase are small capitals, set down in looks.css to stand as tall as the 20. */}
      <span aria-hidden>
        B<span className="b-lockup-low">ench</span>
      </span>
    </a>
  )
}

const cents = (n: number) => (n < 10 ? n.toFixed(1) : String(Math.round(n)))
const short: Record<string, string> = { Storytelling: "Story", Combat: "Combat", Spellcasting: "Spells", "5E Rules": "Rules" }

/** The top three models, each written up as the rulebook writes up a creature: name, kind, its measures, its scores. */
export function Champions({ rows, of, categories }: { rows: Row[]; of: number; categories: Suite["categories"] }) {
  return (
    <section className="b-champs" aria-label="Top Three">
      {rows.map((r, i) => (
        <article key={r.id} className="b-sb">
          <h3>{r.model.name}</h3>
          <p className="b-sb-kind">
            {r.model.maker}, Rank {i + 1} of {of}
          </p>
          <div className="b-taper" aria-hidden />
          <dl className="b-sb-lines">
            <div>
              <dt>GM Intelligence</dt>
              <dd>{Math.round(r.score)}</dd>
            </div>
            <div>
              <dt>Time per Task</dt>
              <dd>{(r.taskMedianMs / 1000).toFixed(1)} seconds</dd>
            </div>
            {r.costPerTask != null && (
              <div>
                <dt>Cost per Task</dt>
                <dd>{cents(r.costPerTask * 100)}¢</dd>
              </div>
            )}
          </dl>
          <div className="b-taper" aria-hidden />
          <dl className="b-sb-scores">
            {categories.map((c) => (
              <div key={c.name}>
                <dt>{short[c.name] ?? c.name}</dt>
                <dd>{Math.round(categoryScore(r, c))}</dd>
              </div>
            ))}
          </dl>
        </article>
      ))}
    </section>
  )
}

/** The way between the explorations, pinned to the foot of the window. */
export function LookNav({ look, ground, mark, rule }: { look: Look; ground?: Ground; mark?: Mark; rule?: Rule }) {
  return (
    <nav className="b-looknav" aria-label="Design Explorations">
      {mark && (
        <div>
          <Link href={`/looks/4${markGround}${mark}`} aria-current={rule ? undefined : "page"}>
            Blades
          </Link>
          {rules.map((r) => (
            <Link key={r.id} href={`/looks/4${markGround}${mark}${r.id}`} aria-current={r.id === rule ? "page" : undefined}>
              {r.id.toUpperCase()} {r.name}
            </Link>
          ))}
        </div>
      )}
      {look === 4 && ground === markGround && (
        <div>
          <Link href={`/looks/4${markGround}`} aria-current={mark ? undefined : "page"}>
            Crest
          </Link>
          {marks.map((m) => (
            <Link key={m.id} href={`/looks/4${markGround}${m.id}${rule ?? ""}`} aria-current={m.id === mark ? "page" : undefined}>
              {m.id} {m.name}
            </Link>
          ))}
        </div>
      )}
      {/* With a mark up the ground is settled, so its row gives way to the rules'. */}
      {look === 4 && !mark && (
        <div>
          <Link href="/looks/4" aria-current={ground ? undefined : "page"}>
            Plain
          </Link>
          {grounds.map((g) => (
            <Link key={g.id} href={`/looks/4${g.id}`} aria-current={g.id === ground ? "page" : undefined}>
              {g.id.toUpperCase()} {g.name}
            </Link>
          ))}
        </div>
      )}
      <div>
        <a href="/">Current</a>
        {looks.map((l) => (
          <Link key={l.id} href={`/looks/${l.id}`} aria-current={l.id === look ? "page" : undefined}>
            {l.id} {l.name}
          </Link>
        ))}
      </div>
    </nav>
  )
}
