---
moduleOrder: 1
sceneTitle: "Arrival at Kordavos"
sectionTitle: "Arrival At Kordavos"
objective: "Find companions in the gate line, since no one may enter Kordavos alone."
id: "the-gates-of-kordavos"
type: "encounter"
title: "The Gates of Kordavos"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "south-gate"
landmark: "kordavos/south-gate"
roundBudget: 1
mode: "exploration"
lighting: "sunlight"
hotspots:
  - id: "banner"
    kind: "prop"
    label: "Festival Banners"
    prompt: "Study the Asterian and Valkaran banners hanging above the South Gate"
    note: "Imperial Asterian standards flying beside traditional Valkaran harvest pennants — a visible reminder of the city's uneasy balance."
    at: [-3.3, 10.2]
    radius: 1.6
    height: 3.0
  - id: "cart"
    kind: "place"
    label: "Blackthorn Wagons"
    prompt: "Watch the Blackthorn-crested wagons rolling past the waiting line without inspection"
    note: "Heavy supply carts bearing House Blackthorn colors, waved straight through the gate while ordinary travelers wait."
    at: [5.0, 13.3]
    radius: 2.0
    height: 2.0
  - id: "brazier"
    kind: "prop"
    label: "Gate Brazier"
    prompt: "Inspect the iron brazier by the checkpoint"
    at: [3.9, 11.6]
    radius: 0.65
    height: 1.3
  - id: "oskar"
    kind: "place"
    label: "Spice Trader"
    prompt: "Turn back and ask the grey-bearded spice trader about the Blackthorn wagons"
    note: "Oskar Venn is the grey-bearded spice trader immediately behind the party in line. He has waited since dawn."
  - id: "gateBook"
    kind: "prop"
    label: "The Gate Book"
    prompt: "Look up the line at the open gate book on the sergeant's table from where I stand"
    note: "Sergeant Garlan's inspection table is still several travelers ahead; guards keep anyone from cutting out of line."
    radius: 0.46
    height: 1.4
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1725044729016"
variants:
  - when:
      flag:
        id: "road.approach"
        equals: "south-gate"
    intro: "Still dusty from the last mile of the Marquis Road alongside Dmitri Volkov's caravan, the travelers take their place in the South Gate queue openly, ready to answer Sergeant Garlan's ledger."
    gmNotes: "The party walked the Marquis Road openly up to the South Gate alongside Dmitri Volkov's festival caravan. They arrive in plain sight with road dust on their boots and a straightforward merchant-road story if the guards ask."
  - when:
      flag:
        id: "road.approach"
        equals: "river-bank"
    intro: "Harbor salt and river reed still cling to their boots from the smuggler's barge at the eastern waterfront; circling back into the festival crowd by the South Gate, they keep their voices low and stay off the watch's notice."
    gmNotes: "The party slipped off the Marquis Road and crossed by quiet river barge to avoid the highway watch. They carry river salt on their boots and prefer to blend into the festival crowd rather than draw Sergeant Garlan's attention."
---

## Intro

{place: gateArch} Festival music carries past the banners of Kordavos, where a long line of travelers crawls toward the gate table.

{place: sergeant} The sergeant bellows down the line: "Festival law! No one passes this gate alone. Enter as a company, and answer for one another inside."

{place: lineBack} Families and caravans close ranks, leaving the lone travelers standing together a few places back.

{hero: branka-stoneveil} A broad dwarf with copper braids stares up at the old gate-ward sigil over the arch—the same mark stamped on her battered breastplate.

{hero: milos-radan} A grey-bearded priest in undyed robes, a bronze compass-star at his chest, shares water with a weary pilgrim family.

{hero: thalbern} A lean, weathered man in a cloak of forest hues stands apart, longbow on his back, river mud on his boots.

{hero: 1749159962941} A young scholar in gold-trimmed blue robes carefully peels apart the river-soaked pages of a book.

{hero: 1749307435667} A halfling in a patchwork waistcoat works the line, trading a joke for every rumor.

{place: cart} Blackthorn wagons roll past untouched while a guard turns back a family short of the fee.

{place: lineBack} Just behind the lone travelers, a grey-bearded spice trader grumbles that he has waited since dawn.

