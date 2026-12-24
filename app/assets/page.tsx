// /assets: how the 3D stage's figures and environments are made today, in Ledger. The story of each stage with its
// tools, commands, checks and costs beneath it. The facts are those of asset-library/README.md, asset-library/pipeline,
// packages/stage and .agents/skills/stage-dream-loop: when one of those changes its method, this page changes with it.

import type { Metadata } from "next"
import type { CSSProperties, ReactNode } from "react"
import { LedgerDivider, LedgerPlaque, LedgerSeal, LedgerSplit, LedgerTiles } from "@d20/ui/ledger/board"
import { BookMark, CoinMark, HourglassMark, ShieldMark, SwordsMark, WandMark } from "@d20/ui/ledger/marks"
import { LedgerShell } from "@/components/layout/ledger-page"
import { TitlePage } from "@/components/updates/title-page"
import { share } from "@/lib/share"
import "./assets.css"

const PICS = "/images/updates/pipeline"
const LIBRARY = "/settings/realm-of-myr/assets"
const REPO = "https://github.com/johnpolacek/d20adventures.com"

// Every service and library the page names, so each mention links to its own site.
const SITES = {
  blender: "https://www.blender.org",
  codex: "https://github.com/openai/codex",
  eztree: "https://github.com/dgreenheck/ez-tree",
  fal: "https://fal.ai",
  gemini: "https://ai.google.dev/gemini-api/docs/image-generation",
  nanoBanana3: "https://cloud.google.com/blog/topics/developers-practitioners/devs-guide-to-nano-banana-3",
  gltf: "https://gltf-transform.dev",
  gnm: "https://github.com/google/GNM",
  hi3d: "https://hi3d.ai",
  hi3dFal: "https://fal.ai/models/hitem3d/hi3d/v3.0/multi-view-to-3d",
  hyper3d: "https://hyper3d.ai",
  hyper3dRig: "https://fal.ai/models/hyper3d/rigging",
  idol: "https://fal.ai/models/speridlabs/idol/max",
  mediapipe: "https://ai.google.dev/edge/mediapipe/solutions/guide",
  mesh2motion: "https://mesh2motion.org",
  meshopt: "https://meshoptimizer.org",
  polyhaven: "https://polyhaven.com",
  quaternius: "https://quaternius.com/packs/universalanimationlibrary.html",
  rodin: "https://fal.ai/models/fal-ai/hyper3d/rodin/v2.5",
  skinTokens: "https://github.com/VAST-AI-Research/SkinTokens",
  tripo: "https://www.tripo3d.ai",
} as const

// Where the ideas came from: each project's repo and, where its author posted it, the post.
const SOURCES = {
  anymachine: "https://github.com/apekshik/anymachine",
  anymachinePost: "https://x.com/apekshik/status/2124655714312540222",
  blenderSkills: "https://github.com/patch-gg/cloud-blender-skills",
  dreamLoop: "https://github.com/achimala/dream-loop",
  dreamLoopPost: "https://x.com/anshuc/status/2097001438736166960",
  eztreePost: "https://x.com/dangreenheck/status/1847272488725537246",
  lostStorm: "https://github.com/marginsystems/the-lost-storm",
  lostStormPost: "https://x.com/marginsystems/status/2120546439613051247",
  mengSkills: "https://github.com/MengTo/Skills",
  mengHi3dPost: "https://x.com/MengTo/status/2123355714693521766",
  scenario: "https://github.com/scenario-labs/skills",
  scenarioPost: "https://x.com/Scenario_gg/status/2117273548217524720",
} as const

const LINKS = { ...SITES, ...SOURCES }

