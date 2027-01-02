# Welcome to Kordavos in 3D

Every encounter of Welcome to Kordavos played in the new pipeline: a played look for its set and a Hi3D figure for each cast member, as The Midnight Summons already plays. How each is made: `asset-library/README.md` (The way a shipped figure is made now, A look for a place, Played in the game).

Started 2026-12-08. Only The Gates of Kordavos had a played look.

## Rulings

- 2026-12-08, John: the party is Branka, Milos, Thalbern, Lyra and Poppen, the adventure's `premadeCharacters`. Cassia and Yeva get no figures.
- 2026-12-08, John: work through the encounters in story order, one at a time.

## Before the first encounter

- [x] Stagings and `scenes.json` stood Cassia and Yeva in the party. Lyra and Poppen stand there now, 2026-12-08.
- [x] `packages/stage/src/stagings/welcome-to-kordavos/figures.json` maps the party and Garlan to their Hi3D figures. Add each new figure there.

The party's places are slots: whoever plays takes them, and only a premade keeps its own. Figures in `figures.json` stand only in a set with a played look.

## How one encounter is done

1. A look for its set in `asset-library/looks.ts`, marked `play`, opening on an `arrival` shot. Copy the Gates for a town by day.
2. A figure for each new cast member. Named people who are framed close: Hi3D, $2.30. Crowds: one base figure and `variantOf` copies at $0. Extras seen only from afar: `low`.
3. Each cast id and its figure in `figures.json`. Then `pnpm assets:sync <id>`, which John runs.
4. Look at it in the game's own stage, at the address below, and tick it off.

A set already given a look in an earlier encounter needs only its new figures. A cast member made earlier needs nothing.

Track scores and unfinished visual details in the [environment review](../asset-library/scorecards/environment-review.md). The checkboxes below track what plays.

## Encounters, in story order

### 1. The Gates of Kordavos

- [x] Played look for `kordavos-south-gate` ([Opus 5.6](../asset-library/scorecards/gates-fair-opus-5.6.md))
- [x] Figure: Garlan Ironfist `garlan`
- [x] Figure: Oskar Venn `oskar` (variant of `merchant`)
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-gates-of-kordavos&look=play`

### 2. The Front of the Line

- The Gates' staging and look, patched in `scenes.json`. Its own cast is the Gates'.
- [ ] Checked in the desktop app, since `/dev/stage` has no staging of that name

### 3. The Harvest Festival

- [x] Played look for `kordavos-harvest-square` ([Opus 5.6, 6.1 to 6.6](../asset-library/scorecards/harvest-fair-opus-5.6.md))
- No figure needed: Karim, Madam Zephyra, Finnian, Liora and Merrick were cut from this encounter in 434c5af07
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-harvest-festival&look=play`

### 4. Clan Conflict

