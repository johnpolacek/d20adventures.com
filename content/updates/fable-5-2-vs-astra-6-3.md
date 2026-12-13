---
title: "Fable 5.2 vs Astra 6.3 for 3D Game Assets"
date: 2026-12-13
draft: true
description: "Putting GPT-6.3 Astra head to head against Claude Fable 5.2 on two 3D game environments and a rigged character for D20 Adventures, with the prompts and live before-and-after comparisons."
image: "https://d20-public.s3.us-east-1.amazonaws.com/images/updates/fable-5-2-vs-astra-6-3/dragonbone-hearth-astra.webp"
header: /images/updates/fable-5-2-vs-astra-6-3.webp
---

I’ve been building 3D scenes for [D20Adventures.com](https://d20adventures.com) with Claude Fable 5.2, and then paying $2.30 per character render with rigging for [Hi3D](https://hi3d.ai) and [Hyper3D](https://hyper3d.ai). GPT-6.3 Astra just came out, so I put it to the test to see if it could replace my pipeline.

I tested it on three real assets from the game: an indoor tavern, a midnight forest, and our main character, Thalbern. You can open [the Dragonbone Inn](https://d20adventures.com/settings/realm-of-myr/assets?env=dragonbone-inn&view=iso&scene=welcome-to-kordavos/the-dragonbone-inn&look=codex), [the Valkarr Forest Trail](https://d20adventures.com/settings/realm-of-myr/assets?env=valkarr-forest-trail&view=iso&scene=the-midnight-summons/broken-silence), or [Thalbern](https://d20adventures.com/settings/realm-of-myr/assets?id=thalbern&compare=1&view=face&lod=0&clip=Idle&at=0.6) right now and press **B** to flip between versions from the exact same camera angle.

For every test I kept the same rule. Don’t tell the model how to build it, and don’t let it peek at the existing version. Give it only the early blockout or character cards, the hard limits (layout, cameras, frame rate), and let it generate its own textures, render screenshots, and critique its own work.

### The Dragonbone Inn

The Fable 5.2 version of the Dragonbone Inn took five rounds of Anshu Chimala’s [Dream Loop](https://github.com/achimala/dream-loop) ([shared on X](https://x.com/anshuc/status/2097001438736166960), adapted in our [stage-dream-loop skill](https://github.com/johnpolacek/d20adventures.com/blob/main/.agents/skills/stage-dream-loop/SKILL.md)) and stalled short of its 7.5 bar at 6.0 for the wide room, 4.5 for the hearth, and 5.9 for the table ([scorecard on Github](https://github.com/johnpolacek/d20adventures.com/blob/main/asset-library/scorecards/dragonbone-inn-look.md)). The dragon skull still read as tubes and cones, and shared furniture and flame pieces held the room back.

I ran Astra 6.3 on it first, pointing it at the bare early layout from git (`b271b9e4^`) and asking it to make its own version from scratch.

```prompt Dragonbone Inn Prompt (Excerpt)
Build the Dragonbone Inn as a 3D set for D20 Adventures, a fantasy roleplaying game. Make it the best-looking place in the game, somewhere players want to linger.

How you do it is up to you: the design, models, materials, light and tools. Generate your own images whenever they help, for concept art, textures or anything else.

Where to look:
- content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-dragonbone-inn.md
- content/settings/realm-of-myr/art-direction.md
- packages/stage/AGENTS.md
- git show b271b9e4^:packages/stage/src/sets/realm-of-myr/dragonbone-inn.json (rough early layout)

What has to hold:
- The story still plays here: the walls, doors, cast positions and cameras stay put.
- It runs in the game's own stage at 12 frames a second or better with the cast in.
- The other sets look the same as before, including the inn's morning version.

The repo has a newer version of this inn. Please don't study it or its scorecard. We want your own take, and will compare the two afterward.

Treat this as an iterative art direction process. Render the scene, inspect screenshots from every gameplay camera, critique your own work, and improve it. Repeat until further iterations produce diminishing returns. Don't settle for technically correct. Be your own harshest art director.

When done, I want to be able to see it in asset library and be able to compare it to the previous version.
```

What came back was much better on the first run. It built a separate set of custom builders under [packages/stage/src/builders/longhouse](https://github.com/johnpolacek/d20adventures.com/tree/main/packages/stage/src/builders/longhouse) and generated six custom WebP textures with OpenAI image generation for quarried granite, pitted bone, embers, crackling roast skin, woven banners, and the dusk quayside outside the windows.

<img src="https://d20-public.s3.us-east-1.amazonaws.com/images/updates/fable-5-2-vs-astra-6-3/dragonbone-room-fable.webp" alt="The Dragonbone Inn wide room built with Fable 5.2" width="1400" height="900" />

<img src="https://d20-public.s3.us-east-1.amazonaws.com/images/updates/fable-5-2-vs-astra-6-3/dragonbone-room-astra.webp" alt="The Dragonbone Inn wide room rebuilt with Astra 6.3" width="1400" height="900" />

The biggest jump is the hearth. Instead of stacking cones and cylinders, Astra wrote a `MarchingCubes` sculpt in [drake.ts](https://github.com/johnpolacek/d20adventures.com/blob/main/packages/stage/src/builders/longhouse/drake.ts) for one continuous dragon cranium with real eye sockets and curling horns. It added a roasting spit, holly and dripping candles along the mantel, diamond-leaded windows, and local flame halos in place of a full-screen bloom haze.

<img src="https://d20-public.s3.us-east-1.amazonaws.com/images/updates/fable-5-2-vs-astra-6-3/dragonbone-hearth-fable.webp" alt="Close-up of the Dragonbone Inn hearth and dragon skull built with Fable 5.2" width="1400" height="900" />

<img src="https://d20-public.s3.us-east-1.amazonaws.com/images/updates/fable-5-2-vs-astra-6-3/dragonbone-hearth-astra.webp" alt="Close-up of the Dragonbone Inn hearth and dragon skull rebuilt with Astra 6.3" width="1400" height="900" />

[Explore the Dragonbone Inn comparison](https://d20adventures.com/settings/realm-of-myr/assets?env=dragonbone-inn&view=iso&scene=welcome-to-kordavos/the-dragonbone-inn&look=codex) and press **B** to toggle between Fable 5.2 and Astra 6.3.

### Valkarr Forest Trail

Next I tried an exterior: the Valkarr Forest Trail, the first place players see when they start [The Midnight Summons](https://d20adventures.com). It’s shared across four encounters, so whatever it builds has to hold up from 25 gameplay cameras and stay smooth with animated figures moving through it.

```prompt Valkarr Forest Trail Prompt (Excerpt)
Build the Valkarr Forest Trail as a new 3D environment for The Midnight Summons in D20 Adventures, a fantasy roleplaying game.

This is the first environment players see when they start the game. Make it extraordinary. I want players to immediately feel like they've stepped into a living, ancient fantasy world. Start with the opening encounter, Broken Silence.

Thalbern is walking alone through an ancient elven forest near midnight. The canopy is dense. Something enormous is moving through the darkness ahead.

You have complete creative freedom to rebuild the environment from scratch. Use whatever combination of techniques produces the highest-quality result within the game's performance requirements. Generate your own images whenever useful, including concept art, texture maps, foliage, atmospheric elements and visual references. You can use local Blender at /Applications/Blender.app.

For an early version with the original layout:
git show 8b207b95:packages/stage/src/sets/realm-of-myr/valkarr-forest-trail.json

The repo has a newer version of this environment. Please don't study its visual implementation, renders or scorecard.

What has to hold:
- Preserve the original gameplay layout, landmarks, paths, cover, cast positions, movement, staging and cameras.
- Thalbern must remain clearly readable in the darkness.
- Verify your new environment with all four encounters at 12 FPS or better with the cast present.
- Publish directly into the Asset Library as a separate, interactive 3D version with B-key comparison.

Follow the repository's stage dream loop process. Be your own harshest art director.
```

In [Codex](https://github.com/openai/codex) (`gpt-6.3-astra`, `xhigh` effort), Astra ran five dream-loop rounds on its own, spinning up fresh judge, blind-pair, and preservation subagents each round (16 subagent runs in total, about 44.7M tokens). It painted its own target frame, generated custom transparent foliage and distant-grove cutout atlases, grew fluted trunks and twisting buttress roots around the original tree anchors, and added wet trail reflections, drifting spores, and small clusters of glowing amber mushrooms ([forest builder on Github](https://github.com/johnpolacek/d20adventures.com/tree/main/asset-library/alternatives/valkarr-forest-trail)).

Its blind judge score went from 3 to 6.5 out of 10, and every blind comparison preferred the newer pass. Even with up to 2.26 million triangles and 36 draw calls, it ran at 47.8 to 60.2 FPS on my M3 Mac.

<img src="https://d20-public.s3.us-east-1.amazonaws.com/images/updates/fable-5-2-vs-astra-6-3/valkarr-fable.webp" alt="Valkarr Forest Trail in Broken Silence built with Fable 5.2" width="1400" height="933" />

<img src="https://d20-public.s3.us-east-1.amazonaws.com/images/updates/fable-5-2-vs-astra-6-3/valkarr-astra-first.webp" alt="First Astra 6.3 pass on the Valkarr Forest Trail" width="1400" height="933" />

Astra’s version was way more detailed, though the original still had a few things I liked. I sent one short follow-up:

```prompt Valkarr Forest Follow-Up
the newer version is much better. i think the things i like from the old version is that it feels more like night. the new version is too bright. also i think i liked the blur as things go back in the distance. check the old version for how we did that.
```

Astra removed the override that had dialed back the Stage camera’s depth of field, pulled the cyan mist and wet-trail glare down, and kept enough moonlight on Thalbern so he stays readable. Moving scenes held 45.2 to 48.5 FPS with the distance blur back on.

<img src="https://d20-public.s3.us-east-1.amazonaws.com/images/updates/fable-5-2-vs-astra-6-3/valkarr-astra.webp" alt="Final Astra 6.3 pass on the Valkarr Forest Trail with darker midnight lighting and distance blur restored" width="1400" height="933" />

[Explore the Valkarr Forest Trail comparison](https://d20adventures.com/settings/realm-of-myr/assets?env=valkarr-forest-trail&view=iso&scene=the-midnight-summons/broken-silence) and press **B** to switch between Astra 6.3 and Fable 5.2.

### Thalbern From Scratch

The third test had a real budget attached to it. Welcome to Kordavos still has around 103 characters left to turn into 3D figures, roughly $237 at our current $2.30 rate on [Hi3D v3.0 on fal](https://fal.ai/models/hitem3d/hi3d/v3.0/multi-view-to-3d) (which [Meng To’s post on X](https://x.com/MengTo/status/2123355714693521766) pointed us to) and [Hyper3D rigging](https://fal.ai/models/hyper3d/rigging). You can see [how that pipeline works](/updates/turn-your-character-art-into-animated-3d-figures-with-hi3d-and-blender), or read the full [asset pipeline](/assets). I wanted to know if Astra 6.3 could model and rig Thalbern locally in [Blender 5.3](https://www.blender.org) for $0 and replace those paid services.

```prompt Thalbern From Scratch Prompt (Excerpt)
Make Thalbern as a 3D character for D20 Adventures, a fantasy roleplaying game. Make him the best-looking figure in the game, one that holds up when the camera comes right up to his face.

Target the visual quality of Baldur's Gate 3 or better, consistent with our world's art direction. Treat this as a AAA character art assignment.

How you do it is up to you. The modeling, sculpting, materials, rig, textures, production pipeline and tools are yours to decide. Generate your own images whenever they help. We pay outside services for our figures' models and rigs today, and want to know if you can replace them. Make both yourself. Blender 5.3 is at /Applications/Blender.app.

Where to look:
- public/stage/fixtures/the-midnight-summons/thalbern-front.webp and thalbern-back.webp
- content/settings/realm-of-myr/art-direction.md
- asset-library/README.md

The repo has other Thalbern figures. Please don't study them, their source assets, their implementation or their scorecards.

What has to hold:
- He is recognizably the man on those cards, 1.82 m tall.
- He loads in the asset library and plays Idle, Walk, Shoot and Swing.
- His hands are empty and his blades sheathed.
- Three detail levels: lod0.glb, lod1.glb and lod2.glb.
- He appears as a separate, selectable character in the asset library so I can compare him with the existing Thalbern.
```

Right after starting it, I added one line: *“feel free to improve the cards if you think you can make better 5E fantasy art.”*

Astra generated eight reference and texture swatch plates ([thalbern-new/art/prompts.md](https://github.com/johnpolacek/d20adventures.com/blob/main/asset-library/characters/thalbern-new/art/prompts.md)), sculpted a 211,408-triangle figure in local Blender, built a 67-bone rig with blinking eyelids, and wired up eight animations across all three detail levels for $0.

<img src="https://d20-public.s3.us-east-1.amazonaws.com/images/updates/fable-5-2-vs-astra-6-3/thalbern-oak-and-iron-face.webp" alt="Close-up of Thalbern Oak and Iron, built from scratch by Astra 6.3 in Blender for zero external cost" width="1400" height="975" />

<img src="https://d20-public.s3.us-east-1.amazonaws.com/images/updates/fable-5-2-vs-astra-6-3/thalbern-oak-and-iron-turnaround.webp" alt="Full-body turnaround of Thalbern Oak and Iron in the Asset Library" width="1600" height="803" />

Honestly, it’s pretty impressive that a coding agent sculpted and rigged that from nothing. Still, when I compared it side by side with our existing Hi3D Thalbern, the Hi3D body and proportions held together better, and the from-scratch mesh still had costume and hair intersections that failed our mesh check.

### The Hybrid Pass

Instead of giving up on the character test, I asked Astra the next obvious question:

```prompt Pivot to Hybrid Polish
this was a nice effort but i think the current figure we use in the game for thalbern is superior. however would doing an improvement pass on the current version be worth it? what do you think?
```

Astra’s take was to try a hybrid pipeline: keep paying the $2.30 to Hi3D and Hyper3D for the base model and rig, then let Astra run a local Blender polish pass on the face, eyes, materials, and rigging for $0 more. I told it to try that on Thalbern and wire up a side-by-side comparison.

The first pass (`bf11dd09`) generated a remastered portrait plate and a 2×2 PBR material swatch sheet ([thalbern-hi3d-polish/art/prompts.md](https://github.com/johnpolacek/d20adventures.com/blob/main/asset-library/characters/thalbern-hi3d-polish/art/prompts.md)), sculpted the brow, eye beds, and nose, added blinking eyelids, improved the shoulder skinning, and kept all 20 animation clips intact.

<img src="https://d20-public.s3.us-east-1.amazonaws.com/images/updates/fable-5-2-vs-astra-6-3/thalbern-portrait-before-after.webp" alt="Thalbern portrait comparison, original Hi3D figure on the left and Astra 6.3 Blender polish pass on the right" width="1600" height="1102" />

That first pass was already a big upgrade, and then the real work started. Over the next couple hours I opened him in the Asset Library, took screenshots of what still looked off, and dropped them straight into Codex.

First, the eyes: *“his eyes look weird like they are bulging forward and with too much of a shine reflection on them.”* Astra recessed the eyeballs 5 mm, reshaped the upper eyelids for a hooded gaze, and dialed back the reflections so the room lights stopped washing out his pupils.

<img src="https://d20-public.s3.us-east-1.amazonaws.com/images/updates/fable-5-2-vs-astra-6-3/thalbern-eye-revision.webp" alt="Thalbern eye fix, first polish pass on the left and recessed hooded eyes on the right" width="1600" height="732" />

Next, I watched him draw his bow and asked: *“can you also improve the way he shoots.”* That’s where the limitations showed up. I went three rounds with screenshots pointing out the awkward arm bend, weird fingers, and twisted sleeve, and there was still almost no real improvement.

<img src="https://d20-public.s3.us-east-1.amazonaws.com/images/updates/fable-5-2-vs-astra-6-3/thalbern-shoot-revision.webp" alt="Thalbern bow draw animation before and after three rounds of fixes, showing almost no real improvement" width="1600" height="1222" />

That whole Thalbern session burned 136.4M tokens across nine prompts, and even though it still needs work, the figure was clearly improved. Polished Thalbern is now assigned to all four adventures, and every character in the Asset Library now gets the same **B**-key version history as environments so you can flip through older builds at the same camera angle and animation frame.

[Explore Thalbern’s version history](https://d20adventures.com/settings/realm-of-myr/assets?id=thalbern&compare=1&view=face&lod=0&clip=Idle&at=0.6) and press **B** to compare the polished model with the previous Hi3D version.

### What’s Still Open

On 3D environments, Astra 6.3 is a clear jump over Fable 5.2. Giving it creative freedom and letting it render and critique its own frames worked way better than locking it down to our old target paintings. Astra’s Valkarr Forest Trail is already live as the opening scene for The Midnight Summons, with Fable 5.2 kept behind **B** for comparison.

On characters, we aren’t dropping Hi3D yet. Starting from scratch in Blender proved it’s possible, not that it beats a $2.30 mesh yet. The hybrid workflow (Hi3D + Hyper3D for the base, Astra 6.3 + local Blender for the close-up polish) is the real win for faces and materials, even if animation fixes like the bow shot still hit a ceiling.

I also rolled what we learned straight back into the [asset pipeline](/assets). Environments now start from a place name with `pnpm stage:brief`, review shots in motion with the cast, and ship as live Asset Library comparisons before swapping into play ([stage-dream-loop](https://github.com/johnpolacek/d20adventures.com/blob/main/.agents/skills/stage-dream-loop/SKILL.md)). Figures now have `pnpm assets:review` to put eyes, hands, and elbows side by side across detail levels, plus arm-twist checks in `pnpm assets:arms` so those problems get caught before a build ships.

I ran the updated pipeline across the rest of The Midnight Summons right away, including [the Old Standing Stones](https://d20adventures.com/settings/realm-of-myr/assets?env=old-standing-stones&view=iso&scene=the-midnight-summons/meeting-at-the-stones&look=astra-6.3), [the Owlbear](https://d20adventures.com/settings/realm-of-myr/assets?id=owlbear&lod=0&clip=Idle%20Heavy&at=0.6&compare=1&view=face), and [Thalbern’s forest home](https://d20adventures.com/settings/realm-of-myr/assets?env=thalberns-forest-home&view=iso&scene=the-midnight-summons/back-home&look=astra-6.3), which might be the biggest jump of the bunch:

<img src="https://d20-public.s3.us-east-1.amazonaws.com/images/updates/fable-5-2-vs-astra-6-3/cottage-fable.webp" alt="Thalbern’s forest home built with Fable 5.2" width="1400" height="900" />

<img src="https://d20-public.s3.us-east-1.amazonaws.com/images/updates/fable-5-2-vs-astra-6-3/cottage-astra.webp" alt="Thalbern’s forest home rebuilt with Astra 6.3 using the updated pipeline" width="1400" height="900" />

[Explore Thalbern’s forest home comparison](https://d20adventures.com/settings/realm-of-myr/assets?env=thalberns-forest-home&view=iso&scene=the-midnight-summons/back-home&look=astra-6.3) and press **B** to switch between Fable 5.2 and Astra 6.3.

Compare [the Dragonbone Inn](https://d20adventures.com/settings/realm-of-myr/assets?env=dragonbone-inn&view=iso&scene=welcome-to-kordavos/the-dragonbone-inn&look=codex), [the Valkarr Forest Trail](https://d20adventures.com/settings/realm-of-myr/assets?env=valkarr-forest-trail&view=iso&scene=the-midnight-summons/broken-silence), and [Thalbern](https://d20adventures.com/settings/realm-of-myr/assets?id=thalbern&compare=1&view=face&lod=0&clip=Idle&at=0.6) live in the browser, play the demo at [D20Adventures.com](https://d20adventures.com), or dig into the builders and scripts [on Github](https://github.com/johnpolacek/d20adventures.com).
