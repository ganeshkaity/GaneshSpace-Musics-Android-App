"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, ExternalLink, Headphones, Smartphone, WifiOff } from 'lucide-react';
import BrandLogo from '../music/BrandLogo';
import { getCookieConsentState } from '../auth/CookieConsentBanner';
import { getPushConsentState } from '../../lib/notifications/fcmClient';
import {
  buildOpenInTwaIntentUrl,
  isAndroidUserAgent,
  isMobileUserAgent,
  isRunningInStandaloneOrTwa,
} from './BackgroundActivityModal';
import { isCapacitorNative } from '../../lib/native/capacitorApiShim';

const REMIND_AT_KEY = 'gs_mobile_install_remind_at_v1';
const REMIND_INTERVAL_MS = Math.round(3.5 * 24 * 60 * 60 * 1000); // 3.5 days (3-4 days)
const ALREADY_INSTALLED_DISMISSED_KEY = 'gs_open_in_app_dismissed_v1';

const SKIP_PREFIXES = [
  '/install-app',
  '/success',
  '/app-update',
  '/offline',
  '/admin',
  '/login',
  '/signup',
  '/privacy-policy',
  '/terms',
  '/data-deletion',
];

function shouldSkipPath(pathname) {
  if (!pathname) return false;
  return SKIP_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function getRemindAtTimestamp() {
  if (typeof window === 'undefined') return 0;
  try {
    const val = Number(window.localStorage.getItem(REMIND_AT_KEY) || 0);
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

function snoozeInstallPrompt() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REMIND_AT_KEY, String(Date.now() + REMIND_INTERVAL_MS));
  } catch {}
}

/**
 * Handles both mobile browser app prompts:
 * 1. If running in an Android browser AND the GS Music TWA app is already installed
 *    (confirmed via navigator.getInstalledRelatedApps), shows "App is already installed — Open in app?"
 * 2. Otherwise on mobile browsers (not standalone/TWA), shows a full-screen flat consent modal
 *    explaining why the GS Music app is better than the web version, reminding again every 3–4 days.
 */
