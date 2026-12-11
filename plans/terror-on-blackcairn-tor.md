# Terror on Blackcairn Tor, and the Saga of the Oath

The plan for the adventures after Welcome to Kordavos, in the March of Davos. Myr is our own version of Mystara. Each adventure takes the shape of a classic module, with our own names, places, people and history. Nothing is built yet. The Breadcrumb note m:199 points here, and this file is the one to keep current.

## The saga

Each adventure gains the heroes two or three levels. An encounter's `level` raises them partway through, and the adventure's end raises them to the next adventure's level (`packages/gm-core/src/sheet/milestone.ts`). Settled 2026-11-28: eight adventures.

1. Welcome to Kordavos, inspired by The Veiled Society. Built. Levels 2 to 5: 3 at The Aftermath, 4 at Entry to the Ball, 5 at The Hunt for the Assassin. The relics leave the elven vaults, and the heroes are caught in the clans' feud over the Key of Ilmarin.
2. The Kingsgrave Siege, inspired by Night's Dark Terror. Levels 5 to 7. The race to Verodyn for the royal clan's seal.
3. Terror on Blackcairn Tor, inspired by Horror on the Hill and Rahasia. Levels 7 to 9. Ithrandel's dark temple, the lost clan's seal beneath it, and the heart stone.
4. A return to Kordavos, our own. Level 9. City intrigue after the feud: Kostrava's agents and the Master's spies go after the Valtor and Antonov seals, and Mikhail's journal pays off.
5. An adventure inspired by Master of the Desert Nomads. Levels 9 to 11. The horde strikes the merchant republic, and the heroes cross the desert to find its source.
6. An adventure inspired by Temple of Death. Levels 11 to 12. Into the Master's theocracy, where the lost Raskov seal lies, bought by the Master long ago.
7. An adventure inspired by Red Arrow, Black Shield. Levels 12 to 14. A war across nations, won by diplomacy as much as battle. The heroes unite the March, the merchant republic, the elves and the dwarves, and the oath is sworn again by new clans and peoples.
8. A chapter inspired by X11 Saga of the Shadow Lord. Levels 14 to 16. Into the Mrak, to face Kostrava at the Darkstave's vault.

## Myr's map, as the setting page has it

The setting page (`/settings/realm-of-myr`) reads `settings/realm-of-myr/setting-data.json` in S3, grouped by `app/settings/[settingId]/_gallery/data.ts`. The saga fits it:

- The March of Davos lies in the south of Thylún, with the Asterian Empire to the east.
- North of the March lie the Northern Wilds, with ruined Valkaran watchtowers, then the Kaldrun Hills and the Ironclad Mountains, home of Hammerdeep. The Mrak lies beyond the Ironclads.
- Verodyn and Kingsgrave fit in the Northern Wilds. The Kalev steading stands on the March's wild edge between the Valkarr Forest and the Wilds. Blackcairn Tor fits there too, or in the Kaldrun Hills.
- Nothing on the page lies west of the March yet, so the merchant republic, the desert and the Master's theocracy are free to place there.
- Faelendar lies in the Valkarr Forest, not in far Evervale.
- Added to the page 2026-11-28, written for what any traveler to Kordavos would know: Faelendar, the Ironclad Mountains (with one folk warning of a grey country beyond), the Free Cities of Corvanne (the merchant republic to the west) and the Sarkhan Waste (the desert beyond it).
- Verodyn is not its own land. Its legend is told in the March of Davos history: its road lost, its kings asleep in their tombs in a hidden northern valley. Its picture stays in S3 at `images/settings/realm-of-myr/images/verodyn.png`, for The Kingsgrave Siege.
- Kept off the page, since they would give the saga away: Kingsgrave, Blackcairn Tor, the Kalev steading, the Mrak and the Master's theocracy.

## The old war

