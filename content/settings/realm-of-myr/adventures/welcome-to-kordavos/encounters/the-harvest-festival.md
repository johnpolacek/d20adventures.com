---
moduleOrder: 3
sceneTitle: "Arrival at Kordavos"
sectionTitle: "Arrival At Kordavos"
objective: "Enjoy the Harvest Festival and get to know your new companions."
id: "the-harvest-festival"
type: "encounter"
title: "The Harvest Festival"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "harvest-square"
landmark: "kordavos/harvest-square"
mode: "exploration"
lighting: "sunlight"
transitionRules:
  - to: "clan-conflict"
    gmCall: true
variants:
  - when:
      flag:
        id: "road.approach"
        equals: "river-bank"
    gmNotes: "This party arrived at the eastern quay. They never signed the gate book, owe no toll and have no obligation to the watch."
hotspots:
  - id: "jewelStall"
    kind: "prop"
    label: "Dmitri's Stall"
    prompt: "Look over the cloth, cut gems and spices at Dmitri's stall"
    note: "Bolts of silk, jars of spice and velvet-lined trays of cut stones, including a 40 gold Asterian-cut blue sapphire. Dmitri watches closely (Sleight of Hand DC 15 to palm a 2 gold garnet chip)."
    at: [-15.2, 2.5]
    radius: 2.0
    height: 2.4
  - id: "fortuneTent"
    kind: "prop"
    label: "Fortune-Teller's Tent"
    prompt: "Step up to Borina's tent and peer into her crystal ball"
    note: "A draped fortune-telling tent with a clouded crystal ball resting on a low round table."
    at: [-14.2, -9.2]
    radius: 2.0
    height: 2.6
  - id: "fireRing"
    kind: "place"
    label: "Fire-Eater's Brazier"
    prompt: "Join the crowd around the fire-eater's brazier"
    note: "An iron festival brazier ringed by cheering onlookers where a fire-eater breathes flame and dares volunteers to hold a torch."
    at: [11.6, -4.6]
    radius: 1.6
    height: 2.0
  - id: "musicStage"
    kind: "place"
    label: "Festival Music Stage"
    prompt: "Walk up to the music stage and listen to the Valkaran musicians"
    note: "A raised timber stage hung with banners where Elaraen and fellow minstrels play lively Valkaran tunes for dancers."
    at: [0, -16.8]
    radius: 2.8
    height: 2.4
  - id: "harvestOfferings"
    kind: "place"
    label: "Harvest Offerings"
    prompt: "Look over the harvest offerings beside the music stage"
    note: "Sheaves and gourds laid beside the stage in thanks to Valkara, minded by a priestess in worn leather over plain robes."
    at: [6.6, -14.3]
    radius: 1.6
    height: 1.8
  - id: "gameStall"
    kind: "prop"
    label: "Game of Chance"
    prompt: "Try your luck at the festival game-of-chance stall and prize wheel"
    note: "A painted booth and spinning wooden prize wheel (1 copper a spin) offering small carved trinkets and festival ribbons."
    at: [12.4, 17.8]
    radius: 2.2
    height: 2.4
  - id: "foodStalls"
    kind: "place"
    label: "Food & Wine Stalls"
    prompt: "Stop by the stalls selling roasted meat and spiced wine"
    note: "Steaming market booths serving skewered roast meat (2 copper) and warm spiced harvest wine (2 copper)."
    at: [-19.5, 15.8]
    radius: 2.2
    height: 2.4
  - id: "square"
    kind: "exit"
    label: "Cross the Square"
    prompt: "Leave the stalls and head across the square"
    note: "The open middle of the square, past the stalls, where the crowd is thickest."
    to: "clan-conflict"
    at: [0, 6.0]
    radius: 2.4
    height: 2.0
