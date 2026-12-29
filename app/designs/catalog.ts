// The design explorations /designs shows: one entry for each lab/<slug>-designs folder, newest first. The folders hold
// the pages themselves, and `pnpm designs:sync` copies them to public/designs/<slug> so the site serves them as static
// files. `pnpm designs:check` (part of typecheck) fails when a folder has no entry here, or an entry names a file that
// is not there. This file imports nothing, so the script can read it.

/**
 * One standalone HTML page of an exploration. `thumb` is a picture of it, 800 by 500, in the folder. `round` is the
 * heading over this page and the ones after it, where the takes came in rounds.
 */
export type DesignPage = { file: string; name: string; note?: string; thumb?: string; round?: string }

export type Exploration = {
  /** lab/<slug>-designs, served at /designs/<slug>/. */
  slug: string
  title: string
  /** The day it was first committed. */
  date: string
  /** How many takes it holds, on one page or many. */
  count: number
  /** What a take is called here: "Layouts", "Options". */
  unit: string
  problem: string
  /** Which take the app wears now, where the history says. */
  shipped?: string
  /** Which take was chosen and is not built yet. */
  picked?: string
  /** What became of it when no take was kept. */
  dropped?: string
  /** The page that lays the takes side by side. Its picture is preview.jpg in the folder. */
  overview: string
  /** Every other page, each a take of its own. */
  pages?: DesignPage[]
  /** The takes laid out inside the overview, which have no page of their own. */
  options?: string[]
}

