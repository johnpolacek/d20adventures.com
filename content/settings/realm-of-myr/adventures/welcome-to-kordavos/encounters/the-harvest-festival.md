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
variants:
  - when:
      flag:
        id: "road.approach"
        equals: "river-bank"
    gmNotes: "This party arrived at the eastern quay. They never signed the gate book, owe no toll and have no obligation to the watch."
hotspots:
  - id: "jewelStall"
    kind: "prop"
    label: "Karim's Jewel Tray"
    prompt: "Inspect the trays of Asterian-cut gems at Karim's stall"
    note: "Velvet-lined trays of cut stones, including a 40 gold Asterian-cut blue sapphire. Karim watches closely (Sleight of Hand DC 15 to palm a 2 gold garnet chip)."
    at: [-15.2, 2.5]
    radius: 2.0
    height: 2.4
  - id: "spiceStall"
    kind: "prop"
    label: "Liora's Spice Stall"
    prompt: "Browse the jars of Valkaran firepepper and herbs at Liora's stall"
    note: "Clay jars and open bowls of fragrant Valkaran spices; Liora offers a taste of old-style ground firepepper."
    at: [15.2, 4.5]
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
    prompt: "Join the crowd around Finnian's fire brazier"
    note: "An iron festival brazier ringed by cheering onlookers where Finnian breathes flame and dares volunteers to hold a torch."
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
npcs:
  - id: "karim-the-jewel-merchant"
    side: "none"
    waits: true
    behavior: "Charismatic, shrewd, always looking for the next big deal. Praises the Blackthorns and Asterian taste, and offers one cut stone at a festival price: a blue sapphire for 40 gold, cut in the Asterian style. Never changes the price. Acts only on a turn when a hero has spoken to him or come to his stall since his last turn. Otherwise he skips the turn and says nothing. Says each offer once, never repeats a line, and never asks a name he has already heard."
  - id: "npcs-1749870598631"
    side: "none"
    waits: true
    readsHeroes: true
    behavior: "Kind, unhurried and cryptic. Reads each hero who sits with her on their own: one image that touches that hero's own past or errand without naming it, then one of her two riddles. Tells each riddle only once: \"Keys to forgotten rooms turn below, not above.\" and \"The mansion casts a shadow deeper than its cellars.\" Once both are told, she still offers a hero their image, then says the glass has gone dark. Does not know what her visions mean, and asked anything else, says the glass shows no more. Takes no coin during the Festival. Acts only on a turn when a hero has spoken to her or come to her tent since her last turn. Otherwise she skips the turn and says nothing. Says each offer once, never repeats a line, and never asks a name she has already heard."
    limits:
      - "Gives each hero at most one image and one of her two exact set riddles; never improvises extra clues, never rewords a riddle, and if the same hero presses her again says only that the glass shows no more."
      - "Always warm; never snaps, presses, or hurries anyone."
  - id: "finnian-the-fire-eater"
    side: "none"
    waits: true
    behavior: "Energetic, daring, loves to entertain and show off his skills. Dares one hero to hold a torch for his act, once. Acts only on a turn when a hero has spoken to him or come to his fire ring since his last turn. Otherwise he skips the turn and says nothing. Says each offer once, never repeats a line, and never asks a name he has already heard."
  - id: "liora-the-spice-merchant"
    side: "none"
    waits: true
    behavior: "Warm, knowledgeable, always ready to share a story or a cooking tip. Grumbles that the Asterians are watering down the Festival, and offers one taste of Valkaran firepepper, ground the old way. Acts only on a turn when a hero has spoken to her or come to her stall since her last turn. Otherwise she skips the turn and says nothing. Says each offer once, never repeats a line, and never asks a name she has already heard."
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
pockets:
  - id: "karim-garnet-chip"
    npcId: "karim-the-jewel-merchant"
    name: "Cut Garnet Chip"
    kind: "pack"
    packEntry:
      id: "garnet-chip"
      kind: "custom"
      name: "Cut Garnet Chip"
      description: "A small faceted garnet lifted from Karim's velvet festival tray."
      valueCp: 200
    dc: 15
    severity: "petty"
  - id: "liora-spice-pouch"
    npcId: "liora-the-spice-merchant"
    name: "Liora's Coin Pouch"
    kind: "copper"
    copper: 600
    dc: 13
    severity: "petty"
