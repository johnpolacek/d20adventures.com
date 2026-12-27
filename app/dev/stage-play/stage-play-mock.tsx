"use client"

import { useEffect, useMemo, useState } from "react"
import { Button } from "@d20/ui/button"
import type { JournalData } from "@d20/gm-core/story/journal-book"
import type { Save } from "@/apps/desktop/runtime/store"
import { useScenes } from "@/apps/desktop/src/stage-data"
import { StagePlay } from "@/apps/desktop/src/stage-play"
import saved from "./midnight-save.json"

type Turn = Save["turns"][number]
type Character = Turn["characters"][number]

// Metres on the stage to the engine's feet.
const ft = (x: number, z: number) => ({ x: x / 0.3048, y: z / 0.3048 })
const base = saved as unknown as Save
const [t1, t2, t3] = base.turns
const thalbern = (t: Turn, change: object) => ({ ...t, characters: t.characters.map((c) => (c.id === "thalbern" ? ({ ...c, ...change } as Character) : c)) })
const owlbear = (t: Turn, change: object) => ({ ...t, characters: t.characters.map((c) => (c.id === "owlbear" ? ({ ...c, ...change } as Character) : c)) })
const story = (t: Turn, n: number) => ({ ...t, story: t.story.slice(0, n) })
const hidden = { conditions: [{ id: "invisible" }] } as unknown as Partial<Character>
const out = { conditions: undefined } as unknown as Partial<Character>
const hideRoll = {
  isComplete: false,
  rollResult: undefined,
  rollRequired: {
    check: { kind: "skill", skill: "stealth" },
    rollType: "Hide (Stealth)",
    difficulty: 15,
    modifier: 5,
    mode: "advantage",
    stakes: [{ on: "success", target: "thalbern", kind: "condition", condition: "invisible", span: "lasting" }],
  },
} as unknown as Partial<Character>
const start = ft(-1.2, 12.5)
const ferns = ft(-4.6, 9.2)
// The roll failed: the same paragraph with the other outcome.
const failed: Turn = {
  ...t1,
  story: [
    ...t1.story.slice(0, 6),
    { ...(t1.story[6] as object), natural: 3, dice: [3], mode: "normal", total: 8, success: false, conditions: undefined } as unknown as Turn["story"][number],
    { kind: "narration", by: { step: "roll", character: "thalbern" }, text: "A frond snaps under his boot. He is in the ferns, but anything listening knows where." } as Turn["story"][number],
  ],
}
const save = (turns: Turn[]): Save => ({ ...base, turns, adventure: { ...base.adventure, currentTurnId: turns[turns.length - 1]._id, currentEncounterId: turns[turns.length - 1].encounterId } })

const STEPS: { label: string; save: Save }[] = [
  { label: "1 broken silence: intro", save: save([thalbern(story(t1, 4), { position: start, ...out })]) },
  {
    label: "2 hide: to the ferns, roll asked",
    save: { ...save([thalbern(story(t1, 6), { position: ferns, ...out, ...hideRoll })]), rolls: { [`${t1._id}:thalbern`]: [20, 10] } },
  },
  { label: "3 hide roll made", save: save([thalbern(t1, { position: ferns, ...hidden })]) },
  { label: "3b hide roll failed", save: save([thalbern(failed, { position: ferns, ...out })]) },
  { label: "4 owlbear prowls: intro", save: save([thalbern(t1, { position: ferns, ...hidden }), story(t2, 5)]) },
  { label: "5 owlbear moves about", save: save([thalbern(t1, { position: ferns, ...hidden }), owlbear(t2, { position: ft(-0.6, 2.4) })]) },
  {
    label: "6 owlbear moves on, next scene",
    save: save([
      thalbern(t1, { position: ferns, ...hidden }),
      owlbear(t2, { position: ft(-0.6, 2.4) }),
      { ...t3, characters: [...t3.characters, { ...(t2.characters.find((c) => c.id === "owlbear") as Character), position: ft(-0.6, 2.4), fled: true } as Character] },
    ]),
  },
  {
    label: "7 owlbear moves on in its own turn",
    save: save([
      thalbern(t1, { position: ferns, ...hidden }),
      owlbear(
        {
          ...t2,
          story: [
            ...t2.story,
            { kind: "action", by: { step: "npc", character: "owlbear" }, text: "Finding nothing, the owlbear huffs and lumbers off into the dark.", actor: "owlbear" } as Turn["story"][number],
          ],
        },
        { position: ft(-0.6, 2.4), fled: true }
      ),
    ]),
  },
  // From step 5 these two show the stage's moments in the game itself: the initiative reveal as the fight begins,
  // with the hurt and held owlbear to examine from the turn order, and the crest as Thalbern's level rises.
  {
    label: "8 the owlbear attacks: combat",
    save: save([
      thalbern(t1, { position: ferns, ...out }),
      owlbear({ ...t2, mode: "combat" } as Turn, { position: ft(-0.6, 2.4), healthPercent: 55, initiative: 12, conditions: [{ id: "restrained" }] }),
    ]),
  },
  {
    label: "9 level gained",
    save: save([thalbern(t1, { position: ferns, ...hidden }), thalbern(owlbear(t2, { position: ft(-0.6, 2.4) }), { sheet: { ...t2.characters.find((c) => c.id === "thalbern")?.sheet, level: 2 } })]),
  },
]

