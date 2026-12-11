import type { Id } from "@/convex/_generated/dataModel"
import type { ShownSponsor } from "@/convex/sponsors"
import type { Adventure } from "@/types/adventure"
import type { PCTemplate } from "@/types/character"
import type { LeaderboardEntry } from "@d20/ui/ledger/leaderboard"
import type { CardInfo } from "@d20/ui/stage/character-card"
import type { OrderEntry } from "@d20/ui/stage/turn-order"

export type BreakMode = "demo" | "worst" | "empty" | "one" | "thousand"

export type BreakUser = {
  id: string
  email: string | undefined
  username: string | null
  firstName: string | null
  lastName: string | null
  imageUrl: string
  createdAt: string
  isAdmin: boolean
  banned: boolean
  publicMetadata?: { banReason?: string }
}

const HERO_BASE: Omit<PCTemplate, "id" | "name" | "image" | "race" | "archetype" | "appearance"> = {
  type: "pc",
  gender: "Female",
  personality: "Calm under pressure, watchful of every exit.",
  background: "Former harbor guard turned lantern-bearer.",
  motivation: "Keep the party alive through the night.",
  attributes: { strength: 14, dexterity: 12, constitution: 14, intelligence: 10, wisdom: 13, charisma: 11 },
  skills: ["Perception", "Athletics"],
  equipment: [{ name: "Longsword" }, { name: "Chain Mail" }],
  spells: [],
  specialAbilities: [],
  effects: [],
  hitPoints: 24,
}

export const DEMO_USERS: BreakUser[] = [
  {
    id: "u-1",
    email: "lyra@example.com",
    username: "lyra_vale",
    firstName: "Lyra",
    lastName: "Vale",
    imageUrl: "/images/d20.jpg",
    createdAt: "2026-08-12T15:00:00.000Z",
    isAdmin: true,
    banned: false,
  },
  {
    id: "u-2",
    email: "garlan@example.com",
    username: "garlan",
    firstName: "Garlan",
    lastName: "Stone",
    imageUrl: "/images/d20.jpg",
    createdAt: "2026-09-04T15:00:00.000Z",
    isAdmin: false,
    banned: false,
  },
  {
    id: "u-3",
    email: "silas@example.com",
    username: "silas_k",
    firstName: "Silas",
    lastName: "Kerr",
    imageUrl: "/images/d20.jpg",
    createdAt: "2026-10-19T15:00:00.000Z",
    isAdmin: false,
    banned: true,
  },
]

export const WORST_USERS: BreakUser[] = [
  {
    id: "w-1",
    email: "bartholomew.fitzgerald@northwind-industries-holdings.example.com",
    username: "aleksandra_wisniewska_kowalczyk_official",
    firstName: "Aleksandra",
    lastName: "Wiśniewska-Kowalczyk",
    imageUrl: "/images/does-not-exist-404.webp",
    createdAt: "2025-12-31T23:30:00-08:00",
    isAdmin: false,
    banned: false,
  },
  {
    id: "w-2",
    email: "first.last+billing-notifications@sub.department.region.example.test",
    username: "thisisaverylongusernamethatisallowed",
    firstName: "Christopher Alexander",
    lastName: "Montgomery III",
    imageUrl: "",
    createdAt: "1970-01-01T00:00:00.000Z",
    isAdmin: false,
    banned: true,
  },
  {
    id: "w-3",
    email: "a@b.test",
    username: null,
    firstName: null,
    lastName: null,
    imageUrl: "/images/does-not-exist-404.webp",
    createdAt: "",
    isAdmin: false,
    banned: false,
  },
  {
    id: "w-4",
    email: "fox@example.org",
    username: "fox",
    firstName: "🦊",
    lastName: "Fox",
    imageUrl: "",
    createdAt: "2026-11-01T12:00:00.000Z",
    isAdmin: false,
    banned: false,
  },
  {
    id: "w-5",
    email: "priya@example.org",
    username: "priya",
    firstName: "👩🏽‍💻 Priya",
    lastName: "Subramanian",
    imageUrl: "",
    createdAt: "2026-11-02T12:00:00.000Z",
    isAdmin: false,
    banned: false,
  },
  {
    id: "w-6",
    email: "han@example.org",
    username: "ngoc_han",
    firstName: "Đặng Thị Ngọc Hân",
    lastName: null,
    imageUrl: "",
    createdAt: "2026-11-03T12:00:00.000Z",
    isAdmin: true,
    banned: false,
  },
  {
    id: "w-7",
    email: "sam@example.org",
    username: "dana",
    firstName: "  dana  ",
    lastName: "   ",
    imageUrl: "",
    createdAt: "2026-11-04T12:00:00.000Z",
    isAdmin: false,
    banned: false,
  },
  {
    id: "w-8",
    email: "noor@example.org",
    username: "j",
    firstName: "نور الهدى عبد الرحمن",
    lastName: null,
    imageUrl: "",
    createdAt: "2026-11-05T12:00:00.000Z",
    isAdmin: false,
    banned: false,
  },
]

