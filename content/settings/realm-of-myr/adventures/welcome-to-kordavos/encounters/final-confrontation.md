---
moduleOrder: 46
sceneTitle: "The Inner Sanctum"
sectionTitle: "The Covenant of The Cowl"
objective: "Decide whether Joran, Astrid or no one should keep the Key of Ilmarin."
id: "final-confrontation"
type: "encounter"
title: "Final Confrontation"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "the-forgotten-temple"
landmark: "kordavos/forgotten-temple"
mode: "exploration"
lighting: "dim"
factionEffects: ["house-blackthorn", "house-valtor"]
hotspots:
  - id: "altar"
    kind: "prop"
    label: "Valkaran Sanctuary Altar"
    prompt: "Step toward the ancient Valkaran altar where Joran holds the Key of Ilmarin"
    note: "If the party swears to place the Key in the Church of Valkara's keeping (with proof of Mikhail's murder), Joran will lay the Key on this altar."
    at: [0.0, -14.2]
    radius: 2.0
    height: 1.8
  - id: "runes"
    kind: "prop"
    label: "Ancient Temple Runes"
    prompt: "Examine the Old Valkaran runes carved beside the sanctuary altar"
    note: "Old inscriptions of the First Clans and the Key of Ilmarin — which seals or opens any door, lock, or ward."
    at: [1.6, -15.4]
    radius: 1.6
    height: 1.8
variants:
  - when:
      flag: { id: "mansion.foundJournal", equals: true }
    gmNotes: "**Blackthorn Secrets Uncovered (active world state):** The party already holds documentary proof from the mansion (Thaddeus's ledger or the Drakovan archives). Joran seizes on it as undeniable proof of House Blackthorn's crimes, while Astrid cannot dismiss it as rumor."
  - when:
      factionMin: { id: "house-blackthorn", min: 15 }
    gmNotes: "**Trusted by House Blackthorn (active world state):** Astrid appeals to the party directly as proven allies of House Blackthorn, promising them high standing in Kordavos if they take the Key from Joran."
  - when:
      factionMin: { id: "house-valtor", min: 15 }
    gmNotes: "**Trusted by House Valtor (active world state):** Joran knows the party stood with the Valtors and the Wayfinders; he appeals to them directly to help break Blackthorn rule and restore the old clans."
  - when:
      flag: { id: "ball.bishopSecret", equals: true }
    gmNotes: "**Bishop Nicolai's Secret Known (active world state):** If the party mentions Bishop Nicolai's quiet link to Seraphina Valtor, Joran confirms the Wayfinders' traditionalist wing stands with the Covenant."
  - when:
      flag: { id: "silverhand.deal", equals: "allied" }
    gmNotes: "**Allied with Silverhand (active world state):** If the party mentions Silverhand's account of 'Lev' stealing the Key off the quay, Joran admits with a wry smile that he played the Raskovs to get the Key back into Valkaran hands."
  - when:
      dead: "astrid-blackthorn"
    intro: |
      {speaker: joran-antonov} I am the Champion of the Covenant of the Cowl. We answer to Seraphina Valtor and the old clans, and tonight we answered Thaddeus.

      {speaker: joran-antonov} Where is Astrid? House Blackthorn has stolen enough from this land. My father died for this truth, and I will see it restored.
    gmNotes: "**Astrid Blackthorn Died Earlier (active world state):** Astrid fell before reaching the sanctum and is not here. Joran addresses the party and Eamon directly; when told Astrid is dead, he says grimly that his father's killer has met her end. Eamon stands alone for House Blackthorn, shaken by Astrid's death: if the party sides with Joran, Eamon speaks up in grief and either contests the Key briefly or withdraws up the tunnel; if the party sides with House Blackthorn, Eamon receives the Key and carries it up to House Blackthorn's surviving captains."
npcs:
  - id: "joran-antonov"
    side: "none"
    behavior: "Defiant and certain, the Key of Ilmarin in hand. Accuses Astrid of his father's murder and urges the party to join the Covenant. Fights only if attacked, with a roll."
    limits:
      - "Never sets down or hands over the Key, whatever a talking roll gives, except to the Church as the notes allow."
      - "Never grabs or fights for the Key unless attacked."
  - id: "astrid-blackthorn"
    side: "none"
    behavior: "Shocked, then cold. Demands the Key and urges the party to stand with House Blackthorn. If the party sides with Joran, attacks him for the Key with her sword, with a roll each turn."
    limits:
      - "Knows she killed Mikhail on Thaddeus's order and never denies it."
  - id: "eamon"
    side: "none"
    behavior: "Stays near Astrid, wary of the Key's power. Speaks little. If the party sides with Joran, fights at Astrid's side with a roll each turn: Hideous Laughter on Joran, then Magic Missile at whoever guards him."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726970504298"
---

## Intro

{actor: joran-antonov} From the alcove behind the altar, a figure in Covenant robes steps into the torchlight, hood thrown back.

{speaker: astrid-blackthorn, to: joran-antonov, delivery: gasping} Joran?

{actor: astrid-blackthorn} Her sword dips.

{actor: joran-antonov, object: key} Joran Antonov stands tall, the missing Key of Ilmarin in his grasp.

{speaker: joran-antonov, to: astrid-blackthorn} I am the Champion of the Covenant of the Cowl. We answer to Seraphina Valtor and the old clans, and tonight we answered Thaddeus.

