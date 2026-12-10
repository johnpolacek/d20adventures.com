import type { KnownLore, LoreBlock, LoreEntry, LoreInline, QuestChapter, QuestFact, QuestJournal, QuestStanding } from "@d20/gm-core/story/journal"
import type { FactionTier } from "@d20/gm-core/story/world-state"
import type { Story } from "./gates-mock"

// The Stage Journal's Quests and Lore pages for Welcome to Kordavos, written from the Realm of Myr's lore and the
// adventure's public scene text. Nothing here gives away a twist: what an encounter hides stays out. Used by /dev/turn,
// where they grow with the scripted turns, and by the Quest Journal & Lore Book tile on /ui.

// Reading text with **bold** names, split into the runs the lore book draws.
const runs = (text: string): LoreInline[] => text.split(/\*\*/).flatMap((part, i): LoreInline[] => (part === "" ? [] : i % 2 ? [{ bold: part }] : [part]))
const p = (text: string): LoreBlock => ({ kind: "paragraph", text: runs(text) })
const h = (text: string): LoreBlock => ({ kind: "heading", text })
const list = (...items: string[]): LoreBlock => ({ kind: "list", items: items.map(runs) })

const HISTORY: KnownLore[] = [
  {
    id: "history-oath-stone",
    category: "history",
    group: "Old Valkara and the First Clans",
    title: "The Oath Stone Compact",
    summary: "Six clans, one stone, and the elves of Faelendar as witness.",
    body: [
      p("Long before the **Asterian Empire** set foot on the coast of the Jade Sea, the southern reaches of Thylún belonged to the Valkaran clans. Their first kings raised the capital of **Verodyn** in a northern valley."),
      p("There six great clans swore a solemn compact on the **Oath Stone**, witnessed by the elves of **Faelendar**:"),
      list("**Valtor**, keepers of the old ways.", "**Drakovan**, whose line became House Blackthorn.", "**Antonov** and **Blackcairn**, both long since scattered.", "**Raskov**, traders even then.", "The royal line of **Verodyn**."),
    ],
  },
  {
    id: "history-northern-war",
    category: "history",
    group: "Old Valkara and the First Clans",
    title: "The Northern War",
    summary: "How a mortal king broke an orc horde, and what the clans swore never to wake.",
    body: [
      p("Old songs remember a bitter war against an orc horde out of the north, and the rise of **Thalor the Warrior King**, who united the clans to break it."),
      p("The songs also remember the sealing of a terrible magic at the war’s end, and a vow that the clans would never wake it again. Few singers agree on what it was."),
    ],
  },
  {
    id: "history-fall-of-verodyn",
    category: "history",
    group: "Old Valkara and the First Clans",
    title: "The Fall of Verodyn",
    body: [
      p("Over the centuries after the war, rivalries between the clans and raids from the north fractured the old kingdom. **Verodyn** fell to ruin, and the road to it was lost in mist and legend."),
      p("The clans that remained gathered along the coast and the river valleys, where trade survived."),
    ],
  },
  {
    id: "history-march-of-davos",
    category: "history",
    group: "The Rise of the March",
    title: "The March of Davos",
    summary: "An Imperial patent over the western frontier, and the unrest that followed it.",
    body: [
      p("Far to the east the **Asterian Empire** grew rich and hungry for land. Dense forests and highland strongholds kept its legions from taking Valkara outright, but the fractured clans could not resist Imperial coin and charters forever."),
      p("**Margrave Aeron Davos**, an Asterian noble, traded his eastern estates for a patent over the western frontier and founded the March. He brought Asterian law, stone roads and ambitious settlers to Kordavos and the coastal plains."),
      h("Years of Unrest"),
      p("Native Valkarans saw their ancestral lands pared back and their customs set aside. Years of unrest and border skirmishes followed."),
    ],
  },
  {
    id: "history-sunfire-peace",
    category: "history",
    group: "The Rise of the March",
    title: "The Sunfire Peace",
    body: [
      p("To cool the bloodshed, the **Sunfire Order** rose to preach harmony between Valkaran reverence for the land and Asterian civic order. Peace returned to the roads and the piers, though old loyalties never truly faded."),
    ],
  },
  {
    id: "history-kordavos-today",
    category: "history",
    group: "Kordavos Today",
    title: "Kordavos, Port of the Jade Sea",
    summary: "Asterian marble beside weathered Valkaran timber.",
    body: [
      p("**Kordavos** stands at the mouth of the Mordava River on the Jade Sea, a bustling port where Asterian marble sits beside weathered Valkaran timber."),
      p("An Imperial governor administers the city for the Emperor, while the aging **Margrave Aeron Davos** holds the northern border fort with no named heir."),
    ],
  },
  {
    id: "history-three-houses",
    category: "history",
    group: "Kordavos Today",
    title: "The Three Old Houses",
    body: [
      p("Three old houses shape the city’s daily life:"),
      list(
        "**House Blackthorn**, descended from old Clan Drakovan, embraced Imperial trade and grew wealthy.",
        "**House Valtor** clings to Valkaran ways and the Church of Valkara.",
        "**House Raskov** prospers through shipping, warehousing and quiet smuggling lanes."
      ),
    ],
  },
  {
    id: "history-harvest-festival",
    category: "history",
    group: "Kordavos Today",
    title: "The Harvest Festival",
    summary: "Music, spices and simmering tension, every autumn.",
    body: [
      p("Each autumn the **Harvest Festival** fills the city square with music, spices and simmering tension. Valkaran harvest pennants hang beside the Imperial standards, and the gates are busier than at any other time of year."),
      p("This year, rumours spread at the stalls of ancient Valkaran relics changing hands in the dark."),
    ],
  },
]

