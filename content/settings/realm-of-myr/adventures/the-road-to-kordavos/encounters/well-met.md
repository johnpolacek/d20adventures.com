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
    note: "A weathered stone beside the Marquis Road marking three miles to Kordavos."
  - id: "teamster"
    kind: "place"
    label: "Teamster"
    prompt: "Ask the teamster how to get into the city"
    note: "The driver points up the Marquis Road to the South Gate and warns that the festival queue gets longer by the hour."
  - id: "roadAhead"
    kind: "exit"
    label: "Road to Kordavos"
    prompt: "Continue down the Marquis Road toward Kordavos"
    to: "the-fortune-teller"
    radius: 2.4
npcs:
  - id: "npcs-1749870310278"
    side: "none"
    behavior: "Dmitri points out the wolf on his wagon. The watch counts every sack of his pepper but waves Blackthorn carts straight through. Ask a traveller what they would put on such a cart. Leave room for the answer."
    initialInitiative: 0
  - id: "npcs-1749870658664"
    side: "none"
    behavior: "Try the opening bars of the harvest dance. Ask who knows the next line. If asked why the watch is so strict, tell how last year's clan brawl broke up the dance."
    initialInitiative: 0
  - id: "npcs-1749870721240"
    side: "none"
    behavior: "Explain that festival law makes travellers answer for each other. Ask whom they would stand surety for. Leave the decision to them."
    limits:
      - "Keep the hollow secret until a hero discovers it. On that discovery, have Mira touch the lifted stone and say, 'Leave a coin if you can. Take one if you need it.' Say it once."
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
    gmNotes: "The heroes who came from Covert Cargo marched straight out onto the Marquis Road at sunrise to investigate the docks. They arrive in good order and stride openly alongside Dmitri's caravan."
  - when:
      flag:
        id: "cargo.path"
        equals: "woods-hiding"
    intro: "Pine needles and river mist still cling to their cloaks after hours slipping through the Valkarr undergrowth to shake Blackthorn eyes, stepping onto the Marquis Road only once the wayside shrine came into sight."
    gmNotes: "The heroes who came from Covert Cargo melted into the Valkarr woods to stay out of sight after the pier fell apart, rejoining the Marquis Road late and wary. Travelers at the shrine may notice the briars and pine needles on their cloaks."
  - when:
      flag:
        id: "oathStone.custody"
        equals: "taken-upriver"
    gmNotes: "The heroes took the riverboat upriver with the Oath Stone aboard. Carters heard shouting and saw the empty pier at dawn with the Blackthorn tug missing."
  - when:
      flag:
        id: "oathStone.custody"
        equals: "hidden-sunk"
    gmNotes: "The heroes hid or sank the Oath Stone in the Mordava before leaving. Carters heard commotion at the pier and saw nothing come downriver."
  - when:
      flag:
        id: "oathStone.custody"
        equals: "returned-wollandora"
    gmNotes: "The heroes turned the Oath Stone upriver toward Wollandora's keeping. Carters heard shouting at the pier and saw no Blackthorn barge pass downriver."
  - when:
      flag:
        id: "oathStone.custody"
        equals: "left-at-pier"
    gmNotes: "The heroes took the boat and left the shipment moored at the hidden pier. The carters heard shouting and bowshots."
  - when:
      all:
        - flag: { id: "oathStone.reachedKordavos", equals: false }
        - notFlag: "oathStone.custody"
    gmNotes: "The heroes took the boat. The shipment stayed at the pier. The carters heard shouting and bowshots."
  - when:
      flag: "cargo.lyraWet"
    intro: "{hero: 1749159962941, object: book} A drop of river water runs from the spine of the scholar's book."
    gmNotes: "Lyra went into the river. Her spellbook survived, damp at the edges. The carters saw the splash."
  - when:
      flag: { id: "cargo.outcome", equals: "escaped" }
    gmNotes: "Lyra got away on foot. The carters saw the tug leave and someone running up the bank."
  - when:
      flag: "cargo.tally"
    gmNotes: "The party found a Blackthorn tally for Warehouse 14 on Kordavos Quay. Only those told about the tally know what it says."
---

## Intro

{actor: Sister Mira} Morning on the Marquis Road, three miles from Kordavos. At a wayside shrine, a priestess in worn leather over plain robes rests on the step, the silver symbol of Valkara at her throat.

{actor: Elaraen Whisperwind, object: lute} Across the road, a half-elf stands by the milestone. He plays the first few bars of a harvest dance on his lute and waits for someone to finish the tune.

{hero: thalbern} A lean, weathered man in a cloak of forest hues drinks at the shrine's spring, a longbow on his back and river mud on his boots.

{hero: 1749159962941, object: book, gesture: examine} A young scholar in gold-trimmed blue robes smooths a creased page in a travel-worn book.

{hero: 1749307435667, gesture: talk} A halfling in a patchwork waistcoat asks everyone at the spring for news from the city.

