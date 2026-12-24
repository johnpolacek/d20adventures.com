# Host a D20 Adventures Game

This guide is for an AI coding agent helping someone host a game. The host runs the game in the desktop app on their own computer, and friends join in a browser. To play solo, follow the same steps with no friends: keep a hero on You and none on Invite, click **Play**, and skip steps 4 and 6. Solo play needs no account. You do the terminal work. The person does the clicking, so give them one step at a time and wait for them to say what they see.

Steps marked **Person step** are theirs alone. At each one, stop, tell them what to do, and wait until they say it worked. Do not go on to the next step first, and never guess what they saw.

If the person asked to learn about hosting, explain it first: what gets installed, what runs on their computer, what it costs and what friends need. Run nothing and install nothing until they say they want to go ahead.

## 1. Agree on the game

Ask whether they want to play solo or with friends (and how many), and which adventure, unless they said. Seats count every hero: each friend's, the host's if the host plays, and any the AI plays. The host can also just watch.

- The Midnight Summons: 1 hero. Solo, or one friend plays and the host watches.
- Covert Cargo: 3 heroes.
- Welcome to Kordavos: 3 to 5 heroes.

Tell the host two things now: every player's turn runs on the host's own AI CLI and its plan, and the app must stay open, with the computer awake, while friends play. A solo player needs only the first.

## 2. Check the computer

Check these before installing. Say what is missing, help fix it, and install nothing until all pass.

- **System.** There are builds for macOS on Apple Silicon and Intel, Linux on x86_64, and Windows on x64.
- **Node.js 24 or newer, where the app looks.** On a Mac the app does not read the shell's PATH. It runs the first `node` found in these folders, in order: `~/.local/share/fnm/aliases/default/bin`, `~/.volta/bin`, `~/.local/bin`, `/opt/homebrew/bin`, `/usr/local/bin`, `/usr/bin`. On Windows: `%ProgramFiles%\nodejs`, then PATH. Run that first `node` with `--version`. A Node from nvm, asdf or mise is not found, so link it and check again: `mkdir -p ~/.local/bin && ln -sf "$(node -p process.execPath)" ~/.local/bin/node`.
- **An AI CLI, signed in.** It runs the Game Master: Claude Code (`claude`), Codex (`codex`), Grok (`grok`), Antigravity (`agy`) or OpenCode (`opencode`). The app looks in `~/.local/bin`, the fnm and Volta folders above, `~/.bun/bin`, `~/.grok/bin`, `~/.opencode/bin`, `/opt/homebrew/bin` and `/usr/local/bin`, and on Windows `%APPDATA%\npm`. It offers every CLI found, and uses the first copy of each in that order. Run the copy it will use with one real request, such as `claude -p hi` or `codex exec hi`. The app lists a signed-out CLI as ready, then fails on the first turn.
- **A CLI kept somewhere else.** One installed under nvm, asdf or mise is not in those folders, so link it: `ln -sf "$(command -v codex)" ~/.local/bin/codex`.
- **Linux only.** The AppImage needs FUSE 2 (`libfuse2` on Ubuntu) and a desktop session.

## 3. Install the app

Read the script, then run it. It downloads the latest release, installs it and opens it.

- Mac or Linux: read https://d20adventures.com/install.sh, then `curl -fsSL https://d20adventures.com/install.sh | sh`
- Windows, in PowerShell: read https://d20adventures.com/install.ps1, then `irm https://d20adventures.com/install.ps1 | iex`

If the app is already installed, run the script anyway: it replaces the app with the latest release and keeps saved games. It quits the app first, which stops a game being hosted, so ask before updating.

**Person step.** If you are not allowed to open apps, ask the person to open D20 Adventures.

## 4. Link the account

Skip this step for a solo game, which needs no account. Hosting friends needs a free account linked to the app. An app that is already linked, with the account's picture at the top right, skips this too.

**Person step,** all of it.

1. The person clicks **Link Account** at the top right of the app. Their browser opens https://d20adventures.com/desktop/link with a code filled in, and the app shows the same code.
2. On the website they sign in, or sign up free, then click **Link**.
3. The app shows the account's picture in place of **Link Account**.

## 5. Start the game

**Person step,** all of it.

1. Click **Begin**, then **Play** on the adventure.
2. On the party screen each hero has **Who plays**: You, AI or Invite. Set a hero to **Invite** for each friend. The host leaves one on You to play too. A solo player leaves one on You and none on Invite.
3. Above the heroes are two shortcuts. **Solo** puts every hero on You. **Open Invite** lets each friend choose a premade hero or make their own.
4. Under **Game Master**, pick the CLI checked in step 2. It goes back to Claude each time the app opens.
5. Solo, click **Play**. The Midnight Summons also offers **Play with Tour**, which shows a new player around. With friends, click **Invite**, which replaces Play once any hero is set to Invite.

## 6. Invite friends

**Person step,** all of it.

1. The **Hosting** screen lists an invite link for each open seat, with a **Copy** button. The host sends one to each friend.
2. A friend opens the link, signs in or signs up free, picks a hero and clicks **Join**. If the button says **Ask to Join**, the host approves them under **Asking to join**.
3. Friends appear under **At the table**. The host clicks **Start**.

If the host closes the app, friends see “The host’s app is offline” and their actions wait until it returns.

## If something goes wrong

- “Install Node.js 24 or newer to run the local GM” or “The local GM stopped”: the app found no Node, or an old one. Redo the Node check.
- “Install Claude Code, Codex, Grok, Antigravity, or OpenCode”: no CLI is in the folders the app searches, so Play and Invite stay disabled. Redo the CLI check, then quit and reopen the app.
- “could not finish this request. Check its sign-in or usage limit”: the CLI is signed out or out of usage. Redo the CLI check, or pick another under Game Master. On a Mac, an app older than 0.1.3 cannot start a CLI installed with npm, so update the app.
- Linking fails on Linux: the app saves the link in the system keyring, so one must be running.
- To see what is running: `pgrep -fl "D20 Adventures"` for the app, and `pgrep -fl host.cjs` for a hosted game.
- To report a problem, use **Give Us Feedback** in the top bar during play, which asks for a linked account, or https://d20adventures.com/contact.
- The app's code is in `apps/desktop` at https://github.com/johnpolacek/d20adventures.com.

## Report the result

When the game is running, or you are stuck, end with this list. Mark each line done, skipped or failed, and say why for any that are not done.

- Node.js 24 or newer, where the app looks
- AI CLI answered a real request
- App installed, latest release
- Account linked (skip when solo)
- Adventure chosen, Game Master picked
- Invite links sent (skip when solo)
- Game started

Then give the person one next step: fix what failed, or enjoy the game.