const FAITH: KnownLore[] = [
  {
    id: "faith-immortals",
    category: "faith",
    group: "Immortals in Myr",
    title: "The Immortals",
    summary: "Mortals who ascended through world-shaping deeds.",
    body: [
      p("In Myr, divine magic is granted by **Immortals**, beings who were once mortal and ascended through extraordinary deeds. They rarely walk openly among mortals. They guide, test and meddle through their faithful, their clerics and paladins, and their chosen champions."),
      p("Every land honours its own Immortals. A mortal who seeks ascension must earn the sponsorship of one and accomplish a great trial."),
    ],
  },
  {
    id: "faith-church-of-valkara",
    category: "faith",
    group: "The Church of Valkara",
    title: "The Church of Valkara",
    summary: "Heritage, the wilds and care for the dead.",
    body: [
      p("Rooted in the traditions of the First Clans, the **Church of Valkara** binds heritage, reverence for the wilds and care for the dead. Its temple in Kordavos is tended by **Bishop Nicolai**, **Father Grigori** and **Sister Danica**, with missionaries such as **Sister Mira** on the frontier."),
      h("Its Three Immortals"),
      list("**Thalor the Warrior King**, for soldiers and defenders.", "**Thyra the Wayfinder**, for travellers, rangers and farmers.", "**Dmitriev the Guardian of the Dead**, for the departed and those who mourn them."),
    ],
  },
  {
    id: "faith-thalor",
    category: "faith",
    group: "The Church of Valkara",
    title: "Thalor the Warrior King",
    body: [
      p("Once a mortal king of Verodyn who united the clans and broke an ancient northern invasion, **Thalor** ascended for his victory. Soldiers, guards and defenders of Valkaran tradition honour him, and leave offerings at his shrines before battles and long journeys."),
    ],
  },
  {
    id: "faith-thyra",
    category: "faith",
    group: "The Church of Valkara",
    title: "Thyra the Wayfinder",
    body: [
      p("Druidic mistress of forest paths, harvests and untamed places. **Thyra** is revered by rangers, druids, travellers and farmers. The autumn Harvest Festival gives thanks under her blessing, and the wayside springs along the Marquis Road bear her mark."),
    ],
  },
  {
    id: "faith-dmitriev",
    category: "faith",
    group: "The Church of Valkara",
    title: "Dmitriev, Guardian of the Dead",
    body: [
      p("Solemn shepherd of departed souls, **Dmitriev** sees that the dead rest peacefully and never rise unbidden. His priests oversee burials, ancestral crypts and mourning rites, and stand fiercely against necromancy and grave-breaking."),
    ],
  },
  {
    id: "faith-imperial-church",
    category: "faith",
    group: "Asteris and the Sunfire",
    title: "The Imperial Church of Asteris",
    body: [
      p("Brought westward by the settlers and officials of the Empire. Structured, civic-minded and devoted to law, solar light and Imperial unity, its clergy keep chapels in the **Asterian Quarter** of Kordavos."),
    ],
  },
  {
    id: "faith-sunfire-order",
    category: "faith",
    group: "Asteris and the Sunfire",
    title: "The Sunfire Order",
    summary: "A radiant sunburst, between two peoples.",
    body: [
      p("Founded after the early Valkaran uprisings to mend the rift between native Valkarans and Asterian newcomers. Under a radiant sunburst emblem, the **Sunfire Order** weaves Valkaran stewardship of the land together with Asterian civic harmony, mediating disputes and sheltering pilgrims across the March."),
    ],
  },
  {
    id: "faith-path-of-ending",
    category: "faith",
    group: "Whispered Paths",
    title: "The Path of Ending",
    summary: "A road to Immortality no one names aloud.",
    body: [
      p("Folk tales of the northern frontier speak softly, and never by name, of the **Path of Ending**, a feared road to Immortality through death, ruin and broken oaths."),
      p("Priests of Dmitriev warn that raising the dead or shattering sworn seals draws the gaze of powers best left forgotten beyond the **Ironclad Mountains**."),
    ],
  },
]

