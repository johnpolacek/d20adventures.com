---
moduleOrder: 39
sceneTitle: "Murder in the Mansion"
sectionTitle: "The Masquerade Ball"
objective: "Follow the assassin’s trail into the dark garden below the balcony."
id: "the-chase"
type: "encounter"
title: "The Chase"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "blackthorn-mansion"
landmark: "kordavos/blackthorn-mansion"
mode: "exploration"
lighting: "dark"
roundBudget: 2
hotspots:
  - id: "grate"
    kind: "prop"
    label: "Sealed Drainage Grate"
    prompt: "Inspect the ivy-choked iron drainage grate pulsing with Valkaran runes"
    note: "Sealed tight by mortal Valkaran warding script reading 'Shut to all but the Cowl' — resists force and picks until Eamon arrives to unravel it."
    at: [22.4, -9.4]
    radius: 2.0
    height: 1.8
  - id: "balconyBelow"
    kind: "place"
    label: "Balcony Drop & Rope"
    prompt: "Check the rope hanging from the ballroom balcony down into the moonlit garden"
    note: "Guards above haul the rope up once the party is down and keep every inner stair and mansion door sealed."
    at: [16.4, -13.6]
    radius: 1.8
    height: 2.2
  - id: "garden"
    kind: "place"
    label: "Moonlit Garden Hedges"
    prompt: "Search the gravel paths and cypress hedges for cloak scraps or tracks left by the assassin"
    note: "Survival or Investigation DC 13 traces the assassin's hurried path straight across the flower beds to the east-wall grate."
    at: [18.0, 0.0]
    radius: 2.0
    height: 1.8
  - id: "gates"
    kind: "place"
    label: "Locked Garden Gates"
    prompt: "Check the iron service gate along the high walled perimeter of the garden"
    note: "Already barred for the ball; the assassin never reached the festival streets and fled beneath the drain grate instead."
    at: [-6.0, 20.6]
    radius: 2.0
    height: 2.4
npcs:
  - id: "covenant-assassin"
    leavesInIntro: true
    behavior: "Already through the grate and gone when the scene opens. Takes no turn and is not seen again."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726797856154"
---

## Intro

The ballroom is in chaos. Over the balcony, a hooded figure slides down a rope into the dark garden below.

{actor: covenant-assassin} The figure slips through an old drainage grate hidden beneath the ivy. It swings shut with a soft clang.

## GM Notes

The assassin is through the grate before any hero reaches it. After the intro he is never seen in this scene, not at the grate, not in the garden, not below. He is not caught.

Legacy stages:

### The Sealed Grate

Anyone who reaches the grate finds it sealed impossibly tight. Runes etched into its iron pulse softly beneath the ivy, and a faint hum of magic lingers in the air.

No matter how hard they push, pull, or pry, the grate stays shut, locked by powerful magic. The runes are Valkaran warding script, a mortal ward, no god's work and no Church seal. They read "Shut to all but the Cowl." Picks find no latch. The assassin has fled beneath it, and without the means to dispel the seal, the adventurers are thwarted for now.

In the aftermath of the assassination, the once-celebratory atmosphere in the Blackthorn mansion turns to utter panic. Thaddeus Blackthorn lies lifeless, his body crumpled on the ballroom floor, the dark poison having already claimed his life. Guests scream and rush toward the exits, while guards frantically search for the assassin, who has long since disappeared. 

The house is shut. Guards hold every stair and door, and no hero gets back into the mansion's rooms tonight. Heroes who stayed in the ballroom are sent out to the garden by the guards to look for the killer. Once the heroes are down, the guards haul up the rope and send back down any hero who climbs it. The guards ask and urge, but do not blame, threaten or arrest the party.

**Pace.** At the end of the second round, Lady Astrid (or, if Astrid died at the docks, Eamon and Blackthorn house guards with lanterns) comes down into the garden, and the hunt begins. Never stall past the second round waiting on a dead Astrid.

**Approaches (Talk / Sneak / Fight) & Avoid Fight:** **Talk / Avoid Fight:** Call out to manor guards on the terrace to seal the hedges while tracking the assassin's cloak scraps (Survival or Investigation DC 13), reaching `the-hunt-for-the-assassin` without trading blows in the dark. **Sneak / Avoid Fight:** Shadow the assassin's path silently through the cypress hedge (Stealth DC 14) to see which catacomb grate they lift. **Fight:** Exchange a quick volley with the fleeing Covenant Assassin before they vanish through the garden shadows.

## Transitions

- To [[encounter:the-hunt-for-the-assassin]] when the second round ends and Lady Astrid (or Eamon and Blackthorn house guards, if Astrid is dead) comes down into the garden to lead the hunt.
