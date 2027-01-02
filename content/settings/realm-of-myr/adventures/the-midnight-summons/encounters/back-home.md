---
moduleOrder: 8
sceneTitle: "Path Through The Dark Forest"
sectionTitle: "Journey to the Standing Stones"
id: "back-home"
type: "encounter"
title: "Back home"
settingId: "realm-of-myr"
location: "thalberns-forest-home"
adventureId: "the-midnight-summons"
landmark: "valkarr-woods/thalberns-home"
lighting: "bright"
rest: long
onEnter:
  setFlags:
    summons.pledgedToWollandora: false
variants:
  - when:
      flag: "summons.turnedOnWollandora"
    opening: |
      Dawn filters through the pine needles over Thalbern's quiet forest cottage.

      Wollandora is gone, her trust broken where he raised steel against an old friend. Whatever troubled the Valkarr woods last night will find no answer from him now. Thalbern tends his own hearth alone and leaves the forest's secrets to the trees.
  - when:
      all:
        - notFlag: "summons.reachedStones"
        - notFlag: "summons.turnedOnWollandora"
    opening: |
      Dawn filters through the pine needles over Thalbern's quiet forest cottage.

      He never reached the Old Standing Stones, and whatever Wollandora meant to tell him there stays unspoken in the dark woods. While the Mordava runs past the edge of the trees, Thalbern tends his own hearth and keeps to his own quiet life.
image: "https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/back-home.png"
---

## Intro

Dawn filters through the pine needles over Thalbern's quiet forest cottage. Wollandora's warning still lingers in the cold morning air — stolen relics, elven kin, and a city he wants no part of.

He turned her down and kept his independence. While the Mordava runs dark past the edge of the trees, Thalbern tends his own hearth and leaves Kordavos's quarrels to the city folk.

## GM Notes

Thalbern is fully healed from any wounds or fatigue from the previous night, having chosen to stay out of the summons on his own terms.