const FACTIONS: KnownLore[] = [
  {
    id: "faction-blackthorn",
    category: "factions",
    group: "The Great Houses of Kordavos",
    title: "House Blackthorn",
    summary: "Formerly Clan Drakovan, now rich on Imperial contracts.",
    body: [
      p("The Blackthorns aligned early with the Asterian Empire and built a fortune in coastal shipping, frontier trade and Imperial contracts. The house is led by **Lord Thaddeus Blackthorn** and his sharp-eyed sister **Astrid Blackthorn**, and keeps a grand estate in the Asterian Quarter."),
    ],
  },
  {
    id: "faction-valtor",
    category: "factions",
    group: "The Great Houses of Kordavos",
    title: "House Valtor",
    summary: "Proud keepers of Old Valkaran heritage.",
    body: [
      p("Led by **Lord Vorik Valtor**, with **Lady Seraphina Valtor** and **Larya Halloway** among its prominent voices. Close to the Church of Valkara, the Valtors guard the traditional festivals, the ancestral chapels and Valkaran autonomy against Imperial encroachment."),
    ],
  },
  {
    id: "faction-raskov",
    category: "factions",
    group: "The Great Houses of Kordavos",
    title: "House Raskov",
    body: [
      p("Pragmatic merchants, dock brokers and quiet opportunists, led by **Lady Yvanna Raskov**. The Raskovs profit whoever sits in the governor’s palace, with ties that run from the respectable Counting Houses down to the taverns and hidden stalls of the Lower Districts."),
    ],
  },
  {
    id: "faction-city-watch",
    category: "factions",
    group: "Civic and Imperial Authorities",
    title: "The City Watch",
    summary: "Tariffs, gate registries and festival curfews.",
    body: [
      p("The Empire governs Kordavos through its appointed governor and keeps order in the streets through the **City Watch**, commanded by **Captain Toma Kral**, with gate officers such as **Garlan Ironfist**."),
      p("The Watch enforces tariffs, gate registries and festival curfews, though its reach thins after dark in the Lower Districts."),
    ],
  },
  {
    id: "faction-border-guard",
    category: "factions",
    group: "Civic and Imperial Authorities",
    title: "The Margrave’s Border Guard",
    body: [
      p("**Margrave Aeron Davos** holds the northern marches from his border fort, patrolling the edge of the **Valkarr Forest** and the Northern Wilds against raiders and creeping unrest."),
    ],
  },
  {
    id: "faction-covenant",
    category: "factions",
    group: "Hidden and Shadow Factions",
    title: "The Covenant of the Cowl",
    summary: "Undyed cloaks, no badges.",
    body: [
      p("A secretive, hooded brotherhood said to move beneath the catacombs and back alleys of Kordavos. Its members dress in undyed dark cloaks with no badges, and claim to avenge old betrayals against the Valkaran people."),
    ],
  },
  {
    id: "faction-black-market",
    category: "factions",
    group: "Hidden and Shadow Factions",
    title: "The Black Market",
    body: [
      p("Beneath the crumbling arches of the **Lower Districts**, fences, smugglers and auctioneers trade contraband out of sight of the Watch."),
    ],
  },
  {
    id: "faction-lindrathil",
    category: "factions",
    group: "Peoples Beyond the Walls",
    title: "The Lindrathil of Faelendar",
    summary: "Reclusive elves of the Valkarr Forest.",
    body: [
      p("Reclusive forest elves dwelling deep in the **Valkarr Forest**. For centuries they safeguarded the Oath Stone and ancient Valkaran relics in their vaults. Most keep faith with the woods, among them druids such as **Wollandora**."),
    ],
  },
  {
    id: "faction-hammerdeep",
    category: "factions",
    group: "Peoples Beyond the Walls",
    title: "Hammerdeep",
    body: [p("The dwarven stronghold beneath the **Ironclad Mountains**, renowned for the **Great Forge**, master smithing and steadfast clan alliances.")],
  },
  {
    id: "faction-willowdale",
    category: "factions",
    group: "Peoples Beyond the Walls",
    title: "Willowdale",
    body: [p("The peaceful agricultural hills of the Smallfolk, governed informally by a **Council of Elders**.")],
  },
  {
    id: "faction-corvanne",
    category: "factions",
    group: "Peoples Beyond the Walls",
    title: "Corvanne and the Sarkhan Waste",
    body: [
      p("Far to the west of the March lie the rich merchant republics of **Corvanne**, and beyond them the vast desert of the **Sarkhan Waste**, lands known to Kordavos travellers mostly through spice caravans and distant rumours."),
    ],
  },
]

