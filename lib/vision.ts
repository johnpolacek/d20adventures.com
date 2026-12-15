/**
 * The vision: what players love most about Baldur's Gate 3, one theme each, with the features D20 Adventures builds
 * toward it. /vision shows it.
 *
 * The goal is not to match Baldur's Gate 3 feature for feature. It is to have everything players like about it. A
 * milestone names what players get from a feature, and "like Baldur's Gate 3" marks the scale, not a design to copy.
 *
 * Each feature is a list of milestones a reader could check (a file, a count, a behavior you can trigger). A milestone
 * is done only when it is true in the code on main today. An unchecked milestone is open work anyone can pick up.
 *
 * Every milestone has a size, by the work it takes: 1 small, 3 medium, 8 large. Progress is the share of that work done,
 * worked out here, never typed. Each feature ends with the milestones that would put it at Baldur's Gate 3's scale, so a
 * feature whose groundwork is done still reads as far from the game. A piece of work lives in one feature only, so the
 * totals never count it twice.
 *
 * Audited against the code twice on 2026-11-24, the second time by auditors who saw only the code and this file.
 * Re-audited on 2026-11-29 and 2026-12-07 for shipped work, regressions, duplicates and missing Baldur's Gate 3 pillars.
 *
 * Free Open Source leads and, with Create Your Own, is what Baldur's Gate 3 doesn't do.
 */

export type Size = 1 | 3 | 8
export type Milestone = { text: string; done: boolean; size: Size }
export type VisionFeature = { name: string; note: string; milestones: Milestone[] }
export type VisionTheme = { id: string; name: string; why: string; features: VisionFeature[] }

export const visionUpdated = "2026-12-15"

const yes = (text: string, size: Size = 1): Milestone => ({ text, done: true, size })
const no = (text: string, size: Size = 1): Milestone => ({ text, done: false, size })

