import React from 'react';
import Link from 'next/link';
import LegalShell from '../components/legal/LegalShell';
import ConcernForm from '../components/legal/ConcernForm';

export const metadata = {
  title: 'Privacy Policy — GaneshSpace Music',
  description:
    'Privacy Policy for GaneshSpace Music explaining data collection across Facebook, Google, and Email login, Firebase storage, usage, deletion rights, and contact.',
};

export default function PrivacyPolicyPage() {
  return (
    <LegalShell
      activePath="/privacy-policy"
      title="Privacy Policy"
      subtitle="This Privacy Policy explains how GaneshSpace Music collects, uses, stores, protects, and deletes personal information when you use our website, player, and authentication services."
      lastUpdated="December 9, 2026"
    >
      <section className="space-y-3">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          1. Information We Collect (Facebook, Google, Phone &amp; Email)
        </h2>
        <p>
          We collect only the information needed to create your listener account, personalize music
          recommendations, and sync your library across sessions:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-neutral-300">
          <li>
            <strong className="text-white">Email &amp; Password Registration:</strong> Your email
            address, encrypted authentication credentials handled by Firebase Authentication (we
            never store plaintext passwords in Firestore), display name, date of birth, gender,
            marketing communication opt-out choice, and optional 2FA preference.
          </li>
          <li>
            <strong className="text-white">Facebook Login &amp; Google Sign-In:</strong> When you
            authenticate or link your account using Facebook or Google, we receive only basic
            authorized profile attributes such as your name, email address, profile photo URL, and
            provider user identifier (<code className="font-mono text-white">providerId</code> /
            OAuth UID). We do <strong className="text-white">not</strong> access your Facebook
            friends list, private messages, timeline posts, or non-authorized personal media.
          </li>
          <li>
            <strong className="text-white">Phone Number Sign-In:</strong> If you use phone
            authentication, your phone number is processed via Firebase Authentication solely for
            SMS OTP sign-in verification.
          </li>
          <li>
            <strong className="text-white">Onboarding &amp; Music Taste Data:</strong> Preferred
            music languages, selected favorite artists, and followed artists used to generate your
            personalized home feed and radio queues.
          </li>
          <li>
            <strong className="text-white">Library &amp; Listening Activity:</strong> Favorite tracks,
            custom playlists, recently played tracks, audio playback preferences, and browser cookie
            consent selection.
          </li>
          <li>
            <strong className="text-white">Support &amp; Privacy Submissions:</strong> Name, email,
            topic, and message details you voluntarily submit through our privacy concern, data
            deletion, or contact forms.
          </li>
        </ul>
      </section>

      <section className="space-y-3 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          2. How Facebook Login &amp; Other Authentication Methods Are Used
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-neutral-300">
          <li>
            <strong className="text-white">Account Creation &amp; Sign-In:</strong> OAuth providers
            (Facebook, Google) and email/phone credentials are used solely to verify your identity
            and open your personal GaneshSpace Music account.
          </li>
          <li>
            <strong className="text-white">Multi-Method Account Linking:</strong> Inside{' '}
            <Link href="/setting" className="text-[#1ed760] underline">
              Account Settings
            </Link>
            , you may link multiple providers (for example, adding an email/password to a social
            account or linking Google to an email account) so you can log in with either method.
          </li>
          <li>
            <strong className="text-white">No Unsolicited Social Posting:</strong> GaneshSpace Music
            never posts on your Facebook profile or sends messages on your behalf.
          </li>
        </ul>
      </section>

      <section className="space-y-3 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          3. Where Information Is Stored and How It Is Protected
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-neutral-300">
          <li>
            <strong className="text-white">Google Firebase Authentication &amp; Cloud Firestore:</strong>{' '}
            Account records, profiles (<code className="font-mono text-white">users/&#123;uid&#125;</code>),
            library items, and submitted concerns (<code className="font-mono text-white">privacyConcerns</code>)
            are hosted on Google Cloud infrastructure with TLS/HTTPS encryption in transit and
            Google-managed encryption at rest.
          </li>
          <li>
            <strong className="text-white">Browser Local &amp; Session Storage:</strong> Certain user
            caches (such as cached home sections, queue state, profile cache, cookie consent
            selection, and short-lived 2FA session verification status) are stored locally in your
            browser to keep playback fast and continuous.
          </li>
          <li>
            <strong className="text-white">Two-Factor Authentication (2FA) Security:</strong> When
            2FA is enabled, 8-digit verification codes dispatched via Gmail SMTP are stored only as
            SHA-256 hashes with a 10-minute expiration window and attempt throttling.
          </li>
        </ul>
      </section>

      <section className="space-y-3 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          4. How Your Information Is Used
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-neutral-300">
          <li>To authenticate your sessions and isolate your favorites, playlists, and listening history per user.</li>
          <li>To generate personalized recommendations, language-tailored home sections, and automatic continuous playback queues.</li>
          <li>To send essential security emails, including email verification links, password reset links, and 8-digit 2FA login codes (when enabled).</li>
          <li>To prevent unauthorized account access and respond to your support, feedback, or data deletion requests.</li>
          <li>
            <strong className="text-white">No Sale of Personal Data:</strong> We do not sell, rent,
            or trade your personal information to third-party advertisers or data brokers.
          </li>
        </ul>
      </section>

      <section className="space-y-3 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          5. Account Deletion, Data Deletion &amp; Your Privacy Rights
        </h2>
        <p>You retain full control over your account information at all times:</p>
        <ul className="list-disc pl-5 space-y-2 text-neutral-300">
          <li>
            <strong className="text-white">Edit Profile Details:</strong> Update your display name,
            gender, and avatar letter in{' '}
            <Link href="/profile?edit_profile=true" className="text-[#1ed760] underline">
              Edit Profile
            </Link>
            .
          </li>
          <li>
            <strong className="text-white">Manage Security &amp; Linked Accounts:</strong> Link or
            unlink sign-in providers, toggle 2FA, verify or change your email, or change/reset your
            password in{' '}
            <Link href="/setting" className="text-[#1ed760] underline">
              Account Settings
            </Link>
            .
          </li>
          <li>
            <strong className="text-white">Delete Account &amp; Data:</strong> Permanently delete
            your account from Account Settings or review our complete{' '}
            <Link href="/data-deletion" className="text-[#1ed760] underline">
              User Data Deletion instructions
            </Link>
            .
          </li>
        </ul>
      </section>

      <section id="privacy-contact" className="space-y-4 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          6. Contact Information &amp; Privacy Concern Form
        </h2>
        <p>
          If you have any questions about this Privacy Policy, wish to exercise your privacy rights,
          or have a concern about how your data is handled, reach out via our{' '}
          <Link href="/contact-us" className="text-[#1ed760] underline">
            Contact Us page
          </Link>{' '}
          or submit your concern directly below. Every submission is logged with your name and email
          in our administrative review database so we can respond promptly.
        </p>

        <ConcernForm
          sourcePage="privacy-policy"
          defaultCategory="Privacy Concern"
          heading="Privacy Concern &amp; Feedback Form"
          description="Submit privacy inquiries, feedback, or data protection concerns below. Submissions are stored with your name and email in Firestore for admin review."
        />
      </section>

      <section className="space-y-3 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          7. Cookies, Children&apos;s Privacy, Third-Party APIs &amp; Policy Updates
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-neutral-300">
          <li>
            <strong className="text-white">Cookies &amp; Local Storage:</strong> GaneshSpace Music
            asks for cookie consent after loading the home experience and uses essential browser
            storage solely for authentication persistence, player preferences, and caching.
          </li>
          <li>
            <strong className="text-white">Children&apos;s Privacy:</strong> GaneshSpace Music is
            not intended for children under 13 years of age (or the applicable digital consent age in
            your country). If you believe a child submitted personal data without parental consent,
            contact us immediately for removal.
          </li>
          <li>
            <strong className="text-white">Third-Party Music Metadata &amp; Links:</strong> Track
            artwork, lyrics, and audio stream references retrieved from external music services are
            subject to those services&apos; technical delivery infrastructure, though we never forward
            your login credentials to them.
          </li>
          <li>
            <strong className="text-white">Changes to This Policy:</strong> We may update this
            Privacy Policy as features evolve. Material changes will be reflected by updating the
            &ldquo;Last updated&rdquo; date above. Please also review our{' '}
            <Link href="/terms" className="text-[#1ed760] underline">
              Terms of Service
            </Link>
            .
          </li>
        </ul>
      </section>
    </LegalShell>
  );
}
