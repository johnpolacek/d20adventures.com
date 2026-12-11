"use client"

// The Examine plate with real rules behind it, for /ui and the dev pages: a small cast of heroes with their sheets and
// monsters with their stat blocks, standing on a floor in feet. Who is examined and who is looking are picked, and the
// numbers are the engine's (@d20/gm-core/sheet/examine), so a change to the rules shows here.

import type { InScene } from "@d20/gm-core/sheet/attack-roll"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import type { NpcAttitude } from "@d20/gm-core/story/world-state"
import { useExamine } from "@d20/ui/adventure/use-examine"
import { useSheetViews } from "@d20/ui/adventure/use-sheet-view"
import { ExamineCard, type ExamineInfo } from "@d20/ui/stage/examine-card"
import { eyebrow, Pill } from "@d20/ui/stage/hud"
import { standingOf } from "@d20/ui/stage/standing"
import { useState } from "react"

export type ExamineCastMember = InScene & { role: string; portrait?: string; attitude?: NpcAttitude; healthPercent?: number }

const scores = (str: number, dex: number, con: number, int: number, wis: number, cha: number) => ({ str, dex, con, int, wis, cha })
// The premade heroes' sheets, as their adventures hold them.
const THALBERN: Sheet = {
  class: "ranger",
  level: 1,
  species: "human",
  background: "soldier",
  abilityScores: scores(13, 17, 13, 11, 13, 10),
  classSkills: ["stealth", "survival", "nature"],
  otherSkills: ["perception"],
  feats: ["alert"],
  armor: "studded-leather-armor",
  weapons: ["longbow", "shortsword", "dagger"],
  weaponMasteries: ["longbow", "shortsword"],
  spells: ["cure-wounds", "speak-with-animals"],
  stock: { carried: { arrows: 20, dagger: 1 } },
}
const BRANKA: Sheet = {
  class: "fighter",
  level: 1,
  species: "dwarf",
  background: "soldier",
  abilityScores: scores(16, 10, 16, 10, 12, 8),
  classSkills: ["perception", "insight"],
  featureChoices: { "fighter-fighting-style": "defense" },
  armor: "breastplate",
  shield: true,
  weapons: ["warhammer"],
  weaponMasteries: ["warhammer"],
}
const CASSIA: Sheet = {
  class: "wizard",
  level: 1,
  species: "human",
  background: "sage",
  abilityScores: scores(8, 12, 10, 16, 14, 10),
  classSkills: ["investigation", "nature"],
  otherSkills: ["perception"],
  feats: ["skilled"],
  weapons: ["quarterstaff"],
  cantrips: ["fire-bolt", "mage-hand", "prestidigitation"],
  spells: ["mage-armor", "magic-missile", "grease", "detect-magic"],
  spellbook: ["detect-magic", "identify", "mage-armor", "magic-missile", "grease", "comprehend-languages"],
}
const YEVA: Sheet = {
  class: "rogue",
  level: 1,
  species: "halfling",
  background: "criminal",
  abilityScores: scores(8, 16, 10, 12, 12, 14),
  classSkills: ["acrobatics", "deception", "insight", "perception"],
  expertise: ["stealth", "sleight-of-hand"],
  armor: "leather-armor",
  weapons: ["dagger"],
  weaponMasteries: ["dagger"],
  stock: { carried: { dagger: 2 } },
}
const MILOS: Sheet = {
  class: "cleric",
  level: 1,
  species: "human",
  background: "acolyte",
  abilityScores: scores(10, 8, 12, 12, 16, 14),
  classSkills: ["medicine", "persuasion"],
  otherSkills: ["history"],
  featureChoices: { "cleric-divine-order": "thaumaturge" },
  feats: ["skilled"],
  armor: "chain-shirt",
  shield: true,
  weapons: ["quarterstaff"],
  cantrips: ["sacred-flame", "guidance", "light", "thaumaturgy"],
  spells: ["healing-word", "bless", "guiding-bolt", "shield-of-faith"],
}

const RANGER_ART = "https://d20-public.s3.us-east-1.amazonaws.com/images/characters/demo-ranger.png"
const OWLBEAR_ART = "https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/npcs/owlbear-portrait.png"

/** The heroes of the premade party, by id, for a page that has its own portraits and places for them. */
export const HERO_SHEETS: Record<string, { sheet: Sheet; role: string; hitPoints: number }> = {
  thalbern: { sheet: THALBERN, role: "Human Ranger", hitPoints: 7 },
  branka: { sheet: BRANKA, role: "Dwarf Fighter", hitPoints: 13 },
  cassia: { sheet: CASSIA, role: "Human Wizard", hitPoints: 6 },
  yeva: { sheet: YEVA, role: "Halfling Rogue", hitPoints: 8 },
  milos: { sheet: MILOS, role: "Human Cleric", hitPoints: 9 },
}