- An orc horde came down from the north. The First Clans were losing.
- The clans made the Darkstave, which commands and raises the dead. Kostrava carried it.
- She raised the clans' own dead, their fathers and brothers, to fight. To hold that army she died, and rose undead.
- The dead won, and the horde broke. Thalor rose to be an Immortal for the victory.
- Then the living saw what they had done, and were horrified. Their dead kin walked among them and would not lie down.
- They took the stave from Kostrava and sealed it away.
- Then on the Oath Stone every clan swore, and pressed its seal: never to wake the stave or raise the dead again, and to stand together and never kneel to a foreign crown, so they would never be weak enough to need it.
- The oath keeps the stave sealed and hidden.
- Kostrava was not horrified. The army was hers, and she had died for it. The clans drove her north over the mountains and struck her name from their songs. Where songs remember her, they call her the Oathbroken. The clans broke faith with her, and the name hides it.
- The elves of Faelendar witnessed the oath, and kept the Oath Stone and the Key of Ilmarin in their vaults.

## Immortals in Myr

Myr's lore already has them, in `content/settings/realm-of-myr/lore/faith.md` and the hero creator's prompt (`packages/gm-core/src/character/hero-draft.ts`). This plan builds on that and changes nothing there.

- Immortals guide and meddle with the mortal world across all of Myr. They grant divine magic to clerics and paladins.
- An Immortal was once a mortal who rose by a great deed.
- Each land honors its own. The Church of Valkara honors three: Thalor the Warrior King, who defended his land against invaders and rose for it, Thyra the Wayfinder of the wilds, and Dmitriev the Guardian of the Dead, who sees souls safely to the afterlife. The Asterian Empire, Evervale's elves and Hammerdeep's dwarves have their own, not yet named.
- New for this plan, true across Myr, following Mystara's shape. Immortals seldom act openly. They work through mortals.
- A mortal who would rise needs a sponsor, an Immortal who backs them, and must finish great, testing deeds.
- One way to rise runs through death, the Path of Ending. Its Immortals are destroyers who want endings. They exist, are feared by every faith, and are seldom named.

## Kostrava the Oathbroken

- The Unburied Queen. Our own spin on the Shadow Lord of X11.
- A lich. In the north she walked the Path of Ending, and she rules the Mrak, a grey land of ghost villages and walking dead beyond the mountains.
- The clans' heirs knelt to the Asterian Empire, which broke the oath's promise and loosened it. Only the seals still hold it.
- Her goal: take back the Darkstave and judge the oathbreakers with their own dead. Her endgame: to rise as an Immortal of Ending. She is a candidate, sponsored by an Immortal of Ending called only the Hollow One, and her great deed is to unmake the oath, take the stave and judge the March with its own dead.
- She is far beyond low-level heroes. She stays in the north until the last chapter.

## The Master

- Inspired by Master of the Desert Nomads, settled 2026-11-28. A centuries-old priest-king whose temple-city lies deep in the Sarkhan Waste, the desert beyond the Free Cities of Corvanne.
- He serves a rival Immortal of Ending, who will not let the Hollow One's candidate rise. He wants the Darkstave for his own patron, or to keep it from Kostrava.
- His name is Ammun-Sarakh, the Last Prophet. The nomads call him the Master.
- The desert nomads follow him as a living prophet, and his horde comes east.
- The map mirrors Mystara's: the March of Davos, a merchant republic to its west that the horde strikes first, a desert beyond it, and the Master's theocracy past the desert. All need our own names.
- An idea, not settled: Dmitriev, Guardian of the Dead, quietly backs the heroes, which gives the Church of Valkara a real part in the war.

## The seals

- Each clan pressed its seal, a heavy iron signet, into the Oath Stone when it swore.
- While any seal survives, the oath holds the Darkstave sealed and hidden. Each seal broken on the Oath Stone loosens it. When the last is broken, the stave wakes and calls to whoever seeks it, wherever it lies.
- Living clans keep their seals as heirlooms. When a clan died out, its seal was buried with its founder.
- Six clans swore:
  - Drakovan, now House Blackthorn. Kept as an heirloom, then traded to the Circle in Kordavos without knowing what it was. Kostrava has it.
  - The lost Blackcairn clan. Died out in the old war. Its seal lies in its founder's tomb beneath the tor. Terror on Blackcairn Tor.
  - Thalor's royal clan of Verodyn. Buried with the old kings in Verodyn's tombs. The Kingsgrave Siege.
  - Antonov, Joran's family. Mikhail Antonov hid it after he learned of the Drakovan crimes. Joran may not know. Mikhail's journal, already in Kordavos, could hold the clue. The return to Kordavos.
  - Valtor. A sacred relic in the Valtor chapel in Kordavos. Kordavos already says the oldest line of stones runs toward that chapel. The return to Kordavos.
  - Raskov. Sold off generations ago by a smuggler heir. The Master bought it, and it lies in his theocracy. The Temple of Death adventure.

