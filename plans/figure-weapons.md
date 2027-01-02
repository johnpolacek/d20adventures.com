# Figure weapons

Does each figure show the weapons its story gives it? Audited 2027-01-01: 109 figures in 132 cast places, over Covert Cargo, The Midnight Summons, Welcome to Kordavos and the skirmishes. The Road to Kordavos is deprecated and was left out.

Read from the code, the sheets, the scene text, each figure's `gear` and its pictures. Nothing was watched in play, so see a fault on the stage before mending it.

**Status:** mended 2027-01-01. Every figure below was seen on the stage at rest, drawn, striking and put away. Looks only: attacks, damage and roll names are as they were. Nothing was made again or paid for.

Who is armed with what is in `packages/stage/src/figures/kits.ts`. How to add one: [what each figure is armed with](../asset-library/README.md#what-each-figure-is-armed-with). The tables further down are the audit as it stood.

## Mended

Engine

- [x] A drawn weapon leaves the belt. The six one-skin figures had theirs cut free with `asset-library/pipeline/part-gear.ts`.
- [x] NPCs have their weapons loaded at all times, bystanders too.
- [x] A figure’s own weapon wins over its stat block.

Covert Cargo

- [x] Reinhard: mace on his belt. His crossbow stays off him.
- [x] Silas: sheathed shortsword. Hand crossbow in hand in The Fake.
- [x] Aelar: sheathed shortsword.
- [x] Elven Fighter: spear and shield, no sword.

Fighters in Kordavos and the skirmishes

- [x] Cowl Cultist: long knife, torch kept.
- [x] Cowl Zealot: black short sword.
- [x] Covenant Assassin: curved dagger.
- [x] Covenant Rogue: knife, then hand crossbow.
- [x] Astrid Blackthorn: curved sword in a curved scabbard.
- [x] Warehouse thugs, all three: maces at the belt.
- [x] Alaric: sword sheathed until he draws.
- [x] Ancient Undead Archer: bow first, sword sheathed, no shield.

Bystanders

- [x] Varchk: heavy mace.
- [x] City watch in Clan Conflict: cudgels.
- [x] Captain Toma Kral: cudgel and longsword, both at his belt.
- [x] Sister Mira: mace and wooden shield.
- [x] Blackthorn Guard: halberd.
- [x] Door Guard: sword.
- [x] Garrick: long dagger.
- [x] Silverhand: rapier.
- [x] Cowled Rogue and Cowled Assassin: longbow.
- [x] Rae the Scarred: knife.
- [x] Elaraen: rapier and dagger.
- [x] Borina: gnarled staff. She is seated, so a low swing passes through her skirt.

Heroes

- [x] Milos: walking staff.
- [x] Branka: round shield, no sword. A spare hammer stays at her back.
- [x] Poppen: two daggers. The second was already there, behind his right hip.
- [x] Thalbern and Garlan: the sword leaves the scabbard.

Left for John to decide

- [x] Six crossbow guards in the auction scenes, in the Raskov guard’s figure. They hold loaded light crossbows, with a club at the belt.
- [x] A figure of his own for Captain Kral, made by the free extras method: bald, with a big grey moustache and a sheepskin collar.
- [x] The painted cards of Silas and Reinhard, repainted through Codex: a mace on Reinhard's belt, a sheathed shortsword on Silas's, hands empty.

## Faults in the engine

1. **A weapon on the belt stays there when drawn.** `packages/stage/src/figures/modelled.ts` hides only what is modelled in a hand, and a bow on the back. When Barok strikes, he has a mace in hand and the same mace on his hip.
   - The extras' gear is a separate piece (`gear-<name>`), so it can be hidden.
   - The Hi3D figures are one skin, so theirs cannot: Thalbern, Branka, Garlan, Aelar, Elven Fighter, Poppen.
2. **Before a fight an NPC has no weapons loaded.** `stage-play.tsx` calls `blockEquipment` only in combat, and never for a bystander (`side: "none"`), and a story's `ready` is only `bow`, `blade` or `away`. So a mace drawn in talk shows as a sword. Milos and Branka get round it with `swingWeapon` in `figure.json`, which allows only a warhammer or a quarterstaff.
3. **In a fight the stat block picks the weapon.** `blockEquipment` takes the first attack named there, whatever the figure wears or the text says. Most of the wrong weapons below come from this.

## Wrong in a fight

These fight as foes or beside the party, so players see it.

| Who | Text | On the figure | In hand in a fight |
|---|---|---|---|
| Cowl Cultist | torch and long knife | torch and knife | sickle |
| Cowl Zealot | black-bladed short sword | sword | sickle |
| Astrid Blackthorn | curved blade, bow | curved sword, bow | straight shortsword |
| Covenant Assassin | poisoned blade | curved dagger | shortsword |
| Covenant Rogue, Crossbowman | short blade, hand crossbow | knife | shortsword |
| Second and third warehouse thugs | maces | drawn swords | the swords, since only the first thug is a character |

## Wrong only if they strike

These are bystanders in every scene. They take no part in a fight, so the wrong weapon shows only when the story has one of them attack.

| Who | Text | On the figure | Stat block strikes with |
|---|---|---|---|
| Blackthorn Guard | longsword at the hip, halberd | both | spear |
| Door Guard | none | sword | spear |
| Garrick | long dagger in his belt | sheathed short sword | mace |
| Silverhand | none | rapier | scimitar |
| Cowled Rogue, Cowled Assassin | arrows in The Ambush, a crossbow on the Rogue's sheet | bow and quiver | shortsword, hand crossbow |
| Rae the Scarred | none | knife | spear |
| Elaraen | rapier, dagger | nothing | shortsword |
| Borina | gnarled staff | nothing | mace |

## Wrong before a fight

| Who | Text | On the figure |
|---|---|---|
| Reinhard | mace at his belt | bare belt |
| Silas | poisoned shortsword, and in The Fake a hand crossbow aimed at Aelar | small thigh sheath, empty hands |
| Varchk | heavy mace, never a blade | curved sword |
| Warehouse thugs | maces under their coats | drawn swords |
| Alaric | hand goes to his weapon | sword already drawn |
| Astrid | sheathes her blade in The Aftermath | sword always drawn, no scabbard |
| City watch | cudgels in Clan Conflict | nothing |
| Captain Toma Kral | cudgel and longsword, dented breastplate, blue-grey cloak | longsword only, in Garlan's figure and armour until 2027-01-01 |
| Milos | walking staff | nothing, and no `holds` in his brief |
| Sister Mira | mace and wooden shield | staff |
| Branka | warhammer and round shield | warhammer and a sword she does not own, no shield |
| Aelar | shortsword | bare dagger |
| Elven Fighter | spear and shield | both, and a sword he does not own |
| Ancient Undead Archer | bow first, then sword | sword and shield |
| Poppen | two daggers, sling | one dagger |

Six crossbow guards are told of in the auction scenes. None were on the stage, only two Raskov guards with clubs. Six have stood along the walls since 2027-01-01.

## Right

- Thalbern, Lyra and Wollandora.
- Barok and Larya, but for the belt fault.
- The clans' followers and the Raskov guards.
- Thaddeus, who is meant to look unarmed, and Vera, who holds up a dagger to sell.
- The beasts, and everyone else, who the text gives no weapon.

## Not faults

- Crossbows kept out of sight: Reinhard's is aboard the tug and Silas's is under his coat.
- A stock figure wears the gear it was made with, whatever the player's sheet says.
- A few with no weapon in the text take one from their stat block if they strike: Tor Marros, Beric, Finn, Bishop Nicolai, Sister Danica.

## Old pictures

The painted cards of Silas and Reinhard match their sheets since 1 January 2027. The other cards were not checked. Covert Cargo's cover brief in `scripts/adventure-covers.ts` still gives Reinhard a longsword and Silas a dagger.
