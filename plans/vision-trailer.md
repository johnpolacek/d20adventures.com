# D20 Adventures — Big Vision Reveal Trailer

~85 seconds, 16:9 master (plus a 30s vertical cut for X / Reels / Shorts). Sound-off first: every spoken beat has tight on-screen text so the whole pitch lands muted in an X feed. Every gameplay shot is 100% real live capture from the engine (the one stylized visual transition is the animated *Realm of Myr* setting painting).

---

## The Cut

**Text (Card 1):** Free, Open-Source 5E RPG inspired by Baldur's Gate 3.
*Last Stand in the Forgotten Temple* (`temple-skirmish`, `stand` shot, UI hidden with `H`): wide view from behind Branka, Lyra, Thalbern, and Poppen in combat idle looking down the white marble oak nave toward the glowing silver altar runes and gold constellations, with the two Ancient Undead advancing center and the Covenant Cultists flanking the altar.

**Text (Card 2):** Playable as an app, in your browser, or VR.
*Last Stand in the Forgotten Temple* (`assassin` shot → live turn 1 combat shot, UI hidden): the hooded Covenant Assassin slips out from behind a marble oak trunk with blade drawn, hard-cutting into combat erupting — Lyra firing *Fire Bolt* or *Magic Missile* past the marble trunks as Thalbern draws his bow and steel sparks against the undead.

**VO:** "Type any move you want. Real 5E rules and real dice decide what happens." / **Text:** TYPE ANYTHING. REAL 5E RULES. REAL DICE.
Stay inside the same *Forgotten Temple* fight, UI ON: flash the Tactics Lens over the temple floor (solid cover behind the marble oak trunks, distances, reach) → player types a live combat move → real 5E check/attack card pops up → 3D d20 rolls → hit animation, spell VFX, and one crisp line from the game's narrator.

**VO:** "Step inside the tabletop — straight from your headset browser." / **Text:** PLAY IN VR. RIGHT IN YOUR BROWSER.
Seamless VR match-cut straight out of the Temple battle into WebXR VR (`pnpm dev:vr:preview temple-skirmish`): looking down at the exact same animated *Forgotten Temple* fight on the waist-high tabletop diorama inside *The Wyvern's Rest* tavern → toggle **Life Size** to stand right beside the heroes among the marble oaks → roll a 3D d20 on the in-headset decision card.

**VO:** "No dialogue trees. Say whatever you'd actually try at a real table." / **Text:** NO DIALOGUE TREES. TRY ANYTHING.
Hard contrast cut to the dark moonlit Valkarr trail (*The Midnight Summons*, UI ON): the Owlbear stops and shrieks → player types *"I offer it my rations."* → DC 19 Animal Handling → 3D d20 rolls **10** → claws!

**VO / Text:** "Welcome to the Realm of Myr."
Short generated video animated from the Realm of Myr setting painting (`/stage/realm/realm-of-myr/realm.jpg`) — slow sweeping reveal bridging the solo woods into the wider world.

**Sergeant Garlan (in-game voice, captioned):** "Festival law! No one passes this gate alone. Enter as a company, and answer for one another inside."
*The Gates of Kordavos* opening glide (`ramparts` → `gate`, UI hidden): dramatic overhead sweep from the high ramparts down to the banners and waiting line at the South Gate, cutting to Sergeant Garlan (`close` / `twoshot`) bellowing the entry law down the line.