export const EXPLORATIONS: Exploration[] = [
  {
    slug: "demo-finish",
    title: "After the Demo",
    date: "2026-12-29",
    count: 2,
    unit: "Screens",
    problem:
      "Players finish The Midnight Summons in a browser, and few go on to Covert Cargo in the desktop app. The page they land on talks about hosting, offers the demo they just played, and asks for an AI coding agent without saying what to do if you have none.",
    overview: "index.html",
    shipped: "Both, on the ending of The Midnight Summons and a new page for Covert Cargo, with shorter steps.",
    pages: [
      { file: "a-ending.html", name: "The Ending", note: "The closing panel shows the next adventure and one button that goes to it.", thumb: "thumbs/a.jpg" },
      { file: "b-next.html", name: "The Next Page", note: "One prompt for everyone, and the player’s own AI sets up the rest. A phone gets ways to go on.", thumb: "thumbs/b.jpg" },
    ],
  },
  {
    slug: "demo-page",
    title: "/demo, Two Demos Side by Side",
    date: "2026-12-28",
    count: 3,
    unit: "Layouts",
    problem:
      "The page led with one demo and its video, and put the combat demo in a panel below, over nine sections and 550 words. Three layouts that set the two demos side by side, move the video down and cut the copy to about a hundred words or less.",
    shipped: "A, Two Doors, built on /demo the same day. The Midnight Summons page keeps the longer layout.",
    overview: "index.html",
    pages: [
      { file: "a-two-doors.html", name: "Two Doors", note: "The first screen splits into a cold forest and a hot forge, each a way in.", thumb: "thumbs/a.jpg" },
      { file: "b-two-cards.html", name: "Two Cards", note: "A headline over two framed cards, then the video beside three things a player typed.", thumb: "thumbs/b.jpg" },
      { file: "c-one-stage.html", name: "One Stage", note: "One picture fills the screen, and two plates at its foot change the scene.", thumb: "thumbs/c.jpg" },
    ],
  },
  {
    slug: "ui-header",
    title: "/ui Hero Header & Agent Prompt",
    date: "2026-12-28",
    count: 4,
    unit: "Treatments",
    problem:
      "Using the homepage's monolithic D20 painting (d20-hero.webp) for a much larger D20 UI header with the subhead 'Game UI Starter Kit for your AI Agents' and a minimal copy-paste prompt right above the catalog tabs.",
    shipped: "D, Compact Split Strip, built on /ui with zero layout shift across all four tabs.",
    overview: "index.html",
    pages: [
      { file: "a-monolith.html", name: "Centered Monolith", note: "Full-bleed D20 hero melting into black with huge centered gold title and floating brass prompt card.", thumb: "thumbs/a.jpg" },
      { file: "b-split-stage.html", name: "Asymmetric Split", note: "Left-aligned title and prompt box with the monolithic D20 breathing unobstructed on the right.", thumb: "thumbs/b.jpg" },
      { file: "c-framed-plate.html", name: "Framed Stage Plate + Dock", note: "Brass-framed theatrical banner inside the catalog width with the minimal prompt docked underneath.", thumb: "thumbs/c.jpg" },
      { file: "d-compact-split.html", name: "Compact Split Strip", note: "Vertically compressed D20 strip with large title left, minimal prompt right, keeping catalog tiles high above the fold.", thumb: "thumbs/d.jpg" },
    ],
  },
  {
    slug: "ui-landing",
    title: "/ui Open-Source Starter Page",
    date: "2026-12-27",
    count: 3,
    unit: "Layouts",
    problem:
      "Moving the live component catalog to /ui/d20 opens /ui as an open-source starter architecture page for other game builders, with minimal copy-paste agent prompts and room for theme variations.",
    shipped: "B, The Stage Handbook, built with our Game UI components on /ui.",
    overview: "index.html",
    pages: [
      { file: "a-atelier.html", name: "The Atelier", note: "Warm Ledger parchment matching /assets and /designs, with a tabbed Prompt Workbench and 3-surface strip.", thumb: "thumbs/a.jpg" },
      { file: "b-stage-handbook.html", name: "The Stage Handbook", note: "Dark Game surface with a live Game / Ledger / Shared switcher in the hero and a 2×2 prompt playbook.", thumb: "thumbs/b.jpg" },
      { file: "c-workbench.html", name: "The Starter Desk", note: "LedgerDesk docs layout with sticky left nav, Light/Dark toggle, stacked prompts, and a key-files table.", thumb: "thumbs/c.jpg" },
    ],
  },
  {
    slug: "home-die",
    title: "Home Die",
    date: "2026-12-24",
    count: 8,
    unit: "Dice",
    shipped: "B, Faint Facets, which tilts when pointed at.",
    problem: "The gold die beside the title that takes you home wore a large 20. Eight with hairline sides and a d20’s true edges, four with no number and four with a very small 20.",
    overview: "index.html",
    options: ["Full Die", "Faint Facets", "Tilted", "Lit Face", "Full Die, Small 20", "Faint Facets, Small 20", "Tilted, Small 20", "Gold Face, Small 20"],
  },
  {
    slug: "vr-panel",
    title: "VR Panel",
    date: "2026-12-24",
    count: 3,
    unit: "Designs",
    problem:
      "The panel read in the headset was a plain box with system type. Three that wear the game’s own fonts, colors and buttons, with the scene’s views listed under the story.",
    shipped: "A, the Prompt Card",
    overview: "index.html",
    pages: [
      { file: "a-prompt-card.html", name: "The Prompt Card", note: "The game’s decision card, hung in the air.", thumb: "thumbs/a.jpg" },
      { file: "b-caption-dock.html", name: "Caption and Dock", note: "The story as a caption, with the dock below it.", thumb: "thumbs/b.jpg" },
      { file: "c-journal-page.html", name: "The Journal Page", note: "A parchment page with ribbons for the menu.", thumb: "thumbs/c.jpg" },
    ],
  },
  {
    slug: "adventures-left-right",
    title: "Adventures, Left to Right",
    date: "2026-12-23",
    count: 3,
    unit: "Layouts",
    problem:
      "The home page showed the featured adventure first and its two introductions under it, backward from the order they are played. Three layouts with the introductions on the left and Welcome to Kordavos large on the right.",
    shipped: "The Open Gate, the same day.",
    overview: "index.html",
    pages: [
      { file: "a-gatehouse.html", name: "The Gatehouse", note: "Two framed cards stacked to the height of one big card.", thumb: "thumbs/a.jpg" },
      { file: "b-open-gate.html", name: "The Open Gate", note: "The painting runs off the right edge and fades into the page beside the introductions.", thumb: "thumbs/b.jpg" },
      { file: "c-triptych.html", name: "The Triptych", note: "One band of three tall panels, narrow, narrow, then wide.", thumb: "thumbs/c.jpg" },
    ],
  },
  {
    slug: "host-handle-setup",
    title: "First-Host @handle Setup",
    date: "2026-12-23",
    count: 3,
    unit: "Layouts",
    problem:
      "The first time a host opens a hosted game in the desktop app, we interrupt before they copy a long invite URL so they can claim d20adventures.com/@handle and understand how it works both live and offline.",
    shipped: "The Split Preview, the same day.",
    overview: "index.html",
    pages: [
      { file: "a-split-preview.html", name: "The Split Preview", note: "Form beside a live mini Playbill preview with a Live / Offline toggle.", thumb: "thumbs/a.jpg" },
      { file: "b-two-step.html", name: "The Two-Step Card", note: "Step 1 claims the @handle in one big URL bar; Step 2 adds optional offline details.", thumb: "thumbs/b.jpg" },
      { file: "c-seated-banner.html", name: "The Seated Banner", note: "Inline gold-framed setup panel inside the Hosted Lobby with no nested modal.", thumb: "thumbs/c.jpg" },
    ],
  },
  {
    slug: "host-page",
    title: "The Host’s Page (@handle)",
    date: "2026-12-23",
    count: 3,
    unit: "Layouts",
    problem:
      "Hosts need one easy-to-share link (d20adventures.com/@handle) that invites guests straight into an open table when live and acts as their landing page when offline. Three layouts, each with a Live / Offline toggle.",
    shipped: "The Playbill, the same day.",
    overview: "index.html",
    pages: [
      { file: "a-tavern-door.html", name: "The Tavern Door", note: "Stage hero banner whose lantern lights up when the host opens a table.", thumb: "thumbs/a.jpg" },
      { file: "b-host-ledger.html", name: "The Host’s Ledger", note: "Warm parchment chronicle with a framed table status notice and charter.", thumb: "thumbs/b.jpg" },
      { file: "c-playbill.html", name: "The Playbill", note: "Sticky host identity rail beside a live 3D stage card and campaign log.", thumb: "thumbs/c.jpg" },
    ],
  },
  {
    slug: "adventures-section",
    title: "The Home Page’s Adventures",
    date: "2026-12-22",
    count: 3,
    unit: "Layouts",
    problem:
      "Three equal cards left a hole on the right and gave the largest adventure no more room than its two introductions. Three layouts with Welcome to Kordavos much larger and the introductions as small squares.",
    shipped: "The Arrival, the same day, redrawn with the site’s own image header and the squares under an Intro Adventures divider.",
    overview: "index.html",
    pages: [
      { file: "a-gate.html", name: "The Gate", note: "One big painting, with the two squares stacked to its height.", thumb: "thumbs/a.jpg" },
      { file: "b-marquee.html", name: "The Marquee", note: "The painting runs the full width, and each square sits beside its words.", thumb: "thumbs/b.jpg" },
      { file: "c-arrival.html", name: "The Arrival", note: "The painting fills the window, with the squares in front of it.", thumb: "thumbs/c.jpg" },
    ],
  },
  {
    slug: "healing",
    title: "Healing and Recovery",
    date: "2026-12-21",
    count: 4,
    unit: "Directions",
    problem:
      "Wollandora binds Thalbern’s wounds and the screen hardly changes. Four directions for being healed, bandaged, stabilized or rested, each played with sound over five scenes recorded on the real stage.",
    overview: "index.html",
    options: ["Healer’s Hands", "The Glow", "First Breath", "The Mending"],
  },
  {
    slug: "demo-landing",
    title: "The Demo’s Landing Page",
    date: "2026-12-20",
    count: 3,
    unit: "Pages",
    problem:
      "The Midnight Summons is the one adventure a stranger can play in a browser, and its page showed a painting, a sponsor notice and two equal buttons. Three takes that say what the game is, show it, and lead with one Play button.",
    shipped: "The Stage Door, the same day, with the story and hero card from The Invitation.",
    overview: "index.html",
    pages: [
      { file: "a-invitation.html", name: "The Invitation", note: "Today’s page in today’s order, with one call and a reason to press it.", thumb: "thumbs/a.jpg" },
      { file: "b-stage-door.html", name: "The Stage Door", note: "The first screen shows the game itself, then three moments of play.", thumb: "thumbs/b.jpg" },
      { file: "c-first-turn.html", name: "The First Turn", note: "The page is the opening scene, and Play sends your first move.", thumb: "thumbs/c.jpg" },
    ],
  },
  {
    slug: "tactics-lens",
    title: "The Tactics Lens",
    date: "2026-12-20",
    count: 3,
    unit: "Designs",
    problem:
      "In a fight a player asks: am I close enough to hit him, is he still marked, and which man does the story mean? Three places to put the answers, each on the real stage across five moments of one fight.",
    shipped: "The Tactics Lens, the same day. The write-up had leaned toward a blend.",
    overview: "index.html",
    options: ["The Dock Ledger", "Stage Marks", "The Tactics Lens"],
  },
  {
    slug: "decision-screen",
    title: "The Decision Screen",
    date: "2026-12-19",
    count: 3,
    unit: "Layouts",
    problem:
      "The moment the Game Master asks what your hero does. The reply box was small and the story left the screen while you wrote. Three layouts keep the recent story beside a larger box, each tried on the real stage.",
    picked: "The Bottom Dock, by the write-up. It is not in the game yet.",
    overview: "index.html",
    options: ["The Card, Grown", "The Bottom Dock", "Two Rails"],
  },
  {
    slug: "narrator-opt-in",
    title: "Narrator Opt-In",
    date: "2026-12-16",
    count: 4,
    unit: "Options",
    problem:
      "On the web the narrator’s voice is a 330 MB download, so a solo player has to be asked. Four places to ask, then the download, failure and no-WebGPU states they all share.",
    shipped: "An Offer on the Loading Screen, with the speaker control from the first option.",
    overview: "index.html",
    options: ["A Speaker Control in the Story Panel", "A One-Time Invite Card", "A Tour Stop With a Button", "An Offer on the Loading Screen"],
  },
  {
    slug: "natural-20",
    title: "The Natural 20",
    date: "2026-12-15",
    count: 7,
    unit: "Options",
    problem:
      "A 20 is the one roll every player waits for, and the game marked it on an attack and almost nowhere else. Seven ways to make it land, from a change to one card to a change in the rules. Each mock-up plays the same roll.",
    shipped: "Gold on Every 20 and The Stage Takes the Light, both the same day.",
    overview: "index.html",
    options: ["Gold on Every 20", "The Stage Takes the Light", "The Title Card", "The Table Reacts", "Heroic Inspiration", "The Keepsake", "The Hush"],
  },
  {
    slug: "lobby-page",
    title: "Adventure Lobby",
    date: "2026-11-28",
    count: 6,
    unit: "Designs",
    problem: "Where a party gathers before a game. A guest reads the adventure, takes a seat and chooses a hero, and the host waits for the table to fill.",
    shipped: "Stage Banner & Portrait Gallery, with the hero creator set inside the page.",
    overview: "index.html",
    options: ["Obsidian Table", "Stage Banner & Portrait Gallery", "Tavern Ledger", "Master-Detail Hero Spotlight", "Brass Folio", "Campfire Table"],
  },
  {
    slug: "ai-button",
    title: "The AI Button",
    date: "2026-11-28",
    count: 14,
    unit: "Variants",
    problem: "One button for every action that asks the AI to write or paint. It had to stand apart from the blue of an ordinary press without shouting.",
    shipped: "Starlight Prism. It is the button on every AI action now.",
    overview: "index.html",
    pages: [{ file: "starlight-prism.html", name: "Starlight Prism, Refined", note: "Six takes on the one that was picked.", thumb: "thumbs/starlight-prism.jpg" }],
    options: ["Arcane Amethyst Stone", "Gilded Obsidian", "Starlight Prism", "Ethereal Aether", "Runic Double-Frame", "Arcane Velvet & Brass", "Spellbound Glass", "Illuminated Seal"],
  },
  {
    slug: "hosting-card",
    title: "Hosting Card",
    date: "2026-11-27",
    count: 7,
    unit: "Designs",
    problem: "The card a host watches while guests join: the invite link, the seats, and who plays each hero. Seven designs beside the card as it was.",
    overview: "index.html",
    options: ["Illuminated Frame", "Two-Column War Table", "Stage Banner", "Brass & Hearth Ledger", "Seat Grid Tabletop", "Quiet Obsidian", "Tavern Session Sheet"],
  },
  {
    slug: "area-mark",
    title: "Area Marks for Spells",
    date: "2026-11-24",
    count: 8,
    unit: "Marks",
    problem:
      "How to paint a spell’s area on the ground before it lands, so the table sees who it catches. Eight marks, each a live 3D stage on one clock, on Fireball’s sphere, a cone, a line and a cube.",
    dropped: "All eight, the same day. The stage keeps no area marks.",
    overview: "index.html",
    options: ["Ring", "Sweep", "Hatched", "Rune Circle", "Heat", "Grid Squares", "Caught Only", "Volume"],
  },
  {
    slug: "vision",
    title: "Vision Page",
    date: "2026-11-24",
    count: 8,
    unit: "Pages",
    problem:
      "A page that tracks every feature players love in Baldur’s Gate 3 and how near the game is to each. Eight ways to draw progress, from a character sheet to a campaign map. The numbers were a first guess.",
    shipped: "Quest Journal was the pick. The live page was then rebuilt on Ledger, with themes in place of acts.",
    overview: "index.html",
    pages: [
      { file: "01-character-sheet.html", name: "Character Sheet", note: "Each group is an ability score.", thumb: "thumbs/01-character-sheet.jpg" },
      { file: "02-skill-tree.html", name: "Skill Tree", note: "A node lights once a feature plays.", thumb: "thumbs/02-skill-tree.jpg" },
      { file: "03-boss-fight.html", name: "Boss Fight", note: "Every feature matched lands a hit.", thumb: "thumbs/03-boss-fight.jpg" },
      { file: "04-quest-journal.html", name: "Quest Journal", note: "The one that was picked.", thumb: "thumbs/04-quest-journal.jpg" },
      { file: "05-feature-grid.html", name: "Feature Grid", note: "One tile a feature.", thumb: "thumbs/05-feature-grid.jpg" },
      { file: "06-illuminated-tome.html", name: "Illuminated Tome", note: "An open book, one tab a chapter.", thumb: "thumbs/06-illuminated-tome.jpg" },
      { file: "07-campaign-map.html", name: "Campaign Map", note: "A road of landmarks, drawn in ink.", thumb: "thumbs/07-campaign-map.jpg" },
      { file: "08-saga-scroll.html", name: "Saga Scroll", note: "Five books down one long scroll.", thumb: "thumbs/08-saga-scroll.jpg" },
    ],
  },
  {
    slug: "favicon",
    title: "Favicon",
    date: "2026-11-23",
    count: 16,
    unit: "Takes",
    problem: "A die that still reads at 16 pixels. Each take is shown in a tab bar and from 16 to 96 pixels, and a click makes it the page’s own icon.",
    shipped: "App Die, No Tile: the desktop app’s die, cut from its tile onto transparency.",
    overview: "index.html",
    options: [
      "Desktop App Icon",
      "App Die, No Tile",
      "Faceted Indigo",
      "App Tile",
      "Line Die",
      "Bold Line Die",
      "Die With 20",
      "Natural 20",
      "Front Face",
      "D Monogram",
      "D20 Wordmark",
      "Ledger Stamp",
      "Wax Seal",
      "Shield",
      "Knockout",
      "Adaptive",
    ],
  },
  {
    slug: "nav-highlight",
    title: "Nav Highlight",
    date: "2026-11-23",
    count: 14,
    unit: "Marks",
    problem: "How the admin sidebar marks the section you are in. Fourteen marks side by side, each in Ledger’s light and dark, with their hover beside them.",
    shipped: "A small outline diamond before the name, with heavier words and no fill.",
    overview: "index.html",
  },
  {
    slug: "admin-dashboard",
    title: "Admin Dashboard",
    date: "2026-11-22",
    count: 13,
    unit: "Takes",
    problem:
      "What the admin page opens on: stats, recent games, feedback, plans and the content queue. Thirteen takes in one day: six with a strong idea each, four with almost nothing, then three with real dashboard density.",
    shipped: "Sidebar, from the third round. Every admin page has the section sidebar now.",
    overview: "index.html",
    pages: [
      { file: "round-1/01-morning-brief.html", name: "Morning Brief", note: "One column you read.", thumb: "thumbs/round-1-01-morning-brief.jpg", round: "Round 1: Six Ideas" },
      { file: "round-1/02-mission-control.html", name: "Mission Control", note: "A dense live grid.", thumb: "thumbs/round-1-02-mission-control.jpg" },
      { file: "round-1/03-triage-inbox.html", name: "Triage Inbox", note: "Every problem is an item to clear.", thumb: "thumbs/round-1-03-triage-inbox.jpg" },
      { file: "round-1/04-guildhall-ledger.html", name: "Guildhall Ledger", note: "An account book of the realm.", thumb: "thumbs/round-1-04-guildhall-ledger.jpg" },
      { file: "round-1/05-console.html", name: "Console", note: "Terminal output and a command line.", thumb: "thumbs/round-1-05-console.jpg" },
      { file: "round-1/06-player-journey.html", name: "Player Journey", note: "Funnel, drop-off and cohorts.", thumb: "thumbs/round-1-06-player-journey.jpg" },
      { file: "round-2/01-list.html", name: "List", note: "Six rows, one number each.", thumb: "thumbs/round-2-01-list.jpg", round: "Round 2: Minimal" },
      { file: "round-2/02-sentence.html", name: "Sentence", note: "One sentence of linked numbers.", thumb: "thumbs/round-2-02-sentence.jpg" },
      { file: "round-2/03-numbers.html", name: "Numbers", note: "Six big numbers in a grid.", thumb: "thumbs/round-2-03-numbers.jpg" },
      { file: "round-2/04-quiet.html", name: "Quiet", note: "Only what needs you.", thumb: "thumbs/round-2-04-quiet.jpg" },
      { file: "01-sidebar.html", name: "Sidebar", note: "Sidebar nav with counts and flags.", thumb: "thumbs/01-sidebar.jpg", round: "Round 3: Real Dashboard Density" },
      { file: "02-section-cards.html", name: "Section Cards", note: "One card per sub page.", thumb: "thumbs/02-section-cards.jpg" },
      { file: "03-tabs-and-attention.html", name: "Tabs and Attention", note: "What needs you first.", thumb: "thumbs/03-tabs-and-attention.jpg" },
    ],
  },
  {
    slug: "updates-index",
    title: "Updates Index",
    date: "2026-11-21",
    count: 4,
    unit: "Layouts",
    problem: "The list of posts had a small picture and a narrow column. Four layouts widen the page and grow the image, with two real posts and six sample ones.",
    picked: "Wide Rows for the newest post, over a plain list from a second round that was not kept. The page has changed again since.",
    overview: "index.html",
    pages: [
      { file: "a-feature-grid.html", name: "Feature + Grid", note: "A split feature over a card grid.", thumb: "thumbs/a-feature-grid.jpg" },
      { file: "b-wide-rows.html", name: "Wide Rows", note: "The image takes half of each row.", thumb: "thumbs/b-wide-rows.jpg" },
      { file: "c-big-stack.html", name: "Big Stack", note: "One post per screen.", thumb: "thumbs/c-big-stack.jpg" },
      { file: "d-lead-and-list.html", name: "Lead + List", note: "A wide hero, a list and a rail.", thumb: "thumbs/d-lead-and-list.jpg" },
    ],
  },
  {
    slug: "update-page",
    title: "Update Page",
    date: "2026-11-21",
    count: 24,
    unit: "Pages",
    problem:
      "How a long post should read. The same article is set 23 ways over three rounds: eight wide takes, eight readable siblings of the best two, then seven doses of parchment. A last page tries twelve light and dark switches.",
    shipped: "Quiet Parchment, Refined. It became Ledger, the look of this page and every reading page.",
    overview: "index.html",
    pages: [
      { file: "01-refined-current.html", name: "Refined Current", note: "The page as it was, fixed.", thumb: "thumbs/refined.jpg", round: "Round 1: Eight Wide Takes" },
      { file: "02-illuminated-codex.html", name: "Illuminated Codex", note: "A parchment leaf with rubric red.", thumb: "thumbs/codex.jpg" },
      { file: "03-cinematic-longform.html", name: "Cinematic Longform", note: "Full-bleed cover and chapter numerals.", thumb: "thumbs/cinematic.jpg" },
      { file: "04-pipeline-blueprint.html", name: "Pipeline Blueprint", note: "A drafting-table schematic.", thumb: "thumbs/blueprint.jpg" },
      { file: "05-magazine-editorial.html", name: "Magazine Editorial", note: "Big headline and a side column of stats.", thumb: "thumbs/magazine.jpg" },
      { file: "06-sticky-stage.html", name: "Sticky Stage", note: "Media stays pinned as the text scrolls.", thumb: "thumbs/stage.jpg" },
      { file: "07-quiet-engineering.html", name: "Quiet Engineering", note: "Fantasy dressing off.", thumb: "thumbs/quiet.jpg" },
      { file: "08-adventurers-journal.html", name: "Adventurer’s Journal", note: "The game’s own journal.", thumb: "thumbs/journal.jpg" },
      { file: "09-plain-codex.html", name: "Plain Codex", note: "One column, half the ornament.", thumb: "thumbs/plaincodex.jpg", round: "Round 2: Readable Siblings" },
      { file: "10-night-codex.html", name: "Night Codex", note: "The manuscript on a warm dark leaf.", thumb: "thumbs/nightcodex.jpg" },
      { file: "11-printed-book.html", name: "Printed Book", note: "Smooth cream paper, one red.", thumb: "thumbs/book.jpg" },
      { file: "12-quiet-light.html", name: "Quiet Light", note: "Light first, serif headings.", thumb: "thumbs/quietlight.jpg" },
      { file: "13-quiet-fantasy.html", name: "Quiet Fantasy", note: "The same calm, with Cinzel and amber.", thumb: "thumbs/quietfantasy.jpg" },
      { file: "14-parchment-engineering.html", name: "Parchment Engineering", note: "Quiet structure on codex paper.", thumb: "thumbs/hybrid.jpg" },
      { file: "15-margin-notes.html", name: "Margin Notes", note: "Captions and costs in a right margin.", thumb: "thumbs/margin.jpg" },
      { file: "16-bare-essay.html", name: "Bare Essay", note: "One column and nothing beside it.", thumb: "thumbs/bare.jpg" },
      { file: "17-warm-paper.html", name: "Warm Paper", note: "Parchment as colour only.", thumb: "thumbs/warmpaper.jpg", round: "Round 3: Quiet Light With Parchment" },
      { file: "18-faint-grain.html", name: "Faint Grain", note: "Parchment as texture only.", thumb: "thumbs/grain.jpg" },
      { file: "19-parchment-header.html", name: "Parchment Header", note: "Parchment in the top bar only.", thumb: "thumbs/header.jpg" },
      { file: "20-parchment-slips.html", name: "Parchment Slips", note: "Parchment on the prompt cards only.", thumb: "thumbs/slips.jpg" },
      { file: "21-paper-sheet.html", name: "Paper Sheet", note: "The article on a pale sheet.", thumb: "thumbs/sheet.jpg" },
      { file: "22-quiet-parchment.html", name: "Quiet Parchment", note: "All of them at once, each kept small.", thumb: "thumbs/quietparchment.jpg" },
      { file: "23-quiet-parchment-refined.html", name: "Quiet Parchment, Refined", note: "The one that shipped.", thumb: "thumbs/refinedparchment.jpg" },
      { file: "24-theme-switch-options.html", name: "Theme Switch Options", note: "Twelve switches and three logo tones.", thumb: "thumbs/themeswitch.jpg", round: "Round 4: Theme Switch" },
    ],
  },
]
