// Hand-drawn ink illustrations as SVG. Lines are wobbled by the "ink" filter so they read as pen on paper.
// Each drawing is 200x200 and strokes in currentColor.
(function () {
  const defs = `
    <svg width="0" height="0" style="position:absolute" aria-hidden="true">
      <defs>
        <filter id="ink" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" result="n"/>
          <feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G"/>
        </filter>
        <filter id="ink-rough" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="3" seed="3" result="n"/>
          <feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G"/>
        </filter>
        <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" stroke-width="1" opacity=".55"/>
        </pattern>
      </defs>
    </svg>`;

  const hatch = d => `<path d="${d}" fill="url(#hatch)" stroke="none"/>`;

  const art = {
    d20: `
      ${hatch("M100 55 L145 130 L174 143 L174 57 Z")}
      ${hatch("M55 130 L100 185 L145 130 Z")}
      <path d="M100 15 L174 57 L174 143 L100 185 L26 143 L26 57 Z" stroke-width="3.2"/>
      <path d="M100 55 L145 130 L55 130 Z" stroke-width="2.4"/>
      <path d="M100 55 L100 15 M100 55 L26 57 M100 55 L174 57 M55 130 L26 57 M55 130 L26 143 M55 130 L100 185 M145 130 L174 57 M145 130 L174 143 M145 130 L100 185" stroke-width="1.8"/>
      <text x="100" y="114" text-anchor="middle" font-family="Cinzel, serif" font-weight="700" font-size="30" fill="currentColor" stroke="none">20</text>`,
    sword: `
      ${hatch("M100 22 L108 42 L108 138 L100 138 Z")}
      <path d="M92 42 L100 18 L108 42 L108 138 L92 138 Z" stroke-width="2.6"/>
      <path d="M100 30 L100 130" stroke-width="1.4"/>
      <path d="M66 138 Q100 132 134 138 Q138 146 134 150 Q100 144 66 150 Q62 146 66 138 Z" stroke-width="2.6"/>
      <path d="M94 150 L94 178 M106 150 L106 178 M94 158 L106 155 M94 166 L106 163 M94 174 L106 171" stroke-width="1.8"/>
      <circle cx="100" cy="186" r="8" stroke-width="2.6"/>`,
    book: `
      <path d="M18 64 Q60 48 100 66 Q140 48 182 64 L182 156 Q140 140 100 158 Q60 140 18 156 Z" stroke-width="2.8"/>
      <path d="M100 66 L100 158" stroke-width="2.2"/>
      <path d="M32 80 Q58 72 88 82 M32 94 Q58 86 88 96 M32 108 Q58 100 88 110 M32 122 Q58 114 80 122 M112 82 Q140 72 168 80 M112 96 Q140 86 168 94 M112 110 Q140 100 168 108" stroke-width="1.3"/>
      <path d="M160 14 Q182 30 150 70 Q132 92 112 128 Q128 84 150 52 Q164 30 160 14 Z" stroke-width="2"/>
      ${hatch("M160 14 Q182 30 150 70 Q140 82 132 96 Q144 62 160 14 Z")}
      <path d="M160 14 L114 124" stroke-width="1.3"/>`,
    castle: `
      ${hatch("M0 175 L42 112 L60 132 L0 175 Z")}
      ${hatch("M150 132 L176 104 L200 140 L200 175 Z")}
      <path d="M0 175 L42 112 L72 146 L110 88 L150 132 L176 104 L200 140" stroke-width="2.6"/>
      <path d="M78 140 L78 92 L72 92 L72 82 L80 82 L80 88 L86 88 L86 82 L94 82 L94 92 L88 92 L88 140" stroke-width="2.2"/>
      <path d="M118 140 L118 96 L112 96 L112 86 L120 86 L120 92 L126 92 L126 86 L134 86 L134 96 L128 96 L128 140" stroke-width="2.2"/>
      <path d="M88 140 L88 108 L118 108 L118 140 M88 108 L88 100 L94 100 L94 104 L100 104 L100 100 L106 100 L106 104 L112 104 L112 100 L118 100 L118 108" stroke-width="2"/>
      <path d="M98 140 L98 124 Q103 116 108 124 L108 140" stroke-width="1.8"/>
      <path d="M103 100 L103 62 M103 62 L124 68 L103 74" stroke-width="2"/>
      <path d="M20 40 Q30 34 40 40 Q48 32 58 40 M140 28 Q150 22 160 28 Q168 20 178 28" stroke-width="1.6"/>
      <path d="M60 175 L150 175" stroke-width="2"/>`,
    campfire: `
      <path d="M100 150 Q76 130 90 104 Q92 122 100 120 Q94 96 108 78 Q108 102 118 110 Q126 98 122 88 Q140 118 116 150 Z" stroke-width="2.4"/>
      <path d="M102 148 Q92 136 100 124 Q104 136 110 134 Q116 142 108 150" stroke-width="1.6"/>
      <path d="M66 166 L134 148 M66 150 L134 168" stroke-width="3.2"/>
      <path d="M30 172 Q26 140 36 126 Q34 114 44 112 Q54 114 52 126 Q62 140 58 172 Z" stroke-width="2.2"/>
      ${hatch("M30 172 Q26 140 36 126 Q44 132 44 172 Z")}
      <path d="M142 172 Q138 140 148 126 Q146 114 156 112 Q166 114 164 126 Q174 140 170 172 Z" stroke-width="2.2"/>
      ${hatch("M156 172 Q156 132 164 126 Q174 140 170 172 Z")}
      <path d="M20 30 l4 0 M22 28 l0 4 M70 18 l4 0 M72 16 l0 4 M150 26 l4 0 M152 24 l0 4 M180 52 l4 0 M182 50 l0 4 M120 40 l3 0 M121.5 38.5 l0 3" stroke-width="1.6"/>
      <path d="M150 60 Q140 56 140 46 Q140 36 150 32 Q136 30 132 46 Q132 62 150 60 Z" stroke-width="1.6"/>`,
    anvil: `
      ${hatch("M60 120 L140 120 L130 150 L70 150 Z")}
      <path d="M30 92 L150 92 Q176 92 186 80 Q178 108 150 110 L140 110 L140 120 L130 150 L150 168 L50 168 L70 150 L60 120 L60 110 L44 110 Q30 104 30 92 Z" stroke-width="2.6"/>
      <path d="M60 120 L140 120 M70 150 L130 150" stroke-width="1.8"/>
      <path d="M66 70 L126 26" stroke-width="5"/>
      <path d="M112 16 L144 38 L134 52 L102 30 Z" stroke-width="2.4"/>
      <path d="M150 74 l8 -8 M160 82 l12 -4 M140 68 l2 -12" stroke-width="1.6"/>`,
    compass: `
      <circle cx="100" cy="100" r="78" stroke-width="2"/>
      <circle cx="100" cy="100" r="70" stroke-width="1.2"/>
      ${hatch("M100 22 L112 100 L100 100 Z M178 100 L100 112 L100 100 Z M100 178 L88 100 L100 100 Z M22 100 L100 88 L100 100 Z")}
      <path d="M100 22 L112 100 L100 178 L88 100 Z M22 100 L100 88 L178 100 L100 112 Z" stroke-width="2.2"/>
      <path d="M100 100 L145 55 M100 100 L55 145 M100 100 L145 145 M100 100 L55 55" stroke-width="1.4"/>
      <text x="100" y="16" text-anchor="middle" font-family="Cinzel, serif" font-weight="700" font-size="16" fill="currentColor" stroke="none">N</text>`,
    dragon: `
      <path d="M22 184 Q26 164 34 150 Q62 122 96 118 Q126 114 142 98 Q152 86 164 82 L180 78 Q192 78 197 84 L184 88 L195 93 Q186 99 172 97 Q160 99 152 112 Q132 136 98 138 Q68 140 48 158 Q36 170 22 184 Z" stroke-width="2.6"/>
      ${hatch("M48 158 Q68 140 98 138 Q132 136 152 112 Q136 128 98 130 Q66 132 48 158 Z")}
      <path d="M176 80 L168 64 L184 77" stroke-width="2"/>
      <circle cx="181" cy="84" r="2" fill="currentColor"/>
      <path d="M114 117 L88 38 L154 18 Q146 46 136 58 Q126 52 120 68 Q108 66 104 84 Q98 82 96 96" stroke-width="2.6"/>
      ${hatch("M88 38 L154 18 Q146 46 136 58 Q126 52 120 68 Q108 66 104 84 Q100 60 88 38 Z")}
      <path d="M88 38 L136 58 M88 38 L120 68 M88 38 L104 84" stroke-width="1.6"/>
      <path d="M60 136 l4 -9 l4 6 M78 126 l5 -9 l4 7 M126 120 l6 -8 l2 8 M142 104 l7 -6 l0 8" stroke-width="1.6"/>
      <path d="M84 138 L80 158 L70 162 M80 158 L86 164 M122 132 L126 152 L116 156 M126 152 L132 158" stroke-width="2"/>
      <path d="M22 184 L12 182 L18 192 Z" stroke-width="2"/>`,
    flourish: `<path d="M10 100 Q50 70 90 100 Q100 108 110 100 Q150 70 190 100 M90 100 Q100 88 110 100 M100 86 L104 92 L100 98 L96 92 Z" stroke-width="2"/>`
  };

  window.INK = {
    defs,
    draw(name, { size = 120, rough = false, cls = "" } = {}) {
      return `<svg class="ink ${cls}" viewBox="0 0 200 200" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" filter="url(#${rough ? "ink-rough" : "ink"})" aria-hidden="true">${art[name]}</svg>`;
    },
    // A progress bar drawn in ink: a rough outline, a solid wash up to pct.
    bar(pct, { w = 150, h = 12 } = {}) {
      const fw = Math.max(0, (w - 6) * pct / 100);
      return `<svg class="ink-bar" viewBox="0 0 ${w} ${h + 6}" width="${w}" height="${h + 6}" fill="none" stroke="currentColor" filter="url(#ink)" aria-hidden="true">
        ${fw ? `<rect x="3" y="4" width="${fw}" height="${h - 2}" rx="2" fill="currentColor" stroke="none" opacity=".82"/>` : ""}
        <rect x="2" y="3" width="${w - 4}" height="${h}" rx="3" stroke-width="1.6"/>
      </svg>`;
    },
    // A ring that fills like a wax seal being pressed.
    ring(pct, { size = 44 } = {}) {
      const r = 17, c = 2 * Math.PI * r;
      return `<svg viewBox="0 0 44 44" width="${size}" height="${size}" fill="none" stroke="currentColor" filter="url(#ink)" aria-hidden="true">
        <circle cx="22" cy="22" r="${r}" stroke-width="1.4" opacity=".35"/>
        <circle cx="22" cy="22" r="${r}" stroke-width="4" stroke-dasharray="${c * pct / 100} ${c}" transform="rotate(-90 22 22)" stroke-linecap="round"/>
      </svg>`;
    },
    forGroup: { rules: "d20", story: "book", world: "castle", party: "campfire", platform: "anvil" }
  };
  document.addEventListener("DOMContentLoaded", () => document.body.insertAdjacentHTML("afterbegin", defs));
})();
