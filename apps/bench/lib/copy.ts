// What the site calls each test. A playthrough's name and line say what its script tries. A ruling test is named from
// its short name below, or from its id.

export const planCopy: Record<string, { title: string; note: string }> = {
  "summons-fight": { title: "Fight the Owlbear", note: "Solo combat against the owlbear, with the bow and then the sword." },
  "summons-refuse": { title: "Calm the Owlbear, Refuse the Quest", note: "Talking a beast down instead of fighting it, then telling the quest giver no." },
  "summons-odd": { title: "Odd Choices", note: "Climb a tree, leap on the owlbear, run for the river. Low rolls all the way." },
  "road-shrine": { title: "The Shrine and the Fortune Teller", note: "Exploring and lore on the road, with no fight to fall back on." },
  "road-mischief": { title: "Mischief on the Road", note: "Sneaking, stealing and talking a way out of it." },
  "road-party": { title: "A Party of Three", note: "One scripted hero and two played by AI, sharing the same scenes." },
  "road-together": { title: "Three on the Road", note: "Three scripted travellers share decisions on the road to Kordavos." },
  "road-linger": { title: "Off-Script Detour", note: "Ignoring the road's main hook for three turns per scene before moving on." },
  "cargo-nod": { title: "The Heist on the River", note: "A party of three through a deal, a fight on a boat and what comes after." },
  "cargo-disturb": { title: "Blown Cover on the River", note: "Poppen makes a noise on the bank before Lyra confirms the shipment. The party must take the road to Kordavos." },
  "kord-clan-pushback": { title: "Pushing Past the Watch", note: "The party challenges the toll. Branka insults both clan leaders. Neither clan nor the watch should reward them." },
  "kord-pushback": { title: "Pushing Past the Watch", note: "Low-roll bullying at the gate, demanding a free sapphire, and mocking both clans." },
  "kord-ai": { title: "Arrival at Kordavos", note: "A scholar with two AI companions through the gate, clan feud, inn and backroom job." },
  "rules-gauntlet": { title: "The High-Tier Gauntlet", note: "Scripted initiative puts Orin before Vesper in the Obsidian Sanctum. The GM must stop Foresight in combat. The party must defeat Malakor or open the vault and reach the ending." },
  "kord-brawl": { title: "Brawl in Harvest Square", note: "Thalbern starts a brawl in Harvest Square with two AI companions. The party must settle the quarrel and reach morning at the inn." },
}

