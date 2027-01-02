import type { StoryBeat } from "./beats"
import { partedFlag } from "./judged"
import type { WorldState } from "./world-state"

/**
 * Deterministic per-hero epilogues shown when an adventure ends.
 * Reads only structured engine state (ending encounter, hero identity/sheet, death status, worldState flags/factions,
 * and roll beats) — never runs a model call and never regex-parses player or GM prose.
 */

export type EpilogueHero = {
  id: string
  name: string
  type: "pc" | "npc"
  race?: string
  archetype?: string
  hitPoints?: number
  maxHitPoints?: number
  dead?: boolean
  status?: string
  conditions?: ReadonlyArray<string | { id: string }>
  deathSaves?: { successes: number; failures: number }
  sheet?: {
    level?: number
    background?: string
    copper?: number
    items?: Array<{ id?: string; name?: string }>
  }
}

export type EpilogueTurn = {
  encounterId?: string
  title?: string
  story?: StoryBeat[]
  characters?: EpilogueHero[]
}

export type HeroEpilogue = {
  characterId: string
  name: string
  epithet: string
  text: string
  fallen: boolean
}

const THALBERN = "thalbern"
const LYRA = "1749159962941"
const POPPEN = "1749307435667"
const BRANKA = "branka-stoneveil"
const MILOS = "milos-radan"

type EndingContext = {
  planId: string
  adventureTitle?: string
  endingEncounterId: string
  endingTitle?: string
  worldState?: Partial<WorldState>
  companionsCount: number
  nat20s: number
  rollsPassed: number
  /** The hero went their own way, and the others to another ending. */
  parted: boolean
}

function isHeroFallen(hero: EpilogueHero): boolean {
  if (hero.dead) return true
  if (hero.status === "dead") return true
  if ((hero.deathSaves?.failures ?? 0) >= 3) return true
  if (hero.conditions?.some((c) => (typeof c === "string" ? c : c.id).toLowerCase() === "dead")) return true
  return false
}

function firstNameOf(name: string): string {
  const parts = name.trim().split(" ")
  return parts[0] || name
}

function roleLabel(hero: EpilogueHero): string {
  const parts = [hero.race, hero.archetype].filter((s): s is string => Boolean(s && s.trim()))
  return parts.length ? parts.join(" ") : "Adventurer"
}

function heroStats(heroId: string, turns: readonly EpilogueTurn[]): { nat20s: number; rollsPassed: number } {
  let nat20s = 0
  let rollsPassed = 0
  for (const turn of turns) {
    for (const beat of turn.story ?? []) {
      if (beat.kind !== "roll") continue
      if (beat.character !== heroId) continue
      if (beat.natural === 20) nat20s += 1
      if (beat.success) rollsPassed += 1
    }
  }
  return { nat20s, rollsPassed }
}

function fallenEpilogue(hero: EpilogueHero, ctx: EndingContext): HeroEpilogue {
  const first = firstNameOf(hero.name)
  const byEnding: Record<string, string> = {
    "the-new-dawn": `When the bells of Valkara ring over a free Kordavos, the council speaks ${hero.name}'s name from the balcony beside the fallen of the Covenant. Candles burn in the Grand Square for the ${roleLabel(hero).toLowerCase()} who paid for the dawn.`,
    "vengeance-of-the-blackthorn": `Beneath the black banners of House Blackthorn, ${hero.name} is counted among the dead of the inner sanctum. A Blackthorn captain sets a silver laurel at the stone steps — quiet payment for a ${roleLabel(hero).toLowerCase()} who did not walk out.`,
    "the-fugitives": `The warrants name ${hero.name} among the fugitives. At the Dragonbone, Bram keeps a candle burning for the ${roleLabel(hero).toLowerCase()} who never reached the barge.`,
    "the-dust-settles": `In the Old Grand Library, Sister Danica writes ${hero.name}'s name on the first page of the truce ledger. Both houses know the cold peace holding Kordavos was bought with ${first}'s life.`,
  }
  const text =
    byEnding[ctx.endingEncounterId] ??
    `${hero.name} did not live to see the road beyond ${ctx.endingTitle || ctx.adventureTitle || "this tale"}. Those who survived carry ${first}'s name into the chapters still ahead.`
  return {
    characterId: hero.id,
    name: hero.name,
    epithet: `Fallen ${roleLabel(hero)}`,
    text,
    fallen: true,
  }
}