## GM Notes

This scene is where the heroes meet, before anyone at the gate asks them anything. It lasts one round: each active hero takes a turn in the line to size up the others, strike up talk, ask about something they see, or offer to stand together, and then the line moves up to the sergeant's table (quiet companions who are not addressed do not hold the line up). Give the heroes room to talk to each other. No one in this scene is in charge of them.

**Festival law.** Last year's Festival ended in a brawl between the clans, so the governor revived an old Valkaran custom of surety. During the Festival no traveler enters alone. Travelers enter as a company, their names written together in the gate book, and each answers to the watch for what the others do in the city. Families and merchant trains already count as companies. The heroes each came alone, so they must choose each other or wait outside until the Festival ends. The Stoneveils kept this custom when they were the gate-wards, and Branka knows it as her great-grandfather's law.

**The table is out of reach.** The sergeant at the table is Garlan Ironfist. He is too far up the line to hear the heroes or be heard, and calls no one up in this scene. Guards keep the line in order. Anyone who leaves their place to walk up to the table, or tries to slip past the arch, is marched back to the end of the line. A hero who tries it is turned back the same way, in a sentence, and loses nothing else. Other heroes do not follow them up. They keep their places, so the one turned back rejoins them. A hero's business with the gate waits for the table.

**Between the heroes.** Each hero shows something the others can notice and ask about: Branka's sigil, Milos's compass-star, Thalbern's river mud, Lyra's soaked books, Poppen's questions. Any other hero shows the detail their own paragraph in the intro gives. When one hero asks another about it, leave the answer to that hero. Never answer for them. A hero with no paragraph in the intro is shown the first time the story turns to them, with one detail of how they look.

**Oskar Venn, icebreaker in the line (only if needed).** The wagoner ahead of the heroes is a different traveler. Standing in line behind the heroes is Oskar Venn, a stout, grey-bearded spice trader of the Saffron Road (plum quilted doublet, brown travelling coat). He has waited since dawn and holds a Saffron Road merchant-guild writ that covers only himself and his carts, so he cannot stand surety for the heroes. At the start of the scene he stays back in his place in line and lets the heroes strike up talk on their own. **Only if the party is not forming** — heroes are keeping to themselves, talking past one another, or staying aloof instead of banding together — have Oskar Venn lean in from his place behind them (naming "Oskar Venn" in narration) and warmly interject by assuming they are already an adventuring company together (e.g., mistaking them for a travelling company headed for the Festival, asking who is keeping their ledger or what their company is called) to break the ice and get them talking to each other. If a hero addresses him directly, he answers briefly from his place in narration as Oskar Venn, notes his guild writ covers only his own carts, and steers them back toward the other lone travelers. Keep him brief and secondary: he never joins their company, never chooses their company name, and never takes charge. Asked directly about the Blackthorn wagons, answer in narration: he grumbles that Blackthorn wheels have rolled past uninspected since dawn on orders from above, and has no idea what is under their lashed tarps.

**Things in the line to talk about.**
- The family turned back three marks short. A hero may pay for them, and the family thanks them as it passes.
- The Blackthorn wagons waved through without inspection, while everyone else waits.
- Oskar Venn behind them, who has stood here since dawn, trades road gossip, and has opinions about the watch and the uninspected Blackthorn wagons.
- The iron gate brazier beside the line sits heavy and bolted on flagstones — it cannot be casually tipped without drawing the guards. If a hero inspects the brazier, wagons, or gate posts, state plainly what they see rather than leaving the check unanswered.
- A guard pulling a nervous traveler out of the line to search his pack.

The people in the line — Oskar included — have no character sheets. Tell what they do and say in narration.

**Names.** No hero knows another's name. A hero may give theirs, ask for another's, or keep it. Whatever is said aloud is heard by all the heroes, who stand together.

**A hero who keeps to themselves.** Describe what the others can see of them. Do not force them to speak. Another hero may come to them.

**A hero who wants to go alone.** They may stay in the line. The law will catch up with them at the table.

## Transitions

- To [[encounter:the-front-of-the-line]] when the first round ends. The line moves up and every hero reaches the sergeant's table together, whether or not they have agreed to stand together.
