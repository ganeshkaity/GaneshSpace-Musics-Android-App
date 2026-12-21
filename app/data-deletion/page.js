import React from 'react';
import Link from 'next/link';
import LegalShell from '../components/legal/LegalShell';
import ConcernForm from '../components/legal/ConcernForm';

export const metadata = {
  title: 'User Data Deletion — GaneshSpace Music',
  description:
    'Instructions for deleting your GaneshSpace Music account, revoking Facebook or Google login permissions, and understanding Firebase data retention.',
};

export default function DataDeletionPage() {
  return (
    <LegalShell
      activePath="/data-deletion"
      title="User Data Deletion"
      subtitle="Clear instructions on how to permanently delete your GaneshSpace Music account and personal data, including data associated with Facebook Login, Google Sign-In, Firebase Authentication, and Cloud Firestore."
      lastUpdated="December 9, 2026"
    >
      <section className="space-y-3">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          1. Self-Service Account &amp; Data Deletion (In-App)
        </h2>
        <p>
          If you still have access to your GaneshSpace Music account, you can permanently delete
          your account directly at any time:
        </p>
        <ol className="list-decimal pl-5 space-y-2 text-neutral-300">
          <li>
            Sign in to your account on the{' '}
            <Link href="/login" className="text-[#1ed760] underline">
              Login page
            </Link>
            .
          </li>
          <li>
            Navigate to{' '}
            <Link href="/setting" className="text-[#1ed760] underline">
              Account Settings (/setting)
            </Link>{' '}
            (accessible from your Profile page or the mobile navigation drawer).
          </li>
          <li>
            Scroll to the <strong className="text-white">Delete Account</strong> section and select{' '}
            <strong className="text-white">Delete Account</strong>.
          </li>
          <li>
            Complete security re-authentication (enter your current password or re-verify with your
            linked sign-in provider), type <code className="text-white font-mono">DELETE</code>, and
            submit to confirm.
          </li>
        </ol>
      </section>

      <section className="space-y-3 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          2. How to Remove Facebook Login Access &amp; Request Data Deletion
        </h2>
        <p>
          If you connected your account using <strong className="text-white">Facebook Login</strong>{' '}
          (or Google Sign-In) and want to disconnect or delete your associated information:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-neutral-300">
          <li>
            <strong className="text-white">Inside GaneshSpace Music:</strong> Go to{' '}
            <Link href="/setting" className="text-[#1ed760] underline">
              Account Settings
            </Link>{' '}
            to unlink individual login providers (when another login method is connected) or delete
            your entire account.
          </li>
          <li>
            <strong className="text-white">From Facebook Settings:</strong> Open your Facebook
            account &rarr; <strong className="text-white">Settings &amp; Privacy</strong> &rarr;{' '}
            <strong className="text-white">Settings</strong> &rarr;{' '}
            <strong className="text-white">Apps and Websites</strong> &rarr; locate{' '}
            <strong className="text-white">GaneshSpace Music</strong> &rarr; click{' '}
            <strong className="text-white">Remove</strong>.
          </li>
          <li>
            Removing the app on Facebook immediately revokes GaneshSpace Music&apos;s OAuth access
            from your Facebook account. To purge stored profile records after removing the app on
            Facebook, submit the Data Deletion Request form at the bottom of this page with the
            email address or name associated with your account.
          </li>
        </ul>
      </section>

      <section className="space-y-3 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          3. What Data Is Deleted Immediately vs. Retained Temporarily
        </h2>
        <p>
          When you trigger account deletion or submit a verified data deletion request, we handle
          each category of data transparently:
        </p>

        <h3 className="text-base font-semibold text-white pt-2">
          A. Permanently Deleted Upon Account Deletion
        </h3>
        <ul className="list-disc pl-5 space-y-1.5 text-neutral-300">
          <li>
            <strong className="text-white">Authentication Identity:</strong> Your Firebase
            Authentication user record (<code className="font-mono text-white">uid</code>), email
            credential, phone number link, and connected OAuth provider IDs (Facebook / Google) are
            immediately revoked and removed via Firebase Auth.
          </li>
          <li>
            <strong className="text-white">User Profile Document:</strong> Your primary user document
            in Cloud Firestore (<code className="font-mono text-white">users/&#123;uid&#125;</code>),
            including your display name, email, date of birth, gender, avatar preference, preferred
            languages, selected artists, and 2FA setting, is deleted immediately on self-service
            deletion.
          </li>
          <li>
            <strong className="text-white">Browser Session &amp; Cached Profile Keys:</strong> Local
            session tokens and cached profile keys stored for your user session are cleared on the
            device where deletion runs.
          </li>
          <li>
            <strong className="text-white">Saved Music Library &amp; Subcollections:</strong> User
            favorites, custom playlists, recently played history, followed artists, and audio settings
            associated with your <code className="font-mono text-white">uid</code> are queued for
            complete deletion within <strong className="text-white">30 days</strong> of account
            termination or manual deletion request.
          </li>
        </ul>

        <h3 className="text-base font-semibold text-white pt-3">
          B. Temporary, Local-Only, or Non-Personal Data Retained
        </h3>
        <ul className="list-disc pl-5 space-y-1.5 text-neutral-300">
          <li>
            <strong className="text-white">2FA Email OTP Hashes:</strong> When 2FA is used, temporary
            one-time verification records store a SHA-256 cryptographic hash (never the plaintext OTP
            for long-term use) and expire automatically after <strong className="text-white">10 minutes</strong>.
          </li>
          <li>
            <strong className="text-white">Anonymous Aggregate Play Counts:</strong> Global trending
            play counts (if recorded for popular tracks) are anonymized numeric totals without any
            user ID, email, or personal metadata and cannot identify you.
          </li>
          <li>
            <strong className="text-white">Local Browser Storage &amp; Consent Flags:</strong> Your
            device&apos;s own browser <code className="font-mono text-white">localStorage</code>{' '}
            cookie consent flag or offline player preferences on other browsers remain local to
            your device until you clear site data in your browser settings.
          </li>
          <li>
            <strong className="text-white">Legal &amp; Support Logs:</strong> Records of submitted
            deletion requests or privacy support tickets may be retained solely to document
            compliance or resolve active disputes, unless complete ticket erasure is legally
            permissible and requested.
          </li>
        </ul>
      </section>

      <section className="space-y-3 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          4. How Firebase and Associated Services Store &amp; Delete Your Data
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-neutral-300">
          <li>
            <strong className="text-white">Google Firebase Authentication:</strong> Handles login
            verification, password hashing, session JWTs, email verification links, password resets,
            and OAuth tokens (Facebook/Google/Phone). Account deletion invokes Firebase Auth&apos;s{' '}
            <code className="font-mono text-white">deleteUser</code> API so existing session tokens
            become permanently invalid.
          </li>
          <li>
            <strong className="text-white">Google Cloud Firestore:</strong> Stores structured user
            profiles and per-user music library collections under Google Cloud encryption in transit
            (HTTPS/TLS) and at rest.
          </li>
          <li>
            <strong className="text-white">Gmail SMTP (2FA Mail Dispatch):</strong> Used solely to
            deliver 8-digit two-factor authentication verification emails when you opt into 2FA.
          </li>
          <li>
            <strong className="text-white">Public Music Catalog APIs (e.g., JioSaavn / iTunes):</strong>{' '}
            Used to fetch song, album, artist, and streaming metadata. GaneshSpace Music does not
            transmit your email address, password, or private account credentials to music catalog
            providers.
          </li>
        </ul>
      </section>

      <section className="space-y-4 pt-6 border-t border-white/10">
        <h2 className="text-lg sm:text-xl font-bold text-white">
          5. Request Manual Data Deletion
        </h2>
        <p>
          If you cannot log in, already removed GaneshSpace Music from Facebook Apps &amp;
          Websites, or want to confirm deletion of all associated subcollections and support
          records, submit a deletion request below. Verified manual deletion requests are processed
          within <strong className="text-white">7–14 business days</strong> and completed within a
          maximum of <strong className="text-white">30 days</strong>.
        </p>

        <ConcernForm
          sourcePage="data-deletion"
          defaultCategory="Data Deletion Request"
          heading="Data Deletion Request Form"
          description="Provide the name and email linked to your account (including your Facebook Login email if applicable) so our admin team can locate and erase your records."
        />
      </section>
    </LegalShell>
  );
}
