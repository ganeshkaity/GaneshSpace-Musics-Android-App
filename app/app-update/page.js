'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Download } from 'lucide-react';
import BrandLogo from '../components/music/BrandLogo';
import {
  DEFAULT_APK_DOWNLOAD_URL,
  DEFAULT_LATEST_APK_VERSION_NAME,
  normalizeApkDownloadUrl,
  normalizeApkVersionName,
} from '../lib/auth/authSettings';
import { readAndSyncTwaMeta } from '../components/common/TwaUpdateGate';

const WHATS_NEW_ITEMS = [
  {
    code: '01',
    title: 'Background playback permission check',
    detail:
      'Checks whether Android allows GS Music to run in the background and guides you directly to App Info → Battery Usage → Allow Background Activity.',
  },
  {
    code: '02',
    title: 'Dual-deck screen-off audio engine',
    detail:
      'Pre-buffers and hands off seamlessly between upcoming songs so playback continues reliably with the screen turned off.',
  },
  {
    code: '03',
    title: 'Clickable warning inside the player',
    detail:
      'If background activity is off, tap Enable Background Activity directly in the player to open Android settings without interrupting music.',
  },
  {
    code: '04',
    title: 'New offline screen with mini-games',
    detail:
      'Flat zero-clutter offline mode with built-in Tempo Run and Memory Beat games whenever you lose connection.',
  },
  {
    code: '05',
    title: 'Push-only notifications',
    detail:
      'Removed intrusive in-app popup modals so notifications arrive cleanly in your Android notification tray.',
  },
  {
    code: '06',
    title: 'Exact version detection & faster updates',
    detail:
      'Future updates are verified accurately so you always stay on the latest stable GS Music release.',
  },
];

export default function AppUpdatePage() {
  const router = useRouter();
  const [updating, setUpdating] = useState(false);
  const [apkDownloadUrl, setApkDownloadUrl] = useState(DEFAULT_APK_DOWNLOAD_URL);
  const [latestVersionName, setLatestVersionName] = useState(DEFAULT_LATEST_APK_VERSION_NAME);
  const [installedVersionLabel, setInstalledVersionLabel] = useState('Outdated version');

  useEffect(() => {
    document.title = 'Update Required — GaneshSpace Music';
    const meta = readAndSyncTwaMeta();
    if (meta.installedVersionName) {
      const prefix = meta.installedVersionName.startsWith('v') ? '' : 'v';
      setInstalledVersionLabel(`${prefix}${meta.installedVersionName}`);
    } else if (meta.installedVersionCode === 1) {
      setInstalledVersionLabel('v1.0 (Legacy)');
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`/api/auth/settings?_upd=${Date.now()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.settings) return;
        if (data.settings.apkDownloadUrl) {
          setApkDownloadUrl(normalizeApkDownloadUrl(data.settings.apkDownloadUrl));
        }
        if (data.settings.latestApkVersionName) {
          setLatestVersionName(normalizeApkVersionName(data.settings.latestApkVersionName));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleUpdateNow = () => {
    if (updating) return;
    setUpdating(true);

    try {
      const link = document.createElement('a');
      link.href = normalizeApkDownloadUrl(apkDownloadUrl);
      link.setAttribute('download', 'GS_Music.apk');
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // Manual fallback link is available on /app-update/success
    }

    setTimeout(() => {
      router.push('/app-update/success');
    }, 180);
  };

  return (
    <div className="min-h-screen bg-[#121212] text-neutral-100 flex flex-col">
      {/* Minimal Header (Zero Skip/Bypass Navigation) */}
      <header className="border-b border-white/10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-2.5 text-white">
            <BrandLogo size={28} />
            <span className="text-sm sm:text-base font-bold tracking-tight">
              GaneshSpace <span className="text-[#1ed760]">Music</span>
            </span>
          </div>

          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#1ed760]">
            Update Required
          </span>
        </div>
      </header>

      {/* Main Flat Editorial Update View (Zero Containers, Zero Gradients, Zero Pills) */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-14 space-y-10">
        <section className="space-y-6">
          <div className="flex items-start gap-4 sm:gap-6">
            <img
              src="/icons/musics_logo.png"
              alt="GaneshSpace Music Icon"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#1ed760]">
                New Release Available
              </p>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white leading-tight">
                Update GS Music to continue
              </h1>
            </div>
          </div>

          {/* Hairline-Divided Version Summary */}
          <div className="flex flex-wrap items-center gap-y-3 border-y border-white/10 py-4 text-xs sm:text-sm">
            <div className="pr-6 sm:pr-8 border-r border-white/15">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-neutral-500">
                Installed
              </p>
              <p className="font-bold text-neutral-300 mt-0.5">{installedVersionLabel}</p>
            </div>

            <div className="px-6 sm:px-8 border-r border-white/15">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-neutral-500">
                Latest
              </p>
              <p className="font-bold text-[#1ed760] mt-0.5 inline-flex items-center gap-1.5">
                <span>v{latestVersionName}</span>
              </p>
            </div>

            <div className="pl-6 sm:pl-8">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-neutral-500">
                Your Data
              </p>
              <p className="font-semibold text-white mt-0.5">Saved automatically</p>
            </div>
          </div>

          {/* Primary Rectangular Update Button */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleUpdateNow}
              disabled={updating}
              className="w-full sm:w-auto sm:min-w-[230px] px-8 py-3 rounded bg-[#1ed760] hover:bg-[#1fdf64] active:scale-[0.99] text-[#0a0a0a] font-bold text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-70"
            >
              <Download size={16} />
              <span>{updating ? 'Starting Download...' : `Update to v${latestVersionName}`}</span>
            </button>
            <p className="text-xs text-neutral-500">
              Install over your existing app — your account, playlists, and settings remain intact.
            </p>
          </div>
        </section>

        {/* Hairline-Divided What's New Changelog */}
        <section className="space-y-4">
          <div className="border-b border-white/10 pb-2.5">
            <h2 className="text-base sm:text-lg font-bold text-white">
              What&apos;s new in v{latestVersionName}
            </h2>
          </div>

          <div className="divide-y divide-white/10">
            {WHATS_NEW_ITEMS.map((item) => (
              <div
                key={item.code}
                className="py-4 grid grid-cols-[2.25rem_1fr] gap-3 items-start"
              >
                <span className="font-mono text-xs font-bold text-[#1ed760] pt-0.5">
                  {item.code}
                </span>
                <div className="space-y-1 min-w-0">
                  <h3 className="text-sm sm:text-[15px] font-bold text-white">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-neutral-500">
          <span>Mandatory update for Android app stability and background audio.</span>
          <span className="font-mono text-[11px] text-neutral-600">GS MUSIC</span>
        </div>
      </footer>
    </div>
  );
}