export const visionThemes: VisionTheme[] = [
  {
    id: "open-source",
    name: "Free Open Source",
    why: "The whole platform is free, and the code is open to everyone.",
    features: [
      {
        name: "Open Source Code",
        note: "MIT, on Github.",
        milestones: [yes("The repo is public on Github"), yes("The code is under the MIT license")],
      },
      {
        name: "Free to Play",
        note: "Every adventure is free.",
        milestones: [yes("Every adventure costs nothing"), yes("Hosting and joining a multiplayer game costs nothing")],
      },
      {
        name: "Open Rules",
        note: "Built on SRD 5.2.1, under CC-BY-4.0.",
        milestones: [
          yes("The SRD 5.2.1 text and data are in the repo"),
          yes("The SRD attribution shows on the site and in the app"),
          yes("House rules are kept apart from the SRD"),
        ],
      },
    ],
  },
  {
    id: "setting",
    name: "Epic Setting",
    why: "A dense, hand-crafted world where exploring is rewarded.",
    features: [
      {
        name: "The Realm of Myr",
        note: "A mapped city and a mapped wood, 51 named NPCs, written setting lore, 35 place entries across all four adventures, and four factions.",
        milestones: [
          yes("Two areas with painted maps of their landmarks", 3),
          yes("Factions with their own look and stake in the story"),
          yes("At least 50 named NPCs with sheets (51 today)", 3),
          yes("Setting lore (history, factions, faith) written in the content", 3),
          yes("A lore book the player can open in the game", 3),
          yes("Every place in the adventures has its own entry", 3),
          no("At least 3 regions played, like Baldur’s Gate 3’s three acts", 8),
          no("A world at Baldur’s Gate 3’s scale: hundreds of named people and places", 8),
        ],
      },
      {
        name: "Written Adventures",
        note: "Four adventures, 75 encounters, over 60,000 words.",
        milestones: [
          yes("4 adventures written: 75 encounters, over 60,000 words", 8),
          yes("Every encounter has GM notes, or is an ending", 3),
          yes("No leftovers from the old adventure format"),
          no("150 encounters in all", 3),
          no("A second full-length adventure, 40 encounters or more", 8),
          no("About 1,000 encounters, near Baldur’s Gate 3’s scale", 8),
        ],
      },
      {
        name: "Places to Explore",
        note: "A map of where the party has been, one hub to wander, clickable scenes starting in The Road to Kordavos, and an optional off-path place in every adventure.",
        milestones: [
          yes("A map of the places the party has reached", 3),
          yes("A hub with 3 or more rooms to visit in any order"),
          yes("Exploration mode outside fights, with no turn strip or empty NPC turns", 3),
          yes("Clickable NPCs, props and exits on the stage, with hover labels", 3),
          no("Travel to any discovered place by picking it on the map", 3),
          yes("Optional places off the main path in every adventure", 3),
          no("At least 3 hubs across the campaign", 3),
          yes("Doors, chests, levers and books the engine tracks: open, loot, lock, read", 8),
          no("Clickable hotspots and named exits in every exploration scene", 8),
        ],
      },
      {
        name: "Inventory, Gear and Merchants",
        note: "Heroes carry coin and spare gear, pool loot in a shared Party Pack, equip/swap/attune items, cast Spell Scrolls, coat weapons with poisons, and buy/sell/haggle with authored merchants.",
        milestones: [
          yes("Encounters award SRD loot and magic items by rule", 3),
          yes("Potions drunk as a Bonus Action, with counts tracked"),
          yes("Equip, swap and attune weapons, armor and magic items in the UI", 3),
          yes("Gold and coin tracked on every hero, with a shared party pack", 3),
          yes("Merchants with stock to buy, sell and haggle with", 3),
          yes("Cast spells from scrolls and coat weapons with poisons", 3),
          no("A deep gear economy with builds around magic items, like Baldur’s Gate 3", 8),
        ],
      },
      {
        name: "Secrets and Hidden Things",
        note: "Hidden places stay secret until found. All 4 adventures carry engine-tracked secrets, Passive Perception scans on entry, traps the engine detects/disarms/springs, and engine-checked puzzles (riddles, sequences, item slots, and skill challenges).",
        milestones: [
          yes("Hidden places on the map stay secret until found"),
          yes("At least 1 written secret in every adventure"),
          yes("A secret that opens a new route"),
          yes("Loot found only by uncovering a secret"),
          yes("Passive Perception notices hidden objects and secrets", 3),
          yes("Traps the engine can detect, disarm and spring", 3),
          yes("Puzzles the engine checks, not just narrates", 3),
          no("Hidden areas, puzzles and lore in every place, like Baldur’s Gate 3", 8),
        ],
      },
      {
        name: "A Campaign Across Adventures",
        note: "The story so far, levels, gear and typed world-state facts carry into the next adventure.",
        milestones: [
          yes("Adventures chain one into the next"),
          yes("Levels carry over"),
          yes("Gear carries over"),
          yes("A summary of the story so far reaches the next game master", 3),
          yes("Later scenes change on an earlier adventure’s result", 3),
          yes("World state (who lived, what was delivered) carries over as facts", 3),
          yes("A quest journal the player can read", 3),
          no("A campaign from level 1 to 12, like Baldur’s Gate 3", 8),
        ],
      },
    ],
  },
  {
    id: "roleplaying",
    name: "Meaningful Roleplaying",
    why: "Creative and chaotic choices work, and the world answers them.",
    features: [
      {
        name: "Type Anything",
        note: "Players write what they do. The AI game master rules on it, and the engine rolls it.",
        milestones: [
          yes("Free-text actions on the web and in the desktop app"),
          yes("Actions become SRD checks, attacks and spells", 8),
          yes("The game master runs NPCs, scene changes and who knows what", 8),
          yes("Suites of probe cases for the game master’s rulings and scenes"),
          yes("A recorded pass rate for those probes"),
          yes("An action the author didn’t list can solve a scene", 3),
          no("A full playthrough of every adventure with no ruling fault, recorded", 8),
        ],
      },
      {
        name: "Many Ways Through a Scene",
        note: "42 of 75 encounters (56.0%) branch to 2 or more distinct destinations across all four adventures; every non-ending encounter’s GM notes cover talk, sneak, and fight approaches; all 17 fight encounters have written ways to avoid combat; and 12 authored class/species/background tag-gated options span all four adventures.",
        milestones: [
          yes("A test that drives one scene to 3 different outcomes"),
          yes("Every encounter’s GM notes say what talking, sneaking and fighting each do", 3),
          yes("Every fight has a written way to avoid it", 3),
          yes("Half of all encounters have 2 or more exits", 3),
          yes("Options only a hero’s class, species or background opens", 3),
          no("How a scene is solved changes the next one, in every adventure", 8),
          no("Every quest solvable several ways, like Baldur’s Gate 3", 8),
        ],
      },
      {
        name: "A Narrator Who Reads the Story",
        note: "Four voices in the desktop app, streamed to hosted guests, and Kokoro read-aloud in the web demo.",
        milestones: [
          yes("A narrator voice in the desktop app", 3),
          yes("A choice of 4 voices"),
          yes("Setting names said the same way every time"),
          yes("Stage and camera timed to the narration", 3),
          yes("Narration in the web demo", 3),
          no("Acted delivery: emotion, pace and whisper from a voice that takes direction", 8),
        ],
      },
      {
        name: "Crime, Stealing and Locks",
        note: "Engine-tracked locks (Thieves’ Tools + Sleight of Hand synergy), NPC pockets to pickpocket against Passive Perception, witness alerts, and guard confrontation with talk-down, bribes, fines, and a Kordavos watchhouse jailbreak.",
        milestones: [
          yes("Pick locks with Thieves’ Tools and Sleight of Hand", 3),
          yes("Pickpocket NPCs from their carried items", 3),
          yes("Witnesses notice theft or trespass and call guards", 3),
          yes("Talk, bribe, pay a fine or break out of jail when caught", 8),
        ],
      },
      {
        name: "Talk to Animals and the Dead",
        note: "Beasts and corpses hold authored Speak with Animals (25 encounters) and Speak with Dead (17 encounters) clues across all four Realm of Myr adventures.",
        milestones: [
          yes("Beasts in encounters have authored things to say under Speak with Animals", 3),
          yes("Fallen NPCs answer questions under Speak with Dead", 3),
          yes("Animals and corpses hold clues across every adventure, like Baldur’s Gate 3", 8),
        ],
      },
      {
        name: "Consequences That Carry On",
        note: "Typed, engine-enforced world state tracks dead NPCs, named flags, faction standing and 5E NPC attitudes across scenes and adventures.",
        milestones: [
          yes("Memory of what happened within an adventure", 3),
          yes("A dead NPC stays dead for the rest of the adventure", 3),
          yes("Named flags an encounter can test, not the model’s memory", 3),
          yes("Standing with a faction that opens or closes scenes", 3),
          yes("NPC attitudes that change with the party’s choices", 8),
          no("Choices that change scenes hours later, like Baldur’s Gate 3", 8),
        ],
      },
      {
        name: "Multiple Endings",
        note: "Nine written endings across four adventures: two distinct outcome endings each in The Midnight Summons, Covert Cargo, and The Road to Kordavos, and three in Welcome to Kordavos.",
        milestones: [
          yes("An adventure ends at its final scene, or when every hero dies"),
          yes("An adventure with 3 or more written endings", 3),
          yes("Every adventure has 2 endings that differ in outcome"),
          no("Each ending opens the next adventure differently", 3),
          no("An epilogue for each hero", 3),
          no("A campaign ending that turns on earlier choices", 8),
        ],
      },
    ],
  },
  {
    id: "multiplayer",
    name: "Engaging Multiplayer",
    why: "A whole campaign with your friends, like a real D&D night.",
    features: [
      {
        name: "Play With Friends",
        note: "Up to 5 heroes in one game. Browser guests see the same 3D stage, dice and host narrator, with Open Spotlight outside combat.",
        milestones: [
          yes("4 or more players in one game", 3),
          yes("Friends join from a browser, with nothing to install", 3),
          yes("Text chat at the table"),
          yes("Open Spotlight lets any player claim the next beat outside combat", 3),
          yes("Browser guests see the same 3D stage, voices and dice as the host", 8),
          yes("Each player’s private scenes show only on their own screen", 3),
          yes("Listen in and vote on another player’s conversation", 3),
          no("A hosted party goes on into the next adventure", 3),
          yes("Players act at the same time outside combat", 8),
        ],
      },
      {
        name: "Online Hosting",
        note: "Host from the desktop app, with invite links and seats to manage.",
        milestones: [
          yes("Host from the app with invite links", 8),
          yes("The host approves, removes and holds seats", 3),
          yes("A hosted game picks up again when the host’s app reopens"),
          no("The game goes on if the host leaves", 8),
          no("Hosting without the host’s own AI login", 8),
        ],
      },
      {
        name: "Heroes Start Apart",
        note: "Covert Cargo’s heroes start as strangers, and the split-party state model lets heroes split into separate active encounters across both hosts with isolated room state, per-hero journals and lore, independent turn lanes, and clean regrouping with merged knowledge.",
        milestones: [
          yes("Adventures where heroes start apart"),
          yes("Private scene text for one hero"),
          yes("Each hero knows only what they saw or heard, names included", 3),
          yes("Players split up to explore, then regroup", 3),
          yes("Heroes in different scenes at the same time", 8),
        ],
      },
      {
        name: "Drop-In, Drop-Out",
        note: "Hosts can reassign any seat between Host, Guest, and AI mid-game, departing players pass their hero to the AI without stalling the round, and newcomers can join a game in progress by claiming an AI-held seat or bringing a ready hero.",
        milestones: [
          yes("A disconnected player rejoins their own seat"),
          yes("Change who plays a seat mid-game", 3),
          yes("Join a game in progress", 3),
          yes("A departing player’s hero passes to the AI", 3),
        ],
      },
    ],
  },
  {
    id: "rules",
    name: "Faithful 5E Rules Implementation",
    why: "The tabletop rules, played by the engine, in tactical turn-based battles.",
    features: [
      {
        name: "SRD Coverage",
        note: "SRD 5.2.1’s spells, monsters, items and classes are typed. Every monster combat mechanic across all 330 stat blocks runs in the engine (146/146 special actions, 76/76 Bonus Actions, 101/101 hit riders, 82/82 Legendary options, 24/24 Reactions). 323 of 339 spells (95.3%) run fully in the engine with 0 partly-run spells (the remaining 16 are explicitly audited narrative/downtime-only spells), and all 258 of 258 magic items run in full.",
        milestones: [
          yes("SRD 5.2.1’s spells, monsters, items and classes typed as data", 8),
          yes("The engine resolves every check", 3),
          yes("Every condition has typed rules", 3),
          yes("Tool proficiencies on the hero sheet, with tool checks", 3),
          yes("90% of spells run fully in the engine (323 of 339 = 95.3% run in full, 0 partly, 16 audited narrative/downtime-only)", 8),
          yes("Every special monster action read by the engine (146/146 special actions, 76/76 Bonus Actions, 101/101 hit riders, 82/82 Legendary options, 24/24 Reactions)", 8),
          yes("Magic items run in the engine (258 of 258 run in full, 0 partly run, 0 told)", 8),
        ],
      },
      {
        name: "Learn by Playing",
        note: "The Midnight Summons opens on the trail at midnight, with a tour of the screen and tips the first time.",
        milestones: [
          yes("A tour of the screen the first time the game opens", 3),
          yes("Short tips the first time a player types, rolls, attacks, reacts or meets the sheet", 3),
          no("An opening scene that teaches the game as it is played, like the Nautiloid", 3),
          no("A test that plays a new player through it from start to end"),
          no("Every new player starts in it, whichever adventure they pick", 3),
        ],
      },
      {
        name: "Rolls You Can See",
        note: "A 3D die with sound in the desktop app. The web demo shows a flat die. A failed throw by a hero with Heroic Inspiration offers to spend it on a new d20, and teammates can add Help, Guidance, or Bardic Inspiration right on the roll.",
        milestones: [
          yes("A 3D die that lands on the rolled face", 3),
          yes("A sound for the roll and the result"),
          yes("Advantage throws two dice and dims the one not kept"),
          yes("Bonuses and the number needed shown before the roll"),
          yes("NPC rolls shown too"),
          yes("The player chooses when to spend Heroic Inspiration"),
          yes("Teammates add Guidance, Bardic Inspiration or Help right on the roll", 3),
          no("The same die and sound in the web demo", 3),
        ],
      },
      {
        name: "All 12 Classes",
        note: "Every class from level 1 to 20 with three subclasses each (1 SRD + 2 house subclasses kept apart from @d20/srd), and all 8 SRD Weapon Masteries run in the engine.",
        milestones: [
          yes("All 12 classes at hero creation", 3),
          yes("Rules and tests for every class up to level 20", 8),
          yes("Every class feature runs in the engine, all 8 weapon masteries included", 8),
          yes("3 subclasses for every class, beyond the SRD’s one", 8),
          yes("Played above level 5 in an adventure", 8),
        ],
      },
      {
        name: "Level Up",
        note: "Milestone levels, on one screen shared by both hosts.",
        milestones: [
          yes("The same level-up screen on the web and the desktop", 3),
          yes("Pick a subclass, feat, spells and options", 3),
          yes("Every level-up choice tested"),
        ],
      },
      {
        name: "Spellcasting",
        note: "Slots, concentration, rituals, Counterspell, costly/consumed material components, and tactical map aiming for spell areas and points.",
        milestones: [
          yes("Spell slots, casting at higher levels and cantrips", 3),
          yes("Concentration, with saves when hurt", 3),
          yes("Rituals"),
          yes("Counterspell as a reaction"),
          yes("Costly and consumed material components spent", 3),
          yes("Aim a spell’s area or point on the map", 8),
        ],
      },
      {
        name: "Short and Long Rests",
        note: "Both rests, on both hosts. A player chooses how many Hit Point Dice their hero spends as a Short Rest ends, and the engine chooses for AI companions. Rests are refused in combat, Long Rests are rate-limited, and Stable heroes wake after 1d4 hours.",
        milestones: [
          yes("A Short Rest spends Hit Point Dice and restores features", 3),
          yes("A Long Rest restores everything and lowers Exhaustion", 3),
          yes("The engine refuses a rest in the middle of a fight"),
          yes("The player picks which Hit Point Dice to spend"),
          yes("A limit on how often a Long Rest can be taken"),
          yes("A Stable hero wakes after 1d4 hours"),
        ],
      },
      {
        name: "Turn-Based Combat",
        note: "Initiative, attacks, death saves, and a Bonus Action each turn.",
        milestones: [
          yes("Initiative and a turn-order strip", 3),
          yes("Attacks, Critical Hits and damage done by the engine", 3),
          yes("Death saves"),
          yes("An action and a Bonus Action each turn"),
          yes("Two-Weapon Fighting and the off-hand attack", 3),
          yes("Move, attack, then move again in one turn", 3),
          yes("Surprise and the Ready action", 3),
          yes("Examine any creature’s armor, resistances and conditions, with hit odds", 3),
          no("Hand-crafted battles with set pieces in every fight, like Baldur’s Gate 3", 8),
        ],
      },
      {
        name: "Reactions",
        note: "Opportunity Attacks, Shield, Counterspell, Hellish Rebuke, Feather Fall, all 24 monster reactions and more, offered with a timer. Standing orders answer for a hero in solo and hosted games alike.",
        milestones: [
          yes("Opportunity Attacks", 3),
          yes("Class and spell reactions, such as Shield and Uncanny Dodge", 3),
          yes("A reaction offer with a countdown"),
          yes("Standing orders for reactions in a solo game"),
          yes("Standing orders in hosted games"),
          yes("Hellish Rebuke and Feather Fall as reactions"),
          yes("Every monster reaction from their stat blocks", 3),
        ],
      },
      {
        name: "Positioning and Movement",
        note: "Positions in feet, paths around walls, cover and difficult terrain.",
        milestones: [
          yes("Positions in feet, kept by the engine", 3),
          yes("Paths through doorways and around creatures", 3),
          yes("Difficult terrain and swimming cost extra movement"),
          yes("Cover worked out from the set’s walls", 3),
          yes("Pick where to move on the map, and see how far you can go", 8),
        ],
      },
      {
        name: "Shove, Grapple and Throw",
        note: "Shove (with water and edge-drop consequences), Grapple, thrown weapons, improvised objects, flasks/potions, hurled creatures, and Long/High Jump all run in the engine.",
        milestones: [
          yes("Shove pushes 5 feet or knocks prone"),
          yes("Grapple, with a DC to escape"),
          yes("Thrown weapons at range"),
          yes("Long Jump and High Jump", 3),
          yes("Throw objects, creatures or potions", 3),
          yes("A shove into water or off an edge has a consequence", 3),
        ],
      },
      {
        name: "Light, Dark and Stealth",
        note: "Every encounter declares how it is lit, mundane light sources and object-targeted Light/Darkness/Daylight run in the engine, Darkvision/Devil's Sight/Truesight/Blindsight/See Invisibility/Sunlight Sensitivity apply, and non-combat NPC facing sightlines and vision cones run on the floor plan.",
        milestones: [
          yes("Hide, Passive Perception and Search", 3),
          yes("Fog Cloud and Darkness block sight"),
          yes("Darkness hides a creature from foes without piercing senses, and dim light lowers Passive Perception"),
          yes("Each encounter says how it is lit", 3),
          yes("Darkvision changes what a creature sees", 3),
          yes("See where NPCs are looking, and sneak outside combat", 8),
        ],
      },
      {
        name: "Surfaces and Hazards",
        note: "Water in 8 sets, static set hazards (fire, ice, rubble) in 13 sets, spell areas like Grease, Web and Wall of Fire, Burning & Suffocation, destructible props, and deterministic elemental surface reactions (fire igniting oil/grease/web, cold freezing water, fire melting ice, lightning arcing across water, water/cold dousing fire into steam).",
        milestones: [
          yes("Water in the floor plans, with swimming", 3),
          yes("Spell areas on the ground that trigger as creatures enter", 3),
          yes("Hazards built into sets: fire, ice, rubble", 3),
          yes("Burning and suffocation rules", 3),
          yes("Destructible props: smash doors and chests, detonate barrels, drop braziers", 3),
          yes("Surfaces that react, like fire lighting grease", 8),
        ],
      },
      {
        name: "Elevation, Flying and Falling",
        note: "3D positions (z), 3D distance, multi-level floor plans with elevated galleries/balconies and stair/ladder connectors, Flyers held at height (falling if Prone/Incapacitated/Speed 0 without Hover), Slow Fall, Feather Fall and falling damage run in the engine.",
        milestones: [
          yes("Falling damage"),
          yes("Positions with height, and distance in 3D", 3),
          yes("Flyers held at a height", 3),
          yes("Floor plans with heights and levels", 8),
        ],
      },
      {
        name: "Multiclassing",
        note: "Heroes can hold multiple classes with SRD 5.2.1 ability score prerequisites, multiclass HP, Hit Dice pools, proficiencies, class-level features, non-stacking Extra Attack and Unarmored Defense, combined Spellcasting slots plus separate Pact Magic, and a class picker on the level-up screen.",
        milestones: [
          yes("Multiclass rules typed in the SRD data"),
          yes("Hit points, proficiencies and spell slots worked out for a multiclass hero", 3),
          yes("Take a new class at level up, with its requirements checked", 3),
          yes("A hero sheet with more than one class", 8),
        ],
      },
      {
        name: "Summons and Familiars",
        note: "Summon spells place SRD stat-block creatures into initiative, human players command their own familiar, steed, summon, or companion through a compact stage bar (stat-block actions with SRD familiar no-attack enforcement, Help, Move, Dash, Disengage, Dodge, pocket-dimension Dismiss/Recall, and Auto), and persistent familiars and companions travel with the party across scenes keeping HP, conditions, form, placement, and Long Rest expiry.",
        milestones: [
          yes("Summon spells place creatures with stat blocks into initiative", 3),
          yes("Command your own familiar, summon or animal companion’s turn", 3),
          yes("Familiars and companions travel with the party across scenes", 3),
        ],
      },
      {
        name: "Saves and Difficulty",
        note: "Games auto-save every turn, with named manual checkpoints, earlier-turn rewind with safety backups, Story / Balanced / Tactician / Honour difficulty modes, and Honour Mode’s single-save lock, boss Legendary Actions and Legendary Resistance, and permanent Dishonoured continuation on wipe.",
        milestones: [
          yes("Games auto-save every turn and resume where you left off"),
          yes("Save before a risky choice and reload an earlier turn", 3),
          yes("Difficulty modes: Story, Balanced and Tactician", 3),
          yes("Honour Mode: one save, tougher fights and boss Legendary Actions", 8),
        ],
      },
    ],
  },
  {
    id: "characters",
    name: "Imaginative Characters",
    why: "Heroes, companions and villains with their own stories and voices.",
    features: [
      {
        name: "Character Creator",
        note: "Built on the rules. All 11 species (9 SRD + Half-Elf and Half-Orc), 14 backgrounds (4 SRD + 10 house), Standard Array / 27-point Point Buy / 4d6-drop-lowest rolled scores, curated Kokoro voice picker with preview, in-play explanations on every choice, and mid-campaign hero rebuild outside combat.",
        milestones: [
          yes("A rules-legal sheet, built by the engine on the server", 3),
          yes("A hero’s chosen hook writes their arrival in the opening scene"),
          yes("Point buy or rolled ability scores"),
          yes("Every species the rules know is offered", 3),
          yes("More than the SRD’s 4 backgrounds", 3),
          yes("Backstories the story reacts to all game long, like Baldur’s Gate 3’s tags", 8),
          yes("Every choice explains what it does in play as you pick it", 3),
          yes("Pick your hero’s voice at creation", 3),
          yes("Acting to your background earns Inspiration", 3),
          yes("Rebuild a hero’s class and scores mid-campaign", 3),
        ],
      },
      {
        name: "Your Hero’s Look",
        note: "A stock figure for each species, or art painted by your own AI.",
        milestones: [
          yes("A stock figure for every offered species, in two builds"),
          yes("Custom painted art for a new hero", 3),
          no("New heroes play as rigged 3D figures", 8),
          no("An appearance editor for face, hair and body", 8),
        ],
      },
      {
        name: "Origin Heroes",
        note: "9 premade heroes, each with their own goals, who carry on from one adventure to the next.",
        milestones: [
          yes("Every premade hero has written goals"),
          yes("Origin heroes carry on into the next adventure", 3),
          no("Scenes written for each premade in every adventure they’re in", 8),
          no("A personal quest that carries across adventures", 8),
        ],
      },
      {
        name: "NPCs With Their Own Motives",
        note: "All 114 NPCs in encounters have written behavior that drives their turns, and a check keeps it so.",
        milestones: [
          yes("Written behavior drives an NPC’s own turns", 3),
          yes("NPCs remember what they were told, and whose names they know", 3),
          yes("Every NPC in an encounter has written behavior"),
          yes("NPC goals that carry on across scenes", 8),
        ],
      },
      {
        name: "Monsters",
        note: "330 SRD stat blocks. The adventures feature 12 distinct real monster kinds (Owlbear, Giant Wolf Spider, Stirge, Giant Toad, Giant Frog, Dire Wolf, Wolf, Green Dragon Wyrmling, Skeleton, Ghoul, Shadow, and Mimic).",
        milestones: [
          yes("SRD monster stat blocks run in the engine", 3),
          yes("More than 3 kinds of monster in the adventures", 3),
          no("30 or more kinds of monster, nearer Baldur’s Gate 3", 8),
        ],
      },
      {
        name: "A Voice for Every Character",
        note: "Curated Kokoro voice catalog with deterministic, collision-minimized per-character casting across turns and scenes, optional authored voice ids on character sheets and frontmatter, and hero voice selection at creation. Per-monster custom sound effects are not built yet.",
        milestones: [
          yes("Lines of the other gender read in a second voice"),
          yes("Beasts growl and cry out"),
          yes("Authors pick a voice for each character"),
          no("Monsters have sounds of their own", 3),
          yes("Every speaking character keeps a voice of their own", 8),
        ],
      },
      {
        name: "Companions Who Join the Party",
        note: "Authored NPCs can be recruited into the party and carried across scenes and adventures with persisted HP, swapped at camp alongside shared Party Pack gear storage, and spoken to one-on-one in private camp talks before a Long Rest settles.",
        milestones: [
          yes("An NPC fights on the party’s side"),
          yes("An AI-played party member who levels with the party", 3),
          yes("Talk with a companion one-on-one", 3),
          yes("Recruit an NPC into the party", 8),
          yes("A recruited NPC who stays across scenes and adventures", 8),
          yes("A party camp to rest, swap companions and store gear", 8),
          yes("Overnight camp scenes and companion talks on a Long Rest", 3),
          no("Companions with personal quests", 8),
        ],
      },
      {
        name: "Approval and Banter",
        note: "Engine-owned companion approval scores (-100 to 100 across Hostile / Wary / Neutral / Warm / Devoted bands) update through bounded per-turn patches (±10), show in the Quest Journal UI, shape companion dialogue tone, and trigger departure at or below -75.",
        milestones: [
          yes("The player can see each companion’s approval"),
          yes("Each companion keeps an approval score", 3),
          yes("Companions react to choices by their approval", 3),
          yes("A companion leaves at low approval", 3),
          no("Party members talk among themselves unprompted", 8),
        ],
      },
      {
        name: "Romance",
        note: "Not started.",
        milestones: [no("A romance carried across adventures", 3), no("Romance scenes that depend on approval", 3), no("Characters with romance arcs", 8)],
      },
    ],
  },
  {
    id: "graphics",
    name: "Cinematic Graphics",
    why: "Beautiful places and scenes shot like a film.",
    features: [
      {
        name: "3D Environments",
        note: "41 sets cover 33 places. 10 are in their finished look.",
        milestones: [
          yes("Every encounter of every adventure has a 3D scene", 8),
          no("A steady 60 frames a second on an M1 or better", 3),
          no("Light that changes with the story: torches, spells, time of day", 3),
          no("Every set in its finished look (10 of 41)", 8),
        ],
      },
      {
        name: "Animated Characters",
        note: "A pipeline from painted art to rigged figures. 23 of 150 characters play in 3D.",
        milestones: [
          yes("A pipeline from painted art to a rigged, animated figure", 8),
          yes("Hands that grip swords, bows and staffs", 3),
          yes("A four-legged figure in play", 3),
          no("Sneak, walk, run and sprint on every person in play", 3),
          no("A combat move set on every figure in play"),
          no("Feet that follow stairs and slopes", 3),
          no("Equipped armor, shields and weapons show on 3D characters", 8),
          no("Every character in every adventure plays as a 3D figure", 8),
        ],
      },
      {
        name: "Cinematic Camera",
        note: "A director picks shots by film grammar, and stages Critical Hits.",
        milestones: [
          yes("A director plans shots for every kind of moment, with checks", 3),
          yes("Critical Hits staged by the camera"),
          no("No shot framed from outside a wall, checked by machine"),
          no("Initiative and a level gained staged", 3),
          no("Every conversation directed as a scene, like Baldur’s Gate 3", 8),
        ],
      },
      {
        name: "Sound and Ambience",
        note: "Cues for every effect, and ambience on every set. No music.",
        milestones: [
          yes("A sound for every stage effect", 3),
          yes("An ambience bed on every set", 3),
          no("Mixed and approved by ear"),
          no("Sound placed left and right, or in 3D", 3),
          no("A musical score for exploring, fights and themes", 8),
        ],
      },
      {
        name: "Spell Effects",
        note: "9 kinds of effect in 7 elements, chosen by the story.",
        milestones: [
          yes("A library of effects the story triggers", 3),
          yes("A casting animation"),
          no("Conditions shown on figures: burning, frozen, blessed, poisoned", 3),
          no("Spell areas drawn on the stage at true size, for as long as they last", 8),
          no("A look of its own for each spell", 8),
        ],
      },
      {
        name: "Expressive Faces",
        note: "Sharp painted faces on the 3D figures. They don’t move yet.",
        milestones: [
          yes("Detailed faces on the 3D figures", 3),
          no("Blinks and idle life in the face", 3),
          no("Heads and eyes that turn to the speaker", 3),
          no("A face rig that moves", 8),
          no("Lip sync to the voices", 8),
        ],
      },
      {
        name: "Cutscenes",
        note: "A scripted sequence player exists. No cutscenes are written yet.",
        milestones: [
          yes("A scripted sequence player for the stage", 3),
          no("Written cutscenes for key moments in the adventures", 3),
          no("Cinematics at every key moment of the campaign, like Baldur’s Gate 3", 8),
        ],
      },
    ],
  },
  {
    id: "create",
    name: "Create Your Own",
    why: "Write your own adventures and play them with your friends.",
    features: [
      {
        name: "Write Your Own Adventures",
        note: "Adventures are markdown with a compiler and an editor, but a new one still needs code edits.",
        milestones: [
          yes("Adventures are plain text, with a compiler and validator", 8),
          yes("An authoring editor with an AI assistant, for the owner", 3),
          yes("The released app plays a creator’s adventure"),
          no("A new adventure needs no code edits", 3),
          no("A published guide to writing an adventure", 3),
          no("Playtest any encounter straight from the editor", 3),
          no("The editor open to every creator, stage included", 8),
          no("Homebrew monsters, items and spells in an adventure", 8),
        ],
      },
      {
        name: "Share Adventure Packages",
        note: "Every adventure builds into a package. There is no way to share one yet.",
        milestones: [
          yes("A package for every adventure, checked for missing files", 3),
          yes("The app loads a package from disk", 3),
          yes("Scene files downloaded and checked against their hashes", 3),
          no("Import a package as one file"),
          no("Creators’ own figures inside their packages", 3),
          no("Updates to an installed package", 3),
          no("Publish, browse and download packages on the site", 8),
        ],
      },
      {
        name: "Make Your Own Art",
        note: "Players paint their hero with their own AI. The 3D pipeline is the owner’s only.",
        milestones: [
          yes("Paint a hero’s art in the app with your own AI", 3),
          no("Paint encounter art and NPC portraits with your own AI", 3),
          no("Make a 3D figure on your own machine with one command", 3),
          no("Build a set without writing JSON", 8),
        ],
      },
      {
        name: "Bring Your Own AI",
        note: "The desktop app runs Claude, Codex, Grok, Antigravity, OpenCode, any OpenAI-compatible API endpoint, or local Ollama and LM Studio models as the game master, with model selection and solo play needing no account.",
        milestones: [
          yes("Several AI CLIs supported", 3),
          yes("Pick the game master’s AI when starting a game"),
          yes("Pick a model on every provider"),
          yes("A full playthrough checked on every provider", 3),
          yes("Any API key or OpenAI-compatible endpoint, not only CLIs", 3),
          yes("A local model, with no account needed", 8),
        ],
      },
    ],
  },
]

export type FeatureStatus = "Done" | "Playable" | "Underway" | "Started" | "Not Started"

export function featureStatus(pct: number): FeatureStatus {
  if (pct >= 100) return "Done"
  if (pct >= 60) return "Playable"
  if (pct >= 25) return "Underway"
  if (pct > 0) return "Started"
  return "Not Started"
}

const work = (ms: Milestone[]) => ms.reduce((sum, x) => sum + x.size, 0)
/** The share of the work done: each milestone counts by its size. */
const share = (ms: Milestone[]) => Math.round((100 * work(ms.filter((x) => x.done))) / work(ms))
const allMilestones = (t: VisionTheme) => t.features.flatMap((f) => f.milestones)

/** A feature's progress: the share of its milestones' work done. */
export const featureProgress = (f: VisionFeature) => share(f.milestones)
/** A theme's progress: the share of all its milestones' work done, so bigger features weigh more. */
export const themeProgress = (t: VisionTheme) => share(allMilestones(t))
export const visionProgress = () => share(visionThemes.flatMap(allMilestones))
