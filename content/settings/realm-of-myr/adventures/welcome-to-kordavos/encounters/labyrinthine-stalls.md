---
moduleOrder: 19
sceneTitle: "The Black Market"
sectionTitle: "The Black Market"
objective: "Search the Black Market stalls for goods from the missing shipment."
id: "labyrinthine-stalls"
type: "encounter"
title: "Labyrinthine Stalls"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "black-market"
landmark: "kordavos/black-market"
mode: "exploration"
lighting: "dim"
factionEffects: ["house-raskov"]
hotspots:
  - id: "grendar"
    kind: "place"
    label: "Grendar's Charm Stall"
    prompt: "Browse Grendar's cluttered table of charms and ask about the night's auction"
    note: "Grendar sells mundane charms and talks up the auction; he never sells elven goods."
    at: [0.5, 1.2]
    radius: 1.6
    height: 1.6
  - id: "blades"
    kind: "place"
    label: "Vera's Weapon Stall"
    prompt: "Inspect Vera Azimov's dwarven blades and trade market gossip"
    note: "Brash dwarven blade merchant proud of her work; knows the big auction starts soon."
    at: [-0.7, -2.2]
    radius: 1.6
    height: 1.6
  - id: "curios"
    kind: "place"
    label: "Mizrith's Curios"
    prompt: "Look over Mizrith the Cackler's strange trinkets and scrolls"
    note: "Eccentric dealer hawking flashy curiosities (no real magic) and gossiping about the auction."
    at: [5.6, -10.9]
    radius: 1.8
    height: 1.6
  - id: "elven"
    kind: "place"
    label: "Shadowy Corner Stall"
    prompt: "Scan the shadowy corner stalls closely for any sign of the stolen elven shipment"
    note: "Requires a Perception check to spot Vesk the Fence displaying stolen Faelendar silver goblets and glowing silks."
    at: [-9.2, -21.6]
    radius: 1.8
    height: 1.8
  - id: "auction"
    kind: "exit"
    label: "Auction Hall Curtain"
    prompt: "Follow the murmuring crowd down the main lane toward the heavy auction hall curtain"
    note: "Leads into the candlelit auction hall where Silverhand never misses a sale."
    to: "the-auction-begins"
    at: [0.0, -33.8]
    radius: 2.2
    height: 2.5
  - id: "eastLane"
    kind: "exit"
    label: "Curtained Side Passage"
    prompt: "Weave through the quiet east passage to slip behind the auction curtain via a broker's favor or stealth"
    note: "Persuasion or Stealth DC 13 slips behind the velvet auction curtain just as the Valkaran relic is unveiled."
    to: "a-relic-of-old-valkara"
    at: [4.0, -11.45]
    radius: 2.0
    height: 2.4
npcs:
  - id: "grendel-one-eye"
    side: "none"
    behavior: "Cunning, opportunistic, and always looking for a profitable exchange."
    limits:
      - "Never sells elven goods and is never the oily vendor."
  - id: "rae-the-scarred"
    side: "none"
    behavior: "Confident, bold, and slightly taunting."
  - id: "mizrith-the-cackler"
    side: "none"
    behavior: "Eccentric, mischievous, and always eager to display his peculiar wares."
  - id: "vera-azimov"
    side: "none"
    behavior: "Brash dwarven weapon dealer, proud of her blades. Haggles hard and calls everyone love."
  - id: "vesk-the-fence"
    side: "none"
    waits: true
    behavior: "The oily vendor of the stolen elven goods, at a shadowy corner stall. Acts only on a turn when a hero who has found his stall speaks to him or approaches him."
    limits:
      - "Never seen or heard before a hero passes the Perception check that finds the stall."