export const THOUSAND_USERS: BreakUser[] = Array.from({ length: 1000 }, (_, i) => ({
  id: `t-${i}`,
  email: i % 5 === 0 ? `member.${i}@northwind-industries-holdings.example.com` : `player${i}@example.com`,
  username: `player_${i + 1}`,
  firstName: i % 3 === 0 ? "Aleksandra" : i % 3 === 1 ? "Jo" : "王秀英",
  lastName: i % 3 === 0 ? `Wiśniewska-${i + 1}` : null,
  imageUrl: "",
  createdAt: "2026-10-01T12:00:00.000Z",
  isAdmin: i === 0,
  banned: i % 19 === 0,
}))

export const DEMO_ORDER: OrderEntry[] = [
  { id: "lyra", name: "Lyra Vale", portrait: "/images/d20.jpg", standing: { kind: "hero", hitPoints: 22, maximum: 26, armorClass: 15 } },
  { id: "garlan", name: "Garlan Stone", standing: { kind: "hero", hitPoints: 30, maximum: 30, armorClass: 18 } },
  { id: "bandit", name: "Harbor Cutthroat", npc: true, standing: { kind: "wound", word: "Hurt" } },
]

export const WORST_ORDER: OrderEntry[] = [
  { id: "o-1", name: "🦊 Fox", portrait: "/images/does-not-exist-404.webp", standing: { kind: "hero", hitPoints: 999, maximum: 1284, temporary: 150, armorClass: 28 }, conditions: "Concentrating On Spirit Guardians, Prone, Poisoned, Frightened, Restrained" },
  { id: "o-2", name: "Christopher Alexander Montgomery III", standing: { kind: "hero", hitPoints: 1, maximum: 120, armorClass: 19 } },
  { id: "o-3", name: "  Sam   Lee ", standing: { kind: "dying", successes: 2, failures: 2 } },
  { id: "o-4", name: "dana", standing: { kind: "hero", hitPoints: 14, maximum: 14, armorClass: 12 } },
  { id: "o-5", name: "Đặng Thị Ngọc Hân", npc: true, standing: { kind: "wound", word: "Bloodied" } },
  { id: "o-6", name: "王秀英", npc: true, standing: { kind: "dead" } },
  { id: "o-7", name: "J", standing: { kind: "stable" } },
]

export const DEMO_CARD: CardInfo = {
  id: "lyra",
  name: "Lyra Vale",
  role: "Level 3 Human Wizard",
  portrait: "/images/d20.jpg",
  standing: { kind: "hero", hitPoints: 22, maximum: 26, armorClass: 15, inspired: true },
  gear: {
    copper: 4200,
    armor: { id: "leather", name: "Leather Armor", category: "Light" },
    shield: false,
    weapons: [{ id: "dagger", name: "Dagger", bonus: 5, damage: "1d4+3 piercing", coatable: true }],
    pack: [{ index: 0, kind: "equipment", id: "rations", name: "Rations", count: 5, description: "Dried trail food." }],
    attunement: { used: 1, limit: 3 },
    coinLabel: "42 gp",
  },
  canManageGear: true,
}

export const WORST_CARD: CardInfo = {
  id: "worst-card",
  name: "Aleksandra Wiśniewska-Kowalczyk of Benachrichtigungseinstellungen",
  role: "Senior Product Design Engineer, Platform Infrastructure — Level 20 Archmage",
  portrait: "/images/does-not-exist-404.webp",
  standing: { kind: "hero", hitPoints: 1284, maximum: 1284, temporary: 450, armorClass: 29, inspired: true },
  attitude: "friendly",
  merchant: { id: "m-1", name: "Bartholomew Fitzgerald’s Emporium of Rare & Unbreakable Curiosities" },
  conditions: "Concentrating On Wall Of Force, Poisoned, Exhaustion 4, Prone, Incapacitated",
  gear: {
    copper: 128450099,
    armor: { id: "plate", name: "Mithral Half-Plate of the Northern Citadel & Harbor Watch", category: "Medium" },
    shield: true,
    weapons: [
      {
        id: "blade",
        name: "Benachrichtigungseinstellungen Greatsword +3",
        bonus: 14,
        damage: "2d6+9 slashing + 2d8 radiant",
        coatable: true,
        coated: { poisonId: "wyvern-venom", poisonName: "Wyvern Venom", hitsLeft: 3 },
      },
    ],
    pack: [
      {
        index: 0,
        kind: "poison",
        id: "vial",
        name: "Concentrated Basilisk-Oil Vial (Unbreakable-Label-Edition-v12)",
        count: 1284,
        description: "Coats one piercing or slashing weapon with potent alchemical venom for three strikes.",
        coatablePoison: true,
      },
      {
        index: 1,
        kind: "equipment",
        id: "cloak",
        name: "Weatherproof Cloak of the Northwind Industries Holdings Caravan",
        count: 1,
        description: "Keeps rain off in winter crossings across the outer shoals.",
        equippable: "armor",
      },
    ],
    attunement: { used: 3, limit: 3 },
    coinLabel: "1,284,500 gp 9 sp 9 cp",
  },
  canManageGear: true,
  about: "Paramètres de confidentialité et de sécurité. <script>alert(1)</script> &amp; **bold** text should render literally without overflowing the dark card.",
}

