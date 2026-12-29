// The adventures a player goes on to from the web demo, which have a page of their own for it
// (app/settings/[settingId]/[adventurePlanId]/continue). It says how to play the adventure in the desktop app, to
// someone who has just finished the one before.

export type NextPage = {
  /** Under the title on that page. */
  line: string
  /** On the ending's card. */
  teaser: string
  /** The card for an ending where the hero turned away from what comes next, by that ending's encounter id. */
  refused?: { encounterId: string; label: string; teaser: string }
}

const PAGES: Record<string, NextPage> = {
  "realm-of-myr/covert-cargo": {
    line: "Play Thalbern and meet two new strangers as the story continues.",
    teaser: "Follow the trail to a hidden pier. A scholar and a thief have their eyes on the same crate.",
    refused: {
      encounterId: "back-home",
      label: "The Road Not Taken",
      teaser: "What if Thalbern had said yes? The trail leads to a hidden pier, a scholar and a thief.",
    },
  },
}

export const nextPage = (settingId: string, planId: string): NextPage | null => PAGES[`${settingId}/${planId}`] ?? null

export const nextPagePath = (settingId: string, planId: string, from?: "ending" | "email") => `/settings/${settingId}/${planId}/continue${from ? `?from=${from}` : ""}`