- [x] Played look for `kordavos-harvest-square-conflict` ([Opus 5.6](../asset-library/scorecards/gates-fair-opus-5.6.md))
- [x] Figure: Barok Redbeard `barok-redbeard` ([made for nothing](../asset-library/characters/barok-redbeard/build/README.md))
- [x] Figure: Larya Halloway `larya-halloway` ([made for nothing](../asset-library/characters/larya-halloway/build/README.md))
- [x] Figure: Barok's man `barok-bruiser` ([made for nothing](../asset-library/characters/barok-bruiser/build/README.md))
- [x] Figure: Barok's woman `barok-sellsword` ([made for nothing](../asset-library/characters/barok-sellsword/build/README.md))
- [x] Figure: Larya's retainer `larya-retainer` ([made for nothing](../asset-library/characters/larya-retainer/build/README.md))
- [x] Figure: Larya's kinswoman `larya-kinswoman` ([made for nothing](../asset-library/characters/larya-kinswoman/build/README.md))
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/clan-conflict&look=play`

### 5. The Dragonbone Inn

- [x] Played look for `dragonbone-inn` ([Astra 6.3 with Firelight](/settings/realm-of-myr/assets?env=dragonbone-inn&view=stage&scene=welcome-to-kordavos/the-dragonbone-inn&look=astra), pending a new score). Press B for [the previous room](../asset-library/scorecards/dragonbone-inn-look.md).
- [x] Figure: Bram `bram` ([made for nothing](../asset-library/characters/bram/build/README.md))
- [x] Figure: The bard `bard` ([made for nothing](../asset-library/characters/bard/build/README.md))
- [x] Figure: A laughing merchant `patron-merchant` ([made for nothing](../asset-library/characters/patron-merchant/build/README.md))
- [x] Figure: An old farmer `patron-farmer` ([made for nothing](../asset-library/characters/patron-farmer/build/README.md))
- [x] Figure: A river sailor `patron-sailor` ([made for nothing](../asset-library/characters/patron-sailor/build/README.md))
- [x] Figure: A tired traveller `patron-traveller` ([made for nothing](../asset-library/characters/patron-traveller/build/README.md))
- [x] Figure: A hooded stranger `patron-hooded` ([made for nothing](../asset-library/characters/patron-hooded/build/README.md))
- [x] Figure: A cloaked woman `patron-hooded-b` ([made for nothing](../asset-library/characters/patron-hooded-b/build/README.md))
- [x] Figure: A scarred dockworker `beric` ([made for nothing](../asset-library/characters/beric/build/README.md))
- [x] Figure: A spectacled scholar `eamon` ([made for nothing](../asset-library/characters/eamon/build/README.md))
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-dragonbone-inn&look=play`

### 6. An Unsolicited Opportunity

- Set `dragonbone-inn`: look made in an earlier encounter.
- Figures from earlier: Beric Sonacus, Eamon Vellis, Bram, A laughing merchant, An old farmer, A hooded stranger, A cloaked woman
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/an-unsolicited-opportunity&look=play`

### 7. Morning at the Dragonbone

- [x] Played look for `dragonbone-inn-morning`
- [x] Figure: Elara Antonov `elara` ([made for nothing](../asset-library/characters/elara/build/README.md))
- Figures from earlier: Bram, An old farmer
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/morning-at-the-dragonbone&look=play`

### 8. The Old Grand Library

- [x] Played look for `old-grand-library` (three-storey hall, `codex-6.1`, 82f375e4)
- [x] Figure: Sister Danica `sister-danica` ([made for nothing](../asset-library/characters/sister-danica/build/README.md))
- [x] Figure: The Archivist `eldrin-varokich` ([made for nothing](../asset-library/characters/eldrin-varokich/build/README.md))
- [x] Figure: An old scholar `reader-scholar` ([made for nothing](../asset-library/characters/reader-scholar/build/README.md))
- [x] Figure: A young acolyte `reader-acolyte` ([made for nothing](../asset-library/characters/reader-acolyte/build/README.md))
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-old-grand-library&look=play`

### 9. The Silver Serpent Tavern

- [x] Played look for `silver-serpent-tavern`
  - [Codex 6](/settings/realm-of-myr/assets?env=silver-serpent-tavern&view=iso&scene=welcome-to-kordavos/the-silver-serpent-tavern&look=codex-6). Press B for the original. The hall scored 6.3 and the bar 6.2. The floor, candlelight and contact shadows still need work. [Review](../asset-library/scorecards/kordavos-waterfront.md)
- [x] Figure: The bartender `harron` ([made for nothing](../asset-library/characters/harron/build/README.md))
- [x] Figure: A burly dockworker `dockworker-boss` ([made for nothing](../asset-library/characters/dockworker-boss/build/README.md))
- [x] Figure: A dockworker `dockworker-a` ([made for nothing](../asset-library/characters/dockworker-a/build/README.md))
- [x] Figure: A dockworker `dockworker-b` ([made for nothing](../asset-library/characters/dockworker-b/build/README.md))
- [x] Figure: A smuggler in a tricorn `smuggler` ([made for nothing](../asset-library/characters/smuggler/build/README.md))
- Figures from earlier: A river sailor, A hooded stranger, A cloaked woman, A laughing merchant
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-silver-serpent-tavern&look=play`

### 10. Arrival at the Docks

