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
  - id: "ledger"
    kind: "prop"
    label: "Gate Table"
    prompt: "Peer up the line toward the sergeant's gate table beneath the arch"
    note: "Sergeant Garlan's inspection table is still several travelers ahead; guards keep anyone from cutting out of line."
    at: [-0.9, 11.6]
    radius: 1.5
    height: 1.6
  - id: "brazier"
    kind: "place"
    label: "Oskar & Waiting Travelers"
    prompt: "Talk to Oskar Venn, the spice trader grumbling beside the gate brazier"
    note: "Oskar Venn, a stout grey-bearded spice trader of the Saffron Road, and other travelers waiting since dawn mutter about festival surety law, the three-mark fee, and Blackthorn favoritism. Oskar chats readily and nudges lone travelers to introduce themselves and stand surety together."
    at: [3.9, 12.9]
    radius: 1.6
    height: 1.8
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

{place: gateArch} The adventurers approach the grand gates of Kordavos, hung with Asterian and Valkaran banners. Music from the Harvest Festival carries from beyond.

{place: ledger} First they must wait in a long line of travelers that snakes back from a table beneath the arch. It has barely moved in an hour.

{place: sergeant} The sergeant stands and bellows down the line: "Festival law! No one passes this gate alone. Travelers enter as a company, every name written in the gate book together, and each of you answers for the others while you're in the city."

{place: lineBack} Families and merchant trains close ranks. Those who came alone are left standing near one another, a few places back from the table.

{hero: branka-stoneveil} A broad dwarf with copper braids stares up at the old gate-ward sigil over the arch. The same sigil is stamped on her battered breastplate.

{hero: milos-radan} A grey-bearded priest in undyed robes, the bronze compass-star of the Church of Valkara at his chest, shares water with a weary pilgrim family.

{hero: thalbern} A lean, weathered man in a cloak of forest hues stands apart, longbow on his back, river mud on his boots.

{hero: 1749159962941} A young scholar in gold-trimmed blue robes carefully peels apart the river-soaked pages of a book.

{hero: 1749307435667} A halfling in a patchwork waistcoat works the line, trading a joke for every rumor.

{place: ledger} Up at the table, a guard turns back a family three marks short of the fee. Wagons in Blackthorn colors roll past the whole line, waved through without a glance. A peddler who walks up to the table is marched back to the end of the line.

{place: lineBack} Behind the lone travelers, a stout, grey-bearded spice trader in a plum doublet and brown travelling coat grumbles that he has stood here since dawn, then gives them an appraising grin: "Oskar Venn, Saffron Road spices. My guild writ covers my own carts, friends, not extra heads — and that sergeant won't budge on the surety law. If you lot came alone, you'd best introduce yourselves and agree on a company before you reach his table, unless you fancy sleeping outside the walls."

The line will not move for a while. The only company is each other.

## GM Notes

This scene is where the heroes meet, before anyone at the gate asks them anything. It lasts one round: each active hero takes a turn in the line to size up the others, strike up talk, ask about something they see, or offer to stand together, and then the line moves up to the sergeant's table (quiet companions who are not addressed do not hold the line up). Give the heroes room to talk to each other. No one in this scene is in charge of them.

**Festival law.** Last year's Festival ended in a brawl between the clans, so the governor revived an old Valkaran custom of surety. During the Festival no traveler enters alone. Travelers enter as a company, their names written together in the gate book, and each answers to the watch for what the others do in the city. Families and merchant trains already count as companies. The heroes each came alone, so they must choose each other or wait outside until the Festival ends. The Stoneveils kept this custom when they were the gate-wards, and Branka knows it as her great-grandfather's law.

**The table is out of reach.** The sergeant at the table is Garlan Ironfist. He is too far up the line to hear the heroes or be heard, and calls no one up in this scene. Guards keep the line in order. Anyone who leaves their place to walk up to the table, or tries to slip past the arch, is marched back to the end of the line, as the peddler in the intro was. A hero who tries it is turned back the same way, in a sentence, and loses nothing else. Other heroes do not follow them up. They keep their places, so the one turned back rejoins them. A hero's business with the gate waits for the table.

**Between the heroes.** Each hero shows something the others can notice and ask about: Branka's sigil, Milos's compass-star, Thalbern's river mud, Lyra's soaked books, Poppen's questions. Any other hero shows the detail their own paragraph in the intro gives. When one hero asks another about it, leave the answer to that hero. Never answer for them. A hero with no paragraph in the intro is shown the first time the story turns to them, with one detail of how they look.

**Oskar Venn, icebreaker in the line.** Standing directly behind the heroes is Oskar Venn, a stout, grey-bearded spice trader of the Saffron Road (plum quilted doublet, brown travelling coat). He has waited since dawn and knows the South Gate routine by heart. His guild writ covers only himself and his carts, so he cannot stand surety for the heroes — instead he warmly breaks the ice and nudges the lone strangers in front of him to meet one another before they reach Garlan's table. If a hero talks to him, hangs back, or only watches the line, Oskar can chime in briefly in narration to answer them and steer the talk toward another hero nearby (noticing a visible detail like a sigil, soaked book, or road-mudded boots without speaking for that hero or revealing anything unseen). Keep him brief and secondary: he opens doors between the heroes, never joins their company, never chooses their company name, and never takes charge. Asked directly about the Blackthorn wagons, answer in narration: he grumbles that Blackthorn wheels have rolled past uninspected since dawn on orders from above, and has no idea what is under their lashed tarps.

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
