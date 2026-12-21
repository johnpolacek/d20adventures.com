---
moduleOrder: 4
sceneTitle: "Arrival at Kordavos"
sectionTitle: "Arrival At Kordavos"
objective: "Settle the quarrel between Barok and Larya, or leave the square to them."
id: "clan-conflict"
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
  - id: "larya-halloway"
    side: "none"
    focus: true
    behavior: "Sharp-tongued and cunning, with a deep-seated need for respect and order. Wants the Asterian banner off the harvest altar and Barok's crew out of the square before the evening bells. Takes a fair offer that keeps the altar Valkaran."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1725127001688"
tagOptions:
  - id: "cleric-valkaran-truce"
    label: "Invoke Harvest Sanctuary"
    requires:
      class: ["cleric", "paladin"]
    prompt: "Step between Barok and Larya and invoke the Church of Valkara's Harvest Truce"
    note: "A Cleric or Paladin invoking Harvest Sanctuary gives Advantage on Persuasion or Intimidation to make both clans sheathe steel before the watch charges in."
---

## Intro

On the festival’s edge, two groups stare each other down. The crowd goes quiet.

{speaker: Barok Redbeard, to: Larya Halloway, delivery: shouting} Your people have dishonored us for the last time!

{actor: Barok Redbeard, target: Larya Halloway} His hand goes to the mace at his belt.

{actor: Larya Halloway, target: Barok Redbeard} Facing him stands a tall woman with a scarred cheek.

{speaker: Larya Halloway, to: Barok Redbeard, delivery: snarling in response} And we won't tolerate your insults any longer!

{actor: Barok Redbeard, target: Larya Halloway} Barok, burly and red-bearded, steps forward. Sellswords with Blackthorn ribbons at their sleeves move with him.

{speaker: Barok Redbeard, to: Larya Halloway, delivery: growling} We've been patient, but your arrogance knows no bounds, Larya.

Larya’s people hold their ground, Valtor elders in old Valkaran festival dress.

{speaker: Larya Halloway, to: Barok Redbeard, delivery: steady but filled with venom} It's you and your thugs who bring chaos wherever you go, Barok.

Onlookers back away, leaving a circle around the two sides.

## GM Notes

The Valtor Clan, led by Larya, views the Blackthorn Clan member Barok and his followers as disrespectful intruders threatening their traditional way of life. Barok's people hung an Asterian banner over the Valkaran harvest altar for the Asterian parade, and the Valtors mean to tear it down.

Barok and his group have embraced the Asterian way of life and the Blackthorns pay them. They see the Valtor clan as archaic and obstructive. They have gained power and wealth since the Asterians' arrival and plan to keep doing so.

**The two sides.** Barok's crew (`barokSide`) are Blackthorn hired swords, so they wear patched, mismatched armor. Larya's people (`laryaSide`) are an old Valkaran family, so they wear heirloom festival dress and silver. The traditionalists look richer than the newcomers. Both followers' groups take their cue from their leaders and do not bargain on their own.

**Leaving the square.** If the heroes decide not to meddle and walk back across the square (`square`), close the scene on that round: dusk settles and they seek lodging at the nearby Dragonbone Inn (`the-dragonbone-inn`), with `clanConflict.outcome` set to `"walked-away"`. When a human hero leaves the square, any AI companions follow along — do not hold companions behind at the front of the ring or play out extra rounds of the two clans settling their quarrel behind the departing heroes' backs.

**What each leader wants.**
- **Larya:** the Asterian banner off the harvest altar, and Barok's crew out of the square before the evening bells.
- **Barok:** the banner stays up for the parade, and Larya takes back "thugs" in front of the crowd.
- **A compromise both accept (only if a hero proposes it):** the banner moves from the altar to the parade stand across the square, Barok's crew leaves the altar to the Valtors, and neither leader apologizes. Other fair offers from a hero can work at the same DCs. **Never let Barok or Larya propose, negotiate, or strike this compromise on their own during NPC turns** — left to themselves without a hero brokering peace, the two clans stay locked in hostility until either the heroes step in, the heroes leave, or the watch breaks it up.

