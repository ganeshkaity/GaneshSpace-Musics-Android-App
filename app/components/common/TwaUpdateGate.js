"use client";

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { DEFAULT_LATEST_APK_VERSION_CODE, normalizeApkVersionCode } from '../../lib/auth/authSettings';
import { isCapacitorAndroid } from '../../lib/native/capacitorApiShim';
import { NativeMusicPlayer } from '../../lib/native/nativeMusicPlayer';

export const TWA_STORAGE_KEYS = {
  isTwa: 'gs_is_twa_v1',
  batteryStatus: 'gs_twa_battery_status_v1',
  chromeBatteryStatus: 'gs_twa_chrome_battery_status_v1',
  versionCode: 'gs_twa_vc_v1',
  versionName: 'gs_twa_v_v1',
};

const EXEMPT_PATH_PREFIXES = [
  '/app-update',
  '/install-app',
  '/success',
  '/offline',
  '/privacy-policy',
  '/terms',
  '/data-deletion',
  '/admin',
];

function isExemptPath(pathname) {
  if (!pathname) return false;
  return EXEMPT_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/**
 * Reads native TWA metadata from launch query params/referrer and persists it per session.
 * Returns { isTwa, installedVersionCode, installedVersionName, batteryStatus }.
 */
export function readAndSyncTwaMeta() {
  if (typeof window === 'undefined') {
    return {
      isTwa: false,
      installedVersionCode: 0,
      installedVersionName: '',
      batteryStatus: '',
      chromeBatteryStatus: '',
    };
  }

  try {
    const url = new URL(window.location.href);
    const paramBattery = url.searchParams.get('twa_battery');
    const paramChromeBattery = url.searchParams.get('twa_chrome_battery');
    const paramVc = url.searchParams.get('twa_vc');
    const paramV = url.searchParams.get('twa_v');
    let urlChanged = false;

    if (
      paramBattery === 'exempt' ||
      paramBattery === 'restricted' ||
      paramBattery === 'unsupported'
    ) {
      window.sessionStorage.setItem(TWA_STORAGE_KEYS.batteryStatus, paramBattery);
      window.sessionStorage.setItem(TWA_STORAGE_KEYS.isTwa, '1');
      url.searchParams.delete('twa_battery');
      urlChanged = true;
    }

    if (
      paramChromeBattery === 'exempt' ||
      paramChromeBattery === 'restricted' ||
      paramChromeBattery === 'unsupported'
    ) {
      window.sessionStorage.setItem(TWA_STORAGE_KEYS.chromeBatteryStatus, paramChromeBattery);
      window.sessionStorage.setItem(TWA_STORAGE_KEYS.isTwa, '1');
      url.searchParams.delete('twa_chrome_battery');
      urlChanged = true;
    }

    if (paramVc && /^\d+$/.test(paramVc)) {
      window.sessionStorage.setItem(TWA_STORAGE_KEYS.versionCode, paramVc);
      window.sessionStorage.setItem(TWA_STORAGE_KEYS.isTwa, '1');
      url.searchParams.delete('twa_vc');
      urlChanged = true;
    }

    if (paramV && paramV.trim()) {
      window.sessionStorage.setItem(TWA_STORAGE_KEYS.versionName, paramV.trim().slice(0, 24));
      url.searchParams.delete('twa_v');
      urlChanged = true;
    }

    if (
      typeof document !== 'undefined' &&
      document.referrer?.startsWith('android-app://com.ganeshspace.musics')
    ) {
      window.sessionStorage.setItem(TWA_STORAGE_KEYS.isTwa, '1');
    }

    if (urlChanged) {
      const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, '', cleanUrl);
      window.dispatchEvent(new Event('gs_twa_status_updated'));
    }

    const isTwa = window.sessionStorage.getItem(TWA_STORAGE_KEYS.isTwa) === '1';
    const batteryStatus = window.sessionStorage.getItem(TWA_STORAGE_KEYS.batteryStatus) || '';
    const chromeBatteryStatus =
      window.sessionStorage.getItem(TWA_STORAGE_KEYS.chromeBatteryStatus) || '';
    const storedVcRaw = window.sessionStorage.getItem(TWA_STORAGE_KEYS.versionCode);
    const storedVName = window.sessionStorage.getItem(TWA_STORAGE_KEYS.versionName) || '';

    let installedVersionCode = 0;
    let installedVersionName = storedVName;
    if (isTwa) {
      if (storedVcRaw && /^\d+$/.test(storedVcRaw)) {
        installedVersionCode = Number(storedVcRaw);
      } else if (isCapacitorAndroid() || window.sessionStorage.getItem('gs_is_capacitor_v1') === '1') {
        // Never assume legacy v1 before NativeMusicPlayer.getAppInfo() resolves inside Capacitor
        installedVersionCode = 0;
      } else if (batteryStatus) {
        // v1.3 - v1.5 APKs pass twa_battery but not twa_vc yet
        installedVersionCode = 4;
        if (!installedVersionName) installedVersionName = '1.3–1.5';
      } else {
        // Legacy v1 APK passes neither twa_battery nor twa_vc
        installedVersionCode = 1;
        if (!installedVersionName) installedVersionName = '1.0 (Legacy)';
      }
    }

    return {
      isTwa,
      installedVersionCode,
      installedVersionName,
      batteryStatus,
      chromeBatteryStatus,
    };
  } catch {
    return {
      isTwa: false,
      installedVersionCode: 0,
      installedVersionName: '',
      batteryStatus: '',
      chromeBatteryStatus: '',
    };
  }
}

