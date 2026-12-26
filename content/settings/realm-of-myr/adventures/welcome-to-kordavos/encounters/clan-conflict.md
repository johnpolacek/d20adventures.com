---
moduleOrder: 4
sceneTitle: "Arrival at Kordavos"
sectionTitle: "Arrival At Kordavos"
objective: "Settle the quarrel between Barok and Larya, or leave the square to them."
id: "clan-conflict"
releaseTo: "the-dragonbone-inn"
type: "encounter"
title: "Clan Conflict"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "harvest-square"
landmark: "kordavos/harvest-square"
roundBudget: 3
mode: "exploration"
lighting: "sunlight"
settableFlags: ["clanConflict.outcome"]
factionEffects: ["house-blackthorn", "house-valtor", "city-watch"]
hotspots:
  - id: "barokSide"
    kind: "place"
    label: "Blackthorn Sellswords"
    prompt: "Size up Barok's hired swords with Blackthorn ribbons on their sleeves"
    note: "Patched, mismatched armor and Blackthorn sleeve ribbons — paid muscle backing Barok over the Asterian parade banner."
    at: [3.8, 17.7]
    radius: 1.8
    height: 1.9
  - id: "laryaSide"
    kind: "place"
    label: "Valtor Elders"
    prompt: "Look over Larya's Valtor kinsfolk in their traditional festival dress"
    note: "Heirloom Valkaran festival robes and silver ornaments — traditionalists standing firm behind Larya to keep the harvest altar Valkaran."
    at: [-1.4, 17.8]
    radius: 1.8
    height: 1.9
  - id: "gateStreet"
    kind: "place"
    label: "Gate Street (City Watch)"
    prompt: "Look down Gate Street or call out for the city watch"
    note: "The broad street leading back to the south gate; sending word or blowing a whistle brings a city watch squad at the end of the next round."
    at: [0, 25.5]
    radius: 2.4
    height: 2.2
  - id: "square"
    kind: "exit"
    label: "Leave the Square"
    prompt: "Step away from the quarrel and head across the square toward the Dragonbone Inn"
    note: "The open festival square behind the onlookers, leading toward the Dragonbone Inn if the heroes choose to stay out of the clans' feud."
    to: "the-dragonbone-inn"
    at: [0, 6.0]
    radius: 2.4
    height: 2.0
npcs:
  - id: "barok-redbeard"
    side: "none"
    focus: true
    behavior: "Hot-headed and prideful, with a strong sense of loyalty to his people. Wants the Asterian banner left over the altar for the parade, and an apology from Larya for calling his crew thugs. Takes a fair offer that lets him save face before his crew."
    limits:
      - "Draws and swings the mace at his belt. He carries no blade."
  - id: "larya-halloway"
    side: "none"
    focus: true
    behavior: "Sharp-tongued and cunning, with a deep-seated need for respect and order. Wants the Asterian banner off the harvest altar and Barok's crew out of the square before the evening bells. Takes a fair offer that keeps the altar Valkaran."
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
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1725127001688"
tagOptions:
  - id: "cleric-valkaran-truce"
    label: "Invoke Harvest Sanctuary"
    requires:
      class: ["cleric", "paladin"]
    prompt: "Step between Barok and Larya and invoke the Church of Valkara's Harvest Truce"
    note: "A Cleric or Paladin invoking Harvest Sanctuary gives Advantage on Persuasion or Intimidation to make both clans sheathe steel before the watch charges in."
pockets:
  - id: "fair-fur-merchant-purse"
    sharedFrom: "the-harvest-festival"
    npcId: "fair-fur-merchant"
    name: "Fur Merchant's Purse"
    kind: "copper"
    copper: 400
    dc: 13
    severity: "petty"
  - id: "fair-old-farmer-purse"
    sharedFrom: "the-harvest-festival"
    npcId: "fair-old-farmer"
    name: "Old Farmer's Purse"
    kind: "copper"
    copper: 60
    dc: 11
    severity: "petty"
  - id: "fair-dockhand-purse"
    sharedFrom: "the-harvest-festival"
    npcId: "fair-dockhand"
    name: "Dockhand's Wages"
    kind: "copper"
    copper: 120
    dc: 12
    severity: "petty"
---

## Intro

On the festival’s edge, two groups stare each other down. The crowd goes quiet.

{speaker: Barok Redbeard, to: Larya Halloway, delivery: shouting} Your people have dishonored us for the last time!

{actor: Barok Redbeard, target: Larya Halloway} His hand goes to the mace at his belt.

{actor: Larya Halloway, target: Barok Redbeard} Facing him stands a tall woman with a scarred cheek.

{speaker: Larya Halloway, to: Barok Redbeard, delivery: snarling in response} And we won't tolerate your insults any longer!

{actor: Barok Redbeard, target: Larya Halloway} Barok, burly and red-bearded, steps forward. Sellswords with Blackthorn ribbons at their sleeves move with him.