{actor: Dmitri Volkov} A caravan rolls up, two covered wagons marked with a black wolf's head, guards alongside. At its head rides a white-haired man with a keen, smiling face. He reins in at the shrine.

{speaker: Dmitri Volkov, gesture: greet} Well met, travellers! Bound for Kordavos and the Festival, every one of you, or I'm no judge of faces. Walk a while with us, and the miles go quicker.

## GM Notes

This scene is where the heroes meet. Give them room to talk to each other, and to Dmitri, Elaraen and Sister Mira. No one here is in charge of them, and nothing here threatens them. The caravan walks on toward the city at an easy pace, and anyone may walk with it. Let one traveller answer at a time. The teamster answers only if approached, in narration.

**Between the heroes.** Each hero shows something the others can notice and ask about: Thalbern's river mud, Lyra's travel-worn book, Poppen's questions. Any other hero shows the detail their own paragraph in the intro gives. A hero with no paragraph in the intro is shown the first time the story turns to them, with one detail of how they look. When one hero asks another about themselves, leave the answer to that hero. Never answer for them. Heroes who came on together from the adventure before this one already walk together.

**What the travellers know.** Each knows only what any traveller hears, and is glad to share it with anyone who asks or listens.

- Dmitri trades in spices and fine cloth, and knows the city's money. His wagons carry the painted black wolf's head of the Volkov trading house; heavy canvas lashed down with tarred rope hides bolted spice crates and a single iron-bound strongbox (nothing stolen or hidden inside). Across the road, the weathered stone milestone reads *"KORDAVOS III MILES"* in faded Asterian script with nothing buried around its base. Kordavos is the capital of the March of Davos, ruled for the Asterian Empire by its governor, though the March was Valkaran long before the Empire came. Three clans hold the city. The Blackthorns took up Asterian customs and grew rich on them. The Raskovs are smugglers and opportunists, and do well whoever rules. The Valtors keep the old Valkaran ways and stand close to the Church. The old families and those who side with the Empire are at odds, and that moves prices.
- Elaraen is going to play at the Festival and wants an audience to try his songs on. He knows the old songs of Valkara and its First Clans, and he knows the city's inns, the Dragonbone Inn best of all, for its odd patrons and its stories. Last year's Festival ended in a brawl between the clans, and he has heard the city watch means to be strict this year.
- Sister Mira has ministered to the frontier settlements for years and is going back to the Church of Valkara's temple in the city to report and resupply. The Festival gives thanks to Valkara for the harvest, and the faithful bring offerings for its rites. She will pray with a hero, tend a hurt or bless a journey, and speaks plainly of hard winters on the frontier.

None of them knows anything of a secret order, of a key, or of a missing young man of the city, and none of them speaks of such things.

**Road gossip,** which any of the three can pass on if the talk turns to news. Before dawn this morning, carters on the river trail saw a riverboat tied up at an old smugglers' pier on a quiet fork of the Mordava, three miles from the city. Elves were seen there. If the party came from the pier, tell only the events established by their story. Unless Lyra went into the river, no one reports a splash. For a standalone start the carters only heard a commotion. Dmitri has also heard that relics of Old Valkara are changing hands in the city, and that the Blackthorn family is buying. None of them knows more than that. If the story so far tells of that night at the pier, the gossip follows what happened there, garbled as rumor is. A hero who was there may speak up or keep quiet. Leave it to them.

Before the caravan moves on, Dmitri offers a Potion of Healing to the company as a traveller's thanks for good company (let the engine's leave loot beat record which hero takes it — do not narrate handing it to a different named hero beforehand).

**Secret.** A hero who searches behind the mossy stones of the wayside shrine (Perception or Investigation DC 14) discovers a hidden traveler's hollow containing 5 gp in old silver marks and a scratched charcoal note: *"Watch the river forks before dawn — Blackthorn pays in lead."*

**Speak with Animals.** If a hero casts *Speak with Animals* and talks to Dmitri's harness horses or the finches hopping along the shrine wall, the horses snort that a tarpaulin-draped dray smelling of river mud and iron chains rumbled past them toward Kordavos's western docks before sunup, while the finches chirp excitedly that *"a worried traveler in a grey cloak"* hid bright coins and a scratched slate beneath the loose mossy flagstone behind the spring.

**Speak with Dead.** Beside the wayside spring stands a weathered stone cairn marking an old frontier courier's grave. If a hero casts *Speak with Dead* over the mossy bones beneath the shrine marker, the faint voice gives up to five terse warnings: *"House Blackthorn buys old stones and leaves no witnesses"*, *"Watch the river forks before sunrise"*, *"Ask at the Dragonbone Inn for honest ears"*, and *"Hold your coin tight in the Lower Districts."*

## Transitions

- To [[encounter:the-fortune-teller]] when the party chooses to walk on together down the Marquis Road toward Kordavos. The caravan rolls on ahead, and the heroes go on up the road.
