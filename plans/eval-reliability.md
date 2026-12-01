# Eval reliability

Opened 2026-11-30 from Andy Peng's "Evals" post. The tooling is built. What remains spends the model's usage, so it waits on John's go. Delete this file when the three steps below are done.

## Built

- `check:probe --runs k`: a probe passes only when every run does. The summary counts probes right every time, right at least once, flaky, and wrong every time, with call times and tokens. `--fail-fast`, `--baseline`, `--effort`.
- `scene:probe` counts a crashed run or an unjudged round against the run, not as clean.
- `playtest:sweep` passes a run that ends where its plan should with no errors and no repeated line, and counts plans right every time, flaky and always wrong.
- `--effort` reaches the GM in probes, scenes and playtests. Each GM trace line records its model and effort.
- `failure:sample` drew 60 rounds. Claude read them: 20 wrong after a recheck, in six named failures (`apps/desktop/scripts/failure-samples/2026-11-30.json`). Two new check probes come from it: `keep-stabbing-silas` and `shoot-through-the-window`, which grades an attack's cover.
- `judge:labels`: 90 candidate rounds in `judge-labels.json` (12 train, 39 dev, 39 test), a blind labeling page, and a score of the judge against the labels. The judge is pinned to `claude-opus-5-5` at medium effort, and scene probes and the scene judge now run as it.

## Remaining

1. Done 2026-11-30. The scene judge now asks four questions: invented exit and against the notes (off the rails), and continuity and stalled (faults, not off the rails). Claude labeled the 90 rounds blind on all four. The rubric was tuned on the 39 dev rounds, and five dev labels the judge showed wrong were corrected. On the 39 held-out test rounds, scored once: good rounds passed 89 to 100% on every question, bad rounds caught 1 of 1 invented exit, 1 of 2 against the notes, 4 of 5 continuity, 4 of 4 stalled. Few bad rounds per question, so each catch rate swings widely: add failing rounds when new ones are found.
2. Compare two effort levels on 40 to 60 hard probes at `--runs 3`: every-time rate, tokens, and median and p95 call time. Check any winner on a scene probe or playtest slice before changing the app's default.

## Found, not fixed

The failure sample found GM faults these steps measure but do not fix. Each is in the failure file with its rounds. On 2026-11-30 the boat probes ran 3 times each (`.logs/baselines/boat-runs3.json`): 10 of 11 every time. The window shot now gets half cover (AC 12 + 2) and "keeps stabbing Silas" reads as an attack every time, so those two rounds came from older sweeps. `attack-banished` was flaky at 2 of 3 and is fixed (5 of 5). A foe can now yield on its own turn or in a round end the notes call for, which takes it out of the fight. The "closing beats left out" round (kord-tavern#9) was misread: its round end tells the last bell and bed. The other stalled-pacing rounds are static round ends with no note that asks for more, a question of taste the scene judge would need a question for.