{speaker: Barok Redbeard, to: Larya Halloway, delivery: growling} We've been patient, but your arrogance knows no bounds, Larya.

{place: laryaSide} Larya’s people hold their ground, Valtor elders in old Valkaran festival dress.

{speaker: Larya Halloway, to: Barok Redbeard, delivery: steady but filled with venom} It's you and your thugs who bring chaos wherever you go, Barok.

Onlookers back away, leaving a circle around the two sides.

## GM Notes

The Valtor Clan, led by Larya, views the Blackthorn Clan member Barok and his followers as disrespectful intruders threatening their traditional way of life. Barok's people hung an Asterian banner over the Valkaran harvest altar for the Asterian parade, and the Valtors mean to tear it down. When asked what the dishonor he shouted about was, Barok growls that Larya's kin called his crew "Asterian dogs" and "thugs" in front of the festival square and tried to haul down the banner his men raised for the parade. Before it went up, the altar held only harvest sheaves, as it does every year. Barok picked the spot himself for its place on the parade route. No one ordered it, and he says so if asked. Nobody asked the temple's leave either, and an onlooker or either leader may say so.

Barok and his group have embraced the Asterian way of life and the Blackthorns pay them. They see the Valtor clan as archaic and obstructive. They have gained power and wealth since the Asterians' arrival and plan to keep doing so.

**The two sides.** Barok's crew (`barokSide`) are Blackthorn hired swords, so they wear patched, mismatched armor. Larya's people (`laryaSide`) are an old Valkaran family, so they wear heirloom festival dress and silver. The traditionalists look richer than the newcomers. Both followers' groups take their cue from their leaders and do not bargain on their own.

**Leaving the square.** The heroes have left when every player's hero has walked off or agreed to go. If one player's hero walks off while another is still dealing with the leaders, the first waits at the edge of the crowd, still in the scene, and the quarrel plays on. If the heroes decide not to meddle and walk back across the square (`square`), close the scene on that round: dusk settles and they seek lodging at the nearby Dragonbone Inn (`the-dragonbone-inn`), with `clanConflict.outcome` set to `"walked-away"`. When a human hero leaves the square, any AI companions follow along — do not hold companions behind at the front of the ring or play out extra rounds of the two clans settling their quarrel behind the departing heroes' backs.

**A leader's turn.** Each turn a leader does one new thing, spoken aloud: answers the last hero who spoke to them, presses a demand not yet made, goads the other over the altar, the banner, the word "thugs" or the evening bells, or calls their own people a step closer or a step back. Never a turn of only glaring or standing silent.

**What each leader wants.**
- **Larya:** the Asterian banner off the harvest altar, and Barok's crew out of the square before the evening bells.
- **Barok:** the banner stays up for the parade, and Larya takes back "thugs" in front of the crowd.
- **A compromise both accept (only if a hero proposes it):** the banner moves from the altar to the parade stand across the square, Barok's crew leaves the altar to the Valtors, and neither leader apologizes. Other fair offers from a hero can work at the same DCs. **Never let Barok or Larya propose, negotiate, or strike this compromise on their own during NPC turns** — left to themselves without a hero brokering peace, the two clans stay locked in hostility until either the heroes step in, the heroes leave, or the watch breaks it up.

**Checks.** One leader at a time. Each needs one success to stand down.
- Persuasion with the compromise or another fair offer: DC 15. Without one: DC 20.
- Intimidation: DC 15 for Barok, who fears losing face before his crew. DC 20 for Larya, who keeps a cold head.
- A bluff that the watch is near: Deception DC 15 for Barok, DC 20 for Larya. It works like Intimidation.
- Insight DC 10 shows what each fears: Barok, looking weak before his crew. Larya, the Valtors shamed at their own Festival. Neither hides it well, and each may let it slip in anger or when a hero asks what they want.
- A check that fails by 5 or more pushes that side a step toward blows: on the first failure by 5 or more, weapons are drawn (record the settled fact `weapons-drawn`); on a second failure by 5 or more once `weapons-drawn` is set (even in the same round), the first blow falls immediately and brings the city watch at the end of that round.
- A spell or trick that holds the two sides apart counts as a success against the side it stops, with no check. A charm on a leader does not settle the quarrel by itself: it gives the hero they are charmed by Advantage on checks to win that leader over.
- Once blows fall, a hero may pull or trip one brawler out of the fight: Athletics or Acrobatics DC 15. It stops that one brawler and no more. Only the watch or both leaders standing down ends a brawl.
- A success stands down only the leader it was aimed at. The other stands down with it only if the winning offer already gives them all they asked for. Barok, once he yields to a threat or a bluff, takes the banner down and leads his crew off, which is all Larya asked for. Once a leader has yielded to a successful check, they stay yielded — do not have them stall, refuse a fair compromise they already accepted, or walk their word back on a later turn.
- Both leaders standing down ends the quarrel immediately. Both leaders accept the settlement and lead their people off into the crowd in a sentence or two. See **How it ended** for the outcome.

