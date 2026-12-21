import React from 'react';
import Link from 'next/link';
import LegalShell from '../components/legal/LegalShell';
import ConcernForm from '../components/legal/ConcernForm';

export const metadata = {
  title: 'Contact Us — GaneshSpace Music',
  description:
    'Contact GaneshSpace Music support for account assistance, privacy concerns, Facebook/Google login questions, feedback, or data deletion requests.',
};

export default function ContactUsPage() {
  return (
    <LegalShell
      activePath="/contact-us"
      title="Contact Us"
      subtitle="Need help with your GaneshSpace Music account, privacy settings, 2FA verification, or data deletion? Reach our team using the form below."
      lastUpdated="December 9, 2026"
    >
      <section className="space-y-3">
        <h2 className="text-lg sm:text-xl font-bold text-white">Support &amp; Inquiry Channels</h2>
        <p>
          All messages sent through this page are logged with your name, email address, topic, and
          timestamp so our team can review and respond systematically.
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-neutral-300">
          <li>
            <strong className="text-white">Privacy Concerns:</strong> Questions about personal
            data, Facebook/Google login scopes, or Firebase storage — see our{' '}
            <Link href="/privacy-policy" className="text-[#1ed760] underline">
              Privacy Policy
            </Link>
            .
          </li>
          <li>
            <strong className="text-white">User Data Deletion:</strong> Manual data erasure or
            post-Facebook-removal cleanup — see{' '}
            <Link href="/data-deletion" className="text-[#1ed760] underline">
              User Data Deletion
            </Link>
            .
          </li>
          <li>
            <strong className="text-white">Account &amp; Security Help:</strong> Password recovery,
            2FA email OTP delivery, or provider linking — also manageable in{' '}
            <Link href="/setting" className="text-[#1ed760] underline">
              Account Settings
            </Link>
            .
          </li>
          <li>
            <strong className="text-white">Response Window:</strong> We aim to review and respond to
            inquiries within <strong className="text-white">2–5 business days</strong>.
          </li>
        </ul>
      </section>

      <section className="pt-6 border-t border-white/10">
        <ConcernForm
          sourcePage="contact-us"
          defaultCategory="General Feedback"
          heading="Send Us a Message"
          description="Fill in your name, email, topic, and message. Your submission is securely stored for review."
        />
      </section>
    </LegalShell>
  );
}