- [x] Played look for `kordavos-docks`
  - [Codex 6](/settings/realm-of-myr/assets?env=kordavos-docks&view=iso&scene=welcome-to-kordavos/arrival-at-the-docks&look=codex-6). The quay scored 6.0 and Warehouse 14 scored 6.4. The sails, water reflections and cast shadows still need work. [Review](../asset-library/scorecards/kordavos-waterfront.md)
- [x] Figure: A grizzled dockworker `loric-windrider` ([made for nothing](../asset-library/characters/loric-windrider/build/README.md))
- [x] Figure: A huge tattooed dockworker `tor-marros` ([made for nothing](../asset-library/characters/tor-marros/build/README.md))
- [x] Figure: A dock hand with a pipe `petra-velan` ([made for nothing](../asset-library/characters/petra-velan/build/README.md))
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/arrival-at-the-docks&look=play`

### 11. Mystery Cargo

- [Warehouse 14](/settings/realm-of-myr/assets?env=kordavos-docks&view=stage&scene=welcome-to-kordavos/mystery-cargo&look=codex-6&shot=warehouse14) shares the docks set with Arrival.
- [x] Figure: A scarred man `scarface-alaric` ([made for nothing](../asset-library/characters/scarface-alaric/build/README.md))
- [x] Figure: A hired blade `warehouse-thug` ([made for nothing](../asset-library/characters/warehouse-thug/build/README.md))
- [x] Figure: A hired blade `thug-b` ([made for nothing](../asset-library/characters/thug-b/build/README.md))
- [x] Figure: A hired blade `thug-c` ([made for nothing](../asset-library/characters/thug-c/build/README.md))
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/mystery-cargo&look=play`

### 12. The Beast Escapes