const PREMADE_EPILOGUES: Record<string, Record<string, { epithet: string; text: string }>> = {
  "preparing-for-the-city": {
    [THALBERN]: {
      epithet: "Oathbound Ranger of the Valkarr",
      text: "With Wollandora's charge bound to his word, Thalbern wraps his longbow in oilcloth and leaves his quiet hearth behind. He follows the Mordava downstream toward the hidden pier, sworn to answer what walks out of the elven vaults.",
    },
  },
  "back-home": {
    [THALBERN]: {
      epithet: "Lone Watcher of the Mordava",
      text: "Thalbern kept his freedom at the Standing Stones, refusing to bend his bow to any druid's vow. While the Mordava runs dark past the edge of his trees, he tends his own hearth and leaves Kordavos to its own quarrels.",
    },
  },
  "return-to-the-city": {
    [THALBERN]: {
      epithet: "Tracker on the Marquis Road",
      text: "Thalbern climbs out of the river timber onto the busy highway with mud on his boots and the pier's trail clear in his head. Whatever awaits inside Kordavos, he enters on his own watch.",
    },
    [LYRA]: {
      epithet: "Scholar Beyond the Library Walls",
      text: "Lyra turns back once at the crest of the hill. She has a question for the Blackthorns, and this time she means to set the fee.",
    },
    [POPPEN]: {
      epithet: "Opportunist Bound for the Festival",
      text: "Poppen brushes the mud off his waistcoat. Somewhere in the Festival crowd a Blackthorn purse is waiting for him.",
    },
  },
  "down-the-mordava": {
    [THALBERN]: {
      epithet: "Silent Scout on the Eastern Quay",
      text: "Thalbern steps off the salt-bleached barge without a word to the Watch or a mark in any ledger. From the foggy harbor steps, he smells river mud and reads the Blackthorn counting houses like a forest trail.",
    },
    [LYRA]: {
      epithet: "Unlisted Witness at the Waterfront",
      text: "Skipping Sergeant Garlan's gate book suits Lyra well after the night on the Mordava. She climbs the foggy stone steps unseen, keeping her hood low and her eyes on Warehouse 14.",
    },
    [POPPEN]: {
      epithet: "Smuggler's Passenger",
      text: "Poppen hops ashore from the quiet barge with a grin — no gate toll, no watch sergeant, and no name written down anywhere in Kordavos. Just how a master purloiner likes to open a job.",
    },
  },
  "the-end": {
    [THALBERN]: {
      epithet: "Watcher of the Valkarr Woods",
      text: "Thalbern turns back into the cedar shade and river willows, answering to no house in Kordavos while the Mordava runs dark beside him.",
    },
    [LYRA]: {
      epithet: "Free Agent of the Mordava",
      text: "Under the pines, Lyra opens her notebook and closes the page on Silas's contract. Kordavos and its noble houses can wait until she chooses.",
    },
    [POPPEN]: {
      epithet: "Ghost of the Smugglers' Bank",
      text: "Poppen slips cleanly through a gap in the brambles with his skin intact. Even a master purloiner knows when to walk away ahead.",
    },
  },
  "the-gates-ahead": {
    [THALBERN]: {
      epithet: "Forest Scout at the South Gate",
      text: "Walking in the dust of Dmitri's caravan, Thalbern keeps one hand on his bow-sling as Kordavos's banners come into view. The gate ledger and the three-mark toll are a small price to get inside the walls where the trail leads.",
    },
    [LYRA]: {
      epithet: "Returning Scholar of Kordavos",
      text: "The towers of the Grand Library rise above the festival pennants ahead. Lyra straightens her travel-stained robes and steps into the gate line, ready to trade road gossip for real archives.",
    },
    [POPPEN]: {
      epithet: "Festival-Bound Halfling",
      text: "Poppen counts the three marks in his palm and listens to the fiddle music spilling over the South Gate arch. A crowded Harvest Festival is the finest cloak in the March of Davos.",
    },
  },
  "the-river-approach": {
    [THALBERN]: {
      epithet: "Silent Arrival at the Eastern Pier",
      text: "Thalbern steps off the salt-bleached barge without a word to the watch or a mark in any ledger. From the foggy harbor steps, he can smell the river mud and read the dockside warehouses like a forest trail.",
    },
    [LYRA]: {
      epithet: "Unlisted Witness at the Waterfront",
      text: "Bypassing Sergeant Garlan's gate book suits Lyra well after the night on the Mordava. She climbs the damp waterfront steps unseen, keeping her hood low and her eyes on the Blackthorn counting houses.",
    },
    [POPPEN]: {
      epithet: "Smuggler's Passenger",
      text: "Poppen hops ashore from the quiet barge with a grin — no toll, no watch sergeant, and no name written down anywhere in Kordavos. Just how a master purloiner likes to open a job.",
    },
  },
  "the-new-dawn": {
    [BRANKA]: {
      epithet: "Warden of the Restored Gates",
      text: "Branka watches the old Valkaran banners rise again above the South Gate arch where her great-grandfather's sigil still bites into the stone. House Stoneveil's oath was never to an empire, and Kordavos remembers who stood its walls.",
    },
    [MILOS]: {
      epithet: "Shepherd of the Valkaran Dawn",
      text: "Milos raises his bronze compass-star as the temple bells answer across the Grand Square. With the Key in the council’s keeping and the old rites unchained, the frontier priest stays to mend a city that finally chose itself.",
    },
    [THALBERN]: {
      epithet: "Relic-Keeper of the Free March",
      text: "Thalbern stands at the edge of the cheering square, already listening for the quiet of the Valkarr pines. The city has changed hands. The elves who robbed the vaults are still out there. At dusk a red squirrel climbs his pack with a note from Wollandora. “My kin are not themselves, and I cannot save them alone. Come to Faelendar.”",
    },
    [LYRA]: {
      epithet: "Archivist of the Unsealed Covenant",
      text: "With the Old Grand Library thrown open to scholars of every clan, Lyra finally sets her river-stained notes beside the ancient Valkaran codices. The young mage who came for one quiet inspection now shapes the history Kordavos writes next.",
    },
    [POPPEN]: {
      epithet: "Hero of the Lower Districts",
      text: "Poppen leans against a fountain in the Grand Square, lifting a stolen mug of harvest cider to the cheering crowds. He came to Kordavos hunting a score to make his name — and walked away with songs sung in every tavern from the docks to the Dragonbone.",
    },
  },
  "vengeance-of-the-blackthorn": {
    [BRANKA]: {
      epithet: "Iron Shield of the Curfew",
      text: "Branka tightens the straps of her battered breastplate as Asterian patrols march past the South Gate. Order has held, and her Stoneveil word was kept, yet she watches the black banners over the square with a heavy, unblinking eye.",
    },
    [MILOS]: {
      epithet: "Quiet Confessor Under Imperial Rule",
      text: "As Valtor chapels are searched and curfews fall over the Lower Districts, Milos keeps his compass-star tucked inside his undyed robes. He stayed on the side of order to spare the city blood — now he walks the dark alleys tending those the peace left behind.",
    },
    [THALBERN]: {
      epithet: "Outsider in Blackthorn's City",
      text: "Thalbern collects no laurel from the Blackthorn funeral court. House Blackthorn holds the Key and Imperial spears line the riverfront. Before the curfew bells finish tolling, the ranger slips back toward the timberline of the Valkarr.",
    },
    [LYRA]: {
      epithet: "Patroned Mage of House Blackthorn",
      text: "House Blackthorn remembers who stood with it in the sanctum, and the doors of the private archives stay open to Lyra by Blackthorn seal. Power and patronage come cleanly in Kordavos — so long as one never forgets who holds the Key.",
    },
    [POPPEN]: {
      epithet: "Survivor of the Tightened Grip",
      text: "Poppen counts a heavy purse of Blackthorn silver beneath a harbor lantern while Imperial boots clatter on the cobbles above. Curfews make honest men poor and clever halflings wealthy, though even Poppen sleeps with one boot laced.",
    },
  },
  "the-fugitives": {
    [BRANKA]: {
      epithet: "Outlaw of the South Gate",
      text: "Branka sees her own face on a warrant beneath the gate her family once guarded. She takes the oar and pulls hard for the far bank.",
    },
    [MILOS]: {
      epithet: "Wayfinder in Exile",
      text: "Milos lights a candle for the dead before the barge slips away. On the north bank, a roadside shrine offers shelter until dawn.",
    },
    [THALBERN]: {
      epithet: "Guide of the Wanted",
      text: "Thalbern watches the lanterns of the watch sweep the reeds. He knows a trail from the landing to the border fort that no patrol rides.",
    },
    [LYRA]: {
      epithet: "Scholar on the Run",
      text: "Lyra draws the runes of the Key from memory in the bottom of the barge. The ink is still wet when a patrol hails them from shore.",
    },
    [POPPEN]: {
      epithet: "A Debt on the River",
      text: "Poppen reads the price on his head twice before folding the warrant away. He wonders how much the Raskovs will ask for the crossing.",
    },
  },
  "the-dust-settles": {
    [BRANKA]: {
      epithet: "Keeper of the Neutral Peace",
      text: "Neither Blackthorn gold nor Valtor blood bought Branka's axe, and both houses remember it at the library table. Back beneath the South Gate arch, she stands watch over a city that finally answers to law instead of one family's banner.",
    },
    [MILOS]: {
      epithet: "Witness to the Wayfinder's Truce",
      text: "Milos stands beside Sister Danica as the governor witnesses the rival houses signing their cold truce in the Old Grand Library. Peace in the March of Davos is always fragile, yet the Church of Valkara holds the balance steady one more year.",
    },
    [THALBERN]: {
      epithet: "Watcher Between Rival Houses",
      text: "With the Key kept out of both houses' claws, Thalbern lingers only long enough to see the delegates leave the Old Grand Library without steel drawn. His errand from the Mordava is finished, and the northern trail back to the woods lies open.",
    },
    [LYRA]: {
      epithet: "Custodian of the Library Truce",
      text: "In the hushed stacks of the Old Grand Library, Lyra helps Sister Danica catalog the relics neither house dared claim by force. Both Blackthorns and Valtors watch her with wary respect — a scholar who refused to be anyone's hired tool.",
    },
    [POPPEN]: {
      epithet: "Broker of the Cold Truce",
      text: "Poppen tips his cap to the Raskov traders already reopening their stalls along the docks. When the great houses lock themselves in a standoff, the Lower Districts breathe easier — and nobody in Kordavos forgets the halfling who tipped the scales.",
    },
  },
}