// The places and people of this adventure, in the order the index lists them. Each is locked until the party finds it.
const PLACES: KnownLore[] = [
  {
    id: "place-south-gate",
    category: "places",
    group: "Kordavos",
    title: "The South Gate",
    summary: "Where the road from the March meets the city wall.",
    body: [
      p("The main gate on the southern wall of Kordavos. Imperial Asterian standards fly beside traditional Valkaran harvest pennants above it, a visible reminder of the city’s uneasy balance."),
      p("At Harvest the line of travellers runs far down the road, while wagons in House Blackthorn colours roll past it without inspection."),
    ],
  },
  {
    id: "place-harvest-square",
    category: "places",
    group: "Kordavos",
    title: "Harvest Square",
    summary: "The heart of the festival.",
    body: [
      p("Beyond the gates, the Valkaran **Harvest Festival** fills the streets with stalls, jugglers and fire-eaters, and the smell of roasted meat and spiced wine."),
    ],
  },
  {
    id: "place-dragonbone-inn",
    category: "places",
    group: "Kordavos",
    title: "The Dragonbone Inn",
    summary: "The closest tavern to the gate.",
    body: [p("Known for its eclectic patrons and storied history, the **Dragonbone Inn** is where many travellers seek lodging on their first night in the city.")],
  },
  {
    id: "place-the-quay",
    category: "places",
    group: "Kordavos",
    title: "The Quay",
    body: [p("The busy docks of Kordavos at the mouth of the Mordava. Gulls cry overhead, and dockworkers haul crates between the ships from dawn to dusk.")],
  },
  {
    id: "place-lower-districts",
    category: "places",
    group: "Kordavos",
    title: "The Lower Districts",
    body: [p("Past the docks, the streets give way to shadowy alleys. The air is stale, and the leaning buildings shut out the sun. The Watch’s reach thins here after dark.")],
  },
  {
    id: "place-silver-serpent",
    category: "places",
    group: "Kordavos",
    title: "The Silver Serpent Tavern",
    body: [p("Dim, and smelling of seawater. Sailors and unsavoury types fill the room, and a map of the sea is carved into one wall.")],
  },
  {
    id: "place-asterian-quarter",
    category: "places",
    group: "Kordavos",
    title: "The Asterian Quarter",
    body: [p("Marble chapels of the Imperial Church and the grand estates of the city’s Imperial families, House Blackthorn’s among them.")],
  },
]

