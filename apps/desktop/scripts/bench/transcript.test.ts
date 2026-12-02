import assert from "node:assert/strict"
import { test } from "node:test"
import { parseLog } from "./transcript"

const log = `>> start [0.0s, 4 beats]

=== TURN 1 broken-silence
[narration:intro] A sharp crack breaks the hush. @treeLine
   (hero 100% health)
>> reply: Thalbern shouts: “Show yourself!” [6.1s, 3 beats]
[reply:thalbern] Thalbern shouts: “Show yourself!”
[action:thalbern] Thalbern shouts.
[line:thalbern] Show yourself!
   (hero 100% health)
   roll asked of thalbern: Perception DC 10 +3
>> roll d20 19/9 [5.3s, 2 beats]
[roll:thalbern]  Perception 9+3=12 vs 10 success
[move:owlbear] 
   (hero 9% health, level 2 owed)
>> continue [3.3s, 0 beats]
>> reply FAILED [1.0s] the model answered nothing

##### going on to covert-cargo
   (1749159962941 100%, thalbern ?%)
`

test("a playtest log reads into the lines a transcript shows", () => {
  assert.deepEqual(parseLog(log, "thalbern"), [
    { t: "command", kind: "start", seconds: 0, beats: 4 },
    { t: "turn", n: 1, encounter: "broken-silence" },
    { t: "beat", kind: "narration", who: "intro", text: "A sharp crack breaks the hush." },
    { t: "health", of: [{ who: "thalbern", percent: 100 }] },
    // The reply beat names who sent the command, and is not told twice.
    { t: "command", kind: "reply", text: "Thalbern shouts: “Show yourself!”", seconds: 6.1, beats: 3, who: "thalbern" },
    { t: "beat", kind: "action", who: "thalbern", text: "Thalbern shouts." },
    { t: "beat", kind: "line", who: "thalbern", text: "Show yourself!" },
    // Health unchanged is not told again.
    { t: "ask", who: "thalbern", text: "Perception DC 10 +3" },
    { t: "command", kind: "roll", d20: "19/9", seconds: 5.3, beats: 2 },
    { t: "beat", kind: "roll", who: "thalbern", text: "Perception 9+3=12 vs 10 success" },
    { t: "health", of: [{ who: "thalbern", percent: 9, levelDue: 2 }] },
    { t: "command", kind: "continue", seconds: 3.3, beats: 0 },
    { t: "command", kind: "reply", seconds: 1, failed: "the model answered nothing" },
    { t: "chapter", adventure: "covert-cargo" },
    { t: "health", of: [{ who: "1749159962941", percent: 100 }, { who: "thalbern", percent: null }] },
  ])
})
