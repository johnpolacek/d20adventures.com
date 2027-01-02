// Version 2 of /assets: people painted from every side and shaped by scripts for nothing, and places built again beside the
// one in play and judged blind. The facts are those of asset-library/pipeline/extras/README.md, asset-library/README.md,
// asset-library/props/README.md, asset-library/scorecards and .agents/skills/stage-dream-loop: when one of those changes its
// method, this page changes with it. How the heroes were made is version-one.tsx.

import { LedgerDivider, LedgerPlaque, LedgerSplit, LedgerTiles } from "@d20/ui/ledger/board"
import { BookMark, CoinMark, HourglassMark, ShieldMark, SwordsMark, WandMark } from "@d20/ui/ledger/marks"
import { Ext, Flow, LIBRARY, type Lane, Part, Pic, PICS, REPO, Step } from "./parts"

const GUIDE = `${REPO}/blob/main/asset-library/pipeline/extras/README.md`

const FIGURE_LANES: Lane[] = [
  {
    name: "Paint",
    note: "Subscription",
    steps: [
      ["Four Sides", <><Ext to="codex">Codex CLI</Ext></>],
      ["Head Close-Ups", "Front, side and back"],
      ["Gear and Cloth", "Each painted alone"],
    ],
  },
  {
    name: "Shape",
    note: "Free",
    steps: [
      ["Measure", "person.json"],
      ["Read the Slopes", <Ext to="david">DAViD</Ext>],
      ["Real Head", <Ext to="gnm">GNM Head</Ext>],
      ["One Closed Skin", "Code"],
    ],
  },
  {
    name: "Finish",
    note: "Free",
    steps: [
      ["Lay the Paint On", "Code"],
      ["Mend Shoulders", "Painted again from above"],
      ["52 Bones", "Code"],
      ["Borrowed Clips", <><Ext to="quaternius">Quaternius</Ext>, CC0</>],
    ],
  },
  {
    name: "Judge",
    note: "Subscription",
    steps: [
      ["Every Side", "Profile first"],
      ["Limb Checks", "Code"],
      ["Blind Judges", "Fresh agents"],
    ],
  },
  {
    name: "Ship",
    note: "Free",
    steps: [
      ["Cast in a Scene", "figures.json"],
      ["Sync", "Public bucket"],
    ],
  },
]

const SET_LANES: Lane[] = [
  {
    name: "Ask",
    note: "One Line",
    steps: [
      ["Name the Place", "“Build the Old Standing Stones”"],
      ["Find Its Story", "stage:brief"],
    ],
  },
  {
    name: "Build",
    note: "Code",
    steps: [
      ["A Second Version", "Beside the one in play"],
      ["New Builders", "Kept for later places"],
      ["Textures", <><Ext to="polyhaven">Poly Haven</Ext>, cut by scripts</>],
      ["Props", <Ext to="blender">Blender</Ext>],
      ["Light", "Sun and haze, or lamps you can see"],
    ],
  },
  {
    name: "Target",
    note: "One Painting",
    steps: [
      ["Photograph", "The first pass, in the game"],
      ["Paint Over It", <>GPT Image via <Ext to="codex">Codex CLI</Ext></>],
      ["Must Hold Up", "Two to four features"],
    ],
  },
  {
    name: "Judge",
    note: "Up to 5 Rounds",
    paid: true,
    steps: [
      ["Better or Worse", "Against the best so far"],
      ["Score", "Against the target"],
      ["Nothing Broken", "Before and after"],
    ],
  },
  {
    name: "Prove",
    note: "Checks",
    steps: [
      ["Same Marks", "Cast, cameras, plan"],
      ["Budgets", "stage:verify"],
    ],
  },
  {
    name: "Choose",
    note: "By Eye",
    steps: [
      ["Compare", "Press B"],
      ["Ship", "stage:sync"],
    ],
  },
]