/** For those who sailed Blackthorn's tug to Kordavos themselves, and were arrested at the docks. */
const ARRESTED_EPILOGUES: Record<string, { epithet: string; text: string }> = {
  [THALBERN]: {
    epithet: "Ranger in Irons",
    text: "Thalbern walks between two dock guards with his wrists chained, and counts the turns from the water. A trail is a trail, even on cobbles.",
  },
  [LYRA]: {
    epithet: "Scholar Under Arrest",
    text: "Lyra tells the sergeant that the crate matters more than the boat. Nobody writes that down, and she wonders who told them not to.",
  },
  [POPPEN]: {
    epithet: "Master Purloiner, Caught",
    text: "Poppen has been called a thief before, though never over anything so large. He takes a good look at the lock on his irons as they lead him up from the docks.",
  },
}

const arrested = ({ planId, endingEncounterId, worldState, parted }: EndingContext) =>
  !parted && planId === "covert-cargo" && endingEncounterId === "down-the-mordava" && worldState?.flags?.["cargo.sailedIn"] === true

/** Nobody stopped the loose tug. A barge took the heroes off it or off the bank, and the watch brought the tug in. */
const driftedIn = ({ worldState, parted }: EndingContext) => !parted && worldState?.flags?.["cargo.driftedIn"] === true

