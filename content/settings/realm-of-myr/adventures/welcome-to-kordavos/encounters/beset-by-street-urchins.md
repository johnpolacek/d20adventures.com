---
moduleOrder: 16
sceneTitle: "The Lower Districts"
sectionTitle: "The Black Market"
objective: "Push on through the crowded streets of the Lower Districts."
id: "beset-by-street-urchins"
type: "encounter"
title: "Beset by Street Urchins"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "lower-districts"
landmark: "kordavos/lower-districts"
mode: "exploration"
lighting: "dim"
hotspots:
  - id: "cart"
    kind: "prop"
    label: "Crates & Handcart"
    prompt: "Watch the overturned handcart and stacked crates crowding the alley bottleneck"
    note: "Finn and Mara tip crates and barrels across the lane to slow pursuers (Athletics or Acrobatics DC 15 to keep up)."
    at: [1.0, -5.0]
    radius: 1.6
    height: 1.5
  - id: "stall"
    kind: "place"
    label: "Crowded Street Stall"
    prompt: "Scan the jostling vendors and bystanders pressing past the street stall"
    note: "The crowded bottleneck gives Mara cover to attempt her lift while bystanders shrug and hurry off if asked about the Black Market."
    at: [-0.4, -26.0]
    radius: 2.0
    height: 1.8
  - id: "alleyMouth"
    kind: "exit"
    label: "Side Alley Chase"
    prompt: "Dash into the narrow side alley after the halfling urchins and deeper into the Lower Districts"
    note: "Leads on into the maze of Lower Districts alleys once the lift is caught, recovered, or lost."
    to: "finding-the-black-market"
    at: [-3.6, -7.5]
    radius: 1.8
    height: 2.2
  - id: "archway"
    kind: "exit"
    label: "Urchins' Shortcut"
    prompt: "Follow Finn and Mara through the dark alley archway straight toward the Black Market door"
    note: "If the party wins over or tips Finn and Mara (Persuasion DC 12 or Rogue cant), the urchins guide them straight to the curtained Black Market entrance."
    to: "the-entrance-to-the-black-market"
    at: [-24.6, -7.5]
    radius: 2.2
    height: 2.6
npcs:
  - id: "finn-swiftfoot"
    side: "none"
    behavior: "Cheerful and cunning. Draws eyes with tumbles and jokes while Mara steals, then bolts."
    limits:
      - "Never attacks anyone. A child thief runs from a fight."
  - id: "mara-redleaf"
    side: "none"
    behavior: "Playful and charismatic, with an infectious laugh. Tries to lift a scrollcase or purse in the crowded lane unless charmed, paid off, greeted in Thieves' Cant, or kept at arm's length by a watchful hero — then bolts if caught."
    limits:
      - "Never attacks anyone. A child thief runs from a fight."
      - "Respects Charm Person, Thieves' Cant, coin offered up front, or a hero keeping clear distance and hands on their gear — never forces an impossible pickpocket lift."
      - "A hero with Passive Perception 15+ or who declared they are watching the children spots her hand immediately with no roll."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726439333709"
tagOptions:
  - id: "criminal-cant-sign"
    label: "Flash Lower Districts Thieves' Cant"
    requires:
      class: ["rogue"]
      background: ["criminal", "urchin"]
    prompt: "Flash a quick alley cant gesture at Finn and Mara and ask for the clean route to the hidden market"
    note: "A Rogue with a Criminal or Urchin background earns instant street respect: Finn hands back any lifted pouch and offers to lead the party straight to the Black Market door."
    to: "the-entrance-to-the-black-market"
---

## Intro

The narrow streets of the Lower Districts teem with vendors, townsfolk and hooded figures.

Through the crowd weaves a band of halfling urchins.

{introduces: finn-swiftfoot} A wide-eyed boy with messy brown hair slips between legs, laughing.

{introduces: mara-redleaf} A red-haired girl skips along, bumping into people as she goes.

## GM Notes

**The lift (honest 5e handling).** Unless the party stops her proactively, Mara tries to bump into a hero in the crowd bottleneck and lift Joran's scroll case (or a purse/trinket if no hero carries the scroll case) while Finn Swiftfoot draws eyes with a tumble and a joke.
- **Preventing the lift cleanly:** If a hero casts *Charm Person* on Mara, flashes Lower Districts Thieves' Cant, tosses Finn and Mara coin up front, or explicitly keeps wide distance with hands guarding their gear, **honor it**: Mara backs off from that hero (or skips the lift altogether and laughs it off into banter/trading directions).
- **Spotting the lift:** Any target with **Passive Perception 15 or higher**, any hero who explicitly declared they are watching the urchins, or a hero who passes a **DC 15 Perception** check catches Mara's fingers immediately and may stop her or grab her wrist before anything is taken. Only if no one catches her does the item vanish at round's end.

**Threats, grabs and gifts.** Threatening the urchins into helping is Intimidation DC 15, and on a success they point the way from a safe distance but walk nobody there. Grabbing one is Athletics DC 15. A caught urchin turns out their pockets, begs off and tells where the door is. Food, a toy or a kind word with a small gift counts as a tip, as good as silver.

**The chase.** If Mara runs off with an item or is spotted and bolts, the halflings dash into a narrow alley, laughing, and tip crates and barrels behind them before splitting into side streets. A hero who keeps up (Athletics or Acrobatics DC 15, or a fitting spell) corners one of them.

**How it ends.** The scene settles it here. Nothing stolen reaches anyone later.
- A cornered urchin hands the item back and begs off. They pretend ignorance unless won over, charmed, greeted in Thieves' Cant, or tipped generously. Then they show the way straight to the curtained Black Market door (`the-entrance-to-the-black-market`), noting it is watched by a burly hooded guard with a long dagger who demands today's passphrase (which they do not know). If a hero tries to pickpocket Mara in return (Sleight of Hand DC 14), her pockets hold only a few loose coppers and a pinched pewter button — nothing of value; on a failure she dances clear laughing. Bystanders asked the way shrug and hurry off.
- If the thieves get clean away, the item is gone for good. A lost scroll case costs only Joran's sketches. The heroes still remember whatever they actually learned from Elara and the sketches.

**Approaches (Talk / Sneak / Fight):** **Talk:** Laugh off the jostling, offer Finn and Mara a silver piece, use *Charm Person* or Thieves' Cant, or talk street sense (Persuasion DC 12) so they skip the theft (or return any lifted goods) and guide you straight to the Black Market door. **Sneak:** Keep a wary hand on your coin purse and shadow the urchins quietly through the crowd (Sleight of Hand or Stealth DC 13). **Fight:** Swinging weapons at ragged street kids turns the whole Lower Districts alley hostile and scatters your best guides.

## Transitions

- To [[encounter:finding-the-black-market]] once the encounter with the urchins is resolved (theft prevented, item recovered, or thieves escaped) and the party pushes deeper into the Lower Districts on their own.
- To [[encounter:the-entrance-to-the-black-market]] when the party wins over, charms, flashes Thieves' Cant to, or tips Finn and Mara and the urchins guide them straight through the alley shortcuts to the curtained Black Market door.
