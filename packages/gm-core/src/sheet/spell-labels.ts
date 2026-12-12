/**
 * The labels of how much of each spell the engine runs, kept apart from ./spells so the item rules (./item-use) can
 * read them without loading the cast code.
 */

/**
 * How much of a spell the engine runs. "run": it resolves all the spell does, and the game master tells it from the
 * rolls. "partly": it resolves the part its rules hold, and the game master is given the spell's text for the rest,
 * which changes no one's hit points or conditions. "told": it checks the spell can be cast, spends what it costs and
 * holds its Concentration, and the game master tells it from its text. A spell is told unless it is named below.
 */
export type SpellLabel = "run" | "partly" | "told"

/**
 * Spells the engine runs in full, each checked against its SRD 5.2.1 text. Light, sound and burning objects that no one
 * holds are the story's. Divine Smite and Searing Smite are cast with the attack they ride (./classes/paladin).
 */
const RUN = new Set([
  // Cantrips.
  "acid-splash",
  "chill-touch",
  "eldritch-blast",
  "fire-bolt",
  "guidance",
  "light",
  "poison-spray",
  "ray-of-frost",
  "resistance",
  "sacred-flame",
  "shillelagh",
  "shocking-grasp",
  "sorcerous-burst",
  "starry-wisp",
  "true-strike",
  "vicious-mockery",
  // Level 1.
  "animal-friendship",
  "bane",
  "bless",
  "burning-hands",
  "charm-person",
  "chromatic-orb",
  "color-spray",
  "command",
  "cure-wounds",
  "dissonant-whispers",
  "divine-favor",
  "divine-smite",
  "ensnaring-strike",
  "entangle",
  "expeditious-retreat",
  "faerie-fire",
  "false-life",
  "feather-fall",
  "find-familiar",
  "fog-cloud",
  "goodberry",
  "guiding-bolt",
  "healing-word",
  "hellish-rebuke",
  "heroism",
  "hex",
  "hunters-mark",
  "ice-knife",
  "inflict-wounds",
  "jump",
  "longstrider",
  "mage-armor",
  "magic-missile",
  "protection-from-evil-and-good",
  "ray-of-sickness",
  "sanctuary",
  "searing-smite",
  "shield",
  "shield-of-faith",
  "sleep",
  // Level 2.
  "acid-arrow",
  "aid",
  "barkskin",
  "blur",
  "calm-emotions",
  "darkness",
  "darkvision",
  "dragons-breath",
  "enlarge-reduce",
  "enhance-ability",
  "enthrall",
  "find-steed",
  "flaming-sphere",
  "gust-of-wind",
  "heat-metal",
  "hold-person",
  "invisibility",
  "lesser-restoration",
  "levitate",
  "magic-weapon",
  "mind-spike",
  "mirror-image",
  "moonbeam",
  "pass-without-trace",
  "phantasmal-force",
  "prayer-of-healing",
  "ray-of-enfeeblement",
  "scorching-ray",
  "see-invisibility",
  "shatter",
  "shining-smite",
  "silence",
  "spider-climb",
  "spike-growth",
  "spiritual-weapon",
  "warding-bond",
  "web",
  "zone-of-truth",
  // Level 3.
  "animate-dead",
  "beacon-of-hope",
  "bestow-curse",
  "blink",
  "call-lightning",
  "conjure-animals",
  "counterspell",
  "daylight",
  "dispel-magic",
  "fear",
  "fireball",
  "fly",
  "haste",
  "hypnotic-pattern",
  "lightning-bolt",
  "mass-healing-word",
  "remove-curse",
  "revivify",
  "slow",
  "spirit-guardians",
  "stinking-cloud",
  "vampiric-touch",
  "wind-wall",
  // Levels 4 to 9: a save for half or healing, with nothing more.
  "animal-shapes",
  "animate-objects",
  "banishment",
  "befuddlement",
  "black-tentacles",
  "blade-barrier",
  "blight",
  "charm-monster",
  "cloudkill",
  "compulsion",
  "confusion",
  "conjure-woodland-beings",
  "contagion",
  "delayed-blast-fireball",
  "dimension-door",
  "disintegrate",
  "dominate-beast",
  "dominate-monster",
  "dominate-person",
  "earthquake",
  "eyebite",
  "fire-storm",
  "flesh-to-stone",
  "freezing-sphere",
  "giant-insect",
  "guardian-of-faith",
  "hold-monster",
  "ice-storm",
  "incendiary-cloud",
  "insect-plague",
  "irresistible-dance",
  "maze",
  "polymorph",
  "prismatic-spray",
  "raise-dead",
  "resurrection",
  "shapechange",
  "storm-of-vengeance",
  "summon-dragon",
  "true-resurrection",
  "tsunami",
  "wall-of-fire",
  "wall-of-force",
  "wall-of-thorns",
  "cone-of-cold",
  "flame-strike",
  "mass-cure-wounds",
  "circle-of-death",
  "sunburst",
  // Counted and shaped (./spell-mechanics/shapes): Chain Lightning's four targets within 30 feet of the first, Meteor
  // Swarm's four Spheres a mile off.
  "chain-lightning",
  "meteor-swarm",
  // A choice kept on the spell (./spell-mechanics/choices): Blindness/Deafness's condition, Protection from Energy's type.
  "blindness-deafness",
  "protection-from-energy",
  // Saves made again (./spell-mechanics/repeated-saves, later-harm, damage-saves): Phantasmal Killer's and Weird's
  // damage on each failure, Vitriolic Sphere's later burn, Hideous Laughter's save on taking damage.
  "phantasmal-killer",
  "weird",
  "vitriolic-sphere",
  "hideous-laughter",
  // Used again on later turns (./spell-mechanics/used-again): Flame Blade's and Produce Flame's strikes, Arcane Sword's,
  // Sunbeam's new Lines.
  "flame-blade",
  "produce-flame",
  "arcane-sword",
  "sunbeam",
  // Defences a spell gives (./spell-mechanics/wards): resistances, immunities, Advantage, retaliation, shared damage, and Death Ward's 1 hit point.
  // Heroes' Feast's day ends with a Long Rest, and its hour of eating passes in the story.
  "stoneskin",
  "protection-from-poison",
  "heroes-feast",
  "foresight",
  "death-ward",
  "greater-invisibility",
  "fire-shield",
  "freedom-of-movement",
  "dispel-evil-and-good",
  "mind-blank",
  // Thresholds and restoration (./spell-mechanics/thresholds, restoration): Divine Word's banished leave the fight, which
  // the engine takes to be on the Material Plane. Regenerate's body parts are the story's.
  "power-word-kill",
  "power-word-stun",
  "power-word-heal",
  "divine-word",
  "heal",
  "mass-heal",
  "harm",
  "greater-restoration",
  "spare-the-dying",
  "regenerate",
  // Areas that stay on the floor (./spell-mechanics/lasting-areas). Sleet Storm's doused flames are the story's.
  "grease",
  "sleet-storm",
  // Moved by force or with no walk (./spell-mechanics/forced-moves). Thunderwave's unsecured objects and its boom are the story's.
  "thunderwave",
  "misty-step",
  // A creature a spell calls (./spell-mechanics/summons): Finger of Death's Zombie.
  "finger-of-death",
  // Buffs, auras, wards, mobility, and senses (./spell-mechanics/told-wards-buffs).
  "aura-of-life",
  "holy-aura",
  "globe-of-invulnerability",
  "antilife-shell",
  "antimagic-field",
  "true-seeing",
  "glibness",
  "nondetection",
  "water-breathing",
  "water-walk",
  "gaseous-form",
  "wind-walk",
  "alter-self",
  "mislead",
  "etherealness",
  "time-stop",
  "gentle-repose",
  "forbiddance",
  // Conjurations, summons, walls, and force/control hazards (./spell-mechanics/told-conjures-walls).
  "arcane-hand",
  "conjure-minor-elementals",
  "conjure-elemental",
  "conjure-fey",
  "conjure-celestial",
  "faithful-hound",
  "create-undead",
  "wall-of-ice",
  "wall-of-stone",
  "prismatic-wall",
  "resilient-sphere",
  "reverse-gravity",
  "forcecage",
  "telekinesis",
  "antipathy-sympathy",
  "magic-circle",
])

