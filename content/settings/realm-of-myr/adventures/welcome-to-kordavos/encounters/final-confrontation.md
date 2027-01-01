---
moduleOrder: 46
sceneTitle: "The Inner Sanctum"
sectionTitle: "The Covenant of The Cowl"
objective: "Decide who leaves with the Key. Joran, House Blackthorn, the Church or your company."
id: "final-confrontation"
type: "encounter"
title: "Final Confrontation"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "the-forgotten-temple"
landmark: "kordavos/forgotten-temple"
mode: "exploration"
lighting: "dim"
settableFlags: ["ilmarin.bearer"]
transitionRules:
  - to: "the-dust-settles"
    requires:
      alive: "sister-danica"
factionEffects: ["house-blackthorn", "house-valtor"]
hotspots:
  - id: "altar"
    kind: "prop"
    label: "Valkaran Sanctuary Altar"
    prompt: "Step toward the ancient Valkaran altar where Joran holds the Key of Ilmarin"
    note: "For a sworn hearing of his father’s case and Sister Danica’s custody alone, Joran will lay the Key here. Taking it for yourself breaks the truce."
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
      flag: "mansion.mikhail"
    gmNotes: "Joran recognizes the last drawing if shown. He knows where the deeds lie, but cannot explain the six seals. The journal shows motive alone."
  - when:
      flag: { id: "mansion.foundJournal", equals: true }
    gmNotes: "**Thaddeus's Black-Leather Ledger Recovered (active world state):** The party recovered Thaddeus's study ledger detailing his relic purchases from the Circle of Faelendar (the Key of Ilmarin and the Oath Stone). It proves illicit relic trade, not Mikhail's murder."
  - when:
      flag: { id: "mansion.foundArchives", equals: true }
    gmNotes: "**Drakovan Cellar Archives Recovered (active world state):** The party uncovered the old Drakovan records behind the wine cellar vault showing forged land deeds and corrupt dealings before the house took the Blackthorn name. These corroborate Mikhail's motives, though they do not prove murder on their own."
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
  - when: { dead: "sister-danica" }
    gmNotes: "Danica has died. Neither faction trusts Nicolai. They cannot agree to Church custody and The Dust Settles is unavailable."
  - when:
      dead: "astrid-blackthorn"
    gmNotes: "In a story where Astrid already fell, Eamon speaks for the surviving Blackthorn captains (voicing Astrid's stance to seal the vault for the governor rather than suffer rule by assassins). Joran can accuse but there is no confession. Do not revive her."
npcs:
  - id: "joran-antonov"
    side: "none"
    behavior: "Owns the assassination and accuses Astrid. Wants the watch payroll and his father's deeds. Defends the Key by force and fights to recover it from anyone who takes it, including from the altar."
    limits:
      - "No roll wins the Key by talk. Only the sworn Church truce permits a voluntary handover."
      - "Believes the killing was his own decision. Never claims Seraphina ordered it."
  - id: "astrid-blackthorn"
    side: "none"
    behavior: "Admits killing Mikhail on Thaddeus's orders. Demands the Key for the governor. Accepts Danica as custodian before blood is drawn. Otherwise attacks Joran or the hero keeping the Key."
    limits:
      - "Never denies the murder or repeats the lie from the docks."
  - id: "eamon"
    side: "none"
    behavior: "Backs House Blackthorn. Accepts Danica's custody. In a fight uses Hideous Laughter on the bearer, then Magic Missile against those protecting them. If Astrid falls he acts for the captains."
    limits:
      - "No talking or Persuasion roll ever persuades him to yield the Key to Joran or let the Covenant carry it through the arch unopposed: if the party backs Joran without a sworn Church truce for Sister Danica, Eamon fights (opening with Hideous Laughter on the bearer, then Magic Missile) until defeated or driven off."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726970504298"
---

## Intro

{actor: joran-antonov} A hooded man steps out from behind the altar. One hand wears a black glove. The other is bare, the fingertips stained with ink. He draws back his hood.

{speaker: astrid-blackthorn, delivery: gasping} Joran?

{actor: joran-antonov, object: key} In his bare hand lies a key of dark iron, worn smooth between the runes.

{speaker: joran-antonov} Joran Antonov. Elara's brother. Silverhand called me Lev. I took the Key off the quay.

{speaker: joran-antonov} I put the knife in Thaddeus tonight. He gave the order to kill my father.

{speaker: joran-antonov, to: astrid-blackthorn} Tell them who carried it out.

{speaker: astrid-blackthorn} I did. I gave him every chance to walk away. He knew what those deeds would do to this city.

## GM Notes

**Let them answer.** Give the party time to question both sides before anyone strikes. Joran is the Covenant's Champion. On his first turn he names Seraphina Valtor as its leader. He speaks for himself about the killing. He slipped through the grate, took the priest stair, and came here to open a way to the treasury. He left the other glove in the garden. He waited because he wants witnesses to Astrid’s answer before he goes through the arch. Once the fight starts he has no reason to wait. Only now connect these identities. If told Elara searched for him, he asks if she is safe. He never told her what he meant to do.