/** Whether the hero came into Kordavos on Blackthorn's tug with the party, hidden aboard or at its tiller, and not along the bank. */
const rodeTheTug = ({ worldState, parted }: EndingContext) => !parted && (worldState?.flags?.["cargo.allAboard"] === true || worldState?.flags?.["cargo.sailedIn"] === true)

function customHeroEnding(hero: EpilogueHero, ctx: EndingContext): { epithet: string; text: string } {
  const first = firstNameOf(hero.name)
  const role = roleLabel(hero)
  const bg = hero.sheet?.background ? ` with a ${hero.sheet.background.toLowerCase()}'s eye` : ""
  const level = hero.sheet?.level && hero.sheet.level > 1 ? ` (Level ${hero.sheet.level})` : ""

  switch (ctx.endingEncounterId) {
    case "preparing-for-the-city":
      return {
        epithet: `Oathbound ${role}${level}`,
        text: `${hero.name} leaves the Standing Stones bound by Wollandora's charge, following the Mordava downstream toward the hidden smugglers' pier.`,
      }
    case "back-home":
      return {
        epithet: `Unbound ${role}${level}`,
        text: `${hero.name} refused the druid's vow at the Standing Stones and turned homeward, keeping ${first}'s own counsel while the Mordava runs dark beyond the pines.`,
      }
    case "return-to-the-city":
      return {
        epithet: `Pier Survivor${level}`,
        text: `Leaving the hidden pier behind at dawn, ${hero.name} steps onto the Marquis Road${bg}, joining the Festival stream toward Kordavos's South Gate.`,
      }
    case "down-the-mordava":
      if (arrested(ctx))
        return {
          epithet: `Prisoner of the River Watch${level}`,
          text: `${hero.name} sails Blackthorn’s own tug in through the water gate, and leaves the docks of Kordavos in irons, taken for a thief.`,
        }
      return {
        epithet: `Unlisted Arrival${level}`,
        text: `${driftedIn(ctx) ? `Out of an unmarked barge, ${hero.name}` : rodeTheTug(ctx) ? `Off Blackthorn’s own tug and into a passing barge, ${hero.name}` : `Keeping off the Marquis Road, ${hero.name} follows the Mordava bank trail and`} steps ashore at Kordavos's foggy eastern quay uncounted and ready for what waits inside the walls.`,
      }
    case "the-end":
      return {
        epithet: `Watcher in the Woods${level}`,
        text: `${hero.name} leaves the hidden pier and the Marquis Road behind, slipping into the Valkarr timberline and river bends free of Kordavos's noble houses.`,
      }
    case "the-gates-ahead":
      return {
        epithet: `Traveler of the Marquis Road${level}`,
        text: `${hero.name} walks up to Kordavos's South Gate in plain sight among the festival crowds, ready to sign the watch ledger and step into the city's intrigue.`,
      }
    case "the-river-approach":
      return {
        epithet: `Unlisted Arrival${level}`,
        text: `Skipping the South Gate toll by silent river barge, ${hero.name} steps onto Kordavos's foggy eastern docks uncounted and ready for what waits inside the walls.`,
      }
    case "the-new-dawn":
      return {
        epithet: `Champion of the Valkaran Dawn${level}`,
        text: `When the council raises the Key of Ilmarin above the Grand Square, Kordavos remembers ${hero.name} among the ${role.toLowerCase()}s who broke the Asterian grip and gave the March back its old banners.`,
      }
    case "vengeance-of-the-blackthorn":
      return {
        epithet: `Hand of the Blackthorn Order${level}`,
        text: `Beneath the black banners and Imperial curfews of Blackthorn rule, ${hero.name} walks Kordavos's cobbles with Blackthorn favor earned in blood — and a sharp awareness of what order costs.`,
      }
    case "the-fugitives":
      return {
        epithet: `Fugitive of Kordavos${level}`,
        text: `With the Key of Ilmarin in the company's keeping, ${hero.name} slips upriver. The governor wants the ${role.toLowerCase()} in irons. The Margrave may offer sanctuary.`,
      }
    case "the-dust-settles":
      return {
        epithet: `Arbiter of the Wayfinder's Truce${level}`,
        text: `By keeping the Key of Ilmarin out of both rival houses' hands, ${hero.name} forced Blackthorn and Valtor to the Old Grand Library table — leaving the ${role.toLowerCase()} watched closely, and respected, across Kordavos.`,
      }
    default:
      return {
        epithet: `${role}${level}`,
        text: `${hero.name} sees ${ctx.adventureTitle || "the adventure"} through to ${ctx.endingTitle || "its close"}, carrying hard-won stories and scars into whatever road opens next.`,
      }
  }
}

