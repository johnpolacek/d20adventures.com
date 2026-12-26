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
lighting: "dim"
roundBudget: 2
settableFlags: ["mansion.grateUnsealed"]
hotspots:
  - id: "grate"
    kind: "prop"
    label: "Sealed Drainage Grate"
    prompt: "Inspect the ivy-choked iron drainage grate"
    note: "Sealed tight by mortal Valkaran warding script reading 'Shut to all but the Cowl' — resists force and plain picks, but yields to Dispel Magic (DC 15), Knock, Misty Step past the bars to the inside catch, or Eamon's arrival."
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

The ballroom is in chaos behind the party. Below the moonlit balcony, the dark walled garden stands silent — only disturbed cypress branches and a faint clang from the far wall betray where the assassin vanished.

{actor: covenant-assassin} Across the grass, an old iron drainage grate hidden beneath the ivy settles shut with a hollow chime of glowing runes, the hooded killer already swallowed by the tunnel beneath.

## GM Notes

The assassin is already down beneath the grate and gone before Round 1 begins. Never present him as still visible in the hedges or catchable in the garden — the trail leads straight to the warded grate. Searching the garden hedges or gravel finds only hurried footprints straight to the grate: no cloak scrap, blood drop, or Cowl token was dropped, and no found item answers the grate's ward. *Detect Magic* shows one strong abjuration ward worked into the iron itself, with no anchor, key or trigger elsewhere.

Legacy stages:

### The Sealed Grate

Anyone who reaches the grate finds it sealed tight by arcane runes etched into its iron, pulsing faintly beneath the ivy with a low hum of magic.

Mundane prying, brute force, plain thieves' tools, non-spell skill checks (Arcana, Performance, Religion, bardic humming, or prayers), and damaging or heating spells (such as *Heat Metal* or *Fire Bolt*) cannot break the ward or open the grate — the mortal Valkaran warding script reads *"Shut to all but the Cowl"* (no god's work and no Church seal), leaving the warded iron cool and sealed against anything except *Dispel Magic*, *Knock*, *Misty Step* (or teleport/gaseous form past the bars), or Astrid/Eamon's arrival. **Genuine magical solutions work immediately:**
- ***Dispel Magic* (DC 15 spellcasting ability check):** Unravels the Valkaran ward cleanly and swings the grate open. Set `mansion.grateUnsealed: true` and transition immediately to `the-hunt-for-the-assassin` (Astrid and/or Eamon hurry down right behind them, impressed).
- ***Knock*:** Suppresses the arcane seal for 10 minutes with a loud echoing chime that alerts the Covenant below just as Eamon's unraveling does. Set `mansion.grateUnsealed: true` and transition immediately to `the-hunt-for-the-assassin`.
- ***Misty Step* (or a teleport/gaseous form squeezing past the iron bars):** Puts a hero onto the stone stair landing just beneath the grate, where an unwarded interior latch flips the grate open for the rest of the party. Set `mansion.grateUnsealed: true` and transition immediately to `the-hunt-for-the-assassin`.

If the party does not have or use those spells, they can inspect the tracks, check the locked outer gate, or examine the runes until Astrid and Eamon arrive. The locked iron outer service gate (`gates`, Thieves' Tools DC 14, or Strength DC 15 to burst it) opens only onto the quiet outer manor lane (no escape from the mystery — the assassin's trail still ends at the warded garden grate, and Astrid/Eamon arrive to summon the party down).

In the aftermath of the assassination, the once-celebratory atmosphere in the Blackthorn mansion turns to panic. Thaddeus Blackthorn lies lifeless on the ballroom dais, the fast grey poison having already claimed him.

The house is shut. Guards hold every stair and door, and no hero gets back into the mansion's rooms tonight. Heroes who stayed in the ballroom are urged out to the garden by the guards to track the killer. Once the heroes are down, the guards haul up the rope. The guards ask and urge, but do not blame, threaten or arrest the party.

**Pace.** If the party unseals or bypasses the grate with magic, transition immediately to `the-hunt-for-the-assassin` with `mansion.grateUnsealed: true`. Otherwise, at the end of the second round, Lady Astrid (or, if Astrid died at the docks, Eamon and Blackthorn house guards with lanterns) arrives in the garden to unravel the ward, and the hunt begins. Never stall past the second round waiting on a dead Astrid.

## Transitions

- To [[encounter:the-hunt-for-the-assassin]] immediately when the party unseals or bypasses the warded drainage grate with *Dispel Magic*, *Knock*, or *Misty Step* (set `mansion.grateUnsealed: true`), or at the end of the second round when Lady Astrid (or Eamon and Blackthorn house guards, if Astrid is dead) arrives in the garden to lead the hunt.
