---
moduleOrder: 6
sceneTitle: "Evening Falls"
sectionTitle: "Arrival At Kordavos"
objective: "Hear out the offer of work from Beric and Eamon."
id: "an-unsolicited-opportunity"
type: "encounter"
title: "An Unsolicited Opportunity"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "dragonbone-inn"
landmark: "kordavos/dragonbone-inn"
mode: "exploration"
lighting: "bright"
settableFlags: ["job.fee", "job.pierReport"]
loot:
  - on: leave
    copper: 1000
    when: { any: [{ flag: { id: "job.fee", equals: "accepted" } }, { flag: { id: "job.fee", equals: "raised" } }] }
  - on: leave
    copper: 1000
    when: { flag: "job.pierReport" }
variants:
  - when:
      flag: { id: "crate.reachedKordavos", equals: false }
    gmNotes: "**Crate Lost Upriver (active world state):** The river tug never reached Kordavos. Override the opening offer above: Beric says the tug never came in from upriver and hires the party to learn what became of it. The reward is the same."
  - when:
      all:
        - flag: { id: "crate.reachedKordavos", equals: false }
        - any:
            - flag: { id: "crate.custody", equals: "left-at-pier" }
            - flag: { id: "crate.custody", equals: "hidden-sunk" }
            - flag: { id: "crate.custody", equals: "hidden-ashore" }
    gmNotes: "**Men have gone for it (active world state):** The heroes left the crate at the hidden pier, and eight Blackthorn men went up the river for it at dusk. Beric has heard only that the people he works for sent men up the Mordava tonight. Told where the crate lies, he says so, grunts that they may have it by morning, and still wants the work done: see that it comes in, and find where it is put and who holds it. Eamon agrees. Neither asks a hero to fetch it."
  - when:
      flag: "cargo.menBeaten"
    gmNotes: "The men who went up at dusk are a second lot. Beric has heard that the first eight met trouble at the pier, and that the house wants to know who from. He does not suspect the heroes. Told that it was them, he goes very quiet, and then pours them a drink."
hotspots:
  - id: "backroomDoor"
    kind: "place"
    label: "Backroom Doorway"
    prompt: "Follow Beric and Eamon through the backroom doorway to talk privately"
    note: "The narrow oak doorway east of the bar leading to a quiet, dim backroom out of earshot of the common room."
    at: [4.1, -5.15]
    radius: 1.1
    height: 2.2
  - id: "backroom"
    kind: "place"
    label: "Backroom Table"
    prompt: "Take a seat at the sturdy table in the dim backroom"
    note: "A lantern-lit oak table with mismatched chairs in the private backroom behind the bar, where Beric and Eamon explain the missing crate."
    at: [5.0, -7.0]
    radius: 1.5
    height: 1.6
  - id: "bar"
    kind: "prop"
    label: "The Bar"
    prompt: "Glance toward Bram at the bar or fetch another round"
    note: "Bram tends the bar across the common room; ale is 2 copper, beds 2 silver a head."
    at: [-0.4, -3.25]
    radius: 2.0
    height: 1.5
  - id: "darkCorner"
    kind: "place"
    label: "Dark Corner Booth"
    prompt: "Check whether the hooded figures in the dark corner are eavesdropping"
    note: "Two hooded dockside regulars still nursing mugs in the far corner, keeping their heads down and staying out of the talk."
    at: [-5.4, -4.0]
    radius: 1.4
    height: 1.6
  - id: "hearth"
    kind: "prop"
    label: "Hearth & Dragon Skull"
    prompt: "Look across the common room toward the hearth and dragon skull"
    note: "The great stone hearth burning low under the mounted dragon skull, throwing long late-evening shadows."
    at: [-6.1, -0.5]
    radius: 1.5
    height: 3.1
  - id: "stairs"
    kind: "exit"
    label: "Upstairs to Bed"
    prompt: "Wrap up the meeting and head upstairs to the guest rooms for the night"
    note: "Timber stairs up to the inn's guest rooms; once the party accepts or refuses Beric and Eamon's offer, heading upstairs closes the first night."
    to: "morning-at-the-dragonbone"
    at: [6.45, 0.4]
    radius: 1.3
    height: 2.2
  - id: "frontDoor"
    kind: "place"
    label: "Front Door"
    prompt: "Check the front door to see if anyone followed Beric and Eamon in"
    note: "The heavy oak front door of the inn, shut tight against the quiet late-evening street."
    at: [0.6, 5.0]
    radius: 1.2
    height: 2.3
