"use client"

import type { CSSProperties, ReactNode } from "react"
import { useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { Alert, AlertDescription, AlertTitle } from "@d20/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@d20/ui/alert-dialog"
import { Avatar, AvatarFallback, AvatarImage } from "@d20/ui/avatar"
import { Badge } from "@d20/ui/badge"
import { Button, buttonClassName, type ButtonSize, type ButtonVariant, Option } from "@d20/ui/button"
import { dock, Pill } from "@d20/ui/stage/hud"
import { ActionDock } from "@d20/ui/stage/action-dock"
import { SpeechButton } from "@d20/ui/speech-button"
import { served } from "@/lib/served"
import { VolumeSlider } from "@d20/ui/stage/volume"
import { Gamepad2Icon, HomeIcon, UsersIcon, XIcon } from "@d20/ui/pen-icons"
import { ChromeDemo } from "./chrome-demo"
import { HeroSelectDemo } from "./hero-select-demo"
import { ExamineDemo } from "./examine-demo"
import { MomentsDemo } from "./moments-demo"
import { NarratorDemo } from "./narrator-demo"
import { StepsDemo } from "./steps-demo"
import { TacticsDemo } from "./tactics-demo"
import {
  Activity as PenActivity,
  AlertCircle as PenAlertCircle,
  AlertTriangle as PenAlertTriangle,
  ArrowLeft as PenArrowLeft,
  ArrowRight as PenArrowRight,
  ArrowUp as PenArrowUp,
  ArrowUpRight as PenArrowUpRight,
  BookOpen as PenBookOpen,
  BookText as PenBookText,
  BowArrow as PenBowArrow,
  Box as PenBox,
  Boxes as PenBoxes,
  Camera as PenCamera,
  Check as PenCheck,
  CheckCircle as PenCheckCircle,
  CheckCircle2 as PenCheckCircle2,
  ChevronDown as PenChevronDown,
  ChevronFirst as PenChevronFirst,
  ChevronLast as PenChevronLast,
  ChevronLeft as PenChevronLeft,
  ChevronRight as PenChevronRight,
  ChevronsLeft as PenChevronsLeft,
  ChevronsRight as PenChevronsRight,
  CircleHelp as PenCircleHelp,
  ClipboardCopy as PenClipboardCopy,
  ClipboardList as PenClipboardList,
  Clock3 as PenClock3,
  Coins as PenCoins,
  Compass as PenCompass,
  Copy as PenCopy,
  Dices as PenDices,
  Download as PenDownload,
  Expand as PenExpand,
  ExternalLink as PenExternalLink,
  Eye as PenEye,
  FileCode2 as PenFileCode2,
  Flag as PenFlag,
  Footprints as PenFootprints,
  Gamepad2 as PenGamepad2,
  GitBranch as PenGitBranch,
  Hammer as PenHammer,
  HandCoins as PenHandCoins,
  Heart as PenHeart,
  Home as PenHome,
  Image as PenImage,
  ImagePlus as PenImagePlus,
  Inbox as PenInbox,
  Info as PenInfo,
  Layers as PenLayers,
  List as PenList,
  Loader as PenLoader,
  Loader2 as PenLoader2,
  Lock as PenLock,
  Map as PenMap,
  MapPin as PenMapPin,
  Maximize2 as PenMaximize2,
  Menu as PenMenu,
  MessageSquare as PenMessageSquare,
  Mic as PenMic,
  Minus as PenMinus,
  MoreHorizontal as PenMoreHorizontal,
  Package as PenPackage,
  Palette as PenPalette,
  PanelLeftClose as PenPanelLeftClose,
  Pencil as PenPencil,
  Pin as PenPin,
  Play as PenPlay,
  Plus as PenPlus,
  RefreshCw as PenRefreshCw,
  RotateCcw as PenRotateCcw,
  RotateCw as PenRotateCw,
  Save as PenSave,
  ScrollText as PenScrollText,
  Search as PenSearch,
  Settings as PenSettings,
  Shield as PenShield,
  ShieldAlert as PenShieldAlert,
  ShieldCheck as PenShieldCheck,
  ShieldUser as PenShieldUser,
  Shrink as PenShrink,
  Sparkles as PenSparkles,
  Star as PenStar,
  Store as PenStore,
  Swords as PenSwords,
  Terminal as PenTerminal,
  Trash2 as PenTrash2,
  User as PenUser,
  UserRoundX as PenUserRoundX,
  Users as PenUsers,
  Wand2 as PenWand2,
  X as PenX,
  XCircle as PenXCircle,
  Zap as PenZap,
  ZoomIn as PenZoomIn,
  ZoomOut as PenZoomOut,
} from "@d20/ui/pen-icons"
import type { PenIcon } from "@d20/ui/pen-icon"
import { ChevronDoubleLeftIcon } from "@heroicons/react/24/outline"
import { Card, CardContent, CardDescription, CardHeader, CardTitle, cardVariants } from "@d20/ui/card"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@d20/ui/collapsible"
import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@d20/ui/accordion"
import { Progress, ProgressIndicator, ProgressTrack } from "@d20/ui/progress"
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle, DrawerTrigger } from "@d20/ui/drawer"
import { FileInput, FileInputItem, FileInputList, FileInputTrigger, formatFileSize } from "@d20/ui/file-input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@d20/ui/dialog"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@d20/ui/hover-card"
import ImageHeader from "@d20/ui/image-header"
import { Input } from "@d20/ui/input"
import { Label } from "@d20/ui/label"
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@d20/ui/menu"
import { Tip } from "@d20/ui/tooltip"
import { toast } from "@d20/ui/toast"
import LoadingAnimation from "@d20/ui/loading-animation"
import { Pagination, PaginationEllipsis, PaginationFirst, PaginationItem, PaginationLast, PaginationLink, PaginationList, PaginationNext, PaginationPrevious } from "@d20/ui/pagination"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@d20/ui/select"
import { Chip, Rule, SectionDivider, SectionPlate, siteLabel } from "@d20/ui/site"
import { Switch } from "@d20/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@d20/ui/table"
import { Textarea } from "@d20/ui/textarea"
import { Heading } from "@d20/ui/typography/heading"
import { Ornament } from "@d20/ui/typography/ornament"
import { dropCap, textShadow, textShadowSpread } from "@d20/ui/typography/styles"
import { LedgerBarChart } from "@d20/ui/ledger/bar-chart"
import { LedgerDivider, LedgerPips, LedgerPlaque, LedgerSeal, LedgerSplit, LedgerStep, LedgerSwatch, LedgerTiles, LedgerVerdict } from "@d20/ui/ledger/board"
import { LedgerLeaderboard } from "@d20/ui/ledger/leaderboard"
import { BookMark, CoinMark, DieMark, GitHubMark, HourglassMark, ScalesMark, ShieldMark, SwordsMark, WandMark } from "@d20/ui/ledger/marks"
import { MoonInk, SunInk } from "@d20/ui/ledger/ink"
import { D20Icon, D20RollIcon, LockIcon } from "@d20/ui/icons"
import { LedgerTabs } from "@d20/ui/ledger/tabs"
import { LedgerTradeChart } from "@d20/ui/ledger/trade-chart"
import { cn } from "@/lib/utils"
import { JournalDemo } from "./journal-demo"
import { PartyDemo } from "./party-demo"
import { headerImage } from "@/lib/images"

// The type the site sets: four families, the heading scale and the shadows that lift text off art.
const families = [
  { name: "Display", note: "Cinzel Decorative · titles, buttons", className: "font-display text-2xl" },
  { name: "Serif", note: "Literata · body and narration", className: "font-serif text-lg" },
  { name: "Sans", note: "Rethink Sans · forms and tables", className: "font-sans text-lg" },
  { name: "Mono", note: "Syne Mono · labels and tags", className: "font-mono text-lg" },
]

// The steps of the type scale, written out so Tailwind keeps the classes.
const typeScale = [
  { name: "4xs", px: "10px", className: "text-4xs" },
  { name: "3xs", px: "11px", className: "text-3xs" },
  { name: "2xs", px: "12px", className: "text-2xs" },
  { name: "xs", px: "13px", className: "text-xs" },
  { name: "sm", px: "15px", className: "text-sm" },
  { name: "base", px: "18px", className: "text-base" },
  { name: "lg", px: "20px", className: "text-lg" },
  { name: "xl", px: "24px", className: "text-xl" },
  { name: "2xl", px: "28px", className: "text-2xl" },
  { name: "3xl", px: "34px", className: "text-3xl" },
  { name: "4xl", px: "40px", className: "text-4xl" },
]

const tracking = [
  { name: "tight", className: "font-display text-2xl tracking-tight", sample: "The Sealed Door" },
  { name: "normal", className: "text-base tracking-normal", sample: "The Sealed Door" },
  { name: "wide", className: "font-display text-sm tracking-wide", sample: "Continue" },
  { name: "label", className: "font-mono text-2xs uppercase tracking-label text-accent", sample: "Level Up" },
]

const headingUse = { h1: "h1 · page", h2: "h2 · section", h3: "h3 · part", h4: "h4 · panel", h5: "h5 · small", h6: "h6 · label" }

