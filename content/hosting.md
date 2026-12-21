---
title: How Hosting Works
description: Host a game on your computer with your own AI as the Game Master, and your friends join from their browser.
image: "https://d20-public.s3.us-east-1.amazonaws.com/images/updates/hosting/how-a-turn-works.webp"
---

The solo demo plays right on the website, but every other adventure in D20 Adventures is hosted. One person runs the game in the [desktop app](https://github.com/johnpolacek/d20adventures.com/releases/latest) on their computer, and everyone else plays in a browser.

The Game Master is an AI CLI you already have: Claude Code, Codex, Grok or Antigravity. The app runs it on your machine, under your own sign-in. So every turn at the table, yours and your friends’, runs on your plan.

### What Happens on a Turn

<img src="https://d20-public.s3.us-east-1.amazonaws.com/images/updates/hosting/how-a-turn-works.webp" alt="How a hosted turn works: friends play in any browser, d20adventures.com holds the live table and job queue, and your computer runs the desktop app, AI CLI and 5E rules engine" width="1600" height="820" />

- A friend says what their hero does, on the website.
- The website saves it as a job for your game.
- Your app picks up the job, and your CLI runs the GM with the 5E rules.
- The result goes back to the website, and everyone’s screen moves on.

The game lives on the website, and your app is the GM. If you close it, or your computer goes to sleep, friends see “The host’s app is offline” and their actions wait until it comes back. So keep it open and awake while you play.

### What You Need

- A Mac (Apple Silicon or Intel), Linux on x86_64, or Windows on x64.
- Node.js 24 or newer.
- One of those CLIs, signed in. Codex or Grok can also paint the heroes your friends make.
- A free account on [d20adventures.com](/), linked to the app.

Your friends need a browser and a free account. Nothing to install.

### Setting Up

The easy way is to hand the setup to an agent. The [playtest page](/playtest) has a prompt to paste into Claude Code. It follows [host.md](/host.md) to check your computer, install the app and walk you through the clicks one at a time. The guide is plain text, so you can read it first, or just follow it yourself.

Once the app is open and linked, pick an adventure and set each hero to You, AI or Invite. Play in this order to carry your heroes and choices forward, or start with a new party in Welcome to Kordavos. Here’s how many heroes each adventure takes.

- [The Midnight Summons](/settings/realm-of-myr/the-midnight-summons): 1
- [Covert Cargo](/settings/realm-of-myr/covert-cargo): 3
- [The Road to Kordavos](/settings/realm-of-myr/the-road-to-kordavos): 1 to 4
- [Welcome to Kordavos](/settings/realm-of-myr/welcome-to-kordavos): 3 to 5

<img src="https://d20-public.s3.us-east-1.amazonaws.com/images/updates/hosting/party-setup.webp" alt="Setting up Covert Cargo in the desktop app, with Lyra set to You, Poppen set to AI, Thalbern set to Invite and Claude chosen as the Game Master" width="1440" height="900" />

You can play a hero too, or just watch. Friends pick from the premade heroes, bring their own, or either. The Hosting screen has an invite link for each open seat. When a friend makes a new hero, your GM writes the hero’s story and how they arrive in the opening scene, and you can choose to approve each one before they sit down. Once everyone is at the table, click Start.

It’s still in alpha, so expect some rough edges. Use Give Us Feedback in the game or the [contact page](/contact) to tell me what broke. Ready to run a table? [Become a playtester](/playtest).

Want to run your own server outside d20adventures.com? The platform is open source under AGPL-3.0 [on Github](https://github.com/johnpolacek/d20adventures.com#self-hosting).
