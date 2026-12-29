# Demo to Desktop

Opened 2026-12-29. Status: the ending, the next page and Part 1 are built, not deployed. The app’s first screen and Part 2 are not started. Learn where players stop between finishing The Midnight Summons on the website and playing Covert Cargo in the desktop app.

Example: Sam finishes the demo, presses Continue and copies the install prompt, which carries the code K7Q2. The app opens and Sam agrees to share stats, so the app sends K7Q2 with them. We now see one path from demo to Covert Cargo. If Sam says no, we know only that the prompt was copied.

## What exists

- Demo players are signed in, so each demo game already belongs to an account.
- The app asks once to share gameplay stats, under a random installation ID (`apps/desktop/src/playtesting-prompt.tsx`). Production accepts them: checked 2026-12-29.
- `/admin/playtesting` shows opted-in sessions, by adventure and encounter.
- `/install.sh` and `/install.ps1` are counted by day and platform, with no IDs. The privacy policy promises that.
- Linking an account sends a separate device ID, not the stats ID, so the two do not meet.

## Part 1: website steps

Each step is kept once per player, adventure and day, with its time:

| Step | When |
| --- | --- |
| Demo finished | Already saved on the game |
| `continue`, `page` | They press Continue the Story, and see the next page |
| `no-tool` | They answer Not Yet to having an AI tool |
| `copy`, `download`, `guide` | They copy the prompt, or open the download or the guide |
| `email`, `email-open` | They email themselves the link, and open it |
| `share`, `combat` | They ask a friend to host, or play the combat demo |

The list is `lib/demo-next/steps.ts`, saved by `convex/demoSteps.ts`. The page is `/settings/realm-of-myr/covert-cargo/continue`.

- Signed in, a step is saved with the account. Signed out, it only adds to a daily count.
- Steps are deleted after 180 days. A failed write never holds up the page.
- `/admin` shows the count at each step, and the players behind it. Admin accounts are left out.

## Part 2: the install code

1. Copying the prompt makes a random code. It is saved with the account, or with none when signed out. It expires after 90 days.
2. The prompt names the code, and `public/host.md` tells the agent to pass it to the installer.
3. The installer writes the code to the app’s data folder. It does not send it anywhere.
4. The app sends the code with its stats only after the player agrees. The server then ties that installation to the code.
5. Someone who already shares stats is asked again, since their first yes did not cover this.

The code is only a label. It gives no access to an account or a game. It misses people who download straight from GitHub, and it can be passed to a friend, so it shows a likely path and not proof.

## Privacy

- No IP addresses, device fingerprints or tracking cookies are used to tell people apart.
- The app’s question says, in plain words, that sharing also connects app play to the website account the prompt came from.
- `/privacy` is updated before either part ships: website steps for Part 1, the code for Part 2. The daily install counts stay anonymous.
- **Delete my shared data** removes the tie as well. The site has no automatic account deletion, so a request to delete an account must also clear its `demoSteps` rows, and its codes, by hand.
- Transcripts keep their own separate permission.

## The way there

Mock-ups: `lab/demo-finish-designs`. Steps 1 and 2 are built, with John’s later wording.

1. **The ending.** The closing panel shows Covert Cargo with one button, Continue the Story. A Thalbern who refused the druid’s charge needs his own line there, since he has not agreed to go.
2. **The next page.** It says Thalbern is theirs, and that they, the AI or a friend can play Lyra and Poppen. Then it asks whether the player has Claude Code or Codex. Everyone pastes the same prompt, and their own AI tool installs Node and the app. Someone without a tool gets one step more, to install it.
   - Node is not packed into the app: many players are developers who have it, and the AI handles the rest. Look at it again if the steps show people stopping there.
   - A phone or tablet can join a game but never host one. The device decides, not the screen’s width. It offers Email Me the Link, Ask a Friend to Host (the share menu) and the combat demo.
3. **The app’s first screen.** It checks for Node and an AI, gives a fix for whatever is missing, and opens on Covert Cargo with Thalbern on You and the others on AI.

## Order

1. The ending, the next page and Part 1 with its privacy text. Needs a site and Convex deploy. So few people finish now that waiting for a before and after would show little.
2. The app’s first screen. Needs a desktop release.
3. Part 2 with its privacy text, once Part 1 has numbers. Needs a site and Convex deploy, then a desktop release.

Email the few people who have finished the demo now, without waiting for any of this. Ask what stopped them.

## Done when

- A test player’s path shows from demo finished to a Covert Cargo session.
- A player who declines sends no code, held by a test.
- Deleting shared data removes the tie, held by a test.
