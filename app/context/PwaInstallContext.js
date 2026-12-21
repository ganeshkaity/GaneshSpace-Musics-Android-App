"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, Laptop, Share, Smartphone, X } from 'lucide-react';
import { getFirebaseConfig } from '../firebase';

const PWA_INSTALLED_STORAGE_KEY = 'gs_pwa_installed_v1';

const PwaInstallContext = createContext({
  canInstallPrompt: false,
  isInstalled: false,
  installReady: false,
  isIOS: false,
  promptInstall: async () => {},
});

function isRunningStandalone() {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)').matches ||
      window.matchMedia?.('(display-mode: window-controls-overlay)').matches ||
      window.matchMedia?.('(display-mode: minimal-ui)').matches ||
      window.matchMedia?.('(display-mode: fullscreen)').matches ||
      window.navigator?.standalone === true ||
      document.referrer?.startsWith('android-app://') ||
      /\bElectron\b/i.test(ua)
  );
}

export function usePwaInstall() {
  return useContext(PwaInstallContext);
}

export function PwaInstallProvider({ children }) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [installReady, setInstallReady] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (typeof window === 'undefined') return undefined;

    const ua = navigator.userAgent || '';
    const iosMatch = /iPhone|iPad|iPod/i.test(ua);
    setIsIOS(iosMatch);

    let storedInstalled = false;
    try {
      storedInstalled = window.localStorage.getItem(PWA_INSTALLED_STORAGE_KEY) === '1';
    } catch {}

    const standaloneMatch = isRunningStandalone();
    if (standaloneMatch) {
      try {
        window.localStorage.setItem(PWA_INSTALLED_STORAGE_KEY, '1');
      } catch {}
      setIsInstalled(true);
    } else if (storedInstalled) {
      setIsInstalled(true);
    }
    setInstallReady(true);

    if (typeof navigator !== 'undefined' && typeof navigator.getInstalledRelatedApps === 'function') {
      navigator
        .getInstalledRelatedApps()
        .then((apps) => {
          if (Array.isArray(apps) && apps.length > 0) {
            try {
              window.localStorage.setItem(PWA_INSTALLED_STORAGE_KEY, '1');
            } catch {}
            setIsInstalled(true);
          }
        })
        .catch(() => {});
    }

    const displayQueries = [
      '(display-mode: standalone)',
      '(display-mode: window-controls-overlay)',
      '(display-mode: minimal-ui)',
    ]
      .map((q) => window.matchMedia?.(q))
      .filter(Boolean);

    const onDisplayModeChange = () => {
      if (isRunningStandalone()) {
        try {
          window.localStorage.setItem(PWA_INSTALLED_STORAGE_KEY, '1');
        } catch {}
        setIsInstalled(true);
      }
    };
    displayQueries.forEach((mq) => mq.addEventListener?.('change', onDisplayModeChange));

    // Register unified PWA & FCM service worker at root scope so beforeinstallprompt activates cleanly
    if ('serviceWorker' in navigator && window.isSecureContext !== false) {
      const cfg = getFirebaseConfig();
      let swUrl = '/firebase-messaging-sw.js';
      if (cfg?.apiKey && cfg?.projectId && cfg?.messagingSenderId && cfg?.appId) {
        const params = new URLSearchParams({
          apiKey: cfg.apiKey,
          authDomain: cfg.authDomain || `${cfg.projectId}.firebaseapp.com`,
          projectId: cfg.projectId,
          storageBucket: cfg.storageBucket || '',
          messagingSenderId: cfg.messagingSenderId,
          appId: cfg.appId,
        });
        swUrl = `/firebase-messaging-sw.js?${params.toString()}`;
      }
      navigator.serviceWorker.register(swUrl, { scope: '/' }).catch(() => {});
    }

    const onBeforeInstall = (e) => {
      e.preventDefault();
      // Chromium only fires beforeinstallprompt when the PWA is not currently installed
      if (!isRunningStandalone()) {
        try {
          window.localStorage.removeItem(PWA_INSTALLED_STORAGE_KEY);
        } catch {}
        setIsInstalled(false);
      }
      setDeferredPrompt(e);
    };

    const onInstalled = () => {
      try {
        window.localStorage.setItem(PWA_INSTALLED_STORAGE_KEY, '1');
      } catch {}
      setIsInstalled(true);
      setDeferredPrompt(null);
      setHelpOpen(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      displayQueries.forEach((mq) => mq.removeEventListener?.('change', onDisplayModeChange));
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          try {
            window.localStorage.setItem(PWA_INSTALLED_STORAGE_KEY, '1');
          } catch {}
          setIsInstalled(true);
          setDeferredPrompt(null);
          return true;
        }
      } catch {
        // Fall through to browser instruction modal
      }
      return false;
    }

    setHelpOpen(true);
    return false;
  }, [deferredPrompt]);

  const value = {
    canInstallPrompt: Boolean(deferredPrompt),
    isInstalled,
    installReady,
    isIOS,
    promptInstall,
  };

  return (
    <PwaInstallContext.Provider value={value}>
      {children}

      {mounted &&
        helpOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[260] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setHelpOpen(false)}
          >
            <div
              className="w-full sm:max-w-md bg-[#161a17] border border-white/15 rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4 text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-lg bg-[#1ed760]/15 text-[#1ed760] flex items-center justify-center shrink-0">
                    <Download size={18} />
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-white">Install GaneshSpace Music</h3>
                    <p className="text-xs text-neutral-400">
                      {isInstalled ? 'Already installed as an app' : 'Add to your device for quick access'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setHelpOpen(false)}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                  aria-label="Close install instructions"
                >
                  <X size={18} />
                </button>
              </div>

              {isInstalled ? (
                <div className="p-3 rounded-lg bg-[#1ed760]/10 border border-[#1ed760]/30 text-xs text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-[#1ed760] shrink-0" />
                  <span>You are already running GaneshSpace Music in installed app mode.</span>
                </div>
              ) : isIOS ? (
                <div className="space-y-2.5 text-xs text-neutral-300 leading-relaxed">
                  <p className="font-semibold text-white flex items-center gap-2">
                    <Smartphone size={14} className="text-[#1ed760]" />
                    <span>Install on iPhone / iPad (Safari):</span>
                  </p>
                  <ol className="list-decimal pl-5 space-y-1.5">
                    <li>
                      Tap the <strong className="text-white inline-flex items-center gap-1">Share <Share size={12} /></strong> button in Safari&apos;s toolbar.
                    </li>
                    <li>
                      Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                    </li>
                    <li>Tap <strong className="text-white">Add</strong> to launch GaneshSpace Music as an app.</li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-2.5 text-xs text-neutral-300 leading-relaxed">
                  <p className="font-semibold text-white flex items-center gap-2">
                    <Laptop size={14} className="text-[#1ed760]" />
                    <span>Browser Install Prompt Steps:</span>
                  </p>
                  <ul className="list-disc pl-5 space-y-1.5">
                    <li>
                      <strong className="text-white">Android (Chrome / Edge):</strong> Open browser menu (<code className="font-mono text-white">⋮</code>) and tap <strong className="text-white">Install app</strong> or <strong className="text-white">Add to Home screen</strong>.
                    </li>
                    <li>
                      <strong className="text-white">Windows / Desktop (Chrome / Edge):</strong> Click the install icon in the right side of the address bar, or open menu &rarr; <strong className="text-white">Save and share / Apps</strong> &rarr; <strong className="text-white">Install GaneshSpace Music</strong>.
                    </li>
                  </ul>
                </div>
              )}

              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="w-full py-2.5 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-bold transition cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>,
          document.body
        )}
    </PwaInstallContext.Provider>
  );
}