/**
 * Mounted globally in root layout. Captures Android TWA version/battery params and
 * strictly redirects outdated TWA builds to /app-update (never blocks web/desktop/iOS).
 */
export default function TwaUpdateGate() {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const [blockingRedirect, setBlockingRedirect] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const isCap = isCapacitorAndroid();
    const meta = readAndSyncTwaMeta();
    if ((!meta.isTwa && !isCap) || isExemptPath(pathname)) {
      setBlockingRedirect(false);
      return undefined;
    }

    // Don't block offline users from reaching offline mode/mini-games
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setBlockingRedirect(false);
      return undefined;
    }

    let active = true;

    const runCheck = async () => {
      let currentVc = meta.installedVersionCode;

      if (isCap) {
        try {
          const info = await NativeMusicPlayer.getAppInfo();
          if (!active) return;
          if (info?.versionCode && Number(info.versionCode) > 0) {
            currentVc = Number(info.versionCode);
            window.sessionStorage.setItem(TWA_STORAGE_KEYS.isTwa, '1');
            window.sessionStorage.setItem(TWA_STORAGE_KEYS.versionCode, String(currentVc));
          }
          if (info?.versionName) {
            window.sessionStorage.setItem(TWA_STORAGE_KEYS.versionName, String(info.versionName));
          }
        } catch {
          // If native bridge is temporarily unavailable, do NOT falsely redirect as legacy v1
          setBlockingRedirect(false);
          return;
        }
      }

      if (!active || currentVc <= 0) {
        setBlockingRedirect(false);
        return;
      }

      let requiredVc = DEFAULT_LATEST_APK_VERSION_CODE;
      try {
        const res = await fetch(`/api/auth/settings?_twa=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data?.settings?.latestApkVersionCode) {
            requiredVc = normalizeApkVersionCode(data.settings.latestApkVersionCode);
          }
        }
      } catch {}

      if (!active) return;

      if (currentVc < requiredVc) {
        setBlockingRedirect(true);
        try {
          document.querySelectorAll('audio').forEach((el) => {
            el.pause();
          });
        } catch {}
        router.replace('/app-update');
      } else {
        setBlockingRedirect(false);
      }
    };

    runCheck();

    const onStatusUpdated = () => {
      runCheck();
    };
    window.addEventListener('gs_twa_status_updated', onStatusUpdated);

    return () => {
      active = false;
      window.removeEventListener('gs_twa_status_updated', onStatusUpdated);
    };
  }, [pathname, router]);

  if (!blockingRedirect) return null;

  return (
    <div
      className="fixed inset-0 z-[500] bg-[#121212] text-white flex flex-col items-center justify-center px-6 text-center"
      role="alertdialog"
      aria-modal="true"
      aria-label="App update required"
    >
      <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#1ed760]">
        Update Required
      </p>
      <p className="text-sm text-neutral-300 mt-2">
        Redirecting to the latest GS Music update...
      </p>
    </div>
  );
}
