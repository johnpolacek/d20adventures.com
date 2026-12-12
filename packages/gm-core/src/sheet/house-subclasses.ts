import type { ClassId } from "@d20/srd"
import { classFeatures as srdClassFeatures } from "@d20/srd/class-features"
import type { ClassFeature, Subclass } from "@d20/srd/schema/classes"
import { subclasses as srdSubclasses } from "@d20/srd/subclasses"

/**
 * The game's own subclasses (2 per class, 24 total), giving every class 3 playable subclasses from level 3 to 20
 * alongside the SRD 5.2.1's 12 subclasses. Kept strictly apart from `@d20/srd`, which holds the SRD alone — matching
 * the separation of `./house-species.ts` and `./house-backgrounds.ts`.
 *
 * Every house subclass and feature takes the exact shape of the SRD 5.2.1 schema (without an SRD page number) and
 * matches its class's exact SRD subclass progression levels so `deriveSheet`, `levelUp`, `respec`, `multiclass`,
 * `sheetView`, `rest`, and `class-rules` run SRD and house subclasses through one unified path.
 */
export type SubclassEntry = Omit<Subclass, "page"> & { page?: number }
export type ClassFeatureEntry = Omit<ClassFeature, "page"> & { page?: number }

export const HOUSE_SUBCLASSES: readonly SubclassEntry[] = [
  // ── BARBARIAN (3, 6, 10, 14) ───────────────────────────────────────────────
  {
    id: "path-of-the-ironbound",
    name: "Path of the Ironbound",
    class: "barbarian",
    level: 3,
    tagline: "Stand Unbroken Beneath Any Blow",
    description:
      "Barbarians of the Path of the Ironbound forge their fury into an unyielding bastion. When Rage takes hold, their skin turns hard as hammered iron, letting them weather elemental blasts, anchor the front line against forced movement, and shield endangered allies.",
    features: [
      { level: 3, features: ["path-of-the-ironbound-iron-hide"] },
      { level: 6, features: ["path-of-the-ironbound-unyielding-frame"] },
      { level: 10, features: ["path-of-the-ironbound-bulwark-intercept"] },
      { level: 14, features: ["path-of-the-ironbound-juggernaut-endurance"] },
    ],
  },
  {
    id: "path-of-the-stormheart",
    name: "Path of the Stormheart",
    class: "barbarian",
    level: 3,
    tagline: "Call Thunder and Lightning into Your Fury",
    description:
      "Barbarians who walk the Path of the Stormheart carry the fury of squall and thunderhead in their veins. Each raging strike crackles with skyfire and shockwaves that scatter foes across the battlefield.",
    features: [
      { level: 3, features: ["path-of-the-stormheart-tempest-aura"] },
      { level: 6, features: ["path-of-the-stormheart-gale-stride"] },
      { level: 10, features: ["path-of-the-stormheart-thunderclap-strike"] },
      { level: 14, features: ["path-of-the-stormheart-wrath-of-the-squall"] },
    ],
  },

  // ── BARD (3, 6, 14) ────────────────────────────────────────────────────────
  {
    id: "college-of-valor",
    name: "College of Valor",
    class: "bard",
    level: 3,
    tagline: "Sing Heroes into the Heart of Battle",
    description:
      "Skalds and war-chanters of the College of Valor stand shoulder to shoulder with vanguard warriors. Trained in arms and shields, they weave stirring anthems that sharpen blades, deflect lethal blows, and blend spellwork with steel.",
    features: [
      { level: 3, features: ["college-of-valor-martial-training", "college-of-valor-combat-inspiration"] },
      { level: 6, features: ["college-of-valor-extra-attack"] },
      { level: 14, features: ["college-of-valor-battle-magic"] },
    ],
  },
  {
    id: "college-of-whispers",
    name: "College of Whispers",
    class: "bard",
    level: 3,
    tagline: "Turn Secrets and Fear into Razors",
    description:
      "Bards of the College of Whispers traffic in veiled truths, whispered dread, and psychic daggers. To onlookers they seem courteous chroniclers or courtly envoys, yet in combat they shatter nerves and cloak themselves in living shadow.",
    features: [
      { level: 3, features: ["college-of-whispers-psychic-blades", "college-of-whispers-words-of-terror"] },
      { level: 6, features: ["college-of-whispers-mantle-of-shadows"] },
      { level: 14, features: ["college-of-whispers-shadow-lore"] },
    ],
  },

  // ── CLERIC (3, 6, 17) ──────────────────────────────────────────────────────
  {
    id: "storm-domain",
    name: "Storm Domain",
    class: "cleric",
    level: 3,
    tagline: "Speak with the Voice of Thunder and Gale",
    description:
      "Clerics of the Storm Domain answer the call of tempests, sea-squalls, and sky-forging gods. Clad in heavy mail and bearing martial weapons, they call down maximized bolts of lightning and scatter foes with rolling thunder.",
    features: [
      { level: 3, features: ["storm-domain-storm-spells", "storm-domain-wrath-of-the-storm", "storm-domain-destructive-wrath"] },
      { level: 6, features: ["storm-domain-thunderbolt-strike"] },
      { level: 17, features: ["storm-domain-stormborn"] },
    ],
    alwaysPrepared: [
      { level: 3, spells: ["fog-cloud", "thunderwave", "gust-of-wind", "shatter"] },
      { level: 5, spells: ["call-lightning", "sleet-storm"] },
      { level: 7, spells: ["control-water", "ice-storm"] },
      { level: 9, spells: ["cone-of-cold", "insect-plague"] },
    ],
  },
  {
    id: "shadow-domain",
    name: "Shadow Domain",
    class: "cleric",
    level: 3,
    tagline: "Cloak Allies in Misdirection and Unseen Grace",
    description:
      "Clerics of the Shadow Domain serve deities of dusk, riddles, and quiet cunning. They confuse foes with shimmering mirages, slip from view beneath cloaks of shadow, and bend enchantment and illusion to protect the faithful.",
    features: [
      { level: 3, features: ["shadow-domain-shadow-spells", "shadow-domain-blessing-of-the-veil", "shadow-domain-invoke-mirage"] },
      { level: 6, features: ["shadow-domain-cloak-of-shadows"] },
      { level: 17, features: ["shadow-domain-master-of-illusions"] },
    ],
    alwaysPrepared: [
      { level: 3, spells: ["charm-person", "disguise-self", "invisibility", "pass-without-trace"] },
      { level: 5, spells: ["blink", "hypnotic-pattern"] },
      { level: 7, spells: ["dimension-door", "polymorph"] },
      { level: 9, spells: ["dominate-person", "modify-memory"] },
    ],
  },

  // ── DRUID (3, 6, 10, 14) ───────────────────────────────────────────────────
  {
    id: "circle-of-wildfang",
    name: "Circle of Wildfang",
    class: "druid",
    level: 3,
    tagline: "Embrace the Primal Ferocity of the Beast",
    description:
      "Druids of the Circle of Wildfang channel the raw resilience of apex predators and lunar tides. They fortify their beast shapes with radiant vitality, step through moonlit shadows, and strike with primal ferocity.",
    features: [
      { level: 3, features: ["circle-of-wildfang-circle-spells", "circle-of-wildfang-combat-wild-shape"] },
      { level: 6, features: ["circle-of-wildfang-primal-strikes"] },
      { level: 10, features: ["circle-of-wildfang-moonlight-step"] },
      { level: 14, features: ["circle-of-wildfang-lunar-form"] },
    ],
    alwaysPrepared: [
      { level: 3, spells: ["cure-wounds", "longstrider", "moonbeam"] },
      { level: 5, spells: ["conjure-animals"] },
      { level: 7, spells: ["polymorph"] },
      { level: 9, spells: ["mass-cure-wounds"] },
    ],
  },
  {
    id: "circle-of-aether",
    name: "Circle of Aether",
    class: "druid",
    level: 3,
    tagline: "Draw Guidance and Radiance from the Constellations",
    description:
      "Druids of the Circle of Aether chart the wheeling heavens and channel starlight into luminous forms. By tracing ancient star maps, they loose bolts of radiance, bolster healing rites, and read omens that tip fate in their favor.",
    features: [
      { level: 3, features: ["circle-of-aether-star-map", "circle-of-aether-starry-form"] },
      { level: 6, features: ["circle-of-aether-cosmic-omen"] },
      { level: 10, features: ["circle-of-aether-twinkling-constellations"] },
      { level: 14, features: ["circle-of-aether-full-of-stars"] },
    ],
    alwaysPrepared: [
      { level: 3, spells: ["faerie-fire", "guiding-bolt"] },
      { level: 5, spells: ["moonbeam", "see-invisibility"] },
      { level: 7, spells: ["divination", "freedom-of-movement"] },
      { level: 9, spells: ["commune", "scrying"] },
    ],
  },

  // ── FIGHTER (3, 7, 10, 15, 18) ─────────────────────────────────────────────
  {
    id: "tactician",
    name: "Tactician",
    class: "fighter",
    level: 3,
    tagline: "Command the Battlefield with Precision",
    description:
      "Tacticians treat combat as an exact discipline of timing, leverage, and morale. Spending Battle Dice, they rally wounded companions, turn near-misses into clean hits, and unbalance foes with decisive maneuvers.",
    features: [
      { level: 3, features: ["tactician-battle-dice"] },
      { level: 7, features: ["tactician-keen-assessment"] },
      { level: 10, features: ["tactician-improved-battle-dice"] },
      { level: 15, features: ["tactician-relentless-tactician"] },
      { level: 18, features: ["tactician-master-strategist"] },
    ],
  },
  {
    id: "runeblade",
    name: "Runeblade",
    class: "fighter",
    level: 3,
    tagline: "Bind Arcane Runes into Steel and Shield",
    description:
      "Runeblades etch sigils of force and warding directly into their weapons and armor. In the thick of combat, they ignite their steel with arcane energy, deflect blows behind shimmering glyphs, and fracture enemy defenses.",
    features: [
      { level: 3, features: ["runeblade-etched-armament"] },
      { level: 7, features: ["runeblade-warding-glyph"] },
      { level: 10, features: ["runeblade-runic-rupture"] },
      { level: 15, features: ["runeblade-arcane-aegis"] },
      { level: 18, features: ["runeblade-sovereign-sigil"] },
    ],
  },

  // ── MONK (3, 6, 11, 17) ────────────────────────────────────────────────────
  {
    id: "way-of-shadowstep",
    name: "Way of Shadowstep",
    class: "monk",
    level: 3,
    tagline: "Strike from Dusk and Vanish Between Breaths",
    description:
      "Monks of the Way of Shadowstep train in twilight courtyards and silent corridors, blending stealth with effortless martial grace. They slip through shadows to seize the opening blow and vanish before retaliation can land.",
    features: [
      { level: 3, features: ["way-of-shadowstep-dusk-arts"] },
      { level: 6, features: ["way-of-shadowstep-umbral-leap"] },
      { level: 11, features: ["way-of-shadowstep-phantom-strike"] },
      { level: 17, features: ["way-of-shadowstep-eclipse-mastery"] },
    ],
  },
  {
    id: "way-of-elemental-flow",
    name: "Way of Elemental Flow",
    class: "monk",
    level: 3,
    tagline: "Channel Flame, Frost, and Gale Through Every Strike",
    description:
      "Monks of the Way of Elemental Flow harmonize their focus with the primal elements. Entering an elemental stance, they cloak their fists in lightning, fire, frost, or thunder and ride the wind across the battlefield.",
    features: [
      { level: 3, features: ["way-of-elemental-flow-elemental-attunement"] },
      { level: 6, features: ["way-of-elemental-flow-tempest-burst"] },
      { level: 11, features: ["way-of-elemental-flow-stride-of-the-elements"] },
      { level: 17, features: ["way-of-elemental-flow-primal-convergence"] },
    ],
  },

  // ── PALADIN (3, 7, 15, 20) ─────────────────────────────────────────────────
  {
    id: "oath-of-vigilance",
    name: "Oath of Vigilance",
    class: "paladin",
    level: 3,
    tagline: "Hunt the Wicked Without Mercy or Pause",
    description:
      "Paladins who swear the Oath of Vigilance devote themselves to pursuing grave threats before they can strike again. Their vows lock onto a single quarry with unerring accuracy and relentless retribution.",
    features: [
      { level: 3, features: ["oath-of-vigilance-oath-spells", "oath-of-vigilance-vow-of-pursuit"] },
      { level: 7, features: ["oath-of-vigilance-relentless-pursuer"] },
      { level: 15, features: ["oath-of-vigilance-soul-of-reckoning"] },
      { level: 20, features: ["oath-of-vigilance-avenging-radiance"] },
    ],
    alwaysPrepared: [
      { level: 3, spells: ["bane", "hunters-mark"] },
      { level: 5, spells: ["hold-person", "misty-step"] },
      { level: 9, spells: ["haste", "protection-from-energy"] },
      { level: 13, spells: ["banishment", "dimension-door"] },
      { level: 17, spells: ["hold-monster", "scrying"] },
    ],
  },
  {
    id: "oath-of-the-wilds",
    name: "Oath of the Wilds",
    class: "paladin",
    level: 3,
    tagline: "Guard the Ancient Light of Hearth and Grove",
    description:
      "Paladins of the Oath of the Wilds bind their honor to the enduring vitality of the living world. They ensnare foes in spectral briars, shield allies inside an ancient ward, and refuse to fall while the light still burns.",
    features: [
      { level: 3, features: ["oath-of-the-wilds-oath-spells", "oath-of-the-wilds-natures-snare"] },
      { level: 7, features: ["oath-of-the-wilds-aura-of-warding"] },
      { level: 15, features: ["oath-of-the-wilds-undying-sentinel"] },
      { level: 20, features: ["oath-of-the-wilds-elder-champion"] },
    ],
    alwaysPrepared: [
      { level: 3, spells: ["ensnaring-strike", "speak-with-animals"] },
      { level: 5, spells: ["misty-step", "moonbeam"] },
      { level: 9, spells: ["plant-growth", "protection-from-energy"] },
      { level: 13, spells: ["ice-storm", "stoneskin"] },
      { level: 17, spells: ["commune-with-nature", "tree-stride"] },
    ],
  },

  // ── RANGER (3, 7, 11, 15) ──────────────────────────────────────────────────
  {
    id: "duskwarden",
    name: "Duskwarden",
    class: "ranger",
    level: 3,
    tagline: "Strike First from Beyond the Torchlight",
    description:
      "Duskwardens patrol the twilight marches, cavern mouths, and sunless wilds. Quick to react and steady of mind, they seize the opening seconds of every ambush and slip aside when counterstrikes come.",
    features: [
      { level: 3, features: ["duskwarden-dusk-ambusher", "duskwarden-umbral-sight"] },
      { level: 7, features: ["duskwarden-iron-mind"] },
      { level: 11, features: ["duskwarden-stalkers-flurry"] },
      { level: 15, features: ["duskwarden-shadowy-dodge"] },
    ],
    alwaysPrepared: [
      { level: 3, spells: ["disguise-self"] },
      { level: 5, spells: ["rope-trick"] },
      { level: 9, spells: ["fear"] },
      { level: 13, spells: ["greater-invisibility"] },
      { level: 17, spells: ["seeming"] },
    ],
  },
  {
    id: "packwarden",
    name: "Packwarden",
    class: "ranger",
    level: 3,
    tagline: "Hunt as One with a Primal Spirit Beast",
    description:
      "Packwardens fight beside a loyal primal spirit bound in beast form. Moving in seamless coordination, hunter and companion flank prey, knock foes off balance, and share both vigor and resilience.",
    features: [
      { level: 3, features: ["packwarden-primal-bond"] },
      { level: 7, features: ["packwarden-coordinated-training"] },
      { level: 11, features: ["packwarden-bestial-fury"] },
      { level: 15, features: ["packwarden-shared-vigor"] },
    ],
    alwaysPrepared: [
      { level: 3, spells: ["animal-friendship"] },
      { level: 5, spells: ["enhance-ability"] },
      { level: 9, spells: ["conjure-animals"] },
      { level: 13, spells: ["dominate-beast"] },
      { level: 17, spells: ["awaken"] },
    ],
  },

  // ── ROGUE (3, 9, 13, 17) ───────────────────────────────────────────────────
  {
    id: "duelist",
    name: "Duelist",
    class: "rogue",
    level: 3,
    tagline: "Outpace, Outwit, and Outblade Any Foe",
    description:
      "Duelists thrive in the open spotlight of single combat. Armed with dazzling footwork and effortless charm, they isolate opponents, dance past counter-swings, and turn precision strikes into decisive victories.",
    features: [
      { level: 3, features: ["duelist-footwork-and-panache"] },
      { level: 9, features: ["duelist-charming-feint"] },
      { level: 13, features: ["duelist-elegant-maneuver"] },
      { level: 17, features: ["duelist-master-duelist"] },
    ],
  },
  {
    id: "shadowcaster",
    name: "Shadowcaster",
    class: "rogue",
    level: 3,
    tagline: "Weave Illusions and Hexed Blades from the Dark",
    description:
      "Shadowcasters blend rogue craft with sly arcane trickery. They conjure phantom distractions to open a target’s guard, strike with blinding psychic ambushes, and slip behind mirror-images when danger closes in.",
    features: [
      { level: 3, features: ["shadowcaster-veil-of-tricks"] },
      { level: 9, features: ["shadowcaster-arcane-ambush"] },
      { level: 13, features: ["shadowcaster-mirror-step"] },
      { level: 17, features: ["shadowcaster-spell-siphon"] },
    ],
  },

  // ── SORCERER (3, 6, 14, 18) ────────────────────────────────────────────────
  {
    id: "chaos-sorcery",
    name: "Chaos Sorcery",
    class: "sorcerer",
    level: 3,
    tagline: "Ride the Untamed Surge of Wild Magic",
    description:
      "Chaos Sorcerers tap directly into the churning currents of probability and raw arcane flux. They bend luck mid-flight, reshape faltering rolls, and let lucky sparks cascade into explosive spell surges.",
    features: [
      { level: 3, features: ["chaos-sorcery-tides-of-chaos", "chaos-sorcery-chaos-spells"] },
      { level: 6, features: ["chaos-sorcery-bend-luck"] },
      { level: 14, features: ["chaos-sorcery-controlled-chaos"] },
      { level: 18, features: ["chaos-sorcery-spell-bombardment"] },
    ],
    alwaysPrepared: [
      { level: 3, spells: ["chromatic-orb", "color-spray"] },
      { level: 5, spells: ["blink", "mirror-image"] },
      { level: 7, spells: ["confusion", "polymorph"] },
      { level: 9, spells: ["animate-objects", "creation"] },
    ],
  },
  {
    id: "tempest-sorcery",
    name: "Tempest Sorcery",
    class: "sorcerer",
    level: 3,
    tagline: "Command Hurricane Winds and Crackling Skyfire",
    description:
      "Tempest Sorcerers inherit the untamed breath of gales and lightning storms. Every leveled spell lifts them on a swirling gust, while enemies who dare press close are seared by arcs of thunderous wrath.",
    features: [
      { level: 3, features: ["tempest-sorcery-tempestuous-magic", "tempest-sorcery-storm-spells"] },
      { level: 6, features: ["tempest-sorcery-heart-of-the-storm"] },
      { level: 14, features: ["tempest-sorcery-storms-fury"] },
      { level: 18, features: ["tempest-sorcery-wind-soul"] },
    ],
    alwaysPrepared: [
      { level: 3, spells: ["feather-fall", "thunderwave", "gust-of-wind", "shatter"] },
      { level: 5, spells: ["call-lightning", "sleet-storm"] },
      { level: 7, spells: ["control-water", "ice-storm"] },
      { level: 9, spells: ["cone-of-cold", "telekinesis"] },
    ],
  },

  // ── WARLOCK (3, 6, 10, 14) ─────────────────────────────────────────────────
  {
    id: "archfey-patron",
    name: "Archfey Patron",
    class: "warlock",
    level: 3,
    tagline: "Dance Between Glamour and Moonlight Steps",
    description:
      "Your pact binds you to a sovereign of the Feywild, a court of twilight bargains and quicksilver grace. You blink across the battlefield in silver mist, shrug off enchantments, and turn illusions into vigor.",
    features: [
      { level: 3, features: ["archfey-patron-steps-of-the-fey", "archfey-patron-archfey-spells"] },
      { level: 6, features: ["archfey-patron-misty-escape"] },
      { level: 10, features: ["archfey-patron-beguiling-defenses"] },
      { level: 14, features: ["archfey-patron-bewitching-magic"] },
    ],
    alwaysPrepared: [
      { level: 3, spells: ["calm-emotions", "faerie-fire", "misty-step", "sleep"] },
      { level: 5, spells: ["blink", "plant-growth"] },
      { level: 7, spells: ["dominate-beast", "greater-invisibility"] },
      { level: 9, spells: ["dominate-person", "seeming"] },
    ],
  },
  {
    id: "duskblade-patron",
    name: "Duskblade Patron",
    class: "warlock",
    level: 3,
    tagline: "Wield a Shadow-Forged Pact of Hex and Steel",
    description:
      "You forged a covenant with an ancient entity of dusk and forged shadow. Clad in medium armor and channeling your will directly through martial steel, you lay hexes upon chosen foes and reap vitality when they fall.",
    features: [
      { level: 3, features: ["duskblade-patron-hexed-warrior", "duskblade-patron-duskblade-curse", "duskblade-patron-duskblade-spells"] },
      { level: 6, features: ["duskblade-patron-umbral-aegis"] },
      { level: 10, features: ["duskblade-patron-armor-of-hexes"] },
      { level: 14, features: ["duskblade-patron-master-of-hexes"] },
    ],
    alwaysPrepared: [
      { level: 3, spells: ["shield", "hex", "blur", "magic-weapon"] },
      { level: 5, spells: ["blink", "dispel-magic"] },
      { level: 7, spells: ["banishment", "fire-shield"] },
      { level: 9, spells: ["cone-of-cold", "hold-monster"] },
    ],
  },

  // ── WIZARD (3, 6, 10, 14) ──────────────────────────────────────────────────
  {
    id: "abjurer",
    name: "Abjurer",
    class: "wizard",
    level: 3,
    tagline: "Weave Unbreakable Wards of Arcane Force",
    description:
      "Abjurers master protective geometry, counter-spellcraft, and barriers of pure force. Every defensive casting feeds an Arcane Ward that absorbs incoming blows for the Wizard and endangered allies alike.",
    features: [
      { level: 3, features: ["abjurer-abjuration-lore", "abjurer-arcane-ward"] },
      { level: 6, features: ["abjurer-projected-ward"] },
      { level: 10, features: ["abjurer-spell-breaker"] },
      { level: 14, features: ["abjurer-spell-resistance"] },
    ],
    alwaysPrepared: [
      { level: 3, spells: ["alarm", "arcane-lock"] },
      { level: 5, spells: ["counterspell", "dispel-magic"] },
      { level: 7, spells: ["banishment", "stoneskin"] },
      { level: 9, spells: ["planar-binding", "wall-of-force"] },
    ],
  },
  {
    id: "diviner",
    name: "Diviner",
    class: "wizard",
    level: 3,
    tagline: "Read the Threads of Fate Before They Unravel",
    description:
      "Diviners study omens, starlight reflections, and the subtle echoes of moments yet to come. By calling on Portent, they overwrite faltering rolls, foil enemy strikes, and reclaim magical energy from every vision cast.",
    features: [
      { level: 3, features: ["diviner-divination-lore", "diviner-portent"] },
      { level: 6, features: ["diviner-expert-divination"] },
      { level: 10, features: ["diviner-third-eye"] },
      { level: 14, features: ["diviner-greater-portent"] },
    ],
    alwaysPrepared: [
      { level: 3, spells: ["augury", "see-invisibility"] },
      { level: 5, spells: ["clairvoyance"] },
      { level: 7, spells: ["arcane-eye", "divination"] },
      { level: 9, spells: ["legend-lore", "scrying"] },
    ],
  },
]