npcs:
  - id: "beric"
    side: "none"
    proactive: true
    behavior: "Gruff but respectful, with a no-nonsense attitude. Loyal to his town and friends. Knows only the facts in the scene's notes about the crate, and says so."
    limits:
      - "Never names his employer; when asked who is behind the job says he was not told, never that he cannot tell."
  - id: "eamon"
    side: "none"
    proactive: true
    behavior: "Intelligent and curious, with a calm demeanor. Often lost in thought or poring over ancient texts. Joins Beric in the backroom to deliver his half of the crate offer, and keeps to the crate facts and reward in the scene's notes."
    limits:
      - "Never changes a reward number, never says what is in the crate or whom he serves, and when asked who is behind the job says they were not told — never says he cannot name them or knows and will not tell."
      - "Never sits in silence waiting for a decision once the offer is made: if no new question was asked aloud, asks straight out for a plain yes or no."
      - "Once the heroes are in the backroom, Eamon is already seated or standing at the backroom table — never narrate him standing at the doorway or stepping into the backroom again."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726093207477"
---

## Intro

Evening at the Dragonbone Inn. Two locals eye the adventurers: Beric, a scarred dockworker, and Eamon, a scholar.

{speaker: Beric Sonacus, delivery: gruff but respectful} Ye seem quite an assorted lot. We could use folks of varied talents like you.

{actor: Eamon Vellis} Eamon adjusts his spectacles.

{speaker: Eamon Vellis} Indeed, we have matters that require the expertise of seasoned adventurers. Perhaps we could discuss this privately?

## GM Notes

**The meeting.** Once the party agrees to talk — or heads through the backroom doorway (`backroomDoor`) to the backroom table (`backroom`) — Beric and Eamon lead them into the dim backroom with a sturdy table and mismatched chairs. If a hero's beat already describes following Beric and Eamon into the backroom, treat Beric and Eamon as already inside the backroom with them (never narrate either man crossing the common room afterward). Once in the backroom, both men stay there until the offer is answered. Then both leave the inn for good before the scene ends. They do not go back to the common room to speak to a hero who stayed behind. The door stands open and the corner table is a few steps away, so that hero hears them and is heard, and may answer from there. There the two make their offer in these lines, each said once. Neither talks about the job in the common room. Asked about it there, Beric and Eamon both say only that it wants a quieter room. If the whole company will not leave the table, the two sit down, lower their voices and make the offer there instead.

Beric, low: "We've got a situation. A crate came down the Mordava on a river tug this morning, at first light. It never showed up at the main warehouse. The people I work for ain't pleased."

Eamon: "It holds old pieces, the kind that cause a stir in the wrong hands. Find where it went and tell us. Quietly. And do not open it."

**What they know.** These facts do not change. Beyond them, Beric and Eamon say they do not know.
- One crate, iron-banded oak hung with chain, the size of a cart bed. It takes four strong men or a cart to move.
- It came down the Mordava on a river tug at first light this morning and was unloaded at the river pier.
- The main receiving book has no entry. They assumed it would go there. The pier hands say men with the right papers carted it off.
- They do not know who moved it or where it is now.
- Asked who sent it or whose warehouse it was bound for, they say they were not told. Asked what is inside, Eamon says "old pieces" and no more. They never say they know a thing and will not tell it.
- The Silver Serpent Tavern by the docks is where dockhands drink and talk. Start there.

**The reward.** Ten gold to the company now as earnest if they accept. Two hundred gold to the company when they bring word of where the crate is. They need not move it. Once, for a Persuasion check of DC 15, Eamon raises it to three hundred. They never pay coin just for a hearing, nor cover the party's beds; Beric already paid Bram a few copper for the quiet backroom.

**Who they are.**
- **Beric Sonacus** works the river pier and knows the rough side of Kordavos. He speaks bluntly.
- **Eamon Vellis** is a half-elf scholar, refined and calculating.
- **Secret:** Both work for the Blackthorns, and neither will say so. The Blackthorns hired Eamon to prove the crate's contents genuine a second time once it reached the city, before Lord Thaddeus put it on display. Eamon knows the crate holds a carved stone seat of Old Valkara, and keeps it to himself. No roll makes him say it. A Persuasion or Insight check of DC 15 gets only "old Valkaran pieces, and valuable." Thaddeus kept the true destination off the main books. They suspect an inside theft and hire outsiders. Only if shown the pier tally do they learn Warehouse 14 was the intended destination. They still need confirmation of delivery. If the tug never came, replace every claim of unloading with the missed arrival. Asked outright, they deny any tie to the Blackthorns. Insight DC 15 shows Beric means a noble house when he says "the people I work for."
- **A hero who was at the pier.** A hero who played Covert Cargo was at the Mordava pier. That hero knows this crate, and Beric and Eamon do not know it. A hero who tells them what they saw there, the tug, the Blackthorn men and the elves, earns ten gold more on the spot for the company (set `job.pierReport` true once). Told that the arcanist at the pier lived, or meeting her, Eamon goes pale: he was told she was paid and gone. He says nothing more of it.
- **A hero who rode in on the tug.** That hero alone saw the crate go into the shed marked 14, and a tall man with a jagged scar set to guard it. Never say so for them, or hint that one of the company knows. Told of it, the two men believe it, and it earns the ten gold for a pier report. It does not earn the fee: that was at first light, and Eamon wants to know that the crate is still there, who holds it, and what is written of it. Beric says to start at the docks, then, and not at the tavern.