const PEOPLE: KnownLore[] = [
  {
    id: "person-garlan",
    category: "people",
    group: "The City Watch",
    title: "Garlan Ironfist",
    summary: "Gate officer at the South Gate.",
    body: [p("A burly Asterian with a stern face, kind eyes and a well-groomed beard, in polished half-plate and the navy-and-gold tabard of the city guard. Diligent and fair, and in no hurry.")],
  },
  {
    id: "person-toma-kral",
    category: "people",
    group: "The City Watch",
    title: "Captain Toma Kral",
    body: [p("Commander of the **City Watch** of Kordavos.")],
  },
  {
    id: "person-bishop-nicolai",
    category: "people",
    group: "The Church of Valkara",
    title: "Bishop Nicolai",
    body: [p("Head of the **Church of Valkara**’s temple in Kordavos, who gives the festival’s blessing each Harvest.")],
  },
  {
    id: "person-seraphina-valtor",
    category: "people",
    group: "The Great Houses",
    title: "Lady Seraphina Valtor",
    body: [p("One of the most prominent voices of **House Valtor**, and a keeper of its festival traditions.")],
  },
  {
    id: "person-astrid-blackthorn",
    category: "people",
    group: "The Great Houses",
    title: "Astrid Blackthorn",
    summary: "Lord Thaddeus’s sharp-eyed sister.",
    body: [p("Sister to **Lord Thaddeus Blackthorn**, and said to miss very little of what passes in the city.")],
  },
  {
    id: "person-yvanna-raskov",
    category: "people",
    group: "The Great Houses",
    title: "Lady Yvanna Raskov",
    body: [p("Head of **House Raskov**, whose brokers seem to have a hand in every crate that crosses the quay.")],
  },
]

const ALL_LORE: KnownLore[] = [...HISTORY, ...FAITH, ...FACTIONS, ...PLACES, ...PEOPLE]
const LOCKABLE = new Set([...PLACES, ...PEOPLE].map((e) => e.id))

/** The lore book with every place and person not in `found` locked. History, Faith and Factions are always open. */
export function loreBook(found: ReadonlySet<string>): LoreEntry[] {
  return ALL_LORE.map((e) => (LOCKABLE.has(e.id) && !found.has(e.id) ? { id: e.id, category: e.category, locked: true } : e))
}

/** The title of a lore entry, for the demo's controls. */
export const loreTitle = (id: string) => ALL_LORE.find((e) => e.id === id)?.title ?? id

const DISPOSITION: Record<FactionTier, string> = {
  hostile: "They want you gone from Kordavos.",
  wary: "They watch you closely.",
  neutral: "They do not know you yet.",
  friendly: "They speak well of you.",
  allied: "They count you among their own.",
}
const TIERS: [number, FactionTier][] = [
  [-50, "hostile"],
  [-15, "wary"],
  [14, "neutral"],
  [49, "friendly"],
  [100, "allied"],
]
const FACTION_NAMES = { "house-valtor": "House Valtor", "house-raskov": "House Raskov", "city-watch": "Kordavos City Watch", "house-blackthorn": "House Blackthorn" } as const
type FactionId = keyof typeof FACTION_NAMES

