"use client";

import React, { useEffect, useState } from 'react';
import { Cookie, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';

const COOKIE_NAME = 'gs_cookie_consent';
const STORAGE_KEY = 'gs_cookie_consent_v1';

function readConsentCookie() {
  if (typeof document === 'undefined') return null;
  try {
    const match = document.cookie
      .split('; ')
      .find((row) => row.startsWith(`${COOKIE_NAME}=`));
    if (match) {
      const val = decodeURIComponent(match.split('=').slice(1).join('='));
      return JSON.parse(val);
    }
  } catch {
    // Fallback to localStorage check
  }
  return null;
}

export function getCookieConsentState() {
  if (typeof window === 'undefined') return null;
  const fromCookie = readConsentCookie();
  if (fromCookie) return fromCookie;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function persistConsent(payload) {
  const data = {
    essential: true,
    preferences: Boolean(payload.preferences),
    personalization: Boolean(payload.personalization),
    status: payload.status || 'custom',
    updatedAt: new Date().toISOString(),
  };
  if (typeof document !== 'undefined') {
    try {
      const encoded = encodeURIComponent(JSON.stringify(data));
      document.cookie = `${COOKIE_NAME}=${encoded}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {
      // Ignore cookie write errors
    }
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      window.dispatchEvent(new CustomEvent('gs_cookie_consent_updated', { detail: data }));
    } catch {
      // Ignore storage errors
    }
  }
  return data;
}

export default function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [preferencesOn, setPreferencesOn] = useState(true);
  const [personalizationOn, setPersonalizationOn] = useState(true);

  useEffect(() => {
    const existing = getCookieConsentState();
    if (!existing) {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  const handleAcceptAll = () => {
    persistConsent({ preferences: true, personalization: true, status: 'accepted' });
    setVisible(false);
  };

  const handleEssentialOnly = () => {
    persistConsent({ preferences: false, personalization: false, status: 'essential' });
    setVisible(false);
  };

  const handleSaveCustom = () => {
    persistConsent({
      preferences: preferencesOn,
      personalization: personalizationOn,
      status: 'custom',
    });
    setVisible(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Cookie Consent"
      className="fixed bottom-4 left-4 right-4 md:left-6 md:right-auto md:max-w-lg z-[220] rounded-2xl bg-[#181818]/95 backdrop-blur-xl border border-white/15 shadow-[0_24px_70px_rgba(0,0,0,0.85)] p-4 sm:p-5 text-white animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#1ed760]/15 border border-[#1ed760]/40 flex items-center justify-center text-[#1ed760] shrink-0">
            <Cookie size={18} />
          </div>
          <div>
            <h3 className="text-sm font-black tracking-tight text-white">
              We use cookies
            </h3>
            <p className="text-[11px] text-neutral-400">
              Your privacy matters on GaneshSpace Music
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleEssentialOnly}
          className="p-1.5 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          title="Accept essential cookies only"
          aria-label="Close cookie banner with essential cookies only"
        >
          <X size={15} />
        </button>
      </div>

      <p className="mt-3 text-xs text-neutral-300 leading-relaxed">
        We use essential cookies to keep you signed in and remember your player queue, plus
        optional cookies to cache your music feed faster and personalize artist recommendations.
      </p>

      {customizeOpen && (
        <div className="mt-3.5 space-y-2.5 rounded-xl bg-black/40 border border-white/10 p-3 text-xs">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-bold text-white flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-[#1ed760]" />
                Essential Cookies
              </p>
              <p className="text-[11px] text-neutral-400">
                Required for login session, security, and audio playback.
              </p>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#1ed760] px-2 py-0.5 rounded bg-[#1ed760]/15">
              Always On
            </span>
          </div>

          <label className="flex items-center justify-between gap-3 pt-2 border-t border-white/10 cursor-pointer">
            <div>
              <p className="font-bold text-white">Caching &amp; Persistent State</p>
              <p className="text-[11px] text-neutral-400">
                Remembers your language tab, scroll position, and offline cache.
              </p>
            </div>
            <input
              type="checkbox"
              checked={preferencesOn}
              onChange={(e) => setPreferencesOn(e.target.checked)}
              className="w-4 h-4 accent-[#1ed760] rounded cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between gap-3 pt-2 border-t border-white/10 cursor-pointer">
            <div>
              <p className="font-bold text-white">Personalized Music Taste</p>
              <p className="text-[11px] text-neutral-400">
                Improves &ldquo;You may like&rdquo; and artist recommendations.
              </p>
            </div>
            <input
              type="checkbox"
              checked={personalizationOn}
              onChange={(e) => setPersonalizationOn(e.target.checked)}
              className="w-4 h-4 accent-[#1ed760] rounded cursor-pointer"
            />
          </label>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setCustomizeOpen((o) => !o)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold text-neutral-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
        >
          <SlidersHorizontal size={13} />
          <span>{customizeOpen ? 'Hide Settings' : 'Cookie Settings'}</span>
        </button>

        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={handleEssentialOnly}
            className="px-3.5 py-2 rounded-full border border-white/25 hover:border-white text-xs font-bold text-white transition cursor-pointer"
          >
            Essential Only
          </button>
          {customizeOpen ? (
            <button
              type="button"
              onClick={handleSaveCustom}
              className="px-4 py-2 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-black transition cursor-pointer"
            >
              Save Preferences
            </button>
          ) : (
            <button
              type="button"
              onClick={handleAcceptAll}
              className="px-4 py-2 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-black transition cursor-pointer"
            >
              Accept All
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
