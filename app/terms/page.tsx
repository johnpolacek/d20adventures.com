import type { Metadata } from "next"
import { share } from "@/lib/share"
import Link from "next/link"
import { contactUs, LegalPage, type LegalSection } from "@/components/legal/legal-page"

export const metadata: Metadata = {
  ...share({ title: "Terms of Use", description: "The rules for using D20 Adventures, in plain words." }),
}

const sections: LegalSection[] = [
  {
    title: "Who Can Play",
    body: (
      <ul>
        <li>You must be 13 or older, or the minimum age where you live if higher.</li>
        <li>If you are under 18, a parent or guardian must agree to these terms.</li>
        <li>Keep your login safe. You are responsible for what happens on your account.</li>
      </ul>
    ),
  },
  {
    title: "It’s in Alpha",
    body: (
      <p>
        D20 Adventures is early and changing fast. Features, adventures and saved games may break, change or be reset. It’s free to play for now.
      </p>
    ),
  },
  {
    title: "The AI Game Master",
    body: (
      <ul>
        <li>The story, images and voices are made by AI. AI gets things wrong and can say strange things.</li>
        <li>It’s a game. Don’t treat anything it says as real advice.</li>
        <li>
          What you type is sent to AI services to run the game.
        </li>
      </ul>
    ),
  },
  {
    title: "Your Content",
    body: (
      <p>
        What you write and upload stays yours. You let us store it, show it to the players in your game, and use it to run and improve the service, as the <Link href="/privacy">Privacy Policy</Link> explains. Only share what
        you have the right to share.
      </p>
    ),
  },
  {
    title: "Play Fair",
    body: (
      <>
        <p>Don’t use D20 Adventures, or push the AI, to:</p>
        <ul>
          <li>break the law or share content you don’t have rights to</li>
          <li>harass, threaten or target other people</li>
          <li>post sexual content involving minors, or anyone’s private information</li>
          <li>hack, cheat, scrape or overload the service</li>
        </ul>
        <p>We may remove content or suspend accounts that break these rules. If you think we got it wrong, {contactUs}.</p>
      </>
    ),
  },
  {
    title: "Our Content",
    body: (
      <p>
        The platform code is open source under GNU AGPL-3.0. Our original Realm of Myr adventures, lore, art, 3D figures and audio stay ours (All Rights Reserved, free for personal, non-commercial play). Some game rules come from the SRD 5.2.1 under CC-BY-4.0. See <Link href="/licenses">Licenses</Link>.
      </p>
    ),
  },
  {
    title: "Tokens",
    body: (
      <p>
        Some actions, such as the web demo, use tokens. Tokens have no cash value and can’t be sold or transferred. If we start charging for anything, we’ll show the price and
        refund terms before you pay.
      </p>
    ),
  },
  {
    title: "Demo Sponsorships",
    body: (
      <ul>
        <li>Sponsorships are voluntary payments to help cover the AI costs of free web demo gameplay (plus a markup that supports running and building D20 Adventures). They are not tax-deductible charitable donations.</li>
        <li>Playthrough counts shown on the sponsorship form are good-faith estimates based on typical demo sessions, not exact guarantees, since games vary and AI model prices can change.</li>
        <li>Unless you sponsor anonymously, your chosen display name and any optional link or message appear on the Sponsors page and on the demo landing page while your sponsorship is covering demo play.</li>
        <li>We may decline, edit or remove sponsor names, links or messages that break our Play Fair rules or don’t fit the site. If we decline a listing, we’ll refund the payment. Otherwise, completed sponsorships are non-refundable except where the law requires it.</li>
      </ul>
    ),
  },
  {
    title: "Ending Things",
    body: <p>You can stop playing at any time. To delete your account, {contactUs}. We may suspend or close accounts, or shut down the service.</p>,
  },
  {
    title: "No Guarantees",
    body: (
      <p>
        We provide D20 Adventures as is. We don’t promise it will always work, stay online or keep your data. As far as the law allows, we aren’t liable
        for indirect losses, and our total liability is no more than what you paid us in the past 12 months, or $100, whichever is greater.
      </p>
    ),
  },
  {
    title: "Disputes",
    body: <p>If something goes wrong, {contactUs} first so we can try to fix it. These terms follow Illinois law, and any dispute goes to the courts in Illinois.</p>,
  },
  {
    title: "Changes",
    body: <p>We may update these terms. We’ll tell you before big changes take effect. Playing after that means you accept them.</p>,
  },
  {
    title: "Questions",
    body: <p>For questions, reports or takedown requests, {contactUs}.</p>,
  },
]

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Use"
      updated="December 1, 2026"
      intro={<p>These terms cover the D20 Adventures website and desktop app. By using either, you agree to them. They do not cover self-hosted instances run by other people.</p>}
      sections={sections}
    />
  )
}
