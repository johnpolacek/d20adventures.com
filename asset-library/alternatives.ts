// The library can also compare a separately built room. Load its dressing only on request.
// Keep the selected encounter's set identity, marks, camera and shots on both sides.
const dusk = {
  id: "codex",
  label: "Astra 6.3",
  currentLabel: "Fable 5.2",
  load: () => import("./alternatives/dragonbone-inn-codex.json").then((m) => m.default),
}

export function alternativeFor(set: string) {
  if (set === "realm-of-myr/dragonbone-inn") return dusk
  if (set === "realm-of-myr/dragonbone-inn-morning") return { ...dusk, label: "Astra 6.3 · dusk" }
}
