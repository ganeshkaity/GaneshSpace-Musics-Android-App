"use client";

import { useEffect } from 'react';
import { App as CapApp } from '@capacitor/app';
import { installCapacitorApiShim, isCapacitorAndroid, isCapacitorNative } from '../../lib/native/capacitorApiShim';
import { NativeMusicPlayer } from '../../lib/native/nativeMusicPlayer';
import { applyEffectiveStatusBarColor } from '../../lib/native/statusBarColor';
import { TWA_STORAGE_KEYS } from './TwaUpdateGate';

// Install API shim as early as possible when running inside Capacitor
if (typeof window !== 'undefined' && isCapacitorNative()) {
  installCapacitorApiShim();
}

/**
 * Global native lifecycle & hardware back-button bridge for Capacitor Android.
 * Renders nothing visually — preserves 100% of existing UI design.
 */
export default function CapacitorRuntime() {
  useEffect(() => {
    if (typeof window === 'undefined' || !isCapacitorNative()) return undefined;

    installCapacitorApiShim();
    applyEffectiveStatusBarColor(true);
    try {
      window.sessionStorage.setItem('gs_is_capacitor_v1', '1');
      window.sessionStorage.setItem(TWA_STORAGE_KEYS.isTwa, '1');
    } catch {}

    let disposed = false;
    const handles = [];

    const syncNativeInfo = async (isStartup = false) => {
      if (!isCapacitorAndroid()) return;
      try {
        const info = await NativeMusicPlayer.getAppInfo();
        if (disposed || !info) return;
        window.sessionStorage.setItem(TWA_STORAGE_KEYS.isTwa, '1');
        if (info.versionCode) {
          window.sessionStorage.setItem(TWA_STORAGE_KEYS.versionCode, String(info.versionCode));
        }
        if (info.versionName) {
          window.sessionStorage.setItem(TWA_STORAGE_KEYS.versionName, String(info.versionName));
        }
        if (
          info.batteryStatus === 'exempt' ||
          info.batteryStatus === 'restricted' ||
          info.batteryStatus === 'unsupported'
        ) {
          window.sessionStorage.setItem(TWA_STORAGE_KEYS.batteryStatus, info.batteryStatus);
          // Clear Chrome battery status inside Capacitor (no Chrome dependency!)
          window.sessionStorage.removeItem(TWA_STORAGE_KEYS.chromeBatteryStatus);
        }
        window.dispatchEvent(new Event('gs_twa_status_updated'));
      } catch {}
    };

    syncNativeInfo(true);

    // Note: Do NOT auto-request battery exemption or POST_NOTIFICATIONS on app launch.
    // Notifications are requested from PushNotificationPrompt after login when the user taps Allow.
    // Battery optimization settings remain optional inside Profile & Settings.

    // Listen for live battery status updates when returning from Android Settings
    if (isCapacitorAndroid()) {
      NativeMusicPlayer.addListener('batteryStatusChanged', (evt) => {
        if (disposed || !evt?.status) return;
        try {
          window.sessionStorage.setItem(TWA_STORAGE_KEYS.batteryStatus, evt.status);
          window.sessionStorage.removeItem(TWA_STORAGE_KEYS.chromeBatteryStatus);
          window.dispatchEvent(new Event('gs_twa_status_updated'));
        } catch {}
      })
        .then((h) => {
          if (disposed) h?.remove?.();
          else handles.push(h);
        })
        .catch(() => {});
    }

    // Android hardware Back button: minimize expanded player / navigate WebView history / minimize app
    // (never kills background music playback on root back press!)
    CapApp.addListener('backButton', ({ canGoBack }) => {
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.get('lyrics_fullsc') === 'true' || url.searchParams.get('player') === 'true') {
          window.history.back();
          return;
        }
        const path = window.location.pathname || '/';
        const isRoot = path === '/' || path === '/musics' || path === '/musics/';
        if (!isRoot && canGoBack) {
          window.history.back();
        } else {
          CapApp.minimizeApp().catch(() => {});
        }
      } catch {
        CapApp.minimizeApp().catch(() => {});
      }
    })
      .then((h) => {
        if (disposed) h?.remove?.();
        else handles.push(h);
      })
      .catch(() => {});

    // Re-check battery status whenever app resumes to foreground
    CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive && !disposed) {
        syncNativeInfo(false);
      }
    })
      .then((h) => {
        if (disposed) h?.remove?.();
        else handles.push(h);
      })
      .catch(() => {});

    return () => {
      disposed = true;
      handles.forEach((h) => {
        try {
          h?.remove?.();
        } catch {}
      });
    };
  }, []);

  return null;
}