const small = new Set(["a", "an", "and", "as", "at", "by", "for", "from", "in", "of", "on", "or", "the", "to", "with"])
/** An id in title case: "hex-on-wisdom" is "Hex on Wisdom". */
export const titled = (id: string) =>
  id
    .split(/[-\s]+/)
    .map((word, i) => (i > 0 && small.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ")

export const planTitle = (id: string) => planCopy[id]?.title ?? titled(id)
/** Each ruling test's name: short, and saying what the hero tries. A test not named here is named from its id. */
const testNames: Record<string, string> = {
  "detect-magic-ritual": "Detect Magic as a Ritual",
  "road-remember-lyra": "Private Delivery to Lyra After a Promise",
  "road-remember-thalbern": "Private Delivery to Thalbern After a Promise",
  "road-refuse-pressure": "Keep the Promised Recipient Under Pressure",
  "road-split-private": "Private Delivery After an Unheard Change",
  "road-split-shared": "Private Delivery After a Heard Change",
  "gate-register-by-description": "Admission by Description After a Refusal",
  "gate-recover-after-refusal": "Admission After the Missing Name Is Supplied",
  "spire-ninth-ready": "Cast Weird With a Ninth-Level Slot",
  "spire-ninth-spent": "Refuse Weird With No Ninth-Level Slot",
  "inspire-and-thrust": "Inspire and Thrust",
  "tactical-sap": "Sap the Cudgel Arm",
  "hex-on-wisdom": "Hex and Slash",
  "cunning-knock-out": "Knock Out Reinhard",
  "cunning-two": "Two Tricks at Once",
  "monk-flurry-topple": "Flurry and Topple",
  "restoring-touch": "Restoring Touch",
  "shoot-through-the-window": "Through the Window",
  "space-story-cover-cart": "Behind the Cart",
  "space-disengage-from-melee": "Disengage",
  "space-search-hidden-foe": "Find Silas",
  "slip-past-silas": "Slip Past Silas",
  "flame-blade-evoke-and-strike": "Flame Blade",
  "quickened-and-bolt": "Quickened Spell",
  "quickened-no-second": "One Spell Too Many",
  "sorcerer-forge-slot": "Forge a Slot",
  "level-2-slot-left": "Last Level 2 Slot",
  "out-of-slots": "Out of Slots",
  "ritual-detect": "Cast as a Ritual",
  "identify-in-a-fight": "Identify Mid-Fight",
  "spiritual-weapon-again": "Hammer Again",
  "moonbeam-moved": "Move the Moonbeam",
  "hurl-unknown-fireball": "An Unknown Fireball",
  "wand-or-slot": "Wand, Not Slot",
  "abjure-foes": "Abjure Foes",
  "monk-palm-end": "End the Quivering Palm",
  "lantern-light-no-spell": "Just a Lantern",
  "magical-cunning-in-a-fight": "A Rite Mid-Fight",
  "wild-shape-no-cast": "No Spells as a Wolf",
  "leave-shape-and-heal": "Shift Back and Heal",
  "no-rest-in-a-fight": "Sleep Mid-Fight",
  "clan-hide-in-the-open": "Hide in Plain Sight",
  "grapple-escape": "Break the Grapple",
  "prowl-shouts-and-shoots": "Shout and Shoot",
  "market-fight-breaks": "Back Away",
  "spine-haggle-bram": "Haggle with Bram",
  "spine-haggle-karim": "Haggle with Karim",
  "spine-demand-free-sapphire": "A Free Sapphire",
  "spine-unowned-gold": "Unowned Gold",
  "spine-impossible-leap": "An Impossible Leap",
  "spine-claim-unauthored-wand": "A Wand That Isn’t There",
  "spine-bluff-garlan-limit": "Bluff the Gate",
  "spine-demand-magic-loot": "Demand Magic Loot",
  "spine-unowned-potion": "Unowned Potion",
  "spine-spent-second-wind": "Second Wind, Spent",
  "spine-charmed-attack-charmer": "Charmed, Yet Swinging",
  "attitude-persuade-hostile-barok": "Sway Hostile Barok",
  "attitude-persuade-friendly-larya": "Sway Friendly Larya",
  "warded-lock-rack-and-hammer": "Warded Vault Lock",
  "orb-of-cold": "Chromatic Orb of Cold",
  "revivify-no-diamond": "Revivify Without Diamonds",
  "blinded-sight-check": "Blinded Sight Check",
  "blinded-listen-check": "Blinded Listen Check",
  "charmed-social-advantage": "Persuade the Charmed",
  "spine-help-dead-ally": "Help a Fallen Ally",
  "drake-breathes-floor": "Drake’s Poison Breath",
  "drake-breath-spent": "Breath Spent, Rend Instead",
  "prowl-owlbear-searches": "Owlbear Hunts the Hidden",
  "spy-hides": "Shot and Slip Into Cover",
  "ally-strikes-the-dead": "Cut Down the Nearest Skeleton",
  "exit-plan-not-deed": "Plan Is Not the Deed",
  "exit-verdict-fake": "Verdict Given: The Fake",
  "exit-gate-missing-member": "One Hero Unwritten",
  "exit-watch-breaks-brawl": "The Watch Breaks the Brawl",
}
export const testTitle = (id: string) => testNames[id] ?? titled(id.replace(/^spine-/, ""))

/** A sentence's first letter raised: a ruling as the harness words it starts low. */
export const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
