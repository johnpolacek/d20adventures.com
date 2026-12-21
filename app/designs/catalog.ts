// The design explorations /designs shows: one entry for each lab/<slug>-designs folder, newest first. The folders hold
// the pages themselves, and `pnpm designs:sync` copies them to public/designs/<slug> so the site serves them as static
// files. `pnpm designs:check` (part of typecheck) fails when a folder has no entry here, or an entry names a file that
// is not there. This file imports nothing, so the script can read it.

/** One standalone HTML page of an exploration. `thumb` is a picture of it, 800 by 500, beside it in the folder. */
export type DesignPage = { file: string; name: string; note?: string; thumb?: string }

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
  /** The page that lays the takes side by side. Its picture is preview.jpg in the folder. */
  overview: string
  /** Every other page, each a take of its own. */
  pages?: DesignPage[]
  /** The takes laid out inside the overview, which have no page of their own. */
  options?: string[]
}

export const EXPLORATIONS: Exploration[] = [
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
    count: 3,
    unit: "Takes",
    problem: "What the admin page opens on: stats, recent games, feedback, plans and the content queue. Three takes with real dashboard density and sample data.",
    shipped: "Sidebar. Every admin page has the section sidebar now.",
    overview: "index.html",
    pages: [
      { file: "01-sidebar.html", name: "Sidebar", note: "Sidebar nav with counts and flags.", thumb: "thumbs/01-sidebar.jpg" },
      { file: "02-section-cards.html", name: "Section Cards", note: "One card per sub page.", thumb: "thumbs/02-section-cards.jpg" },
      { file: "03-tabs-and-attention.html", name: "Tabs and Attention", note: "What needs you first.", thumb: "thumbs/03-tabs-and-attention.jpg" },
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
      { file: "01-refined-current.html", name: "Refined Current", note: "The page as it was, fixed.", thumb: "thumbs/refined.jpg" },
      { file: "02-illuminated-codex.html", name: "Illuminated Codex", note: "A parchment leaf with rubric red.", thumb: "thumbs/codex.jpg" },
      { file: "03-cinematic-longform.html", name: "Cinematic Longform", note: "Full-bleed cover and chapter numerals.", thumb: "thumbs/cinematic.jpg" },
      { file: "04-pipeline-blueprint.html", name: "Pipeline Blueprint", note: "A drafting-table schematic.", thumb: "thumbs/blueprint.jpg" },
      { file: "05-magazine-editorial.html", name: "Magazine Editorial", note: "Big headline and a side column of stats.", thumb: "thumbs/magazine.jpg" },
      { file: "06-sticky-stage.html", name: "Sticky Stage", note: "Media stays pinned as the text scrolls.", thumb: "thumbs/stage.jpg" },
      { file: "07-quiet-engineering.html", name: "Quiet Engineering", note: "Fantasy dressing off.", thumb: "thumbs/quiet.jpg" },
      { file: "08-adventurers-journal.html", name: "Adventurer’s Journal", note: "The game’s own journal.", thumb: "thumbs/journal.jpg" },
      { file: "09-plain-codex.html", name: "Plain Codex", note: "One column, half the ornament.", thumb: "thumbs/plaincodex.jpg" },
      { file: "10-night-codex.html", name: "Night Codex", note: "The manuscript on a warm dark leaf.", thumb: "thumbs/nightcodex.jpg" },
      { file: "11-printed-book.html", name: "Printed Book", note: "Smooth cream paper, one red.", thumb: "thumbs/book.jpg" },
      { file: "12-quiet-light.html", name: "Quiet Light", note: "Light first, serif headings.", thumb: "thumbs/quietlight.jpg" },
      { file: "13-quiet-fantasy.html", name: "Quiet Fantasy", note: "The same calm, with Cinzel and amber.", thumb: "thumbs/quietfantasy.jpg" },
      { file: "14-parchment-engineering.html", name: "Parchment Engineering", note: "Quiet structure on codex paper.", thumb: "thumbs/hybrid.jpg" },
      { file: "15-margin-notes.html", name: "Margin Notes", note: "Captions and costs in a right margin.", thumb: "thumbs/margin.jpg" },
      { file: "16-bare-essay.html", name: "Bare Essay", note: "One column and nothing beside it.", thumb: "thumbs/bare.jpg" },
      { file: "17-warm-paper.html", name: "Warm Paper", note: "Parchment as colour only.", thumb: "thumbs/warmpaper.jpg" },
      { file: "18-faint-grain.html", name: "Faint Grain", note: "Parchment as texture only.", thumb: "thumbs/grain.jpg" },
      { file: "19-parchment-header.html", name: "Parchment Header", note: "Parchment in the top bar only.", thumb: "thumbs/header.jpg" },
      { file: "20-parchment-slips.html", name: "Parchment Slips", note: "Parchment on the prompt cards only.", thumb: "thumbs/slips.jpg" },
      { file: "21-paper-sheet.html", name: "Paper Sheet", note: "The article on a pale sheet.", thumb: "thumbs/sheet.jpg" },
      { file: "22-quiet-parchment.html", name: "Quiet Parchment", note: "All of them at once, each kept small.", thumb: "thumbs/quietparchment.jpg" },
      { file: "23-quiet-parchment-refined.html", name: "Quiet Parchment, Refined", note: "The one that shipped.", thumb: "thumbs/refinedparchment.jpg" },
      { file: "24-theme-switch-options.html", name: "Theme Switch Options", note: "Twelve switches and three logo tones.", thumb: "thumbs/themeswitch.jpg" },
    ],
  },
]