export default function MobileInstallPrompt() {
  const pathname = usePathname();
  const [mode, setMode] = useState(null); // null | 'open-app' | 'install'
  const [openAppUrl, setOpenAppUrl] = useState(
    'intent://ganeshspacemusics.vercel.app/musics#Intent;scheme=https;package=com.ganeshspace.musics;end'
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (shouldSkipPath(pathname)) {
      setMode(null);
      return undefined;
    }

    // Never show inside Capacitor, TWA, or installed standalone PWA
    if (isCapacitorNative() || isRunningInStandaloneOrTwa() || !isMobileUserAgent()) {
      setMode(null);
      return undefined;
    }

    let cancelled = false;
    let showTimer = null;

    const currentIntent = buildOpenInTwaIntentUrl(
      `${window.location.pathname || '/musics'}${window.location.search || ''}`
    );
    setOpenAppUrl(currentIntent);

    const evaluate = async () => {
      // 1. Check if Android TWA app is already installed
      if (
        isAndroidUserAgent() &&
        typeof navigator !== 'undefined' &&
        typeof navigator.getInstalledRelatedApps === 'function'
      ) {
        try {
          const apps = await navigator.getInstalledRelatedApps();
          const hasTwa =
            Array.isArray(apps) &&
            apps.some((app) => app?.id === 'com.ganeshspace.musics' || app?.platform === 'play');
          if (hasTwa && !cancelled) {
            let dismissed = false;
            try {
              dismissed = window.sessionStorage.getItem(ALREADY_INSTALLED_DISMISSED_KEY) === '1';
            } catch {}
            setMode(dismissed ? null : 'open-app');
            return;
          }
        } catch {}
      }

      if (cancelled) return;

      // 2. Check 3–4 day reminder window for install consent modal
      const remindAt = getRemindAtTimestamp();
      if (remindAt > Date.now()) {
        setMode(null);
        return;
      }

      // Let CookieConsentBanner and PushNotificationPrompt finish first on /musics
      const onHome = pathname === '/musics' || pathname === '/musics/';
      if (onHome) {
        if (!getCookieConsentState()) {
          setMode(null);
          return;
        }
        const pushSupported = 'Notification' in window;
        const pushPending =
          pushSupported &&
          Notification.permission === 'default' &&
          !getPushConsentState();
        if (pushPending) {
          setMode(null);
          return;
        }
      }

      if (showTimer) clearTimeout(showTimer);
      showTimer = setTimeout(() => {
        if (!cancelled) setMode('install');
      }, 900);
    };

    evaluate();

    const onConsentChange = () => evaluate();
    window.addEventListener('gs_cookie_consent_updated', onConsentChange);
    window.addEventListener('gs_push_consent_updated', onConsentChange);
    return () => {
      cancelled = true;
      if (showTimer) clearTimeout(showTimer);
      window.removeEventListener('gs_cookie_consent_updated', onConsentChange);
      window.removeEventListener('gs_push_consent_updated', onConsentChange);
    };
  }, [pathname]);

  useEffect(() => {
    if (mode !== 'install' || typeof document === 'undefined') return undefined;
    const html = document.documentElement;
    const body = document.body;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyOverscroll = body.style.overscrollBehavior;
    const prevBodyPosition = body.style.position;
    const prevBodyTop = body.style.top;
    const prevBodyLeft = body.style.left;
    const prevBodyRight = body.style.right;
    const prevBodyWidth = body.style.width;

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        snoozeInstallPrompt();
        setMode(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      html.style.overflow = prevHtmlOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevBodyOverscroll;
      body.style.position = prevBodyPosition;
      body.style.top = prevBodyTop;
      body.style.left = prevBodyLeft;
      body.style.right = prevBodyRight;
      body.style.width = prevBodyWidth;
      window.scrollTo(0, scrollY);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mode]);

  if (!mode) return null;

  // Case 1: Android browser detected that the GS Music TWA app is already installed
  if (mode === 'open-app') {
    const handleDismissOpen = () => {
      try {
        window.sessionStorage.setItem(ALREADY_INSTALLED_DISMISSED_KEY, '1');
      } catch {}
      setMode(null);
    };

    return (
      <div
        role="dialog"
        aria-modal="false"
        aria-label="App is already installed"
        className="fixed inset-x-0 bottom-0 z-[255] bg-[#161616] border-t border-white/15 px-5 py-4 text-white"
      >
        <div className="max-w-lg mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <BrandLogo size={32} />
            <div className="min-w-0">
              <p className="text-sm font-bold text-white leading-snug">
                App is already installed
              </p>
              <p className="text-xs text-neutral-400 leading-snug mt-0.5">
                Open GS Music in the app for uninterrupted background and lock-screen playback.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDismissOpen}
              className="px-3 py-2 text-xs font-semibold text-neutral-400 hover:text-white transition cursor-pointer"
            >
              Stay on web
            </button>
            <a
              href={openAppUrl}
              className="px-4 py-2 rounded-md bg-[#1ed760] hover:bg-[#1fdf64] text-[#0a0a0a] text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <ExternalLink size={14} />
              <span>Open in app</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  // Case 2: Full-screen Mobile Install Consent Modal (reminds again in 3–4 days if dismissed)
  const handleLater = () => {
    snoozeInstallPrompt();
    setMode(null);
  };

  const handleInstallNav = () => {
    // Snooze for 3.5 days so going back doesn't immediately re-open the modal
    snoozeInstallPrompt();
    setMode(null);
  };

  const benefits = [
    {
      icon: Headphones,
      title: 'Lock-screen & background playback',
      desc: 'Keep music playing smoothly when you switch apps or lock your screen.',
    },
    {
      icon: Smartphone,
      title: 'Full-screen, faster experience',
      desc: 'Launch directly from your home screen with no browser bars or extra lag.',
    },
    {
      icon: Bell,
      title: 'Instant music drop alerts',
      desc: 'Get timely notifications for new releases and mixes made for your taste.',
    },
    {
      icon: WifiOff,
      title: 'Ready when offline',
      desc: 'Built-in offline screen and mini-games whenever your connection drops.',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Get the GS Music app"
      className="fixed inset-0 z-[255] bg-[#121212] text-white flex flex-col justify-between px-6 py-7 overflow-y-auto overscroll-contain no-scrollbar"
    >
      <div className="max-w-sm w-full mx-auto flex items-center gap-2.5 shrink-0">
        <BrandLogo size={26} />
        <span className="text-sm font-black tracking-tight text-white">
          GaneshSpace <span className="text-[#1ed760]">Music</span>
        </span>
      </div>

      <div className="max-w-sm w-full mx-auto my-auto py-8 flex flex-col space-y-6">
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1ed760]">
            Better on the App
          </p>
          <h2 className="text-3xl font-black tracking-tight text-white leading-[1.08]">
            Get the GS Music app
          </h2>
          <p className="text-sm text-neutral-400 leading-relaxed">
            Browsers pause music and limit controls. Switch to the app for the full experience.
          </p>
        </div>

        {/* Open hairline-separated benefit rows (zero containers, zero pills) */}
        <ul className="divide-y divide-white/10 border-y border-white/10">
          {benefits.map(({ icon: Icon, title, desc }) => (
            <li key={title} className="flex items-start gap-3.5 py-3.5">
              <Icon size={18} className="text-[#1ed760] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-white leading-snug">{title}</p>
                <p className="text-xs text-neutral-400 leading-relaxed mt-0.5">{desc}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="flex flex-col items-center gap-2.5 pt-1">
          <Link
            href="/install-app"
            onClick={handleInstallNav}
            className="w-full h-12 rounded-md bg-[#1ed760] hover:bg-[#1fdf64] active:scale-[0.99] text-[#0a0a0a] text-sm font-bold inline-flex items-center justify-center transition"
          >
            Install GS Music App
          </Link>

          <button
            type="button"
            onClick={handleLater}
            className="w-full h-10 text-sm font-semibold text-neutral-300 hover:text-white transition cursor-pointer"
          >
            Maybe later
          </button>
        </div>
      </div>

      <p className="max-w-sm w-full mx-auto text-center text-[11px] text-neutral-500 shrink-0">
        We&apos;ll remind you in a few days if you prefer to stay on the web for now.
      </p>
    </div>
  );
}