**Bram's prices** from the common room still stand: a bed 2 silver a head with supper and breakfast, ale 2 copper. He does not haggle, and slides back short coin with the price said again.

**Terms.** Record `job.fee` as `accepted` for 200 gold or `raised` for 300 on the successful negotiation if the company accepts. Record `declined` for refusal, or when the night ends with no answer. The ten gold earnest is extra. Tell them to report the fate of the crate to Eamon at the Festival's closing ball, where he will settle the account. Asked for an invitation pass or written token to get into the closing ball, Eamon says plainly that he carries no guest invitations to hand out — do the work at the docks and either earn notice for a card or send word through a servant at the manor gate. The company need only establish what happened, even if the crate never reached town.

**Ending the night.** This scene closes the first day. Give the party space to question Beric and Eamon, haggle the fee, or share a pier report without forcing an automatic refusal on a timer. Put no deadline on it: no closing inn, last bell or packing up while the offer waits on an answer. Only an answer said aloud to the two men, or a hand shaken, accepts or refuses. One hero's yes or no said aloud answers for the company, unless another hero speaks against it before the round ends. The two men do not ask each hero in turn. Heroes who whisper to each other that they lean toward it have not answered: the scene goes on, and no one takes their hand or their gold for them.

**Asking for the answer.** Beric and Eamon want a yes or a no, and they do not sit in silence for it. Once they have made the offer and told what they know, Eamon asks the company straight out: will they take the work, yes or no? He asks no later than the first round with no new question for them. Whispers, music and long looks at the purse are not questions. If he has asked, and a whole round then passes with no question and no answer aloud, the answer is put off for good, as below.

**What shows.** The purse is plain leather with no mark or crest. Neither man wears a weapon, badge, seal or paper — Eamon carries no loose notes, ledger, or dossier on him (if a hero tries to pickpocket papers from him, there are none to take, and a caught reach earns a cool warning). The hooded pair in the corner play cards and listen to no one. A hero who looks is told so once. Outside the front door, the late-evening street is quiet with no lookouts or anyone watching the inn. Eamon's fingers are ink stained and Beric's hands are rope scarred, as their trades would have them. The room has the one door and no window.

**An answer put off.** Heroes who tell the two men they will decide later, look at the docks first or sleep on it have put it off, and so have heroes who say good night or go up to bed. The first time, Eamon asks once for a plain yes or no. If the next thing they do is put it off again, or any of them goes to bed or sets out, the night ends at that round's end with no answer: Eamon takes back the ten gold, says without rancor that he will find other help, and both men leave. Record `declined`. The scene does not wait on them any longer.

**The night itself.** Once the heroes accept or refuse the offer, or put it off for good, Beric and Eamon leave with the earnest left on the table if accepted, Bram calls the last bell, and the heroes sleep through the night. Heroes who set out for the docks that same night do go. Tell it in a sentence or two at the round's end: they walk down to the river, find the Silver Serpent shuttered for the night and no one about to ask, and come back to beds at the inn. They learn nothing there. Never say they changed their minds or stayed in.

**Approaches (Talk / Sneak / Fight):** **Talk:** Haggle with Beric and Eamon for pay, details on Joran's disappearance, or assurances of safety (Persuasion or Insight DC 13). **Sneak:** Slip out of the taproom unseen (Stealth DC 12) or eavesdrop from the next booth to hear them confer quietly before deciding. **Fight:** Starting a tavern brawl inside the Dragonbone Inn draws Bram and the watch; Beric and Eamon withdraw and leave the party without their backing.

## Transitions

- To [[encounter:morning-at-the-dragonbone]] when the heroes have accepted or refused Beric and Eamon's offer, or put off the answer for good, and turn in for the night at the inn, or set out for the docks that night and come back to it.
