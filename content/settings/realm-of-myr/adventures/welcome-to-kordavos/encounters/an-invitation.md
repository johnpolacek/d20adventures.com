---
moduleOrder: 14
sceneTitle: "The Docks"
sectionTitle: "The Investigation"
objective: "Weigh Lady Astrid’s invitation and her request to learn about the Covenant."
id: "an-invitation"
type: "encounter"
title: "An Invitation"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "the-quay"
landmark: "kordavos/the-quay"
roundBudget: 1
mode: "exploration"
lighting: "sunlight"
factionEffects: ["house-blackthorn"]
hotspots:
  - id: "quay"
    kind: "place"
    label: "Blackthorn Crest"
    prompt: "Examine the black-wax Blackthorn invitation Astrid offers"
    note: "Grants admission to the Blackthorn Masquerade Ball on the final night of the Harvest Festival."
    at: [1.0, 8.0]
    radius: 2.0
    height: 1.8
  - id: "street"
    kind: "exit"
    label: "Toward the Lower Districts"
    prompt: "Take Astrid's lead and head off the quay into the Lower Districts"
    note: "Follows the trail of Silverhand and the whispered Covenant into the Lower Districts."
    to: "welcome-to-the-lower-districts"
    at: [10.5, 21.0]
    radius: 2.4
    height: 2.2
npcs:
  - id: "astrid-blackthorn"
    retreatOnDefeat: true
    side: "none"
    behavior: "Gracious but calculating. Gives the invitation and asks the party to learn what the Lower Districts whisper about the Covenant."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726361535587"
---

## Intro

{actor: astrid-blackthorn} Astrid draws a small envelope sealed with black wax and the Blackthorn crest.

{speaker: astrid-blackthorn} You have proven yourselves capable and, more importantly, brave. My family hosts a Masquerade Ball at our estate tomorrow evening, for the 'elite' of Kordavos. I believe your presence would be useful, and perhaps rewarding for you.

{actor: astrid-blackthorn, object: letter} She hands over the invitation.

{speaker: astrid-blackthorn} A token of my gratitude, and an opportunity. Rumor speaks of a 'Covenant' in the Lower Districts, and I suspect they are tied to the sabotage here. While we prepare for the ball, perhaps your... unique talents could learn what the common folk whisper in the shadows.

{actor: astrid-blackthorn, gesture: nod} She nods.

{speaker: astrid-blackthorn} Come to the mansion at sunset on the festival's final day. Until then, stay sharp. Kordavos is rarely this loud without a reason.

## GM Notes

This marks the end of the initial investigation. The players now have a goal (The Masquerade) but also a lead (The Lower Districts/Covenant). This is the perfect time for the players to head toward the Black Market to follow up on the Silverhand lead.

**What Astrid knows.** Of the Covenant, only the whispers: cowled folk, the Lower Districts, and the sabotage. She does not know where they meet. She asks outsiders because no one in the Lower Districts talks to a Blackthorn.

**If Astrid died at the docks.** If Astrid Blackthorn is dead (from fighting the Forest Drake), never narrate her alive or speaking here. Instead, a solemn Blackthorn steward in dark livery approaches the party on the quay, presents Thaddeus Blackthorn's black-wax Masquerade Ball invitation in gratitude for their stand on the docks, and asks them quietly to learn what the Lower Districts whisper about the "Covenant" before the festival's final evening.

**Pace.** One round. Close the scene at its end, with the party setting off into the city together.

**A hero who refuses.** Astrid does not argue. She leaves the invitation with another hero, or tucks it into a crate by the hero who refused, and says the door stands open until the ball. Refusing takes nothing else away.

**The lockbox.** If the heroes carry the lockbox from Warehouse 14 still shut, it opens with the key left in its lock, no roll. It holds the manifest and the map from Warehouse 14's notes. Astrid asks for the manifest as Blackthorn property and does not take it by force.

**Approaches (Talk / Sneak / Fight):** **Talk:** Negotiate terms, ask probing questions about the Covenant, or press Lady Astrid on her brother's motives (Insight or Persuasion DC 13). **Sneak:** Hang back along the dockside shadows (Stealth DC 13) to watch who accompanies Astrid before stepping out. **Fight:** Lady Astrid is guarded and holds the party's best lead; picking a fight here burns her patronage and drives the party into the Lower Districts alone.

## Transitions

- To [[encounter:welcome-to-the-lower-districts]] when the players head into the city to follow the trail of Silverhand or the Covenant, or the first round ends.