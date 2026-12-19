---
moduleOrder: 49
sceneTitle: "Aftermath"
sectionTitle: "The Covenant of The Cowl"
id: "the-dust-settles"
type: "encounter"
title: "The Dust Settles"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "old-grand-library"
landmark: "kordavos/old-grand-library"
lighting: "bright"
onEnter:
  setFlags:
    kordavos.ending: "the-dust-settles"
variants:
  - when: { all: [{ flag: "ball.bishopSecret" }, { alive: "bishop-nicolai" }] }
    intro: |
      Nicolai reaches for the seal. Danica slides the document past him to the governor.
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726275316858"
---

## Intro

In the Old Grand Library Sister Danica locks the Key of Ilmarin in a plain oak chest. She alone keeps it for the Church. At the reading table the Imperial governor witnesses the ceasefire and signs a promise of a public hearing into Mikhail Antonov's death.

Elara comes looking for the boy who left ink on the supper cloth. When Joran tells her what he did at the ball, she takes a long time to answer. “Sit down. This time you’re going to tell me everything.”

Neither house touches the payroll. The watch holds the gates. The terms must go north for the Margrave's seal.

## GM Notes

This ends Welcome to Kordavos. Keep the royal archives sealed. Only survivors can ride north.
