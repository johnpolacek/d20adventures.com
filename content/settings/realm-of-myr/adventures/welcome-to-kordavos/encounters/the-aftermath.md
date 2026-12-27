---
moduleOrder: 13
sceneTitle: "The Docks"
sectionTitle: "The Investigation"
objective: "Find out how the cage was sabotaged on the docks."
id: "the-aftermath"
type: "encounter"
level: 3
title: "The Aftermath"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "the-quay"
landmark: "kordavos/the-quay"
mode: "exploration"
revive: true
lighting: "sunlight"
settableFlags: ["drake.astridImpressed"]
factionEffects: ["house-blackthorn"]
hotspots:
  - id: "deck"
    kind: "prop"
    label: "Melted Drake Cage"
    prompt: "Climb aboard the ship's deck to inspect the acid-melted cage bars"
    note: "Alchemist's acid melted the steel bars from outside — unmistakable sabotage rather than an accident."
    at: [14.5, -6.2]
    radius: 2.2
    height: 2.0
  - id: "cargo"
    kind: "prop"
    label: "Shattered Crates"
    prompt: "Look through the splintered cargo crates strewn across the quay"
    note: "Wrecked elven trade crates; if the party still carries the Warehouse 14 lockbox, Astrid notices the Blackthorn seal."
    at: [12.6, 7.0]
    radius: 2.0
    height: 1.6
  - id: "gangway"
    kind: "place"
    label: "Ship Gangway"
    prompt: "Check the gangway for any sign of who boarded the ship before the drake broke loose"
    note: "The elven crew spent the night ashore and left the hold barred; no saboteur remains on deck."
    at: [6.0, 0.9]
    radius: 2.0
    height: 1.8
variants:
  - when: { dead: "astrid-blackthorn" }
    gmNotes: "Astrid is dead. Petra shows the party the melted bars and openly volunteers the whispers of a Covenant in the Lower Districts even if no hero has offered yet. Dock hands summon the watch."
    intro: "Petra points to the cage. Acid has eaten through the bars. Dock hands cover Lady Astrid Blackthorn’s body."
npcs:
  - id: "astrid-blackthorn"
    side: "none"
    behavior: "Composed and noble again after the fight. Steps back down to the foot of the gangway on the quay after inspecting the cage in the intro. Grateful to the party, quietly furious at the sabotage, and sizing up how useful they could be."
  - id: "petra-velan"
    side: "none"
    behavior: "Blunt dock hand with a limp and a pipe. Shows anyone who asks the melted cage and says plainly what she saw."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726360716968"
---

## Intro

The dust settles over shattered crates and torn sails. Dockworkers creep from hiding.

{actor: astrid-blackthorn, gesture: nod} The ranger sheathes her blade, wipes soot from her cheek, and gives a stiff nod. Up close she is plainly noble.

{speaker: astrid-blackthorn, delivery: her poise returning} I am Lady Astrid Blackthorn. It seems I am in your debt. Few in this city would run toward a drake while everyone else ran away. Well met.

{actor: petra-velan} A dockworker named Petra calls from the ship’s deck.

{speaker: petra-velan, to: astrid-blackthorn, delivery: shouting} Astrid! Look at the cage! It wasn’t the beast! This was sabotage!

{actor: astrid-blackthorn} Astrid climbs aboard to inspect the cage’s melted steel.

{speaker: astrid-blackthorn, delivery: muttering} Acid. Someone wanted this creature loose. Someone wanted chaos for my family.

{actor: astrid-blackthorn} She turns to the adventurers.

{speaker: astrid-blackthorn} There is more at play here than simple theft.

## GM Notes

Astrid is impressed and sees the players as useful tools or allies. She will ask what they were doing at the docks. 

**Information to share:**
- If they mention the missing shipment or the initials **"T.B."** on the Warehouse 14 manifest, she acknowledges plainly that `T.B.` is her brother, Lord Thaddeus Blackthorn, and confirms it was a Blackthorn delivery of "cultural artifacts." Where the pieces came from and who bought them is Thaddeus's business, she says, and she says no more of it. Asked where to find Thaddeus, she says her brother keeps to Blackthorn Manor preparing for the masquerade ball and does not take unannounced visitors at the docks; she arranges no private meeting with him.
- If they mention Silverhand, her jaw tightens. "The Raskovs are scavengers, but they usually aren't this bold."
- She knows Mikhail’s son Joran by sight. She lies without hesitation. "Joran Antonov? Never heard the name." Insight DC 15 catches her looking at the speaker’s hands before she answers. Even pressed she sticks to it. Never give away the reason here.
- She suspects a third party is trying to drive a wedge between the Blackthorns and their elven allies.
- No one saw who poured the acid. The elven crew spent the night ashore at the festival and left the hold barred. The cage key never left the captain's belt. The saboteur is not found here. The acid was plain alchemist's acid. Detect Magic finds nothing on the cage, and no spell or check traces who poured it.
- If the heroes carried the lockbox out of Warehouse 14 unopened, it opens with the key left in its lock, no roll. Inside are the manifest and the map from Warehouse 14's notes. Astrid sees the manifest and asks for it as Blackthorn property. She does not take it by force.
- Asked about the Lady who tried to buy a look inside the shed, she names Lady Yvanna Raskov, who runs the counting houses. "Her clerks have longer fingers than her thieves." Astrid did not divert the crate.
- Asked who knew the drake was aboard, she says half the quay watched the cage loaded, and names no one.
- If the heroes offer to hunt the saboteur, she always accepts, whatever else was said, and points them to the whispers of a Covenant in the Lower Districts.
- If pickpocketed or searched on the quay, Astrid carries only a handful of loose coin in her belt pouch (no key, letter, or Blackthorn seal); her sealed masquerade invitation sits tucked inside her breastplate and cannot be lifted early before `an-invitation`.

**On the quay.** A pair of men in the crowd are already asking, word for word, “How many of our children will they risk for a trick at a rich man's party?” If challenged they slip away. If pickpocketed or searched, they carry only a handful of loose copper coins — no written orders, token, or seal naming a paymaster. Petra points out that the ranger stayed to protect the dockhands. Let the heroes weigh both things.

**Pace.** Give the party room to inspect the melted cage, question Astrid and Petra, and open the Warehouse 14 lockbox if carried before cutting the scene. Once their questions wrap up or they move to leave the docks, Astrid draws out her invitation (or a Blackthorn steward steps up if Astrid died) and the scene shifts to `an-invitation`. A hero who refuses Astrid or the invitation here is answered in the next scene.

**Approaches (Talk / Sneak / Fight):** **Talk:** Question Lady Astrid and Petra Velan plainly about the sabotage and who ordered the crate onto Kordavos's docks. **Sneak:** Hang back among the shattered timbers (Stealth DC 12) to pocket a splintered shipping seal before stepping into the lantern light. **Fight:** The dock crisis is over and watch patrols are arriving; picking a fight with Astrid or Petra destroys a crucial ally.

## Transitions

- To [[encounter:an-invitation]] when the party finishes questioning Astrid and Petra (or begins to leave the docks) and Astrid decides to extend her masquerade invitation.