**VO / Text:** "Explore the city of Kordavos. Voiced and improvised by an AI Game Master."
*Covert Cargo* dawn river pier (Lyra's violet *Detect Magic* wave sweeping over the sealed crate) → *The Harvest Festival* packed with 60 3D townsfolk, fire-eater, bard's lute, and a quick pickpocket beat → four crisp 1.5-second glides across live 3D sets: *Dragonbone Inn* (hanging wyrm skull & hearth), *Silver Serpent Tavern* (broken-up ship hull bar), *Blackthorn Ballroom* (masked noble crowd under crystal chandeliers), and *The Old Grand Library* (sunbeams & black walnut stacks).

**VO:** "Play solo or with friends. Host a table and send a link — nobody has to sit out as DM." / **Text:** PLAY SOLO OR WITH FRIENDS.
Show the live UI: quick clean shot of the desktop host screen / `/@handle` Playbill & invite link, cutting into the live multiplayer stage UI (party portraits & turn strip, ActionDock, Journal / Recent Story, heroes acting together).

**VO / Text:** "Free. Open source. Write your own adventures. Bring your own AI."
Asset Library clips: browsing the 3D Asset Library (encounter casts with 3D figures, close-up animated characters, switching live 3D environments/looks) + quick clean flash of an adventure encounter written in plain markdown.

*(Score cuts out — crisp spinning d20 rattle, then dead silence.)*
Flash back to a desperate final move in *Last Stand in the Forgotten Temple* — the 3D d20 launches into the air and spins, cutting to black a split second before it lands.

**VO:** "What would you do? Play free at D20Adventures.com." / **Text:** D20 ADVENTURES · "What would you do?" · D20Adventures.com
Clean end card with the D20 Adventures mark, *"Play the solo demo free in your browser · Host multiplayer on Mac, Windows & Linux"*, `D20Adventures.com`, and GitHub mark.

---

## 30-Second Vertical Cut (9:16 for X / Reels / Shorts)

**Text:** FREE, OPEN-SOURCE 5E RPG · APP · BROWSER · VR
*Last Stand in the Forgotten Temple* (`stand` wide → `assassin` → spell & steel clash).

**Text:** TYPE ANYTHING. REAL 5E DICE.
Tactics Lens + live Temple turn → quick cut to Owlbear rations move (*"I offer it my rations"* → DC 19 → rolls **10** → claws).

**Text:** PLAY IN VR — IN YOUR BROWSER.
*Forgotten Temple* VR tabletop diorama → Life Size switch.

**Text:** EXPLORE KORDAVOS. SOLO OR WITH FRIENDS.
*Gates of Kordavos* ramparts glide → 60-person Harvest Festival → Blackthorn Ballroom → live UI & Asset Library flash.

*(Spinning die rattle → silence.)* / **Text:** D20 ADVENTURES · "What would you do?" · D20Adventures.com
Spinning d20 cuts to black before landing, straight into the end card.

---

## Capture & Prep Notes

- **Sets to promote before filming:** Group A only — promote the 27 Kordavos & Blackthorn Opus 5.6 `made` sets (`asset-library/alternatives/made.ts`) once `temple-skirmish` commits. Keep the current Astra 6.3 / Fable 5.2 / Opus 5.5 defaults on the 8 wilderness & inn sets.
- **Realm of Myr clip:** Generate a 3–4s slow camera-push clip from `/stage/realm/realm-of-myr/realm.jpg` for the *"Welcome to the Realm of Myr"* transition. Keep every gameplay shot 100% real live capture.
- **Honest turns:** Every typed move, check, d20 roll, and consequence shown together comes from the same real turn, in order. Cuts trim waiting only.
- **Capture settings:** 1080p / 30fps, music off in takes (keep SFX + narrator/NPC voice), saved to `~/Desktop/D20 Vision Trailer` so auto-cleanup doesn't touch them.
  - Temple fight: `pnpm drop temple-skirmish --record --no-music`
  - VR match-cut: `pnpm dev:vr:preview temple-skirmish`
  - Gates of Kordavos: `ramparts` → `gate` opening glide + Garlan `close` / `twoshot`
- **Music:** Existing CC BY 4.0 tracks from [SOURCES.md](../public/stage/sounds/SOURCES.md) (`owlbear` "Stoneworld Battle" for opening → `prowl` for Owlbear → `kordavos` "Epic departure" swelling from *Realm of Myr* through the finale), credited in the description.
- **Final checks:** Watch the whole cut muted on a phone first (every line, typed move, roll, and CTA must read cleanly without sound), then with headphones (VO & narrator crisp at −14 LUFS over score).
