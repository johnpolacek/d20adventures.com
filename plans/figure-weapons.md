# Figure weapons

Does each figure show the weapons its story gives it? Audited 2027-01-01: 109 figures in 132 cast places, over Covert Cargo, The Midnight Summons, Welcome to Kordavos and the skirmishes. The Road to Kordavos is deprecated and was left out.

Read from the code, the sheets, the scene text, each figure's `gear` and its pictures. Nothing was watched in play, so see a fault on the stage before mending it.

**Status:** audit only. Nothing is mended.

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
| Captain Toma Kral | cudgel and longsword, dented breastplate, blue-grey cloak | longsword only, in Garlan's figure and armour |
| Milos | walking staff | nothing, and no `holds` in his brief |
| Sister Mira | mace and wooden shield | staff |
| Branka | warhammer and round shield | warhammer and a sword she does not own, no shield |
| Aelar | shortsword | bare dagger |
| Elven Fighter | spear and shield | both, and a sword he does not own |
| Ancient Undead Archer | bow first, then sword | sword and shield |
| Poppen | two daggers, sling | one dagger |

Six crossbow guards are told of in the auction scenes. None are on the stage, only two Raskov guards with clubs.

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

The painted cards of Silas (two daggers) and Reinhard (a sword) no longer match their sheets. The other cards were not checked.