/** A named service or library, linked to its site in a new tab. */
function Ext({ to, children }: { to: keyof typeof LINKS; children: ReactNode }) {
  return (
    <a className="pl-ext" href={LINKS[to]} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

export const metadata: Metadata = {
  ...share({
    title: "The 3D Asset Pipeline",
    path: "/assets",
    description: "How D20 Adventures makes its 3D figures and environments today: the tools, commands, checks and costs at every stage.",
    image: { url: `${PICS}/set-final.webp`, width: 1440, height: 810, alt: "Borina the fortune teller at her table under a great oak, on the 3D stage" },
  }),
}

type Lane = { name: string; note: string; paid?: boolean; steps: [name: string, tool: ReactNode][] }

const FIGURE_LANES: Lane[] = [
  {
    name: "Paint",
    note: "Free (Subscription)",
    steps: [
      ["Brief", "By hand"],
      ["Pose Sheet", <><Ext to="nanoBanana3">Nano Banana 3</Ext> via gemini-api</>],
      ["Joints", <><Ext to="mediapipe">MediaPipe</Ext> Pose</>],
      ["Close Face", <><Ext to="gnm">GNM</Ext> GLR</>],
    ],
  },
  {
    name: "Generate",
    note: "$2.30",
    paid: true,
    steps: [
      ["Model", <><Ext to="hi3d">Hi3D</Ext> v3.0, $2.10</>],
      ["Facing Gate", "Code"],
      ["Rig", <><Ext to="hyper3d">Hyper3D</Ext>, $0.20</>],
    ],
  },
  {
    name: "Mend",
    note: "Free",
    steps: [
      ["Size and Weld", "Code"],
      ["Borrowed Clips", <><Ext to="quaternius">Quaternius</Ext>, <Ext to="mesh2motion">Mesh2Motion</Ext></>],
      ["Face Paint", <>Headless <Ext to="blender">Blender</Ext></>],
      ["Detail Levels", <Ext to="gltf">glTF Transform</Ext>],
    ],
  },
  {
    name: "Judge",
    note: "Free (Subscription)",
    steps: [
      ["Review Pictures", "Chrome"],
      ["Limb Checks", "Code"],
      ["Blind Judge", "A fresh agent"],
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
    name: "Write",
    note: "Code",
    steps: [
      ["Scene Entry", "scenes.json"],
      ["Set Script", "Road, street, tunnel and cellar kits"],
      ["Builders", "Geometry from code"],
    ],
  },
  {
    name: "Dress",
    note: "Photos and Paint",
    steps: [
      ["Photo Textures", <><Ext to="polyhaven">Poly Haven</Ext>, CC0</>],
      ["Painted Tiles", <Ext to="gemini">Gemini 3.1 Flash Image</Ext>],
      ["Backdrop", <Ext to="gemini">Gemini 3 Pro Image</Ext>],
      ["Trees", <><Ext to="eztree">ez-tree</Ext> models</>],
    ],
  },
  {
    name: "Light",
    note: "Code",
    steps: [
      ["Outdoors", "Sun, sky and haze"],
      ["Indoors", "Soft shadows and room reflections"],
    ],
  },
  {
    name: "Dream Loop",
    note: "8 of 10",
    paid: true,
    steps: [
      ["Capture Round 0", "The build as it stands"],
      ["Paint the Target", <><Ext to="nanoBanana3">Nano Banana 3</Ext> via gemini-api</>],
      ["Build Toward It", "Code"],
      ["Blind Judge", "A fresh agent"],
    ],
  },
  {
    name: "Prove",
    note: "Checks",
    steps: [
      ["Structure", "stage:check"],
      ["Budgets and Light", "stage:verify"],
      ["Camera Takes", "stage:director"],
    ],
  },
  {
    name: "Ship",
    note: "Sync",
    steps: [
      ["Floor Plans", "stage:plans"],
      ["Art Upload", "stage:sync"],
    ],
  },
]

/** A pipeline drawn as lanes, read left to right on a wide window and top to bottom on a phone. */
function Flow({ lanes, label }: { lanes: Lane[]; label: string }) {
  return (
    <ol className="pl-flow" aria-label={label} style={{ "--pl-lanes": lanes.length } as CSSProperties}>
      {lanes.map((lane, i) => (
        <li key={lane.name} className={lane.paid ? "pl-lane is-marked" : "pl-lane"}>
          <header>
            <span className="pl-lane-n">{i + 1}</span>
            <strong>{lane.name}</strong>
            <span className="pl-lane-note">{lane.note}</span>
          </header>
          <ul>
            {lane.steps.map(([name, tool]) => (
              <li key={name}>
                <b>{name}</b>
                <span>{tool}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}

function Part({ kicker, title, dek, id }: { kicker: string; title: string; dek: string; id: string }) {
  return (
    <header className="pl-part" id={id}>
      <p className="up-kicker">{kicker}</p>
      <h2 className="up-section">{title}</h2>
      <p className="up-section-dek">{dek}</p>
    </header>
  )
}

/** One stage: its number on a seal, its name and cost, the story, then what it runs. */
function Step({ n, title, cost, stamps, children }: { n: number; title: string; cost?: string; stamps?: [label: string, value: ReactNode][]; children: ReactNode }) {
  return (
    <li className="pl-step">
      <LedgerSeal size="sm" className="pl-step-seal" aria-hidden>
        {n}
      </LedgerSeal>
      <div className="pl-step-body">
        <h3>
          {title}
          {cost && <span className={cost.startsWith("Free") ? "up-pill" : "up-pill is-accent"}>{cost}</span>}
        </h3>
        <div className="up-prose">{children}</div>
        {stamps && (
          <dl className="up-stamps pl-stamps">
            {stamps.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </li>
  )
}

function Pic({ n, src, width, height, alt, tall, href, children }: { n: number; src: string; width: number; height: number; alt: string; tall?: boolean; href?: string; children: ReactNode }) {
  const img = <img src={`${PICS}/${src}`} width={width} height={height} alt={alt} loading="lazy" />
  return (
    <figure className={tall ? "up-fig pl-fig is-tall" : "up-fig pl-fig"}>
      {href ? <a href={href}>{img}</a> : img}
      <figcaption>
        <span className="up-fig-num">Fig. {n}</span>
        {children}
      </figcaption>
    </figure>
  )
}

export default function PipelinePage() {
  return (
    <LedgerShell>
      <TitlePage art="/images/updates/pipeline.webp">
        <p className="up-label">How the Stage Is Made</p>
        <h1>The 3D Asset Pipeline</h1>
        <p className="vn-head-as">The current D20 Adventures method for generating 3D fantasy art for figures and environments.</p>
      </TitlePage>

      <div className="up-layout">
        <div className="pl-main">
          <div className="up-prose pl-col">
            <p>
              Every adventure on the 3D stage needs two kinds of things: people and places. We make them in opposite ways. A figure is generated from a painting, then mended by code until it
              holds up in a close-up. A place is built from code, then dressed with photographs and painted art until it matches a picture of where it should end up.
            </p>
            <p>
              This page is the pipeline as we would run it today, with the tools, commands, checks and costs under each stage. Where older assets were made another way, a short note says what
              we dropped and why.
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
              { label: "One Figure", value: "$2.30", note: "Model $2.10, rig $0.20", icon: <CoinMark /> },
              { label: "Time to Make", value: "15 min", note: "Most of it waiting", icon: <HourglassMark /> },
              { label: "Sets Built", value: "41", note: "All from code", icon: <ShieldMark /> },
              { label: "Shot Budget", value: "2.5M", note: "Triangles, in 300 draw calls", icon: <SwordsMark /> },
            ]}
          />

          <LedgerSplit seam="&">
            <LedgerPlaque title="Figures" icon={<WandMark />} note="Generated, then mended">
              <ul>
                <li>Painted as a pose sheet from the character’s card.</li>
                <li>Modeled by <Ext to="hi3d">Hi3D</Ext> and rigged by <Ext to="hyper3d">Hyper3D</Ext>.</li>
                <li>Mended, animated and painted by code.</li>
                <li>Judged blind before it ships.</li>
              </ul>
              <p className="pl-jump">
                <a className="up-btn" href="#figures">
                  Part One: Figures
                </a>
              </p>
            </LedgerPlaque>
            <LedgerPlaque title="Environments" icon={<BookMark />} note="Built, then dressed">
              <ul>
                <li>Written as a script, never sculpted.</li>
                <li>Assembled from 125 builders.</li>
                <li>Dressed with free photographs and painted backdrops.</li>
                <li>Tuned toward a target painting.</li>
              </ul>
              <p className="pl-jump">
                <a className="up-btn" href="#environments">
                  Part Two: Environments
                </a>
              </p>
            </LedgerPlaque>
          </LedgerSplit>

          <LedgerDivider />

          <Part id="figures" kicker="Part One" title="Figures" dek="A character starts as a painted card. Fifteen minutes and $2.30 later it walks, draws a bow and holds up in a close-up." />

          <figure className="pl-diagram">
            <Flow lanes={FIGURE_LANES} label="The figure pipeline, in five lanes" />
            <figcaption>
              <span className="up-fig-num">Fig. 1</span>
              The figure pipeline. Only the second lane is billed per figure. Free (Subscription) marks work done by an AI subscription we already pay for, with no charge per figure. Every paid
              answer is saved, so a rebuild is free and takes half a minute.
            </figcaption>
          </figure>

          <ol className="pl-steps">
            <Step
              n={1}
              title="The Brief"
              cost="Free"
              stamps={[
                ["File", "characters/<id>/character.json"],
                ["Sets", "maker, face, gloss, borrowed, stow, cast"],
                ["Today", '"maker": "hi3d", "face": "close"'],
              ]}
            >
              <p>
                A short file, written by hand, says who the figure is: its height, which model maker to use, which animation clips it borrows and what its hands will hold. We copy the brief of
                a figure that plays the same part. A sword fighter starts from Thalbern, a spellcaster from Wollandora, a beast from the Owlbear.
              </p>
            </Step>

            <Step
              n={2}
              title="The Pose Sheet"
              cost="Free (Subscription)"
              stamps={[
                ["Tool", <><Ext to="nanoBanana3">Nano Banana 3</Ext> via gemini-api (GEMINI_IMAGE_API_KEY), or <Ext to="codex">Codex CLI</Ext> on a ChatGPT subscription</>],
                ["Command", "pnpm assets <id>"],
                ["Other Painter", "pnpm assets <id> --painter=codex"],
                ["Writes", "sheet.png, apose-front.png, apose-back.png"],
                ["Paint Again", "pnpm assets <id> --redo=sheet,joints,face"],
              ]}
            >
              <p>
                The picture decides the model, so the most important step adds nothing to the bill. An image model, on a subscription we already pay for, repaints the card as a front and a back view, standing with the arms out. A good sheet
                has the arms held clear of the body, both hands empty and open, the face lit, and a back view of the same person in the same clothes.
              </p>
              <p>
                Anything held in a hand fuses to the arm, so weapons come off the sheet and the game puts them back at play time. A sheet that fails is painted again at no added cost. A model made
                from a bad sheet is not.
              </p>
              <div className="pl-pair is-card">
                <Pic n={2} src="figure-card.webp" width={520} height={1240} alt="Thalbern’s painted character card: a scarred ranger in dark leather with a bow and quiver">
                  The card. Every later step answers to this painting.
                </Pic>
                <Pic n={3} src="figure-sheet.webp" width={1536} height={1024} alt="Thalbern’s pose sheet: front and back views, arms out and hands empty, on flat grey">
                  The pose sheet. Arms clear, hands empty, bow gone, and a back the generator does not have to invent.
                </Pic>
              </div>
            </Step>

            <Step
              n={3}
              title="Joints and a Close Face"
              cost="Free (Subscription)"
              stamps={[
                ["Tool", <><Ext to="mediapipe">MediaPipe</Ext> Pose and <Ext to="gnm">GNM</Ext> GLR</>],
                ["Files", "pipeline/joints.py, pipeline/face.py"],
                ["Writes", "joints.json, joints.jpg, face.png"],
              ]}
            >
              <p>
                The same command marks the joints on the front view. If the skeleton it draws looks wrong, the pose will confuse the model maker too. It also crops the head and paints it again
                at close-up size, since a full-body sheet leaves the face too small to survive a close shot. That larger face is painted onto the model later. We look at both pictures before
                paying for anything.
              </p>
              <div className="pl-pair">
                <Pic n={4} src="figure-joints.webp" width={768} height={1024} alt="The front view with a skeleton of joints drawn over it">
                  Joints found on the front view.
                </Pic>
                <Pic n={5} src="figure-face.webp" width={692} height={692} alt="A close painting of Thalbern’s face, scarred and bearded">
                  The close face, painted from the sheet’s head.
                </Pic>
              </div>
            </Step>

            <Step
              n={4}
              title="The Model"
              cost="$2.10"
              stamps={[
                ["Tool", <><Ext to="hi3dFal">Hi3D v3.0</Ext> on <Ext to="fal">fal</Ext></>],
                ["Command", "pnpm assets:pilot <id> --pay"],
                ["Asks For", "2048 quality, 200,000 faces, PBR"],
                ["Gate", "Faces forward, or the run stops"],
              ]}
            >
              <p>
                The front and back views go to <Ext to="hi3d">Hi3D</Ext>, which returns a textured model of 200,000 triangles. <Ext to="mengHi3dPost">Meng To’s post</Ext> on making a game’s characters with it pointed us there. This is the one expensive step, and the reason the sheet gets so much care. Before
                anything else is paid for, the code checks which way the model faces. One that came back turned stops there, so we never pay to rig it.
              </p>
              <p>
                For close-ups we can also try four full-size views with the fingers spread. We check both hands before sending the pictures and again before rigging.
                The experimental build asks for two million triangles in Quality mode, then keeps more of the detail in the hands and face as it cuts the model down to about 200,000.
                A separate Master trial asks for five million triangles and costs $9.10 for the model alone.
              </p>
              <p>
                Someone who only stands in a crowd can skip both paid steps. The <a href={`${LIBRARY}/characters/townswoman`}>Townswoman</a> and the <a href={`${LIBRARY}/characters/oak-warden`}>Oak-Warden</a> were painted with <Ext to="codex">Codex</Ext> from the front, back and sides, then shaped and rigged on our own Mac by scripts that Claude Opus 5.6 wrote. Before any paint goes on, a check holds the shape against each painting. Anyone made this way now starts from <Ext to="gnm">GNM Head</Ext>, a free model of a real head that a script fits to the paintings. <a href={`${LIBRARY}/characters/larya-halloway`}>Larya Halloway</a> and <a href={`${LIBRARY}/characters/barok-redbeard`}>Barok Redbeard</a> already had cards, so their paintings were made from those. So was nearly everyone else you meet in Welcome to Kordavos. A cape, a coat’s tails, a tankard or a bow is painted alone and made as its own piece, a hood is a shell with the head inside it, and whoever sits at a table is painted standing and seated by the game. No painting looks down on a shoulder, so the finished paint is drawn from up there, painted once more with the smears mended, and laid back on.
              </p>
            </Step>

            <Step
              n={5}
              title="The Rig"
              cost="$0.20"
              stamps={[
                ["Tool", <><Ext to="hyper3dRig">Hyper3D Rigging</Ext> on <Ext to="fal">fal</Ext></>],
                ["Skeleton", "Human, with fingers"],
                ["Same Command", "pnpm assets:pilot <id> --pay"],
              ]}
            >
              <p><Ext to="hyper3d">Hyper3D</Ext> gives the model a human skeleton with fingers and binds the skin to it. The stand-in clips that come with the rig are thrown away. Ours come next.</p>
            </Step>

            <Step
              n={6}
              title="Mends, Clips and Paint"
              cost="Free"
              stamps={[
                ["Clips", <><Ext to="quaternius">Quaternius</Ext> UAL 1 and 2, <Ext to="mesh2motion">Mesh2Motion</Ext>, all CC0</>],
                ["Paint", <><Ext to="blender">Blender</Ext> 5.3, headless</>],
                ["Files", "pipeline/pilot.ts, retarget.ts, paint.py"],
                ["Rebuild", "pnpm assets:pilot <id>"],
              ]}
            >
              <p>
                A generated figure is close, never finished. The build mends it the same way every time. It sizes the figure to the brief’s height, welds matching points, gives each hand back
                any points the rigger hung on a hip, keeps each elbow bending the way an elbow bends, and adds a bone to the shoulder and the forearm for the twist one skin cannot take.
                We can count the separate fingers on the model before rigging. Thalbern came back with an extra finger on each hand. On new human figures, the build stitches the skin between the neighboring fingers after a cut and removes loose scraps.
                Lyra’s hand is open on the sheet. The build keeps each finger attached to its own bones so it can curl around her quarterstaff in play.
                We smooth the raised edges of her eyelids and let each side of her robe move with the knee beneath it.
              </p>
              <p>
                Then it copies animation clips onto the skeleton from two free libraries, the <Ext to="quaternius">Universal Animation Library</Ext> by Quaternius and <Ext to="mesh2motion">Mesh2Motion</Ext>, both CC0. <Ext to="lostStorm">The Lost Storm</Ext>, a game <Ext to="lostStormPost">Mark Arguinbaev shared on X</Ext>, fits the same clips as they load, and we checked our own fitting against it. Thalbern carries twenty-one, from an idle and a walk to a bow shot and a sword cut, and his sneak, walk, run
                and sprint are measured so the stage can pick a gait by speed. Last, headless <Ext to="blender">Blender</Ext> paints the close face onto the head and takes the shine off everything that is not metal.
              </p>
              <p>
                When Reinhard nods to Lyra, the story gives him a gesture. A figure can also take a posture, like kneeling to examine tracks.
                Reinhard’s nod has six keyframes. Thalbern’s kneel fits his legs and lowers his hips, leaving his arms free. Both play over the figure’s breathing.
              </p>
              <p>
                To add missing clips to a finished figure, we run <code>pnpm assets:pilot &lt;id&gt; --add-clips</code>. It keeps the painted skin and the hand work.
                We check every level of detail with <code>pnpm assets:coverage</code>, then play the gaits and combat moves in Chrome with <code>pnpm assets:playback</code>.
              </p>
              <p>
                We mark hard pieces of gear so each one follows a single bone. Thalbern’s scabbard used to bend with his thigh. Now it swings from his belt, and his quiver follows his back.
                When he readies his bow, <a href={`${LIBRARY}/characters/thalbern?clip=Bow+Idle`}>Bow Idle</a> keeps an arrow nocked while he breathes.
              </p>
              <p>
                Try the <a href={`${LIBRARY}/weapons`}>weapons</a> on any stock hero. We build the rigid pieces in Blender with the center of the grip at the origin.
                The game fits the pose to the length of each arm. For a two-handed swing, it checks where the second palm meets the handle.
                Run <code>pnpm assets:playback --weapons</code> to check the grips and play each attack through its recovery.
              </p>
              <p>
                In the <a href={`${LIBRARY}/equipment`}>equipment room</a>, try the same breastplate on Branka and Lyra.
                The game measures each figure over its clothes and uses the way its spine bends to fit the armor and trim.
                Turn the figure around to see the pack or cloak. Choose a spellbook and press Use to see both hands find the covers.
              </p>
              <p>
                In <a href={`${LIBRARY}/characters/poppen?clip=Sneak`}>Poppen’s sneak</a>, the deep crouch stretched his throat when he looked up.
                We eased the forward lean and tucked his head into his collar so he can look ahead from a low crouch.
                We also tapered his neck and collar below the jaw before making the three levels of detail.
              </p>
              <p>
                A borrowed shot can leave the drawing hand short of the cheek. The stage fits the shot to each archer’s arms and keeps the string on the fingers.
                In the <a href={`${LIBRARY}/characters/thalbern?v=thalbern-hi3d&clip=Shoot&at=1.27`}>Asset Library</a>, open Controls and choose Pose to move a joint at full draw.
                We check the moving arms for tight bends and stretched skin.
              </p>
              <p>
                On a new human rig, <Ext to="skinTokens">SkinTokens</Ext> tries three ways of sharing the skin at the shoulders between the bones. We sample every clip and keep a change
                only if it reduces distortion overall and passes the checks on both sides. The original stays in the local library for comparison.
              </p>
              <p>
                Before the three detail levels are packed, an offline hair pass traces crown-to-tip flow directions and crevice depth directly onto the hair vertices across all three copies,
                adding no extra triangles. The renderer uses those directions for anisotropic sheen and warm backlight along the locks instead of a uniform plastic gloss.
              </p>
            </Step>

            <Step
              n={7}
              title="Detail Levels"
              cost="Free"
              stamps={[
                ["Tool", <><Ext to="gltf">glTF Transform</Ext> with <Ext to="meshopt">meshoptimizer</Ext></>],
                ["Command", "pnpm assets:pilot <id> --lods"],
              ]}
            >
              <p>
                Each figure has three copies. Meshopt packs the shapes. High and Ultra use the full copy for small casts. Balanced and Mobile start with the middle copy.
                In a wide outdoor shot, faraway figures can use the light copy on the same moving skeleton. The camera keeps the closer copy for the people it follows.
              </p>
              <p>
                At the Harvest Festival, seven figures play the crowd around the party. We vary their clothes, height and the timing of each idle pose.
                The nearest people use the middle copy. A little farther out they use the light one. The rest of the square keeps its painted cards and simple pawns.
              </p>
              <p>
                We also pack selected figures and props with KTX2. The browser can keep these textures compressed on the graphics chip. That saves memory but can add to the download.
                The original files still work on devices without texture compression. Repeated barrels share a mesh in each room. Balanced and Mobile use the smaller bake.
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
                      <td>Full, for a few figures seen close</td>
                      <td align="right">About 200,000</td>
                      <td align="right">Up to 4096 px</td>
                    </tr>
                    <tr>
                      <td>Middle, for a crowd</td>
                      <td align="right">20,000</td>
                      <td align="right">1024 px</td>
                    </tr>
                    <tr>
                      <td>Light</td>
                      <td align="right">6,000</td>
                      <td align="right">512 px</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p>
                The face is the exception. A figure’s texture covers its whole body, so the face gets about 250 pixels of the full copy and 64 of the middle one, where freckles vanish and
                green eyes turn grey. So the front of the face is cut out as a part of its own, with a small texture of its own about 450 pixels across. The full and middle copies both keep
                that part whole, every triangle and every pixel. A face in a crowd is as sharp as a face alone.
              </p>
              <p>
                A scene has a budget of 2.5 million triangles, and a set can spend most of it. Where a figure is too heavy for its scenes, its brief caps the full copy with{" "}
                <code>&quot;most&quot;: 100000</code>. The body is thinned to fit and the face is left alone.
              </p>
            </Step>

            <Step
              n={8}
              title="Pictures, Checks and a Blind Judge"
              cost="Free (Subscription)"
              stamps={[
                ["Pictures", "pnpm assets:views <id> --moves=Shoot@1.4,Swing@0.4"],
                ["Close-ups", "pnpm assets:review <id> --against=<previous-id>"],
                ["Judge", "A fresh agent, shown the card, the sheet and the pictures"],
                ["Scorecards", "asset-library/scorecards"],
              ]}
            >
              <p>
                The finished figure is photographed from the same camera points every time, at Retina scale, with two of its moves frozen mid-swing. Code measures the limbs through every
                clip. Then a fresh agent, told nothing about what changed, scores the pictures against the card.
              </p>
              <p>
                Thalbern looked fine from the front until we got close. His eyes caught too much light, and a turn of the camera showed his sleeve twisting at the elbow. We now put
                the eyes, hands and elbows side by side at each level of detail in the Asset Library’s light. For a returning character, we compare the same pose with the previous model
                before deciding what to keep.
              </p>
              <p>
                We measure the fingers in three places and photograph each hand at rest and in motion. Thalbern’s ring fingers were too thin, and one thumb had two nails.
                We rounded the fingers on his own mesh and cleared the old nail from the skin before fitting a new one. We check the same angles on each new human figure.
              </p>
              <p>
                The judge’s number is good to a point either way. What we want from it is the list of faults by name and place. The last word is a person looking at the face up close, which has
                overruled the judge before.
              </p>
              <p>
                Little of this checking is our own invention. Scoring blind against a target, and the limits the arm check holds a clip to, come from <Ext to="mengSkills">Meng To’s Skills</Ext>. The
                weight and pinch checks are adapted from <Ext to="scenario">3D OS</Ext>, which <Ext to="scenarioPost">Scenario open sourced</Ext>, and the leg check’s loop seam from Patch’s{" "}
                <Ext to="blenderSkills">Cloud Blender Skills</Ext>.
              </p>
              <Pic n={6} src="figure-views.webp" width={1920} height={900} alt="Eight renders of the 3D Thalbern: front, sides, back, a half view, two face close-ups and a bow shot">
                The review pictures: the same views for every figure, so a before and an after can be laid side by side.
              </Pic>
              <div className="up-table">
                <table>
                  <thead>
                    <tr>
                      <th>Check</th>
                      <th>What It Measures</th>
                      <th>Pass Bar</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <code>pnpm assets:arms</code>
                      </td>
                      <td>Elbow bend and twist, arm raise, skin stretch</td>
                      <td>Elbow 10° to 152°, raise to 105°, skin stretched no more than double</td>
                    </tr>
                    <tr>
                      <td>
                        <code>pnpm assets:legs</code>
                      </td>
                      <td>Foot slide, floor contact, loop seam</td>
                      <td>2 cm of slide, 2 cm off the floor, 1 cm and 5° at the seam</td>
                    </tr>
                    <tr>
                      <td>
                        <code>pnpm assets:weights</code>
                      </td>
                      <td>Skin pulled by the wrong limb</td>
                      <td>No point may lose a fifth of its pull</td>
                    </tr>
                    <tr>
                      <td>Pinch</td>
                      <td>Each elbow, wrist, knee and ankle through a bend</td>
                      <td>A joint that collapses under 0.4 of its rest width fails</td>
                    </tr>
                    <tr>
                      <td>Blind judge</td>
                      <td>Likeness, face, build and hands, materials, poses</td>
                      <td>0 to 2 each, out of 10, give or take one</td>
                    </tr>
                  </tbody>
                </table>
              </div>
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
                The figure’s cast id goes into the adventure’s figure list, and one command publishes it. The three models, a thumbnail and its record go to the public bucket. The library’s
                index uploads last, so the figure shows on the site within a minute with no deploy. The brief, the sheets and every generator answer go to a private bucket, so nothing is paid
                for twice.
              </p>
            </Step>
          </ol>

          <figure className="up-fig pl-shot">
            <a href={`${LIBRARY}/characters/thalbern`}>
              <img src={`${PICS}/figure-render.webp`} width={1200} height={1200} alt="The finished 3D Thalbern, rendered from the waist up in the asset library’s lit room" loading="lazy" />
            </a>
            <figcaption>
              <span className="up-fig-num">Fig. 7</span>
              The original Hi3D Thalbern shown here cost $2.30 with rigging. His polished figure has 199,984 triangles and 20 clips.
              <a className="up-btn is-primary" href={`${LIBRARY}/characters/thalbern`}>
                See Thalbern in 3D in the Asset Library
              </a>
            </figcaption>
          </figure>

          <div className="pl-col">
            <h3 className="pl-h">Not Every Figure Costs $2.30</h3>
            <div className="up-table">
              <table>
                <thead>
                  <tr>
                    <th>Who</th>
                    <th>Maker</th>
                    <th align="right">Triangles</th>
                    <th align="right">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>The cast, and anyone framed close</td>
                    <td><Ext to="hi3d">Hi3D</Ext> v3.0</td>
                    <td align="right">About 200,000</td>
                    <td align="right" className="up-cell-money">
                      $2.30
                    </td>
                  </tr>
                  <tr>
                    <td>Extras never seen close</td>
                    <td><Ext to="rodin">Rodin</Ext> Gen-2.5</td>
                    <td align="right">50,000</td>
                    <td align="right" className="up-cell-money">
                      $0.60
                    </td>
                  </tr>
                  <tr>
                    <td>Four-legged beasts</td>
                    <td><Ext to="hyper3d">Hyper3D</Ext> Low Poly, on a quadruped rig</td>
                    <td align="right">About 9,000</td>
                    <td align="right" className="up-cell-money">
                      $0.40
                    </td>
                  </tr>
                  <tr>
                    <td>A second guard, another coat on a horse</td>
                    <td>A recolored variant of a rigged figure</td>
                    <td align="right">Its base’s</td>
                    <td align="right" className="up-cell-money">
                      $0
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="pl-note">
              The route for beasts on four legs was planned from <Ext to="anymachine">AnyMachine</Ext>, which <Ext to="anymachinePost">Apekshik Panigrahi shared on X</Ext>: measure the legs off
              the mesh, and check by machine before anyone looks. The Forest Drake’s stock charge left it hanging in the air. We rebuilt four moves around the length of its legs and check
              where each paw meets the ground, even between frames.
            </p>
          </div>

          <LedgerPlaque title="Tried and Dropped" note="Figures" className="pl-dropped">
            <ul>
              <li>
                <b>Our own 18-bone skeleton with hand-written clips.</b> A rigging service with fingers, and clips borrowed from free libraries, moves better.
              </li>
              <li>
                <b><Ext to="tripo">Tripo</Ext> H3.1, then <Ext to="rodin">Rodin</Ext> Gen-2.5, for the cast.</b> <Ext to="hi3d">Hi3D</Ext> replaced both in November. Rodin still makes the extras.
              </li>
              <li>
                <b>A rigging service’s own stock clips.</b> The sword cuts and idles did not convince, and one library had no bow at all.
              </li>
              <li>
                <b><Ext to="idol">Idol Max</Ext>, at $0.50 a figure.</b> A blind judge scored it level with Hi3D from across the room. Up close, 30,000 triangles do not hold a face.
              </li>
              <li>
                <b>Low poly for people.</b> It loses the hair, the ears and small gear at close range. It is right for beasts.
              </li>
              <li>
                <b>A front view alone.</b> The generator invents the back. A leafy mantle came back as a plain dark cloak.
              </li>
              <li>
                <b>Mixamo.</b> It has no API, and its terms forbid passing the clips on.
              </li>
            </ul>
          </LedgerPlaque>

          <LedgerDivider />

          <Part
            id="environments"
            kicker="Part Two"
            title="Environments"
            dek="A place is not generated. It is written as a script, built from parts, and tuned until it matches a painting of where it should end up."
          />

          <figure className="pl-diagram">
            <Flow lanes={SET_LANES} label="The environment pipeline, in six lanes" />
            <figcaption>
              <span className="up-fig-num">Fig. 8</span>
              The environment pipeline. The fourth lane is the one that turns a blockout into a finished place.
            </figcaption>
          </figure>

          <div className="pl-col">
            <h3 className="pl-h">What a Set Is Made Of</h3>
            <div className="up-table">
              <table>
                <thead>
                  <tr>
                    <th>Part</th>
                    <th>How It Is Made</th>
                    <th align="right">Today</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Set</td>
                    <td>A script writes its spec: rooms, materials, parts</td>
                    <td align="right">41</td>
                  </tr>
                  <tr>
                    <td>Builders</td>
                    <td>Code that turns a part’s name into geometry</td>
                    <td align="right">125</td>
                  </tr>
                  <tr>
                    <td>Materials</td>
                    <td>Shaders for wood, rock, grass, water and masonry, with no unwrapping</td>
                    <td align="right">Code</td>
                  </tr>
                  <tr>
                    <td>Photo textures</td>
                    <td><Ext to="polyhaven">Poly Haven</Ext> first, CC0, at 1K or 2K</td>
                    <td align="right">Free</td>
                  </tr>
                  <tr>
                    <td>Painted textures</td>
                    <td><Ext to="gemini">Gemini 3.1 Flash Image</Ext>, where no photograph fits</td>
                    <td align="right">Generated</td>
                  </tr>
                  <tr>
                    <td>Backdrops</td>
                    <td><Ext to="gemini">Gemini 3 Pro Image</Ext>, a 4096 px panorama on a cylinder. One mountain range is raised and worn down by its own streams in code</td>
                    <td align="right">9 sets</td>
                  </tr>
                  <tr>
                    <td>Trees</td>
                    <td><Ext to="eztree">ez-tree</Ext> models, twenty shapes at three detail levels</td>
                    <td align="right">60 files</td>
                  </tr>
                  <tr>
                    <td>Staging</td>
                    <td>Where the cast stands, and the shots</td>
                    <td align="right">68</td>
                  </tr>
                  <tr>
                    <td>Look</td>
                    <td>Sun, sky, haze, room lights and tints, set by hand</td>
                    <td align="right">12</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <ol className="pl-steps">
            <Step
              n={1}
              title="A Scene for the Encounter"
              stamps={[
                ["Find a Place", "pnpm stage:brief \"Old Standing Stones\""],
                ["File", <>packages/stage/src/stagings/<wbr />{"<adventure>"}/scenes.json</>],
                ["Holds", "Set, staging, place name, opening line"],
              ]}
            >
              <p>
                One set often serves several encounters. We look up a place by name to find who stands there and which cameras tell each part of the story.
                The search includes scenes that live only in an adventure package.
              </p>
            </Step>

            <Step
              n={2}
              title="The Set Script"
              stamps={[
                ["Command", "pnpm exec tsx scripts/stage-sets/<set>.ts"],
                ["Writes", "packages/stage/src/sets/realm-of-myr/<set>.json"],
                ["Limits", "30,000 objects, 128 materials"],
              ]}
            >
              <p>
                A set script writes the rooms, materials and parts into a file. Kits for roads, streets, tunnels and cellars lay out the bones, and the script dresses them.
                Some places, including the Dragonbone Inn, have finishing touches made by hand in that file.
              </p>
              <p>
                The inn’s oak and stone use maps from Poly Haven. One channel tells the renderer how rough the surface is. Another shades the crevices.
                On the riverfront, water collects in the low spots between paving stones. Press M in a live Asset Library view to compare the materials from the same camera.
              </p>
              <div className="up-prompt is-code">
                <div className="up-prompt-head">
                  <strong>One Part in a Spec</strong>
                </div>
                <div className="up-prompt-body">
                  <pre>
                    <code>{`{\n  "type": "plankCrate",\n  "at": [-5.5, -0.5],\n  "yaw": 102,\n  "width": 0.56, "height": 0.52, "depth": 0.5\n}`}</code>
                  </pre>
                </div>
              </div>
            </Step>

            <Step
              n={3}
              title="Builders"
              stamps={[
                ["Folder", "packages/stage/src/builders"],
                ["Rule", "The spec is data. Only these builders run."],
              ]}
            >
              <p>
                Each part names a builder, a function that makes its geometry. When a set needs something the library lacks, we write a new builder, and every later set can use it.
              </p>
              <p>
                We usually build custom props with Python in Blender. For props seen up close, we sometimes use Baku to try shapes and finishes from several angles. In the Old Grand Library
                we turned the globe’s oak pedestal and shaped the candle stands around the stage’s existing flames. Either way, Blender checks that each piece touches its parent, checks the
                UV packing and baked normal, AO and PBR maps, welds UV seams before building the lighter copy, and reads each exported GLB back to confirm its meshes and textures survived.
                We use OpenImageDenoise on the studio previews and material swatches. The baked maps keep the fine wear in the wood and iron.
              </p>
              <p>
                Borina’s crate began as a strongbox borrowed from the river sets, and at half its size the fittings clipped through each other. It is now a plank crate: upright boards with a
                gap between them, a batten round the foot, a lid of boards, and iron folded round each corner with two rivets to a face. Fallen leaves are another new builder, two triangles a
                leaf.
              </p>
            </Step>

            <Step
              n={4}
              title="Textures, Backdrops and Trees"
              stamps={[
                ["Photos", <><Ext to="polyhaven">Poly Haven</Ext>, CC0, 1K or 2K</>],
                ["Tiles", "scripts/stage-textures.ts"],
                ["Backdrops", "scripts/stage-backdrops.ts"],
                ["Credits", "A README beside the files"],
              ]}
            >
              <p>
                Surfaces come from photographs first. <Ext to="polyhaven">Poly Haven</Ext> is free, and we take files at 1K or 2K, never larger. Where no photograph fits, an image model paints a tile. The far distance
                is a painted panorama wrapped on a cylinder behind the set, and the trees are grown once with <Ext to="eztree">ez-tree</Ext>, which <Ext to="eztreePost">Dan Greenheck released</Ext> as open source, and planted by the hundred.
              </p>
              <Pic n={9} src="set-texture.webp" width={800} height={800} alt="A photograph of oak bark with moss in its furrows" tall>
                Oak bark from <Ext to="polyhaven">Poly Haven</Ext>, the photograph on the great tree’s trunk.
              </Pic>
            </Step>

            <Step
              n={5}
              title="The Played Look"
              stamps={[
                ["File", "asset-library/looks.ts"],
                ["Flag", "play: true"],
              ]}
            >
              <p>
                A look is the set as the game plays it: the sun’s direction and color, the sky, the haze, and tints for bark and grass. Under Borina’s tree the sun comes low through the leaves.
                One leaf mass in four throws no shadow, which lets pools of light reach the ground, and a lamp at the lantern lights the bark beside it.
              </p>
              <p>
                In new interiors we start with the light sources a player can see. At the{" "}
                <a href={`${LIBRARY}/places/dragonbone-inn?scene=welcome-to-kordavos/the-dragonbone-inn&look=current`}>Dragonbone Inn</a>, firelight grazes the hearth stones,
                embers and smoke rise past the cauldron and a chandelier lights the table. We save the shadows of the room and update the shadows of the people as they move.
              </p>
              <p>
                Damp mist darkens the timber at Opus 5.5’s <a href={`${LIBRARY}/places/mordava-river-pier?view=stage&scene=empty&shot=pier&look=opus-5.5`}>Mordava River Pier</a> and collects in puddles between the boards.
                Press F in either place to see what the effects add.
              </p>
              <p>
                The game takes a picture in six directions from the middle of the room. That gives the shadows some of the room’s color and the metal on a figure or prop
                something to reflect. We deepen the gaps between boards and stones while leaving bright coals alone.
              </p>
              <p>
                The Midnight Summons opens in the forest built by Astra 6.3. We kept the trail and cover in place, curled roots around the trunks and laid drifting mist behind
                the trees. Open the <a href={`${LIBRARY}/places/valkarr-forest-trail?scene=the-midnight-summons/broken-silence`}>Valkarr Forest Trail</a> and press B to compare
                it with Fable 5.2 from the same spot.
              </p>
            </Step>

            <Step
              n={6}
              title="The Dream Loop"
              stamps={[
                ["Capture", "lab/stage-art/capture.ts"],
                ["Target", "lab/stage-art/repaint.ts target --cli"],
                ["Bar", "8 of 10, or five rounds"],
                ["Method", ".agents/skills/stage-dream-loop"],
              ]}
            >
              <p>
                This is how a blockout becomes a finished place. We capture the opening shot with the cast in place for scenes already in play. An image model paints the same frame as we want it
                to look in the game. That painting becomes our target. The idea is Anshu Chimala’s <Ext to="dreamLoop">Dream Loop</Ext>, <Ext to="dreamLoopPost">shared on X</Ext> and fitted here to sets built from code.
              </p>
              <p>
                Each round we build toward it, and a blind judge scores the new frame against the target on shape, materials, light, detail and close-up. When the score stalls, the rule is to
                stop tuning and make one large change: rebuild the model, relight the set or replace the textures. It is a high bar. The first sets through the loop stopped near 5 and needed
                parts rebuilt.
              </p>
              <p>
                We check the other seats at the table, too. At the Dragonbone Inn a tray looked right by the hearth until we saw what it hid from the party. In Valkarr we followed the
                camera around the owlbear and moved a bank of fog back so it cleared the beast’s face. We aim for 8 out of 10 on every shot. We compare builds in the Asset Library, put the best playable version in the game and keep a list of shots below target for another pass.
                We check which version the game drew before saving pictures and timing each shot with the cast in place.
              </p>
              <div className="pl-pair">
                <Pic n={10} src="set-round-0.webp" width={1350} height={900} alt="The fortune teller’s tree as first built: a smooth striped trunk, a plain box for a crate, sparse grass">
                  Round 0. The build as it stood.
                </Pic>
                <Pic n={11} src="set-target.webp" width={1350} height={900} alt="A painting of the same frame: deep bark, mossy roots, an iron-bound crate, dappled light">
                  The target, painted over that frame.
                </Pic>
              </div>
            </Step>

            <Step
              n={7}
              title="Checks and Budgets"
              stamps={[
                ["Borina’s Shot", "2.16M of 2.5M triangles"],
                ["Viewer", "/dev/stage, a button for each take"],
              ]}
            >
              <p>A higher score never pays for a failed check or a broken budget. These are the gates a set passes before it ships.</p>
              <div className="up-table">
                <table>
                  <thead>
                    <tr>
                      <th>Check</th>
                      <th>What It Proves</th>
                      <th>Pass Bar</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <code>pnpm stage:check</code>
                      </td>
                      <td>The spec, texture color spaces and material values are sound. Nobody starts inside a solid. Every walk is clear</td>
                      <td>Fails on an error. Warns on a hidden cast member or a floating object</td>
                    </tr>
                    <tr>
                      <td>
                        <code>pnpm stage:plans:check</code>
                      </td>
                      <td>The floor plans match the 3D build</td>
                      <td>Fails on a stale plan</td>
                    </tr>
                    <tr>
                      <td>
                        <code>pnpm stage:verify</code>
                      </td>
                      <td>We check each shot’s cost and light in the browser. A named preview can run through the game renderer before it goes into play.</td>
                      <td>At least 12 FPS with the cast on Balanced and High, at most 300 draw calls and 2.5M triangles, the cast lit to 45 of 255</td>
                    </tr>
                    <tr>
                      <td><code>pnpm stage:verify --look=play --interior</code></td>
                      <td>We check the light that reaches the room and what the figures reflect.</td>
                      <td>One to three shadow lights, bounced light and room reflections, at most ten active lights in all</td>
                    </tr>
                    <tr>
                      <td>
                        <code>pnpm stage:director</code>
                      </td>
                      <td>Every moment of the story gets its camera take</td>
                      <td>Fails on a missing take</td>
                    </tr>
                    <tr>
                      <td>
                        <code>pnpm packages:check</code>
                      </td>
                      <td>Every set, figure and file an adventure names exists</td>
                      <td>Fails on a missing file</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Step>

            <Step
              n={8}
              title="Ship"
              stamps={[
                ["Plans", "pnpm stage:plans"],
                ["Upload", "pnpm stage:sync"],
              ]}
            >
              <p>
                Set and staging files ship with the site’s code. Textures, backdrops and tree models go to the public bucket with one command, since deploys leave them out. A place is then
                assembled in the player’s browser from its spec.
              </p>
            </Step>
          </ol>

          <figure className="up-fig pl-shot is-wide">
            <a href={`${LIBRARY}/places/marquis-road-fortune`}>
              <img src={`${PICS}/set-final.webp`} width={1440} height={810} alt="Borina the fortune teller at her table under a great oak, with a plank crate, a lantern on a pole and tall grass" loading="lazy" />
            </a>
            <figcaption>
              <span className="up-fig-num">Fig. 12</span>
              The same frame as the game draws it today, with Borina at her table.
              <a className="up-btn is-primary" href={`${LIBRARY}/places/marquis-road-fortune`}>
                See This Set in 3D in the Asset Library
              </a>
            </figcaption>
          </figure>

          <LedgerPlaque title="Tried and Dropped" note="Environments" className="pl-dropped">
            <ul>
              <li>
                <b>Painted sets, projected from fixed camera points.</b> A painting breaks as soon as the camera leaves its point. Seven sets still carry paintings until each gets a built
                look.
              </li>
              <li>
                <b>Gaussian splats, and standees animated by a video model.</b> Each was a spike that never reached play.
              </li>
              <li>
                <b>Lollipop trees built from code.</b> Modeled trees with photographed bark took their place.
              </li>
              <li>
                <b>Flat cards of mist.</b> The haze is volumetric now.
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
                <a href="/updates/turn-your-character-art-into-animated-3d-figures-with-hi3d-and-blender">Turn Your Character Art into Animated 3D Figures</a> walks through the figure pipeline
                with its prompts and everything that went wrong.
              </li>
              <li>
                <a href={`${REPO}/blob/main/asset-library/README.md`}>The asset library’s README</a> holds the full working notes. All of the code is in the{" "}
                <a href={REPO}>repo on GitHub</a>.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </LedgerShell>
  )
}
