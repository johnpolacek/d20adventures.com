# Held-Out Eval Suite

These cases test whether GM prompt or rules changes generalize beyond the visible practice suites (`check-probes.json`, `scene-probes.json`, `playtest-plans.json`).

## Rules

- Do **not** read or tune against the JSON files in this folder while iterating on GM prompts or rules.
- Iterate on the practice suite (the default) and deterministic unit tests first.
- Run `--suite holdout` once a change is ready to judge generalization.
- When an agent runs the held-out suite itself, pass `--blind` so only the aggregate pass/fail counts are printed and individual held-out prompts stay unseen.