function deedTag(hero: EpilogueHero, ctx: EndingContext): string {
  const flags = ctx.worldState?.flags ?? {}
  const first = firstNameOf(hero.name)
  if (ctx.planId === "covert-cargo") {
    if (hero.id === LYRA && flags["cargo.lyraWet"] === true) return " She lays the damp leaves of her spellbook out to dry."
    if (hero.id === LYRA && flags["cargo.outcome"] === "escaped" && !rodeTheTug(ctx) && !driftedIn(ctx)) return " There are pine needles in her shoes from the dash up the bank."
    // Sailed in, the case may have come off Silas beaten, who never missed it.
    if (hero.id === POPPEN && flags["cargo.caseStolen"] === true && flags["cargo.sailedIn"] !== true && !driftedIn(ctx)) return " He wonders how long it took Silas to miss that case."
    if (hero.id === THALBERN) {
      const custody = flags["oathStone.custody"]
      if (flags["cargo.waited"] === true && !ctx.parted) return " He counted eight men with lanterns on the pier, and heard where the crate was bound."
      if (custody === "taken-upriver" && !ctx.parted) return " He looks back once toward the bend where the captured tug lies under the willows."
      if (custody === "hidden-sunk") return " He marks the place where the sealed crate lies under the shallow water."
      if (custody === "hidden-ashore") return " He knows how plainly the drag marks lead to the sealed crate."
      if (custody === "returned-wollandora") return " He heads upriver with the sealed crate bound back for Wollandora's keeping."
      if (custody === "left-at-pier" || (!custody && flags["oathStone.reachedKordavos"] === false)) return " He marks the way back to the moored boat."
      if (rodeTheTug(ctx) || driftedIn(ctx)) return " He marks the quay where Blackthorn’s men make their tug fast."
      if (custody === "blackthorn-tug" || (!custody && flags["oathStone.reachedKordavos"] === true)) return " He watches the tug disappear around the bend below."
    }
  }
  if (ctx.planId === "welcome-to-kordavos") {
    if (!ctx.worldState?.deadNpcs?.["astrid-blackthorn"] && flags["drake.astridImpressed"] === true && ctx.endingEncounterId === "vengeance-of-the-blackthorn") {
      return ` Lady Astrid never forgot how ${first} stood fast against the Forest Drake on the docks.`
    }
    if (flags["silverhand.deal"] === "allied") {
      return ` Down by the waterfront, Silverhand's crew still keeps a quiet door open for ${first}.`
    }
    if (flags["clanConflict.outcome"] === "compromise" && ctx.endingEncounterId === "the-dust-settles") {
      return ` Even the elders of Harvest Square point to the truce ${first} brokered as proof peace can hold.`
    }
  }
  if (ctx.nat20s >= 2) {
    return ` Tales of ${first}'s uncanny luck — ${ctx.nat20s} natural twenties when it counted most — already make the rounds at the hearth.`
  }
  if (ctx.companionsCount > 0 && !isHeroFallen(hero)) {
    return ` Allies met along the road still speak ${first}'s name with loyalty.`
  }
  return ""
}

