---
moduleOrder: 1
sceneTitle: "The Marquis Road"
sectionTitle: ""
objective: "Walk the Marquis Road to Kordavos and get to know your fellow travellers."
id: "well-met"
type: "encounter"
title: "Well Met"
settingId: "realm-of-myr"
adventureId: "the-road-to-kordavos"
location: "marquis-road"
landmark: "kordavos/marquis-road"
lighting: "sunlight"
roundBudget: 3
hotspots:
  - id: "shrine"
    kind: "prop"
    label: "Wayside Shrine"
    prompt: "Inspect the wayside shrine and its spring"
    note: "A mossy Valkaran wayside shrine with a clear spring where travellers rest and leave small offerings."
  - id: "wagon"
    kind: "prop"
    label: "Wolf-Crested Wagon"
    prompt: "Examine the black wolf crest on Dmitri's wagon"
    note: "Dmitri Volkov's covered caravan wagon, painted with a black wolf's head and stacked with spice chests and bolts of cloth."
    radius: 2.2
    height: 2.4
  - id: "milestone"
    kind: "prop"
    label: "Milestone"
    prompt: "Read the road milestone"
    note: "A weathered stone beside the Marquis Road marking the last day's walk to Kordavos."
  - id: "roadAhead"
    kind: "exit"
    label: "Road to Kordavos"
    prompt: "Continue down the Marquis Road toward Kordavos"
    to: "the-fortune-teller"
    radius: 2.4
npcs:
  - id: "npcs-1749870310278"
    side: "none"
    behavior: "Dmitri, ever the entrepreneur, is quick to engage with fellow travelers, perhaps noting your equipment or inquiring about your destination with a charming smile and a firm handshake.\n\n\"Well met, travelers!\" he might call out, his voice smooth and clear above the sounds of the road. \"A fine journey to Kordavos, wouldn't you agree? Especially with the Harvest Festival just upon us. A grand time for all, and for merchants like myself, a bustling market!\".\nHe might then steer the conversation towards business or the general state of affairs in the March of Davos. \"Rumors are certainly abundant as of late,\" Dmitri might muse, adjusting a glove. \"Especially about the shifting tides in Kordavos. Some of the older families, steeped in tradition, find themselves at odds with those embracing the new ways, aligning with the Asterian Empire. It makes for... interesting market fluctuations, shall we say\".\n\nIf the players express interest in opportunities or recent events, Dmitri could lean in conspiratorially, his eyes glinting with a shrewd intelligence. \"Indeed, there are whispers of unusual opportunities for those with the right connections and a daring spirit. Certain 'rare goods' and 'artifacts' have been making their way through less conventional channels lately. A few high-value shipments have been 'disrupted,' causing quite a stir amongst the city's elite. It seems some shadowy figures are growing bolder, seeking to profit from the underlying tensions\""
    initialInitiative: 0
  - id: "npcs-1749870658664"
    side: "none"
    behavior: "Excited about performing at the Harvest Festival. Happy to talk."
    initialInitiative: 0
  - id: "npcs-1749870721240"
    side: "none"
    behavior: "Road weary but happy to share her faith with anyone."
    initialInitiative: 0
loot:
  - id: "potions-of-healing"
    variant: "Potion of Healing"
    on: "leave"
    to: "the-fortune-teller"
secrets:
  - id: "shrine-offering-hollow"
    label: "Hidden Traveller's Cache Beneath the Wayside Shrine"
    hotspotId: "shrine"
    detectDc: 14
    detectSkills: ["perception", "investigation"]
    revealsLoot:
      - id: "shrine-silver-stash"
        copper: 500
    summary: "A loose mossy flagstone behind the wayside shrine hides an old Valkaran traveler's hollow containing 5 gp in silver marks and a scratched warning: 'Watch the river forks before dawn — Blackthorn pays in lead.'"
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/the-road-to-kordavos/encounters/well-met/9e37fb3b-cf49-45f8-bc22-7d423e1b460e.png?t=1749868719243"
tagOptions:
  - id: "soldier-caravan-eye"
    label: "Spot Scout Discipline on the Road"
    requires:
      background: ["soldier", "guard"]
    prompt: "Point out the disciplined spacing of the ridge tracks and ask Dmitri about border patrols"
    note: "A Soldier or Guard spots military boot spacing along the ridge above the road; Dmitri lowers his voice and warns that unmarked riders have been watching the Marquis Road ahead of the Festival."