merchants:
  - id: "grendar-charms"
    npcId: "grendel-one-eye"
    name: "Grendar's Charm Table"
    buys: ["custom", "equipment"]
    buyRate: 0.5
    haggle:
      dc: 13
      maxDiscountPct: 15
    stock:
      - kind: "custom"
        id: "bone-ward-amulet"
        name: "Bone Ward Amulet"
        description: "A carved wolf-bone pendant Grendar swears wards off ill fortune (no real magic)."
        priceCp: 100
        qty: 3
      - kind: "custom"
        id: "lucky-iron-coin"
        name: "Silver-Washed Lucky Coin"
        description: "A stamped harbor token rubbed smooth for luck (no real magic)."
        priceCp: 50
        qty: 4
      - kind: "equipment"
        id: "tinderbox"
        qty: 3
      - kind: "equipment"
        id: "mirror"
        qty: 2
      - kind: "equipment"
        id: "oil"
        qty: 4
  - id: "vera-blades"
    npcId: "vera-azimov"
    name: "Vera Azimov's Weapon Stall"
    buys: ["equipment", "custom"]
    buyRate: 0.5
    haggle:
      dc: 14
      maxDiscountPct: 15
    stock:
      - kind: "equipment"
        id: "dagger"
        qty: 4
      - kind: "equipment"
        id: "shortsword"
        qty: 2
      - kind: "equipment"
        id: "handaxe"
        qty: 3
      - kind: "equipment"
        id: "warhammer"
        qty: 1
      - kind: "equipment"
        id: "rapier"
        qty: 1
      - kind: "equipment"
        id: "studded-leather-armor"
        qty: 1
      - kind: "equipment"
        id: "shield"
        qty: 2
      - kind: "equipment"
        id: "arrows"
        qty: 3
  - id: "mizrith-curios"
    npcId: "mizrith-the-cackler"
    name: "Mizrith's Curios"
    buys: ["custom", "equipment"]
    buyRate: 0.5
    haggle:
      dc: 13
      maxDiscountPct: 20
    stock:
      - kind: "custom"
        id: "clockwork-songbird"
        name: "Clockwork Songbird"
        description: "A brass wind-up sparrow that chirps three bars of a Valkaran tune (no real magic)."
        priceCp: 300
        qty: 1
      - kind: "custom"
        id: "gilded-fate-dice"
        name: "Gilded Fate Dice"
        description: "A pair of bone dice inlaid with tarnished brass pips (no real magic)."
        priceCp: 150
        qty: 2
      - kind: "equipment"
        id: "lantern-hooded"
        qty: 2
      - kind: "equipment"
        id: "caltrops"
        qty: 3
      - kind: "equipment"
        id: "ball-bearings"
        qty: 3
      - kind: "equipment"
        id: "rope"
        qty: 2
  - id: "vesk-fence"
    npcId: "vesk-the-fence"
    name: "Vesk's Contraband Table"
    buys: ["equipment", "poison", "magic", "custom"]
    buyRate: 0.5
    haggle:
      dc: 15
      maxDiscountPct: 15
    stock:
      - kind: "equipment"
        id: "thieves-tools"
        qty: 2
      - kind: "equipment"
        id: "crowbar"
        qty: 2
      - kind: "poison"
        id: "poison-basic"
        qty: 3
      - kind: "poison"
        id: "serpent-venom"
        qty: 1
      - kind: "magic"
        id: "potions-of-healing"
        variant: "Potion of Healing"
        qty: 2
      - kind: "magic"
        id: "spell-scroll"
        variant: "magic-missile"
        qty: 1
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726435567019"
---

## Intro

The entrance opens into the Black Market, a maze of stalls selling the mundane and the forbidden: potions, stolen artifacts, enchanted weapons. Cloaked figures make quiet deals in the shadows.

{actor: Grendar} At the first stall, a scarred vendor with a crooked smile leans forward.

{speaker: Grendar} Looking for something special, are we? I've got charms to ward off death... for the right price.

{actor: Vera Azimov, object: blade} A dwarven vendor holds up a carved dagger.

{speaker: Vera Azimov, delivery: boasting} You won’t find craftsmanship like this above ground, love.

{actor: Rae the Scarred} A young woman with a scarred chin chuckles as she passes.

{speaker: Rae the Scarred, delivery: with a smirk} New faces. Fresh meat.

{actor: Mizrith the Cackler} A cackle echoes from deeper in the maze.

{speaker: Mizrith the Cackler} Step right up! Rarities from the far reaches of Myr! Trinkets to tempt fate, and scrolls of forgotten powers!

{actor: Mizrith the Cackler} A small, hunched figure beckons with a bony hand.