/** Each of the adventure's four factions at its score, the ones the party has moved first. */
export function standings(scores: Partial<Record<FactionId, number>>): QuestStanding[] {
  const ids = Object.keys(FACTION_NAMES) as FactionId[]
  const moved = (id: FactionId) => Number((scores[id] ?? 0) !== 0)
  return [...ids]
    .sort((a, b) => moved(b) - moved(a))
    .map((id) => {
      const score = scores[id] ?? 0
      const tier = TIERS.find(([top]) => score <= top)?.[1] ?? "allied"
      return { id, name: FACTION_NAMES[id], score, tier, disposition: DISPOSITION[tier] }
    })
}

/** The campaign so far: the adventures before Welcome to Kordavos. */
export const CHAPTERS: QuestChapter[] = [
  { id: "the-midnight-summons", title: "The Midnight Summons", summary: "A summons from the druid Wollandora drew Thalbern to the Old Standing Stones at midnight." },
  { id: "covert-cargo", title: "Covert Cargo", summary: "A river boat on a quiet fork of the Mordava, and a shipment bound for Kordavos." },
  { id: "the-road-to-kordavos", title: "The Road to Kordavos", summary: "Strangers met on the road to the March of Davos." },
]

const TITLE = "Welcome to Kordavos"

/** The very first turn: nothing settled, no charge given, only the gate found. */
export const FIRST_TURN = {
  quests: { title: TITLE, chapter: "Arrival at Kordavos", facts: [], standings: standings({}), chapters: CHAPTERS } satisfies QuestJournal,
  found: ["place-south-gate", "person-garlan"],
}

/** Partway through the adventure: an objective, a chronicle with a death and outcomes of every tone, and four factions moved. */
export const MID_ADVENTURE = {
  quests: {
    title: TITLE,
    chapter: "Arrival at Kordavos",
    objective: { title: "The Dragonbone Inn", text: "Settle in at the Dragonbone Inn and rest after the day’s excitement." },
    facts: [
      { id: "joined-line", kind: "milestone", text: "You joined the line at the South Gate of Kordavos.", at: "The Gates of Kordavos" },
      { id: "stoneveil", kind: "outcome", tone: "good", text: "Garlan Ironfist welcomed Branka home as a Stoneveil, and asked her no questions.", at: "The Gates of Kordavos" },
      { id: "three-marks", kind: "outcome", tone: "plain", text: "The party paid three marks a head to enter the city.", at: "The Gates of Kordavos" },
      { id: "through-gate", kind: "milestone", tone: "good", text: "You passed through the South Gate into Kordavos.", at: "Through the Gate" },
      { id: "cutpurse", kind: "fallen", tone: "ill", text: "A cutpurse who drew a knife in Harvest Square fell to Branka’s axe, in full view of the Watch.", at: "The Harvest Festival" },
      { id: "watch-names", kind: "outcome", tone: "ill", text: "Captain Toma Kral’s men took the party’s names after the brawl.", at: "The Harvest Festival" },
      { id: "valtor-stall", kind: "outcome", tone: "good", text: "The Valtor stewards thanked you for saving their festival stall.", at: "The Harvest Festival" },
    ],
    standings: standings({ "house-valtor": 56, "house-raskov": 21, "city-watch": -22, "house-blackthorn": -54 }),
    chapters: CHAPTERS,
  } satisfies QuestJournal,
  found: ["place-south-gate", "place-harvest-square", "person-garlan", "person-toma-kral", "person-seraphina-valtor"],
}