const hero = (id: string, name: string, at: [number, number], extra: Partial<ExamineCastMember> = {}): ExamineCastMember => ({
  id,
  name,
  type: "pc",
  role: HERO_SHEETS[id].role,
  sheet: HERO_SHEETS[id].sheet,
  hitPoints: HERO_SHEETS[id].hitPoints,
  position: { x: at[0], y: at[1] },
  ...extra,
})

/** A fight on an open floor: four heroes, an ally of theirs, and three things worth examining. */
export const EXAMINE_CAST: ExamineCastMember[] = [
  hero("thalbern", "Thalbern", [0, 0], { portrait: RANGER_ART }),
  hero("branka", "Branka Stoneveil", [26, 0], { spellEffects: [{ spell: "bless", by: "milos" }] }),
  hero("cassia", "Cassia Verane", [-4, 10]),
  hero("milos", "Milos Radan", [6, 12]),
  { id: "garlan", name: "Garlan", type: "npc", role: "Asterian Gate Guard", statBlock: "guard", side: "party", attitude: "friendly", healthPercent: 100, position: { x: -10, y: -4 } },
  { id: "owlbear", name: "Owlbear", type: "npc", role: "Monstrosity", statBlock: "owlbear", portrait: OWLBEAR_ART, attitude: "hostile", healthPercent: 62, position: { x: 31, y: 0 } },
  { id: "skeleton", name: "Barrow Skeleton", type: "npc", role: "Undead", statBlock: "skeleton", attitude: "hostile", healthPercent: 100, position: { x: 18, y: -26 } },
  {
    id: "wight",
    name: "The Barrow King",
    type: "npc",
    role: "Undead",
    statBlock: "wight",
    attitude: "hostile",
    healthPercent: 38,
    conditions: [{ id: "prone" }, { id: "restrained" }],
    spellEffects: [{ spell: "bane", by: "milos" }],
    position: { x: 44, y: 18 },
  },
]

/** One of a cast examined by another, as the plate wants it. Null while the rules load. */
export function useExamineInfo(cast: readonly ExamineCastMember[], targetId: string | null | undefined, viewerId?: string | null): ExamineInfo | null {
  const target = cast.find((member) => member.id === targetId)
  const viewer = cast.find((member) => member.id === viewerId)
  const rules = useExamine(cast, target?.id, viewer?.id)
  const sheets = useSheetViews(cast)
  if (!target || !rules) return null
  return {
    ...rules,
    id: target.id,
    name: target.name,
    role: target.role,
    portrait: target.portrait,
    npc: target.type !== "pc",
    standing: standingOf(target, sheets[target.id]),
    ...(target.attitude ? { attitude: target.attitude } : {}),
    ...(viewer && rules.odds.length ? { viewer: viewer.name.split(" ")[0] } : {}),
  }
}

// A short name for a pill: the first name, or what tells two of a kind apart.
const SHORT: Record<string, string> = { skeleton: "Skeleton", wight: "Barrow King" }
const first = (member: ExamineCastMember) => SHORT[member.id] ?? member.name.split(" ")[0]

/** The plate with its two choices over it: who is examined, and who is looking. */
export function ExamineDemo({ initial = "wight", looking = "thalbern" }: { initial?: string; looking?: string }) {
  const [targetId, setTargetId] = useState(initial)
  const [viewerId, setViewerId] = useState(looking)
  const info = useExamineInfo(EXAMINE_CAST, targetId, viewerId)
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-start md:gap-12">
      <div className="flex min-w-0 flex-col gap-4 md:max-w-[440px]">
        <div>
          <div className={eyebrow}>Examine</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {EXAMINE_CAST.map((member) => (
              <Pill key={member.id} active={member.id === targetId} onClick={() => setTargetId(member.id)}>
                {first(member)}
              </Pill>
            ))}
          </div>
        </div>
        <div>
          <div className={eyebrow}>Whose Odds</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {EXAMINE_CAST.filter((member) => member.type === "pc").map((member) => (
              <Pill key={member.id} active={member.id === viewerId} onClick={() => setViewerId(member.id)}>
                {first(member)}
              </Pill>
            ))}
          </div>
        </div>
        <p className="max-w-[46ch] font-serif text-xs leading-relaxed text-muted-foreground">
          The numbers are the engine’s own, from each hero’s sheet and each monster’s stat block. An NPC shows a wound word, never hit points. A hero shows theirs. An ally shows no odds.
        </p>
      </div>
      {/* The plate's room is kept while the rules load, so the tile does not jump. */}
      <div className="min-h-[430px] w-full max-w-[318px] shrink-0">{info && <ExamineCard info={info} docked={false} />}</div>
    </div>
  )
}
