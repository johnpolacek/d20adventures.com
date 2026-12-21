// Draft list for the vision page. Progress numbers are first guesses from the code and plans, for John to correct.
// pct: 0 to 100. note: where D20 Adventures stands today.
window.VISION = {
  title: "Baldur’s Gate 3 as a Platform",
  updated: "2026-11-24",
  groups: [
    {
      id: "rules",
      name: "Rules",
      blurb: "5E, played by the book",
      features: [
        { name: "Full 5E Rules", pct: 80, note: "SRD 5.2.1 in the engine. All 12 classes, levels 1 to 20." },
        { name: "Turn-Based Combat", pct: 85, note: "Initiative, attacks, damage, death saves and conditions." },
        { name: "Spellcasting", pct: 75, note: "Slots, concentration, lasting effects. Some spells still only told." },
        { name: "Reactions", pct: 70, note: "Opportunity attacks and reaction spells." },
        { name: "Rolls You Can See", pct: 85, note: "Every check rolled on screen, with sound." },
        { name: "Shove, Jump and Throw", pct: 45, note: "Shove and Grapple are in. Jumping is a spell for now." },
        { name: "High Ground", pct: 5, note: "No height in the floor plans yet." },
        { name: "Surfaces", pct: 15, note: "Water just landed in stage plans. No fire or grease." },
        { name: "Light, Dark and Stealth", pct: 35, note: "Hiding works. Lighting and sight are in progress." },
        { name: "Short and Long Rests", pct: 75, note: "Both rests, on both hosts." },
        { name: "Level Up", pct: 85, note: "Milestones and the level-up screen." },
        { name: "Character Creator", pct: 65, note: "Built on the rules. Tools and coin not fitted." }
      ]
    },
    {
      id: "story",
      name: "Story",
      blurb: "Choices that matter",
      features: [
        { name: "Choices That Matter", pct: 70, note: "Type anything. The AI game master rules on it." },
        { name: "Origin Heroes", pct: 50, note: "Premade heroes with their own goals." },
        { name: "Companions and Approval", pct: 10, note: "NPCs have motivations. No approval yet." },
        { name: "Romance", pct: 0, note: "Not started." },
        { name: "Consequences Carry On", pct: 30, note: "Within an adventure. Not across a campaign." },
        { name: "Voiced Narration", pct: 70, note: "A real-time narrator reads the story." },
        { name: "Voiced Characters", pct: 15, note: "One narrator voice for now." },
        { name: "Camp", pct: 5, note: "Long rests, but no camp scene." }
      ]
    },
    {
      id: "world",
      name: "World",
      blurb: "3D places and people",
      features: [
        { name: "3D Environments", pct: 50, note: "Eight sets across the Realm of Myr." },
        { name: "Animated Characters", pct: 50, note: "Painted art to rigged, animated figures." },
        { name: "Cinematic Camera", pct: 55, note: "A director picks shots in time with the narrator." },
        { name: "Cutscenes", pct: 5, note: "No faces or lip sync yet." },
        { name: "Spell Effects", pct: 40, note: "Missiles and effects on stage." },
        { name: "Sound and Ambience", pct: 55, note: "Effects, dice and ambience that follow the camera." },
        { name: "Monsters", pct: 15, note: "Four-legged beasts are next." },
        { name: "Tactical Movement", pct: 40, note: "Positions in feet from real floor plans." }
      ]
    },
    {
      id: "party",
      name: "Multiplayer",
      blurb: "Play with friends",
      features: [
        { name: "Co-op Party", pct: 50, note: "Covert Cargo plays three heroes." },
        { name: "Split Party", pct: 40, note: "Heroes start apart and meet in the story." },
        { name: "Online Hosting", pct: 50, note: "Host from the desktop app." },
        { name: "Drop-In, Drop-Out", pct: 10, note: "Not yet." }
      ]
    },
    {
      id: "platform",
      name: "Platform",
      blurb: "What BG3 doesn’t do",
      beyond: true,
      features: [
        { name: "Free and Open Source", pct: 100, note: "MIT, on Github." },
        { name: "Write Your Own Adventures", pct: 40, note: "Adventures are markdown files." },
        { name: "Share Adventure Packages", pct: 25, note: "One package per adventure, designed." },
        { name: "Make Your Own Art", pct: 20, note: "The asset pipeline, not open to players yet." },
        { name: "Bring Your Own AI", pct: 60, note: "The desktop app runs your own AI CLI." }
      ]
    }
  ]
};

(function () {
  const v = window.VISION;
  const all = v.groups.flatMap(g => g.features.map(f => ({ ...f, group: g.id, groupName: g.name })));
  const avg = xs => Math.round(xs.reduce((a, f) => a + f.pct, 0) / xs.length);
  v.all = all;
  v.overall = avg(all);
  v.groups.forEach(g => { g.pct = avg(g.features); });
  v.status = pct => pct >= 100 ? "Done" : pct >= 60 ? "Playable" : pct >= 25 ? "Underway" : pct > 0 ? "Started" : "Not Started";
})();