**What a hero may look for.** Nothing here is magic: not the banner, the altar, the sheaves or anyone's weapon. Two hired hands stand close at Barok's back, a man and a woman, and two of Larya's kin stand at hers. The banner hangs by plain cord, and no one guards it but the crew beside it.

**Purses in the crowd.** Every eye is on the quarrel. Three onlookers at the front of the ring carry a purse worth lifting: a fur merchant (`fair-fur-merchant`), an old farmer (`fair-old-farmer`) and a dockhand (`fair-dockhand`). A hero who goes for “an onlooker” goes for the nearest of them. A theft is a quarrel of its own and moves neither clan.

**The watch.** If the quarrel is not settled by the end of the third round, or as soon as a first blow is thrown (whether a shove, strike, or weapon swing hits or misses), a squad of the city watch pushes in from the gate street with cudgels at the end of that same round and ends the scene (with `clanConflict.outcome` set to `"watch-intervened"`). Both clans scatter into the crowd. The watch checks registered companies against the gate book. Travellers from the eastern quay have no entry or surety. A porter vouches for their arrival by river. Either way they leave with a warning, and the scene closes there, unless a hero has drawn blood (below). The watch's coming and the way to the inn belong to the same round's end: do not hold one more round in the square to watch the crowd go. Tell it in a sentence or two. A hero who sends for the watch, or blows a whistle for it, brings it at the end of the next round **only if the quarrel is still unresolved**; if both leaders stand down and settle the quarrel before that round ends, the settlement holds (`"compromise"`) and the watch arrives to a calm square. A fight before then is a brawl with weapons out, but no one fights to kill, and the watch breaks it up before anyone dies.

**When a hero has drawn blood.** If a hero has hurt someone here with a weapon or a harmful spell, the watch does not let it go with a warning. At the end of that round the squad pushes in between the two sides, the brawl stops, and the watch sergeant rings the hero with cudgels and orders the weapon down (record the settled fact `watch-here`). Stop there and keep the scene open one more round, so the hero can answer. On their turns in that round Barok and Larya each say one thing to the hero or the sergeant and lead their people out of the square. No one starts the quarrel again.
- The hero puts the weapon down or does as told: one stern warning, their name marked in the gate book, and the scene closes toward the inn.
- The hero argues their way clear: Persuasion or Deception DC 15. A failure leaves them the choice to yield or resist. If the one they hurt says aloud that they press no charge, the check is made with Advantage, but the weapon still goes down.
- The hero refuses, swings at the watch or runs: one check, Athletics or Acrobatics DC 20, never an attack roll, for there are too many cudgels. On a failure they are borne down without further harm and marched to `kordavos-watchhouse-cell` with their company, and the scene closes. That failure settles it for the whole company: a friend who pulls at the watch after it makes no check, and is taken along with them. On a success they break through the ring into the crowd, and the scene closes toward the inn.
- A companion who also drew blood puts their weapon down when told.
- The outcome is `"watch-intervened"` each way. The watch have no character sheets and are told in narration.

**How it ended.** Set `clanConflict.outcome` once, as the scene closes, by the first of these that fits:
1. `"walked-away"`: the heroes left with the quarrel still open, whatever they had said before.
2. `"watch-intervened"`: the watch broke up a quarrel still open, whichever side the heroes had taken.
3. `"backed-valtor"` or `"backed-blackthorn"`: the quarrel is settled, the heroes took that clan's side, and that clan got what it asked for.
4. `"compromise"`: the quarrel is settled on terms that gave each side something.

**Favor.** Whatever the heroes did, each leader remembers it, and standing with the two houses moves by it even when the watch ends the scene. A hero who sided with Barok and his Blackthorn sellswords earns Blackthorn favor and Valtor resentment (`clanConflict.outcome: "backed-blackthorn"`); siding with Larya and the Valtor elders earns Valtor favor and Barok's grudge (`clanConflict.outcome: "backed-valtor"`). A fair settlement earns grudging respect from both (`"compromise"`).

**Approaches (Talk / Sneak / Fight):** **Talk:** Mediate between Barok Redbeard and Larya Halloway (Persuasion DC 15 with a fair offer, DC 20 without; Intimidation DC 15 for Barok, DC 20 for Larya) to settle the square peacefully before the watch wades in. **Sneak:** Slip along the awning edge of the festival square (Stealth DC 12) to bypass the quarrel and head straight to the Dragonbone Inn. **Fight:** Throwing punches or drawing steel escalates the brawl; refusing to yield when the watch arrives lands the party in `kordavos-watchhouse-cell`.

## Transitions

- To [[encounter:the-dragonbone-inn]] when both leaders have stood down and led their people off, or the city watch has broken up the quarrel and no hero is still facing it with blood on their weapon, or every player's hero has left the square or agreed to go. One player's hero leaving while another is still dealing with the leaders does not meet this.
- To [[encounter:kordavos-watchhouse-cell]] when the city watch is in the square and a hero has failed the check to resist it or break away.