export function VersionTwo() {
  return (
    <>
      <div className="up-prose pl-col">
        <p>
          In Version 1 we paid $2.30 for each figure. Now we make nearly everyone you meet for no money beyond the AI subscriptions we already have. An image model paints a person from every side, and scripts
          that Claude Opus 5.6 wrote turn the paintings into a figure that walks, talks and fights.
        </p>
        <p>
          Places are still built from code. What changed is how we decide a place is good enough. We build a second version beside the one in play, have fresh judges compare them without
          knowing which is which, and then pick.
        </p>
        <p>
          The heroes of the party still use the paid way. It is under Version 1, at the top of this page.
        </p>
      </div>

      <a className="pl-library" href={LIBRARY}>
        <img src="/images/share/asset-library.jpg" alt="" width={2400} height={1260} />
        <span className="pl-library-text">
          <span className="up-label">See Them in 3D</span>
          <strong>The Asset Library</strong>
          <span>Every figure and set, in your browser.</span>
        </span>
        <span className="pl-library-go" aria-hidden>
          →
        </span>
      </a>

      <LedgerTiles
        tiles={[
          { label: "One Figure", value: "$0", note: "Was $2.30", icon: <CoinMark /> },
          { label: "Time to Build", value: "5–10 min", note: "On an 8 GB Mac, once painted", icon: <HourglassMark /> },
          { label: "Made This Way", value: "106", note: "Figures, by January 1, 2027", icon: <ShieldMark /> },
          { label: "Shot Budget", value: "2.5M", note: "Triangles, in 300 draw calls", icon: <SwordsMark /> },
        ]}
      />

      <LedgerSplit seam="&">
        <LedgerPlaque title="Figures" icon={<WandMark />} note="Painted, then shaped">
          <ul>
            <li>Painted from the front, sides and back.</li>
            <li>Shaped, rigged and moved by our own scripts.</li>
            <li>A real head under every painted face.</li>
            <li>Judged beside the figures we paid for.</li>
          </ul>
          <p className="pl-jump">
            <a className="up-btn" href="#figures">
              Part One: Figures
            </a>
          </p>
        </LedgerPlaque>
        <LedgerPlaque title="Environments" icon={<BookMark />} note="Built twice, then compared">
          <ul>
            <li>Started from one plain sentence.</li>
            <li>Built beside the version in play.</li>
            <li>Scored by judges who did not build it.</li>
            <li>Picked by a person, from the same camera.</li>
          </ul>
          <p className="pl-jump">
            <a className="up-btn" href="#environments">
              Part Two: Environments
            </a>
          </p>
        </LedgerPlaque>
      </LedgerSplit>

      <LedgerDivider />

      <Part id="figures" kicker="Part One" title="Figures" dek="A few paintings go in and a rigged figure comes out. No model maker, no rigging service, and no bill." />

      <figure className="pl-diagram">
        <Flow lanes={FIGURE_LANES} label="The figure pipeline, in five lanes" />
        <figcaption>
          <span className="up-fig-num">Fig. 1</span>
          The figure pipeline. Subscription marks work done by an AI subscription we already pay for. Everything else runs on our own Mac.
        </figcaption>
      </figure>

      <ol className="pl-steps">
        <Step
          n={1}
          title="Decide Who It Is"
          cost="Free"
          stamps={[
            ["New Person", "Three candidates, and we pick one"],
            ["Has a Card", "Painted from their own front and back"],
          ]}
        >
          <p>
            Someone new gets a trade, one strong silhouette and one thing you would remember them by. Someone who already has a card keeps their face and clothes. Anything loose or carried is
            left off the body: a sword, a cape, the tails of a coat. Those are painted alone and made as pieces of their own.
          </p>
        </Step>

        <Step
          n={2}
          title="Paint Every Side"
          cost="Free (Subscription)"
          stamps={[
            ["Tool", <><Ext to="codex">Codex CLI</Ext> on a ChatGPT subscription</>],
            ["Command", "extras/paint.ts <id> front"],
            ["Body", "front, left, back, and right if it differs"],
            ["Head", "face, head-left, head-back"],
          ]}
        >
          <p>
            Each picture takes about a minute. The arms are straight and held 45 degrees out, and the front and back have to line up when one is laid over the other. We paint a picture again until it does.
            The head is painted closer, since a full body leaves the face too small.
          </p>
          <Pic n={2} src="free-paintings.webp" width={2101} height={700} alt="Four paintings of Larya Halloway on flat grey: her front, her left side, her back, and a close view of her scarred face">
            Four of the paintings behind Larya Halloway. Her sword and earrings were painted on their own.
          </Pic>
        </Step>

        <Step
          n={3}
          title="Measure"
          cost="Free"
          stamps={[
            ["File", "characters/<id>/build/person.json"],
            ["Command", "extras/measure.py"],
          ]}
        >
          <p>
            Everything about the person goes in one file: where the crown, the belt and the hem are in each painting, how far a sleeve reaches, which way a strap slants. Two paintings of one
            person never quite agree. The file says which of them to believe, and where.
          </p>
        </Step>

        <Step
          n={4}
          title="Shape"
          cost="Free"
          stamps={[
            ["Slopes", <><Ext to="david">DAViD</Ext>, on our own Mac</>],
            ["Head", <><Ext to="gnm">Google’s GNM Head</Ext>, Apache 2.0</>],
            ["Build", "extras/make.sh <id>"],
            ["Check", "The outline against each painting"],
          ]}
        >
          <p>
            A script builds a tube round each limb and the body from the painted outlines, presses the folds of the cloth into them, and melts them into one closed skin. A check then holds that
            shape against the paintings before any paint goes on.
          </p>
          <p>
            The face needed more. A tube with a face pressed into it looks right from the front and wrong as soon as you walk round it. So we lay a real head underneath. A script finds 729
            places on the face in each close-up and fits the head to all of them at once, so the eyes, nose, lips and ears are shapes that sit under their own paint. It also caught that Larya’s
            painted profile was turned 15 degrees toward us.
          </p>
          <Pic n={3} src="free-faces.webp" width={1800} height={514} alt="The 3D Larya’s head from three angles, with a scar over one eye, freckles and blue earrings">
            Larya in 3D, from three sides. The turned views are where the first tries went wrong.
          </Pic>
        </Step>

        <Step
          n={5}
          title="Paint, and the Places Nobody Painted"
          cost="Free (Subscription)"
          stamps={[
            ["Lay It On", "make.sh <id> bake"],
            ["Mend", "touch.py, then paint.ts <id> touch-left"],
          ]}
        >
          <p>
            The paintings are laid back onto the shape. No painting looks down on a shoulder, under a chin or onto the crown of a head, and trim smears there. Blind judges marked figures down
            for the shoulders more than for anything else. So we draw the finished paint from that angle, have it painted once more with only the smears mended, and lay it back on.
          </p>
        </Step>

        <Step
          n={6}
          title="Gear, Hoods and Capes"
          cost="Free"
          stamps={[
            ["Hard Things", "gear.py, each fixed to one bone"],
            ["Loose Cloth", "cloth.py, from a painting laid flat"],
            ["Sitting", "The game seats a standing figure"],
          ]}
        >
          <p>
            A sheathed sword, a mace or a lute is made from its own painting and fixed to one bone, so it doesn’t bend. A cape, an apron or the tails of a coat hangs as a separate piece. A hood is
            a shell with the head inside it.
          </p>
          <p>
            One list says what each person is armed with in the story. The game hangs it at the belt in a sheath or a loop that fits, and takes it off the belt when they draw it.
          </p>
          <p>We had a coil of rope come out as a flat plate and a mace head come out striped, like something cut with a biscuit cutter. Now rope is wound from one painted strand, and a mace is turned as on a lathe.</p>
        </Step>

        <Step
          n={7}
          title="Bones, Hands and Clips"
          cost="Free"
          stamps={[
            ["Rig", "rig.py, 52 bones"],
            ["Clips", <><Ext to="quaternius">Quaternius</Ext>, CC0</>],
            ["Everyone Has", "Idle, Walk, Talk, Run, Hit, Fall"],
          ]}
        >
          <p>
            Our script sets the bones and shares the skin among them. Everyone gets the same pair of hands, colored to match their own skin or gloves. The moves come from the same free
            library as before. A fighter gets a block from it too, and a sword cut and a sidestep that our own scripts pose on their skeleton, so the feet stay planted. Every hero also gets a small file of moves for what is in the way: climbing, vaulting, jumping, swimming and crawling.
          </p>
          <div className="up-table">
            <table>
              <thead>
                <tr>
                  <th>Copy</th>
                  <th align="right">Triangles</th>
                  <th align="right">Texture</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Full</td>
                  <td align="right">About 60,000</td>
                  <td align="right">4096 px</td>
                </tr>
                <tr>
                  <td>Middle</td>
                  <td align="right">About 22,000</td>
                  <td align="right">2048 px</td>
                </tr>
                <tr>
                  <td>Light</td>
                  <td align="right">About 6,500</td>
                  <td align="right">512 px</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>The numbers are Larya’s and Barok’s. A paid hero has about 200,000 triangles in the full copy.</p>
        </Step>

        <Step
          n={8}
          title="Look, Then Judge"
          cost="Free (Subscription)"
          stamps={[
            ["Look First", "Full profile, then three quarters"],
            ["Which Is Wrong", "make.sh <id> apart"],
            ["Who Painted It", "make.sh <id> who"],
            ["Checks", "mesh, weights, clips, weapons, arms, legs"],
          ]}
        >
          <p>
            Most faults hide from straight ahead, so we start from the side. When something looks wrong, one command shows the paint with no light and the shape with no paint. Another gives each
            painting its own color, so we can see which one put the mistake there. We mend the cause in the script or in the person’s file, never the texture by hand, so the next person starts ahead.
          </p>
          <p>
            Then judges who haven’t seen the build score the figure beside others from the game, in the same light, with the names hidden and the order shuffled. The Oak-Warden stood
            beside two figures we had paid for. Three judges each scored him out of 10.
          </p>
          <div className="up-table">
            <table>
              <thead>
                <tr>
                  <th>What They Scored</th>
                  <th align="right">Oak-Warden, $0</th>
                  <th align="right">Merchant, Paid</th>
                  <th align="right">Townsman, Paid</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Standing", "7.0", "6.0", "4.0"],
                  ["Moving", "6.0", "5.7", "3.0"],
                  ["Face, close", "7.0", "3.0", "5.0"],
                  ["Suits the setting", "8.8", "5.6", "6.7"],
                ].map(([what, ...scores]) => (
                  <tr key={what}>
                    <td>{what}</td>
                    {scores.map((score, i) => (
                      <td key={i} align="right">
                        {score}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>The judges were Claude Opus 5.6, and so was the maker. A person still has the last word.</p>
        </Step>

        <Step
          n={9}
          title="Ship"
          cost="Free"
          stamps={[
            ["Cast", "The adventure’s figures.json"],
            ["Publish", "pnpm assets:sync <id>"],
            ["Keep", "pnpm assets:archive <id>"],
          ]}
        >
          <p>
            One command puts the figure in the public bucket and another keeps the working files in a private one. When we change a script, we build earlier figures again and compare them
            byte for byte, so a fix for one person can’t quietly change another.
          </p>
        </Step>
      </ol>

      <figure className="up-fig pl-shot is-wide">
        <a href={`${LIBRARY}/characters`}>
          <img src={`${PICS}/free-cast.webp`} width={1600} height={1320} alt="Four painted cards, each beside its 3D figure: a man in a fur mantle, a woman with a steel shoulder, a man in a long green coat and a woman in a red gown" loading="lazy" />
        </a>
        <figcaption>
          <span className="up-fig-num">Fig. 4</span>
          Four people from the Clan Conflict, each card beside the figure made from it for nothing.
          <a className="up-btn is-primary" href={`${LIBRARY}/characters/larya-halloway`}>
            See Larya in 3D in the Asset Library
          </a>
        </figcaption>
      </figure>

      <div className="pl-col">
        <h3 className="pl-h">Which Way for Whom</h3>
        <div className="up-table">
          <table>
            <thead>
              <tr>
                <th>Who</th>
                <th>How</th>
                <th align="right">Cost</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Crowds, small parts and most of the named cast</td>
                <td>Painted and shaped, as above</td>
                <td align="right" className="up-cell-money">$0</td>
              </tr>
              <tr>
                <td>Heroes of the party</td>
                <td><Ext to="hi3d">Hi3D</Ext> and <Ext to="hyper3d">Hyper3D</Ext>, under Version 1</td>
                <td align="right" className="up-cell-money">$2.30</td>
              </tr>
              <tr>
                <td>Four-legged beasts</td>
                <td><Ext to="hyper3d">Hyper3D</Ext> Low Poly, under Version 1</td>
                <td align="right" className="up-cell-money">$0.40</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="pl-note">A crowd far off is flat pictures, since a phone cannot draw hundreds of models. In Kordavos as many as the nearest 60 are 3D. Seen from a few steps off, each is a single piece, with their clothes, hands and mug sharing one picture, so a busy square stays quick to draw. Each flat one is a picture of a figure who can stand there in 3D too, so nobody changes as you walk up.</p>
        <p className="pl-note">We made Thalbern both ways and compared them. The paid one, with his hands sculpted again, stayed in the game.</p>
        <p className="pl-note">Some of the people you stand close to get one more step, which costs nothing. As they are drawn, a small program adds threads to their cloth, edges to their armor, and thousands of loose hairs combed along the sculpted ones. Garlan, Lyra and Aelar have it so far. Painted eyes had come out with whites the color of skin, so the same program makes them white on all 15 main characters.</p>
      </div>

      <div className="pl-col">
        <h3 className="pl-h">How Seventy-Seven of Them Did</h3>
        <p className="pl-lead">
          We made the last 77 people of Welcome to Kordavos this way in December 2026, from street children to a skeleton with a shield. Two blind judges set each one beside a figure
          already in the game. 25 were put first, 18 came out even and 34 came second.
        </p>
        <div className="up-table">
          <table>
            <thead>
              <tr>
                <th>Average Out of 10</th>
                <th align="right">Made for $0</th>
                <th align="right">Beside Them</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Face", "7.2", "6.6"],
                ["Body", "6.6", "6.9"],
                ["Clothes", "6.4", "7.2"],
                ["Hands", "4.8", "5.4"],
                ["Finish", "5.8", "6.2"],
              ].map(([what, ours, theirs]) => (
                <tr key={what}>
                  <td>{what}</td>
                  <td align="right">{ours}</td>
                  <td align="right">{theirs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="pl-note">The faces are better and the hands are worse. Everyone gets the same pair of hands, and it shows most on the smallest people and on anyone who holds something.</p>
      </div>

      <LedgerPlaque title="Still Unsolved" note="Figures" className="pl-dropped">
        <ul>
          <li>
            <b>Faces that move.</b> These figures talk with a still face.
          </li>
          <li>
            <b>Hands of their own.</b> Everyone shares one pair, at one size.
          </li>
          <li>
            <b>Skirts.</b> A skirt swings with the legs, and stands up like a bell in a fall.
          </li>
          <li>
            <b>Thin cloth.</b> A veil is left off or made solid.
          </li>
          <li>
            <b>Wings and tails.</b> We haven’t tried either this way.
          </li>
        </ul>
      </LedgerPlaque>

      <LedgerDivider />

      <Part id="environments" kicker="Part Two" title="Environments" dek="Name a place and it gets built again from code, beside the one you can already play. Then the two are compared." />

      <figure className="pl-diagram">
        <Flow lanes={SET_LANES} label="The environment pipeline, in six lanes" />
        <figcaption>
          <span className="up-fig-num">Fig. 5</span>
          The environment pipeline. The fourth lane repeats until the place is good enough or stops getting better.
        </figcaption>
      </figure>

      <ol className="pl-steps">
        <Step
          n={1}
          title="Ask for a Place"
          stamps={[
            ["Request", "“Build the Old Standing Stones”"],
            ["Look It Up", "pnpm stage:brief \"Old Standing Stones\""],
            ["Method", ".agents/skills/stage-dream-loop"],
          ]}
        >
          <p>
            One plain sentence is enough to start. The agent looks up the place by name and finds its story, who stands there, every camera and every encounter that shares it. It reads the
            adventure before it builds, so it knows what has to stay hidden until the story gets there.
          </p>
          <p>
            A place nobody has seen yet starts with three or four concept pictures, and we pick one. “Build a new version” starts a place over. Asking to refine one keeps the build and works on its weakest parts.
          </p>
        </Step>

        <Step
          n={2}
          title="Build a Second Version"
          stamps={[
            ["Folder", "asset-library/alternatives"],
            ["Stays the Same", "Marks, cameras, solids, floor plan"],
            ["Compare", "Press B in the Asset Library"],
          ]}
        >
          <p>
            A rebuild never replaces the place in play while it is being made. It stands beside it, labeled with the model that built it. The cast, the cameras and the walls you can’t walk
            through stay where they are, so the rules of a fight don’t change with the scenery. A test checks that.
          </p>
          <p>
            Different models have built the same places. Every place you can play in Kordavos and Blackthorn is Opus 5.6’s, and so is the river pier. The Valkarr forest is Astra 6.3’s. We tried Opus 5.6 on that
            forest too. It won six of seven blind views, and we still kept Astra’s.
          </p>
        </Step>

        <Step
          n={3}
          title="Builders and Textures"
          stamps={[
            ["Builders", "packages/stage/src/builders"],
            ["Photos", <><Ext to="polyhaven">Poly Haven</Ext>, CC0</>],
            ["Textures", "scripts/stage-textures-*.mjs"],
          ]}
        >
          <p>
            Land, trees, houses and ships are written as code, and each one is made to be used again. The ships on the Kordavos riverfront have carved sterns, lanterns and full rigging, and they
            can moor at any other dock.
          </p>
          <p>
            Scripts make the textures too. For the Marquis Road, a script lays fir boughs twig by twig from a free photograph of twigs. For the riverfront, another draws the gilded scrollwork on
            the ships. A rebuild gives the same picture every time.
          </p>
        </Step>

        <Step
          n={4}
          title="Props"
          stamps={[
            ["Tool", <><Ext to="blender">Blender</Ext> 5.3, headless, with Python</>],
            ["Seen Up Close", <><Ext to="baku">Baku</Ext>, to try shapes and finishes</>],
            ["Command", "pnpm props:build <id>"],
            ["Gate", "No gap over half a millimeter"],
          ]}
        >
          <p>
            Most custom props are a Python script and a list of measured parts. A few that you see up close, like the Oath Stone and the globe in the Old Grand Library, were designed in Baku
            first. Every prop goes through the same checks: each piece touches the one that holds it, the surface maps are sound, and both copies read back correctly after export.
          </p>
        </Step>

        <Step
          n={5}
          title="Light"
          stamps={[
            ["Outdoors", "Sun, sky, haze"],
            ["Indoors", "@d20/stage/interior-lighting"],
            ["Limit", "Ten lights in a room"],
          ]}
        >
          <p>
            Indoors we start with one to three lights a player can see: a low fire across stone, a chandelier over the table, a lamp on the wall. The game takes a picture of the room in six directions
            so its color reaches the shadows and its light shows in the metal.
          </p>
          <p>
            Then we set the flames against the shade. The fires grow and flicker, the lamps that only fill the room dim, and the shadows go blue. The ground gets the same care: mud in the joints and
            along the walls, with pebbles, straw and grass where the wind would leave them. So far Kordavos’s streets, its Grand Square and one inn have it.
          </p>
        </Step>

        <Step
          n={6}
          title="The Target"
          stamps={[
            ["Target", "A painted frame, or the scene’s own art"],
            ["Must Hold Up", "Two to four features in each shot"],
            ["Bar", "8 of 10, or five rounds"],
          ]}
        >
          <p>
            Each round is judged against a picture of where the place should end up. We photograph the first pass in the game, and GPT Image paints over that frame with better art and light. Some places
            use the art the adventure already has. The target doesn’t change once we start.
          </p>
          <p>
            The painter is told to keep the hour, the scenery and the faces. Before we said so, it turned a night forest into day, planted trees outside a door and changed a face. We also name a few things in
            each shot that have to hold up, like the nearest stone or the main light, and each one passes or fails by itself. The loop began as Anshu Chimala’s <Ext to="dreamLoop">Dream Loop</Ext>,{" "}
            <Ext to="dreamLoopPost">shared on X</Ext>.
          </p>
          <Pic n={6} src="waterfront-target.webp" width={1350} height={900} alt="A painting of a narrow waterfront street at night, with wet stones mirroring the lamps and a ruined tower in the mist">
            The target for the Kordavos waterfront, painted over a frame from the game.
          </Pic>
          <div className="pl-pair">
            <Pic n={7} src="waterfront-before.webp" width={900} height={600} alt="The waterfront street before: the party on pale paving, with the tower lost in flat green fog">
              The street before, scored 6.2.
            </Pic>
            <Pic n={8} src="waterfront-now.webp" width={900} height={600} alt="The waterfront street now: darker wet stones with lamplight in the puddles, and a tower you can read through the mist">
              After four more rounds, scored 7.9.
            </Pic>
          </div>
        </Step>

        <Step
          n={7}
          title="Three Kinds of Judge"
          cost="Free (Subscription)"
          stamps={[
            ["Who", "Fresh agents, told nothing about the build"],
            ["Sees", "Whole frames, and crops at full size"],
          ]}
        >
          <p>
            A single score moves around by itself. The last scene on the Marquis Road went from 6.8 to 6.5 between two rounds with nothing changed in it. So a new round has to do more than score well.
          </p>
          <div className="up-table">
            <table>
              <thead>
                <tr>
                  <th>Judge</th>
                  <th>Is Shown</th>
                  <th>Answers</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Better or worse</td>
                  <td>The target, the best frame so far and the new one, in shuffled order</td>
                  <td>Which of the two is closer</td>
                </tr>
                <tr>
                  <td>Score</td>
                  <td>The target and the new frame</td>
                  <td>Shape, materials, light, detail and close-up, out of 10, and what to fix first</td>
                </tr>
                <tr>
                  <td>Nothing broken</td>
                  <td>Before, after, and one line on what was meant to change</td>
                  <td>Yes or no, did everything else survive</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            The side-by-side judge goes first. If the new round loses, it is taken back out and nobody else looks at it. If it ties, it only gets a score. If it wins, it gets all three, and it becomes the best only
            when nothing else broke. On the Marquis Road, new spruces read as solid cones and lost
            two rounds, so the older ones came back.
          </p>
        </Step>

        <Step
          n={8}
          title="Checks and Budgets"
          stamps={[
            ["Every Camera", "With the cast, in motion"],
            ["Gate", "A better score never pays for a failed check"],
          ]}
        >
          <div className="up-table">
            <table>
              <thead>
                <tr>
                  <th>Check</th>
                  <th>What It Proves</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <code>pnpm stage:check</code>
                  </td>
                  <td>Nobody starts inside a wall, and every walk is clear</td>
                </tr>
                <tr>
                  <td>
                    <code>pnpm stage:plans:check</code>
                  </td>
                  <td>The floor plans match the 3D build</td>
                </tr>
                <tr>
                  <td>
                    <code>pnpm stage:director</code>
                  </td>
                  <td>Every moment of the story gets its camera take</td>
                </tr>
                <tr>
                  <td>
                    <code>pnpm stage:verify</code>
                  </td>
                  <td>At least 12 FPS, at most 300 draw calls and 2.5M triangles, and the cast lit well enough to see</td>
                </tr>
                <tr>
                  <td>
                    <code>pnpm packages:check</code>
                  </td>
                  <td>Every set, figure and file an adventure names exists</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Step>

        <Step
          n={9}
          title="Pick One"
          stamps={[
            ["Compare", "Same camera, press B"],
            ["Keep", "The one that loses stays in the library"],
            ["Upload", "pnpm stage:sync"],
          ]}
        >
          <p>
            When a place you can already play is built over from scratch, winning the blind comparison isn’t enough to replace it. We open both in the Asset Library, walk around, and choose. A refinement we asked
            for goes into the game once it wins, and so does the first 3D look of a place that had none. The old one stays in the library to look at.
          </p>
        </Step>
      </ol>

      <figure className="up-fig pl-shot is-wide">
        <a href={`${LIBRARY}/places/kordavos-riverfront?view=stage`}>
          <img src={`${PICS}/riverfront-quay.webp`} width={1440} height={960} alt="The party on a stone quay in low gold sun, beside a gilded merchant ship with lanterns and tall sails" loading="lazy" />
        </a>
        <figcaption>
          <span className="up-fig-num">Fig. 9</span>
          Opus 5.6’s Kordavos riverfront. It beat the old version in both blind comparisons, and it is the one in the game now.
          <a className="up-btn is-primary" href={`${LIBRARY}/places/kordavos-riverfront?view=stage`}>
            See the Riverfront in 3D in the Asset Library
          </a>
        </figcaption>
      </figure>

      <LedgerPlaque title="Still Unsolved" note="Environments" className="pl-dropped">
        <ul>
          <li>
            <b>The bar.</b> We aim for 8 out of 10 in every shot. A few places pass it now. The riverfront stopped at 6.9 and 7.3, the Marquis Road at 7.1 and 6.5, and the ambush lanes at 6.8 after all five rounds.
          </li>
          <li>
            <b>Trees up close.</b> Crowns read as one leaf in one size, and trunks come out too smooth.
          </li>
          <li>
            <b>Water.</b> The river’s pattern is too even, and it has no path of light from a low sun.
          </li>
        </ul>
      </LedgerPlaque>

      <LedgerDivider />

      <div className="up-prose pl-col pl-more">
        <h2>Go Deeper</h2>
        <ul>
          <li>
            <a href={LIBRARY}>The Asset Library</a> shows every figure and set in 3D, in your browser.
          </li>
          <li>
            <a href={GUIDE}>The guide to making a person for nothing</a> has every step, every field and a long table of what went wrong and what mended it.
          </li>
          <li>
            <a href={`${REPO}/blob/main/.agents/skills/stage-dream-loop/SKILL.md`}>The dream loop</a> has the judges’ prompts word for word.
          </li>
          <li>
            <a href="/updates/how-i-prompt-claude-to-build-3d-game-environments">How I Prompt Claude to Build 3D Game Environments</a> walks through the prompts behind the loop.
          </li>
          <li>
            All of the code is in the <a href={REPO}>repo on GitHub</a>.
          </li>
        </ul>
      </div>
    </>
  )
}
