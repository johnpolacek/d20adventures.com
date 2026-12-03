/** The name over the title: D20 and Bench to either side of the game's painted die, which sits at the page's middle. */
export function Lockup() {
  return (
    <a className="b-lockup" href="/" aria-label="D20 Bench">
      <span aria-hidden>D20</span>
      <i className="b-die" aria-hidden>
        <img className="b-die-aura" src="/images/d20.jpg" width={833} height={833} alt="" />
        <img className="b-die-face" src="/images/d20.jpg" width={833} height={833} alt="" />
      </i>
      {/* The display face's lowercase are small capitals, set down in quest-board.css to stand as tall as the 20. */}
      <span aria-hidden>
        B<span className="b-lockup-low">ench</span>
      </span>
    </a>
  )
}

// The die from the front: six points round it, and the face toward the reader with its three corners.
const die = { t: [60, 6], ur: [106.8, 33], lr: [106.8, 87], b: [60, 114], ll: [13.2, 87], ul: [13.2, 33], it: [60, 36], il: [30, 79], ir: [90, 79] }

/** The rule that closes the title and parts two sections: a hairline out to each side of the die drawn small. */
export function Divider() {
  const { t, ur, lr, b, ll, ul, it, il, ir } = die
  const edges = [[t, it], [ul, it], [ur, it], [ul, il], [ll, il], [b, il], [b, ir], [lr, ir], [ur, ir]]
  const inside = `M${[it, il, ir].join(" ")}Z${edges.map(([from, to]) => `M${from} ${to}`).join("")}`
  return (
    <div className="b-rule" aria-hidden>
      <i />
      {/* The six sides are drawn heavier than the edges inside them, so the die reads as one shape before it reads as faces. */}
      <svg viewBox="0 0 120 120" width="26" height="26" fill="none" stroke="currentColor" strokeLinejoin="round">
        <path d={inside} strokeWidth="0.9" vectorEffect="non-scaling-stroke" />
        <path d={`M${[t, ur, lr, b, ll, ul].join(" ")}Z`} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
      </svg>
      <i />
    </div>
  )
}