{speaker: Mizrith the Cackler} Come closer, strangers... I’ve got exactly what you need.

## GM Notes

If the adventurers succeed on a perception check, their keen eyes catch sight of a stall tucked away in a shadowy corner, its vendor sitting casually behind a cluttered table. Among the trinkets and oddities, something familiar stands out: finely crafted elven goods, unmistakable in their delicate design and intricate craftsmanship. 

Silver goblets engraved with ancient elven runes, ornate wooden carvings from the Valkarr forest, and shimmering silks that glow faintly with an ethereal light are haphazardly displayed. These are the very items described in the missing shipment. The vendor, an oily man with beady eyes, watches passersby carefully, his fingers twitching nervously as he notices the adventurers’ interest.

"Ah, you've got a good eye," he croons, his voice slick with feigned charm. "These pieces? Rare as they come. Found their way to me from... let’s just say, exclusive sources." He grins, but there’s something sinister behind the smile, and the adventurers now know they’re closer to unraveling the mystery of the stolen shipment.

If the characters are successful in pressing for more information, he will boast that the goods came to him by way of the infamous Silverhand himself.

As the adventurers mingle through the maze of stalls, it becomes clear that one topic dominates the hushed conversations around them: the upcoming auction. Whether they question the vendor selling the stolen elven goods or strike up a casual conversation with another merchant, the response is the same—the big auction is starting soon, where rare and powerful items will be up for bid.

A grizzled merchant dealing in enchanted trinkets leans in close when they ask about it. "You're not from around here, are you?" he says with a knowing smirk. "Big auction's coming soon. Finest goods, magical relics, maybe even some things no one should have their hands on. If you’ve got the coin, it's the place to be."

**Fixed facts.** The oily vendor with the elven goods is Vesk the Fence, his own man, not Grendar or any merchant in the intro, and his stall is found only on that Perception check. Grendar never sells elven goods and is never the oily vendor. He sells only his charms. Behind the vendors' stalls lie only cramped timber partitions and stacked crates — no hidden back tunnel behind Grendar's stall. Mizrith's tent of curiosities stands down the east lane (never the main lane); just past it is the quiet curtained side passage (`eastLane`, Stealth or Persuasion DC 13 slips behind the velvet auction curtain as the Valkaran relic is unveiled). The oily vendor with the elven goods says only that they came from Silverhand. He does not know where Silverhand is now. Every merchant says the same of the auction: it starts within the hour in the candlelit hall at the market's heart, down the main lane behind an unguarded heavy velvet curtain (no tripwire and no bouncer). Buyers drift in early to choose their seats, and a bell in the hall calls in the rest as the first lot goes up, and Silverhand never misses one.

No merchant here has heard of Joran Antonov. Grendar's charms and Mizrith's trinkets carry no real magic. Detect Magic finds nothing on them.

Rae the Scarred is a buyer here, not a hired blade. Asked to walk someone in, she laughs and says the curtain is open to all when the bell rings. The house never names its sellers, and nobody in the lanes knows them.

Give the party space to browse the stalls, haggle with Grendar, Vera, Mizrith, and Vesk, and gather leads without cutting off active shopping on a hard timer. A hero who goes in before the bell finds rows of velvet seats half filled with masked buyers, an empty platform and nothing on show yet. They may take a seat, and the scene moves to `the-auction-begins` once the company joins them. Once they are ready to follow the crowd as the auction bell rings (or slip behind the velvet curtain), transition cleanly.

**Approaches (Talk / Sneak / Fight):** **Talk:** Haggle with black-market vendors or charm a broker (Persuasion DC 13) for rumors of Silverhand or early entry behind the auction curtain. **Sneak:** Weave quietly through the curtained aisles (Stealth DC 13) to spot Covenant couriers or slip straight into `a-relic-of-old-valkara`. **Fight:** Starting violence among armed smugglers shuts the stalls down in seconds and draws Garrick's enforcers.

## Transitions

- To [[encounter:the-auction-begins]] when the party follows the crowd down the main lane toward the auction hall.
- To [[encounter:a-relic-of-old-valkara]] when the party slips behind the velvet auction curtain via a broker's favor or quiet side passage just as the Valkaran relic is unveiled.