export const HOUSE_SUBCLASS_FEATURES: readonly ClassFeatureEntry[] = [
  // ── BARBARIAN: Path of the Ironbound ───────────────────────────────────────
  {
    id: "path-of-the-ironbound-iron-hide",
    name: "Iron Hide",
    class: "barbarian",
    subclass: "path-of-the-ironbound",
    level: 3,
    levels: [3],
    description:
      "While your Rage is active, you have Resistance to all damage except Psychic damage. In addition, whenever you enter your Rage, you gain Temporary Hit Points equal to your Barbarian level plus your Constitution modifier (minimum of 1).",
    resistances: { allExcept: ["psychic"], while: "raging" },
  },
  {
    id: "path-of-the-ironbound-unyielding-frame",
    name: "Unyielding Frame",
    class: "barbarian",
    subclass: "path-of-the-ironbound",
    level: 6,
    levels: [6],
    description:
      "While your Rage is active, you have Advantage on Constitution saving throws, and you have Immunity to the Grappled and Prone conditions.",
    conditionImmunities: { conditions: ["grappled", "prone"], while: "raging" },
  },
  {
    id: "path-of-the-ironbound-bulwark-intercept",
    name: "Bulwark Intercept",
    class: "barbarian",
    subclass: "path-of-the-ironbound",
    level: 10,
    levels: [10],
    description:
      "When an ally within 10 feet of you takes damage from an attack roll while you can see them, you can take a Reaction to interpose your body and reduce the damage by 1d10 plus your Constitution modifier (minimum of 1).",
    activation: ["reaction"],
    dice: "1d10",
    rollAdds: ["con"],
    range: 10,
  },
  {
    id: "path-of-the-ironbound-juggernaut-endurance",
    name: "Juggernaut Endurance",
    class: "barbarian",
    subclass: "path-of-the-ironbound",
    level: 14,
    levels: [14],
    description:
      "While your Rage is active, your Iron Hide extends to Psychic damage as well, granting Resistance to all damage. In addition, at the start of each of your turns while raging, if you are Bloodied and have at least 1 Hit Point, you regain Hit Points equal to 5 plus your Constitution modifier.",
    healing: { amount: 5, rollAdds: ["con"], appliesWhen: "while raging and Bloodied with at least 1 Hit Point" },
  },

  // ── BARBARIAN: Path of the Stormheart ──────────────────────────────────────
  {
    id: "path-of-the-stormheart-tempest-aura",
    name: "Tempest Aura",
    class: "barbarian",
    subclass: "path-of-the-stormheart",
    level: 3,
    levels: [3],
    description:
      "You have Resistance to Lightning and Thunder damage. While your Rage is active, once on each of your turns when you hit a creature with a melee weapon or Unarmed Strike, you deal an extra 1d6 Lightning or Thunder damage (2d6 at Barbarian level 10, 3d6 at level 14).",
    resistances: { damageTypes: ["lightning", "thunder"] },
    dice: "1d6",
    diceByLevel: [
      { level: 3, dice: "1d6" },
      { level: 10, dice: "2d6" },
      { level: 14, dice: "3d6" },
    ],
    damage: { types: ["lightning", "thunder"] },
    oncePerTurn: "own-turn",
  },
  {
    id: "path-of-the-stormheart-gale-stride",
    name: "Gale Stride",
    class: "barbarian",
    subclass: "path-of-the-stormheart",
    level: 6,
    levels: [6],
    description:
      "Your Speed increases by 10 feet while you aren’t wearing Heavy armor, you have Advantage on Dexterity (Acrobatics) checks, and while raging your attacks ignore Resistance to Lightning and Thunder damage.",
    speedBonus: { feet: 10, while: "no-heavy-armor" },
  },
  {
    id: "path-of-the-stormheart-thunderclap-strike",
    name: "Thunderclap Strike",
    class: "barbarian",
    subclass: "path-of-the-stormheart",
    level: 10,
    levels: [10],
    description:
      "When you deal Tempest Aura damage to a creature on your turn, you can unleash a booming shockwave: the target must succeed on a Strength saving throw (DC 8 plus your Strength modifier and Proficiency Bonus) or have the Prone condition.",
    save: { ability: "str", dc: { plusModifierOf: "str" }, onSuccess: "none" },
  },
  {
    id: "path-of-the-stormheart-wrath-of-the-squall",
    name: "Wrath of the Squall",
    class: "barbarian",
    subclass: "path-of-the-stormheart",
    level: 14,
    levels: [14],
    description:
      "While your Rage is active, you can take a Bonus Action to call down a storm burst in a 20-foot Emanation. Each enemy in the area makes a Dexterity saving throw (DC 8 plus your Constitution modifier and Proficiency Bonus), taking 4d8 Lightning damage on a failed save or half as much on a successful one. You can use this feature a number of times equal to your Proficiency Bonus and regain all expended uses on a Long Rest.",
    activation: ["bonus-action"],
    uses: { count: "proficiency-bonus", recharge: "long-rest" },
    area: { shape: "emanation", size: 20, selective: true },
    save: { ability: "dex", dc: { plusModifierOf: "con" }, onSuccess: "half" },
    damage: { dice: "4d8", types: ["lightning"] },
  },

  // ── BARD: College of Valor ─────────────────────────────────────────────────
  {
    id: "college-of-valor-martial-training",
    name: "Martial Training",
    class: "bard",
    subclass: "college-of-valor",
    level: 3,
    levels: [3],
    description: "You gain proficiency with Martial weapons and training with Medium armor and Shields.",
    armorTraining: ["medium", "shields"],
    weaponProficiencies: [{ category: "martial" }],
  },
  {
    id: "college-of-valor-combat-inspiration",
    name: "Combat Inspiration",
    class: "bard",
    subclass: "college-of-valor",
    level: 3,
    levels: [3],
    description:
      "A creature that holds one of your Bardic Inspiration dice can roll it and add the number rolled to a weapon damage roll on a hit, or take a Reaction when hit by an attack to roll it and reduce the damage taken by the roll plus your Charisma modifier.",
    activation: ["reaction"],
  },
  {
    id: "college-of-valor-extra-attack",
    name: "Extra Attack",
    class: "bard",
    subclass: "college-of-valor",
    level: 6,
    levels: [6],
    description: "You can attack twice instead of once whenever you take the Attack action on your turn.",
    attacks: 2,
  },
  {
    id: "college-of-valor-battle-magic",
    name: "Battle Magic",
    class: "bard",
    subclass: "college-of-valor",
    level: 14,
    levels: [14],
    description:
      "When you cast a Bard spell with a casting time of an action, your martial rhythm surges: your next weapon attack roll before the end of your next turn has Advantage and deals extra damage equal to your Charisma modifier (minimum of 1).",
  },

  // ── BARD: College of Whispers ──────────────────────────────────────────────
  {
    id: "college-of-whispers-psychic-blades",
    name: "Psychic Blades",
    class: "bard",
    subclass: "college-of-whispers",
    level: 3,
    levels: [3],
    description:
      "Once on each of your turns when you hit a creature with a weapon attack, you can expend one use of your Bardic Inspiration to deal an extra 2d6 Psychic damage (3d6 at Bard level 5, 5d6 at level 10, 8d6 at level 15).",
    spend: { resource: "bardic-inspiration", amount: 1 },
    dice: "2d6",
    diceByLevel: [
      { level: 3, dice: "2d6" },
      { level: 5, dice: "3d6" },
      { level: 10, dice: "5d6" },
      { level: 15, dice: "8d6" },
    ],
    damage: { types: ["psychic"] },
    oncePerTurn: "own-turn",
  },
  {
    id: "college-of-whispers-words-of-terror",
    name: "Words of Terror",
    class: "bard",
    subclass: "college-of-whispers",
    level: 3,
    levels: [3],
    description: "You gain proficiency in one skill of your choice, and you have Advantage on Charisma (Deception) checks.",
    skillProficiencies: { count: 1 },
  },
  {
    id: "college-of-whispers-mantle-of-shadows",
    name: "Mantle of Shadows",
    class: "bard",
    subclass: "college-of-whispers",
    level: 6,
    levels: [6],
    description:
      "As a Bonus Action, you wrap yourself in whispered shadow for 1 minute: you gain Temporary Hit Points equal to twice your Bard level and Advantage on Dexterity (Stealth) and Charisma (Intimidation) checks. You can use this feature once per Short or Long Rest.",
    activation: ["bonus-action"],
    uses: { count: 1, recharge: "short-or-long-rest" },
    healing: { perClassLevel: 2, temporary: true },
  },
  {
    id: "college-of-whispers-shadow-lore",
    name: "Shadow Lore",
    class: "bard",
    subclass: "college-of-whispers",
    level: 14,
    levels: [14],
    description:
      "As a Bonus Action, whisper a dread secret to one creature within 30 feet. It must succeed on a Wisdom saving throw against your spell save DC or have the Frightened condition for 1 minute, repeating the save at the start of each round. Once per Long Rest.",
    activation: ["bonus-action"],
    uses: { count: 1, recharge: "long-rest" },
    range: 30,
    save: { ability: "wis", dc: "spell-save-dc", onSuccess: "none" },
  },

  // ── CLERIC: Storm Domain ───────────────────────────────────────────────────
  {
    id: "storm-domain-storm-spells",
    name: "Storm Domain Spells",
    class: "cleric",
    subclass: "storm-domain",
    level: 3,
    levels: [3],
    description:
      "Your connection to the tempest grants you proficiency with Martial weapons and training with Heavy armor and Shields, and you always have your Storm Domain spells prepared.",
    armorTraining: ["heavy", "shields"],
    weaponProficiencies: [{ category: "martial" }],
  },
  {
    id: "storm-domain-wrath-of-the-storm",
    name: "Wrath of the Storm",
    class: "cleric",
    subclass: "storm-domain",
    level: 3,
    levels: [3],
    description:
      "When a creature within 5 feet of you hits you with an attack roll, you can take a Reaction to rebuke it with stormfire: it makes a Dexterity saving throw against your spell save DC, taking 2d8 Lightning or Thunder damage on a failed save or half as much on a success. Usable a number of times equal to your Wisdom modifier (minimum of 1) per Long Rest.",
    activation: ["reaction"],
    uses: { count: { ability: "wis", minimum: 1 }, recharge: "long-rest" },
    range: 5,
    save: { ability: "dex", dc: "spell-save-dc", onSuccess: "half" },
    damage: { dice: "2d8", types: ["lightning", "thunder"] },
  },
  {
    id: "storm-domain-destructive-wrath",
    name: "Destructive Wrath",
    class: "cleric",
    subclass: "storm-domain",
    level: 3,
    levels: [3],
    description:
      "When you cast a spell that deals Lightning or Thunder damage, you can expend one use of your Channel Divinity to deal maximum damage instead of rolling the spell’s damage dice.",
    spend: { resource: "channel-divinity", amount: 1 },
  },
  {
    id: "storm-domain-thunderbolt-strike",
    name: "Thunderbolt Strike",
    class: "cleric",
    subclass: "storm-domain",
    level: 6,
    levels: [6],
    description:
      "You have Resistance to Lightning and Thunder damage. In addition, when your spell deals Lightning or Thunder damage, you add your Wisdom modifier (minimum of 1) to its first damage roll and push creatures hit by your Lightning spell attacks 10 feet straight away.",
    resistances: { damageTypes: ["lightning", "thunder"] },
  },
  {
    id: "storm-domain-stormborn",
    name: "Stormborn",
    class: "cleric",
    subclass: "storm-domain",
    level: 17,
    levels: [17],
    description:
      "You gain a Fly Speed equal to your Speed, your Speed increases by 10 feet, and your spells and features ignore Resistance to Lightning and Thunder damage.",
    speedBonus: { feet: 10 },
  },

  // ── CLERIC: Shadow Domain ──────────────────────────────────────────────────
  {
    id: "shadow-domain-shadow-spells",
    name: "Shadow Domain Spells",
    class: "cleric",
    subclass: "shadow-domain",
    level: 3,
    levels: [3],
    description: "Your devotion to twilight and subtlety ensures you always have your Shadow Domain spells prepared.",
  },
  {
    id: "shadow-domain-blessing-of-the-veil",
    name: "Blessing of the Veil",
    class: "cleric",
    subclass: "shadow-domain",
    level: 3,
    levels: [3],
    description: "You gain Darkvision out to 60 feet and have Advantage on Dexterity (Stealth) checks.",
    senses: [{ type: "darkvision", range: 60 }],
  },
  {
    id: "shadow-domain-invoke-mirage",
    name: "Invoke Mirage",
    class: "cleric",
    subclass: "shadow-domain",
    level: 3,
    levels: [3],
    description:
      "As a Bonus Action, you expend one use of your Channel Divinity to conjure a shimmering illusory duplicate for 1 minute. While the mirage persists, you have Advantage on attack rolls and spell attack rolls against creatures within 10 feet of you.",
    activation: ["bonus-action"],
    spend: { resource: "channel-divinity", amount: 1 },
  },
  {
    id: "shadow-domain-cloak-of-shadows",
    name: "Cloak of Shadows",
    class: "cleric",
    subclass: "shadow-domain",
    level: 6,
    levels: [6],
    description:
      "As a Bonus Action, you expend one use of your Channel Divinity to vanish from sight, gaining the Invisible condition until the end of your next turn.",
    activation: ["bonus-action"],
    spend: { resource: "channel-divinity", amount: 1 },
  },
  {
    id: "shadow-domain-master-of-illusions",
    name: "Master of Illusions",
    class: "cleric",
    subclass: "shadow-domain",
    level: 17,
    levels: [17],
    description:
      "While your Invoke Mirage is active, you can take a Reaction when hit by an attack to slip behind your duplicate and halve the damage. In addition, when you cast an Enchantment or Illusion spell that targets only one creature, you can target a second creature within 10 feet of the first.",
    activation: ["reaction"],
  },

  // ── DRUID: Circle of Wildfang ──────────────────────────────────────────────
  {
    id: "circle-of-wildfang-circle-spells",
    name: "Circle of Wildfang Spells",
    class: "druid",
    subclass: "circle-of-wildfang",
    level: 3,
    levels: [3],
    description: "The primal bond of your circle keeps its signature spells always prepared.",
  },
  {
    id: "circle-of-wildfang-combat-wild-shape",
    name: "Combat Wild Shape",
    class: "druid",
    subclass: "circle-of-wildfang",
    level: 3,
    levels: [3],
    description:
      "As a Bonus Action while in Wild Shape, you can bolster your beast form to gain Temporary Hit Points equal to three times your Druid level, or expend a Wild Shape use to regain 1d8 plus your Wisdom modifier Hit Points.",
    activation: ["bonus-action"],
    dice: "1d8",
    rollAdds: ["wis"],
  },
  {
    id: "circle-of-wildfang-primal-strikes",
    name: "Primal Strikes",
    class: "druid",
    subclass: "circle-of-wildfang",
    level: 6,
    levels: [6],
    description:
      "Your melee attacks and Beast form attacks channel lunar radiance: once on each of your turns when you hit, you deal an extra 1d6 Radiant damage (2d10 at Druid level 14), your melee attacks can deal Radiant damage when advantageous, and you have Advantage on Constitution saving throws to maintain Concentration.",
    dice: "1d6",
    diceByLevel: [
      { level: 6, dice: "1d6" },
      { level: 14, dice: "2d10" },
    ],
    damage: { types: ["radiant"] },
    oncePerTurn: "own-turn",
  },
  {
    id: "circle-of-wildfang-moonlight-step",
    name: "Moonlight Step",
    class: "druid",
    subclass: "circle-of-wildfang",
    level: 10,
    levels: [10],
    description:
      "As a Bonus Action, you step through silver mist up to 30 feet without provoking Opportunity Attacks and gain Advantage on your next attack roll this turn. Usable a number of times equal to your Wisdom modifier (minimum of 1) per Long Rest.",
    activation: ["bonus-action"],
    uses: { count: { ability: "wis", minimum: 1 }, recharge: "long-rest" },
    range: 30,
  },
  {
    id: "circle-of-wildfang-lunar-form",
    name: "Lunar Form",
    class: "druid",
    subclass: "circle-of-wildfang",
    level: 14,
    levels: [14],
    description:
      "You have Resistance to Radiant damage, your Primal Strikes bonus damage rises to 2d10 Radiant once per turn, and while in Wild Shape you have Advantage on Wisdom and Constitution saving throws.",
    resistances: { damageTypes: ["radiant"] },
  },

  // ── DRUID: Circle of Aether ────────────────────────────────────────────────
  {
    id: "circle-of-aether-star-map",
    name: "Star Map",
    class: "druid",
    subclass: "circle-of-aether",
    level: 3,
    levels: [3],
    description:
      "You keep your Circle of Aether spells always prepared, and you can cast Guiding Bolt without expending a spell slot a number of times equal to your Proficiency Bonus, regaining all expended uses on a Long Rest.",
    uses: { count: "proficiency-bonus", recharge: "long-rest" },
  },
  {
    id: "circle-of-aether-starry-form",
    name: "Starry Form",
    class: "druid",
    subclass: "circle-of-aether",
    level: 3,
    levels: [3],
    description:
      "As a Bonus Action, expend a use of Wild Shape to assume a luminous Starry Form for 10 minutes. While active, you can loose a Luminous Arrow as a Bonus Action (1d8 plus Wisdom modifier Radiant damage; 2d8 at level 10), your healing spells restore an extra 1d8 plus Wisdom modifier Hit Points (2d8 at level 10), and a d20 roll of 9 or lower on Concentration checks counts as a 10.",
    activation: ["bonus-action"],
    spend: { resource: "wild-shape", amount: 1 },
    dice: "1d8",
    diceByLevel: [
      { level: 3, dice: "1d8" },
      { level: 10, dice: "2d8" },
    ],
    rollAdds: ["wis"],
    damage: { types: ["radiant"] },
  },
  {
    id: "circle-of-aether-cosmic-omen",
    name: "Cosmic Omen",
    class: "druid",
    subclass: "circle-of-aether",
    level: 6,
    levels: [6],
    description:
      "You read the stars to steer fate: when you fail an ability check or saving throw within 6 of the DC, you can expend one use to roll 1d6 and add it to the total. Usable a number of times equal to your Proficiency Bonus per Long Rest.",
    uses: { count: "proficiency-bonus", recharge: "long-rest" },
    dice: "1d6",
  },
  {
    id: "circle-of-aether-twinkling-constellations",
    name: "Twinkling Constellations",
    class: "druid",
    subclass: "circle-of-aether",
    level: 10,
    levels: [10],
    description:
      "Your Starry Form Luminous Arrow and healing bonus both improve to 2d8 plus your Wisdom modifier, and while in Starry Form you gain a Fly Speed of 20 feet (or your walking Speed if higher).",
  },
  {
    id: "circle-of-aether-full-of-stars",
    name: "Full of Stars",
    class: "druid",
    subclass: "circle-of-aether",
    level: 14,
    levels: [14],
    description: "While your Starry Form is active, you have Resistance to Bludgeoning, Piercing, and Slashing damage.",
  },

  // ── FIGHTER: Tactician ─────────────────────────────────────────────────────
  {
    id: "tactician-battle-dice",
    name: "Battle Dice",
    class: "fighter",
    subclass: "tactician",
    level: 3,
    levels: [3],
    description:
      "You gain a pool of four Battle Dice (d8; 5 dice at level 7, 6 at level 15; d10 at level 10, d12 at level 18), regained on a Short or Long Rest. Spend a Battle Die to Rally an ally as a Bonus Action (granting Temporary Hit Points), add Precision Strike to turn a missed attack into a hit, or execute Trip or Menacing Maneuvers on a weapon hit.",
    uses: {
      count: {
        byLevel: [
          { level: 3, count: 4 },
          { level: 7, count: 5 },
          { level: 15, count: 6 },
        ],
      },
      recharge: "short-or-long-rest",
    },
    dice: "1d8",
    diceByLevel: [
      { level: 3, dice: "1d8" },
      { level: 10, dice: "1d10" },
      { level: 18, dice: "1d12" },
    ],
  },
  {
    id: "tactician-keen-assessment",
    name: "Keen Assessment",
    class: "fighter",
    subclass: "tactician",
    level: 7,
    levels: [7],
    description:
      "You gain proficiency in one skill of your choice, and your sharp tactical eye reads enemy armor and vitality at a glance.",
    skillProficiencies: { count: 1 },
  },
  {
    id: "tactician-improved-battle-dice",
    name: "Improved Battle Dice",
    class: "fighter",
    subclass: "tactician",
    level: 10,
    levels: [10],
    description: "Your Battle Dice turn into d10s, and you have Advantage on Wisdom (Insight) and Intelligence (Investigation) checks.",
  },
  {
    id: "tactician-relentless-tactician",
    name: "Relentless Tactician",
    class: "fighter",
    subclass: "tactician",
    level: 15,
    levels: [15],
    description: "When you roll Initiative and have no Battle Dice remaining, you regain one expended Battle Die immediately.",
  },
  {
    id: "tactician-master-strategist",
    name: "Master Strategist",
    class: "fighter",
    subclass: "tactician",
    level: 18,
    levels: [18],
    description:
      "Your Battle Dice turn into d12s. In addition, once on each of your turns when you hit with a weapon attack and have no Battle Dice remaining, you still add 1d8 extra tactical damage.",
  },

  // ── FIGHTER: Runeblade ─────────────────────────────────────────────────────
  {
    id: "runeblade-etched-armament",
    name: "Etched Armament",
    class: "fighter",
    subclass: "runeblade",
    level: 3,
    levels: [3],
    description:
      "As a Bonus Action, ignite the runes etched into your weapon for 10 minutes. While ignited, you have Resistance to Force damage, your weapon hits can deal Force damage when advantageous, and once on each of your turns a weapon hit deals an extra 1d6 Force damage (2d6 at level 10, 3d6 at level 18). Usable Proficiency Bonus times per Long Rest.",
    activation: ["bonus-action"],
    uses: { count: "proficiency-bonus", recharge: "long-rest" },
    dice: "1d6",
    diceByLevel: [
      { level: 3, dice: "1d6" },
      { level: 10, dice: "2d6" },
      { level: 18, dice: "3d6" },
    ],
    damage: { types: ["force"] },
    oncePerTurn: "own-turn",
  },
  {
    id: "runeblade-warding-glyph",
    name: "Warding Glyph",
    class: "fighter",
    subclass: "runeblade",
    level: 7,
    levels: [7],
    description:
      "When you are hit by an attack roll, you can take a Reaction to raise a runic barrier that reduces the damage by 1d8 plus your Intelligence modifier (minimum of 1). Usable a number of times equal to your Proficiency Bonus per Long Rest.",
    activation: ["reaction"],
    uses: { count: "proficiency-bonus", recharge: "long-rest" },
    dice: "1d8",
    rollAdds: ["int"],
  },
  {
    id: "runeblade-runic-rupture",
    name: "Runic Rupture",
    class: "fighter",
    subclass: "runeblade",
    level: 10,
    levels: [10],
    description:
      "When you deal Etched Armament Force damage to a creature on your turn, its defenses fracture: it must succeed on a Constitution saving throw (DC 8 plus your Intelligence modifier and Proficiency Bonus) or have Disadvantage on its saving throws until the end of your next turn.",
    save: { ability: "con", dc: { plusModifierOf: "int" }, onSuccess: "none" },
  },
  {
    id: "runeblade-arcane-aegis",
    name: "Arcane Aegis",
    class: "fighter",
    subclass: "runeblade",
    level: 15,
    levels: [15],
    description: "You gain proficiency in Intelligence saving throws and standing Resistance to Cold, Fire, and Lightning damage.",
    savingThrowProficiencies: ["int"],
    resistances: { damageTypes: ["cold", "fire", "lightning"] },
  },
  {
    id: "runeblade-sovereign-sigil",
    name: "Sovereign Sigil",
    class: "fighter",
    subclass: "runeblade",
    level: 18,
    levels: [18],
    description:
      "Your Etched Armament bonus damage increases to 3d6 Force once per turn, your weapon attacks score a Critical Hit on a d20 roll of 19 or 20, and scoring a Critical Hit restores one expended use of Warding Glyph.",
    criticalHit: { minRoll: 19 },
    attacksWith: ["weapon"],
  },

  // ── MONK: Way of Shadowstep ────────────────────────────────────────────────
  {
    id: "way-of-shadowstep-dusk-arts",
    name: "Dusk Arts",
    class: "monk",
    subclass: "way-of-shadowstep",
    level: 3,
    levels: [3],
    description:
      "You gain Darkvision out to 60 feet and Advantage on Dexterity (Stealth) checks. In addition, as a Bonus Action you can spend 1 Focus Point to veil yourself in twilight until the start of your next turn, imposing Disadvantage on attack rolls against you and granting Advantage on your next melee attack roll.",
    senses: [{ type: "darkvision", range: 60 }],
    activation: ["bonus-action"],
    spend: { resource: "focus-points", amount: 1 },
  },
  {
    id: "way-of-shadowstep-umbral-leap",
    name: "Umbral Leap",
    class: "monk",
    subclass: "way-of-shadowstep",
    level: 6,
    levels: [6],
    description:
      "As a Bonus Action, step swiftly through shadow: your movement increases by 15 feet this turn without provoking Opportunity Attacks, and your next melee attack roll this turn has Advantage.",
    activation: ["bonus-action"],
  },
  {
    id: "way-of-shadowstep-phantom-strike",
    name: "Phantom Strike",
    class: "monk",
    subclass: "way-of-shadowstep",
    level: 11,
    levels: [11],
    description:
      "Once on each of your turns when you hit a creature with an Unarmed Strike or Monk weapon on an attack roll made with Advantage, you deal extra Psychic damage equal to one roll of your Martial Arts die.",
    diceFromColumn: "martialArts",
    damage: { types: ["psychic"] },
    oncePerTurn: "own-turn",
  },
  {
    id: "way-of-shadowstep-eclipse-mastery",
    name: "Eclipse Mastery",
    class: "monk",
    subclass: "way-of-shadowstep",
    level: 17,
    levels: [17],
    description:
      "You gain Resistance to Necrotic and Psychic damage. When a creature within 5 feet of you hits you with an attack, you can take a Reaction to immediately make one Unarmed Strike against it.",
    resistances: { damageTypes: ["necrotic", "psychic"] },
    activation: ["reaction"],
  },

  // ── MONK: Way of Elemental Flow ────────────────────────────────────────────
  {
    id: "way-of-elemental-flow-elemental-attunement",
    name: "Elemental Attunement",
    class: "monk",
    subclass: "way-of-elemental-flow",
    level: 3,
    levels: [3],
    description:
      "As a Bonus Action, spend 1 Focus Point to enter Elemental Stance for 10 minutes. While active, your Unarmed Strikes can deal Cold, Fire, Lightning, or Thunder damage when advantageous, and once on each of your turns a hit deals extra elemental damage equal to one roll of your Martial Arts die.",
    activation: ["bonus-action"],
    spend: { resource: "focus-points", amount: 1 },
    diceFromColumn: "martialArts",
    damage: { types: ["cold", "fire", "lightning", "thunder"] },
    oncePerTurn: "own-turn",
  },
  {
    id: "way-of-elemental-flow-tempest-burst",
    name: "Tempest Burst",
    class: "monk",
    subclass: "way-of-elemental-flow",
    level: 6,
    levels: [6],
    description:
      "As a Bonus Action while in Elemental Stance, spend 2 Focus Points to release a 20-foot elemental burst around yourself. Each enemy in the area makes a Dexterity saving throw (DC 8 plus your Wisdom modifier and Proficiency Bonus), taking three rolls of your Martial Arts die in Lightning or Fire damage on a failed save or half as much on a success.",
    activation: ["bonus-action"],
    spend: { resource: "focus-points", amount: 2 },
    area: { shape: "emanation", size: 20, selective: true },
    save: { ability: "dex", dc: { plusModifierOf: "wis" }, onSuccess: "half" },
    damage: { types: ["fire", "lightning"] },
  },
  {
    id: "way-of-elemental-flow-stride-of-the-elements",
    name: "Stride of the Elements",
    class: "monk",
    subclass: "way-of-elemental-flow",
    level: 11,
    levels: [11],
    description:
      "While your Elemental Stance is active, you have a Fly Speed equal to your Speed and Resistance to Cold, Fire, Lightning, and Thunder damage.",
  },
  {
    id: "way-of-elemental-flow-primal-convergence",
    name: "Primal Convergence",
    class: "monk",
    subclass: "way-of-elemental-flow",
    level: 17,
    levels: [17],
    description:
      "At the start of each of your turns while in Elemental Stance, if you have no Focus Points remaining, you regain 1 Focus Point. In addition, your Elemental Attunement bonus damage adds your Wisdom modifier and ignores Resistance to Cold, Fire, Lightning, and Thunder damage.",
  },

  // ── PALADIN: Oath of Vigilance ─────────────────────────────────────────────
  {
    id: "oath-of-vigilance-oath-spells",
    name: "Oath of Vigilance Spells",
    class: "paladin",
    subclass: "oath-of-vigilance",
    level: 3,
    levels: [3],
    description: "The magic of your oath keeps its spells of pursuit and judgment always prepared.",
  },
  {
    id: "oath-of-vigilance-vow-of-pursuit",
    name: "Vow of Pursuit",
    class: "paladin",
    subclass: "oath-of-vigilance",
    level: 3,
    levels: [3],
    description:
      "As a Bonus Action, expend one use of your Channel Divinity to mark one creature within 30 feet for 1 minute. You have Advantage on attack rolls against the marked creature for the duration.",
    activation: ["bonus-action"],
    spend: { resource: "channel-divinity", amount: 1 },
    range: 30,
  },
  {
    id: "oath-of-vigilance-relentless-pursuer",
    name: "Relentless Pursuer",
    class: "paladin",
    subclass: "oath-of-vigilance",
    level: 7,
    levels: [7],
    description:
      "Your Speed increases by 10 feet, and when you hit a creature with a melee weapon attack, its Speed is reduced by 15 feet until the start of your next turn.",
    speedBonus: { feet: 10 },
  },
  {
    id: "oath-of-vigilance-soul-of-reckoning",
    name: "Soul of Reckoning",
    class: "paladin",
    subclass: "oath-of-vigilance",
    level: 15,
    levels: [15],
    description:
      "Once on each of your turns when you hit the target of your Vow of Pursuit, you deal an extra 1d8 Radiant damage. In addition, when that creature hits you with a melee attack within 5 feet, you can take a Reaction to immediately make one melee weapon attack against it.",
    activation: ["reaction"],
    dice: "1d8",
    damage: { types: ["radiant"] },
    oncePerTurn: "own-turn",
  },
  {
    id: "oath-of-vigilance-avenging-radiance",
    name: "Avenging Radiance",
    class: "paladin",
    subclass: "oath-of-vigilance",
    level: 20,
    levels: [20],
    description:
      "As a Bonus Action, unfurl wings of radiant wrath for 10 minutes: you gain a Fly Speed of 60 feet, emit bright sunlight in a 30-foot Emanation, and enemies starting their turn within 30 feet must succeed on a Wisdom saving throw or have the Frightened condition. Once per Long Rest, or again by expending a level 5 spell slot.",
    activation: ["bonus-action"],
    uses: { count: 1, recharge: "long-rest", restoredBy: { resource: "spell-slot", amount: 1, slotLevel: 5 } },
    area: { shape: "emanation", size: 30 },
  },

  // ── PALADIN: Oath of the Wilds ─────────────────────────────────────────────
  {
    id: "oath-of-the-wilds-oath-spells",
    name: "Oath of the Wilds Spells",
    class: "paladin",
    subclass: "oath-of-the-wilds",
    level: 3,
    levels: [3],
    description: "The living bond of your oath keeps its primal ward and nature spells always prepared.",
  },
  {
    id: "oath-of-the-wilds-natures-snare",
    name: "Nature’s Snare",
    class: "paladin",
    subclass: "oath-of-the-wilds",
    level: 3,
    levels: [3],
    description:
      "As a Bonus Action, expend one use of your Channel Divinity to lash one enemy within 30 feet with spectral vines: it must succeed on a Strength saving throw against your spell save DC or have the Restrained condition for 1 minute, repeating the save at the start of each round.",
    activation: ["bonus-action"],
    spend: { resource: "channel-divinity", amount: 1 },
    range: 30,
    save: { ability: "str", dc: "spell-save-dc", onSuccess: "none" },
  },
  {
    id: "oath-of-the-wilds-aura-of-warding",
    name: "Aura of Warding",
    class: "paladin",
    subclass: "oath-of-the-wilds",
    level: 7,
    levels: [7],
    description:
      "You have Resistance to Necrotic, Psychic, and Radiant damage. In addition, you and your allies within your Aura of Protection have Immunity to the Poisoned condition.",
    resistances: { damageTypes: ["necrotic", "psychic", "radiant"] },
    area: { shape: "emanation", size: 10, allies: true },
    areaSizeByLevel: [{ level: 18, size: 30 }],
    conditionImmunities: { conditions: ["poisoned"], while: "in-aura-of-protection", allies: true },
  },
  {
    id: "oath-of-the-wilds-undying-sentinel",
    name: "Undying Sentinel",
    class: "paladin",
    subclass: "oath-of-the-wilds",
    level: 15,
    levels: [15],
    description:
      "When you are reduced to 0 Hit Points and not killed outright, you drop to 1 Hit Point instead and immediately regain Hit Points equal to three times your Paladin level. Once per Long Rest.",
    uses: { count: 1, recharge: "long-rest" },
  },
  {
    id: "oath-of-the-wilds-elder-champion",
    name: "Elder Champion",
    class: "paladin",
    subclass: "oath-of-the-wilds",
    level: 20,
    levels: [20],
    description:
      "As a Bonus Action, take on the aspect of an ancient grove guardian for 1 minute: at the start of each of your turns you regain 10 Hit Points, and you can cast Paladin spells with a casting time of an action using a Bonus Action. Once per Long Rest, or again by expending a level 5 spell slot.",
    activation: ["bonus-action"],
    uses: { count: 1, recharge: "long-rest", restoredBy: { resource: "spell-slot", amount: 1, slotLevel: 5 } },
    healing: { amount: 10 },
  },

  // ── RANGER: Duskwarden ─────────────────────────────────────────────────────
  {
    id: "duskwarden-dusk-ambusher",
    name: "Dusk Ambusher",
    class: "ranger",
    subclass: "duskwarden",
    level: 3,
    levels: [3],
    description:
      "You add your Wisdom modifier (minimum of +1) to Initiative rolls. At the start of combat when Initiative is rolled, you gain a burst of speed and your first weapon hit during the opening round deals an extra 1d8 Psychic damage (2d8 at Ranger level 11).",
    rollBonus: { to: ["initiative"], plusModifierOf: "wis", minimum: 1 },
    dice: "1d8",
    diceByLevel: [
      { level: 3, dice: "1d8" },
      { level: 11, dice: "2d8" },
    ],
    damage: { types: ["psychic"] },
  },
  {
    id: "duskwarden-umbral-sight",
    name: "Umbral Sight",
    class: "ranger",
    subclass: "duskwarden",
    level: 3,
    levels: [3],
    description: "You gain Darkvision out to 60 feet and Advantage on Dexterity (Stealth) checks.",
    senses: [{ type: "darkvision", range: 60 }],
  },
  {
    id: "duskwarden-iron-mind",
    name: "Iron Mind",
    class: "ranger",
    subclass: "duskwarden",
    level: 7,
    levels: [7],
    description: "You gain proficiency in Wisdom saving throws and have Advantage on saving throws against being Frightened.",
    savingThrowProficiencies: ["wis"],
  },
  {
    id: "duskwarden-stalkers-flurry",
    name: "Stalker’s Flurry",
    class: "ranger",
    subclass: "duskwarden",
    level: 11,
    levels: [11],
    description:
      "Once on each of your turns when you miss with a weapon attack, you can immediately reroll that attack roll. In addition, your Dusk Ambusher extra damage increases to 2d8 Psychic.",
    oncePerTurn: "own-turn",
  },
  {
    id: "duskwarden-shadowy-dodge",
    name: "Shadowy Dodge",
    class: "ranger",
    subclass: "duskwarden",
    level: 15,
    levels: [15],
    description:
      "When a creature hits you with an attack roll that did not have Advantage, you can take a Reaction to sidestep through dusk and halve the attack’s damage.",
    activation: ["reaction"],
  },

  // ── RANGER: Packwarden ─────────────────────────────────────────────────────
  {
    id: "packwarden-primal-bond",
    name: "Primal Bond",
    class: "ranger",
    subclass: "packwarden",
    level: 3,
    levels: [3],
    description:
      "You have Advantage on Wisdom (Animal Handling) and Wisdom (Survival) checks. As a Bonus Action, you command your Primal Companion to lunge at an enemy within 30 feet, dealing 1d8 plus 2 plus your Wisdom modifier Piercing damage (Force damage from level 7, and 2d8 plus twice your bonus from level 11).",
    activation: ["bonus-action"],
    range: 30,
    dice: "1d8",
    rollAdds: ["wis"],
    damage: { types: ["piercing", "force"] },
  },
  {
    id: "packwarden-coordinated-training",
    name: "Coordinated Training",
    class: "ranger",
    subclass: "packwarden",
    level: 7,
    levels: [7],
    description:
      "Your Primal Companion’s strikes deal Force damage, force a Strength saving throw against your spell save DC or knock the target Prone, and grant you 10 feet of extra movement on the turn you command it.",
    save: { ability: "str", dc: "spell-save-dc", onSuccess: "none" },
  },
  {
    id: "packwarden-bestial-fury",
    name: "Bestial Fury",
    class: "ranger",
    subclass: "packwarden",
    level: 11,
    levels: [11],
    description:
      "Your Primal Companion strikes twice when commanded (dealing 2d8 plus twice your companion bonus), and deals an extra 1d6 Force damage if the target bears your Hunter’s Mark.",
    dice: "2d8",
  },
  {
    id: "packwarden-shared-vigor",
    name: "Shared Vigor",
    class: "ranger",
    subclass: "packwarden",
    level: 15,
    levels: [15],
    description:
      "Whenever you cast a Ranger spell on yourself, you gain Temporary Hit Points equal to your Ranger level plus your Wisdom modifier. In addition, you can take a Reaction when hit by an attack to halve the damage by sharing the impact with your companion (Proficiency Bonus uses per Long Rest).",
    activation: ["reaction"],
    uses: { count: "proficiency-bonus", recharge: "long-rest" },
  },

  // ── ROGUE: Duelist ─────────────────────────────────────────────────────────
  {
    id: "duelist-footwork-and-panache",
    name: "Footwork and Panache",
    class: "rogue",
    subclass: "duelist",
    level: 3,
    levels: [3],
    description:
      "You add your Charisma modifier (minimum of +1) to Initiative rolls. You can apply Sneak Attack on a melee Finesse weapon hit even without Advantage or an ally nearby so long as you do not have Disadvantage, and any creature you make a melee attack against cannot make Opportunity Attacks against you for the rest of your turn.",
    rollBonus: { to: ["initiative"], plusModifierOf: "cha", minimum: 1 },
  },
  {
    id: "duelist-charming-feint",
    name: "Charming Feint",
    class: "rogue",
    subclass: "duelist",
    level: 9,
    levels: [9],
    description:
      "You have Advantage on Charisma (Persuasion) checks. As a Bonus Action, taunt one creature within 30 feet: it must succeed on a Wisdom saving throw (DC 8 plus your Charisma modifier and Proficiency Bonus) or have Disadvantage on attack rolls against creatures other than you and be unable to make Opportunity Attacks until the start of your next turn. Usable Proficiency Bonus times per Long Rest.",
    activation: ["bonus-action"],
    uses: { count: "proficiency-bonus", recharge: "long-rest" },
    range: 30,
    save: { ability: "wis", dc: { plusModifierOf: "cha" }, onSuccess: "none" },
  },
  {
    id: "duelist-elegant-maneuver",
    name: "Elegant Maneuver",
    class: "rogue",
    subclass: "duelist",
    level: 13,
    levels: [13],
    description:
      "Your Speed increases by 10 feet. In addition, as a Bonus Action you can steady your footing to gain 10 feet of extra movement without provoking Opportunity Attacks and Advantage on your next Dexterity (Acrobatics) or Strength (Athletics) check this turn.",
    speedBonus: { feet: 10 },
    activation: ["bonus-action"],
  },
  {
    id: "duelist-master-duelist",
    name: "Master Duelist",
    class: "rogue",
    subclass: "duelist",
    level: 17,
    levels: [17],
    description:
      "When you miss with an attack roll, you can immediately reroll the attack roll with Advantage. Once you use this feature, you must finish a Short or Long Rest before using it again.",
    uses: { count: 1, recharge: "short-or-long-rest" },
  },

  // ── ROGUE: Shadowcaster ────────────────────────────────────────────────────
  {
    id: "shadowcaster-veil-of-tricks",
    name: "Veil of Tricks",
    class: "rogue",
    subclass: "shadowcaster",
    level: 3,
    levels: [3],
    description:
      "You gain Darkvision out to 60 feet and add your Intelligence modifier (minimum of +1) to Intelligence (Arcana) checks. As a Bonus Action, conjure a phantom distraction beside an enemy within 30 feet, granting Advantage on your next attack roll against it this turn. Usable Proficiency Bonus times per Short or Long Rest.",
    senses: [{ type: "darkvision", range: 60 }],
    rollBonus: { to: ["arcana-checks"], plusModifierOf: "int", minimum: 1 },
    activation: ["bonus-action"],
    uses: { count: "proficiency-bonus", recharge: "short-or-long-rest" },
    range: 30,
  },
  {
    id: "shadowcaster-arcane-ambush",
    name: "Arcane Ambush",
    class: "rogue",
    subclass: "shadowcaster",
    level: 9,
    levels: [9],
    description:
      "Once on each of your turns when you hit a creature with an attack roll made with Advantage, you deal an extra 2d6 Psychic damage and can force an Intelligence saving throw (DC 8 plus your Intelligence modifier and Proficiency Bonus) or Blind the target until the start of your next turn (Proficiency Bonus uses per Long Rest for the Blinding flash).",
    uses: { count: "proficiency-bonus", recharge: "long-rest" },
    dice: "2d6",
    damage: { types: ["psychic"] },
    save: { ability: "int", dc: { plusModifierOf: "int" }, onSuccess: "none" },
    oncePerTurn: "own-turn",
  },
  {
    id: "shadowcaster-mirror-step",
    name: "Mirror Step",
    class: "rogue",
    subclass: "shadowcaster",
    level: 13,
    levels: [13],
    description:
      "When you are hit by an attack roll, you can take a Reaction to shatter into an illusory double, halving the damage and imposing Disadvantage on the next attack roll made against you before your next turn. Usable Proficiency Bonus times per Long Rest.",
    activation: ["reaction"],
    uses: { count: "proficiency-bonus", recharge: "long-rest" },
  },
  {
    id: "shadowcaster-spell-siphon",
    name: "Spell Siphon",
    class: "rogue",
    subclass: "shadowcaster",
    level: 17,
    levels: [17],
    description:
      "When you fail a saving throw against harm, you can reroll it adding your Intelligence modifier (minimum of +1). If the new roll succeeds, you gain Temporary Hit Points equal to twice your Rogue level. Once per Short or Long Rest.",
    uses: { count: 1, recharge: "short-or-long-rest" },
  },

  // ── SORCERER: Chaos Sorcery ────────────────────────────────────────────────
  {
    id: "chaos-sorcery-tides-of-chaos",
    name: "Tides of Chaos",
    class: "sorcerer",
    subclass: "chaos-sorcery",
    level: 3,
    levels: [3],
    description:
      "Once per Long Rest, you can bend chance to reroll a failed attack roll, ability check, or saving throw. Whenever you cast a Sorcerer spell using a spell slot, you immediately regain your expended use of Tides of Chaos.",
    uses: { count: 1, recharge: "long-rest" },
  },
  {
    id: "chaos-sorcery-chaos-spells",
    name: "Chaos Sorcery Spells",
    class: "sorcerer",
    subclass: "chaos-sorcery",
    level: 3,
    levels: [3],
    description: "Your erratic surge of arcane energy keeps your Chaos Sorcery spells always prepared.",
  },
  {
    id: "chaos-sorcery-bend-luck",
    name: "Bend Luck",
    class: "sorcerer",
    subclass: "chaos-sorcery",
    level: 6,
    levels: [6],
    description:
      "Spend 1 Sorcery Point when you fail an ability check or saving throw to add 1d4 to the total, or take a Reaction and spend 1 Sorcery Point when an enemy hits an ally within 30 feet to subtract 1d4 from its attack roll.",
    activation: ["reaction"],
    spend: { resource: "sorcery-points", amount: 1 },
    dice: "1d4",
    range: 30,
  },
  {
    id: "chaos-sorcery-controlled-chaos",
    name: "Controlled Chaos",
    class: "sorcerer",
    subclass: "chaos-sorcery",
    level: 14,
    levels: [14],
    description:
      "Whenever you roll damage for a Sorcerer spell, you reroll any die that lands on a 1 once and use the new roll.",
  },
  {
    id: "chaos-sorcery-spell-bombardment",
    name: "Spell Bombardment",
    class: "sorcerer",
    subclass: "chaos-sorcery",
    level: 18,
    levels: [18],
    description:
      "Once per cast, when you roll the highest possible number on a damage die for a Sorcerer spell, roll one additional die of that size and add it to the spell’s damage.",
  },

  // ── SORCERER: Tempest Sorcery ──────────────────────────────────────────────
  {
    id: "tempest-sorcery-tempestuous-magic",
    name: "Tempestuous Magic",
    class: "sorcerer",
    subclass: "tempest-sorcery",
    level: 3,
    levels: [3],
    description:
      "Whenever you cast a Sorcerer spell using a spell slot, swirling winds lift you: you gain extra movement this turn without provoking Opportunity Attacks.",
  },
  {
    id: "tempest-sorcery-storm-spells",
    name: "Tempest Sorcery Spells",
    class: "sorcerer",
    subclass: "tempest-sorcery",
    level: 3,
    levels: [3],
    description: "The storm in your blood keeps your Tempest Sorcery spells always prepared.",
  },
  {
    id: "tempest-sorcery-heart-of-the-storm",
    name: "Heart of the Storm",
    class: "sorcerer",
    subclass: "tempest-sorcery",
    level: 6,
    levels: [6],
    description:
      "You have Resistance to Lightning and Thunder damage. Whenever you cast a leveled spell that deals Lightning or Thunder damage, stormy magic erupts around you, dealing Lightning damage equal to half your Sorcerer level to each enemy within 10 feet.",
    resistances: { damageTypes: ["lightning", "thunder"] },
    area: { shape: "emanation", size: 10, selective: true },
  },
  {
    id: "tempest-sorcery-storms-fury",
    name: "Storm’s Fury",
    class: "sorcerer",
    subclass: "tempest-sorcery",
    level: 14,
    levels: [14],
    description:
      "When a creature hits you with a melee attack, you can take a Reaction to deal Lightning damage equal to your Sorcerer level to the attacker. Usable Proficiency Bonus times per Long Rest.",
    activation: ["reaction"],
    uses: { count: "proficiency-bonus", recharge: "long-rest" },
    damage: { types: ["lightning"] },
  },
  {
    id: "tempest-sorcery-wind-soul",
    name: "Wind Soul",
    class: "sorcerer",
    subclass: "tempest-sorcery",
    level: 18,
    levels: [18],
    description:
      "You gain a Fly Speed of 60 feet, your Lightning and Thunder spells ignore Resistance, and you add your Charisma modifier to the first damage roll of each Lightning or Thunder spell you cast.",
  },

  // ── WARLOCK: Archfey Patron ────────────────────────────────────────────────
  {
    id: "archfey-patron-steps-of-the-fey",
    name: "Steps of the Fey",
    class: "warlock",
    subclass: "archfey-patron",
    level: 3,
    levels: [3],
    description:
      "You can cast Misty Step without expending a spell slot a number of times equal to your Charisma modifier (minimum of 1) per Long Rest. Whenever you cast Misty Step, you also gain 1d10 Temporary Hit Points.",
    uses: { count: { ability: "cha", minimum: 1 }, recharge: "long-rest" },
    dice: "1d10",
  },
  {
    id: "archfey-patron-archfey-spells",
    name: "Archfey Spells",
    class: "warlock",
    subclass: "archfey-patron",
    level: 3,
    levels: [3],
    description: "The magic of your Archfey patron ensures you always have your Archfey spells prepared.",
  },
  {
    id: "archfey-patron-misty-escape",
    name: "Misty Escape",
    class: "warlock",
    subclass: "archfey-patron",
    level: 6,
    levels: [6],
    description:
      "When you take damage from an attack, you can take a Reaction to vanish in silver mist, halving the damage and turning Invisible until the start of your next turn. Once per Short or Long Rest.",
    activation: ["reaction"],
    uses: { count: 1, recharge: "short-or-long-rest" },
  },
  {
    id: "archfey-patron-beguiling-defenses",
    name: "Beguiling Defenses",
    class: "warlock",
    subclass: "archfey-patron",
    level: 10,
    levels: [10],
    description: "You have Immunity to the Charmed condition and Advantage on saving throws against being Frightened.",
    conditionImmunities: { conditions: ["charmed"] },
  },
  {
    id: "archfey-patron-bewitching-magic",
    name: "Bewitching Magic",
    class: "warlock",
    subclass: "archfey-patron",
    level: 14,
    levels: [14],
    description:
      "Whenever you cast an Enchantment or Illusion spell using a spell slot, you regain one expended use of Steps of the Fey and gain Temporary Hit Points equal to your Warlock level plus your Charisma modifier.",
  },

  // ── WARLOCK: Duskblade Patron ──────────────────────────────────────────────
  {
    id: "duskblade-patron-hexed-warrior",
    name: "Hexed Warrior",
    class: "warlock",
    subclass: "duskblade-patron",
    level: 3,
    levels: [3],
    description:
      "You gain proficiency with Martial weapons and training with Medium armor and Shields, and you can use your Charisma modifier instead of Strength or Dexterity for melee weapon attack and damage rolls.",
    armorTraining: ["medium", "shields"],
    weaponProficiencies: [{ category: "martial" }],
  },
  {
    id: "duskblade-patron-duskblade-curse",
    name: "Duskblade’s Curse",
    class: "warlock",
    subclass: "duskblade-patron",
    level: 3,
    levels: [3],
    description:
      "As a Bonus Action, curse one enemy within 30 feet for 1 minute. Against the cursed target, you add your Proficiency Bonus to weapon and spell damage rolls, score a Critical Hit on a 19 or 20, and regain Hit Points equal to your Warlock level plus your Charisma modifier if it drops to 0 Hit Points. Once per Short or Long Rest.",
    activation: ["bonus-action"],
    uses: { count: 1, recharge: "short-or-long-rest" },
    range: 30,
  },
  {
    id: "duskblade-patron-duskblade-spells",
    name: "Duskblade Spells",
    class: "warlock",
    subclass: "duskblade-patron",
    level: 3,
    levels: [3],
    description: "The shadowed steel of your patron keeps your Duskblade spells always prepared.",
  },
  {
    id: "duskblade-patron-umbral-aegis",
    name: "Umbral Aegis",
    class: "warlock",
    subclass: "duskblade-patron",
    level: 6,
    levels: [6],
    description:
      "You gain standing Resistance to Necrotic damage, and whenever you drop a creature cursed by your Duskblade’s Curse to 0 Hit Points, you also gain Temporary Hit Points equal to your Warlock level plus your Charisma modifier.",
    resistances: { damageTypes: ["necrotic"] },
  },
  {
    id: "duskblade-patron-armor-of-hexes",
    name: "Armor of Hexes",
    class: "warlock",
    subclass: "duskblade-patron",
    level: 10,
    levels: [10],
    description:
      "When the creature cursed by your Duskblade’s Curse hits you with an attack roll, you can take a Reaction to roll a d6; on a 4 or higher, the attack misses you instead.",
    activation: ["reaction"],
    dice: "1d6",
  },
  {
    id: "duskblade-patron-master-of-hexes",
    name: "Master of Hexes",
    class: "warlock",
    subclass: "duskblade-patron",
    level: 14,
    levels: [14],
    description:
      "When a creature cursed by your Duskblade’s Curse drops to 0 Hit Points, you immediately regain one expended use of Duskblade’s Curse.",
  },

  // ── WIZARD: Abjurer ────────────────────────────────────────────────────────
  {
    id: "abjurer-abjuration-lore",
    name: "Abjuration Lore",
    class: "wizard",
    subclass: "abjurer",
    level: 3,
    levels: [3],
    description: "Your mastery of protective runes keeps your signature Abjuration spells always prepared.",
  },
  {
    id: "abjurer-arcane-ward",
    name: "Arcane Ward",
    class: "wizard",
    subclass: "abjurer",
    level: 3,
    levels: [3],
    description:
      "Whenever you cast an Abjuration spell using a spell slot, you weave or reinforce a protective Arcane Ward, granting Temporary Hit Points up to twice your Wizard level plus your Intelligence modifier (minimum of 1); subsequent Abjuration casts restore twice the slot’s level up to that maximum.",
  },
  {
    id: "abjurer-projected-ward",
    name: "Projected Ward",
    class: "wizard",
    subclass: "abjurer",
    level: 6,
    levels: [6],
    description:
      "When an ally within 30 feet takes damage from an attack while you have Temporary Hit Points from your Arcane Ward, you can take a Reaction to spend those Temporary Hit Points to absorb the damage for them.",
    activation: ["reaction"],
    range: 30,
  },
  {
    id: "abjurer-spell-breaker",
    name: "Spell Breaker",
    class: "wizard",
    subclass: "abjurer",
    level: 10,
    levels: [10],
    description:
      "You have Advantage on Constitution saving throws to maintain Concentration, and you add your Intelligence modifier (minimum of +1) to Intelligence (Arcana) checks.",
    rollBonus: { to: ["arcana-checks"], plusModifierOf: "int", minimum: 1 },
  },
  {
    id: "abjurer-spell-resistance",
    name: "Spell Resistance",
    class: "wizard",
    subclass: "abjurer",
    level: 14,
    levels: [14],
    description:
      "You have standing Resistance to Cold, Fire, Force, and Lightning damage, and you have Advantage on Intelligence, Wisdom, and Charisma saving throws.",
    resistances: { damageTypes: ["cold", "fire", "force", "lightning"] },
  },

  // ── WIZARD: Diviner ────────────────────────────────────────────────────────
  {
    id: "diviner-divination-lore",
    name: "Divination Lore",
    class: "wizard",
    subclass: "diviner",
    level: 3,
    levels: [3],
    description: "Your prophetic studies keep your signature Divination spells always prepared.",
  },
  {
    id: "diviner-portent",
    name: "Portent",
    class: "wizard",
    subclass: "diviner",
    level: 3,
    levels: [3],
    description:
      "You hold two glimpses of fate per Long Rest (three at Wizard level 14). Expend a Portent use to turn a failed saving throw, ability check, or attack roll into a foretold high d20, or take a Reaction to overwrite an enemy’s hitting attack roll with a foretold low d20.",
    uses: {
      count: {
        byLevel: [
          { level: 3, count: 2 },
          { level: 14, count: 3 },
        ],
      },
      recharge: "long-rest",
    },
  },
  {
    id: "diviner-expert-divination",
    name: "Expert Divination",
    class: "wizard",
    subclass: "diviner",
    level: 6,
    levels: [6],
    description:
      "Whenever you cast a Divination spell using a spell slot of level 2 or higher, you immediately regain one expended spell slot of a lower level (up to level 5).",
  },
  {
    id: "diviner-third-eye",
    name: "Third Eye",
    class: "wizard",
    subclass: "diviner",
    level: 10,
    levels: [10],
    description:
      "You gain Darkvision out to 60 feet, Advantage on Wisdom (Perception) and Intelligence (Investigation) checks, and your sight reveals creatures’ resistances, immunities, and vulnerabilities.",
    senses: [{ type: "darkvision", range: 60 }],
  },
  {
    id: "diviner-greater-portent",
    name: "Greater Portent",
    class: "wizard",
    subclass: "diviner",
    level: 14,
    levels: [14],
    description:
      "Your Portent expands to three glimpses of fate per Long Rest, and your foresight grants you Advantage on Initiative rolls.",
  },
]