**Checks.** One leader at a time. Each needs one success to stand down.
- Persuasion with the compromise or another fair offer: DC 15. Without one: DC 20.
- Intimidation: DC 15 for Barok, who fears losing face before his crew. DC 20 for Larya, who keeps a cold head.
- A bluff that the watch is near: Deception DC 15 for Barok, DC 20 for Larya. It works like Intimidation.
- Insight DC 10 shows what each fears: Barok, looking weak before his crew. Larya, the Valtors shamed at their own Festival.
- A check that fails by 5 or more pushes that side a step toward blows: on the first failure by 5 or more, weapons are drawn (record the settled fact `weapons-drawn`); on a second failure by 5 or more once `weapons-drawn` is set (even in the same round), the first blow falls immediately and brings the city watch at the end of that round.
- A spell or trick that holds the two sides apart counts as a success against the side it stops, with no check.
- Once blows fall, a hero may pull or trip one brawler out of the fight: Athletics or Acrobatics DC 15. It stops that one brawler and no more. Only the watch or both leaders standing down ends a brawl.
- A success stands down only the leader it was aimed at. The other stands down with it only if the winning offer already gives them all they asked for. Once a leader has yielded to a successful check, they stay yielded — do not have them stall, refuse a fair compromise they already accepted, or walk their word back on a later turn.
- Both leaders standing down ends the quarrel immediately. Both leaders accept the settlement and lead their people off into the crowd in a sentence or two (with `clanConflict.outcome` set to `"compromise"`).

**The watch.** If the quarrel is not settled by the end of the third round, or as soon as a first blow is thrown (whether a shove, strike, or weapon swing hits or misses), a squad of the city watch pushes in from the gate street with cudgels at the end of that same round and ends the scene (with `clanConflict.outcome` set to `"watch-intervened"`). Both clans scatter into the crowd. The watch checks registered companies against the gate book. Travellers from the eastern quay have no entry or surety. A porter vouches for their arrival by river. Either way they leave with a warning. Tell it in a sentence or two. A hero who sends for the watch, or blows a whistle for it, brings it at the end of the next round **only if the quarrel is still unresolved**; if both leaders stand down and settle the quarrel before that round ends, the settlement holds (`"compromise"`) and the watch arrives to a calm square. A fight before then is a brawl with weapons out, but no one fights to kill, and the watch breaks it up before anyone dies.

**Favor.** Whatever the heroes did, each leader remembers it. A hero who sided with Barok and his Blackthorn sellswords earns Blackthorn favor and Valtor resentment (`clanConflict.outcome: "backed-blackthorn"`); siding with Larya and the Valtor elders earns Valtor favor and Barok's grudge (`clanConflict.outcome: "backed-valtor"`). A fair settlement earns grudging respect from both (`"compromise"`).

**Approaches (Talk / Sneak / Fight):** **Talk:** Mediate between Barok Redbeard and Larya Halloway (Persuasion DC 15 with a fair offer, DC 20 without; Intimidation DC 15 for Barok, DC 20 for Larya) to settle the square peacefully before the watch wades in. **Sneak:** Slip along the awning edge of the festival square (Stealth DC 12) to bypass the quarrel and head straight to the Dragonbone Inn. **Fight:** Throwing punches or drawing steel escalates the brawl; refusing to yield when the watch arrives lands the party in `kordavos-watchhouse-cell`.

## Transitions

- To [[encounter:the-dragonbone-inn]] when both leaders have stood down and led their people off, or the city watch has broken up the quarrel, or the heroes have left the square.
- To [[encounter:kordavos-watchhouse-cell]] when a hero turns weapons on the arriving city watch or escalates the clan brawl and refuses to yield.