// A camp in the woods: what Thalbern notices with no roll, and then the night's rest, which ends in morning.
const by = { step: "reply", character: "thalbern" }
const camp = (n: number, change: object): Save => {
  const beats = [
    { kind: "narration", by, text: "Thalbern goes on along the trail, slow and quiet." },
    { kind: "feature", by, character: "thalbern", name: "Passive Perception", text: "Thalbern notices a tripwire strung low between two ferns.", sensed: "trap" },
    { kind: "narration", by, text: "He steps over it, finds dry ground under an old oak and lets his pack down." },
    { kind: "feature", by, character: "thalbern", name: "Long Rest", text: "Thalbern finishes a Long Rest. His wounds close and his strength comes back.", recovery: { target: "thalbern", from: 4, to: 11, kind: "long" } },
    { kind: "narration", by, text: "Birds are calling in the oak when he shoulders his pack again." },
  ] as unknown as Turn["story"]
  const shown = save([thalbern({ ...t1, story: [...story(t1, 4).story, ...beats.slice(0, n)] }, { position: start, ...out, ...change })])
  return n > 3 ? { ...shown, adventure: { ...shown.adventure, clock: { seconds: 8 * 3600 } } } : shown
}
const CAMP: typeof STEPS = [
  { label: "11 a tripwire noticed", save: camp(3, { hitPoints: 4, healthPercent: 36 }) },
  { label: "12 a Long Rest", save: camp(5, {}) },
]

export function StagePlayMock({ start: first, journal, rescue }: { start: number; journal?: JournalData; rescue: Turn["story"] }) {
  const steps = useMemo(() => {
    const fallen = thalbern(t2, { hitPoints: 0, healthPercent: 0, ...out })
    const saved = thalbern({ ...t3, title: "Timely Rescue", encounterId: "timely-rescue", story: rescue }, {
      hitPoints: 1, healthPercent: 9, conditions: [{ id: "prone" }],
    })
    return [...STEPS, { label: "10 timely rescue", save: save([t1, fallen, saved]) }, ...CAMP]
  }, [rescue])
  const [step, setStep] = useState(Math.min(first, steps.length - 1))
  useEffect(() => {
    ;(window as unknown as { __step?: (n: number) => void }).__step = setStep
  }, [])
  const current = steps[step].save
  const art = useMemo(() => ({}), [])
  const scenes = useScenes("repo")
  if (!scenes) return null
  return (
    <div className="fixed inset-0 z-screen">
      <StagePlay
        save={current}
        journal={journal}
        busy={false}
        art={art}
        controls={(c) => c.type === "pc"}
        overlay={false}
        home={{ onClick: () => {} }}
        onReply={async () => false}
        onRoll={async () => {
          if (step !== 1) return false
          setStep(2)
          return true
        }}
        onContinue={() => {}}
        onError={(m) => console.error(m)}
      />
      <div className="fixed bottom-2 left-2 z-overlay flex flex-wrap gap-1 rounded bg-black/70 p-1 text-xs text-white">
        {steps.map((s, i) => (
          <Button variant="plain" key={s.label} type="button" onClick={() => setStep(i)} className={i === step ? "bg-white px-2 py-1 text-black" : "px-2 py-1"}>
            {s.label}
          </Button>
        ))}
      </div>
    </div>
  )
}
