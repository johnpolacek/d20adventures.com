---
moduleOrder: 30
sceneTitle: "The Blackthorn Mansion"
sectionTitle: "The Masquerade Ball"
objective: "Hear out Seraphina Valtor and Bishop Nicolai on their different way forward."
id: "the-lady-and-the-bishop"
type: "encounter"
title: "The Lady and The Bishop"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "blackthorn-mansion"
landmark: "kordavos/blackthorn-mansion"
roundBudget: 3
mode: "exploration"
lighting: "bright"
settableFlags: ["ball.bishopSecret"]
factionEffects: ["house-valtor"]
hotspots:
  - id: "balconyDoor"
    kind: "place"
    label: "Balcony Alcove"
    prompt: "Step slightly aside near the balcony doors while reading Seraphina and Bishop Nicolai's body language"
    note: "A strong Insight check notices a quiet, practiced glance passing between Seraphina Valtor and Bishop Nicolai — though neither admits any tie to the Covenant."
    at: [8.0, -8.0]
    radius: 1.8
    height: 2.2
  - id: "musicians"
    kind: "place"
    label: "Musicians' Gallery"
    prompt: "Glance toward the stage where musicians prepare for Lady Astrid's crystal chime"
    note: "Aelindor's performance is about to begin, drawing every guest's eyes to the stage."
    at: [5.4, -19.4]
    radius: 2.0
    height: 2.0
variants:
  - when:
      flag: { id: "clanConflict.outcome", equals: "backed-valtor" }
    gmNotes: "**Backed Valtor in Harvest Square (active world state):** Seraphina Valtor quietly thanks the party for standing with Larya and the Valtor elders at the harvest altar, making her pitch for 'a different way forward' noticeably warmer."
  - when:
      flag: { id: "library.covenantClue", equals: true }
    gmNotes: "**Library Archives Clue (active world state):** Having read the Drakovan records at the Old Grand Library, the party recognizes Bishop Nicolai's Thyra chain and Seraphina's pointed phrasing about 'misplaced Valkaran heritage.'"
npcs:
  - id: "seraphina-valtor"
    side: "none"
    behavior: "Courteous and probing. Sounds out the party's loyalties and fishes for anything they know of the Key of Ilmarin without naming it first."
  - id: "bishop-nicolai"
    side: "none"
    behavior: "Grave and watchful at Seraphina's side. Speaks of Valkaran heritage and steps in when she needs support."
    limits:
      - "Denies any tie to the Covenant and says nothing of what lies beneath the city."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726609502768"
---

## Intro

Two masked figures approach through the crowd, an elegant woman and a tall man in ornate clerical robes. Reaching the adventurers, both lower their masks.

{speaker: seraphina-valtor, delivery: smooth and deliberate} Good evening. I am Seraphina Valtor, and this is Bishop Nicolai Petrov.

{actor: seraphina-valtor, gesture: nod} She nods, and the bishop inclines his head.

{speaker: seraphina-valtor} It seems you are not the typical guests here.

{actor: seraphina-valtor, gesture: present} She gestures at the opulent ballroom.

{speaker: seraphina-valtor} Such grandeur on display, while so many of our people suffer... It’s an unfortunate contrast, don’t you think?

{speaker: bishop-nicolai, delivery: measured} We were once a proud and mighty people, deeply connected to our heritage. Now it seems some have forgotten what made us strong.

{speaker: bishop-nicolai, delivery: regretful but resolved} There are those who still believe in preserving what truly matters.

{actor: seraphina-valtor} She meets each adventurer’s eyes in turn.

{speaker: seraphina-valtor} The Blackthorns have ambitions, of course. But not everyone shares their vision for our future. I wonder if people such as yourselves might be interested in... a different way forward.

{actor: seraphina-valtor} She lowers her voice.

{speaker: seraphina-valtor, delivery: low} One that respects where we came from and what we stand to lose.

## GM Notes

Seraphina Valtor is in actuality the leader of the Covenant of the Cowl. She is aware that the adventurers are snooping around and will subtly probe to find out if the characters know about the key, its location or how close they are to finding it. The bishop covertly leads a faction of the church that is secretly connected to the Valtor Clan and allied with the Covenant.

Legacy stages:

### A Conversation with Seraphina

As Seraphina Valtor continues the conversation with the adventurers, her questions take on a more subtle yet probing nature. Her tone remains pleasant, but there’s a discernible shift, as if she’s testing the waters for hidden truths. 

"You know," she begins, glancing around at the extravagant ball, "Kordavos has always been a place where power and history intersect. It’s curious, really, how much of our heritage has been lost or, perhaps… *misplaced.*" Her eyes linger on the adventurers, gauging their reactions. "There have been whispers—rumors, really—that certain families in Kordavos are not content with their wealth and standing. They’re seeking to acquire more. And not just in gold or influence, but in things that truly belong to the Valkaran people."

Her expression is calm but sharp. "It’s said that the Blackthorn family has been collecting relics—items of great historical and cultural significance. Some believe they’re doing so to curry further favor with the Asterians, perhaps even to strengthen their grip on the city. These items… they should be safeguarded by those who truly understand their value, don’t you think?"

Bishop Nicolai, standing quietly beside her, fingers his silver chain with the symbol of Thyra, his eyes narrowing slightly. Seraphina leans in, her voice soft but pointed. "Have you come across anything like that in your recent travels? Something that might help preserve our people’s true legacy?" 

Her words, while delicate, are unmistakably fishing for any knowledge the adventurers might hold regarding the Key of Ilmarin. All the while, the bishop watches, ready to interject if needed, casting the adventurers in a web of intrigue where power, heritage, and ancient secrets intertwine.

**What they never give away.** Seraphina and the bishop stay in the ballroom with the party and do not lead anyone aside. Whatever the party says or rolls, neither admits to the Covenant, to working together in secret, or to any plan for the Key or what lies beneath the city. A good Insight roll shows a glance between them or a pause, never an admission. A bad roll of their own makes them guarded, not candid.

**If the party claims the Key or offers it for sale.** Seraphina's interest sharpens for a moment. She asks where they saw it and who holds it now. She names no price, signs nothing and makes no bargain tonight: "Such things are not spoken of in a Blackthorn house." The bishop says only that Valkaran relics belong in Valkaran keeping. Shown charts or talk of sealed doors beneath the city, both ask where it lies and say nothing of it themselves, not even whether it is real.

**Pace.** Seraphina asks her probing question about relics once and hears the party out. At the end of the second round, a crystal chime rings from the stage as Lady Astrid calls for quiet, and Seraphina and the bishop excuse themselves into the crowd, by the end of the third round at the latest. They keep to the far side of the hall among Valtor friends and are not approached again before the speech.

**Approaches (Talk / Sneak / Fight):** **Talk:** Press Seraphina Valtor and Bishop Nicolai on their hidden agendas (Insight or Persuasion DC 14) to win their cautious trust. **Sneak:** Stand near the alcove curtains (Stealth DC 13) to catch what they murmur to one another before approaching. **Fight:** Starting a fight with a Valtor noblewoman and a senior bishop ends the ball in scandal and brings the guards.

## Transitions

- To [[encounter:a-distraction]] when Seraphina and the bishop excuse themselves and Lady Astrid calls the hall to quiet, by the end of the third round at the latest.