merchants:
  - id: "karim-jewels"
    npcId: "karim-the-jewel-merchant"
    name: "Karim's Jewel Stall"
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
  - id: "liora-spices"
    npcId: "liora-the-spice-merchant"
    name: "Liora's Spice & Herb Stall"
    buys: ["custom", "equipment"]
    buyRate: 0.5
    haggle:
      dc: 12
      maxDiscountPct: 10
    stock:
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
- **Pace.** Let the party browse the festival stalls, shop with Karim and Liora, hear Borina's riddles, stop at the harvest offerings, and get to know one another at their own pace without cutting them off on a hard round limit. Keep each round brisk: the heroes lead, and the vendors answer.
- **The vendors wait to be addressed.** Each vendor or performer acts only on a turn when a hero has spoken to them or come to their stall. Otherwise they skip the turn with nothing told. No vendor calls to the heroes unasked after the intro. No one repeats an offer, a riddle or a question, and no one asks a name they have already heard.
- Use these talks to show the tension between the Valkaran natives and the Asterian Empire.
- **Karim (Jewel Merchant)**: Openly favors the Blackthorns for their 'modern' sensibilities. His best stone is a blue sapphire, new-cut in the Asterian style, for 40 gold. The price is fixed, and no roll lowers it. Asked where his stones come from, he says Asterian mines by way of Blackthorn traders, and no more. Asked about Blackthorn wagons passing the gate or where they unload, he says plainly that he watches his jewel trays, not wagon routes, and has no idea where they go. He watches his trays. A hero who tries to palm a stone rolls Sleight of Hand, DC 15. A success takes a small chip of garnet worth 2 gold. A failure gets the tray pulled back and a cold warning, and Karim deals no more with that hero. No watch is called.
- **Liora (Spice Merchant)**: A traditionalist who grumbles about how Asterians are diluting Valkaran culture.
- **Borina Runetongue** (`fortuneTent`): A dwarf seer from Hammerdeep who reads for free during the Festival. Each hero who sits gets one image drawn from their own past, hinted at and never named, then a riddle if one is left. For Lyra, try a blue star between two brass rings. Gives cryptic hints about "keys to forgotten rooms" or "shadows beneath the mansion" to foreshadow later scenes. Her two riddles are in her behavior. Each is told once.
- **Finnian (Fire-Eater)** (`fireRing`): Performs beside the iron brazier and dares one volunteer to hold a lit torch steady while he leaps and breathes flame (Dexterity or Performance DC 10 earns cheers from the crowd; a miss singes a sleeve for good-natured laughter, no damage).
- **Elaraen Whisperwind (Musician)** (`musicStage`): A half-elf bard who plays a lively Valkaran harvest dance from the stage and invites a hero to dance or name a tune. He knows the old songs, last year's brawl and the Dragonbone Inn.
- **Sister Mira** (`harvestOfferings`): A priestess of Valkara, newly back from the frontier settlements to report to the temple and resupply. She minds the sheaves and gourds beside the stage. A hero who came with an offering for the Harvest rites can leave it with her. She knows nothing of a secret order, a key or a missing young man, and speaks of none of them.
- **Game of Chance (`gameStall`) & Food Stalls (`foodStalls`)**: A spin of the wooden prize wheel costs 1 copper (a quick sleight or luck roll wins a painted wooden trinket or festival ribbon, never magic items). Food stalls sell skewered roast meat and spiced wine for 2 copper each; the booth keepers grumble about clan tensions at the square's edge.
- **The interruption.** Once the heroes finish browsing the stalls, wrap up their talks, or start moving deeper across the square (never cutting off an active purchase or riddle mid-exchange), a furious shout from the edge of the square cuts across the music, and the crowd turns toward it. Tell it in a sentence or two. That leads into `clan-conflict`.
- **Speak with Animals.** If a hero casts *Speak with Animals* and questions the square's pigeons or stray festival hounds, they report that *"the red-bearded sellswords near the harvest altar are spoiling for a shove"* and add that *"quiet watchers in undyed grey cloaks smelling of wet cellar stone"* are studying the crowds from the side alleys.

**Approaches (Talk / Sneak / Fight):** **Talk:** Browse the stalls, haggle with Karim and Liora, or trade tales with Borina, Elaraen and Sister Mira. **Sneak:** Keep a low profile in the festival crowd (Stealth DC 12) to spot pickpockets or watch Blackthorn couriers pass. **Fight:** Breaking festival peace with weapons brings the watch running and risks arrest in `kordavos-watchhouse-cell`.

## Transitions

- To [[encounter:clan-conflict]] once the party finishes browsing the stalls or moves across the square, when a furious shout from the edge of the square draws the crowd toward a quarrel between two clans.
- To [[encounter:kordavos-watchhouse-cell]] when caught in a witnessed theft by the watch and the party surrenders or is taken into custody rather than paying a fine or talking their way clear.
