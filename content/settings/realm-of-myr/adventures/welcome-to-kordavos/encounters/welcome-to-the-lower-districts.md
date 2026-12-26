---
moduleOrder: 15
sceneTitle: "The Lower Districts"
sectionTitle: "The Black Market"
objective: "Search the Lower Districts for word of the Covenant and of Joran."
id: "welcome-to-the-lower-districts"
type: "encounter"
title: "Welcome to the Lower Districts"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "lower-districts"
landmark: "kordavos/lower-districts"
mode: "exploration"
lighting: "dim"
factionEffects: ["house-raskov"]
hotspots:
  - id: "stall"
    kind: "place"
    label: "Alley Vendors"
    prompt: "Ask the wary street vendors along the lane about Silverhand and the Covenant"
    note: "Locals grumble about the watch, the Raskovs, and the noble houses; Silverhand's name makes them clams up."
    at: [-0.4, -26.0]
    radius: 2.0
    height: 1.8
  - id: "alleyMouth"
    kind: "exit"
    label: "Shadowed Alley Mouth"
    prompt: "Push deeper into the crowded Lower Districts lane past the shadowed alley mouth"
    note: "Crooked tenements lean overhead as the street narrows into the bustling alley where halfling urchins weave through the crowd."
    to: "beset-by-street-urchins"
    at: [-3.6, -7.5]
    radius: 1.8
    height: 2.2
  - id: "cart"
    kind: "prop"
    label: "Broken Handcart"
    prompt: "Check around the overturned handcart crowding the muddy lane"
    note: "Street urchins and pickpockets use the narrow bottleneck by the cart to size up outsiders."
    at: [1.0, -5.0]
    radius: 1.6
    height: 1.5
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726428910497"
---

## Intro

Past the docks, the streets give way to the shadowy alleys of the Lower Districts. The air is stale, and the leaning buildings shut out the sun.

Here secrets are traded like coin. Dark tenements loom, crooked alleys twist like a maze, and the streets are slick with refuse.

## GM Notes

Players arrive from the docks. They have met Lady Astrid, and unless they turned her down they carry her invitation and her ask to learn what the streets whisper about the Covenant. They may know the Key of Ilmarin is missing from the stolen shipment.

They may come to:
1. **Find Silverhand**: a smuggler who works the Black Market here and was seen with Joran Antonov.
2. **Learn of the cowl-wearers**: called the Covenant of the Cowl, if Astrid named them.
3. **Find Joran**: last seen heading here to meet dangerous people.

The streets feel hostile and secretive. Locals are wary of outsiders. For a bribe or a social check they grumble about the guard, the Raskovs and the noble houses, and say Silverhand is a name best not spoken. No one here tells where the Black Market is or how to get in. That is the next scenes' work. Searching around the overturned handcart (`cart`) and the mud in the lane turns up only splintered crates, spilled produce, and ordinary wheel ruts — no hidden tracks or Covenant symbols. The walls, doorposts and beams here carry only old scrapes and weathered carving, and no market mark: those begin deeper in (`finding-the-black-market`) — while street urchins watch outsiders' purses from the bottleneck. If bribed or questioned about hooded walkers, the urchins know nothing of the Covenant or secret doors and only point up the lane under the tenement arch where hooded folk pass without sign or password and scatter into the crowded market streets. This scene is atmosphere and sets up the pickpockets in the next.

The vendors in the lane sell plain pots and trinkets. Detect Magic finds nothing on any of it. A vendor who is threatened only shuts up shop talk: Intimidation is DC 12, like the other checks here, and wins the same grumbles and no more.

Give the party space to size up the lane and question wary vendors before pressing deeper into the market streets.

**Approaches (Talk / Sneak / Fight):** **Talk:** Ask shopkeepers and street sweepers about the Covenant or Joran (Persuasion DC 12) to gather leads without drawing trouble. **Sneak:** Keep cloaks pulled close and coin hidden (Stealth or Perception DC 13) as you pass the crowded alleyways. **Fight:** Looking for trouble in the Lower Districts only draws local toughs and watch patrols before you find the Black Market.

## Transitions

- To [[encounter:beset-by-street-urchins]] when the party presses deeper into the crowded market streets of the Lower Districts.