npcs:
  - id: "npcs-1749870310278"
    side: "none"
    waits: true
    behavior: "Affable, shrewd and dryly funny. Trades in fine cloth, cut stones and spices, and knows how the city's money moves. Offers one cut stone at a festival price: a blue sapphire for 40 gold, cut in the Asterian style. His prices are the same for every buyer, Asterian or Valkaran, and he never changes them. Sees both sides of the clans' quarrel: the Blackthorns buy Asterian and pay well, and the old families want their pepper ground the old way. Resents that the watch counts every sack of his pepper but waves Blackthorn carts straight through. Acts only on a turn when a hero has spoken to him or come to his stall since his last turn. Otherwise he skips the turn and says nothing. Says each offer once, never repeats a line, and never asks a name he has already heard."
  - id: "npcs-1749870598631"
    side: "none"
    waits: true
    readsHeroes: true
    behavior: "Kind, unhurried and cryptic. Reads each hero who sits with her on their own: one image that touches that hero's own past or errand without naming it, then one of her two riddles. Tells each riddle only once: \"Keys to forgotten rooms turn below, not above.\" and \"The mansion casts a shadow deeper than its cellars.\" Once both are told, she still offers a hero their image, then says the glass has gone dark. Asked about herself, answers in one plain line, once: Hammerdeep is home, and the Festival brought her. Does not know what her visions mean, and asked about them or pressed further, says the glass shows no more. Takes no coin during the Festival. Acts only on a turn when a hero has spoken to her or come to her tent since her last turn. Otherwise she skips the turn and says nothing. Says each offer once, never repeats a line, and never asks a name she has already heard."
    limits:
      - "Gives each hero at most one image and one of her two exact set riddles; never improvises extra clues, never rewords a riddle, and if the same hero presses her about a vision says only that the glass shows no more."
      - "Always warm; never snaps, presses, or hurries anyone."
      - "Never lends, trades, or gives away her crystal ball or her silver beads."
  - id: "npcs-1749870658664"
    side: "none"
    waits: true
    behavior: "Witty and warm, with a trace of melancholy under the jokes. Plays the old songs of Valkara for the dancers. Invites one hero to dance or to give a name for a song, once. Asked about last year's Festival, tells how a brawl between the clans broke up the dance. Asked for a place to stay, praises the Dragonbone Inn for its odd patrons and its stories. Acts only on a turn when a hero has spoken to him or come to his stage since his last turn. Otherwise he skips the turn and says nothing. Says each offer once, never repeats a line, and never asks a name he has already heard."
  - id: "npcs-1749870721240"
    side: "none"
    waits: true
    behavior: "Calm, compassionate and practical. Back from years among the frontier settlements, she minds the harvest offerings for the Church of Valkara. Will take an offering, say a prayer, bless a journey or look over a hurt, and speaks plainly of hard winters on the frontier. Asks one hero, once, what they are thankful for this year. Acts only on a turn when a hero has spoken to her or come to the offerings since her last turn. Otherwise she skips the turn and says nothing. Says each offer once, never repeats a line, and never asks a name she has already heard."
    limits:
      - "Asks no coin for a prayer or a blessing. A blessing is words only and gives no bonus, spell or healing."
  - id: "fair-fur-merchant"
    side: "none"
    waits: true
    behavior: "Pleased with himself and a little drunk. Watches the show, not his belt. Robbed and aware of it, he bellows for the watch. Takes no part in anything else here, and acts only when a hero speaks to him or is caught robbing him."
  - id: "fair-old-farmer"
    side: "none"
    waits: true
    behavior: "Quiet and tired, in town for the one day a year. Robbed and aware of it, he is more hurt than angry, and asks for it back. Takes no part in anything else here, and acts only when a hero speaks to him or is caught robbing him."
  - id: "fair-dockhand"
    side: "none"
    waits: true
    behavior: "Off his shift and enjoying it. Quick to laugh and quick with his fists. Robbed and aware of it, he grabs for the thief's collar. Takes no part in anything else here, and acts only when a hero speaks to him or is caught robbing him."