variants:
  - when:
      flag:
        id: "cargo.path"
        equals: "kordavos-road"
    intro: "Having marched straight out of the woods onto the Marquis Road at sunrise, the pier survivors walk openly beside the shrine, watching every passing merchant banner for Blackthorn colors."
    gmNotes: "The heroes who came from Covert Cargo marched straight out onto the Marquis Road at sunrise with a clear plan to enter through the South Gate and investigate the docks. They arrive in good order and stride openly alongside Dmitri's caravan."
  - when:
      flag:
        id: "cargo.path"
        equals: "woods-hiding"
    intro: "Pine needles and river mist still cling to their cloaks after hours slipping through the Valkarr undergrowth to shake Blackthorn eyes, stepping onto the Marquis Road only once the wayside shrine came into sight."
    gmNotes: "The heroes who came from Covert Cargo melted into the Valkarr woods to stay out of sight after the pier fell apart, rejoining the Marquis Road late and wary. Travelers at the shrine may notice the briars and pine needles on their cloaks."
  - when:
      flag:
        id: "oathStone.reachedKordavos"
        equals: false
    gmNotes: "The heroes took the boat. The shipment stayed at the pier. The carters heard shouting and bowshots."
  - when:
      flag: "cargo.lyraWet"
    gmNotes: "Lyra went into the river. Her spellbook survived, damp at the edges. The carters saw the splash."
  - when:
      flag: { id: "cargo.outcome", equals: "escaped" }
    gmNotes: "Lyra got away on foot. The carters saw the tug leave and someone running up the bank."
  - when:
      flag: "cargo.tally"
    gmNotes: "The party found a Blackthorn tally for Warehouse 14 on Kordavos Quay. Only those told about the tally know what it says."
---

## Intro

{actor: Sister Mira} Morning on the Marquis Road, the last day's walk to Kordavos. At a wayside shrine, a priestess in worn leather over plain robes rests on the step, the silver symbol of Valkara at her throat.

{actor: Elaraen Whisperwind} Across the road, a half-elf sits on a milestone, practicing a festival song on his lute.

{hero: thalbern} A lean, weathered man in a cloak of forest hues drinks at the shrine's spring, a longbow on his back and river mud on his boots.

{hero: 1749159962941} A young scholar in gold-trimmed blue robes sits on the shrine wall, smoothing the damp, river-misted pages of a travel-worn book.

{hero: 1749307435667, gesture: talk} A halfling in a patchwork waistcoat asks everyone at the spring for news from the city.

{actor: Dmitri Volkov} A caravan rolls up, two covered wagons marked with a black wolf's head, guards alongside. At its head rides a white-haired man with a keen, smiling face. He reins in at the shrine.

{speaker: Dmitri Volkov, gesture: greet} Well met, travellers! Bound for Kordavos and the Festival, every one of you, or I'm no judge of faces. Walk a while with us, and the miles go quicker.

## GM Notes

This scene is where the heroes meet. Give them room to talk to each other, and to Dmitri, Elaraen and Sister Mira. No one here is in charge of them, and nothing here threatens them. The caravan walks on toward the city at an easy pace, and anyone may walk with it.

**Between the heroes.** Each hero shows something the others can notice and ask about: Thalbern's river mud, Lyra's damp travel-worn book, Poppen's questions. Any other hero shows the detail their own paragraph in the intro gives. A hero with no paragraph in the intro is shown the first time the story turns to them, with one detail of how they look. When one hero asks another about themselves, leave the answer to that hero. Never answer for them. Heroes who came on together from the adventure before this one already walk together.