/** Alias matching the house-content registry naming convention. */
export const houseSubclasses: readonly SubclassEntry[] = HOUSE_SUBCLASSES

/** Every subclass a hero can choose: the SRD's 12, then the game's own 24. */
export const allSubclasses: readonly SubclassEntry[] = [...srdSubclasses, ...HOUSE_SUBCLASSES]

/** The one lookup the engine reads a subclass through, the SRD's and the game's own alike. */
export const subclassById: ReadonlyMap<string, SubclassEntry> = new Map(allSubclasses.map((entry) => [entry.id, entry]))

/** Every class and subclass feature: the SRD's, then the game's own house subclass features. */
export const allClassFeatures: readonly ClassFeatureEntry[] = [...srdClassFeatures, ...HOUSE_SUBCLASS_FEATURES]

/** The one lookup the engine reads a class or subclass feature through, the SRD's and the game's own alike. */
export const classFeatureById: ReadonlyMap<string, ClassFeatureEntry> = new Map(allClassFeatures.map((entry) => [entry.id, entry]))

const houseSubclassIds = new Set(HOUSE_SUBCLASSES.map((entry) => entry.id))

/** True when `id` names one of the game's 24 house subclasses (not in `@d20/srd`). */
export const isHouseSubclass = (id: string): boolean => houseSubclassIds.has(id)

/** Every subclass available to `classId`, with the SRD subclass first followed by the class's house subclasses. */
export function subclassesForClass(classId: ClassId): SubclassEntry[] {
  return allSubclasses.filter((entry) => entry.class === classId)
}