pockets:
  - id: "dmitri-garnet-chip"
    npcId: "npcs-1749870310278"
    name: "Cut Garnet Chip"
    kind: "pack"
    packEntry:
      id: "garnet-chip"
      kind: "custom"
      name: "Cut Garnet Chip"
      description: "A small faceted garnet lifted from Dmitri's velvet festival tray."
      valueCp: 200
    dc: 15
    severity: "petty"
  - id: "dmitri-coin-pouch"
    npcId: "npcs-1749870310278"
    name: "Dmitri's Coin Pouch"
    kind: "copper"
    copper: 600
    dc: 13
    severity: "petty"
  - id: "fair-fur-merchant-purse"
    npcId: "fair-fur-merchant"
    name: "Fur Merchant's Purse"
    kind: "copper"
    copper: 400
    dc: 13
    severity: "petty"
  - id: "fair-old-farmer-purse"
    npcId: "fair-old-farmer"
    name: "Old Farmer's Purse"
    kind: "copper"
    copper: 60
    dc: 11
    severity: "petty"
  - id: "fair-dockhand-purse"
    npcId: "fair-dockhand"
    name: "Dockhand's Wages"
    kind: "copper"
    copper: 120
    dc: 12
    severity: "petty"
merchants:
  - id: "dmitri-goods"
    npcId: "npcs-1749870310278"
    name: "Dmitri's Stall"
    buys: ["custom", "magic", "equipment"]
    buyRate: 0.5
    haggle: false
    stock:
      - kind: "custom"
        id: "asterian-blue-sapphire"
        name: "Asterian-Cut Blue Sapphire"
        description: "A brilliant blue sapphire, new-cut in the Asterian style. Fixed festival price."
        priceCp: 4000
        qty: 1
      - kind: "custom"
        id: "valkaran-garnet-clasp"
        name: "Garnet Cloak Clasp"
        description: "A polished bronze cloak clasp set with dark Valkaran garnets."
        priceCp: 500
        qty: 2
      - kind: "custom"
        id: "silver-signet-ring"
        name: "Silver Signet Ring"
        description: "A clean silver signet ring, ready for a house crest."
        priceCp: 1000
        qty: 1
      - kind: "custom"
        id: "asterian-silk"
        name: "Length of Asterian Silk"
        description: "A square yard of fine Asterian silk, dyed deep blue."
        priceCp: 1000
        qty: 3
      - kind: "custom"
        id: "valkaran-firepepper"
        name: "Jar of Valkaran Firepepper"
        description: "A clay jar of pungent firepepper, ground the old Valkaran way."
        priceCp: 50
        qty: 4
      - kind: "equipment"
        id: "healers-kit"
        qty: 2
      - kind: "equipment"
        id: "antitoxin"
        qty: 2
      - kind: "equipment"
        id: "herbalism-kit"
        qty: 1
      - kind: "equipment"
        id: "rations"
        qty: 6
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1725044853455"
---

## Intro

The Valkaran Harvest Festival fills the streets with stalls, jugglers and fire-eaters, and the smell of roasted meat and spiced wine.

{place: gameStall} "Come, try your luck!" a vendor shouts, waving at a game of chance with small trinkets and toys for prizes.

{actor: npcs-1749870598631, posture: lean-in} At another stall, a stout dwarf with silver beads in her braids peers into a crystal ball. The board above her reads Borina Runetongue.

{speaker: npcs-1749870598631, delivery: warm and unhurried} Paths entwine in Kordavos, travelers. Sit, and the glass may show you yours.

{actor: npcs-1749870658664, object: lute} Before the stage, a half-elf picks out the first bars of a harvest dance. The whole square sings the next line.

{actor: npcs-1749870721240} Beside the stage, a priestess in worn leather over plain robes lays a sheaf among the harvest offerings, the silver symbol of Valkara at her throat.

## GM Notes

