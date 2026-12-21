import React from 'react';
import Link from 'next/link';
import LegalShell from '../components/legal/LegalShell';

export const metadata = {
  title: 'Terms & Conditions of Use — GaneshSpace Music',
  description:
    'Terms of Service and Conditions of Use for GaneshSpace Music audio streaming, user accounts, playlists, and privacy.',
};

export default function TermsPage() {
  return (
    <LegalShell
      activePath="/terms"
      title="Terms & Conditions of Use"
      subtitle="Please read these Terms & Conditions carefully before creating an account or using GaneshSpace Music."
      lastUpdated="December 9, 2026"
    >
      <section className="space-y-3">
        <h2 className="text-lg sm:text-xl font-bold text-white">1. Acceptance of Terms</h2>
        <p>
          By accessing or using GaneshSpace Music, creating a user account, or streaming audio
          through our web application, you agree to be bound by these Terms &amp; Conditions of Use
          and our{' '}
          <Link href="/privacy-policy" className="text-[#1ed760] underline">
            Privacy Policy
          </Link>
          . If you do not agree with these terms, please discontinue use of the service.
        </p>
      </section>

      <section className="space-y-3 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          2. Accounts, Eligibility &amp; Security
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-neutral-300">
          <li>
            You must be at least 13 years old (or meet the minimum digital consent age in your
            jurisdiction) to create an account.
          </li>
          <li>
            You are responsible for maintaining the confidentiality of your password, linked
            Google/Facebook/Phone login credentials, and any two-factor authentication (2FA) codes
            sent to your email.
          </li>
          <li>
            You agree to provide accurate registration information and may update or delete your
            account at any time via{' '}
            <Link href="/profile" className="text-[#1ed760] underline">
              Profile
            </Link>{' '}
            and{' '}
            <Link href="/setting" className="text-[#1ed760] underline">
              Account Settings
            </Link>
            .
          </li>
        </ul>
      </section>

      <section className="space-y-3 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">3. Permitted &amp; Personal Use</h2>
        <p>
          GaneshSpace Music is provided strictly for personal, non-commercial listening and playlist
          organization. You agree not to:
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-neutral-300">
          <li>Abuse, scrape, reverse-engineer, or overload our APIs, authentication, or OTP endpoints.</li>
          <li>Redistribute, resell, or publicly rebroadcast audio streams or copyrighted metadata.</li>
          <li>Attempt unauthorized access to another user&apos;s account, favorites, playlists, or data.</li>
        </ul>
      </section>

      <section className="space-y-3 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          4. Music Content, Metadata &amp; Intellectual Property
        </h2>
        <p>
          Song titles, album artwork, artist profiles, lyrics, and audio stream links displayed in
          GaneshSpace Music remain the intellectual property of their respective copyright owners,
          labels, and third-party music catalog providers. GaneshSpace Music claims ownership only
          over its original application interface, branding, and software code.
        </p>
      </section>

      <section className="space-y-3 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          5. User Playlists, Favorites &amp; Preferences
        </h2>
        <p>
          Custom playlist names, descriptions, favorite track lists, language preferences, and
          artist selections remain private to your account unless explicit sharing features are used.
          You can modify or erase your data at any time as outlined on our{' '}
          <Link href="/data-deletion" className="text-[#1ed760] underline">
            User Data Deletion
          </Link>{' '}
          page.
        </p>
      </section>

      <section className="space-y-3 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          6. Service Availability, Modifications &amp; Termination
        </h2>
        <p>
          We may update, modify, suspend, or discontinue features of GaneshSpace Music at any time
          without prior liability. We reserve the right to suspend or terminate accounts that
          violate these Terms, abuse authentication/SMTP resources, or compromise service security.
        </p>
      </section>

      <section className="space-y-3 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          7. Disclaimer &amp; Limitation of Liability
        </h2>
        <p>
          GaneshSpace Music is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo;
          basis without warranties of uninterrupted playback, third-party stream availability, or
          error-free operation. To the fullest extent permitted by law, GaneshSpace Music is not
          liable for indirect, incidental, or consequential damages resulting from use of the
          service.
        </p>
      </section>

      <section className="space-y-3 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">8. Contact &amp; Legal Notices</h2>
        <p>
          Questions regarding these Terms, copyright notices, or privacy concerns can be submitted
          through our{' '}
          <Link href="/contact-us" className="text-[#1ed760] underline">
            Contact Us
          </Link>{' '}
          page.
        </p>
      </section>
    </LegalShell>
  );
}