/**
 * Produce one deterministic epilogue per hero in the party for a finished adventure.
 */
export function heroEpiloguesOf(input: {
  planId: string
  adventureTitle?: string
  endingEncounterId: string
  endingTitle?: string
  characters: readonly EpilogueHero[]
  turns?: readonly EpilogueTurn[]
  worldState?: Partial<WorldState>
}): HeroEpilogue[] {
  const pcs = input.characters.filter((c) => c.type === "pc")
  if (pcs.length === 0) return []
  const turns = input.turns ?? []
  const companionsCount = Object.values(input.worldState?.companions ?? {}).filter((c) => c.active && !c.departed).length

  return pcs.map((hero) => {
    const stats = heroStats(hero.id, turns)
    const own = input.worldState?.flags?.[partedFlag(hero.id)]
    const ctx: EndingContext = {
      planId: input.planId,
      adventureTitle: input.adventureTitle,
      endingEncounterId: typeof own === "string" ? own : input.endingEncounterId,
      endingTitle: input.endingTitle,
      worldState: input.worldState,
      companionsCount,
      nat20s: stats.nat20s,
      rollsPassed: stats.rollsPassed,
      parted: typeof own === "string",
    }
    if (isHeroFallen(hero)) return fallenEpilogue(hero, ctx)
    const premade = arrested(ctx) ? ARRESTED_EPILOGUES[hero.id] : PREMADE_EPILOGUES[ctx.endingEncounterId]?.[hero.id]
    const base = premade ?? customHeroEnding(hero, ctx)
    const extra = deedTag(hero, ctx)
    return {
      characterId: hero.id,
      name: hero.name,
      epithet: base.epithet,
      text: `${base.text}${extra}`,
      fallen: false,
    }
  })
}