## The Key of Ilmarin

- Settled 2026-11-28. The Key seals or opens any door, lock or ward its bearer touches it to.
- The clans warded the tombs where seals lie. The lost clan's tomb beneath the tor opens only to the Key, or to long and costly work. Verodyn's royal tombs are warded differently: they open for the blood of the kings.
- When the last seal breaks, the Darkstave wakes in a hidden vault. That vault opens only to the Key.
- The Key stays with whoever holds it after Kordavos. No one hands it to the heroes, and it is not stolen to move the plot. Kostrava's agents come for it in the return to Kordavos, and it matters again at the stave's vault.
- Ithrandel lacks the Key at the tor, so he digs the long way, with the dead. That is why he needs time, and why the army's coming matters.

## The Kingsgrave Siege, inspired by Night's Dark Terror

- Named 2026-11-28. Kingsgrave is the burial valley of Verodyn, where the old kings lie. The adventure opens and closes with a siege.

- Why the heroes ride north, settled 2026-11-28: as envoys to the Margrave at his border fort, with the Kalev steading on the road.
  - After the New Dawn, Joran sends them to talk the Margrave out of marching on the free city.
  - After Vengeance of the Blackthorn, Astrid sends them to win the old Margrave's favor, his heir still unnamed.
  - After the Dust Settles, the governor and the Church send the truce terms for the Margrave's seal.
  - New players start as hired guards on a supply wagon bound for his fort.
- The hook: a horse-breeding family keeps the Kalev steading, on the March's wild edge between the Valkarr Forest and the Northern Wilds, on the road to the Margrave's fort.
- Night one, the siege: orcs attack the steading after dark, wave after wave. They do not loot. They drag people off alive. By dawn the family's eldest daughter and two farmhands are gone. The daughter is of the blood of Verodyn's kings and does not know it. That is why she was taken alive: the royal tombs open for that blood. The farmhands are only diggers.
- The Margrave: his border riders reach the steading after the first night, and the heroes meet the Margrave himself at his fort. How he treats them depends on Kordavos: after the New Dawn they are rebels to him, after Vengeance of the Blackthorn he distrusts Astrid's hired hands, and after the Dust Settles he is wary but fair.
- The chase: the tracks lead into hills no map shows clearly. The orcs hand their captives to slavers in grey cloaks, the Ashen Chain, Kostrava's agents, who gather living hands to dig. On the trail: river crossings, a burned village, ambushes, and a hermit who knows the old roads.
- The hidden valley: mist and old wards hide Kingsgrave and the ruins of Verodyn, old Valkara's lost capital. The Ashen Chain have their captives digging through the rubble that buries the royal tombs, and mean to open the ward with the daughter's blood.
- The tombs: the heroes free the captives and go down among the old kings. Undead guardians in ancient royal armor, traps from the age of the First Clans, and carvings that tell the true story of the old war and of Kostrava. In the deepest tomb lies the royal clan's seal.
- The last siege: the Ashen Chain come down on Kingsgrave in force. The heroes hold the tomb doors, with the freed captives, until the seal is theirs or lost.
- The end: the heroes take the seal, or the Ashen Chain gets it first. Either way, the slavers' orders carry a black-hill sigil signed by Ithrandel, and the freed captives speak of the elf on Blackcairn Tor.
- Levels: 5 at the start, 6 at the hidden valley, 7 at the end.

## Terror on Blackcairn Tor