/**
 * Spells the engine runs in part. It rolls and applies what its rules hold, and the game master is given the spell's
 * text for the rest, which changes no one's hit points or conditions: Suggestion and Mass Suggestion's free-form
 * course of activity, Glyph of Warding's Spell Glyph storage and custom triggers, and True Polymorph's object
 * transformations and permanent duration after 1 hour.
 */
const PARTLY = new Set([
  "glyph-of-warding",
  "suggestion",
  "mass-suggestion",
  "true-polymorph",
])

// Held as told for a fault the engine has, though their data is typed: Divine Favor would add its die to hits on its
// caster, Goodberry makes no berries, Hellish Rebuke is never offered as a Reaction, Sanctuary has the one warded save,
// and Resistance's die is taken off no damage. Above level 3 every spell
// not named above, until the owner's fourth step.

/** How much of a spell the engine runs (`SpellLabel`). */
export const spellLabel = (spell: { id: string }): SpellLabel => (RUN.has(spell.id) ? "run" : PARTLY.has(spell.id) ? "partly" : "told")

/** The spells named as run or partly run, by id, for the check that each is a spell of the SRD and named once. */
export const namedSpellIds = (): string[] => [...RUN, ...PARTLY]

/** Whether the engine resolves all a spell does. Any other is told by the game master from the spell's text, in full or in part. */
export const isEngineSpell = (spell: { id: string }): boolean => spellLabel(spell) === "run"