/** What Add a Fact writes next on /ui: a fact for the chronicle, and the place or person it brings to light. */
export const MORE: { fact: QuestFact; unlock: string }[] = [
  { fact: { id: "dragonbone", kind: "milestone", text: "You took rooms at the Dragonbone Inn as the sun set.", at: "Evening Falls" }, unlock: "place-dragonbone-inn" },
  { fact: { id: "astrid", kind: "outcome", tone: "good", text: "Astrid Blackthorn took note of your stand at the festival.", at: "The Harvest Festival" }, unlock: "person-astrid-blackthorn" },
  { fact: { id: "quay", kind: "milestone", text: "You came down to the quay at first light.", at: "The Docks" }, unlock: "place-the-quay" },
  { fact: { id: "bishop", kind: "outcome", tone: "plain", text: "Bishop Nicolai gave the festival blessing, and Milos stood in the front row.", at: "Harvest Square" }, unlock: "person-bishop-nicolai" },
  { fact: { id: "raskov-brokers", kind: "outcome", tone: "ill", text: "Your names reached House Raskov’s brokers on the quay.", at: "The Docks" }, unlock: "person-yvanna-raskov" },
  { fact: { id: "lower-districts", kind: "milestone", text: "You followed the alleys past the docks into the Lower Districts.", at: "The Lower Districts" }, unlock: "place-lower-districts" },
  { fact: { id: "silver-serpent", kind: "milestone", text: "You found the Silver Serpent Tavern.", at: "The Silver Serpent Tavern" }, unlock: "place-silver-serpent" },
]

/**
 * The journal as /dev/turn's scripted turns reach it: empty on the intro, an objective once the party is in line,
 * facts as rolls settle, Garlan learned at the counter and Harvest Square once through the gate. `turn` is the index
 * of the turn being told, or -1 before play.
 */
export function turnJournal(turn: number, story: Story): { quests: QuestJournal; found: string[] } {
  const facts: QuestFact[] = []
  const found = ["place-south-gate"]
  let watch = 0
  if (turn >= 1) facts.push({ id: "joined-line", kind: "milestone", text: "You joined the line at the South Gate of Kordavos.", at: "The Gates of Kordavos" })
  if (turn >= 3 && story.pickpocket !== undefined)
    facts.push(
      story.pickpocket
        ? { id: "purse", kind: "outcome", tone: "good", text: "Yeva lifted Oskar’s purse without him noticing.", at: "Light Fingers" }
        : { id: "purse", kind: "outcome", tone: "ill", text: "Oskar caught Yeva’s hand at his purse.", at: "Light Fingers" }
    )
  if (turn >= 5) {
    found.push("person-garlan")
    watch += 18
    facts.push({ id: "stoneveil", kind: "outcome", tone: "good", text: "Garlan Ironfist welcomed Branka home as a Stoneveil, and asked her no questions.", at: "A Stoneveil at the Gate" })
  }
  if (turn >= 7) {
    if (story.pickpocket) facts.push({ id: "marks", kind: "outcome", tone: "plain", text: "Yeva paid the whole party’s toll out of Oskar’s purse.", at: "Three Marks" })
    else if (story.talkedOut !== undefined) {
      watch += story.talkedOut ? 6 : -40
      facts.push(
        story.talkedOut
          ? { id: "marks", kind: "outcome", tone: "good", text: "Yeva talked her way past Garlan’s questions.", at: "Three Marks" }
          : { id: "marks", kind: "outcome", tone: "ill", text: "Garlan warned Yeva he would remember her name this Harvest.", at: "Three Marks" }
      )
    }
  }
  if (turn >= 8) {
    found.push("place-harvest-square")
    facts.push({ id: "through-gate", kind: "milestone", tone: "good", text: "You passed through the South Gate into Kordavos.", at: "Through the Gate" })
  }
  const objective =
    turn >= 8
      ? { title: "The Harvest Square", text: "Enjoy the Harvest Festival and get to know your new companions." }
      : turn >= 1
        ? { title: "Get Through the South Gate", text: "The line has stopped while Garlan takes his time at the barrier. Three marks a head to enter Kordavos at Harvest." }
        : undefined
  return {
    quests: { title: TITLE, chapter: "Arrival at Kordavos", objective, facts, standings: standings({ "city-watch": watch }), chapters: CHAPTERS },
    found,
  }
}
