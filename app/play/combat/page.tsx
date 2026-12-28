import { auth } from "@clerk/nextjs/server"
import { deriveSheet } from "@d20/gm-core/sheet/derive"
import type { Metadata } from "next"
import Link from "next/link"
import { Button } from "@d20/ui/button"
import { Heading } from "@d20/ui/typography/heading"
import { textShadow } from "@d20/ui/typography/styles"
import {
  COMBAT_DEMO_HERO_IMAGE,
  COMBAT_DEMO_LEVEL,
  COMBAT_DEMO_TITLE,
  combatDemoParty,
} from "@/lib/combat-demo"
import { StartCombatDemoButton } from "./start-button"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: `Combat Demo — ${COMBAT_DEMO_TITLE} | D20 Adventures`,
  description:
    "Command all four level-3 heroes in a standalone 5E battle in the Forgotten Temple. Play free in your browser with full 3D tactics, weapons and spells.",
}

const label = "font-display text-xs font-bold tracking-label text-accent-200/80 uppercase sm:text-sm"
const prose = "font-serif text-base leading-relaxed text-white/80 sm:text-lg"

export default async function CombatDemoPage() {
  const [{ userId }, party] = await Promise.all([auth(), Promise.resolve(combatDemoParty())])

  return (
    <main className="min-h-screen bg-[#07070c] text-white">
      <section className="relative overflow-hidden border-b border-accent-200/15">
        <div className="absolute inset-0">
          <img
            src={COMBAT_DEMO_HERO_IMAGE}
            alt="The Forgotten Temple 3D stage with moonlit stained glass, white oak pillars, stone altar and four heroes facing the nave"
            width={1440}
            height={900}
            className="size-full object-cover object-center opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#07070c] via-[#07070c]/75 to-[#07070c]/40" />
        </div>

        <div className="relative mx-auto max-w-5xl px-6 pt-28 pb-16 sm:pt-36 sm:pb-24">
          <p className={label}>Browser Combat Demo · Level {COMBAT_DEMO_LEVEL} Party</p>
          <Heading variant="h1" className="mt-3 max-w-3xl text-3xl text-accent-200 sm:text-5xl" style={textShadow}>
            {COMBAT_DEMO_TITLE}
          </Heading>
          <p className={`${prose} mt-5 max-w-2xl`}>
            Jump straight into rolled initiative with no story setup. You command all four level {COMBAT_DEMO_LEVEL} heroes in a standalone 5E battle against the Covenant and the temple’s dead, with full 3D tactics, cover, weapons and spells in your browser.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <StartCombatDemoButton signedIn={Boolean(userId)} />
            <Button variant="ring" size="sm" render={<Link href="/settings/realm-of-myr/the-midnight-summons" />}>
              Try Solo Story Demo
            </Button>
          </div>
          {!userId && (
            <p className="mt-3 font-sans text-xs text-white/55">
              Free to play in your browser. Quick sign-in keeps your battle saved if you reload.
            </p>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 py-14 sm:py-20">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <p className={label}>Your Party</p>
            <Heading variant="h2" className="mt-2 text-2xl text-white sm:text-3xl">
              Command All Four Heroes
            </Heading>
          </div>
          <p className="font-mono text-xs tracking-label text-accent-200/75 uppercase">
            4 Heroes · Level {COMBAT_DEMO_LEVEL} · Full Control
          </p>
        </div>

        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {party.map((hero) => {
            const derived = hero.sheet ? deriveSheet(hero.sheet) : null
            const role = [hero.race, hero.archetype].filter(Boolean).join(" ")
            const level = hero.sheet?.level ?? COMBAT_DEMO_LEVEL
            const hp = derived?.hitPointMaximum ?? hero.hitPoints
            const ac = derived?.armorClass
            const speed = derived?.speed ?? 30
            const blurb = hero.background ?? hero.personality ?? hero.appearance
            return (
              <li
                key={hero.id}
                className="flex flex-col overflow-hidden rounded-lg border border-accent-200/20 bg-white/[0.03]"
              >
                {hero.image && (
                  <div className="aspect-[4/3] w-full overflow-hidden bg-black/50">
                    <img
                      src={hero.image}
                      alt={hero.name}
                      className="size-full object-cover object-top"
                    />
                  </div>
                )}
                <div className="flex flex-1 flex-col p-4">
                  <p className="font-display text-lg font-semibold text-accent-200">{hero.name}</p>
                  <p className="mt-0.5 font-mono text-2xs tracking-label text-white/60 uppercase">
                    {role || "Adventurer"} · Lvl {level}
                  </p>
                  <div className="mt-3 flex gap-4 font-mono text-xs text-white/80">
                    {hp != null && <span>HP {hp}</span>}
                    {ac != null && <span>AC {ac}</span>}
                    <span>SPD {speed} ft</span>
                  </div>
                  {blurb && (
                    <p className="mt-3 line-clamp-3 font-serif text-sm leading-relaxed text-white/70">
                      {blurb}
                    </p>
                  )}
                </div>
              </li>
            )
          })}
        </ul>

        <div className="mt-12 grid gap-6 rounded-lg border border-accent-200/15 bg-white/[0.02] p-6 sm:grid-cols-3">
          <div>
            <p className={label}>The Foes</p>
            <p className="mt-2 font-serif text-sm leading-relaxed text-white/75">
              A Covenant assassin working the flanks, two spellcasting cultists by the altar, and two ancient undead marching down the nave.
            </p>
          </div>
          <div>
            <p className={label}>The Arena</p>
            <p className="mt-2 font-serif text-sm leading-relaxed text-white/75">
              White marble oak trunks give solid cover and hiding spots. The stone altar stands waist high at the far end of the hall.
            </p>
          </div>
          <div>
            <p className={label}>No Spoilers</p>
            <p className="mt-2 font-serif text-sm leading-relaxed text-white/75">
              This battle stands completely on its own. Inspect the 3D arena beforehand in the{" "}
              <Link
                href="/settings/realm-of-myr/assets/places/forgotten-temple?view=stage"
                className="text-accent-200 underline decoration-accent-200/40 underline-offset-4 hover:text-white"
              >
                Asset Library
              </Link>
              .
            </p>
          </div>
        </div>
      </section>
    </main>
  )
}
