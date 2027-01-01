---
title: "How I Prompt Claude to Build 3D Game Environments"
date: 2027-01-01
description: "One-line prompts, a painted target and fresh judges that score every round of a 3D set built by Claude Opus 5.6."
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-12-29-2026/kordavos-waterfront-refined.webp"
draft: true
---

AI has gotten pretty good at making a single 3D thing. I can give [Hi3D](https://hi3d.ai) a painting of a character and get a model back. A whole place is a lot harder. You have to be able to walk around in it, it has to look good from every camera, and it still has to run in a browser.

In November I tried generating places for [my game](https://d20adventures.com) as Gaussian splats, and none of them made it in. What works is having a coding model write the place in Three.js.

The models are getting better at that really quick. In December I had Claude judge three versions of the same [harvest market](https://d20adventures.com/settings/realm-of-myr/assets/places/kordavos-harvest-square?view=stage), with the names hidden. My original got 2.9 out of 10, GPT-6.3 Astra’s got 4.4, and Claude Opus 5.6’s got 7.3.

It didn’t start out at 7.3 though. I gave Opus a full page of instructions, and the first pass still came out pretty rough.

So I changed how I prompt Claude. Now I ask for a place in one line, and a skill in my repo handles the rest:

- Claude builds a rough version of the place.
- An image model paints over a screenshot of it, to show how good it could look.
- Claude keeps improving the build to match the painting.
- A separate Claude judges every round, and the ones that look worse get undone.

Here’s the [Kordavos Waterfront](https://d20adventures.com/settings/realm-of-myr/assets/places/kordavos-waterfront?view=stage) before and after four rounds of that:

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/how-i-prompt-claude-to-build-3d-game-environments/waterfront-before-after.webp" alt="The same waterfront street twice, pale and foggy on the left, darker on the right with lamplight in the wet stones" width="1808" height="600" />

### The Prompt Is One Line

It took a few tries to get down to one line. Here’s the prompt I used for a [river pier](https://d20adventures.com/settings/realm-of-myr/assets/places/mordava-river-pier?view=stage):

```prompt The River Pier
Build a fresh version of Covert Cargo's river pier. Follow .agents/skills/stage-dream-loop/SKILL.md.

Set: realm-of-myr/mordava-river-pier
Build id: opus-5.6
Label: Opus 5.6

- Also build realm-of-myr/mordava-river-pier-empty. It's the same place after the boat leaves, so the two must match.
- Design it from the story. Don't open the current look, its renders or its scores until yours is finished.
- Keep the current version as the game default until I've compared them. Label it Opus 5.5.
- Commit only your work on main and don't push. Give me links to both versions first.
```

Claude offered to make me a shortcut so I wouldn’t have to paste all that.

> I don’t know if i need a shortcut i won’t remember. i want it to just do it?

So all of that moved into [the skill](https://github.com/johnpolacek/d20adventures.com/blob/main/.agents/skills/stage-dream-loop/SKILL.md), and the next prompt was “Build a new version of the [Dragonbone Inn](https://d20adventures.com/settings/realm-of-myr/assets/places/dragonbone-inn?view=stage)”.

The loop started as [Dream Loop](https://github.com/achimala/dream-loop) by Anshu Chimala, who [shared it on X](https://x.com/anshuc/status/2097001438736166960).

### What Can’t Move

The skill is strict about the game and loose about the art. These stay put:

- Where everyone stands, and every camera.
- The walls and anything else you can’t walk through.
- Whatever the story hasn’t revealed yet.
- At least 12 FPS, with at most 300 draw calls and 2.5M triangles.
- The old version, which stays in the game until I compare them.

Models, materials and light are up to Claude.

### Paint the Target

Claude needs something to aim at. So it takes a screenshot of its own rough build and has Nano Banana 3 paint over it. Most of that prompt is from a public one shared on X. It starts like this:

```prompt Paint Over the Screenshot
This is a screenshot from my game. Show me the exact same frame after a top-tier art and lighting overhaul.
```

Then it asks for the five things that make the screenshot look weakest, and lists what to keep exactly the same.

We had to add to that list. Left alone, the painter turned a night forest into day, planted trees outside a door and changed somebody’s face.

Each place also gets its own words for the hour and the light. These are the waterfront’s:

```prompt The Waterfront’s Light
Deep night on a dead waterfront. The main light is cold blue-green moonlight through sea mist, and the shadows stay blue-green and dark. Small amber lamps and one red lamp are the only warm light.
```

Here’s the target it painted:

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/how-i-prompt-claude-to-build-3d-game-environments/waterfront-target.webp" alt="The painted target for the waterfront, with wet stones mirroring the lamps and a ruined tower in the mist" width="1600" height="1067" />

Claude also names two to four things in each shot that have to hold up. One of the waterfront’s was “Wet worn paving with puddles that mirror the lamps”. Each one passes or fails by itself.

### Somebody Else Scores It

The Claude that built it doesn’t get to grade it. A fresh one gets the target, the new frame and this:

```prompt The Judge
You are judging a 3D game set against a target picture of the same frame. You did not build it. Judge only what you see.

Name the thing, what is wrong with it, and what would fix it. "The mast looks fake" is no use. "The mast is one smooth cylinder: give it grain, iron bands and a taper" is.
```

It scores shape, materials, light, detail and close-up, two points each. That’s trimmed, the whole thing is in [the skill](https://github.com/johnpolacek/d20adventures.com/blob/main/.agents/skills/stage-dream-loop/SKILL.md).

The scores wander. One view of [Silverhand’s hideout](https://d20adventures.com/settings/realm-of-myr/assets/places/silverhand-hideout?view=stage) got anything from 6.2 to 7.2 with little changed. So before any scoring, another judge sees the best round so far and the new one, shuffled, and picks the one closer to the target. If the new one loses, it comes back out.

### Rounds That Lose

The waterfront went from 6.5 to 7.2 to 7.8. Round 3 scored a hair higher, but the side-by-side judge liked round 2’s wall, gutter and sky better. Round 4 took the best of both and got 7.9.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/how-i-prompt-claude-to-build-3d-game-environments/hideout-door-before-after.webp" alt="The hideout door on the waterfront before and after, with the red lamp lighting more of the stone on the right" width="1808" height="600" />

Silverhand’s hideout had a round where the tarps came out shiny like wet plastic. That one got tossed. The [ambush lanes](https://d20adventures.com/settings/realm-of-myr/assets/places/kordavos-ambush-lanes?view=stage) used all five rounds and stopped at 6.8, when the bar is 8.

I still get the last pick. Opus 5.6 won six of seven blind views of the [Valkarr forest](https://d20adventures.com/settings/realm-of-myr/assets/places/valkarr-forest-trail?view=stage), and I kept the one Astra 6.3 made.

### Without My Repo

My one-liner only works because the skill is sitting there. Here’s the whole thing boiled down for any Three.js game. I haven’t run it in exactly this form:

```prompt Build a 3D Environment
Build [the place] as a 3D environment in my game.

Mood: [one sentence]. Time of day: [hour]. Main light: [where it comes from, and its color].

Don't move the characters, cameras or collision. Stay above [frame rate] on [device]. How you model, texture and light it is up to you.

1. Build a first pass and screenshot it from the game's own camera.
2. Have an image model paint over that screenshot as the same frame with much better art and lighting. Same camera, layout, characters and time of day. That's the target, and it doesn't change.
3. Name two to four things in the shot that have to hold up.
4. Improve the build, then take the same screenshot.
5. Give a fresh agent the target, the best round so far and the new one, in shuffled order. Ask which is closer to the target, and what to fix first.
6. If the new round loses, undo it. Stop after five rounds.

Keep the old version so I can compare them.
```

The whole process, props and textures included, is at [D20Adventures.com/assets](https://d20adventures.com/assets#environments). Go walk around the [Kordavos Waterfront](https://d20adventures.com/settings/realm-of-myr/assets/places/kordavos-waterfront?view=stage) and press B to flip between the old one and the new one!