**What the travellers know.** Each knows only what any traveller hears, and is glad to share it with anyone who asks or listens.

- Dmitri trades in spices and fine cloth, and knows the city's money. His wagons carry the painted black wolf's head of the Volkov trading house; heavy canvas lashed down with tarred rope hides bolted spice crates and a single iron-bound strongbox (nothing stolen or hidden inside). Across the road, the weathered stone milestone reads *"KORDAVOS — XII MILES"* in faded Asterian script with nothing buried around its base. Kordavos is the capital of the March of Davos, ruled for the Asterian Empire by its governor, though the March was Valkaran long before the Empire came. Three clans hold the city. The Blackthorns took up Asterian customs and grew rich on them. The Raskovs are smugglers and opportunists, and do well whoever rules. The Valtors keep the old Valkaran ways and stand close to the Church. The old families and those who side with the Empire are at odds, and that moves prices.
- Elaraen is going to play at the Festival and wants an audience to try his songs on. He knows the old songs of Valkara and its First Clans, and he knows the city's inns, the Dragonbone Inn best of all, for its odd patrons and its stories. Last year's Festival ended in a brawl between the clans, and he has heard the city watch means to be strict this year.
- Sister Mira has ministered to the frontier settlements for years and is going back to the Church of Valkara's temple in the city to report and resupply. The Festival gives thanks to Valkara for the harvest, and the faithful bring offerings for its rites. She will pray with a hero, tend a hurt or bless a journey, and speaks plainly of hard winters on the frontier.

None of them knows anything of a secret order, of a key, or of a missing young man of the city, and none of them speaks of such things.

**Road gossip,** which any of the three can pass on if the talk turns to news. Before dawn this morning, carters on the river trail saw a riverboat tied up at an old smugglers' pier on a quiet fork of the Mordava, three miles from the city. Elves were seen there. If the party came from the pier, tell only the events established by their story. Unless Lyra went into the river, no one reports a splash. For a standalone start the carters only heard a commotion. Dmitri has also heard that relics of Old Valkara are changing hands in the city, and that the Blackthorn family is buying. None of them knows more than that. If the story so far tells of that night at the pier, the gossip follows what happened there, garbled as rumor is. A hero who was there may speak up or keep quiet. Leave it to them.

Before the caravan moves on, Dmitri offers a Potion of Healing to the company as a traveller's thanks for good company (let the engine's leave loot beat record which hero takes it — do not narrate handing it to a different named hero beforehand).

**Secret.** A hero who searches behind the mossy stones of the wayside shrine (Perception or Investigation DC 14) discovers a hidden traveler's hollow containing 5 gp in old silver marks and a scratched charcoal note: *"Watch the river forks before dawn — Blackthorn pays in lead."*

**Speak with Animals.** If a hero casts *Speak with Animals* and talks to Dmitri's harness horses or the finches hopping along the shrine wall, the horses snort that a tarpaulin-draped dray smelling of river mud and iron chains rumbled past them toward Kordavos's western docks before sunup, while the finches chirp excitedly that *"a worried traveler in a grey cloak"* hid bright coins and a scratched slate beneath the loose mossy flagstone behind the spring.

**Speak with Dead.** Beside the wayside spring stands a weathered stone cairn marking an old frontier courier's grave. If a hero casts *Speak with Dead* over the mossy bones beneath the shrine marker, the faint voice gives up to five terse warnings: *"House Blackthorn buys old stones and leaves no witnesses"*, *"Watch the river forks before sunrise"*, *"Ask at the Dragonbone Inn for honest ears"*, and *"Hold your coin tight in the Lower Districts."*

## Transitions

- To [[encounter:the-fortune-teller]] when the party walks on together toward Kordavos, or when the third round ends. The caravan rolls on ahead, and the heroes go on up the road.