- [x] Played look for `kordavos-docks-wrecked`. [Codex 6](/settings/realm-of-myr/assets?env=kordavos-docks-wrecked&view=stage&scene=welcome-to-kordavos/the-beast-escapes&look=codex-6&shot=standoff) shares the harbour with Arrival and Mystery Cargo. Press B for [Original](/settings/realm-of-myr/assets?env=kordavos-docks-wrecked&view=stage&scene=welcome-to-kordavos/the-beast-escapes&look=original&shot=standoff). [Review](../asset-library/scorecards/environment-review.md#wrecked-docks-16-december-2026)
- [x] Figure: The forest drake `forest-drake`
- [x] Figure: A woman with a curved blade `astrid-blackthorn` ([made for nothing](../asset-library/characters/astrid-blackthorn/build/README.md))
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-beast-escapes&look=play`

### 13. The Aftermath

- [The burst hatch](/settings/realm-of-myr/assets?env=kordavos-docks-wrecked&view=stage&scene=welcome-to-kordavos/the-aftermath&look=codex-6&shot=hatch) shows the melted cage. Astrid and Petra still use cards.
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-aftermath&look=play`

### 14. An Invitation

- [The letter](/settings/realm-of-myr/assets?env=kordavos-docks-wrecked&view=stage&scene=welcome-to-kordavos/an-invitation&look=codex-6&shot=invitation) uses Astrid’s separate card with the black seal.
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/an-invitation&look=play`

### 15. Welcome to the Lower Districts

- [x] Played look for `kordavos-lower-districts`. [Codex 6](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=iso&scene=welcome-to-kordavos/welcome-to-the-lower-districts&look=codex-6&shot=arrival) opens on the approach to the bridge-house. Press B for [Original](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=iso&scene=welcome-to-kordavos/welcome-to-the-lower-districts&look=original&shot=arrival). [Review](../asset-library/scorecards/environment-review.md#lower-districts-16-december-2026)
- [x] Figure: A street fiddler `fiddler` ([made for nothing](../asset-library/characters/fiddler/build/README.md))
- [x] Figure: A hooded woman `hooded-local` ([made for nothing](../asset-library/characters/hooded-local/build/README.md))
- [x] Figure: A trinket-seller `fence` ([made for nothing](../asset-library/characters/fence/build/README.md))
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/welcome-to-the-lower-districts&look=play`

### 16. Beset by Street Urchins

- [Mara](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=stage&scene=welcome-to-kordavos/beset-by-street-urchins&look=codex-6&shot=mara) opens the encounter. The [wide shot](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=stage&scene=welcome-to-kordavos/beset-by-street-urchins&look=codex-6&shot=urchins) keeps all four children in the crowd at the alley mouth.
- [x] Figure: A red-haired urchin `mara-redleaf` ([made for nothing](../asset-library/characters/mara-redleaf/build/README.md))
- [x] Figure: A wide-eyed urchin `finn-swiftfoot` ([made for nothing](../asset-library/characters/finn-swiftfoot/build/README.md))
- [x] Figure: A laughing urchin `urchin-a` ([made for nothing](../asset-library/characters/urchin-a/build/README.md))
- [x] Figure: A whispering urchin `urchin-b` ([made for nothing](../asset-library/characters/urchin-b/build/README.md))
- Figures from earlier: A street fiddler
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/beset-by-street-urchins&look=play`

### 17. Finding the Black Market

- The [alley](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=stage&scene=welcome-to-kordavos/finding-the-black-market&look=codex-6&shot=alley) shares the street’s dusk light. The camera opens on the [dagger stone](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=stage&scene=welcome-to-kordavos/finding-the-black-market&look=codex-6&shot=sign). The [serpent and crescent](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=stage&scene=welcome-to-kordavos/finding-the-black-market&look=codex-6&shot=serpent) stay over the doorway.
- Figures from earlier: A trinket-seller, A hooded woman
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/finding-the-black-market&look=play`

### 18. The Entrance to the Black Market

- [x] Played look for `kordavos-black-market`. [Codex 6](/settings/realm-of-myr/assets?env=kordavos-black-market&view=stage&scene=welcome-to-kordavos/the-entrance-to-the-black-market&look=codex-6&shot=entrance) opens on Garrick at the curtained doorway. Cool light from the courtyard separates the party from the stone. Press B for [Original](/settings/realm-of-myr/assets?env=kordavos-black-market&view=stage&scene=welcome-to-kordavos/the-entrance-to-the-black-market&look=original&shot=entrance).
- [x] Figure: A hooded guard `garrick` ([made for nothing](../asset-library/characters/garrick/build/README.md))
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-entrance-to-the-black-market&look=play`

### 19. Labyrinthine Stalls

- [x] The same look opens at [Grendar’s stall](/settings/realm-of-myr/assets?env=kordavos-black-market&view=stage&scene=welcome-to-kordavos/labyrinthine-stalls&look=codex-6&shot=grendar). Follow the lanterns past Vera and Rae to the side alleys and the [auction house façade](/settings/realm-of-myr/assets?env=kordavos-black-market&view=stage&scene=welcome-to-kordavos/labyrinthine-stalls&look=codex-6&shot=auction). The Auction Hall has its own sets. See the [night checks and remaining details](../asset-library/scorecards/environment-review.md#black-market-16-december-2026).
- [x] Figure: Grendar `grendel-one-eye` ([made for nothing](../asset-library/characters/grendel-one-eye/build/README.md))
- [x] Figure: Vera Azimov `vera-azimov` ([made for nothing](../asset-library/characters/vera-azimov/build/README.md))
- [x] Figure: A scarred young woman `rae-the-scarred` ([made for nothing](../asset-library/characters/rae-the-scarred/build/README.md))
- [x] Figure: A cackling peddler `mizrith-the-cackler` ([made for nothing](../asset-library/characters/mizrith-the-cackler/build/README.md))
- [x] Figure: An oily vendor `vesk-the-fence` ([made for nothing](../asset-library/characters/vesk-the-fence/build/README.md))
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/labyrinthine-stalls&look=play`

### 20. The Auction Begins

- [x] Played look for [`black-market-auction`](/settings/realm-of-myr/assets?env=black-market-auction&view=stage&scene=welcome-to-kordavos/the-auction-begins&look=codex-6&shot=auction). Look past the auctioneer and the dagger to the masked bidders and the gallery. See the [Auction Hall review](../asset-library/scorecards/environment-review.md#black-market-auction-hall-16-december-2026).
- [x] Figure: The Auctioneer `auctioneer` ([made for nothing](../asset-library/characters/auctioneer/build/README.md))
- [x] Figure: The assistant `auction-assistant` ([made for nothing](../asset-library/characters/auction-assistant/build/README.md))
- [x] Figure: A masked noblewoman `bidder-noblewoman` ([made for nothing](../asset-library/characters/bidder-noblewoman/build/README.md))
- [x] Figure: A masked merchant `bidder-merchant` ([made for nothing](../asset-library/characters/bidder-merchant/build/README.md))
- [x] Figure: A masked collector `bidder-collector` ([made for nothing](../asset-library/characters/bidder-collector/build/README.md))
- [x] Figure: A veiled lady `bidder-veiled` ([made for nothing](../asset-library/characters/bidder-veiled/build/README.md))
- [x] Figure: A masked young noble `bidder-young-noble` ([made for nothing](../asset-library/characters/bidder-young-noble/build/README.md))
- [x] Figure: A lady in a blue mask `bidder-blue` ([made for nothing](../asset-library/characters/bidder-blue/build/README.md))
- [x] Figure: A hooded buyer `bidder-hooded` ([made for nothing](../asset-library/characters/bidder-hooded/build/README.md))
- [x] Figure: A buyer in a beaked mask `bidder-beak` ([made for nothing](../asset-library/characters/bidder-beak/build/README.md))
- [x] Figure: An elf in a silver mask `bidder-silver` ([made for nothing](../asset-library/characters/bidder-silver/build/README.md))
- [x] Figure: Another hooded buyer `bidder-hooded-b` ([made for nothing](../asset-library/characters/bidder-hooded/build/README.md))
- [x] Figure: A masked lady `bidder-blue-b` ([made for nothing](../asset-library/characters/bidder-blue/build/README.md))
- [x] Figure: A stout masked buyer `bidder-merchant-b` ([made for nothing](../asset-library/characters/bidder-merchant/build/README.md))
- [x] Figure: A hooded man with a silver gauntlet `silverhand` ([made for nothing](../asset-library/characters/silverhand/build/README.md))
- [x] Figure: A man in a black coat `silverhand-representative` ([made for nothing](../asset-library/characters/silverhand-representative/build/README.md))
- [x] Figure: A silent guard `raskov-guard-a` ([made for nothing](../asset-library/characters/raskov-guard/build/README.md))
- [x] Figure: A silent guard `raskov-guard-b` ([made for nothing](../asset-library/characters/raskov-guard/build/README.md))
- [x] Figure: Six crossbow guards `auction-guard-a` to `auction-guard-f`, in the Raskov guard’s figure
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-auction-begins&look=play`

### 21. A Relic of Old Valkara

- [x] Played look for [`black-market-auction-relic`](/settings/realm-of-myr/assets?env=black-market-auction-relic&view=stage&scene=welcome-to-kordavos/a-relic-of-old-valkara&look=codex-6&shot=lectern). The map lies open beside its chained case. Silverhand’s representative has stepped into the aisle.
- Figures from earlier: The Auctioneer, The assistant, A masked noblewoman, A masked merchant, A masked collector, A veiled lady, A masked young noble, A lady in a blue mask, A hooded buyer, A buyer in a beaked mask, An elf in a silver mask, Another hooded buyer, A masked lady, A stout masked buyer, Silverhand, Silverhand's representative, A silent guard, A silent guard
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/a-relic-of-old-valkara&look=play`

### 22. The Winning Bid

- [x] Played look for [`black-market-auction-sold`](/settings/realm-of-myr/assets?env=black-market-auction-sold&view=stage&scene=welcome-to-kordavos/the-winning-bid&look=codex-6&shot=gavel). The map and case are gone. The gavel opens the shot. Follow Silverhand to the side exit.
- Figures from earlier: The Auctioneer, The assistant, A masked noblewoman, A masked merchant, A masked collector, A veiled lady, A masked young noble, A lady in a blue mask, A hooded buyer, A buyer in a beaked mask, An elf in a silver mask, Another hooded buyer, A masked lady, A stout masked buyer, Silverhand, Silverhand's representative, A silent guard, A silent guard
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-winning-bid&look=play`

### 23. Shadowing Silverhand

- [x] Played look for `kordavos-night-lanes`, Opus 5.6. Looped 29 December, 6.8 to 8.0 ([review](../asset-library/scorecards/kordavos-streets-opus-5.6.md#scored-again-29-december-2026))
- [x] Figure: Varchk `aldith` ([made for nothing](../asset-library/characters/aldith/build/README.md))
- [x] Figure: Kaeleth `kaelen` ([made for nothing](../asset-library/characters/kaelen/build/README.md))
- Figures from earlier: Silverhand, Silverhand's representative
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/shadowing-silverhand&look=play`

### 24. The Hideout

- [x] Played look for `kordavos-waterfront`, Opus 5.6. Looped 29 December, 6.5 to 7.9 ([review](../asset-library/scorecards/kordavos-streets-opus-5.6.md#scored-again-29-december-2026))
- Figures from earlier: Varchk, Kaeleth, Silverhand
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-hideout&look=play`

### 25. Face-to-Face with Silverhand

- [x] Played look for `silverhand-hideout`, Opus 5.6. Looped 29 December, 6.3 to 7.3 ([review](../asset-library/scorecards/kordavos-silverhand-hideout-opus-5.6.md#scored-again-29-december-2026))
- Figures from earlier: Silverhand, Varchk
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/face-to-face-with-silverhand&look=play`

### 26. The Ambush

- [x] Played look for `kordavos-ambush-lanes`, Opus 5.6. Looped 29 December, 5.6 to 6.8 ([review](../asset-library/scorecards/kordavos-streets-opus-5.6.md#scored-again-29-december-2026))
- [x] Figure: A hooded archer `cowl-archer` ([made for nothing](../asset-library/characters/cowl-archer/build/README.md))
- [x] Figure: A hooded archer `liora` ([made for nothing](../asset-library/characters/liora/build/README.md))
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-ambush&look=play`

### 27. Entry to the Ball

- [x] Played look for `blackthorn-grounds` ([shared plan](blackthorn-grounds.md), [review and camera sheets](../asset-library/scorecards/environment-review.md#blackthorn-grounds-17-december-2026))
- [x] Figure: The door guard `door-guard` ([made for nothing](../asset-library/characters/door-guard/build/README.md))
- [x] Figure: A lady in a crimson cloak `guest-crimson` ([made for nothing](../asset-library/characters/guest-crimson/build/README.md))
- [x] Figure: A gentleman in a raven mask `guest-raven` ([made for nothing](../asset-library/characters/guest-raven/build/README.md))
- Figures from earlier: Barok Redbeard
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/entry-to-the-ball&look=play`

### 28. Inside the Ball

- [x] Played look for `blackthorn-ballroom` ([shared interior plan for encounters 28 to 38](blackthorn-interiors.md), [Masquerade review and camera sheets](../asset-library/scorecards/environment-review.md#blackthorn-mansion-interiors-17-december-2026))
- [x] Figure: A lady in ivory `guest-ivory` ([made for nothing](../asset-library/characters/guest-ivory/build/README.md))
- [x] Figure: A gentleman in a sun mask `guest-gold` ([made for nothing](../asset-library/characters/guest-gold/build/README.md))
- [x] Figure: A young man in an oak leaf mask `guest-oak` ([made for nothing](../asset-library/characters/guest-oak/build/README.md))
- [x] Figure: An old lady in a swan mask `guest-swan` ([made for nothing](../asset-library/characters/guest-swan/build/README.md))
- [x] Figure: A star reader in a gold mask `guest-sun` ([made for nothing](../asset-library/characters/guest-sun/build/README.md))
- [x] Figure: A lady in a wolf mask `guest-wolf` ([made for nothing](../asset-library/characters/guest-wolf/build/README.md))
- [x] Figure: An elf in a silver mask `bidder-silver` ([made for nothing](../asset-library/characters/bidder-silver/build/README.md))
- [x] Figure: A young nobleman in a feathered mask `bidder-young-noble` ([made for nothing](../asset-library/characters/bidder-young-noble/build/README.md))
- Figures from earlier: A lady in a crimson cloak, A gentleman in a raven mask
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/inside-the-ball&look=play`

### 29. The Blackthorns

- Set `blackthorn-ballroom`: look made in an earlier encounter.
- [x] Figure: Lord Thaddeus Blackthorn `thaddeus-blackthorn` ([made for nothing](../asset-library/characters/thaddeus-blackthorn/build/README.md))
- Figures from earlier: Lady Astrid Blackthorn, A gentleman in a sun mask, A lady in ivory
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-blackthorns&look=play`

### 30. The Lady and The Bishop

- Set `blackthorn-ballroom`: look made in an earlier encounter.
- [x] Figure: A masked noblewoman `seraphina-valtor` ([made for nothing](../asset-library/characters/seraphina-valtor/build/README.md))
- [x] Figure: A masked churchman `bishop-nicolai` ([made for nothing](../asset-library/characters/bishop-nicolai/build/README.md))
- Figures from earlier: A gentleman in a raven mask, A lady in a crimson cloak
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-lady-and-the-bishop&look=play`

### 31. A Distraction

- Set `blackthorn-ballroom`: look made in an earlier encounter.
- [x] Figure: Aelindor `aelindor` ([made for nothing](../asset-library/characters/aelindor/build/README.md))
- Figures from earlier: Lady Astrid Blackthorn, A lady in a crimson cloak, A gentleman in a raven mask, A lady in ivory, A gentleman in a sun mask, A gentleman in a sun mask, A lady in ivory, A gentleman in a raven mask, A lady in a crimson cloak, A lady in ivory, A gentleman in a raven mask
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/a-distraction&look=play`

### 32. Through the Halls

- [x] Played look for `blackthorn-stair-hall`
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/through-the-halls&look=play`

### 33. The Ranger’s Quarters

- [x] Played look for `blackthorn-corridor`
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-rangers-quarters&look=play`

### 34. The Lavish Corridor

- Set `blackthorn-corridor`: look made in an earlier encounter.
- [x] Figure: A grey-haired guard `blackthorn-guard` ([made for nothing](../asset-library/characters/blackthorn-guard/build/README.md))
- [x] Figure: A young bearded guard `blackthorn-guard-2` ([made for nothing](../asset-library/characters/blackthorn-guard/build/README.md))
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-lavish-corridor&look=play`

### 35. Thaddeus Blackthorn’s Private Chambers

- [x] Played look for `blackthorn-study`
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/thaddeus-blackthorns-private-chambers&look=play`

### 36. The Wine Cellar

- [x] Played look for `blackthorn-wine-cellar`
- [x] Figure: The sommelier `clive-stonebrook` ([made for nothing](../asset-library/characters/clive-stonebrook/build/README.md))
- [x] Figure: A servant `mira-hearthstone` ([made for nothing](../asset-library/characters/mira-hearthstone/build/README.md))
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-wine-cellar&look=play`

### 37. The Speech

- [x] Played look for `blackthorn-ballroom-drake`
- Figures from earlier: Lord Thaddeus Blackthorn, Eamon, The forest drake, A gentleman in a sun mask, A lady in ivory
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-speech&look=play`

### 38. Death to the Murderer!

- Set `blackthorn-ballroom-drake`: look made in an earlier encounter.
- [x] Figure: A hooded figure `covenant-assassin` ([made for nothing](../asset-library/characters/covenant-assassin/build/README.md))
- Figures from earlier: Lord Thaddeus Blackthorn, The forest drake, A gentleman in a sun mask, A lady in ivory
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/death-to-the-murderer&look=play`

### 39. The Chase

- Set `blackthorn-grounds`: look made in an earlier encounter.
- Figures from earlier: A hooded figure
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-chase&look=play`

### 40. The Hunt for the Assassin

- Set `blackthorn-grounds`: look made in an earlier encounter.
- Figures from earlier: Lady Astrid Blackthorn, Eamon, A Blackthorn guard, A Blackthorn guard
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-hunt-for-the-assassin&look=play`

### 41. Into the Catacombs

- [x] Played look for `catacombs-powder` ([shared plan and route map for encounters 41 to 46](kordavos-catacombs.md))
- [x] Figure: A Covenant rogue `covenant-rogue` ([made for nothing](../asset-library/characters/covenant-rogue/build/README.md))
- [x] Figure: A Covenant rogue `covenant-rogue-2` ([made for nothing](../asset-library/characters/covenant-rogue/build/README.md))
- [x] Figure: A Covenant cultist `covenant-cultist` ([made for nothing](../asset-library/characters/covenant-torchbearer/build/README.md))
- [x] Figure: A Covenant cultist `covenant-cultist-2` ([made for nothing](../asset-library/characters/covenant-swordsman/build/README.md))
- Figures from earlier: Lady Astrid Blackthorn, Eamon
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/into-the-catacombs&look=play`

### 42. Through the Labyrinth

- [x] Played look for `catacombs-labyrinth`
- Figures from earlier: Lady Astrid Blackthorn, Eamon
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/through-the-labyrinth&look=play`

### 43. The Sealed Door

- [x] Played look for `catacombs-sealed-door`
- Figures from earlier: Lady Astrid Blackthorn, Eamon
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-sealed-door&look=play`

### 44. Big Empty

- [x] Played look for `catacombs-hall`
- [x] Figure: An ancient dead warrior `ancient-undead` ([made for nothing](../asset-library/characters/ancient-undead/build/README.md))
- [x] Figure: An ancient dead warrior `ancient-undead-2` ([made for nothing](../asset-library/characters/ancient-undead/build/README.md))
- [x] Figure: An ancient dead warrior `ancient-undead-3` ([made for nothing](../asset-library/characters/ancient-undead/build/README.md))
- Figures from earlier: Lady Astrid Blackthorn, Eamon
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/big-empty&look=play`

### 45. Forgotten Temple

- [x] Played look for `forgotten-temple`
- Figures from earlier: Lady Astrid Blackthorn, Eamon
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/forgotten-temple&look=play`

### 46. Final Confrontation

- Set `forgotten-temple`: look made in an earlier encounter.
- [x] Figure: Joran Antonov `joran-antonov` ([made for nothing](../asset-library/characters/joran-antonov/build/README.md))
- Figures from earlier: Lady Astrid Blackthorn, Eamon
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/final-confrontation&look=play`

### 47. The New Dawn

- [x] Played look for `kordavos-square-dawn`, Opus 5.6. Looped 30 December, 6.9 to 8.2 ([review](../asset-library/scorecards/kordavos-square-opus-5.6.md#scored-again-29-december-2026))
- Figures from earlier: Joran Antonov, Seraphina Valtor
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-new-dawn&look=play`

### 48. Vengeance of the Blackthorn

- [x] Played look for `kordavos-square-funeral`, Opus 5.6. Looped 30 December, 6.8 to 8.4 ([review](../asset-library/scorecards/kordavos-square-opus-5.6.md#scored-again-29-december-2026))
- Figures from earlier: Lady Astrid Blackthorn
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/vengeance-of-the-blackthorn&look=play`

### 49. The Dust Settles

- Set `old-grand-library`: look made in an earlier encounter.
- Figures from earlier: Bishop Nicolai, Seraphina Valtor, Lady Astrid Blackthorn, Sister Danica
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-dust-settles&look=play`

### 50. The Fugitives

- The eastern quay before dawn, on the riverfront set. The company escapes aboard a Raskov barge.
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/the-fugitives&look=play`

### 51. Kordavos Watchhouse Cell

- [x] Played look for `kordavos-watchhouse-cell`, Opus 5.6. Looped 30 December, 7.2 to 8.1 ([review](../asset-library/scorecards/kordavos-watchhouse-cell-opus-5.6.md#scored-again-29-december-2026))
- [x] Figure: Captain Toma Kral `captain-toma-kral` ([made for nothing](../asset-library/characters/captain-toma-kral/build/README.md))
- [x] Checked in `/dev/stage?staging=welcome-to-kordavos/kordavos-watchhouse-cell&look=play`
