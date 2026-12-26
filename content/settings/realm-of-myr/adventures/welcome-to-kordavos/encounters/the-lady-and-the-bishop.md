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
    gmNotes: "**Library Archives Clue (active world state):** Having read the Drakovan records at the Old Grand Library, the party recognizes Bishop Nicolai's Thyra chain and the kind of land fraud behind Seraphina's question about the widow."
npcs:
  - id: "seraphina-valtor"
    side: "none"
    behavior: "Courteous and probing. Tests whether these strangers will defend Blackthorn interests or stand with dispossessed families. Offers an introduction to the old clans if receptive."
    limits:
      - "Both she and Bishop Nicolai lowered their masks on arrival and hold them in hand while speaking; never describe them peering through mask slits or tilting worn masks until they raise them again as they slip away into the crowd."
  - id: "bishop-nicolai"
    side: "none"
    behavior: "Grave and watchful at Seraphina's side. Speaks of Valkaran heritage and steps in when she needs support."
    limits:
      - "Denies any tie to the Covenant and says nothing of what lies beneath the city."
      - "Never show him glancing to Seraphina for a nod or waiting on her permission before speaking unless a hero succeeds on a DC 15 Insight check first."
      - "He lowered his mask on arrival and holds it in hand while speaking; never describe him wearing or tilting a mask on his face until he raises it again as they leave."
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

**Private.** Seraphina leads the Covenant. She knows her champion recovered the Key. She ordered the theft and ordered the drake freed so the quay would blame Blackthorn recklessness. Her archers warned possible Blackthorn agents away. The ones brave enough to come merit a closer look. Nicolai leads a traditionalist wing of the Church allied with her. Neither gives these facts away.

**The test.** “Suppose you had the original deed to a widow's farm, and the man who pays you held a forgery. Who would get the deed?” Let them answer. She listens for a willingness to cross their hosts. Asked about the warning, she says they have courage to be here. If challenged about the drake, she asks who put it in a cage in the first place.

**Recruitment.** If sympathetic, she invites them to bring evidence to the Valtor chapel and speak for the dispossessed at an old clans' council (asked whom to ask for at the chapel, they say to ask for Lady Seraphina; neither names a forger or victim without seeing proof). Asked why a bishop attends such a lavish ball, Nicolai answers gravely that their hosts invited him to lend their candles grace, and he came so someone in the hall remembers it is a Valkaran festival. If loyal to Thaddeus, she asks what loyalty costs and lets the matter drop. Nicolai fingers his Thyra chain. Insight DC 15 catches him waiting for her nod before speaking. Set `ball.bishopSecret` only if the heroes notice their private understanding.

**What they never give away.** Seraphina and the bishop stay in the ballroom with the party and do not lead anyone aside. Whatever the party says or rolls, neither admits to the Covenant, to working together in secret, or to any plan for the Key or what lies beneath the city. A good Insight roll shows a glance between them or a pause, never an admission. A bad roll of their own makes them guarded, not candid.

**A claim to hold the Key.** Seraphina lets the bluff pass. “And whose door would you open first?” She offers no price and never asks where it is. She volunteers that the governor keeps the watch payroll behind the best wards in the city and that soldiers with hungry children remember who pays them.

**Pace.** Seraphina asks her question about the widow once and gives the party room to answer and read Bishop Nicolai's body language without cutting off an active debate on a timer. Throughout this talk, two house guards still hold the ballroom service doors and no guest slips out yet. Once their exchange wraps up, a crystal chime rings from the stage as Lady Astrid (or the house steward if Astrid died) calls for quiet, and Seraphina and the bishop excuse themselves into the crowd (`a-distraction`). They keep to the far side of the hall among Valtor friends and are not approached again before the speech.

**Approaches (Talk / Sneak / Fight):** **Talk:** Press Seraphina Valtor and Bishop Nicolai on their hidden agendas (Insight or Persuasion DC 14) to win their cautious trust. **Sneak:** Stand near the alcove curtains (Stealth DC 13) to catch what they murmur to one another before approaching. **Fight:** Starting a fight with a Valtor noblewoman and a senior bishop ends the ball in scandal and brings the guards.

## Transitions

- To [[encounter:a-distraction]] once Seraphina and the bishop conclude their talk and excuse themselves as Lady Astrid calls the hall to quiet.
