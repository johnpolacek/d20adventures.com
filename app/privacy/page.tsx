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
          <strong>After the web demo:</strong> if you’re signed in, the steps you take on the page about playing the next adventure, such as copying the setup prompt or asking us to email you the link, and when. If you’re signed out, we only add to a daily count.
        </li>
        <li>
          <strong>Messages:</strong> what you send through the contact form or feedback, plus sanitized technical diagnostics if you choose to attach them.
        </li>
        <li>
          <strong>Optional desktop playtesting &amp; diagnostics (you choose in the app):</strong> in the desktop app, you can opt in to two separate permissions without creating an account:
          <ul>
            <li>
              <em>Gameplay statistics &amp; technical diagnostics:</em> random pseudonymous installation and session identifiers (not hardware fingerprints), app version, OS, architecture, GPU family, AI provider/model/effort, adventures and encounters reached, session durations, counts of rounds/actions/checks/combat, suggested vs. custom action counts, GM timing/errors, how long scenes take to load and how smoothly they run, playback and graphics settings, and sanitized technical errors (such as WebAssembly, WebGL, asset loading, or provider failures). We never collect API keys, credentials, authentication tokens, raw provider requests, environment variables, private file paths, or complete saved games.
            </li>
            <li>
              <em>Optional solo adventure transcripts:</em> only with separate explicit consent, structured story beats from solo desktop games (your typed actions, GM narration, NPC dialogue, dice rolls, outcomes, encounter transitions, and timing). <strong>Transcripts are not anonymous</strong> because your written actions may contain personal information. Multiplayer games and other players’ private content are excluded from transcript sharing.
            </li>
          </ul>
        </li>
        <li>
          <strong>Sponsorships:</strong> the display name, optional link or message, and payment confirmation if you sponsor the web demo. Card details go straight to our payment processor and aren’t stored by us.
        </li>
        <li>
          <strong>Anonymous desktop download &amp; version counts:</strong> when you run our installer script (<code>install.sh</code> or <code>install.ps1</code>) or when the desktop app checks for updates, we increment an anonymous daily counter by platform and app version. We do not store your IP address, account ID, installation ID, or any personal identifier with those counts.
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
          <li>To see where people get stuck between the web demo and the desktop app, and make that easier.</li>
          <li>To test and evaluate the Game Master, including using saved website game logs and opt-in solo desktop transcripts to review issues, diagnose failures, and improve prompts and rules. Opt-in desktop transcripts are restricted to authorized D20 Adventures maintainers and are not automatically sent to external AI providers for evaluation.</li>
          <li>To send emails you asked for. Every email you subscribe to has an unsubscribe link.</li>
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
        <li>If you press the microphone to speak instead of typing, your browser or operating system turns your voice into text, and may send the audio to its maker, such as Apple or Google, to do it. We only get the text, never the audio.</li>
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
      <>
        <p>
          We keep account and website game data while your account is open. The steps you take after the web demo are kept up to 180 days. For optional desktop playtesting data, fine-grained session event timelines are kept up to 30 days, shared solo transcripts up to 90 days, and aggregated session summaries and technical error records up to 180 days.
        </p>
        <p>
          You can turn off either desktop playtesting permission at any time in Settings (which immediately stops collection and clears unsent local queues for that permission) and use <strong>Delete my shared data</strong> in Settings to erase previously uploaded playtesting statistics, diagnostics, and transcripts for your installation without needing an account.
        </p>
        <p>
          To see, fix, download or delete any other data, {contactUs}. Backups may take a while to clear, and hosted game data saved on another player’s computer is controlled by that host. Where you live may give you more rights, and we’ll honor them.
        </p>
      </>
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
      updated="December 29, 2026"
      intro={<p>This covers the D20 Adventures website and desktop app: what we collect, why, and who sees it. It does not cover self-hosted instances run by other people.</p>}
      sections={sections}
    />
  )
}