**Responsibility.** Seraphina gave him access to his father's research, a cause, the household schedule and a way out. Her last words to him were “Your father believed truth alone would bring justice. I wish he had been right.” He insists the timing and the blade were his choice. No order, confession or roll settles what she intended. He knows the Covenant cut the drake loose to turn the docks against the Blackthorns. He calls it a risk worth taking. Astrid asks which dockhand volunteered. She admits she knows Joran and has known him by sight since before the quay. Only if a hero asked her about him earlier and she denied it does she own that lie, told to find out how much the party knew. If no hero asked, she told no such lie and speaks of none. She thought exposing the stolen lands would start a civil war. She hid Mikhail's book from her brother. His notes establish motive. Her admission establishes guilt. Joran's scrollcase contains his own copies of the surveys. He asks for his father's journal if the heroes have it.

**Stakes.** Make these clear before the choice. The Imperial vault pays the watch. Seraphina has captains ready to hold the gates for an old clans' council if Joran can guarantee their wages tonight. He also wants the original deeds from the royal archives beneath the treasury. The entrance lies buried behind later construction. The Key cannot clear rubble. Astrid will seal the vault for the governor and calls the alternative rule by assassins. The Key opens or seals any door, lock or ward its bearer touches with intent. It answers to anyone, without charges or attunement. It is no weapon. Spells treat it as plain iron: *Heat Metal* on the Key makes its holder drop it on a failed Constitution save. Nobody here knows why it was forged, what the six signs are, or who chiselled away the last line. Joran did not do it, and says so plainly the first time he is asked.

**Custody.** A successful talking roll wins time or an answer. No one talks Joran into giving the Key to a house or the party. Taking it requires a successful contested action, a spell that actually takes it, or defeating him and picking it up. Resolve every blow and grab with the rules. Track the bearer after each exchange. Never give the same Key to two people. If heroes split, follow the actual bearer and their declared allegiance. No help comes this deep.

**Church.** Whenever Sister Danica lives, the party can bring the Key into Church custody in **either** of two ways:
1. **Sworn truce:** Before lethal blood is drawn (including after a non-lethal snatch of the Key), a sworn promise to give Sister Danica custody and bring Mikhail's case to a public hearing — backed by Persuasion DC 15 or a priest's sworn oath — wins a pause from Astrid/Eamon and convinces Joran to stand down (no journal required). Once Astrid and Joran have both named these terms aloud themselves, a hero who swears to them needs no roll. An oath that leaves out the hearing is not enough: Joran asks for it before he moves. If Joran still holds the Key he lays it on the altar (`key-on-altar`); if a hero already snatched it and swears to deliver it straight to Sister Danica, Joran walks out peacefully beside them. If Nicolai's ties come up, Joran confirms his faction supports the Covenant, so Danica alone keeps the Key while the governor witnesses the agreement. Carrying it out for her under both sides' eyes completes the truce (`the-dust-settles`). If someone breaks the oath and pockets it for themselves, both sides fight for it at once.
2. **Post-combat handover:** Even if fighting breaks out and Joran (or Astrid/Eamon) falls or flees, if the party secures the Key after overcoming hostile opposition and explicitly chooses to deliver it into Sister Danica's safekeeping at the Old Grand Library — or insists on marching the Key, ledger, and surviving witnesses before the Imperial governor for a public hearing (Astrid or Eamon agrees that the governor will hear it only on neutral Church ground before Sister Danica at the Old Grand Library) — rather than giving it to a clan or fleeing as fugitives, honor that choice and transition cleanly to `the-dust-settles`! A pause or a promise alone never ends the scene — the party must actually carry the Key out for Danica.

**Getting clear takes a turn.** Whoever carries the Key, Eamon, Astrid and Joran included, passes the arch only by moving through it on their own turn. The end of a round never carries them out. While a rival can still act, even blinded or knocked down, that rival gets a turn to stop them first.

**Covenant.** If the party backs Joran, Astrid and Eamon fight to take the Key. Astrid uses her sword. Eamon opens with Hideous Laughter. Play the clash until they are driven off, defeated, or the Covenant bearer escapes through the arch. If Joran falls, a hero may still carry it for the council.

**Blackthorn.** Joran defends himself and the Key. A hero can subdue him or take it by force. If Astrid falls, Eamon receives it for the house, or the party may carry it to the surviving captains.

**Keep it.** Both factions resist. Even after a theft from the altar, Joran pursues and tries to recover it each round he can act. Astrid and Eamon likewise pursue, each side also trying to stop the other. Heroes can fight, flee, or seal the arch gate behind them with the Key. Only end when the bearer is safely away or all opposition is beaten. No automatic surrender after a timer. For a hero keeping it, set `ilmarin.bearer` to that living hero's exact character id before transitioning.

**Deaths.** No protection for Astrid here. Deaths stand. If the company falls, award the Key to the surviving side that secured it. Never narrate dead heroes escaping. The last choice is who actually gets the Key.

## Transitions

- To [[encounter:the-new-dawn]] when Joran or a bearer acting for the Covenant gets clear with the Key or overcomes the last opposition.
- To [[encounter:vengeance-of-the-blackthorn]] when Astrid, Eamon or a bearer acting for House Blackthorn secures the Key and ends the contest.
- To [[encounter:the-dust-settles]] whenever Sister Danica lives and the Key is carried out into her safekeeping for the Church — either by honoring a sworn truce or by delivering the Key to her after defeating or driving off hostile opposition.
- To [[encounter:the-fugitives]] when a surviving hero takes and keeps the Key for the company and escapes pursuit or defeats the opposition.