export const DEMO_HEROES: PCTemplate[] = [
  { ...HERO_BASE, id: "h-1", name: "Lyra Vale", image: "/images/d20.jpg", race: "Human", archetype: "Wizard", appearance: "Cloaked in indigo." },
  { ...HERO_BASE, id: "h-2", name: "Garlan Stone", image: "/images/d20.jpg", race: "Dwarf", archetype: "Fighter", appearance: "Broad-shouldered." },
]

export const WORST_HEROES: PCTemplate[] = [
  {
    ...HERO_BASE,
    id: "wh-1",
    name: "Aleksandra Wiśniewska-Kowalczyk",
    image: "/images/does-not-exist-404.webp",
    race: "High-Mountain Dragonborn",
    archetype: "Senior Oath of the Watchers Paladin",
    appearance: "Tall",
    personality: "Benachrichtigungseinstellungen — never leaves a lantern unlit or an oath unbroken, even when marching 1,284 miles through freezing coastal fog.",
  },
  {
    ...HERO_BASE,
    id: "wh-2",
    name: "Đặng Thị Ngọc Hân",
    image: "",
    race: "Elf",
    archetype: "Ranger",
    appearance: "Swift",
    personality: "Quiet scout.",
  },
  {
    ...HERO_BASE,
    id: "wh-3",
    name: "J",
    image: "/images/does-not-exist-404.webp",
    race: "",
    archetype: "",
    appearance: "",
    personality: "",
    background: "",
  },
]

export const DEMO_ADVENTURE: Adventure = {
  id: "adv-1",
  title: "The Midnight Summons",
  adventurePlanId: "midnight-summons",
  settingId: "realm-of-myr",
  runType: "campaign",
  party: [{ ...DEMO_HEROES[0], userId: "u-1" }],
  turns: [],
  startedAt: "2026-10-01T12:00:00.000Z",
}

export const WORST_ADVENTURE: Adventure = {
  id: "adv-w",
  title: "The Unbreakable Chronicle of Benachrichtigungseinstellungen & the Harbor Watch",
  adventurePlanId: "midnight-summons",
  settingId: "realm-of-myr",
  runType: "practice",
  party: [{ ...WORST_HEROES[0], userId: "u-1" }],
  turns: [],
  startedAt: "2026-10-01T12:00:00.000Z",
}

export const DEMO_LEADERBOARD: LeaderboardEntry[] = [
  { id: "m-1", name: "Claude Sonnet", color: "#2b4a7e", value: 92, href: "#m-1" },
  { id: "m-2", name: "Gemini Pro", color: "#b7832c", value: 87, href: "#m-2" },
  { id: "m-3", name: "GPT-5", color: "#7a1f1c", value: 81 },
]

export const WORST_LEADERBOARD: LeaderboardEntry[] = [
  { id: "wm-1", name: "Aleksandra Wiśniewska-Kowalczyk (Preview 2026-12)", color: "#2b4a7e", value: 1284, href: "#wm-1" },
  { id: "wm-2", name: "Benachrichtigungseinstellungen-v12-final", color: "#b7832c", value: 1000000, href: "#wm-2" },
  { id: "wm-3", name: "Đặng Thị Ngọc Hân", color: "#7a1f1c", value: Number.NaN },
  { id: "wm-4", name: "J", color: "#2f6b3f", value: -42.5 },
  { id: "wm-5", name: "نور الهدى عبد الرحمن", color: "#8a5a12", value: 0 },
]

export const DEMO_SPONSOR: ShownSponsor = {
  id: "sp-1" as Id<"demoSponsors">,
  name: "Jane Doe",
  url: "https://example.com",
  message: "Have fun at the table!",
  paidAt: Date.parse("2026-11-01T12:00:00Z"),
}

export const WORST_SPONSOR: ShownSponsor = {
  id: "sp-w" as Id<"demoSponsors">,
  name: "bartholomew.fitzgerald@northwind-industries-holdings.example.com",
  url: "https://example.com/workspaces/acme/projects/q3-launch/docs/9f8e7d6c5b4a",
  message: "Benachrichtigungseinstellungen — <script>alert(1)</script> &amp; **bold** sponsorship message with an unbreakable token https://example.com/very/long/path/without/spaces/that/breaks/narrow/cards",
  paidAt: Date.parse("2025-12-31T23:30:00-08:00"),
}