- Companies registered at the gate answer to the watch for each other. This is their first free hour together. Let them learn about each other here: where each is from, what brought them to Kordavos, what they make of the city. A hero who has not heard another's name may ask it now.
- **Pace.** Let the party browse the festival stalls, shop with Dmitri, hear Borina's riddles, stop at the harvest offerings, and get to know one another. The heroes lead, and the vendors answer. When to leave is your call: once the festival has given what it has, the shout goes up and the story moves on.
- **The vendors wait to be addressed.** Each vendor or performer acts only on a turn when a hero has spoken to them or come to their stall — except when a bystander witnesses a theft (witness alert), in which case that witness may shout once to raise the alarm and then stays out of it while the watchman handles the company. Otherwise they skip the turn with nothing told. No vendor calls to the heroes unasked after the intro. A vendor already talking with one hero may turn to a companion who stands with them, and Borina may read for one. No one repeats an offer, a riddle or a question, and no one asks a name they have already heard.
- Use these talks to show the tension between the Valkaran natives and the Asterian Empire.
- **Dmitri Volkov (Merchant)** (`jewelStall`): Head of the Volkov trading house, with cloth, cut stones and spices on one stall. His best stone is a blue sapphire, new-cut in the Asterian style, for 40 gold. His prices are fixed, and no roll lowers them. He keeps the sapphire on its velvet tray under his own eye and never lets a customer carry it off unpaid; a hero may inspect it in his hand or on the tray, and if anyone tries to snatch or walk off with it without paying, Dmitri immediately catches them and calls the watch (see **Caught stealing**). Asked where his stones come from, he says Asterian mines by way of Blackthorn traders, and no more. Asked about the clans, he says what each side buys and what their quarrel does to prices, and takes neither side. Asked about Blackthorn wagons, he grumbles that they pass the gate uncounted while his pepper is weighed sack by sack, and has no idea what they carry or where they unload. He will give one taste of Valkaran firepepper, ground the old way. He watches his trays. A hero who tries to palm a stone rolls Sleight of Hand, DC 15. A success takes a small chip of garnet worth 2 gold. A failure gets the tray pulled back, and Dmitri deals no more with that hero. His voice carries, and a watchman walks over from the gate arch (see **Caught stealing**).
- **Caught stealing.** Triggered when a theft roll fails, when a bystander witnesses a theft (witness alert), or when a hero tries to walk off with unpaid goods. One watchman deals with it, told in narration with no character sheet (bystander performers like Elaraen do not chime in unaddressed on later rounds once the watchman steps in). The fine is five gold, a fixed sum: he does not haggle, take part of it, or trade it for news. The hero or a companion pays, and it is over. Or the company gets **one** Persuasion or Deception check total (DC 15) to talk their way clear. If that check fails, no second hero gets another bluff — they pay or go to the cell, and he asks once which it is. A hero who refuses, runs, or tries another trick on him goes to `kordavos-watchhouse-cell` with their company, and the scene closes at the end of that round. Coin he has already taken counts toward the fine.
- **Borina Runetongue** (`fortuneTent`): A dwarf seer from Hammerdeep who reads for free during the Festival. Each hero who sits gets one image drawn from their own past, hinted at and never named, then a riddle if one is left. For Lyra, try a blue star between two brass rings. Gives cryptic hints about "keys to forgotten rooms" or "shadows beneath the mansion" to foreshadow later scenes. Her two riddles are in her behavior. Each is told once. A hero who sits gets their image on her next turn, with no more asked of them first. Asked about herself, she says in one line that Hammerdeep is her home and the Festival brought her, and turns back to the glass. The glass, the beads and the plain things behind her seat carry no magic, and a hero who searches the tent finds no trick, no helper and no hidden way out. Borina politely refuses any request to borrow, buy, or take her crystal ball or her silver beads, with no roll.
- **The fire-eater** (`fireRing`): An unnamed performer with no character sheet, told in narration when a hero goes to the brazier. The act needs one volunteer to hold a lit torch steady while the performer leaps and breathes flame (Dexterity or Performance DC 10 earns cheers from the crowd; a miss singes a sleeve for good-natured laughter, no damage). The brazier burns charcoal in a heavy iron bowl, with no oil or spare fuel beside it. Never tell it unasked.
- **Elaraen Whisperwind (Musician)** (`musicStage`): A half-elf bard who plays a lively Valkaran harvest dance from the stage and invites a hero to dance or name a tune. He knows the old songs, last year's brawl and the Dragonbone Inn.
- **Sister Mira** (`harvestOfferings`): A priestess of Valkara, newly back from the frontier settlements to report to the temple and resupply. She minds the sheaves and gourds beside the stage. The harvest altar is a waist-high block of old river stone, its sides cut with worn wheat sheaves, a winding river and the sign of Valkara. The carvings are plain festival work, with no writing and nothing hidden. A hero who came with an offering for the Harvest rites can leave it with her. She knows nothing of a secret order, a key or a missing young man, and speaks of none of them.
- **Looking for a way below.** The square is solid paving. No grate, hatch or cellar door opens from it, under the stalls, the altar or the stage.
- **Looking for someone.** No one from the river tug, the pier or an earlier adventure is in this crowd. A hero who searches for them learns that plainly, with no roll, and is told the dockhands drink down by the river.
- **Game of Chance (`gameStall`) & Food Stalls (`foodStalls`)**: A spin of the wooden prize wheel costs 1 copper (a quick sleight or luck roll wins a painted wooden trinket or festival ribbon, never magic items). Food stalls sell skewered roast meat and spiced wine for 2 copper each; the booth keepers grumble about clan tensions at the square's edge. The wheel vendor takes copper and nothing else: he laughs off food, goods or favors offered for a spin, says so at once, and the prize is whatever the wheel lands on, never the player's pick. Asked, the wheel vendor says he whittles the prizes himself over the winter, and that anyone can win, though the wheel favors no one. The wheel runs honest, with no brake or weight. The vendor keeps a hand on the wheel until a copper is paid; shoving his hand off or forcing an unpaid spin wins no prize, draws his scowl over the unpaid copper, and if a hero keeps pushing or tries to seize a prize without paying, he shouts for a watchman (see **Caught stealing**).
- **The interruption.** Once the heroes finish browsing the stalls, wrap up their talks, or start moving deeper across the square (never cutting off a purchase or riddle in the middle of an answer: if one is still open as the last round ends, the seller or the tent finishes it in a sentence first), a furious shout from the edge of the square cuts across the music, and the crowd turns toward it. Tell it in a sentence or two. That leads into `clan-conflict`.
- **Speak with Animals.** If a hero casts *Speak with Animals* and questions the square's pigeons or stray festival hounds, they report that *"the red-bearded sellswords near the harvest altar are spoiling for a shove"* and add that *"quiet watchers in undyed grey cloaks smelling of wet cellar stone"* are studying the crowds from the side alleys.
- **The grey cloaks.** Outside that spell, they show themselves only to a hero who says they are watching the alley mouths or looking for someone who watches the crowd: Perception DC 15. A success gives one glimpse of a still figure in an undyed grey cloak at an alley mouth, gone when the crowd parts again. A failure sees only festival crowds. No one can follow, question or catch them today, and they do nothing. Checking the alley mouth or its paving afterward finds only festival footprints on wet cobblestones and no trail to follow — no roll needed. Never tell of them on any other check, or a second time.

**Approaches (Talk / Sneak / Fight):** **Talk:** Browse the stalls, buy from Dmitri, or trade tales with Borina, Elaraen and Sister Mira. **Sneak:** Keep a low profile in the festival crowd (Stealth DC 12) to spot pickpockets or watch Blackthorn couriers pass. **Fight:** Breaking festival peace with weapons brings the watch running and risks arrest in `kordavos-watchhouse-cell`.

## Transitions

- To [[encounter:clan-conflict]] once the party is done with the stalls or heads across the square. As they go, a furious shout from the edge of the square draws the crowd toward a quarrel between two clans.
- To [[encounter:kordavos-watchhouse-cell]] when a hero caught stealing has not paid the fine or talked their way clear, and has given themselves up, refused, run, or tried another trick on the watchman.
