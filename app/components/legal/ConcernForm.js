"use client";

import React, { useEffect, useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase';

const CATEGORY_OPTIONS = [
  'Privacy Concern',
  'Data Deletion Request',
  'Account & Login Help',
  '2FA / Security Issue',
  'Copyright / Content Inquiry',
  'General Feedback',
];

export default function ConcernForm({
  sourcePage = 'privacy-policy',
  defaultCategory = 'Privacy Concern',
  heading = 'Submit a Privacy Concern or Feedback',
  description = 'Your name, email, and message are saved directly for our privacy & support review queue.',
}) {
  const { currentUser, userProfile } = useAuth() || {};

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState(defaultCategory);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submittedRef, setSubmittedRef] = useState('');

  useEffect(() => {
    if (!name && (userProfile?.displayName || currentUser?.displayName)) {
      setName(userProfile?.displayName || currentUser?.displayName || '');
    }
    if (!email && (userProfile?.email || currentUser?.email)) {
      setEmail(userProfile?.email || currentUser?.email || '');
    }
  }, [currentUser, userProfile, name, email]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmittedRef('');

    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanMessage = message.trim();

    if (cleanName.length < 2) {
      setError('Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (cleanMessage.length < 10) {
      setError('Please write at least 10 characters explaining your request or concern.');
      return;
    }

    setBusy(true);
    try {
      const payload = {
        name: cleanName,
        email: cleanEmail,
        category,
        subject: subject.trim() || category,
        message: cleanMessage,
        sourcePage,
        uid: currentUser?.uid || null,
      };

      const res = await fetch('/api/support/concern', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data?.success) {
        setSubmittedRef(data.referenceId || 'SAVED');
        setSubject('');
        setMessage('');
        return;
      }

      if (data?.code === 'FIREBASE_ADMIN_UNAVAILABLE' && db) {
        const refId = `PRV-${Date.now().toString(36).toUpperCase()}`;
        const now = new Date().toISOString();
        await setDoc(doc(db, 'privacyConcerns', refId), {
          ...payload,
          referenceId: refId,
          status: 'open',
          createdAt: now,
          updatedAt: now,
        });
        setSubmittedRef(refId);
        setSubject('');
        setMessage('');
        return;
      }

      throw new Error(data?.error || 'Could not submit your concern right now. Please try again.');
    } catch (err) {
      setError(err?.message || 'Submission failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pt-2 space-y-4">
      <div>
        <h3 className="text-base sm:text-lg font-semibold text-white">{heading}</h3>
        <p className="text-xs sm:text-sm text-neutral-400 mt-1">{description}</p>
      </div>

      {error && (
        <div className="pl-3 py-2 border-l-2 border-rose-500 text-xs sm:text-sm text-rose-200 flex items-start gap-2">
          <AlertCircle size={16} className="shrink-0 mt-0.5 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {submittedRef && (
        <div className="pl-3 py-2 border-l-2 border-[#1ed760] text-xs sm:text-sm text-emerald-200 flex items-start gap-2">
          <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-[#1ed760]" />
          <span>
            Thank you. Your message has been recorded in our system (Reference:{' '}
            <strong className="font-mono text-white">{submittedRef}</strong>). Our team will review it
            shortly.
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 max-w-xl">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor={`concern-name-${sourcePage}`} className="block text-xs font-medium text-neutral-300 mb-1.5">
              Your Name
            </label>
            <input
              id={`concern-name-${sourcePage}`}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full name"
              required
              className="w-full px-3 py-2.5 rounded-md bg-transparent border border-white/20 focus:border-white focus:outline-none text-sm text-white placeholder-neutral-500"
            />
          </div>

          <div>
            <label htmlFor={`concern-email-${sourcePage}`} className="block text-xs font-medium text-neutral-300 mb-1.5">
              Email Address
            </label>
            <input
              id={`concern-email-${sourcePage}`}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              className="w-full px-3 py-2.5 rounded-md bg-transparent border border-white/20 focus:border-white focus:outline-none text-sm text-white placeholder-neutral-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor={`concern-category-${sourcePage}`} className="block text-xs font-medium text-neutral-300 mb-1.5">
              Topic / Request Type
            </label>
            <select
              id={`concern-category-${sourcePage}`}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2.5 rounded-md bg-[#121212] border border-white/20 focus:border-white focus:outline-none text-sm text-white"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`concern-subject-${sourcePage}`} className="block text-xs font-medium text-neutral-300 mb-1.5">
              Subject (optional)
            </label>
            <input
              id={`concern-subject-${sourcePage}`}
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary"
              className="w-full px-3 py-2.5 rounded-md bg-transparent border border-white/20 focus:border-white focus:outline-none text-sm text-white placeholder-neutral-500"
            />
          </div>
        </div>

        <div>
          <label htmlFor={`concern-message-${sourcePage}`} className="block text-xs font-medium text-neutral-300 mb-1.5">
            Message / Details
          </label>
          <textarea
            id={`concern-message-${sourcePage}`}
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe your privacy concern, data deletion details, or feedback..."
            required
            className="w-full px-3 py-2.5 rounded-md bg-transparent border border-white/20 focus:border-white focus:outline-none text-sm text-white placeholder-neutral-500 resize-y"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="px-5 py-2.5 rounded-md bg-[#1ed760] hover:bg-[#1fdf64] text-black font-semibold text-sm transition cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
        >
          {busy && <Loader2 size={15} className="animate-spin" />}
          <span>Submit Concern</span>
        </button>
      </form>
    </div>
  );
}
