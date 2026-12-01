import type { Metadata } from "next"
import { share } from "@/lib/share"
import Link from "next/link"
import { contactUs, LegalPage, type LegalSection } from "@/components/legal/legal-page"

export const metadata: Metadata = {
  ...share({ title: "Privacy Policy", description: "What D20 Adventures collects and what we do with it, in plain words." }),
}

const sections: LegalSection[] = [
  {
    title: "What We Collect",
    body: (
      <ul>
        <li>
          <strong>Account:</strong> your name, email and profile picture, from when you sign in.
        </li>
        <li>
          <strong>Games:</strong> your heroes, what you type, the story and any images you upload.
        </li>
        <li>
          <strong>Messages:</strong> what you send through the contact form or feedback.
        </li>
        <li>
          <strong>Sponsorships:</strong> the display name, optional link or message, and payment confirmation if you sponsor the web demo. Card details go straight to our payment processor and aren’t stored by us.
        </li>
        <li>
          <strong>Basic tech data:</strong> such as your IP address and browser, kept by the services that host the site.
        </li>
      </ul>
    ),
  },
  {
    title: "How We Use It",
    body: (
      <>
        <ul>
          <li>To run the game and your account.</li>
          <li>To fix bugs and improve the adventures and the Game Master.</li>
          <li>To test and evaluate the Game Master, including using saved game logs to debug issues and improve prompts and rules.</li>
          <li>To send emails you asked for. Every email has an unsubscribe link.</li>
          <li>To keep the service safe and enforce the <Link href="/terms">Terms of Use</Link>.</li>
        </ul>
        <p>We don’t sell your data or show ads.</p>
      </>
    ),
  },
  {
    title: "AI Services",
    body: (
      <ul>
        <li>On the website, what you type and the game state go to AI companies, such as OpenAI and Google, to write the story and make images and voices.</li>
        <li>In the desktop app, solo games are saved on your computer and run through the AI tool you sign in to there.</li>
        <li>
          In a hosted multiplayer game, your hero, chat and actions are sent to the host’s computer and processed through the host’s chosen AI CLI (such as Claude Code, Codex, Grok or Antigravity), and optionally fal.ai if the host generates 3D figures. The host’s app may also upload narrated audio clips to our file storage so everyone at the table can hear them.
        </li>
        <li>Either way, each AI provider’s own terms decide how it keeps or uses data. We don’t control that, and we don’t control third-party self-hosted instances of the open-source code.</li>
      </ul>
    ),
  },
  {
    title: "Who Else Sees It",
    body: (
      <ul>
        <li>Players in your game see your hero and what you type.</li>
        <li>If you sponsor the web demo (and don’t choose to stay anonymous), your chosen display name and any optional link or message appear publicly on the Sponsors page and on the demo landing page while your sponsorship is active.</li>
        <li>Services that help run the site: Clerk for sign-in, Convex for data, Vercel for hosting, Amazon Web Services for files, Stripe for payments, Resend and SendGrid for email, and Google reCAPTCHA for spam checks.</li>
        <li>Anyone the law requires us to share it with, or when needed to protect people.</li>
        <li>A new owner, if D20 Adventures is ever sold. This policy would still apply.</li>
      </ul>
    ),
  },
  {
    title: "Cookies",
    body: <p>We use cookies to keep you signed in. We don’t use ad or tracking cookies.</p>,
  },
  {
    title: "Keeping and Deleting",
    body: (
      <p>
        We keep your data while your account is open. To see, fix, download or delete it, {contactUs}. Backups may take a while to clear, and
        hosted game data saved on another player’s computer is controlled by that host. Where you live may give you more rights, and we’ll honor them.
      </p>
    ),
  },
  {
    title: "Kids",
    body: <p>D20 Adventures is not for children under 13. If we learn we have data from a child under 13, we delete it.</p>,
  },
  {
    title: "Security",
    body: <p>We take reasonable steps to protect your data, but nothing online is perfectly safe.</p>,
  },
  {
    title: "Changes",
    body: <p>We may update this policy. We’ll tell you before big changes take effect.</p>,
  },
  {
    title: "Questions",
    body: <p>For privacy questions or requests, {contactUs}.</p>,
  },
]

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="December 1, 2026"
      intro={<p>This covers the D20 Adventures website and desktop app: what we collect, why, and who sees it. It does not cover self-hosted instances run by other people.</p>}
      sections={sections}
    />
  )
}