- The Blackcairn Clan, an orc cult, holds Blackcairn Tor, a rocky hilltop crowned by an old Valkaran burial cairn. The orcs took their name from the lost Valkaran clan buried there.
- Ithrandel has raised a dark temple to Kostrava on the tor. Beneath it, he digs for the lost clan's founder's tomb and its seal. No heirs are left to give it, so it can only be taken from the dead.
- He raises the lost clan's dead to dig. The cairn also holds the horde's dead, the orcs' own ancestors, raised as skeletal orc warriors. The living orcs serve them and him, hoping to join them.
- His orcs raid on purpose, to draw out the Margrave's army.
- The Margrave sends a small force to clear the orcs. The party rides ahead as scouts to Darkwater Post, a small fort at the end of a wilderness merchant route, below the tor. They map the tor, count the orcs and test the rumors before the main force arrives in a few days.
- Twist: Ithrandel wants the army to come, to fill his graves. The scouts must warn it in time, and stop him before he takes the seal.
- Level 7 to 9: orcs, skeletons, a wight of the lost clan's founder, and Ithrandel.
- An earlier idea, from 2026-10-15: a two-sided siege, the Margrave's troops and hired adventurers against orcs under a necromancer's banner, with undead.

## The Margrave and the governor

- Decided 2026-11-28. Margrave Aeron Davos founded the March about twenty-five years ago. He is old, has no named heir, and holds the northern border himself.
- The Emperor's governor runs Kordavos and watches the Margrave for Asteris. The Margrave did not choose him.
- The force sent to the tor is the Margrave's own, from the northern border.
- After the Valkaran Restoration, that force is mustering to retake Kordavos when the orcs turn it north. The heroes may save the army that would end their revolution.
- After the Imperial Grip, Astrid has the governor's ear. After the Wayfinder's Truce, the governor witnessed the ceasefire.
- Later: who follows the old Margrave. The Blackthorns, the Valtors and the Emperor each want to name the heir.

## Ithrandel

- Kostrava's devout disciple, the necromancer on Blackcairn Tor, halfway to undead himself.
- An elf of Faelendar who once kept the elven vaults. In the vaults he found the true history of the oath, came to believe Kostrava was wronged, and went to her. He was cast out.
- Wollandora knew him well and believes him dead.
- He made the Circle's black stones.

## The Circle of Faelendar

- The Circle, a hidden few of Faelendar led in the open by Aelar Moonglimmer, is bewitched. Each wears a smooth black stone that holds a sliver of their soul. The bewitched slowly grow cold, pale and quiet.
- They believe the choice to sell relics is their own. They seem like themselves, so the druid Wollandora and Faelendar's elders see nothing wrong.
- From Rahasia: soul-holding stones, and bewitched foes the heroes should not kill.
- Settled 2026-11-28: every black stone is cut from one heart stone in Ithrandel's temple on Blackcairn Tor. Breaking it frees the whole Circle at once, Aelar among them. It is the tor's second goal, beside the lost clan's seal.
- The Circle carried the Key and the Oath Stone out of the vaults and sold them to House Blackthorn. The elves' wards kept Ithrandel from touching them in the vaults. In a merchant's strongroom they are easy to steal later, and the sale bought the Drakovan seal.
- The Blackthorns paid with a sealed scrollcase holding the Drakovan seal. Drakovan was House Blackthorn's name before it took up Asterian ways.

## Set up in Welcome to Kordavos

- `adventure.md` Summary: why the elves sell is not learned there, what each NPC believes, and that the Oath Stone stays in a Blackthorn strongroom by the river, not at the mansion.
- `adventure.md` Sequel Hooks: the hook toward this saga.
- Thaddeus's ledger (`thaddeus-blackthorns-private-chambers.md`): the Oath Stone was “paid with the old Drakovan seal”, and the scene says no more.
- Aelar's sheet (`content/settings/realm-of-myr/npcs/npcs-1749184389465.md`): the black stone at his throat.
- Wrenna's backstory already says the relics are things the elves helped seal away.

## Where Kordavos leaves the Key

- The New Dawn: Joran Antonov and the Covenant of the Cowl.
- Vengeance of the Blackthorn: Lady Astrid, at her throat.
- The Dust Settles: the Church of Valkara, or the heroes themselves.
- The Oath Stone is in the Blackthorn strongroom in every ending, unless the crate was lost at the Mordava pier.

## Still to decide

- Ithrandel's and Kostrava's looks.
- How each Kordavos ending changes the opening.
- The premade heroes.
- A name for the Desert Nomads adventure. One idea, kept from the siege names: Siege of the Shadow March.