{speaker: joran-antonov, to: astrid-blackthorn} It ends today, Astrid. The Blackthorns have stolen enough from this land. My father died for this truth, and I will see it restored.

## GM Notes

The players must now choose between Joran's revolutionary cause, Astrid's imperial stability, or a neutral path mediated by the Church. Their choice will determine the aftermath of the adventure as outlined in the adventure summary.

**The truth Joran tells.** The Covenant of the Cowl is the hidden hand of the Valtor clan, and Seraphina Valtor leads it. Joran is its Champion. He said so in the intro and says it again plainly if asked.

**Mikhail's death.** Thaddeus ordered Mikhail Antonov killed, and Astrid did it with her own hand. Joran says so outright in his first turn. Astrid knows it is true and never denies it. Pressed, she answers coldly that she did what her house required. If the party carries Mikhail's journal from her quarters, it proves this, and shows she hid it even from Thaddeus. Joran knows the journal on sight and wants it back. If the party carries Joran's scrollcase from Elara, it holds Joran's own ciphered copies of his father's land-theft sketches and notes; Joran recognizes his scrollcase at once and asks the Wayfinders to keep it beside the journal as evidence.

Let the confrontation play out. Joran makes his case: his father Mikhail found the truth of the Drakovan crimes and was killed for it, and the Key belongs to Valkara, not to an Asterian house. The Key of Ilmarin seals or opens any door, lock or ward its bearer touches it to and wills, and nothing else: it is no weapon. It answers to any bearer, Valkaran or Asterian, and no one in this scene says otherwise. Drakovan was House Blackthorn's name before it courted the Asterians, and under it the house took Valkaran lands by forgery, blackmail and murder. Astrid makes hers: the Covenant murdered her brother tonight, and only the Margrave's order keeps the March from civil war. Either may offer the party a place at their side. If asked what the Covenant will do with the Key, Joran says Seraphina means to restore the old clans' council in Kordavos. No watch or help comes this deep, whatever is called for.

**Holding the Key.** When Joran actually lays the Key on the altar, record the settled scene fact `key-on-altar` and mark his hand empty. Clear that fact when someone picks it up. No Persuasion or Intimidation roll makes Joran give up the Key. A good roll wins a pause or an answer. The Key leaves his hand only by force, with a roll, or in one way by his consent: if the party swears to put it in the Church of Valkara's keeping and gives him Mikhail's journal or swears the Church will hear his father's proof, he lays it on the altar for the Wayfinders. When the party chooses the Church truce and Joran sets the Key on the altar, Astrid holds her blade still with cold fury and accepts the ceasefire rather than strike the Church; Eamon lowers his hands in quiet relief and agrees to the Church's custody. Once steel is drawn, Astrid is not talked down. A good roll makes her pause, never yield. If asked how he came by the Key, Joran tells it: he rode with Silverhand's crew as Lev and took the Key from the Blackthorn shipment on the quay. Neither backs down on their own, and if steel is drawn they fight each other as much as the party.

**Siding with Joran.** Astrid does not walk away. She and Eamon try to take the Key by force. Play a short fight with rolls, a round or two: Astrid attacks with her sword, Eamon casts Hideous Laughter on Joran and Magic Missile at his guards. Every spell and every blow lands only by its roll, never in narration alone. It ends when Astrid is beaten down or she and Eamon are driven off up the tunnel, and the Key stays with Joran. If Joran or the hero holding the Key gets through the archway into the tunnel, they do not follow, and the fight is over.

**Keeping the Key.** If the heroes take the Key for themselves, for neither house nor the Church, Astrid demands it once. If they still refuse, she and Eamon try to take it by force, as in the fight above, until they hold it or are beaten down or driven off. The fight lasts at most three rounds. If the heroes still hold the Key at the end of the third, or its holder gets through the archway into the tunnel, Astrid breaks off with a threat. Joran never grabs or fights for it. He asks them once to swear it goes to the Church, then lets it go. If the heroes walk out with it, the ending is The Dust Settles.

**If the party falls.** Heroes can die here. If every hero is dead, they stay dead and no one revives them. The fight goes on without them until one side stands alone, and the Key goes to whoever is left standing: Joran, or Astrid and Eamon.

If the heroes split, the ending follows the side of whoever holds the Key when the fight or the talk is over.

The scene ends when the adventurers make their choice plain, by word or by deed: helping Joran keep the Key, taking it from him for Astrid, or putting it beyond both of them.

## Transitions

- To [[encounter:the-new-dawn]] when the adventurers side with Joran and the Covenant, Astrid's attempt to take the Key by force has failed (or she is already dead or unable to intervene), and Joran or a hero standing with him carries the Key out for the Covenant and Valkara, or when every hero is dead and Joran is left standing with the Key.
- To [[encounter:vengeance-of-the-blackthorn]] when the adventurers side with Astrid and House Blackthorn, taking the Key from Joran or defeating him (if Astrid died earlier, Eamon receives the Key on House Blackthorn's behalf and carries it up to House Blackthorn's surviving captains), or when Astrid or Eamon takes the Key from heroes who kept it, or when every hero is dead and Astrid or Eamon is left standing with the Key.
- To [[encounter:the-dust-settles]] when the adventurers refuse both sides and give the Key to the Church of Valkara or put it out of either faction's reach.