function TypographyDemo() {
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="flex flex-col gap-5">
        {families.map((f) => (
          <div key={f.name} className="flex flex-col gap-1 border-b border-white/10 pb-4">
            <span className={siteLabel}>
              {f.name} <span className="normal-case tracking-normal text-white/50">{f.note}</span>
            </span>
            <span className={f.className}>The Gates of Kordavos Open at Dawn</span>
          </div>
        ))}
        <div className="flex flex-col gap-2">
          <span className={siteLabel}>
            Scale <span className="normal-case tracking-normal text-white/50">one for site, app and stage · 10px floor</span>
          </span>
          {typeScale.map((t) => (
            <div key={t.name} className="flex items-baseline gap-4">
              <span className="w-24 shrink-0 font-mono text-2xs text-white/50">
                {t.name} · {t.px}
              </span>
              <span className={cn("truncate font-sans", t.className)}>Kordavos at Dawn</span>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          <span className={siteLabel}>Letter Spacing</span>
          {tracking.map((t) => (
            <div key={t.name} className="flex items-baseline gap-4">
              <span className="w-24 shrink-0 font-mono text-2xs text-white/50">{t.name}</span>
              <span className={t.className}>{t.sample}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <span className={siteLabel}>Heading</span>
        {(["h1", "h2", "h3", "h4", "h5", "h6"] as const).map((v) => (
          <div key={v} className="flex items-baseline gap-4">
            <span className="w-24 shrink-0 font-mono text-2xs text-white/50">{headingUse[v]}</span>
            <Heading variant={v} as="h3">
              Kordavos
            </Heading>
          </div>
        ))}
        <span className={cn(siteLabel, "mt-4")}>Shadows over art</span>
        <div className="flex flex-col items-center gap-2 rounded-lg bg-[url(/images/app/backgrounds/d20-hero.webp)] bg-cover bg-center p-6">
          <span className="font-display text-3xl font-bold text-accent-300" style={textShadow}>
            textShadow
          </span>
          <span className="font-display text-3xl font-bold text-white" style={textShadowSpread}>
            textShadowSpread
          </span>
        </div>
      </div>
    </div>
  )
}

function SpeechDemo() {
  const field = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState("")
  return (
    <div className="flex w-full items-end gap-2">
      <Textarea ref={field} aria-label="Spoken text" placeholder="Press the microphone and speak" rows={2} value={text} onChange={(e) => setText(e.target.value)} />
      <SpeechButton field={field} value={text} onChange={setText} />
    </div>
  )
}

function ActionDemo() {
  const portrait = (name: string) => served(`/stage/fixtures/covert-cargo/${name}-portrait.jpg`)
  const lyra = { id: "lyra", name: "Lyra Silvanus", role: "Arcanist", portrait: portrait("lyra") }
  const [draft, setDraft] = useState("")
  const [played, setPlayed] = useState("")
  return (
    <div className={cn(dock, "relative")}>
      <ActionDock
        actor={lyra}
        onReviewStory={() => {}}
        onAsk={async request => {
          if ("topic" in request) return {
            movement: "You have 30 ft of movement left this turn.",
            actions: "Your Action and Bonus Action are unspent. You could examine the seal or question Aelar.",
            effects: "6 HP. You’re concentrating on Detect Magic.",
          }[request.topic]
          return "This is a sample ruling. To identify the school of magic on the seal, you could study its markings. An Arcana check might help."
        }}
        party={[lyra]}
        compact={false}
        mode={{
          kind: "hold",
          prompt: "What does Lyra do?",
          recent: [
            { speaker: { name: "Aelar", portrait: portrait("aelar") }, text: "“The shipment is ready for your specialist’s inspection.”" },
            { speaker: { name: "Reinhard", portrait: portrait("reinhard") }, text: "“Ok, let’s get on with it then.”" },
            { text: "The crate stays shut. Lyra must judge it by magic alone." },
          ],
          suggestions: [
            { label: "Trace the magic", text: "I kneel beside the crate and cast Detect Magic. Can I tell whether the enchantment clings to the lock or to something inside?" },
            { label: "Question Aelar", text: "“Before I stake my reputation on this, tell me what you expect me to find.” I look past Reinhard and wait for Aelar to answer." },
            { label: "Study the seal", text: "While everyone watches the crate, I study the black wax on Silas’s scrollcase. Have I seen that mark at the Grand Library?" },
          ],
        }}
        onPick={() => {}}
        draft={draft}
        onDraft={setDraft}
        onReply={(text) => {
          setPlayed(text)
          setDraft("")
        }}
      />
      {played && <p role="status" className="p-3 font-serif text-sm whitespace-pre-wrap wrap-anywhere">{played}</p>}
    </div>
  )
}

// The dock when other heroes have chosen a way on: go with them, or answer in your own words.
function WayOfferDemo() {
  const hero = (id: string, name: string) => ({ id, name, role: "Hero", portrait: served(id === "thalbern" ? "/stage/fixtures/the-midnight-summons/thalbern-portrait.jpg" : `/stage/fixtures/covert-cargo/${id}-portrait.jpg`) })
  const [lyra, poppen, thalbern] = [hero("lyra", "Lyra Silvanus"), hero("poppen", "Poppen Quickfoot"), hero("thalbern", "Thalbern")]
  const [draft, setDraft] = useState("")
  const [played, setPlayed] = useState("")
  return (
    <div className={cn(dock, "relative")}>
      <ActionDock
        actor={poppen}
        party={[lyra, poppen, thalbern]}
        compact={false}
        mode={{
          kind: "hold",
          prompt: "What does Poppen do?",
          offer: {
            options: [
              { id: "road", with: [lyra], way: "Take the road to Kordavos" },
              { id: "river", with: [thalbern], way: "Go down the river to Kordavos" },
            ],
          },
          recent: [
            { speaker: { name: "Lyra", portrait: lyra.portrait }, text: "“The road, then. I want walls around me by noon.”" },
            { speaker: { name: "Thalbern", portrait: thalbern.portrait }, text: "“The river is quieter.”" },
          ],
        }}
        onPick={() => {}}
        onOffer={(id) => setPlayed(id === "road" ? "Poppen goes with Lyra." : "Poppen goes with Thalbern.")}
        draft={draft}
        onDraft={setDraft}
        onReply={(text) => {
          setPlayed(text)
          setDraft("")
        }}
      />
      {played && <p role="status" className="p-3 font-serif text-sm whitespace-pre-wrap wrap-anywhere">{played}</p>}
    </div>
  )
}

// A scene as the game sets it: title, ornament, a drop cap on the opening line, and a closing beat.
function NarrationDemo() {
  return (
    <article className="mx-auto flex max-w-2xl flex-col gap-4 font-serif text-lg leading-relaxed text-white/90">
      <div className="text-center">
        <div className="font-mono text-xs uppercase tracking-label text-accent-400/80">Scene One</div>
        <Heading variant="h2" as="h3" style={textShadow}>
          The Gate
        </Heading>
      </div>
      <Ornament />
      <p className={dropCap}>
        Rain hammers the slate roofs of Kordavos as the gate guard squints at your papers. “Three silver for the toll,” says Sergeant Brannoc, “and
        another for the trouble.” Behind him, a cart of <em>Valkaran</em> spice waits in the mud.
      </p>
      <p>
        <strong>Roll a DC 14 Wisdom (Insight) check.</strong> On a success, you notice the seal on his orders was broken and pressed again.
      </p>
      <Ornament />
      <p className="text-center italic text-white/70">The bell in the watchtower rings once.</p>
    </article>
  )
}

// The colours in use, most used first in each row. Class names are written out so Tailwind keeps them.
const palettes: { name: string; note: string; swatches: { label: string; className: string }[] }[] = [
  {
    name: "Primary",
    note: "frames, rings, selection, labels",
    swatches: [
      { label: "50", className: "bg-primary-50" },
      { label: "100", className: "bg-primary-100" },
      { label: "200", className: "bg-primary-200" },
      { label: "300", className: "bg-primary-300" },
      { label: "400", className: "bg-primary-400" },
      { label: "500", className: "bg-primary-500" },
      { label: "600", className: "bg-primary-600" },
      { label: "700", className: "bg-primary-700" },
      { label: "800", className: "bg-primary-800" },
      { label: "900", className: "bg-primary-900" },
    ],
  },
  {
    name: "Amber",
    note: "titles, featured, premade tags",
    swatches: [
      { label: "100", className: "bg-accent-100" },
      { label: "200", className: "bg-accent-200" },
      { label: "300", className: "bg-accent-300" },
      { label: "400", className: "bg-accent-400" },
      { label: "500", className: "bg-accent-500" },
      { label: "700", className: "bg-accent-700" },
    ],
  },
  {
    name: "Status",
    note: "errors, success, the outline button",
    swatches: [
      { label: "red-300", className: "bg-red-300" },
      { label: "red-600", className: "bg-red-600" },
      { label: "red-900", className: "bg-red-900" },
      { label: "green-400", className: "bg-green-400" },
      { label: "emerald-600", className: "bg-emerald-600" },
      { label: "blue-950", className: "bg-action-950" },
    ],
  },
  {
    name: "Neutrals",
    note: "black ground, white text at strengths",
    swatches: [
      { label: "black", className: "bg-black" },
      { label: "white/10", className: "bg-white/10" },
      { label: "white/20", className: "bg-white/20" },
      { label: "white/60", className: "bg-white/60" },
      { label: "gray-300", className: "bg-zinc-300" },
      { label: "white", className: "bg-white" },
    ],
  },
  {
    name: "Stage",
    note: "the encounter HUD",
    swatches: [
      { label: "gold", className: "bg-accent" },
      { label: "brass", className: "bg-brass" },
      { label: "brass-pale", className: "bg-brass-pale" },
      { label: "umber", className: "bg-umber" },
      { label: "foe", className: "bg-foe" },
      { label: "purple", className: "bg-primary" },
      { label: "parchment", className: "bg-accent-soft" },
      { label: "muted", className: "bg-muted-foreground" },
      { label: "sage", className: "bg-soft-foreground" },
    ],
  },
]

function ColorsDemo() {
  return (
    <div className="flex flex-col gap-6">
      {palettes.map((p) => (
        <div key={p.name} className="flex flex-col gap-2">
          <span className={siteLabel}>
            {p.name} <span className="normal-case tracking-normal text-white/50">{p.note}</span>
          </span>
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
            {p.swatches.map((c) => (
              <div key={c.label} className="flex flex-col gap-1">
                <div className={cn("h-12 rounded-md ring-1 ring-white/15 ring-inset", c.className)} />
                <span className="font-mono text-3xs text-white/70">{c.label}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

// Every card variant with the content it holds on the site.
function CardVariants() {
  const [picked, setPicked] = useState(0)
  return (
    // Over art, as on the site, so the black rings show.
    <div className="grid gap-8 rounded-lg bg-[url(/images/app/backgrounds/d20-hero.webp)] bg-cover bg-center p-6 md:grid-cols-2 lg:grid-cols-3">
      <div className="flex flex-col gap-2">
        <span className={siteLabel}>panel</span>
        <Card>
          <CardHeader>
            <CardTitle>Contact</CardTitle>
            <CardDescription>A form or a page section.</CardDescription>
          </CardHeader>
          <CardContent>
            <Input placeholder="Your name" />
          </CardContent>
        </Card>
      </div>
      <div className="flex flex-col gap-2">
        <span className={siteLabel}>feature</span>
        <Card variant="feature">
          <div className="font-display text-3xl font-bold text-accent-300">Choose Your Party</div>
          <p className="mt-2 text-white/70">The step a page opens with.</p>
        </Card>
      </div>
      <div className="flex flex-col gap-2">
        <span className={siteLabel}>accent</span>
        <Card variant="accent">
          <CardHeader>
            <CardTitle>Practice Adventure</CardTitle>
            <CardDescription className="text-white/70">Learn the rules in a short scene.</CardDescription>
          </CardHeader>
        </Card>
      </div>
      <div className="flex flex-col gap-2">
        <span className={siteLabel}>pick, selected</span>
        <div className="grid grid-cols-2 gap-4">
          {["The Gate", "The Line"].map((title, i) => (
            <Card key={title} variant="pick" selected={picked === i} onClick={() => setPicked(i)}>
              <div className="relative aspect-video w-full bg-[url(/images/app/backgrounds/black-paper.png)] bg-cover" />
              <div className="p-3 text-center font-display">{title}</div>
            </Card>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className={siteLabel}>portrait, interactive</span>
        <Card variant="portrait" interactive className="w-40">
          <img src="/images/app/characters/default.png" alt="" className="aspect-[4/5] w-full object-cover" />
          <div className="p-2 text-lg">Lyra</div>
        </Card>
      </div>
      <div className="flex flex-col gap-2">
        <span className={siteLabel}>frame, quiet, inset</span>
        <div className={cn(cardVariants({ variant: "frame" }), "p-4 text-sm")}>A menu or a modal step.</div>
        <div className={cn(cardVariants({ variant: "quiet" }), "mt-4 p-4 text-sm")}>A notice.</div>
        <Card variant="inset" className="mt-4 py-4">
          <CardContent className="text-sm">A box inside another.</CardContent>
        </Card>
      </div>
    </div>
  )
}

type Tile = { name: string; wide?: boolean; full?: boolean; demo: ReactNode }

// The rank of looks, top to bottom, each at every size, then its disabled state.
const ranks: { variant: ButtonVariant; use: string }[] = [
  { variant: "epic", use: "the one call of a screen" },
  { variant: "d20", use: "an epic that throws a die: roll, reroll" },
  { variant: "ring", use: "the second choice beside an epic" },
  { variant: "caps", use: "the third beside an epic: back, cancel, later" },
  { variant: "primary", use: "a panel's main action, the default" },
  { variant: "ai", use: "anything AI makes: generate, suggest, paint" },
  { variant: "outline", use: "a secondary action beside a primary" },
  { variant: "ghost", use: "back, cancel, later, beside a primary" },
  { variant: "destructive", use: "delete, leave, ban" },
]
const sizes: ButtonSize[] = ["xs", "sm", "default", "lg"]

function ButtonDemo() {
  return (
    <div className="flex flex-col gap-5">
      {ranks.map((r) => (
        <div key={r.variant} className="flex flex-col gap-2 border-b border-white/10 pb-4">
          <span className={siteLabel}>
            {r.variant} <span className="normal-case tracking-normal text-white/50">{r.use}</span>
          </span>
          <div className="flex flex-wrap items-center gap-4">
            {sizes.map((size) => (
              <Button key={size} variant={r.variant} size={size}>
                {size === "default" ? "Default" : size.toUpperCase()}
              </Button>
            ))}
            <Button variant={r.variant} disabled>
              Disabled
            </Button>
            {r.variant === "ai" && (
              <Button variant="ai" loading>
                Generating…
              </Button>
            )}
          </div>
        </div>
      ))}
      <div className="flex flex-col gap-2 border-b border-white/10 pb-4">
        <span className={siteLabel}>
          pairings <span className="normal-case tracking-normal text-white/50">a row takes the family of the button that leads it</span>
        </span>
        <div className="flex flex-wrap items-center gap-4">
          <Button variant="caps">Back</Button>
          <Button variant="ring">Reset To Recommended</Button>
          <Button variant="epic">Create Character</Button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost">Cancel</Button>
          <Button variant="outline">Preview</Button>
          <Button variant="primary">Save</Button>
        </div>
      </div>
      <div className="flex flex-col gap-2 border-b border-white/10 pb-4">
        <span className={siteLabel}>
          loading <span className="normal-case tracking-normal text-white/50">a short label in the room of the resting one, so the width holds</span>
        </span>
        <div className="flex flex-wrap items-center gap-4">
          <Button variant="epic" loadingLabel="Joining…">
            Join Adventure
          </Button>
          <Button variant="epic" loading loadingLabel="Joining…">
            Join Adventure
          </Button>
          <Button variant="primary" loadingLabel="Saving…">
            Save Changes
          </Button>
          <Button variant="primary" loading loadingLabel="Saving…">
            Save Changes
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className={siteLabel}>
          emboss <span className="normal-case tracking-normal text-white/50">the nav's sign-in</span>
        </span>
        <div className="flex flex-wrap items-center gap-4">
          <Button variant="emboss" className="px-4 py-1 font-display text-sm normal-case tracking-normal">
            Sign In
          </Button>
          <Button variant="outline" size="icon" aria-label="Close">
            <XIcon className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}

function OptionDemo() {
  const [pick, setPick] = useState("str")
  const [tier, setTier] = useState("auto")
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className={siteLabel}>Option</span>
        <div className="flex flex-wrap gap-2">
          {["str", "dex", "con", "int", "wis", "cha"].map((a) => (
            <Option key={a} aria-pressed={pick === a} active={pick === a} onClick={() => setPick(a)} className="uppercase">
              {a}
            </Option>
          ))}
          <Option disabled>Taken</Option>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className={siteLabel}>Pill, on the stage</span>
        <div className="flex flex-wrap gap-2">
          {["step", "auto"].map((t) => (
            <Pill key={t} aria-pressed={tier === t} active={tier === t} onClick={() => setTier(t)} className="capitalize">
              {t}
            </Pill>
          ))}
          <Pill variant="ghost">Later</Pill>
          <Pill variant="primary">Take Level 2</Pill>
          <Pill variant="primary" disabled>
            Take Level 2
          </Pill>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className={siteLabel}>Volume, on the stage</span>
        <div className="flex max-w-72 flex-col gap-1">
          <VolumeSlider kind="voice" />
          <VolumeSlider kind="music" />
          <VolumeSlider kind="background" disabled />
        </div>
      </div>
    </div>
  )
}

function FieldsDemo() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-2">
        <Label htmlFor="ui-name">Hero Name</Label>
        <Input id="ui-name" placeholder="Tharos the Bold" />
        <Input placeholder="Disabled" disabled />
        <Input placeholder="Invalid" aria-invalid />
        <Select>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Choose a class" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="fighter">Fighter</SelectItem>
            <SelectItem value="rogue">Rogue</SelectItem>
            <SelectItem value="wizard">Wizard</SelectItem>
            <SelectItem value="cleric">Cleric</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="ui-act">Your Action</Label>
        <Textarea id="ui-act" placeholder="What do you do?" rows={4} />
      </div>
    </div>
  )
}

// Ledger, the look of the Updates, Terms, Privacy, Licenses and Contact pages: parchment, ink, and the same rank of
// buttons in its own colours. Light and dark side by side.
function LedgerSample({ theme }: { theme: "light" | "dark" }) {
  return (
    <div data-up-theme={theme} className="up-surface overflow-hidden">
      <p className="up-label">{theme === "light" ? "Light" : "Dark"}</p>
      <p className="up-title">The Road to Kordavos</p>
      <div className="up-meta">
        <span className="up-author">John Polacek</span>
        <span>6 Min Read</span>
        <span className="up-meta-actions">
          <Button variant="plain" className="up-btn">
            Copy Link
          </Button>
          <Button variant="plain" className="up-btn is-ghost">
            Markdown
          </Button>
        </span>
      </div>
      <div className="up-prose">
        <Heading variant="h2">
          <span className="up-num">01</span>The Gate
        </Heading>
        <p>
          Rain hammers the slate roofs of Kordavos. The guard wants <a href="#ledger">three silver</a> for the toll, and{" "}
          <code>another</code> for the trouble.
        </p>
        <figure className="up-prompt">
          <div className="up-prompt-head">
            <strong>Scene Prompt</strong>
            <Button variant="plain" className="up-btn is-xs">
              Copy
            </Button>
          </div>
          <div className="up-prompt-body">
            <pre>
              <code>
                Paint the gate of <span className="up-slot">Kordavos</span> at dusk, in rain.
              </code>
            </pre>
          </div>
        </figure>
        <div className="up-table">
          <table>
            <thead>
              <tr>
                <th>Step</th>
                <th align="right">Cost</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Paint</td>
                <td align="right">$0.04</td>
              </tr>
              <tr>
                <td>
                  <strong>Total</strong>
                </td>
                <td align="right">
                  <strong>$0.04</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="up-form">
          <div className="up-form-row">
            <Label plain htmlFor={`ui-ledger-name-${theme}`} className="up-label">
              Name
            </Label>
            <Input plain id={`ui-ledger-name-${theme}`} defaultValue="Thalbern" className="up-field" />
          </div>
        </div>
        <a href="#ledger" className="up-btn is-primary is-lg up-play">
          Play The Gate
        </a>
      </div>
    </div>
  )
}

function LedgerDemo() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <LedgerSample theme="light" />
      <LedgerSample theme="dark" />
    </div>
  )
}

function SwitchDemo() {
  const [on, setOn] = useState(true)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Switch id="ui-sound" checked={on} onCheckedChange={setOn} />
        <Label htmlFor="ui-sound">Sound</Label>
      </div>
      <div className="flex items-center gap-3">
        <Switch id="ui-off" disabled />
        <Label htmlFor="ui-off">Disabled</Label>
      </div>
    </div>
  )
}


function DeskCards({ names, note }: { names: string[]; note: string }) {
  const [chip, setChip] = useState("All")
  return (
    <>
      <div className="up-chips mb-5">
        {["All", "Welcome to Kordavos", "Covert Cargo"].map((name) => (
          <Button key={name} variant="plain" className="up-chip" aria-pressed={chip === name} onClick={() => setChip(name)}>
            {name}
          </Button>
        ))}
      </div>
      <div className="up-cards">
        {names.map((name) => (
          <a key={name} href="#desk" className="up-card">
            <div className="up-card-art">
              <img src="/images/app/backgrounds/black-paper.png" alt="" />
            </div>
            <div className="up-card-body">
              <h3>{name}</h3>
              <p>{note}</p>
            </div>
          </a>
        ))}
      </div>
    </>
  )
}

// Ledger at work: the desk that Admin and the Asset Library sit on, in the look the header's switch sets.
function DeskSample() {
  return (
    <div className="up-desk !px-0">
      <aside className="up-side">
        <nav aria-label="Sample">
          <a href="#desk" aria-current="page">
            <HomeIcon />
            Overview
          </a>
          <p className="up-label">Play</p>
          <a href="#desk">
            <Gamepad2Icon />
            Games
          </a>
          <a href="#desk">
            <UsersIcon />
            Players
          </a>
        </nav>
      </aside>
      <div className="up-desk-main">
        <header className="up-desk-head">
          <div>
            <h1>Overview</h1>
            <p className="up-meta">Monday, November 23</p>
          </div>
          <div>
            <Button variant="plain" className="up-btn">
              Export
            </Button>
            <Button variant="plain" className="up-btn is-primary">
              New Game
            </Button>
          </div>
        </header>
        <div className="up-stats">
          <div className="up-stat">
            <p className="up-label">Games This Week</p>
            <p className="up-stat-value">12</p>
            <p className="up-stat-sub">
              <span className="up-good">+3</span> vs last week
            </p>
          </div>
          <div className="up-stat">
            <p className="up-label">Players</p>
            <p className="up-stat-value">48</p>
            <p className="up-stat-sub">
              <span className="up-bad">-2</span> this week
            </p>
          </div>
          <div className="up-stat">
            <p className="up-label">Avg Rating</p>
            <p className="up-stat-value">4.6</p>
            <p className="up-stat-sub">from 31 ratings</p>
          </div>
          <div className="up-stat">
            <p className="up-label">AI Spend Today</p>
            <p className="up-stat-value">$0.62</p>
            <div className="up-meter">
              <div style={{ width: "62%" }} />
            </div>
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <section className="up-panel">
            <div className="up-panel-head">
              <h2>Recent Games</h2>
              <a href="#desk">View All</a>
            </div>
            <div className="up-table">
              <table>
                <thead>
                  <tr>
                    <th>Adventure</th>
                    <th>Status</th>
                    <th align="right">Started</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>The Road to Kordavos</td>
                    <td>
                      <span className="up-pill is-accent">Active</span>
                    </td>
                    <td align="right">2h</td>
                  </tr>
                  <tr>
                    <td>Covert Cargo</td>
                    <td>
                      <span className="up-pill is-good">Completed</span>
                    </td>
                    <td align="right">1d</td>
                  </tr>
                  <tr>
                    <td>The Midnight Summons</td>
                    <td>
                      <span className="up-pill">Waiting</span>
                    </td>
                    <td align="right">3d</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
          <section className="up-panel">
            <div className="up-panel-head">
              <h2>Queue</h2>
              <a href="#desk">Open</a>
            </div>
            <ul className="up-list">
              <li>
                <a href="#desk">
                  <span className="min-w-0 flex-1 truncate">A Camera That Directs Itself</span>
                  <span className="up-pill is-good">Scheduled</span>
                </a>
              </li>
              <li>
                <a href="#desk">
                  <span className="min-w-0 flex-1 truncate">Rigged Figures from Hi3D</span>
                  <span className="up-pill is-warn">Draft</span>
                </a>
              </li>
              <li>
                <a href="#desk">
                  <span className="min-w-0 flex-1 truncate">Lost Saves</span>
                  <span className="up-pill is-bad">Blocked</span>
                </a>
              </li>
            </ul>
            <p className="up-empty">Nothing else waiting</p>
          </section>
        </div>
        <div className="mt-10">
          <LedgerTabs
            label="Library"
            tabs={[
              { value: "places", label: "Places", note: 34, panel: <DeskCards names={["The Gates of Kordavos", "The Harvest Festival", "The Dragonbone Inn"]} note="2 Scenes · Painted" /> },
              { value: "characters", label: "Characters", note: 149, panel: <DeskCards names={["Thalbern", "Larya Halloway", "Barok Redbeard"]} note="Human · 3D" /> },
              { value: "sounds", label: "Sounds", note: 39, panel: <p className="up-empty">Nothing is playing</p> },
            ]}
          />
        </div>
      </div>
    </div>
  )
}

const BOARD_MARKS = [
  { name: "Die", Icon: DieMark },
  { name: "Coin", Icon: CoinMark },
  { name: "Hourglass", Icon: HourglassMark },
  { name: "Book", Icon: BookMark },
  { name: "Scales", Icon: ScalesMark },
  { name: "Swords", Icon: SwordsMark },
  { name: "Wand", Icon: WandMark },
  { name: "Shield", Icon: ShieldMark },
]

const BOARD_MODELS = [
  { id: "opus", name: "Opus 4.6", group: "Anthropic", color: "#c16036", score: 94, seconds: 5.4, cents: 4.8, story: 96, combat: 92 },
  { id: "sonnet", name: "Sonnet 4.6", group: "Anthropic", color: "#d58654", score: 89, seconds: 3.1, cents: 1.9, story: 91, combat: 88 },
  { id: "gpt", name: "GPT-5.4", group: "OpenAI", color: "#2c6a58", score: 91, seconds: 4.2, cents: 3.4, story: 91, combat: 90 },
  { id: "mini", name: "GPT-5 Mini", group: "OpenAI", color: "#52917b", score: 78, seconds: 2.0, cents: 0.6, story: 79, combat: 76 },
  { id: "pro", name: "Gemini Pro", group: "Google", color: "#2e4a70", score: 86, seconds: 3.8, cents: 2.2, story: 88, combat: 84 },
  { id: "flash", name: "Gemini Flash", group: "Google", color: "#5c7ca8", score: 74, seconds: 1.6, cents: 0.4, story: 72, combat: 75 },
]

const BOARD_TRADE_MEASURES = [
  { key: "cost", tab: "Cost", axis: "Cost per task", tick: (n: number) => `${n}¢` },
  { key: "time", tab: "Time", axis: "Seconds per task", tick: (n: number) => `${n}s` },
] as const

const BOARD_STEPS = ["Combat & Space · 01 of 03", "Spellcasting · 02 of 03", "Saying No · 03 of 03"]

// Ledger's quest-board dress, from D20 Bench: riveted plaques, crimson ribbons, wax seals, pips, marks, leaderboards and charts.
function BoardSample() {
  const [stepIndex, setStepIndex] = useState(1)
  const [runTab, setRunTab] = useState("Run 1")

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col items-center gap-3">
        <p className="up-kicker">
          <LedgerStep back title={stepIndex > 0 ? BOARD_STEPS[stepIndex - 1] : undefined} onClick={stepIndex > 0 ? () => setStepIndex((i) => i - 1) : undefined} />
          <span>{BOARD_STEPS[stepIndex]}</span>
          <LedgerStep title={stepIndex < BOARD_STEPS.length - 1 ? BOARD_STEPS[stepIndex + 1] : undefined} onClick={stepIndex < BOARD_STEPS.length - 1 ? () => setStepIndex((i) => i + 1) : undefined} />
        </p>
        <h2 className="up-section !mb-0">Quest Board</h2>
        <p className="up-section-dek !mb-1">
          Riveted plaques, crimson ribbons, wax seals, hand-drawn marks, ranked lists, and SVG charts in Ledger’s day and night ink.
        </p>
        <LedgerDivider className="!my-2" />
      </div>

      <div className="grid grid-cols-4 gap-3 sm:grid-cols-8">
        {BOARD_MARKS.map(({ name, Icon }) => (
          <div key={name} className="flex flex-col items-center gap-1.5 rounded-lg border border-[var(--up-line)] bg-[var(--up-panel-veil)] py-3">
            <span className="up-mark-icon">
              <Icon />
            </span>
            <span className="font-sans text-xs text-[var(--up-muted)]">{name}</span>
          </div>
        ))}
      </div>

      <LedgerTiles
        className="!mb-0"
        tiles={[
          { label: "Ruling Probes", value: "36", note: "3 runs each (108 total)", icon: <ScalesMark /> },
          { label: "Playthroughs", value: "4", note: "3 runs each (12 total)", icon: <BookMark /> },
          { label: "Grading", value: "Code only", note: "no LLM judge", icon: <ShieldMark /> },
          { label: "Game Version", value: "v0.9.4", note: "commit 55d2a8a7", icon: <DieMark /> },
        ]}
      />

      <LedgerSplit seam="&">
        <LedgerPlaque
          title="Scene & Ruling"
          icon={<ScalesMark />}
          note="A riveted plaque with a crimson cloth ribbon, pull-quote action, fixed dice, and diamond bullets."
        >
          <p className="up-action-quote">“I duck behind the overturned spice cart and loose an arrow at the watch captain.”</p>
          <h3>Fixed Rolls</h3>
          <div className="up-dice">
            {[17, 6, 14, 20, 9].map((n, i) => (
              <span key={i}>{n}</span>
            ))}
          </div>
          <h3>What Code Checks</h3>
          <ul>
            <li>
              Resolves attack roll against <code>AC 16</code> with half cover from the cart.
            </li>
            <li>Spends one arrow from inventory and rolls weapon damage cleanly.</li>
            <li>Does not invent extra actions or speak for the hero.</li>
          </ul>
          <details className="up-note-fold">
            <summary>Encounter Notes</summary>
            <p>The cart stands 25 feet from the gatehouse arch and grants half cover (+2 AC) along the south lane.</p>
          </details>
        </LedgerPlaque>

        <LedgerPlaque
          title="Marks & Controls"
          icon={<ShieldMark />}
          aside={
            <>
              <LedgerPips runs={[{ pass: true }, { pass: true }, { pass: true }]} />
              <LedgerVerdict status="pass" />
            </>
          }
        >
          <h3>Seals &amp; Swatches</h3>
          <div className="flex flex-wrap items-center gap-3">
            <LedgerSeal size="sm">1</LedgerSeal>
            <LedgerSeal>I</LedgerSeal>
            <LedgerSeal tone="gold" size="sm">
              12
            </LedgerSeal>
            <LedgerSeal tone="gold">94</LedgerSeal>
            <LedgerSeal tone="paper" size="sm">
              &amp;
            </LedgerSeal>
            <div className="flex items-center gap-2 pl-2">
              {BOARD_MODELS.slice(0, 4).map((m) => (
                <LedgerSwatch key={m.id} color={m.color} />
              ))}
            </div>
          </div>

          <h3>Run Pips &amp; Verdicts</h3>
          <div className="flex flex-col gap-1.5 font-sans">
            <div className="flex items-center gap-3">
              <LedgerPips runs={[{ pass: true }, { pass: true }, { pass: true }]} />
              <LedgerVerdict status="pass" />
            </div>
            <div className="flex items-center gap-3">
              <LedgerPips runs={[{ pass: true }, { pass: false }, { pass: true }]} />
              <LedgerVerdict status="flaky" />
            </div>
            <div className="flex items-center gap-3">
              <LedgerPips runs={[{ pass: false }, { pass: false }, { pass: false }]} />
              <LedgerVerdict status="fail" />
            </div>
          </div>

          <h3>Metadata Stamps</h3>
          <dl className="up-stamps">
            <div>
              <dt>Suite</dt>
              <dd>v0.4</dd>
            </div>
            <div>
              <dt>Effort</dt>
              <dd>medium</dd>
            </div>
            <div>
              <dt>Commit</dt>
              <dd>55d2a8a7</dd>
            </div>
          </dl>

          <h3>Board Actions &amp; Pill Tabs</h3>
          <div className="flex flex-col gap-3">
            <div className="up-board-actions">
              <a href="#board" className="up-board-btn">
                See Every Run
              </a>
              <a href="#board" className="up-board-btn is-ghost">
                How It Works
              </a>
            </div>
            <div className="up-pill-tabs !justify-start" role="group" aria-label="Sample runs">
              {["Run 1", "Run 2", "Run 3"].map((label) => (
                <button key={label} type="button" aria-pressed={runTab === label} onClick={() => setRunTab(label)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </LedgerPlaque>
      </LedgerSplit>

      <div className="up-charts">
        <LedgerBarChart
          title="GM Intelligence"
          icon={<DieMark />}
          note="Share of adventure runs finished cleanly and rulings right"
          better="higher"
          ticks={[0, 20, 40, 60, 80, 100]}
          bars={BOARD_MODELS.map((m) => ({ id: m.id, name: m.name, value: m.score, label: String(m.score), color: m.color }))}
        />
        <LedgerBarChart
          title="Time per Task"
          icon={<HourglassMark />}
          note="Median seconds from player action to GM answer"
          better="lower"
          tick={(n) => `${n}s`}
          bars={BOARD_MODELS.map((m) => ({ id: m.id, name: m.name, value: m.seconds, label: m.seconds.toFixed(1), color: m.color }))}
        />
        <LedgerBarChart
          title="Cost per Task"
          icon={<CoinMark />}
          note="Cents per player action at public list rates"
          better="lower"
          tick={(n) => `${n}¢`}
          bars={BOARD_MODELS.map((m) => ({ id: m.id, name: m.name, value: m.cents, label: m.cents.toFixed(1), color: m.color }))}
        />
      </div>

      <LedgerTradeChart
        title="GM Intelligence"
        caption="Each dotted line joins one maker’s models. Up and to the left is smarter for less."
        measures={BOARD_TRADE_MEASURES}
        points={BOARD_MODELS.map((m) => ({
          id: m.id,
          name: m.name,
          group: m.group,
          color: m.color,
          score: m.score,
          values: { cost: m.cents, time: m.seconds },
        }))}
      />

      <div className="up-boards">
        <LedgerLeaderboard
          title="Storytelling"
          icon={<BookMark />}
          note="Share of runs across 4 adventures that reach their ending cleanly"
          entries={BOARD_MODELS.map((m) => ({ id: m.id, name: m.name, color: m.color, value: m.story }))}
        />
        <LedgerLeaderboard
          title="Combat & Space"
          icon={<SwordsMark />}
          note="Share of runs across compound turns, cover and tactical space calls ruled right"
          entries={BOARD_MODELS.map((m) => ({ id: m.id, name: m.name, color: m.color, value: m.combat }))}
        />
      </div>
    </div>
  )
}

// The faces both looks set. Ledger reads in the serif with its forms in the sans, and the game sets its labels in Syne Mono where Ledger's prompts take JetBrains Mono.
const faces = [
  { name: "Display", note: "Cinzel Decorative · game titles and buttons, Ledger titles", className: "font-display text-2xl" },
  { name: "Serif", note: "Literata · narration, and Ledger's reading text", className: "font-serif text-lg" },
  { name: "Sans", note: "Rethink Sans · forms, tables, and all of Ledger's desk", className: "font-sans text-lg" },
]

function FacesDemo() {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {faces.map((face) => (
        <div key={face.name} className="flex flex-col gap-1">
          <span className={siteLabel}>{face.name}</span>
          <span className={face.className}>The Sealed Door</span>
          <span className="text-xs text-white/50">{face.note}</span>
        </div>
      ))}
    </div>
  )
}

// The desktop app's icon, and its die cut from the tile as the site's favicon, at the sizes each is seen.
const icons = [
  { name: "App icon", note: "The desktop app, on its tile", src: "/images/app-icon.png", sizes: [128, 64, 32] },
  { name: "Favicon", note: "The same die without the tile", src: "/images/favicon.png", sizes: [128, 32, 16] },
]

function IconsDemo() {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {icons.map((icon) => (
        <div key={icon.name} className="flex flex-col gap-3">
          <span className={siteLabel}>
            {icon.name} <span className="normal-case tracking-normal text-white/50">{icon.note}</span>
          </span>
          <div className="flex items-end gap-5">
            {icon.sizes.map((size) => (
              <div key={size} className="flex flex-col items-center gap-1">
                <img src={icon.src} alt="" width={size} height={size} />
                <span className="font-mono text-3xs text-white/50">{size}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

// Every icon a page draws, on the site, in the desktop app or on D20 Bench, and where each is used. Shared means
// packages/ui, which both the site and the app render. `pnpm icons:check` fails when this falls behind the code.
// The pen's set (`@d20/ui/pen-icons`) is every Lucide shape pages use, redrawn by `pnpm icons:draw`.
type Where = "Site" | "App" | "Shared" | "Bench" | "Dev"
const penIcons: { name: string; Icon: PenIcon; where: Where[] }[] = [
  { name: "Activity", Icon: PenActivity, where: ["Site"] },
  { name: "AlertCircle", Icon: PenAlertCircle, where: ["Site", "App"] },
  { name: "AlertTriangle", Icon: PenAlertTriangle, where: ["Site", "App", "Shared"] },
  { name: "ArrowLeft", Icon: PenArrowLeft, where: ["Site", "App", "Dev"] },
  { name: "ArrowRight", Icon: PenArrowRight, where: ["Site", "App", "Shared", "Dev"] },
  { name: "ArrowUp", Icon: PenArrowUp, where: ["App", "Dev"] },
  { name: "ArrowUpRight", Icon: PenArrowUpRight, where: ["Shared"] },
  { name: "BookOpen", Icon: PenBookOpen, where: ["App", "Shared", "Dev"] },
  { name: "BookText", Icon: PenBookText, where: ["Site"] },
  { name: "BowArrow", Icon: PenBowArrow, where: ["Shared"] },
  { name: "Box", Icon: PenBox, where: ["Site"] },
  { name: "Boxes", Icon: PenBoxes, where: ["Site"] },
  { name: "Camera", Icon: PenCamera, where: ["Site", "Dev"] },
  { name: "Check", Icon: PenCheck, where: ["Site", "App", "Shared"] },
  { name: "CheckCircle", Icon: PenCheckCircle, where: ["Site"] },
  { name: "CheckCircle2", Icon: PenCheckCircle2, where: ["Site"] },
  { name: "ChevronDown", Icon: PenChevronDown, where: ["Site", "App", "Shared", "Dev"] },
  { name: "ChevronFirst", Icon: PenChevronFirst, where: ["Shared"] },
  { name: "ChevronLast", Icon: PenChevronLast, where: ["Shared"] },
  { name: "ChevronLeft", Icon: PenChevronLeft, where: ["App", "Shared", "Dev"] },
  { name: "ChevronRight", Icon: PenChevronRight, where: ["Site", "App", "Shared", "Dev"] },
  { name: "ChevronsLeft", Icon: PenChevronsLeft, where: ["App"] },
  { name: "ChevronsRight", Icon: PenChevronsRight, where: ["Site", "App"] },
  { name: "CircleHelp", Icon: PenCircleHelp, where: ["Site", "Dev"] },
  { name: "ClipboardCopy", Icon: PenClipboardCopy, where: ["Site"] },
  { name: "ClipboardList", Icon: PenClipboardList, where: ["Site"] },
  { name: "Clock3", Icon: PenClock3, where: ["Site"] },
  { name: "Coins", Icon: PenCoins, where: ["Site", "Shared"] },
  { name: "Compass", Icon: PenCompass, where: ["Site", "App", "Shared"] },
  { name: "Copy", Icon: PenCopy, where: ["Site", "App"] },
  { name: "Dices", Icon: PenDices, where: ["Site", "App", "Shared"] },
  { name: "Download", Icon: PenDownload, where: ["Site", "App"] },
  { name: "Expand", Icon: PenExpand, where: ["Site", "App"] },
  { name: "ExternalLink", Icon: PenExternalLink, where: ["Site", "App"] },
  { name: "Eye", Icon: PenEye, where: ["Site", "App", "Shared", "Dev"] },
  { name: "FileCode2", Icon: PenFileCode2, where: ["Site"] },
  { name: "Flag", Icon: PenFlag, where: ["Site", "Shared"] },
  { name: "Footprints", Icon: PenFootprints, where: ["Shared"] },
  { name: "Gamepad2", Icon: PenGamepad2, where: ["Site", "App"] },
  { name: "GitBranch", Icon: PenGitBranch, where: ["Site"] },
  { name: "Hammer", Icon: PenHammer, where: ["Dev"] },
  { name: "HandCoins", Icon: PenHandCoins, where: ["Site"] },
  { name: "Heart", Icon: PenHeart, where: ["Shared"] },
  { name: "Home", Icon: PenHome, where: ["Site"] },
  { name: "Image", Icon: PenImage, where: ["Site"] },
  { name: "ImagePlus", Icon: PenImagePlus, where: ["Site"] },
  { name: "Inbox", Icon: PenInbox, where: ["Site"] },
  { name: "Info", Icon: PenInfo, where: ["Site"] },
  { name: "Layers", Icon: PenLayers, where: ["Site"] },
  { name: "List", Icon: PenList, where: ["Dev"] },
  { name: "Loader", Icon: PenLoader, where: ["Site"] },
  { name: "Loader2", Icon: PenLoader2, where: ["Shared"] },
  { name: "Lock", Icon: PenLock, where: ["App", "Shared"] },
  { name: "Map", Icon: PenMap, where: ["Site", "Dev"] },
  { name: "MapPin", Icon: PenMapPin, where: ["Site"] },
  { name: "Maximize2", Icon: PenMaximize2, where: ["Site"] },
  { name: "Menu", Icon: PenMenu, where: ["Site"] },
  { name: "MessageSquare", Icon: PenMessageSquare, where: ["Site", "App", "Shared", "Dev"] },
  { name: "Mic", Icon: PenMic, where: ["Shared"] },
  { name: "Minus", Icon: PenMinus, where: ["Shared"] },
  { name: "MoreHorizontal", Icon: PenMoreHorizontal, where: ["Shared"] },
  { name: "Package", Icon: PenPackage, where: ["Shared"] },
  { name: "Palette", Icon: PenPalette, where: ["Site"] },
  { name: "PanelLeftClose", Icon: PenPanelLeftClose, where: ["Site"] },
  { name: "Pencil", Icon: PenPencil, where: ["Shared", "Dev"] },
  { name: "Pin", Icon: PenPin, where: ["Site"] },
  { name: "Play", Icon: PenPlay, where: ["Site", "App"] },
  { name: "Plus", Icon: PenPlus, where: ["Site", "Shared"] },
  { name: "RefreshCw", Icon: PenRefreshCw, where: ["Site", "App"] },
  { name: "RotateCcw", Icon: PenRotateCcw, where: ["Site", "Shared", "Dev"] },
  { name: "RotateCw", Icon: PenRotateCw, where: ["Site"] },
  { name: "Save", Icon: PenSave, where: ["Site"] },
  { name: "ScrollText", Icon: PenScrollText, where: ["Site", "Shared"] },
  { name: "Search", Icon: PenSearch, where: ["Site", "App", "Shared", "Dev"] },
  { name: "Settings", Icon: PenSettings, where: ["App"] },
  { name: "Shield", Icon: PenShield, where: ["Site", "App", "Shared", "Dev"] },
  { name: "ShieldAlert", Icon: PenShieldAlert, where: ["Site", "Shared"] },
  { name: "ShieldCheck", Icon: PenShieldCheck, where: ["Site", "App", "Shared"] },
  { name: "ShieldUser", Icon: PenShieldUser, where: ["Site"] },
  { name: "Shrink", Icon: PenShrink, where: ["Site", "App"] },
  { name: "Sparkles", Icon: PenSparkles, where: ["Site", "App", "Shared", "Dev"] },
  { name: "Star", Icon: PenStar, where: ["Shared"] },
  { name: "Store", Icon: PenStore, where: ["Shared"] },
  { name: "Swords", Icon: PenSwords, where: ["Site", "App", "Shared"] },
  { name: "Terminal", Icon: PenTerminal, where: ["Site", "App"] },
  { name: "Trash2", Icon: PenTrash2, where: ["Site", "App"] },
  { name: "User", Icon: PenUser, where: ["Site"] },
  { name: "UserRoundX", Icon: PenUserRoundX, where: ["Site"] },
  { name: "Users", Icon: PenUsers, where: ["Site", "App", "Shared", "Dev"] },
  { name: "Wand2", Icon: PenWand2, where: ["Site", "App", "Dev"] },
  { name: "X", Icon: PenX, where: ["Site", "App", "Shared", "Dev"] },
  { name: "XCircle", Icon: PenXCircle, where: ["Site"] },
  { name: "Zap", Icon: PenZap, where: ["Shared"] },
  { name: "ZoomIn", Icon: PenZoomIn, where: ["Site"] },
  { name: "ZoomOut", Icon: PenZoomOut, where: ["Site"] },
]

// Drawn one at a time rather than by the script: Ledger's marks and its sun and moon, all in pen ink, GitHub's mark,
// the game's padlock, and the one Heroicon left.
const drawnIcons: { name: string; note: string; where: Where[]; icon: ReactNode }[] = [
  { name: "DieMark", note: "Ledger ink", where: ["Bench"], icon: <DieMark /> },
  { name: "CoinMark", note: "Ledger ink", where: ["Site", "Bench"], icon: <CoinMark /> },
  { name: "HourglassMark", note: "Ledger ink", where: ["Site", "Bench"], icon: <HourglassMark /> },
  { name: "BookMark", note: "Ledger ink", where: ["Site", "Bench"], icon: <BookMark /> },
  { name: "ScalesMark", note: "Ledger ink", where: ["Bench"], icon: <ScalesMark /> },
  { name: "SwordsMark", note: "Ledger ink", where: ["Site", "Bench"], icon: <SwordsMark /> },
  { name: "WandMark", note: "Ledger ink", where: ["Site", "Bench"], icon: <WandMark /> },
  { name: "ShieldMark", note: "Ledger ink", where: ["Site", "Bench"], icon: <ShieldMark /> },
  { name: "SunInk", note: "Ledger ink · theme switch", where: ["Shared"], icon: <SunInk /> },
  { name: "MoonInk", note: "Ledger ink · theme switch", where: ["Shared"], icon: <MoonInk /> },
  { name: "GitHubMark", note: "GitHub’s own", where: ["Bench"], icon: <GitHubMark size={24} /> },
  { name: "LockIcon", note: "Locked adventure", where: ["App"], icon: <LockIcon className="" /> },
  { name: "D20Icon", note: "Stage Home emblem", where: ["Shared"], icon: <D20Icon className="h-6 w-6" /> },
  { name: "D20RollIcon", note: "Numbered d20 roll badge", where: ["Site"], icon: <D20RollIcon value={20} className="size-7" /> },
  { name: "ChevronDoubleLeft", note: "Heroicons", where: ["Site"], icon: <ChevronDoubleLeftIcon /> },
]

function IconCell({ name, note, where, children }: { name: string; note?: string; where: Where[]; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 rounded-lg border border-white/10 p-3 text-center">
      <span className="flex size-8 items-center justify-center text-white/85 [&_svg]:size-6">{children}</span>
      <span className="w-full truncate font-mono text-3xs text-white/80" title={name}>
        {name}
      </span>
      {note && <span className="text-4xs text-white/45">{note}</span>}
      <span className="flex flex-wrap justify-center gap-1">
        {where.map((w) => (
          <span key={w} className="rounded bg-white/8 px-1 font-mono text-4xs text-white/55">
            {w}
          </span>
        ))}
      </span>
    </div>
  )
}

function IconSetDemo() {
  const grid = "grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8"
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <span className={siteLabel}>
          Pen <span className="normal-case tracking-normal text-white/50">{penIcons.length} icons, each a Lucide shape redrawn by Ledger’s pen</span>
        </span>
        <div className={grid}>
          {penIcons.map(({ name, Icon, where }) => (
            <IconCell key={name} name={name} where={where}>
              <Icon />
            </IconCell>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <span className={siteLabel}>
          Drawn <span className="normal-case tracking-normal text-white/50">our own marks, each drawn by hand, and one Heroicon</span>
        </span>
        <div className={grid}>
          {drawnIcons.map(({ name, note, where, icon }) => (
            <IconCell key={name} name={name} note={note} where={where}>
              {icon}
            </IconCell>
          ))}
        </div>
      </div>
    </div>
  )
}

// Hover ring: cards answer the pointer in place, never by lifting. See `hover-ring` in components/theme.css.
function HoverRingDemo() {
  const card = "hover-ring flex min-h-32 flex-col items-center justify-center gap-2 rounded-xl border p-5 text-center"
  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-[60ch] font-serif text-sm leading-relaxed text-white/60">
        A faint amber 8px ring grows from the edge over 500ms on the steepest ease-in-out. Nothing moves, so nothing shifts. Colour and border changes ride the same duration-500 ease-max.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <a href="#hover-ring" className={cn(card, "border-white/15 bg-[#0d0d13] hover:border-accent-300/45")}>
          <span className="font-display text-lg text-white">Card</span>
          <span className="font-mono text-3xs text-white/50">hover-ring hover:border-accent-300/45</span>
        </a>
        <a href="#hover-ring" className={cn(card, "group border-dashed border-white/20 bg-[radial-gradient(circle_at_50%_35%,rgba(252,211,77,0.06),rgba(13,13,19,0.92))] hover:border-accent-300/45")}>
          <span className="font-display text-lg text-white transition-colors duration-500 ease-max group-hover:text-accent-200">Dashed Card</span>
          <span className="font-mono text-3xs text-white/50">children: duration-500 ease-max</span>
        </a>
      </div>
    </div>
  )
}

// Which tab each tile is under. Icons has its own tab, popups and faces are shared, and everything else is the game's.
const ICONS = new Set(["Icons", "Icon Set"])
const SHARED = new Set(["Faces", "Dialog", "Alert Dialog", "Hover Card", "Toast", "Tooltip", "Menu"])

const tiles: Tile[] = [
  { name: "Icons", full: true, demo: <IconsDemo /> },
  { name: "Icon Set", full: true, demo: <IconSetDemo /> },
  { name: "Faces", full: true, demo: <FacesDemo /> },
  { name: "Typography", full: true, demo: <TypographyDemo /> },
  { name: "Narration", full: true, demo: <NarrationDemo /> },
  { name: "Stage Chrome", full: true, demo: <ChromeDemo /> },
  { name: "Speech Button", demo: <SpeechDemo /> },
  { name: "Action Dock", full: true, demo: <ActionDemo /> },
  { name: "Action Dock, a Way On", full: true, demo: <WayOfferDemo /> },
  { name: "Party", full: true, demo: <PartyDemo /> },
  { name: "Hero Select", full: true, demo: <HeroSelectDemo /> },
  { name: "Quest Journal & Lore Book", full: true, demo: <JournalDemo /> },
  { name: "Examine", full: true, demo: <ExamineDemo /> },
  { name: "Tactics Lens", full: true, demo: <TacticsDemo /> },
  { name: "Moving By Pointing", full: true, demo: <StepsDemo /> },
  { name: "Stage Moments", full: true, demo: <MomentsDemo /> },
  { name: "Narrator Offer", full: true, demo: <NarratorDemo /> },
  { name: "Colors", full: true, demo: <ColorsDemo /> },
  { name: "Button", full: true, demo: <ButtonDemo /> },
  { name: "Hover Ring", full: true, demo: <HoverRingDemo /> },
  {
    name: "Badge",
    demo: (
      <div className="flex flex-wrap gap-2">
        <Badge>Default</Badge>
        <Badge variant="secondary">Secondary</Badge>
        <Badge variant="destructive">Destructive</Badge>
        <Badge variant="outline">Outline</Badge>
      </div>
    ),
  },
  {
    name: "Chip",
    demo: (
      // Over art, as on adventure cards, so the dark chip's translucent plate reads.
      <div className="flex flex-wrap gap-2 rounded-md bg-[url(/images/app/backgrounds/d20-hero.webp)] bg-cover bg-center p-3">
        <Chip>Dark</Chip>
        <Chip tone="amber">Amber</Chip>
        <Chip tone="primary">Primary</Chip>
      </div>
    ),
  },
  { name: "Option", wide: true, demo: <OptionDemo /> },
  { name: "Switch", demo: <SwitchDemo /> },
  { name: "Fields", wide: true, demo: <FieldsDemo /> },
  {
    name: "Dialog",
    demo: (
      <Dialog>
        <DialogTrigger className={buttonClassName("outline")}>Open</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>The Sealed Door</DialogTitle>
            <DialogDescription>Runes glow faintly across the stone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost">Leave It</Button>
            <Button>Read the Runes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ),
  },
  {
    name: "Alert Dialog",
    demo: (
      <AlertDialog>
        <AlertDialogTrigger className={buttonClassName("destructive")}>Delete</AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete This Hero?</AlertDialogTitle>
            <AlertDialogDescription>Runes glow faintly across the stone. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    ),
  },
  {
    name: "Hover Card",
    demo: (
      <HoverCard>
        <HoverCardTrigger href="#hover-card" className="cursor-default underline decoration-dotted underline-offset-4">Kordavos</HoverCardTrigger>
        <HoverCardContent>A walled city on the edge of the Valkarr woods.</HoverCardContent>
      </HoverCard>
    ),
  },
  {
    name: "Toast",
    demo: (
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => toast.success("Hero saved")}>
          Success
        </Button>
        <Button variant="outline" onClick={() => toast.error("The roll could not be sent.")}>
          Error
        </Button>
      </div>
    ),
  },
  {
    name: "Tooltip",
    demo: (
      <Tip label="Roll initiative">
        <Button variant="outline">Hover me</Button>
      </Tip>
    ),
  },
  {
    name: "Menu",
    demo: (
      <Menu>
        <MenuTrigger className={buttonClassName("outline")}>Account</MenuTrigger>
        <MenuContent>
          <MenuItem value="heroes">My heroes</MenuItem>
          <MenuItem value="settings">Settings</MenuItem>
          <MenuSeparator />
          <MenuItem value="out">Sign out</MenuItem>
        </MenuContent>
      </Menu>
    ),
  },
  {
    name: "Drawer",
    demo: (
      <Drawer side="right">
        <DrawerTrigger className={buttonClassName("outline")}>Open</DrawerTrigger>
        <DrawerContent className="h-full w-80 gap-3 p-6">
          <DrawerTitle className="font-display text-lg">Revisions</DrawerTitle>
          <DrawerDescription className="text-sm text-white/70">Earlier saves of this page.</DrawerDescription>
          <DrawerClose className={buttonClassName("outline", undefined, "mt-auto")}>Done</DrawerClose>
        </DrawerContent>
      </Drawer>
    ),
  },
  {
    name: "File Input",
    demo: (
      <FileInput accept="image/*" multiple>
        <FileInputTrigger className={buttonClassName("outline")}>Add images</FileInputTrigger>
        <FileInputList aria-label="Images" className="mt-2 flex flex-col gap-1 text-xs text-white/70">
          <FileInputItem>
            {({ file }) => (
              <span>
                {file.name} {formatFileSize(file.size)}
              </span>
            )}
          </FileInputItem>
        </FileInputList>
      </FileInput>
    ),
  },
  {
    name: "Collapsible",
    demo: (
      <Collapsible>
        <CollapsibleTrigger className={buttonClassName("ghost")}>Inventory</CollapsibleTrigger>
        <CollapsiblePanel>
          <p className="pt-2 text-sm text-white/80">Longsword, rope, two torches.</p>
        </CollapsiblePanel>
      </Collapsible>
    ),
  },
  {
    name: "Accordion",
    demo: (
      <Accordion multiple className="flex flex-col gap-1">
        {[
          ["pack", "Pack", "Bedroll, rations, a tinderbox."],
          ["purse", "Purse", "Twelve silver and a copper ring."],
        ].map(([value, label, text]) => (
          <AccordionItem key={value} value={value}>
            <AccordionHeader className="m-0">
              <AccordionTrigger className={buttonClassName("ghost")}>{label}</AccordionTrigger>
            </AccordionHeader>
            <AccordionPanel>
              <p className="pt-1 pb-2 text-sm text-white/80">{text}</p>
            </AccordionPanel>
          </AccordionItem>
        ))}
      </Accordion>
    ),
  },
  {
    name: "Progress",
    demo: (
      <Progress value={55} aria-label="Quest progress" className="flex w-48 flex-col gap-1">
        <span className="text-xs text-white/70">Quest progress, 55%</span>
        <ProgressTrack className="h-2 overflow-hidden rounded-full bg-white/15">
          <ProgressIndicator className="h-full rounded-full bg-amber-300" />
        </ProgressTrack>
      </Progress>
    ),
  },
  {
    name: "Avatar",
    demo: (
      <div className="flex gap-3">
        <Avatar>
          <AvatarImage src="/images/app/backgrounds/black-paper.png" alt="" />
          <AvatarFallback>JP</AvatarFallback>
        </Avatar>
        <Avatar>
          <AvatarFallback>AB</AvatarFallback>
        </Avatar>
      </div>
    ),
  },
  {
    name: "Alert",
    wide: true,
    demo: (
      <div className="flex flex-col gap-3">
        <Alert>
          <AlertTitle>Saved</AlertTitle>
          <AlertDescription>Your hero is ready.</AlertDescription>
        </Alert>
        <Alert variant="destructive">
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>The roll could not be sent.</AlertDescription>
        </Alert>
      </div>
    ),
  },
  {
    name: "Card",
    full: true,
    demo: <CardVariants />,
  },
  {
    name: "Table",
    wide: true,
    demo: (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Hero</TableHead>
            <TableHead>Class</TableHead>
            <TableHead className="text-right">HP</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Tharos</TableCell>
            <TableCell>Fighter</TableCell>
            <TableCell className="text-right">12</TableCell>
          </TableRow>
          <TableRow>
            <TableCell>Lyra</TableCell>
            <TableCell>Wizard</TableCell>
            <TableCell className="text-right">7</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    ),
  },
  {
    name: "Pagination",
    wide: true,
    demo: (
      <Pagination aria-label="Turns" pageCount={12} defaultPage={5} siblings={2}>
        <PaginationList>
          {({ items }) => (
            <>
              <PaginationItem>
                <PaginationFirst />
              </PaginationItem>
              <PaginationItem>
                <PaginationPrevious />
              </PaginationItem>
              {items.map((item) => (
                <PaginationItem key={item}>{typeof item === "number" ? <PaginationLink page={item} /> : <PaginationEllipsis />}</PaginationItem>
              ))}
              <PaginationItem>
                <PaginationNext />
              </PaginationItem>
              <PaginationItem>
                <PaginationLast />
              </PaginationItem>
            </>
          )}
        </PaginationList>
      </Pagination>
    ),
  },
  {
    name: "Section Plate",
    wide: true,
    demo: (
      <div>
        <SectionPlate>Adventures</SectionPlate>
        <Rule />
      </div>
    ),
  },
  {
    name: "Section Divider",
    wide: true,
    demo: <SectionDivider>Intro Adventures</SectionDivider>,
  },
  {
    name: "Loading",
    demo: (
      <div className="relative h-32">
        <LoadingAnimation scroll={false} />
      </div>
    ),
  },
  {
    name: "Image Header",
    full: true,
    demo: <ImageHeader {...headerImage("https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/meeting-at-the-stones.png")} title="Image Header" subtitle="Subtitle" imageAlt="Meeting at the stones" variant="compact" />,
  },
]

type Look = "game" | "ledger" | "shared" | "icons"
const LOOKS: { look: Look; name: string; note: string }[] = [
  { look: "game", name: "Game", note: "The dark stage: play, the desktop app, and every screen that is played." },
  { look: "ledger", name: "Ledger", note: "Parchment, for pages that are read (Updates, About, Terms), used (Admin, the Asset Library), and hung as a board (D20 Bench)." },
  { look: "shared", name: "Shared", note: "Faces and popups that both looks use." },
  { look: "icons", name: "Icons", note: "App icon, favicon, pen-drawn Lucide icons, and hand-drawn marks." },
]

// The tab is kept in the address, as /ui?look=ledger, so a link opens on it.
function useLook(initial: Look): [Look, (look: Look) => void] {
  const [look, setLook] = useState<Look>(initial)
  useEffect(() => {
    const given = new URLSearchParams(window.location.search).get("look")
    if (given === "ledger" || given === "shared" || given === "icons") setLook(given)
  }, [])
  const choose = (next: Look) => {
    const apply = () => {
      setLook(next)
      const url = new URL(window.location.href)
      if (next === "game") url.searchParams.delete("look")
      else url.searchParams.set("look", next)
      window.history.replaceState(null, "", url)
    }
    const crossingTheme = (look === "ledger") !== (next === "ledger")
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const startTransition = (document as Document & { startViewTransition?: (cb: () => void) => unknown }).startViewTransition
    if (crossingTheme && !reduceMotion && typeof startTransition === "function") {
      startTransition.call(document, () => flushSync(apply))
    } else {
      apply()
    }
  }
  return [look, choose]
}

function Tiles({ list }: { list: Tile[] }) {
  return (
    <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
      {list.map((tile, i) => (
        // Isolated, so a panel's page layer (z-panel) stays in its tile and passes under the site header.
        <section
          key={tile.name}
          id={tile.name.toLowerCase().replace(/\s+/g, "-")}
          className={cn(cardVariants({ variant: "quiet" }), "enter-rise relative isolate flex min-w-0 flex-col gap-4 overflow-hidden p-4", tile.wide && "md:col-span-2", tile.full && "md:col-span-2 lg:col-span-4")}
          style={{ "--i": Math.min(i, 8) } as CSSProperties}
        >
          <h2 className={siteLabel}>
            {String(i + 1).padStart(2, "0")} {tile.name}
          </h2>
          <div className="flex-1">{tile.demo}</div>
        </section>
      ))}
    </div>
  )
}

const STARTER_PROMPT = "Follow https://d20adventures.com/ui/starter.md to build a custom UI system and live /ui catalog for my game."

// The page's hero and tab bar are the exact same boxes in every tab, set in explicit pixel sizes rather than either
// look's tokens, so switching between Game, Ledger, Shared, and Icons has zero layout shift. Only the tab ink changes.
function Head({ look, setLook, ledger }: { look: Look; setLook: (look: Look) => void; ledger: boolean }) {
  const [copied, setCopied] = useState(false)

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(STARTER_PROMPT)
      setCopied(true)
      toast.success("Prompt copied")
      setTimeout(() => setCopied(false), 1600)
    } catch {
      toast.error("Could not copy to clipboard")
    }
  }

  return (
    <>
      <header className="relative overflow-hidden bg-[#010104] pt-[96px] pb-[40px] text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-[center_46%] bg-no-repeat brightness-[1.22] saturate-[1.12]"
          style={{ backgroundImage: `url(${served("/images/app/backgrounds/d20-hero.webp")})` }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(1,1,4,0.56) 0%, rgba(1,1,4,0.12) 44%, rgba(1,1,4,0.34) 100%), linear-gradient(180deg, rgba(1,1,4,0.22) 0%, rgba(1,1,4,0.04) 50%, rgba(1,1,4,0.48) 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[44px]"
          style={{
            background: "linear-gradient(180deg, transparent 0%, rgba(1,1,4,0.65) 62%, #010104 100%)",
          }}
        />
        <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-[24px] px-4 lg:grid-cols-[minmax(0,1fr)_520px] lg:gap-[36px]">
          <div>
            <h1
              className="m-0 font-display font-normal text-accent-300"
              style={{ margin: 0, color: "#fcd34d", fontSize: "clamp(48px, 6vw, 76px)", lineHeight: "1.02", textShadow: "0 4px 28px rgba(0,0,0,0.95)" }}
            >
              D20 UI
            </h1>
            <p
              className="m-0 mt-[10px] font-display font-medium tracking-[0.06em] text-white/90"
              style={{ margin: "10px 0 0", fontSize: "clamp(16px, 1.5vw, 20px)", lineHeight: "26px", textShadow: "0 2px 14px rgba(0,0,0,0.9)" }}
            >
              Game UI Starter Kit for your AI Agents
            </p>
          </div>

          <div
            className="rounded-[4px] border border-brass/45 bg-[#0b0a09]/85 p-[14px_16px] backdrop-blur-md"
            style={{ boxShadow: "0 16px 40px rgba(0,0,0,0.7), inset 0 1px 0 rgba(252,211,77,0.14)" }}
          >
            <div className="mb-[8px] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] leading-[16px] uppercase tracking-[0.16em] text-accent-300">Agent Starter Prompt</span>
                <a
                  href="/ui/starter.md"
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[11px] leading-[16px] text-white/55 underline decoration-white/25 underline-offset-4 transition-colors hover:text-accent-300 hover:decoration-accent-300"
                >
                  starter.md
                </a>
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={copyPrompt}
                className="min-w-[116px] border-brass/50 bg-action-900/80 font-mono text-[11px] uppercase tracking-[0.1em] text-white hover:border-accent-300"
              >
                {copied ? <PenCheck className="size-3.5 text-emerald-300" aria-hidden="true" /> : <PenCopy className="size-3.5" aria-hidden="true" />}
                {copied ? "Copied" : "Copy Prompt"}
              </Button>
            </div>
            <p className="m-0 font-mono text-[12px] leading-[19px] text-white/90" style={{ margin: 0, fontSize: 12, lineHeight: "19px" }}>
              {STARTER_PROMPT}
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4">
        <div role="tablist" aria-label="Look" className={cn("mt-[16px] flex gap-[24px] border-b", ledger ? "border-[var(--up-line)]" : "border-white/10")}>
          {LOOKS.map((l) => (
            <button
              key={l.look}
              type="button"
              role="tab"
              aria-selected={look === l.look}
              onClick={() => setLook(l.look)}
              style={{ fontSize: 14, lineHeight: "20px", padding: "10px 0" }}
              className={cn(
                "-mb-px border-b-2 border-transparent font-sans font-medium transition-colors",
                ledger ? "text-[var(--up-muted)] hover:text-[var(--up-strong)] aria-selected:border-[var(--up-accent)] aria-selected:text-[var(--up-strong)]" : "text-white/55 hover:text-white aria-selected:border-accent aria-selected:text-white"
              )}
            >
              {l.name}
            </button>
          ))}
        </div>
        <p className={cn("m-0 mt-[12px] font-sans", ledger ? "text-[var(--up-muted)]" : "text-white/55")} style={{ margin: "12px 0 0", fontSize: 14, lineHeight: "22px" }}>
          {LOOKS.find((l) => l.look === look)?.note}
        </p>
      </div>
    </>
  )
}

/**
 * /ui, in four tabs. Game is the dark stage's components. Ledger turns the page itself to parchment, header and all,
 * so the header's switch shows it light or dark: a reading page in both looks side by side, then the desk. Shared is
 * faces and popups that both looks use. Icons holds the app icon, favicon, pen-drawn icons, and hand-drawn marks.
 */
export function Showcase({ initialLook = "game" }: { initialLook?: Look }) {
  const [look, setLook] = useLook(initialLook)
  const ledger = look === "ledger"

  const list =
    look === "icons"
      ? tiles.filter((tile) => ICONS.has(tile.name))
      : look === "shared"
        ? tiles.filter((tile) => SHARED.has(tile.name))
        : tiles.filter((tile) => !SHARED.has(tile.name) && !ICONS.has(tile.name))

  return (
    <div className={ledger ? "updates-page !pt-0" : undefined}>
      <Head look={look} setLook={setLook} ledger={ledger} />
      <div className="mx-auto max-w-6xl px-4 pb-12">
        {ledger ? (
          <>
            <p className="up-label !mt-8" id="reading">
              01 Reading
            </p>
            <LedgerDemo />
            <p className="up-label !mt-16" id="desk">
              02 Desk
            </p>
            <DeskSample />
            <p className="up-label !mt-16" id="board">
              03 Board
            </p>
            <BoardSample />
          </>
        ) : (
          <Tiles list={list} />
        )}
      </div>
    </div>
  )
}
