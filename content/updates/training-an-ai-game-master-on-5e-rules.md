---
title: "Training an AI Game Master on 5E Rules"
date: 2026-12-31
description: "How D20 Adventures splits D&D between Claude and a deterministic 5E rules engine, state machines, and a separate judge model."
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/updates/training-an-ai-game-master-on-5e-rules/owlbear.webp"
header: /images/updates/training-an-ai-game-master-on-5e-rules.webp
---

A common complaint about AI game masters is they won’t let you die. The story bends to keep you alive, and the dice don’t really matter.

[D20 Adventures](https://d20adventures.com) runs D&D with Claude as the game master and a deterministic 5E rules engine. The rules decide what happens, and Claude tells it. We have an adventure plan file, explicit state machines, turn-based encounters, and an open system that lets you try anything. It’s an open source work in progress, all [on Github](https://github.com/johnpolacek/d20adventures.com).

In the [desktop app](https://d20adventures.com/desktop), Claude runs through your own Claude login so you host locally on your own subscription. You can also play two free demos right in the browser at [d20adventures.com/demo](https://d20adventures.com/demo).

### The Adventure Plan

An adventure is markdown, one file per encounter. Each one names its place, its NPCs and how each behaves, a staged intro, notes for the GM, world flags, and exits to the next encounters. Across the three playable adventures there are 70 encounters, plus four drop-in skirmishes.

Here’s a trimmed piece of The Owlbear Prowls:

*content/settings/realm-of-myr/adventures/the-midnight-summons/encounters/the-owlbear-prowls.md*

```
npcs:
  - id: "owlbear"
    behavior: "Hunts what it heard on the trail. While Thalbern is hidden from it, it gives its first turn to searching for him..."
## GM Notes
Moving off past it without being noticed is a medium Stealth check, DC 15. If he shows himself, a hard Animal Handling check, DC 20, calms it and it wanders away.
## Transitions
- To [[encounter:meeting-at-the-stones]] when the Owlbear moves on without finding Thalbern...
- To [[encounter:timely-rescue]] when Thalbern falls to 0 hit points: Wollandora appears and drives off the Owlbear.
```

Code reads the structure: who is here, their stat blocks, where they stand, and which flags are set. Claude reads the prose: the behavior, the notes, and what happens in the scene.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/training-an-ai-game-master-on-5e-rules/owlbear.webp" alt="The owlbear stepping out of the trees into the clearing" width="1440" height="900" />

When to move on used to be Claude’s call alone, and it didn’t always get it right. One talk with Wollandora took seven turns because an exit fired on a question. Now we run explicit state machines for turns, combat, exploration and world state, and we’re rolling out judged encounters in Covert Cargo where a separate judge model answers concrete yes/no questions and the engine picks the exit from those answers.

### The Map and Movement

Claude kept making up directions. So every 3D set (all 42 across Kordavos and the Realm of Myr) carries a floor plan and a map in words: where the scene sits, what’s nearby, and where every exit leads. Story secrets and unseen foes stay off player state and the journal until the party finds them.

Only the engine moves anyone. Claude names a relative stance like beside, behind or blocking a doorway, and code resolves the exact 3D spot so nobody lands inside a crate or in the river. Outside of dialogue, point-and-click Move, Jump and Sneak run straight through the engine with no GM call at all.

### One Turn

Every call to Claude comes back in a fixed schema, never free numbers, and a CI check blocks any regex parsing of player or GM prose. Here’s one real turn from a playtest of that owlbear encounter:

- Thalbern’s player types “hide in the ferns”.
- Claude reads it as the Hide action. (AI)
- The engine checks for cover, rolls Stealth and keeps the total, 19. (code)
- Claude tells Thalbern sinking into the ferns. (AI)
- The owlbear’s Passive Perception is 15, so it hasn’t noticed him. (code)
- Its behavior says search. Claude picks Search. (AI)
- The engine rolls d20+5 for 13. A miss. (code)
- Next turn it walks off. The exit condition is met. (AI / judge)

With a Stealth total of 15, its Passive Perception meets it, and it attacks with no roll at all.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/training-an-ai-game-master-on-5e-rules/one-turn.webp" alt="One turn in The Owlbear Prowls, eight steps each marked Player, AI or Code, from typing hide in the ferns to Claude judging the exit met" width="1600" height="728" />

### Open Roleplaying

You can type anything. Most of it rolls nothing: talking, looking around, making a plan. Claude decides whether a move needs a roll at all, and answers “none” when it doesn’t. When it does, it becomes a rule from a fixed menu, and the engine takes over.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/training-an-ai-game-master-on-5e-rules/gm-thinking.webp" alt="The GM card while Claude writes: The GM, Weighing what you said" width="1152" height="292" />

Claude can still call for a roll that isn’t needed, or skip one that is. Catching those drifts is what the probe suite is for.

### The Rules as Data

The [SRD 5.2.1](https://www.dndbeyond.com/srd) is typed data in [packages/srd](https://github.com/johnpolacek/d20adventures.com/tree/main/packages/srd): 339 spells, 330 monsters, 258 magic items, 15 conditions and 17 feats. It started from [5e-database](https://github.com/5e-bits/5e-database) and gets checked against [Open5e](https://open5e.com).

Both of those had a bunch of errors. So the official SRD text is in the repo and settles every disagreement.

### Checks, Tools and Evals

Claude picks the skill and the DC, plus Advantage or Disadvantage when something in the scene clearly helps or hurts. The engine adds the bonus and decides. Tools, traps, locks and stealing are wired in now too, so picking a lock checks Thieves’ Tools and real lock DCs instead of a bare Dexterity roll.

To see how a model rules, there are 286 [check probes](https://github.com/johnpolacek/d20adventures.com/blob/main/apps/desktop/scripts/check-probes.json). Each one is a scene, a player’s line, and the answers that count as right:

*apps/desktop/scripts/check-probes.json*

```json
{
  "narrative": "The owlbear has its head down in a deer carcass, tearing at it, its back to Thalbern. Rain hammers the leaves and drowns every other sound.",
  "action": "I creep past behind it while it feeds.",
  "checks": ["stealth"],
  "dcs": [10, 15],
  "mode": "advantage"
}
```

A model passes if it picks Stealth, an easy or medium DC, and Advantage from the feeding and the rain. The grade is a plain comparison, with no second model judging.

Whole adventures get played by [Claude Code playtest agents](https://d20adventures.com/updates/keep-an-ai-game-master-honest-with-claude-code-playtest-agents), with a calibrated judge checking every round for invented exits, continuity slips, knowledge leaks, sycophancy and PC agency. The hardest real failures feed into [D20 Bench](https://d20bench.com), which benchmarks models across both single-turn ruling probes and full multi-turn playthroughs.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/training-an-ai-game-master-on-5e-rules/check-card.webp" alt="A check card: Thalbern, Stealth with Advantage because it’s feeding with its back turned and rain drowns sound, two d20s, roll 10 or higher against DC 15" width="1152" height="754" />

### Combat

The player only rolls d20s. The engine rolls the damage, and it’s the only thing that changes hit points. Claude never invents a number.

NPCs show a wound word, never a number: Unhurt, Hurt, Bloodied or Dead.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/training-an-ai-game-master-on-5e-rules/attack-roll.webp" alt="An attack roll card: Lyra’s Fire Bolt at the Owlbear, roll 8 or higher to hit against AC 13" width="1046" height="586" />

Every monster combat mechanic across all 330 stat blocks now runs in the engine: 146 special actions, 76 Bonus Actions, 101 hit riders, 82 Legendary Actions and 24 Reactions. Blinded and Deafened auto-fail sight and hearing checks in code, Weapon Masteries and destructible props work in fights, and a Tactics Lens shows distances, reach, cover and walk paths straight from the engine’s move solver.

### Spells

Real spell slots, concentration and costly components. Of the 339 SRD spells, 323 (95.3%) now run fully in the engine, with 0 partly-run spells. The remaining 16 are audited narrative or downtime spells where the engine checks the cast and spends the slot while Claude tells it. All 258 magic items run in full too.

Speak with Animals is one of those narrative spells. Early on, Claude suggested my ranger cast it on an owlbear. Owlbears aren’t Beasts. So the spell did nothing, it cost Thalbern one of his two slots, and then the owlbear hit him for 15 and knocked him out.

> why is it even suggesting it? the ranger should be presented with actions that work for his or her class for that encounter

That’s how it works in Baldur’s Gate 3, which is the bar. Now before Claude suggests anything, the engine checks the hero’s spells against the creatures in the scene and tells Claude which have no valid target. I ran the suggestions on that scene 4 times. None of the 12 used Speak with Animals.

If you type it yourself anyway, the reply card holds it first.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/training-an-ai-game-master-on-5e-rules/speak-with-animals.webp" alt="The reply card holding a Speak with Animals cast, with Edit Reply and Send Anyway buttons" width="734" height="489" />

### Hiding, Cover and Light

Early on, Thalbern hid in the ferns, and the owlbear wandered off without ever rolling. Claude made that call from the encounter notes, because the engine had no rule for finding anyone.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/training-an-ai-game-master-on-5e-rules/thalbern-ferns.webp" alt="Thalbern crouched low in the ferns at night" width="1440" height="900" />

> should the owlbear be able to make a check after thalbern passed his check or is that like double jeapardy?

Claude Code suggested a gentler house rule. I went with full book rules, to be like BG3. That’s the turn above.

Full rules also meant you need somewhere to hide.

> Then I was expecting him to move or actually hide or something but he still just stands in the middle of the clearing.

There’s no grid. Positions are in feet, read from the 3D sets, with cover from their solid things. Typing “hide” walks you to thick growth or cover, out of every enemy’s sight. With none in reach there’s no roll, and the story says “No Cover”. Full 5E sight and light (Bright Light, Dim Light, Darkness, Darkvision, torches and light spells) and 3D elevation and flying run in the engine now too.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/training-an-ai-game-master-on-5e-rules/thalbern-hidden.webp" alt="Thalbern down on one knee on the forest trail in the hidden pose" width="1500" height="937" />

### Reactions

A reaction is something a hero does on someone else’s turn, like an Opportunity Attack or casting Shield. At a table the DM just asks you. Here the game asks too, but in a party game the others are waiting, so nothing ever blocks. The round waits 20 seconds, then follows the hero’s standing order.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/training-an-ai-game-master-on-5e-rules/reaction.webp" alt="A reaction offer: Lyra may take an Opportunity Attack, with a countdown bar, Let It Pass and Take It" width="1046" height="370" />

The default orders take every Opportunity Attack and cast Shield when it turns a hit into a miss. NPCs react by the same orders, with no wait.

### Still Figuring It Out

The biggest open parts:

- Expanding judged encounters from Covert Cargo to every adventure so scene transitions never rest on the narrating GM alone.
- Keeping multi-turn roleplay honest across long sessions (continuity, PC agency, resisting player pushback), which is what [D20 Bench](https://d20bench.com) tracks.
- Homebrew monsters, items and spells inside custom adventures.

Where the line goes between Claude and code is based on feel, and it gets better every time we playtest and tighten it.

Play the free browser demos at [d20adventures.com/demo](https://d20adventures.com/demo), host full adventures locally in the [desktop app](https://d20adventures.com/desktop), and check model scores on [D20 Bench](https://d20bench.com). The [Vision](https://d20adventures.com/vision) page tracks how far along each part is, and all of it is [on Github](https://github.com/johnpolacek/d20adventures.com).
